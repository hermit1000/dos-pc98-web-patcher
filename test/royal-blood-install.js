'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {prepare}=require('../src/image-install'),{HdiImage}=require('../src/hdi'),{applyVcdiff}=require('../src/vcdiff'),{createZip}=require('../src/zip');
const recipe=require('../packages/royal-blood-1-pc98/install.json'),manifest=require('../packages/royal-blood-1-pc98/manifest.json'),game=require('../games/royal-blood-1-pc98/game.json');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
async function main(){
  const source=process.argv[2];if(!source)throw Error('Usage: node test/royal-blood-install.js <source-folder>');
  assert.deepEqual(game.patchModes,['image-install']);
  const readTemplate=info=>fs.readFileSync(path.join(__dirname,'..',info.source)),before=hash(readTemplate(recipe.template));
  const input=name=>{const bytes=fs.readFileSync(path.join(source,name));return {name,size:bytes.length,arrayBuffer:async()=>bytes};};
  const names=fs.readdirSync(source).filter(n=>n.toLowerCase().endsWith('.fdi')&&!n.includes('User Disk')),files=names.map(input),originals=files.map(f=>fs.readFileSync(path.join(source,f.name))).map(hash);
  assert.equal(files.length,2);for(const file of files)await assert.rejects(()=>prepare([file],recipe,hash,readTemplate),/필요한 원본 파일/);
  const {image}=await prepare([...files].reverse(),recipe,hash,readTemplate);
  const user=fs.readdirSync(source).find(n=>n.includes('User Disk')&&n.toLowerCase().endsWith('.fdi'));
  if(user){const withUser=await prepare([input(user),...files],recipe,hash,readTemplate);assert.equal(hash(withUser.image.bytes),hash(image.bytes));}
  for(const item of recipe.files){const e=image.files.find(e=>e.path==='RB1/'+item.path);assert.ok(e,item.path);assert.equal(hash(image.read(e)),item.sha256);}
  for(const t of manifest.targets){const e=image.files.find(e=>e.path==='RB1/'+t.path);assert.equal(hash(image.read(e)),t.originalSha256);image.write(e,applyVcdiff(image.read(e),fs.readFileSync(path.join(__dirname,'../packages/royal-blood-1-pc98',t.patch)),t.patchedSize));assert.equal(hash(image.read(e)),t.patchedSha256);assert.equal(hash(image.read(e)),hash(fs.readFileSync(path.join(source,'patch-pc98-hdi',t.path))));}
  const entries=[];for(const a of manifest.sharedAssets){const bytes=fs.readFileSync(path.join(__dirname,'..',a.source));assert.equal(hash(bytes),a.sha256);if(recipe.assetPaths[a.id])image.putFile(recipe.assetPaths[a.id],bytes);else entries.push({name:a.fileName,data:bytes});}
  image.putVersion(image.files.find(e=>e.path==='RB1/MAIN.EXE'),new TextEncoder().encode(`Patch ${manifest.patchVersion}\r\n`));
  const reopened=new HdiImage(image.bytes),reference=new HdiImage(fs.readFileSync(path.join(source,'RB1-PC98-KOR.HDI')));
  let matched=0;for(const e of reference.files.filter(e=>e.path.startsWith('RB1/'))){const found=reopened.files.find(f=>f.path===e.path);assert.ok(found,e.path);assert.equal(hash(reopened.read(found)),hash(reference.read(e)),e.path);matched++;}
  assert.equal(matched,30);assert.ok(!reopened.files.some(e=>e.path==='MAIN.EXE'));
  assert.equal(new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='RB1.BAT'))),recipe.launcherContent);
  assert.ok(new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='AUTOEXEC.BAT'))).endsWith('CALL A:\\RB1.BAT\r\n'));
  assert.equal(hash(readTemplate(recipe.template)),before);names.forEach((n,i)=>assert.equal(hash(fs.readFileSync(path.join(source,n))),originals[i]));
  entries.unshift({name:'royal-blood-1-korean.hdi',data:image.bytes});assert.ok(!entries.some(e=>['SAVEDATA.RBD','ALLBLANK.COM','USERDISK.DIR'].includes(e.name)));
  entries.push({name:'PATCH-README.txt',data:new TextEncoder().encode('Boot the HDI. RB1.BAT runs ALLBLANK.COM and KOEI.COM. Initial SAVEDATA.RBD and USERDISK.DIR are inside RB1; a separate User disk is not required. Select RB1-BISCO.bmp as the emulator font.\r\n')});
  const output=path.join(__dirname,'../.tmp');fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'royal-blood-installed.zip'),createZip(entries));
  console.log('FDI A+B only: 27 original files, 5 HDD patches, all 30 reference game files verified; optional User disk does not affect installation; original disks/template unchanged. ZIP: .tmp/royal-blood-installed.zip');
}
main().catch(error=>{console.error(error);process.exitCode=1;});

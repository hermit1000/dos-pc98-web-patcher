'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {prepare}=require('../src/image-install'),{HdiImage}=require('../src/hdi'),{applyVcdiff}=require('../src/vcdiff'),{createZip}=require('../src/zip');
const recipe=require('../packages/nobunaga-4-bushou-pc98/install.json'),manifest=require('../packages/nobunaga-4-bushou-pc98/manifest.json');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
async function main(){
  const source=process.argv[2];if(!source)throw Error('Usage: node test/nobunaga-4-install.js <source-folder>');
  const readTemplate=info=>fs.readFileSync(path.join(__dirname,'..',info.source)),before=hash(readTemplate(recipe.template));
  const input=name=>{const bytes=fs.readFileSync(path.join(source,name));return {name:path.basename(name),size:bytes.length,arrayBuffer:async()=>bytes};};
  const names=fs.readdirSync(source).filter(n=>/\.hdm$/i.test(n)),files=names.map(input),originals=names.map(n=>hash(fs.readFileSync(path.join(source,n))));
  assert.equal(files.length,2);
  await assert.rejects(()=>prepare([files[0]],recipe,hash,readTemplate),/필요한 원본 파일/);
  const {image}=await prepare([...files].reverse(),recipe,hash,readTemplate);
  for(const item of recipe.files){const entry=image.files.find(e=>e.path==='NB4/'+item.path);assert.ok(entry,item.path);assert.equal(hash(image.read(entry)),item.sha256);}
  for(const target of manifest.targets){const e=image.files.find(e=>e.path==='NB4/'+target.path);assert.equal(hash(image.read(e)),target.originalSha256);image.write(e,applyVcdiff(image.read(e),fs.readFileSync(path.join(__dirname,'../packages/nobunaga-4-bushou-pc98',target.patch)),target.patchedSize));assert.equal(hash(image.read(e)),target.patchedSha256);assert.deepEqual(Buffer.from(image.read(e)),fs.readFileSync(path.join(source,'kor-pc98',target.path)));}
  const entries=[];
  for(const asset of manifest.sharedAssets){const bytes=fs.readFileSync(path.join(__dirname,'..',asset.source));assert.equal(hash(bytes),asset.sha256);if(recipe.assetPaths[asset.id])image.putFile(recipe.assetPaths[asset.id],bytes);else entries.push({name:asset.fileName,data:bytes});}
  image.putVersion(image.files.find(e=>e.path==='NB4/MAIN.EXE'),new TextEncoder().encode(`Patch ${manifest.patchVersion}\r\n`));
  const reopened=new HdiImage(image.bytes);
  for(const name of fs.readdirSync(path.join(source,'kor-pc98-dosbox-x'))){const e=reopened.files.find(e=>e.path==='NB4/'+name);assert.ok(e,name);assert.deepEqual(Buffer.from(reopened.read(e)),fs.readFileSync(path.join(source,'kor-pc98-dosbox-x',name)),name);}
  assert.ok(new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='AUTOEXEC.BAT'))).endsWith('CALL A:\\NB4.BAT\r\n'));
  assert.equal(new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='NB4.BAT'))),recipe.launcherContent);
  assert.equal(hash(readTemplate(recipe.template)),before);names.forEach((n,i)=>assert.equal(hash(fs.readFileSync(path.join(source,n))),originals[i]));
  entries.unshift({name:'nobunaga-4-bushou-korean.hdi',data:image.bytes});
  assert.ok(!entries.some(e=>['ALLBLANK.COM','USERDISK.DIR'].includes(e.name)));
  entries.push({name:'PATCH-README.txt',data:new TextEncoder().encode('Boot the HDI to start NB4. Set nobu4-BISCO.bmp as the emulator font. Original HDM images are unchanged.\r\n')});
  const output=path.join(__dirname,'../.tmp');fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'nobunaga-4-installed.zip'),createZip(entries));
  console.log('HDM A+B installation: all 29 game files match kor-pc98-dosbox-x; 14 patches verified; ALLBLANK and USERDISK inside HDI only; originals/template unchanged. ZIP: .tmp/nobunaga-4-installed.zip');
}
main().catch(error=>{console.error(error);process.exitCode=1;});

'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {prepare}=require('../src/image-install'),{HdiImage}=require('../src/hdi'),{findOriginalVariant}=require('../src/file-match'),{applyVcdiff}=require('../src/vcdiff'),{createZip}=require('../src/zip');
const recipe=require('../packages/lempereur-pc98/install.json'),manifest=require('../packages/lempereur-pc98/manifest.json'),game=require('../games/lempereur-pc98/game.json');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
async function main(){
  const source=process.argv[2];if(!source)throw Error('Usage: node test/lempereur-install.js <source-folder>');
  assert.deepEqual(game.patchModes,['image-install']);
  const readTemplate=info=>fs.readFileSync(path.join(__dirname,'..',info.source)),before=hash(readTemplate(recipe.template));
  const names=fs.readdirSync(source).filter(n=>n.includes('(Koei)')&&n.toLowerCase().endsWith('.fdi')),files=names.map(name=>{const bytes=fs.readFileSync(path.join(source,name));return {name,size:bytes.length,arrayBuffer:async()=>bytes};}),originals=files.map(f=>fs.readFileSync(path.join(source,f.name))).map(hash);
  assert.equal(files.length,2);
  for(const file of files)await assert.rejects(()=>prepare([file],recipe,hash,readTemplate),/필요한 원본 파일/);
  const {image}=await prepare([...files].reverse(),recipe,hash,readTemplate);
  const gamePath=name=>recipe.folder+'/'+name;
  for(const item of recipe.files){const e=image.files.find(e=>e.path===gamePath(item.path));assert.ok(e,item.path);assert.equal(hash(image.read(e)),item.sha256);}
  for(const t of manifest.targets){const e=image.files.find(e=>e.path===gamePath(t.path)),sourceBytes=image.read(e),variant=findOriginalVariant(t,hash(sourceBytes));assert.ok(variant,t.path);image.write(e,applyVcdiff(sourceBytes,fs.readFileSync(path.join(__dirname,'../packages/lempereur-pc98',variant.patch)),t.patchedSize));assert.equal(hash(image.read(e)),t.patchedSha256);const folder=t.path==='MAIN.EXE'?'kor-pc98-hdi':'kor-pc98';assert.equal(hash(image.read(e)),hash(fs.readFileSync(path.join(source,folder,t.path))));}
  const entries=[];
  for(const a of manifest.sharedAssets){const bytes=fs.readFileSync(path.join(__dirname,'..',a.source));assert.equal(hash(bytes),a.sha256);if(recipe.assetPaths[a.id])image.putFile(recipe.assetPaths[a.id],bytes);else entries.push({name:a.fileName,data:bytes});}
  image.putVersion(image.files.find(e=>e.path===gamePath('MAIN.EXE')),new TextEncoder().encode(`Patch ${manifest.patchVersion}\r\n`));
  const reopened=new HdiImage(image.bytes),reference=new HdiImage(fs.readFileSync(path.join(source,"L'EMPEREUR(K).HDI")));
  for(const item of recipe.files){const e=reopened.files.find(e=>e.path===gamePath(item.path));assert.ok(e,item.path);assert.equal(hash(reopened.read(e)),manifest.targets.find(t=>t.path===item.path)?.patchedSha256||item.sha256);}
  for(const t of manifest.targets){const p=gamePath(t.path);assert.equal(hash(reopened.read(reopened.files.find(e=>e.path===p))),hash(reference.read(reference.files.find(e=>e.path===p))),p);}
  const main=reopened.read(reopened.files.find(e=>e.path===gamePath('MAIN.EXE')));
  assert.ok(Buffer.from(main).includes(Buffer.from('A:SAVDATA.DAT')));assert.ok(!Buffer.from(main).includes(Buffer.from('B:SAVDATA.DAT')));
  assert.ok(!reopened.files.some(e=>e.path==='MAIN.EXE'));
  for(const a of manifest.sharedAssets.filter(a=>recipe.assetPaths[a.id]))assert.equal(hash(reopened.read(reopened.files.find(e=>e.path===recipe.assetPaths[a.id]))),a.sha256);
  assert.equal(new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='LEMPERE.BAT'))),recipe.launcherContent);
  assert.ok(new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='AUTOEXEC.BAT'))).endsWith('CALL A:\\LEMPERE.BAT\r\n'));
  assert.equal(hash(readTemplate(recipe.template)),before);names.forEach((n,i)=>assert.equal(hash(fs.readFileSync(path.join(source,n))),originals[i]));
  entries.unshift({name:'lempereur-korean.hdi',data:image.bytes});assert.ok(!entries.some(e=>['ALLBLANK.COM','SAVDATA.DAT'].includes(e.name)));
  entries.push({name:'PATCH-README.txt',data:new TextEncoder().encode('Boot the HDI to start the HDD version of L Empereur. Game and save paths use A:. Initial SAVDATA.DAT and ALLBLANK.COM are inside the game directory. Select the included BMP font in the emulator.\r\n')});
  const output=path.join(__dirname,'../.tmp');fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'lempereur-installed.zip'),createZip(entries));
  console.log('29 FDI source files and 14 HDD patch results verified; MAIN matches kor-pc98-hdi and uses A:; original variants retained; initial save and ALLBLANK inside HDI; original disks/template unchanged. ZIP: .tmp/lempereur-installed.zip');
}
main().catch(error=>{console.error(error);process.exitCode=1;});

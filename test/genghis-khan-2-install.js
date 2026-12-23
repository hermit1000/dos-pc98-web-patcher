'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {prepare}=require('../src/image-install'),{HdiImage}=require('../src/hdi'),{applyVcdiff}=require('../src/vcdiff'),{createZip}=require('../src/zip');
const recipe=require('../packages/genghis-khan-2-pc98/install.json'),manifest=require('../packages/genghis-khan-2-pc98/manifest.json');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
async function main(){
  const source=process.argv[2];if(!source)throw Error('Usage: node test/genghis-khan-2-install.js <source-folder>');
  const readTemplate=info=>fs.readFileSync(path.join(__dirname,'..',info.source)),before=hash(readTemplate(recipe.template));
  const input=name=>{const bytes=fs.readFileSync(path.join(source,name));return {name:path.basename(name),size:bytes.length,arrayBuffer:async()=>bytes};};
  const names=fs.readdirSync(source).filter(n=>/\.hdm$/i.test(n)),files=names.map(input),originals=names.map(n=>hash(fs.readFileSync(path.join(source,n))));
  assert.equal(files.length,3);
  await assert.rejects(()=>prepare(files.filter(f=>!f.name.includes('User')),recipe,hash,readTemplate),/필요한 원본 파일/);
  await assert.rejects(()=>prepare(fs.readdirSync(path.join(source,'jpn-pc98')).map(n=>input('jpn-pc98/'+n)),recipe,hash,readTemplate),/필요한 원본 파일/);
  const {image}=await prepare([...files].reverse(),recipe,hash,readTemplate);
  for(const item of recipe.files){const entry=image.files.find(e=>e.path==='GK2/'+item.path);assert.ok(entry,item.path);assert.equal(hash(image.read(entry)),item.sha256);assert.deepEqual(Buffer.from(image.read(entry)),fs.readFileSync(path.join(source,'jpn-pc98',item.path)));}
  for(const target of manifest.targets){const e=image.files.find(e=>e.path==='GK2/'+target.path);assert.equal(hash(image.read(e)),target.originalSha256);image.write(e,applyVcdiff(image.read(e),fs.readFileSync(path.join(__dirname,'../packages/genghis-khan-2-pc98',target.patch)),target.patchedSize));assert.equal(hash(image.read(e)),target.patchedSha256);assert.deepEqual(Buffer.from(image.read(e)),fs.readFileSync(path.join(source,'kor-pc98',target.path)));}
  const entries=[];
  for(const asset of manifest.sharedAssets){const bytes=fs.readFileSync(path.join(__dirname,'..',asset.source));assert.equal(hash(bytes),asset.sha256);if(recipe.assetPaths[asset.id])image.putFile(recipe.assetPaths[asset.id],bytes);else entries.push({name:asset.fileName,data:bytes});}
  image.putVersion(image.files.find(e=>e.path==='GK2/MAIN.EXE'),new TextEncoder().encode(`Patch ${manifest.patchVersion}\r\n`));
  const reopened=new HdiImage(image.bytes);
  for(const item of recipe.files){const e=reopened.files.find(e=>e.path==='GK2/'+item.path);assert.ok(e,item.path);const save=item.path==='SAVEDATA'?manifest.sharedAssets.find(a=>a.fileName==='empty_SAVEDATA').sha256:null;assert.equal(hash(reopened.read(e)),save||manifest.targets.find(t=>t.path===item.path)?.patchedSha256||item.sha256);}
  assert.equal(hash(reopened.read(reopened.files.find(e=>e.path==='GK2/ALLBLANK.COM'))),manifest.sharedAssets.find(a=>a.fileName==='ALLBLANK.COM').sha256);
  const auto=new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='AUTOEXEC.BAT'))),launch=new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='GK2.BAT')));
  assert.ok(auto.endsWith('CALL A:\\GK2.BAT\r\n'));assert.equal(launch,recipe.launcherContent);
  assert.equal(hash(readTemplate(recipe.template)),before);names.forEach((n,i)=>assert.equal(hash(fs.readFileSync(path.join(source,n))),originals[i]));
  entries.unshift({name:'genghis-khan-2-korean.hdi',data:image.bytes});
  assert.ok(!entries.some(e=>['ALLBLANK.COM','empty_SAVEDATA'].includes(e.name)));
  entries.push({name:'PATCH-README.txt',data:new TextEncoder().encode('Boot the HDI to start GK2. Set gkhan2-BISCO.bmp as the emulator font. Initial save data is installed as GK2/SAVEDATA.\r\n')});
  const output=path.join(__dirname,'../.tmp');fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'genghis-khan-2-installed.zip'),createZip(entries));
  console.log('HDM-only installation: 21 source files verified, 4 patch results match kor-pc98; Japanese DOS filename preserved; initial SAVEDATA and ALLBLANK installed inside HDI only. ZIP: .tmp/genghis-khan-2-installed.zip');
}
main().catch(error=>{console.error(error);process.exitCode=1;});

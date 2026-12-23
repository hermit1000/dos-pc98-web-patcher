'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {prepare}=require('../src/image-install'),{HdiImage}=require('../src/hdi'),{applyVcdiff}=require('../src/vcdiff'),{createZip}=require('../src/zip');
const recipe=require('../packages/europe-sensen-pc98/install.json'),manifest=require('../packages/europe-sensen-pc98/manifest.json');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
async function main(){
  const source=process.argv[2];if(!source)throw Error('Usage: node test/europe-sensen-install.js <source-folder>');
  const readTemplate=info=>fs.readFileSync(path.join(__dirname,'..',info.source)),before=hash(readTemplate(recipe.template));
  const names=['A','B','C'].map(d=>`Europe Sensen (Disk ${d}).hdm`),files=names.map(name=>{const bytes=fs.readFileSync(path.join(source,name));return {name,size:bytes.length,arrayBuffer:async()=>bytes};}),originals=files.map(f=>fs.readFileSync(path.join(source,f.name))).map(hash);
  await assert.rejects(()=>prepare(files.slice(0,-1),recipe,hash,readTemplate),/필요한 원본 파일/);
  const {image}=await prepare([...files].reverse(),recipe,hash,readTemplate);
  for(const item of recipe.files){const e=image.files.find(e=>e.path==='EUROPE/'+item.path);assert.ok(e,item.path);assert.equal(hash(image.read(e)),item.sha256);}
  for(const t of manifest.targets){const e=image.files.find(e=>e.path==='EUROPE/'+t.path);assert.equal(hash(image.read(e)),t.originalSha256);image.write(e,applyVcdiff(image.read(e),fs.readFileSync(path.join(__dirname,'../packages/europe-sensen-pc98',t.patch)),t.patchedSize));assert.equal(hash(image.read(e)),t.patchedSha256);assert.deepEqual(Buffer.from(image.read(e)),fs.readFileSync(path.join(source,'kor-pc98',t.path)));}
  const entries=[];
  for(const a of manifest.sharedAssets){const bytes=fs.readFileSync(path.join(__dirname,'..',a.source));assert.equal(hash(bytes),a.sha256);if(recipe.assetPaths[a.id])image.putFile(recipe.assetPaths[a.id],bytes);else{assert.deepEqual(bytes,fs.readFileSync(path.join(source,a.fileName)));entries.push({name:a.fileName,data:bytes});}}
  image.putVersion(image.files.find(e=>e.path==='EUROPE/MAIN.EXE'),new TextEncoder().encode(`Patch ${manifest.patchVersion}\r\n`));
  const reopened=new HdiImage(image.bytes);
  for(const item of recipe.files){const e=reopened.files.find(e=>e.path==='EUROPE/'+item.path);assert.ok(e,item.path);assert.equal(hash(reopened.read(e)),manifest.targets.find(t=>t.path===item.path)?.patchedSha256||item.sha256);}
  for(const a of manifest.sharedAssets.filter(a=>recipe.assetPaths[a.id]))assert.equal(hash(reopened.read(reopened.files.find(e=>e.path===recipe.assetPaths[a.id]))),a.sha256);
  assert.equal(new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='EUROPE.BAT'))),recipe.launcherContent);
  assert.ok(new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='AUTOEXEC.BAT'))).endsWith('CALL A:\\EUROPE.BAT\r\n'));
  assert.equal(hash(readTemplate(recipe.template)),before);names.forEach((n,i)=>assert.equal(hash(fs.readFileSync(path.join(source,n))),originals[i]));
  entries.unshift({name:'europe-sensen-korean.hdi',data:image.bytes});assert.ok(!entries.some(e=>['ALLBLANK.COM','empty_SAVEDATA'].includes(e.name)));
  entries.push({name:'PATCH-README.txt',data:new TextEncoder().encode('Boot the HDI. EUROPE.BAT maps A:\\EUROPE to C:, then runs ALLBLANK.COM and KOEI.COM. Initial data is installed as SAVEDATA. Select one of the two included BMP fonts in the emulator.\r\n')});
  const output=path.join(__dirname,'../.tmp');fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'europe-sensen-installed.zip'),createZip(entries));
  console.log('31 source files and 6 patches verified; initial SAVEDATA and ALLBLANK inside HDI; 2 fonts outside HDI; C: launcher verified; originals/template unchanged. ZIP: .tmp/europe-sensen-installed.zip');
}
main().catch(error=>{console.error(error);process.exitCode=1;});

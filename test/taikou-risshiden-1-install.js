'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {prepare}=require('../src/image-install'),{HdiImage}=require('../src/hdi'),{applyVcdiff}=require('../src/vcdiff'),{createZip}=require('../src/zip');
const recipe=require('../packages/taikou-risshiden-1-pc98/install.json'),manifest=require('../packages/taikou-risshiden-1-pc98/manifest.json');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
async function main(){
  const source=process.argv[2];if(!source)throw Error('Usage: node test/taikou-risshiden-1-install.js <source-folder>');
  const readTemplate=info=>fs.readFileSync(path.join(__dirname,'..',info.source)),before=hash(readTemplate(recipe.template));
  const names=['A','B','C'].map(d=>`Taikou Risshiden [Set 2] (Disk ${d}).hdm`),files=names.map(name=>{const bytes=fs.readFileSync(path.join(source,name));return {name,size:bytes.length,arrayBuffer:async()=>bytes};}),originals=files.map(f=>fs.readFileSync(path.join(source,f.name))).map(hash);
  await assert.rejects(()=>prepare(files.slice(0,-1),recipe,hash,readTemplate),/필요한 원본 파일/);
  const {image}=await prepare([...files].reverse(),recipe,hash,readTemplate);
  for(const item of recipe.files){const e=image.files.find(e=>e.path==='TAIKOU1/'+item.path);assert.ok(e,item.path);assert.equal(hash(image.read(e)),item.sha256);}
  for(const t of manifest.targets){const e=image.files.find(e=>e.path==='TAIKOU1/'+t.path);assert.equal(hash(image.read(e)),t.originalSha256);image.write(e,applyVcdiff(image.read(e),fs.readFileSync(path.join(__dirname,'../packages/taikou-risshiden-1-pc98',t.patch)),t.patchedSize));assert.equal(hash(image.read(e)),t.patchedSha256);assert.deepEqual(Buffer.from(image.read(e)),fs.readFileSync(path.join(source,'kor-pc98',t.path)));}
  const entries=[];
  for(const a of manifest.sharedAssets){const bytes=fs.readFileSync(path.join(__dirname,'..',a.source));assert.equal(hash(bytes),a.sha256);if(recipe.assetPaths[a.id])image.putFile(recipe.assetPaths[a.id],bytes);else entries.push({name:a.fileName,data:bytes});}
  image.putVersion(image.files.find(e=>e.path==='TAIKOU1/MAIN.EXE'),new TextEncoder().encode(`Patch ${manifest.patchVersion}\r\n`));
  const reopened=new HdiImage(image.bytes);
  for(const item of recipe.files){const e=reopened.files.find(e=>e.path==='TAIKOU1/'+item.path);assert.ok(e,item.path);assert.equal(hash(reopened.read(e)),manifest.targets.find(t=>t.path===item.path)?.patchedSha256||item.sha256);assert.deepEqual(Buffer.from(reopened.read(e)),fs.readFileSync(path.join(source,'kor-pc98-dosbox-x',item.path)),item.path);}
  const initial=manifest.sharedAssets.find(a=>a.id==='taikou1-empty-save');
  assert.equal(hash(reopened.read(reopened.files.find(e=>e.path==='TAIKOU1/SAVE.DAT'))),initial.sha256);
  assert.equal(hash(reopened.read(reopened.files.find(e=>e.path==='TAIKOU1/ALLBLANK.COM'))),manifest.sharedAssets.find(a=>a.id==='taikou1-allblank').sha256);
  assert.equal(new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='TAIKOU1.BAT'))),recipe.launcherContent);
  assert.ok(new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='AUTOEXEC.BAT'))).endsWith('CALL A:\\TAIKOU1.BAT\r\n'));
  assert.equal(hash(readTemplate(recipe.template)),before);names.forEach((n,i)=>assert.equal(hash(fs.readFileSync(path.join(source,n))),originals[i]));
  entries.unshift({name:'taikou-risshiden-1-korean.hdi',data:image.bytes});assert.ok(!entries.some(e=>['ALLBLANK.COM','empty_SAVE.DAT'].includes(e.name)));
  entries.push({name:'PATCH-README.txt',data:new TextEncoder().encode('Boot the HDI. TAIKOU1.BAT runs ALLBLANK.COM then KOEI.COM. SAVE.DAT contains initial save data. Select taikou1-BISCO.bmp as the emulator font.\r\n')});
  const output=path.join(__dirname,'../.tmp');fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'taikou-risshiden-1-installed.zip'),createZip(entries));
  console.log('32 original HDM files and 11 patch results verified; initial SAVE.DAT and ALLBLANK installed inside HDI; originals/template unchanged. ZIP: .tmp/taikou-risshiden-1-installed.zip');
}
main().catch(error=>{console.error(error);process.exitCode=1;});

'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {prepare}=require('../src/image-install'),{HdiImage}=require('../src/hdi'),{applyVcdiff}=require('../src/vcdiff'),{createZip}=require('../src/zip');
const recipe=require('../packages/nobunaga-3-sengoku-pc98/install.json'),manifest=require('../packages/nobunaga-3-sengoku-pc98/manifest.json');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
async function main(){
  const source=process.argv[2];if(!source)throw Error('Usage: node test/nobunaga-3-install.js <source-folder>');
  const readTemplate=info=>fs.readFileSync(path.join(__dirname,'..',info.source)),before=hash(readTemplate(recipe.template));
  const names=['A','B'].map(d=>`Nobunaga no Yabou - Sengoku Gunyuuden [Set 1] (Disk ${d}).hdm`),files=names.map(name=>{const bytes=fs.readFileSync(path.join(source,name));return {name,size:bytes.length,arrayBuffer:async()=>bytes};}),originals=files.map(f=>fs.readFileSync(path.join(source,f.name))).map(hash);
  for(const file of files)await assert.rejects(()=>prepare([file],recipe,hash,readTemplate),/필요한 원본 파일/);
  const {image}=await prepare([...files].reverse(),recipe,hash,readTemplate);
  for(const item of recipe.files){const e=image.files.find(e=>e.path==='NB3/'+item.path);assert.ok(e,item.path);assert.equal(hash(image.read(e)),item.sha256);}
  for(const t of manifest.targets){const e=image.files.find(e=>e.path==='NB3/'+t.path);assert.equal(hash(image.read(e)),t.originalSha256);image.write(e,applyVcdiff(image.read(e),fs.readFileSync(path.join(__dirname,'../packages/nobunaga-3-sengoku-pc98',t.patch)),t.patchedSize));assert.equal(hash(image.read(e)),t.patchedSha256);assert.deepEqual(Buffer.from(image.read(e)),fs.readFileSync(path.join(source,'kor-pc98',t.path)));}
  const entries=[];
  for(const a of manifest.sharedAssets){const bytes=fs.readFileSync(path.join(__dirname,'..',a.source));assert.equal(hash(bytes),a.sha256);if(recipe.assetPaths[a.id])image.putFile(recipe.assetPaths[a.id],bytes);else{assert.deepEqual(bytes,fs.readFileSync(path.join(source,a.fileName)));entries.push({name:a.fileName,data:bytes});}}
  image.putVersion(image.files.find(e=>e.path==='NB3/MAIN.EXE'),new TextEncoder().encode(`Patch ${manifest.patchVersion}\r\n`));
  const reopened=new HdiImage(image.bytes),reference=new HdiImage(fs.readFileSync(path.join(source,'NB3-PC98-KOR.HDI')));
  for(const item of recipe.files){const e=reopened.files.find(e=>e.path==='NB3/'+item.path);assert.ok(e,item.path);assert.equal(hash(reopened.read(e)),manifest.targets.find(t=>t.path===item.path)?.patchedSha256||item.sha256);if(item.dosNameHex)assert.equal(Buffer.from(reopened.bytes.subarray(e.p,e.p+11)).toString('hex'),item.dosNameHex);}
  for(const a of manifest.sharedAssets.filter(a=>recipe.assetPaths[a.id]))assert.equal(hash(reopened.read(reopened.files.find(e=>e.path===recipe.assetPaths[a.id]))),a.sha256);
  assert.deepEqual(reopened.read(reopened.files.find(e=>e.path==='NB3/SAVEDATA.DAT')),reference.read(reference.files.find(e=>e.path==='NB3/SAVEDATA.DAT')));
  assert.equal(new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='NB3.BAT'))),'@ECHO OFF\r\nCD \\NB3\r\nNB3.COM\r\n');
  assert.ok(new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='AUTOEXEC.BAT'))).endsWith('CALL A:\\NB3.BAT\r\n'));
  assert.equal(hash(readTemplate(recipe.template)),before);names.forEach((n,i)=>assert.equal(hash(fs.readFileSync(path.join(source,n))),originals[i]));
  entries.unshift({name:'nobunaga-3-sengoku-korean.hdi',data:image.bytes});assert.ok(!entries.some(e=>e.name==='SAVEDATA_backup.DAT'||['NB3.COM','GRPDRV.EXE','OPED.EXE'].includes(e.name)));
  entries.push({name:'PATCH-README.txt',data:new TextEncoder().encode('Boot the HDI. NB3.BAT runs NB3.COM in NB3. Supporting executables and initial SAVEDATA.DAT are inside the HDI. Set nobu3-BISCO.bmp as the emulator font.\r\n')});
  const output=path.join(__dirname,'../.tmp');fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'nobunaga-3-installed.zip'),createZip(entries));
  console.log('20 HDM source files and 7 patch results verified; Japanese DOS filename preserved; helper executables and initial SAVEDATA inside HDI; originals/template unchanged. ZIP: .tmp/nobunaga-3-installed.zip');
}
main().catch(error=>{console.error(error);process.exitCode=1;});

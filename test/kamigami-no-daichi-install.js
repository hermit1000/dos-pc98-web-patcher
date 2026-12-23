'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {prepare}=require('../src/image-install'),{HdiImage}=require('../src/hdi'),{applyVcdiff}=require('../src/vcdiff'),{createZip}=require('../src/zip');
const recipe=require('../packages/kamigami-no-daichi-pc98/install.json'),manifest=require('../packages/kamigami-no-daichi-pc98/manifest.json');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
async function main(){
  const source=process.argv[2];if(!source)throw Error('Usage: node test/kamigami-no-daichi-install.js <source-folder>');
  const readTemplate=info=>fs.readFileSync(path.join(__dirname,'..',info.source)),before=hash(readTemplate(recipe.template));
  const names=fs.readdirSync(source).filter(n=>/\.fdi$/i.test(n)),files=names.map(name=>{const bytes=fs.readFileSync(path.join(source,name));return {name,size:bytes.length,arrayBuffer:async()=>bytes};}),originals=files.map(f=>fs.readFileSync(path.join(source,f.name))).map(hash);
  assert.equal(files.length,4);
  for(let i=0;i<files.length;i++)await assert.rejects(()=>prepare(files.filter((_,n)=>n!==i),recipe,hash,readTemplate),/필요한 원본 파일/);
  const {image}=await prepare([...files].reverse(),recipe,hash,readTemplate);
  for(const item of recipe.files){const e=image.files.find(e=>e.path==='KAMI/'+item.path);assert.ok(e,item.path);assert.equal(hash(image.read(e)),item.sha256);}
  for(const t of manifest.targets){const e=image.files.find(e=>e.path==='KAMI/'+t.path);assert.equal(hash(image.read(e)),t.originalSha256);image.write(e,applyVcdiff(image.read(e),fs.readFileSync(path.join(__dirname,'../packages/kamigami-no-daichi-pc98',t.patch)),t.patchedSize));assert.equal(hash(image.read(e)),t.patchedSha256);assert.deepEqual(Buffer.from(image.read(e)),fs.readFileSync(path.join(source,'kor-pc98',t.path)));}
  const entries=[];
  for(const a of manifest.sharedAssets){const bytes=fs.readFileSync(path.join(__dirname,'..',a.source));assert.equal(hash(bytes),a.sha256);if(recipe.assetPaths[a.id])image.putFile(recipe.assetPaths[a.id],bytes);else{if(hash(bytes)!==hash(fs.readFileSync(path.join(source,a.fileName))))console.log(`${a.fileName}: local reference differs; retaining the verified package font.`);entries.push({name:a.fileName,data:bytes});}}
  image.putVersion(image.files.find(e=>e.path==='KAMI/MAIN.EXE'),new TextEncoder().encode(`Patch ${manifest.patchVersion}\r\n`));
  const reopened=new HdiImage(image.bytes);
  for(const item of recipe.files){const e=reopened.files.find(e=>e.path==='KAMI/'+item.path);assert.ok(e,item.path);assert.equal(hash(reopened.read(e)),manifest.targets.find(t=>t.path===item.path)?.patchedSha256||item.sha256);}
  const savedata=reopened.files.find(e=>e.path==='KAMI/SAVEDATA.DAT');assert.equal(hash(reopened.read(savedata)),manifest.sharedAssets.find(a=>a.id==='kamigami-empty-save').sha256);
  assert.equal(reopened.files.find(e=>e.path==='KAMI/USERDISK.DIR').size,0);
  assert.equal(new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='KAMI.BAT'))),'@ECHO OFF\r\nCD \\KAMI\r\nKAMI.COM\r\n');
  assert.ok(new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='AUTOEXEC.BAT'))).endsWith('CALL A:\\KAMI.BAT\r\n'));
  assert.equal(hash(readTemplate(recipe.template)),before);names.forEach((n,i)=>assert.equal(hash(fs.readFileSync(path.join(source,n))),originals[i]));
  entries.unshift({name:'kamigami-no-daichi-korean.hdi',data:image.bytes});assert.ok(!entries.some(e=>e.name==='empty_SAVEDATA.DAT'));
  entries.push({name:'PATCH-README.txt',data:new TextEncoder().encode('Boot the HDI to start KAMI.COM. Initial SAVEDATA.DAT and USERDISK.DIR are installed inside KAMI. Select either BISCO.bmp or ThinDungGeunMo.bmp as the emulator font.\r\n')});
  const output=path.join(__dirname,'../.tmp');fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'kamigami-no-daichi-installed.zip'),createZip(entries));
  console.log('37 FDI source files and 8 patch results verified; initial SAVEDATA and empty USERDISK installed; 2 fonts provided; incomplete sets rejected; originals/template unchanged. ZIP: .tmp/kamigami-no-daichi-installed.zip');
}
main().catch(error=>{console.error(error);process.exitCode=1;});

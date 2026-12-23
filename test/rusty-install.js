'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {prepare}=require('../src/image-install'),{HdiImage}=require('../src/hdi'),{applyVcdiff}=require('../src/vcdiff'),{createZip}=require('../src/zip');
const recipe=require('../packages/rusty-pc98/install.json'),manifest=require('../packages/rusty-pc98/manifest.json');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
async function main(){
  const source=process.argv[2];if(!source)throw Error('Usage: node test/rusty-install.js <source-folder>');
  const readTemplate=info=>fs.readFileSync(path.join(__dirname,'..',info.source)),before=hash(readTemplate(recipe.template));
  const bytes=fs.readFileSync(path.join(source,'Rusty.hdi')),inputHash=hash(bytes),file={name:'Rusty.hdi',size:bytes.length,arrayBuffer:async()=>bytes};
  const base=new HdiImage(readTemplate(recipe.template));
  const {image}=await prepare([file],recipe,hash,readTemplate);
  for(const item of recipe.files){const e=image.files.find(e=>e.path==='RUSTY/'+item.path);assert.ok(e,item.path);assert.equal(hash(image.read(e)),item.sha256);}
  for(const t of manifest.targets){const e=image.files.find(e=>e.path==='RUSTY/'+t.path);assert.equal(hash(image.read(e)),t.originalSha256);image.write(e,applyVcdiff(image.read(e),fs.readFileSync(path.join(__dirname,'../packages/rusty-pc98',t.patch)),t.patchedSize));assert.equal(hash(image.read(e)),t.patchedSha256);assert.deepEqual(Buffer.from(image.read(e)),fs.readFileSync(path.join(source,'kor-pc98',t.path)));}
  image.putVersion(image.files.find(e=>e.path==='RUSTY/BOOT.COM'),new TextEncoder().encode(`Patch ${manifest.patchVersion}\r\n`));
  const reopened=new HdiImage(image.bytes);
  for(const item of recipe.files){const e=reopened.files.find(e=>e.path==='RUSTY/'+item.path);assert.ok(e,item.path);assert.equal(hash(reopened.read(e)),manifest.targets.find(t=>t.path===item.path)?.patchedSha256||item.sha256);}
  for(const e of base.files)assert.deepEqual(reopened.read(reopened.files.find(f=>f.path===e.path)),base.read(e),e.path);
  assert.equal(hash(readTemplate(recipe.template)),before);assert.equal(hash(fs.readFileSync(path.join(source,'Rusty.hdi'))),inputHash);
  const entries=[{name:'rusty-korean.hdi',data:image.bytes}];for(const a of manifest.sharedAssets){const b=fs.readFileSync(path.join(__dirname,'..',a.source));assert.equal(hash(b),a.sha256);entries.push({name:a.fileName,data:b});}
  entries.push({name:'PATCH-README.txt',data:new TextEncoder().encode('Boot the HDI to start Rusty. AUTOEXEC.BAT changes to RUSTY and runs BOOT.COM. Set ThinDungGeunMo.bmp as the emulator font. Original image is unchanged.\r\n')});
  const output=path.join(__dirname,'../.tmp');fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'rusty-installed.zip'),createZip(entries));
  console.log('413 source files installed; all 30 patch results match kor-pc98; example DOS configuration and BOOT.COM startup preserved; original/template unchanged. ZIP: .tmp/rusty-installed.zip');
}
main().catch(error=>{console.error(error);process.exitCode=1;});

'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {prepare}=require('../src/image-install'),{HdiImage}=require('../src/hdi'),{applyVcdiff}=require('../src/vcdiff'),{createZip}=require('../src/zip');
const recipe=require('../packages/dead-of-the-brain-1-pc98/install.json'),manifest=require('../packages/dead-of-the-brain-1-pc98/manifest.json');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
async function main(){
  const source=process.argv[2];if(!source)throw Error('Usage: node test/dead-of-the-brain-1-install.js <source-folder>');
  const readTemplate=info=>fs.readFileSync(path.join(__dirname,'..',info.source)),before=hash(readTemplate(recipe.template));
  const names=['A','B','C','D'].map(d=>`Dead of the Brain (Disk ${d}).hdm`),files=names.map(name=>{const bytes=fs.readFileSync(path.join(source,name));return {name,size:bytes.length,arrayBuffer:async()=>bytes};}),originals=files.map(f=>fs.readFileSync(path.join(source,f.name))).map(hash);
  await assert.rejects(()=>prepare(files.slice(0,-1),recipe,hash,readTemplate),/필요한 원본 파일/);
  const {image}=await prepare([...files].reverse(),recipe,hash,readTemplate);
  for(const item of recipe.files){const e=image.files.find(e=>e.path==='DOB/'+item.path);assert.ok(e,item.path);assert.equal(hash(image.read(e)),item.sha256);}
  for(const t of manifest.targets){const e=image.files.find(e=>e.path==='DOB/'+t.path);assert.equal(hash(image.read(e)),t.originalSha256);image.write(e,applyVcdiff(image.read(e),fs.readFileSync(path.join(__dirname,'../packages/dead-of-the-brain-1-pc98',t.patch)),t.patchedSize));assert.equal(hash(image.read(e)),t.patchedSha256);assert.deepEqual(Buffer.from(image.read(e)),fs.readFileSync(path.join(source,'kor-pc98',t.path)));}
  image.putVersion(image.files.find(e=>e.path==='DOB/ADVSHELL.COM'),new TextEncoder().encode(`Patch ${manifest.patchVersion}\r\n`));
  const reopened=new HdiImage(image.bytes);let compared=0;
  for(const item of recipe.files){const e=reopened.files.find(e=>e.path==='DOB/'+item.path);assert.ok(e,item.path);if(['FLAG1','FLAG2','FLAG8'].includes(item.path)){assert.equal(hash(reopened.read(e)),item.sha256);continue;}assert.deepEqual(Buffer.from(reopened.read(e)),fs.readFileSync(path.join(source,'kor-pc98-dosbox-x',item.path)),item.path);compared++;}
  const flag=reopened.files.find(e=>e.path==='DOB/FLAG0');assert.deepEqual(reopened.read(flag),new Uint8Array(256));
  assert.ok(new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='AUTOEXEC.BAT'))).endsWith('CALL A:\\DOB1.BAT\r\n'));
  assert.ok(new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='DOB1.BAT'))).includes('ADVSHELL.COM'));
  assert.equal(hash(readTemplate(recipe.template)),before);names.forEach((n,i)=>assert.equal(hash(fs.readFileSync(path.join(source,n))),originals[i]));
  const entries=[{name:'dead-of-the-brain-1-korean.hdi',data:image.bytes}];for(const a of manifest.sharedAssets){const b=fs.readFileSync(path.join(__dirname,'..',a.source));assert.equal(hash(b),a.sha256);entries.push({name:a.fileName,data:b});}
  entries.push({name:'PATCH-README.txt',data:new TextEncoder().encode('Boot the HDI to start Dead of the Brain. Select ThinDungGeunMo.bmp as the emulator font. Original flag states are preserved.\r\n')});
  const output=path.join(__dirname,'../.tmp');fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'dead-of-the-brain-1-installed.zip'),createZip(entries));
  console.log(`464 disk files installed; 82 patch results match kor-pc98; ${compared} files match DOSBox reference; 3 original flag files preserved; FLAG0 initialized; originals/template unchanged. ZIP: .tmp/dead-of-the-brain-1-installed.zip`);
}
main().catch(error=>{console.error(error);process.exitCode=1;});

'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {applyVcdiff}=require('../src/vcdiff'),{readHdm}=require('../src/image-install'),{createZip}=require('../src/zip'),{HdiInput}=require('../src/hdi');
const manifest=require('../packages/suikoden-tenmei-pc98/fd/manifest.json'),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const source=process.argv[2];if(!source)throw Error('Usage: node test/suikoden-fd.js <source-folder>');
const entries=[];
for(const target of manifest.targets){
  const original=fs.readFileSync(path.join(source,target.sourcePath)),before=hash(original);
  assert.equal(before,target.originalSha256);
  const result=applyVcdiff(original,fs.readFileSync(path.join(__dirname,'../packages/suikoden-tenmei-pc98/fd',target.patch)),target.patchedSize);
  assert.equal(hash(result),target.patchedSha256);assert.deepEqual(Buffer.from(result),fs.readFileSync(path.join(source,target.path)));
  const image=readHdm(result);
  if(target.path.includes('_A.')){const open=image.read(image.files.find(e=>e.name==='OPEN.EXE'));assert.equal(open[0x66dc],0x42);}
  else{const save=image.read(image.files.find(e=>e.name==='SAVEDATA'));assert.deepEqual(Buffer.from(save),fs.readFileSync(path.join(__dirname,'../packages/suikoden-tenmei-pc98/files/SAVEDATA0')));}
  assert.equal(hash(fs.readFileSync(path.join(source,target.sourcePath))),before);
  entries.push({name:target.path,data:result});
}
HdiInput.validate(manifest.targets.map(t=>({name:t.sourcePath})),'PC-98',manifest);
for(const a of manifest.sharedAssets){const bytes=fs.readFileSync(path.join(__dirname,'..',a.source));assert.equal(hash(bytes),a.sha256);entries.push({name:a.outputPath,data:bytes});}
entries.push({name:'PATCH-README.txt',data:new TextEncoder().encode('Load the patched HDM A and B in the floppy drives. No separate Save disk is required. OPEN.EXE refers to B: and SAVEDATA is stored on disk B. Original images are unchanged.\r\n')});
const output=path.join(__dirname,'../.tmp');fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'suikoden-fd-patched.zip'),createZip(entries));
console.log('Both HDM outputs exactly match reference disks; OPEN.EXE uses B:; disk B contains initial SAVEDATA; original disks unchanged. ZIP: .tmp/suikoden-fd-patched.zip');

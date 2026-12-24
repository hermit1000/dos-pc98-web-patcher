'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {prepare,readIso}=require('../src/cd-install'),{HdiImage}=require('../src/hdi'),{readHdm}=require('../src/image-install'),{applyVcdiff}=require('../src/vcdiff'),{createZip}=require('../src/zip');
const recipe=require('../games/necronomicon-cd-pc98/install.json'),manifest=require('../packages/necronomicon-cd-pc98/manifest.json'),game=require('../games/necronomicon-cd-pc98/game.json');
const source=process.argv[2];if(!source)throw Error('Usage: node test/necronomicon-cd-install.js <source-folder>');
const hash=b=>crypto.createHash('sha256').update(b instanceof ArrayBuffer?new Uint8Array(b):b).digest('hex');let readBytes=0;
function file(name){const full=path.join(source,name),size=fs.statSync(full).size;return{name:path.basename(full),size,arrayBuffer:async()=>new Uint8Array(fs.readFileSync(full)).buffer,slice:(a,b)=>({arrayBuffer:async()=>{const data=Buffer.alloc(b-a),fd=fs.openSync(full,'r');try{assert.equal(fs.readSync(fd,data,0,data.length,a),data.length);readBytes+=data.length;return new Uint8Array(data).buffer;}finally{fs.closeSync(fd);}}})};}
async function load(info){return new Uint8Array(fs.readFileSync(path.join(__dirname,'..',info.source)));}
(async()=>{
  assert.deepEqual(game.patchModes,['image-install','files']);
  const cd=file('cd/Necronomicon.img'),files=await readIso(cd);assert.equal(files.length,161);
  const base=fs.readFileSync(path.join(__dirname,'../assets/hdi/dos-base.hdi')),baseHash=hash(base);
  for(const variant of ['installed','original']){
    const input=file(`Necronomicon (CD Boot disk) [${variant}].hdm`),before=hash(await input.arrayBuffer());
    readBytes=0;const prepared=await prepare([input,cd],recipe,hash,load),image=prepared.image;
    for(const t of manifest.targets){const e=image.files.find(e=>e.path===(t.sourcePath||t.path));assert.ok(e,t.path);const bytes=image.read(e);assert.equal(hash(bytes),t.originalSha256,t.path);const patched=applyVcdiff(bytes,fs.readFileSync(path.join(__dirname,'../packages/necronomicon-cd-pc98',t.patch)),t.patchedSize);assert.equal(hash(patched),t.patchedSha256);image.write(e,patched);}
    image.putFile('FD/KPATCH.TXT',new TextEncoder().encode('Necronomicon CD '+manifest.patchVersion+'\r\n'));
    const output=await prepared.finish(new HdiImage(image.bytes));assert.equal(output.length,2);
    const fd=readHdm(output[0].data),hd=new HdiImage(output[1].data);
    const reference=readHdm(fs.readFileSync(path.join(source,'Necronomicon-cd-KOR-FD.hdm')));
    assert.equal(fd.files.length,reference.files.length);
    for(const e of reference.files)assert.equal(hash(fd.read(fd.files.find(x=>x.path===e.path))),hash(reference.read(e)),e.path);
    for(const e of recipe.expectedHd)assert.equal(hash(hd.read(hd.files.find(x=>x.path===e.path))),e.sha256,e.path);
    assert.equal(hash(await input.arrayBuffer()),before);assert.equal(hash(fs.readFileSync(path.join(__dirname,'../assets/hdi/dos-base.hdi'))),baseHash);
    assert.deepEqual(output[0].data.subarray(0,1024),new Uint8Array(fs.readFileSync(path.join(source,`Necronomicon (CD Boot disk) [${variant}].hdm`))).subarray(0,1024),'FD boot sector preserved');
    let free=0;const volume=hd.volumes[0];for(let n=2;n<volume.count+2;n++)if(hd.fat(volume,n)===0)free+=volume.clusterSize;
    assert.ok(free>3*1024*1024);assert.ok(readBytes<40*1024*1024,'audio tracks must not be loaded');
    const entries=[...output];for(const a of manifest.sharedAssets)entries.push({name:a.fileName,data:await load(a)});
    fs.mkdirSync(path.join(__dirname,'../.tmp'),{recursive:true});fs.writeFileSync(path.join(__dirname,`../.tmp/necronomicon-cd-${variant}-patched.zip`),createZip(entries));
    console.log(`${variant}: 159 patches verified, all 24 FD + 162 HDI reference files match; ${Math.round(free/1024)} KiB free; CD read ${Math.round(readBytes/1024)} KiB; original FD boot sector and source files preserved.`);
  }
  await assert.rejects(()=>prepare([cd],recipe,hash,load),/FD/);
  await assert.rejects(()=>prepare([file('Necronomicon (CD Boot disk) [installed].hdm')],recipe,hash,load),/CD/);
  console.log('Missing media rejected.');
})().catch(e=>{console.error(e);process.exitCode=1;});

'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {prepare}=require('../src/cd-install'),{HdiImage}=require('../src/hdi'),{readHdm}=require('../src/image-install'),{applyVcdiff}=require('../src/vcdiff'),{createZip}=require('../src/zip');
const recipe=require('../games/ballade-for-maria-cd-pc98/install.json'),manifest=require('../packages/ballade-for-maria-cd-pc98/manifest.json'),game=require('../games/ballade-for-maria-cd-pc98/game.json');
const source=process.argv[2];if(!source)throw Error('Usage: node test/ballade-cd-install.js <source-folder>');
const hash=b=>crypto.createHash('sha256').update(b instanceof ArrayBuffer?new Uint8Array(b):b).digest('hex');let readBytes=0;
function file(name){const full=path.join(source,name),size=fs.statSync(full).size;return{name:path.basename(full),size,arrayBuffer:async()=>new Uint8Array(fs.readFileSync(full)).buffer,slice:(a,b)=>({arrayBuffer:async()=>{const data=Buffer.alloc(b-a),fd=fs.openSync(full,'r');try{assert.equal(fs.readSync(fd,data,0,data.length,a),data.length);readBytes+=data.length;return new Uint8Array(data).buffer;}finally{fs.closeSync(fd);}}})};}
async function load(info){return new Uint8Array(fs.readFileSync(path.join(__dirname,'..',info.source)));}
(async()=>{
  assert.deepEqual(game.patchModes,['image-install','files']);assert.equal(manifest.targets.length,46);
  const cdName=fs.readdirSync(path.join(source,'cd')).find(n=>/\.img$/i.test(n));assert.ok(cdName);
  const cd=file('cd/'+cdName),input=file('Ballade for Maria (Maria ni Sasageru Ballade) (CD Boot disk).hdm'),before=hash(await input.arrayBuffer());
  const prepared=await prepare([input,cd],recipe,hash,load),image=prepared.image;
  for(const t of manifest.targets){const e=image.files.find(e=>e.path===(t.sourcePath||t.path));assert.ok(e,t.path);const bytes=image.read(e);assert.equal(hash(bytes),t.originalSha256,t.path);assert.equal(hash(bytes),hash(fs.readFileSync(path.join(source,'jpn-pc98-cd',t.sourcePath||t.path))));const patched=applyVcdiff(bytes,fs.readFileSync(path.join(__dirname,'../packages/ballade-for-maria-cd-pc98',t.patch)),t.patchedSize);assert.equal(hash(patched),t.patchedSha256);assert.equal(hash(patched),hash(fs.readFileSync(path.join(source,'kor-pc98-cd',t.path))),t.path);image.write(e,patched);}
  const version=new TextEncoder().encode('Ballade for Maria CD '+manifest.patchVersion+'\r\n');image.putFile('FD/KPATCH.TXT',version);
  const output=await prepared.finish(new HdiImage(image.bytes));assert.deepEqual(output.map(e=>e.name),['Ballade-cd-KOR-FD.hdm','ballade-cd-KOR-HD.hdi']);
  const fd=readHdm(output[0].data),hd=new HdiImage(output[1].data),reference=readHdm(fs.readFileSync(path.join(source,'Ballade-cd-KOR-FD.hdm')));
  assert.equal(fd.files.length,reference.files.length);for(const e of reference.files)assert.equal(hash(fd.read(fd.files.find(x=>x.path===e.path))),hash(reference.read(e)),e.path);
  for(const e of recipe.expectedHd)assert.equal(hash(hd.read(hd.files.find(x=>x.path===e.path))),e.sha256,e.path);
  assert.deepEqual(hd.read(hd.files.find(e=>e.path==='KPATCH.TXT')),version);
  assert.equal(hash(await input.arrayBuffer()),before);assert.deepEqual(output[0].data.subarray(0,1024),new Uint8Array(await input.arrayBuffer()).subarray(0,1024));
  const template=new HdiImage(await load(recipe.template));for(const e of template.files){const out=hd.files.find(x=>x.path===e.path);assert.equal(hash(hd.read(out)),hash(template.read(e)),e.path);assert.equal(hd.bytes[out.p+11],template.bytes[e.p+11]);}
  let free=0;const volume=hd.volumes[0];for(let n=2;n<volume.count+2;n++)if(hd.fat(volume,n)===0)free+=volume.clusterSize;
  assert.ok(free>16*1024*1024);assert.ok(readBytes<24*1024*1024,'audio tracks must not be loaded');
  const entries=[...output];for(const a of manifest.sharedAssets){const bytes=await load(a);assert.equal(hash(bytes),a.sha256);assert.equal(hash(fs.readFileSync(path.join(source,a.fileName))),a.sha256);entries.push({name:a.fileName,data:bytes});}
  entries.push({name:'PATCH-README.txt',data:new TextEncoder().encode('Boot the patched FD. Connect the patched HDI as C: and keep the original CD connected. Configure ballade-ThinDungGeunMo.bmp in the emulator. Originals are unchanged.\r\n')});
  fs.mkdirSync(path.join(__dirname,'../.tmp'),{recursive:true});fs.writeFileSync(path.join(__dirname,'../.tmp/ballade-cd-patched.zip'),createZip(entries));
  await assert.rejects(()=>prepare([cd],recipe,hash,load),/FD/);await assert.rejects(()=>prepare([input],recipe,hash,load),/CD/);
  console.log(`46 patches verified; all 26 FD + 47 HDI reference files match; ${Math.round(free/1024)} KiB free; CD read ${Math.round(readBytes/1024)} KiB; original FD/boot sector and shared template files preserved. ZIP: .tmp/ballade-cd-patched.zip`);
})().catch(e=>{console.error(e);process.exitCode=1;});

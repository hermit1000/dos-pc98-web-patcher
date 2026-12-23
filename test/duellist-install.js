'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const assert=require('node:assert/strict');
const {prepare:prepareImages,readHdm}=require('../src/image-install');
const prepare=(files,recipe,hash)=>prepareImages(files,recipe,hash,info=>fs.readFileSync(path.join(__dirname,'..',info.source)));
const {HdiImage}=require('../src/hdi');
const {applyVcdiff}=require('../src/vcdiff');
const {createZip}=require('../src/zip');
const recipe=require('../packages/queen-of-duellist-powerup-pc98/install.json');
const manifest=require('../packages/queen-of-duellist-powerup-pc98/manifest.json');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
async function main(){
  const source=process.argv[2];
  if(!source)throw Error('Usage: node test/duellist-install.js <source-folder>');
  const names=[...recipe.disks.map(d=>d.label),'duallist-PC98-neko-example.hdi'];
  const files=names.map(name=>{const bytes=fs.readFileSync(path.join(source,name));return {name,size:bytes.length,arrayBuffer:async()=>bytes};});
  const originals=new Map(names.map(n=>[n,hash(fs.readFileSync(path.join(source,n)))]));
  await assert.rejects(()=>prepare([],recipe,hash),/필요한 원본 파일/);
  await prepare([...files,files[0]],recipe,hash);
  const sources=new Map();
  for(const disk of recipe.disks)sources.set(disk.id,readHdm(fs.readFileSync(path.join(source,disk.label))));
  const extracted=recipe.files.map(item=>{
    const disk=sources.get(item.disk),entry=disk.files.find(e=>e.path===item.source),bytes=disk.read(entry);
    return {name:item.source,size:bytes.length,arrayBuffer:async()=>bytes};
  });
  const loose=await prepare(extracted,recipe,hash);
  assert.equal(loose.image.files.filter(e=>e.path.startsWith('DUEL/')).length,174);
  const changed=Buffer.from(await files[0].arrayBuffer());changed[1000]^=1;
  await prepare([{name:'renamed.hdm',size:changed.length,arrayBuffer:async()=>changed},...files.slice(1,-1)],recipe,hash);
  const template=fs.readFileSync(path.join(__dirname,'..',recipe.template.source));
  const templateHash=hash(template);
  const base=new HdiImage(template);
  assert.ok(!base.files.some(e=>e.path.startsWith('DUEL/')));
  const generic=new HdiImage(await files.at(-1).arrayBuffer());
  const startup=new TextEncoder().encode('@ECHO OFF\r\nPATH=A:\\DOS\r\n\x1a');
  generic.putFile('AUTOEXEC.BAT',startup);
  const genericFile={name:'base.hdi',size:generic.bytes.length,arrayBuffer:async()=>generic.bytes};
  const autoInstalled=await prepare([...files.slice(0,-1),genericFile],{...recipe,template:undefined},hash);
  const startupResult=new TextDecoder().decode(autoInstalled.image.read(autoInstalled.image.files.find(e=>e.path==='AUTOEXEC.BAT')));
  assert.equal(startupResult,'@ECHO OFF\r\nPATH=A:\\DOS\r\nCALL A:\\DUEL.BAT\r\n');
  const {image}=await prepare([...files.slice(0,-1)].reverse(),recipe,hash);
  for(const t of manifest.targets){const e=image.files.find(e=>e.path==='DUEL/'+t.path);assert.equal(hash(image.read(e)),t.originalSha256,t.path);const bytes=applyVcdiff(image.read(e),fs.readFileSync(path.join(__dirname,'../packages/queen-of-duellist-powerup-pc98',t.patch)),t.patchedSize);image.write(e,bytes);assert.equal(hash(image.read(e)),t.patchedSha256);}
  image.putVersion(image.files.find(e=>e.path==='DUEL/DUEL.EXE'),new TextEncoder().encode(`Patch ${manifest.patchVersion}\r\n`));
  const reopened=new HdiImage(image.bytes);
  const references=fs.readdirSync(path.join(source,'kor-pc98-dosbox-x'));
  for(const name of references){const entry=reopened.files.find(e=>e.path==='DUEL/'+name);assert.ok(entry,name);assert.deepEqual(Buffer.from(reopened.read(entry)),fs.readFileSync(path.join(source,'kor-pc98-dosbox-x',name)),name);}
  for(const e of base.files){
    const output=reopened.read(reopened.files.find(f=>f.path===e.path));
    if(e.path==='AUTOEXEC.BAT')assert.ok(new TextDecoder().decode(output).endsWith('CALL A:\\DUEL.BAT\r\n'));
    else if(e.path==='CONFIG.SYS' && recipe.disableVirtual86){
      const config=new TextDecoder().decode(output);
      assert.ok(config.includes('DOS=LOW'));
      assert.ok(!config.split(/\r?\n/).some(line=>/^\s*DEVICE(?:HIGH)?=.*\\(?:VEM486|VEMEMM|EMM386)\./i.test(line)));
    }else assert.deepEqual(output,base.read(e),e.path);
  }
  assert.equal(hash(fs.readFileSync(path.join(__dirname,'..',recipe.template.source))),templateHash);
  await assert.rejects(()=>prepareImages(files.slice(0,-1),recipe,hash,()=>new Uint8Array(8)),/템플릿 검증/);
  for(const [name,digest] of originals)assert.equal(hash(fs.readFileSync(path.join(source,name))),digest);
  const entries=[{name:'duellist-powerup-korean.hdi',data:image.bytes}];
  for(const asset of manifest.sharedAssets){const bytes=fs.readFileSync(path.join(__dirname,'..',asset.source));assert.equal(hash(bytes),asset.sha256);entries.push({name:asset.fileName,data:bytes});}
  entries.push({name:'PATCH-README.txt',data:new TextEncoder().encode('Run A:\\DUEL.BAT in the emulator. Select the BMP as the emulator font. Original images are unchanged.\r\n')});
  const output=path.join(__dirname,'../.tmp');fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'duellist-powerup-installed.zip'),createZip(entries));
  console.log(`${references.length} reference files match; ${base.files.length} base files preserved; all input images unchanged. ZIP: .tmp/duellist-powerup-installed.zip`);
}
main().catch(error=>{console.error(error);process.exitCode=1;});

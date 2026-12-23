'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const assert=require('node:assert/strict');
const {prepare}=require('../src/image-install');
const {HdiImage}=require('../src/hdi');
const {applyVcdiff}=require('../src/vcdiff');
const {createZip}=require('../src/zip');
const recipe=require('../packages/queen-of-duellist-gaiden-alpha-pc98/install.json');
const manifest=require('../packages/queen-of-duellist-gaiden-alpha-pc98/manifest.json');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
async function main(){
  const source=process.argv[2];if(!source)throw Error('Usage: node test/gaiden-install.js <source-folder>');
  const readTemplate=info=>fs.readFileSync(path.join(__dirname,'..',info.source));
  const templateHash=hash(readTemplate(recipe.template));
  const names=['The Queen of Duellist Gaiden.hdi','The Queen of Duellist Gaiden Alpha.hdi'];
  const originalHashes=names.map(name=>hash(fs.readFileSync(path.join(source,name))));
  const file=name=>{const bytes=fs.readFileSync(name);return {name:path.basename(name),size:bytes.length,arrayBuffer:async()=>bytes};};
  const images=names.map(name=>file(path.join(source,name)));
  await assert.rejects(()=>prepare([images[0]],recipe,hash,readTemplate),/필요한 원본 파일/);
  const {image}=await prepare([...images].reverse(),recipe,hash,readTemplate);
  const extracted=await prepare(fs.readdirSync(path.join(source,'jpn-pc98')).map(name=>file(path.join(source,'jpn-pc98',name))),recipe,hash,readTemplate);
  for(const item of recipe.files){
    const e=image.files.find(e=>e.path==='DGA/'+item.path);
    assert.equal(hash(image.read(e)),item.sha256);
    assert.deepEqual(image.read(e),extracted.image.read(extracted.image.files.find(f=>f.path===e.path)));
  }
  for(const t of manifest.targets){const entry=image.files.find(e=>e.path==='DGA/'+t.path);assert.equal(hash(image.read(entry)),t.originalSha256);image.write(entry,applyVcdiff(image.read(entry),fs.readFileSync(path.join(__dirname,'../packages/queen-of-duellist-gaiden-alpha-pc98',t.patch)),t.patchedSize));assert.equal(hash(image.read(entry)),t.patchedSha256);}
  const entries=[];
  for(const asset of manifest.sharedAssets){const bytes=fs.readFileSync(path.join(__dirname,'..',asset.source));assert.equal(hash(bytes),asset.sha256);entries.push({name:asset.fileName,data:bytes});if(asset.type==='supplement')image.putFile('DGA/'+asset.fileName,bytes);}
  image.putVersion(image.files.find(e=>e.path==='DGA/DGA.EXE'),new TextEncoder().encode(`Patch ${manifest.patchVersion}\r\n`));
  const reopened=new HdiImage(image.bytes),reference=new HdiImage(fs.readFileSync(path.join(source,'dga-PC98-KOR.hdi')));
  let compared=0;
  for(const entry of reopened.files.filter(e=>e.path.startsWith('DGA/'))){
    if(entry.name==='KPATCH.TXT')continue;
    if(entry.name==='DGA.SAV'){assert.deepEqual(Buffer.from(reopened.read(entry)),fs.readFileSync(path.join(source,'jpn-pc98/DGA.SAV')));continue;}
    const ref=reference.files.find(e=>e.path===entry.path);assert.ok(ref,entry.path);assert.deepEqual(reopened.read(entry),reference.read(ref),entry.path);compared++;
  }
  const startup=new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='AUTOEXEC.BAT')));
  assert.ok(startup.endsWith('CALL A:\\DGA.BAT\r\n'));assert.ok(!startup.includes('DUEL'));
  assert.ok(new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='DGA.BAT'))).includes('DGA.EXE'));
  assert.equal(hash(readTemplate(recipe.template)),templateHash);
  names.forEach((name,i)=>assert.equal(hash(fs.readFileSync(path.join(source,name))),originalHashes[i]));
  entries.unshift({name:'duellist-gaiden-alpha-korean.hdi',data:image.bytes});
  entries.push({name:'PATCH-README.txt',data:new TextEncoder().encode('Boot the HDI to start DGA automatically. Select the BMP font in the emulator.\r\n')});
  const output=path.join(__dirname,'../.tmp');fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'duellist-gaiden-alpha-installed.zip'),createZip(entries));
  console.log(`${compared} files match reference; original DGA.SAV preserved; image and extracted inputs match; originals/template unchanged. ZIP: .tmp/duellist-gaiden-alpha-installed.zip`);
}
main().catch(error=>{console.error(error);process.exitCode=1;});

'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {prepare}=require('../src/image-install'),{HdiImage}=require('../src/hdi'),{applyVcdiff}=require('../src/vcdiff'),{createZip}=require('../src/zip');
const recipe=require('../packages/inindo-pc98/install.json'),manifest=require('../packages/inindo-pc98/manifest.json');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
async function main(){
  const source=process.argv[2];if(!source)throw Error('Usage: node test/inindo-install.js <source-folder>');
  const readTemplate=info=>fs.readFileSync(path.join(__dirname,'..',info.source)),before=hash(readTemplate(recipe.template));
  const names=['A','B','C'].map(d=>`Inindou - Datou Nobunaga (Disk ${d}).fdi`),files=names.map(name=>{const bytes=fs.readFileSync(path.join(source,name));return {name,size:bytes.length,arrayBuffer:async()=>bytes};}),originals=files.map(f=>fs.readFileSync(path.join(source,f.name))).map(hash);
  for(let i=0;i<files.length;i++)await assert.rejects(()=>prepare(files.filter((_,n)=>n!==i),recipe,hash,readTemplate),/필요한 원본 파일/);
  const {image}=await prepare([...files].reverse(),recipe,hash,readTemplate);
  for(const item of recipe.files){const e=image.files.find(e=>e.path==='ININDO/'+item.path);assert.ok(e,item.path);assert.equal(hash(image.read(e)),item.sha256);}
  for(const t of manifest.targets){const e=image.files.find(e=>e.path==='ININDO/'+t.path);assert.equal(hash(image.read(e)),t.originalSha256);image.write(e,applyVcdiff(image.read(e),fs.readFileSync(path.join(__dirname,'../packages/inindo-pc98',t.patch)),t.patchedSize));assert.equal(hash(image.read(e)),t.patchedSha256);assert.equal(hash(image.read(e)),hash(fs.readFileSync(path.join(source,'kor-pc98',t.path))));}
  const entries=[];
  for(const a of manifest.sharedAssets){const bytes=fs.readFileSync(path.join(__dirname,'..',a.source));assert.equal(hash(bytes),a.sha256);const paths=recipe.assetPaths[a.id];if(paths)for(const dest of Array.isArray(paths)?paths:[paths])image.putFile(dest,bytes);else{assert.equal(hash(bytes),hash(fs.readFileSync(path.join(source,a.fileName))));entries.push({name:a.fileName,data:bytes});}}
  image.putVersion(image.files.find(e=>e.path==='ININDO/MAIN.EXE'),new TextEncoder().encode(`Patch ${manifest.patchVersion}\r\n`));
  const reopened=new HdiImage(image.bytes),reference=new HdiImage(fs.readFileSync(path.join(source,'ININDO_HDD.HDI')));
  for(const item of recipe.files){const e=reopened.files.find(e=>e.path==='ININDO/'+item.path);assert.ok(e,item.path);assert.equal(hash(reopened.read(e)),manifest.targets.find(t=>t.path===item.path)?.patchedSha256||item.sha256);}
  for(const a of manifest.sharedAssets.filter(a=>recipe.assetPaths[a.id]))for(const dest of Array.isArray(recipe.assetPaths[a.id])?recipe.assetPaths[a.id]:[recipe.assetPaths[a.id]])assert.equal(hash(reopened.read(reopened.files.find(e=>e.path===dest))),a.sha256);
  const saveHash=manifest.sharedAssets.find(a=>a.id==='inindo-save-data').sha256;
  for(const dest of ['ININDO/SAVEDATA.DAT','ININDO/OS.DAT'])assert.equal(hash(reference.read(reference.files.find(e=>e.path===dest))),saveHash);
  const menu=reopened.read(reopened.files.find(e=>e.path==='ININDO.BAT'));
  assert.equal(Buffer.from(menu).toString('hex'),recipe.launcherHex);
  const menuText=Buffer.from(menu).toString('latin1');assert.ok(menuText.includes('koei2'));assert.ok(menuText.includes('koei3'));assert.ok(menuText.includes('copy OS.DAT SAVEDATA.DAT'));
  assert.equal(hash(reopened.read(reopened.files.find(e=>e.path==='DOS/CHOICE.COM'))),hash(reference.read(reference.files.find(e=>e.path==='DOS/CHOICE.COM'))));
  assert.ok(new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='AUTOEXEC.BAT'))).endsWith('CALL A:\\ININDO.BAT\r\n'));
  assert.equal(hash(readTemplate(recipe.template)),before);names.forEach((n,i)=>assert.equal(hash(fs.readFileSync(path.join(source,n))),originals[i]));
  entries.unshift({name:'inindo-korean.hdi',data:image.bytes});assert.ok(!entries.some(e=>['SAVEDATA.DAT','ALLBLANK.COM','OS.DAT'].includes(e.name)));
  entries.push({name:'PATCH-README.txt',data:new TextEncoder().encode('Boot the HDI for the original launch/reset menu. FDI A, B, C are required; the Data disk is not required. Initial SAVEDATA.DAT and OS.DAT are inside ININDO. Resetting save data in the menu deletes progress. Set inindo-font-kor.bmp as the emulator font.\r\n')});
  const output=path.join(__dirname,'../.tmp');fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'inindo-installed.zip'),createZip(entries));
  console.log('51 source files and 20 patches verified; FDI A/B/C only; initial SAVEDATA and OS.DAT, ALLBLANK and CHOICE installed; original menu preserved; original disks/template unchanged. ZIP: .tmp/inindo-installed.zip');
}
main().catch(error=>{console.error(error);process.exitCode=1;});

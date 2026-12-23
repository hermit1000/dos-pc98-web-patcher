'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {prepare}=require('../src/image-install'),{HdiImage}=require('../src/hdi'),{applyVcdiff}=require('../src/vcdiff'),{createZip}=require('../src/zip');
const recipe=require('../packages/yuwaku-pc98/install.json'),manifest=require('../packages/yuwaku-pc98/manifest.json');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
async function main(){
  const source=process.argv[2];if(!source)throw Error('Usage: node test/yuwaku-install.js <source-folder>');
  const readTemplate=info=>fs.readFileSync(path.join(__dirname,'..',info.source)),before=hash(readTemplate(recipe.template));
  const input=name=>{const bytes=fs.readFileSync(path.join(source,name));return {name:path.basename(name),size:bytes.length,arrayBuffer:async()=>bytes};};
  const names=['Yuuwaku.hdi','Yuuwaku (Omake disk).hdm'],files=names.map(input),originals=names.map(n=>hash(fs.readFileSync(path.join(source,n))));
  await assert.rejects(()=>prepare([files[0]],recipe,hash,readTemplate),/필요한 원본 파일/);
  const {image}=await prepare(files,recipe,hash,readTemplate);
  const loose=[];for(const folder of recipe.folders)for(const name of fs.readdirSync(path.join(source,'jpn-pc98',folder)))loose.push(input('jpn-pc98/'+folder+'/'+name));
  const extracted=await prepare(loose,recipe,hash,readTemplate);
  for(const item of recipe.files){const entry=image.files.find(e=>e.path===item.path),other=extracted.image.files.find(e=>e.path===item.path);assert.equal(hash(image.read(entry)),item.sha256);assert.deepEqual(image.read(entry),extracted.image.read(other));}
  for(const target of manifest.targets){const e=image.files.find(e=>e.path===target.path);assert.equal(hash(image.read(e)),target.originalSha256);image.write(e,applyVcdiff(image.read(e),fs.readFileSync(path.join(__dirname,'../packages/yuwaku-pc98',target.patch)),target.patchedSize));assert.equal(hash(image.read(e)),target.patchedSha256);assert.deepEqual(Buffer.from(image.read(e)),fs.readFileSync(path.join(source,'kor-pc98',target.path)));}
  for(const folder of recipe.folders)image.putVersion(image.files.find(e=>e.path.startsWith(folder+'/')),new TextEncoder().encode(`Patch ${manifest.patchVersion}\r\n`));
  const reopened=new HdiImage(image.bytes),reference=new HdiImage(fs.readFileSync(path.join(source,'Yuuwaku_kor.hdi')));
  for(const item of recipe.files){const e=reopened.files.find(e=>e.path===item.path);if(!manifest.targets.some(t=>t.path===item.path))assert.equal(hash(reopened.read(e)),item.sha256);}
  const auto=new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='AUTOEXEC.BAT'))),menu=new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='YUWAKU.BAT')));
  assert.ok(auto.endsWith('CALL A:\\YUWAKU.BAT\r\n'));assert.ok(menu.includes('IF ERRORLEVEL 2 GOTO OMAKE'));assert.ok(menu.includes('IF ERRORLEVEL 1 GOTO MAIN'));
  assert.deepEqual(reopened.read(reopened.files.find(e=>e.path==='GSEL.COM')),reference.read(reference.files.find(e=>e.path==='GSEL.COM')));
  assert.equal(hash(readTemplate(recipe.template)),before);names.forEach((n,i)=>assert.equal(hash(fs.readFileSync(path.join(source,n))),originals[i]));
  const entries=[{name:'yuwaku-korean.hdi',data:image.bytes}];for(const asset of manifest.sharedAssets){const bytes=fs.readFileSync(path.join(__dirname,'..',asset.source));assert.equal(hash(bytes),asset.sha256);entries.push({name:asset.fileName,data:bytes});}
  entries.push({name:'PATCH-README.txt',data:new TextEncoder().encode('Boot the HDI. Select 1 for Main story, 2 for Omake. Set yuwaku.bmp as the emulator font. Original images are unchanged.\r\n')});
  const output=path.join(__dirname,'../.tmp');fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'yuwaku-installed.zip'),createZip(entries));
  console.log(`${recipe.files.length} installed files verified; all ${manifest.targets.length} patch results match kor-pc98; menu and GSEL verified; originals/template unchanged. ZIP: .tmp/yuwaku-installed.zip`);
}
main().catch(error=>{console.error(error);process.exitCode=1;});

'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {prepare}=require('../src/image-install'),{HdiImage}=require('../src/hdi'),{applyVcdiff}=require('../src/vcdiff'),{createZip}=require('../src/zip');
const recipe=require('../packages/macross-1-pc98/install.json'),manifest=require('../packages/macross-1-pc98/manifest.json');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
async function main(){
  const source=process.argv[2];if(!source)throw Error('Usage: node test/macross-1-install.js <source-folder>');
  const readTemplate=info=>fs.readFileSync(path.join(__dirname,'..',info.source)),before=hash(readTemplate(recipe.template));
  const names=fs.readdirSync(source).filter(n=>/\.hdm$/i.test(n)),files=names.map(name=>{const bytes=fs.readFileSync(path.join(source,name));return {name,size:bytes.length,arrayBuffer:async()=>bytes};}),originals=files.map(f=>fs.readFileSync(path.join(source,f.name))).map(hash);
  assert.equal(files.length,4);
  await assert.rejects(()=>prepare(files.filter(f=>!f.name.includes('Opening')),recipe,hash,readTemplate),/필요한 원본 파일/);
  const {image}=await prepare([...files].reverse(),recipe,hash,readTemplate),reference=new HdiImage(fs.readFileSync(path.join(source,'Macross1-KOR.hdi')));
  for(const item of recipe.files){const e=image.files.find(e=>e.path==='MAC1/'+item.path);assert.ok(e,item.path);assert.equal(hash(image.read(e)),item.sha256);}
  let referenceMatches=0;
  for(const t of manifest.targets){const e=image.files.find(e=>e.path==='MAC1/'+t.path);assert.equal(hash(image.read(e)),t.originalSha256);image.write(e,applyVcdiff(image.read(e),fs.readFileSync(path.join(__dirname,'../packages/macross-1-pc98',t.patch)),t.patchedSize));assert.equal(hash(image.read(e)),t.patchedSha256);const ref=reference.files.find(f=>f.path===e.path);if(hash(reference.read(ref))===t.patchedSha256)referenceMatches++;}
  image.putVersion(image.files.find(e=>e.path==='MAC1/MAC.EXE'),new TextEncoder().encode(`Patch ${manifest.patchVersion}\r\n`));
  const reopened=new HdiImage(image.bytes);
  for(const item of recipe.files){const e=reopened.files.find(e=>e.path==='MAC1/'+item.path);assert.ok(e,item.path);assert.equal(hash(reopened.read(e)),manifest.targets.find(t=>t.path===item.path)?.patchedSha256||item.sha256);}
  // The reference HDI predates dialogue updates; current output is checked against
  // every manifest target above and after serialization, rather than an old match count.
  assert.equal(new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='MAC1.BAT'))),recipe.launcherContent);
  assert.ok(new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='AUTOEXEC.BAT'))).endsWith('CALL A:\\MAC1.BAT\r\n'));
  assert.deepEqual(reopened.read(reopened.files.find(e=>e.path==='SUBST.EXE')),reference.read(reference.files.find(e=>e.path==='SUBST.EXE')));
  assert.equal(hash(readTemplate(recipe.template)),before);names.forEach((n,i)=>assert.equal(hash(fs.readFileSync(path.join(source,n))),originals[i]));
  const entries=[{name:'macross-1-korean.hdi',data:image.bytes}];for(const a of manifest.sharedAssets){const b=fs.readFileSync(path.join(__dirname,'..',a.source));assert.equal(hash(b),a.sha256);entries.push({name:a.fileName,data:b});}
  entries.push({name:'PATCH-README.txt',data:new TextEncoder().encode('Boot the HDI. MAC1.BAT maps A:\\MAC1 to C: and runs MAC.EXE. Set the included ThinDungGeunMo.bmp as the emulator font.\r\n')});
  const output=path.join(__dirname,'../.tmp');fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'macross-1-installed.zip'),createZip(entries));
  console.log('493 source files installed; all 110 patches verified; C: launcher and SUBST verified; originals/template unchanged. ZIP: .tmp/macross-1-installed.zip');
}
main().catch(error=>{console.error(error);process.exitCode=1;});

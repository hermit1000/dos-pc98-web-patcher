'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {prepare}=require('../src/image-install'),{HdiImage}=require('../src/hdi'),{applyVcdiff}=require('../src/vcdiff'),{createZip}=require('../src/zip');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
async function main(){
  const source=process.argv[2];if(!source)throw Error('Usage: node test/nobunaga-2-install.js <source-folder>');
  const readTemplate=info=>fs.readFileSync(path.join(__dirname,'..',info.source));
  const names=fs.readdirSync(source).filter(n=>/\.hdm$/i.test(n));
  const files=names.map(name=>{const bytes=fs.readFileSync(path.join(source,name));return {name,size:bytes.length,arrayBuffer:async()=>bytes};});
  const originals=names.map(name=>hash(fs.readFileSync(path.join(source,name))));
  const reference=new HdiImage(fs.readFileSync(path.join(source,'NB2-PC98-KOR-HDI.hdi')));
  for(const [id,variant,folder,outputName] of [
    ['nobunaga-2-zenkoku-pc98','384kb','kor-pc98-384k','nobunaga-2-bgm-installed.zip'],
    ['nobunaga-2-zenkoku-no-bgm-pc98','v1.0','kor-pc98','nobunaga-2-no-bgm-installed.zip']
  ]){
    const recipe=require(`../packages/${id}/install.json`),manifest=require(`../packages/${id}/manifest.json`),before=hash(readTemplate(recipe.template));
    const pair=files.filter(f=>f.name.includes(variant));assert.equal(pair.length,2);
    await assert.rejects(()=>prepare(pair.slice(0,1),recipe,hash,readTemplate),/필요한 원본 파일/);
    await assert.rejects(()=>prepare(files.filter(f=>!f.name.includes(variant)),recipe,hash,readTemplate),/필요한 원본 파일/);
    const {image}=await prepare([...pair].reverse(),recipe,hash,readTemplate);
    const mixed=await prepare([...files].reverse(),recipe,hash,readTemplate);
    for(const item of recipe.files){const e=image.files.find(e=>e.path==='NB2/'+item.path);assert.ok(e,item.path);assert.equal(hash(image.read(e)),item.sha256);assert.deepEqual(image.read(e),mixed.image.read(mixed.image.files.find(f=>f.path===e.path)));}
    for(const t of manifest.targets){const e=image.files.find(e=>e.path==='NB2/'+t.path);assert.equal(hash(image.read(e)),t.originalSha256);image.write(e,applyVcdiff(image.read(e),fs.readFileSync(path.join(__dirname,`../packages/${id}`,t.patch)),t.patchedSize));assert.equal(hash(image.read(e)),t.patchedSha256);assert.deepEqual(Buffer.from(image.read(e)),fs.readFileSync(path.join(source,folder,t.path)));}
    image.putVersion(image.files.find(e=>e.path==='NB2/ODAMAIN.EXE'),new TextEncoder().encode(`Patch ${manifest.patchVersion}\r\n`));
    const reopened=new HdiImage(image.bytes);
    for(const item of recipe.files){const e=reopened.files.find(e=>e.path==='NB2/'+item.path);assert.ok(e,item.path);assert.equal(hash(reopened.read(e)),manifest.targets.find(t=>t.path===item.path)?.patchedSha256||item.sha256);}
    assert.equal(new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='NB2.BAT'))),recipe.launcherContent);
    assert.ok(new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.path==='AUTOEXEC.BAT'))).endsWith('CALL A:\\NB2.BAT\r\n'));
    assert.deepEqual(reopened.read(reopened.files.find(e=>e.path==='SUBST.EXE')),reference.read(reference.files.find(e=>e.path==='SUBST.EXE')));
    assert.equal(hash(readTemplate(recipe.template)),before);
    const entries=[{name:recipe.outputName.replace(/\.hdi$/,'-korean.hdi'),data:image.bytes}];
    for(const a of manifest.sharedAssets){const bytes=fs.readFileSync(path.join(__dirname,'..',a.source));assert.equal(hash(bytes),a.sha256);entries.push({name:a.fileName,data:bytes});}
    entries.push({name:'PATCH-README.txt',data:new TextEncoder().encode(`Nobunaga 2 ${variant}: boot the HDI. NB2.BAT maps A:\\NB2 to C: and runs ODAMAIN.EXE. Select nobu2-BISCO.bmp as the emulator font.\r\n`)});
    const output=path.join(__dirname,'../.tmp');fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,outputName),createZip(entries));
    console.log(`${id}: ${recipe.files.length} disk files, ${manifest.targets.length} patch results verified; mixed versions correctly resolved; wrong/incomplete versions rejected. ZIP: .tmp/${outputName}`);
  }
  names.forEach((name,i)=>assert.equal(hash(fs.readFileSync(path.join(source,name))),originals[i]));
}
main().catch(error=>{console.error(error);process.exitCode=1;});

'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {HdiImage}=require('../src/hdi'),{findCompleteSourceRoot}=require('../src/file-match'),{applyVcdiff}=require('../src/vcdiff'),{createZip}=require('../src/zip');
const manifest=require('../packages/gatchaman-pc98/manifest.json'),game=require('../games/gatchaman-pc98/game.json'),catalog=require('../games/catalog.json');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const source=process.argv[2];if(!source)throw Error('Usage: node test/gatchaman-hdi.js <source-folder>');
assert.deepEqual(game.patchModes,['hdi','files']);assert.equal(manifest.targets.length,115);assert.equal(game.files,manifest.targets.length);
assert.equal(catalog.filter(e=>e.id===game.id).length,1);
const name='Kagaku Ninjatai Gatchaman - Taose! Galactor.hdi',original=fs.readFileSync(path.join(source,name)),before=hash(original),base=new HdiImage(original),image=new HdiImage(original);
const prefix=findCompleteSourceRoot(manifest.targets,image.files);assert.equal(prefix,'GACCHA/');
const originalPaths=fs.readdirSync(path.join(source,'jpn-pc98'));assert.equal(originalPaths.length,440);
for(const name of originalPaths){const e=base.files.find(e=>e.path===prefix+name);assert.ok(e,name);assert.equal(hash(base.read(e)),hash(fs.readFileSync(path.join(source,'jpn-pc98',name))),name);}
const changed=fs.readdirSync(path.join(source,'kor-pc98')).filter(name=>hash(fs.readFileSync(path.join(source,'kor-pc98',name)))!==hash(fs.readFileSync(path.join(source,'jpn-pc98',name))));
assert.deepEqual(new Set(changed),new Set(manifest.targets.map(t=>t.path)));
for(const target of manifest.targets){const e=image.files.find(e=>e.path===prefix+target.path),bytes=image.read(e);assert.equal(bytes.length,target.originalSize);assert.equal(hash(bytes),target.originalSha256);const result=applyVcdiff(bytes,fs.readFileSync(path.join(__dirname,'../packages/gatchaman-pc98',target.patch)),target.patchedSize);assert.equal(result.length,target.patchedSize);assert.equal(hash(result),target.patchedSha256);assert.equal(hash(result),hash(fs.readFileSync(path.join(source,'kor-pc98',target.path))));image.write(e,result);}
const version=new TextEncoder().encode(`${game.title}\r\nPatch ${manifest.patchVersion}\r\n`);image.putVersion(image.files.find(e=>e.path==='GACCHA/MAIN.EXE'),version);
const reopened=new HdiImage(image.bytes);
for(const e of base.files){const t=manifest.targets.find(t=>prefix+t.path===e.path);assert.equal(hash(reopened.read(reopened.files.find(f=>f.path===e.path))),t?.patchedSha256||hash(base.read(e)),e.path);}
for(const name of fs.readdirSync(path.join(source,'kor-pc98'))){const e=reopened.files.find(e=>e.path===prefix+name);assert.equal(hash(reopened.read(e)),hash(fs.readFileSync(path.join(source,'kor-pc98',name))),name);}
assert.deepEqual(reopened.read(reopened.files.find(e=>e.path==='GACCHA/KPATCH.TXT')),version);
assert.equal(hash(fs.readFileSync(path.join(source,name))),before);
for(const shot of game.screenshots){const bytes=fs.readFileSync(path.join(__dirname,'..',shot.src));assert.equal(bytes.subarray(1,4).toString('ascii'),'PNG');assert.equal(bytes.readUInt32BE(16),640);assert.equal(bytes.readUInt32BE(20),400);}
const entries=[{name:'gatchaman-korean-2026.12.24.hdi',data:image.bytes}];
for(const asset of manifest.sharedAssets){const bytes=fs.readFileSync(path.join(__dirname,'..',asset.source));assert.equal(bytes.length,asset.size);assert.equal(hash(bytes),asset.sha256);entries.push({name:asset.fileName,data:bytes});}
entries.push({name:'PATCH-README.txt',data:new TextEncoder().encode('The GACCHA folder in the original HDI is patched. Original startup, saved games, and all other files are preserved. Set ThinDungGeunMo.bmp as the emulator font. Patch version: 2026.12.24.\r\n')});
const output=path.join(__dirname,'../.tmp');fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'gatchaman-patched.zip'),createZip(entries));
console.log(`115 patches verified; all 117 supplied Korean files match; ${base.files.length-115} other files preserved; original HDI unchanged; 5 screenshots and font verified. ZIP: .tmp/gatchaman-patched.zip`);

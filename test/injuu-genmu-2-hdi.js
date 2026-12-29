'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {HdiImage}=require('../src/hdi'),{applyVcdiff}=require('../src/vcdiff'),{createZip}=require('../src/zip');
const game=require('../games/injuu-genmu-2-pc98/game.json'),manifest=require('../packages/injuu-genmu-2-pc98/manifest.json');
const source=process.argv[2];if(!source||!process.argv[3])throw Error('Usage: node test/injuu-genmu-2-hdi.js <source-folder> <extracted-original-hdi>');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const original=fs.readFileSync(process.argv[3]),before=hash(original),base=new HdiImage(original),image=new HdiImage(original);
assert.deepEqual(game.patchModes,['hdi','files']);assert.equal(manifest.targets.length,2);
for(const name of fs.readdirSync(path.join(source,'jpn-pc98'))){const e=base.files.find(e=>e.path==='GENMU2/'+name);assert.ok(e,name);assert.equal(hash(base.read(e)),hash(fs.readFileSync(path.join(source,'jpn-pc98',name))),name);}
assert.deepEqual(new Set(manifest.targets.map(t=>t.path)),new Set(['BB.EXE','BB1.NSX']));
for(const t of manifest.targets){const e=image.files.find(e=>e.path==='GENMU2/'+t.path),bytes=image.read(e);assert.equal(bytes.length,t.originalSize);assert.equal(hash(bytes),t.originalSha256);const out=applyVcdiff(bytes,fs.readFileSync(path.join(__dirname,'../packages/injuu-genmu-2-pc98',t.patch)),t.patchedSize);assert.equal(out.length,t.patchedSize);assert.equal(hash(out),t.patchedSha256);assert.deepEqual(Buffer.from(out),fs.readFileSync(path.join(source,'kor-pc98',t.path)));image.write(e,out);}
const version=new TextEncoder().encode(`${game.title}\r\nPatch ${manifest.patchVersion}\r\n`);image.putVersion(image.files.find(e=>e.path==='GENMU2/BB.EXE'),version);
const reopened=new HdiImage(image.bytes);
for(const e of base.files){const target=manifest.targets.find(t=>'GENMU2/'+t.path===e.path);assert.equal(hash(reopened.read(reopened.files.find(x=>x.path===e.path))),target?.patchedSha256||hash(base.read(e)),e.path);}
assert.deepEqual(reopened.read(reopened.files.find(e=>e.path==='GENMU2/KPATCH.TXT')),version);
assert.equal(hash(fs.readFileSync(process.argv[3])),before);
for(const name of fs.readdirSync(path.join(source,'kor-pc98'))){assert.equal(hash(reopened.read(reopened.files.find(e=>e.path==='GENMU2/'+name))),hash(fs.readFileSync(path.join(source,'kor-pc98',name))),name);}
const entries=[{name:'injuu-genmu-2-korean-2026.12.29.hdi',data:image.bytes}];
for(const a of manifest.sharedAssets){const bytes=fs.readFileSync(path.join(__dirname,'..',a.source));assert.equal(bytes.length,a.size);assert.equal(hash(bytes),a.sha256);assert.equal(hash(fs.readFileSync(path.join(source,a.fileName))),a.sha256);entries.push({name:a.fileName,data:bytes});}
for(const shot of game.screenshots){const bytes=fs.readFileSync(path.join(__dirname,'..',shot.src));assert.equal(bytes.subarray(1,4).toString(),'PNG');assert.equal(bytes.readUInt32BE(16),640);assert.equal(bytes.readUInt32BE(20),400);}
entries.push({name:'KPATCH.TXT',data:version},{name:'PATCH-README.txt',data:new TextEncoder().encode('Use the new HDI and configure ThinDungGeunMo.bmp as the emulator font. The original HDI is unchanged. Patch version: 2026.12.29.\r\n')});
fs.mkdirSync(path.join(__dirname,'../.tmp'),{recursive:true});fs.writeFileSync(path.join(__dirname,'../.tmp/injuu-genmu-2-patched.zip'),createZip(entries));
console.log(`All 2 patches match Korean files; all 10 original folder files match HDI; ${base.files.length-2} other HDI files preserved; original unchanged; font and 5 screenshots verified. ZIP: .tmp/injuu-genmu-2-patched.zip`);

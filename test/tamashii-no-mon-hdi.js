'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {HdiImage}=require('../src/hdi'),{applyVcdiff}=require('../src/vcdiff'),{createZip}=require('../src/zip');
const manifest=require('../packages/tamashii-no-mon-pc98/manifest.json');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const source=process.argv[2];if(!source)throw Error('Usage: node test/tamashii-no-mon-hdi.js <source-folder>');
const name='Tamashii no Mon - Dante Shinkyoku yori.hdi',original=fs.readFileSync(path.join(source,name)),before=hash(original),base=new HdiImage(original),image=new HdiImage(original);
for(const t of manifest.targets){const matches=image.files.filter(e=>e.path===t.path||e.path.endsWith('/'+t.path));assert.equal(matches.length,1,t.path);const e=matches[0];assert.equal(hash(image.read(e)),t.originalSha256);image.write(e,applyVcdiff(image.read(e),fs.readFileSync(path.join(__dirname,'../packages/tamashii-no-mon-pc98',t.patch)),t.patchedSize));assert.equal(hash(image.read(e)),t.patchedSha256);assert.deepEqual(Buffer.from(image.read(e)),fs.readFileSync(path.join(source,'kor-pc98',t.path)));}
const version=new TextEncoder().encode(`Patch ${manifest.patchVersion}\r\n`);image.putVersion(image.files.find(e=>e.path==='TAMA/MAIN.EXE'),version);
const reopened=new HdiImage(image.bytes);
for(const e of base.files){const output=reopened.files.find(f=>f.path===e.path);assert.ok(output,e.path);const target=manifest.targets.find(t=>e.path==='TAMA/'+t.path);assert.equal(hash(reopened.read(output)),target?.patchedSha256||hash(base.read(e)),e.path);}
assert.deepEqual(reopened.read(reopened.files.find(e=>e.path==='TAMA/KPATCH.TXT')),version);
assert.equal(hash(fs.readFileSync(path.join(source,name))),before);
const entries=[{name:'tamashii-no-mon-korean.hdi',data:image.bytes}];
for(const asset of manifest.sharedAssets){const bytes=fs.readFileSync(path.join(__dirname,'..',asset.source));assert.equal(hash(bytes),asset.sha256);entries.push({name:asset.fileName,data:bytes});}
entries.push({name:'PATCH-README.txt',data:new TextEncoder().encode('31 game files patched. Original startup settings are preserved. Use the original HD boot disk if required. Set ThinDungGeunMo.bmp as the emulator font.\r\n')});
const output=path.join(__dirname,'../.tmp');fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'tamashii-no-mon-patched.zip'),createZip(entries));
console.log(`${manifest.targets.length} patches match kor-pc98; full TAMA directory expanded for KPATCH.TXT; all other files and original HDI preserved. ZIP: .tmp/tamashii-no-mon-patched.zip`);

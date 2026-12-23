'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {HdiImage}=require('../src/hdi'),{findCompleteSourceRoot}=require('../src/file-match'),{applyVcdiff}=require('../src/vcdiff'),{createZip}=require('../src/zip');
const manifest=require('../packages/macross-4-cd-pc98/manifest.json');
const game=require('../games/macross-4-cd-pc98/game.json');
const {redirectCdStartup}=require('../src/image-install');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const source=process.argv[2];if(!source)throw Error('Usage: node test/macross-4-cd-hdi.js <source-folder>');
const name='The Super Dimension Fortress Macross - Skull Leader Complete Pack (CD version).hdi',original=fs.readFileSync(path.join(source,name)),before=hash(original),base=new HdiImage(original),image=new HdiImage(original);
const root=findCompleteSourceRoot(manifest.targets,image.files.map(entry=>({path:entry.path})));
assert.equal(root,'SKULL_CD/');
for(const target of manifest.targets){const e=image.files.find(e=>e.path.toUpperCase()===root+target.path.toUpperCase());assert.ok(e,target.path);assert.equal(hash(image.read(e)),target.originalSha256);image.write(e,applyVcdiff(image.read(e),fs.readFileSync(path.join(__dirname,'../packages/macross-4-cd-pc98',target.patch)),target.patchedSize));assert.equal(hash(image.read(e)),target.patchedSha256);}
const parents=new Set();for(const target of manifest.targets){const e=image.files.find(e=>e.path.toUpperCase()===root+target.path.toUpperCase()),parent=e.path.split('/').slice(0,-1).join('/');if(!parents.has(parent)){image.putVersion(e,new TextEncoder().encode(`Patch ${manifest.patchVersion}\r\n`));parents.add(parent);}}
const reopened=new HdiImage(image.bytes);
for(const e of base.files){const target=manifest.targets.find(t=>(root+t.path.toUpperCase())===e.path.toUpperCase());assert.equal(hash(reopened.read(reopened.files.find(f=>f.path===e.path))),target?.patchedSha256||hash(base.read(e)),e.path);}
redirectCdStartup(image,game.hdiStartup);
const startup=new TextDecoder().decode(image.read(image.files.find(e=>e.path==='AUTOEXEC.BAT')));
assert.ok(startup.includes('LH MSCDEX.EXE /D:CD_101 /L:Q'));
assert.ok(startup.includes('A:\r\nCD \\SKULL_CD\r\nSKULL_CD.EXE'));
assert.ok(!startup.includes('\r\nQ:\r\nSKULL_CD'));
const startupHash=hash(image.bytes);redirectCdStartup(image,game.hdiStartup);assert.equal(hash(image.bytes),startupHash);
new HdiImage(image.bytes);
assert.equal(hash(fs.readFileSync(path.join(source,name))),before);
const entries=[{name:'macross-4-cd-korean.hdi',data:image.bytes}];for(const a of manifest.sharedAssets){const b=fs.readFileSync(path.join(__dirname,'..',a.source));assert.equal(hash(b),a.sha256);entries.push({name:a.fileName,data:b});}
entries.push({name:'PATCH-README.txt',data:new TextEncoder().encode('The SKULL_CD folder is patched. AUTOEXEC.BAT now runs A:\\SKULL_CD\\SKULL_CD.EXE rather than the original game on Q:. Keep the CD connected for audio. Set ThinDungGeunMo.bmp as the emulator font.\r\n')});
const output=path.join(__dirname,'../.tmp');fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'macross-4-cd-patched.zip'),createZip(entries));
console.log('All 221 patches verified; HDI startup redirected to A:\\SKULL_CD; CD driver and backup files preserved; original HDI unchanged. ZIP: .tmp/macross-4-cd-patched.zip');

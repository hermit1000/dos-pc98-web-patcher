'use strict';
const assert = require('node:assert/strict');
const { HdiImage, HdiInput } = require('../src/hdi');
for (const extension of ['nhd', 'thd', 'fdi', 'd88', 'd98', 'fdd', 'iso', 'bin', 'cue', 'img']) {
  assert.throws(() => HdiInput.validate([{ name: `game.${extension}` }], 'PC-98'), /지원하지 않는 이미지 형식/);
}
assert.doesNotThrow(() => HdiInput.validate([{ name: 'game.HDI' }], 'PC-98'));
for (const game of ['first-queen-1-pc98', 'first-queen-2-pc98']) {
  const manifest = require(`../packages/${game}/manifest.json`);
  assert.doesNotThrow(() => HdiInput.validate(manifest.targets.map(target => ({ name: target.path })), 'PC-98', manifest));
}
assert.throws(() => HdiInput.validate([{ name: 'game.hdi' }], 'IBM PC'), /이 게임은 HDI/);
assert.throws(() => HdiInput.validate([{ name: 'a.hdi' }, { name: 'b.hdi' }], 'PC-98'), /한 개만/);
assert.doesNotThrow(() => HdiInput.validate([{ name: 'game.bin', webkitRelativePath: 'GAME/game.bin' }], 'PC-98'));
assert.throws(() => new HdiImage(new Uint8Array(5)), /헤더/);
assert.throws(() => new HdiImage(new Uint8Array(4096)), /지원하지 않는 HDI/);
console.log('HDI input validation tests passed.');

function fixture() {
  const bytes = new Uint8Array(4096 + 40 * 4096);
  const v = new DataView(bytes.buffer);
  [4096,40*4096,512,8,1,40].forEach((n,i)=>v.setUint32(8+i*4,n,true));
  const p=4096+512;bytes[p]=0xa1;v.setUint16(p+10,1,true);v.setUint16(p+14,39,true);
  const start=8192;v.setUint16(start+11,512,true);bytes[start+13]=1;v.setUint16(start+14,1,true);bytes[start+16]=2;v.setUint16(start+17,16,true);v.setUint16(start+19,312,true);v.setUint16(start+22,1,true);
  for(const fat of [start+512,start+1024])bytes.set([0xf8,0xff,0xff,0xff,0x0f],fat);
  const root=start+1536;bytes.set(new TextEncoder().encode('GAME    EXE'),root);bytes[root+11]=32;v.setUint16(root+26,2,true);v.setUint32(root+28,3,true);bytes.set([1,2,3],start+2048);
  return bytes;
}
const original=fixture(),snapshot=original.slice(),image=new HdiImage(original);
assert.deepEqual(image.read(image.files[0]),new Uint8Array([1,2,3]));
image.write(image.files[0],new Uint8Array(1200).fill(7));
image.putVersion(image.files[0],new TextEncoder().encode('version'));
const reopened=new HdiImage(image.bytes);
assert.equal(reopened.read(reopened.files.find(e=>e.name==='GAME.EXE')).length,1200);
assert.equal(new TextDecoder().decode(reopened.read(reopened.files.find(e=>e.name==='KPATCH.TXT'))),'version');
assert.deepEqual(original,snapshot);
const overlap=fixture();overlap.set(overlap.subarray(4608,4640),4640);
assert.throws(()=>new HdiImage(overlap),/겹칩니다/);
const outside=fixture();new DataView(outside.buffer).setUint16(4608+14,40,true);
assert.throws(()=>new HdiImage(outside),/파티션 범위/);
const oversized=fixture(),invalid=new HdiImage(oversized);invalid.files[0].size=0xffffffff;
assert.throws(()=>invalid.read(invalid.files[0]),/파일 크기/);
assert.throws(()=>new HdiImage({byteLength:HdiImage.MAX_BYTES+1}),/256 MiB/);
console.log('HDI bounds and copy preservation tests passed.');
const full=new HdiImage(fixture());
for(let i=0;i<14;i++)full.putFile(`FULL/F${i}.DAT`,new Uint8Array());
const sibling=full.files.find(e=>e.path==='FULL/F0.DAT');
full.putVersion(sibling,new TextEncoder().encode('expanded'));
full.putVersion(sibling,new TextEncoder().encode('updated'));
const expanded=new HdiImage(full.bytes);
assert.equal(expanded.files.filter(e=>e.path==='FULL/KPATCH.TXT').length,1);
assert.equal(new TextDecoder().decode(expanded.read(expanded.files.find(e=>e.path==='FULL/KPATCH.TXT'))),'updated');
for(let i=0;i<14;i++)assert.ok(expanded.files.some(e=>e.path===`FULL/F${i}.DAT`));
const {readHdm}=require('../src/image-install');
const floppy=new Uint8Array(1261568),fv=new DataView(floppy.buffer);
floppy.set([0xfe,0xff,0xff,0x03,0xf0,0xff],1024);
for(const [i,name,cluster] of [[0,'FIRST   DAT',2],[1,'SECOND  DAT',3]]){
  const p=5120+i*32;floppy.set(new TextEncoder().encode(name),p);floppy[p+11]=32;fv.setUint16(p+26,cluster,true);fv.setUint32(p+28,1,true);
}
floppy[11264]=42;floppy[12288]=43;
const readonlyFloppy=readHdm(floppy);
assert.equal(readonlyFloppy.read(readonlyFloppy.files[0])[0],42);
assert.equal(readonlyFloppy.read(readonlyFloppy.files[1])[0],43);
fv.setUint32(5120+28,1025,true);
assert.throws(()=>readHdm(floppy),/중복 할당된 플로피 데이터/);
const {readFdi}=require('../src/image-install');
fv.setUint32(5120+28,1,true);
const fdi=new Uint8Array(4096+floppy.length),fdiView=new DataView(fdi.buffer);
[4096,floppy.length,1024,8,2,77].forEach((n,i)=>fdiView.setUint32(8+i*4,n,true));
fdi.set(floppy,4096);
const fdiImage=readFdi(fdi);
assert.equal(fdiImage.files.length,2);
assert.equal(fdiImage.read(fdiImage.files[0])[0],42);
assert.throws(()=>readFdi(fdi.subarray(0,fdi.length-1)),/FDI 구조/);
fdiView.setUint32(8,16,true);
assert.throws(()=>readFdi(fdi),/FDI 구조/);

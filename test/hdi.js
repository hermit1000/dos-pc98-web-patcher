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

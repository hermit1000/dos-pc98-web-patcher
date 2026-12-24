'use strict';

const assert = require('node:assert/strict');
const { applyVcdiff } = require('../src/vcdiff');
const { createZip, crc32 } = require('../src/zip');
const { matchMissingTargetsByHash, findCompleteSourceRoot, findOriginalVariant, matchesSourceSize } = require('../src/file-match');
require('./folder-selection');
require('./hdi');
require('./cd-iso');
const variantTarget = { originalSize: 3, originalSha256: 'base', sourceVariants: [{originalSize:4, originalSha256:'alternate', patch:'alternate.xdelta'}] };
assert.equal(findOriginalVariant(variantTarget,'base'),variantTarget);
assert.equal(findOriginalVariant(variantTarget,'alternate').patch,'alternate.xdelta');
assert.equal(findOriginalVariant(variantTarget,'other'),undefined);
assert.ok(matchesSourceSize(variantTarget,4));
assert.ok(!matchesSourceSize(variantTarget,5));
const rootTargets = [{ path: 'BIN/START.BIN' }, { path: 'MAC4.EXE' }];
const completeFolder = [{ path: 'SKULL_CD/BIN/START.BIN' }, { path: 'SKULL_CD/MAC4.EXE' }];
assert.equal(findCompleteSourceRoot(rootTargets, [...completeFolder, { path: 'SKULL-CD.SAV/BIN/START.BIN' }]), 'SKULL_CD/');
assert.equal(findCompleteSourceRoot(rootTargets, [...completeFolder, { path: 'OTHER/BIN/START.BIN' }, { path: 'OTHER/MAC4.EXE' }]), null);
assert.equal(findCompleteSourceRoot(rootTargets, [{ path: 'BIN/START.BIN' }, { path: 'MAC4.EXE' }]), '');
assert.equal(findCompleteSourceRoot([{ path: 'HD/MENU.INI', sourcePath: 'HD/MENU/MENU.INI' }], [{ path: 'MENU/MENU.INI' }], 'HD'), '');

const encoder = new TextEncoder();
const source = encoder.encode('abc');
const patch = new Uint8Array([
  0xd6, 0xc3, 0xc4, 0x00, 0x00,
  0x01, 0x03, 0x00, 0x0a, 0x04, 0x00, 0x01, 0x03, 0x01,
  0x21, 0x13, 0x03, 0x02, 0x00
]);
assert.equal(new TextDecoder().decode(applyVcdiff(source, patch)), 'abc!');
assert.throws(() => applyVcdiff(source, patch, 3), /출력 크기 제한/);
assert.equal(applyVcdiff(source, patch, 4).length, 4);
assert.equal(crc32(encoder.encode('123456789')), 0xcbf43926);

const zip = createZip([
  { name: 'DATA/hello.txt', data: encoder.encode('hello') },
  { name: '한글.bmp', data: new Uint8Array([0, 1, 2]) }
]);
assert.equal(zip[0], 0x50);
assert.equal(zip[1], 0x4b);
assert.throws(() => createZip([{ name: '../escape', data: new Uint8Array() }]), /안전하지 않은/);
for (const name of ['C:/escape', 'https://example.com/file', 'a/./b', 'a//b', 'bad\u0000name']) {
  assert.throws(() => createZip([{ name, data: new Uint8Array() }]), /안전하지 않은/);
}
async function testRenamedFiles() {
  const diskA = { name: 'renamed-a.d88', size: 2, hash: 'a' };
  const diskB = { name: 'renamed-b.d88', size: 2, hash: 'b' };
  const targets = [
    { target: { originalSize: 2, patchedSize: 2, originalSha256: 'a', patchedSha256: 'A' } },
    { target: { originalSize: 2, patchedSize: 2, originalSha256: 'b', patchedSha256: 'B' } }
  ];
  await matchMissingTargetsByHash(targets, [{ file: diskB }, { file: diskA }], async (file) => file.hash);
  assert.equal(targets[0].file, diskA);
  assert.equal(targets[1].file, diskB);
  assert.equal(targets[0].matchedByHash, true);

  const duplicate = [{ target: targets[0].target }];
  await matchMissingTargetsByHash(duplicate, [{ file: diskA }, { file: { ...diskA } }], async (file) => file.hash);
  assert.equal(duplicate[0].file, undefined);
  assert.equal(duplicate[0].ambiguous, true);
}

testRenamedFiles().then(() => console.log('Web patcher unit tests passed.')).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

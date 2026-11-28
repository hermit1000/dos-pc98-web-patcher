'use strict';

const assert = require('node:assert/strict');
const { selectAvailableTargets } = require('../src/folder-selection');

const manifest = {
  optionalFolders: ['YUWAKU', 'OMAKE'],
  targets: [{ path: 'YUWAKU/A.BIN' }, { path: 'YUWAKU/B.BIN' }, { path: 'OMAKE/C.BIN' }]
};
const entries = (...paths) => paths.map((path) => ({ path }));

assert.deepEqual(selectAvailableTargets(manifest, entries('YUWAKU/A.BIN'), 'game').targets.map((t) => t.path), ['YUWAKU/A.BIN', 'YUWAKU/B.BIN']);
assert.deepEqual(selectAvailableTargets(manifest, entries('OMAKE/C.BIN'), 'game').targets.map((t) => t.path), ['OMAKE/C.BIN']);
assert.equal(selectAvailableTargets(manifest, entries('YUWAKU/A.BIN', 'OMAKE/C.BIN'), 'game').targets.length, 3);
assert.deepEqual(selectAvailableTargets(manifest, entries('A.BIN'), 'YUWAKU').directFolder, 'YUWAKU');
assert.equal(selectAvailableTargets(manifest, entries('unrelated.txt'), 'game').targets.length, 0);
assert.equal(selectAvailableTargets({ targets: manifest.targets }, entries('YUWAKU/A.BIN'), 'game').targets.length, 3);

console.log('Folder selection tests passed.');

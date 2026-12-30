'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { HdiImage } = require('../src/hdi');
const { applyVcdiff } = require('../src/vcdiff');
const { createZip } = require('../src/zip');

const game = require('../games/crusher-joe-pc98/game.json');
const manifest = require('../packages/crusher-joe-pc98/manifest.json');
const source = process.argv[2];
if (!source) throw Error('Usage: node test/crusher-joe-hdi.js <source-folder>');

const hash = (b) => crypto.createHash('sha256').update(b).digest('hex');
const hdiPath = path.join(source, 'Crusher Joe - Kanraku Wakusei no Inbou.hdi');
const original = fs.readFileSync(hdiPath);
const before = hash(original);
const base = new HdiImage(original);
const image = new HdiImage(original);

assert.deepEqual(game.patchModes, ['hdi', 'files']);
assert.equal(manifest.targets.length, 81);
assert.equal(game.files, 81);

const jpnFiles = fs.readdirSync(path.join(source, 'jpn-pc98'));
for (const name of jpnFiles) {
  const entry = base.files.find((e) => e.path === 'CJ/' + name);
  assert.ok(entry, name);
  assert.equal(hash(base.read(entry)), hash(fs.readFileSync(path.join(source, 'jpn-pc98', name))), name);
}

const korFiles = fs.readdirSync(path.join(source, 'kor-pc98'));
assert.deepEqual(new Set(manifest.targets.map((t) => t.path)), new Set(korFiles));

for (const t of manifest.targets) {
  const entry = image.files.find((e) => e.path === 'CJ/' + t.path);
  assert.ok(entry, t.path);
  const bytes = image.read(entry);
  assert.equal(bytes.length, t.originalSize, t.path);
  assert.equal(hash(bytes), t.originalSha256, t.path);
  const delta = fs.readFileSync(path.join(__dirname, '../packages/crusher-joe-pc98', t.patch));
  const out = applyVcdiff(bytes, delta, t.patchedSize);
  assert.equal(out.length, t.patchedSize, t.path);
  assert.equal(hash(out), t.patchedSha256, t.path);
  assert.deepEqual(Buffer.from(out), fs.readFileSync(path.join(source, 'kor-pc98', t.path)), t.path);
  image.write(entry, out);
}

const version = new TextEncoder().encode(`${game.title}\r\nPatch ${manifest.patchVersion}\r\n`);
image.putVersion(image.files.find((e) => e.path === 'CJ/CJXSD.EXE'), version);

const reopened = new HdiImage(image.bytes);
for (const e of base.files) {
  const target = manifest.targets.find((t) => 'CJ/' + t.path === e.path);
  assert.equal(hash(reopened.read(reopened.files.find((x) => x.path === e.path))), target?.patchedSha256 || hash(base.read(e)), e.path);
}
assert.deepEqual(reopened.read(reopened.files.find((e) => e.path === 'CJ/KPATCH.TXT')), version);
assert.equal(hash(fs.readFileSync(hdiPath)), before);

const entries = [{ name: `crusher-joe-korean-${manifest.patchVersion}.hdi`, data: image.bytes }];
for (const a of manifest.sharedAssets) {
  const bytes = fs.readFileSync(path.join(__dirname, '..', a.source));
  assert.equal(bytes.length, a.size);
  assert.equal(hash(bytes), a.sha256);
  assert.equal(hash(fs.readFileSync(path.join(source, a.fileName))), a.sha256);
  entries.push({ name: a.fileName, data: bytes });
}
for (const shot of game.screenshots) {
  const bytes = fs.readFileSync(path.join(__dirname, '..', shot.src));
  assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
  assert.equal(bytes.readUInt32BE(16), 640);
  assert.equal(bytes.readUInt32BE(20), 400);
}

entries.push(
  { name: 'KPATCH.TXT', data: version },
  { name: 'PATCH-README.txt', data: new TextEncoder().encode(`Use the new HDI and configure ThinDungGeunMo.bmp as the emulator font. The original HDI is unchanged. Patch version: ${manifest.patchVersion}.\r\n`) }
);
fs.mkdirSync(path.join(__dirname, '../.tmp'), { recursive: true });
fs.writeFileSync(path.join(__dirname, '../.tmp/crusher-joe-patched.zip'), createZip(entries));
console.log(`All ${manifest.targets.length} patches match Korean files; all ${jpnFiles.length} original folder files match HDI; ${base.files.length - manifest.targets.length} other HDI files preserved; original unchanged; font and ${game.screenshots.length} screenshots verified. ZIP: .tmp/crusher-joe-patched.zip`);

'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { HdiImage } = require('../src/hdi');
const { applyVcdiff } = require('../src/vcdiff');
const { createZip } = require('../src/zip');

const source = process.argv[2];
const hdiDir = process.argv[3];
if (!source || !hdiDir) throw Error('Usage: node test/raidy-hdi.js <workspace4-folder> <extracted-hdi-folder>');

const hash = (b) => crypto.createHash('sha256').update(b).digest('hex');

const cases = [
  {
    id: 'raidy-pc98',
    hdiName: 'Ikazuchi no Senshi Raidy (FD version).hdi',
    jpnDir: 'jpn-pc98',
    korDir: 'kor-pc98',
    exe: 'LAIDI/ZVA.EXE',
    outHdi: 'raidy-korean-2027.01.01.hdi',
    outZip: 'raidy-patched.zip'
  },
  {
    id: 'raidy-cd-pc98',
    hdiName: 'Ikazuchi no Senshi Raidy (CD version).hdi',
    jpnDir: 'jpn-pc98-cd',
    korDir: 'kor-pc98-cd',
    exe: 'LAIDI/ZVA21.EXE',
    outHdi: 'raidy-cd-korean-2027.01.01.hdi',
    outZip: 'raidy-cd-patched.zip'
  }
];

fs.mkdirSync(path.join(__dirname, '../.tmp'), { recursive: true });

for (const item of cases) {
  const game = require(`../games/${item.id}/game.json`);
  const manifest = require(`../packages/${item.id}/manifest.json`);
  const hdiPath = path.join(hdiDir, item.hdiName);
  const original = fs.readFileSync(hdiPath);
  const before = hash(original);
  const base = new HdiImage(original);
  const image = new HdiImage(original);

  assert.deepEqual(game.patchModes, ['hdi']);
  assert.equal(manifest.targets.length, 3);
  assert.equal(game.files, 3);

  const jpnFiles = fs.readdirSync(path.join(source, item.jpnDir));
  for (const name of jpnFiles) {
    const entry = base.files.find((e) => e.path === 'LAIDI/' + name);
    assert.ok(entry, `${item.id}: missing ${name}`);
    assert.equal(hash(base.read(entry)), hash(fs.readFileSync(path.join(source, item.jpnDir, name))), `${item.id}: ${name}`);
  }

  const korFiles = fs.readdirSync(path.join(source, item.korDir));
  assert.deepEqual(new Set(manifest.targets.map((t) => t.path)), new Set(korFiles));

  for (const t of manifest.targets) {
    const entry = image.files.find((e) => e.path === 'LAIDI/' + t.path);
    assert.ok(entry, `${item.id}: missing target ${t.path}`);
    const bytes = image.read(entry);
    assert.equal(bytes.length, t.originalSize, `${item.id}: ${t.path}`);
    assert.equal(hash(bytes), t.originalSha256, `${item.id}: ${t.path}`);
    const delta = fs.readFileSync(path.join(__dirname, `../packages/${item.id}`, t.patch));
    const out = applyVcdiff(bytes, delta, t.patchedSize);
    assert.equal(out.length, t.patchedSize, `${item.id}: ${t.path}`);
    assert.equal(hash(out), t.patchedSha256, `${item.id}: ${t.path}`);
    assert.deepEqual(Buffer.from(out), fs.readFileSync(path.join(source, item.korDir, t.path)), `${item.id}: ${t.path}`);
    image.write(entry, out);
  }

  const version = new TextEncoder().encode(`${game.title}\r\nPatch ${manifest.patchVersion}\r\n`);
  image.putVersion(image.files.find((e) => e.path === item.exe), version);

  const reopened = new HdiImage(image.bytes);
  for (const e of base.files) {
    const target = manifest.targets.find((t) => 'LAIDI/' + t.path === e.path);
    assert.equal(hash(reopened.read(reopened.files.find((x) => x.path === e.path))), target?.patchedSha256 || hash(base.read(e)), `${item.id}: ${e.path}`);
  }
  assert.deepEqual(reopened.read(reopened.files.find((e) => e.path === 'LAIDI/KPATCH.TXT')), version);
  assert.equal(hash(fs.readFileSync(hdiPath)), before);

  const entries = [{ name: item.outHdi, data: image.bytes }];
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
  fs.writeFileSync(path.join(__dirname, '../.tmp', item.outZip), createZip(entries));
  console.log(`${item.id}: 3 patches match Korean files; ${jpnFiles.length} original folder files match HDI; ${base.files.length - 3} other HDI files preserved; original unchanged; font and ${game.screenshots.length} screenshots verified. ZIP: .tmp/${item.outZip}`);
}

'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const source=process.argv[2];if(!source)throw Error('Usage: node test/prepare-macross-4-cd.js <mac4-cd-folder>');
const output=path.join(__dirname,'../.tmp/macross-4-cd-neko');fs.mkdirSync(output,{recursive:true});
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const names=['m4cd.bin','m4cd01.mp3','m4cd02.mp3'],before=names.map(n=>hash(fs.readFileSync(path.join(source,n))));
const data=fs.readFileSync(path.join(source,'m4cd.bin'));
assert.equal(data.length%2352,0);
assert.equal(data.subarray(16*2352+17,16*2352+22).toString('ascii'),'CD001');
const track2=57*75+5,track3=(4*60+7)*75+30;
const audio=[];
for(let i=1;i<=2;i++){
  const pcm=path.join(output,`track${i+1}.pcm`);
  const result=spawnSync('ffmpeg',['-v','error','-y','-i',path.join(source,`m4cd0${i}.mp3`),'-ar','44100','-ac','2','-c:a','pcm_s16le','-f','s16le',pcm],{encoding:'utf8',windowsHide:true});
  if(result.status!==0)throw Error(result.stderr||result.error?.message||'Audio decoding failed');
  const bytes=fs.readFileSync(pcm);assert.equal(bytes.length%4,0);audio.push(bytes);
}
const audio1Length=(track3-track2)*2352;
// One CD sector tolerance accounts for the MP3 decoder's output rounding.
assert.ok(Math.abs(audio[0].length-audio1Length)<=2352,'Track 2 duration differs from the source CUE timeline');
assert.ok(data.length<=track2*2352);
const total=track3*2352+Math.ceil(audio[1].length/2352)*2352;
const bin=Buffer.alloc(total);data.copy(bin);audio[0].copy(bin,track2*2352,0,Math.min(audio[0].length,audio1Length));audio[1].copy(bin,track3*2352);
assert.deepEqual(bin.subarray(0,data.length),data);
assert.deepEqual(bin.subarray(track3*2352,track3*2352+audio[1].length),audio[1]);
fs.writeFileSync(path.join(output,'m4cd-neko.bin'),bin);
fs.writeFileSync(path.join(output,'m4cd-neko.cue'),'FILE "m4cd-neko.bin" BINARY\r\n  TRACK 01 MODE1/2352\r\n    INDEX 01 00:00:00\r\n  TRACK 02 AUDIO\r\n    INDEX 01 00:57:05\r\n  TRACK 03 AUDIO\r\n    INDEX 01 04:07:30\r\n');
names.forEach((n,i)=>assert.equal(hash(fs.readFileSync(path.join(source,n))),before[i]));
console.log(JSON.stringify({cue:path.join(output,'m4cd-neko.cue'),binBytes:total,track2Sector:track2,track3Sector:track3,audioBytes:audio.map(b=>b.length),originalsUnchanged:true},null,2));

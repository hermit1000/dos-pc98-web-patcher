'use strict';
const assert=require('node:assert/strict'),{readIso}=require('../src/cd-install');
function fixture(raw=false){
  const iso=Buffer.alloc(21*2048),pvd=16*2048;iso[pvd]=1;iso.write('CD001',pvd+1);iso[pvd+6]=1;iso.writeUInt32LE(21,pvd+80);iso.writeUInt16LE(2048,pvd+128);
  function record(at,lba,size,name,flags=0){const n=Buffer.from(name);iso[at]=34+n.length+(n.length%2?0:1);iso.writeUInt32LE(lba,at+2);iso.writeUInt32LE(size,at+10);iso[at+25]=flags;iso[at+32]=n.length;n.copy(iso,at+33);}
  record(pvd+156,19,2048,'\0',2);record(19*2048,20,3,'TEST.TXT;1');iso.write('abc',20*2048);
  if(!raw)return iso;const out=Buffer.alloc(21*2352);for(let i=0;i<21;i++)iso.copy(out,i*2352+16,i*2048,(i+1)*2048);return out;
}
function file(bytes){return{size:bytes.length,slice:(a,b)=>({arrayBuffer:async()=>new Uint8Array(bytes.subarray(a,b)).buffer})};}
(async()=>{
  for(const raw of [false,true]){const entries=await readIso(file(fixture(raw)));assert.equal(entries.length,1);assert.equal(entries[0].path,'TEST.TXT');assert.equal(Buffer.from(await entries[0].read()).toString(),'abc');}
  await assert.rejects(()=>readIso(file(Buffer.alloc(40000))),/ISO 9660/);
  const outside=fixture();outside.writeUInt32LE(999,19*2048+2);await assert.rejects(()=>readIso(file(outside)),/범위/);
  const cycle=fixture();cycle[19*2048+25]=2;cycle.writeUInt32LE(19,19*2048+2);cycle.writeUInt32LE(2048,19*2048+10);await assert.rejects(()=>readIso(file(cycle)),/디렉터리/);
  const traversal=fixture();Buffer.from('../X.TXT;1').copy(traversal,19*2048+33);await assert.rejects(()=>readIso(file(traversal)),/파일/);
  console.log('CD ISO/raw-sector reading and malformed image checks passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});

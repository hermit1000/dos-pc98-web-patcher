'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {HdiImage}=require('../src/hdi');
const source=process.argv[2];
if(!source)throw Error('Usage: node test/build-hdi-template.js <reference.hdi>');
const image=new HdiImage(fs.readFileSync(source));
for(const volume of image.volumes){
  const remove=first=>{
    for(const p of image.positions(volume,first)){
      if(!image.bytes[p])break;
      if(image.bytes[p]===229||image.bytes[p+11]===15||image.bytes[p]===46)continue;
      const cluster=image.view.getUint16(p+26,true);
      if(image.bytes[p+11]&16)remove(cluster);
      else for(const n of image.chain(volume,cluster))image.fat(volume,n,0);
    }
    for(const n of image.chain(volume,first))image.fat(volume,n,0);
  };
  const p=image.positions(volume,null).find(p=>image.bytes[p]!==229&&(image.bytes[p+11]&16)&&Buffer.from(image.bytes.subarray(p,p+11)).toString('ascii')==='DUEL       ');
  if(p!==undefined){remove(image.view.getUint16(p+26,true));image.bytes[p]=229;}
}
// Reopen after directory removal so the index cannot include deleted files.
const clean=new HdiImage(image.bytes);
const entry=clean.files.find(e=>e.path.toUpperCase()==='AUTOEXEC.BAT');
if(entry){
  const text=Buffer.from(clean.read(entry)).toString('latin1').replace(/[\x00\x1a\x1c]+$/g,'');
  const lines=text.split(/\r?\n/).filter(line=>!/^\s*(?:CD\s+\\?DUEL\s*|(?:@?CALL\s+)?(?:A:\\)?DUEL\.(?:EXE|BAT)\s*)$/i.test(line));
  clean.write(entry,Buffer.from(lines.join('\r\n').replace(/\s+$/,'')+'\r\n','latin1'));
}
for(const v of clean.volumes)for(let n=2;n<v.count+2;n++)if(clean.fat(v,n)===0){const p=v.data+(n-2)*v.clusterSize;clean.bytes.fill(0,p,p+v.clusterSize);}
const output=path.join(__dirname,'../assets/hdi');fs.mkdirSync(output,{recursive:true});
fs.writeFileSync(path.join(output,'dos-base.hdi'),clean.bytes);
const info={source:'assets/hdi/dos-base.hdi',size:clean.bytes.length,sha256:crypto.createHash('sha256').update(clean.bytes).digest('hex')};
fs.writeFileSync(path.join(output,'dos-base.json'),JSON.stringify(info,null,2)+'\n');
console.log(info);

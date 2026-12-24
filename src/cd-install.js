'use strict';
(function(root){
  const HdiImage=root.HdiImage||(typeof require!=='undefined'?require('./hdi').HdiImage:null);
  const floppy=()=>root.ImageInstall||(typeof require!=='undefined'?require('./image-install'):null);
  async function readIso(file){
    if(file.size>1024*1024*1024)throw Error('CD 이미지는 1GiB까지 지원합니다.');
    async function slice(start,length){
      if(!Number.isSafeInteger(start)||!Number.isSafeInteger(length)||start<0||length<0||start+length>file.size)throw Error('CD 데이터 범위를 벗어났습니다.');
      const b=new Uint8Array(await file.slice(start,start+length).arrayBuffer());
      if(b.length!==length)throw Error('CD 데이터를 끝까지 읽지 못했습니다.');return b;
    }
    let stride,offset,pvd;
    for(const [s,o] of [[2048,0],[2352,16]]){
      if(file.size<17*s)continue;
      const b=await slice(16*s+o,2048);
      if(b[0]===1&&new TextDecoder().decode(b.subarray(1,6))==='CD001'&&b[6]===1){stride=s;offset=o;pvd=b;break;}
    }
    if(!pvd)throw Error('지원되는 ISO 9660 데이터 트랙이 없습니다. ISO 또는 MODE1/2352 IMG/BIN을 사용하세요.');
    const pv=new DataView(pvd.buffer),sectors=pv.getUint32(80,true);
    if(pv.getUint16(128,true)!==2048||sectors<17||sectors*stride>file.size)throw Error('지원하지 않는 CD 볼륨 구조입니다.');
    async function data(lba,size){
      if(!Number.isInteger(lba)||lba<0||size<0||lba+Math.ceil(size/2048)>sectors)throw Error('CD 파일이 데이터 트랙 범위를 벗어났습니다.');
      if(size>64*1024*1024)throw Error('CD 개별 파일 크기 제한을 초과했습니다.');
      const out=new Uint8Array(size);let at=0;
      // Read small batches; never load the audio tracks or entire disc.
      while(at<size){const n=Math.min(32,Math.ceil((size-at)/2048)),raw=await slice((lba+at/2048)*stride,n*stride);
        for(let i=0;i<n;i++){const count=Math.min(2048,size-at);out.set(raw.subarray(i*stride+offset,i*stride+offset+count),at);at+=count;}}
      return out;
    }
    const files=[],seen=new Set();let entries=0;
    async function walk(lba,size,prefix,depth){
      if(depth>24||size>4*1024*1024||seen.has(lba))throw Error('CD 디렉터리 구조가 잘못되었습니다.');seen.add(lba);
      const bytes=await data(lba,size),v=new DataView(bytes.buffer);
      for(let at=0;at<bytes.length;){const len=bytes[at];if(!len){at=(Math.floor(at/2048)+1)*2048;continue;}
        if(len<34||at+len>bytes.length||at%2048+len>2048||++entries>20000)throw Error('CD 디렉터리 항목이 잘못되었습니다.');
        const namesize=bytes[at+32];if(33+namesize>len)throw Error('CD 파일명이 잘못되었습니다.');
        if(namesize===1&&bytes[at+33]<=1){at+=len;continue;}
        const name=new TextDecoder('ascii').decode(bytes.subarray(at+33,at+33+namesize)).replace(/;\d+$/,'').replace(/\.$/,'');
        if(!/^[A-Z0-9_.-]+$/i.test(name)||name==='.'||name==='..'||bytes[at+25]&128||bytes[at+26]||bytes[at+27])throw Error('지원하지 않는 CD 파일 항목입니다.');
        const start=v.getUint32(at+2,true),length=v.getUint32(at+10,true);
        if(start+Math.ceil(length/2048)>sectors)throw Error('CD 파일 범위가 잘못되었습니다.');
        if(bytes[at+25]&2)await walk(start,length,prefix+name+'/',depth+1);
        else files.push({path:prefix+name,name,size:length,read:()=>data(start,length)});
        at+=len;
      }
    }
    await walk(pv.getUint32(158,true),pv.getUint32(166,true),'',0);return files;
  }
  function expandTemplate(input){
    const original=new HdiImage(input);if(original.volumes.length!==1)throw Error('확장할 공용 HDI는 단일 파티션이어야 합니다.');
    const records=original.files.map(e=>({path:e.path,data:original.read(e),metadata:original.bytes.slice(e.p+11,e.p+26)})),v=original.volumes[0];
    const old=original.view,header=old.getUint32(8,true),cylinder=old.getUint32(16,true)*old.getUint32(20,true)*old.getUint32(24,true);
    const cylinders=old.getUint32(28,true)*4,disk=cylinders*cylinder;
    if(disk+header>HdiImage.MAX_BYTES)throw Error('확장 HDI 크기 제한을 초과했습니다.');
    const bytes=new Uint8Array(header+disk);bytes.set(original.bytes.subarray(0,v.root));
    const view=new DataView(bytes.buffer);view.setUint32(12,disk,true);view.setUint32(28,cylinders,true);
    const partition=header+old.getUint32(16,true);view.setUint16(partition+14,cylinders-1,true);
    const total=Math.floor((bytes.length-v.start)/v.s);if(total>65535)throw Error('확장 HDI의 FAT12 크기를 초과했습니다.');
    bytes[v.start+13]=v.c*4;view.setUint16(v.start+19,total,true);view.setUint32(v.start+32,0,true);
    for(let i=0;i<v.fats;i++){const at=v.fat+i*v.fatSize*v.s;bytes.fill(0,at,at+v.fatSize*v.s);bytes.set(original.bytes.subarray(v.fat,v.fat+3),at);}
    const image=new HdiImage(bytes);for(const r of records){const e=image.putFile(r.path,r.data);image.bytes.set(r.metadata,e.p+11);}return image;
  }
  async function prepare(files,recipe,hash,load=async info=>{const r=await fetch(info.source,{cache:'no-cache'});if(!r.ok)throw Error(`설치 자료 다운로드 실패 (${r.status})`);return new Uint8Array(await r.arrayBuffer());}){
    async function asset(info){const b=await load(info);if(b.length!==info.size||await hash(b)!==info.sha256)throw Error('설치 자료 검증에 실패했습니다.');return b;}
    const candidates=[];
    for(const file of files.filter(f=>/\.(hdm|fdi)$/i.test(f.name))){if(file.size>2*1024*1024)continue;try{const image=/\.fdi$/i.test(file.name)?floppy().readFdi(await file.arrayBuffer()):floppy().readHdm(await file.arrayBuffer());
      let valid=await hash(image.bytes.subarray(0,1024))===recipe.fdBootSha256;for(const item of recipe.fdFiles.filter(x=>!x.system)){const e=image.files.find(e=>e.path.toUpperCase()===item.path);if(!e||e.size!==item.size||await hash(image.read(e))!==item.sha256){valid=false;break;}}
      if(valid)candidates.push({image,file});
    }catch(_){/* Unrelated floppy images are ignored. */}}
    if(!candidates.length)throw Error('지원되는 CD 부팅 FD가 없습니다. 해당 게임의 원본 HDM/FDI를 넣어 주세요.');
    candidates.sort((a,b)=>b.image.files.length-a.image.files.length);const fd=candidates[0].image;
    for(const item of recipe.fdFiles){let e=fd.files.find(e=>e.path.toUpperCase()===item.path);
      if(!e){if(!item.system)throw Error(`FD 파일이 없습니다: ${item.path}`);e=fd.putFile(item.path,await asset(item.system));fd.bytes[e.p+11]=item.attributes;}
      if(e.size!==item.size||await hash(fd.read(e))!==item.sha256)throw Error(`지원하지 않는 FD 파일입니다: ${item.path}`);
    }
    let cdFiles,cdError;
    for(const file of files.filter(f=>/\.(img|bin|iso)$/i.test(f.name))){try{const entries=await readIso(file);if(recipe.cdFiles.every(x=>entries.some(e=>e.path.toUpperCase()===x.path&&e.size===x.size))){cdFiles=entries;break;}}catch(e){cdError=e;}}
    if(!cdFiles)throw Error(`필요한 게임 파일이 든 CD IMG/BIN/ISO가 없습니다.${cdError?' '+cdError.message:''}`);
    const template=await asset(recipe.template),image=expandTemplate(template);
    for(const e of fd.files)image.putFile('FD/'+e.path,fd.read(e));
    for(const item of recipe.cdFiles){const e=cdFiles.find(e=>e.path.toUpperCase()===item.path),bytes=await e.read();if(await hash(bytes)!==item.sha256)throw Error(`CD 원본 파일이 다릅니다: ${item.path}`);image.putFile('HD/'+item.path,bytes);}
    return {name:recipe.outputName||'necronomicon-cd',image,finish:async patched=>{
      for(const item of recipe.fdFiles){const e=patched.files.find(e=>e.path==='FD/'+item.path);fd.putFile(item.path,patched.read(e));}
      // Overrides intentionally apply after the manifest (AUTOEXEC and clean save flags).
      for(const item of recipe.fdOverrides)fd.putFile(item.path,Uint8Array.from(item.hex.match(/../g)||[],x=>parseInt(x,16)));
      for(const item of recipe.fdAssets||[])fd.putFile(item.path,await asset(item));
      const output=expandTemplate(template);
      for(const item of recipe.cdFiles.filter(item=>!recipe.hdPaths||recipe.hdPaths.includes(item.path))){const e=patched.files.find(e=>e.path==='HD/'+item.path);output.putFile(item.path,patched.read(e));}
      const copies=recipe.hdCopies||[{source:'MENU/MENU.INI',path:'MENU.INI'}];
      for(const item of copies){const e=patched.files.find(e=>e.path==='HD/'+item.source);if(!e)throw Error(`HDI 복사 원본이 없습니다: ${item.source}`);output.putFile(item.path,patched.read(e));}
      const version=patched.files.find(e=>e.path==='FD/KPATCH.TXT');if(version)output.putFile('KPATCH.TXT',patched.read(version));
      for(const item of recipe.expectedFd){const e=fd.files.find(e=>e.path===item.path);if(!e||await hash(fd.read(e))!==item.sha256)throw Error(`최종 FD 검증 실패: ${item.path}`);}
      for(const item of recipe.expectedHd){const e=output.files.find(e=>e.path===item.path);if(!e||await hash(output.read(e))!==item.sha256)throw Error(`최종 HDI 검증 실패: ${item.path}`);}
      // Validate the serialized outputs, including allocation and directory bounds.
      const reopened=new HdiImage(output.bytes),check=floppy().readHdm(fd.bytes);
      for(const item of recipe.expectedFd){const e=check.files.find(e=>e.path===item.path);if(!e||await hash(check.read(e))!==item.sha256)throw Error('FD 재검증 실패');}
      for(const item of recipe.expectedHd){const e=reopened.files.find(e=>e.path===item.path);if(!e||await hash(reopened.read(e))!==item.sha256)throw Error('HDI 재검증 실패');}
      return [{name:recipe.outputFd||'necronomicon-cd-korean.hdm',data:fd.bytes},{name:recipe.outputHd||'necronomicon-cd-korean.hdi',data:output.bytes}];
    }};
  }
  root.CdInstall={readIso,expandTemplate,prepare};if(typeof module!=='undefined')module.exports=root.CdInstall;
})(typeof window!=='undefined'?window:globalThis);

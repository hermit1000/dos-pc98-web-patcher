'use strict';
(function(root){
  const HdiImage=root.HdiImage||(typeof require!=='undefined'?require('./hdi').HdiImage:null);
  function readHdm(input){
    const bytes=new Uint8Array(input).slice();
    if(bytes.length!==1261568)throw Error('지원되는 HDM은 1,261,568바이트 이미지입니다.');
    // These TDOS disks omit the DOS BPB but use the same 1024-byte FAT12 layout.
    const image=Object.create(HdiImage.prototype);image.bytes=bytes;image.view=new DataView(bytes.buffer);
    // Input floppies are read only. Some contain stale shared FAT tails beyond EOF.
    // Check ownership of the clusters actually occupied by each file; writable HDIs
    // continue to reject overlaps anywhere in a chain.
    image.claim=function(volume,first,size){
      const chain=this.chain(volume,first),used=size===undefined?chain:chain.slice(0,Math.ceil(size/volume.clusterSize));
      if(size!==undefined&&chain.length*volume.clusterSize<size)throw Error('플로피 파일 크기와 FAT 연결이 다릅니다.');
      for(const n of used){const key=`${volume.start}:${n}`;if(this.used.has(key))throw Error('중복 할당된 플로피 데이터입니다.');this.used.add(key);}
    };
    if(image.view.getUint16(11,true)===1024 && bytes[13] && bytes[16]===1){
      image.volumes=[image.readVolume(0,bytes.length)];image.files=[];image.used=new Set();image.visitedEntries=0;
      image.walk(image.volumes[0],null,'',new Set());return image;
    }
    const v=image.view;v.setUint16(11,1024,true);bytes[13]=1;v.setUint16(14,1,true);bytes[16]=2;v.setUint16(17,192,true);v.setUint16(19,1232,true);v.setUint16(22,2,true);
    // The hash-identified original disk A has three stale bytes in FAT copy 2.
    // Read using its primary FAT; input images are never written.
    image.volumes=[{start:0,s:1024,c:1,fats:2,fatSize:2,root:5120,entries:192,data:11264,count:1221,bits:12,fat:1024,clusterSize:1024}];image.files=[];image.used=new Set();image.visitedEntries=0;
    image.walk(image.volumes[0],null,'',new Set());return image;
  }
  function readFdi(input){
    const bytes=new Uint8Array(input);
    if(bytes.byteLength<32||bytes.byteLength>2*1024*1024)throw Error('지원하지 않는 FDI 크기입니다.');
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    const header=view.getUint32(8,true),size=view.getUint32(12,true),sector=view.getUint32(16,true),sectors=view.getUint32(20,true),heads=view.getUint32(24,true),cylinders=view.getUint32(28,true);
    if(header<32||header+size!==bytes.byteLength||size!==1261568||sector!==1024||sectors!==8||heads!==2||cylinders!==77)throw Error('지원하지 않는 FDI 구조입니다. 1.2MB PC-98 FDI만 지원합니다.');
    return readHdm(bytes.subarray(header));
  }
  async function prepare(files,recipe,hash,loadTemplate=async info=>{
    const response=await fetch(info.source,{cache:'no-cache'});
    if(!response.ok)throw Error(`기본 HDI 다운로드 실패 (${response.status})`);
    return new Uint8Array(await response.arrayBuffer());
  }){
    const candidates=[];let base;
    for(const file of files){
      if(recipe.inputTypes && !recipe.inputTypes.includes(file.name.split('.').at(-1).toLowerCase()))continue;
      if(/\.hdi$/i.test(file.name)){
        if(recipe.template){
          if(file.size>HdiImage.MAX_BYTES)continue;
          let image;try{image=new HdiImage(await file.arrayBuffer());}catch(_){continue;}
          for(const entry of image.files)candidates.push({image,entry});
          continue;
        }
        if(base)throw Error('기본 HDI는 한 개만 선택해 주세요.');
        if(file.size>HdiImage.MAX_BYTES)throw Error('HDI 크기 제한을 초과했습니다.');
        base={name:file.name,image:new HdiImage(await file.arrayBuffer())};
      }else if(/\.(hdm|fdi)$/i.test(file.name)){
        if(file.size>2*1024*1024)continue;
        if(/\.hdm$/i.test(file.name)&&file.size!==1261568)continue;
        const buffer=await file.arrayBuffer();
        let image;
        try { image=/\.fdi$/i.test(file.name)?readFdi(buffer):readHdm(buffer); } catch (_) { continue; }
        for(const entry of image.files)candidates.push({image,entry});
      }else if(recipe.files.some(item=>item.source.toUpperCase()===file.name.toUpperCase()&&item.size===file.size)){
        const bytes=new Uint8Array(await file.arrayBuffer());
        candidates.push({entry:{name:file.name,size:bytes.length},image:{read:()=>bytes}});
      }
    }
    const resolved=[];
    const missing=[];
    for(const item of recipe.files){
      let matched;
      for(const candidate of candidates){
        if(candidate.entry.name.toUpperCase()!==item.source.toUpperCase() || (item.size!==undefined && candidate.entry.size!==item.size))continue;
        if(!candidate.digest)candidate.digest=await hash(candidate.image.read(candidate.entry));
        if(candidate.digest===item.sha256){matched=candidate;break;}
      }
      if(matched)resolved.push({item,...matched});else missing.push(item.path);
    }
    if(missing.length)throw Error(`필요한 원본 파일이 없거나 내용이 다릅니다: ${missing.slice(0,8).join(', ')}${missing.length>8?' …':''}`);
    if(recipe.template){
      if(recipe.template.size>HdiImage.MAX_BYTES)throw Error('기본 HDI 크기 제한을 초과했습니다.');
      const bytes=await loadTemplate(recipe.template);
      if(bytes.byteLength!==recipe.template.size||await hash(bytes)!==recipe.template.sha256)throw Error('공통 HDI 템플릿 검증에 실패했습니다.');
      base={name:recipe.outputName||'duellist-powerup.hdi',image:new HdiImage(bytes)};
    }
    if(!base)throw Error('DOS가 설치된 기본 HDI 한 개를 함께 선택해 주세요.');
    if(base.image.volumes.length!==1)throw Error('설치용 HDI는 FAT 파티션 한 개여야 합니다.');
    for(const name of recipe.requiredBaseFiles)if(!base.image.files.some(e=>e.path.toUpperCase()===name))throw Error(`기본 HDI에 필요한 DOS 파일이 없습니다: ${name}`);
    const installFolders=recipe.folders||[recipe.folder];
    if(base.image.files.some(e=>installFolders.some(folder=>e.path.toUpperCase().startsWith(folder.toUpperCase()+'/'))))throw Error('기본 HDI에 게임 폴더가 이미 있습니다. 게임이 설치되지 않은 HDI를 선택해 주세요.');
    const destination=relative=>recipe.folder?`${recipe.folder}/${relative}`:relative;
    for(const {item,image,entry} of resolved){
      const bytes=image.read(entry);
      const installed=base.image.putFile(destination(item.installName||item.path),bytes);
      if(item.dosNameHex){
        if(!/^[a-f0-9]{22}$/i.test(item.dosNameHex))throw Error('잘못된 DOS 파일명입니다.');
        base.image.bytes.set(Uint8Array.from(item.dosNameHex.match(/../g),x=>parseInt(x,16)),installed.p);
        installed.name=item.source;installed.path=destination(item.path);
      }
    }
    for(const item of recipe.generatedFiles||[])base.image.putFile(destination(item.path),Uint8Array.from(item.hex.match(/../g)||[],x=>parseInt(x,16)));
    for(const item of recipe.rootFiles||[])base.image.putFile(item.path,Uint8Array.from(item.hex.match(/../g),x=>parseInt(x,16)));
    if(recipe.disableVirtual86){
      const config=base.image.files.find(e=>e.path.toUpperCase()==='CONFIG.SYS');
      if(config){
        const bytes=base.image.read(config);
        // Preserve non-ASCII comment bytes while editing ASCII DOS directives.
        const text=Array.from(bytes,b=>String.fromCharCode(b)).join('');
        const updated=text.split(/\r?\n/).map(line=>{
          if(/^\s*DEVICE(?:HIGH)?\s*=.*\\(?:VEM486|VEMEMM|EMM386)\.(?:EXE|SYS)(?:\s|$)/i.test(line))return 'REM '+line;
          if(/^\s*DOS\s*=/i.test(line))return 'DOS=LOW';
          return line;
        }).join('\r\n');
        base.image.putFile('CONFIG.SYS',Uint8Array.from(updated,c=>c.charCodeAt(0)));
      }
    }
    const launcher=recipe.launcher||'DUEL.BAT';
    const executable=recipe.executable||'DUEL.EXE';
    if(!/^[A-Z0-9_-]{1,8}\.BAT$/i.test(launcher)||!/^[A-Z0-9_-]{1,8}\.(?:EXE|COM)$/i.test(executable))throw Error('잘못된 실행 파일 설정입니다.');
    const launchBytes=recipe.launcherHex
      ? Uint8Array.from(recipe.launcherHex.match(/../g)||[],x=>parseInt(x,16))
      : new TextEncoder().encode(recipe.launcherContent||`@ECHO OFF\r\nCD \\${recipe.folder}\r\n${executable}\r\n`);
    base.image.putFile(launcher,launchBytes);
    const autoexec=base.image.files.find(e=>e.path.toUpperCase()==='AUTOEXEC.BAT');
    const existing=autoexec?base.image.read(autoexec):new Uint8Array();
    // DOS text can end with Ctrl-Z (or the reference image's trailing Ctrl-backslash).
    let end=existing.length;
    while(end && [0,0x1a,0x1c,10,13].includes(existing[end-1]))end--;
    const text=new TextDecoder('shift-jis').decode(existing.subarray(0,end));
    const alreadyStartsGame=text.split(/\r?\n/).some(line=>{
      const command=line.trim().replace(/^@?CALL\s+/i,'').replace(/^A:\\/i,'').toUpperCase();
      return command===launcher.toUpperCase()||command===executable.toUpperCase();
    });
    if(!alreadyStartsGame){
      const suffix=new TextEncoder().encode(`\r\nCALL A:\\${launcher}\r\n`);
      const bytes=new Uint8Array(end+suffix.length);bytes.set(existing.subarray(0,end));bytes.set(suffix,end);
      base.image.putFile('AUTOEXEC.BAT',bytes);
    }
    return base;
  }
  function redirectCdStartup(image, settings) {
    const {folder,command,cdCommand}=settings;
    if(!/^[A-Z0-9_-]{1,8}$/i.test(folder)||!/^[A-Z0-9_-]{1,8}\.(?:EXE|COM)$/i.test(command)||!/^[A-Z0-9_-]{1,8}$/i.test(cdCommand))throw Error('잘못된 HDI 실행 설정입니다.');
    if(!image.files.some(e=>e.path.toUpperCase()===`${folder}/${command}`.toUpperCase()))throw Error('HDI에서 게임 실행 파일을 찾지 못했습니다.');
    const entry=image.files.find(e=>e.path.toUpperCase()==='AUTOEXEC.BAT');
    if(!entry)throw Error('HDI에 AUTOEXEC.BAT가 없습니다.');
    const bytes=image.read(entry),text=Array.from(bytes,b=>String.fromCharCode(b)).join(''),lines=text.split(/\r?\n/);
    const index=lines.findIndex((line,i)=>line.trim().toUpperCase()==='Q:'&&lines[i+1]?.trim().toUpperCase()===cdCommand.toUpperCase());
    if(index<0){
      if(lines.some((line,i)=>line.trim().toUpperCase()===`CD \\${folder}`.toUpperCase()&&lines[i+1]?.trim().toUpperCase()===command.toUpperCase()))return;
      throw Error('원본과 다른 자동 실행 설정입니다. AUTOEXEC.BAT의 게임 실행 경로를 확인해 주세요.');
    }
    lines.splice(index,2,'A:',`CD \\${folder}`,command);
    image.putFile('AUTOEXEC.BAT',Uint8Array.from(lines.join('\r\n'),c=>c.charCodeAt(0)));
  }
  root.ImageInstall={readHdm,readFdi,prepare,redirectCdStartup};
  if(typeof module!=='undefined')module.exports=root.ImageInstall;
})(typeof window!=='undefined'?window:globalThis);

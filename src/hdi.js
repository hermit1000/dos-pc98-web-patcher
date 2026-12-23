'use strict';
(function (root) {
  const HdiInput = {
    validate(files, platform, manifest) {
      // Some packages patch entire disk images as ordinary input files.
      const diskTargets = manifest?.targets?.length && manifest.targets.every(target => /\.(hdm|d88|d98|fdi|fdd)$/i.test(target.sourcePath || target.path));
      if (diskTargets) return;
      const loose = [...files].filter(file => !file.webkitRelativePath || !file.webkitRelativePath.includes('/'));
      const images = loose.filter(file => /\.(hdi|nhd|thd|fdi|d88|d98|fdd|iso|bin|cue|img|ima|vhd)$/i.test(file.name));
      if (!images.length) return;
      const unsupported = images.find(file => !/\.hdi$/i.test(file.name));
      const guide = '이미지에서 게임 파일을 추출한 뒤 기존 폴더 선택 방식으로 패치해 주세요.';
      if (unsupported) throw Error(`지원하지 않는 이미지 형식입니다: ${unsupported.name}. 직접 입력은 PC-98 FAT12/16 HDI만 지원합니다. ${guide}`);
      if (platform !== 'PC-98') throw Error(`이 게임은 HDI 직접 패치를 지원하지 않습니다. ${guide}`);
      if (files.length !== 1) throw Error('HDI 직접 패치는 이미지 한 개만 선택해 주세요.');
    }
  };
  class HdiImage {
    static MAX_BYTES = 256 * 1024 * 1024;
    constructor(input) {
      if (input.byteLength > HdiImage.MAX_BYTES) throw Error('HDI는 최대 256 MiB까지 지원합니다.');
      this.bytes = new Uint8Array(input).slice();
      this.view = new DataView(this.bytes.buffer);
      const u32 = (p) => this.view.getUint32(p, true);
      if (this.bytes.length < 4096) throw Error('HDI 헤더가 잘못되었습니다.');
      const header = u32(8), diskSize = u32(12), sector = u32(16), heads = u32(24), track = u32(20);
      if (header < 32 || header + diskSize !== this.bytes.length || ![256,512,1024].includes(sector) || !heads || !track) throw Error('지원하지 않는 HDI 구조입니다.');
      if (header + sector + 512 > this.bytes.length || diskSize !== sector * heads * track * u32(28)) throw Error('HDI 디스크 범위가 잘못되었습니다.');
      this.volumes = [];
      const ranges = [];
      for (let p = header + sector; p + 32 <= header + sector + 512; p += 32) {
        if (!(this.bytes[p] & 0x7f)) continue;
        const start = header + ((this.view.getUint16(p+10,true)*heads + this.bytes[p+9])*track + this.bytes[p+8])*sector;
        const endCylinder = this.view.getUint16(p+14,true);
        const end = header + (endCylinder + 1) * heads * track * sector;
        if (start < header + heads * track * sector || start >= end || end > this.bytes.length || ranges.some(r => start < r.end && end > r.start)) throw Error('HDI 파티션 범위가 잘못되었거나 겹칩니다.');
        ranges.push({start,end});
        try { this.volumes.push(this.readVolume(start, end)); } catch (_) { /* Unsupported partitions remain untouched. */ }
      }
      if (!this.volumes.length) throw Error('지원되는 FAT12/16 파티션이 없습니다.');
      this.files = [];
      this.used = new Set();
      this.visitedEntries = 0;
      for (const volume of this.volumes) this.walk(volume, null, '', new Set());
    }
    readVolume(start, end) {
      const v=this.view, s=v.getUint16(start+11,true), c=this.bytes[start+13], reserved=v.getUint16(start+14,true), fats=this.bytes[start+16], entries=v.getUint16(start+17,true), total=v.getUint16(start+19,true)||v.getUint32(start+32,true), fatSize=v.getUint16(start+22,true);
      if (![512,1024,2048,4096].includes(s)||!c||(c&(c-1))||!reserved||!fats||fats>2||!entries||!fatSize||start+total*s>end) throw Error('잘못된 FAT 파티션');
      const root=start+(reserved+fats*fatSize)*s, data=root+Math.ceil(entries*32/s)*s, count=Math.floor((start+total*s-data)/(s*c)), bits=count<4085?12:16;
      if (count<1||count>=65525||Math.ceil((count+2)*bits/8)>fatSize*s) throw Error('지원하지 않는 FAT');
      const volume={start,s,c,fats,fatSize,root,entries,data,count,bits,fat:start+reserved*s,clusterSize:s*c};
      for(let n=1;n<fats;n++) for(let i=0;i<Math.ceil((count+2)*bits/8);i++) if(this.bytes[volume.fat+i]!==this.bytes[volume.fat+n*fatSize*s+i]) throw Error('FAT 사본 불일치');
      return volume;
    }
    fat(v,n,value) {
      const offset=v.bits===12?Math.floor(n*3/2):n*2;
      if(value===undefined){const x=this.view.getUint16(v.fat+offset,true);return v.bits===12?(n&1?x>>4:x&4095):x;}
      for(let copy=0;copy<v.fats;copy++) {const p=v.fat+copy*v.fatSize*v.s+offset,old=this.view.getUint16(p,true);this.view.setUint16(p,v.bits===16?value:n&1?(old&15)|(value<<4):(old&0xf000)|value,true);}
    }
    chain(v,first) {
      if (!first) return [];
      const list=[],seen=new Set();let n=first;
      while(n<(v.bits===12?0xff8:0xfff8)) {if(n<2||n>=v.count+2||seen.has(n))throw Error('손상된 FAT 클러스터 연결입니다.');seen.add(n);list.push(n);n=this.fat(v,n);}
      return list;
    }
    positions(v,first) {
      if(first===null)return Array.from({length:v.entries},(_,i)=>v.root+i*32);
      return this.chain(v,first).flatMap(n=>Array.from({length:v.clusterSize/32},(_,i)=>v.data+(n-2)*v.clusterSize+i*32));
    }
    claim(v, first) {
      for (const n of this.chain(v,first)) { const key = `${v.start}:${n}`; if(this.used.has(key)) throw Error('중복 할당된 FAT 클러스터입니다.'); this.used.add(key); }
    }
    walk(v,first,path,seen,depth=0) {
      if(depth>64) throw Error('HDI 폴더 깊이 제한을 초과했습니다.');
      if(first !== null) this.claim(v,first);
      if(first!==null){if(seen.has(first))throw Error('중복 디렉터리입니다.');seen.add(first);}
      for(const p of this.positions(v,first)) {
        if(++this.visitedEntries>100000) throw Error('HDI 디렉터리 항목 제한을 초과했습니다.');
        if(!this.bytes[p])break;
        const attr=this.bytes[p+11];if(this.bytes[p]===229||attr===15||attr&8)continue;
        const decode=(a,b)=>new TextDecoder('shift-jis').decode(this.bytes.subarray(a,b)).trim();
        const base=decode(p,p+8),ext=decode(p+8,p+11);if(base==='.'||base==='..')continue;
        const name=base+(ext?'.'+ext:''),full=path+name,cluster=this.view.getUint16(p+26,true);
        if(attr&16){if(cluster<2)throw Error('잘못된 디렉터리 클러스터입니다.');this.walk(v,cluster,full+'/',seen,depth+1);}
        else {const entry={path:full,name,size:this.view.getUint32(p+28,true),p,volume:v};this.claim(v,cluster,entry.size);this.files.push(entry);}
      }
    }
    read(entry) {
      const v=entry.volume,chain=this.chain(v,this.view.getUint16(entry.p+26,true));
      if(entry.size>HdiImage.MAX_BYTES||chain.length*v.clusterSize<entry.size)throw Error('파일 크기와 FAT 연결이 다릅니다.');
      const out=new Uint8Array(entry.size);
      let at=0;for(const n of chain){const len=Math.min(v.clusterSize,out.length-at);if(!len)break;out.set(this.bytes.subarray(v.data+(n-2)*v.clusterSize,v.data+(n-2)*v.clusterSize+len),at);at+=len;}return out;
    }
    write(entry,bytes) {
      const v=entry.volume,old=this.chain(v,this.view.getUint16(entry.p+26,true)),need=Math.ceil(bytes.length/v.clusterSize),chain=old.slice(0,need);
      for(let n=2;chain.length<need&&n<v.count+2;n++)if(this.fat(v,n)===0)chain.push(n);
      if(chain.length<need)throw Error('HDI 내부 여유 공간이 부족합니다.');
      for(const n of old)this.fat(v,n,0);
      chain.forEach((n,i)=>{this.fat(v,n,chain[i+1]||(v.bits===12?0xfff:0xffff));const p=v.data+(n-2)*v.clusterSize;this.bytes.fill(0,p,p+v.clusterSize);this.bytes.set(bytes.subarray(i*v.clusterSize,(i+1)*v.clusterSize),p);});
      this.view.setUint16(entry.p+26,chain[0]||0,true);this.view.setUint32(entry.p+28,bytes.length,true);entry.size=bytes.length;
    }
    putFile(path, bytes, volume = this.volumes[0]) {
      const parts=path.split('/');
      if(parts.some(part=>! /^[A-Z0-9_!#$%&'()@^`{}~-]{1,8}(\.[A-Z0-9_!#$%&'()@^`{}~-]{1,3})?$/i.test(part))) throw Error('설치 경로는 DOS 8.3 이름이어야 합니다.');
      let first=null;
      const create=(name, directory)=>{
        const positions=this.positions(volume,first);
        let p=positions.find(p=>this.bytes[p]!==229&&this.bytes[p]!==0&&new TextDecoder('shift-jis').decode(this.bytes.subarray(p,p+8)).trim().toUpperCase()+(this.bytes.subarray(p+8,p+11).some(x=>x!==32)?'.'+new TextDecoder('shift-jis').decode(this.bytes.subarray(p+8,p+11)).trim().toUpperCase():'')===name.toUpperCase());
        if(p!==undefined){if(Boolean(this.bytes[p+11]&16)!==directory)throw Error('설치 경로가 기존 파일과 충돌합니다.');return p;}
        let i=positions.findIndex(p=>!this.bytes[p]||this.bytes[p]===229);
        if(i<0){
          if(first===null)throw Error('HDI 루트 디렉터리에 빈 항목이 없습니다.');
          let n=2;while(n<volume.count+2&&this.fat(volume,n)!==0)n++;
          if(n>=volume.count+2)throw Error('HDI 공간이 부족합니다.');
          const chain=this.chain(volume,first);this.fat(volume,chain.at(-1),n);this.fat(volume,n,volume.bits===12?0xfff:0xffff);
          const at=volume.data+(n-2)*volume.clusterSize;this.bytes.fill(0,at,at+volume.clusterSize);
          i=positions.length;for(let offset=0;offset<volume.clusterSize;offset+=32)positions.push(at+offset);
        }
        p=positions[i];const end=!this.bytes[p];this.bytes.fill(0,p,p+32);
        const [base,ext='']=name.toUpperCase().split('.');this.bytes.set(new TextEncoder().encode(base.padEnd(8)+ext.padEnd(3)),p);this.bytes[p+11]=directory?16:32;
        if(end&&i+1<positions.length)this.bytes[positions[i+1]]=0;
        if(directory){let n=2;while(n<volume.count+2&&this.fat(volume,n)!==0)n++;if(n>=volume.count+2)throw Error('HDI 공간이 부족합니다.');this.fat(volume,n,volume.bits===12?0xfff:0xffff);this.view.setUint16(p+26,n,true);const at=volume.data+(n-2)*volume.clusterSize;this.bytes.fill(0,at,at+volume.clusterSize);for(const [offset,label,cluster] of [[0,'.          ',n],[32,'..         ',first||0]]){this.bytes.set(new TextEncoder().encode(label),at+offset);this.bytes[at+offset+11]=16;this.view.setUint16(at+offset+26,cluster,true);}}
        return p;
      };
      for(const part of parts.slice(0,-1))first=this.view.getUint16(create(part,true)+26,true);
      const p=create(parts.at(-1),false);
      let entry=this.files.find(e=>e.volume===volume&&e.p===p);
      if(!entry){entry={path,name:parts.at(-1),p,size:0,volume};this.files.push(entry);}
      this.write(entry,bytes);return entry;
    }
    putVersion(sibling,bytes) {
      const path=sibling.path.split('/').slice(0,-1).concat('KPATCH.TXT').join('/');
      let entry=this.files.find(f=>f.volume===sibling.volume&&f.path.toUpperCase()===path.toUpperCase());
      if(!entry){
        const v=sibling.volume;let first=null;
        const parent=sibling.path.split('/').slice(0,-1);
        for(const name of parent){const p=this.positions(v,first).find(p=>this.bytes[p]!==229&&(this.bytes[p+11]&16)&&new TextDecoder('shift-jis').decode(this.bytes.subarray(p,p+8)).trim()===name);if(p===undefined)throw Error('게임 디렉터리를 찾지 못했습니다.');first=this.view.getUint16(p+26,true);}
        const positions=this.positions(v,first);
        let i=positions.findIndex(p=>!this.bytes[p]||this.bytes[p]===229);
        if(i<0){
          if(first===null)throw Error('버전 기록을 넣을 루트 디렉터리 공간이 부족합니다.');
          let n=2;while(n<v.count+2&&this.fat(v,n)!==0)n++;
          if(n>=v.count+2)throw Error('버전 기록을 넣을 HDI 여유 공간이 부족합니다.');
          const chain=this.chain(v,first);
          this.fat(v,chain.at(-1),n);this.fat(v,n,v.bits===12?0xfff:0xffff);
          const at=v.data+(n-2)*v.clusterSize;this.bytes.fill(0,at,at+v.clusterSize);
          i=positions.length;for(let offset=0;offset<v.clusterSize;offset+=32)positions.push(at+offset);
        }
        const p=positions[i],wasEnd=!this.bytes[p];this.bytes.fill(0,p,p+32);this.bytes.set(new TextEncoder().encode('KPATCH  TXT'),p);this.bytes[p+11]=32;if(wasEnd&&i+1<positions.length)this.bytes[positions[i+1]]=0;
        entry={path,name:'KPATCH.TXT',p,size:0,volume:v};this.files.push(entry);
      }
      this.write(entry,bytes);
    }
  }
  root.HdiImage=HdiImage;
  root.HdiInput=HdiInput;
  if(typeof module!=='undefined')module.exports={HdiImage,HdiInput};
})(typeof window!=='undefined'?window:globalThis);

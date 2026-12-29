'use strict';
// .neko v1 is a small, deliberately restricted ZIP profile shared with scripts/neko.py.
// No network, executable content, archive-provided URLs or filesystem access.
const NekoPack=(()=>{
  const {pack:rules,version,license,credits}=window.STUDIO_KIT;
  const encode=new TextEncoder(), decode=new TextDecoder('utf-8',{fatal:true});
  const bytes=s=>encode.encode(s), json=obj=>bytes(JSON.stringify(obj,null,2)+'\n');
  const text=(zh,en)=>lang==='en'?en:zh;
  function check(test,why){
    if(!test)throw Error(why||text('角色包损坏或格式不受支持','Damaged or unsupported package'));
  }
  const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const string=(s,n=80)=>typeof s==='string'&&s.length&&[...s].length<=n&&s===s.trim()
    &&!(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(s));
  const num=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
  const crcTable=Uint32Array.from({length:256},(_,n)=>{
    for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);
    return n;
  });
  function crc(data){
    let v=0xffffffff;
    for(let i=0;i<data.length;i++)v=(v>>>8)^crcTable[(v^data[i])&255];
    return (v^0xffffffff)>>>0;
  }
  async function hash(data){
    check(globalThis.crypto?.subtle,text('请在本机打开离线网页或使用 localhost','Open the local HTML or use localhost'));
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
    return Array.from(digest,n=>n.toString(16).padStart(2,'0')).join('');
  }
  function validPath(path){
    if(['manifest.json','settings.json','contacts.json','preview.png','LICENSE','CREDITS.md'].includes(path))return true;
    if(/^Animations\/[a-z][a-z0-9_-]{0,39}\/(animation\.json|\d{3}\.png)$/.test(path))return true;
    const m=/^([a-zA-Z]+)(?:\/\d{3})?\.png$/.exec(path);
    return !!m&&rules.motions.includes(m[1]);
  }
  function budget(path,len,total){
    check(validPath(path),text('包含不允许的文件或路径','Unexpected file or path'));
    check(len>0&&len<=(path.endsWith('.png')?rules.maxFile:rules.maxText)&&total+len<=rules.maxBytes,
          text('文件为空或超过大小限制','Empty file or size limit exceeded'));
    return total+len;
  }
  async function inflate(data,size){
    const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const reader=stream.getReader(),raw=new Uint8Array(size);
    let used=0;
    while(true){
      const {value,done}=await reader.read();
      if(done)break;
      if(used+value.length>size){await reader.cancel();check(false)}
      raw.set(value,used);used+=value.length;
    }
    check(used===size);
    return raw;
  }
  async function unzip(raw){
    const v=new DataView(raw.buffer,raw.byteOffset,raw.length);
    const u=i=>v.getUint16(i,true),d=i=>v.getUint32(i,true),end=raw.length-22;
    check(end>=0&&d(end)===0x06054b50&&!d(end+4)&&!u(end+20));
    const count=u(end+10),start=d(end+16),files=new Map();
    check(count>0&&count<=rules.maxEntries&&u(end+8)===count&&start+d(end+12)===end);
    let at=start,head=0,total=0;
    for(let i=0;i<count;i++){
      check(at+46<=end&&d(at)===0x02014b50);
      const flags=u(at+8),method=u(at+10),checksum=d(at+16),length=d(at+20),size=d(at+24),n=u(at+28);
      const attr=d(at+38),type=attr>>>28;
      check([0,0x800].includes(flags)&&[0,8].includes(method)&&!u(at+30)&&!u(at+32)&&!u(at+34)
            &&(type===0||type===8)&&!(attr&16)&&n>0&&n<128&&head===d(at+42)&&at+46+n<=end);
      const name=raw.subarray(at+46,at+46+n);
      check(name.every(c=>c>=32&&c<127));
      const path=decode.decode(name);
      check(!files.has(path));
      total=budget(path,size,total);
      const begin=head+30+n;
      check(begin+length<=start&&d(head)===0x04034b50&&u(head+6)===flags&&u(head+8)===method
        &&d(head+14)===checksum&&d(head+18)===length&&d(head+22)===size&&u(head+26)===n&&!u(head+28)
        &&name.every((x,j)=>x===raw[head+30+j]));
      const data=raw.subarray(begin,begin+length);
      const content=method===0?data:await inflate(data,size);
      check(content.length===size&&crc(content)===checksum,text('ZIP 校验失败','ZIP integrity check failed'));
      files.set(path,content);
      head=begin+length;at+=46+n;
    }
    check(at===end&&head===start);
    return files;
  }
  function zip(files){
    const parts=[],directory=[];
    let offset=0,total=0;
    for(const path of [...files.keys()].sort()){
      const name=bytes(path),data=files.get(path),sum=crc(data);
      total=budget(path,data.length,total);
      const local=new Uint8Array(30+name.length),dir=new Uint8Array(46+name.length);
      const l=new DataView(local.buffer),h=new DataView(dir.buffer);
      l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(12,33,true);
      l.setUint32(14,sum,true);l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);
      l.setUint16(26,name.length,true);local.set(name,30);
      h.setUint32(0,0x02014b50,true);h.setUint16(4,0x0314,true);dir.set(local.subarray(4,30),6);
      h.setUint32(38,0x81a40000,true);h.setUint32(42,offset,true);dir.set(name,46);
      parts.push(local,data);directory.push(dir);offset+=local.length+data.length;
    }
    const end=new DataView(new ArrayBuffer(22));
    end.setUint32(0,0x06054b50,true);end.setUint16(8,files.size,true);end.setUint16(10,files.size,true);
    end.setUint32(12,directory.reduce((n,e)=>n+e.length,0),true);end.setUint32(16,offset,true);
    const out=new Blob([...parts,...directory,end],{type:'application/octet-stream'});
    check(out.size<=rules.maxArchive,text('角色包超过 30 MiB','Pack exceeds 30 MiB'));
    return out;
  }
  function readJSON(files,path){
    check(files.has(path),text('缺少 ','Missing ')+path);
    const data=JSON.parse(decode.decode(files.get(path)));
    check(obj(data),path);
    return data;
  }
  function semver(v){
    check(typeof v==='string'&&/^(0|[1-9]\d{0,7})(\.(0|[1-9]\d{0,7})){2}$/.test(v),'version');
    return v.split('.').map(x=>x.padStart(8,'0')).join('');
  }
  function metadata(m,listing=false){
    const keys=['id','version','name','author','license','species','tags','minStudioVersion','formatVersion','files'];
    check(Object.keys(m).length===keys.length&&keys.every(k=>Object.hasOwn(m,k))&&obj(m.files)
      &&m.formatVersion===rules.formatVersion,text('不支持的角色包格式','Unsupported pack format'));
    if(!listing)check(semver(m.minStudioVersion)<=semver(version),text('请升级 Studio 至 ','Update Studio to ')+m.minStudioVersion);
    semver(m.version);
    check(string(m.id,97)&&/^[a-z0-9][a-z0-9_-]{0,47}\/[a-z0-9][a-z0-9_-]{0,47}$/.test(m.id)
      &&string(m.name)&&bytes(m.name).length<=160&&!/^[.-]|[\/\\:]/.test(m.name)
      &&['author','license','species'].every(k=>string(m[k]))&&Array.isArray(m.tags)
      &&m.tags.length<=16&&m.tags.every(t=>string(t,32)),'manifest.json');
  }
  function options(o,clips){
    const fields=['facing','drag','personality','prop','customBehavior','basicOnly','furColor','ballColor'];
    check(Object.keys(o).every(k=>Object.hasOwn(rules.ranges,k)||fields.includes(k))
      &&['left','right','fixed'].includes(o.facing)&&Object.hasOwn(o,'height')&&Object.hasOwn(o,'anchor'),'settings.json');
    for(const [k,range] of Object.entries(rules.ranges))if(Object.hasOwn(o,k))check(num(o[k],...range),k);
    for(const k of ['basicOnly','customBehavior'])if(Object.hasOwn(o,k))check(typeof o[k]==='boolean',k);
    for(const k of ['furColor','ballColor'])if(Object.hasOwn(o,k))check(typeof o[k]==='string'&&/^#[\da-f]{6}$/i.test(o[k]),k);
    const {personality:mood='classic',drag}=o;
    check(typeof mood==='string'&&typeof drag==='string'&&Object.hasOwn(rules.moods,mood)&&Object.hasOwn(rules.drags,drag),'personality / drag');
    const {prop=({push:'yarn',yarn:'yarn',carry:'tennis'})[drag]||'none'}=o;
    check(rules.props.includes(prop)&&(drag!=='follow'||prop==='none')&&(drag!=='yarn'||prop==='yarn')
      &&(!['push','carry'].includes(drag)||prop!=='none')
      &&(!o.basicOnly||(mood==='classic'&&['follow','pull'].includes(drag)&&prop==='none')),'drag / prop');
    for(const k of [...rules.moods[mood],...rules.drags[drag]])check(clips.has(k),text('缺少动作 ','Missing clip ')+k);
  }
  function png(data,budget){
    const v=new DataView(data.buffer,data.byteOffset,data.length),u=i=>v.getUint32(i);
    check(data.length>=33&&u(0)===0x89504e47&&u(4)===0x0d0a1a0a&&u(8)===13&&u(12)===0x49484452&&data[28]===0,'PNG');
    const w=u(16),h=u(20);
    check(num(w,1,8192)&&num(h,1,8192)&&w*h<=Math.min(rules.maxPixels,budget),'PNG · '+w+' × '+h);
    let at=8,last=0;
    while(at+12<=data.length){
      const length=u(at),end=at+8+length,kind=u(at+4);
      check(end+4<=data.length&&kind!==0x6163544c&&kind!==0x6663544c&&kind!==0x66644154
        &&(at===8||kind!==0x49484452)&&crc(data.subarray(at+4,end))===u(end),'PNG CRC');
      last=kind;at=end+4;
      if(kind===0x49454e44){check(length===0);break}
    }
    check(at===data.length&&last===0x49454e44,'PNG');
    return {w,h};
  }
  function sequence(paths,prefix){
    paths.sort();
    check(paths.length&&paths.every((p,i)=>p===prefix+'/'+String(i+1).padStart(3,'0')+'.png'),
          text('帧序号不连续 · ','Frame gap · ')+prefix);
  }
  async function inspect(files,progress){
    check(files.size<=rules.maxEntries);
    const meta=readJSON(files,'manifest.json'),opts=readJSON(files,'settings.json');
    metadata(meta);
    check(Object.keys(meta.files).length===files.size-1,'manifest.json');
    const clips=new Map(),shapes=new Map(),custom=new Map(),animations=[],triggers=new Set();
    let left=rules.maxTotalPixels,done=0;
    for(const [path,data] of files){
      if(path==='manifest.json')continue;
      check(await hash(data)===meta.files[path],'SHA-256 · '+path);
      if(path.startsWith('Animations/')){
        const key=path.split('/')[1];
        if(!custom.has(key))custom.set(key,[]);
        if(path.endsWith('.png'))custom.get(key).push(path);
      }
      if(!path.endsWith('.png')){decode.decode(data);continue}
      const shape=png(data,left);
      left-=shape.w*shape.h;shapes.set(path,shape);
      if(path==='preview.png'||path.includes('Animations/'))continue;
      const key=path.split('/')[0].replace(/\.png$/,'');
      if(!clips.has(key))clips.set(key,[]);
      clips.get(key).push(path);
      if(++done%60===0)progress?.(done,files.size);
    }
    check(clips.has('idle'),text('缺少待机动作','Missing idle clip'));
    for(const [key,paths] of clips)if(paths.length!==1||paths[0]!==key+'.png')sequence(paths,key);
    options(opts,clips);
    const contacts=files.has('contacts.json')?readJSON(files,'contacts.json'):{};
    for(const [k,points] of Object.entries(contacts)){
      check(['push','carry'].includes(k)&&Array.isArray(points)&&points.length===clips.get(k)?.length
        &&points.every(p=>Array.isArray(p)&&p.length===2&&p.every(x=>num(x,-128,128))),'contacts.json');
    }
    if(clips.has('biteFish'))check(clips.get('biteFish').length===clips.get('carry')?.length,'biteFish / carry');
    const home=shapes.get(clips.get('idle')[0]);
    for(const [key,paths] of custom){
      const prefix='Animations/'+key,a=readJSON(files,prefix+'/animation.json');
      sequence(paths,prefix);
      check(Object.keys(a).every(k=>['id','title','english','trigger','duration'].includes(k))&&a.id===key&&string(a.title,48)
        &&(!Object.hasOwn(a,'english')||string(a.english))&&num(a.duration,.1,15)&&rules.triggers.includes(a.trigger)
        &&(a.trigger==='menu'||!triggers.has(a.trigger))&&num(paths.length,2,240)
        &&paths.every(p=>shapes.get(p).w===home.w&&shapes.get(p).h===home.h),prefix);
      triggers.add(a.trigger);animations.push(a);clips.set('custom.'+key,paths);
    }
    return {meta,opts,contacts,animations,clips,shapes};
  }

  function tint(pixels,color,ball=false){
    const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
    for(let i=0;i<pixels.length;i+=4){
      const r=pixels[i],g=pixels[i+1],b=pixels[i+2],a=pixels[i+3]/255;
      if(a<=.25||(r-b)*a<=10||(g-b)*a<=5||r<g||(!ball&&g*3<=r))continue;
      const light=(2*r+3*g+b)/1530,shade=Math.min(1,light/.68),gloss=Math.max(0,(light-.68)/.32);
      for(let j=0;j<3;j++)pixels[i+j]=rgb[j]*shade*(1-gloss)+255*gloss;
    }
  }
  function pngBlob(canvas){
    if(canvas.convertToBlob)return canvas.convertToBlob({type:'image/png'});
    return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PNG')),'image/png'));
  }
  // Decode one frame at a time. Keep compressed artwork, not hundreds of bitmaps.
  async function checkImage(canvas,blob,shape,color,preview){
    const image=await createImageBitmap(blob);
    const {w,h}=shape;
    try{
      check(image.width===w&&image.height===h,'PNG');
      if(preview)return blob;
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      ctx.clearRect(0,0,w,h);
      ctx.drawImage(image,0,0);
      const pixels=ctx.getImageData(0,0,w,h);
      let clear=false,visible=false;
      for(let i=3;i<pixels.data.length&&!(clear&&visible);i+=4){
        clear||=pixels.data[i]<40;visible||=pixels.data[i]>64;
      }
      check(visible&&clear,text('画面为空或缺少透明背景','Expected visible artwork with transparency'));
      if(color){tint(pixels.data,color);ctx.putImageData(pixels,0,0);return await pngBlob(canvas)}
      return blob;
    }finally{image.close()}
  }
  function checkListing(row){
    check(obj(row)&&typeof row.sha256==='string'&&/^[a-f0-9]{64}$/.test(row.sha256)
      &&typeof row.previewSha256==='string'&&/^[a-f0-9]{64}$/.test(row.previewSha256)
      &&Number.isInteger(row.bytes)&&num(row.bytes,22,rules.maxArchive)
      &&Number.isInteger(row.frames)&&num(row.frames,1,rules.maxEntries));
    const {id,version,name,author,license,species,tags,formatVersion,minStudioVersion}=row;
    semver(minStudioVersion);
    metadata({id,version,name,author,license,species,tags,formatVersion,minStudioVersion,files:{}},true);
    return semver(minStudioVersion)<=semver(window.STUDIO_KIT.version);
  }
  function matchListing(row,{sha,meta}){
    if(!row)return;
    check(row.sha256===sha && row.previewSha256===meta.files['preview.png']
      && row.frames===Object.keys(meta.files).filter(k=>k.endsWith('.png')&&k!=='preview.png').length
      && Object.keys(meta).every(k=>k==='files'||JSON.stringify(meta[k])===JSON.stringify(row[k])),
      text('角色包与目录记录不符','Pack does not match the catalog'));
  }
  async function open(file,progress,row){
    check(file.size<=rules.maxArchive,text('角色包超过 30 MiB','Pack exceeds 30 MiB'));
    const raw=new Uint8Array(await file.arrayBuffer());
    const sha=await hash(raw);
    const duplicate=actors.find(a=>a.trial?.sha===sha);
    if(row)check(row.bytes===file.size&&sha===row.sha256,'SHA-256');
    if(duplicate){matchListing(row,duplicate.trial);return duplicate}
    check(actors.filter(a=>a.trial).length<4,text('可同时试养 4 只，请先结束一只试养','Finish a trial first (4 open)'));
    const files=await unzip(raw);
    const {meta,opts,contacts,animations,clips,shapes}=await inspect(files);
    matchListing(row,{sha,meta});
    // Avoid waiting for the main canvas idle queue on every tinted frame.
    const canvas=typeof OffscreenCanvas!=='undefined'&&OffscreenCanvas.prototype.convertToBlob
      ?new OffscreenCanvas(1,1):document.createElement('canvas');
    const urls=[],actions={};
    const trial={files,sha,meta,release:()=>urls.forEach(url=>URL.revokeObjectURL(url))};
    let done=0;
    try{
      for(const [key,paths] of clips){
        const list=[];
        for(const path of paths){
          const {w,h}=shapes.get(path);
          const source=new Blob([files.get(path)],{type:'image/png'});
          const image=await checkImage(canvas,source,{w,h},key==='biteFish'?null:opts.furColor,false);
          const url=URL.createObjectURL(image);
          urls.push(url);
          const scale=Math.min(opts.height/h,184/w);
          list.push([0,0,w,h,-w*scale/2,-h*scale*opts.anchor,w*scale,h*scale,{url}]);
          if(++done%24===0)progress(done,shapes.size);
        }
        actions[key]=[list];
      }
      if(files.has('preview.png'))await checkImage(canvas,new Blob([files.get('preview.png')],{type:'image/png'}),shapes.get('preview.png'),null,true);
      let yarnArt;
      if(opts.ballColor){
        const frames=[];
        for(const box of propArt.yarn[0]){
          await loadImage(box[8]);
          canvas.width=box[2];canvas.height=box[3];
          const ctx=canvas.getContext('2d',{willReadFrequently:true});
          ctx.drawImage(box[8].image,0,0);
          try{
            const layer=ctx.getImageData(0,0,canvas.width,canvas.height);
            tint(layer.data,opts.ballColor,true);ctx.putImageData(layer,0,0);
          }catch{break}
          const url=URL.createObjectURL(await pngBlob(canvas));urls.push(url);
          frames.push([...box.slice(0,8),{url}]);
        }
        if(frames.length)yarnArt=[frames];
      }
      const actor={name:meta.name,...opts,actions,animations,contacts,trial,yarnArt};
      await loadImage(frameFor(actor,'sit')[8]);
      return actor;
    }catch(error){trial.release();throw error}
  }
  function unpackData(url){
    return Uint8Array.from(atob(url.slice(url.indexOf(',')+1)),c=>c.charCodeAt(0));
  }
  function safeName(name){
    return [...name.replace(/[\/\\:\x00-\x1f]/g,'-').trim().replace(/^[.-]+/,'')].slice(0,40).join('')||'Pet';
  }
  async function sources(actor,progress){
    if(actor.trial)return new Map(actor.trial.files);
    const files=new Map(),canvas=document.createElement('canvas');
    if(actor.pngFile){
      files.set('idle.png',new Uint8Array(await actor.pngFile.arrayBuffer()));
    }else{
      let done=0,scale=1;
      const list=Object.entries(actor.actions).filter(([k,v])=>v&&k!=='ball').map(([key,groups])=>[
        key.startsWith('custom.')?'Animations/'+key.slice(7):key,groups[2]||groups[0]
      ]);
      const total=list.reduce((sum,[,frames])=>sum+frames.length,0);
      check(total<rules.maxEntries,text('动画帧过多','Too many frames'));
      if(actor.trimmed){
        // The desktop atlas is cropped per pose. Restore a common foot line.
        canvas.width=352;canvas.height=256;
        for(const [,frames] of list)for(const [,,,,x,y,w,h] of frames){
          scale=Math.min(scale,87/Math.max(1,-x,x+w),104/Math.max(1,-y),22/Math.max(1,y+h));
        }
      }
      let size=0;
      for(const [prefix,frames] of list){
        for(const [i,frame] of frames.entries()){
          const asset=frame[8]||actor;
          let data;
          if(asset.url.startsWith('data:image/png;base64,')){
            data=unpackData(asset.url);
          }else{
            await loadImage(asset);
            const [sx,sy,sw,sh,x,y,w,h]=frame;
            if(!actor.trimmed){canvas.width=sw;canvas.height=sh}
            const ctx=canvas.getContext('2d');
            ctx.clearRect(0,0,canvas.width,canvas.height);
            if(actor.trimmed){
              ctx.drawImage(asset.image,sx,sy,sw,sh,176+2*x*scale,210+2*y*scale,w*2*scale,h*2*scale);
            }else ctx.drawImage(asset.image,sx,sy,sw,sh,0,0,sw,sh);
            try{data=new Uint8Array(await (await pngBlob(canvas)).arrayBuffer())}
            catch{throw Error(text('浏览器限制本地图片读取，请使用 studio preview 或 studio pack','Use studio preview or studio pack for local image files'))}
          }
          size+=data.length;
          check(size<=rules.maxArchive,text('角色包超过 30 MiB','Pack exceeds 30 MiB'));
          files.set(prefix+'/'+String(i+1).padStart(3,'0')+'.png',data);
          if(++done%24===0)progress(done,total);
        }
      }
      if(actor.contacts&&Object.keys(actor.contacts).length)files.set('contacts.json',json(actor.contacts));
      for(const a of actor.animations||[])files.set('Animations/'+a.id+'/animation.json',json(a));
    }
    const cover=files.get('sit/001.png')||files.get('idle/001.png')||files.get('idle.png');
    files.set('preview.png',cover);
    if(cast.demo&&!actor.pngFile&&!actor.basicOnly){
      files.set('LICENSE',bytes(license));files.set('CREDITS.md',bytes(credits));
    }
    for(const key of ['LICENSE','CREDITS.md'])if(actor.packInfo?.[key])files.set(key,bytes(actor.packInfo[key]));
    return files;
  }
  async function exportPet(actor,progress){
    const opts=settingsFor(actor,true);
    // Compiled projects already have fur tint baked into their PNGs.
    if(!actor.trial&&!cast.demo)delete opts.furColor;

    const m=actor.trial?.meta||actor.packInfo?.manifest;
    const name=safeName(actor.name);
    const studio=cast.demo&&!actor.pngFile&&!actor.basicOnly&&!actor.trial;
    const mit=studio||actor.packInfo?.LICENSE===license;
    const slug=name.toLowerCase().replace(/[^a-z0-9_-]+/g,'-').replace(/^[-_]+|[-_]+$/g,'').slice(0,48)||(await hash(bytes(name))).slice(0,12);
    const meta=m?{...m}:{id:'local/'+slug,name,version:'1.0.0',formatVersion:rules.formatVersion,
      author:studio?'Neko Cursor Studio':'Local',species:studio?'cat':'unknown',tags:[],
      license:mit?'MIT':'NOASSERTION',minStudioVersion:'0.5.0'};
    const files=await sources(actor,progress);
    files.set('settings.json',json(opts));
    files.delete('manifest.json');
    if([...files.keys()].some(path=>/^meow\w*En[./]/.test(path))&&semver(meta.minStudioVersion)<semver('0.5.2')){
      meta.minStudioVersion='0.5.2';
    }
    meta.files={};
    for(const [path,data] of files)meta.files[path]=await hash(data);
    files.set('manifest.json',json(meta));
    const blob=zip(files);
    await inspect(files);
    if(actor.pngFile){
      const canvas=document.createElement('canvas');
      await checkImage(canvas,actor.pngFile,png(files.get('idle.png'),rules.maxPixels),null,false);
    }
    return {blob,name:meta.name+'.neko'};
  }
  async function checkCover(blob,sha){
    check(blob.size<=262144);
    const raw=new Uint8Array(await blob.arrayBuffer());
    check(await hash(raw)===sha,'SHA-256');
    const shape=png(raw,1024*1024);
    check(Math.max(shape.w,shape.h)<=1024);
  }
  return {open,exportPet,checkListing,checkCover,matchListing,hash};
})();

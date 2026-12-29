'use strict';
// Only the preview server talks to GitHub. A standalone page can read an explicitly
// selected local checkout, including verified packs saved under its dist/ folder.
(()=>{
  const modal=$('gallery'), results=$('galleryResults'), search=$('gallerySearch');
  const refresh=$('galleryRefresh'), count=$('galleryCount'), folder=$('galleryFolder');
  const sources=Array.from($('gallerySources').children);
  const service=document.body.dataset.gallery;
  const t=(zh,en)=>lang==='zh'?zh:en;
  const tags=new Map(Object.entries({mint:'薄荷色',tabby:'虎斑',lazy:'慵懒',yarn:'毛线球',
    silver:'银色',pink:'粉色',lilac:'淡紫色','maine-coon':'缅因猫',calico:'三花',ragdoll:'布偶',
    tennis:'网球',fish:'小鱼干',follow:'跟随',cat:'猫',dog:'狗',shy:'胆小',lively:'活泼',clingy:'黏人',aloof:'高冷',classic:'经典'}));
  const label=word=>lang==='zh'?tags.get(word)||word:word;
  const local=new Map(),syncStatus=$('gallerySync');
  let updateTimer,coverSession;
  let source=service||'folder',session,rows=[];
  const existing=row=>actors.find(a=>a.trial?.sha===row.sha256);
  function message(text,choose=false,command=false){
    $('galleryMessage').textContent=text;
    $('galleryChoose').hidden=!choose;
    $('galleryCommand').hidden=!command;
    $('galleryState').hidden=!text;
    results.hidden=!!text;
  }
  function warn(text){
    $('galleryError').textContent=text;
    $('galleryError').hidden=!text;
  }
  function status(text='',offline=false){
    syncStatus.textContent=text;
    syncStatus.hidden=!text;
    syncStatus.toggleAttribute('data-offline',offline);
  }
  function dispose(){
    clearTimeout(updateTimer);
    session?.abort();
    delete refresh.dataset.checking;
    coverSession?.abort();
    status();
    results.replaceChildren();
    rows=[];
  }
  async function request(path,signal){
    const response=await fetch('/gallery/'+source+'/'+path,{
      headers:{'X-Neko-Gallery':'1'},cache:'no-store',credentials:'omit',redirect:'error',signal
    });
    if(!response.ok)throw Error(response.status===422?'invalid':'unavailable');
    return response;
  }
  async function getIndex(signal){
    if(service)return (await request('index',signal)).json();
    const file=local.get('index.json');
    if(!file||file.size>4*1024*1024)throw Error('invalid');
    const data=JSON.parse(await file.text());
    if(data?.schemaVersion!==1)throw Error('invalid');
    return data.pets;
  }
  async function cover(row,card,signal){
    const canvas=card.querySelector('canvas'),caption=card.querySelector('.galleryArt small');
    try{
      const data=service?await (await request('cover/'+row.sha256,signal)).blob()
        :local.get('Previews/'+row.id+'.png');
      await NekoPack.checkCover(data,row.previewSha256);
      if(signal.aborted)return;
      const bitmap=await createImageBitmap(data);
      try{
        if(signal.aborted)return;
        const bounds=portraitBounds(bitmap,bitmap.width,bitmap.height);
        if(!bounds)throw Error('empty');
        const scale=Math.min(1,400/bounds[2],320/bounds[3]);
        canvas.width=Math.round(bounds[2]*scale)||1;
        canvas.height=Math.round(bounds[3]*scale)||1;
        canvas.getContext('2d').drawImage(bitmap,...bounds,0,0,canvas.width,canvas.height);
        canvas.hidden=false;
      }finally{bitmap.close()}
    }catch{
      if(!signal.aborted)caption.textContent=t('封面不可用','Cover unavailable');
    }
  }
  async function pack(row,signal){
    if(service)return (await request('pack/'+row.sha256,signal)).blob();
    for(const [name,file] of local){
      if(signal.aborted)throw Error();
      if(/^dist\/.+\.neko$/i.test(name)&&file.size===row.bytes
        &&await NekoPack.hash(await file.arrayBuffer())===row.sha256)return file;
    }
    throw Error('missing');
  }
  function lock(loading){
    busy(loading);
    for(const el of [...sources,refresh,search,...results.querySelectorAll('.galleryTry')]){
      el.disabled=loading||el.dataset.incompatible!==undefined;
    }
  }
  async function adopt(row,btn){
    if(packBusy)return;
    const signal=session.signal;
    const caption=btn.querySelector('span'),original=caption.textContent,meter=btn.querySelector('progress');
    warn('');lock(true);
    meter.hidden=false;meter.removeAttribute('value');
    try{
      let actor=existing(row);
      if(actor)NekoPack.matchListing(row,actor.trial);
      else{
        if(actors.filter(a=>a.trial).length>=4)throw Error('limit');
        caption.textContent=service&&row.cached===true?t('正在读取缓存…','Opening cached pack…'):
          t('正在准备角色包…','Preparing pack…');
        const data=await pack(row,signal);
        if(signal.aborted)return;
        caption.textContent=t('正在校验…','Checking pack…');
        actor=await NekoPack.open(data,(i,n)=>{
          if(signal.aborted)throw Error();
          meter.value=Math.round(i*100/n);
          caption.textContent=t('正在加载 ','Loading ')+meter.value+'%';
        },row);
        if(signal.aborted){actor.trial.release();return}
        registerPet(actor,active);
      }
      await showPet(actor);
      modal.close();
    }catch(e){
      if(signal.aborted)return;
      if(e.message==='missing')warn(t('本地 dist 中没有匹配的角色包。运行 scripts/studio preview 后，在画廊里试养。','No matching pack in dist. Run scripts/studio preview and try again in the gallery.'));
      else if(e.message==='limit')warn(t('最多同时试养 4 只，请先结束一只试养。','Finish one of your four trials first.'));
      else if(e.message==='unavailable'||e instanceof TypeError)warn(t('角色包暂时不可用，请检查网络或仓库访问权限后重试。','Pack unavailable. Check your connection and repository access.'));
      else warn(t('角色包校验失败，原角色已保留。请刷新目录或更新 Studio 后重试。','Pack check failed. Your pet is unchanged. Refresh the catalog or update Studio.'));
    }finally{
      lock(false);
      meter.hidden=true;
      caption.textContent=original;
    }
  }
  function cardFor(row,compatible){
    const card=$('galleryCard').content.firstElementChild.cloneNode(true);
    const find=sel=>card.querySelector(sel);
    find('.galleryName span').textContent=row.name;
    find('.galleryName small').textContent='v'+row.version;
    if(service&&row.cached===true){
      const badge=document.createElement('span');
      badge.className='galleryCached';
      badge.textContent=t('已缓存','Cached');
      find('.galleryName').append(badge);
    }
    find('.galleryBy').textContent='@'+row.author;
    find('.galleryBy').title=row.id;
    for(const tag of row.tags.slice(0,5)){
      const chip=document.createElement('span');
      chip.textContent=label(tag);
      find('.galleryTags').append(chip);
    }
    find('.galleryFacts').textContent=[row.frames+t(' 帧',' frames'),(row.bytes/1048576).toFixed(1)+' MiB',row.license].join('  ·  ');
    const button=find('.galleryTry'),current=existing(row);
    const text=!compatible?t('需要 Studio ','Requires Studio ')+row.minStudioVersion:
      current&&current===active?t('正在试养','In trial'):current?t('继续试养','Resume trial'):t('试养','Try')+' '+row.name;
    if(current)button.dataset.current='';
    if(!compatible){button.dataset.incompatible='';button.disabled=true}
    button.querySelector('span').textContent=text;
    button.setAttribute('aria-label',text.includes(row.name)?text:text+' · '+row.name);
    button.onclick=()=>adopt(row,button);
    return card;
  }
  function filter(){
    const keyword=search.value.trim().toLowerCase();
    let visible=0;
    for(const {row,card} of rows){
      const words=[row.name,row.id,row.author,row.species,label(row.species),...row.tags,...row.tags.map(label)];
      card.hidden=!words.join(' ').toLowerCase().includes(keyword);
      if(!card.hidden)visible++;
    }
    count.textContent=visible;
    count.hidden=false;
    results.scrollTop=0;
    message(visible?'':keyword?t('没有匹配的宠物，试试其他关键词。','No matches. Try another search.'):
      t('这个目录还没有宠物。','This catalog is empty.'));
  }
  function render(items){
    if(!Array.isArray(items))throw Error('invalid');
    const seen=new Set();
    const next=items.map(row=>{
      const compatible=NekoPack.checkListing(row);
      if(seen.has(row.id))throw Error('invalid');
      seen.add(row.id);
      return {row,card:cardFor(row,compatible)};
    });
    const scroll=results.scrollTop;
    coverSession?.abort();
    coverSession=new AbortController();
    const {signal}=coverSession;
    rows=next;
    results.replaceChildren(...rows.map(entry=>entry.card));
    search.disabled=false;
    filter();
    results.scrollTop=scroll;
    // Only request covers near the visible cards, at most two at a time.
    const pending=new Map(rows.map(entry=>[entry.card,entry.row]));
    const queue=[];
    let running=0;
    function drain(){
      while(!signal.aborted&&running<2&&queue.length){
        const card=queue.shift();
        running++;
        cover(pending.get(card),card,signal).finally(()=>{running--;drain()});
      }
    }
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries)if(entry.isIntersecting){
        observer.unobserve(entry.target);
        queue.push(entry.target);
      }
      drain();
    },{root:results,rootMargin:'120px'});
    signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
    for(const {card} of rows)observer.observe(card);
  }
  async function checkForUpdates(signal,manual=false){
    clearTimeout(updateTimer);
    if(signal.aborted)return;
    const schedule=()=>{updateTimer=setTimeout(()=>checkForUpdates(signal),5*60*1000)};
    if(packBusy||document.hidden){schedule();return}
    if(refresh.dataset.checking)return;
    refresh.dataset.checking='true';
    status(t('正在检查更新…','Checking…'));
    try{
      const items=await (await request(manual?'refresh':'check',signal)).json();
      if(signal.aborted)return;
      // Never interrupt a trial, reset the search, or redraw unchanged cards.
      if(packBusy){status();return}
      const changed=JSON.stringify(items)!==JSON.stringify(rows.map(entry=>entry.row));
      if(changed||results.querySelector('.galleryArt small:not(:empty)'))render(items);
      if(manual)warn('');
      status(changed?t('目录已更新','Updated'):t('已是最新','Up to date'));
    }catch{
      if(!signal.aborted)status(t('更新失败，使用缓存','Using saved catalog'),true);
    }finally{
      if(!signal.aborted){
        delete refresh.dataset.checking;
        schedule();
      }
    }
  }
  async function load(){
    dispose();
    session=new AbortController();
    const {signal}=session;
    for(const el of sources)el.setAttribute('aria-pressed',el.dataset.source===source);
    count.hidden=true;search.disabled=true;warn('');
    if(!service&&!local.size){
      message(t('选择本机的 neko-cursor-pets 目录，或启动预览服务连接 GitHub。','Choose your local neko-cursor-pets folder or start the preview server to browse GitHub.'),true,true);
      return;
    }
    message(t('正在读取宠物目录…','Loading pets…'));
    try{
      const items=await getIndex(signal);
      if(signal.aborted)return;
      render(items);
      if(source==='github')checkForUpdates(signal);
    }catch(e){
      if(signal.aborted)return;
      if(!service)message(t('请选择含 index.json 的 Pets 仓库根目录。','Choose the Pets folder containing index.json.'),true);
      else if(e.message==='invalid')message(t('目录格式或版本不兼容，请更新 Studio 后重试。','Catalog format not supported. Check for a Studio update.'));
      else if(source==='local')message(t('没有找到本地目录。请将 neko-cursor-pets 放在 Studio 同级，或切换到 GitHub。','Place neko-cursor-pets beside Studio or switch to GitHub.'));
      else message(t('暂时无法连接 GitHub。请检查网络和 gh 登录状态，或切换到本地目录。','Check your connection and gh sign-in, or switch to Local.'));
    }
  }
  $('openGallery').onclick=()=>{
    if(packBusy||modal.open)return;
    search.value='';
    search.placeholder=matchMedia('(max-width:595px)').matches?t('搜索宠物','Search pets'):t('搜索名字、作者或标签','Search names, authors or tags');
    $('gallerySources').hidden=!service;
    if(!service){
      refresh.title=t('选择 Pets 文件夹','Choose Pets folder');
      refresh.setAttribute('aria-label',refresh.title);
    }
    modal.showModal();
    load();
  };
  for(const el of sources)el.onclick=()=>{
    if(el.dataset.source===source)return;
    source=el.dataset.source;
    search.value='';
    load();
  };
  search.oninput=filter;
  refresh.onclick=()=>{
    if(!service)return folder.click();
    if(source==='github'&&!count.hidden)return checkForUpdates(session.signal,true);
    load();
  };
  $('galleryChoose').onclick=()=>folder.click();
  folder.onchange=()=>{
    if(!folder.files.length)return;
    local.clear();
    for(const file of folder.files){
      const name=file.webkitRelativePath.split('/').slice(1).join('/');
      if(name==='index.json'||/^Previews\/.+\.png$|^dist\/.+\.neko$/i.test(name))local.set(name,file);
    }
    folder.value='';
    load();
  };
  $('galleryClose').onclick=()=>modal.close();
  modal.onclick=e=>{
    if(e.target!==modal)return;
    const r=modal.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close();
  };
  modal.onclose=dispose;
  const entry=new URLSearchParams(location.search).get('gallery');
  if(service&&entry==='github')source='github';
  if(entry==='1'||entry==='github')$('openGallery').click();
})();

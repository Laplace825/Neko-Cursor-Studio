'use strict';
// Exportable options never contain bitmap handles, file names or runtime state.
const {profiles,props}=window.STUDIO_KIT;
const reach={follow:[35,41],push:[49,16],pull:[35,41],carry:[40,41]};
const defaultsForDrag={follow:'none',push:'yarn',pull:'none',carry:'tennis'};
const dragSequence={follow:'walk',push:'push',pull:'stretch',carry:'carry'};
const dragDuration={push:780,carry:1270,stretch:1200};
function defaultProp(actor,drag){
  return drag==='carry'&&actor.actions.biteFish?'fish':defaultsForDrag[drag];
}
// Match Pet.propOffset in the native template. Positive y points upwards.
function placement(actor,t){
  const {drag,prop,gripX,gripY}=actor,track=actor.contacts?.[drag];
  const point=track?.[Math.min(track.length-1,Math.floor(t*track.length))];
  const fish=drag==='carry'&&prop==='fish'&&!!actor.actions.biteFish;
  const out={fish,x:gripX,y:gripY};
  const push=drag==='push';
  const dx=gripX-reach[drag][0],dy=gripY-reach[drag][1];
  if(fish){out.x=dx;out.y=dy;}
  if(point){
    const radius={yarn:17,seed:10,fish:19,file:12}[prop]??14;
    const h=actor.height;
    out.touchX=dx+point[0]*h/128;
    out.touchY=dy+point[1]*h/128+(actor.anchor-.8203125)*h;
    if(!fish){
      out.x=out.touchX+radius*(push?1:.68);
      out.y=out.touchY-(push?0:radius*.58);
    }
  }
  return out;
}
const propArt={};
for(const [name,urls] of Object.entries(props)){
  const yarn=name==='yarn', w=yarn?192:116;
  propArt[name]=[urls.map(url=>[0,0,w,116,yarn?-23.5:-29,yarn?-26.5:-29,w/2,58,{url}])];
}

const tuningKeys=['followDistance','speed','sleepAfter'];
const personalityClips={classic:'watch',lively:'pounce',aloof:'glance',lazy:'nap',clingy:'nuzzle',shy:'startle'};
const reactionMS={watch:780,pounce:560,glance:720,nap:4000,nuzzle:1120,startle:820};
// Match the compiler's Pet.supports and supportsDrag checks. Fallbacks are
// reserved for the player, never advertised as authored actions in the lab.
function supportsMood(actor,id){
  if(id==='classic')return true;
  if(actor.basicOnly)return false;
  const required={lively:['pounce'],aloof:['glance','walk'],lazy:['walk','lieDown','sleep','wake'],
                  clingy:['nuzzle'],shy:['startle']};
  return required[id]?.every(k=>actor.actions[k]?.[0]?.length);
}
function supportsMode(actor,id){
  if(actor.basicOnly&&id!=='follow'&&id!=='pull')return false;
  return id==='follow'||!!actor.actions[dragSequence[id]]?.[0]?.length;
}
function settingsFor(actor,exporting=false){
  const personality=supportsMood(actor,actor.personality)?actor.personality:'classic';
  const requested=actor.drag==='yarn'?'push':actor.drag;
  const drag=supportsMode(actor,requested)?requested:'follow';
  const settings={facing:actor.facing,anchor:actor.anchor??.92,height:actor.height??96,
    personality,...profiles[personality],drag,prop:drag==='follow'||actor.basicOnly?'none':actor.prop??defaultProp(actor,drag),
    gripX:actor.gripX??reach[drag][0],gripY:actor.gripY??reach[drag][1]};
  for(const key of ['speed','followDistance','sleepAfter','ballColor','furColor']){
    if(actor[key]!=null)settings[key]=actor[key];
  }
  if(actor.basicOnly)settings.basicOnly=true;
  const custom=actor.customBehavior??tuningKeys.some(k=>settings[k]!==profiles[personality][k]);
  if(custom || !exporting)settings.customBehavior=custom;
  if(exporting&&!custom)for(const key of tuningKeys)delete settings[key];
  return settings;
}
function framesFor(actor,action,direction=0){
  const a=actor.actions;
  // The speech is part of each sprite. Both renderers use the same logical
  // clip, with optional English frames so existing .neko art stays intact.
  if(lang==='en'&&action.startsWith('meow')&&a[action+'En']?.[0]?.length)action+='En';
  const fallback={startle:'wake',pounce:a.run?'run':'walk',glance:'sit',nuzzle:'idle',watch:'idle',run:'walk',push:'stretch',carry:'walk',lieDown:'sit',sleep:'sit',joy:'pawLeft',pawRight:'pawLeft',pawBoth:'pawLeft'};
  const group=a[action]||a[fallback[action]]||a.idle||a.sit;
  return group[direction]||group[0];
}
function anchorShift(actor,frame){
  // Trimmed atlases retain their original canvas height in the actor.
  return (actor.original.anchor-actor.anchor)*(actor.trimmed?actor.height:frame[7]);
}
function createMotionLab(){
  const panel=$('motionPanel'), lab=$('motionLab'), clip=$('motion'), timeline=$('timeline');
  const stage=$('pose'), g=stage.getContext('2d'), play=$('play');
  const en=()=>lang==='en';
  const names={
    idle:['待机','Idle',4000],walk:['行走','Walk',720],run:['奔跑','Run',440],
    pawLeft:['左拍','Left paw',420],pawRight:['右拍','Right paw',420],pawBoth:['双爪','Both paws',520],
    stretch:['拖动','Drag',1200],roll:['翻滚','Roll',640],spinFall:['转圈','Spin',2500],
    joy:['表演','Trick',2600],sit:['坐下','Sit',4000],lieDown:['趴下','Lie down',2100],
    sleep:['睡觉','Sleep',3600],wake:['醒来','Wake',440],
    watch:['歪头','Head tilt',reactionMS.watch],pounce:['飞扑','Pounce',reactionMS.pounce],
    glance:['侧目','Side glance',reactionMS.glance],nuzzle:['蹭蹭','Nuzzle',reactionMS.nuzzle],
    startle:['惊跳','Startle',reactionMS.startle],
    barrier:['侧边试探','Paw at side',1540],barrierTop:['上沿试探','Paw from above',1540],
    barrierBottom:['下沿试探','Reach from below',1540],meow:['喵','Meow',680],
    puzzled:['疑惑歪头','Puzzled tilt',1130],turnAway:['转身','Turn away',860],
    walkAway:['慢步离开','Stroll away',780],settleAway:['蜷身躺下','Curl up',1380]
  };
  let available={};
  const moods={classic:['经典','Classic'],lively:['活泼','Lively'],aloof:['高冷','Aloof'],
    lazy:['慵懒','Lazy'],clingy:['黏人','Clingy'],shy:['胆小','Shy']};
  const hints={
    classic:['跟上后歪头看你','Tilts its head after catching up.'],
    lively:['指针快移时飞扑','Pounces on a fast pointer.'],
    aloof:['先瞥一眼，再慢慢跟','Glances first, then strolls.'],
    lazy:['慢慢走，累了就打盹','Strolls and takes short naps.'],
    clingy:['追上来蹭蹭你','Nuzzles you when close.'],
    shy:['突然靠近会吓一跳','Jumps back if startled.']
  };
  const modes={follow:['跟随','Follow'],push:['推动','Push'],pull:['拉拽','Pull'],carry:['叼取','Carry']};
  const toys={none:['无道具','None'],yarn:['毛线球','Yarn'],tennis:['网球','Tennis ball'],
    seed:['瓜子','Seed'],fish:['小鱼','Fish'],file:['文件','File']};
  const sliders={
    followDistance:['跟随距离','Distance',12,110,1,' pt'],speed:['移动速度','Speed',.4,2,.05,'×'],
    sleepAfter:['入睡时间','Sleep after',1,30,.1,' s'],anchor:['脚底锚点','Foot line',.75,1,.001,''],
    gripX:['水平握点','Grip X',0,85,1,' pt'],gripY:['垂直握点','Grip Y',0,99,1,' pt']
  };
  let running=!reduced.matches, request=0, stamp=0, position=0, index=0, timer=0;
  const dials={};
  const rate=$('rate');
  const tempo=numberControl({
    key:'rate',host:$('tempo'),label:()=>translate('播放速度'),min:.1,max:4,step:.05,unit:'×',
    read:()=>Number(rate.value),baseline:()=>1,
    write:value=>{
      let custom=rate.querySelector('[data-custom]');
      if(![...rate.options].some(option=>!option.hasAttribute('data-custom')&&Number(option.value)===value)){
        if(!custom){custom=new Option();custom.dataset.custom='';rate.add(custom)}
        custom.value=value;custom.textContent=value+'×';
      }else custom?.remove();
      rate.value=value;stamp=0;schedule();
    }
  });
  tempo.field.append(rate);
  track(timeline);
  let frameCount=1,shownFrame=-1,shownLanguage;
  const frame=numberControl({
    key:'frame',host:$('count'),label:()=>translate('帧号'),min:1,max:()=>frameCount,step:1,
    unit:()=>'/ '+frameCount,baseline:()=>1,read:()=>index+1,
    onFocus:()=>playback(false),write:value=>{playback(false);seek(value-1)}
  });
  function frameInfo(n){
    if(shownFrame===index&&frameCount===n&&shownLanguage===lang)return;
    shownFrame=index;shownLanguage=lang;frameCount=n;
    timeline.parentElement.style.setProperty('--position',(index*100/(n-1||1))+'%');
    timeline.max=n-1;
    timeline.value=index;
    timeline.setAttribute('aria-valuetext',(index+1)+' / '+n);
    frame.refresh();
  }
  function choices(select,map,key){
    select.replaceChildren(...Object.entries(map).map(([k,v])=>new Option(v[+en()],k)));
    select.value=Object.hasOwn(map,key)?key:Object.keys(map)[0];
  }
  function playback(value){
    running=value;
    stamp=0;
    play.title=en()?(running?'Pause':'Play'):(running?'暂停':'播放');
    play.setAttribute('aria-label',play.title);
    play.querySelector('path').setAttribute('d',running?'M5 4h4v12H5zm6 0h4v12h-4z':'M6 3l11 7-11 7z');
    schedule();
  }
  function schedule(){
    clearTimeout(timer);
    if(!request&&!panel.hidden&&!document.hidden)request=requestAnimationFrame(render);
  }
  function sequence(){
    return clip.value==='stretch'?dragSequence[active.drag]:clip.value;
  }
  function render(now){
    request=0;
    if(panel.hidden||!active||document.hidden)return;
    const motion=sequence(),frames=framesFor(active,motion),n=frames.length;
    const duration=dragDuration[motion]??available[motion]?.[2]??720;
    if(running&&stamp)position=(position+(now-stamp)*Number($('rate').value)/duration)%1;
    stamp=now;
    index=Math.min(n-1,Math.floor(position*n+1e-7));
    frameInfo(n);
    $('fallback').hidden=!!active.actions[motion];
    const box=frames[index],side=active.facing==='right'?-1:1;
    const dragging=clip.value==='stretch'&&active.drag!=='follow';
    const item=dragging&&active.prop!=='none';
    const loc=placement(active,position);
    const toyBox=item&&frameFor(active,loc.fish?'biteFish':'ball',loc.fish?position:active.drag==='push'?index/n:0);
    let loaded=true;
    for(const frame of [box,toyBox]){
      if(!frame)continue;
      const asset=frame[8]||active;
      if(!asset.image){
        loadImage(asset).then(schedule).catch(()=>notify('有动画帧无法读取'));
      }
      if(!asset.image.complete||!asset.image.naturalWidth)loaded=false;
    }
    if(loaded){
      g.setTransform(2,0,0,2,0,0);g.clearRect(0,0,268,145);
      const x=134+(dragging?side*15:0),y=114;
      const offset=anchorShift(active,box);
      const scale=Math.min(1.16,258/(active.height*1.38),108/(active.height*active.anchor));
      g.strokeStyle='#6758c660';g.lineWidth=1;g.setLineDash([3,4]);
      g.beginPath();g.moveTo(8,y+.5);g.lineTo(260,y+.5);g.stroke();g.setLineDash([]);
      function sprite(frame,cx,cy,delta,mirror){
        const [sx,sy,sw,sh,ox,oy,w,h]=frame;
        g.save();g.translate(cx,cy);g.scale(mirror?-scale:scale,scale);
        g.drawImage((frame[8]||active).image,sx,sy,sw,sh,ox,oy+delta,w,h);
        g.restore();
      }
      sprite(box,x,y,offset,false);
      function marker(x,y,color){
        g.beginPath();g.arc(x,y,3,0,Math.PI*2);g.fillStyle=color;g.fill();
        g.strokeStyle='white';g.stroke();
      }
      if(dragging){
        const cx=x-side*loc.x*scale,cy=y-loc.y*scale;
        if(item)sprite(toyBox,cx,cy,loc.fish?offset:0,!loc.fish&&active.prop==='fish'&&side<0);
        marker(x-side*(loc.touchX??loc.x)*scale,y-(loc.touchY??loc.y)*scale,'#ed7548');
      }
      marker(x,y,'#6550db');
    }
    if(running&&n>1){
      const wait=(index+1-position*n)*duration/n/Number($('rate').value);
      timer=setTimeout(schedule,Math.max(0,wait-12));
    }
  }
  function seek(i){
    const n=framesFor(active,sequence()).length;
    index=(i+n)%n;position=index/n;stamp=0;
    frameInfo(n);
    schedule();
  }
  function updateToy(){
    if(rolling){rolling=null;toy.hidden=true;toy.style.opacity=1;}
    for(const key of [dragSequence[active.drag],active.drag==='carry'&&active.prop==='fish'?'biteFish':null]){
      for(const frame of active.actions[key]?.[0]||[])loadImage(frame[8]||active).catch(()=>{});
    }
    active.actions.ball=active.prop==='yarn'&&active.yarnArt?active.yarnArt:active.prop===active.original.prop&&active.originalBall
        ?active.originalBall:propArt[active.prop];
    revealGroup($('grips'),active.drag!=='follow');
    $('prop').disabled=active.drag==='follow';
    $('prop').querySelector('[value=none]').disabled=['carry','push'].includes(active.drag);
  }
  function baseline(key){
    if(tuningKeys.includes(key))return profiles[active.personality][key];
    if(key==='anchor'||active.drag===active.original.drag)return active.original[key];
    return reach[active.drag][key==='gripX'?0:1];
  }
  function sync(){
    if(!active)return;
    $('actorName').textContent=petLabel(active);
    const filter=(map,valid)=>Object.fromEntries(Object.entries(map).filter(([k])=>valid(k)));
    const drags=filter(modes,key=>supportsMode(active,key));
    const canDrag=Object.keys(drags).length>1;
    available=filter(names,k=>k==='stretch'?canDrag:active.actions[k]?.[0]?.length);
    for(const a of active.animations||[]){
      if(active.actions['custom.'+a.id])available['custom.'+a.id]=[a.title,a.english||a.title,a.duration*1000];
    }
    choices(clip,available,clip.value||'run');
    const options=filter(moods,k=>supportsMood(active,k));
    const hasMoods=!active.basicOnly&&(Object.keys(options).length>1||!!active.actions.watch);
    choices($('personality'),hasMoods?options:{},active.personality);
    $('behaviorMode').parentElement.hidden=$('reactionRow').hidden=!hasMoods;
    revealGroup($('tuning'),hasMoods&&active.customBehavior);
    $('drag').parentElement.hidden=!canDrag;
    $('prop').hidden=!!active.basicOnly;
    if($('idea').pet!==active){$('idea').value='';$('idea').pet=active}
    $('brief').hidden=true;
    $('presetMode').setAttribute('aria-pressed',String(!active.customBehavior));
    $('customMode').setAttribute('aria-pressed',String(active.customBehavior));
    $('reactionHint').textContent=hints[active.personality][+en()];
    const preview=personalityClips[active.personality];
    const missing=preview!=='nap'&&!active.actions[preview];
    $('tryReaction').hidden=$('reactionHint').hidden=missing;
    for(const key of preview==='nap'?['lieDown','sleep','wake']:[preview]){
      for(const frame of active.actions[key]?.[0]||[])loadImage(frame[8]||active).catch(()=>{});
    }
    choices($('drag'),drags,active.drag);
    choices($('prop'),active.basicOnly?{none:toys.none}:toys,active.prop);
    updateToy();
    for(const [key,desc] of Object.entries(sliders)){
      $(key+'Label').textContent=desc[+en()];
      $(key).value=active[key];
      dials[key].refresh();
    }
    tempo.refresh();
    frameInfo(framesFor(active,sequence()).length);
    playback(running);
  }
  function reset(){
    gesture=null;toy.hidden=true;resetBehavior();homePet();sync();seek(0);
  }
  function open(show){
    if(show&&compact.matches)showPanel(false);
    panel.hidden=!show;
    $('showMotion').hidden=show;
    $('showMotion').setAttribute('aria-expanded',String(show));
    lab.classList.toggle('open',show);
    if(show){sync();clip.focus({preventScroll:true});}
    else {clearTimeout(timer);cancelAnimationFrame(request);request=0;stamp=0;}
  }
  for(const [key,[zh,english,min,max,step,unit]] of Object.entries(sliders)){
    const row=document.createElement('div');
    row.className='dial';
    row.innerHTML='<label id="'+key+'Label" for="'+key+'"></label><input id="'+key+'" type="range"><span class="editor" id="'+key+'Out"></span>';
    $(key.startsWith('grip')?'grips':key==='anchor'?'registration':'tuning').append(row);
    const range=$(key);
    Object.assign(range,{min,max,step});
    track(range);
    dials[key]=numberControl({
      key,host:$(key+'Out'),label:()=>en()?english:zh,min,max,step,unit,range,
      read:()=>active[key],baseline:()=>baseline(key),
      write:value=>{
        range.value=active[key]=value;
        if(key.startsWith('grip')&&clip.value!=='stretch'){clip.value='stretch';seek(0)}
        if(tuningKeys.includes(key))lastMove=performance.now();
        start();schedule();
      }
    });
  }
  $('showMotion').onclick=()=>open(true);
  $('hideMotion').onclick=()=>{open(false);$('showMotion').focus()};
  play.onclick=()=>playback(!running);
  $('stepBack').onclick=()=>{playback(false);seek(index-1)};
  $('stepNext').onclick=()=>{playback(false);seek(index+1)};
  timeline.oninput=()=>{playback(false);seek(timeline.valueAsNumber)};
  rate.onchange=()=>tempo.commit(Number(rate.value));
  clip.onchange=()=>{seek(0);playback(!reduced.matches)};
  $('resetMotion').onclick=()=>{tempo.commit(1);active.drafts={};Object.assign(active,active.original);reset()};
  function configure(personality,custom){
    const drafts=(active.drafts??={});
    if(active.customBehavior)drafts[active.personality]=Object.fromEntries(tuningKeys.map(k=>[k,active[k]]));
    active.personality=personality;
    active.customBehavior=custom;
    Object.assign(active,(custom&&drafts[personality])||profiles[personality]);
    const clipName=personalityClips[personality];
    clip.value=clipName==='nap'?'sleep':active.actions[clipName]?clipName:'idle';
    reset();
  }
  $('presetMode').onclick=()=>configure(active.personality,false);
  $('customMode').onclick=()=>configure(active.personality,true);
  $('personality').onchange=e=>configure(e.target.value,active.customBehavior);
  $('tryReaction').onclick=()=>{
    const name=personalityClips[active.personality];
    clip.value=name==='nap'?'sleep':name;
    seek(0);
    playback(true);
    if(compact.matches)open(false);
    demonstrate(name);
  };
  $('drag').onchange=e=>{
    const drag=active.drag=e.target.value;
    active.prop=defaultProp(active,drag);
    active.gripX=baseline('gripX');active.gripY=baseline('gripY');
    clip.value='stretch';sync();seek(0);
  };
  $('prop').onchange=e=>{active.prop=e.target.value;clip.value='stretch';updateToy();seek(0)};
  for(const field of [$('idea'),$('trigger')])field.oninput=()=>{$('brief').hidden=true};
  $('makeBrief').onclick=async()=>{
    const idea=$('idea').value.trim();
    if(!idea){$('idea').focus();return}
    const pet=JSON.stringify(active.name),trigger=$('trigger').value;
    const out=$('brief');
    out.value=en()
      ?'Use $neko-cursor-studio in my existing project. Pet: '+pet+'. Animation: '+idea+
        '. Trigger: '+trigger+'. Create matching transparent PNG frames. Use scripts/studio animate with a new ID, validate, rebuild the same app and show me its preview. Preserve other pets and bindings.'
      :'请用 $neko-cursor-studio 给当前工程里的 '+pet+' 做专属动作「'+idea+
        '」，触发方式为 '+trigger+'。延续原画风，制作同画布透明 PNG 序列，用 scripts/studio animate 和新 ID 接入，验证后重建原 App，给我看预览。保留其他角色和已有按键绑定。';
    out.hidden=false;out.focus();out.select();
    try{await navigator.clipboard.writeText(out.value);notify('已复制，粘贴到 Codex 即可')}
    catch{notify('请复制选中的需求给 Codex')}
  };
  $('exportSettings').onclick=()=>{
    const data=JSON.stringify(settingsFor(active,true),null,2)+'\n';
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));
    a.download='settings.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  };
  document.addEventListener('visibilitychange',()=>{stamp=0;schedule()});
  return {open,sync,reset,panel,lab};
}

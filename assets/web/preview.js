'use strict';
const $ = id => document.getElementById(id);
const desk=$('desk'), file=$('file'), title=$('title'), edit=$('edit'), menu=$('menu');
const roster=$('roster'), prev=$('prev'), next=$('next'), pet=$('pet'), toy=$('toy');
const clamp=(n,low,high)=>Math.max(low,Math.min(n,high));
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let demoTitle=title.textContent;
let width=0, height=0, baseZoom=1, zoom=1, fileX=0, fileY=0, moved=false, press=null;
let active, target=null, x=0, y=0, side=1, lastMove=0, gesture=null;
let timer;
function notify(text,delay=1800) {
  $('notice').textContent=translate(text);
  $('notice').classList.add('visible');
  clearTimeout(timer);
  timer=setTimeout(()=>$('notice').classList.remove('visible'),delay);
}

// Preview preferences belong to this browser, independent of the native app.
const settings=$('settings'), panel=$('settingsPanel'), size=$('petSize');
const systemPointer=$('systemPointer'), redDot=$('redDot'), laser=$('laser');
const dotColor=$('dotColor'), dotOpacity=$('dotOpacity'), dotHex=$('dotHex');
const swatches=[...$('dotSwatches').querySelectorAll('button')];
const defaultDot={color:'#ff0c14',opacity:60};
track(dotOpacity);
const opacityEditor=numberControl({
  key:'dotOpacity',host:$('dotPercent'),label:()=>translate('不透明度'),
  min:10,max:100,step:1,unit:'%',range:dotOpacity,
  baseline:()=>defaultDot.opacity,read:()=>dotOpacity.valueAsNumber,
  write:value=>{dotOpacity.value=value;applySettings()}
});
const refreshColor=resetControl($('colorEditor'),'dotColor',()=>{
  dotColor.value=defaultDot.color;
  applySettings();
});
function loadDot(pref){
  dotColor.value=/^#[0-9a-f]{6}$/i.test(pref.dotColor)?pref.dotColor:defaultDot.color;
  dotOpacity.value=Number.isFinite(pref.dotOpacity)?clamp(Math.round(pref.dotOpacity),10,100):defaultDot.opacity;
}
function applyDot(){
  const color=dotColor.value, opacity=dotOpacity.valueAsNumber;
  for(const el of [laser,settings]){
    el.style.setProperty('--dot-color',color);
    el.style.setProperty('--dot-glow',color+'75');
    el.style.setProperty('--dot-opacity',opacity/100);
  }
  if(document.activeElement!==dotHex)dotHex.value=color.toUpperCase();
  opacityEditor.refresh();
  refreshColor(translate('光点色值'),defaultDot.color.toUpperCase(),color!==defaultDot.color);
  for(const swatch of swatches)swatch.setAttribute('aria-pressed',swatch.dataset.color===color);
}
for(const swatch of swatches){
  swatch.style.setProperty('--color',swatch.dataset.color);
  swatch.onclick=()=>{dotColor.value=swatch.dataset.color;applySettings();};
}
dotColor.oninput=dotColor.onchange=()=>applySettings();
// Let users edit a style without turning on the on-desktop dot.
function hexValue(){
  const digits=dotHex.value.trim().replace(/^#/,'');
  if(/^[0-9a-f]{6}$/i.test(digits))return '#'+digits;
  if(/^[0-9a-f]{3}$/i.test(digits))return '#'+digits.replace(/./g,'$&$&');
  return null;
}
let originalColor;
dotHex.onfocus=()=>{originalColor=dotColor.value;dotHex.select()};
dotHex.oninput=()=>{
  const hex=hexValue();
  dotHex.setAttribute('aria-invalid',String(!hex && dotHex.value.trim().length>=6));
  if(hex&&dotHex.value.trim().replace(/^#/,'').length===6){
    dotColor.value=hex;
    applySettings();
  }
};
dotHex.onblur=()=>{
  const hex=hexValue();
  if(hex){dotColor.value=hex;applySettings();}
  else notify('请输入有效色值，如 #2586FF');
  dotHex.value=dotColor.value.toUpperCase();
  dotHex.removeAttribute('aria-invalid');
};
dotHex.onkeydown=e=>{
  if(e.isComposing||!['Enter','Escape'].includes(e.key))return;
  e.stopPropagation();e.preventDefault();
  if(e.key==='Escape')dotHex.value=originalColor;
  dotHex.blur();
};
const labels=[...settings.querySelectorAll('.sizeLabels button')];
const compact=matchMedia('(max-width:920px), (max-height:540px)');
const preferenceKey='neko-cursor-studio.preview.v1';
// Keep the three stops and existing stored indexes. A typed size can also
// land between two stops; the visual thumb then interpolates that interval.
const sizes=[55,78,116];
let percent=78;
track(size);
const sizeEditor=numberControl({
  key:'petSize',host:$('sizeEditor'),label:()=>translate('角色大小'),
  min:sizes[0],max:sizes[2],step:1,unit:'%',baseline:()=>sizes[1],
  read:()=>percent,write:value=>{percent=value;applySettings()}
});
let cursorPoint=null;
let simulation='',visit=null;
const blocked=$('blocked');
const avoidance=createAvoidance();
function canVisit(){
  return ['barrier','meow','walk','lieDown','sleep'].every(k=>active?.actions[k]?.[0]?.length);
}
function visitTip(){
  $('enterTip').textContent=translate(canVisit()?'移入试试，移出后继续跟随':'该角色会暂时隐藏，移出后恢复');
}
function simulate(mode){
  simulation=mode;visit=null;outsidePoint=null;
  avoidance.cancel();
  $('reading').hidden=mode!=='reading';
  $('testReading').setAttribute('aria-pressed',String(mode==='reading'));
  delete pet.dataset.edge;delete pet.dataset.clip;
  resetBehavior();gesture=null;clearLaser();
  $('testBlocked').setAttribute('aria-pressed',String(mode==='blocked'));
  $('testFull').setAttribute('aria-pressed',String(mode==='full'));
  desk.classList.toggle('simulating',!!mode);
  desk.classList.toggle('full',mode==='full');
  blocked.hidden=mode!=='blocked';$('doneSim').hidden=!mode;
  toy.hidden=true;pet.hidden=mode==='full';
  if(mode){motionLab.open(false);showPanel(false);visitTip()}
  if(active)homePet();
}
$('testBlocked').onclick=()=>simulate(simulation==='blocked'?'':'blocked');
$('testFull').onclick=()=>simulate(simulation==='full'?'':'full');
$('doneSim').onclick=()=>simulate('');
// The pointer may move across most of a window between mouse events. Use the
// segment through its border, falling back to the closest edge on first hover.
let outsidePoint=null;
function entryAt(r,p,old){
  const gaps=q=>[q.x-r.left,r.right-q.x,q.y-r.top,r.bottom-q.y];
  const sides=['left','right','top','bottom'],inside=gaps(p);
  let index=inside.indexOf(Math.min(...inside)),last=-1;
  if(old)gaps(old).forEach((before,i)=>{
    if(before<0&&inside[i]>=0){
      const u=-before/(inside[i]-before);
      if(u>last){index=i;last=u}
    }
  });
  const hit=last<0?p:{x:old.x+(p.x-old.x)*last,y:old.y+(p.y-old.y)*last};
  return {edge:sides[index],h:clamp((hit.x-r.left)/r.width,0,1),v:clamp((hit.y-r.top)/r.height,0,1)};
}
document.addEventListener('pointermove',e=>{
  if(simulation==='blocked'&&!visit&&e.isPrimary&&!blocked.contains(e.target)){
    outsidePoint={x:e.clientX,y:e.clientY};
  }
},true);
function visitClips(edge){
  const suffix=edge==='top'?'Top':edge==='bottom'?'Bottom':'';
  const label=edge==='left'?'Right':suffix;
  const clips={barrier:'barrier'+suffix,meow:'meow'+label,puzzled:'puzzled'+label,
               turnAway:'turnAway'+suffix,walk:'walkAway',lieDown:'settleAway',sleep:'sleep'};
  if(Object.values(clips).every(key=>active.actions[key]))return clips;
  // Preserve earlier single-view artwork for user projects.
  return {barrier:'barrier',meow:edge==='left'&&active.actions.meowRight?'meowRight':'meow',
          walk:'walk',lieDown:'lieDown',sleep:'sleep'};
}
function warmVisitClip(key){
  for(const f of framesFor(active,key,key==='walk'?2:0))loadImage(f[8]||active).catch(()=>{});
}
blocked.onpointerenter=e=>{
  if(!e.isPrimary||!active||simulation!=='blocked'||visit)return;
  clearLaser();resetBehavior();gesture=null;toy.hidden=true;
  const hit=entryAt(blocked.getBoundingClientRect(),{x:e.clientX,y:e.clientY},outsidePoint);
  const clips=visitClips(hit.edge);
  visit={...hit,at:performance.now(),bed:Math.random(),clips};
  pet.dataset.edge=hit.edge;
  pet.hidden=!canVisit();
  if(!pet.hidden){
    // Decode just this approach, beginning with the first contact frame.
    const needed=Object.values(clips);
    if(active.actions.sleepRight)needed.push('sleepRight');
    needed.forEach(warmVisitClip);
  }
  start();
};
blocked.onpointerleave=e=>{
  if(!visit||!e.isPrimary)return;
  visit=null;pet.hidden=false;lastMove=performance.now();target=null;
  delete pet.dataset.edge;delete pet.dataset.clip;
  outsidePoint={x:e.clientX,y:e.clientY};
  follow(e);
};
function visitPath(r,{edge,h,v,bed}){
  const top=edge==='top',bottom=edge==='bottom',along=top||bottom;
  const margin=top?r.top-desk.offsetTop:bottom?height-(r.bottom-desk.offsetTop)-64:
               edge==='left'?r.left:width-r.right;
  // Always leave room for a side-on stride, even on a small preview surface.
  const size=Math.min(zoom,margin/(along?132:208),height/150,width/212);
  if(size<=0)return null;
  const minX=76*size,maxX=width-minX;
  // Leave the full 176 pt speech frame visible at the top/bottom corners.
  const startX=along?clamp(r.left+r.width*h,88*size,width-88*size):
               edge==='left'?r.left-68*size:r.right+68*size;
  const startY=(top?r.top-21*size:bottom?r.bottom+95*size:
               clamp(r.top+r.height*v+34*size,desk.offsetTop+105*size,desk.offsetTop+height-24*size))-desk.offsetTop;
  const distance=(96+40*bed)*size;
  let left=edge==='left'||top;
  if(along&&(left?startX-minX:maxX-startX)<distance)left=startX-minX>maxX-startX;
  const dx=clamp(startX+(left?-distance:distance),minX,maxX)-startX;
  const slope=top?-.27:bottom?.27:(.5-bed)*.8;
  const endY=clamp(startY+Math.abs(dx)*slope,105*size,height-24*size-(bottom?64:0));
  return {size,startX,startY,dx,dy:endY-startY,left,duration:Math.abs(dx)*1000/(45*size)};
}
function drawVisit(now){
  const {edge,at,clips}=visit;
  const path=visitPath(blocked.getBoundingClientRect(),visit);
  if(!canVisit()||!path){pet.hidden=true;return}
  pet.hidden=false;
  const {size,startX,startY,dx,dy,left,duration}=path;
  const t=Math.max(0,now-at),directional=!!clips.puzzled;
  const walking=t-(directional?4890:2900),settle=walking-duration;
  let name,progress,flip=false;
  x=startX;y=startY;
  if(t<1540){
    name='barrier';progress=t/1540;
    flip=edge==='left'&&active.facing==='left';
    if(directional){
      const lean=clamp(Math.min(t/220,(1290-t)/240),0,1);
      const u=lean*lean*(3-2*lean);
      if(edge==='bottom')y-=11*size*u;
      if(edge==='left')x+=10*size*u;
      if(edge==='right')x-=10*size*u;
    }
  }else if(t<2900){
    name='meow';progress=((t-1540)%680)/680;
  }else if(directional&&t<4030){
    name='puzzled';progress=(t-2900)/1130;
  }else if(walking<0){
    name='turnAway';progress=(t-4030)/860;flip=left!==(edge==='top');
  }else{
    flip=active.facing==='left'?!left:active.facing==='right'&&left;
    if(settle<0){
      // Integrate a short acceleration and braking ramp. Feet follow distance.
      const p=walking/duration,r=.115;
      const u=(p<r?p*p/(2*r):p>1-r?1-r-(1-p)**2/(2*r):p-r/2)/(1-r);
      x+=dx*u;y+=dy*u;
      name='walk';progress=(.23+Math.abs(dx*u)/(35*size))%1;
    }else{
      x+=dx;y+=dy;
      if(settle<1380){name='lieDown';progress=settle/1380}
      else{name='sleep';progress=settle<8580?(settle-1380)%3600/3600:0}
    }
  }
  let key=clips[name];
  if(name==='sleep'&&directional&&flip&&active.actions.sleepRight){
    key='sleepRight';flip=false;
  }
  // Legacy native atlases keep profile walks at direction 2, front at 0.
  draw(pet,active,key,progress,x,y,flip,key==='walk'?2:0,size);
  pet.dataset.clip=key;pet.dataset.action=name;
  if(settle<1380)start();
  else if(settle<8580)idleTimer=setTimeout(start,120);
}
function showPanel(open,focus=false){
  if(!open)avoidance.shortcut.stop();
  if(open&&compact.matches&&active)motionLab.open(false);
  $('showSettings').hidden=open;
  $('showSettings').setAttribute('aria-expanded',String(open));
  panel.hidden=!open;
  if(focus)(open?size:$('showSettings')).focus({preventScroll:true});
}
$('showSettings').onclick=()=>showPanel(true,true);
$('hideSettings').onclick=()=>showPanel(false,true);
compact.addEventListener('change',()=>showPanel(!compact.matches));
showPanel(!compact.matches);

function updateLaser() {
  laser.hidden=avoidance.hidden||!redDot.checked||!cursorPoint;
  if(!laser.hidden)laser.style.transform='translate3d('+cursorPoint.x+'px,'+cursorPoint.y+'px,0)';
}
function clearLaser(){
  cursorPoint=null;
  laser.hidden=true;
}
function pointAt(e) {
  if(simulation==='full')return clearLaser();
  if(!e.isPrimary)return;
  // Keep the real pointer for menus, text editing and all settings controls.
  if(e.target!==desk&&!avoidance.reading(e)&&(!file.contains(e.target)||e.target===edit))return clearLaser();
  cursorPoint={x:e.clientX,y:e.clientY-desk.offsetTop};
  if(redDot.checked)updateLaser();
}
for(const type of ['pointerover','pointermove','pointerdown'])document.addEventListener(type,pointAt,true);
desk.addEventListener('pointerleave',clearLaser);
document.addEventListener('pointercancel',clearLaser);
document.addEventListener('pointerup',e=>{if(e.pointerType==='touch')clearLaser();});
window.addEventListener('blur',clearLaser);

function applySettings(save=true){
  const index=sizes.indexOf(percent);
  const lo=percent>sizes[1]?1:0;
  const position=lo+(percent-sizes[lo])/(sizes[lo+1]-sizes[lo]);
  size.step=index<0?'any':'1';
  size.value=position;
  const name=index<0?'':labels[index].textContent+' · ';
  size.setAttribute('aria-valuetext',name+percent+'%');
  size.parentElement.style.setProperty('--position',position*50+'%');
  sizeEditor.refresh();
  labels.forEach((label,i)=>label.setAttribute('aria-pressed',String(index===i)));
  desk.classList.toggle('no-pointer',!systemPointer.checked);
  applyDot();
  updateLaser();
  const nextZoom=baseZoom*percent/78;
  if(zoom!==nextZoom){
    zoom=nextZoom;
    if(active&&!press)homePet();
  }
  if(save){
    try{
      localStorage.setItem(preferenceKey,JSON.stringify({size:Math.round(size.valueAsNumber),sizePercent:percent,pointer:systemPointer.checked,dot:redDot.checked,
        autoAvoid:avoidance.toggle.checked,hideKey:avoidance.shortcut.value,
        dotColor:dotColor.value,dotOpacity:dotOpacity.valueAsNumber}));
    }catch{/* Private or offline browsing may disable storage. */}
  }
}
function restoreSettings(){
  let pref={};
  try{pref=JSON.parse(localStorage.getItem(preferenceKey))||{};}catch{}
  percent=Number.isInteger(pref.sizePercent)?clamp(pref.sizePercent,55,116)
    :(sizes[pref.size]??sizes[1]);
  systemPointer.checked=pref.pointer!==false;
  redDot.checked=pref.dot===true;
  avoidance.toggle.checked=pref.autoAvoid!==false;
  avoidance.shortcut.load(pref.hideKey);
  loadDot(pref);
  applySettings(false);
}
labels.forEach((label,i)=>label.onclick=()=>sizeEditor.commit(sizes[i]));
size.oninput=()=>sizeEditor.commit(sizes[Math.round(size.valueAsNumber)]);
size.onkeydown=e=>{
  if(sizes.includes(percent))return;
  const forward=['ArrowRight','ArrowUp'].includes(e.key);
  if(forward||['ArrowLeft','ArrowDown'].includes(e.key)){
    e.preventDefault();
    sizeEditor.commit(forward?sizes.find(n=>n>percent):sizes.findLast(n=>n<percent));
  }
};
systemPointer.onchange=redDot.onchange=()=>applySettings();
$('resetSettings').onclick=()=>{
  simulate('');percent=sizes[1];systemPointer.checked=true;redDot.checked=false;
  avoidance.toggle.checked=true;
  avoidance.shortcut.load();
  loadDot({});
  applySettings();notify('已恢复默认设置');
};

// Use the same frame model for the offline atlas, a built Studio project and local PNGs.
// Each frame carries its source rectangle and its offset and size relative to the feet.
const cast=window.STUDIO_CAST;
const actors=[];
function frameFor(actor,action,progress=0,direction=0) {
  const frames=framesFor(actor,action,direction);
  // The rAF timestamp can precede a pointer event processed in the same frame.
  return frames[clamp(Math.floor(progress*frames.length),0,frames.length-1)];
}
function loadImage(asset) {
  if(!asset.image){
    asset.image=new Image();
    asset.image.src=asset.url;
    asset.ready=asset.image.decode();
  }
  return asset.ready;
}
function fromProject(book) {
  return book.pets.map(({title,english,options,clips,contacts,packInfo,animations=[]})=>{
    const actions={};
    for(const [key,ids] of Object.entries(clips)){
      actions[key]=[ids.map(id=>{
        const f=book.frames[id];
        return [0,0,f.width,f.height,f.x/2,f.y/2,f.width/2,f.height/2,f];
      })];
    }
    // Older Studio builds used a bottom anchor for the yarn.
    if(actions.ball && actions.ball[0][0][5]===-42.5){
      for(const frame of actions.ball[0])frame[5]+=16;
    }
    return {name:title,english,...options,actions,contacts,packInfo,animations};
  });
}
function portraitBounds(image,w,h){
  const temp=document.createElement('canvas');
  const ratio=Math.min(160/w,160/h,1);
  temp.width=Math.ceil(w*ratio); temp.height=Math.ceil(h*ratio);
  const g=temp.getContext('2d');
  g.drawImage(image,0,0,temp.width,temp.height);
  // file:// images can be drawn but the browser may block pixel reads.
  let data=[];
  try { data=g.getImageData(0,0,temp.width,temp.height).data; } catch { /* retain padding */ }
  let x0=temp.width,y0=temp.height,x1=0,y1=0;
  for(let i=3;i<data.length;i+=4)if(data[i]>24){
    const px=(i>>2)%temp.width,py=Math.floor((i>>2)/temp.width);
    x0=Math.min(px,x0);x1=Math.max(px+1,x1);
    y0=Math.min(py,y0);y1=Math.max(py+1,y1);
  }
  if(x1>x0&&y1>y0)return [x0*w/temp.width,y0*h/temp.height,w*(x1-x0)/temp.width,h*(y1-y0)/temp.height];
}
async function thumbnail(actor,canvas) {
  const frame=frameFor(actor,'sit');
  const source=frame[8] || actor;
  await loadImage(source);
  let [left,top,w,h]=frame;
  // User artwork and Studio PNGs may have generous transparent margins.
  if(frame[8]||actor.drag==='follow'){
    const bounds=portraitBounds(source.image,w,h);
    if(bounds){
      [left,top,w,h]=bounds;
    }else if(cast.demo && actor.english){
      [left,top,w,h]=[106,43,186,190];
    }
  }
  const scale=Math.min(94/w,102/h);
  const ctx=canvas.getContext('2d');
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(source.image,left,top,w,h,(96-w*scale)/2,(108-h*scale)/2,w*scale,h*scale);
}
function append(actor){
  actor.slot=Symbol();
  actor.original=settingsFor(actor);
  actor.originalBall=actor.actions.ball;
  Object.assign(actor,actor.original);
  actor.actions.ball=actor.prop==='yarn'&&actor.yarnArt?actor.yarnArt:actor.originalBall||propArt[actor.prop];
  const button=document.createElement('button'), canvas=document.createElement('canvas');
  canvas.width=96;canvas.height=108;
  const name=document.createElement('span');
  name.textContent=petLabel(actor);
  button.className=actor.trial?'choice trial':'choice';
  button.title=name.textContent;
  button.setAttribute('aria-label',name.textContent);
  button.setAttribute('aria-pressed','false');
  button.append(canvas,name);
  button.addEventListener('click',()=>choose(actor));
  actor.button=button;
  actors.push(actor);
  roster.append(button);
  thumbnail(actor,canvas).catch(()=>notify('无法加载角色图像'));
}
let chosen;
async function choose(actor) {
  chosen=actor;
  const first=frameFor(actor,'sit');
  // Prime the next few frames so a cold file:// cache needn't skip the first stride.
  for(const key of ['walk','run','stretch','ball']){
    const list=actor.actions[key]?.[0]||[];
    for(const frame of list.slice(0,3))loadImage(frame[8]||actor).catch(()=>{});
  }
  try { await loadImage(first[8]||actor); }
  catch {notify('角色加载失败');return;}
  if(chosen!==actor)return;
  if(active&&active!==actor)accent(actor.button.querySelector('canvas'),[
    {transform:'translateY(0)'},{transform:'translateY(-4px) rotate(-7deg)',offset:.38},
    {transform:'translateY(1px) rotate(3deg)',offset:.75},{transform:'translateY(0)'}
  ],340);
  if(active)active.button.setAttribute('aria-pressed','false');
  active=actor;updateTrial();visitTip();
  if(visit){visit.clips=visitClips(visit.edge);visit.at=performance.now()}
  active.button.setAttribute('aria-pressed','true');
  active.button.scrollIntoView({block:'nearest',inline:'nearest',behavior:reduced.matches?'instant':'smooth'});
  toy.hidden=true;
  motionLab.reset();
  refreshArrows();
}

// Native touch and trackpad scrolling, plus mouse wheel, drag, keyboard and arrow buttons.
const stride=()=>roster.scrollWidth/actors.length;
function refreshArrows() {
  prev.hidden=next.hidden=actors.length<=4;
  prev.disabled=roster.scrollLeft<1;
  next.disabled=roster.scrollLeft+roster.clientWidth>=roster.scrollWidth-1;
}
function scrollSlots(amount) {
  roster.scrollTo({left:stride()*(Math.round(roster.scrollLeft/stride())+amount),
                   behavior:reduced.matches?'instant':'smooth'});
}
prev.onclick=()=>scrollSlots(-1);
next.onclick=()=>scrollSlots(1);
roster.onscroll=refreshArrows;
roster.onkeydown=event=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  const i=[...roster.children].indexOf(event.target);
  const n=event.key==='Home'?0:event.key==='End'?actors.length-1:i+(event.key==='ArrowRight'?1:-1);
  roster.children[clamp(n,0,actors.length-1)].focus();
  event.preventDefault();
};
let pan=null, suppress=false, snapTimer;
function snap() {
  roster.classList.remove('sliding');
  scrollSlots(0);
}
roster.addEventListener('wheel',e=>{
  if(actors.length<=4 || e.ctrlKey || Math.abs(e.deltaX)>=Math.abs(e.deltaY))return;
  e.preventDefault();
  roster.classList.add('sliding');
  roster.scrollLeft+=e.deltaY*(e.deltaMode===1?22:e.deltaMode===2?roster.clientWidth:1);
  clearTimeout(snapTimer);snapTimer=setTimeout(snap,140);
},{passive:false});
roster.onpointerdown=e=>{
  suppress=false;
  if(e.pointerType!=='mouse'||e.button!==0||actors.length<=4)return;
  pan={x:e.clientX,left:roster.scrollLeft,id:e.pointerId};
};
roster.onpointermove=e=>{
  if(!pan||e.pointerId!==pan.id)return;
  const dx=e.clientX-pan.x;
  if(!suppress&&Math.abs(dx)<5)return;
  suppress=true;
  roster.setPointerCapture(e.pointerId);
  roster.classList.add('sliding');
  roster.scrollLeft=pan.left-dx;
};
roster.onpointerup=roster.onpointercancel=()=>{
  if(pan&&suppress)snap();
  pan=null;
};
roster.addEventListener('click',e=>{
  if(suppress&&e.detail){e.stopPropagation();e.preventDefault();}
  suppress=false;
},true);
// A trial owns its object URLs. End it without disturbing the built-in roster.
let packBusy=false,dropDepth=0;
const packDrop=$('packDrop'),meter=$('packProgress');
function updateTrial(){
  $('trial').hidden=!active?.trial;
  if(!active?.trial)return;
  const m=active.trial.meta;
  $('trialName').textContent=m.name+' · v'+m.version;
  $('trialName').title=[m.id,m.author,m.license].join(' · ');
}
function overlay(label){
  if(!label){packDrop.hidden=true;return}
  $('packStatus').textContent=translate(label);
  meter.hidden=!packBusy;
  meter.removeAttribute('value');
  $('packHint').hidden=label==='正在打包';
  packDrop.hidden=false;
}
function progress(i,n){meter.value=Math.round(100*i/n)}
function busy(value){
  packBusy=value;
  $('openGallery').disabled=$('add').disabled=$('exportPack').disabled=$('endTrial').disabled=value;
  if(!value)overlay('');
}
$('endTrial').onclick=async()=>{
  if(packBusy||!active?.trial)return;
  const actor=active;
  const previous=actors.find(a=>a.slot===actor.trial.previous)||defaults[0];
  await choose(previous);
  if(active===actor||chosen===actor)return;
  actor.button.remove();
  actors.splice(actors.indexOf(actor),1);
  actor.trial.release();
  refreshArrows();
  notify('已结束试养');
};
async function localPNG(f){
  const url=URL.createObjectURL(f);
  try{
    const bytes=new Uint8Array(await f.slice(0,8).arrayBuffer());
    if(bytes.join(',')!=='137,80,78,71,13,10,26,10')throw Error();
    const asset={url};
    await loadImage(asset);
    const w=asset.image.width,h=asset.image.height,scale=Math.min(96/h,184/w);
    const idle=[0,0,w,h,-w*scale*.5,-h*scale*.92,w*scale,h*scale];
    return {...asset,pngFile:f,name:f.name.replace(/\.png$/i,'')||translate('新角色'),
      facing:'fixed',drag:'follow',actions:{idle:[[idle]]}};
  }catch{throw Error(translate('请使用可读取的 PNG 图片'))}
  finally{URL.revokeObjectURL(url)}
}
function registerPet(actor,previous){
  if(actors.includes(actor))return;
  if(actor.trial)actor.trial.previous=previous?.slot;
  append(actor);
}
async function showPet(actor){
  if(simulation)simulate('');
  if(actor.trial){motionLab.open(false);showPanel(false)}
  await choose(actor);
  homePet();
}
async function addFiles(files){
  if(packBusy){notify('请等待当前操作完成');return}
  if(!files.length)return;
  $('notice').classList.remove('visible');
  busy(true);
  let failed='',last;
  try{
    for(const f of files){
      try{
        overlay('正在校验');
        const pack=/\.neko$/i.test(f.name);
        if(!pack&&!/\.png$/i.test(f.name)&&f.type!=='image/png')throw Error(translate('请选择 .neko 或 PNG 文件'));
        const actor=pack?await NekoPack.open(f,progress):await localPNG(f);
        registerPet(actor,last||active);
        last=actor;
      }catch(error){failed=f.name.slice(0,64)+' · '+error.message.slice(0,130)}
    }
    if(last)await showPet(last);
  }finally{busy(false)}
  if(failed)notify(failed,4400);
}
$('add').onclick=()=>$('images').click();
$('images').onchange=e=>{
  const files=Array.from(e.target.files);
  e.target.value='';
  addFiles(files);
};
function external(e){return Array.from(e.dataTransfer?.types||[]).includes('Files')}
window.addEventListener('dragenter',e=>{
  if(!external(e))return;
  e.preventDefault();
  if($('gallery').open)return;
  dropDepth++;
  if(!packBusy)overlay('松开试养');
});
window.addEventListener('dragover',e=>{
  if(!external(e))return;
  e.preventDefault();e.dataTransfer.dropEffect=packBusy?'none':'copy';
});
function leaveDrop(){
  dropDepth=0;
  if(!packBusy)overlay('');
}
window.addEventListener('dragleave',()=>{if(dropDepth&&!--dropDepth)leaveDrop()});
window.addEventListener('dragend',leaveDrop);
window.addEventListener('drop',e=>{
  if(!external(e)&&!e.dataTransfer?.files.length)return;
  e.preventDefault();leaveDrop();
  if($('gallery').open)return;
  addFiles(Array.from(e.dataTransfer.files));
});
$('exportPack').onclick=async()=>{
  if(packBusy||!active)return;
  busy(true);
  overlay('正在打包');
  try{
    const {blob,name}=await NekoPack.exportPet(active,progress);
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download=name;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }catch(error){notify(error.message.slice(0,150),4400)}
  finally{busy(false)}
};

// Desktop layout and file editing. File names and imported images stay in memory.
function positionFile(cx,top) {
  const pad=file.offsetWidth/2+8;
  fileX=clamp(cx,pad,width-pad);
  fileY=clamp(top,7,height-file.offsetHeight-$('tips').offsetHeight-42);
  file.style.left=fileX+'px';file.style.top=fileY+'px';
}
function homeFile(){
  moved=false;
  // Leave space for the open controls above a large pet on shorter phones.
  const center=width<=720?Math.max(height*.437,Math.min(height*.58,308)):height*.437;
  positionFile(width*.5-57*baseZoom,center-file.offsetHeight/2);
}
function homePet(){
  avoidance.reset();
  const gap=Math.max(108*zoom,44+49*zoom);
  side=fileX+gap+60*zoom<width||fileX<=width/2?1:-1;
  target=null;
  x=fileX+side*gap;
  y=fileY+file.offsetHeight-19*baseZoom;
  lastMove=performance.now();
  start();
}
function layout() {
  const oldW=width || 1,oldH=height || 1;
  width=desk.clientWidth;height=desk.clientHeight;
  if(!width||!height)return;
  baseZoom=clamp(Math.min(width/570,height/505),.82,1.22);
  zoom=baseZoom*percent/78;
  if(moved)positionFile(fileX*width/oldW,fileY*height/oldH);
  else homeFile();
  landscape($('view'),width,height);
  refreshArrows();
  if(active)homePet();
}
function select(value) {
  file.classList.toggle('selected',value);
  file.setAttribute('aria-pressed',String(value));
}
function beginEdit() {
  menu.hidden=true;
  if(!edit.hidden||press?.drag)return;
  select(true);
  title.hidden=true;edit.hidden=false;
  edit.value=title.textContent;
  positionFile(fileX,fileY);
  edit.focus();
  const dot=edit.value.lastIndexOf('.');
  edit.setSelectionRange(0,dot>0?dot:edit.value.length);
  target=null;
  homePet();
}
function endEdit(save=true){
  if(edit.hidden)return;
  const name=edit.value.trim();
  if(save){
    if(name && !/[/:]/.test(name))title.textContent=name;
    else notify(name?'名称不能包含 / 或冒号':'已保留原文件名');
  }
  title.hidden=false;edit.hidden=true;
  positionFile(fileX,fileY);
}
edit.onblur=()=>endEdit();
edit.onkeydown=e=>{
  if(e.isComposing)return;
  if(e.key==='Escape'||e.key==='Enter'){
    e.stopPropagation();
    e.preventDefault();
    endEdit(e.key==='Enter');
    file.focus({preventScroll:true});
  }
};
file.onkeydown=e=>{
  if(e.target!==file)return;
  if(e.key==='Enter'||e.key==='F2'){e.preventDefault();beginEdit();}
  if(e.key===' '){e.preventDefault();select(true);play('pawLeft');}
};
file.oncontextmenu=e=>{
  if(!edit.hidden)return;
  e.preventDefault();select(true);play('pawRight');
  menu.hidden=false;
  menu.style.left=clamp(e.clientX,5,width-menu.offsetWidth-5)+'px';
  menu.style.top=clamp(e.clientY-desk.offsetTop,5,height-menu.offsetHeight-5)+'px';
  $('rename').focus();
};
$('rename').onclick=beginEdit;
$('restore').onclick=()=>{menu.hidden=true;homeFile();homePet();};
$('reset').onclick=()=>{
  endEdit(false);title.textContent=demoTitle;select(false);
  homeFile();homePet();notify('文件已重置');
};
document.addEventListener('keydown',e=>{
  if($('gallery').open)return;
  if(e.key==='Escape'&&!e.isComposing){
    if(simulation){simulate('');return}
    if(!motionLab.panel.hidden&&!press&&!settings.contains(e.target)){
      motionLab.open(false);$('showMotion').focus();return;
    }
    if(!panel.hidden&&menu.hidden&&!press&&(settings.contains(e.target)||!file.classList.contains('selected'))){
      showPanel(false,true);return;
    }
    menu.hidden=true;
    if(press)finishDrag(null,true);
    else select(false);
  }
});
document.addEventListener('pointerdown',e=>{
  if(compact.matches&&!motionLab.lab.contains(e.target))motionLab.open(false);
  if(compact.matches&&!panel.hidden&&!settings.contains(e.target))showPanel(false);
  if(!menu.contains(e.target))menu.hidden=true;
  if(!file.contains(e.target)&&!menu.contains(e.target)){
    endEdit();
    select(false);
  }
},true);
let lastTap=0, lastDrag=-Infinity;
file.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||!edit.hidden)return;
  e.preventDefault();
  file.focus({preventScroll:true});
  file.setPointerCapture(e.pointerId);
  select(true);
  press={id:e.pointerId,x:e.clientX,y:e.clientY,startX:fileX,startY:fileY,moved,drag:false};
  follow(e);
  play('pawLeft');
};
file.onpointermove=e=>{
  if(!press||e.pointerId!==press.id)return;
  const dx=e.clientX-press.x, dy=e.clientY-press.y;
  if(!press.drag&&Math.hypot(dx,dy)<5)return;
  if(!press.drag){
    press.drag=true;
    resetBehavior();toy.hidden=true;
    press.side=(dx>0?-1:1)*(active?.drag==='push'?1:-1);
    press.spin=0;
    press.since=performance.now();
    file.classList.add('drag');
    gesture=null;
  }
  const now=performance.now();
  const delta=e.clientX-(press.lastX??press.x);
  const elapsed=Math.max(8,now-(press.at??press.since));
  press.vx=clamp(delta/elapsed,-1.1*zoom,1.1*zoom);
  press.vy=clamp((e.clientY-(press.lastY??press.y))/elapsed,-1.1*zoom,1.1*zoom);
  press.lastY=e.clientY;press.at=now;
  if(Math.abs(delta)>2)press.side=(delta>0?-1:1)*(active?.drag==='push'?1:-1);
  press.lastX=e.clientX;
  press.spin=(press.spin+delta/(Math.PI*34*zoom))%1;
  moved=true;
  positionFile(press.startX+dx,press.startY+dy);
  if(active?.drag==='follow')target={x:fileX,y:fileY+file.offsetHeight*.48,file:true};
  lastMove=performance.now();start();
};
function finishDrag(e,cancel=false){
  if(!press || (e&&e.pointerId!==press.id))return;
  const old=press;
  press=null;
  if(file.hasPointerCapture(old.id))file.releasePointerCapture(old.id);
  file.classList.remove('drag');
  const now=performance.now();
  if(old.drag||cancel){
    if(cancel){moved=old.moved;positionFile(old.startX,old.startY);}
    else if(!panel.hidden){
      const a=file.getBoundingClientRect(),b=panel.getBoundingClientRect();
      if(a.right>b.left&&a.left<b.right&&a.top<b.bottom&&a.bottom>b.top)showPanel(false);
    }
    lastTap=0;lastDrag=now;
    rolling=null;
    if(!cancel&&!reduced.matches&&active?.drag==='push'&&old.centre){
      const v=Math.exp(-Math.max(0,now-old.at)/52);
      rolling={...old.centre,at:now,vx:old.vx*v,vy:old.vy*v,spin:old.spin};
    }else toy.hidden=true;
    if(!motionLab.panel.hidden){
      const a=file.getBoundingClientRect(),b=motionLab.panel.getBoundingClientRect();
      if(a.right>b.left&&a.left<b.right&&a.top<b.bottom&&a.bottom>b.top)motionLab.open(false);
    }
    target={x:fileX,y:fileY+file.offsetHeight*.48,file:true};
    lastMove=now;start();
  }else if(e.pointerType==='touch'){
    if(lastTap && now-lastTap<380){lastTap=0;beginEdit();play('joy');}
    else lastTap=now;
  }
}
file.onpointerup=e=>finishDrag(e);
file.onpointercancel=file.onlostpointercapture=e=>finishDrag(e,true);
file.ondblclick=e=>{
  if(e.target===edit||performance.now()-lastDrag<350||!edit.hidden)return;
  beginEdit();play('joy');
};
desk.onpointermove=e=>{
  if(e.isPrimary&&edit.hidden&&menu.hidden&&!press?.drag&&(e.target===desk||file.contains(e.target)||avoidance.reading(e)))follow(e);
};
desk.onpointerdown=e=>{
  if(e.target===desk&&e.button===0){follow(e);play('pawLeft');}
};
desk.oncontextmenu=e=>{
  if(e.target===desk&&active?.animations?.some(a=>a.trigger==='rightClick')){e.preventDefault();play('pawRight')}
};
desk.ondblclick=e=>{if(e.target===desk)play('joy');};
window.onblur=()=>{if(press)finishDrag(null,true);menu.hidden=true;};

// Animate only the two small sprite canvases. Idle poses use a timer, deep sleep stops it.
let raf=0, idleTimer=0, lastFrame=0, phase=0;
function start() {
  clearTimeout(idleTimer);
  if(active&&!raf&&!document.hidden)raf=requestAnimationFrame(tick);
}
let rolling=null;
let reaction=null,readyAt=0,travel=0,napAfter=920;
function resetBehavior(){
  avoidance.reset();
  reaction=null;readyAt=0;travel=0;napAfter=920;
  rolling=null;toy.style.opacity=1;
}
function react(name,now,facing){
  reaction={name,at:now,origin:x,facing,duration:reactionMS[name]};
  readyAt=now+reaction.duration+(name==='watch'?2400:1000);
  travel=0;
  start();
}
function demonstrate(name){
  if(press)return;
  resetBehavior();gesture=null;toy.hidden=true;
  homePet();
  if(name==='pounce'){
    x+=side*93*zoom;
    target={x:fileX,y:fileY+file.offsetHeight*.5,file:true};
  }
  react(name,performance.now(),side);
}
function follow(e){
  if(!active||simulation==='full'||visit)return;
  const now=performance.now(),tx=e.clientX,ty=e.clientY-desk.offsetTop;
  const byFile=!simulation&&Math.abs(tx-fileX)<file.offsetWidth/2+12&&ty>=fileY-5&&ty<fileY+file.offsetHeight+10;
  const movement=target?Math.hypot(tx-target.x,ty-target.y)/zoom:0;
  const dist=Math.hypot(x-tx,y-24*zoom-ty)/zoom;
  const approaching=target&&Math.hypot(x-target.x,y-24*zoom-target.y)>dist*zoom;
  if(movement>3&&['watch','nuzzle'].includes(reaction?.name))reaction=null;
  if(!press&&!gesture&&!reaction){
    if(now-lastMove>=active.sleepAfter*1000&&(active.personality==='lazy'||target&&movement<25)){
      play('wake');
    }else if(!reduced.matches&&now>=readyAt){
      const facing=x>tx?1:-1;
      if(active.personality==='shy'&&dist<56&&movement>9&&approaching)react('startle',now,facing);
      if(active.personality==='lively'&&movement>16&&dist>48)react('pounce',now,facing);
      if(active.personality==='aloof'&&now-lastMove>700)react('glance',now,facing);
    }
  }
  target={x:tx,y:ty,file:byFile};
  lastMove=now;
  start();
}
function play(name){
  if(visit||simulation==='full')return;
  const binding={pawLeft:'click',pawRight:'rightClick',joy:'doubleClick'}[name];
  const custom=active?.animations?.find(a=>a.trigger===binding);
  if(custom)name='custom.'+custom.id;
  reaction=null;travel=0;
  lastMove=performance.now();
  gesture={name,at:lastMove,duration:custom?custom.duration*1000:name==='wake'&&active?.personality==='lazy'?850:name==='joy'?(active?.drag==='pull'?2300:1460):540};
  start();
}
function draw(canvas,actor,action,t,dx,dy,flip,dir=0,unit=zoom) {
  const box=frameFor(actor,action,t,dir), source=box[8]||actor;
  if(!source.image){
    loadImage(source).then(start).catch(()=>notify('有动画帧无法读取'));
    return;
  }
  if(!source.image.complete||!source.image.naturalWidth)return;
  const [sx,sy,sw,sh,ox,oy,w,h]=box;
  let left=dx+(flip?-ox-w:ox)*unit,top=dy+(oy+(canvas===pet||action==='biteFish'?anchorShift(actor,box):0))*unit;
  if(!visit&&canvas===pet&&!(press?.drag&&actor.drag!=='follow')){
    left=clamp(left,0,width-w*unit);
    top=clamp(top,0,height-h*unit);
  }
  canvas.style.transform='translate3d('+left+'px,'+top+'px,0)';
  if(canvas.lastBox===box&&canvas.flip===flip&&canvas.zoom===unit)return;
  canvas.lastBox=box;canvas.flip=flip;canvas.zoom=unit;
  const scale=Math.min(devicePixelRatio,2)*unit;
  canvas.width=Math.ceil(w*scale);canvas.height=Math.ceil(h*scale);
  canvas.style.width=w*unit+'px';canvas.style.height=h*unit+'px';
  const g=canvas.getContext('2d');
  if(flip){g.translate(canvas.width,0);g.scale(-1,1);}
  g.drawImage(source.image,sx,sy,sw,sh,0,0,canvas.width,canvas.height);
}
function tick(now){
  raf=0;
  if(document.hidden||!active||simulation==='full')return;
  if(visit)return drawVisit(now);
  if(reaction&&now>=reaction.at+reaction.duration){
    if(reaction.name==='nap')lastMove=Math.max(lastMove,reaction.at+reaction.duration);
    reaction=null;
  }
  const dt=clamp(now-lastFrame,1,44), quiet=now-lastMove;
  const sleep=active.sleepAfter*1000;
  const clearance=active.height>=120?{side:73,top:104}:{side:57,top:88};
  const inset=Math.min(width/2,clearance.side*zoom);
  const headroom=Math.min(height-18*zoom,clearance.top*zoom);
  lastFrame=now;
  let action='sit', progress=(Math.max(0,quiet)%3900)/3900, dir=0, remaining=0, toward=side;
  const interacting=press?.drag&&active.drag!=='follow';
  if(interacting){
    const {gripX,gripY,drag,prop}=active;
    action=dragSequence[drag];
    progress=(Math.max(0,now-press.since)*active.speed/dragDuration[action])%1;
    const loc=placement(active,progress),item=prop!=='none';
    const reachX=drag==='push'?loc.x:gripX;
    const lift=drag==='push'?loc.y:gripY;
    const separation=file.querySelector('.page').offsetWidth*.43+
      ((loc.fish?45:item?17:0)+reachX)*zoom;
    const edge=Math.min(separation+inset,width*.44);
    if(fileX<edge)press.side=1;
    else if(width-fileX<edge)press.side=-1;
    toward=side=press.side;
    // Clamp the pair once. Independently clamping canvases detaches the toy.
    x=clamp(fileX+side*separation,inset,width-inset);
    y=clamp(fileY+file.offsetHeight*.43+lift*zoom,headroom,height-18*zoom);
    toy.hidden=!item;
    if(item){
      const cx=x-side*loc.x*zoom,cy=y-loc.y*zoom;
      press.centre={x:cx,y:cy};
      toy.dataset.prop=prop;
      const flip=active.facing==='left'?side<0:active.facing==='right'&&side>0;
      if(loc.fish)draw(toy,active,'biteFish',progress,cx,cy,flip);
      else draw(toy,active,'ball',drag==='push'?(press.spin+1)%1:0,cx,cy,prop==='fish'&&side<0);
    }
  }else{
    if(target){
      const tx=target.file?fileX:target.x;
      const gap=target.file?Math.max(103*zoom,44+49*zoom):active.followDistance*zoom;
      const edge=Math.min(width/2,gap+61*zoom);
      if(tx<edge)side=1;
      else if(tx>width-edge)side=-1;
      else if(Math.abs(x-tx)>12*zoom)side=x<tx?-1:1;
      const ty=target.file?fileY+file.offsetHeight-17*baseZoom:target.y+17*zoom;
      const home={x:clamp(tx+side*gap,inset,width-inset),y:clamp(ty,headroom,height-18*zoom)};
      const safe=avoidance.goal(home,now,inset,headroom);
      if(avoidance.returning&&avoidance.parked){x=safe.x;y=safe.y}
      const dx=safe.x-x,dy=safe.y-y;
      remaining=Math.hypot(dx,dy)/zoom;
      const lazy=active.personality==='lazy';
      let rate=reduced.matches||remaining<.3?1:1-Math.exp(-dt*15*active.speed/1000);
      if(lazy&&!press&&!reduced.matches){
        rate=Math.min(rate,.35*active.speed*dt/Math.max(remaining,.001));
        if((!avoidance.parked&&quiet>=sleep*23/44)||gesture?.name==='wake'){rate=0;remaining=0;}
      }
      if(reaction){
        const k=now-reaction.at<90?2:12;
        rate=reaction.name==='pounce'?1-Math.exp(-k*dt/1000):0;
      }
      if(avoidance.selecting){rate=0;remaining=0}
      x+=dx*rate;y+=dy*rate;
      if(!reduced.matches&&!press&&!gesture&&!reaction&&!rolling){
        if(quiet<350&&!avoidance.parked)travel+=remaining*rate;
        if(quiet>=sleep)travel=0;
        if(now>=readyAt){
          if(lazy&&travel>=napAfter&&quiet<250){
            react('nap',now,side);
            napAfter=napAfter===920?1380:920;
          }else if(remaining<5&&travel>40&&quiet>=350&&quiet<Math.min(780,sleep/2)){
            if(active.personality==='classic'&&!active.basicOnly&&active.actions.watch)react('watch',now,side);
            if(active.personality==='clingy')react('nuzzle',now,side);
          }
        }
      }
      if(remaining>1.1&&!reaction){
        action=!avoidance.parked&&remaining>17&&active.personality!=='aloof'&&(!lazy||remaining>160)?'run':'walk';
        phase=(phase+dt*active.speed/(action==='run'?435:710))%1;
        progress=phase;
        dir=Math.round(Math.atan2(Math.abs(dx),dy)/Math.PI*4);
        toward=dx>0?-1:1;
      }
    }
    if(gesture&&now>=gesture.at+gesture.duration)gesture=null;
    if(gesture){
      action=gesture.name;
      dir=0;toward=side;
      progress=clamp((now-gesture.at)/gesture.duration,0,1);
    }else if(reaction){
      const age=Math.max(0,now-reaction.at);
      action=reaction.name;dir=0;toward=reaction.facing;
      progress=clamp(age/reaction.duration,0,1);
      if(action==='startle'){
        const u=clamp((progress-.08)/.48,0,1);
        x=reaction.origin+toward*65*zoom*u*(2-u);
      }
      if(action==='nap'){
        if(age<550){action='lieDown';progress=age/550;}
        else if(age<3150){action='sleep';progress=(age-550)/3600;}
        else {action='wake';progress=(age-3150)/850;}
      }
    }else if(!press?.drag&&quiet>=sleep){
      action='sleep';progress=quiet>=sleep+7200?0:((quiet-sleep)%3600)/3600;
    }else if(!press?.drag&&quiet>=sleep*23/44){
      action='lieDown';progress=(quiet/sleep*44-23)/21;
    }else if((press?.drag||quiet<sleep/4)&&remaining<=1.1){
      action='idle';
    }
  }
  if(rolling){
    const elapsed=now-rolling.at;
    if(elapsed>=900||active.drag!=='push'){
      rolling=null;toy.hidden=true;toy.style.opacity=1;
    }else{
      const r=rolling,decay=Math.exp(-.0041*dt),edge=19*zoom;
      r.vx*=decay;r.vy*=decay;
      r.x+=r.vx*dt;r.y+=r.vy*dt;
      if(r.x<edge||r.x>width-edge)r.vx*=-.62;
      if(r.y<edge||r.y>height-edge)r.vy*=-.62;
      r.x=clamp(r.x,edge,width-edge);r.y=clamp(r.y,edge,height-edge);
      r.spin=(r.spin+1+dt*r.vx/(34*Math.PI*zoom))%1;
      toy.style.opacity=clamp((900-elapsed)/500,0,1);
      draw(toy,active,'ball',r.spin,r.x,r.y,false);
    }
  }
  x=clamp(x,inset,width-inset);
  y=clamp(y,headroom,height-18*zoom);
  const flip=active.facing==='left'?toward<0:active.facing==='right'?toward>0:false;
  let bounce=0;
  if(!active.actions[action]&&!reduced.matches){
    if(action==='pounce'||action==='startle')bounce=18*4*progress*(1-progress);
    else if(gesture)bounce=14*Math.sin(progress*Math.PI);
    else if(['walk','run'].includes(action)&&remaining>2)bounce=6*Math.abs(Math.sin(progress*2*Math.PI));
  }
  draw(pet,active,action,progress,x,y-zoom*bounce,flip,dir);
  avoidance.paint();
  pet.dataset.action=action;
  if(reaction?.name==='nap'&&action==='sleep')idleTimer=setTimeout(start,100);
  else if(rolling || remaining>1.1 || reaction || gesture || (press?.drag&&quiet<400))start();
  else if(press?.drag || quiet<sleep+7200)idleTimer=setTimeout(start,action==='lieDown'?88:140);
}
document.onvisibilitychange=()=>{
  if(document.hidden){cancelAnimationFrame(raf);raf=0;clearTimeout(idleTimer);}
  else {avoidance.refresh();start()}
};
const motionLab=createMotionLab();
const defaults=fromProject(cast);
defaults.forEach(append);
restoreSettings();
layout();
choose(cast.demo?defaults[defaults.length-1]:defaults[0]);
$('language').onclick=()=>{
  const unchanged=title.textContent===demoTitle;
  switchLanguage();
  avoidance.shortcut.show();
  avoidance.refresh();
  if(visit&&canVisit())warmVisitClip(visit.clips.meow);
  demoTitle=translate('小鱼干.txt');
  if(unchanged)title.textContent=demoTitle;
  for(const actor of actors){
    const label=petLabel(actor),button=actor.button;
    button.querySelector('span').textContent=button.title=label;
    button.setAttribute('aria-label',label);
  }
  updateTrial();visitTip();motionLab.sync();applySettings(false);layout();refreshArrows();
  if(active)active.button.scrollIntoView({block:'nearest',inline:'nearest'});
};
let layoutFrame;
window.onresize=()=>{
  cancelAnimationFrame(layoutFrame);
  layoutFrame=requestAnimationFrame(layout);
};

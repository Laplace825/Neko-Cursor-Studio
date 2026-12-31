'use strict';

// Only the preview page handles this shortcut. Use the physical key for key-up
// so releasing modifiers first or changing the case cannot strand a held pet.
function createHideKey(cancel){
  const record=$('recordKey'), help=$('keyHelp'), hide=$('hidePet');
  const modifiers=[['Control','ctrlKey','⌃'],['Alt','altKey','⌥'],['Shift','shiftKey','⇧'],['Meta','metaKey','⌘']];
  const plain=/^(?:Key[A-Z]|Digit[0-9]|F(?:[1-9]|1[0-9]|20))$/;
  const extra={Space:'␣',ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓',
    Minus:'-',Equal:'=',BracketLeft:'[',BracketRight:']',Semicolon:';',Quote:"'",Comma:',',
    Period:'.',Slash:'/',Backslash:'\\',Backquote:'\u0060'};
  const fallback={code:'KeyH',mask:0};
  const valid=k=>typeof k?.code==='string'&&Number.isInteger(k.mask)&&k.mask>=0&&k.mask<16&&
    (plain.test(k.code)||(k.mask!==0&&Object.hasOwn(extra,k.code)));
  const mask=e=>modifiers.reduce((m,[,flag],i)=>e[flag]?m|(1<<i):m,0);
  let key=fallback, recording=false;
  const reset=resetControl($('keyEditor'),'hideKey',()=>save(fallback));
  function show(){
    const mods=modifiers.filter((_,i)=>key.mask&(1<<i));
    const name=extra[key.code]||key.code.replace(/^(Key|Digit)/,'');
    const label=mods.map(m=>m[2]).join('')+name;
    hide.setAttribute('aria-keyshortcuts',[...mods.map(m=>m[0]),plain.test(key.code)?name:key.code].join('+'));
    hide.title=label+' · '+translate('轻按隐藏 10 秒，再按恢复。长按松开即恢复。');
    record.title=translate('更改快捷键')+' · '+label;
    record.setAttribute('aria-label',record.title);
    record.setAttribute('aria-pressed',String(recording));
    record.textContent=recording?translate('按下新按键'):label;
    help.hidden=!recording;
    help.textContent=recording?translate('按下按键或组合键，Esc 取消。'):'';
    reset(translate('隐藏快捷键'),'H',key.code!=='KeyH'||key.mask!==0);
  }
  function load(value){
    recording=false;
    key=valid(value)?value:fallback;
    show();
  }
  function save(value){cancel();load(value);applySettings()}
  function stop(){if(recording){recording=false;show()}}
  record.onclick=()=>{
    record.focus({preventScroll:true});
    recording=!recording;
    show();
  };
  record.onblur=stop;
  window.addEventListener('blur',stop);
  record.onkeydown=e=>{
    if(!recording)return;
    if(e.key==='Tab'){stop();return}
    e.preventDefault();
    e.stopPropagation();
    if(e.key==='Escape'){stop();return}
    if(e.repeat||e.isComposing||modifiers.some(m=>m[0]===e.key))return;
    const next={code:e.code,mask:mask(e)};
    if(valid(next))save(next);
    else help.textContent=translate('试试字母、数字或功能键。');
  };
  return {show,load,stop,get value(){return key},
    matches:e=>!recording&&e.code===key.code&&mask(e)===key.mask};
}

// Same policy as ReadingSpace in the Mac template, with downward-positive Y.
// Read frame metadata once per pet/size change, never pixels or desktop text.
function createAvoidance(){
  const toggle=$('autoAvoid'), paper=$('reading'), guide=$('readingGuide');
  const restore=$('restorePet'), hideLabel=$('hideLabel'), clock=$('hideClock');
  let anchor, since, spot, body, crowded=false, selection=null, returning=false;
  let deadline=0, down=null, timer=0;
  const reading=e=>paper.contains(e.target);
  function reset(){
    anchor=spot=body=selection=null;
    crowded=false;
    guide.hidden=true;
    desk.classList.remove('dimmed');
    delete pet.dataset.parked;
  }
  function measure(){
    let radius=0, top=0, bottom=0;
    for(const name of ['idle','sit','lieDown','sleep']){
      for(const frame of framesFor(active,name)){
        const [,,,,ox,oy,w,h]=frame;
        const y=oy+anchorShift(active,frame);
        radius=Math.max(radius,Math.abs(ox),Math.abs(ox+w));
        top=Math.max(top,-y);
        bottom=Math.max(bottom,y+h);
      }
    }
    return {r:radius*zoom,t:top*zoom,b:bottom*zoom};
  }
  function goal(home,now,inset,headroom){
    if(!toggle.checked || press?.drag || !target || target.file){
      if(anchor)reset();
      return home;
    }
    body??=measure();
    const p=target, rx=Math.min(84,width*.28), ry=18;
    const minX=Math.max(inset,body.r), minY=Math.max(headroom,body.t);
    const maxX=width-minX, maxY=height-Math.max(18*zoom,body.b);
    const intersects=q=>Math.abs(q.x-p.x)<rx+body.r && q.y-body.t<p.y+ry && q.y+body.b>p.y-ry;
    if(simulation==='reading'){
      guide.hidden=!!selection||!!deadline;
      guide.style.width=2*rx+'px';
      guide.style.height=2*ry+'px';
      guide.style.transform='translate('+ (p.x-rx)+'px,'+(p.y-ry)+'px)';
    }
    const moved=anchor?Math.hypot(p.x-anchor.x,p.y-anchor.y):Infinity;
    if(spot&&moved<78&&!intersects(spot))return spot;
    if(spot||moved>7){
      anchor=p;since=now;spot=null;crowded=false;
      delete pet.dataset.parked;
    }
    if(!returning&&now-since<300)return home;
    if(!intersects(home)){crowded=false;return home}
    const options=[
      {x:home.x,y:p.y-ry-body.b-12},{x:home.x,y:p.y+ry+body.t+12},
      {x:p.x+rx+body.r+12,y:home.y},{x:p.x-rx-body.r-12,y:home.y}
    ];
    let best=Infinity;
    for(const q of options){
      if(maxX<minX||maxY<minY)break;
      q.x=clamp(q.x,minX,maxX);
      q.y=clamp(q.y,minY,maxY);
      const distance=Math.hypot(q.x-home.x,q.y-home.y);
      if(distance<best&&!intersects(q)){best=distance;spot=q}
    }
    crowded=!spot;
    if(spot){anchor=p;pet.dataset.parked='true'}
    return spot||home;
  }
  function paint(){
    desk.classList.toggle('dimmed',toggle.checked&&!press?.drag&&(selection!==null||crowded));
    returning=false;
  }
  function selectEnd(e){
    if(selection===null || (e?.pointerId!=null && selection!==e.pointerId))return;
    selection=null;
    start();
  }
  paper.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||!toggle.checked)return;
    selection=e.pointerId;
    guide.hidden=true;
    desk.classList.add('dimmed');
    start();
  });
  for(const type of ['pointerup','pointercancel'])window.addEventListener(type,selectEnd);

  function refresh(){
    clearTimeout(timer);
    const left=deadline-Date.now();
    if(deadline && left<=0){down=null;deadline=0}
    const hidden=!!deadline;
    const wasHidden=desk.classList.contains('concealed');
    desk.classList.toggle('concealed',hidden);
    restore.hidden=!hidden;
    hideLabel.textContent=translate(hidden?'立即恢复':'隐藏 10 秒');
    clock.textContent=hidden&&down===null ? Math.ceil(left/1000)+'s' : '';
    if(hidden){
      guide.hidden=true;
      timer=setTimeout(refresh,down===null?(left-1)%1000+2:left);
    }else if(wasHidden){
      returning=true;
      start();
    }
    updateLaser();
  }
  function cancel(){down=null;deadline=0;refresh()}
  const shortcut=createHideKey(cancel);
  $('hidePet').onclick=restore.onclick=()=>{
    down=null;
    deadline=deadline?0:Date.now()+10000;
    refresh();
  };
  document.addEventListener('keydown',e=>{
    if(!shortcut.matches(e)||e.repeat||e.isComposing||
       e.target.isContentEditable||e.target.closest('input:not([type=checkbox]),textarea,select,dialog')||$('gallery').open||down!==null)return;
    e.preventDefault();
    down=performance.now();
    deadline=deadline?0:Date.now()+60000;
    refresh();
  });
  document.addEventListener('keyup',e=>{
    if(down===null||e.code!==shortcut.value.code)return;
    deadline=deadline&&performance.now()-down<350?Date.now()+10000:0;
    down=null;
    refresh();
  });
  window.addEventListener('blur',()=>{selectEnd();if(down!==null)cancel()});
  toggle.onchange=()=>{reset();applySettings();start()};
  $('testReading').onclick=()=>simulate(simulation==='reading'?'':'reading');
  return {toggle,shortcut,reading,reset,goal,paint,refresh,cancel,
    get parked(){return !!spot},get selecting(){return selection!==null},
    get returning(){return returning},get hidden(){return !!deadline}};
}

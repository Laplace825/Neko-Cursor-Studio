'use strict';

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
    const f=pet.lastBox;
    let hit=false;
    if(toggle.checked&&target&&!target.file&&f&&!press?.drag){
      const [,,,,ox,oy,w,h]=f;
      const dx=(target.x-x)/zoom*(pet.flip?-1:1)-ox;
      const dy=(target.y-y)/zoom-oy-anchorShift(active,f);
      hit=dx>w*.12&&dx<w*.88&&dy>h*.08&&dy<h*.92;
    }
    desk.classList.toggle('dimmed',toggle.checked&&!press?.drag&&(!!selection||crowded||hit));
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
  $('hidePet').onclick=restore.onclick=()=>{
    down=null;
    deadline=deadline?0:Date.now()+10000;
    refresh();
  };
  document.addEventListener('keydown',e=>{
    if(e.key.toLowerCase()!=='h'||e.repeat||e.isComposing||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey||
       e.target.isContentEditable||e.target.closest('input:not([type=checkbox]),textarea,select,dialog')||$('gallery').open||down!==null)return;
    e.preventDefault();
    down=performance.now();
    deadline=deadline?0:Date.now()+60000;
    refresh();
  });
  document.addEventListener('keyup',e=>{
    if(e.key.toLowerCase()!=='h'||down===null)return;
    deadline=deadline&&performance.now()-down<350?Date.now()+10000:0;
    down=null;
    refresh();
  });
  window.addEventListener('blur',()=>{selectEnd();if(down!==null)cancel()});
  toggle.onchange=()=>{reset();applySettings();start()};
  $('testReading').onclick=()=>simulate(simulation==='reading'?'':'reading');
  return {toggle,reading,reset,goal,paint,refresh,cancel,
    get parked(){return !!spot},get selecting(){return selection!==null},
    get returning(){return returning},get hidden(){return !!deadline}};
}

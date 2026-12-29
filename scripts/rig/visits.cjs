// The same skeleton as normal play. Each pose is baked once, never on the display clock.
'use strict';
const {createCanvas,Path2D}=require('@napi-rs/canvas');
const {sin,cos,PI}=Math,TAU=2*PI;
const s=(a,b,t)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u)};
const beat=(a,b,c,d,t)=>s(a,b,t)*(1-s(c,d,t));
const lerp=(a,b,t)=>a+(b-a)*t;
const approaches={
  Top:{toward:.075,call:.19,watch:.12,side:-1},
  Bottom:{toward:PI-.235,call:1.09,watch:.64,side:1},
  Side:{toward:-1.43,call:-1.01,watch:-.57,side:1}
};
// Canonical side pose faces left. Up and down refer to the entry edge.
// A greeting, a complete turn, and a looped walking gait share a ground line.
function visit(edge,t){
  const a=approaches[edge],m=a.side,top=edge==='Top',bottom=edge==='Bottom';
  let yaw=a.toward;
  const p=CatClips.clips.idle.pose((t/4)%1,0);
  const f=(t-.04)/1.14,press=beat(.015,.19,.28,.47,f)+beat(.51,.68,.77,.96,f);
  const reach=beat(0,.14,.8,.99,f);
  if(reach>0){
    const F=p.legFL,G=p.legFR;
    p.eyes.open=1-.98*press;p.earL.pitch=p.earR.pitch=.46*press;
    p.tail.lift+=.25*press;p.tail.curlUp+=.23*reach;
    if(top){
      // Transfer the weight onto one front foot, pat with the other one.
      p.pelvis.y+=3*reach;p.chest.y-=12*reach;p.head.y-=17*reach;
      p.head.z+=6*press;p.head.pitch=.28*reach+.22*press;
      p.head.roll=.115*reach*sin(TAU*f);
      p.tail.side+=.82*reach;
      const first=beat(.03,.20,.31,.48,f),second=beat(.48,.66,.8,.99,f);
      F.z+=26*first;F.x+=4*first;G.z+=26*second;G.x-=4*second;
      F.y+=10*beat(.01,.1,.14,.21,f);G.y+=10*beat(.49,.57,.62,.69,f);
      p.root.y-=1.5*press;
    }else if(bottom){
      // Stand up against the underside, reaching above the ears.
      p.pelvis.y+=4*reach;p.chest.y+=21*reach;p.chest.z-=12*reach;
      p.head.y+=9*reach;p.head.z-=6*reach;p.head.pitch=-.64*reach;
      p.head.yaw=-.23*reach;p.tail.side+=.87*reach;p.tail.lift-=.78*reach;
      for(const [i,k] of [F,G].entries()){
        k.x+=(i? -1:1)*(16+11*press)*reach;
        k.z+=9*reach;
        k.y+=reach*(54+(i===0?25:26)*press+(i===1?9:7));
      }
      p.root.y+=3*press;
    }else{
      p.pelvis.y-=7*reach;p.head.y+=7*reach;p.head.z+=5*press;
      p.chest.y+=10*reach;p.chest.z+=5*press;p.head.yaw=m*.21*reach;
      p.head.pitch=.18*press;
      for(const [i,k] of [F,G].entries()){
        k.y+=(i?21:34)*reach+6*press;
        k.z+=reach*16+16*press;k.curl=.16*reach
      }
      p.legBL.z-=3*press;p.legBR.z-=7*press;
      p.root.x-=3*press;
    }
  }
  const c=(t-1.54)/.68,local=c-Math.floor(c);
  const call=c>=0&&c<2?beat(0,.19,.5,.89,local):0;
  const vocal=c>=0&&c<2?beat(.03,.2,.65,.93,local):0;
  const turn1=s(1.14,1.54,t),turn2=s(2.90,3.30,t);
  const tilt=beat(2.93,3.3,3.86,4.24,t),flit=beat(3.35,3.43,3.51,3.62,t);
  const puzzled=beat(3.03,3.28,3.84,4.03,t);
  if(t>1.14){
    yaw=lerp(lerp(a.toward,a.call,turn1),a.watch,turn2);
    p.head.yaw=(a.call-a.toward)*.41*beat(1.15,1.30,1.33,1.54,t)
      -a.call*.36*beat(1.24,1.54,2.90,3.24,t)-a.watch*.9*tilt;
    p.head.pitch=-.49*call+(top?.19:0)*beat(1.32,1.54,2.9,3.15,t)+.06*tilt;
    p.head.y+=5.4*call+3*tilt;
    p.head.z-=3*tilt;
    p.mouth.open=1.14*call;
    p.head.roll=m*(.11*call+.57*tilt+.075*beat(3.19,3.29,3.32,3.49,t));
    p.eyes.open=1-.98*call-.94*beat(2.92,3.00,3.04,3.14,t)-.94*beat(3.78,3.86,3.90,3.99,t);
    p.eyes.lookX=-m*.43*tilt;
    p.earL.pitch=.72*flit;p.earR.splay=.3*tilt;p.earL.splay=.32*call;
    p.tail.curlUp+=.54*call+.5*tilt;
    if(bottom){
      p.legFL.y+=11*beat(1.16,1.25,1.29,1.36,t);
      p.legFR.y+=10*beat(1.32,1.4,1.46,1.54,t)
    }
  }
  const walkYaw=m*PI/2;
  const turn=s(4.19,4.89,t);
  if(t>=4.03){
    yaw=lerp(yaw,walkYaw,turn);
    p.head.yaw+=m*.67*beat(4.03,4.36,4.43,4.91,t);
    p.eyes.lookX+=m*.65*beat(4.03,4.26,4.45,4.76,t);
    p.head.y-=3*beat(4.09,4.31,4.38,4.56,t);p.head.pitch+=.12*beat(4.14,4.31,4.46,4.82,t);
    p.tail.side+=m*.58*beat(4.26,4.51,4.6,4.9,t);
    const lead=m>0?p.legFL:p.legFR,trail=m>0?p.legFR:p.legFL;
    lead.y+=9*beat(4.2,4.34,4.42,4.52,t);trail.y+=10*beat(4.49,4.59,4.65,4.78,t);
    lead.z+=5*beat(4.17,4.39,4.43,4.62,t);
    p.legBR.y+=6*beat(4.26,4.45,4.53,4.66,t);
  }
  p.root.yaw+=yaw;
  return {p,vocal,puzzled,press};
}
function walkAway(u){
  const p=CatClips.clips.walk.pose(u,-PI/2);
  p.root.yaw-=PI/2;
  p.head.pitch+=.21+.045*sin(TAU*u);
  p.head.yaw=.24+.06*sin(TAU*u);
  p.head.y-=5;
  p.tail.lift-=.26;
  p.tail.side+=.16*sin(TAU*u);
  p.eyes.open=.9;
  return p;
}
function settleAway(u){
  const p=CatClips.clips.lieDown.pose(u,0);
  p.root.yaw-=lerp(PI/2,PI/4,s(0,.52,u));
  p.head.pitch+=.25*(1-s(0,.2,u));
  p.head.yaw+=.2*(1-s(0,.24,u));
  p.fx.zzz=0;
  return p;
}
function bubble(g,amount,side,low,english){
  if(amount<.04)return;
  // Expand towards the cat, keeping the outer edge clear of the window.
  const extra=english?8:0;
  g.save();g.translate(side*((low?69:51)-extra),low?-71:english?-90:-82);g.scale(-side*amount,amount);
  g.beginPath();g.moveTo(10+extra,12);g.lineTo(15+(low?extra:0),21);g.lineTo(4+extra,14);
  g.lineTo(-7-extra,14);g.bezierCurveTo(-26-extra,14,-26-extra,-16,-6-extra,-16);
  g.lineTo(6+extra,-16);g.bezierCurveTo(25+extra,-16,25+extra,9,10+extra,12);g.closePath();
  g.fillStyle='#fffdf8';g.fill();g.strokeStyle='#8e6580';g.lineWidth=1.4;g.stroke();
  if(side>0)g.scale(-1,1);
  g.fillStyle='#744257';
  g.font=english?'bold 15px Arial, sans-serif':'bold 17px "Hiragino Sans GB"';
  g.textAlign='center';g.textBaseline='middle';
  if(english)g.fillText('Meow',-.4,-1,44);
  else g.fillText('喵',-.3,-.3);
  g.restore();
}
function wave(p,t){
  const up=beat(.03,.24,.83,.99,t),w=sin(6*PI*t);
  p.root.yaw=-.32;
  p.head.yaw=.3;
  p.head.roll=.21*up*w;
  p.head.x=3*up;
  p.legFR.y=up*(39+4*cos(6*PI*t));
  p.legFR.x-=up*(15+7*w);
  p.legFR.z+=11*up;
  p.legFR.curl=.2*up;
  p.eyes.open=1-up;
  p.eyes.happy=up;
  p.tail.curlSide+=up*w*.39;
  p.fx.hearts=up;p.fx.phase=t;
}
function question(g,amount,side){
  if(amount<.04)return;
  g.save();g.translate(side*44,-68-9*amount);g.rotate(side*.17);
  g.scale(.83*amount,.83*amount);
  const q=new Path2D('M-10 -7 C-10 -20 11 -20 11 -8 C11 0 0 -1 0 8 M0 18 L0 18.35');
  g.lineJoin='round';g.lineCap='round';
  g.lineWidth=10;g.strokeStyle='#fffaf1';g.stroke(q);
  g.lineWidth=5.4;g.strokeStyle='#754dbc';g.stroke(q);g.restore();
}
const sequences={
  barrier:[22,0,1.54],meow:[12,1.54,2.22],puzzled:[20,2.90,4.03],turnAway:[16,4.03,4.89]
};
function sleepMarks(g,u){
  g.save();g.lineJoin='round';g.lineCap='round';
  for(let i=0;i<3;i++){
    const phase=(u*2+i/3)%1;
    const amount=Math.min(1,Math.sin(phase*PI)*1.3);
    g.save();g.globalAlpha=amount;
    g.translate(-29-17*phase,-48-38*phase);
    g.rotate(-.14);g.scale(.74+phase*.52,.74+phase*.52);
    const z=new Path2D('M-5 -6 H5 L-5 6 H5');
    g.strokeStyle='#fffdf4';g.lineWidth=5.2;g.stroke(z);
    g.strokeStyle='#514c5b';g.lineWidth=2.7;g.stroke(z);
    g.restore();
  }
  g.restore();
}
function tapMarks(g,edge,u,amount){
  if(amount<.25)return;
  g.save();g.globalAlpha=amount;
  if(edge==='Top'){
    g.translate(u<.42?32:-32,15);g.rotate(u<.42?-.2:PI+.2);
  }else if(edge==='Bottom'){
    g.translate(-16,-97);g.rotate(-PI/2);
  }else{
    g.translate(-56,-47);g.rotate(-2.18);
  }
  g.lineCap='round';
  for(const angle of [-.73,0,.73]){
    g.save();g.rotate(angle);g.beginPath();g.moveTo(5,0);g.lineTo(5+6*amount,0);
    g.lineWidth=4;g.strokeStyle='#fffcf0';g.stroke();
    g.lineWidth=2.4;g.strokeStyle='#ec8732';g.stroke();g.restore();
  }
  g.restore();
}
const all=['walkAway','settleAway','sleepRight'];
for(const name of Object.keys(sequences)){
  all.push(name,name+'Top',name+'Bottom');
  if(name==='meow'||name==='puzzled')all.push(name+'Right');
}
all.push(...all.filter(key=>key.startsWith('meow')).map(key=>key+'En'));
module.exports=function render(coat,scale,emit,keys=all){
  for(const key of keys){
    const english=key.endsWith('En');
    const base=english?key.slice(0,-2):key;
    const suffix=/(Top|Bottom|Right)$/.exec(base)?.[1]||'';
    const action=base.slice(0,base.length-suffix.length);
    const reverse=suffix==='Right',edge=reverse||!suffix?'Side':suffix;
    const [count,from,to]=sequences[action]||[key==='wave'?24:key==='walkAway'?18:key==='sleepRight'?12:22,0,1];
    for(let i=0;i<count;i++){
      const u=i/(action==='walkAway'||key==='sleepRight'?count:count-1);
      const c=createCanvas(352,256),g=c.getContext('2d');
      g.translate(176,210);g.scale(2*scale,2*scale);
      let p,vocal,puzzled,press;
      if(key==='walkAway')p=walkAway(u);
      else if(key==='settleAway')p=settleAway(u);
      else if(key==='sleepRight'){
        p=CatClips.clips.sleep.pose(u,-PI/4);
        p.root.yaw-=PI/4;p.fx.zzz=0;
      }else if(key==='wave'){
        p=CatClips.clips.sit.pose(.1,-PI/4);wave(p,u);
      }else ({p,vocal,puzzled,press}=visit(edge,lerp(from,to,u)));
      g.save();
      if(reverse)g.scale(-1,1);
      CatRig.draw(g,p,{coat});
      g.restore();
      if(key==='barrierBottom'){
        // Feather only the shadow as it approaches the bottom of the sprite.
        g.save();g.resetTransform();g.globalCompositeOperation='destination-out';
        const fade=g.createLinearGradient(0,238,0,254);
        fade.addColorStop(0,'#0000');fade.addColorStop(1,'#000');
        g.fillStyle=fade;g.fillRect(0,238,352,18);g.restore();
      }
      // Paint typography last to keep it legible from both directions.
      if(action==='barrier')tapMarks(g,edge,u,press);
      if(key==='sleepRight')sleepMarks(g,u);
      if(action==='meow')bubble(g,vocal,reverse||edge==='Bottom'?1:-1,edge==='Bottom',english);
      if(action==='puzzled')question(g,puzzled,reverse||edge==='Top'?1:-1);
      emit(key,i,c);
    }
  }
};
module.exports.keys=all;

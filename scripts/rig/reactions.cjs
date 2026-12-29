// One-shot personality poses, authored against the same skeleton as walk and idle.
'use strict';
const {createCanvas}=require('@napi-rs/canvas');
const {sin,cos,PI}=Math, tau=2*PI;
const clip=x=>Math.max(0,Math.min(x,1));
const smooth=(a,b,t)=>{const u=clip((t-a)/(b-a));return u*u*(3-2*u)};
const beat=(a,b,c,d,t)=>smooth(a,b,t)*(1-smooth(c,d,t));
const arc=(a,b,t)=>{const u=clip((t-a)/(b-a));return 4*u*(1-u)};
function watch(p,t){
  const tilt=beat(.06,.33,.69,.98,t), flick=beat(.08,.17,.22,.36,t);
  p.head.roll=.47*tilt;
  p.head.yaw=.34*tilt;
  p.head.pitch=.16*tilt;
  p.earL.pitch=.68*flick;
  p.earR.splay=.27*tilt;
  p.eyes.lookX=-.66*tilt;
  p.eyes.open=1-beat(.66,.72,.76,.84,t);
  p.tail.curlUp+=.62*tilt;
}
function pounce(p,t){
  const crouch=beat(0,.12,.16,.32,t), fly=arc(.16,.73,t);
  const land=beat(.62,.76,.8,1,t), load=crouch+.84*land;
  const reach=beat(.15,.33,.57,.78,t),stretch=beat(.08,.3,.72,.98,t);
  p.root.yaw=-1.12;
  p.root.y=18*fly;
  p.pelvis.y+=4*fly-7*load;
  p.chest.y+=4*fly-12*load;
  p.head.y-=12*stretch+19*load;
  p.head.z+=8*stretch;
  p.head.yaw=.28;
  p.head.pitch=.27*load+.06*fly;
  for(const k of ['legFL','legFR']){
    p[k].z+=(k==='legFL'?28:23)*reach+10*load;
    p[k].y+=(k==='legFL'?20:16)*fly;
    p[k].curl=.45*fly;
  }
  for(const k of ['legBL','legBR']){p[k].z-=21*fly;p[k].y=5*fly;}
  p.tail.lift+=.4*load-.7*fly;
  p.tail.curlUp+=.6*load;
  p.eyes.open=1-beat(.7,.76,.8,.9,t);
  p.fx.impactL=p.fx.impactR=beat(.69,.75,.79,.92,t);
  p.shadow.scale=1-.35*fly;
}
function glance(p,t){
  const look=beat(.03,.39,.7,1,t);
  p.root.yaw=-.85;
  p.head.yaw=.44-1.14*look;
  p.head.roll=-.12*look;
  p.head.pitch=-.15-.19*look;
  p.eyes.open=.52-.51*beat(.56,.68,.77,.92,t);
  p.eyes.lookX=-.94+.46*look;
  p.earR.pitch=.54*beat(.22,.32,.37,.52,t);
  p.tail.side+=.38*sin(tau*t);
  p.tail.curlSide+=.8*look;
}
function nuzzle(p,t){
  const lean=beat(0,.22,.77,1,t),rub=lean*sin(tau*(t*1.8-.23));
  p.root.yaw=-.96;
  p.chest.z+=5*lean;
  p.head.z+=9*lean;
  p.head.y-=13*lean-7*rub;
  p.head.pitch=.16*lean-.28*rub;
  p.head.roll=.38*rub;
  p.head.yaw=.53*lean;
  p.eyes.open=1-lean;
  p.eyes.happy=lean;
  p.tail.lift+=.39*lean;
  p.tail.curlUp+=.71*lean;
  p.fx.hearts=beat(.13,.28,.7,.95,t);
  p.fx.phase=t;
}
function startle(p,t){
  const air=arc(.08,.56,t), flinch=beat(0,.075,.09,.18,t);
  const land=beat(.44,.59,.68,.97,t), alert=beat(.03,.15,.65,.99,t);
  const curl=beat(.08,.22,.37,.58,t);
  p.root.yaw=-1.04;
  p.root.y=20*air;
  p.pelvis.y+=6*curl-8*land-6*flinch;
  p.chest.y+=6*curl-11*land-7*flinch;
  p.head.y+=2*air-18*land-14*flinch;
  p.head.z-=13*alert;
  p.head.yaw=.59*alert;
  p.head.pitch=-.11*alert+.26*land;
  p.head.roll=.065*alert*sin(tau*t*6);
  p.eyes.open=1-.9*flinch;
  p.eyes.lookX=-.54*alert;
  p.mouth.open=.52*curl;
  for(const k of ['earL','earR']){p[k].splay=.74*alert;p[k].pitch=1.01*alert;}
  for(const k of ['legFL','legFR','legBL','legBR']){
    p[k].y=13*curl;
    p[k].z+=(k[3]==='F'?8:-8)*land+(k[3]==='F'?-5:7)*curl;
    p[k].curl=1.05*curl;
  }
  p.tail.lift+=.47*alert-.42*air;
  p.tail.curlUp-=.57*alert;
  p.tail.side+=.23*sin(6*PI*t)*alert;
  p.shadow.scale=1-.4*air;
}
function alarm(g,t){
  const amount=beat(.08,.17,.48,.69,t);
  if(amount<.05)return;
  g.save();g.translate(-51,-75-12*amount);g.rotate(-.31);
  g.scale(amount,amount);g.lineCap='round';
  for(const [width,color] of [[11,'#fffdf8'],[7,'#ec7440']]){
    g.lineWidth=width;g.strokeStyle=color;
    g.beginPath();g.moveTo(0,-10);g.lineTo(0,0);g.moveTo(0,10);g.lineTo(0,10.1);g.stroke();
  }
  g.restore();
}
module.exports=function renderReactions(coat,scale,emit){
  const poses={watch:[watch,14],pounce:[pounce,16],glance:[glance,14],nuzzle:[nuzzle,20],startle:[startle,18]};
  for(const [name,[make,n]] of Object.entries(poses)){
    for(let i=0;i<n;i++){
      const t=i/(n-1), c=createCanvas(352,256),g=c.getContext('2d');
      g.translate(176,210);g.scale(2*scale,2*scale);
      const p=CatClips.clips[name==='glance'?'sit':'idle'].pose(t/6,-PI/4);
      p.root.yaw=-PI/4;
      make(p,t);
      CatRig.draw(g,p,{coat});
      if(name==='startle')alarm(g,t);
      emit(name,i,c);
    }
  }
};

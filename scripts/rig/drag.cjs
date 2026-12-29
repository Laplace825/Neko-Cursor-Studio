// Offline rig pass. The cat and fish share an origin and frame clock.
// Contact points use the same left-facing convention as the authored clips.
'use strict';
const {PI,cos,sin,min,max}=Math, tau=PI*2;
const sat=x=>max(0,min(1,x)), frac=x=>x-Math.floor(x);
function S(a,b,t){let u=sat((t-a)/(b-a));return u*u*(3-2*u)}
function pulse(a,b,c,d,t){return S(a,b,t)*(1-S(c,d,t))}

module.exports=function bakeDrag(coat,scale,emit,options={}){
  const {createCanvas:make,Path2D}=options.canvas??require('@napi-rs/canvas');
  const {width=352,height=256,floor=210}=options;
  let g;
  const fill=(p,color,stroke,line=1)=>{
    const a=typeof p==='string'?new Path2D(p):p;
    if(color){g.fillStyle=color;g.fill(a)}
    if(stroke){g.lineWidth=line;g.strokeStyle=stroke;g.stroke(a)}
  };
  function oval(x,y,w,h,c,b,l=1,a=0){
    const p=new Path2D();p.ellipse(x,y,w,h,a,0,tau);fill(p,c,b,l);
  }
  function line(x,y,X,Y,c,width){g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.strokeStyle=c;g.lineWidth=width;g.stroke()}
  // The decal lives on the curved muzzle. Sample it after solving the head
  // instead of estimating the bite from a fixed offset to the pointer.
  const rig=CatRig.ANIMALS[CatRig.animal],face=rig.face;
  // Shade the far paws from the rig's depth buffer so the feet stay legible
  // when one steps in front of another.
  const shade=make(310,138),sg=shade.getContext('2d'),paint=rig.paint;
  rig.paint=(brush,b,p,k,args)=>{
    paint?.(brush,b,p,k,args);
    const mask=p.root.yaw<0 ? (1<<2)|(1<<4) : (1<<1)|(1<<3);
    const image=sg.createImageData(310,138),pixels=image.data;
    for(let v=0;v<138;v++)for(let u=0;u<310;u++){
      const x=(u+.5)/3-52,y=(v+.5)/3-28;
      const a=k.depthAt(x,y,0);
      if(a < -1e7 || k.depthAt(x,y,mask)>=a-.03)continue;
      const i=4*(v*310+u);
      pixels[i]=109;pixels[i+1]=79;pixels[i+2]=69;pixels[i+3]=Math.round(71*S(-27,-10,y));
    }
    sg.putImageData(image,0,0);
    brush.drawImage(shade,-52,-28,310/3,46);
  };
  let bite;
  rig.face=(brush,b,p,k,args)=>{
    face?.(brush,b,p,k,args);
    const m=k.decal(b,0,-.15,.8)(0,-4.1);
    bite={x:m.u,y:m.v};
  };
  function shadow(x,y,w,h,amount=1){
    g.save();g.globalAlpha*=amount;
    oval(x,y,w,h,'#4635580b');
    oval(x,y,w*.79,h*.74,'#46355810');
    oval(x,y,w*.48,h*.48,'#46355814');g.restore();
  }
  function fish(tip){
    // A plump fish cushion. The head stays on the floor while its tail turns
    // around the bite. Solve the resting ellipse for the current pitch.
    const L=56,rx=28,ry=15.3;
    let h=16;
    for(let k=0;k<6;k++){
      const s=sat((-tip.y-h)/L);
      h=Math.sqrt(rx*rx*s*s+ry*ry*(1-s*s));
    }
    const a=-Math.asin(sat((-tip.y-h)/L));
    const x=tip.x-L*cos(a),y=-h;
    shadow(x-3,1.5,27,4);
    g.save();g.translate(x,y);g.rotate(a);
    const ink='#286480',sky='#51b9d0',light='#a4e8ee';
    const white='#fffdf6';
    const D='M-28 0C-25 -16 1 -21 22 -9Q27 -6 31 -4L35 -3Q44 -8 47 -12Q51 -16 52 -10L54 -3Q58 -2 56 2Q48 2 44 9Q41 13 39 10L35 4Q28 3 22 8C8 18 -21 19 -28 0Z';
    fill(D,white,white,3.2);
    fill('M-7 -11Q0 -25 11 -20Q16 -19 15 -9 M4 11Q15 22 18 12L15 6','#ffa856',ink,1.3);
    fill(D,sky,ink,1.25);
    fill('M-27 1Q-6 8 24 5Q-11 25 -27 1','#e5fbf9');
    fill('M-21 -7Q-12 -15 0 -14Q15 -13 21 -7Q9 -10 1 -10T-21 -7',light);
    for(let j=0;j<3;j++){
      g.save();g.translate(1+j*6.5,-12+j*1.4);
      fill('M-2 -2Q-3 2 2 6Q3 6 3 4L2 -1', '#3187aa');g.restore();
    }
    fill('M-7 -11Q-1 0 -7 10',null,ink,1.2);
    fill('M-1 0Q8 -3 11 5Q8 8 -1 2','#ffa856',ink,1.2);
    oval(-16,-3,3.5,3.7,'#fff');oval(-17,-3,2.5,2.65,'#223951');oval(-17.9,-3.8,.85,.85,white);
    fill('M-27 .9Q-24 2 -21 0',null,ink,1.3);
    fill('M35 0Q45 -1 51 -6 M37 1L43 4',null,ink,1);
    g.restore();
  }
  function effort(x,y,t,s){
    if(s<.08)return;
    g.save();g.translate(x,y);g.scale(s,s);g.rotate(.42+.11*sin(t*12));
    fill('M0 -6 Q-8 3 -2 5Q7 8 0 -6','#55bae6','#fff',1.2);
    line(-1.6,1,-1.4,2.1,'#e5fbff',1.2);g.restore()
  }
  function scrabble(x,y,a){
    g.save();g.translate(x,y);
    for(let j=0;j<3;j++){
      const q=frac(a+j*.32);
      g.save();g.globalAlpha*=Math.sin(q*PI);
      oval(-16*q,-1-5*Math.sin(q*PI),2.7-1.5*q,1.9-q,'#fffef7');
      g.restore();
    }
    g.restore()
  }
  function drawCat(p){
    shadow(0,1,42,6,.76);
    const bones=CatRig.draw(g,p,{coat,shadow:false});
    return CatRig.project(bones.head);
  }
  function stepLegs(p,phase,stride,height,at,backwards,weight){
    const offsets=[0,.5,.64,.14];
    for(const [j,k] of ['legFL','legFR','legBL','legBR'].entries()){
      const a=frac(phase+offsets[j]),stance=.61;
      const u=sat((a-stance)/(1-stance));
      const travel=a<stance?.5*stance-a:-.5*stance+stance*S(0,1,u);
      const lift=sin(PI*u)**1.32;
      const leg=p[k];
      leg.z=at[j]+weight*stride*travel*(backwards?-1:1);
      leg.y=lift*height*weight;
      leg.curl=lift*(backwards?.12:.37)*weight;
      leg.x*=1+lift*.14;
    }
  }
  function ears(p,n){p.earL.pitch=n;p.earR.pitch=n*.87;p.earL.splay=n*.23;p.earR.splay=n*.19}
  const wag=(p,lift,curl,ph)=>Object.assign(p.tail,{lift,curlUp:curl,phase:ph,wave:.098,side:.13*cos(ph),curlSide:-.25+.16*sin(ph)});

  function push(q){
    const a=tau*q,b=sin(2*a);
    const dest=CatPose.rest();
    dest.root.yaw=1.33;
    Object.assign(dest.pelvis,{z:-20,y:30+2.2*b,roll:.09*sin(a)});
    Object.assign(dest.chest,{z:12,y:21-1.18*b,roll:-.06*sin(a)});
    Object.assign(dest.head,{z:36,y:26.4+1.2*b,yaw:-.37,pitch:.48+.07*b,roll:.04*sin(a)});
    stepLegs(dest,q+.04,32,7.1,[17,14,-26,-25],false,1);
    dest.eyes.open=.01;ears(dest,.57+.09*b);
    wag(dest,.92+.19*sin(a-.43),.63+.13*cos(a),a);

    dest.eyes.lookY=-.42;
    g.scale(-1,1);
    const head=drawCat(dest);
    scrabble(-34,3,q*2);
    return [head.x+13,17];
  }
  function carry(t){
    const load=pulse(0,.43,.575,1,t),q=t,a=tau*q,yaw=-1.30;
    const work=CatPose.rest();work.root.yaw=yaw;
    Object.assign(work.pelvis,{z:-28-5*load,y:24.5+2.25*load+1.2*sin(2*a),roll:.09*cos(a)});
    Object.assign(work.chest,{z:8-8*load,y:28+5*load+1.1*cos(2*a),roll:-.06*cos(a)});
    Object.assign(work.head,{z:21-12.5*load,y:46+13*load+.7*sin(2*a),yaw:.42+.04*load,
      pitch:.08-.34*load,roll:.038*sin(a)});
    work.eyes.open=(1-S(.1,.37,load))*.88;
    work.eyes.lookY=-.49;
    ears(work,.31+.46*load);
    wag(work,.58-.39*load+.06*cos(2*a),.8+.29*load,a);
    const fore=23+6*load,back=-14+8*load;
    stepLegs(work,q+.03,32,6.5,[fore-3,fore+4,back-2,back+4],true,1);

    const head=drawCat(work);
    oval(bite.x,bite.y,3.7,2.9,'#602732','#512b30',.78,.5);
    effort(head.x+24,head.y-4-4*load,t,load);
    if(load>.45)scrabble(16,5,a/PI);
    return [-bite.x,-bite.y];
  }
  function biteFish(){
    // Leave room for the cushion at the most extended pose.
    const size=Math.min(options.fishScale??1,((width/4-3)/scale-31.5)/87);
    g.save();g.scale(size,size);fish({x:bite.x/size,y:bite.y/size});g.restore();
    g.save();g.translate(bite.x,bite.y);
    fill('M-3.3 -2.4Q-.5 -3 1.2 -2.2L-.9 1.35Z','#fff','#653039',.48);
    fill('M-2 1Q1 4.1 3 .6',null,'#864b42',.82);
    g.restore()

  }
  const contacts={};
  function frame(key,i,draw,t){
    const canvas=make(width,height);
    g=canvas.getContext('2d');
    g.translate(width/2,floor);g.scale(2*scale,2*scale);
    g.lineJoin=g.lineCap='round';
    const point=draw(t);
    if(point)(contacts[key]??=[]).push(point.map(v=>Math.round(v*scale*100)/100));
    emit(key,i,canvas);
  }
  try {
    for(let i=0;i<16;i++)frame('push',i,push,i/16);
    for(let i=0;i<24;i++){
      frame('carry',i,carry,i/24);
      frame('biteFish',i,biteFish,i/24);
    }
  } finally {
    rig.face=face;rig.paint=paint;
  }
  return contacts;
};

// A seal bicolour Ragdoll. Model-space markings stay attached as the cat turns.
const {texture,rgb}=require('./coat-texture.cjs');
const rig=globalThis.CatRig;
const dim={skull:[27.5,22,23],eyeAz:.48,eyeEl:.085,eyeR:6.1,eyeW:2.25,
           tailLen:51,tailR0:8.1,tailR1:8.8};
const body={pelvis:[17.4,21],mid:[16.8,20],chest:[17.9,19],neck:[15.8,16.4],
            front:[8.5,7.4],back:[[10,12.4],[8.3,10.3]],paw:6.1,foot:[5.35,7.4,6]};
const snow=rgb(0xfffdf5),cream=rgb(0xfff5e5),latte=rgb(0xe3cbb6),
      mink=rgb(0xc4a599),cocoa=rgb(0x88665f),seal=rgb(0x60474b),espresso=rgb(0x46333e);
function ears(sign,pose,hi,k){
  // Broad, rounded ears with a slight outward tilt and no lynx tips.
  return Array.from({length:15},(_,i)=>{
    const t=i/14,r=2+10.1*Math.sin(t*1.54)**.78,y=33.8-21*t,x=21.7-6.6*t;
    const bend=k.smooth(y,12,32),a=-(pose.pitch||0)*bend,b=-(pose.splay||0)*bend;
    const dy=y-13,dx=x-15,dz=-2.5+3.5*t,h=dy*Math.cos(a)-dz*Math.sin(a);
    return {x:sign*(15+dx*Math.cos(b)-h*Math.sin(b)),y:13+dx*Math.sin(b)+h*Math.cos(b),
            z:-2+dy*Math.sin(a)+dz*Math.cos(a),hw:r,hh:1.85,th:1+r*.66,a,b:sign*b};
  });
}
function skull(){
  return [-1,1].flatMap(s=>[
    [{x:s*18,y:-3,z:1,r:[10,11,12]},{x:s*28,y:-7,z:0,r:[4,6,6]}],
    [{x:s*15,y:-10,z:1,r:[9,10,10]},{x:s*24,y:-16,z:-1,r:[3.8,4,5]}]
  ]);
}
function lumps(b,pose,k){
  const center=k.lerpV(b.chest,b.head,.35);
  const offset=(x,y)=>k.add(k.add(center,b.headAxes.x,x),b.headAxes.y,y);
  return [-1,1].map(s=>[{p:offset(10*s,1),r:11},{p:offset(20*s,-7),r:5.4}]);
}
// A short colour ramp keeps the feathered transitions readable at cursor scale.
function ramp(from,to,n){
  const channel=(shift,t)=>Math.round(((from>>shift)&255)*(1-t)+((to>>shift)&255)*t)<<shift;
  const colors=Array.from({length:n+1},(_,i)=>0xff000000|channel(0,i/n)|channel(8,i/n)|channel(16,i/n));
  return t=>colors[Math.max(0,Math.min(n,Math.round(t*n)))];
}
const saddle=ramp(snow,latte,14),neck=ramp(cream,cocoa,14),plume=ramp(cocoa,espresso,12);
function headColour(x,y,z){
  x=Math.abs(x);
  if(y>20.6 || (y>12 && x>17 && z<9))return y>26?espresso:seal;
  if(z<0){
    const lower=6-.34*x;
    return neck((y-lower+7)/16);
  }
  // White inverted V from the forehead through the nose and whisker pads.
  const blaze=Math.max(0,(13.2-y)*.45+.036*Math.max(0,7-y)**2);
  if((x<blaze&&y<13.2) || y< -10.8+.08*x)return snow;
  if(x>21&&y< -2.5)return cream;
  if(x>23&&y<4)return latte;
  if(y< -7+.09*x)return mink;
  if(y>14&&x<16)return cocoa;
  if((x-12)**2+1.3*(y-3)**2<104)return seal;
  return y>6||z<11?cocoa:seal;
}
function bodyColour(x,y,t){
  // Fawn saddle, with a continuous transition to cream on the shoulders.
  const shoulder=Math.max(0,t-11);
  return saddle((y+5-.028*shoulder*shoulder-.008*x*x)/23);
}
function tailColour(t,edge){
  return plume(.04+.8*t+.12*t*t-.12*edge);
}
function paint(g,b,pose,k,{hi}){
  texture(g,b,k,hi,{dim,headColour,bodyColour,tailColour});
  g.strokeStyle='#876b68';g.lineWidth=1.9;g.stroke();
  const front=k.project(k.nrm(b.headAxes.z)).depth;
  if(front<.16)return;
  g.globalAlpha*=k.smooth(front,.16,.72);
  for(const [ear,s] of [[b.earL,1],[b.earR,-1]]){
    const point=(t,x)=>k.project(k.add(k.add(k.lerpV(ear.base,ear.tip,t),b.headAxes.x,s*x),b.headAxes.z,9-9*t));
    const p=point(.54,0);
    if(k.depthAt(p.x,p.y,(1<<k.EARL)|(1<<k.EARR))>p.depth+1)continue;
    const a=point(.84,0),l=point(.29,-5.5),r=point(.27,6.5),u=point(.62,-3.9),v=point(.6,5.5);
    g.beginPath();g.moveTo(a.x,a.y);g.quadraticCurveTo(u.x,u.y,l.x,l.y);
    g.lineTo(r.x,r.y);g.quadraticCurveTo(v.x,v.y,a.x,a.y);
    g.fillStyle='#efa6a3';g.fill();
    g.beginPath();
    for(const t of [[.24,-6],[.47,-4.9],[.33,-1],[.52,1],[.35,3],[.44,5],[.22,7]]){
      const p=point(...t);g.lineTo(p.x,p.y);
    }
    g.fillStyle='#f1d0bf';g.fill();
  }
}
function face(g,b,pose,k){
  const nose=k.decal(b,0,-.18,.75);
  const path=(decal,coords)=>{
    const pts=coords.map(pair=>decal(...pair));
    if(pts.some(p=>!p.ok))return false;
    g.beginPath();for(const p of pts)g.lineTo(p.u,p.v);
    return true;
  };
  if(path(nose,[[-2.6,.75],[-1.65,1.5],[1.65,1.5],[2.6,.75],[0,-1.9]])){
    g.closePath();g.fillStyle='#e99092';g.fill();g.strokeStyle='#925765';g.lineWidth=.64;g.stroke();
  }
  for(const s of [-1,1]){
    if(pose.mouth.open<.06){
      const a=nose(0,-1.7),b=nose(0,-3.1),c=nose(s*2.4,-5.45),d=nose(s*4.4,-3.1);
      if(a.ok&&b.ok&&d.ok){
        g.beginPath();g.moveTo(a.u,a.v);g.lineTo(b.u,b.v);g.quadraticCurveTo(c.u,c.v,d.u,d.v);
        g.strokeStyle='#744e55';g.lineWidth=1.05;g.stroke();
      }
    }
    const cheek=k.decal(b,s*.53,-.31);
    for(const dy of [-1.6,1.25]){
      if(path(cheek,[[s*2,dy*.25],[s*7,dy],[s*13,dy*1.8]])){
        g.lineWidth=.8;g.strokeStyle='#e5c8b8';g.stroke();
      }
    }
    if(pose.eyes.open<.72||pose.eyes.dizzy||pose.eyes.happy)continue;
    const eye=k.decal(b,s*dim.eyeAz+pose.eyes.lookX*.09,dim.eyeEl+pose.eyes.lookY*.09);
    const center=eye(0,0);
    if(!center.ok||center.f<.22)continue;
    for(const [x,y,r,colour] of [[-1.7,2.3,1.62,'#fffefa'],[2,-2.35,.78,'#90e6ff']]){
      const p=eye(x,y);
      if(!p.ok)continue;
      g.beginPath();g.ellipse(p.u,p.v,r*Math.min(1,p.f+.23),r,0,0,Math.PI*2);
      g.fillStyle=colour;g.fill();
    }
  }
}

// Project the layered ruff, plume and toes after the base coat. Occlusion is
// tested at the roots so that a paw or lock on the far side stays hidden.
function ruff(g,b,pose,k){
  const project=k.project,head=project(b.head),headMask=(1<<k.SKULL)|(1<<k.EARL)|(1<<k.EARR);
  const visible=(p,mask,depth=1)=>k.depthAt(p.x,p.y,mask)<p.depth+depth;
  const front=project(k.nrm(b.headAxes.z)).depth;
  const hp=(x,y,z)=>project(k.hp(b,x,y,z));
  // A quadratic outline gives each lock a rounded root and tapered end.
  function lock(start,arcs,colour,edge){
    g.beginPath();g.moveTo(start.x,start.y);
    for(const [a,e] of arcs)g.quadraticCurveTo(a.x,a.y,e.x,e.y);
    g.closePath();g.lineJoin='round';
    if(edge){
      g.save();g.globalCompositeOperation='destination-over';g.strokeStyle='#f6f6f3';g.lineWidth=5.8;g.stroke();g.restore();
    }
    g.fillStyle=colour;g.fill();
  }
  const chestY=project(b.chest).y-head.y;
  if(front>.14&&chestY>5&&visible(hp(0,-13,15),headMask,7)){
    const len=k.clamp(chestY/21,.35,1);
    g.save();g.globalAlpha*=k.smooth(front,.14,.76)*k.smooth(chestY,5,13);
    for(const s of [1,-1]){
      const p=(x,y)=>hp((x||-.7)*s,-10-y*len,13-y*.33*len);
      lock(p(0,2),[[p(18,-2),p(23,13)],[p(21,11),p(17,12)],[p(20,16),p(18,21)],
        [p(14,19),p(11,18)],[p(9,25),p(0,29)]],'#ead5c4');
      lock(p(0,0),[[p(14,-5),p(22,10)],[p(17,7),p(15,8)],[p(17,12),p(16,17)],
        [p(11,13),p(9,14)],[p(7,21),p(0,25)]],'#fffdf5');
    }
    g.restore();
  }
  for(const s of [-1,1]){
    const near=project(b.headAxes.x).depth*s;
    if(front<-.26||near<-.36||!visible(hp(22*s,-6,7),headMask,2))continue;
    const z=-3-11*k.smooth(near,.08,.76);
    const p=(x,y,z)=>hp(s*x,y,z);
    lock(p(18,-2,12),[[p(29,-3,9),p(35,-11,z)],[p(31,-10,z*.3),p(29,-11,2)],
      [p(31,-13,1),p(30,-18,z)],[p(26,-16,0),p(24,-16,1)],[p(23,-21,1),p(17,-23,2)],
      [p(17,-19,4),p(12,-11,15)]],'#ead5c4',true);
    lock(p(16,-4,13),[[p(26,-3,8),p(33,-10,z)],[p(28,-8,2),p(26,-9,4)],
      [p(29,-12,2),p(28,-16,z)],[p(23,-13,2),p(21,-14,5)],
      [p(20,-19,4),p(16,-21,4)],[p(17,-17,7),p(9,-11,15)]],'#fffaf0');
  }
  const trail=b.tail.map(project);
  for(const i of [4,7,10]){
    const p=trail[i],a=trail[i-2],c=trail[i+2],dx=c.x-a.x,dy=c.y-a.y,l=Math.hypot(dx,dy);
    if(l<9||!visible(p,1<<k.TAIL,3))continue;
    for(const s of [-1,1]){
      const t=(x,y)=>({x:p.x+(dx*x-s*dy*y)/l,y:p.y+(dy*x+s*dx*y)/l,depth:p.depth});
      if(!visible(t(0,7),1<<k.TAIL,2))continue;
      lock(t(-8,4),[[t(-5,10.6),t(6.7,10.9)],[t(4,9.9),t(3,8.5)],[t(8,9),t(10,7)],
        [t(4,5),t(-8,4)]],i===10?'#523e45':i===7?'#684e51':'#7e5f5b',true);
    }
  }
  if(pose.sprawl>.5){
    g.save();g.globalAlpha*=k.smooth(pose.sprawl,.5,1);
    for(const leg of [b.legFL,b.legFR]){
      const p=project(leg.foot);
      if(!visible(p,0,8))continue;
      g.lineWidth=.88;g.strokeStyle='#c7a694';g.lineCap='round';
      for(const x of [-1.5,1.5]){
        g.beginPath();g.moveTo(p.x+x-1.7,p.y+1.8);
        g.quadraticCurveTo(p.x+x-1.5,p.y+3,p.x+x-.5,p.y+3.9);g.stroke();
      }
    }
    g.restore();
  }
}

// As the head settles, the front paws slide forward and the hips spread out.
// The same smooth weight unwinds during wake, so the limbs never teleport.
function pose(p,k){
  const rest=(1-k.smooth(p.head.y,15,37))*(1-k.smooth(p.chest.y,14,23))*
             (1-k.smooth(Math.abs(p.root.roll),.05,.38));
  if(rest<=0)return p;
  const q={...p,sprawl:rest};
  function move(part,values){
    q[part]={...p[part]};
    for(const [key,value] of Object.entries(values))q[part][key]=k.mix(p[part][key],value,rest);
  }
  move('head',{x:0,z:25,yaw:.54,pitch:.075,roll:.105});
  move('pelvis',{x:0,z:-19});move('chest',{x:0,z:8});
  move('root',{squash:p.root.squash*.86});
  for(const s of [-1,1]){
    move(s===1?'legFL':'legFR',{x:17*s,z:37,curl:.08});
    move(s===1?'legBL':'legBR',{x:20*s,z:-26,curl:0});
  }
  move('tail',{side:.33,lift:-.24,curlSide:p.tail.curlSide-.28});
  return q;
}
rig.addAnimal('ragdoll',{dim,body,skull,lumps,ears,pose,paint,faceUnder:ruff,face,head:.86,coats:{
  ragdoll:{...rig.COATS.orange,label:'Seal bicolour Ragdoll',fur:'#fff5e5',stripe:null,
           rim:'#947872',eye:'#63c9ff',pupil:'#152445',lid:'#322231'}
}});

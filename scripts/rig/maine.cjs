// Silver tabby Maine Coon. All geometry and pigmentation follow the solved rig.
// This module is used at build time only, including for the portable PNG sequences.
const {texture,rgb}=require('./coat-texture.cjs');
const rig=globalThis.CatRig;
const dim={skull:[26.3,21,22.4],tailLen:56,tailR0:9.4,tailR1:7.4,eyeAz:.48,eyeEl:.11,eyeR:5.55,eyeW:1.85};
const body={pelvis:[17.2,20.8],mid:[16.2,20.2],chest:[17.5,18.4],neck:[15.4,16.1],
            front:[8.3,7.3],back:[[9.2,12.2],[8.1,10.2]],paw:5.7,foot:[5,7.8,5.7]};

// Tapered, slightly swept-back lynx tips. Each ear follows its own pitch and splay.
function ears(sign,pose,hi,k){
  const sections=[[48,.42,22],[44,1.05,20.8],[40,1.48,19.6],[38,2.7,19.1],
    [36,4.2,18.7],[34,5.6,18.1],[32,6.8,17.6],[30,7.9,17.3],[28,8.8,16.9],
    [26,9.8,16.4],[24,10.6,15.9],[22,11.3,15.4],[20,11.9,14.9],
    [18,12.4,14.4],[16,12.6,14],[14,12.7,13.6],[12,12.5,13.4]];
  return sections.map(([y,width,x])=>{
    const bend=k.smooth(y,12,34),a=-(pose.pitch||0)*bend,b=-(pose.splay||0)*bend;
    const dx=x-14,dy=y-13,dz=(18-y)*.115;
    const rise=dy*Math.cos(a)-dz*Math.sin(a);
    return {x:sign*(14+dx*Math.cos(b)-rise*Math.sin(b)),y:13+dx*Math.sin(b)+rise*Math.cos(b),
      z:-2+dy*Math.sin(a)+dz*Math.cos(a),hw:width,hh:y>=40?1.25:1.65,th:.4+width*.68,a,b:sign*b};
  });
}

// Three locks on each cheek follow the head, while the lower ruff follows the chest.
function skull(){
  const locks=[];
  for(const s of [-1,1]){
    for(const [x,y,z,u,v,w] of [[19,0,0,34,-5,0],[17,-6,1,32,-14,1],[12,-11,3,24,-23,1]]){
      locks.push([{x:s*x,y,z,r:[8.5,8.7,10]},{x:s*u,y:v,z:w,r:[.8,.65,1]}]);
    }
  }
  return locks;
}
function lumps(b,pose,k){
  const axes=b.headAxes;
  const center=k.lerpV(b.chest,b.head,.42);
  const at=(x,y,z)=>k.add(k.add(k.add(center,axes.x,x),axes.y,y),axes.z,z);
  return [-1,1].map(s=>[{p:at(12*s,1,1),r:10},{p:at(27*s,-13,0),r:1.25}]);
}

const ink=rgb(0x303442),charcoal=rgb(0x444c60),steel=rgb(0x697588),silver=rgb(0x96a1af),
      pale=rgb(0xc9d1d7),cream=rgb(0xfff9eb),white=rgb(0xfffdf4),shadow=rgb(0xe5e6e3);
function headColour(x,y,z){
  x=Math.abs(x);
  if(y>19.5||y>14&&x>17&&z<8)return y>37?ink:charcoal;
  if(y< -14&&x<18)return z<0?shadow:white;
  if(z<0){
    const d=x+.33*y;
    if(y< -7&&x>13)return y< -12?pale:silver;
    if((Math.abs(d-4)<2.1||Math.abs(d-14)<2.15)&&y> -7)return charcoal;
    return steel;
  }
  // The nose bridge and squared whisker pads, with a white lower jaw.
  if(y< -3.5&&x<12.6-.035*(y+9)**2&&z>9)return y< -11.5?white:cream;
  if(x<3.4-Math.max(-3,y)*.3&&y<8&&z>12)return pale;
  if(y < -6.6-.30*(x-16)+2*Math.sin(.64*x)){
    if(x<19)return white;
    return y< -12?shadow:pale;
  }
  if(x>15&&y<7){
    if(Math.abs(y-.24*(x-17)-.4)<1.9&&x<26)return charcoal;
    if(Math.abs(y+.08*(x-17)+4.7)<1.72&&x<25)return steel;
    return silver;
  }
  if(y>5.3){
    // Narrow M-shaped forehead stripes and a silver brow above each eye.
    if(x<2.4-.1*(14-y)&&y>9.5)return ink;
    if(Math.abs(x-(5.1+.28*(y-5)))<1.5+.05*(y-5))return charcoal;
    if(x>9&&Math.abs(x-(12+.52*(y-10)))<1.65&&y>10)return charcoal;
    if(y<10.5-.07*(x-12)**2)return pale;
  }
  return y< -1?silver:steel;
}
function bodyColour(x,y,t){
  x=Math.abs(x);
  // Snowy socks and a layered white bib tapering down to the front paws.
  if(y< -16.5)return white;
  if(t>25&&y<4&&x<18){
    if(t>30||x<8+2*Math.cos(x*.9)+.15*y)return cream;
    return pale;
  }
  if(y< -8)return y< -12?pale:silver;
  const p=t+.31*Math.max(0,12-y)+2.1*Math.cos(.17*y);
  if(y> -6.8&&Math.abs(p-10*Math.round(p/10))<2.5+.09*y)return y>2?charcoal:steel;
  return y>8?steel:silver;
}

function tailColour(ring,edge){
  const t=ring+.065*edge;
  if(t>.91)return ink;
  return (t*4.5)%1<.46?charcoal:edge>.45?steel:silver;
}
function paint(g,b,pose,k,{hi}){
  texture(g,b,k,hi,{dim,headColour,bodyColour,tailColour});
  g.strokeStyle='#33394d';g.lineWidth=1.7;g.stroke();

  const front=k.project(k.nrm(b.headAxes.z)).depth;
  if(front<.19)return;
  g.globalAlpha*=k.smooth(front,.19,.74);
  for(const [ear,s] of [[b.earL,1],[b.earR,-1]]){
    const point=(t,x,z)=>k.project(k.add(k.add(k.lerpV(ear.base,ear.tip,t),b.headAxes.x,s*x),b.headAxes.z,z));
    const center=point(.3,0,7);
    if(k.depthAt(center.x,center.y,(1<<k.EARL)|(1<<k.EARR))>center.depth+1)continue;
    const shape=(color,coords)=>{
      g.fillStyle=color;g.beginPath();
      for(const [t,offset] of coords){const p=point(t,offset,9-9*t);g.lineTo(p.x,p.y);}
      g.closePath();g.fill();
    };
    shape('#db9894',[[.72,0],[.38,-5.2],[.15,-7],[.16,6.2],[.38,4.9]]);
    shape('#d4d8da',[[.19,-7],[.5,-3.9],[.31,-2.6],[.43,.2],[.27,1.3],[.4,4.7],[.18,6.7]]);
  }
}
// Long guard hairs extend past the rig's smoothed silhouette. Project their
// bases with the underlying joint, and hide locks on the far side of the body.
function fringe(g,b,pose,k){
  const project=k.project;
  const visible=(p,mask=0,extra=0)=>k.depthAt(p.x,p.y,mask)<p.depth+extra;
  function tuft(points,colour,stroke){
    g.beginPath();
    for(const [index,p] of points.entries()){
      if(!index)g.moveTo(p.x,p.y);
      else if(p.bend){
        const a=points[index-1];
        g.quadraticCurveTo((a.x+p.x)/2+p.bend*(a.y-p.y),(a.y+p.y)/2+p.bend*(p.x-a.x),p.x,p.y);
      }else g.lineTo(p.x,p.y);
    }
    g.closePath();g.lineJoin='round';
    g.save();
    g.globalCompositeOperation='destination-over';
    g.strokeStyle='#f6f6f3';g.lineWidth=5.6;g.stroke();
    g.restore();
    if(stroke){g.lineWidth=1.25;g.strokeStyle=stroke;g.stroke();}
    g.fillStyle=colour;g.fill();
  }
  const up=project(k.nrm(b.headAxes.y)),front=project(k.nrm(b.headAxes.z));
  const h=project(b.head),view=k.smooth(front.depth,-.1,.76);
  const hp=(x,y,z)=>project(k.hp(b,x,y,z));
  const headMask=(1<<k.SKULL)|(1<<k.EARL)|(1<<k.EARR);
  for(const [ear,sign] of [[b.earL,1],[b.earR,-1]]){
    const point=(t,x)=>{
      const origin=k.lerpV(ear.base,ear.tip,t);
      return project(k.add(origin,b.headAxes.x,sign*x));
    };
    if(visible(point(.98,0),1<<(sign===1?k.EARL:k.EARR),1)){
      tuft([[.74,-2],[.9,-1.4],[1.105,.7],[.9,1.15],[.974,3.7],[.76,2.6]].map(([t,x])=>point(t,x)),'#303442');
    }
    // Sweep both cheek fans back along the skull. Rotation comes from the
    // same local frame as the eyes, even during the roll and sleep clips.
    const fan=arr=>arr.map(([x,y,z,bend])=>({...hp(sign*x,y,z),bend:bend*sign}));
    const near=project(b.headAxes.x).depth*sign;
    if(visible(hp(23*sign,-6,6),headMask,1)&&near>-.38){
      // Fan the tips behind the jaw in profile, rather than flattening them
      // against the side of the face.
      const sweep=k.smooth(near,.12,.8);
      const z=-3-13*sweep;
      tuft(fan([[17,6,10],[27,4,2,.18],[36,-3,z,.19],[29,-4,z*.35,.13],
        [36,-13,z,.13],[28,-11,z*.48,.12],[30,-21,z*.65,.15],[18,-16,3,.2],
        [15,-7,14]]),'#8996a5');
      tuft(fan([[17,3,14],[27,3,5,.16],[34,-2,z,.17],[25,0,9,.14],[17,0,13]]),'#444c60');
      tuft(fan([[16,-3,15],[26,-4,8,.14],[32,-10,z*.62,.18],[23,-7,9,.18],[15,-6,15]]),'#5a687c');
      tuft(fan([[12,-6,16],[24,-9,8,.17],[26,-14,z*.34,.09],[23,-12,4],
        [27,-20,z*.5,.15],[13,-16,10,.12],[9,-10,15]]),'#c9d1d7');
    }
  }
  if(view>.3&&up.y<-.35&&visible(hp(0,-15,13),headMask,5)){
    const sep=k.project(b.chest).y-h.y;
    const length=k.clamp((sep+9)/26,.26,1);
    g.save();
    g.globalAlpha*=k.smooth(view,.28,.77)*k.smooth(sep,1,11);
    function bib(coords,colour){
      tuft(coords.map(([x,y])=>({...hp(x,-9-y*length,14-.26*y*length),bend:y>6?.11:0})),colour);
    }
    bib([[-16,0],[-21,10],[-17,9],[-23,20],[-15,17],[-15,24],[-8,21],[0,29],
      [8,21],[15,24],[15,17],[23,20],[17,9],[21,10],[16,0]],'#bcc5ce');
    bib([[-12,0],[-19,8],[-13,8],[-17,16],[-8,13],[-8,19],[0,26],
      [8,19],[8,13],[17,16],[13,8],[19,8],[12,0]],'#fff9eb');
    g.restore();
  }
  // Brushy edges of the tail follow its projected tangent. Only the visible
  // stretches have barbs, so they never paint over the head or a nearer paw.
  const trail=b.tail.map(project);
  for(const i of [4,7,10]){
    const a=trail[i-2],p=trail[i],c=trail[i+2];
    const dx=c.x-a.x,dy=c.y-a.y,len=Math.hypot(dx,dy);
    if(len<9||!visible(p,1<<k.TAIL,3))continue;
    const r=k.mix(dim.tailR0,dim.tailR1,(i/12)**.9);
    for(const sign of [-1,1]){
      const point=(x,y)=>({x:p.x+(x*dx-y*sign*dy)/len,y:p.y+(x*dy+y*sign*dx)/len,depth:p.depth});
      if(!visible(point(1,r-1),1<<k.TAIL,1))continue;
      tuft([point(-7,r-2),{...point(6,r+2.7),bend:-.18*sign},point(3,r-.5),point(9,r+.35),
        point(2,r-2),point(-4,r-3)],i===10?'#444c60':'#697588');
    }
  }
}

function face(g,b,pose,k){
  const patch=k.decal(b,0,-.16,.85);
  const dots=[[-2.8,1.5],[2.8,1.5],[0,-1.9]].map(([x,y])=>patch(x,y));
  if(dots.every(p=>p.ok)){
    g.beginPath();
    dots.forEach(p=>g.lineTo(p.u,p.v));
    g.closePath();g.fillStyle='#b65f69';g.fill();
    g.strokeStyle='#563f49';g.lineJoin='round';g.lineWidth=.58;g.stroke();
    if(pose.mouth.open<.08){
      for(const s of [-1,1]){
        const pts=[[0,-1.4],[0,-3.2],[s*2.3,-4.8],[s*4.4,-3.1]].map(([x,y])=>patch(x,y));
        if(pts.every(p=>p.ok)){
          g.beginPath();g.moveTo(pts[0].u,pts[0].v);g.lineTo(pts[1].u,pts[1].v);
          g.quadraticCurveTo(pts[2].u,pts[2].v,pts[3].u,pts[3].v);g.lineWidth=.92;g.stroke();
        }
      }
    }
  }
  for(const s of [-1,1]){
    const cheek=k.decal(b,s*.53,-.3,.7);
    for(const slope of [-.17,.13]){
      const a=cheek(-s*1.5,0),c=cheek(5*s,3*slope),e=cheek(13*s,16*slope);
      if(a.ok&&c.ok&&e.ok){
        g.strokeStyle='#fffdf2';g.lineWidth=.88;g.beginPath();
        g.moveTo(a.u,a.v);g.quadraticCurveTo(c.u,c.v-1,e.u,e.v);g.stroke();
      }
    }
    if(pose.eyes.open<.72||pose.eyes.dizzy||pose.eyes.happy)continue;
    const eye=k.decal(b,s*dim.eyeAz,dim.eyeEl);
    const glint=eye(-1.7,1.95);
    if(glint.ok&&glint.f>.24){
      g.fillStyle='#ffffed';g.beginPath();g.arc(glint.u,glint.v,1.27,0,k.TAU);g.fill();
    }
  }
}
rig.addAnimal('maine',{dim,body,ears,skull,lumps,paint,faceUnder:fringe,face,head:.84,
  coats:{maine:{...rig.COATS.orange,label:'Silver Maine Coon',fur:'#8491a3',stripe:null,
      rim:'#343e51',eye:'#d1dc76',pupil:'#141c24',lid:'#141b2a'}}});

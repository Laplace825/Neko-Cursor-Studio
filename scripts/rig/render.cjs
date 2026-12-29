// Optional authoring tool. The bundled PNGs have no Node dependency.
'use strict';
const {createCanvas} = require('@napi-rs/canvas');
const fs = require('node:fs');
const path = require('node:path');
require('./cat.js');
for (const moduleName of ['calico','maine','ragdoll']) require('./'+moduleName+'.cjs');

const [coat, output] = process.argv.slice(2);
if (!output || !['black','orange','calico','maine','ragdoll','dog','pug','dachshund','hamster','rabbit'].includes(coat)) {
  throw Error('node render.cjs COAT NEW_FOLDER');
}
if (fs.existsSync(output)) throw Error('Choose a new output folder');
CatRig.coat = coat;
CatClips.animal = CatRig.animal;
const counts = {idle:8, walk:16, run:16, stretch:12, pawLeft:10, pawRight:10, pawBoth:12,
                sit:8, lieDown:16, sleep:12, wake:10, roll:14, spinFall:32, joy:28};
const frames = [];
const tile = createCanvas(600,600), g = tile.getContext('2d');
const w=352, h=256, floor=210;
let scale=.9;
for (const [action,count] of Object.entries(counts)) {
  const yaw = ['walk','run','stretch'].includes(action)?-Math.PI/2:-Math.PI/4;
  const clip = CatClips.clips[action==='joy'?'purr360':action];
  for(let i=0;i<count;i++){
    const t = i/(clip.loop?count:count-1);
    const pose = action==='stretch'?CatClips.stretchAt(t,24):clip.pose(t,yaw);
    pose.root.yaw+=yaw;
    if(action==='sleep')pose.fx.phase=t;
    g.clearRect(0,0,600,600);
    g.save();g.translate(300,300);g.scale(2,2);
    CatRig.draw(g,pose,{coat});
    g.restore();
    const data=tile.data();
    let l=600,r=0,top=600,b=0;
    for(let j=3;j<data.length;j+=4)if(data[j]){
      const x=(j>>2)%600,y=Math.floor((j>>2)/600);
      l=Math.min(l,x);r=Math.max(r,x+1);top=Math.min(top,y);b=Math.max(b,y+1);
    }
    if(!l||!top||r>=600||b>=600||r<=l)throw Error('Bad pose: '+action+' '+i);
    scale=Math.min(scale,(w/2-5)/Math.max(300-l,r-300),(floor-5)/Math.max(1,300-top),
                   (h-floor-5)/Math.max(1,b-300));
    const canvas=createCanvas(r-l,b-top);
    canvas.getContext('2d').drawImage(tile,l,top,r-l,b-top,0,0,r-l,b-top);
    frames.push({canvas,action,i,x:l-300,y:top-300});
  }
}
fs.mkdirSync(output);
const out=createCanvas(w,h),ctx=out.getContext('2d');
ctx.imageSmoothingQuality='high';
for(const {canvas,action,i,x,y} of frames){
  const dir=path.join(output,action);
  if(!i)fs.mkdirSync(dir);
  ctx.clearRect(0,0,w,h);
  ctx.drawImage(canvas,w/2+x*scale,floor+y*scale,canvas.width*scale,canvas.height*scale);
  fs.writeFileSync(path.join(dir,String(i+1).padStart(3,'0')+'.png'),out.toBuffer('image/png'));
}
let extra=0;
if(['black','orange','calico','maine','ragdoll'].includes(coat)){
  function writeFrame(key,i,canvas){
    const dir=path.join(output,key);
    if(!i)fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir,String(i+1).padStart(3,'0')+'.png'),canvas.toBuffer('image/png'));
    extra++;
  }
  require('./reactions.cjs')(coat,scale,writeFrame);
  require('./visits.cjs')(coat,scale,writeFrame);
  const contacts=require('./drag.cjs')(coat,scale,writeFrame);
  fs.writeFileSync(path.join(output,'contacts.json'),JSON.stringify(contacts)+'\n');
}
fs.writeFileSync(path.join(output,'settings.json'),JSON.stringify({
  facing:'left', drag:CatClips.own[coat]?'follow':'yarn', anchor:floor/h, height:h/2
},null,2)+'\n');
console.log(coat,frames.length+extra,scale);

// Map head, spine and tail coordinates to the visible surface of a solved pose.
// The rig supplies the vector clip. The pixel texture is only used during baking.
const {createCanvas,ImageData}=require('@napi-rs/canvas');
const tile=createCanvas(1,1);
function basis(origin,vec,k){
  const f=1/k.dot(vec,vec),a=f*vec.x,b=f*vec.y,c=f*vec.z;
  return (x,y,z)=>(x-origin.x)*a+(y-origin.y)*b+(z-origin.z)*c;
}
function rgb(c){return 0xff000000|((c&255)<<16)|(c&0xff00)|(c>>>16);}
function pigment(b,k,{dim,headColour,bodyColour,tailColour}){
  const head=Object.values(b.headAxes).map(v=>basis(b.head,v,k));
  const back=k.back(b),spine=k.sub(b.chest,b.pelvis);
  const across=basis(b.pelvis,k.nrm(k.cross(back,spine)),k);
  const high=basis(b.pelvis,back,k),along=basis(b.pelvis,spine,k);
  const tail=b.tail.map(k.project),n=tail.length-1;
  const links=tail.slice(1).map((end,i)=>{
    const a=tail[i],dx=end.x-a.x,dy=end.y-a.y;
    return {a,dx,dy,dz:end.depth-a.depth,l2:dx*dx+dy*dy,x0:Math.min(a.x,end.x)-10,
      x1:Math.max(a.x,end.x)+10,y0:Math.min(a.y,end.y)-10,y1:Math.max(a.y,end.y)+10};
  });
  return (u,v)=>{
    let d=k.depthAt(u,v,1<<k.TAIL),ring=-1,edge=0;
    for(let i=0;i<n;i++){
      const p=links[i];
      if(u<p.x0||u>p.x1||v<p.y0||v>p.y1)continue;
      const x=u-p.a.x,y=v-p.a.y, f=p.l2<1e-4?+(p.dz>0):k.clamp((p.dx*x+p.dy*y)/p.l2,0,1);
      const r=k.mix(dim.tailR0,dim.tailR1,((i+f)/n)**.9)+.4;
      const r2=r*r-(x-p.dx*f)**2-(y-p.dy*f)**2;
      if(r2<=0)continue;
      const rise=Math.sqrt(r2),z=p.a.depth+p.dz*f+rise;
      if(z>d){d=z;ring=(i+f)/n;edge=1-rise/r;}
    }
    if(ring>=0)return tailColour(ring,edge);
    if(d< -1e8)return 0;
    const y=d*k.SE-v*k.CE,z=d*k.CE+v*k.SE;
    if(k.depthAt(u,v,(1<<k.SKULL)-1)===d)return headColour(head[0](u,y,z),head[1](u,y,z),head[2](u,y,z));
    return bodyColour(across(u,y,z),high(u,y,z),along(u,y,z)*30);
  };
}

function texture(g,b,k,hi,palette){
  const colour=pigment(b,k,palette),density=hi?3:2;
  const points=[b.head,b.chest,b.pelvis,b.earL.tip,b.earR.tip,...b.tail,
    ...[b.legFL,b.legFR,b.legBL,b.legBR].flatMap(leg=>[leg.knee,leg.paw,leg.toe])].map(k.project);
  const left=Math.floor(Math.min(...points.map(p=>p.x)))-30,top=Math.floor(Math.min(...points.map(p=>p.y)))-30;
  const w=(Math.ceil(Math.max(...points.map(p=>p.x)))+30-left)*density;
  const h=(Math.ceil(Math.max(...points.map(p=>p.y)))+30-top)*density;
  const pixels=new Uint32Array(w*h);
  for(let y=0;y<h;y++){
    const v=top+(y+.5)/density;
    for(let x=0;x<w;x++)pixels[y*w+x]=colour(left+(x+.5)/density,v);
  }
  // Fill seams where the vector rig blends otherwise separate volumes.
  const distance=new Uint8Array(w*h);
  for(let i=0;i<pixels.length;i++){
    if(pixels[i])continue;
    const a=distance[i-1]??255,b=distance[i-w]??255;
    if(Math.min(a,b)>6*density){distance[i]=255;continue;}
    distance[i]=Math.min(a,b)+1;
    pixels[i]=a<b?pixels[i-1]:pixels[i-w];
  }
  for(let i=pixels.length-1;i>=0;i--){
    if(distance[i]<=1)continue;
    const a=distance[i+1]??255,b=distance[i+w]??255;
    if(Math.min(a,b)+1>=distance[i])continue;
    distance[i]=Math.min(a,b)+1;
    pixels[i]=a<b?pixels[i+1]:pixels[i+w];
  }
  tile.width=w;tile.height=h;
  tile.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer),w,h),0,0);
  g.imageSmoothingQuality='high';
  g.drawImage(tile,left,top,w/density,h/density);
}
module.exports={texture,rgb};

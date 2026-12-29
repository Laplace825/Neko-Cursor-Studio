// Paint the wallpaper only when the desktop changes size.
function landscape(canvas, w, h) {
  const dpr = Math.min(devicePixelRatio, 2), u = Math.min(w/1150, h/730);
  canvas.width = w*dpr;
  canvas.height = h*dpr;
  const g = canvas.getContext('2d', {alpha:false});
  g.scale(dpr,dpr);
  let seed = 9702;
  const rand = () => (seed = Math.imul(seed,1664525)+1013904223 >>> 0)/4294967296;
  function stops(fill,colors) {
    colors.forEach((v,i)=>fill.addColorStop(i/(colors.length-1),v));
    return fill;
  }
  const gradient = (top, bottom, ...colors) => stops(g.createLinearGradient(0,top,0,bottom),colors);
  const glow = (x,y,r,...colors) => stops(g.createRadialGradient(x,y,0,x,y,r),colors);
  function rectangle(color,x,y,width,height) {
    g.fillStyle=color;
    g.fillRect(x,y,width,height);
  }
  function oval(color,x,y,rx,ry=rx) {
    g.beginPath();
    g.ellipse(x,y,rx,ry,0,0,Math.PI*2);
    g.fillStyle=color;
    g.fill();
  }
  function fill(color) {
    g.fillStyle=color;
    g.closePath();
    g.fill();
  }
  const sx=w*.754, sy=h*.548, sun=Math.min(.071*h,.076*w), lake=h*.708;
  rectangle(gradient(0,lake,'#788fda','#b0b6ee','#e3c3ec','#ffc9bd','#ffe4bb'),0,0,w,h);
  rectangle(glow(sx,sy,h*.6,'#fff7cd','#ffdaab99','#ffc99900'),0,0,w,h);
  for(let i=0;i<88;i++){
    const x=w*rand(),y=h*rand()**1.5*.42,r=rand()*.9+.3;
    oval('#ffffffe0',x,y,r);
    if(i%15===0){
      const s=rand()*3+3;
      oval('#ffffffe8',x,y,.65,s);
      oval('#ffffffbf',x,y,s*.68,.68);
    }
  }
  // Thin, sunlit clouds with a softly shaded underside.
  function cloud(fx,fy,fw,fh) {
    const x=fx*w,y=fy*h,a=fw*w,b=fh*h;
    g.beginPath();
    g.moveTo(x-a,y);
    for(let i=0;i<35;i++){
      const p=(i+1)/35,k=x-a+2*a*p;
      const z=Math.sin(Math.PI*p)**1.6*(.67+Math.sin(p*15)*.14+rand()*.22);
      g.quadraticCurveTo(k-a/36,y-b*z*1.17,k,y-b*z);
    }
    g.quadraticCurveTo(x-a*.4,y+b*.24,x-a,y);
    fill(gradient(y-b,y,'#fff4de9e','#ffcfc470','#ffddd290'));
    for(let i=0;i<12;i++){
      oval('#ffe2d668',x+(rand()-.5)*2.3*a,y+(rand()-.28)*b*.52,a*(.06+rand()*.38),rand()*b*.07);
    }
  }
  cloud(.048,.369,.247,.056);
  cloud(.31,.26,.099,.009);
  cloud(.91,.25,.24,.032);
  cloud(.994,.474,.23,.05);
  cloud(.183,.505,.16,.016);
  cloud(.628,.47,.079,.009);
  rectangle(glow(sx,sy,sun*2.3,'#fff6caff','#fff6cb55','#ffeec500'),0,0,w,h);
  oval(gradient(sy-sun,sy+sun,'#ffffec','#fff7cd'),sx,sy,sun);
  // Distant birds.
  for(const [x,y,r] of [[.21,.413,8],[.238,.398,11],[.261,.425,6],[.177,.428,5]]){
    g.save();g.translate(w*x,h*y);g.scale(r*u,r*u);g.rotate(-.16);
    g.beginPath();g.moveTo(-1,-.35);g.quadraticCurveTo(-.4,-.4,0,0);
    g.quadraticCurveTo(.64,-.48,1,-.22);g.quadraticCurveTo(.42,-.25,0,.28);
    g.quadraticCurveTo(-.5,-.23,-1,-.35);
    fill('#786895b5');g.restore();
  }
  // Interpolate a ridge, adding progressively finer details along its outline.
  function terrain(points,rough) {
    const profile=[];
    function span(x0,y0,x1,y1,amount) {
      if(x1-x0<1.5){ profile.push([x0,y0]);return; }
      const x=(x0+x1)/2,y=(y0+y1)/2+(rand()-.5)*amount;
      span(x0,y0,x,y,amount*.62);
      span(x,y,x1,y1,amount*.62);
    }
    for(let j=1;j<points.length;j++){
      const [x0,y0]=points[j-1],[x1,y1]=points[j];
      span(x0*w,y0*h,x1*w,y1*h,h*rough*Math.min(1,(x1-x0)*9));
    }
    profile.push([points.at(-1)[0]*w,points.at(-1)[1]*h]);
    return profile;
  }
  function pine(x,y,s,color) {
    g.beginPath();g.moveTo(x,y-s);
    for(const side of [-1,1]){
      if(side===1)g.moveTo(x,y-s);
      for(let k=1;k<=13;k++){
        const p=k/13,a=s*side*p**.85*.19*(.55+rand()*.48);
        g.lineTo(x+a,y-s+p*s);
        g.lineTo(x+.32*a,y-s+(p-.04)*s);
      }
      g.lineTo(x,y+s*.04);
      g.closePath();
    }
    g.fillStyle=color;g.fill();
    rectangle(color,x-s*.019,y-s*.15,s*.038,s*.25);
  }
  function ridge(points,rough,color,tree=0) {
    const profile=terrain(points,rough);
    g.beginPath();g.moveTo(profile[0][0],h);
    for(const [x,y] of profile)g.lineTo(x,y);
    g.lineTo(profile.at(-1)[0],h);fill(color);
    if(tree)for(const [x,y] of profile){
      const height=tree*u*(.21+rand()**2*.94);
      if(rand()>.63)pine(x,y+1,height,color);
    }
  }
  ridge([[0,.54],[.08,.487],[.15,.563],[.199,.538],[.26,.601],[.333,.55],[.382,.58],[.437,.559],[.511,.606],[.571,.582],[.641,.626],[.764,.654],[.878,.561],[.922,.575],[1,.506]],.034,gradient(.47*h,lake,'#b893ca','#ffc4b1'));
  ridge([[0,.48],[.056,.528],[.11,.548],[.15,.594],[.236,.576],[.308,.599],[.405,.657],[.533,.61],[.625,.635],[.73,.677],[.819,.635],[.89,.595],[.96,.55],[1,.56]],.03,gradient(.5*h,lake,'#9785c7','#e9a8b7'));
  ridge([[0,.553],[.09,.592],[.132,.64],[.24,.631],[.306,.657],[.408,.683],[.507,.654],[.614,.676],[.669,.69],[.782,.686],[.868,.646],[.938,.636],[1,.555]],.021,gradient(h*.56,lake,'#7369ae','#c392b7'),5);
  ridge([[0,.596],[.064,.648],[.154,.66],[.255,.692],[.322,.683],[.5,.706],[.681,.696],[.752,.709],[.878,.675],[.91,.663],[1,.634]],.013,gradient(.59*h,lake,'#4e5896','#9f79ab'),9);
  // A lake with shallow ripples and a widening band of reflected light.
  rectangle(gradient(lake,h,'#ffc6b1','#d49bc4','#8c82be','#625fac'),0,lake,w,h-lake);
  rectangle(glow(sx,lake,.33*h,'#ffefc8','#ffba9580','#ffc4a200'),0,lake,w,h-lake);
  for(let i=0;i<1800;i++){
    const v=rand(),y=lake+(h-lake)*v;
    const length=(rand()*38+3)*(1+v)*u;
    oval(rand()<.5?'#ffe7be32':'#624d992b',rand()*w,y,length,.15+rand()*.65);
  }
  for(let i=0;i<380;i++){
    const v=rand()**1.68;
    const x=sx+(rand()+rand()+rand()-1.5)*(.67+3*v)*sun;
    oval(v<.4?'#fffad4df':'#fff3c076',x,lake+v*(h-lake),sun*(.025+rand()*.28),.43+rand()*.8);
  }
  const bank=(points,rough,color,trees)=>{
    const line=terrain(points,rough);
    g.beginPath();
    g.moveTo(line[0][0],line[0][1]);
    line.forEach(([x,y])=>g.lineTo(x,y));
    g.lineTo(line[0][0]===0?0:w,Math.max(line[0][1],line.at(-1)[1])+h*.009);fill(color);
    for(const [x,y] of line)if(rand()>.53)pine(x,y+1,trees*u*(.2+rand()**2),color);
  };
  bank([[0,.605],[.083,.678],[.165,.693],[.22,.715],[.395,.733],[.48,.744]],.007,'#7368a4',11);
  bank([[0,.64],[.08,.71],[.228,.754],[.36,.774],[.45,.786]],.01,'#575992',19);
  bank([[.806,.742],[.86,.713],[.926,.692],[1,.652]],.012,'#72639e',16);
  ridge([[0,.721],[.107,.797],[.225,.827],[.36,.896],[.47,.917],[.57,1.07],[.83,.94],[.909,.864],[1,.79]],.025,gradient(h*.7,h,'#4e548e','#363768'),36);
  ridge([[0,.764],[.1,.84],[.193,.906],[.32,.945],[.42,1.025],[.76,1.04],[.853,.944],[.946,.908],[1,.836]],.025,gradient(.75*h,h,'#383870','#202452'),69);
  for(const side of [-1,1]){
    for(let i=0;i<48;i++){
      const t=rand()*.234,x=w*(side===1?t:1-t);
      pine(x,h+14,h*(.34-t*.87)*(.27+rand()*.78),'#1c214a');
    }
  }
  // Subtle grain to soften banding in the sky.
  const noise=document.createElement('canvas');noise.width=noise.height=135;
  const ng=noise.getContext('2d'),px=ng.createImageData(135,135);
  for(let i=0;i<px.data.length;i+=4){
    px.data[i]=px.data[i+1]=px.data[i+2]=rand()<.5?255:0;
    px.data[i+3]=rand()*8;
  }
  ng.putImageData(px,0,0);
  rectangle(g.createPattern(noise,'repeat'),0,0,w,h);
}

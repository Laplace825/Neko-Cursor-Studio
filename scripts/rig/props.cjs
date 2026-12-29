// Optional source for the bundled two-pixel-per-point prop sprites.
const {createCanvas,Path2D}=require('@napi-rs/canvas');
const fs=require('node:fs'), path=require('node:path');
const out=path.resolve(__dirname,'../../assets/template/Art/Props');
function render(name, frames, paint){
  const folder=path.join(out,name);
  fs.mkdirSync(folder,{recursive:true});
  for(let i=0;i<frames;i++){
    const canvas=createCanvas(116,116),g=canvas.getContext('2d');
    g.translate(58,58);
    g.lineJoin=g.lineCap='round';
    function shape(d,fill,line,width=2.6){
      const p=new Path2D(d);
      if(fill){g.fillStyle=fill;g.fill(p);}
      if(line){g.strokeStyle=line;g.lineWidth=width;g.stroke(p);}
    }
    function gradient(a,b){
      const c=g.createLinearGradient(0,-22,0,23);
      c.addColorStop(0,a);c.addColorStop(1,b);return c;
    }
    paint(g,shape,gradient,i*2*Math.PI/frames);
    fs.writeFileSync(path.join(folder,String(i+1).padStart(3,'0')+'.png'),canvas.toBuffer('image/png'));
  }
}
render('tennis',16,(g,s,c,t)=>{
  const glow=g.createRadialGradient(-11,-14,3,0,0,29);
  ['#fcffa6','#d3f550','#86be23','#549222'].forEach((v,i)=>glow.addColorStop([0,.46,.83,1][i],v));
  s('M-27 0a27 27 0 1 0 54 0a27 27 0 1 0 -54 0',glow,'#598428');
  g.rotate(t);s('M-22 -13 C-6 -15 -5 12 -22 13 M22 -13 C6 -12 6 14 22 13',null,'#fffdf0',4.3);
});
render('seed',16,(g,s,c,t)=>{
  g.rotate(t-.49);
  s('M0 -31 Q24 -2 15 20 C8 34 -9 32 -15 18 Q-23 -1 0 -31Z',c('#877366','#322933'),'#382b30');
  s('M-1 -26 Q-12 0 -6 22 Q-17 10 -1 -26 M3 -21 Q14 4 7 21 Q10 0 3 -21','#fbe2af');
  s('M-12 18 Q1 32 12 18 Q5 35 -12 18','#daa25c');
});
render('fish',1,(g,s,c)=>{
  g.rotate(-.18);
  s('M-5 -10 Q8 -32 19 -10 M-5 10 Q0 27 15 12', '#ffad50','#a35c37');
  s('M-24 0 Q-8 -29 23 -8 L40 -18 Q36 0 40 18 L23 8 Q-9 30 -24 0Z',c('#55cbf8','#3882d4'),'#244a81');
  s('M-21 2 Q-2 10 20 5 Q-8 25 -21 2','#c6fbfa');
  s('M0 -4 Q11 -9 9 4Z','#ffb74d','#ba6933',1.8);
  s('M-7 -3a4 4 0 1 0 -8 0a4 4 0 1 0 8 0','#192a50','#ffffff',2);
});
render('file',1,(g,s,c)=>{
  g.rotate(.16);
  s('M-20 -22Q-20 -26 -16 -26H7L21 -12V22Q21 26 16 26H-16Q-20 26 -20 22Z',c('#fff','#d2e3ff'),'#4b5da4');
  s('M7 -25V-14Q7 -11 10 -11H20','#9aabf8','#4b5da4',2);
  s('M-11 -3H11M-11 5H11M-11 13H0',null,'#8075d9',3.5);
});

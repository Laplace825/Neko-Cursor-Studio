// Headless regression test for the four WindowVisit paths. Use a five-cat
// project preview as the optional argument to check compiled frame indexes.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,chromiumSandbox:true});
  const errors=[];
  try{
    const page=await browser.newPage({viewport:{width:1280,height:820},locale:'zh-CN'});
    page.on('pageerror',e=>errors.push(e.message.slice(0,160)));
    page.setDefaultTimeout(14000);
    await page.goto(pathToFileURL(process.argv[2]||path.resolve('assets/web/index.html')).href);
    await page.waitForSelector('.choice[aria-pressed=true]');
    const count=await page.locator('.choice').count();
    let checked=0;
    await page.locator('#testBlocked').click();
    const rect=await page.locator('#blocked').boundingBox();
    const x=rect.x+rect.width/2,y=rect.y+rect.height/2;
    const approaches={
      top:[x,rect.y-25,x,rect.y+rect.height-4],bottom:[x,rect.y+rect.height+25,x,rect.y+5],
      left:[rect.x-25,y,rect.x+rect.width-4,y],right:[rect.x+rect.width+25,y,rect.x+5,y]
    };
    for(let i=0;i<count;i++){
      const choice=page.locator('.choice').nth(i);
      await choice.click();
      await page.waitForFunction(i=>document.querySelectorAll('.choice')[i].getAttribute('aria-pressed')==='true',i);
      const supported=await page.evaluate(()=>canVisit());
      if(!supported)continue;
      for(const [side,[ax,ay,bx,by]] of Object.entries(approaches)){
        await page.mouse.move(ax,ay);
        await page.mouse.move(bx,by);
        const data=await page.evaluate(async()=>{
          const r=blocked.getBoundingClientRect(),at=visit.at;
          const {startX,startY,dx,duration}=visitPath(r,visit);
          const stages=[];
          for(const key of [...Object.values(visit.clips),'sleepRight']){
            await Promise.all(framesFor(active,key).map(f=>loadImage(f[8]||active)));
          }
          for(const time of [380,1820,2500,3500,4460,4890+duration*.48,4890+duration+750,11500]){
            drawVisit(at+time);
            if(pet.hidden||!pet.lastBox||!pet.width)throw Error('Pet missing');
            const key=pet.dataset.clip;
            if(!framesFor(active,key).includes(pet.lastBox))throw Error('Stale frame '+key);
            if((pet.lastBox[8]||active).url.startsWith('data:')){
              const {data}=pet.getContext('2d').getImageData(0,0,pet.width,pet.height);
              if(!data.some(b=>b))throw Error('Blank pixels '+key);
            }
            stages.push([pet.dataset.action,key,pet.flip,x,y]);
          }
          return {edge:visit.edge,stages,startX,startY,dx,offset:desk.offsetTop};
        });
        assert.equal(data.edge,side);
        const [probe,call,repeat,tilt,turn,walk,lie,nap]=data.stages;
        const vertical=side==='top'?'Top':side==='bottom'?'Bottom':'';
        const letters=side==='left'?'Right':vertical;
        assert.equal(probe[1],'barrier'+vertical);
        assert.equal(call[1],'meow'+letters);
        assert.deepEqual(call,repeat);
        assert.equal(tilt[1],'puzzled'+letters);
        assert(!tilt[2]&&!call[2]);
        assert.equal(turn[1],'turnAway'+vertical);
        assert.equal(walk[1],'walkAway');
        assert.equal(walk[2],data.dx>0);
        assert.equal(lie[1],'settleAway');
        assert.equal(nap[1],data.dx>0?'sleepRight':'sleep');
        assert(!nap[2]);
        assert.equal(Math.sign(walk[3]-data.startX),Math.sign(data.dx));
        assert(Math.abs(nap[3]-data.startX)>50);
        for(const [,key,,cx,cy] of data.stages){
          const sy=cy+data.offset;
          assert(side==='top'?sy<rect.y:side==='bottom'?sy>rect.y+rect.height:
                 side==='left'?cx<rect.x:cx>rect.x+rect.width,key);
        }
        await page.mouse.move(ax,ay);
        assert.equal(await page.locator('#pet').getAttribute('data-edge'),null);
        checked++;
      }
    }
    assert.equal(checked,20);
    await page.setViewportSize({width:390,height:740});
    await page.waitForFunction(()=>desk.clientWidth===390&&width===390);
    const fits=await page.evaluate(()=>{
      const r=blocked.getBoundingClientRect();
      size.value=2;size.dispatchEvent(new Event('input'));
      return ['left','right','top','bottom'].every(edge=>{
        const p=visitPath(r,{edge,h:.5,v:.5,bed:.9});
        return p&&Math.abs(p.dx)>12&&p.size>0&&p.startX>0&&p.startY>0&&p.startY<height;
      });
    });
    assert(fits);
    assert.deepEqual(errors,[]);
    console.log('PASS · 5 cats × 4 fast crossings, 8 poses per path, profile gait, narrow layout');
  }finally{await browser.close()}
})().catch(e=>{console.error(String(e.stack).slice(0,950));process.exitCode=1});

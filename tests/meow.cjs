// Run from the Skill root, optionally passing a built five-cat Preview.html.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,chromiumSandbox:true});
  try{
    const page=await browser.newPage({viewport:{width:320,height:740},locale:'en-US',reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url().slice(0,120))});
    const url=pathToFileURL(process.argv[2]||path.resolve(__dirname,'../assets/web/index.html'));
    await page.goto(url.href);
    await page.waitForSelector('.choice[aria-pressed=true]');
    const checked=await page.evaluate(async()=>{
      if(lang!=='en')throw Error('Expected English on an English Mac');
      size.value=2;size.dispatchEvent(new Event('input'));
      simulate('blocked');
      let count=0;
      for(const actor of actors){
        await choose(actor);
        if(!canVisit())continue;
        for(const edge of ['top','bottom','left','right']){
          const clips=visitClips(edge),key=clips.meow;
          const normal=actor.actions[key][0],english=actor.actions[key+'En']?.[0];
          if(!english||english.length!==normal.length)throw Error(actor.name+' · '+key+'En');
          const legacy={actions:{[key]:[normal]}};
          if(framesFor(legacy,key)!==normal)throw Error('Lost original artwork');
          // Enter at the outermost corners, where a longer word could be cropped.
          const at=performance.now();
          visit={edge,h:edge==='bottom'?1:0,v:.5,bed:.5,at,clips};
          const index=Math.floor(280/680*normal.length);
          await Promise.all([english,normal].map(list=>loadImage(list[index][8]||actor)));
          for(const expected of [english,normal,english]){
            if(framesFor(actor,key)!==expected)$('language').click();
            for(const delay of [1820,2500]){
              drawVisit(at+delay);
              if(pet.lastBox!==expected[index]||pet.flip||pet.hidden)throw Error('Stale or mirrored '+key);
              const box=pet.getBoundingClientRect();
              if(box.left<-.5||box.right>innerWidth+.5||box.top<desk.offsetTop-.5||box.bottom>innerHeight+.5){
                throw Error('Cropped '+key+' · '+JSON.stringify(box));
              }
            }
          }
          visit=null;count++;
        }
      }
      simulate('');
      return count;
    });
    assert.equal(checked,20);
    // A paused frame should change immediately with the UI, even offline.
    await page.setViewportSize({width:1280,height:820});
    await page.locator('#showMotion').click();
    await page.locator('#motion').selectOption('meow');
    assert.equal(await page.locator('#motion option[value^=meow]').count(),1);
    await page.evaluate(async()=>{
      const input=$('timeline');
      input.value=5;input.dispatchEvent(new Event('input'));
      await Promise.all(['meow','meowEn'].map(k=>loadImage(active.actions[k][0][5][8]||active)));
    });
    const pose=async label=>{
      assert.equal(await page.locator('#motion option:checked').textContent(),label);
      assert.equal(await page.locator('#timeline').inputValue(),'5');
      return page.locator('#pose').screenshot({animations:'disabled'});
    };
    const english=await pose('Meow');
    await page.locator('#language').click();
    assert(!english.equals(await pose('喵')));
    await page.locator('#language').click();
    assert(english.equals(await pose('Meow')));
    assert.deepEqual(errors,[]);
    console.log('PASS · both calls, 5 cats × 4 edges, narrow screen, legacy art, live language, paused Motion lab');
  }finally{await browser.close()}
})().catch(e=>{console.error(String(e.stack).slice(0,950));process.exitCode=1});

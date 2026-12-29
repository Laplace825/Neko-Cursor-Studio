// Optional offline Motion lab test. No running web server or desktop app needed.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,chromiumSandbox:true});
  const errors=[];
  try{
    const page=await browser.newPage({viewport:{width:1320,height:850},locale:'zh-CN'});
    const el=id=>page.locator('#'+id);
    const photo=async name=>{
      if(process.env.SCREENSHOTS)await page.screenshot({path:path.join(process.env.SCREENSHOTS,name+'.png')});
    };
    const set=(id,value)=>el(id).evaluate((node,value)=>{
      node.value=value;node.dispatchEvent(new Event('input'));
    },value);
    page.on('pageerror',e=>errors.push(e.message.slice(0,200)));
    page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url().slice(0,90))});
    page.setDefaultTimeout(6000);
    await page.goto(pathToFileURL(process.argv[2]||path.resolve(__dirname,'../assets/web/index.html')).href);
    await page.waitForSelector('.choice[aria-pressed=true]');
    await el('showMotion').click();
    assert.equal(await el('motion').locator('option').count(),27);
    await el('motion').selectOption('roll');
    await el('rate').selectOption('0.25');
    await el('play').click();
    await set('timeline',2);
    await el('stepNext').click();
    await page.waitForFunction(()=>document.querySelector('#timeline').value==='3');
    await el('stepBack').click();
    await page.waitForFunction(()=>document.querySelector('#timeline').value==='2');
    await el('play').click();
    await page.waitForFunction(()=>document.querySelector('#timeline').value!=='2');
    await el('presetMode').click();
    assert(await el('tuning').isHidden());
    const waitMotion=async name=>page.waitForFunction(action=>document.querySelector('#pet').dataset.action===action,name);
    for(const [key,pose] of Object.entries({classic:'watch',lively:'pounce',aloof:'glance',clingy:'nuzzle',lazy:'lieDown',shy:'startle'})){
      await el('personality').selectOption(key);
      await el('tryReaction').click();
      await waitMotion(pose);
      if(key==='shy'){
        await page.waitForTimeout(210);await photo('Shy');
      }
      if(key==='lazy'){
        await waitMotion('sleep');
        const pivot=n=>{
          // Trimmed sleeping frames breathe. Compare the screen-space foot pivot.
          const [, , , ,ox,oy,w]=n.lastBox;
          const transform=new DOMMatrix(n.style.transform);
          return [transform.m41-(n.flip?-ox-w:ox)*n.zoom,transform.m42-oy*n.zoom].map(v=>Math.round(v));
        };
        const position=await el('pet').evaluate(pivot);
        await page.mouse.move(600,580);await page.mouse.move(840,420,{steps:8});
        assert.deepEqual(await el('pet').evaluate(pivot),position);
        assert.equal(await el('pet').getAttribute('data-action'),'sleep');
        await photo('Nap');
        await page.mouse.click(820,420);
        await waitMotion('pawLeft');
      }
    }
    const [preset]=await Promise.all([page.waitForEvent('download'),el('exportSettings').click()]);
    const raw=JSON.parse(fs.readFileSync(await preset.path(),'utf8'));
    assert.equal(raw.personality,'shy');
    for(const k of ['speed','followDistance','sleepAfter','customBehavior'])assert(!(k in raw));
    await el('customMode').click();
    assert(await el('tuning').isVisible());
    assert.equal(await el('followDistance').inputValue(),'63');
    await el('drag').selectOption('pull');
    await el('prop').selectOption('fish');
    await set('speed',1.2);await set('followDistance',52);await set('sleepAfter',1.5);
    await el('presetMode').click();
    assert.equal(await el('speed').inputValue(),'0.9');
    await el('customMode').click();
    assert.equal(await el('speed').inputValue(),'1.2');
    await set('anchor',.85);await set('gripX',50);await set('gripY',36);
    await page.waitForTimeout(350);await photo('Lab');
    const [download]=await Promise.all([page.waitForEvent('download'),el('exportSettings').click()]);
    assert.equal(download.suggestedFilename(),'settings.json');
    const options=JSON.parse(fs.readFileSync(await download.path(),'utf8'));
    assert.equal(options.personality,'shy');assert.equal(options.followDistance,52);assert.equal(options.speed,1.2);
    assert.equal(options.sleepAfter,1.5);assert.equal(options.gripY,36);assert.equal(options.gripX,50);
    assert.equal(options.drag,'pull');assert.equal(options.prop,'fish');assert.equal(options.anchor,.85);
    assert(!options.actions);assert.equal(options.customBehavior,true);
    if(process.env.SCREENSHOTS)await download.saveAs(path.join(process.env.SCREENSHOTS,'settings.json'));
    await el('language').click();
    assert.equal(await el('personality').inputValue(),'shy');
    assert.equal(await el('motionTitle').innerText(),'Motion lab');
    await page.waitForTimeout(340);await photo('LabEN');
    if(await page.locator('.choice').count()>1){
      const choice=page.locator('.choice[aria-pressed=true]');
      const label=await choice.getAttribute('aria-label');
      await page.locator('.choice[aria-pressed=false]').last().click();
      await page.waitForFunction(name=>document.querySelector('.choice[aria-pressed=true]')?.title!==name,label);
      await page.getByRole('button',{name:label,exact:true}).click();
      await page.waitForFunction(name=>document.querySelector('.choice[aria-pressed=true]')?.title===name,label);
      assert.equal(await el('prop').inputValue(),'fish');
    }
    for(const [mode,toy] of [['pull','fish'],['push','seed'],['carry','tennis'],['carry','fish'],['pull','file'],['push','yarn'],['follow','none']]){
      await el('drag').selectOption(mode);
      if(mode==='carry'&&toy==='tennis')assert.equal(await el('prop').inputValue(),'fish');
      if(mode!=='follow')await el('prop').selectOption(toy);
      const b=await el('file').boundingBox();
      await page.mouse.move(b.x+40,b.y+40);await page.mouse.down();
      await page.mouse.move(b.x-40,b.y+115,{steps:5});await page.waitForTimeout(140);
      assert.equal(await el('toy').isVisible(),toy!=='none');
      if(toy!=='none')assert.equal(await el('toy').getAttribute('data-prop'),toy);
      const act=()=>el('pet').getAttribute('data-action');
      if(mode==='follow'){
        assert(['walk','run','idle'].includes(await act()));
        await page.waitForTimeout(1750);
        assert.equal(await act(),'idle');
      }else assert.equal(await act(),mode==='pull'?'stretch':mode);
      await photo(mode+'-'+toy);
      if(mode==='carry'&&toy==='fish'){
        const aligned=()=>page.evaluate(()=>{
          const pet=document.querySelector('#pet'),toy=document.querySelector('#toy');
          return pet.style.transform===toy.style.transform&&pet.flip===toy.flip;
        });
        assert(await aligned());
        const facing=await el('pet').evaluate(p=>p.flip);
        await page.mouse.move(b.x+130,b.y+80,{steps:9});await page.waitForTimeout(180);
        assert.notEqual(await el('pet').evaluate(p=>p.flip),facing);
        assert(await aligned());
        await photo('reverse-fish');
      }
      await page.mouse.up();await el("reset").click();
    }
    await page.waitForSelector('#pet[data-action=sleep]');
    await el('resetMotion').click();
    await el('hideMotion').click();
    await page.setViewportSize({width:390,height:760});
    await el('showMotion').click();
    assert(await el('settingsPanel').isHidden());
    assert(await el('motionPanel').evaluate(p=>p.scrollWidth<=p.clientWidth));
    await page.waitForTimeout(300);await photo('LabSmall');
    await page.keyboard.press('Escape');
    assert(await el('motionPanel').isHidden());
    assert.deepEqual(errors,[]);
    console.log('PASS · offline motion lab, frame step, playback, export, six profiles, props, drag, sleep, narrow layout');
  }finally{await browser.close()}
})().catch(e=>{console.error(String(e).slice(0,600));process.exitCode=1});

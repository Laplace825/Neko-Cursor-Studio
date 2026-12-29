// Run from the Skill directory with Playwright and CHROME_BIN.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,chromiumSandbox:true});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:820},locale:'zh-CN'});
    page.setDefaultTimeout(9000);
    const errors=[],el=id=>page.locator('#'+id);
    const values=id=>el(id).locator('option').evaluateAll(nodes=>nodes.map(x=>x.value));
    const picture=async id=>{
      if(process.env.SCREENSHOTS)await page.screenshot({path:path.join(process.env.SCREENSHOTS,id+'.png')});
    };
    const choose=async name=>{
      await page.getByRole('button',{name,exact:true}).click();
      await page.waitForFunction(name=>document.querySelector('.choice[aria-pressed=true]')?.title===name,name);
    };
    page.on('pageerror',e=>errors.push(String(e).slice(0,150)));
    await page.goto(pathToFileURL(process.argv[2]||path.resolve('assets/web/index.html')).href);
    await page.waitForSelector('.choice[aria-pressed=true]');
    if(process.argv[2]){
      await choose('B');
      await page.mouse.dblclick(448,484);
      await page.waitForSelector('#pet[data-action="custom.hello"]');
      await el('showMotion').click();
      assert((await values('motion')).includes('custom.hello'));
      assert.deepEqual(errors,[]);
      console.log('PASS · project playback and double-click binding');
      return;
    }
    await choose('三花猫');
    await el('showMotion').click();
    assert((await values('motion')).includes('custom.wave'));
    await el('motion').selectOption('custom.wave');
    await page.waitForFunction(()=>document.querySelector('#timeline').max==='23');
    await el('author').locator('summary').click();
    await el('idea').fill('轻轻打个喷嚏');
    await el('trigger').selectOption('rightClick');
    await el('makeBrief').click();
    assert.match(await el('brief').inputValue(),/三花猫.*喷嚏.*rightClick.*studio animate/);
    await picture('Agent');
    await el('testBlocked').click();
    const r=await el('blocked').boundingBox();
    await page.mouse.move(r.x+6,r.y+50);
    const wait=name=>page.waitForSelector('#pet[data-action='+name+']');
    await wait('barrier');await wait('meow');
    await page.waitForTimeout(200);await picture('Meow');
    await wait('walk');await wait('lieDown');await wait('sleep');await picture('Doze');
    await page.mouse.move(r.x-100,r.y);
    await page.waitForSelector('#pet:not([data-action=sleep])');
    await page.mouse.move(r.x+r.width-5,r.y+20);await wait('barrier');
    await page.mouse.move(r.x+r.width+50,r.y+20);await page.waitForSelector('#pet:not([data-action=barrier])');
    await el('doneSim').click();
    await el('showSettings').click();
    await el('testFull').click();
    assert(await el('pet').isHidden()&&await el('laser').isHidden()&&await el('toy').isHidden());
    await page.keyboard.press('Escape');
    assert(await el('pet').isVisible());
    await el('showMotion').click();
    await choose('缅因猫');
    assert(!(await values('motion')).includes('custom.wave'));
    const limited=page.locator('.choice').nth(3);
    if(await page.locator('.choice').count()>5){
      const name=await limited.getAttribute('title');
      await choose(name);
      assert(await el('personality').isHidden()&&await el('prop').isHidden());
      assert.deepEqual(await values('drag'),['follow','pull']);
      assert(!(await values('motion')).some(k=>['barrier','meow','pounce','custom.wave'].includes(k)));
      await picture('Basic');
      await el('showSettings').click();await el('testBlocked').click();
      await page.mouse.move(r.x+10,r.y+80);
      await el('pet').waitFor({state:'hidden'});
      await page.mouse.move(r.x-30,r.y+80);
      await el('pet').waitFor({state:'visible'});
      await el('doneSim').click();
    }
    await el('images').setInputFiles('assets/samples/black/idle/001.png');
    await page.waitForSelector('.choice[title="001"][aria-pressed=true]');
    if(await el('showMotion').isVisible())await el('showMotion').click();
    assert.deepEqual(await values('motion'),['idle']);
    assert(await el('drag').isHidden()&&await el('personality').isHidden());
    assert.deepEqual(errors,[]);
    console.log('PASS · custom action, brief, window entry/exit, sleep, full screen and limited pets');
  }finally{await browser.close()}
})().catch(e=>{console.error(String(e.stack).slice(0,700));process.exitCode=1});

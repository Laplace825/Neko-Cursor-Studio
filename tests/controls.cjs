// Run with a five-cat demo, a compiled project containing cats, or the local offline page.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const fs=require('node:fs');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:process.env.CHROME_BIN});
  try{
    const page=await browser.newPage({viewport:{width:1360,height:930},locale:'zh-CN'});
    page.setDefaultTimeout(8000);
    const errors=[],el=id=>page.locator('#'+id);
    page.on('pageerror',e=>errors.push(e.message.slice(0,220)));
    page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url().slice(0,90))});
    const value=async key=>Number(await el(key+'Value').inputValue());
    const enter=async(key,num,expected=Number(num),press='Enter')=>{
      const control=el(key+'Value');
      await control.fill(String(num));
      await control.press(press);
      assert.equal(await value(key),expected,key+' input');
    };
    const reset=async(key,expected)=>{
      await el(key+'Reset').click();
      assert.equal(await value(key),expected,key+' reset');
    };
    const open=async()=>{
      await page.waitForSelector('.choice[aria-pressed=true]');
      await el('showMotion').click();
      await el('customMode').click();
    };
    await page.goto(pathToFileURL(process.argv[2]||path.resolve(__dirname,'../assets/web/index.html')).href);
    await open();
    await el('personality').selectOption('shy');
    await enter('followDistance',68);
    await enter('speed',1.227,1.25);
    await enter('sleepAfter',3.8);
    await enter('sleepAfter','',3.8,'Tab');
    await enter('sleepAfter',99,30);
    await enter('speed',0,.4);
    await enter('speed',1.95,.4,'Escape');
    assert(await el('motionPanel').isVisible());
    await reset('speed',.9);
    assert.equal(await value('followDistance'),68);
    await reset('sleepAfter',4.8);
    await el('presetMode').click();await el('customMode').click();
    assert.equal(await value('followDistance'),68);
    assert.equal(await value('speed'),.9);
    await reset('followDistance',63);
    await el('followDistance').focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await value('followDistance'),64);
    await el('drag').selectOption('carry');
    await enter('gripX',61);await enter('gripY',49);
    const anchor=await value('anchor');
    await enter('anchor',.876);
    await reset('gripX',40);
    assert.equal(await value('gripY'),49);
    await reset('anchor',anchor);
    await reset('gripY',41);
    await el('drag').selectOption('push');
    await enter('gripY',9);await reset('gripY',16);
    await enter('gripX',73);await reset('gripX',49);
    await el('motion').selectOption('run');
    await enter('frame',4);
    assert.equal(await el('timeline').inputValue(),'3');
    await enter('frame',999,Number(await el('timeline').getAttribute('max'))+1);
    await reset('frame',1);
    await enter('rate',1.35);
    assert.equal(await el('rate').inputValue(),'1.35');
    await el('rate').selectOption('0.25');assert.equal(await value('rate'),.25);
    await reset('rate',1);
    await enter('dotOpacity',45);
    await enter('petSize',96);
    await el('dotHex').fill('#123abc');await el('dotHex').press('Enter');
    await el('dotHex').fill('#ff7777');await el('dotHex').press('Escape');
    assert.equal(await el('dotHex').inputValue(),'#123ABC');
    assert(!await el('redDot').isChecked());
    await el('language').click();
    assert.match(await el('speedReset').getAttribute('aria-label'),/Reset Speed.*0.9/);
    assert.equal(await value('petSize'),96);
    const current=page.locator('.choice[aria-pressed=true]');
    const name=await current.getAttribute('aria-label');
    await page.locator('.choice[aria-pressed=false]').last().click();
    await page.waitForFunction(n=>document.querySelector('.choice[aria-pressed=true]').title!==n,name);
    await page.getByRole('button',{name,exact:true}).click();
    await page.waitForFunction(n=>document.querySelector('.choice[aria-pressed=true]').title===n,name);
    assert.equal(await value('followDistance'),64);
    const [download]=await Promise.all([page.waitForEvent('download'),el('exportSettings').click()]);
    const data=JSON.parse(fs.readFileSync(await download.path(),'utf8'));
    for(const [key,expected] of Object.entries({speed:.9,sleepAfter:4.8,followDistance:64,gripX:49,gripY:16,anchor})){
      assert.equal(data[key],expected,key+' export');
    }
    for(const key of ['frame','rate','petSize','dotOpacity'])assert(!(key in data));
    await page.reload();await page.waitForSelector('.choice[aria-pressed=true]');
    assert.equal(await value('petSize'),96);
    assert.equal(await value('dotOpacity'),45);
    await el('dotColorReset').click();
    assert.equal(await el('dotHex').inputValue(),'#FF0C14');
    assert.equal(await value('dotOpacity'),45);
    await reset('dotOpacity',60);assert.equal(await value('petSize'),96);
    await reset('petSize',78);
    await page.locator('.sizeLabels button').last().click();assert.equal(await value('petSize'),116);
    await el('petSize').press('ArrowLeft');assert.equal(await value('petSize'),78);
    await enter('petSize',84);await el('petSize').press('ArrowLeft');assert.equal(await value('petSize'),78);
    await enter('petSize',42,55);
    await el('resetSettings').click();assert.equal(await value('petSize'),78);
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.setViewportSize({width:320,height:620});
    await el('showMotion').click();await el('customMode').click();
    await enter('speed',1.1);await el('speedReset').click();
    assert.equal(await el('motionPanel').evaluate(node=>node.getAnimations({subtree:true}).length),0);
    for(const key of ['motionPanel','settingsPanel']){
      if(key==='settingsPanel'){await el('hideMotion').click();await el('showSettings').click()}
      assert(await el(key).evaluate(node=>node.scrollWidth<=node.clientWidth));
    }
    assert.deepEqual(errors,[]);
    console.log('PASS · numeric edits, independent resets, keyboard, presets, per-pet drafts, export, persistence, reduced motion and narrow panels');
  }finally{await browser.close()}
})().catch(err=>{console.error(err.stack?.slice(0,850));process.exitCode=1});

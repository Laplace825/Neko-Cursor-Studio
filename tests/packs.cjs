// Test actual File, DragEvent and browser download paths with no server or user profile.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const fs=require('node:fs');
const os=require('node:os');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const studio=(...args)=>execFileSync(path.join(root,'scripts/studio'),args,{encoding:'utf8'});
(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-web-'));
  const browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:process.env.CHROME_BIN});
  const errors=[];
  const page=await browser.newPage({viewport:{width:1280,height:800},locale:'zh-CN'});
  page.setDefaultTimeout(15000);
  const el=id=>page.locator('#'+id);
  const shot=async name=>{
    if(process.env.SCREENSHOTS)await page.screenshot({path:path.join(process.env.SCREENSHOTS,name+'.png')});
  };
  page.on('pageerror',e=>{errors.push(e.message.slice(0,160));console.error(e.message.slice(0,160))});
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url().slice(0,90))});
  try{
    const file=path.join(dir,'test.neko'),damaged=path.join(dir,'damaged.neko');
    studio('pack','@calico','--id','studio/calico','--name','招财三花','--author','Studio','-o',file);
    const bytes=fs.readFileSync(file);bytes[200]^=1;fs.writeFileSync(damaged,bytes);
    await page.goto(pathToFileURL(process.argv[2]||path.join(root,'assets/web/index.html')).href);
    await page.waitForSelector('.choice[aria-pressed=true]');
    const prior=await page.evaluate(()=>active.name),count=await page.locator('.choice').count();
    await page.evaluate(()=>{
      const fixture=document.createElement('input');
      fixture.type='file';fixture.hidden=true;fixture.id='fixture';
      document.body.append(fixture);
    });
    async function drop(src,photo=false){
      await el('fixture').setInputFiles(src);
      const fire=type=>page.evaluate(type=>{
        const dataTransfer=new DataTransfer();
        dataTransfer.items.add(document.getElementById('fixture').files[0]);
        return !document.body.dispatchEvent(new DragEvent(type,{dataTransfer,bubbles:true,cancelable:true}));
      },type);
      assert(await fire('dragenter')&&await fire('dragover'));
      assert(await el('packDrop').isVisible());
      if(photo)await shot('drop');
      assert(await fire('drop'));
      await page.waitForFunction(()=>!packBusy);
    }
    const download=async name=>{
      const dest=path.join(dir,name+'.neko');
      const [dl]=await Promise.all([page.waitForEvent('download'),el('exportPack').click()]);
      await dl.saveAs(dest);
      const info=JSON.parse(studio('verify',dest,'--json'));
      console.log('export',info.name,info.frames);
      return [dest,info];
    };
    await drop(file,true);
    assert.equal(await page.locator('.choice').count(),count+1);
    assert(await el('trial').isVisible());
    assert.match(await el('trialName').textContent(),/招财三花/);
    assert(await page.evaluate(()=>canVisit()&&active.actions.carry&&!!active.actions.push));
    await page.mouse.move(598,460);
    await page.waitForTimeout(650);
    await shot('trial');
    await drop(file);
    assert.equal(await page.locator('.choice').count(),count+1);
    await drop(damaged);
    assert.match(await el('notice').textContent(),/damaged.neko/);
    assert.equal(await page.evaluate(()=>active.name),'招财三花');
    await el('showMotion').click();
    await el('motion').selectOption('custom.wave');
    assert.equal(await el('personality').locator('option').count(),6);
    await el('personality').selectOption('shy');
    await el('drag').selectOption('carry');
    await el('customMode').click();
    await el('speed').evaluate(n=>{n.value=1.2;n.dispatchEvent(new Event('input'))});
    const [dest,info]=await download('roundtrip');
    assert.equal(info.id,'studio/calico');assert.equal(info.license,'MIT');assert.equal(info.author,'Studio');
    await el('hideMotion').click();
    await el('endTrial').click();
    assert.equal(await page.locator('.choice').count(),count);
    assert.equal(await page.evaluate(()=>active.name),prior);
    await el('images').setInputFiles(dest);
    await page.waitForFunction(()=>!packBusy&&active.trial);
    assert.deepEqual(await page.evaluate(()=>[active.speed,active.personality,active.drag]),[1.2,'shy','carry']);
    await page.setViewportSize({width:375,height:730});
    await el('showSettings').click();await el('language').click();await el('hideSettings').click();
    assert.equal(await el('endTrial').textContent(),'End trial');
    await shot('trial-small');
    await el('endTrial').click();
    await page.setViewportSize({width:1280,height:800});
    if(process.env.TEST_BUILTIN){
      await el('showMotion').click();
      await download('builtin');
      await el('hideMotion').click();
    }
    const png=path.join(root,'assets/samples/calico/idle/001.png');
    await drop(png);
    assert.equal(await page.evaluate(()=>active.name),'001');
    await el('showMotion').click();
    const [still,meta]=await download('single');
    assert.equal(meta.frames,1);
    await drop(still);
    assert.equal(await page.evaluate(()=>active.drag),'follow');
    await el('showMotion').click();
    assert(await el('personality').isHidden());
    assert.equal(await el('drag').locator('option').count(),1);
    assert.deepEqual(errors,[]);
    console.log('OK · drag, trial, deduplication, damage, settings, exit, file picker, PNG, offline');
  }catch(error){
    console.error(await page.evaluate(()=>[document.getElementById('notice')?.textContent,document.getElementById('packStatus')?.textContent]));
    throw error;
  }finally{await browser.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});

// Run against scripts/studio preview --pets /path/to/neko-cursor-pets with the Pip sample.
// Set TEST_GITHUB=1 to additionally exercise the live GitHub catalog.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const fs=require('node:fs');
const os=require('node:os');
const assert=require('node:assert/strict');

(async()=>{
  const url=new URL(process.argv[2]);
  assert.equal(url.hostname,'127.0.0.1');
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,chromiumSandbox:true});
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'studio-gallery-'));
  try{
    const pg=await browser.newPage({viewport:{width:1200,height:780},locale:'zh-CN'});
    const errors=[],requests=[];
    pg.on('pageerror',e=>errors.push(e.message.slice(0,120)));
    pg.on('request',r=>{if(r.url().startsWith('http'))requests.push(r.url())});
    pg.setDefaultTimeout(15000);
    const shot=async name=>{
      if(process.env.SCREENSHOTS)await pg.screenshot({path:path.join(process.env.SCREENSHOTS,name+'.png')});
    };
    const current=()=>pg.locator('.choice[aria-pressed=true]').getAttribute('aria-label');
    const title=pg.locator('.galleryName span',{hasText:/^Pip$/});
    const card=pg.locator('.galleryCard').filter({has:title});
    const waitForCover=async(timeout=15000)=>{
      // Covers are lazy. Pip can be below the fold on a phone or in a larger catalog.
      await card.scrollIntoViewIfNeeded({timeout});
      await card.locator('canvas').waitFor({timeout});
    };
    const open=async()=>{
      await pg.locator('#openGallery').click();
      await waitForCover();
    };
    const trying=async()=>{
      await pg.waitForFunction(()=>!packBusy,null,{timeout:60000,polling:350});
      assert.equal(await pg.locator('#galleryError').textContent(),'');
      await pg.locator('.choice.trial[aria-pressed=true]').waitFor();
    };
    const pressTry=async()=>{
      await card.locator('button').click();
      await trying();
      await pg.locator('#gallery').waitFor({state:'hidden'});
    };
    const end=async()=>{
      await pg.locator('#endTrial').click();
      await pg.locator('.choice.trial').waitFor({state:'detached'});
    };
    const head={'X-Neko-Gallery':'1'};
    const index=new URL('/gallery/local/index',url).href;
    assert.equal((await pg.request.get(index)).status(),403);
    assert.equal((await pg.request.get(index,{headers:{...head,Origin:'https://example.org'}})).status(),403);
    const rows=await (await pg.request.get(index,{headers:head})).json();
    const pip=rows.find(r=>r.id==='laplace825/pip');
    assert(pip&&!pip.url&&!pip.studio);
    await pg.goto(url.href);
    await pg.waitForSelector('.choice[aria-pressed=true]');
    const before=await current();
    assert.equal(requests.length,1);
    await open();
    assert(!requests.some(u=>u.includes('/pack/')));
    await pg.waitForTimeout(350);
    await shot('gallery');
    const search=pg.locator('#gallerySearch');
    await search.fill('no such name');
    assert.equal(await pg.locator('.galleryCard:visible').count(),0);
    for(const term of ['薄荷色','laplace825','pIP','lazy']){
      await search.fill(term);
      assert(await card.isVisible());
    }
    await search.fill('');
    await pg.keyboard.press('Escape');
    await pg.locator('#gallery').waitFor({state:'hidden'});
    assert.equal(await current(),before);
    await open();
    await pressTry();
    const state=await pg.evaluate(()=>[active.trial.meta.id,active.drag,active.personality,active.ballColor,active.furColor]);
    assert.deepEqual(state,[pip.id,'push','lazy','#4D83EA','#60BFA8']);
    await shot('trial');
    await open();
    await pressTry();
    assert.equal(await pg.locator('.choice.trial').count(),1);
    await end();
    assert.equal(await current(),before);
    if(process.env.TEST_GITHUB){
      await open();
      await pg.locator('[data-source=github]').click();
      await waitForCover(40000);
      await card.locator('.galleryCached').waitFor();
      await pg.waitForFunction(()=>!document.querySelector('#galleryRefresh').dataset.checking,null,{timeout:40000});
      const updated=pg.waitForResponse(r=>r.url().endsWith('/gallery/github/refresh'),{timeout:40000});
      await pg.locator('#galleryRefresh').click();
      assert.equal((await updated).status(),200);
      await waitForCover(40000);
      await pressTry();
      assert.equal(await current(),'Pip');
      await end();
      assert(requests.some(u=>u.includes('/gallery/github/pack/')));
      // The saved cards must stay usable while a background check is pending or offline.
      let release;
      const gate=new Promise(resolve=>{release=resolve});
      await pg.route('**/gallery/github/check',async route=>{
        await gate;
        await route.fulfill({status:502,body:''});
      },{times:1});
      await open();
      await card.locator('.galleryCached').waitFor();
      await search.fill('pip');
      assert.equal(await pg.locator('#gallerySync').textContent(),'正在检查更新…');
      release();
      await pg.locator('#gallerySync[data-offline]').waitFor();
      assert(await card.isVisible());
      const fresh={...pip,version:'1.0.1',sha256:'c'.repeat(64),cached:false};
      await pg.route('**/gallery/github/refresh',route=>route.fulfill({json:[fresh]}),{times:1});
      await pg.route('**/gallery/github/cover/'+fresh.sha256,route=>route.abort(),{times:1});
      await pg.locator('#galleryRefresh').click();
      await card.locator('.galleryName small',{hasText:'1.0.1'}).waitFor();
      assert.equal(await search.inputValue(),'pip');
      assert.equal(await card.locator('.galleryCached').count(),0);
      await pg.locator('#galleryClose').click();
      await pg.unrouteAll({behavior:'ignoreErrors'});
      console.log('PASS · GitHub warm catalog, trial, offline fallback and version change');
    }
    await pg.locator('#showSettings').click();
    await pg.locator('#language').click();
    const previousName=await current();
    await pg.setViewportSize({width:390,height:800});
    await open();
    await pg.locator('[data-source=local]').click();
    await waitForCover();
    assert.equal(await pg.locator('#galleryHeading').innerText(),'Pet Gallery');
    assert.equal(await card.locator('button').innerText(),'Try Pip');
    await pg.waitForTimeout(300);
    await shot('compact');
    for(const width of [320,375,390,600,720,721,820,860,940,1024,1060]){
      await pg.setViewportSize({width,height:740});
      const sizes=await pg.evaluate(()=>['#gallery','header','#galleryResults','.galleryInfo'].map(
        name=>{const node=document.querySelector(name);return [name,node.scrollWidth-node.clientWidth]}));
      for(const [name,diff] of sizes)assert(diff<=1,name+' overflows by '+diff+' at '+width);
    }
    await pg.setViewportSize({width:1200,height:780});
    await pg.route('**/gallery/*/pack/*',r=>r.fulfill({body:'broken'}),{times:1});
    await card.locator('button').click();
    await pg.locator('#galleryError').waitFor();
    assert.equal(await current(),previousName);
    await pg.route('**/gallery/*/pack/*',async r=>{
      await new Promise(resolve=>setTimeout(resolve,600));
      await r.abort().catch(()=>{});
    },{times:1});
    await card.locator('button').click();
    await pg.locator('#galleryClose').click();
    await pg.waitForFunction(()=>!packBusy);
    await pg.unrouteAll({behavior:'wait'});
    assert.equal(await current(),previousName);
    assert(requests.every(x=>x.startsWith(url.origin+'/')));
    // Exercise file:// using only the files a user would select in a Pets checkout.
    const get=async type=>{
      const response=await pg.request.get(new URL('/gallery/local/'+type+'/'+pip.sha256,url).href,{headers:head});
      assert.equal(response.status(),200);
      return await response.body();
    };
    fs.mkdirSync(path.join(temp,'Previews/laplace825'),{recursive:true});
    fs.mkdirSync(path.join(temp,'dist'));
    fs.writeFileSync(path.join(temp,'index.json'),JSON.stringify({schemaVersion:1,pets:[pip]}));
    fs.writeFileSync(path.join(temp,'Previews/laplace825/pip.png'),await get('cover'));
    fs.writeFileSync(path.join(temp,'dist/Pip.neko'),await get('pack'));
    await pg.setViewportSize({width:1200,height:800});
    await pg.goto(pathToFileURL(path.resolve(__dirname,'../assets/web/index.html')).href);
    const total=requests.length;
    await pg.locator('#openGallery').click();
    await pg.locator('#galleryFolder').setInputFiles(temp);
    await waitForCover();
    await pressTry();
    await end();
    assert.equal(requests.length,total);
    // Exercise a changing local catalog, including a newer Studio requirement.
    const newer={...pip,id:'test/snow',name:'Snow',version:'1.1.0',tags:['snow'],minStudioVersion:'99.0.0',sha256:'b'.repeat(64)};
    const extra=['calico','ragdoll'].map((tag,i)=>({...pip,id:'test/'+tag,name:tag,tags:[tag],
      sha256:(i?'d':'e').repeat(64)}));
    fs.writeFileSync(path.join(temp,'index.json'),JSON.stringify({schemaVersion:1,pets:[pip,newer,...extra]}));
    await pg.locator('#openGallery').click();
    await pg.locator('#galleryFolder').setInputFiles(temp);
    await pg.waitForFunction(()=>document.querySelectorAll('.galleryCard').length===4);
    const positions=()=>pg.locator('.galleryCard').evaluateAll(cards=>cards.map(c=>[c.offsetLeft,c.offsetTop]));
    const [a,b,c,d]=await positions();
    assert(a[0]<b[0]&&a[1]===b[1]&&c[1]>a[1]&&c[1]===d[1]);
    await pg.setViewportSize({width:800,height:800});
    assert.equal(new Set((await positions()).map(p=>p[0])).size,1);
    await search.fill('snow');
    assert.equal(await pg.locator('.galleryCard:visible').count(),1);
    assert(await pg.locator('.galleryCard:visible .galleryTry').isDisabled());
    assert.equal(requests.length,total);
    assert.deepEqual(errors,[]);
    console.log('PASS · local catalog, search, integrity, cancellation, duplicate, end, mobile, English, offline folder');
  }finally{
    await browser.close();
    fs.rmSync(temp,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e.stack.slice(0,900));process.exitCode=1});

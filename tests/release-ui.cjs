// Run after web/build.ps1 -Check. Only local files and the hidden test host
// are allowed through. The browser still enforces the host's actual CSP.
'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {createInterface}=require('node:readline');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {chromium}=require('playwright');

const repo='https://github.com/hi1049/PetitMapOverlay';
const endpoint='https://api.github.com/repos/hi1049/PetitMapOverlay/releases/latest';
const local=file=>pathToFileURL(path.resolve(__dirname,'..',file)).href;
let browser;
before(async()=>{
  browser=await chromium.launch({channel:process.env.QA_BROWSER||'msedge',headless:true});
  await browser.newPage({offline:true});
});
after(async()=>{await browser?.close()});

async function hostAddress(t){
  const host=spawn(path.join(__dirname,'WebHarness.exe'),[],{windowsHide:true,stdio:['ignore','pipe','inherit']});
  t.after(()=>{if(host.exitCode===null)host.kill()});
  const address=await new Promise((resolve,reject)=>{
    host.once('error',reject);
    host.once('exit',code=>reject(Error('TEST_HOST exited '+code)));
    createInterface({input:host.stdout}).once('line',resolve);
  });
  assert.match(address,/^http:\/\/127\.0\.0\.1:\d+\//);
  return address;
}

async function check(t,address,state,response){
  const ctx=await browser.newContext({viewport:{width:1280,height:824},serviceWorkers:'block'});
  t.after(()=>ctx.close());
  ctx.setDefaultTimeout(5000);
  const page=await ctx.newPage(),requests=[],errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const origin=new URL(address).origin;
  // Keep the reply pending until the installed version is displayed. Generate
  // tags from that version so the next release needs no change to the tests.
  const ready=Promise.withResolvers();
  await ctx.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.protocol==='file:'||url.origin===origin&&origin!=='null')return route.continue();
    if(url.href!==endpoint){
      // A system filter on some Windows hosts inserts its own script into
      // loopback HTML. Block it without counting it as a release lookup.
      if(url.origin==='http://local.adguard.org'&&request.resourceType()==='script')return route.abort();
      errors.push('Unexpected remote request to '+url.origin);
      return route.abort();
    }
    requests.push(request);
    const result=await ready.promise;
    if(!result)return route.abort('internetdisconnected');
    return route.fulfill({status:result.status||200,headers:{'Access-Control-Allow-Origin':'*'},json:result});
  });
  let result;
  try{
    await page.goto(address,{waitUntil:'domcontentloaded'});
    await page.waitForSelector('#appVersion:not(:empty)');
    assert.equal(await page.getAttribute('#repoLink','href'),repo);
    const current=(await page.innerText('#appVersion')).trim();
    assert.match(current,/^v\d+\.\d+\.\d+$/);
    result=response(current);
  }finally{ready.resolve(result)}
  await page.waitForSelector('#releaseInfo[data-state="'+state+'"]',{state:'attached'});
  const link=page.locator('#releaseLink');
  const show=['available','different'].includes(state);
  assert.equal(await link.isVisible(),show);
  if(show){
    assert.equal(await link.getAttribute('href'),repo+'/releases/latest');
    assert.ok((await link.innerText()).includes(result.tag_name));
  }
  if(state==='available'){
    for(const lang of ['en','ja','zh-CN','zh-TW','ko']){
      await page.selectOption('#language',lang);
      assert.equal(await page.getAttribute('#releaseInfo','data-state'),state);
      assert.ok((await link.innerText()).includes(result.tag_name));
      if(lang!=='ko')assert.doesNotMatch(await page.innerText('#releaseInfo'),/[가-힣]/);
    }
  }else{
    await page.click('#create');
    assert.equal(await page.isVisible('#newDialog'),true);
    await page.click('#cancelNew');
  }
  assert.deepEqual(errors,[]);
  assert.equal(requests.length,1,'one request per page, including language switches');
  const [request]=requests;
  assert.equal(request.method(),'GET');
  assert.equal(request.postData(),null);
  for(const field of ['authorization','cookie','referer','x-petit-tab'])
    assert.equal(request.headers()[field],undefined,field);
}

const newer=version=>({
  tag_name:'v'+(Number(version.slice(1).split('.')[0])+1)+'.0.0',
  html_url:'https://example.invalid/untrusted'
});
for(const file of ['web/index.html','PetitOverlay.html']){
  test(file+' shows a newer release in five languages without repeated requests',
    t=>check(t,local(file),'available',newer));
}
test('The Windows helper allows the fixed release endpoint under its real CSP',
  {skip:process.platform!=='win32',timeout:16000},async t=>{
    await check(t,await hostAddress(t),'available',newer);
  });
for(const [name,state,response] of [
  ['the same code version without a v prefix','current',version=>({tag_name:version.slice(1)})],
  ['trailing zero components','current',version=>({tag_name:version+'.0'})],
  ['a release behind the installed code','different',()=>({tag_name:'v0.0.1'})],
  ['a nonnumeric release tag','different',()=>({tag_name:'spring-release'})],
  ['a malformed release','offline',()=>({tag_name:42})],
  ['an unpublished preview','offline',version=>({...newer(version),prerelease:true})],
  ['a repository with no release yet','unpublished',()=>({status:404})],
  ['an API rate limit','offline',()=>({status:403})],
  ['a disconnected browser','offline',()=>null]
]){
  test(name+' leaves the editor usable',t=>check(t,local('PetitOverlay.html'),state,response));
}

test('explicit retry goes from a missing release to an update without resetting edits',async t=>{
  const page=await browser.newPage({viewport:{width:1024,height:768}});
  t.after(()=>page.close());
  page.setDefaultTimeout(5000);
  let calls=0;
  await page.route(endpoint,route=>route.fulfill({
    status:++calls===1?404:200,
    headers:{'Access-Control-Allow-Origin':'*'},json:{tag_name:'v9999.0.0'}
  }));
  await page.goto(local('PetitOverlay.html'));
  await page.waitForSelector('#releaseInfo[data-state=unpublished]');
  await page.click('#edit');await page.click('#resetMap');await page.click('#confirmReset');
  await page.click('#checkRelease');
  await page.waitForSelector('#releaseInfo[data-state=available] #releaseLink');
  assert.equal(await page.isEnabled('#undo'),true);
  await page.click('#undo');
  assert.equal(await page.isEnabled('#redo'),true);
  assert.equal(calls,2);
});

async function setAutomatic(page,enabled){
  await page.click('#help');
  await page.click('#moreHelp summary');
  const field=page.locator('#autoRelease');
  assert.equal(await field.isChecked(),!enabled);
  await page.click('#moreHelp label:has(#autoRelease)');
  await page.waitForSelector('#autoRelease:enabled',{state:'attached'});
  assert.equal(await field.isChecked(),enabled);
  await page.click('#guide button.end');
}

for(const file of ['web/index.html','PetitOverlay.html','Windows']){
  test(file+' remembers a disabled update check across reloads and allows manual checks',
    {skip:file==='Windows'&&process.platform!=='win32',timeout:22000},async t=>{
      const desktop=file==='Windows';
      const address=desktop?await hostAddress(t):local(file);
      const page=await browser.newPage({viewport:{width:1280,height:824}});
      t.after(()=>page.close());
      page.setDefaultTimeout(5000);
      let calls=0;
      await page.route(/^https?:\/\//,route=>{
        const url=route.request().url();
        if(desktop&&url.startsWith(address))return route.continue();
        if(url!==endpoint)return route.abort();
        calls++;
        return route.fulfill({status:404,headers:{'Access-Control-Allow-Origin':'*'},json:{}});
      });
      const status=s=>page.waitForSelector('#releaseInfo[data-state="'+s+'"]',{state:'attached'});
      const response=await page.goto(address);
      await status('unpublished');
      if(desktop){
        const headers=response.headers();
        const scripts=headers['content-security-policy'].split(';').find(d=>d.trim().startsWith('script-src '));
        assert.match(scripts,/'sha256-/);
        assert.doesNotMatch(scripts,/unsafe-inline/);
        assert.equal(headers['referrer-policy'],'no-referrer');
        assert.equal(await page.locator('meta[name=referrer]').getAttribute('content'),'no-referrer');
        assert.equal(await page.locator('meta[http-equiv="Content-Security-Policy" i]').count(),0);
        // Saving settings while this tab owns the overlay must use its identity.
        await page.click('#live');
        await page.waitForFunction(()=>document.getElementById('hoststate').textContent==='위치 조정 중');
      }
      await setAutomatic(page,false);
      await status('manual');
      await page.reload();
      await status('manual');
      assert.equal(await page.isChecked('#autoRelease'),false);
      assert.equal(calls,1);
      for(const lang of ['en','ja','zh-CN','zh-TW','ko']){
        await page.selectOption('#language',lang);
        if(lang!=='ko'){
          assert.doesNotMatch(await page.innerText('#releaseInfo'),/[가-힣]/);
          assert.doesNotMatch(await page.locator('#moreHelp label').textContent(),/[가-힣]/);
        }
      }
      assert.equal(calls,1);
      await page.click('#checkRelease');
      await status('unpublished');
      assert.equal(calls,2);
      await page.reload();await status('manual');
      assert.equal(calls,2);
      await setAutomatic(page,true);
      await status('unpublished');
      assert.equal(calls,3);
      await page.reload();await status('unpublished');
      assert.equal(calls,4);
    });
}

test('turning off startup checks cancels a pending request and keeps local controls usable',{timeout:13000},async t=>{
  const page=await browser.newPage();
  t.after(()=>page.close());
  page.setDefaultTimeout(5000);
  const pending=Promise.withResolvers();
  await page.route(endpoint,route=>{pending.resolve(route)});
  await page.goto(local('PetitOverlay.html'));
  const route=await pending.promise;
  const stopped=page.waitForEvent('requestfailed',r=>r.url()===endpoint);
  await setAutomatic(page,false);
  await stopped;
  await route.abort().catch(()=>{});
  assert.equal(await page.getAttribute('#releaseInfo','data-state'),'manual');
  assert.equal(await page.isEnabled('#checkRelease'),true);
  await page.click('#create');
  assert.equal(await page.isVisible('#newDialog'),true);
});

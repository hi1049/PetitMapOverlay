// Run with node tests/freeze-ui.cjs. Only a synthetic canvas is shared.
'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const app=pathToFileURL(path.resolve(__dirname,'../web/index.html')).href;
let browser;
before(async()=>{browser=await chromium.launch({headless:true,channel:process.env.QA_BROWSER||'msedge'})});
after(async()=>{await browser?.close()});

function mockShare(){
  navigator.mediaDevices.getDisplayMedia=async()=>{
    const canvas=document.createElement('canvas');
    canvas.width=960;canvas.height=640;
    const pen=canvas.getContext('2d',{alpha:false});
    window.qaPitch=0;
    function draw(){
      const n=window.qaPitch;
      pen.fillStyle='#7a4060';pen.fillRect(0,0,960,640);
      if(!n)return;
      pen.fillStyle='#fff';
      for(let x=480%n;x<960;x+=n)pen.fillRect(x-1,0,2,640);
      for(let y=320%n;y<640;y+=n)pen.fillRect(0,y-1,960,2);
    }
    draw();
    const stream=canvas.captureStream(15);
    const track=window.qaTrack=stream.getVideoTracks()[0];
    const timer=setInterval(()=>track.readyState==='ended'?clearInterval(timer):draw(),65);
    return stream;
  };
  // Inspect a narrow band beside the centre. Blank video has dark pixels
  // throughout, whereas the first vertical grid line has a known offset.
  window.qaLine=(id,n)=>{
    const el=document.getElementById(id);
    if(!el||el.readyState<2)return false;
    const w=el.videoWidth??el.width,h=el.videoHeight??el.height;
    if(!w||!h)return false;
    const strip=document.createElement('canvas');
    strip.width=6;strip.height=1;
    const ctx=strip.getContext('2d');
    ctx.drawImage(el,(480+n-3)*w/960,337*h/640,6*w/960,h/640,0,0,6,1);
    return ctx.getImageData(0,0,6,1).data.some((v,i)=>i%4===1&&v>155);
  };
}

async function share(page){
  await page.click('#share');
  await page.waitForSelector('#tracker:visible');
  await page.waitForFunction(()=>document.querySelector('#video').readyState>=2);
}
async function grid(page,pitch){
  await page.evaluate(n=>{window.qaPitch=n},pitch);
  await page.waitForFunction(n=>n?window.qaLine('video',n):!window.qaLine('video',0),pitch);
}
async function selectFlower(page){
  await page.click('#center');await page.click('#pickOrigin');
  await page.waitForSelector('#still:visible');
  await page.waitForSelector('#stage.picking');
}
async function point(page,x,y){
  const b=await page.locator('#handles').boundingBox(),k=Math.min(b.width/960,b.height/640);
  await page.mouse.click(b.x+b.width/2+(x-480)*k,b.y+b.height/2+(y-320)*k);
}
async function pitch(page,n){
  await page.waitForFunction(expected=>['pitchX','pitchY'].every(id=>
    Math.abs(document.getElementById(id).valueAsNumber-expected)<1),n,{timeout:6500});
  assert.ok(Math.abs(Number(await page.inputValue('#degrees')))<1);
}
async function videoResumed(page){
  assert.equal(await page.locator('#stage.picking').count(),0);
  assert.equal(await page.getAttribute('#hold','aria-pressed'),'false');
  assert.equal(await page.isVisible('#frameBar'),false);
  assert.equal(await page.isVisible('#still'),false);
  assert.equal(await page.isVisible('#video'),true);
  assert.equal(await page.evaluate(()=>window.qaTrack.readyState),'live');
}
async function closed(page){
  await page.waitForSelector('#share:visible');
  for(const id of ['#still','#video','#tracker','#hold','#frameBar'])assert.equal(await page.isVisible(id),false,id);
  assert.equal(await page.locator('#stage.picking').count(),0);
  assert.equal(await page.isChecked('#tracking'),false);
  assert.equal(await page.evaluate(()=>window.qaTrack.readyState),'ended');
  assert.equal(await page.evaluate(()=>document.querySelector('#video').srcObject),null);
  assert.equal(await page.evaluate(()=>window.qaLine('still',42)),false,'Frozen pixels retained after close');
}

function scenario(name,run,{hideBeforeFocus=false,timed=false}={}){
  test(name,async t=>{
    const context=await browser.newContext({offline:true,viewport:{width:1280,height:824}});
    const errors=[];
    t.after(async()=>{await context.close();assert.deepEqual(errors,[])});
    const game=await context.newPage(),page=await context.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(5000);
    await page.goto(app);await page.waitForSelector('#name:not(:empty)');
    await page.evaluate(mockShare);await share(page);
    // Playwright usually keeps all pages focused. Let Chromium deliver real
    // blur/focus events when switching to the blank stand-in for the game.
    const cdp=await context.newCDPSession(page);
    await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:false});
    if(timed)return run(page,game);
    await game.bringToFront();await page.waitForFunction(()=>!document.hasFocus());
    await grid(page,42);await page.waitForTimeout(1400);
    if(hideBeforeFocus)await grid(page,0);
    await page.bringToFront();await page.waitForFunction(()=>document.hasFocus());
    if(!hideBeforeFocus)await grid(page,0);
    await page.waitForTimeout(350);
    assert.equal(await page.evaluate(()=>window.qaLine('video',42)),false);
    await run(page);
  });
}

scenario('The one-click flower pick holds the selected frame while the live source changes',async page=>{
  await grid(page,42);await page.click('#auto');await pitch(page,42);
  await selectFlower(page);
  await grid(page,61);
  assert.ok(await page.evaluate(()=>window.qaLine('still',42)&&!window.qaLine('still',61)));
  await point(page,438,278);
  await pitch(page,42);await videoResumed(page);
  await page.waitForFunction(()=>{
    const p=document.getElementById('centerPoint').dataset;
    return Math.abs(+p.x-90)<.05&&Math.abs(+p.y-82)<.05;
  });
  await page.waitForFunction(()=>window.qaLine('video',61));
},{timed:true});

scenario('Auto recovers a grid lost just before focus returns, then tracking reads fresh video',async page=>{
  await page.click('#auto');await pitch(page,42);await videoResumed(page);
  await page.check('#tracking');
  await grid(page,57);await pitch(page,57);
  assert.equal(await page.isChecked('#tracking'),true);
  await page.click('#clear');await closed(page);
},{hideBeforeFocus:true});

scenario('An available live grid takes priority over older frames',async page=>{
  await grid(page,57);
  await page.click('#auto');await pitch(page,57);await videoResumed(page);
});

scenario('A new stream of the same dimensions never inherits the last pitch',async page=>{
  await grid(page,40);await page.click('#auto');await pitch(page,40);
  await page.check('#tracking');await page.click('#clear');await closed(page);
  // Closing the preview alone preserves its final pose for offline use.
  await pitch(page,40);
  await share(page);await grid(page,20);
  await page.check('#tracking');await pitch(page,20);
  assert.ok(await page.isChecked('#tracking'));
  assert.match(await page.innerText('#notice'),/격자 크기에 맞춰/);
  await page.click('#clear');await share(page);
  await page.click('#tracking');
  assert.equal(await page.isChecked('#tracking'),false);
  assert.match(await page.innerText('#notice'),/격자를 찾지 못했/);
},{timed:true});

scenario('A stale play rejection cannot close a newly selected stream',async page=>{
  await page.click('#clear');await closed(page);
  await page.evaluate(()=>{
    const video=document.querySelector('#video');
    const play=video.play.bind(video);
    video.play=()=>{
      video.play=play;
      return new Promise((resolve,reject)=>{window.qaRejectPlay=reject});
    };
  });
  await page.click('#share');await page.waitForFunction(()=>!!window.qaRejectPlay);
  await page.click('#clear');await closed(page);
  await share(page);
  await page.evaluate(()=>window.qaRejectPlay(new DOMException('source replaced','AbortError')));
  await videoResumed(page);
  await page.click('#clear');await closed(page);
},{timed:true});

scenario('The picker opened by Share and Auto cannot race the next selection',async page=>{
  await page.click('#clear');await closed(page);
  await page.evaluate(()=>{
    const getStream=navigator.mediaDevices.getDisplayMedia;
    window.qaCalls=0;
    navigator.mediaDevices.getDisplayMedia=async()=>{
      if(++window.qaCalls>1)return getStream();
      const deferred=await getStream();
      window.qaOld=deferred.getVideoTracks()[0];
      return new Promise(resolve=>{window.qaLate=()=>resolve(deferred)});
    };
  });
  await page.click('#share');await page.waitForFunction(()=>!!window.qaLate);
  await page.click('#auto');assert.equal(await page.evaluate(()=>window.qaCalls),1);
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));
  await share(page);
  await page.evaluate(()=>window.qaLate());
  await page.waitForFunction(()=>window.qaOld.readyState==='ended');
  await videoResumed(page);
  assert.ok(await page.evaluate(()=>document.querySelector('#video').srcObject.getVideoTracks()[0]===window.qaTrack));
  await page.click('#clear');await closed(page);
},{timed:true});

scenario('Esc resumes video and closing during a retry discards the old share',async page=>{
  await page.click('#auto');await pitch(page,42);
  await selectFlower(page);
  await page.keyboard.press('Escape');await videoResumed(page);
  await selectFlower(page);
  await page.click('#clear');await closed(page);
  await share(page);
  const previous=await page.inputValue('#pitchX');
  await page.click('#auto');await page.waitForSelector('#auto:enabled');
  assert.match(await page.innerText('#notice'),/격자를 찾지 못했/);
  assert.equal(await page.inputValue('#pitchX'),previous,'The previous share leaked into a blank source');
  await page.click('#clear');await closed(page);
});

scenario('Stopping the shared track outside the app closes a frozen preview',async page=>{
  await page.click('#auto');await pitch(page,42);
  await selectFlower(page);
  await page.evaluate(()=>{
    // stop() alone intentionally does not fire the browser's ended event.
    window.qaTrack.stop();window.qaTrack.dispatchEvent(new Event('ended'));
  });
  await closed(page);
});

async function timedHold(page,game){
  await page.click('#hold');
  const start=Date.now();
  await game.bringToFront();
  // Edge can repaint an unfocused <video> only once per second. Drive the
  // source by elapsed time, not by the timing of those preview repaints.
  await page.evaluate(()=>{window.qaPitch=42});
  await page.waitForTimeout(Math.max(0,2100-(Date.now()-start)));
  assert.equal(await page.isVisible('#still'),false,'Preview froze before the delay');
  await page.evaluate(()=>{window.qaPitch=57});
  await page.waitForSelector('#still:visible');
  assert.ok(Date.now()-start>=2700,'Preview froze too early');
  await page.bringToFront();await grid(page,0);
  assert.ok(await page.evaluate(()=>window.qaLine('still',57)),'Did not retain the frame at three seconds');
  assert.equal(await page.isDisabled('#newer'),true);
  assert.equal(await page.isEnabled('#older'),true);
  for(let i=0;i<6&&!await page.evaluate(()=>window.qaLine('still',42));i++){
    if(await page.isDisabled('#older'))break;
    await page.click('#older');
  }
  assert.ok(await page.evaluate(()=>window.qaLine('still',42)),'Earlier grid was missing from frame history');
}

scenario('Timed hold lets Auto use an older frame selected from the history',async(page,game)=>{
  await timedHold(page,game);
  await page.click('#auto');await pitch(page,42);await videoResumed(page);
},{timed:true});

scenario('Timed hold lets Auto use the newest frame after browsing',async(page,game)=>{
  await timedHold(page,game);
  for(let i=0;i<6&&await page.isEnabled('#newer');i++)await page.click('#newer');
  assert.equal(await page.isDisabled('#newer'),true);
  assert.ok(await page.evaluate(()=>window.qaLine('still',57)));
  await page.click('#auto');
  await pitch(page,57);await videoResumed(page);
},{timed:true});

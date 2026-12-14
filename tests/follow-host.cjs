// On Windows, run web/build.ps1 -Check, then node tests/follow-host.cjs.
// Only WebHarness.exe (TEST_HOST) is used. No screen capture, global
// shortcuts, visible windows, private images or saved recordings.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {createInterface}=require('node:readline');

// Give the optical flow engine a reproducible, non-periodic surface.
function syntheticWindow(){
  const terrain=document.createElement('canvas'),view=document.createElement('canvas');
  terrain.width=1344;terrain.height=1024;view.width=1024;view.height=704;
  const ground=terrain.getContext('2d'),pen=view.getContext('2d',{alpha:false});
  let seed=37;
  function random(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed*n/4294967296)}
  ground.fillStyle='#54986c';ground.fillRect(0,0,terrain.width,terrain.height);
  for(let i=0;i<2800;i++){
    ground.fillStyle=['#263e34','#f2da79','#674472','#acf2c2'][random(4)];
    ground.fillRect(random(terrain.width),random(terrain.height),6+random(30),6+random(30));
  }
  function draw([x,y,k=1,degrees=0]){
    pen.setTransform(1,0,0,1,view.width/2+x,view.height/2+y);
    pen.rotate(degrees*Math.PI/180);pen.scale(k,k);
    pen.drawImage(terrain,-terrain.width/2,-terrain.height/2);
  }
  draw([0,0]);
  const stream=view.captureStream(15),track=stream.getVideoTracks()[0];
  window.qaTracks=[track];
  const clone=track.clone.bind(track);
  track.clone=()=>{const copy=clone();window.qaTracks.push(copy);return copy};
  navigator.mediaDevices.getDisplayMedia=async options=>{
    window.qaOptions=options;
    return stream;
  };
  window.qaFrame=pose=>{draw(pose);track.requestFrame()};
}

function near(actual,expected,tolerance,label){
  assert.ok(Math.abs(actual-expected)<tolerance,label+' expected '+expected+' ± '+tolerance+', got '+actual);
}
function offset(now,base,x,y,tolerance=1){
  near(now.originX-base.originX,x,tolerance,'WPF x');
  near(now.originY-base.originY,y,tolerance,'WPF y');
}

async function openHost(t){
  const {chromium}=require('playwright');
  const host=spawn(path.join(__dirname,'WebHarness.exe'),[],{windowsHide:true,stdio:['ignore','pipe','inherit']});
  t.after(()=>{if(host.exitCode===null)host.kill()});
  const lines=createInterface({input:host.stdout});
  const address=await new Promise((resolve,reject)=>{
    host.once('error',reject);
    host.once('exit',code=>reject(Error('TEST_HOST exited '+code)));
    lines.once('line',resolve);
  });
  assert.match(address,/^http:\/\/127\.0\.0\.1:\d+\//);
  const port=Number(new URL(address).port);
  assert.ok(port>=49152&&port<=65535,'Use a browser-compatible dynamic port');
  const browser=await chromium.launch({headless:true,channel:process.env.QA_BROWSER||'msedge'});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1280,height:824}});
  await page.route('https://api.github.com/**',route=>route.abort());
  page.setDefaultTimeout(5000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  t.after(()=>assert.deepEqual(errors,[]));
  await page.goto(address);
  await page.waitForFunction(()=>document.querySelector('#hoststate').textContent==='연결됨');
  await page.evaluate(syntheticWindow);
  return {host,address,page};
}

async function checkClosed(page){
  await page.waitForFunction(()=>window.qaTracks.every(track=>track.readyState==='ended'));
  assert.equal(await page.isChecked('#tracking'),false);
  assert.equal(await page.isVisible('#tracker'),false);
  assert.equal(await page.isVisible('#frameBar'),false);
  assert.ok(await page.evaluate(()=>!document.querySelector('#video').srcObject&&document.querySelector('#still').width===0));
}

test('Browser camera motion reaches WPF and preserves a manual alignment on relock',
  {skip:process.platform!=='win32',timeout:35000},async t=>{
  const {host,address,page}=await openHost(t);
  const commands=[];
  let tab;
  page.on('request',r=>{if(r.url()===address+'cmd'){
    tab=r.headers()['x-petit-tab'];commands.push(r.postData());
  }});
  await page.click('#share');await page.waitForSelector('#tracker:visible');
  const options=await page.evaluate(()=>window.qaOptions);
  assert.equal(options.video.displaySurface,'window');assert.equal(options.audio,false);
  await page.fill('#pitchX','48');await page.fill('#pitchY','48');await page.fill('#degrees','0');
  await page.click('#apply');

  const read=async response=>{
    const data=await response.json();
    assert.equal(data.error,undefined);assert.equal(data.alignError,null);
    assert.equal(data.outOfView,false);
    return data;
  };
  const receive=command=>page.waitForResponse(r=>r.url()===address+'cmd'&&r.request().postData().startsWith(command));
  async function toggle(command){
    const [reply]=await Promise.all([receive(command),page.click('#live')]);
    const state=await read(reply);
    assert.equal(state.locked,command==='lock');
    return state;
  }
  async function pan(...pose){
    const [reply]=await Promise.all([receive('follow '),page.evaluate(p=>window.qaFrame(p),pose)]);
    return read(reply);
  }
  async function send(body){
    const result=await page.evaluate(async ([cmd,tab])=>(await fetch('./cmd',{method:'POST',headers:{'X-Petit-Tab':tab},body:cmd})).json(),[body,tab]);
    assert.equal(result.error,undefined);
    return result;
  }
  const initial=await toggle('lock'),base=initial.metrics;
  assert.equal(initial.keys,false);assert.equal(initial.gridKey,false);
  assert.ok(Number.isFinite(base.originX),'Rebuild WebHarness.exe with web/build.ps1 -Check');
  assert.equal(base.px,48);assert.equal(base.py,48);
  await page.check('#tracking');
  const start=commands.length;
  for(const i of [1,2,3,4,5,6,5,4,3,2,1,0]){
    const moved=await pan(i*12,-i*8);
    assert.ok(moved.locked&&!moved.adjusted);
    offset(moved.metrics,base,i*12,-i*8);
  }

  // Move the real overlay through its existing local command while unlocked.
  // The next camera frame must neither interrupt the edit nor move it on lock.
  await toggle('edit');
  const hand=(await send('shift 0.75 -0.5')).metrics;
  offset(hand,base,36,-24);
  const editing=await pan(12,8);
  assert.equal(editing.locked,false);offset(editing.metrics,hand,0,0,.01);
  const locked=await toggle('lock');
  assert.ok(locked.adjusted);offset(locked.metrics,hand,0,0,.01);
  for(const i of [1,2,3,4,3,2,1,0]){
    const moved=await pan(12-i*16,8+i*8);
    assert.ok(moved.locked&&moved.adjusted);
    offset(moved.metrics,hand,-i*16,i*8);
  }
  const zoomed=await pan(12,8,1.04,1);
  assert.ok(zoomed.adjusted);
  near(zoomed.metrics.px,48*1.04,.2,'zoom x');
  near(zoomed.metrics.py,48*1.04,.2,'zoom y');
  near(zoomed.metrics.angle,1,.2,'rotation');
  const updates=commands.slice(start);
  assert.ok(!updates.some(s=>s.startsWith('grid ')),'A grid reset interrupted tracking');
  const follows=updates.filter(s=>s.startsWith('follow '));
  assert.ok(follows.length>=22);
  await page.uncheck('#tracking');
  // Replaying the last tracked pose as an absolute grid must clear the
  // correction. Its difference from the corrected pose rotates and scales.
  const reset=await send(follows.at(-1).replace('follow ','grid '));
  assert.equal(reset.adjusted,false);
  const k=reset.metrics.px/48,r=reset.metrics.angle*Math.PI/180;
  const dx=36-12,dy=-24-8; // Manual offset minus camera motion during the edit.
  offset(zoomed.metrics,reset.metrics,k*(dx*Math.cos(r)-dy*Math.sin(r)),k*(dx*Math.sin(r)+dy*Math.cos(r)));
  t.diagnostic(follows.length+' live commands validated in the hidden WPF host');

  // A clipped map has a WPF-only drag hint. A language switch must update
  // this already open editing view without changing its measured position.
  await send('grid 160 160 0 0 84.5 70.5 512 352 1024 704');
  const large=await toggle('edit');
  assert.equal(large.metrics.cropped,true);
  for(const [language,hint] of [['en','Right-click'],['ja','右クリック'],['zh-CN','右键'],['zh-TW','右鍵'],['ko','우클릭']]){
    const [response]=await Promise.all([receive('lang '+language),page.selectOption('#language',language)]);
    const updated=await read(response);
    assert.equal(updated.locked,false);
    assert.ok(updated.metrics.editingHint.includes(hint),language);
    offset(updated.metrics,large.metrics,0,0,.01);
  }
  await toggle('lock');
  await page.click('[data-snap="8"]');
  const [crop]=await Promise.all([receive('grid '),page.click('#mini')]);
  const small=await read(crop);
  assert.equal(small.metrics.cols,8);assert.equal(small.metrics.rows,8);
  for(const [degrees,perspective] of [[0,0],[13,.0003]]){
    const pose=(x,y)=>'48 48 '+degrees+' 0 '+x+' '+y+' 512 352 1024 704 '+perspective;
    const origin=await send('grid '+pose(4,4));
    assert.equal(origin.outOfView,false);
    for(const [x,y] of [[-512,4],[512,4],[4,-512],[4,512]]){
      const away=await send('follow '+pose(x,y));
      assert.ok(away.outOfView&&away.locked,'8×8 sheet should hide outside its reference monitor');
      offset(away.metrics,origin.metrics,0,0,.01);
      const back=await send('follow '+pose(4,4));
      assert.ok(!back.outOfView&&back.locked);
      offset(back.metrics,origin.metrics,0,0,.01);
    }
  }
  t.diagnostic('Localized editing hints and 8×8 crop return on all four edges, affine and perspective');
  const exited=once(host,'exit');
  // The window must stop sharing even when the helper is slow to acknowledge.
  const unpause=Promise.withResolvers();
  await page.route(address+'cmd',async route=>{
    if(route.request().postData()==='quit')await unpause.promise;
    await route.continue();
  });
  await page.click('#quit');
  try{
    await checkClosed(page);
    assert.equal(await page.isDisabled('#share'),true);
  }finally{unpause.resolve()}
  assert.equal((await exited)[0],0);
});

const desktopOnly={skip:process.platform!=='win32',timeout:16000};
test('Losing the helper stops capture and tracking even behind the game',desktopOnly,async t=>{
  const {host,address,page}=await openHost(t);
  await page.click('#share');await page.waitForSelector('#tracker:visible');
  await page.click('#apply');await page.check('#tracking');
  const heartbeat=page.waitForResponse(r=>r.url()===address+'state');
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await heartbeat;
  assert.equal(await page.isChecked('#tracking'),true);
  assert.ok(await page.evaluate(()=>window.qaTracks.every(track=>track.readyState==='live')));
  host.kill();
  await page.waitForFunction(()=>document.querySelector('#hoststate').textContent==='연결 종료됨');
  await checkClosed(page);
});

test('A timed-out local connection drops the frozen preview and recent frames',desktopOnly,async t=>{
  const {page}=await openHost(t);
  await page.click('#share');await page.waitForSelector('#tracker:visible');
  await page.click('#center');await page.click('#pickOrigin');await page.waitForSelector('#still:visible');
  await page.evaluate(()=>{
    const fetch=window.fetch;
    window.fetch=(url,...args)=>url==='./state'
      ?Promise.reject(new DOMException('test timeout','TimeoutError')):fetch(url,...args);
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForFunction(()=>document.querySelector('#hoststate').textContent==='연결 종료됨');
  await checkClosed(page);
});

test('A window selected after the helper closed is immediately released',desktopOnly,async t=>{
  const {host,page}=await openHost(t);
  await page.evaluate(()=>{
    const capture=navigator.mediaDevices.getDisplayMedia;
    navigator.mediaDevices.getDisplayMedia=()=>new Promise(resolve=>{
      window.qaAccept=()=>resolve(capture());
    });
  });
  await page.click('#share');
  await page.waitForFunction(()=>!!window.qaAccept);
  host.kill();
  await page.waitForFunction(()=>document.querySelector('#hoststate').textContent==='연결 종료됨');
  await page.evaluate(()=>window.qaAccept());
  await checkClosed(page);
  assert.equal(await page.isEnabled('#share'),true);
});

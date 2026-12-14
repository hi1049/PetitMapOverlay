// Set TRACK_QA to the private 1922 × 1232 river-tool PNG, then run
// node tests/follow-ui.cjs. No screen picker, recordings or snapshots.
'use strict';
const {test, before, after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const fixture=process.env.TRACK_QA;
const app=pathToFileURL(path.resolve(__dirname,'../web/index.html')).href;
let browser, source;
before(async()=>{
  if(!fixture)return;
  source='data:image/png;base64,'+fs.readFileSync(fixture,'base64');
  browser=await require('playwright').chromium.launch({headless:true,channel:process.env.QA_BROWSER||'msedge'});
});
after(async()=>{await browser?.close()});

async function mockWindow(src){
  const img=new Image();
  img.src=src;await img.decode();
  if(img.width!==1922||img.height!==1232)throw Error('Expected 1922 × 1232 river-tool fixture');
  const canvas=document.createElement('canvas');
  canvas.width=img.width;canvas.height=img.height;
  const pen=canvas.getContext('2d',{alpha:false});
  // Mask off the title bar, toolbars, right-hand controls and a margin so
  // none of the controls is duplicated during a ±100 px camera movement.
  const terrain=new Path2D('M106 292 H700 V135 H1500 V300 H1610 V380 H1690 V992 H1380 V1098 H725 V992 H106 Z');
  function paint(x,y,cursor){
    if(x===null){pen.fillRect(0,0,canvas.width,canvas.height);return}
    pen.drawImage(img,0,0);
    pen.save();pen.clip(terrain);
    pen.drawImage(img,x,y);
    // Separate the red tool marker from the terrain using the adjacent grid cell.
    pen.drawImage(img,365,740,70,69,433+x,740+y,70,69);
    pen.restore();
    pen.drawImage(img,433,740,70,69,433+cursor[0],740+cursor[1],70,69);
  }
  paint(0,0,[0,0]);
  const stream=canvas.captureStream(15),track=stream.getVideoTracks()[0];
  const settings=track.getSettings.bind(track);
  track.getSettings=()=>({...settings(),displaySurface:'window'});
  navigator.mediaDevices.getDisplayMedia=async options=>{
    window.qaOptions=options;
    return stream;
  };
  window.qaTrack=track;
  window.qaFrame=async ([x,y,cursor=[0,0]])=>{
    const video=document.querySelector('#video');
    const next=new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('No frame from mock window')),2000);
      video.requestVideoFrameCallback(()=>{clearTimeout(timer);resolve()});
    });
    paint(x,y,cursor);track.requestFrame();await next;
  };
}

const read=page=>page.evaluate(()=>{
  const {state,x,y}=document.querySelector('#trackState').dataset;
  return {state,x:Number(x),y:Number(y)};
});
async function frame(page,...coordinates){
  // Match the 15 fps requested by the preview, even on a fast headless GPU.
  await Promise.all([page.evaluate(args=>window.qaFrame(args),coordinates),page.waitForTimeout(67)]);
}
function check(actual,x,y,tolerance){
  const error=Math.hypot(actual.x-x,actual.y-y);
  assert.ok(error<=tolerance,`Expected (${x}, ${y}) ± ${tolerance} source px, got ${JSON.stringify(actual)}`);
  return error;
}
// Test the map itself as well as the tracking readout. A known point inside
// a cell should report the same map coordinates after translating the preview.
async function cell(page,dx=0,dy=0){
  const b=await page.locator('#handles').boundingBox();
  const k=Math.min(b.width/1922,b.height/1232);
  await page.mouse.move(b.x+b.width/2+(539+dx-961)*k,b.y+b.height/2+(640+dy-616)*k);
  const label=await page.innerText('#cursor');
  assert.match(label,/X\s+\d+\s+Y\s+\d+/);
  return label;
}
function scenario(name,run){
  test(name,{skip:!fixture&&'Set TRACK_QA to the private river-tool PNG'},async t=>{
    const page=await browser.newPage({viewport:{width:1280,height:824},offline:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    t.after(async()=>{await page.close();assert.deepEqual(errors,[])});
    page.setDefaultTimeout(5000);
    await page.goto(app);await page.waitForSelector('#name:not(:empty)');
    await page.evaluate(mockWindow,source);
    await page.click('#share');await page.waitForSelector('#tracker:visible');
    const options=await page.evaluate(()=>window.qaOptions);
    assert.equal(options.video.displaySurface,'window');
    assert.equal(options.audio,false);
    await page.click('#auto');
    for(const id of ['#pitchX','#pitchY'])assert.ok(Math.abs(Number(await page.inputValue(id))-67)<2,'auto '+id);
    await page.check('#tracking');
    await frame(page,0,0);
    const initial=await read(page);
    assert.match(initial.state,/^(watch|live)$/);check(initial,0,0,1);
    await run(page,t);
  });
}

scenario('Stationary view and moving tool marker do not shift the overlay',async(page,t)=>{
  const anchor=await cell(page);
  let drift=0;
  for(const cursor of [[0,0],[0,0],[0,0],[67,0],[134,-67],[67,-134],[-134,-67],[0,67],[0,0],[0,0]]){
    await frame(page,0,0,cursor);
    const current=await read(page);
    assert.notEqual(current.state,'off');
    drift=Math.max(drift,check(current,0,0,1));
  }
  assert.equal(await cell(page),anchor);
  t.diagnostic('Peak drift '+drift.toFixed(2)+' source px');
});

scenario('Camera pans follow terrain in both axes and return without accumulating error',async(page,t)=>{
  const anchor=await cell(page);
  let x=0,y=0,live=false;
  // First a single 100 px jump, then smaller displacements and two returns.
  for(const [targetX,targetY,steps] of [[100,0,1],[-100,100,10],[0,0,5],[50,-100,5],[-50,100,10],[0,0,5]]){
    for(let i=1;i<=steps;i++){
      await frame(page,x+(targetX-x)*i/steps,y+(targetY-y)*i/steps);
      if((await read(page)).state==='live')live=true;
    }
    x=targetX;y=targetY;
    await frame(page,x,y);
    const current=await read(page);
    t.diagnostic(`(${x}, ${y}) → (${current.x}, ${current.y}) source px`);
    check(current,x,y,x||y?5:3);
    assert.match(current.state,/^(live|watch)$/);
    assert.equal(await cell(page,x,y),anchor,'The map did not follow the preview');
    if(x||y)assert.notEqual(await cell(page),anchor,'The map stayed fixed at the original location');
  }
  assert.ok(live,'Tracking never reported live motion');
});

scenario('A blank window holds the last position and tracking resumes when the terrain returns',async page=>{
  await frame(page,40,0);await frame(page,40,0);
  check(await read(page),40,0,3);
  const anchor=await cell(page,40,0);
  await frame(page,null);await frame(page,null);
  const lost=await read(page);
  assert.equal(lost.state,'lost');check(lost,40,0,3);
  assert.equal(await cell(page,40,0),anchor);
  await frame(page,40,0);await frame(page,40,0);
  await frame(page,60,-10);await frame(page,60,-10);
  const resumed=await read(page);
  assert.equal(resumed.state,'live');check(resumed,60,-10,3);
  assert.equal(await cell(page,60,-10),anchor);
});

scenario('Unchecking tracking freezes the map while the window keeps playing',async page=>{
  await page.uncheck('#tracking');
  const stopped=await read(page),anchor=await cell(page);
  assert.equal(stopped.state,'off');
  for(let x=20;x<=100;x+=20)await frame(page,x,0);
  assert.equal(await page.evaluate(()=>window.qaTrack.readyState),'live');
  assert.deepEqual(await read(page),stopped);
  assert.equal(await cell(page),anchor);
});

scenario('Closing the background cancels tracking and ends the video track',async page=>{
  await frame(page,-20,10);
  await page.click('#clear');
  const stopped=await read(page);
  assert.equal(stopped.state,'off');
  assert.equal(await page.isChecked('#tracking'),false);
  assert.equal(await page.isVisible('#tracker'),false);
  assert.equal(await page.isVisible('#video'),false);
  assert.equal(await page.evaluate(()=>window.qaTrack.readyState),'ended');
  assert.equal(await page.evaluate(()=>document.querySelector('#video').srcObject),null);
  await page.waitForTimeout(400);
  assert.deepEqual(await read(page),stopped,'Late callback changed state after closing');
});

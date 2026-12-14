// Run node tests/center-ui.cjs. No desktop host, real capture or image files.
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

function mockWindow(){
  function canvas(w,h){
    const c=document.createElement('canvas');
    c.width=w;c.height=h;return c;
  }
  const terrain=canvas(1120,800),ctx=terrain.getContext('2d');
  ctx.fillStyle='#524562';ctx.fillRect(0,0,1120,800);
  // Distinct terrain features for motion detection. The closest grid crossing
  // to the centre of the 960 × 640 crop is (493, 313), not (480, 320).
  let seed=1234;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<700;i++){
    ctx.fillStyle=i%2?'#24926f':'#bd7453';
    ctx.beginPath();ctx.arc(random()*1120,random()*800,3+random()*10,0,2*Math.PI);ctx.fill();
  }
  ctx.fillStyle='#fff';
  for(let x=13;x<1120;x+=40)ctx.fillRect(x-1,0,2,800);
  for(let y=33;y<800;y+=40)ctx.fillRect(0,y-1,1120,2);
  const surface=canvas(960,640),pen=surface.getContext('2d');
  window.qaPan=[0,0];
  function draw(){pen.drawImage(terrain,window.qaPan[0]-80,window.qaPan[1]-80)}
  draw();
  const stream=surface.captureStream(15),track=stream.getVideoTracks()[0];
  const timer=setInterval(()=>track.readyState==='ended'?clearInterval(timer):draw(),67);
  navigator.mediaDevices.getDisplayMedia=async()=>stream;
}

// Approximate the plaza's concentric colour bands and seams in a video.
// Moving the pattern well beyond a cell triggers absolute re-registration.
function mockFlower(){
  const canvas=document.createElement('canvas');
  const w=canvas.width=512,h=canvas.height=328;
  const ctx=canvas.getContext('2d'),image=ctx.createImageData(w,h);
  const teal=[74,145,139],warm=[185,145,109],stone=[160,169,173];
  window.qaFlower=([x,y])=>{
    for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k+=4){
      const v=(j+.5-y)/22.5,u=(i+.5-x)/23.3-(x-w/2)*.00042*v;
      const z=1+v*23.3*.00042,r=Math.hypot(u/z,v/z-.125);
      const colour=r<1.11||r>1.7&&r<2.39&&Math.cos(8*Math.atan2(v,u))>=-.85?warm:
        r>2.74&&r<3.15?stone:teal;
      image.data.set(colour,k);image.data[k+3]=255;
    }
  };
  window.qaFlower([245,127]);
  const draw=()=>ctx.putImageData(image,0,0);
  draw();
  const stream=canvas.captureStream(15);
  const timer=setInterval(()=>stream.active?draw():clearInterval(timer),67);
  navigator.mediaDevices.getDisplayMedia=async()=>stream;
}

async function setup(t,{share=false,flower=false,dpr=1,world='hexia'}={}){
  const page=await browser.newPage({offline:true,viewport:{width:1280,height:824},deviceScaleFactor:dpr});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  t.after(async()=>{await page.close();assert.deepEqual(errors,[])});
  page.setDefaultTimeout(4500);
  await page.goto(app);await page.waitForSelector('#name:not(:empty)');
  assert.match(await page.innerText('#name'),/Hexia/);
  if(world==='tafa')await page.click('[data-world=tafa]');
  if(share||flower){
    await page.evaluate(flower?mockFlower:mockWindow);
    await page.click('#auto');await page.waitForSelector('#tracker:visible');
    await page.waitForSelector('#auto:enabled');
    if(flower){await checkCenter(page,89.47,82.62,.12);return page}
    for(const id of ['#pitchX','#pitchY'])assert.ok(Math.abs(Number(await page.inputValue(id))-40)<.5,id);
    await page.check('#tracking');
  }else{
    await page.fill('#pitchX','40');await page.fill('#pitchY','40');await page.fill('#degrees','0');
    await page.click('#apply');
  }
  return page;
}
async function pick(page){
  await page.click('#center');await page.waitForSelector('#centerDialog:visible');
  assert.equal(await page.locator('#originPreset, #pinMiddle, #plazaFit, #mark, #centerDialog input').count(),0);
  assert.match(await page.innerText('#centerDialog'),/광장 꽃무늬 중심/);
  await page.click('#pickOrigin');
  await page.waitForSelector('#stage.picking');
  assert.equal(await page.isVisible('#centerDialog'),false);
}
async function pin(page,dx=0,dy=0){
  await pick(page);
  await page.mouse.click(...await point(page,dx,dy));
  await page.waitForSelector('#stage.picking',{state:'detached'});
}
async function checkCenter(page,x,y,tolerance=.01){
  await page.waitForSelector('#centerPoint:visible');
  const read=()=>page.locator('#centerPoint').evaluate(el=>[Number(el.dataset.x),Number(el.dataset.y)]);
  let pair;
  for(let i=0;i<40;i++){
    pair=await read();
    if(Math.hypot(pair[0]-x,pair[1]-y)<=tolerance)return;
    await page.waitForTimeout(40);
  }
  assert.fail(`Expected centre (${x}, ${y}) ± ${tolerance} cells, got (${pair})`);
}
// Interpret offsets as source pixels, accounting for both display density
// and the letterboxing of a shared video inside the preview.
async function point(page,dx,dy){
  return page.locator('#handles').evaluate((el,[dx,dy])=>{
    const rect=el.getBoundingClientRect(),video=document.querySelector('#video');
    const k=video.videoWidth?Math.min(el.clientWidth/video.videoWidth,el.clientHeight/video.videoHeight):1/devicePixelRatio;
    return [rect.x+el.clientWidth/2+dx*k,rect.y+el.clientHeight/2+dy*k];
  },[dx,dy]);
}
async function checkCell(page,dx,dy,x,y){
  await page.mouse.move(...await point(page,dx,dy));
  assert.deepEqual((await page.innerText('#cursor')).match(/-?\d+/g)?.map(Number),[x,y]);
}
async function checkLive(page){
  assert.equal(await page.isVisible('#still'),false);
  assert.equal(await page.isChecked('#tracking'),true);
  await page.waitForSelector('#trackState[data-state="live"]',{state:'attached'});
}

test('The single flower anchor uses the active furniture or terrain coordinates',async t=>{
  const page=await setup(t);
  assert.match(await page.innerText('#gridType'),/가구/);
  await pin(page);
  await checkCenter(page,89,81,.03);await checkCell(page,10,10,89,81);
  await page.click('#centerPoint');
  await page.waitForSelector('#centerPoint[aria-pressed="false"]');
  await checkCenter(page,89,81,.03);
  await page.click('#centerPoint');
  await page.waitForSelector('#centerPoint[aria-pressed="true"]');
  await page.click('#gridType');await checkCenter(page,89.5,81.5,.03);
  await checkCell(page,10,10,89,81);
  await pin(page,40,-40);await checkCenter(page,88.5,82.5,.03);
  await page.click('#gridType');await checkCenter(page,88,82,.03);
});

test('A flower pick can be cancelled with Esc or pinned off centre at high DPI',async t=>{
  const page=await setup(t,{dpr:2});
  await checkCenter(page,84,70);
  await pick(page);
  await page.keyboard.press('Escape');
  await page.waitForSelector('#stage.picking',{state:'detached'});
  await checkCenter(page,84,70);
  await pin(page,80,-40);
  await checkCenter(page,87,82,.06);
  await checkCell(page,90,-30,89,81);
});

test('A 90 degree rotation changes the map axes used for a picked point',async t=>{
  const page=await setup(t);
  await page.click('#turn');assert.equal(Number(await page.inputValue('#degrees')),90);
  await pin(page,-40,80);
  await checkCenter(page,87,80,.04);
  await checkCell(page,-50,90,89,81);
});

test('A flower pin at or away from the middle of the shared video resumes tracking',async t=>{
  const page=await setup(t,{share:true});
  await checkLive(page);
  await pin(page);
  await checkCenter(page,89,81,.04);await checkLive(page);
  // The same repeated lattice looks symmetric at a half-cell translation.
  // A successful reverse match should still bring the crosshair back home.
  await page.evaluate(()=>{window.qaPan=[20,-20]});
  await checkCenter(page,88.5,81.5,.06);
  await page.evaluate(()=>{window.qaPan=[0,0]});
  await checkCenter(page,89,81,.06);
  await page.evaluate(()=>{window.qaPan=[12,-16]});
  await checkCenter(page,88.7,81.4,.06);
  await pick(page);
  // A click in the left margin of the contained video is not a map point.
  await page.mouse.click(...await point(page,-500,0));
  assert.equal(await page.isVisible('#stage.picking'),true);
  await page.keyboard.press('Escape');
  await checkLive(page);await checkCenter(page,88.7,81.4,.06);
  await pick(page);
  assert.equal(await page.isVisible('#still'),true);
  await page.mouse.click(...await point(page,80,40));
  await checkCenter(page,87,80,.06);await checkLive(page);
  await checkCell(page,90,50,89,81);
  await page.evaluate(()=>{window.qaPan=[-4,-4]});
  await checkCenter(page,87.4,79.7,.08);
  await page.click('#clear');
});

test('Taffeh: Auto opens sharing, a single flower click anchors the sheet, then Tracking starts',async t=>{
  const page=await setup(t,{flower:true,world:'tafa'});
  assert.match(await page.innerText('#name'),/Taffeh/);
  await pin(page,245-256,127-164);
  await checkCenter(page,89.47,82.62,.15);
  await checkCell(page,245-256+6,127-164+6,89,81);
  assert.equal(await page.isChecked('#tracking'),false);
  await page.check('#tracking');await checkLive(page);
  await page.click('#clear');
});

// Reach edge positions using the same flower pin and mini-map arrow keys as
// the user. A quarter-cell offset keeps the return trip clear of rounding.
async function visitEdge(page,x,y){
  await pin(page,-40*(x%1),-40*(y%1));
  await page.focus('#mini');
  for(const [delta,negative,positive] of [[Math.floor(x)-89,'Left','Right'],[Math.floor(y)-81,'Up','Down']]){
    const key='Arrow'+(delta<0?negative:positive);
    for(let n=Math.abs(delta);n>0;n-=n>=16?16:1)await page.keyboard.press((n>=16?'Shift+':'')+key);
  }
  await checkLive(page);await checkCenter(page,x,y,.05);
}

test('A pan past each map edge holds the visible guide and returns without losing cells',async t=>{
  const page=await setup(t,{share:true});
  const pan=(x,y)=>page.evaluate(v=>window.qaPan=v,[x,y]);
  for(const [x,y,dx,dy] of [[24,139.25,0,-40],[0,60,40,0],[168.25,44,-40,0],[42,.25,0,40]]){
    await visitEdge(page,x,y);
    await pan(dx,dy);
    await page.waitForSelector('#trackState[data-state="lost"]');
    await pan(dx*2,dy*2);await page.waitForTimeout(220);
    await pan(dx,dy);await page.waitForTimeout(220);
    assert.equal(await page.getAttribute('#trackState','data-state'),'lost');
    await checkCenter(page,x,y,.05);
    await pan(0,0);await checkLive(page);await checkCenter(page,x,y,.05);
    await pan(-dx/2,-dy/2);await checkCenter(page,x+dx/80,y+dy/80,.06);
    await pan(0,0);await checkCenter(page,x,y,.06);
  }
});

test('Ocean margins reveal a pending pan without changing its coordinate system',async t=>{
  const page=await setup(t,{share:true});
  await visitEdge(page,24,139.25);
  await page.evaluate(()=>window.qaPan=[0,-40]);
  await page.waitForSelector('#trackState[data-state="lost"]');
  await page.click('#ocean');await checkLive(page);await checkCenter(page,24,140.25,.05);
  await page.evaluate(()=>window.qaPan=[0,0]);
  await checkCenter(page,24,139.25,.05);
  await page.click('#ocean');await checkCenter(page,24,139.25,.05);
});

test('Perspective tracking integrates a full trip outside the southern boundary',async t=>{
  const page=await setup(t,{flower:true});
  await page.check('#tracking');await checkLive(page);
  // Keep the running perspective tracker while pinning the southern edge.
  // This prevents the flower itself from correcting a discarded movement.
  await page.focus('#mini');
  for(let i=0;i<4;i++)await page.keyboard.press('Shift+ArrowDown');
  await checkCenter(page,89.47,139.5,.12);
  const pan=y=>page.evaluate(y=>window.qaFlower([245,y]),y);
  await pan(103);await page.waitForSelector('#trackState[data-state="lost"]');
  await pan(79);await page.waitForTimeout(240);
  await pan(103);await page.waitForTimeout(240);
  assert.equal(await page.getAttribute('#trackState','data-state'),'lost');
  await pan(127);await checkLive(page);await checkCenter(page,89.47,139.5,.12);
  await pan(151);await checkCenter(page,89.47,138.5,.12);
  await pan(127);await checkCenter(page,89.47,139.5,.12);
});

test('Applying cell sizes preserves the manual pin and depth of a plaza fit',async t=>{
  const page=await setup(t,{flower:true});
  await pin(page);
  await checkCenter(page,89,81,.05);
  const top=-5.9*Number(await page.inputValue('#pitchY'));
  await checkCell(page,7,top,89,74);
  await page.check('#tracking');await checkLive(page);
  await page.uncheck('#tracking');await page.click('#apply');
  await checkCell(page,7,top,89,74);
  await page.check('#tracking');await checkLive(page);
  await page.waitForTimeout(370);await checkCenter(page,89,81,.05);
});

test('preview taps and tiny movements leave automatic flower registration enabled',async t=>{
  const page=await setup(t,{flower:true});
  await page.check('#tracking');await checkLive(page);
  const [x,y]=await point(page,0,0);
  await page.mouse.click(x,y);
  await page.mouse.down();await page.mouse.move(x+1,y-1);await page.mouse.up();
  await page.evaluate(()=>window.qaFlower([112,93]));
  await checkCenter(page,95.18,84.06,.15);
  await page.mouse.move(x,y);await page.mouse.down();
  await page.mouse.move(x+32,y);await page.mouse.move(x,y);await page.mouse.up();
  await page.evaluate(()=>window.qaFlower([245,127]));
  await checkCenter(page,89.47,82.62,.12);
});

test('Switching ocean margins preserves automatic flower registration and motion origin',async t=>{
  const page=await setup(t,{flower:true});
  await page.check('#tracking');await checkLive(page);
  for(let i=0;i<2;i++){
    await page.click('#ocean');await checkCenter(page,89.47,82.62,.12);
    await page.evaluate(()=>window.qaFlower([112,93]));
    await checkCenter(page,95.18,84.06,.15);
    await page.evaluate(()=>window.qaFlower([245,127]));
    await checkCenter(page,89.47,82.62,.12);
    const movement=await page.locator('#trackState').evaluate(el=>Math.hypot(+el.dataset.x,+el.dataset.y));
    assert.ok(movement<2,'unexpected offset after ocean toggle: '+movement);
  }
});

// Optional local calibration checks. No screenshots are saved or packaged.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const files=[process.env.PLAZA_TOP,process.env.PLAZA_BOTTOM];

test('item plaza frames align and reacquire the opposite end after a camera cut',
  {skip:!files.every(Boolean),timeout:28000},async t=>{
  const {chromium}=require('playwright');
  const browser=await chromium.launch({headless:true,channel:process.env.QA_BROWSER||'msedge'});
  t.after(()=>browser.close());
  const page=await browser.newPage({offline:true,viewport:{width:1362,height:930}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL(path.resolve(__dirname,'../PetitOverlay.html')).href);
  await page.evaluate(async sources=>{
    const images=await Promise.all(sources.map(async src=>{const i=new Image();i.src=src;await i.decode();return i}));
    const surface=document.createElement('canvas');
    surface.width=images[0].width;surface.height=images[0].height;
    const pen=surface.getContext('2d');
    window.index=0;
    const redraw=()=>pen.drawImage(images[window.index],0,0);
    redraw();
    const stream=surface.captureStream(15);
    navigator.mediaDevices.getDisplayMedia=async()=>stream;
    const interval=setInterval(()=>stream.active?redraw():clearInterval(interval),67);
  },files.map(f=>'data:image/png;base64,'+fs.readFileSync(f,'base64')));
  await page.click('#auto');await page.waitForSelector('#tracker:visible');
  await page.waitForSelector('#auto:enabled');
  const center=async(x,y)=>{
    await page.waitForFunction(([x,y])=>{
      const d=document.getElementById('centerPoint').dataset;
      return Math.abs(+d.x-x)<.15&&Math.abs(+d.y-y)<.15;
    },[x,y],{timeout:6400});
  };
  const read=()=>page.locator('#centerPoint').textContent();
  t.diagnostic(await page.innerText('#notice')+' '+await read());
  assert.match(await page.innerText('#notice'),/중앙 광장 위쪽/);
  await center(89.24,70.71);
  await page.check('#tracking');
  const preview=await page.locator('#handles').boundingBox();
  const x=preview.x+preview.width/2,y=preview.y+preview.height/2;
  // A click, a trembling click and a drag that returns to the starting
  // point must all leave automatic landmark recovery enabled.
  await page.mouse.click(x,y);
  for(const dx of [1,28]){
    await page.mouse.move(x,y);await page.mouse.down();
    await page.mouse.move(x+dx,y+1);
    if(dx===28)await page.mouse.move(x,y);
    await page.mouse.up();
  }
  await center(89.24,70.71);
  await page.evaluate(()=>{window.index=1});
  await center(89.05,86.55);
  t.diagnostic('After cut '+await read());
  await page.waitForTimeout(1750);
  await center(89.05,86.55);
  // A deliberate move must stay put even when the landmark is visible.
  await page.mouse.move(x,y);await page.mouse.down();
  await page.mouse.move(x+72,y,{steps:4});await page.mouse.up();
  const pinned=await page.locator('#centerPoint').evaluate(el=>+el.dataset.x);
  assert.ok(pinned<88,pinned);
  await page.waitForTimeout(1850);
  assert.ok(Math.abs(+await page.getAttribute('#centerPoint','data-x')-pinned)<.15);
  await page.uncheck('#tracking');await page.click('#auto');
  assert.match(await page.innerText('#notice'),/광장 아래쪽/);
  await page.click('#center');
  assert.match(await page.innerText('#centerDialog'),/광장 꽃무늬 중심/);
  assert.equal(await page.locator('#originPreset, #plazaFit, #pinMiddle, #mark').count(),0);
  await page.click('#pickOrigin');
  await page.waitForSelector('#still:visible');
  const b=await page.locator('#handles').boundingBox(),k=Math.min(b.width/1922,b.height/1232);
  await page.mouse.click(b.x+b.width/2+(955-961)*k,b.y+b.height/2+(260-616)*k);
  await page.waitForSelector('#still',{state:'hidden'});
  await center(89.05,86.55);
  await page.check('#tracking');
  await page.waitForSelector('#trackState[data-state="live"]');
  await center(89.05,86.55);
  await page.click('#clear');
  assert.deepEqual(errors,[]);
});

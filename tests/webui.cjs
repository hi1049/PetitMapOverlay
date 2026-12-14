// Run after web/build.ps1 -Check. Uses Playwright, a private headless browser
// context, a temporary folder for snapshots, and the test-only loopback host.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),url=require('node:url');
const assert=require('node:assert/strict'),{spawn}=require('node:child_process');
require('../web/map.js');
require('../web/terrain.js');
const work=path.resolve(__dirname,'..'),output=fs.mkdtempSync(path.join(os.tmpdir(),'petit-web-'));
const snap=name=>path.join(output,name+'.png');
console.log(output);
async function checkGrid(page){
  // Explicit sizing remains available on letterboxed background images.
  await page.setInputFiles('#imageFile',snap('initial'));
  await page.waitForFunction(()=>document.querySelector('#photo').naturalWidth===1280);
  assert.equal(await page.locator('#mark').count(),0);
  await page.fill('#pitchX','70');await page.fill('#pitchY','53');
  await page.fill('#degrees','0');await page.click('#apply');
  const close=async(id,goal,tol=1)=>{
    const value=Number(await page.inputValue('#'+id));
    assert(Math.abs(value-goal)<tol,id+' = '+value+' expected '+goal+' ± '+tol);
  };
  await close('pitchX',70);await close('pitchY',53);await close('degrees',0);
  await page.click('#turn');await close('degrees',90);await close('pitchX',53);await close('pitchY',70);
  await page.click('#leftTurn');await close('degrees',0);
  await page.click('#clear');await page.click('#fit');
  if(process.env.GRID_QA){
    for(const [file,px,py,angle] of [
      ['water-mode-waterfall.jpg',99.27,70.59,4.42],['cliff-mode-raising-layer.jpg',72.9,74.14,-38.49]]){
      await page.setInputFiles('#imageFile',path.join(process.env.GRID_QA,file));
      await page.waitForFunction(()=>document.querySelector('#photo').naturalWidth>0);
      await page.click('#auto');await page.waitForSelector('#stamp:not([hidden])',{state:'attached'});
      console.log(file,await page.innerText('#stamp'));
      await close('pitchX',px,3);await close('pitchY',py,3);await close('degrees',angle,2);
      await page.click('#clear');await page.click('#fit');
    }
  }
  console.log('PASS rotation and grid scales');
}
// Existing drawings of arbitrary dimensions are still supported via Open.
async function openDrawing(page,name,doc){
  const buffer=Buffer.from(TerrainTools.create(doc).save());
  await page.setInputFiles('#mapFile',{name,mimeType:'application/json',buffer});
  await page.waitForFunction(n=>document.getElementById('name').textContent===n,name);
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
}
async function checkEditing(page){
  await page.click('#create');
  assert.deepEqual(await page.locator('#newForm [data-planet]').evaluateAll(nodes=>nodes.map(n=>n.dataset.planet)),['hexia','tafa']);
  assert.equal(await page.locator('#maxSize, #dimensions, #newW, #newH').count(),0);
  assert.doesNotMatch(await page.innerText('#newDialog'),/빈 도면|256/);
  await page.click('#cancelNew');
  await openDrawing(page,'legacy.petit.json',TerrainTools.blank(256,256));
  await page.click('[data-tab="mountain"]');
  await page.waitForSelector('#brushbar:visible');assert.match(await page.innerText('#meta'),/256 × 256/);
  assert.equal(await page.locator('#planetSwitch [aria-pressed=true]').count(),0);
  await page.fill('#pitchX','64');await page.fill('#pitchY','51');await page.fill('#degrees','-38');
  await page.click('#apply');await page.click('#mini');
  await page.fill('#raise','9');await page.selectOption('#brushSize','1');
  await page.click('#handles');await page.waitForFunction(()=>document.querySelector('#qty').textContent==='최고 9층');
  await page.click('#undo');assert.match(await page.innerText('#qty'),/1층/);
  await page.click('#redo');assert.match(await page.innerText('#qty'),/9층/);
  await page.click('[data-tab="river"]');await page.click('#handles');
  const saved=path.join(output,'working.petit.json');
  const download=page.waitForEvent('download');await page.click('#save');await (await download).saveAs(saved);
  const terrain=JSON.parse(fs.readFileSync(saved,'utf8'));
  assert.equal(terrain.levels.length,65536);
  assert.equal(terrain.levels.filter(h=>h===9).length,9);
  assert.equal(terrain.water.filter(Boolean).length,9);
  await page.click('#confirmSaved');
  await page.setInputFiles('#mapFile',saved);await page.waitForFunction(()=>document.querySelector('#name').textContent==='working.petit.json');
  await page.click('[data-mode=water]');assert.equal(await page.innerText('#qty'),'9칸');
  console.log('PASS 256x256 editing, tilted brush, undo, redo, water and JSON round trip');
}
async function checkDesktop(pc){
  const metrics=async expected=>{
    await pc.waitForFunction(async e=>{
      const {metrics:m}=await(await fetch('./state',{method:'POST'})).json();
      return !!m&&Object.entries(e).every(([key,v])=>Math.abs(v-m[key])<.05);
    },expected,{polling:120,timeout:5500});
  };
  await metrics({cols:169,rows:140,px:102.4,py:68.25,angle:13.5});
  await pc.click('#turn');await metrics({px:68.25,py:102.4,angle:103.5});
  await pc.click('#leftTurn');await metrics({px:102.4,py:68.25,angle:13.5});
  await pc.click('[data-snap="32"]');await pc.click('#mini');
  await metrics({cols:32,rows:32,px:102.4,py:68.25});
  await pc.click('#world');await metrics({cols:169,rows:140,px:102.4,py:68.25});
  await pc.click('#mini');await pc.click('label:has(#numbers)');await pc.waitForTimeout(320);
  await metrics({cols:169,rows:140,px:102.4,py:68.25});
  if(process.env.GRID_QA){
    await pc.setInputFiles('#imageFile',path.join(process.env.GRID_QA,'water-mode-waterfall.jpg'));
    await pc.waitForFunction(()=>document.querySelector('#photo').naturalWidth>0);
    await pc.click('#auto');
    const px=Number(await pc.inputValue('#pitchX')),py=Number(await pc.inputValue('#pitchY')),angle=Number(await pc.inputValue('#degrees'));
    assert(Math.abs(px-99.27)<3&&Math.abs(py-70.59)<3&&Math.abs(angle-4.42)<2);
    await metrics({cols:169,rows:140,px,py,angle});
    await pc.click('#turn');await metrics({px:py,py:px,angle:Number(await pc.inputValue('#degrees'))});
    await pc.click('#leftTurn');await pc.click('#clear');await metrics({px,py,angle});
    console.log('PASS detected screenshot spacing and oblique quarter-turn through Windows local bridge');
  }
  await pc.click('#edit');await pc.selectOption('#brushSize','1');
  await pc.locator('#mini').click({position:{x:78,y:57}});
  await pc.waitForTimeout(250);
  await pc.mouse.move(707,461);await pc.screenshot({path:snap('editing')});
  await pc.click('#edit');
  console.log('PASS real desktop physical cell sizes, angle, focus, region changes, labels');
}
async function run(){
  let runner, address;
  const browser=await chromium.launch({headless:true,channel:process.env.QA_BROWSER||'msedge'});
  const errors=[];
  try{
    const context=await browser.newContext({viewport:{width:1280,height:824},acceptDownloads:true});
    await context.route('https://api.github.com/**',route=>route.abort());
    async function pageAt(link){
      const page=await context.newPage();
      page.setDefaultTimeout(4200);
      page.on('pageerror',e=>{errors.push(String(e));console.error(e)});
      page.on('console',m=>{if(m.type()==='error')console.log('console.error',m.text())});
      await page.goto(link);
      await page.waitForSelector('#name:not(:empty)');await page.waitForTimeout(190);
      return page;
    }
    const page=await pageAt(url.pathToFileURL(path.join(work,'PetitOverlay.html')).href);
    await page.screenshot({path:snap('initial')});
    assert.match(await page.innerText('#name'),/Hexia/);
    assert.match(await page.innerText('#meta'),/169 × 140/);
    await checkGrid(page);await checkEditing(page);
    await page.click('#help');
    const help=await page.innerText('#guide');
    assert.doesNotMatch(help,/3점 보정|광장 세 모서리|256/);
    assert.match(help,/자동 맞춤[\s\S]*중앙 좌표[\s\S]*위치 직접 찍기[\s\S]*자동 추적/);
    await page.click('#moreHelp summary');await page.click('#demo');
    assert.equal(await page.isVisible('#center'),false);
    assert.match(await page.innerText('#name'),/연습 지도/);
    await page.click('#help');
    assert.equal(await page.isVisible('#demo'),false);
    await page.keyboard.press('Escape');
    await page.click('[data-snap="8"]');await page.click('#mini');
    assert.match(await page.innerText('#region'),/8 × 8/);
    await page.click('#all');await page.click('[data-mode="land"]');
    assert.equal(await page.innerText('#qty'),'416칸');
    await page.click('#next');assert.equal(await page.innerText('#qty'),'126칸');
    await page.click('[data-mode="water"]');assert.equal(await page.innerText('#qty'),'60칸');
    await page.click('#next');assert.equal(await page.innerText('#qty'),'2칸');
    await page.click('[data-mode="overview"]');await page.click('label:has(#numbers)');
    const h=page.locator('#handles'), box=await h.boundingBox();
    const k=Math.min((box.width-62)/32,(box.height-115)/24);
    const cornerX=box.x+box.width/2-k*16,cornerY=box.y+(box.height-61)/2+6-k*12;
    await page.mouse.move(cornerX,cornerY);await page.mouse.down();
    await page.mouse.move(cornerX+84,cornerY+65,{steps:5});await page.mouse.up();
    await page.waitForTimeout(140);
    assert.notEqual(await page.innerText('#zoom'),'100%');
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await page.mouse.down();await page.mouse.move(box.x+box.width/2+14,box.y+box.height/2+5);await page.mouse.up();
    await page.click('#turn');await page.click('#larger');
    await page.waitForTimeout(80);
    const percent=await page.innerText('#zoom');assert.notEqual(percent,'100%');
    await page.click('#fit');await page.click('#lock');assert(await page.isDisabled('#larger'));
    await page.click('#lock');
    await openDrawing(page,'export-test.petit.json',PetitMaps.demo());
    await page.setInputFiles('#imageFile',snap('initial'));await page.waitForSelector('#photo:visible');
    const download=page.waitForEvent('download');await page.click('#png');await (await download).saveAs(snap('export'));
    await page.click('#clear');
    await page.evaluate(()=>{
      const surface=document.createElement('canvas');surface.width=960;surface.height=640;
      const pen=surface.getContext('2d');
      window.qaDraw=n=>{
        pen.fillStyle='#7a4060';pen.fillRect(0,0,960,640);
        if(!n)return;
        pen.fillStyle='#fff';
        for(let x=480%n;x<960;x+=n)pen.fillRect(x-1,0,2,640);
        for(let y=320%n;y<640;y+=n)pen.fillRect(0,y-1,960,2);
      };
      qaDraw(0);
      const mock=surface.captureStream(20);
      window.qaFrame=async n=>{
        const v=document.querySelector('#video');
        const ready=new Promise((resolve,reject)=>{
          v.requestVideoFrameCallback(()=>resolve());
          setTimeout(()=>reject(Error('mock video did not refresh')),1600);
        });
        qaDraw(n);
        window.qaTrack.requestFrame();
        await ready;
      };
      window.qaTrack=mock.getVideoTracks()[0];
      navigator.mediaDevices.getDisplayMedia=async()=>mock;
    });
    await page.click('#share');await page.waitForSelector('#video:visible');
    await page.waitForSelector('#tracker:visible');
    await page.click('#auto');assert.match(await page.innerText('#notice'),/찾지 못했/);
    await page.evaluate(()=>qaFrame(42));
    await page.click('#auto');
    assert(Math.abs(+await page.inputValue('#pitchX')-42)<1,await page.innerText('#notice'));
    await page.check('#tracking');
    await page.selectOption('#language','ja');
    assert(await page.isChecked('#tracking'));
    assert.equal(await page.evaluate(()=>window.qaTrack.readyState),'live');
    await page.selectOption('#language','zh-TW');
    assert.equal(await page.getAttribute('#tracking','aria-label'),'自動追蹤');
    assert.match(await page.innerText('#trackState'),/追蹤中|網格追蹤|已就緒|維持位置/);
    assert(await page.isChecked('#tracking'));
    await page.evaluate(()=>qaFrame(57));
    await page.waitForFunction(()=>Math.abs(+document.getElementById('pitchX').value-57)<1,null,{timeout:6500});
    await page.selectOption('#language','ko');
    await page.evaluate(()=>qaFrame(0));await page.waitForTimeout(1900);
    assert(Math.abs(+await page.inputValue('#pitchX')-57)<1);
    await page.click('#clear');assert.equal(await page.evaluate(()=>window.qaTrack.readyState),'ended');
    assert(!await page.isChecked('#tracking'));
    console.log('PASS consent-based synthetic live stream, 42 → 57px detection, hold on missing grid');
    console.log('PASS four-corner warp, synthetic browser-only background and stream cleanup');
    await page.setInputFiles('#mapFile',snap('export'));await page.waitForSelector('#snap[hidden]',{state:'attached'});
    assert(await page.isDisabled('[data-mode="land"]'));assert.equal(await page.innerText('#name'),'export.png');
    await page.setInputFiles('#mapFile',{name:'bad.json',mimeType:'application/json',buffer:Buffer.from('[-2]')});
    await page.waitForFunction(()=>document.getElementById('notice').textContent.includes('JSON'));
    assert.equal(await page.innerText('#name'),'export.png');
    console.log('PASS offline page, 8x8 selection, layers, lock, transforms, download, image load and failed JSON recovery');
    if(process.env.FIX){
      await page.setInputFiles('#mapFile',path.join(process.env.FIX,'hexia-designed-13-r70.json-min.json'));
      await page.waitForFunction(()=>document.getElementById('meta').textContent.includes('169'));
      await page.click('[data-snap="16"]');
      await page.locator('#mini').click({position:{x:196,y:67}});
      assert.match(await page.innerText('#region'),/16 × 16/);
      await page.click('label:has(#numbers)');await page.waitForTimeout(180);
      console.log('PASS real v3 file and selection');
    }
    await openDrawing(page,'mobile.petit.json',PetitMaps.demo());
    await page.setViewportSize({width:390,height:844});
    await page.waitForTimeout(200);await page.screenshot({path:snap('mobile'),fullPage:true});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=390));
    let pipTest=await page.evaluate(()=>!!window.documentPictureInPicture);
    console.log('Document PiP API available',pipTest);
    await page.click('#pip');
    await page.waitForTimeout(320);
    assert.match(await page.innerText('#pip'),/닫기/);await page.click('#pip');
    await page.waitForFunction(()=>document.querySelector('#pip').textContent.includes('열기'));
    console.log('PASS mini window open & close');
    await page.close();
    runner=spawn(path.join(__dirname,'WebHarness.exe'),[],{windowsHide:true,stdio:['ignore','pipe','inherit']});
    address=await new Promise((res,rej)=>{runner.stdout.once('data',buf=>res(buf.toString().trim()));runner.on('error',rej);runner.on('exit',()=>rej(Error('host stopped')))});
    const pc=await pageAt(address);
    await pc.waitForFunction(()=>document.getElementById('hoststate').textContent==='연결됨');
    await pc.screenshot({path:snap('desktop')});
    await pc.selectOption('#language','en');
    await pc.waitForFunction(async()=>(await (await fetch('./state',{method:'POST'})).json()).language==='en');
    assert.equal(await pc.evaluate(async()=>(await (await fetch('./cmd',{method:'POST',body:'lang invalid'})).json()).error),'This language is not supported.');
    await pc.click('[data-world=tafa]');
    await pc.waitForFunction(async()=>(await (await fetch('./state',{method:'POST'})).json()).planet==='tafa');
    assert.equal(await pc.evaluate(async()=>(await (await fetch('./cmd',{method:'POST',body:'planet invalid'})).json()).error),'This planet is not supported.');
    await pc.reload();
    await pc.waitForFunction(()=>document.getElementById('hoststate').textContent==='Connected');
    assert.equal(await pc.inputValue('#language'),'en');
    assert.equal(await pc.innerText('#name'),'Taffeh · Original terrain');
    await pc.selectOption('#language','zh-TW');
    await pc.waitForFunction(async()=>(await (await fetch('./state',{method:'POST'})).json()).language==='zh-TW');
    assert.equal(await pc.evaluate(async()=>(await (await fetch('./cmd',{method:'POST',body:'lang invalid'})).json()).error),'不支援此語言。');
    await pc.reload();
    await pc.waitForFunction(()=>document.getElementById('hoststate').textContent==='已連線');
    assert.equal(await pc.inputValue('#language'),'zh-TW');
    assert.equal(await pc.innerText('#name'),'Taffeh · 初始地形');
    assert.equal(await pc.innerText('#live'),'顯示圖紙');
    await pc.click('[data-world=hexia]');
    await pc.selectOption('#language','ko');
    console.log('PASS Windows language and planet on reload, invalid values rejected');
    await pc.fill('#pitchX','102.4');await pc.fill('#pitchY','68.25');await pc.fill('#degrees','13.5');await pc.click('#apply');
    await pc.click('#live');await pc.waitForFunction(()=>document.getElementById('hoststate').textContent==='클릭 통과');
    await checkDesktop(pc);
    await pc.click('#live');await pc.waitForFunction(()=>document.getElementById('hoststate').textContent==='위치 조정 중');
    await pc.click('#live');await pc.waitForFunction(()=>document.getElementById('hoststate').textContent==='클릭 통과');
    await pc.click('[data-mode="land"]');await pc.waitForTimeout(230);
    await pc.focus('#alpha');await pc.keyboard.press('ArrowLeft');await pc.waitForTimeout(180);
    const state=await pc.evaluate(async()=>await(await fetch('./state',{method:'POST'})).json());
    assert.equal(state.alpha,75);assert(state.locked&&state.visible&&state.hasMap);
    if(process.env.FIRST){
      await pc.click('[data-tab=objects]');
      await pc.setInputFiles('#imageFile',process.env.FIRST);
      await pc.waitForFunction(()=>document.querySelector('#photo').naturalWidth>0);
      await pc.click('#auto');
      await pc.waitForFunction(async()=>{
        const {metrics:m}=await(await fetch('./state',{method:'POST'})).json();
        return m?.objectGrid&&m.cols===208&&m.rows===192&&Math.abs(m.px-67.3)<1;
      });
      await pc.click('[data-tab=river]');
      await pc.waitForFunction(async()=>{
        const {metrics:m}=await(await fetch('./state',{method:'POST'})).json();
        return m?.objectGrid===false&&m.cols===208&&m.rows===192&&Math.abs(m.px-67.3)<1;
      });
      console.log('PASS Windows coast alignment scale, 208x192 area and half-tile grid switching');
    }
    await pc.click('#hideWin');await pc.waitForFunction(()=>document.getElementById('hoststate').textContent==='숨김');
    await pc.click('#quit');await pc.waitForFunction(()=>document.getElementById('hoststate').textContent==='연결 종료됨');
    await pc.waitForTimeout(800);
    assert.equal(runner.exitCode,0);console.log('PASS web → desktop PNG, show, lock, live layer, alpha, hide, quit');
    assert.deepEqual(errors,[]);
  }finally{
    if(runner&&runner.exitCode==null)runner.kill();
    await browser.close();
  }
}
run().catch(e=>{console.error(e);process.exitCode=1});

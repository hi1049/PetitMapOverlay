// Run after web/build.ps1 -Check. Uses isolated Edge/Chrome contexts and a hidden
// WPF test host. No user display, hotkeys or live game are needed.
'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {spawn}=require('node:child_process');
const {createInterface}=require('node:readline');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {legacyPlanet,oldRampMap,newRamp}=require('./legacy-map.cjs');
require('../web/map.js');
require('../web/terrain.js');
const app=pathToFileURL(path.resolve(__dirname,'../PetitOverlay.html')).href;
let browser;
before(async()=>{
  browser=await chromium.launch({channel:process.env.QA_BROWSER||'msedge',headless:true});
  // Keep the headless process alive between isolated contexts on Windows.
  await browser.newPage({offline:true});
});
after(async()=>{await browser?.close()});
async function setup(t,options={}){
  const page=await browser.newPage({offline:true,viewport:{width:1280,height:824},...options});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  t.after(async()=>{await page.close();assert.deepEqual(errors,[])});
  page.setDefaultTimeout(7500);
  await page.goto(app);
  await page.click('#edit');
  return page;
}
const reset=async p=>{await p.click('#resetMap');await p.click('#confirmReset')};
const download=async(p,id)=>{
  const [file]=await Promise.all([p.waitForEvent('download'),p.click(id)]);
  return file;
};
const guarded=p=>p.evaluate(()=>{
  const ev=new Event('beforeunload',{cancelable:true});window.dispatchEvent(ev);
  return ev.defaultPrevented;
});
const openData=async(p,data,name)=>{
  await p.setInputFiles('#mapFile',{name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
  await p.waitForFunction(n=>document.getElementById('name').textContent===n,name);
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
};
const saveData=async(p,button='#save')=>JSON.parse(fs.readFileSync(await(await download(p,button)).path(),'utf8'));
test('legacy planet survives browser import, native download and reload with the format key last',async t=>{
  const p=await setup(t);
  await openData(p,legacyPlanet(),'old.planet');
  const {format,...data}=await saveData(p);
  assert.equal(data.levels[500],3);assert.equal(data.water[990],true);
  await openData(p,{...data,format},'reordered.petit.json');
  const reloaded=await saveData(p);
  assert.deepEqual(reloaded.levels,data.levels);
  assert.deepEqual(reloaded.water,data.water);
});
test('moving, undoing and adding a legacy ramp through the editor keeps one anchor per landing',async t=>{
  const p=await setup(t);
  await openData(p,oldRampMap(),'ramps.json');
  await p.click('[data-tab=objects]');
  for(const id of ['#pitchX','#pitchY'])await p.fill(id,'24');
  await p.click('#apply');
  // Travel from (84,70) to the ramp landing using mini-map shortcuts.
  await p.focus('#mini');
  for(const key of ['Shift+ArrowLeft','Shift+ArrowLeft','ArrowLeft','ArrowLeft','ArrowLeft',
    'Shift+ArrowUp','ArrowDown','ArrowDown'])await p.keyboard.press(key);
  await p.waitForSelector('#centerPoint[data-x="49"][data-y="56"]');
  const at=async(x,y)=>{
    const r=await p.locator('#handles').boundingBox();
    await p.mouse.click(r.x+r.width/2+(x-49)*24,r.y+r.height/2+(y-56)*24);
  };
  await p.selectOption('#action','move');
  await at(45.2,56.8);await at(53.2,58.2);
  const moved=await saveData(p,'#maker');
  assert.deepEqual(moved.objects.map(o=>[o.x,o.y]),[[53,55]]);
  assert.deepEqual(moved.footprints['ramp-plank'],[1,3]);
  await p.click('#undo');
  const old=await saveData(p);
  assert.equal(old.objects[0].height,2);
  await p.click('#confirmSaved');
  await p.fill('#search','ramp-plank');await p.click('[data-product="ramp-plank"]');
  await at(53.2,58.2);
  const mixed=await saveData(p,'#maker');
  assert.deepEqual(mixed.objects.map(o=>[o.x,o.y]),[[45,55],[53,55]]);
  assert.match(await p.innerText('#notice'),/도면 저장/);
  assert.equal(await p.isVisible('#confirmSaved'),false);
  assert.ok(await guarded(p));
  const native=await saveData(p);
  assert.deepEqual(native.objects[0],old.objects[0]);
  await p.click('#confirmSaved');
  assert.equal(await guarded(p),false);
});
test('Maker save reports a blocked conversion and the native copy keeps both ramp sizes',async t=>{
  const p=await setup(t);
  const d=PetitMaps.parse(JSON.stringify(oldRampMap()));
  d.objects.push(newRamp(d),{id:'blocker',catalogId:'tree-apple',x:45,y:55,rotation:0,elevation:0});
  await openData(p,JSON.parse(TerrainTools.create(d).save()),'mixed.petit.json');
  const exports=[];p.on('download',f=>exports.push(f.suggestedFilename()));
  for(const language of ['ko','en','ja','zh-CN','zh-TW']){
    await p.selectOption('#language',language);
    await p.click('#maker');
    const text=await p.innerText('#notice');
    assert.match(text,/X 45.*Y 56/);
    if(language!=='ko')assert.doesNotMatch(text,/[가-힣]/);
    assert.equal(await p.isVisible('#confirmSaved'),false);
  }
  const native=await saveData(p);
  assert.deepEqual(exports,['mixed.petit.json']);
  assert.deepEqual(native.objects,d.objects);
});
test('hiding the active editing layer cancels its tool without affecting other layers',async t=>{
  const p=await setup(t);
  const d=TerrainTools.blank(8,8);
  d.objects=['path-garden-stone','furniture-fabricart-stool'].map((catalogId,i)=>({
    catalogId,id:'piece-'+i,x:3,y:3,rotation:0,elevation:0
  }));
  await openData(p,JSON.parse(TerrainTools.create(d).save()),'layers.petit.json');
  const atObject=async()=>{
    const r=await p.locator('#handles').boundingBox();
    await p.mouse.click(r.x+r.width/2,r.y+(r.height-61)/2+6);
  };
  for(const [tab,layer] of [['objects','items'],['floors','floors']]){
    const tool='[data-tab="'+tab+'"]';
    await p.click(tool);await p.selectOption('#action','remove');
    await p.click('label:has(#'+layer+')');
    assert.equal(await p.getAttribute('#edit','aria-pressed'),'false');
    await atObject();
    assert.deepEqual((await saveData(p)).objects,d.objects);
    await p.click(tool);
    assert.equal(await p.isChecked('#'+layer),true);
    await p.selectOption('#action','remove');await atObject();
    assert.equal((await saveData(p)).objects.length,1);
    await p.click('#undo');
    assert.deepEqual((await saveData(p)).objects,d.objects);
    await p.click('#confirmSaved');
  }
});
test('1 by 256 and 256 by 1 fitted sheets retain square cells in the preview',async t=>{
  const p=await setup(t);
  for(const [w,h] of [[1,256],[256,1]]){
    const d=TerrainTools.blank(w,h);
    await openData(p,JSON.parse(TerrainTools.create(d).save()),w+'x'+h+'.petit.json');
    const [a,b]=await p.evaluate(()=>{
      const c=document.getElementById('map'),pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      let l=c.width,r=-1,t=c.height,b=-1;
      for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
        if(pixels[(y*c.width+x)*4+3]<60)continue;
        l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
      }
      return [r-l+1,b-t+1];
    });
    assert.ok(a>0&&b>0&&Math.abs(a/w-b/h)<2,[a,b]);
    await p.click('#larger');await p.waitForFunction(()=>document.getElementById('zoom').textContent==='112%');
    const png=fs.readFileSync(await(await download(p,'#png')).path());
    assert.equal(png.readUInt32BE(16)*h,png.readUInt32BE(20)*w);
  }
});
test('PNG notifications leave the pending plan confirmation visible and reachable',async t=>{
  const p=await setup(t);
  await reset(p);
  await download(p,'#save');
  const name=await p.innerText('#receiptName');
  await download(p,'#png');
  assert.ok(await guarded(p));
  assert.ok(await p.isVisible('#confirmSaved'));
  assert.equal(await p.innerText('#receiptName'),name);
  const receipt=await p.locator('#saveReceipt').boundingBox(),notice=await p.locator('#notice').boundingBox();
  assert.ok(receipt.y+receipt.height<=notice.y);
  await p.click('#confirmSaved');
  assert.equal(await guarded(p),false);
});
test('failed download or dismissal keeps both discard guards',async t=>{
  const p=await setup(t,{acceptDownloads:false});
  await reset(p);
  for(const button of ['#save','#maker']){
    const file=await download(p,button);
    assert.ok(await file.failure());
    assert.ok(await guarded(p));
    await p.click('#dismissReceipt');
    const question=p.waitForEvent('dialog').then(async d=>{await d.dismiss();return d.message()});
    await p.click('[data-world=tafa]');
    assert.match(await question,/저장하지 않은/);
    assert.equal(await p.innerText('#qty'),'최고 2층');
  }
});
test('only confirmation of the unchanged revision releases the guard',async t=>{
  const p=await setup(t);
  await reset(p);
  await download(p,'#save');
  assert.ok(await p.isVisible('#confirmSaved'));
  await p.click('#undo');
  assert.equal(await p.isVisible('#confirmSaved'),false);
  assert.ok(await guarded(p));
  const f=await download(p,'#maker');
  assert.equal(JSON.parse(fs.readFileSync(await f.path(),'utf8')).templateId,'hexia');
  await p.selectOption('#language','en');
  assert.equal(await p.innerText('#confirmSaved'),'I have the file');
  await p.click('#confirmSaved');
  assert.equal(await guarded(p),false);
  await p.click('#redo');
  assert.ok(await guarded(p));
  // Artificially lower the real byte limit to exercise preflight with a small document.
  await p.evaluate(()=>{TerrainTools.maxBytes=512});
  await p.click('#save');
  assert.match(await p.innerText('#notice'),/128 MiB/);
  assert.equal(await p.isVisible('#confirmSaved'),false);
  assert.ok(await guarded(p));
});
test('map and preview reject oversized headers before decoding and retain the current plan',async t=>{
  const p=await setup(t);
  const title=await p.innerText('#name');
  await p.evaluate(()=>{
    window.decodeCalls=0;
    const decode=window.createImageBitmap;
    window.createImageBitmap=(...a)=>{window.decodeCalls++;return decode(...a)};
  });
  const buffer=Buffer.alloc(33);
  buffer.write('89504e470d0a1a0a0000000d49484452',0,'hex');
  buffer.writeUInt32BE(16000,16);buffer.writeUInt32BE(16000,20);
  for(const id of ['#mapFile','#imageFile']){
    await p.evaluate(()=>document.querySelector('#notice').textContent='');
    await p.setInputFiles(id,{name:'large.png',mimeType:'image/png',buffer});
    await p.waitForFunction(()=>document.getElementById('notice').textContent.includes('6,400만'));
    assert.equal(await p.innerText('#name'),title);
    assert.equal(await p.locator('#photo').getAttribute('src'),null);
    assert.equal(await p.evaluate(()=>window.decodeCalls),0);
  }
});
test('superseding a map read stops its worker and the new file stays selected',async t=>{
  const p=await setup(t);
  await p.evaluate(()=>{
    const first=new File(['not json'],'cancelled.json');
    const second=new File([TerrainTools.create(TerrainTools.blank(16,8)).save()],'next.json');
    const open=file=>{
      const dt=new DataTransfer();dt.items.add(file);
      const input=document.getElementById('mapFile');input.files=dt.files;
      input.dispatchEvent(new Event('change'));
    };
    const terminate=Worker.prototype.terminate;
    window.stoppedReaders=0;
    Worker.prototype.terminate=function(){window.stoppedReaders++;return terminate.call(this)};
    open(first);open(second);
  });
  await p.waitForFunction(()=>document.getElementById('name').textContent==='next.json');
  assert.equal(await p.evaluate(()=>window.stoppedReaders),2);
  assert.match(await p.innerText('#meta'),/16 × 8/);
});
test('a native JSON file larger than 32 MiB can be opened, edited and saved',async t=>{
  const p=await setup(t);
  // Use trailing whitespace to exercise the file picker limit independently
  // of rendering time. Dense object serialization is tested in terrain.test.
  await p.evaluate(()=>{
    const map=TerrainTools.blank(256,256);
    const e=TerrainTools.create(map);
    e.paint(14,32,'height',5);
    const file=new File([e.save(),' '.repeat(32*1024*1024)],'large.petit.json');
    const dt=new DataTransfer();dt.items.add(file);
    const input=document.getElementById('mapFile');input.files=dt.files;
    input.dispatchEvent(new Event('change'));
  });
  await p.waitForFunction(()=>document.getElementById('name').textContent==='large.petit.json');
  assert.equal(await p.innerText('#qty'),'최고 5층');
  await p.click('#edit');await reset(p);await p.click('#undo');
  const data=JSON.parse(fs.readFileSync(await (await download(p,'#save')).path(),'utf8'));
  assert.equal(data.levels[32*256+14],5);
});
test('numbered ocean and 256-cell PNGs render labels, with unchanged screen scale',async t=>{
  const p=await setup(t);
  await p.click('#ocean');
  const size=await p.inputValue('#pitchX');
  const get=async()=>fs.readFileSync(await(await download(p,'#png')).path());
  const plain=await get();
  await p.evaluate(()=>document.querySelector('#numbers').click());
  const numbered=await get();
  assert.equal(plain.readUInt32BE(16),208*8);
  assert.equal(numbered.readUInt32BE(16),208*16);
  assert.equal(numbered.readUInt32BE(20),192*16);
  assert.equal(await p.inputValue('#pitchX'),size);
  const labels=await p.evaluate(()=>{
    const d=TerrainTools.blank(256,256);
    TerrainTools.create(d).paint(45,113,'height',8);
    const tex=PetitPaint.texture(d,{x:0,y:0,w:256,h:256},{numbers:true,mode:'overview'});
    const out=PetitPaint.forExport(tex),unit=out.width/256;
    const pixels=out.getContext('2d').getImageData(45*unit,113*unit,unit,unit).data;
    const colors=new Set(new Uint32Array(pixels.buffer));
    return [tex.width,out.width,colors.size];
  });
  assert.deepEqual(labels.slice(0,2),[2048,4096]);
  assert.ok(labels[2]>8,'text and surrounding circle should be visible');
});
test('only the tab explicitly showing its map may update the Windows overlay',
  {skip:process.platform!=='win32',timeout:30000},async t=>{
  const host=spawn(path.join(__dirname,'WebHarness.exe'),[],{windowsHide:true,stdio:['ignore','pipe','inherit']});
  t.after(()=>{if(host.exitCode===null)host.kill()});
  const address=await new Promise((resolve,reject)=>{
    host.once('error',reject);host.once('exit',c=>reject(Error('Host stopped '+c)));
    createInterface({input:host.stdout}).once('line',resolve);
  });
  const ctx=await browser.newContext({viewport:{width:1280,height:824}});
  t.after(()=>ctx.close());
  await ctx.route('https://api.github.com/**',route=>route.abort());
  const a=await ctx.newPage(),b=await ctx.newPage();
  ctx.setDefaultTimeout(6000);
  const state=p=>p.evaluate(async()=>await(await fetch('./state',{method:'POST'})).json());
  let oldTab;
  a.on('request',r=>{if(r.url()===address+'cmd')oldTab=r.headers()['x-petit-tab']});
  const display=async(p,value)=>{
    await p.goto(address);
    if(value===67){
      await p.waitForFunction(()=>document.getElementById('hoststate').textContent==='다른 탭 사용 중');
      await p.selectOption('#language','en');
      await p.click('[data-world=tafa]');
      assert.equal(await p.innerText('#name'),'Taffeh · Original terrain');
      const before=await state(p);
      assert.equal(before.language,'ko');assert.equal(before.planet,'hexia');
      assert.equal(before.metrics.px,48);
    }
    for(const id of ['#pitchX','#pitchY'])await p.fill(id,String(value));
    await p.click('#apply');await p.click('#live');
    await p.waitForFunction(()=>document.getElementById('hoststate').textContent===PetitI18n.t('클릭 통과')&&!document.getElementById('live').disabled);
  };
  await display(a,48);
  // Delay a request while the other tab takes control. A lock button click
  // already queued in the old tab must not turn into a new claim.
  let release;
  const waiting=new Promise(resolve=>{release=resolve});
  await a.route(address+'cmd',async route=>{
    if(route.request().postData()==='alpha 60')await waiting;
    await route.continue();
  });
  const pending=a.waitForRequest(r=>r.url()===address+'cmd'&&r.postData()==='alpha 60');
  await a.evaluate(()=>{
    const alpha=document.querySelector('#alpha');alpha.value=60;alpha.dispatchEvent(new Event('input'));
  });
  await pending;
  await display(b,67);
  await a.click('#live');
  release();
  await a.waitForFunction(()=>!document.getElementById('live').disabled);
  assert.ok(oldTab);
  // Simulate updates already in flight at takeover, including a stale PNG.
  const stale=await a.evaluate(async tab=>{
    const png=await new Promise(resolve=>document.querySelector('#map').toBlob(resolve));
    const replies=[];
    for(const [route,body] of [['frame',png],['labels',new Uint8Array([0,8,0,8,1])],
      ['cmd','follow 48 48 0 0 84.5 70.5 512 352 1024 704'],['cmd','alpha 12'],['cmd','hide'],
      ['cmd','lang ja'],['cmd','planet hexia'],['cmd','release']]){
      const r=await fetch('./'+route,{method:'POST',headers:{'X-Petit-Tab':tab},body});
      replies.push((await r.json()).detached);
    }
    return replies;
  },oldTab);
  assert.deepEqual(stale,Array(8).fill(true));
  const s=await state(b);
  assert.equal(s.metrics.px,67);assert.equal(s.metrics.cols,169);assert.equal(s.planet,'tafa');
  assert.equal(s.language,'en');
  assert.equal(s.alpha,76);assert.ok(s.visible);assert.equal(s.otherTab,true);
  await a.bringToFront();
  await a.waitForFunction(()=>document.getElementById('hoststate').textContent==='다른 탭 사용 중');
  assert.equal(await a.innerText('#live'),'도면 띄우기');
  await a.click('#live');
  await a.waitForFunction(async()=>((await(await fetch('./state',{method:'POST'})).json()).metrics?.px===48));
  await a.waitForFunction(()=>!document.getElementById('live').disabled);
  const reclaimed=await state(a);
  assert.equal(reclaimed.language,'ko');
  assert.equal(reclaimed.planet,'tafa','Displaying a sheet alone must not change the startup planet');
  // Simulate browsers that abort network work as the old document unloads.
  await a.evaluate(()=>{
    const send=window.fetch;
    window.fetch=(url,opts)=>opts?.body==='release'?Promise.reject(new Error('aborted')):send(url,opts);
  });
  await a.reload();
  await a.waitForFunction(()=>document.getElementById('hoststate').textContent==='클릭 통과');
  assert.equal(await a.isEnabled('#quit'),true);
  await a.click('#quit');
});

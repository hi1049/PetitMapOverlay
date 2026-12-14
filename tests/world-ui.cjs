// Both an unbundled folder and the single-file build are supported entry points.
// FIRST and SECOND may point to locally supplied example game and planner captures.
// They are read only in this optional comparison. No screenshots are distributed.
const {chromium}=require('playwright'),fs=require('node:fs'),os=require('node:os');
const assert=require('node:assert/strict'),path=require('node:path'),url=require('node:url');
const out=fs.mkdtempSync(path.join(os.tmpdir(),'petit-web-'));
console.log(out);
async function run(){
  const browser=await chromium.launch({channel:process.env.QA_BROWSER||'msedge',headless:true});
  const errors=[];
  try{
    const page=await browser.newPage({viewport:{width:1370,height:1100},acceptDownloads:true});
    await page.route('https://api.github.com/**',route=>route.abort());
    page.on('pageerror',e=>{errors.push(String(e));console.error(e)});
    page.setDefaultTimeout(4500);
    const sk=async name=>{await page.waitForTimeout(200);await page.screenshot({path:path.join(out,name+'.png')})};
    const click=s=>page.click(s),tab=s=>click('[data-tab="'+s+'"]');
    const activePlanet=()=>page.getAttribute('#planetSwitch [aria-pressed=true]','data-world');
    const save=async(id='#save')=>{
      const dl=page.waitForEvent('download');await click(id);
      const f=await dl;
      const data=JSON.parse(fs.readFileSync(await f.path(),'utf8'));
      if(await page.isVisible('#saveReceipt'))await click('#confirmSaved');
      return data;
    };
    const load=async(d,name)=>{
      await page.setInputFiles('#mapFile',{name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(d))});
      await page.waitForFunction(n=>document.querySelector('#name').textContent===n,name);
    };
    const pos=async(x,y)=>{
      const b=await page.locator('#handles').boundingBox();
      const pitch=Number(await page.inputValue('#pitchX'));
      return [b.x+b.width/2+(x-18.5)*pitch,b.y+b.height/2+(y-124.5)*pitch];
    };
    const press=async(x,y)=>page.mouse.click(...await pos(x,y));
    const draw=async(x,y,l,t)=>{
      await page.mouse.move(...await pos(x,y));await page.mouse.down();
      await page.mouse.move(...await pos(l,t),{steps:4});await page.mouse.up();await page.waitForTimeout(80);
    };
    for(const file of ['web/index.html','PetitOverlay.html']){
      await page.goto(url.pathToFileURL(path.resolve(__dirname,'..',file)).href);
      await page.waitForSelector('#name:not(:empty)');
      assert.match(await page.innerText('#name'),/Hexia/);
      assert.equal(await page.innerText('#qty'),'최고 8층');
      const map=await save('#maker');
      assert.equal(map.cells,await page.evaluate(()=>PetitPlanets.hexia.cells));
      assert.equal(await activePlanet(),'hexia');
      await click('[data-world=tafa]');
      assert.equal(await activePlanet(),'tafa');
      assert.equal(await page.innerText('#name'),'Taffeh · 기본 지형');
      const taffeh=await save('#maker');
      assert.equal(taffeh.templateId,'tafa');
      assert.equal(taffeh.cells,await page.evaluate(()=>PetitPlanets.tafa.cells));
      await page.reload();
      assert.equal(await activePlanet(),'tafa');
      assert.equal(await page.innerText('#qty'),'최고 9층');
      await tab('river');
      await click('#resetMap');await click('#confirmReset');
      await click('[data-world=tafa]'); // Never discard edits on an active button.
      assert.equal(await page.innerText('#qty'),'최고 2층');
      let prompt='';
      page.once('dialog',async d=>{prompt=d.message();await d.dismiss()});
      await click('[data-world=hexia]');
      assert.match(prompt,/저장하지 않은/);
      assert.equal(await activePlanet(),'tafa');
      assert.equal(await page.evaluate(()=>localStorage.getItem('petit-overlay.planet')),'tafa');
      await click('#undo');
      assert.equal((await save('#maker')).cells,taffeh.cells);
      await click('#redo');
      page.once('dialog',d=>d.accept());
      await click('[data-world=hexia]');
      assert.equal(await activePlanet(),'hexia');
      assert.equal(await page.getAttribute('[data-tab=river]','aria-pressed'),'true');
      await load(taffeh,'taffeh.maker.json');
      assert.equal(await activePlanet(),'tafa');
      const copy=await save();
      await load(copy,'taffeh.petit.json');
      assert.equal(await activePlanet(),'tafa');
      assert.equal((await save('#maker')).cells,taffeh.cells);
      await page.reload();
      assert.equal(await activePlanet(),'hexia');
      console.log('PASS',file,'planet switching, cancel, persistence, both formats and undo');
    }
    if(process.env.FIRST){
      await page.setInputFiles('#imageFile',process.env.FIRST);
      await page.waitForFunction(()=>document.querySelector('#photo').naturalWidth>0);
      await click('#auto');assert.match(await page.innerText('#notice'),/남서 해안/);
      assert.match(await page.innerText('#region'),/208 × 192/);
      assert(Math.abs(+await page.inputValue('#pitchX')-67.3)<1);
      await click('#clear');await click('#fit');
      console.log('PASS automatic southwestern shoreline registration on supplied game image');
    }
    await click('#dock');await sk('shore');
    if(process.env.SECOND){
      const {PNG}=require('pngjs');
      const ref=PNG.sync.read(fs.readFileSync(process.env.SECOND));
      // Reference scale and origin measured from the 16-cell chunk boundaries.
      // Skip the station, toolbar and pointer. Compare tile-centre colours on
      // the game-independent base layer, including sea around the map edge.
      const result=await page.evaluate(()=>{
        const d=PetitMaps.planet('hexia');
        const c=PetitPaint.texture(d,{x:-15,y:-23,w:208,h:192},{mode:'overview',items:false,floors:false});
        const ctx=c.getContext('2d'),s=c.width/208;
        const out=[];
        for(let y=111;y<=141;y++)for(let x=-3;x<=30;x++){
          if(x>=26&&y>=133||x>=21&&x<=22&&y>=118&&y<=120||x<1&&y<113)continue;
          out.push([x,y,...ctx.getImageData((x+16)*s,(y+24)*s,1,1).data.slice(0,3)]);
        }
        return out;
      });
      for(const [x,y,...rgb] of result){
        const u=Math.round(184.4+(x+.5)*32.17),v=Math.round(1189.5+(y-138.5)*32.17);
        const i=(v*ref.width+u)*4;
        assert(rgb.every((n,k)=>Math.abs(ref.data[i+k]-n)<7),'Tile '+x+', '+y+' '+rgb+' ref '+[...ref.data.slice(i,i+3)]);
      }
      console.log('PASS visible zone centres matching planner screenshot:',result.length);
    }
    await tab('objects');await page.waitForTimeout(120);
    assert.equal(await page.innerText('#gridType'),'가구 기준');
    await click('#spin');await press(20.75,128.75);
    let d=await save();
    assert.equal(d.objects.length,1);assert.equal(d.objects[0].rotation,90);
    assert.equal(d.objects[0].x,20);assert.equal(d.objects[0].y,128);
    await page.selectOption('#action','move');await press(21,129);await press(16.75,129.75);
    await page.selectOption('#action','rotate');await press(17,130);
    d=await save();assert.equal(d.objects[0].x,16);assert.equal(d.objects[0].rotation,180);
    await page.selectOption('#action','remove');await press(17,130);await click('#undo');await click('#redo');
    d=await save();assert.equal(d.objects.length,0);await click('#undo');
    await page.fill('#search','사과');await click('[data-product=tree-apple]');await press(23.75,130.75);
    assert.match(await page.innerText('#notice'),/잔디/);
    for(const [x,y] of [[16,114],[19,114],[22,114],[24,115],[24,118],[16,118],[29,121],[31,121]])
      await press(x+.75,y+.75);
    assert.equal((await save()).objects.filter(o=>o.catalogId==='tree-apple').length,8);
    await tab('floors');await page.selectOption('#shape','rect');await page.waitForTimeout(100);
    await draw(17.75,115.75,22.75,117.75);
    d=await save();
    assert.equal(d.objects.filter(o=>o.catalogId.startsWith('path-')).length,18);
    await tab('mountain');await page.waitForTimeout(120);
    assert.equal(await page.innerText('#gridType'),'지형 기준');
    await page.selectOption('#shape','ellipse');await page.fill('#raise','3');await draw(26.5,114.5,31.5,119.5);
    await page.selectOption('#brush','bevel');await press(27.2,114.2);
    d=await save();assert.equal(d.levels[116*169+28],3);assert(d.corners[114*169+27]>0);
    await tab('river');await page.selectOption('#shape','line');await page.waitForTimeout(150);
    await draw(16.5,120.5,24.5,120.5);
    d=await save();assert.equal(d.water[120*169+20],true);
    const mk=await save('#maker');assert.equal(mk.objects.length,d.objects.length);
    await load(mk,'copy.maker.json');
    assert.deepEqual((await save('#maker')).objects,mk.objects);
    await load(d,'해안 정원.petit.json');assert.deepEqual(await save(),d);
    await click('#dock');await tab('objects');await page.selectOption('#group',{label:'나무'});
    await page.waitForTimeout(150);await sk('editing');
    console.log('PASS item placement, movement, rotation, deletion, undo/redo, floor rectangle, hill, cut, river, both formats');
    const view=()=>page.evaluate(()=>['region','centerPoint','pitchX','pitchY','degrees'].map(id=>{
      const el=document.getElementById(id);return el.value??el.textContent;
    }));
    const beforeReset=await view();
    await click('#resetMap');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'cancelReset');
    await page.keyboard.press('Escape');
    await click('#resetMap');await click('#cancelReset');
    assert.deepEqual(await save(),d);
    await click('#resetMap');await sk('reset');await click('#confirmReset');
    const empty=await save();
    assert.equal(empty.templateId,'hexia');
    assert.equal(empty.levels.filter(h=>h===2).length,588);
    assert.equal(empty.water.some(Boolean),false);
    assert.deepEqual(empty.objects,[]);
    assert.deepEqual(await view(),beforeReset);
    await page.keyboard.press('Control+z');assert.deepEqual(await save(),d);
    await page.keyboard.press('Control+y');assert.deepEqual(await save(),empty);
    await click('#resetMap');await click('#confirmReset');
    assert.match(await page.innerText('#notice'),/이미 빈 지도/);
    await click('#undo');assert.deepEqual(await save(),d);
    console.log('PASS reset confirmation, fixed terrain, preserved calibration and full undo/redo');
    await click('#create');await click('[data-planet="tafa"]');await sk('choice');
    await click('#flat');await click('#newForm button[type=submit]');
    const flat=await save();
    assert.equal(flat.templateId,'tafa');assert.equal(flat.water.filter(Boolean).length,0);assert.equal(Math.max(...flat.levels),2);
    assert.equal(await activePlanet(),'tafa');
    await page.reload();
    assert.equal(await activePlanet(),'tafa');
    assert.equal(await page.innerText('#qty'),'최고 9층');
    await click('#create');
    assert.equal(await page.getAttribute('[data-planet=tafa]','aria-pressed'),'true');
    assert(await page.isChecked('[value=original]'));
    await click('#newForm button[type=submit]');
    assert.equal(await page.innerText('#qty'),'최고 9층');
    assert.equal((await save()).water.filter(Boolean).length,755);
    console.log('PASS Taffeh flat and original planet starting options');
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});

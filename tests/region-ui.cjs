'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
require('../web/map.js');
require('../web/terrain.js');

async function launch(t){
  const browser=await chromium.launch({channel:process.env.QA_BROWSER||'msedge',headless:true});
  t.after(()=>browser.close());
  const p=await browser.newPage({offline:true,viewport:{width:1320,height:860},acceptDownloads:true});
  p.setDefaultTimeout(5000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  t.after(()=>assert.deepEqual(errors,[]));
  await p.goto(pathToFileURL(path.resolve(__dirname,'../PetitOverlay.html')).href);
  await p.waitForSelector('#name:not(:empty)');
  return p;
}
async function snapshot(p){
  const [file]=await Promise.all([p.waitForEvent('download'),p.click('#save')]);
  const data=JSON.parse(fs.readFileSync(await file.path(),'utf8'));
  if(await p.isVisible('#saveReceipt'))await p.click('#confirmSaved');
  return data;
}
function payload(){
  const source=PetitMaps.planet('hexia');
  TerrainTools.create(source).resetMap();
  source.water[31*169+57]=true;
  source.objects=[{id:'flower',catalogId:'flower-daisy',elevation:0,rotation:0,x:60,y:33}];
  return {name:'garden.json',mimeType:'application/json',buffer:Buffer.from(PetitMaps.exportMap(source))};
}
async function place(p,x,y){
  await p.fill('#placeX',String(x));await p.fill('#placeY',String(y));
  await p.waitForSelector('#moveApply:enabled');
  await p.click('#moveApply');
}
test('a Maker selection can move on the same map, then undo and redo in one step',async t=>{
  const p=await launch(t);
  await p.setInputFiles('#mapFile',payload());await p.waitForSelector('#name:text-is("garden.json")');
  const before=await snapshot(p);
  await p.click('#relocate');
  assert.equal(await p.inputValue('#moveX'),'57');
  assert.equal(await p.inputValue('#moveY'),'31');
  await place(p,40,60);
  const after=await snapshot(p);
  assert.equal(after.water[60*169+40],true);
  assert.equal(after.water[31*169+57],false);
  assert.deepEqual(after.objects.map(o=>[o.x,o.y]),[[43,62]]);
  await p.click('#undo');assert.deepEqual(await snapshot(p),before);
  await p.click('#redo');assert.deepEqual(await snapshot(p),after);
});
test('external import preserves the destination until Apply and supports selection by dragging',async t=>{
  const p=await launch(t);
  await p.click('#edit');await p.click('#resetMap');await p.click('#confirmReset');
  const before=await snapshot(p);
  await p.click('#relocate');
  await p.setInputFiles('#moveFile',{name:'broken.json',mimeType:'application/json',buffer:Buffer.from('{')});
  await p.waitForSelector('#moveStatus.problem');assert.ok(await p.isDisabled('#moveApply'));
  await p.setInputFiles('#moveFile',payload());await p.waitForSelector('#moveSource:text-is("garden.json")');
  assert.ok(await p.isDisabled('#moveCut'));
  await p.click('#moveCancel');assert.deepEqual(await snapshot(p),before);
  await p.click('#relocate');await p.setInputFiles('#moveFile',payload());
  await p.waitForSelector('#moveSource:text-is("garden.json")');
  const point=async(id,x,y)=>p.locator(id).evaluate((c,[x,y])=>{
    const b=c.getBoundingClientRect(),k=Math.min(b.width/169,b.height/140);
    return [b.x+b.width/2+(x+.5-169/2)*k,b.y+b.height/2+(y+.5-70)*k];
  },[x,y]);
  await p.mouse.move(...await point('#moveFrom',55,29));await p.mouse.down();
  await p.mouse.move(...await point('#moveFrom',62,35),{steps:3});await p.mouse.up();
  assert.equal(await p.inputValue('#moveW'),'8');assert.equal(await p.inputValue('#moveH'),'7');
  await p.mouse.click(...await point('#moveTo',38,57));
  await p.keyboard.press('ArrowRight');
  assert.equal(await p.inputValue('#placeX'),'35');
  await p.click('#moveApply');
  const after=await snapshot(p);
  assert.equal(after.water[56*169+37],true);
  assert.deepEqual(after.objects.map(o=>[o.x,o.y]),[[40,58]]);
  assert.deepEqual(after.plaza,before.plaza);
  await p.click('#undo');assert.deepEqual(await snapshot(p),before);
});

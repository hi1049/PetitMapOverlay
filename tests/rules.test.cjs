// node tests/rules.test.cjs [optional decompressed PetitMaker fixture directory]
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
require('../web/planets.js');
require('../web/catalog.js');
require('../web/map.js');
require('../web/terrain.js');
require('../web/rules.js');

const { placement, canPaint, checkStroke, snap }=PetitRules;
const tile='path-blue-board',tree='tree-apple',chair='furniture-harvestsong-bamboo-chair';
const make=(side=16)=>({...TerrainTools.newMap(side,side),objects:[]});
const place=(catalogId,x,y,rotation=0,id='one')=>({id,catalogId,x,y,rotation,elevation:0});
const at=(d,x,y)=>d.width*y+x;

test('Both original terrain planes have valid mountains and waterfalls',()=>{
  for(const id of ['hexia','tafa']){
    const d=PetitMaps.planet(id),indices=[];
    for(let y=0;y<d.height;y++) for(let x=0;x<d.width;x++) {
      if(canPaint(d,x,y,'up')) indices.push(at(d,x,y));
    }
    assert.equal(indices.length,id==='hexia'?15469:15502);
    assert.equal(checkStroke(d,indices),null);
    assert.equal(canPaint(d,79,64,'up'),false);
    assert.equal(canPaint(d,90,83,'water'),false);
    assert.match(placement(d,place(chair,30,134)),/부두/);
  }
});
test('Grass margin, sand, coastal rim, and object-grid offset',()=>{
  const d=make();
  d.zones=new Uint8Array(256).fill(2);
  d.zones[at(d,3,3)]=4;d.zones[at(d,2,3)]=1;
  assert.equal(canPaint(d,4,4,'water'),false);
  assert.equal(canPaint(d,4,4,'erase'),true);
  assert.equal(canPaint(d,5,4,'height'),true);
  assert.equal(placement(d,place(chair,3,3)),null);
  assert.match(placement(d,place(tree,2,3)),/잔디/);
  assert.match(placement(d,place(chair,3.5,3)),/걸치지/);
  d.rimSand=[];
  assert.match(placement(d,place(chair,3,3)),/해안/);
});
test('5th floor needs a 3×3 support. Undo after a rejected stroke still works',()=>{
  const d=make(),editor=TerrainTools.create(d),i=at(d,3,3);
  editor.start(true);editor.paint(3,3,'height',4);assert(editor.finish());
  editor.start(true);editor.paint(3,3,'up');assert(!editor.finish());
  assert.match(editor.message,/3×3/);
  assert.equal(d.levels[i],4);assert(editor.undo());assert.equal(d.levels[i],1);
  editor.start(true);editor.paint(3,3,'height',2,1);editor.paint(3,3,'height',5);
  assert(editor.finish());assert.equal(d.levels[i],5);
  editor.start(true);editor.paint(4,4,'down');assert(!editor.finish());
  assert.equal(d.levels[at(d,4,4)],2);
  d.levels[at(d,2,2)]=6;d.patchOnly[at(d,2,2)]=true;d.baseLevels[at(d,2,2)]=1;
  assert.match(checkStroke(d,[i]),/3×3/);
});
test('Rivers and waterfall strip caps, including the downstream row at a distant end',()=>{
  const d=make(),editor=TerrainTools.create(d);
  editor.start(true);
  for(let x=2;x<=12;x++) editor.paint(x,7,'height',3);
  for(let x=3;x<=11;x++) editor.paint(x,7,'water');
  assert(editor.finish());
  editor.start(true);editor.paint(12,7,'up');assert(!editor.finish());
  assert.match(editor.message,/양옆/);
  editor.start(true);editor.paint(2,6,'up');assert(!editor.finish());
  assert.match(editor.message,/앞줄/);
  editor.start(true);editor.paint(3,11,'water',1,1);assert(editor.finish());
  editor.start(true);editor.paint(0,12,'water');assert(!editor.finish());
});
test('Half-grid placement, water surface, turf and floor repainting',()=>{
  const d=make();
  d.water[at(d,5,5)]=true;
  assert.match(placement(d,place(chair,4,4)),/평평/);
  assert.equal(placement(d,place(chair,3.5,3.5)),null);
  assert.equal(placement(d,place('decoration-simple-floating-platform',4.5,4.5)),null);
  assert.match(placement(d,place(tile,3.5,3.5)),/간격/);
  d.objects.push(place(tile,6,7));
  assert.match(placement(d,place(tree,6,7)),/바닥재/);
  assert.equal(placement(d,place(chair,6,7)),null);
  assert.equal(placement(d,place('path-rustic-dirt',6,7)),null);
  d.objects[0].catalogId='path-rustic-dirt';
  assert.equal(placement(d,place(tree,6,7)),null);
});
test('Protect objects, respect table tops, and let an entire floor follow the surface',()=>{
  const d=make();
  const table=place('furniture-stone-garden-table',5,5),object=place('furniture-general-store-display-table',5,5,0,'two');
  d.objects=[table];assert.equal(placement(d,object),null);
  d.objects.push(object);assert.equal(placement(d,table,table.id),null);
  assert.match(placement(d,place(chair,5,5)),/자리/);
  assert.match(checkStroke(d,[at(d,6,6)]),/아이템/);
  d.objects=[place(tile,5,5)];
  const edit=TerrainTools.create(d);
  edit.start(true);edit.paint(6,6,'up');assert(!edit.finish());
  edit.start(true);edit.paint(6,6,'up',2,1);assert(edit.finish());
  assert.equal(d.objects[0].elevation,1);assert(edit.undo());assert.equal(d.objects[0].elevation,0);
  edit.start(true);edit.paint(6,6,'water',1,1);assert(!edit.finish());
});
test('Spacing, door access, maximum count and moving an existing item',()=>{
  const d=make(26);
  d.objects=[place(tree,5,5)];assert.match(placement(d,place(tree,6,6)),/한 칸/);
  assert.equal(placement(d,place(tree,7,6)),null);
  const home=place('building-myhouse',10,10);
  assert.equal(placement(d,home),null);
  d.water[at(d,11,17)]=true;assert.match(placement(d,home),/입구/);
  home.rotation=90;assert.equal(placement(d,home),null);
  d.objects=[home];assert.match(placement(d,place('building-myhouse',1,1)),/최대/);
  assert.equal(placement(d,place('building-myhouse',1,1),home.id),null);
});
test('Bridge spans 3–6 cells on both axes, with half-step offsets transverse to the deck',()=>{
  for(const vertical of [true,false]) for(const length of [2,3,6,7]){
    const d=make();
    for(let p=5;p<5+length;p++) for(let q=4;q<=5;q++) d.water[vertical?at(d,q,p):at(d,p,q)]=true;
    const probe=place('bridge-park-arch',vertical?3.5:5,vertical?5:3.5);
    const o=snap(d,probe);
    if(length<3 || length>6){ assert.match(placement(d,o),/두 둑/);continue; }
    assert.equal(placement(d,o),null);assert.equal(o.rotation,vertical?90:0);
    assert.equal(o.spanLength,length+1);assert.equal(vertical?o.y:o.x,4);
    assert.deepEqual(snap(d,o),o);
  }
});
test('Ramp follows a single step in any direction',()=>{
  for(const rotation of [0,90,180,270]){
    const d=make(),start=rotation<180,vertical=rotation%180===0;
    for(let y=0;y<d.height;y++) for(let x=0;x<d.width;x++) {
      if(start?(vertical?y:x)<=7:(vertical?y:x)>=7) d.levels[at(d,x,y)]=2;
    }
    const ramp=snap(d,place('ramp-park-steps',7,7));
    assert.equal(ramp.rotation,rotation);
    assert.equal(ramp.elevation,1);
    assert.equal(placement(d,ramp),null);
  }
});
test('256×256 edits remain local and unrelated invalid cells do not undo good strokes',()=>{
  const d=make(256);
  d.levels[128]=10;
  assert.equal(checkStroke(d,[at(d,9,12)]),null);
  d.levels[128]=1;
  d.water.fill(true);
  for(let i=0;i<256;i++) d.water[i]=d.water[255*256+i]=d.water[256*i]=d.water[256*i+255]=false;
  assert.equal(checkStroke(d,Array.from(d.levels.keys())),null);
});
const examples=process.argv[2] || process.env.FIX;
if(examples) for(const file of ['custom-drawn-designed.json-min.json','everything.json-min.json','hexia-designed-13-r70.json-min.json']){
  test('Each saved placement remains valid on '+file,()=>{
    const d=PetitMaps.parse(fs.readFileSync(path.join(examples,file),'utf8'));
    assert(d.objects.length>1000);
    for(const obj of d.objects) assert.equal(placement(d,obj,obj.id),null,JSON.stringify(obj));
  });
}

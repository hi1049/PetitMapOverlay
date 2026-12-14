'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
require('../web/map.js');
require('../web/terrain.js');
require('../web/region.js');

function layout(){
  const d=TerrainTools.blank(30,25);
  d.objects=[{id:'seed',catalogId:'tree-apple',x:7,y:6,elevation:0,rotation:90}];
  const i=4*d.width+4;
  d.water[i]=true;
  d.levels[i+1]=3;d.baseLevels[i+1]=2;d.patchOnly[i+1]=true;d.corners[i+1]=0x6100;
  return d;
}
const r={x:3,y:3,w:9,h:9};
test('moving overlapping areas uses the original cells and shares the brush undo timeline',()=>{
  const d=layout(),e=TerrainTools.create(d);
  e.paint(1,1,'height',3);
  const before=e.save(),s=PetitRegion.select(d,r),p=PetitRegion.plan(d,s,{x:5,y:4});
  assert.equal(p.error,undefined);assert.equal(e.save(),before);
  assert.ok(e.applyRegion(p));
  const after=e.save(),i=5*d.width+6;
  assert.equal(d.water[i],true);assert.equal(d.water[4*d.width+4],false);
  assert.equal(d.levels[i+1],3);assert.equal(d.baseLevels[i+1],2);
  assert.equal(d.patchOnly[i+1],true);assert.equal(d.corners[i+1],0x6100);
  assert.deepEqual(d.objects[0],{id:'seed',catalogId:'tree-apple',x:9,y:7,elevation:0,rotation:90});
  e.undo();assert.equal(e.save(),before);
  e.undo();assert.equal(d.levels[31],1);
  e.redo();e.redo();assert.equal(e.save(),after);
});
test('copy is nonoverlapping, regenerates colliding IDs, and leaves its source intact',()=>{
  const d=layout(),s=PetitRegion.select(d,r),e=TerrainTools.create(d);
  assert.ok(PetitRegion.plan(d,s,{x:5,y:5},{copy:true,replace:true,strict:false}).error);
  assert.ok(e.applyRegion(PetitRegion.plan(d,s,{x:16,y:10},{copy:true})));
  assert.equal(new Set(d.objects.map(o=>o.id)).size,2);
  assert.deepEqual(d.objects.map(o=>o.x),[7,20]);
  assert.equal(d.water.filter(Boolean).length,2);
  assert.deepEqual(TerrainTools.open(e.save()).objects,d.objects);
});
test('partial objects and invalid or protected destinations fail without mutation',()=>{
  const d=layout(),s=PetitRegion.select(d,r);
  const stairs={...d,objects:[{...d.objects[0],catalogId:'ramp-teak-stair'}]};
  assert.ok(PetitRegion.select(stairs,{...r,w:5}).error);
  assert.ok(PetitRegion.plan(d,s,{x:25,y:15}).error);
  const target=PetitMaps.planet('hexia'),e=TerrainTools.create(target),before=e.save();
  for(const [x,y] of [[79,63],[30,130],[0,4],[20,136],[45.5,33]]){
    const p=PetitRegion.plan(target,s,{x,y},{strict:false,replace:true});
    assert.ok(p.error);assert.equal(e.applyRegion(p),false);
  }
  assert.equal(e.save(),before);assert.equal(e.canUndo,false);
});
test('replacing existing items requires explicit selection, preserves neighbours, and can be undone',()=>{
  const d=layout(),s=PetitRegion.select(d,r),t=layout(),e=TerrainTools.create(t);
  t.objects.push({...t.objects[0],id:'edge',x:20,y:6});
  const before=e.save();
  assert.ok(PetitRegion.plan(t,s,r).error);
  const p=PetitRegion.plan(t,s,r,{replace:true});
  assert.equal(p.removed,1);assert.ok(e.applyRegion(p));
  assert.equal(t.objects.length,2);assert.ok(t.objects.some(o=>o.id==='edge'));
  assert.equal(e.undo(),true);assert.equal(e.save(),before);
});
test('edge support uses available dry cells and is optional, including on a flattened destination',()=>{
  const d=TerrainTools.blank(16,16),to=TerrainTools.blank(16,16);
  d.levels[51]=d.baseLevels[51]=6;
  const s=PetitRegion.select(d,{x:3,y:3,w:1,h:1});
  assert.ok(PetitRegion.plan(to,s,{x:8,y:9},{assist:false}).error);
  const p=PetitRegion.plan(to,s,{x:8,y:9});
  assert.equal(p.added.size,8);
  assert.equal(p.next.levels[9*16+8],6);
  assert.equal(p.next.levels[9*16+7],3);
  assert.equal(to.levels[9*16+7],1);
  const free=PetitRegion.plan(to,s,{x:8,y:9},{strict:false,assist:false});
  assert.equal(free.changed.length,1);
});
test('a floor tile in the last column cannot write support into the next row',()=>{
  const d=TerrainTools.blank(6,6);
  d.objects=[{id:'p',catalogId:'path-blue-board',x:5,y:2,elevation:0,rotation:0}];
  const s=PetitRegion.select(d,{x:5,y:2,w:1,h:1});
  assert.deepEqual([...s.supports],[17,23]);
});
test('a real Maker fishing plan relocates and survives both export formats',
  {skip:!process.env.FISHING_MAP},()=>{
    const raw=fs.readFileSync(process.env.FISHING_MAP,'utf8');
    const d=TerrainTools.open(raw,{allowMaker:true});
    const box=PetitRegion.suggest(d),s=PetitRegion.select(d,box);
    assert.deepEqual(box,{x:64,y:15,w:49,h:49});
    assert.equal(s.wet,606);assert.equal(s.objects.length,102);
    for(const target of [PetitMaps.planet('hexia'),PetitMaps.planet('tafa'),d]){
      const e=TerrainTools.create(target);
      if(target.templateId==='tafa')e.resetMap();
      const before=e.save(),p=PetitRegion.plan(target,s,{x:24,y:15});
      assert.equal(p.error,undefined);
      const expected=s.objects.map(o=>({...o,x:o.x-40}));
      assert.ok(e.applyRegion(p));
      assert.deepEqual(target.objects,expected);
      const current=e.save(),maker=PetitMaps.parse(PetitMaps.exportMap(target));
      for(const reloaded of [TerrainTools.open(current),maker]){
        assert.deepEqual(reloaded.objects,expected);
        for(const field of ['levels','baseLevels','water','corners','patchOnly'])assert.deepEqual(reloaded[field],target[field],field);
      }
      assert.ok(e.undo());assert.equal(e.save(),before);assert.ok(e.redo());assert.equal(e.save(),current);
    }
  });

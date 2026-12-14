// node tests/terrain.test.cjs [optional decompressed PetitMaker 2.3.568 fixture directory]
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('../web/terrain.js');
require('../web/map.js');
const { newMap, create, open } = TerrainTools;

test('a dense 256×256 plan with two floor layers and half-cell items survives a >32 MiB round trip',()=>{
  const doc=TerrainTools.blank(256,256);
  doc.objects=[];
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    for(const [catalogId,offset] of [['path-overgrown-dirt',0],['print-leaves-spring',0],
      ['furniture-reading-room-bookends',0],['furniture-reading-room-bookends',.5]]){
      doc.objects.push({id:'edit-00000000-0000-4000-8000-'+String(doc.objects.length).padStart(12,'0'),
        catalogId,x,y:y+offset,rotation:0,elevation:0});
    }
  }
  const text=create(doc).save();
  assert.ok(Buffer.byteLength(text)>32*1024*1024 && Buffer.byteLength(text)<=TerrainTools.maxBytes);
  const restored=open(text);
  assert.equal(restored.objects.length,doc.objects.length);
  for(let i=0;i<doc.objects.length;i+=997)assert.deepEqual(restored.objects[i],doc.objects[i]);
  assert.deepEqual(restored.objects.at(-1),doc.objects.at(-1));
});

test('Maker legacy anchor migration runs once, preserving doors, centres and ramp landings',()=>{
  const objects=['building-myhouse','facility-pavilion','ramp-plank','building-myhouse'].map((catalogId,i)=>({
    id:'old-'+i,catalogId,x:45,y:i===3?0:56,rotation:i===2?270:0,elevation:0
  }));
  const file={version:3,templateId:'hexia',cells:'23660*_',objects};
  const doc=PetitMaps.parse(JSON.stringify(file));
  assert.deepEqual(doc.objects.map(o=>[o.x,o.y]),[[46,55],[46,56],[44,56],[45,0]]);
  const current={...file,footprints:{'building-myhouse':[5,5]}};
  assert.deepEqual(PetitMaps.parse(JSON.stringify(current)).objects[0],objects[0]);
  // One native save/reopen, then repeated Maker exports must keep each anchor.
  const native=JSON.parse(create(doc).save());
  assert.deepEqual(open(JSON.stringify({...native,objects})).objects,objects);
  const again=open(JSON.stringify(native));
  assert.deepEqual(again.objects,doc.objects);
  const out=PetitMaps.exportMap(again);
  assert.deepEqual(JSON.parse(out).footprints['building-myhouse'],[5,5]);
  assert.deepEqual(PetitMaps.parse(out).objects,doc.objects);
});

test('custom planet landmark turns survive editing, reset and native save with no footprint swap',()=>{
  for(const rotation of [0,90,180,270]){
    const landmarks=[
      {id:'__plaza__',x:5,y:4,width:27,height:20,rotation},
      {id:'facility-station',x:34,y:32.5,width:16,height:20,rotation}
    ];
    const file={version:3,format:'petitmaker.planet',template:{id:'rotated',width:64,height:64,zones:'4096*2',landmarks}};
    const doc=PetitMaps.parse(JSON.stringify(file)),editor=create(doc);
    assert.deepEqual(doc.landmarks,landmarks);
    assert.equal(doc.plaza.rotation,rotation);
    editor.paint(2,2,'up');editor.resetMap();
    const saved=editor.save(),restored=open(saved);
    assert.deepEqual(restored.landmarks,landmarks);
    assert.deepEqual(restored.plaza,doc.plaza);
    const bad=JSON.parse(saved);
    bad.landmarks[1].rotation=45;
    assert.throws(()=>open(JSON.stringify(bad)));
    bad.plaza.rotation='90';
    delete bad.landmarks[1].rotation;
    assert.throws(()=>open(JSON.stringify(bad)));
    landmarks[0].rotation=15;
    assert.throws(()=>PetitMaps.parse(JSON.stringify(file)));
  }
});

test('wide brush stays inside a selected area', () => {
  const m = newMap(32, 32), e = create(m);
  assert(e.paint(12, 12, 'height', 8, 3, {x: 12, y: 12, w: 8, h: 8}));
  assert.equal(m.levels.filter(n=>n===8).length, 16);
  assert.equal(m.levels[11*32+12], 1);
  assert.equal(m.levels[12*32+11], 1);
});

test('actual-size workspace and half-cell plaza rim', () => {
  const m = newMap(), e = create(m);
  assert.deepEqual([m.width, m.height, m.originX, m.originY, m.highest], [169, 140, -15, -23, 2]);
  assert.deepEqual(m.plaza, { x: 79, y: 64, width: 20, height: 27 });
  assert.equal(m.levels.filter(h => h === 2).length, 588);
  for (const [x, y] of [[79, 64], [99, 91], [93, 78]]) {
    assert.equal(e.paint(x, y, 'height', 10, 0), false);
  }
  assert.equal(e.canUndo, false);
  assert.equal(e.paint(78, 64, 'water', 10, 1), true);
  assert.equal(m.water[64 * m.width + 78], true);
  assert.equal(m.water[64 * m.width + 79], false);
  assert.equal(m.levels[64 * m.width + 78], 1);
  assert.deepEqual(open(e.save()), m);
});

test('square brush across actual full-size workspace and edges', () => {
  const m = newMap(256, 256), e = create(m);
  assert.equal(m.levels.length, 65536);
  assert.equal(m.plaza, null);
  assert.equal(e.paint(255, 255, 'height', 10, 3), true);
  assert.equal(m.levels.filter(h => h === 10).length, 16);
  e.start();
  for (let y = 0; y < 256; y += 6)
    for (let x = 0; x < 256; x += 6) e.paint(x, y, 'height', 7, 3);
  assert.equal(e.finish(), true);
  assert.equal(m.levels.filter(h => h === 7).length, 65536);
  assert.equal(m.highest, 7);
  assert.deepEqual(open(e.save()), m);
  assert.equal(e.undo(), true);
  assert.equal(m.highest, 10);
  assert.equal(m.levels[65535], 10);
  assert.equal(e.undo(), true);
  assert.equal(m.highest, 1);
  assert.equal(e.redo(), true);
  assert.equal(e.redo(), true);
  assert.equal(m.highest, 7);
});

test('grouped stroke, no-op preservation, undo/redo and branch changes', () => {
  const m = newMap(16, 16), e = create(m);
  const levels = m.levels;
  e.start();
  assert.equal(e.paint(4, 6, 'height', 10, 2), true);
  assert.equal(e.paint(4, 6, 'height', 10, 2), false);
  e.paint(5, 6, 'height', 8, 2);
  e.paint(5, 6, 'water', 1, 0);
  assert.equal(m.highest, 10);
  assert.equal(e.finish(), true);
  assert.equal(m.levels, levels);
  assert.equal(e.canUndo, true);
  assert.equal(e.undo(), true);
  assert.equal(e.undo(), false);
  assert.equal(e.canRedo, true);
  assert.equal(m.highest, 1);
  assert.equal(m.water.some(Boolean), false);
  e.start();
  e.paint(2, 2, 'height', 4);
  e.paint(2, 2, 'erase');
  assert.equal(e.finish(), false);
  assert.equal(e.canRedo, true);
  assert.equal(e.redo(), true);
  assert.equal(m.levels.filter(h => h === 10).length, 5);
  assert.equal(m.levels.filter(h => h === 8).length, 25);
  assert.equal(m.water[101], true);
  e.paint(5, 6, 'dry');
  assert.equal(m.water[101], false);
  assert.equal(m.levels[101], 8);
  assert.equal(e.undo(), true);
  e.paint(5, 6, 'erase');
  assert.equal(m.levels[101], 1);
  assert.equal(m.water[101], false);
  assert.equal(e.canRedo, false);
  assert.equal(e.redo(), false);
});

test('protected sea, partially covered plazas, and imported cosmetic corners are reversible', () => {
  const m = PetitMaps.parse(JSON.stringify({
    version: 3, templateId: 'custom-test',
    template: { id: 'custom-test', width: 5, height: 1, zones: '0,3*2,4', plaza: { x: 2.5, y: 0, width: 1, height: 1 } },
    cells: '_,t1:4:EEE4:P:B0,3*_'
  }));
  const e = create(m), prior = e.save();
  for (const x of [0, 3, 4]) assert.equal(e.paint(x, 0, 'water'), false);
  e.paint(1, 0, 'height', 6, 1);
  assert.deepEqual([...m.levels], [0, 6, 6, 1, 0]);
  assert.equal(m.corners[1], 0);
  assert.equal(m.patchOnly[1], false);
  e.undo();
  assert.equal(m.corners[1], 0x5666);
  assert.equal(m.baseLevels[1], 1);
  assert.equal(m.patchOnly[1], true);
  assert.equal(e.save(), prior);
  assert.deepEqual(open(prior), m);
});

test('reset keeps both planets’ fixed features and clears every placement in one history step', () => {
  for (const id of ['hexia', 'tafa']) {
    const m = PetitMaps.planet(id), e = create(m), flat = PetitMaps.planet(id, true);
    const original = e.save();
    const placed = ['tree-apple', 'path-garden-stone', 'bridge-plank', 'ramp-plank'].map((catalogId, i) => ({
      catalogId, id: 'placed-' + i, x: 20 + i, y: 112, rotation: 0, elevation: 0
    }));
    e.replaceObjects(placed);
    const prior = e.save();
    assert.equal(e.resetMap(), true);
    assert.deepEqual(m, flat);
    assert.equal(m.levels.filter(h => h === 2).length, 588);
    assert.equal(m.water.some(Boolean), false);
    assert.deepEqual(open(e.save()), flat);
    assert.deepEqual(PetitMaps.parse(PetitMaps.exportMap(m)), flat);
    assert.equal(e.resetMap(), false);
    assert(e.undo());
    assert.equal(e.save(), prior);
    assert(e.redo());
    assert.deepEqual(m, flat);
    assert(e.undo());
    assert(e.undo());
    assert.equal(e.save(), original);
  }
});

test('reset preserves custom sand, sea, plaza and half-cell station support', () => {
  const m = PetitMaps.parse(JSON.stringify({
    version: 3, templateId: 'custom',
    template: {id: 'custom', width: 9, height: 1, zones: '0,1,6*2,4', landmarks: [
      {id: '__plaza__', x: 3, y: 0, width: 1, height: 1},
      {id: 'facility-station', x: 6.5, y: 0, width: 1, height: 1}
    ]},
    cells: '_,_,t1:4:EEE4:P:B0,2*t1:1,t2:0,t1:9,t1:2,_'
  }));
  const e = create(m), prior = e.save();
  assert(e.resetMap());
  assert.deepEqual([...m.levels], [0, 1, 1, 2, 2, 1, 1, 3, 0]);
  assert.deepEqual(m.levels, m.baseLevels);
  assert.equal(m.highest, 3);
  for (const key of ['water', 'corners', 'patchOnly']) assert(!m[key].some(Boolean));
  assert.deepEqual(open(e.save()), m);
  assert(e.undo());
  assert.equal(e.save(), prior);
  assert.equal(m.highest, 10);
});

test('reset on empty and object-only maps preserves redo and legacy format', () => {
  const m = TerrainTools.blank(8, 8), e = create(m), prior = e.save();
  assert.equal(e.resetMap(), false);
  assert(!e.canUndo);
  e.paint(0, 0, 'water');
  assert(e.undo());
  assert.equal(e.resetMap(), false);
  assert.equal(e.save(), prior);
  assert(e.redo());
  assert(e.resetMap());
  assert.equal(e.save(), prior);
  const objects = [{id: 'apple', catalogId: 'tree-apple', x: 2, y: 2, rotation: 0, elevation: 0}];
  e.replaceObjects(objects);
  assert(e.resetMap());
  assert.deepEqual(m.objects, []);
  assert(e.undo());
  assert.deepEqual(m.objects, objects);
});

test('reject invalid files before narrowing typed array values and reject invalid tools', () => {
  const m = newMap(1, 1), e = create(m), text = e.save();
  const data = JSON.parse(text);
  assert.equal(data.format, 'petit-overlay-terrain');
  assert.deepEqual(open('\ufeff' + text), m);
  for (const [x, y, tool, value, radius] of [[0, 0, 'height', 0, 0], [0, 0, 'height', 11, 0],
    [0, 0, 'height', 4, 4], [0, 0, 'other', 1, 0], [1, 0, 'water', 1, 1], [0, -1, 'water', 1, 1]]) {
    assert.equal(e.paint(x, y, tool, value, radius), false);
  }
  assert.equal(e.canUndo, false);
  for (const n of [-1, 0, 257, 1.5, '20', NaN]) assert.throws(() => newMap(n, 2));
  for (const key of [{ width: 0 }, { height: 257 }, { originY: -257 }, { format: 'planet' }, { version: 3 },
    { levels: [257] }, { baseLevels: [3] }, { corners: [0x0607] }, { corners: [0x10200] }, { water: [1] },
    { levels: [0], baseLevels: [0], water: [true] }, { patchOnly: [] }, { water: {} },
    { plaza: { x: .5, y: 0, width: 1, height: 1 } }]) {
    assert.throws(() => open(JSON.stringify({ ...data, ...key })));
  }
  for (const text of ['{', '', null, '1', 'null', ' '.repeat(4 * 1024 * 1024 + 1)]) assert.throws(() => open(text));
});

const folder = process.argv[2] || process.env.FIX;
if (folder) {
  for (const file of fs.readdirSync(folder).filter(x => /\.json-(min|full)\.json$/.test(x))) {
    test('round trip ' + file, () => {
      const m = PetitMaps.parse(fs.readFileSync(path.join(folder, file), 'utf8'));
      const editor = create(m);
      assert.deepEqual(open(editor.save()), m);
      const before = editor.save();
      editor.start();
      for (let i = 0; i < m.width; i++) editor.paint(i, 20, 'height', 9, 3);
      editor.finish();
      editor.undo();
      assert.equal(editor.save(), before);
    });
  }
}

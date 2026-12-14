// Run node tests/webmap.test.cjs [path-to-decompressed-2.3.568-fixtures]
// https://github.com/Stry233/PetitMaker/tree/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/__tests__/fixtures/compat/2.3.568
'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const path = require('node:path');
require('../web/map.js');
require('../web/terrain.js');
const { parse, demo } = globalThis.PetitMaps;
const {oldRampMap,newRamp}=require('./legacy-map.cjs');

test('practice terrain matches the Windows demo', () => {
  const m = demo();
  assert.deepEqual([m.width, m.height, m.originX, m.originY, m.highest, m.plaza], [32, 24, 0, 0, 4, null]);
  assert.deepEqual([1, 2, 3, 4].map(h => m.levels.filter(x => x === h).length), [352, 290, 78, 48]);
  assert.deepEqual(m.levels, m.baseLevels);
  assert.equal(m.water.filter(Boolean).length, 62);
  assert.equal(m.corners.filter(Boolean).length, 65);
});

const template = {
  id: 'custom', width: 4, height: 2, zones: '0,1,5*2,4',
  chunkGrid: { origin: { x: -3, y: -2 }, columns: 1, rows: 1 },
  landmarks: [{ id: '__plaza__', x: .5, y: 1, width: 2, height: 1 }],
  cells: '_,2*t1:1,5*_'
};
const custom = { version: 3, templateId: 'custom', template, cells: '_,t1:2:FSSS,t2:0,t1:4:TES1:P:B2,t1:3::P,3*_' };

test('edited map uses the outer cell list, honors origin, half-cell plaza, zones and corner-only patches', () => {
  const m = parse('\ufeff' + JSON.stringify(custom));
  assert.deepEqual([m.originX, m.originY], [-3, -2]);
  assert.deepEqual(m.plaza, { x: .5, y: 1, width: 2, height: 1 });
  assert.deepEqual([...m.levels], [0, 3, 1, 5, 4, 1, 1, 0]);
  assert.deepEqual([...m.baseLevels], [0, 3, 1, 3, 3, 1, 1, 0]);
  assert.deepEqual([...m.corners], [0, 1, 0, 0x2062, 0, 0, 0, 0]);
  assert.equal(m.water[2], true);
  assert.equal(m.patchOnly[4], true);
});

test('standalone planet reads its own terrain and supports unedited planets', () => {
  const planet = { version: 3, format: 'petitmaker.planet', template };
  assert.deepEqual([...parse(JSON.stringify(planet)).levels], [0, 2, 2, 1, 1, 1, 1, 0]);
  planet.template = { ...template, cells: undefined };
  assert.deepEqual([...parse(JSON.stringify(planet)).levels], [0, 1, 1, 1, 1, 1, 1, 0]);
});

test('v1–3 standalone planets recover separate planes on grass and preserve elevated water on save', () => {
  const planet = { format:'petitmaker.planet', template:{
    ...template, cells:undefined, terrain:'2*9,002,0,1,3,0,9', water:'3*1,2*0,1,0,1'
  }};
  for (const version of [1,2,3]) {
    const m = parse(JSON.stringify({...planet,version}));
    assert.deepEqual([...m.levels],[0,1,3,1,2,4,1,0]);
    assert.deepEqual(m.levels,m.baseLevels);
    assert.deepEqual(m.water,[false,false,true,false,false,true,false,false]);
    assert.equal(m.highest,4);
    const native = TerrainTools.open(TerrainTools.create(m).save());
    assert.deepEqual(native.levels,m.levels);
    assert.deepEqual(native.water,m.water);
  }
  const read=changes=>parse(JSON.stringify({...planet,version:3,template:{...planet.template,...changes}}));
  assert.equal(read({water:undefined}).water.some(Boolean),false);
  assert.equal(read({terrain:undefined}).levels[2],1);
  assert.equal(read({terrain:undefined}).water[2],true);
  assert.equal(read({cells:'8*_'}).highest,1);
  assert.equal(read({cells:'8*_'}).water.some(Boolean),false);
  assert.equal(parse(JSON.stringify({...custom,template:planet.template,cells:'8*_'})).highest,1);
  assert.throws(()=>parse(JSON.stringify({...planet,version:4})));
  for(const bad of [{terrain:'8*10'},{terrain:null},{terrain:'9*0'},{terrain:'8*-'},{water:'8*2'},
    {water:[]},{water:'8*1.0'},{water:'7*1'},{cells:null}])assert.throws(()=>read(bad));
});

test('mixed footprints preserve both ramp landings regardless of object order',()=>{
  for(const id of ['hexia','tafa']){
    const d=parse(JSON.stringify(oldRampMap(id))),next=newRamp(d);
    assert.equal(PetitRules.placement(d,next),null);
    d.objects.push(next);
    for(const order of [d.objects,[...d.objects].reverse()]){
      const doc={...d,objects:order},native=TerrainTools.create(doc).save();
      const file=PetitMaps.exportMap(doc);
      assert.deepEqual(JSON.parse(file).footprints['ramp-plank'],[1,3]);
      assert.deepEqual(parse(file).objects,order.map(o=>({...next,x:o.x,id:o.id})));
      assert.equal(TerrainTools.create(doc).save(),native);
      assert.deepEqual(parse(PetitMaps.exportMap(parse(file))).objects,parse(file).objects);
    }
  }
});

test('a blocked ramp expansion prevents lossy Maker export and leaves native save usable',()=>{
  const d=parse(JSON.stringify(oldRampMap()));
  d.objects.push(newRamp(d));
  const blocker={id:'blocker',catalogId:'tree-apple',x:45,y:55,rotation:0,elevation:0};
  assert.equal(PetitRules.placement(d,blocker),null);
  d.objects.push(blocker);
  assert.throws(()=>PetitMaps.exportMap(d),/X 45, Y 56/);
  const doc=TerrainTools.open(TerrainTools.create(d).save());
  assert.deepEqual(doc.objects,d.objects);
});

test('moving an old ramp updates its footprint once and undo restores the original size',()=>{
  const d=parse(JSON.stringify(oldRampMap()));
  const editor=TerrainTools.create(d),old=d.objects[0];
  const moved=PetitRules.snap(d,{...old,x:53,y:58});
  assert.deepEqual(moved,{...newRamp(d),id:'old'});
  assert.deepEqual(PetitCatalog.size(old),{w:1,h:2});
  assert.deepEqual(PetitCatalog.size(moved),{w:1,h:3});
  assert.equal(PetitRules.placement(d,moved,old.id),null);
  editor.replaceObjects([moved]);
  const out=JSON.parse(PetitMaps.exportMap(d));
  assert.deepEqual(out.footprints['ramp-plank'],[1,3]);
  assert.deepEqual(out.objects,[moved]);
  assert.ok(editor.undo());
  assert.deepEqual(d.objects,[old]);
});

test('file detection uses the parsed root and still enforces the Maker limit',()=>{
  const data=JSON.parse(TerrainTools.create(TerrainTools.blank(16,16)).save());
  const {format,...body}=data;
  const open=text=>TerrainTools.open(text,{allowMaker:true});
  const trailing=JSON.stringify({...body,format});
  assert.ok(trailing.indexOf('"format"')>512);
  assert.equal(open(trailing).width,16);
  const maker=JSON.stringify({metadata:{format},...custom});
  assert.equal(open(maker).width,4);
  assert.throws(()=>open(maker+' '.repeat(PetitMaps.maxBytes)),/32 MB/);
});

test('malformed saves, bad dimensions, invalid encodings and oversized runs are rejected', () => {
  const builtin = { version: 3, templateId: 'hexia', cells: '23660*_' };
  assert.throws(() => parse('{broken'));
  for (const value of [
    null, {}, { ...builtin, version: 2 }, { ...builtin, templateId: 'unknown' },
    ...['23659*_', '23661*_', '2147483648*_', '23660*_,', '23660*t1:10', '0*_,23660*_',
      '23660*t2:1:FXXX', '23660*t1:2:B9', '23660*t1:2:SSSS:P:B10', '23660e0*_', '23660*t1:1\n']
      .map(cells => ({ ...builtin, cells })),
    ...[{ width: 257 }, { height: -2 }, { width: 2.5 }, { id: 'mismatch' }, { zones: '8*3' },
      { chunkGrid: { origin: {}, rows: 1, columns: 1 } },
      { landmarks: [{ id: '__plaza__', x: .25, y: 0, width: 1, height: 1 }] }]
      .map(changes => ({ ...custom, template: { ...template, ...changes } }))
  ]) assert.throws(() => parse(JSON.stringify(value)), Error, JSON.stringify(value));
});

const folder = process.argv[2] || process.env.FIX;
const cases = [
  // Dimensions, raised solid non-water cells, water, cut corners, maximum displayed level.
  ['manual-terrain-cuts.json-full.json', 169, 140, 1917, 68, 2, 10],
  ['tafa-original.json-min.json', 169, 140, 10761, 755, 1068, 9],
  ['custom-drawn-designed.json-min.json', 96, 64, 630, 164, 0, 4],
  ['hexia-designed-13-r70.json-min.json', 169, 140, 7160, 1684, 0, 8],
  ['everything.json-min.json', 169, 140, 10698, 1649, 2, 9],
  ['hexia-empty.json-min.json', 169, 140, 588, 0, 0, 2],
  ['tafa-maze-w3.json-min.json', 169, 140, 4438, 0, 0, 3]
];
for (const [file, ...expected] of cases) {
  test(file, { skip: !folder }, () => {
    const m = parse(readFileSync(path.join(folder, file), 'utf8'));
    assert.deepEqual([
      m.width, m.height, m.baseLevels.filter((v, i) => v > 1 && !m.water[i]).length,
      m.water.filter(Boolean).length, m.corners.filter(Boolean).length, m.highest
    ], expected);
    if (file.startsWith('manual')) {
      assert.deepEqual([m.originX, m.originY], [-15, -23]);
      assert.deepEqual(m.plaza, { x: 79, y: 64, width: 20, height: 27 });
      assert.equal(m.levels[42 * 169 + 84], 4);
      assert.equal(m.corners[42 * 169 + 84], 1);
      assert.equal(m.water[59 * 169 + 79], true);
      assert.equal(m.levels[59 * 169 + 79], 2);
    } else if (file.startsWith('tafa-original')) {
      const i = 5 * 169 + 111;
      assert.equal(m.patchOnly.filter(Boolean).length, 373);
      assert.deepEqual([m.patchOnly[i], m.levels[i], m.baseLevels[i], m.corners[i]], [true, 4, 1, 0x5666]);
    } else if (file.startsWith('custom')) {
      assert.equal(m.levels[0], 0);
      assert.equal(m.water[9 * 96 + 46], true);
      assert.equal(m.levels[9 * 96 + 46], 1);
    }
  });
}

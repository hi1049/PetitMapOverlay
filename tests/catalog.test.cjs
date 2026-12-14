// node tests/catalog.test.cjs [directory of decompressed PetitMaker fixture saves]
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
require('../web/catalog.js');
const {items,byId,size,normalize}=PetitCatalog;
const examples=process.argv[2]||process.env.FIX;
const placed={id:'item-1',catalogId:'furniture-harvestsong-bamboo-bed',x:12.5,y:14,rotation:90,elevation:2};

test('local item shelf has all active entries, two floor layers and no landmarks',()=>{
  assert.equal(items.length,827);
  assert.equal(new Set(items.map(i=>i.id)).size,827);
  assert.equal(items.filter(i=>i.floor&&!i.layer).length,29);
  assert.equal(items.filter(i=>i.layer).length,22);
  assert.equal(items.filter(i=>!i.floor).length,776);
  for(const item of items){
    assert.equal(item,byId(item.id));
    assert.match(item.name,/[가-힣]/);
    assert.match(item.color,/^#[0-9a-f]{6}$/i);
    assert(item.en&&item.group&&item.width>0&&item.height>0);
    assert(Number.isInteger(item.width/item.step)&&Number.isInteger(item.height/item.step));
  }
  assert(!items.some(i=>i.disabled||i.id==='facility-station'));
  assert(byId('print-flight-jump-2').disabled);
  assert.equal(byId('road-stone'),byId('path-garden-stone'));
  assert.equal(byId('constructor'),undefined);
});

test('half-cell object anchors, quarter turns, bridges and ramps',()=>{
  assert.equal(byId(placed.catalogId).step,.5);
  assert.deepEqual(size(placed),{w:2.5,h:1.5});
  assert.deepEqual(size({...placed,rotation:180}),{w:1.5,h:2.5});
  assert.deepEqual(size({catalogId:'bridge-plank',rotation:90,spanLength:5}),{w:1,h:5});
  assert.deepEqual(size({catalogId:'bridge-park-arch',rotation:180,spanLength:6}),{w:6,h:2});
  assert.deepEqual(size({catalogId:'ramp-plank',rotation:270}),{w:3,h:1});
  assert.equal(byId('path-garden-stone').plantable,true);
  assert(byId('tree-apple').canPlant);
});

test('picking follows paint order even when a rug or a path was laid last',()=>{
  const at=(catalogId,x=8)=>({catalogId,x,y:7,rotation:0});
  const seat=at('furniture-striped-beach-lounger'),rug=at('decoration-marigold-rug');
  const print=at('print-leaves-spring'),path=at('path-overgrown-dirt');
  const onTop=at('tree-apple');
  for(const objects of [[seat,print,path,rug],[rug,path,print,seat]]){
    assert.equal(PetitCatalog.topAt(objects,8.5,7.5,false),seat);
    assert.equal(PetitCatalog.topAt(objects,8.5,7.5,true),print);
    assert.equal(PetitCatalog.topAt(objects,9.5,7.5,false),rug);
    assert.equal(PetitCatalog.topAt(objects,9,7.5,true),undefined);
    assert.equal(PetitCatalog.topAt([...objects,onTop],8.5,7.5,false),onTop);
  }
  assert.deepEqual([path,print,rug,seat].map(o=>PetitCatalog.drawLayer(byId(o.catalogId))),[0,1,2,3]);
});

test('saved footprint dimensions and unknown item geometry survive normalization without carrying untrusted keys',()=>{
  const future={...placed,catalogId:'future-desk',id:'item-2',x:15.5,onclick:'ignored'};
  const result=normalize([placed,future],{'future-desk':[3,1],[placed.catalogId]:[2,4]},16,16);
  assert.deepEqual(size(result[0]),{w:4,h:2});
  assert.deepEqual(size(result[1]),{w:1,h:3});
  assert(!('onclick' in result[1]));
  assert.deepEqual(normalize(result,undefined,16,16),result);
  const clean=normalize([placed,placed,{...placed,id:'<bad>'},{...placed,catalogId:'facility-station'}],null,16,16);
  assert.equal(new Set(clean.map(o=>o.id)).size,3);
  assert(clean.every(o=>!o.id.includes('<')));
});

test('invalid entries cannot create invalid geometry or oversize placement lists',()=>{
  for(const invalid of [{rotation:15},{rotation:'90'},{x:NaN},{x:.25},{y:16},{elevation:10},
    {width:NaN,height:1},{height:1},{corners:'$$$$'},{patchOnly:1},{spanLength:1},
    {catalogId:'constructor'},{catalogId:'<bad>'}]){
    assert.throws(()=>normalize([{...placed,...invalid}],undefined,16,16));
  }
  assert.throws(()=>normalize([placed],{[placed.catalogId]:[1,257]},16,16));
  assert.throws(()=>normalize(new Array(9).fill({...placed,x:0,y:0}),null,1,1));
});

test('v3 fixture objects retain ids, rotations, half positions and path corners on reopening',{skip:!examples},()=>{
  let total=0;
  for(const file of fs.readdirSync(examples).filter(f=>f.endsWith('.json'))){
    const d=JSON.parse(fs.readFileSync(path.join(examples,file),'utf8'));
    if(d.version!==3||!Array.isArray(d.objects))continue;
    const width=d.template?.width||169,height=d.template?.height||140;
    const entries=normalize(d.objects,d.footprints,width,height);
    assert.equal(entries.length,d.objects.length);
    for(const [i,o] of entries.entries()){
      assert(byId(o.catalogId));
      const {width,height,...record}=o;
      assert.deepEqual(record,d.objects[i]);
      const old=d.footprints?.[o.catalogId];
      if(old && !o.spanLength)assert.deepEqual(size({...o,rotation:0}),{w:old[0],h:old[1]});
    }
    assert.deepEqual(normalize(JSON.parse(JSON.stringify(entries)),null,width,height),entries);
    total+=entries.length;
  }
  assert(total>0);
});

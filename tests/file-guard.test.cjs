'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../web/file-guard.js');
require('../web/terrain.js');
const {inspectImage,readMap}=PetitFiles;

// Only headers are inspected here. Full image decoding runs in the UI tests.
function png(width,height){
  const header=Buffer.alloc(33);
  header.write('89504e470d0a1a0a0000000d49484452',0,'hex');
  header.writeUInt32BE(width,16);header.writeUInt32BE(height,20);
  return new File([header],'map.PNG');
}
function jpeg(width,height,marker=0xc0,metadata=false){
  const data=[Buffer.from([0xff,0xd8])];
  if(metadata){
    const segment=Buffer.alloc(65533);
    segment.writeUInt16BE(0xffe1);segment.writeUInt16BE(segment.length-2,2);
    data.push(segment);
  }
  data.push(Buffer.from([0xff,0xff,marker,0,11,8,height>>8,height,width>>8,width,1,1,0x11,0]));
  return new File(data,'view.jpeg');
}
test('common PNG and JPEG preflight accepts large metadata, progressive JPEG and 8K frames',async()=>{
  for(const file of [png(7680,4320),jpeg(7680,4320),jpeg(7680,4320,0xc2,true)])
    assert.deepEqual(await inspectImage(file),{width:7680,height:4320});
  assert.deepEqual(await inspectImage(png(8000,8000)),{width:8000,height:8000});
});
test('both image formats check each edge, total pixels and valid dimensions',async()=>{
  for(const make of [png,jpeg]){
    for(const pair of [[16385,1],[1,16385],[8000,8001],[0,8],[8,0]])
      await assert.rejects(inspectImage(make(...pair)));
  }
  await assert.rejects(inspectImage(new File(['not a png'],'file.png')));
  await assert.rejects(inspectImage(new File([Buffer.from('ffd8ffe10010','hex')],'file.jpg')));
  await assert.rejects(inspectImage({name:'photo.png',size:96*1024*1024+1}),/96/);
});
test('cancelled and oversized document reads stop before starting a parser',async()=>{
  await assert.rejects(readMap(new File(['{}'],'plan.json'),AbortSignal.abort()),{name:'AbortError'});
  await assert.rejects(readMap({name:'plan.json',size:TerrainTools.maxBytes+1}),/128/);
});

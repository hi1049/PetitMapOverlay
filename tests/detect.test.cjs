'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/detect.js');

function synthetic(o = {}) {
  const { width = 654, height = 540, angle = 13, skew = 3, pitchX = 48.5, pitchY = 37.1,
          noise = 0, clutter = false, line = 120, thickness = 1.6, half = 0, vanish = 0,
          x = width / 2 + 3, y = height / 2 - 3, strip = false } = o;
  const a = angle * Math.PI / 180, b = (angle + skew + 90) * Math.PI / 180;
  const det = Math.sin(b-a);
  const data = new Uint8ClampedArray(width*height*4);
  const bright = (p,s) => Math.min(1,Math.max(0,(thickness+1)*.5-Math.abs(p-s*Math.round(p/s))));
  let seed=5325;
  function rand(){ seed = (Math.imul(1664525,seed)+1013904223) >>> 0; return seed / 4294967296; }
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const u=i+.5-x,v=j+.5-y,scale=det*(1+vanish*v/height);
    const dx=(Math.sin(b)*u-Math.cos(b)*v)/scale,dy=(Math.cos(a)*v-Math.sin(a)*u)/scale;
    const grid = Math.max(bright(dx,pitchX),strip ? 0 : bright(dy,pitchY),
                          half*bright(dx,pitchX/2),strip ? 0 : half*bright(dy,pitchY/2));
    const k=4*(i+width*j);
    const shade=clutter&&((u+88)**2+(v+54)**2<83**2 || i<111 || (j>height*.7 && i>width*.72));
    const texture=shade?rand()*130:line*grid+(rand()-.5)*noise+8*Math.sin(i*.08+j*.03)+10*Math.cos(j*.025);
    data[k]=97+texture; data[k+1]=121+texture;data[k+2]=92+texture;data[k+3]=255;
  }
  return { width,height,data, expected:{pitchX,pitchY,x,y,angle,skew} };
}

for (const settings of [
  {angle:0,skew:0,pitchX:25,pitchY:25},
  {angle:29.7,skew:-10.5,pitchX:44,pitchY:33.5,half:.33,clutter:true},
  {angle:-38.5,skew:-8.8,pitchX:73,pitchY:74,vanish:.09,half:.22},
  {angle:4.25,skew:6.25,pitchX:99,pitchY:70,vanish:.12,half:.26,noise:14},
  {angle:-14,skew:9,pitchX:12,pitchY:10.5,thickness:1.1,line:30,noise:11},
  {angle:19.45,skew:-3.1,pitchX:52,pitchY:59,line:-55,noise:11},
  {angle:6.1,skew:2.1,pitchX:131,pitchY:149,width:2048,height:1440,thickness:3,noise:4},
])test('Grid '+JSON.stringify(settings),()=>{
  const im=synthetic(settings), result=PetitGrid.detect(im);
  assert.ok(result,'miss');
  assert.ok(result.confidence>=0 && result.confidence<=1);
  for(const key of ['pitchX','pitchY','angle','skew','x','y']){
    const tolerance=key.startsWith('pitch') ? .025*im.expected[key] : key.length===1?2:.75;
    assert.ok(Math.abs(result[key]-im.expected[key])<tolerance, key+' '+JSON.stringify(result));
  }
});
test('No calibration on blank, unstructured, or one-axis input',()=>{
  for (const settings of [{line:0},{line:0,noise:170},{line:0,clutter:true,noise:6},{strip:true,angle:12,noise:4}]){
    const result=PetitGrid.detect(synthetic(settings));
    assert.equal(result,null,JSON.stringify({settings,result}));
  }
  assert.equal(PetitGrid.detect(null),null);
  assert.equal(PetitGrid.detect({width:300,height:300,data:[]}),null);
});

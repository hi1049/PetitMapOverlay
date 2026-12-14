// node --test tests/flower.test.cjs
// Optional FLOWER_QA points to the private 512x328 RGB24 15 fps capture.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const samples=require('./recorded-samples.cjs');
require('../web/flower.js');
const width=512,height=328,doc={plaza:{x:79,y:64,width:20,height:27}};

// Concentric colour bands approximate the observable geometry. No source
// artwork or user capture is needed for the regular regression tests.
function scene(x,y,px,py,grid=false,omit=''){
  const data=new Uint8ClampedArray(width*height*4);
  const teal=[74,145,139],warm=[185,145,109],stone=[160,169,173];
  const shear=(x-width/2)*.00042;
  for(let j=0,k=0;j<height;j++)for(let i=0;i<width;i++,k+=4){
    const v=(j+.5-y)/py,u=(i+.5-x)/px-shear*v;
    const z=1+v*(px*.00042);
    const r=Math.hypot(u/z,v/z-.125);
    const seam=Math.cos(8*Math.atan2(v,u))<-.85;
    let colour=teal;
    if(r<1.11)colour=omit==='hub'?stone:warm;
    else if(r>1.7&&r<2.39&&!seam&&omit!=='petals')colour=warm;
    else if(r>2.74&&r<3.15&&omit!=='rim')colour=stone;
    if(j<9||j>277)colour=[48,42,37];
    if(i<155&&j>245)colour=warm;
    const line=grid&&(Math.abs(u-Math.round(u))<.03||Math.abs(v-Math.round(v))<.03);
    for(let channel=0;channel<3;channel++){
      data[k+channel]=colour[channel]+((17*i+23*j)%7)-3+(line?32:0);
    }
    data[k+3]=255;
  }
  return {width,height,data};
}

function check(fit,x,y,px,py){
  assert.ok(fit&&fit.confidence>=.75&&fit.confidence<=1,'missing flower at '+[x,y]);
  assert.ok(Math.hypot(fit.x-x,fit.y-y)<1.5,'grid crossing at '+[fit.x,fit.y]);
  assert.ok(Math.abs(fit.pitchX-px)<.5&&Math.abs(fit.pitchY-py)<.5,'pitch '+[fit.pitchX,fit.pitchY]);
}

test('plaza crossing and local pitches with perspective, clipped rim and white grid',()=>{
  for(const measures of [[245,127,23.3,22.5],[128,52,17.7,16.5],[343,57,17.7,16.5],[355,212,19,19]]){
    for(const grid of [true,false])check(PetitFlower.find(doc,scene(...measures,grid)),...measures);
  }
});

test('an orange object, a plain ring or a non-plaza map cannot set the origin',()=>{
  const args=[245,127,23.3,22.5];
  for(const omit of ['hub','petals','rim']){
    assert.equal(PetitFlower.find(doc,scene(...args,false,omit)),null);
  }
  assert.equal(PetitFlower.find({},scene(...args)),null);
  assert.equal(PetitFlower.find(doc,null),null);
  assert.equal(PetitFlower.find(doc,scene(220,-54,19,18)),null);
});

test('private recording has two zoom levels and rejects scenes outside the plaza',
  {skip:!process.env.FLOWER_QA&&!samples.frames},async t=>{
    const frame=samples.open(t,process.env.FLOWER_QA);
    const at=async sec=>PetitFlower.find(doc,await frame(sec));
    for(const s of [0,1,4,7])check(await at(s),245,127,23.3,22.5);
    for(const s of [20,21,22])check(await at(s),344,57,17.7,16.5);
    check(await at(101),392,92,17.9,17.1);
    check(await at(104),128,52,17.7,16.5);
    check(await at(105),123,154,18.3,17.9);
    for(const s of [12,14,16,99,106,107,108,109,110])assert.equal(await at(s),null);
    for(let s=28;s<=98;s++)assert.equal(await at(s),null);
  });

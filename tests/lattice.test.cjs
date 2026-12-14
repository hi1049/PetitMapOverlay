// node tests/lattice.test.cjs [optional directory of local one-second crops]
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
require('../web/lattice.js');
const {detect}=PetitLattice;

function brush(cx,cy,pitch,angle,skew,perspective=.007,mode='grid'){
  const width=512,height=328,data=new Uint8ClampedArray(4*width*height);
  const a=angle*Math.PI/180,b=(angle+90+skew)*Math.PI/180,det=Math.sin(b-a);
  const yPitch=.976*pitch;
  function offset(x,y){
    const dx=x-cx,dy=y-cy;
    const u=(dx*Math.sin(b)-dy*Math.cos(b))/(pitch*det);
    const v=(dy*Math.cos(a)-dx*Math.sin(a))/(yPitch*det);
    return [u/(1+perspective*v),v/(1+perspective*v)];
  }
  const gap=n=>Math.abs(n-Math.round(n));
  const line=q=>Math.max(0,1-q/.98);
  let seed=903;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const [u,v]=offset(x+.5,y+.5);
    const du=gap(u)*pitch,dv=gap(v)*yPitch;
    const glow=Math.max(0,1-(u*u+v*v)/26);
    const cross=mode==='strip'?line(du):Math.max(line(du),line(dv));
    const half=mode==='strip'?0:Math.max(line(gap(2*u)*pitch/2),line(gap(2*v)*yPitch/2));
    const core=mode==='strip'?0:Math.max(0,1-(du+dv)/2.4);
    const ink=mode==='none'?0:glow*(36*cross+18*half+72*core);
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    const level=ink+(seed/4294967296-.5)*9+5*Math.sin(x*.057+y*.08);
    data.set([48+level,111+level,59+level,255],(x+y*width)*4);
  }
  return {img:{width,height,data},offset};
}

test('sub-pixel crosses survive brush changes, half lines and perspective',()=>{
  for(const [x,y,pitch,angle,skew,k] of [
    [83.2,161.75,23.4,-.5,3.6,.007],[418.45,129.08,18.1,.7,-3.5,.007],
    [228.87,203.13,17.7,.08,.6,0],[143.9,80.23,17.65,-1.5,2,.007]
  ]){
    const {img,offset}=brush(x,y,pitch,angle,skew,k);
    const g=detect(img,17.65);
    assert.ok(g&&g.confidence>.7&&g.points.length>=12);
    const [u,v]=offset(g.x,g.y);
    assert.ok(Math.hypot(u-Math.round(u),v-Math.round(v))<.015);
    assert.ok(Math.abs(g.pitchX-pitch/(1-v*k))<.18);
    assert.ok(Math.abs(g.pitchY-.976*pitch/(1-v*k)**2)<.25);
    assert.ok(Math.abs(g.angle-angle)<.35);
    for(const p of g.points){
      const [i,j]=offset(p.x,p.y);
      assert.ok(Math.hypot(i-Math.round(i),j-Math.round(j))<.04);
    }
    assert.deepEqual(detect(img,17.65),g);
  }
});

test('a moving brush preserves the ground phase modulo a full cell',()=>{
  const {img,offset}=brush(201.28,144.33,18.1,0,0,0);
  const a=detect(img,18.1);
  const b=detect(brush(201.28+2*18.1,144.33+18.1*.976,18.1,0,0,0).img,18.1);
  for(const g of [a,b]){
    assert.ok(g);
    for(const n of offset(g.x,g.y))assert.ok(Math.abs(n-Math.round(n))<.01);
  }
});

test('missing, one-axis and unrelated images return null',()=>{
  for(const mode of ['none','strip'])assert.equal(detect(brush(273,130,18,0,0,0,mode).img,18),null);
  assert.equal(detect(null,18),null);
  assert.equal(detect({width:512,height:328,data:[]},18),null);
  const {img}=brush(216,138,18,0,0);
  assert.equal(detect(img,NaN),null);
});

const dir=process.argv[2]||process.env.LATTICE_FRAMES_QA;
test('local game frames before and after zoom, including obscured grids',{skip:!dir},async()=>{
  const sharp=require('sharp');
  let total=0;
  for(let i=0;i<=110;i++){
    const data=await sharp(path.join(dir,i+'.png')).resize(512,328,{kernel:'linear'}).ensureAlpha().raw().toBuffer();
    const start=performance.now();
    const g=detect({width:512,height:328,data},17.65);
    total+=performance.now()-start;
    if(i<5){assert.equal(g,null);continue}
    assert.ok(g,'missed '+i);
    assert.ok(g.pitchX>(i<20?22:17)&&g.pitchX<(i<20?25:19.5),'pitch at '+i);
    assert.ok(Math.abs(g.angle)<1.2&&Math.abs(g.skew)<6,'angle at '+i);
    assert.ok(g.confidence>.45&&g.points.length>=8,'support at '+i);
  }
  console.log('mean detection time (ms)',(total/111).toFixed(2));
});

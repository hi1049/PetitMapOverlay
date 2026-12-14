'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/geometry.js');
require('../web/paint.js');
const G=GridGeometry;
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' vs '+b);
const g={pitchX:99.27,pitchY:70.59,skew:6.19,angle:4.42,fx:84,fy:70,x:926,y:538};
test('four oblique quarter turns restore both measured axes',()=>{
  const r=G.turn(g,1);
  near(r.pitchX,g.pitchY);near(r.pitchY,g.pitchX);
  near(r.angle,g.angle+90+g.skew);near(r.skew,-g.skew);
  for(const k of Object.keys(g))near(G.turn(r,-1)[k],g[k]);
  near(G.nearest(g,-176).angle,g.angle-180);
});
test('perspective-correct plaza corners invert to the template and respect the pole limit',()=>{
  const area={w:169,h:140},view={x:0,y:0,k:1};
  const fit={...g,fx:89.5,fy:81.5,x:955,y:260,pitchX:66.3,pitchY:61.7,angle:-.4,skew:0,perspective:.00675};
  const quad=G.layout(fit,view,area);
  for(const [x,y] of [[79.5,91.5],[99.5,91.5],[89.5,81.5],[89.5,64.5]]){
    const at=PetitPaint.pointAt(quad,x/area.w,y/area.h);
    const {u,v}=G.offset(fit,area,at.x,at.y);
    near(u,x-fit.fx);near(v,y-fit.fy);
    if(y===91.5)assert(Math.abs(at.y-922)<8);
  }
  near(G.perspective({...fit,fy:0},area),.75/140);
  assert(!G.turn(fit,1).perspective);
});
test('a single flower point has the same physical coordinates on both built-in maps',()=>{
  require('../web/map.js');require('../web/camera.js');
  for(const planet of ['hexia','tafa'])for(const flat of [false,true]){
    assert.deepEqual(PetitCamera.flowerCenter(PetitMaps.planet(planet,flat)),{x:89.5,y:81.5});
  }
  assert.equal(PetitCamera.flowerCenter({}),null);
  assert.equal(PetitCamera.flowerCenter({plaza:{x:0,y:0,height:27}}),null);
});
test('full-scale preview and click inversion at several display densities',()=>{
  for(const density of [1,1.25,1.5,2])for(const src of [[0,0],[1920,1080]]){
    const view=G.contain(874,682,...src,density);
    const area={w:169,h:140};
    const fit=src[0]?g:{...g,x:0,y:0};
    const quad=G.layout(fit,view,area);
    const focus=PetitPaint.pointAt(quad,fit.fx/area.w,fit.fy/area.h);
    near(focus.x,view.x+view.k*fit.x);near(focus.y,view.y+view.k*fit.y);
    const cell=PetitPaint.unproject(quad,focus);
    near(cell.x*area.w,fit.fx);near(cell.y*area.h,fit.fy);
    const next=PetitPaint.pointAt(quad,(fit.fx+1)/area.w,fit.fy/area.h);
    near(Math.hypot(next.x-focus.x,next.y-focus.y),g.pitchX*view.k);
  }
});

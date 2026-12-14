// node tests/perimeter.test.cjs [optional private 512 × 328 RGB24 clip at 15 fps]
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const samples=require('./recorded-samples.cjs');
require('../web/map.js');
require('../web/perimeter.js');
const map=PetitMaps.planet('hexia'),{match}=PetitPerimeter;
const width=512,height=328;
const camera={sw:1922,sh:1232,x:961,y:616,pitchX:67,pitchY:66,angle:-.5,skew:0,perspective:.0065};

// Independently tabulated corners of the grass boundary, in furniture units.
const north=[[54,7],[56,7],[56,6],[61,6],[61,7],[67,7],[67,6],[69,6],[69,7],
  [77,7],[77,6],[80,6],[80,7],[84,7],[84,8],[91,8]];
const south=[[15,123],[21,123],[21,124],[24,124],[24,123],[31,123],[31,124],
  [36,124],[36,123],[40,123],[40,124],[53,124],[53,125],[58,125],[58,124],[63,124]];
const west=[[14,82],[14,91],[13,91],[13,97],[14,97],[14,110]];
const east=[[154,21],[154,29],[155,29],[155,33],[154,33],[154,35],[153,35],
  [153,45],[154,45],[154,49],[153,49],[153,59],[152,59],[152,74]];

function render(vertices,fx,fy,g=camera,shift=.5){
  const data=new Uint8ClampedArray(width*height*4);
  const a=g.angle*Math.PI/180,b=(g.angle+90+g.skew)*Math.PI/180;
  function project(x,y){
    const u=x+shift-fx,v=y+shift-fy,z=1-g.perspective*v;
    return [(g.x+(u*g.pitchX*Math.cos(a)+v*g.pitchY*Math.cos(b))/z)*width/g.sw,
      (g.y+(u*g.pitchX*Math.sin(a)+v*g.pitchY*Math.sin(b))/z)*height/g.sh];
  }
  for(let i=1;i<vertices.length;i++){
    const [x,y]=vertices[i-1],[u,v]=vertices[i],len=Math.hypot(u-x,v-y);
    const dx=(u-x)/len,dy=(v-y)/len;
    for(let step=.25;step<len;step+=.55){
      const [cx,cy]=project(x+dx*step,y+dy*step);
      const [tx,ty]=project(x+dx*(step+1),y+dy*(step+1));
      const vx=tx-cx,vy=ty-cy,square=vx*vx+vy*vy;
      for(let row=Math.max(0,Math.floor(cy-5));row<Math.min(height,cy+5);row++){
        for(let col=Math.max(0,Math.floor(cx-5));col<Math.min(width,cx+5);col++){
          const rx=col+.5-cx,ry=row+.5-cy;
          if(Math.abs(rx*vx+ry*vy)<square*.18&&Math.abs(rx*vy-ry*vx)<square*.047)
            data.set([205,180,62,255],4*(col+row*width));
        }
      }
    }
  }
  return {data,width,height};
}

function close(actual,expected,epsilon=.09){
  assert.ok(Math.abs(actual-expected)<epsilon,`Expected ${expected}, got ${actual}`);
}
for(const [name,path,x,y] of [
  ['north',north,70.83,10.09],['south',south,33.72,122.46],
  ['west',west,20.9,94.61],['east',east,155.28,33.76]
]){
  test(name+' grass boundary resolves a local prediction without snapping to whole cells',()=>{
    const img=render(path,x,y);
    for(const [dx,dy] of [[.32,-.27],[-.82,.64],[1.1,-1.14]]){
      const r=match(map,{...camera,fx:x+dx,fy:y+dy},img);
      assert.ok(r&&r.confidence>.75&&r.confidence<=1);
      close(r.fx,x);close(r.fy,y);
    }
  });
}

test('straight boundary changes the perpendicular coordinate only',()=>{
  const x=18.7,y=40.3;
  const img=render([[15,30],[15,46]],x,y);
  const r=match(map,{...camera,fx:x+.51,fy:y-.37},img);
  assert.ok(r);
  close(r.fx,x);
  assert.equal(r.fy,y-.37);
});

test('sand and river limits use different origins',()=>{
  const modes=[
    ['terrain',[[14,119],[15,119],[15,122],[16,122],[16,123],[22,123],[22,124],[24,124],[24,123],[32,123]],19.8,119.3,0],
    ['object',[[4,135],[12,135],[12,136],[13,136],[13,137],[14,137],[14,138],[16,138],[16,139],[26,139],[26,138],[30,138]],17.7,135.2,.5]
  ];
  for(const [shoreKind,path,x,y,shift] of modes){
    const g={...camera,angle:-7.4,skew:1.2,fx:x+.7,fy:y+.62,shoreKind};
    const r=match(map,g,render(path,x,y,g,shift));
    assert.ok(r,shoreKind);close(r.fx,x);close(r.fy,y);
  }
});

test('blank or unrelated views, missing calibration and unknown maps are rejected',()=>{
  const g={...camera,fx:70,fy:10};
  const img=render(north,70,10);
  assert.equal(match(map,g,render([],70,10)),null);
  assert.equal(match(map,g,render([[70,7],[72,7]],70,10)),null);
  assert.equal(match(map,{...g,fy:75},img),null);
  assert.equal(match(map,{...g,pitchX:0},img),null);
  assert.equal(match(map,{...g,fy:1e30},img),null);
  assert.equal(match(map,g,{...img,height:0}),null);
  assert.equal(match(map,g,null),null);
  assert.equal(match({},g,img),null);
});

const file=process.argv[2]||process.env.PERIMETER_QA;
test('private moving-camera samples recover nearby coordinates',{skip:!file&&!samples.frames},async t=>{
  const frame=samples.open(t,file);
  for(const [second,x,y] of [[40,20.9,97.42],[41,20.89,94.67],[52,21.68,11.41],[59,79.16,10.09],
    [64,142.68,10.73],[68,155.27,33.76],[70,155.28,53.81],[92,41.04,124.14]]){
    const r=match(map,{...camera,fx:x+.5,fy:y-.62},await frame(second));
    assert.ok(r,'frame at '+second+' seconds');
    close(r.fx,x,.15);close(r.fy,y,.15);
  }
});

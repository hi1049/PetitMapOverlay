// node tests/perimeter.test.cjs [optional private 512 × 328 RGB24 clip at 15 fps]
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const samples=require('./recorded-samples.cjs');
require('../web/map.js');
require('../web/perimeter.js');
for(const module of ['geometry','lattice','flower','camera'])require('../web/'+module+'.js');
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

const beach=[[14,137],[14,138],[16,138],[16,139],[26,139],[26,138],
  [30,138],[30,137],[32,137],[32,136],[36,136],[36,135],[50,135]];
const picked={...camera,pitchX:88.5,pitchY:85.5,perspective:.117*85.5/1232,
  pinned:true,flowerPin:true,angle:-.9};
const area={x:0,y:0,w:map.width,h:map.height};

test('a plaza pick recovers the dock from beyond the map after two matching sightings',()=>{
  for(const world of [area,{x:-15,y:-23,w:208,h:192}]){
    const step=PetitCamera.tracker();
    const x=26.68,y=135.15,img=render(beach,x,y,picked);
    const start={...picked,fx:x+4-world.x,fy:y+7-world.y};
    const once=step(map,img,start,world,.5).next;
    close(once.fx,start.fx);close(once.fy,start.fy);
    const lost=step(map,render([],0,0),once,world,.5);
    assert.equal(lost.state,'lost');
    const again=step(map,img,lost.next,world,.5).next;
    close(again.fy,start.fy);
    const result=step(map,img,again,world,.5);
    close(result.next.fx+world.x,x);close(result.next.fy+world.y,y);
    assert.equal(result.state,'live');
  }
});

test('returning from a four-cell excursion beyond the south edge restores both coordinates',()=>{
  const shore=[[66,138],[80,138],[80,139],[84,139],[84,138],[89,138],[89,137],[94,137],[94,136],[113,136]];
  const start={...picked,pitchX:67,pitchY:66,angle:0,perspective:.117*66/1232,fx:89.5,fy:138};
  const step=PetitCamera.tracker();
  let g=start;
  // Jump across several cells as if the capture dropped frames. The
  // internal position still needs to follow the portions outside the map.
  const route=[138,138.5,139,139.5,140,144,144,143.5,143,142.5,142,141.5,141,140.5,140,139.5,139,138.5,138,138,138];
  for(const [index,fy] of route.entries()){
    g=step(map,render(shore,start.fx,fy,start),g,area,.5).next;
    if(index===6)assert.ok(g.fy>area.h);
  }
  close(g.fx,start.fx);close(g.fy,start.fy);
});

test('a free pan cannot be undone by repeated shoreline matches',()=>{
  const step=PetitCamera.tracker(),img=render(beach,26.68,135.15,picked);
  let g={...picked,flowerPin:false,flower:true,fx:30.68,fy:139.15};
  for(let i=0;i<5;i++)g=step(map,img,g,area,.5).next;
  close(g.fx,30.68);close(g.fy,139.15);
});

test('a normal automatic fit retains single-axis registration on a straight southern beach',()=>{
  const img=render([[94,136],[113,136]],101,134);
  const result=PetitCamera.tracker()(map,img,{...camera,shoreKind:'object',fx:101.5,fy:133.3},area,.5);
  close(result.next.fx,101.5);close(result.next.fy,134);
});

function lines(...rows){
  const img=render([],0,0);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)
    img.data.set(rows.includes(y)?[128,146,131,255]:[126,92,142,255],(x+y*width)*4);
  return img;
}
test('one confirmed zone line recovers depth only, independent of display grid',()=>{
  for(const doc of [map,PetitMaps.planet('tafa')])for(const basis of [0,.5]){
    const step=PetitCamera.tracker(),img=lines(164);
    let g={...picked,angle:0,fx:32.8,fy:141.5};
    g=step(doc,img,g,area,basis).next;
    close(g.fy,141.5);
    g=step(doc,img,g,area,basis).next;
    close(g.fx,32.8);close(g.fy,137.5);
  }
});
test('ambiguous parallel lines and distant periodic repeats do not shift a pin',()=>{
  for(const [image,fy] of [[lines(164,200),132],[lines(164),130]]){
    const step=PetitCamera.tracker();
    let g={...picked,angle:0,fx:32.8,fy};
    for(let n=0;n<4;n++)g=step(map,image,g,area,.5).next;
    close(g.fx,32.8);close(g.fy,fy);
  }
});

test('a stationary zone boundary rejects false sideways flow on the return leg',()=>{
  function movingSand(pan){
    const img=render([],0,0);
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const u=x+pan;
      const shade=((u*73+y*127+u*y*13)^(u*u*41+y*y*157))&63;
      img.data.set(x===256?[135,185,136,255]:[90+shade,60+shade,100+shade,255],(x+y*width)*4);
    }
    return img;
  }
  const step=PetitCamera.tracker();
  let g={...picked,angle:0,fx:33.5,fy:130};
  g=step(map,movingSand(0),g,area,0).next;
  for(const pan of [18,44,63,89]){
    const result=step(map,movingSand(pan),g,area,0);
    assert.ok(Math.abs(result.dx)>g.pitchX*.5,'expected apparent motion from the texture');
    g=result.next;
    close(g.fx,33.5);
  }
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

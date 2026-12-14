// GAME_ROUTE_QA is optional, local and never bundled. Expected format is
// tightly packed RGB24, 512 x 328, 15 fps, game window only (no browser).
'use strict';
const fs=require('node:fs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
for(const module of ['map','geometry','lattice','flower','perimeter','camera'])require('../web/'+module+'.js');
const doc=PetitMaps.planet('hexia'),area={x:0,y:0,w:doc.width,h:doc.height};
const sw=1922,sh=1232,width=512,height=328;
const black={width,height,data:new Uint8ClampedArray(width*height*4)};
test('missing ground does not introduce movement or change a manual fit',()=>{
  const step=PetitCamera.tracker();
  const g={sw,sh,x:961,y:616,fx:89.5,fy:81.5,pitchX:68,pitchY:66,skew:0,angle:0};
  assert.equal(step(doc,black,g,area,.5),null);
  const fit={...g,flower:true};
  const hold=step(doc,black,fit,area,.5);
  assert.equal(hold.state,'lost');
  assert.deepEqual(hold.next,fit);
  assert.equal(step(doc,black,{...g,angle:90},area,.5),null);
});

function frames(t,file){
  const fd=fs.openSync(file,'r');
  t.after(()=>fs.closeSync(fd));
  const rgb=Buffer.alloc(width*height*3),data=new Uint8ClampedArray(width*height*4);
  const image={width,height,data};
  return i=>{
    assert.equal(fs.readSync(fd,rgb,0,rgb.length,i*rgb.length),rgb.length);
    for(let i=0,j=0;i<rgb.length;i+=3,j+=4){
      data[j]=rgb[i];data[j+1]=rgb[i+1];data[j+2]=rgb[i+2];data[j+3]=255;
    }
    return image;
  };
}
const file=process.env.GAME_ROUTE_QA;
// Coordinates here are terrain coordinates. The furniture readout subtracts
// 0.5 from each axis. Check independent landmarks along all four coasts and
// the return leg, rather than allowing a final plaza fix to hide past drift.
test('plaza, zoom, clockwise circuit, southern boundary and return to plaza',
  {skip:!file},t=>{
    const frame=frames(t,file);
    const anchors=new Map([[4,[90,83.1]],[20,[84.56,87.7]],[40,[20.90,97.42]],
      [52,[21.68,11.41]],[59,[79.16,10.09]],[64,[142.68,10.73]],
      [68,[155.27,33.76]],[70,[155.28,53.81]],[80,[154.82,125.3]],
      [92,[41.04,124.14]],[102,[85.45,89.23]],[104,[96.73,87.98]]]);
    const step=PetitCamera.tracker();
    let fit=PetitCamera.flowerFit(doc,frame(60),sw,sh),seen=0;
    assert.ok(fit&&fit.pitchX>86&&fit.pitchX<91);
    for(let i=60;i<1660;i++){
      const result=step(doc,frame(i),fit,area,.5);
      fit=result.next;
      if(result.seen)seen++;
      assert.ok(fit.fx>=0&&fit.fx<=area.w&&fit.fy>=0&&fit.fy<=area.h,'out of bounds at '+i);
      assert.ok(Math.abs(fit.angle)<1,'unexpected rotation at '+i);
      if(i>=21*15)assert.ok(fit.pitchX>63&&fit.pitchX<73,'zoom at '+i);
      const point=anchors.get(i/15);
      if(point)assert.ok(Math.hypot(fit.fx-point[0],fit.fy-point[1])<.25,
        'at '+i/15+'s got '+fit.fx+', '+fit.fy+' vs '+point);
    }
    assert.ok(seen>1450);
    t.diagnostic('White grid on '+seen+' of 1600 samples');
  });

// Optional second private recording, same RGB layout. Follow from the plaza
// without resetting the camera between trips. The bend at the dock and the
// patterned tile on the sand give independent upper and lower checkpoints.
const south=process.env.SOUTH_ROUTE_QA;
test('manual plaza pick, long circuit, repeated dock approaches and return',
  {skip:!south},t=>{
    const frame=frames(t,south),step=PetitCamera.tracker();
    const anchors=new Map([[145,[34.33,128.89]],[149,[26.66,134.97]],[150,[38.17,135.18]],
      [152,[38.98,126.57]],[154,[33.04,132.81]],[160,[30.82,125.17]],[164,[30.49,139.78]],
      [166,[30.76,126.35]],[169,[26.78,139.72]],[170,[29.19,139.78]],[174,[34.22,121.23]],
      [177,[33.86,139.76]],[180,[36.85,124.75]],[184,[37.22,122.08]]]);
    let g={sw,sh,x:sw/2,y:sh/2,pitchX:93.24,pitchY:88.93,angle:-.86,skew:0,
      perspective:.117*88.93/sh,fx:90.35,fy:82.82,pinned:true,flowerPin:true};
    for(let i=55*15;i<=184*15;i++){
      const result=step(doc,frame(i),g,area,0);
      g=result.next;
      const point=anchors.get(i/15);
      if(!point)continue;
      assert.equal(result.state,'live','held at '+i/15);
      assert.ok(g.fy<=doc.height&&Math.hypot(g.fx-point[0],g.fy-point[1])<.25,
        'at '+i/15+'s got '+g.fx+', '+g.fy+' vs '+point);
    }
  });

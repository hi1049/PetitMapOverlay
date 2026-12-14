// node tests/shore.test.cjs [optional local item screenshot] [optional local river screenshot]
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
require('../web/map.js');
require('../web/shore.js');
const shore=PetitShore,planet=PetitMaps.planet('hexia');
const outer=[
  [4.5,83.5],[4.5,90.5],[3.5,90.5],[3.5,101.5],[2.5,101.5],[2.5,108.5],
  [1.5,108.5],[1.5,112.5],[.5,112.5],[.5,114.5],[1.5,114.5],[1.5,122.5],
  [2.5,122.5],[2.5,126.5],[3.5,126.5],[3.5,128.5],[4.5,128.5],[4.5,135.5],
  [12.5,135.5],[12.5,136.5],[13.5,136.5],[13.5,137.5],[14.5,137.5],
  [14.5,138.5],[16.5,138.5],[16.5,139.5],[26.5,139.5],[26.5,138.5],
  [30.5,138.5],[30.5,137.5],[32.5,137.5],[32.5,136.5],[36.5,136.5],
  [36.5,135.5],[48.5,135.5]
];
const inner=[
  [15,98],[15,115],[14,115],[14,119],[15,119],[15,122],[16,122],[16,123],
  [22,123],[22,124],[24,124],[24,123],[32,123],[32,124],[36,124],[36,123],[41,123]
];
function pos(g,u,v){
  const a=g.angle*Math.PI/180,b=(g.angle+90+g.skew)*Math.PI/180;
  return {x:g.x+u*g.pitchX*Math.cos(a)+v*g.pitchY*Math.cos(b),
    y:g.y+u*g.pitchX*Math.sin(a)+v*g.pitchY*Math.sin(b)};
}
// Render independently tabulated stair vertices as dashes. No real images
// or browser dependencies needed for the corridor and ambiguity tests.
function scene(vertices,fx,fy,angle=-2.25,skew=1.35,width=856,height=608){
  const g={pitchX:34.5,pitchY:34,angle,skew,x:width/2,y:height/2};
  const data=new Uint8ClampedArray(4*width*height);
  for(let i=1;i<vertices.length;i++){
    const [u,v]=vertices[i-1],[x,y]=vertices[i],len=Math.hypot(x-u,y-v);
    const a=pos(g,u-fx,v-fy),b=pos(g,x-fx,y-fy);
    const dx=(b.x-a.x)/len,dy=(b.y-a.y)/len,unit=Math.hypot(dx,dy);
    for(let t=.24;t<len;t+=.55){
      const cx=a.x+t*dx,cy=a.y+t*dy;
      for(let j=Math.max(0,Math.floor(cy-8));j<Math.min(cy+8,height);j++)
        for(let k=Math.max(0,Math.floor(cx-8));k<Math.min(cx+8,width);k++){
          const px=k+.5-cx,py=j+.5-cy;
          if(Math.abs(px*dx+py*dy)<.175*unit**2&&Math.abs(py*dx-px*dy)<.046*unit**2)
            data.set([194,165,52,255],4*(k+j*width));
        }
    }
  }
  return {img:{width,height,data},g};
}

test('find the entire southwest curve on both sides of the beach',()=>{
  for(const [vertices,kind,x0,y0,dx,dy,count] of [
    [outer,'object',3.5,100.5,0,1,35],
    [outer,'object',4.5,135.5,1,0,36],
    [inner,'terrain',13,110,0,1,14],
    [inner,'terrain',14,122,1,0,25]
  ]){
    for(let i=0;i<count;i++){
      const x=x0+dx*i,y=y0+dy*i,label=kind+' at '+x+', '+y;
      const {g,img}=scene(vertices,x,y);
      const match=shore.match(planet,g,img);
      assert.ok(match,label);
      assert.deepEqual([match.kind,match.x,match.y],[kind,x,y],label);
      // Without a brush grid, project the original reference back through
      // the estimate. No origin shift larger than a quarter cell is allowed.
      const guess=shore.infer(planet,img);
      assert.ok(guess,label);
      assert.equal(guess.kind,kind);
      const p=pos(guess,x-guess.fx,y-guess.fy);
      assert.ok(Math.hypot(p.x-g.x,p.y-g.y)<.25*g.pitchY,label);
    }
  }
});

test('far west, dock and non-intersection anchors retain their fractional origin',()=>{
  for(const [vertices,x,y] of [
    [outer,.5,114.5],[outer,24.5,137.5],[outer,15.5,139.5],[inner,12,121],
    [outer,6.2,123.8],[outer,22.15,135.8],[inner,14.3,119.67]
  ]){
    const {g,img}=scene(vertices,x,y,-15);
    const m=shore.match(planet,g,img);
    assert.ok(m);
    assert.ok(Math.hypot(m.x-x,m.y-y)<.025);
    assert.equal(m.kind,vertices===outer?'object':'terrain');
  }
});

test('reject blank images, isolated lines, a single corner and unknown templates',()=>{
  for(const vertices of [[],[[2,120],[2,136]],[[2,120],[2,132],[11,132]]]){
    const {g,img}=scene(vertices,4,127);
    assert.equal(shore.match(planet,g,img),null);
    assert.equal(shore.infer(planet,img),null);
  }
  const {g,img}=scene(outer,24.5,137.5);
  assert.equal(shore.match({},g,img),null);
  assert.equal(shore.infer({},img),null);
  assert.equal(shore.find(planet,g,null),null);
  assert.equal(shore.estimate(planet,null),null);
});

const files=[process.argv[2]||process.env.DOCK_GRID_QA,process.argv[3]||process.env.OFFCENTER_GRID_QA];
test('local dock and river screenshots register with and without measured grids',{skip:!files.every(Boolean)},async()=>{
  const {chromium}=require('playwright');
  const browser=await chromium.launch({headless:true,channel:process.env.QA_BROWSER||'msedge'});
  try{
    const page=await browser.newPage();
    for(const name of ['detect','geometry','planets','catalog','map','shore'])
      await page.addScriptTag({path:path.join(__dirname,'..','web',name+'.js')});
    for(const [i,file] of files.entries()){
      const {g,m,e}=await page.evaluate(async data=>{
        const image=new Image();image.src=data;await image.decode();
        const planet=PetitMaps.planet(),s={el:image,sw:image.width,sh:image.height};
        const g=GridGeometry.measure(image,s.sw,s.sh);
        return {g,m:PetitShore.find(planet,g,s),e:PetitShore.estimate(planet,s)};
      },'data:image/png;base64,'+fs.readFileSync(file).toString('base64'));
      const [kind,x,y]=i?['terrain',12,121]:['object',24.5,137.5];
      assert.ok(g&&m&&e);
      assert.deepEqual([m.kind,m.x,m.y],[kind,x,y]);
      assert.equal(e.kind,kind);
      assert.ok(Math.abs(e.pitchX-g.pitchX)<3&&Math.abs(e.pitchY-g.pitchY)<3);
      const p=pos(e,x-e.fx,y-e.fy);
      assert.ok(Math.hypot(p.x-g.x,p.y-g.y)<10);
    }
  }finally{await browser.close()}
});

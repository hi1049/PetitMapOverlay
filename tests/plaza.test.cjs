// node tests/plaza.test.cjs [optional local upper image] [optional local lower image]
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
require('../web/map.js');
require('../web/plaza.js');
const planet=PetitMaps.planet();
const rad=Math.PI/180;

function project(g,x,y){
  const d=1-g.perspective*(y-g.fy);
  const u=g.pitchX*(x-g.fx)/d,v=g.pitchY*(y-g.fy)/d;
  const a=g.angle*rad,b=(g.angle+90+g.skew)*rad;
  return {x:g.x+Math.cos(a)*u+Math.cos(b)*v,y:g.y+Math.sin(a)*u+Math.sin(b)*v};
}

function scene(top,angle,missing='',perspective=.007){
  const width=1000,height=640,data=new Uint8ClampedArray(width*height*4);
  const g={x:488,y:top?319:138,fx:89.5,fy:top?71.5:81.5,
    pitchX:top?35:33,pitchY:top?34:30.5,angle,skew:.17,perspective};
  const border=top?64.5:91.5,end=top?87.5:68.5;
  const draw=(x0,y0,x1,y1,colour=[203,70,32,255])=>{
    const a=project(g,x0,y0),b=project(g,x1,y1);
    const n=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)*2);
    for(let i=0;i<=n;i++){
      const x=Math.round(a.x+i/n*(b.x-a.x)),y=Math.round(a.y+i/n*(b.y-a.y));
      if(x<1||x>=width||y<1||y>=height)continue;
      for(const p of [0,-1,-width,-width-1])data.set(colour,4*(x+y*width+p));
    }
  };
  draw(79.5,border,79.5,end);
  if(missing!=='side')draw(99.5,border,99.5,end);
  // The wall can cover the central part, leaving only two short arms.
  if(missing!=='left')draw(79.5,border,81.2,border);
  if(missing!=='right')draw(97.8,border,99.5,border);
  if(!missing){
    const y=top?73.5:89.5;
    draw(81.5,y,97.5,y,[85,150,107,255]);
  }
  return {img:{width,height,data},g,border};
}

function near(p,q,tolerance){
  const gap=Math.hypot(p.x-q.x,p.y-q.y);
  assert.ok(gap<tolerance,'error '+gap.toFixed(3)+'px');
}

test('project both outer corners and the selected centre without a half-cell offset',()=>{
  for(const angle of [-6,0,3,8])for(const top of [true,false])for(const missing of ['','inner']){
    const {img,g,border}=scene(top,angle,missing);
    for(const grid of [g,null]){
      const r=PetitPlaza.match(planet,grid,img);
      assert.ok(r);
      assert.equal(r.kind,top?'top':'bottom');
      assert.equal(r.fx,89.5);
      assert.equal(r.fy,top?71.5:81.5);
      near(r,g,grid?1:5);
      for(const x of [79.5,99.5])near(project(r,x,border),project(g,x,border),1);
      assert.ok(Math.abs(r.perspective-g.perspective)<.0003);
    }
  }
});

test('reject incomplete corners, unrelated frames and missing sources',()=>{
  for(const top of [true,false])for(const missing of ['side','left','right']){
    const {img,g}=scene(top,-1,missing);
    assert.equal(PetitPlaza.match(planet,g,img),null);
  }
  const {img}=scene(true,0,'inner',0);
  assert.equal(PetitPlaza.match(planet,null,img),null);
  assert.equal(PetitPlaza.match({},null,img),null);
  assert.equal(PetitPlaza.find(planet,null,null),null);
});

const files=[process.argv[2]||process.env.PLAZA_TOP_QA,process.argv[3]||process.env.PLAZA_BOTTOM_QA];
test('local upper and lower screenshots at multiple scales, including fully masked interiors',
  {skip:!files.every(Boolean)},async()=>{
    const {chromium}=require('playwright');
    const browser=await chromium.launch({headless:true,channel:process.env.QA_BROWSER||'msedge'});
    try{
      const page=await browser.newPage();
      for(const name of ['detect','geometry','planets','catalog','map','plaza'])
        await page.addScriptTag({path:path.join(__dirname,'..','web',name+'.js')});
      for(const [i,file] of files.entries()){
        const cases=await page.evaluate(async data=>{
          const image=new Image();image.src=data;await image.decode();
          const doc=PetitMaps.planet(),results=[];
          for(const scale of [1,.6,1.25]){
            const cv=document.createElement('canvas');
            const sw=cv.width=Math.round(scale*image.width),sh=cv.height=Math.round(scale*image.height);
            const ctx=cv.getContext('2d');
            ctx.drawImage(image,0,0,sw,sh);
            const src={el:cv,sw,sh},g=GridGeometry.measure(cv,sw,sh);
            const withGrid=PetitPlaza.find(doc,g,src),withoutGrid=PetitPlaza.find(doc,null,src);
            ctx.fillRect(.22*sw,.18*sh,.56*sw,.52*sh);
            results.push({scale,fits:[withGrid,withoutGrid,PetitPlaza.find(doc,null,src)]});
          }
          return results;
        },'data:image/png;base64,'+fs.readFileSync(file).toString('base64'));
        for(const {scale,fits} of cases)for(const fit of fits){
          assert.ok(fit);
          assert.equal(fit.kind,i?'bottom':'top');
          assert.deepEqual([fit.fx,fit.fy],[89.5,i?81.5:71.5]);
          const anchor=i?[955,260]:[945,635];
          near(fit,{x:anchor[0]*scale,y:anchor[1]*scale},5*scale);
          const corners=i?[[248,928],[1670,918]]:[[285,197],[1595,183]];
          for(const [j,[x,y]] of corners.entries()){
            const p=project(fit,j?99.5:79.5,i?91.5:64.5);
            near(p,{x:x*scale,y:y*scale},3*scale);
          }
        }
      }
    }finally{await browser.close()}
  });

// node tests/offcenter.test.cjs [optional local river-mode screenshot]
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
require('../web/detect.js');
require('../web/geometry.js');

// Draw at sampled pixel centres so the geometry and detector run together
// without a browser dependency or a game screenshot in the repository.
function synthetic(cx,cy,angle=0,blank=false){
  const w=1600,h=900,pitch=51,requests=[];
  const a=angle*Math.PI/180,co=Math.cos(a),si=Math.sin(a);
  const dist=p=>Math.abs(p-pitch*Math.round(p/pitch));
  const context={
    drawImage(source,left,top,side,height,dx,dy,n){
      this.crop={left,top,k:side/n};
      requests.push(n);
    },
    getImageData(x,y,width,height){
      const {left,top,k}=this.crop,data=new Uint8ClampedArray(4*width*height);
      for(let j=0;j<height;j++)for(let i=0;i<width;i++){
        const dx=left+(i+.5)*k-cx,dy=top+(j+.5)*k-cy;
        const fade=Math.max(0,1-(dx*dx+dy*dy)/(220*220));
        let glow=0;
        if(!blank&&fade>0){
          const u=co*dx+si*dy,v=co*dy-si*dx;
          glow=fade*115*Math.max(0,Math.min(1,2-Math.min(dist(u),dist(v))));
        }
        const index=4*(i+j*width);
        data[index]=80+glow;data[index+1]=115+glow;data[index+2]=95+glow;data[index+3]=255;
      }
      return {data,width,height};
    }
  };
  const original=global.document;
  try{
    global.document={createElement:()=>({getContext:()=>context})};
    return {fit:GridGeometry.measure(null,w,h),requests};
  }finally{
    if(original===undefined)delete global.document;
    else global.document=original;
  }
}

test('left and right brush grids recover source coordinates and oblique rotation',()=>{
  for(const [x,y,a] of [[400,552,0],[1200,348,-18]]){
    const {fit,requests}=synthetic(x,y,a);
    assert(fit);
    assert(Math.abs(fit.pitchX-51)<.6&&Math.abs(fit.pitchY-51)<.6);
    assert(Math.abs(fit.angle-a)<.6);
    // The detected intersection must lie on the selected brush's grid.
    const dx=fit.x-x,dy=fit.y-y,rad=a*Math.PI/180;
    const residual=p=>Math.abs(p-51*Math.round(p/51));
    assert(Math.abs(dx)<100&&Math.abs(dy)<150);
    assert(residual(dx*Math.cos(rad)+dy*Math.sin(rad))<1.5);
    assert(residual(dy*Math.cos(rad)-dx*Math.sin(rad))<1.5);
    assert(requests.length<=4);
    assert(requests.slice(2).every(n=>n<=320));
  }
});
test('preserve centred fast path and reject missing grids',()=>{
  const {fit,requests}=synthetic(800,450);
  assert(fit);assert.equal(requests.length,1);
  assert.equal(synthetic(400,550,0,true).fit,null);
  assert.equal(GridGeometry.measure(null,0,0),null);
});

const imagePath=process.argv[2]||process.env.OFFCENTER_GRID_QA;
test('original river editor screenshot and its mirror at several display scales',{skip:!imagePath},async()=>{
  const {chromium}=require('playwright');
  const browser=await chromium.launch({headless:true,channel:process.env.QA_BROWSER||'msedge'});
  try{
    const page=await browser.newPage();
    for(const name of ['detect','geometry'])await page.addScriptTag({path:path.join(__dirname,'..','web',name+'.js')});
    const results=await page.evaluate(async data=>{
      const img=new Image();img.src=data;await img.decode();
      const samples=[];
      for(const scale of [1,.6,1.25])for(const flip of [false,true]){
        const surface=document.createElement('canvas');
        surface.width=Math.round(img.width*scale);surface.height=Math.round(img.height*scale);
        const ctx=surface.getContext('2d');
        if(flip)ctx.setTransform(-1,0,0,1,surface.width,0);
        ctx.drawImage(img,0,0,surface.width,surface.height);
        const result=GridGeometry.measure(surface,surface.width,surface.height);
        samples.push({scale,flip,w:surface.width,result});
      }
      return samples;
    },'data:image/png;base64,'+fs.readFileSync(imagePath).toString('base64'));
    for(const {scale,flip,w,result:r} of results){
      assert(r);
      assert(Math.abs(r.pitchX/scale-67)<1&&Math.abs(r.pitchY/scale-67)<1);
      assert(Math.abs(r.angle)<.75);
      assert(Math.abs((flip?w-r.x:r.x)/scale-505)<2&&Math.abs(r.y/scale-606)<2);
    }
  }finally{await browser.close()}
});

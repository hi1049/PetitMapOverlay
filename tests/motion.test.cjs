'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../web/geometry.js');
require('../web/motion.js');
const width=416,height=272,sw=1664,sh=1088;
const image=pixel=>{
  const data=new Uint8ClampedArray(width*height*4);
  for(let y=0,i=0;y<height;y++)for(let x=0;x<width;x++,i+=4){
    data[i]=data[i+1]=data[i+2]=pixel(x,y);data[i+3]=255;
  }
  return {width,height,data};
};
// No game pixels needed. Irregular multi-scale texture and fixed toolbars.
const terrain=(x,y)=>105+30*Math.sin(.15*x+.1*y)+28*Math.cos(.21*y-.037*x)+
  20*Math.cos(.002*x*y)+20*Math.sin(.001*(x+2*y)*y)+18*Math.cos(.12*Math.hypot(x+60,y-120));
function scene(dx=0,dy=0,scale=1,angle=0,cursor=0){
  const co=Math.cos(angle)/scale,si=Math.sin(angle)/scale;
  return image((x,y)=>{
    if(y<36||y>height-36||x>width-31)return ((x^y)%13)*14;
    if((x-95-cursor)**2+(y-145)**2<95)return 227;
    const u=x-dx-width/2,v=y-dy-height/2;
    return terrain(co*u+si*v+width/2,-si*u+co*v+height/2);
  });
}
function sampler(){
  const step=PetitMotion.engine();
  return frame=>step(frame,sw,sh);
}
function near(a,b,t=.8){assert.ok(Math.abs(a-b)<=t,`${a} vs ${b} ± ${t}`)}
test('camera movement through many grid cells with fixed HUD and a moving cursor',()=>{
  const update=sampler();
  update(scene());
  let x=0,y=0;
  for(const [u,v] of [[25,-9],[17,0],[14,8],[10,16],[-12,-8],[-18,-16],[0,0]]){
    const m=update(scene(u,v,1,0,-u));
    assert.equal(m.state,'live');
    x+=m.dx;y+=m.dy;
    near(x,4*u);near(y,4*v);
  }
});
test('zoom and rotation about frame centre, with a pan',()=>{
  const update=sampler();
  update(scene());
  const m=update(scene(5,-4,1.04,.045));
  assert.equal(m.state,'live');
  near(m.dx,20);near(m.dy,-16);
  near(Math.hypot(m.a,m.b),1.04,.002);
  near(Math.atan2(m.b,m.a),.045,.002);
});
test('stationary ground, occlusion and an unrelated scene cannot pull the guide',()=>{
  const update=sampler();
  update(scene());
  for(const f of [scene(0,0,1,0,66),scene(),image(()=>0),image(()=>0),image((x,y)=>(x*y*19)%255)]){
    const m=update(f);
    near(m.dx,0,.01);near(m.dy,0,.01);
    assert.equal(m.a,1);assert.equal(m.b,0);
  }
});
test('movement during a temporary blank is recovered against the last textured view',()=>{
  const update=sampler();
  update(scene());
  const first=update(scene(6,3));
  for(let i=0;i<6;i++)assert.equal(update(image(()=>0)).state,'lost');
  const again=update(scene(14,-4));
  assert.equal(again.state,'live');near(first.dx+again.dx,56);near(first.dy+again.dy,-16);
});
test('repeated crossings alone must not cause jumps by multiple grid cells',()=>{
  const grid=x0=>image((x,y)=>(x+x0)%18===0||y%18===0?180:90);
  const update=sampler();
  update(grid(0));
  for(const d of [2,6,8,14,28]){
    const m=update(grid(d));
    assert.equal(m.dx,0);assert.equal(m.dy,0);
  }
});
function beach(dx,dy,t,{flat=false,straight=false,west=false,waves=false}={}){
  const data=new Uint8ClampedArray(width*height*4);
  const steps=[[0,92],[57,109],[93,126],[111,163],[218,180],[328,144],[365,126],[500,126]];
  for(let y=0,i=0;y<height;y++)for(let x=0;x<width;x++,i+=4){
    const u=x-dx,v=y-dy;
    let r=103,g=91,b=124;
    // Waves move independently, on a much more textured surface than land.
    const fringe=waves?14*Math.sin(5*Math.floor((u+t*5)/11)):0;
    const sea=west?u<91+22*Math.sin(v/54):v>(straight?163:155+24*Math.sin(u/93)+.06*u)+fringe;
    if(sea){
      const wave=terrain(x+10*t,y-4*t);
      r=10;g=48+.34*wave;b=91+.54*wave;
    }
    if(!flat){
      // The white grid blinks and the dash phase moves during a camera pan.
      if(t%2&&y<125&&x>100&&x<330&&(y%17===0||x%17===0))r=g=b=168;
      const gold=straight?Math.abs(v-122)<1.1&&(u+t*3)%9<6:
        steps.some(([a,h],j)=>{
          if(!j)return false;
          const [p,l]=steps[j-1];
          return (u>=p&&u<a&&Math.abs(v-l)<1.1&&(u+t*3)%9<6)||
            (Math.abs(u-a)<1.1&&v>=Math.min(h,l)&&v<Math.max(h,l)&&(v+t*2)%9<6);
        });
      if(gold){r=211;g=180;b=54}
    }
    data[i]=r;data[i+1]=g;data[i+2]=b;data[i+3]=255;
  }
  return {width,height,data};
}
test('stepped beach without pier, disappearing grid, animated dashes and moving sea',()=>{
  const update=sampler();let x=0,y=0;
  for(const [t,[a,b]] of [[0,0],[0,0],[12,0],[24,0],[24,8],[24,-6],[0,-6],[-10,0],[0,0]].entries()){
    const m=update(beach(a,b,t));
    if(t)assert.equal(m.state,'live');
    x+=m.dx;y+=m.dy;
    near(x,4*a);near(y,4*b);assert.equal(m.a,1);assert.equal(m.b,0);
  }
});
test('water motion and a single repeating dash line cannot move a stationary guide',()=>{
  for(const options of [{flat:true},{straight:true},{flat:true,straight:true,waves:true}]){
    const update=sampler();
    for(let t=0;t<6;t++){
      const m=update(beach(0,0,t,options));
      near(m.dx,0,.01);near(m.dy,0,.01);
    }
  }
});
test('a curved shoreline alone can track the camera despite animated water',()=>{
  for(const west of [false,true]){
    const update=sampler();let x=0,y=0;
    for(const [t,[a,b]] of [[0,0],[7,0],[7,-5],[17,-5],[0,0]].entries()){
      const m=update(beach(a,b,t,{flat:true,west}));
      if(t)assert.equal(m.state,'live');
      x+=m.dx;y+=m.dy;
      near(x,4*a);near(y,4*b);
    }
  }
});
test('very low contrast sand still supports small pans in each axis',()=>{
  const update=sampler();let x=0,y=0;
  for(const [t,[a,b]] of [[0,0],[6,0],[14,0],[14,-9],[14,5],[0,5],[0,0]].entries()){
    const m=update(image((x,y)=>109+terrain(x-a,y-b)*.04));
    if(t)assert.equal(m.state,'live');
    x+=m.dx;y+=m.dy;
    near(x,4*a);near(y,4*b);
  }
});
test('source transform projects every corner correctly through unequal oblique axes',()=>{
  const g={sw,sh,x:302,y:520,angle:124,skew:-15,pitchX:80,pitchY:59,fx:84.5,fy:102};
  const area={w:169,h:140},view={x:37,y:14,k:.45};
  const m={dx:120,dy:-73,a:.94,b:.117};
  const next=PetitMotion.move(g,m);
  const orig=GridGeometry.layout(g,view,area),after=GridGeometry.layout(next,view,area);
  const cx=view.x+view.k*sw/2,cy=view.y+view.k*sh/2;
  for(let i=0;i<4;i++){
    const x=orig[i].x-cx,y=orig[i].y-cy;
    near(after[i].x,cx+m.a*x-m.b*y+m.dx*view.k,1e-8);
    near(after[i].y,cy+m.b*x+m.a*y+m.dy*view.k,1e-8);
  }
  assert.equal(PetitMotion.move(g,{...m,dx:1e8}),null);
});

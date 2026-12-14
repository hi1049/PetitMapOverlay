// The orange mosaic at the foot of the plaza stays visible when the
// flooring brush hides both the red boundary and the construction grid.
(() => {
  'use strict';
  const directions=Array.from({length:96},(_,i)=>{
    const a=(i+.5)*Math.PI/48;
    return [Math.cos(a),Math.sin(a)];
  });

  // Search for the sequence of coloured bands around the flower, not just
  // orange pixels. This excludes the floor palette, roofs and furnishings.
  function seed(labels,w,h){
    const stride=Math.max(3,Math.round(h/64)),pad=Math.round(h*.026);
    let best=null;
    for(let y=pad;y<h*.84;y+=stride)for(let x=stride;x<w-stride;x+=stride){
      const i=y*w+x;
      if((labels[i]===1)+(labels[i+stride]===1)+(labels[i-stride]===1)+
         (labels[i+stride*w]===1)+(labels[i-stride*w]===1)<2)continue;
      const ratio=.968+.135*(y/h-.5),shear=.135*(x-w/2)/h;
      for(let rx=h*.128;rx<h*.28;rx+=stride*.8){
        const ry=rx*ratio;
        let total=0,n=0;
        for(let j=0;j<96;j+=6){
          const dy=directions[j][1]*ry,dx=directions[j][0]*rx+shear*dy;
          const X=x+1.08*dx,Y=y+1.08*dy;
          if(X<1||X>=w-1||Y<pad||Y>=h*.84)continue;
          n++;
          if(labels[Math.round(Y)*w+Math.round(X)]===2)total++;
          if(labels[Math.round(y+.94*dy)*w+Math.round(x+.94*dx)]===3)total++;
          if(labels[Math.round(y+.815*dy)*w+Math.round(x+.815*dx)]===2)total++;
          if(labels[Math.round(y+.65*dy)*w+Math.round(x+.65*dx)]===1)total++;
          if(labels[Math.round(y+.44*dy)*w+Math.round(x+.44*dx)]===2)total++;
          if(labels[Math.round(y+.25*dy)*w+Math.round(x+.25*dx)]===1)total++;
        }
        const score=total/(6*n);
        if(n>=8&&score>.54&&(!best||score>best.score))best={x,y,rx,ry,shear,score};
      }
    }
    return best;
  }

  // Refine the outer stone ellipse on rays through the detected centre.
  // Fit small changes to its centre and radii in normalised coordinates.
  function refine(c,{data,width:w,height:h},range){
    const {x,y,rx,ry,shear}=c;
    const m=Array.from({length:4},()=>new Float64Array(5));
    let count=0;
    for(const [u,v] of directions){
      const dy=v*ry,dx=u*rx+shear*dy;
      let weight=0,sum=0;
      const step=.5/rx,offset=2/rx;
      for(let r=1-range;r<=1+range;r+=step){
        const X=x+r*dx,Y=y+r*dy;
        if(X<4||X>=w-4||Y<h*.026+3||Y>=h*.84)continue;
        const i=(Math.round(Y-offset*dy)*w+Math.round(X-offset*dx))*4;
        const j=(Math.round(Y+offset*dy)*w+Math.round(X+offset*dx))*4;
        // Average the whole colour transition, since a grid line can
        // introduce a brighter peak next to the real edge.
        const d=data[i]-data[j]+(data[j+1]-data[i+1])*.65-18;
        if(d>0){weight+=d;sum+=d*(r-1)}
      }
      if(!weight)continue;
      const a=[u,v,u*u,v*v,sum/weight];
      for(let i=0;i<4;i++)for(let j=0;j<5;j++)m[i][j]+=a[i]*a[j];
      count++;
    }
    if(count<38)return false;
    for(let i=0;i<4;i++){
      const d=m[i][i];
      if(d<.1)return false;
      for(let j=i;j<5;j++)m[i][j]/=d;
      for(let row=0;row<4;row++)if(row!==i){
        const f=m[row][i];
        for(let j=i;j<5;j++)m[row][j]-=f*m[i][j];
      }
    }
    c.x+=m[0][4]*rx+shear*m[1][4]*ry;c.y+=m[1][4]*ry;
    c.rx*=1+m[2][4];c.ry*=1+m[3][4];
    return true;
  }

  function find(doc,img){
    if(doc?.plaza?.width!==20||doc.plaza.height!==27||!img?.data)return null;
    const {data,width:w,height:h}=img;
    if(w<128||h<96||data.length!==4*w*h)return null;
    const labels=new Uint8Array(w*h);
    let orange=0,teal=0;
    for(let i=Math.floor(h*.026)*w,j=i*4;i<w*h*.84;i++,j+=4){
      const r=data[j],g=data[j+1],b=data[j+2];
      if(r>105&&r-g>10&&g-b>8&&r-b>29&&g>r*.54){labels[i]=1;orange++}
      else if(g-r>24&&b-r>0&&b>g*.65){labels[i]=2;teal++}
      else if(g>85&&Math.abs(g-r)<=24&&Math.abs(g-b)<32)labels[i]=3;
    }
    if(orange<h*h*.006||teal<h*h*.025)return null;
    const c=seed(labels,w,h);
    if(!c||!refine(c,img,.13)||!refine(c,img,.065))return null;
    const {x,y,rx,ry,shear}=c;
    // A small arc clipped by two screen edges can fit the wrong ellipse.
    // Reject pitches inconsistent with the expected local foreshortening.
    if(!(rx>h*.12&&rx<h*.30&&Math.abs(ry/rx-(.968+.135*(y/h-.5)))<.04))return null;
    let n=0,hub=0,band=0,petal=0,ring=0,stone=0,outer=0;
    for(const [u,v] of directions){
      const dy=v*ry,dx=u*rx+shear*dy;
      const at=r=>labels[Math.round(y+r*dy)*w+Math.round(x+r*dx)];
      if(x+1.1*dx<1||x+1.1*dx>w-2||y+1.1*dy<h*.026||y+1.1*dy>=h*.84)continue;
      n++;
      if(at(.24)===1||at(.3)===1)hub++;
      if(at(.44)===2)band++;
      if(at(.63)===1||at(.69)===1)petal++;
      if(at(.82)===2)ring++;
      if(at(.94)===3)stone++;
      if(at(1.08)===2)outer++;
    }
    const confidence=(hub+band+petal+ring+stone+outer)/(6*n);
    if(n<40||confidence<.75||Math.min(hub,band,petal,ring,stone,outer)<.40*n)return null;
    // The rim radius is about 3.15 cells. Its apparent centre lies south
    // of the grid crossing by the motif offset plus perspective foreshortening.
    const pitchX=rx/3.15,pitchY=ry/3.15;
    const lift=pitchY*(.125+1.36*pitchX/h);
    if(x<1||x>=w-1||y-lift<h*.026||y>=h*.84)return null;
    return {x:x+.5-shear*lift,y:y+.5-lift,pitchX,pitchY,confidence};
  }
  globalThis.PetitFlower={find};
})();

// Locate the visible end of the 20-by-27 plaza in source pixels. Only the
// chosen screenshot/frame is read; the map supplies the absolute coordinates.
(() => {
  'use strict';
  const rad=Math.PI/180;
  const clamp=(a,b,x)=>Math.max(a,Math.min(b,x));

  // Thin orange-red runs, rather than all red pixels, keep trees, lit
  // corners of the restricted area, furniture icons and HUD text out.
  function red({width:w,height:h,data}){
    const mask=new Uint8Array(w*h),points=[];
    const max=Math.max(5,w*.0075);
    let total=0;
    for(let y=0;y<h;y++){
      let start=-1;
      for(let x=0;x<=w;x++){
        const i=w*y+x,j=4*i,r=data[j],g=data[j+1],b=data[j+2];
        if(x<w&&r>134&&r-g>67&&g<r*.535&&g>r*.19&&b<g*.9&&data[j+3]>110){
          mask[i]=1;total++;
          if(start<0)start=x;
        }else if(start>=0){
          if(x-start<=max)points.push({x:(x+start)/2,y:y+.5});
          start=-1;
        }
      }
    }
    if(total>w*h*.12||points.length<.45*h||points.length>20*h)return null;
    return {mask,points};
  }

  // Linear regression for side x(y) or crossbar y(x).
  function fit(points,axis){
    let sx=0,sy=0,xx=0,xy=0;
    for(const p of points){
      const x=axis?p.y:p.x,y=axis?p.x:p.y;
      sx+=x;sy+=y;xx+=x*x;xy+=x*y;
    }
    const n=points.length,d=n*xx-sx*sx;
    if(d<1)return null;
    const m=(n*xy-sx*sy)/d,b=(sy-m*sx)/n;
    return {m,b,at:t=>b+m*t};
  }

  // Estimate the two sides independently. They diverge towards the bottom
  // of the view, so a parallel rectangle would shift the far corners.
  function sides(points,w,h){
    const lines=[],tol=Math.max(1.25,h*.0028);
    const bins=new Int32Array(Math.ceil((w+h)/tol)+6);
    while(lines.length<4&&points.length>=h*.21){
      let best=0,intercept=0,slope=0;
      for(let m=-.42;m<=.42;m+=tol*1.5/h){
        bins.fill(0);
        for(const p of points){
          const i=Math.floor((p.x-m*(p.y-h/2)+h/2)/tol);
          bins[i]++;
        }
        for(let i=1;i<bins.length;i++){
          const count=bins[i-1]+bins[i];
          if(count>best){
            best=count;slope=m;intercept=tol*i-h/2;
          }
        }
      }
      if(best<h*.21)break;
      let candidates=points.filter(p=>Math.abs(p.x-intercept-slope*(p.y-h/2))<1.45*tol);
      let line=fit(candidates,true);
      if(!line)break;
      candidates=points.filter(p=>Math.abs(p.x-line.at(p.y))<tol);
      line=fit(candidates,true);
      if(!line)break;
      points=points.filter(p=>Math.abs(p.x-line.at(p.y))>tol*4);
      if(candidates.length<h*.21)continue;
      const trim=Math.floor(.012*candidates.length);
      const top=candidates[trim].y,bottom=candidates[candidates.length-1-trim].y;
      const coverage=candidates.length/(bottom-top+1);
      if(bottom-top<h*.2||coverage<.52)continue;
      lines.push({...line,top,bottom,coverage:Math.min(1,coverage)});
    }
    return lines.sort((a,b)=>a.at(h/2)-b.at(h/2));
  }

  function crossbar(l,r,kind,mask,w,h){
    const y1=l[kind],y2=r[kind];
    const x1=l.at(y1),x2=r.at(y2);
    if(x2-x1<w*.24||Math.abs(y1-y2)>(x2-x1)*.32)return null;
    const pitch=(x2-x1)/20;
    if(pitch<9||Math.min(l.bottom-l.top,r.bottom-r.top)<3.5*pitch)return null;
    const slope=(y2-y1)/(x2-x1),probe=x=>{
      const y0=y1+slope*(x-x1),span=.47*pitch;
      let sum=0,count=0;
      for(let y=Math.max(0,Math.floor(y0-span));y<Math.min(h,y0+span);y++){
        if(mask[y*w+x]){sum+=y+.5;count++}
      }
      return count&&count<=Math.max(5,.14*pitch)?{x:x+.5,y:sum/count}:null;
    };
    // At the lower end stone paving can hide the entire middle part of
    // the red line. Require a matching horizontal arm at *both* corners.
    const sample=[];
    for(const sign of [1,-1]){
      const edge=sign===1?x1:x2,initial=sample.length;
      for(let i=Math.ceil(pitch*.12);i<pitch*1.65;i++){
        const x=Math.floor(edge+sign*i);
        if(x<0||x>=w)continue;
        const p=probe(x);if(p)sample.push(p);
      }
      if(sample.length-initial<.82*pitch)return null;
    }
    let line=fit(sample,false);
    if(!line)return null;
    const tol=Math.max(1.3,pitch*.04);
    const hits=sample.filter(p=>Math.abs(line.at(p.x)-p.y)<tol);
    if(hits.length<2*pitch)return null;
    line=fit(hits,false);
    if(!line)return null;
    function intersect(side){
      const x=(side.b+side.m*line.b)/(1-side.m*line.m);
      return {x,y:line.at(x)};
    }
    const a=intersect(l),b=intersect(r);
    const score=.35*(l.coverage+r.coverage)+.3*Math.min(1,hits.length/(pitch*3));
    return {a,b,kind,score};
  }

  function endFrame({a,b,kind,score},l,r){
    const dx=b.x-a.x,dy=b.y-a.y;
    const width=Math.hypot(dx,dy),co=dx/width,si=dy/width;
    const x=(a.x+b.x)/2,y=(a.y+b.y)/2;
    const slope=m=>(m*co+si)/(co-m*si);
    const ml=slope(l.m),mr=slope(r.m);
    const drift=(ml+mr)/2,k=(mr-ml)/20;
    if(Math.abs(drift)>.19||k<-.0015||k>.018)return null;
    const unit=width/20;
    const point=(u,v)=>({x:x+(u+drift*v)*co-v*si,y:y+(u+drift*v)*si+v*co});
    const distance=p=>(p.y-y)*co-(p.x-x)*si;
    return {x,y,kind,score,co,si,drift,k,unit,point,distance};
  }

  // Refine a predicted row by looking along the same vanishing plane.
  // A green 16-cell boundary lies 9 rows from the top, 2 from the bottom.
  // White brush guides, if present, run exactly through the flower centre.
  function stripe(img,f,v0,green){
    const {width:w,height:h,data}=img,{unit,point,k}=f;
    const span=green?.66:.24,range=(green?7.45:3.7)*(unit+k*v0);
    const step=Math.max(1,Math.round(unit/30));
    const offset=Math.max(2.3,(green?.115:.063)*unit);
    const sample=(x,y)=>{
      if(x<0||x>=w||y<0||y>=h)return NaN;
      const i=4*(Math.floor(x)+w*Math.floor(y));
      return green?2*data[i+1]-data[i]-data[i+2]:(data[i]+data[i+1]+data[i+2])/3;
    };
    const scores=[];
    let peak=-Infinity,at=null;
    for(let t=-Math.floor(span*unit);t<=span*unit;t++){
      const v=v0+t,start=point(-range,v);
      let sum=0,count=0;
      for(let i=0;i<2*range;i+=step){
        const x=start.x+f.co*i,y=start.y+f.si*i;
        const d=sample(x,y)-.5*(sample(x,y-offset)+sample(x,y+offset));
        if(Number.isFinite(d)){sum+=clamp(-35,35,d);count++}
      }
      if(count*step<range*1.6)continue;
      const score=sum/count;
      scores.push({v,score});
      if(score>peak){peak=score;at=v}
    }
    if(peak<(green?12:7))return null;
    let sum=0,weight=0;
    for(const p of scores){
      if(Math.abs(p.v-at)>Math.max(1.6,unit*.06)||p.score<peak*.5)continue;
      sum+=p.v*p.score;weight+=p.score;
    }
    return {v:sum/weight,peak};
  }

  function flower({width:w,height:h,data},f,v0){
    const p=f.point(0,v0),u=f.unit+f.k*v0;
    let weight=0,sx=0,sy=0;
    const sectors=new Uint8Array(12);
    for(let y=Math.max(0,Math.floor(p.y-2.9*u));y<Math.min(h,p.y+2.9*u);y++)
      for(let x=Math.max(0,Math.floor(p.x-2.9*u));x<Math.min(w,p.x+2.9*u);x++){
        const j=4*(y*w+x),r=data[j],g=data[j+1],b=data[j+2];
        if(r<135||r<1.06*g||g<.5*r||b>g*.85||data[j+3]<110)continue;
        const dx=x+.5-p.x,dy=y+.5-p.y;
        const d=Math.hypot(dx,dy)/u;
        if(d>2.85)continue;
        if(d>1.4)sectors[Math.floor((Math.atan2(dy,dx)/Math.PI+1)*6)%12]=1;
        weight++;sx+=x+.5;sy+=y+.5;
      }
    if(weight<3*u*u||weight>13*u*u||sectors.reduce((a,b)=>a+b)<10)return null;
    if(Math.abs(sx/weight-p.x)>.25*u)return null;
    // The ring is foreshortened: its lower half contributes more pixels.
    return f.distance({x:sx/weight,y:sy/weight})-u*12*f.k;
  }

  // In the coordinate system of the crossbar, the observed cell width
  // increases linearly with screen distance v. Inverting scale at each
  // known landmark recovers the vertical pitch at the crossbar itself.
  function calibrate(img,f,g,plaza){
    const {unit:u,k,drift,kind}=f,top=kind==='top';
    const target=top?7:-10,greenRow=top?9:-2;
    const distance=(step,row)=>step*row/(1-row*step*k/u);
    const stepAt=(v,row)=>v*u/((u+k*v)*row);
    const prior=u*clamp(.82,1.08,1+k*((f.y-img.height/2)/u-4));
    const green=stripe(img,f,distance(prior,greenRow),true);
    let step=prior;
    if(green){
      const fromGreen=stepAt(green.v,greenRow);
      if(Math.abs(fromGreen/prior-1)<.08)step=fromGreen;
    }
    const angle=Math.atan2(f.si,f.co)/rad;
    let aligned=false;
    if(g&&Number.isFinite(g.x)&&Number.isFinite(g.y)){
      const v=f.distance(g),unit=u+k*v;
      const centre=f.point(0,v);
      const col=((g.x-centre.x)*f.co+(g.y-centre.y)*f.si)/unit;
      const row=v*u/(step*unit),n=Math.round(row);
      const measured=stepAt(v,n),pitch=step*(unit/u)**2;
      if(n*target>0&&Math.abs(row-n)<.28&&Math.abs(col-Math.round(col))<.23&&
         Math.abs(measured/step-1)<.065&&Math.abs(angle-g.angle)<5&&
         Math.abs(g.pitchX/unit-1)<.09&&Math.abs(g.pitchY/pitch-1)<.12){
        step=measured;aligned=true;
      }
    }
    let v=distance(step,target);
    const motif=top?null:flower(img,f,v);
    if(motif!==null&&Math.abs(motif-v)<.28*u){
      const row=stripe(img,f,motif,false);
      v=row&&Math.abs(row.v-motif)<.16*u?row.v:motif;
    }
    // Reject featureless red HUD frames and unrelated parallel edges.
    if(!aligned&&!green&&motif===null&&k<.002)return null;
    const point=f.point(0,v),pitchX=u+k*v;
    if(point.x<0||point.x>=img.width||point.y<0||point.y>=img.height)return null;
    const pitchV=v*pitchX/(target*u);
    const perspective=k*pitchV/pitchX;
    const score=f.score*(aligned||motif!==null||green?1:.86);
    return {...point,fx:plaza.x+.5+plaza.width/2,fy:plaza.y+.5+(top?target:plaza.height+target),
      angle,skew:-Math.atan(drift)/rad,pitchX,pitchY:pitchV*Math.hypot(1,drift),
      perspective,kind,score};
  }

  function match(doc,g,img){
    const plaza=doc?.plaza;
    if(plaza?.width!==20||plaza.height!==27||!img?.data)return null;
    const {width:w,height:h}=img;
    const redLines=red(img);if(!redLines)return null;
    const lines=sides(redLines.points,w,h);
    const matches=[];
    for(let i=0;i<lines.length;i++)for(let j=i+1;j<lines.length;j++){
      const left=lines[i],right=lines[j];
      for(const kind of ['top','bottom']){
        const end=crossbar(left,right,kind,redLines.mask,w,h);
        if(!end)continue;
        const frame=endFrame(end,left,right);
        const result=frame&&calibrate(img,frame,g,plaza);
        if(result&&result.score>.65)matches.push(result);
      }
    }
    matches.sort((a,b)=>b.score-a.score);
    if(matches.length>1&&matches[0].score-matches[1].score<.08)return null;
    return matches[0]||null;
  }
  function find(doc,g,source){
    if(!doc?.plaza||!source?.el||!source.sw||!source.sh)return null;
    const {el,sw,sh}=source,scale=Math.min(1,1600/sw,1100/sh);
    const canvas=document.createElement('canvas');
    canvas.width=Math.round(sw*scale);canvas.height=Math.round(sh*scale);
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(el,0,0,canvas.width,canvas.height);
    const grid=g&&{...g,x:g.x*scale,y:g.y*scale,pitchX:g.pitchX*scale,pitchY:g.pitchY*scale};
    const result=match(doc,grid,ctx.getImageData(0,0,canvas.width,canvas.height));
    if(result)for(const key of ['x','y','pitchX','pitchY'])result[key]/=scale;
    return result;
  }
  globalThis.PetitPlaza={find,match};
})();

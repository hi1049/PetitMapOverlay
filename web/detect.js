// Read an RGBA crop from the visible terrain grid. The output is local to the
// crop, in original image pixels, with screen-positive clockwise angles.
// This file neither accesses the display nor stores or transmits image data.
(function installDetector() {
  'use strict';
  const rad = Math.PI / 180;
  function weightedPoints(img) {
    const { width:w, height:h, data } = img;
    const side = Math.min(w,h), step = Math.max(1,Math.round(side / 780));
    const n = 2*Math.floor(side / (2*step));
    const r = n/2, ox = Math.floor(w/2)-r*step, oy = Math.floor(h/2)-r*step;
    const gray = new Float32Array(n*n);
    for(let y=0;y<n;++y) for(let x=0;x<n;++x) {
      let v=0;
      for(let j=0;j<step;++j) {
        let k=4*((oy+step*y+j)*w + ox+step*x);
        for(let i=0;i<step;++i,k+=4) {
          // White grid strokes stand out against saturated grass or water.
          const a=data[k], b=data[k+1], c=data[k+2];
          v+=(.7*Math.min(a,b,c)+.1*(a+b+c))*data[k+3];
        }
      }
      gray[y*n+x]=v/(step*step*255);
    }
    // Isolated edges of scenery are poor evidence. A thin line is brighter
    // (or darker) than BOTH of its neighbours along one or both axes.
    const xx=[], yy=[], vv=[];
    for(let y=4;y<n-4;++y) for(let x=4;x<n-4;++x) {
      const dx=x+.5-r, dy=y+.5-r, d=(dx*dx+dy*dy)/(r*r);
      if(d>=.98)continue;
      const i=y*n+x, c=gray[i];
      const a=c-Math.max(gray[i-3],gray[i+3]), b=c-Math.max(gray[i-3*n],gray[i+3*n]);
      const v=Math.max(a,b,.55*(Math.min(gray[i-3],gray[i+3])-c),.55*(Math.min(gray[i-3*n],gray[i+3*n])-c));
      if(v<3)continue;
      xx.push(dx);yy.push(dy);vv.push((Math.min(40,v)+.56*Math.max(0,v-40))*(1-.6*d));
    }
    return {x:Float32Array.from(xx),y:Float32Array.from(yy),v:Float32Array.from(vv),r,step};
  }

  function project(p,deg,rough=false) {
    // Project points on the perpendicular axis. Long parallel strokes create
    // concentrated peaks. Subsample deterministically for the coarse scan.
    const nx=-Math.sin(deg*rad),ny=Math.cos(deg*rad);
    const {x,y,v,r}=p;
    const bins=new Float32Array(2*r+2);
    const stride=rough ? Math.max(1,Math.floor(x.length/38000)) : 1;
    for(let start=0;start<x.length;start+=stride){
      const i=start+(stride===1?0:Math.floor(((Math.imul(start,0x9e3779b9)>>>0)/4294967296)*stride));
      if(i>=x.length)break;
      const u=r+nx*x[i]+ny*y[i],j=u|0;
      bins[j]+=v[i]*(1-(u-j)); bins[j+1]+=v[i]*(u-j);
    }
    const result=new Float32Array(2*r+1);
    let power=0;
    for(let j=5;j<2*r-4;++j) {
      const center=(bins[j-1]+2*bins[j]+bins[j+1])*.25;
      const off=(bins[j+4]+bins[j+5]+bins[j-4]+bins[j-5])*.25;
      const val=result[j]=Math.max(0,center-off);
      power+=val*val;
    }
    return {deg,power,result};
  }
  function family(p,deg,lo,hi) {
    let peak=project(p,deg);
    for(const step of [.25,.05]){
      const center=peak.deg;
      for(let i=-4;i<=4;i++)if(i) {
        const candidate=project(p,center+i*step);
        if(candidate.power>peak.power)peak=candidate;
      }
    }
    // Perspective varies neighbouring line angles. Track each individually.
    const vals=peak.result, dirs=Array.from(vals,()=>peak.deg);
    for(let u=-14;u<=14;u++)if(u) {
      const a=peak.deg+u*.5;
      const t=project(p,a);
      for(let j=0;j<vals.length;j++)if(t.result[j]>vals[j]){vals[j]=t.result[j];dirs[j]=a;}
    }
    const idx=Array.from(vals.keys()).filter(i=>vals[i]>vals[i-1]&&vals[i]>=vals[i+1]).sort((a,b)=>vals[b]-vals[a]);
    const top=vals[idx[0]];
    const lines=[];
    for(const i of idx){
      const v=vals[i];
      if(v<top*.12 || lines.length>=96)break;
      if(lines.some(q=>Math.abs(i-p.r-q.pos)<3))continue;
      const delta=(vals[i+1]-vals[i-1])/(2*(2*v-vals[i+1]-vals[i-1]));
      lines.push({pos:i-p.r+delta,angle:dirs[i],weight:v/top});
    }
    let best=0,fit;
    const shortlist=lines.slice(0,22);
    // The faint halfway grid is not a full terrain tile. Reward regularly
    // repeated *strong* ridges, accounting for empty slots between them.
    for(const first of lines.slice(0,5))for(const second of shortlist) {
      const distance=Math.abs(first.pos-second.pos);
      for(let n=1;n<=Math.min(9,distance/lo);n++) {
        const pitch=distance/n;
        if(pitch>hi)continue;
        const phase=first.pos-Math.round(first.pos/pitch)*pitch;
        const slots=new Map();
        let strength=0;
        for(const line of lines) {
          const k=Math.round((line.pos-phase)/pitch);
          const err=Math.abs(line.pos-phase-k*pitch);
          const tol=Math.min(.19*pitch,1+.09*pitch);
          if(err>=tol||slots.has(k))continue;
          const w=line.weight*line.weight*(1-.65*(err/tol)**2);
          strength+=w;slots.set(k,{...line,k,w});
        }
        if(slots.size<3 || !slots.has(0))continue;
        const score=strength*pitch**.33*Math.min(1, slots.size/4);
        if(score>best){best=score;fit=Array.from(slots.values())}
      }
    }
    if(!fit)return null;
    // Weighted linear fit near the centre, suppressing distant foreshortening.
    let sum=0,s1=0,s2=0,sx=0,skx=0,sa=0,ska=0;
    for(const {w,pos,angle,k} of fit){
      const f=Math.sqrt(w)/(1+.2*k*k);
      sum+=f;s1+=f*k;s2+=f*k*k;sx+=f*pos;skx+=f*pos*k;sa+=f*angle;ska+=f*angle*k;
    }
    const den=sum*s2-s1*s1;
    const span=(sum*skx-s1*sx)/den;
    const origin=(s2*sx-s1*skx)/den;
    const angle=(s2*sa-s1*ska)/den;
    const regularity=fit.reduce((s,a)=>s+a.w,0);
    const covered=regularity/lines.reduce((s,a)=>s+a.weight*a.weight,0);
    return {angle,span,origin,covered,regularity};
  }
  function detect(img,options={}){
    if(!img||!Number.isInteger(img.width)||!Number.isInteger(img.height)||Math.min(img.width,img.height)<76||
       img.data?.length!==4*img.width*img.height)return null;
    const p=weightedPoints(img);
    if(p.x.length<100)return null;
    const scores=[];
    for(let a=-90;a<90;++a)scores.push({deg:a,power:project(p,a,true).power});
    scores.sort((a,b)=>b.power-a.power);
    const baseline=scores[90].power;
    if(!(baseline>0))return null;
    const peaks=[];
    const lo=Math.max(5,(options.minPitch||8)/p.step);
    const hi=Math.min(.77*p.r,(options.maxPitch||Infinity)/p.step);
    if(lo>hi)return null;
    for(const item of scores){
      if(peaks.length>=6||item.power<baseline*2.3)break;
      if(peaks.some(t=>Math.abs(Math.sin(rad*(t.deg-item.deg)))<.23))continue;
      peaks.push({deg:item.deg,fit:family(p,item.deg,lo,hi)});
    }
    // Confidence is the portion of ridge energy explained by the lattice,
    // not a probability. Insist on independent support from both axes.
    const good=peaks.filter(t=>t.fit && t.fit.covered>.4 && t.fit.regularity>1.22);
    for(let i=0;i<good.length;i++)for(let j=i+1;j<good.length;j++){
      let a=good[i].fit,b=good[j].fit;
      if(Math.abs(a.angle)>Math.abs(b.angle))[a,b]=[b,a];
      const angle=a.angle, va=b.angle<angle?b.angle+180:b.angle;
      const skew=va-angle-90, det=Math.cos(skew*rad);
      if(Math.abs(skew)>36 || a.span/b.span<.48 || a.span/b.span>2.1)continue;
      // Convert normal distances to the oblique basis, and solve the two
      // nearest line equations to get a local snap point.
      const h=a.origin,v=b.angle===va?-b.origin:b.origin;
      const x=(Math.cos(angle*rad)*v+Math.cos(va*rad)*h)/det;
      const y=(Math.sin(angle*rad)*v+Math.sin(va*rad)*h)/det;
      return {x:Math.floor(img.width/2)+x*p.step,y:Math.floor(img.height/2)+y*p.step,
        angle,skew,pitchX:b.span*p.step/det,pitchY:a.span*p.step/det,confidence:Math.min(1,a.covered,b.covered)};
    }
    return null;
  }
  // Both the file:// bundle and loopback page can build a local worker
  // from the same detector, without fetching another script.
  globalThis.PetitGrid={detect,workerSource:()=>'('+installDetector.toString()+')();'};
})();

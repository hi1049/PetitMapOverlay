// Match dashed build boundaries to the fixed southwest coastline. Only the
// short yellow strokes are retained during matching, never the source image.
(() => {
  'use strict';
  const rad=Math.PI/180;
  const median=xs=>{
    const s=xs.slice().sort((a,b)=>a-b),m=s.length>>1;
    return s.length?(s[m]+s[(s.length-1)>>1])/2:0;
  };
  const mod=x=>x-Math.round(x);
  const angleDiff=(a,b)=>mod((a-b)/180)*180;

  function boundaries(doc,kind){
    const zone=(x,y)=>x<0||y<0||x>=doc.width||y>=doc.height?0:doc.zones[x+y*doc.width];
    // In item mode the outer line is the sand/sea boundary on the object
    // lattice. In river mode all four corners of a terrain cell must rest
    // on grass. Its boundary is on the unshifted terrain lattice instead.
    const terrain=kind==='terrain';
    const inside=terrain?(x,y)=>zone(x,y)===2&&zone(x-1,y)===2&&zone(x,y-1)===2&&zone(x-1,y-1)===2:
      (x,y)=>zone(x,y)===1;
    const outside=terrain?(x,y)=>!inside(x,y):(x,y)=>zone(x,y)===0;
    const edges=[[],[]];
    // Include a margin around the target to disambiguate repeating steps.
    for(let y=83;y<doc.height;y++)for(let x=0;x<Math.min(52,doc.width);x++){
      if(!inside(x,y))continue;
      if(outside(x,y-1))edges[0].push([x,y]);
      if(outside(x,y+1))edges[0].push([x,y+1]);
      if(outside(x-1,y))edges[1].push([x,y]);
      if(outside(x+1,y))edges[1].push([x+1,y]);
    }
    return edges;
  }

  // Principal axes of connected components distinguish dashes from a
  // yellow inventory button, sand, vegetation and most of the HUD text.
  function strokes({width:w,height:h,data}){
    const mask=new Uint8Array(w*h);
    let total=0;
    for(let i=0;i<mask.length;i++){
      const r=data[4*i],g=data[4*i+1],b=data[4*i+2];
      if(r>132&&g>r*.73&&r>=g*.94&&g-b>45&&b<g*.71&&data[4*i+3]>100){
        mask[i]=1;total++;
      }
    }
    if(total<64||total>mask.length*.09)return [];
    const out=[],queue=new Int32Array(total);
    for(let i=0;i<mask.length;i++){
      if(!mask[i])continue;
      let n=1,sx=0,sy=0,xx=0,xy=0,yy=0;
      mask[i]=0;queue[0]=i;
      for(let j=0;j<n;j++){
        const p=queue[j],x=p%w,y=(p-x)/w;
        sx+=x;sy+=y;xx+=x*x;xy+=x*y;yy+=y*y;
        for(let a=p-w;a<=p+w;a+=w)for(let b=a-(x>0);b<=a+(x<w-1);b++){
          if(mask[b]){mask[b]=0;queue[n++]=b}
        }
      }
      if(n<6)continue;
      const x=sx/n,y=sy/n;
      xx=xx/n-x*x;yy=yy/n-y*y;xy=xy/n-x*y;
      const gap=Math.hypot(xx-yy,2*xy);
      const length=Math.sqrt(6*(xx+yy+gap)+1),width=n/length;
      if(length<4||length<1.55*width||length>Math.max(w,h)*.12)continue;
      out.push({x:x+.5,y:y+.5,length,width,angle:Math.atan2(2*xy,xx-yy)/rad/2});
      if(out.length>480)return [];
    }
    return out;
  }

  // Lines perpendicular to an axis have the same fractional coordinate
  // on that axis. Estimate the phase even when (g.x,g.y) is not a crossing.
  function phase(values){
    let best=0,offset=0;
    for(let i=-16;i<16;i++){
      const z=i/32;
      let score=0;
      for(const x of values)score+=Math.max(0,1-5*Math.abs(mod(x-z)));
      if(score>best){best=score;offset=z}
    }
    const centered=values.map(v=>mod(v-offset)).filter(x=>Math.abs(x)<.19);
    return mod(offset+median(centered));
  }
  function project(parts,g,ratio){
    const a=g.angle,b=a+90+(g.skew||0);
    const det=Math.sin((b-a)*rad);
    const p=g.pitchX*ratio,q=g.pitchY*ratio;
    if(!(det>.38&&p>=9&&q>=9))return [];
    const points=[];
    for(const s of parts){
      const dx=Math.abs(angleDiff(s.angle,a)),dy=Math.abs(angleDiff(s.angle,b));
      const axis=dx<dy?0:1,len=axis?q:p;
      if(Math.min(dx,dy)>17||s.length<.13*len||s.length>.5*len||
         s.width<.026*len||s.width>.16*len)continue;
      const x=s.x-g.x*ratio,y=s.y-g.y*ratio;
      const u=(x*Math.sin(b*rad)-y*Math.cos(b*rad))/(p*det);
      const v=(y*Math.cos(a*rad)-x*Math.sin(a*rad))/(q*det);
      points.push({axis,u,v});
    }
    // An isolated HUD label can contain several short yellow strokes, but
    // the boundary always has neighbours one or two cells farther along.
    return points.filter(p=>points.some(q=>{
      const d=(p.u-q.u)**2+(p.v-q.v)**2;
      return d>.6**2&&d<2.5**2;
    }));
  }
  function align(doc,g,parts,ratio,snap){
    if(!doc?.templateId||!doc.zones||!Number.isFinite(g?.x)||!Number.isFinite(g.y)||
       !Number.isFinite(g.angle)||!Number.isFinite(g.pitchX)||!Number.isFinite(g.pitchY))return null;
    const points=project(parts,g,ratio);
    const horizontal=points.filter(s=>!s.axis),vertical=points.filter(s=>s.axis);
    if(points.length<8||horizontal.length<2||vertical.length<2)return null;
    let ox=phase(vertical.map(p=>p.u)),oy=phase(horizontal.map(p=>p.v));
    if(snap){
      if(Math.abs(ox)<.14)ox=0;
      if(Math.abs(oy)<.14)oy=0;
    }
    // Reduce every dash to a directed unit edge; a single very long line
    // alone carries insufficient information to identify a position.
    const keys=[new Map(),new Map()];
    for(const s of points){
      const u=s.u-ox,v=s.v-oy;
      if(Math.abs(mod(s.axis?u:v))>.19)continue;
      const x=s.axis?Math.round(u):Math.floor(u),y=s.axis?Math.floor(v):Math.round(v);
      const id=x+4096*y,previous=keys[s.axis].get(id);
      if(previous)previous.count++;
      else keys[s.axis].set(id,{x,y,count:1});
    }
    const counts=keys.map(map=>map.size);
    if(counts[0]<2||counts[1]<2||counts[0]+counts[1]<6)return null;
    const results=[];
    for(const kind of ['object','terrain']){
      const model=boundaries(doc,kind),votes=new Map(),basis=kind==='object'?.5:0;
      for(let axis=0;axis<2;axis++)for(const p of keys[axis].values()){
        for(const [x,y] of model[axis]){
          const i=x-p.x,j=y-p.y,id=i+4096*j;
          let r=votes.get(id);
          if(!r){
            r={i,j,hits:0,covered:[0,0],first:[null,null],multiple:[false,false]};
            votes.set(id,r);
          }
          const line=axis?x:y;
          if(r.first[axis]===null)r.first[axis]=line;
          else if(r.first[axis]!==line)r.multiple[axis]=true;
          r.covered[axis]++;r.hits+=p.count;
        }
      }
      for(const r of votes.values()){
        if(!r.multiple[0]||!r.multiple[1]||r.hits<7)continue;
        const a=r.covered[0]/counts[0],b=r.covered[1]/counts[1],fraction=r.hits/points.length;
        if(a<.45||b<.45||fraction<.6||r.covered[0]+r.covered[1]<6)continue;
        results.push({kind,x:r.i+basis-ox,y:r.j+basis-oy,score:.35*(a+b)+.30*fraction});
      }
    }
    results.sort((a,b)=>b.score-a.score);
    if(!results.length||results[0].score<.69||results.length>1&&results[0].score-results[1].score<.065)return null;
    return results[0];
  }

  function match(doc,g,img,ratio=1){
    return align(doc,g,strokes(img),ratio,true);
  }
  function read({el,sw,sh}){
    const ratio=Math.min(1,1100/sw,900/sh);
    const canvas=document.createElement('canvas');
    canvas.width=Math.round(sw*ratio);canvas.height=Math.round(sh*ratio);
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(el,0,0,canvas.width,canvas.height);
    return {img:ctx.getImageData(0,0,canvas.width,canvas.height),ratio};
  }
  function find(doc,g,src){
    if(!doc?.templateId||!g||!src?.el||!src.sw||!src.sh)return null;
    const {img,ratio}=read(src);
    return match(doc,g,img,ratio);
  }
  // A clear stair can still calibrate a paused game after its brush grid
  // has vanished. Infer scale from repeated dashes, then refine each axis
  // against the measured distances between parallel levels of the stair.
  function stride(parts){
    const pairs=[];
    for(let i=0;i<parts.length;i++)for(let j=0;j<i;j++){
      const a=parts[i],b=parts[j];
      if(a.y===b.y&&a.x===b.x)continue;
      const x=a.x-b.x,y=a.y-b.y,d=Math.hypot(x,y);
      if(d<1.23*Math.max(a.length,b.length)||d>2.3*Math.min(a.length,b.length)||
         Math.max(a.width,b.width)>1.6*Math.min(a.width,b.width))continue;
      const angle=Math.atan2(y,x)/rad;
      if(Math.abs(angleDiff(angle,a.angle))>10||Math.abs(angleDiff(angle,b.angle))>10)continue;
      const v=Math.abs(angleDiff(angle,0))>45;
      pairs.push({a,b,d,v,angle:angleDiff(angle,v?90:0)});
    }
    if(pairs.length<4)return null;
    const dist=median(pairs.map(p=>p.d));
    const consistent=pairs.filter(p=>Math.abs(p.d/dist-1)<.16);
    if(consistent.length<4)return null;
    const base=median(consistent.map(p=>p.angle));
    const reliable=consistent.filter(p=>Math.abs(p.angle-base)<9);
    if(reliable.length<4||Math.abs(base)>36)return null;
    const pitch=median(reliable.map(p=>p.d))/.55;
    const usable=parts.filter(p=>p.length>pitch*.16&&p.length<pitch*.49&&
      p.width>pitch*.046&&p.width<pitch*.15&&Math.abs(mod((p.angle-base)/90))<.15);
    const angle=v=>{
      const samples=reliable.filter(p=>p.v===v).map(p=>p.angle);
      if(samples.length>=2)return median(samples);
      return median(usable.map(p=>angleDiff(p.angle,v?90:0)).filter(a=>Math.abs(a-base)<6))||0;
    };
    const a=angle(false),b=angle(true);
    if(Math.abs(a-b)>12)return null;
    const x=median(usable.map(p=>p.x)),y=median(usable.map(p=>p.y));
    const g={x,y,pitchX:pitch,pitchY:pitch,angle:a,skew:b-a};
    const points=project(usable,g,1);
    function refine(axis){
      const values=points.filter(s=>s.axis===axis).map(s=>axis?s.u:s.v);
      if(values.length<2)return null;
      let best=-Infinity,factor;
      for(let i=80;i<=122;i++){
        const scale=i/100;
        let cx=0,cy=0;
        for(const v of values){
          const t=2*Math.PI*v/scale;
          cx+=Math.cos(t);cy+=Math.sin(t);
        }
        const score=Math.hypot(cx,cy)/values.length-1.5*(1-scale)**2;
        if(score>best){best=score;factor=scale}
      }
      return best>.54?pitch*factor:null;
    }
    g.pitchX=refine(1);g.pitchY=refine(0);
    if(!g.pitchX||!g.pitchY||Math.abs(g.pitchX/g.pitchY-1)>.16)return null;
    return {g,usable};
  }
  function infer(doc,img,ratio=1){
    const fit=stride(strokes(img));if(!fit)return null;
    const {g,usable}=fit;
    const origin=align(doc,g,usable,1,false);
    if(!origin||origin.score<.77)return null;
    const {kind,score}=origin,basis=kind==='object'?.5:0;
    const fx=Math.round(origin.x-basis)+basis,fy=Math.round(origin.y-basis)+basis;
    const a=g.angle*rad,b=(g.angle+90+g.skew)*rad;
    const u=(fx-origin.x)*g.pitchX,v=(fy-origin.y)*g.pitchY;
    const x=g.x+Math.cos(a)*u+Math.cos(b)*v,y=g.y+Math.sin(a)*u+Math.sin(b)*v;
    if(x<0||x>=img.width||y<0||y>=img.height)return null;
    return {x:x/ratio,y:y/ratio,pitchX:g.pitchX/ratio,pitchY:g.pitchY/ratio,
      angle:g.angle,skew:g.skew,fx,fy,kind,score};
  }
  function estimate(doc,src){
    if(!doc?.templateId||!src?.el||!src.sw||!src.sh)return null;
    const {img,ratio}=read(src);
    return infer(doc,img,ratio);
  }
  globalThis.PetitShore={find,match,estimate,infer};
})();

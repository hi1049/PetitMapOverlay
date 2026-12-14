// Estimate the motion of the ground in the selected window. Only the two
// most recent reference images are needed, at a fraction of source resolution.
(() => {
  'use strict';
  const identity=()=>({dx:0,dy:0,a:1,b:0});
  // The gold dashed boundary stays on the ground when the construction
  // grid disappears. Measure across each stroke, never along a moving dash.
  function boundary(ink,indices,w){
    const h=[],v=[];
    function sample(line,k,x,y,stride,along){
      if(ink[k-stride])return;
      let n=0,s=0,z=0;
      while(n<6&&ink[k+n*stride]){
        const c=ink[k+n*stride];s+=c*n;z+=c;n++;
      }
      if(n===6)return;
      // Reject isolated dots and cross sections of the other axis. A
      // slender line must continue past the gaps between adjacent dashes.
      const center=k+Math.round(s/z)*stride;
      let hits=0;
      for(let t=-7;t<=7;t++){
        if(Math.abs(t)<3)continue;
        const j=center+t*along;
        if(ink[j-stride]||ink[j]||ink[j+stride])hits++;
      }
      if(hits>=4)line.push({t:x,n:y+s/z});
    }
    for(const k of indices){
      const x=k%w,y=k/w|0;
      sample(h,k,x,y,w,1);sample(v,k,y,x,1,w);
    }
    return h.length>=12&&v.length>=12&&h.length+v.length>=56&&h.length+v.length<2*w?{h,v}:null;
  }
  // Match the entire staircase. Each pair votes for the displacement
  // normal to its stroke, with a wider tolerance in the other direction.
  function shorePan(prev,next){
    const r=44,s=2*r+1;
    function votes(from,to){
      const map=new Float32Array(s*s);
      for(const a of from)for(const b of to){
        const t=b.t-a.t,d=b.n-a.n;
        if(Math.abs(d)>=r||Math.abs(t)>r)continue;
        const low=Math.floor(d),i=(low+r)*s+t+r;
        map[i]+=1-(d-low);map[i+s]+=d-low;
      }
      const out=new Float32Array(s*s),norm=9*Math.sqrt(from.length*to.length);
      for(let j=1;j<s-1;j++){
        let sum=0;
        for(let t=-4;t<s;t++){
          const k=j*s+t;
          if(t+4<s)sum+=map[k+4]+.5*(map[k+4-s]+map[k+4+s]);
          if(t>4)sum-=map[k-5]+.5*(map[k-5-s]+map[k-5+s]);
          if(t>=0)out[k]=sum/norm;
        }
      }
      return out;
    }
    const H=votes(prev.h,next.h),V=votes(prev.v,next.v);
    let score=0,x=0,y=0;
    for(let i=0;i<s;i++)for(let j=0;j<s;j++){
      const value=H[j*s+i]*V[i*s+j];
      if(value>score){score=value;x=i;y=j}
    }
    if(score<.025)return null;
    for(let i=0;i<s;i++)for(let j=0;j<s;j++){
      if((i-x)**2+(j-y)**2>25&&H[j*s+i]*V[i*s+j]>score*.85)return null;
    }
    x-=r;y-=r;
    function refine(from,to,d,t){
      let total=0,n=0;
      for(const a of from)for(const b of to){
        if(Math.abs(b.t-a.t-t)>4||Math.abs(b.n-a.n-d)>1.5)continue;
        total+=b.n-a.n;n++;
      }
      return n?total/n:d;
    }
    return {a:1,b:0,dx:refine(prev.v,next.v,x,y),dy:refine(prev.h,next.h,y,x)};
  }
  // On the southwest beach the sea may enter from the bottom or left.
  // Retain the first land crossing on each scanline, ignoring wave texture.
  function profile({water,w,h},bottom){
    const edge=new Int16Array(bottom?w:h),step=bottom?-w:1;
    const start=Math.floor(bottom ? .76*h : .04*w),count=Math.floor(bottom ? .60*h : .86*w);
    const end=(bottom ? .90 : .76)*edge.length;
    let valid=0,breaks=0;
    for(let i=Math.floor((bottom ? .04 : .16)*edge.length);i<end;i++){
      const pos=bottom?start*w+i:i*w+start;
      if(!water[pos])continue;
      for(let k=1;k<count;k++){
        const j=pos+k*step;
        if(water[j]||water[j+step]||water[j+2*step])continue;
        if(k>=8){
          edge[i]=bottom?start-k:start+k;valid++;
          if(edge[i-1]&&Math.abs(edge[i]-edge[i-1])>3)breaks++;
        }
        break;
      }
    }
    // A ragged fringe of independent waves is not a stable contour.
    return valid>=edge.length*.25&&breaks<=valid*.025?{edge,valid}:null;
  }
  function coastPan(prev,next,bottom){
    const a=profile(prev,bottom),b=profile(next,bottom);
    if(!a||!b)return null;
    const r=44,votes=new Uint16Array(r*2+1),scores=new Float32Array(votes.length);
    let best=0,t=0,d=0;
    for(let s=-r;s<=r;s++){
      votes.fill(0);
      for(let i=Math.max(0,-s);i<a.edge.length-Math.max(0,s);i++){
        const delta=b.edge[i+s]-a.edge[i];
        if(a.edge[i]&&b.edge[i+s]&&Math.abs(delta)<=r)votes[delta+r]++;
      }
      for(let j=1;j<2*r;j++){
        const n=votes[j]+.5*(votes[j-1]+votes[j+1]);
        if(n>scores[s+r])scores[s+r]=n;
        if(n>best){best=n;t=s;d=j-r}
      }
    }
    // A straight beach gives no information along its length. Do not
    // follow a wave or choose between two similarly plausible offsets.
    if(best<Math.max(a.valid,b.valid)*.62)return null;
    for(let i=0;i<scores.length;i++)if(Math.abs(i-r-t)>5&&scores[i]>best*.80)return null;
    return {a:1,b:0,dx:bottom?t:d,dy:bottom?d:t};
  }
  function pyramid({data,width:w,height:h}){
    const gray=new Uint8Array(w*h),ink=new Uint8Array(w*h),indices=[],water=new Uint8Array(w*h);
    const left=Math.max(8,w*.04),right=Math.min(w-8,w*.92),start=w*Math.ceil(.16*h),end=w*Math.floor(.76*h);
    let wet=0;
    for(let i=0,j=0;i<gray.length;i++,j+=4){
      const r=data[j],g=data[j+1],b=data[j+2];
      gray[i]=(r*3+g*4+b)>>3;
      if(b>r+53&&g>r+13&&b>g&&r<95){water[i]=1;wet++}
      if(i>=start&&i<end&&r>123&&g>r*.71&&r>=g*.91&&g-b>40&&b<g*.78&&i%w>=left&&i%w<right&&indices.length<w*h*.025){
        ink[i]=g-b;indices.push(i);
      }
    }
    const levels=[{pixels:gray,w,h}];
    if(wet>w*h*.025)levels[0].water=water;
    if(indices.length>=56&&indices.length<w*h*.025)levels.shore=boundary(ink,indices,w);
    for(let l=1;l<=2;l++){
      const prev=levels[l-1].pixels,s=w;
      w>>=1;h>>=1;
      const pixels=new Uint8Array(w*h);
      for(let y=0;y<h;y++)for(let x=0,j=y*s*2;x<w;x++,j+=2)
        pixels[y*w+x]=(prev[j]+prev[j+1]+prev[j+s]+prev[j+s+1]+2)>>2;
      levels.push({pixels,w,h});
    }
    return levels;
  }

  // One textured corner per bin. Skip the title bar, tool palettes, layer
  // switch and fixed undo buttons. A straight line alone has no unique match.
  function corners({pixels:p,w,h,water}){
    const points=[],faint=[],nx=13,ny=9;
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
      const left=Math.max(20,Math.floor(w*(.055+.86*i/nx))),right=Math.min(w-20,w*(.055+.86*(i+1)/nx));
      const top=Math.max(20,Math.floor(h*(.16+.60*j/ny))),end=Math.min(h-20,h*(.16+.60*(j+1)/ny));
      let best=8,point;
      for(let y=top;y<end;y+=3)for(let x=left;x<right;x+=3){
        const k0=y*w+x;
        if(water&&(water[k0]||water[k0-3]||water[k0+3]||water[k0-3*w]||water[k0+3*w]))continue;
        let xx=0,xy=0,yy=0;
        for(let row=-2;row<=2;row++)for(let k=(y+row)*w+x-2,e=k+5;k<e;k++){
          const u=p[k+1]-p[k-1],v=p[k+w]-p[k-w];
          xx+=u*u;yy+=v*v;xy+=u*v;
        }
        const score=(xx*yy-xy*xy)/(xx+yy+1);
        if(score>best){best=score;point={x,y}}
      }
      if(point){
        if(best>480)points.push(point);
        else faint.push({...point,faint:true});
      }
    }
    // Sand has a few shades of contrast. Use its weaker corners only when
    // little other texture is available. Patch uniqueness still has to pass.
    return points.length<36?points.concat(faint):points;
  }

  // Coarse-to-fine patch search avoids aliasing a pan to the nearest grid
  // intersection. Try zero first so a stationary pattern never wins a tie
  // at a non-zero displacement.
  function search(prev,next,x,y,dx,dy,r,faint){
    const {pixels:p,w,h}=prev,q=next.pixels;
    const l=Math.max(dx-r,4-x),u=Math.min(dx+r,w-5-x);
    const t=Math.max(dy-r,4-y),b=Math.min(dy+r,h-5-y);
    let cost=Infinity,bx,by;
    // A plain lattice can repeat dozens of times with the same patch cost.
    // Reject ambiguous coarse matches instead of jumping by whole cells.
    const alternatives=r>2?new Float32Array((u-l+1)*(b-t+1)):null,margin=faint?7:22;
    function check(i,j){
      const d=j*w+i;
      let total=0;
      for(let row=-4;row<=4;row++){
        for(let k=(y+row)*w+x-4,end=k+9;k<end;k++)total+=Math.abs(p[k]-q[k+d]);
        if(total>cost*1.1+margin)break;
      }
      if(alternatives)alternatives[(j-t)*(u-l+1)+i-l]=total;
      if(total<cost){cost=total;bx=i;by=j}
    }
    if(l<=dx&&dx<=u&&t<=dy&&dy<=b)check(dx,dy);
    if(!cost&&bx===0&&by===0)return {dx:0,dy:0,error:0};
    for(let j=t;j<=b;j++)for(let i=l;i<=u;i++)check(i,j);
    if(alternatives){
      for(let j=t;j<=b;j++)for(let i=l;i<=u;i++){
        if((j-by)**2+(i-bx)**2>6&&alternatives[(j-t)*(u-l+1)+i-l]<=cost*1.1+margin)return {error:Infinity};
      }
    }
    return {dx:bx,dy:by,error:cost/81};
  }
  function refine({pixels:p,w,h},{pixels:q},x,y,dx,dy){
    // Inverse compositional Lucas–Kanade refinement at sub-pixel precision.
    let xx=0,xy=0,yy=0;
    for(let j=-5;j<=5;j++)for(let k=(y+j)*w+x-5,e=k+11;k<e;k++){
      const u=p[k+1]-p[k-1],v=p[k+w]-p[k-w];
      xx+=u*u;xy+=u*v;yy+=v*v;
    }
    const det=xx*yy-xy*xy;
    if(det<1)return null;
    const sx=dx,sy=dy;
    for(let n=0;n<5;n++){
      const ix=Math.floor(dx),iy=Math.floor(dy),offset=iy*w+ix;
      if(x+ix<5||y+iy<5||x+ix>=w-6||y+iy>=h-6)return null;
      let ex=0,ey=0,error=0;
      const ax=dx-ix,ay=dy-iy;
      for(let j=-5;j<=5;j++)for(let k=(y+j)*w+x-5,e=k+11;k<e;k++){
        const i=k+offset;
        const r=p[k]-((1-ay)*((1-ax)*q[i]+ax*q[i+1])+ay*((1-ax)*q[i+w]+ax*q[i+w+1]));
        ex+=r*(p[k+1]-p[k-1]);ey+=r*(p[k+w]-p[k-w]);error+=Math.abs(r);
      }
      const u=2*(yy*ex-xy*ey)/det,v=2*(xx*ey-xy*ex)/det;
      dx+=u;dy+=v;
      if(Math.abs(dx-sx)>1.6||Math.abs(dy-sy)>1.6||error>121*16)return null;
      if(u*u+v*v<.0001)break;
    }
    return {x:x-w/2,y:y-h/2,dx,dy};
  }
  function matches(from,to){
    const list=[];
    for(const {x,y,faint} of from.points){
      let dx=0,dy=0;
      for(let l=2;l>=0;l--){
        const m=search(from[l],to[l],x>>l,y>>l,dx*2,dy*2,l===2?10:2,faint);
        if(m.error>18)break;
        dx=m.dx;dy=m.dy;
        if(!l){
          const p=refine(from[0],to[0],x,y,dx,dy);
          if(p)list.push(p);
        }
      }
    }
    return list;
  }

  // Fit displacement = (a + ib) * point + translation about frame centre.
  // Independent moving objects and repeated patterns must not decide the fit.
  function consensus(list,total,w,h){
    // Grid intersections fill most bins but many are indistinguishable.
    // Accept slightly fewer bins only for a large, clear majority of unique
    // matches. The spatial spread and residual checks below still apply.
    const majority=Math.max(20,total*.20,list.length*.60);
    const min=Math.ceil(Math.max(6,Math.min(total*.24,majority),list.length*.43));
    if(list.length<min)return null;
    let best=null,score=0;
    function test(a,b,dx,dy){
      if(a*a+b*b>.0324)return;
      let n=0;
      for(const p of list){
        const u=p.dx-dx-a*p.x+b*p.y,v=p.dy-dy-b*p.x-a*p.y;
        const e=u*u+v*v;
        if(e<2.25)n+=1-e*.23;
      }
      if(n>score){best={a,b,dx,dy};score=n}
    }
    test(0,0,0,0);
    for(let i=0;i<list.length;i++){
      const p=list[i];
      test(0,0,p.dx,p.dy);
      // Spaced pairs produce better conditioned scale and angle estimates.
      for(let j=i+1;j<list.length;j+=Math.ceil(list.length/14)){
        const q=list[j],x=q.x-p.x,y=q.y-p.y,s=x*x+y*y;
        if(s<.0225*w*w)continue;
        const u=q.dx-p.dx,v=q.dy-p.dy,a=(x*u+y*v)/s,b=(x*v-y*u)/s;
        test(a,b,p.dx-a*p.x+b*p.y,p.dy-b*p.x-a*p.y);
      }
    }
    if(score<min*.78)return null;
    const good=list.filter(p=>{
      const {dx,dy,a,b}=best;
      return (p.dx-dx-a*p.x+b*p.y)**2+(p.dy-dy-b*p.x-a*p.y)**2<1.69;
    });
    if(good.length<min)return null;
    let x=0,y=0,u=0,v=0;
    const n=good.length;
    for(const p of good){x+=p.x/n;y+=p.y/n;u+=p.dx/n;v+=p.dy/n}
    let xx=0,yy=0,real=0,imag=0;
    for(const p of good){
      const px=p.x-x,py=p.y-y;
      xx+=px*px;yy+=py*py;
      real+=px*(p.dx-u)+py*(p.dy-v);
      imag+=px*(p.dy-v)-py*(p.dx-u);
    }
    if(xx<(.055*w)**2*n||yy<(.05*h)**2*n||xx+yy<(.1*w)**2*n)return null;
    let a=real/(xx+yy),b=imag/(xx+yy);
    if(Math.hypot(a,b)<.0025||n<10)a=b=0;
    if(Math.hypot(a,b)>.18)return null;
    const dx=u-a*x+b*y,dy=v-b*x-a*y;
    return {a:1+a,b,dx,dy};
  }
  // Delta from the last displayed pose to a new pose on the same keyframe.
  function relative(m,last){
    const det=last.a**2+last.b**2;
    const a=(m.a*last.a+m.b*last.b)/det,b=(m.b*last.a-m.a*last.b)/det;
    return {a,b,dx:m.dx-a*last.dx+b*last.dy,dy:m.dy-b*last.dx-a*last.dy};
  }
  function engine(){
    let anchor,previous,misses=0,last=identity();
    function base(p){
      anchor=p;anchor.points??=corners(p[0]);last=identity();
    }
    function step(image,sw,sh){
      const now=pyramid(image),{w,h}=now[0];
      if(!anchor||w!==anchor[0].w||h!==anchor[0].h){
        base(now);previous=now;
        return {state:anchor.points.length>=6?'watch':'lost',...identity()};
      }
      // Static capture sources can deliver the same frame repeatedly.
      if(previous.points?.length>=6||previous!==anchor){
        const p=previous[0].pixels,q=now[0].pixels;
        let i=0;
        while(i<p.length&&p[i]===q[i])i++;
        if(i===p.length)return {state:'live',...identity()};
      }
      // Compare to a shared reference for small moves to avoid accumulating
      // rounding noise. On a fast drag retry against the previous frame.
      const match=src=>{
        const pan=src.shore&&now.shore&&shorePan(src.shore,now.shore);
        const flow=consensus(matches(src,now),src.points.length,w,h);
        if(!pan){
          if(flow)return flow;
          if(src[0].water&&now[0].water)
            return coastPan(src[0],now[0],true)||coastPan(src[0],now[0],false);
          // A half-cell pan can make most forward patches ambiguous even
          // when the other frame contains enough well-separated landmarks.
          // Invert a complete reverse consensus, never a single grid match.
          if(src.points.length<6)return null;
          now.points??=corners(now[0]);
          const reverse=consensus(matches(now,src),now.points.length,w,h);
          return reverse?relative(identity(),reverse):null;
        }
        if(flow&&(Math.hypot(flow.a-1,flow.b)>.006||
          (flow.a===1&&!flow.b&&Math.hypot(flow.dx-pan.dx,flow.dy-pan.dy)<.15)))return flow;
        return pan;
      };
      let m=match(anchor);
      if(!m&&previous!==anchor){
        base(previous);m=match(anchor);
      }
      if(!m){
        // Keep the last recognisable terrain through black frames and brief
        // occlusion. Rebase after a sustained cut without guessing a distance.
        now.points??=corners(now[0]);
        if(now.points.length>=6&&(anchor.points.length<6||++misses>=3)){
          base(now);previous=now;misses=0;
        }
        return {state:'lost',...identity()};
      }
      misses=0;
      const delta=relative(m,last);
      if(Math.hypot(delta.dx,delta.dy)<.14&&Math.hypot(delta.a-1,delta.b)<.0015){
        previous=now;return {state:'live',...identity()};
      }
      last=m;previous=now;
      if(Math.hypot(m.dx,m.dy)>15||Math.hypot(m.a-1,m.b)>.035)base(now);
      return {...delta,dx:delta.dx*sw/w,dy:delta.dy*sh/h,state:'live'};
    }
    return step;
  }
  // Keep the source anchor inside its window. Express pan in the calibrated
  // oblique cell basis instead of adding CSS pixels or rounding to whole cells.
  function move(g,{a,b,dx,dy}){
    const k=Math.hypot(a,b),r=Math.PI/180;
    const angle=GridGeometry.normalize(g.angle+Math.atan2(b,a)/r);
    const pitchX=g.pitchX*k,pitchY=g.pitchY*k;
    const u=angle*r,v=(angle+90+g.skew)*r;
    const x=g.x-g.sw/2,y=g.y-g.sh/2;
    const tx=dx+(a-1)*x-b*y,ty=dy+b*x+(a-1)*y;
    const det=Math.sin(v-u);
    const fx=g.fx-(Math.sin(v)*tx-Math.cos(v)*ty)/(det*pitchX);
    const fy=g.fy-(Math.cos(u)*ty-Math.sin(u)*tx)/(det*pitchY);
    if(!(Math.abs(fx)<=1024&&Math.abs(fy)<=1024&&pitchX>=2&&pitchY>=2&&pitchX<=1024&&pitchY<=1024))return null;
    return {...g,angle,pitchX,pitchY,fx,fy};
  }
  globalThis.PetitMotion={engine,move};
})();

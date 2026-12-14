// Find luminous intersections on a small game-frame copy. Coordinate units
// here are pixels of that copy, including the half-pixel sample centre.
(() => {
  'use strict';
  // Reuse the scratch array, overwritten in full for each sample.
  let gray;
  function crosses({width:w,height:h,data}){
    const n=w*h;
    if(!gray||gray.length!==n)gray=new Uint8Array(n);
    const p=gray;
    for(let i=0,j=0;i<n;i++,j+=4)p[i]=Math.min(data[j],data[j+1],data[j+2]);
    const result=[];
    const top=Math.max(6,Math.floor(.064*h)),bottom=Math.min(h-6,Math.ceil(.845*h));
    for(let y=top;y<bottom;y++)for(let x=6;x<w-6;x++){
      const i=y*w+x,c=p[i];
      if(c<48||c<=p[i-1]||c<p[i+1]||c<=p[i-w]||c<p[i+w])continue;
      const a=p[i-3*w-3],b=p[i-3*w+3],d=p[i+3*w-3],e=p[i+3*w+3];
      if(c-(a+b+d+e)*.25<15||c-Math.max(a,b,d,e)<5)continue;
      // The intersection has a bright core and four narrow arms. Probe
      // the arms outside the core so flowers and text do not dominate.
      const l=Math.max(p[i-3],p[i-3-w],p[i-3+w])-.5*(a+d);
      const r=Math.max(p[i+3],p[i+3-w],p[i+3+w])-.5*(b+e);
      const t=Math.max(p[i-3*w],p[i-3*w-1],p[i-3*w+1])-.5*(a+b);
      const s=Math.max(p[i+3*w],p[i+3*w-1],p[i+3*w+1])-.5*(d+e);
      if(Math.min(l,r,t,s)<-1||l+r<8||t+s<8)continue;
      const weight=Math.min(1,Math.min(l+r,t+s)/37)*Math.min(1,(c-(a+b+d+e)*.25)/48);
      // Quadratic interpolation of the two perpendicular ridge profiles.
      let ax=0,bx=0,ay=0,by=0,mx=0,my=0;
      for(let k=-3;k<=3;k++){
        mx+=p[i+k*w];my+=p[i+k];
        ax+=p[i+k*w-1];bx+=p[i+k*w+1];
        ay+=p[i+k-w];by+=p[i+k+w];
      }
      if(mx<Math.max(ax,bx)||my<Math.max(ay,by))continue;
      const dx=.5*(bx-ax)/Math.max(1,2*mx-ax-bx),dy=.5*(by-ay)/Math.max(1,2*my-ay-by);
      result.push({x:x+.5+dx,y:y+.5+dy,w:weight});
      if(result.length>520)return [];
    }
    return result;
  }

  // Vote only for adjacent intersections, using the expected spacing to
  // avoid the half-cell and double-cell aliases of ordinary line detectors.
  function pitch(points,axis,expected){
    const low=expected*.69,high=expected*1.39;
    const hist=new Float32Array(Math.ceil(high*2)+5),pairs=[];
    for(let i=0;i<points.length;i++){
      const a=points[i];
      for(let j=i+1;j<points.length;j++){
        const b=points[j];
        if(b.y-a.y>high+1)break;
        const u=axis?b.y-a.y:b.x-a.x,v=axis?b.x-a.x:b.y-a.y;
        const d=Math.abs(u);
        if(d<low||d>high||Math.abs(v)>d*(axis ? .18 : .085)+.4)continue;
        const weight=Math.sqrt(a.w*b.w),index=Math.round(d*2);
        hist[index]+=weight;
        pairs.push({a,b,d,s:v/u,weight});
      }
    }
    let best=0,at=0;
    for(let i=2;i<hist.length-2;i++){
      const vote=hist[i]+.8*(hist[i-1]+hist[i+1])+.4*(hist[i-2]+hist[i+2]);
      if(vote>best){best=vote;at=i*.5}
    }
    if(best<1.6)return null;
    let total=0,dist=0,slope=0;
    for(const p of pairs){
      if(Math.abs(p.d-at)>at*.075)continue;
      total+=p.weight;dist+=p.weight*p.d;slope+=p.weight*p.s;
      p.a[axis]=p.b[axis]=true;
    }
    return total?{pitch:dist/total,slope:slope/total}:null;
  }

  // Fit both tangent vectors around one real crossing. Compare a flat
  // lattice and the game's mild foreshortening in the local brush area.
  function regress(group,z){
    let w=0,u=0,v=0,x=0,y=0,uu=0,vv=0,uv=0,ux=0,uy=0,vx=0,vy=0;
    for(const p of group){
      const k=1/(1-z*p.j),i=p.i*k,j=p.j*k,weight=p.weight;
      w+=weight;u+=weight*i;v+=weight*j;x+=weight*p.x;y+=weight*p.y;
      uu+=weight*i*i;vv+=weight*j*j;uv+=weight*i*j;
      ux+=weight*i*p.x;uy+=weight*i*p.y;vx+=weight*j*p.x;vy+=weight*j*p.y;
    }
    if(w<2.4)return null;
    uu-=u*u/w;vv-=v*v/w;uv-=u*v/w;
    ux-=u*x/w;uy-=u*y/w;vx-=v*x/w;vy-=v*y/w;
    const d=uu*vv-uv*uv;
    if(d<.18*w*w)return null;
    const ax=(ux*vv-vx*uv)/d,bx=(vx*uu-ux*uv)/d;
    const ay=(uy*vv-vy*uv)/d,by=(vy*uu-uy*uv)/d;
    const ox=(x-u*ax-v*bx)/w,oy=(y-u*ay-v*by)/w;
    let error=0;
    for(const p of group){
      const k=1/(1-z*p.j);
      const dx=p.x-ox-(p.i*ax+p.j*bx)*k,dy=p.y-oy-(p.i*ay+p.j*by)*k;
      error+=p.weight*(dx*dx+dy*dy);
    }
    return {ox,oy,ax,ay,bx,by,z,error:Math.sqrt(error/w)};
  }

  // Solve a local affine basis with a robust set of integer row/column
  // assignments. The strongest nearby crossing is the reported anchor.
  function solve(points,axisX,axisY){
    const a=axisX.pitch,b=axisY.pitch,s=axisX.slope,t=axisY.slope;
    const det=1-s*t,limit=Math.max(1.15,.105*Math.min(a,b));
    let best=0,center;
    for(const q of points){
      if(!q[0]||!q[1])continue;
      let score=0;
      for(const p of points){
        const dx=p.x-q.x,dy=p.y-q.y;
        if(Math.abs(dx)>6*a||Math.abs(dy)>6*b)continue;
        const x=(dx-t*dy)/det,y=(dy-s*dx)/det;
        const i=Math.round(x/a),j=Math.round(y/b);
        const e=(x-i*a)**2+(y-j*b)**2;
        if(e<limit**2)score+=p.w*(1-.55*e/(limit**2))/(1+.05*(i*i+j*j));
      }
      if(score>best){best=score;center=q}
    }
    if(!center||best<3)return null;
    let model={ox:center.x,oy:center.y,ax:a,ay:a*s,bx:b*t,by:b,z:0};
    let group;
    for(let iteration=0;iteration<3;iteration++){
      group=[];
      const {ax,ay,bx,by,ox,oy,z}=model,det=ax*by-bx*ay;
      const radius=limit*(iteration===0 ? 1.15 : iteration===1 ? .65 : .46);
      for(const p of points){
        const dx=p.x-ox,dy=p.y-oy;
        const v=(ax*dy-ay*dx)/det,k=1+z*v;
        const i=Math.round((by*dx-bx*dy)/(det*k)),j=Math.round(v/k);
        if(Math.abs(i)>6||Math.abs(j)>6)continue;
        const q=1/(1-z*j);
        const e=(dx-(ax*i+bx*j)*q)**2+(dy-(ay*i+by*j)*q)**2;
        if(e>radius*radius)continue;
        const weight=p.w/(1+.08*(i*i+j*j));
        group.push({x:p.x,y:p.y,i,j,weight});
      }
      if(group.length<7)return null;
      const flat=regress(group,0),tilted=regress(group,.007);
      if(!flat||!tilted)return null;
      model=flat.error<tilted.error?flat:tilted;
    }
    const {ox,oy,ax,ay,bx,by,error}=model;
    const pitchX=Math.hypot(ax,ay),pitchY=Math.hypot(bx,by);
    if(pitchY/pitchX<.81||pitchY/pitchX>1.17)return null;
    const angle=Math.atan2(ay,ax)*180/Math.PI,skew=-Math.atan2(bx,by)*180/Math.PI-angle;
    const confidence=Math.min(1,group.length/18)*(1-.45*error/limit);
    return {x:ox,y:oy,pitchX,pitchY,angle,skew,confidence,perspective:model.z,points:group.map(({x,y})=>({x,y}))};
  }
  function detect(img,expectedPitchX){
    if(!img||!Number.isInteger(img.width)||!Number.isInteger(img.height)||
       img.width<20||img.height<20||expectedPitchX<9||expectedPitchX>90||!Number.isFinite(expectedPitchX)||
       img.width*img.height*4!==img.data?.length)return null;
    const points=crosses(img);
    if(points.length<7)return null;
    const a=pitch(points,0,expectedPitchX);
    const b=a&&pitch(points,1,expectedPitchX);
    if(!b||b.pitch/a.pitch<.78||b.pitch/a.pitch>1.22)return null;
    return solve(points,a,b);
  }
  globalThis.PetitLattice={detect};
})();

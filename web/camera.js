// Planet Maker's camera pans parallel to the ground. A pan toward the top
// increases apparent scale at the bottom and makes the sides fan out. Do
// not integrate those changes as independent zoom or rotation commands.
(() => {
  'use strict';
  const clamp=(x,min,max)=>Math.max(min,Math.min(x,max));
  function layer({data,width:w,height:h}){
    const pixels=new Uint8Array(w*h),small=new Uint8Array((w>>2)*(h>>2));
    for(let i=0,j=0;i<pixels.length;i++,j+=4)pixels[i]=(3*data[j]+4*data[j+1]+data[j+2])>>3;
    for(let y=0,b=0;y<(h>>2);y++)for(let x=0;x<(w>>2);x++){
      let sum=0;
      for(let j=(y*w+x)*4,last=j+4*w;j<last;j+=w)sum+=pixels[j]+pixels[j+1]+pixels[j+2]+pixels[j+3];
      small[b++]=(sum+8)>>4;
    }
    return {w,h,pixels,small};
  }

  // Match a broad sample of independent features. This also works with
  // rows of identical trees, where rejecting every locally ambiguous patch
  // would otherwise leave only the brush and its blinking grid.
  function shift(a,b,tilt){
    const w=a.w>>2,h=a.h>>2,p=a.small,q=b.small;
    const left=Math.floor(w*.04),right=Math.floor(w*.92),top=Math.ceil(h*.16),end=Math.floor(h*.74);
    const points=[],rows=[];
    for(let y=top;y<end-2;y+=3){
      const row={start:points.length,y};
      for(let x=left+(y%4);x<right-2;x+=4){
        let best=4,u=0;
        for(let j=y;j<y+3;j++){
          for(let k=j*w+x;k<j*w+x+3;k++){
            const value=Math.abs(p[k+1]-p[k-1])+Math.abs(p[k+w]-p[k-w]);
            if(value>best){best=value;u=k}
          }
        }
        // The cursor stays on screen as the world moves underneath.
        // Exclude the brush neighbourhood from the coarse search.
        if(u&&p[u]<195&&(!a.grid||Math.hypot(u%w-a.grid.x/4,(u/w|0)-a.grid.y/4)>a.grid.pitchX*.86))points.push(u);
      }
      row.end=points.length;rows.push(row);
    }
    if(points.length<24)return null;
    let best=Infinity,raw=Infinity,dx=0,dy=0;
    function cost(x,y){
      let score=0;
      for(const row of rows){
        const k=1+tilt*4*(row.y+1-h/2);
        const j=Math.round(y*k*k)*w;
        for(let m=row.start;m<row.end;m++){
          const i=points[m];
          const col=i%w+Math.round(k*(x+tilt*4*y*(i%w-w/2)));
          if(col<left||col>=right||i+j<top*w||i+j>=end*w){score+=4;continue}
          const delta=p[i]-q[(i-i%w)+j+col];
          score+=Math.min(Math.abs(delta),34);
        }
        if(score>=best)return;
      }
      // Repeated trees and flower beds can look stationary after a whole
      // cell. Use the last velocity only to break close matches. A sharp
      // match always wins, including an immediate stop.
      const cost=score;
      if(a.velocity&&score>points.length*1.8){
        const d=Math.hypot(x-a.velocity.dx/4,y-a.velocity.dy/4);
        const speed=Math.hypot(a.velocity.dx,a.velocity.dy);
        score+=points.length*clamp(d-2,0,3)*Math.min(1,speed/20);
      }
      if(score<best){best=score;raw=cost;dx=x;dy=y}
    }
    cost(0,0);
    const zero=raw;
    if(!zero)return {dx:0,dy:0};
    const r=Math.min(15,top-1);
    for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++)cost(x,y);
    if(raw>points.length*15||raw>points.length*13&&raw>zero*.7)return null;
    return {dx:dx*4,dy:dy*4};
  }

  // Refine the screen-centre translation using robust optical flow. The
  // derivative of the projective warp changes across the screen. Foreground
  // objects above ground, moving waves and the cursor are local outliers.
  function align(a,b,tilt){
    const rough=shift(a,b,tilt);
    if(!rough)return null;
    let {dx,dy}=rough;
    const {w,h,pixels:p}=a,q=b.pixels;
    const left=Math.ceil(w*.04),right=Math.floor(w*.91),top=Math.ceil(h*.16),end=Math.floor(h*.74);
    for(let iter=0;iter<5;iter++){
      let xx=0,xy=0,yy=0,xt=0,yt=0,count=0;
      const scale=iter===0?24:iter===1?12:6;
      for(let y=top;y<end;y+=3){
        const k=1+tilt*(y-h/2),z=k/(1-tilt*dy*k);
        const v=y+dy*k*z,iy=Math.floor(v),fy=v-iy;
        if(iy<top||iy>=end)continue;
        for(let x=left+(y%4);x<right;x+=4){
          const i=y*w+x;
          const gx=(p[i+1]-p[i-1])*.5,gy=(p[i+w]-p[i-w])*.5;
          const strength=gx*gx+gy*gy;
          if(strength<8)continue;
          const slope=(x-w/2)*tilt;
          const u=x+(dx+dy*slope)*z,ix=Math.floor(u),fx=u-ix;
          if(ix<left||ix>=right)continue;
          const j=iy*w+ix,r=p[i]-((q[j]*(1-fx)+q[j+1]*fx)*(1-fy)+(q[j+w]*(1-fx)+q[j+w+1]*fx)*fy);
          const weight=1/((1+(r/scale)**2)*(1+strength/300));
          const gu=gx*k,gv=k*(gy*k+gx*slope);
          xx+=weight*gu*gu;xy+=weight*gu*gv;yy+=weight*gv*gv;
          xt+=weight*gu*r;yt+=weight*gv*r;count++;
        }
      }
      const det=xx*yy-xy*xy;
      if(count<60||det<1e5)return null;
      const u=(yy*xt-xy*yt)/det,v=(xx*yt-xy*xt)/det;
      dx+=u;dy+=v;
      if(u*u+v*v<.0004)break;
    }
    if(Math.hypot(dx,dy)<.14)return {dx:0,dy:0};
    return {dx,dy};
  }
  // Normalise a local grid measurement to the physical middle of the
  // captured window. Near the brush, scale varies once with depth in x
  // and twice in y. The measured gradient is about 11.7% per window height.
  const slope=.117;
  function scale(hit,image,sw,sh){
    const f=1+slope*(hit.y/image.height-.5);
    return {pitchX:hit.pitchX*sw/image.width/f,pitchY:hit.pitchY*sh/image.height/(f*f)};
  }
  function lattice(image,g){
    const expected=g.pitchX*image.width/g.sw;
    let hit=PetitLattice.detect(image,expected);
    if(!hit&&Math.abs(expected/image.height-.057)>.008)hit=PetitLattice.detect(image,image.height*.057);
    if(!hit||hit.confidence<.52||Math.abs(hit.angle)>3)return null;
    const dim=scale(hit,image,g.sw,g.sh);
    if(Math.abs(dim.pitchX/dim.pitchY-1)>.085)return null;
    return {hit,...dim};
  }
  function centered(g,area){
    const x=g.sw/2,y=g.sh/2;
    const {u,v}=GridGeometry.offset(g,area,x,y);
    return {...g,x,y,fx:g.fx+u,fy:g.fy+v};
  }
  function through(g,image,pt,fx,fy,area){
    const {u,v}=GridGeometry.offset(g,area,pt.x*g.sw/image.width,pt.y*g.sh/image.height);
    return {fx:fx-u,fy:fy-v};
  }
  // The landmark is recorded on the object lattice. Both automatic and
  // manual alignment use the same physical point in terrain coordinates.
  function flowerCenter(doc){
    const p=doc.plaza;
    if(!doc.templateId||!p||p.height!==27)return null;
    return {x:p.x+.5+p.width/2,y:p.y+.5+p.height-10};
  }
  function flowerFit(doc,image,sw,sh,flower=PetitFlower.find(doc,image)){
    const center=flowerCenter(doc);
    if(!center||!flower||flower.y<.055*image.height||flower.x<0||flower.x>=image.width)return null;
    const {pitchX,pitchY}=scale(flower,image,sw,sh);
    const g={sw,sh,x:sw/2,y:sh/2,pitchX,pitchY,angle:0,skew:0,perspective:slope*pitchY/sh,
      fx:center.x,fy:center.y,flower:true};
    return {...g,...through(g,image,flower,g.fx,g.fy,{h:doc.height})};
  }
  function preview(doc,{el,sw,sh}){
    if(!doc?.templateId||!doc.plaza||!el||!sw||!sh)return null;
    const tile=document.createElement('canvas'),k=Math.min(1,512/sw,432/sh);
    tile.width=Math.round(sw*k);tile.height=Math.round(sh*k);
    const pen=tile.getContext('2d',{alpha:false,willReadFrequently:true});
    pen.imageSmoothingQuality='medium';pen.drawImage(el,0,0,tile.width,tile.height);
    return flowerFit(doc,pen.getImageData(0,0,tile.width,tile.height),sw,sh);
  }
  // Keep the integer cell from the pan. The brush can move anywhere in the
  // window, so only its sub-cell phase is a constraint. A half-cell residual
  // is usually a subdivision or a different height, not a new origin.
  function snap(g,area,image,hit,basis){
    const a=through(g,image,hit,basis-area.x,basis-area.y,area);
    for(const key of ['fx','fy']){
      const t=g[key]-a[key],delta=t-Math.round(t);
      const strong=hit.confidence>.77;
      if(Math.abs(delta)<(strong ? .21 : .08))g[key]-=delta;
      // Fine vertical lines can dominate the horizontal phase when trees
      // cover the main crossings. Use only the small residual, never move
      // by half a tile. On the depth axis, height changes look similar to
      // subdivisions, so keep the ground-flow estimate in that case.
      else if(key==='fx'&&strong&&Math.abs(delta)>.4)g.fx-=delta-Math.sign(delta)*.5;
    }
  }
  function tracker(){
    let previous,active=false,frame=0,misses=0,recovery,coast;
    return (doc,image,g,area,basis)=>{
      if(!doc.templateId||Math.abs(g.angle)>3||!g.sw||!g.sh)return null;
      const current=layer(image),scan=lattice(image,g);
      current.grid=scan?.hit;
      const flower=(!g.pinned&&!g.plazaKind&&(!frame||frame%4===0))?flowerFit(doc,image,g.sw,g.sh):null;
      frame++;
      // Fully flat drawings use the generic similarity tracker. Only a
      // perspective brush or a landmark identifies the game's ground plane.
      if(!active&&!flower&&!g.flower&&!g.plazaKind&&!g.shoreKind&&
        !(g.flowerPin&&g.perspective)&&!scan?.hit.perspective)return null;
      const first=!active;
      active=true;
      const center=centered(g,area);
      const next={...center};
      const confirm=coast;
      coast=null;
      if(!scan&&!flower){
        let low=255,high=0;
        for(let i=0;i<current.small.length;i+=7){
          low=Math.min(low,current.small[i]);high=Math.max(high,current.small[i]);
        }
        if(high-low<6)return {next:g,state:'lost',dx:0,dy:0};
      }
      const movement=previous?align(previous,current,slope/current.h):{dx:0,dy:0};
      let registered=false;
      if(!movement&&!scan&&!flower){
        if(++misses>=3)previous=null;
        // Bare sand may have too little texture for optical flow. A visible
        // boundary can still provide a fresh reference on consecutive frames.
        if(!g.flowerPin||center.fy+area.y<doc.height-32)return {next:g,state:'lost',dx:0,dy:0};
      }else{
        current.velocity=movement;previous=current;misses=0;
      }
      if(scan||flower){
        const measurement=scan||flower;
        const factor=measurement.pitchX/g.pitchX;
        if(first||factor>.7&&factor<1.4){
          const mix=first||Math.abs(factor-1)>.014?1:.25;
          next.pitchX+=(measurement.pitchX-next.pitchX)*mix;
          next.pitchY+=(measurement.pitchY-next.pitchY)*mix;
          next.skew=0;
          if(scan)next.angle+=(scan.hit.angle-next.angle)*(first?1:.16);
          next.perspective=slope*next.pitchY/g.sh;
        }
      }
      const dx=(movement?.dx||0)*g.sw/current.w,dy=(movement?.dy||0)*g.sh/current.h;
      const angle=next.angle*Math.PI/180;
      next.fx-=(dx*Math.cos(angle)+dy*Math.sin(angle))/next.pitchX;
      next.fy-=(dy*Math.cos(angle)-dx*Math.sin(angle))/next.pitchY;
      const predictedX=next.fx,predictedY=next.fy;
      if(scan&&(!first||!g.pinned))snap(next,area,image,scan.hit,basis);
      // Use absolute registration when the evidence exists. The shoreline
      // matcher may resolve just one axis, retaining the prediction on the other.
      if(flower){
        next.fx=flower.fx-area.x;next.fy=flower.fy-area.y;next.flower=true;
      }else if(!g.pinned||g.flowerPin){
        const pos={...next,fx:next.fx+area.x,fy:next.fy+area.y};
        let fit=!g.pinned&&PetitPerimeter.match(doc,pos,image);
        // When a dropped frame hid several cells, accept a distant fix
        // only after the same correction is seen on a second frame.
        if(!g.pinned&&!fit&&(recovery||frame%3===0)){
          const wide=PetitPerimeter.match(doc,pos,image,true);
          if(wide&&wide.confidence>=.84){
            const x=wide.fx-pos.fx,y=wide.fy-pos.fy;
            if(recovery&&Math.hypot(x-recovery.x,y-recovery.y)<.28)fit=wide;
            recovery=fit?null:{x,y};
          }else recovery=null;
        }else recovery=null;
        if(fit&&fit.confidence>=.73){
          next.fx=fit.fx-area.x;next.fy=fit.fy-area.y;
        }else if(pos.fy>=doc.height-32&&!g.shoreKind){
          // Keep registering through the last two zones and past the edge.
          // A manual plaza pick allows these confirmed fixes, a free pan
          // never does. A stable line also vetoes spurious sideways flow
          // from repetitive brush cells during a straight vertical pan.
          const offsets=PetitPerimeter.south(doc,pos,image);
          coast={};
          for(const key of ['fx','fy']){
            const delta=offsets[key],prior=confirm?.[key];
            if(!Number.isFinite(delta))continue;
            const target=pos[key]+delta;
            coast[key]={target,delta};
            if(prior&&(Math.abs(delta-prior.delta)<.25||Math.abs(target-prior.target)<.08)){
              next[key]+=delta;coast[key].delta=0;registered=true;
            }
          }
        }
      }
      // Blend small sub-cell corrections with the measured translation.
      // This suppresses edge jitter without filtering the camera movement.
      if(!first&&(dx||dy)&&!flower&&Math.hypot(predictedX-next.fx,predictedY-next.fy)<.12){
        next.fx+=.35*(predictedX-next.fx);
        next.fy+=.35*(predictedY-next.fy);
      }
      // A different capture colour conversion can perturb the same
      // intersection by a pixel. Keep the centre still when the ground is still.
      if(!first&&!dx&&!dy&&Math.hypot(next.fx-center.fx,next.fy-center.fy)<.05){
        next.fx=center.fx;next.fy=center.fy;
      }
      if(registered&&!movement){previous=current;misses=0}
      return {next,dx,dy,state:movement||flower||registered?'live':'lost',seen:!!scan};
    };
  }
  globalThis.PetitCamera={tracker,preview,flowerFit,flowerCenter};
})();

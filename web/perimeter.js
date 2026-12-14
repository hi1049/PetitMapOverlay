// Local registration of the build boundary. Positions are in absolute
// terrain coordinates, including the half-cell shift of the object lattice.
(() => {
  'use strict';
  const models=new WeakMap(),rad=Math.PI/180;
  const fraction=n=>n-Math.round(n);

  // Construct both edge directions once. The flooring limit follows grass,
  // the item limit follows the sea. River tools need grass on all four tiles.
  function outline(doc,mode){
    const {zones,width:w,height:h}=doc;
    let cache=models.get(zones);
    if(!cache){cache={};models.set(zones,cache)}
    if(cache[mode])return cache[mode];
    const zone=(x,y)=>x<0||y<0||x>=w||y>=h?0:zones[x+w*y];
    const inside=(x,y)=>mode==='object'?!!zone(x,y):zone(x,y)===2&&
      (mode!=='terrain'||zone(x-1,y)===2&&zone(x,y-1)===2&&zone(x-1,y-1)===2);
    const stride=w+1,bits=new Uint8Array(stride*(h+1));
    for(let y=0;y<=h;y++)for(let x=0;x<=w;x++){
      const a=inside(x,y);
      if(a!==inside(x-1,y))bits[x+y*stride]|=1;
      if(a!==inside(x,y-1))bits[x+y*stride]|=2;
    }
    return cache[mode]={shift:mode==='terrain'?0:.5,
      edge:(x,y,axis)=>x>=0&&x<=w&&y>=0&&y<=h&&!!(bits[x+y*stride]&(1<<axis))};
  }

  function dashes(g,{data,width:w,height:h}){
    const kx=g.sw/w,ky=g.sh/h;
    const px=g.pitchX/kx,py=g.pitchY/ky;
    if(Math.min(px,py)<8||Math.max(px,py)>Math.max(w,h)/4)return [];
    const a=g.angle*rad,b=a+(90+(g.skew||0))*rad;
    const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b),det=Math.sin(b-a);
    if(det<.6)return [];
    const mask=new Uint8Array(w*h);
    let total=0;
    for(let y=Math.ceil(.058*h);y<.835*h;y++){
      const top=y<.15*h;
      for(let x=Math.floor(w*(top?.32:.012));x<w*(top?.81:.985);x++){
        const i=x+y*w,r=data[4*i],s=data[4*i+1],t=data[4*i+2];
        if(r>128&&s>r*.72&&r>=s*.93&&s-t>43&&t<s*.73&&data[4*i+3]>100){
          mask[i]=1;total++;
        }
      }
    }
    if(total<30||total>mask.length*.065)return [];
    const out=[],queue=new Int32Array(total);
    // Reject inventory icons, text and broad patches by their dimensions.
    for(let i=0;i<mask.length;i++){
      if(!mask[i])continue;
      mask[i]=0;queue[0]=i;
      let n=1,sx=0,sy=0,xx=0,yy=0,xy=0;
      for(let j=0;j<n;j++){
        const id=queue[j],x=id%w,y=(id-x)/w;
        sx+=x;sy+=y;xx+=x*x;xy+=x*y;yy+=y*y;
        for(let r=id-w;r<=id+w;r+=w)for(let k=r-1;k<=r+1;k++){
          if(mask[k]){mask[k]=0;queue[n++]=k}
        }
      }
      if(n<3)continue;
      const x=sx/n,y=sy/n;
      xx=xx/n-x*x;yy=yy/n-y*y;xy=xy/n-x*y;
      const length=Math.sqrt(6*(xx+yy+Math.hypot(xx-yy,2*xy))+1),thick=n/length;
      const angle=Math.atan2(2*xy,xx-yy)/2;
      const da=Math.abs(Math.sin(angle-a)),db=Math.abs(Math.sin(angle-b));
      const axis=da<db?1:0,size=axis?px:py;
      if(Math.min(da,db)>.39||length<1.55*thick||length<size*.135||length>size*.56||
        thick<size*.028||thick>size*.19)continue;
      const dx=(x+.5)*kx-g.x,dy=(y+.5)*ky-g.y;
      const u=(sb*dx-cb*dy)/(g.pitchX*det),v=(ca*dy-sa*dx)/(g.pitchY*det);
      const z=1+(g.perspective||0)*v;
      if(z>.6)out.push({axis,p:[u/z,v/z]});
      if(out.length>400)return [];
    }
    // A perpendicular link may be one dash wide. Keep it when it touches
    // a longer run, and ignore isolated HUD lettering elsewhere.
    const seen=out.filter(({axis,p})=>out.some(({axis:b,p:q})=>axis===b&&
      Math.abs(p[axis]-q[axis])<.11&&Math.abs(Math.abs(p[1-axis]-q[1-axis])-.55)<.145));
    return out.filter(s=>seen.includes(s)||seen.some(q=>q.axis!==s.axis&&
      (s.p[0]-q.p[0])**2+(s.p[1]-q.p[1])**2<1.1));
  }

  // A vertical dash constrains only x, a horizontal dash only y. Fit the
  // fractional offset first, leaving integer cell ambiguity for the contour.
  function family(strokes,axis){
    const points=strokes.filter(q=>q.axis===axis).map(q=>q.p);
    let peak=0,phase=0;
    for(const p of points){
      let weight=0;
      for(const q of points)weight+=Math.max(0,1-Math.abs(fraction(p[axis]-q[axis]))/.17);
      if(weight>peak){phase=p[axis];peak=weight}
    }
    const good=points.filter(p=>Math.abs(fraction(p[axis]-phase))<.16);
    if(good.length<2)return {good:[],pairs:0};
    phase+=good.reduce((s,p)=>s+fraction(p[axis]-phase),0)/good.length;
    let pairs=0;
    for(const p of good)if(good.some(q=>Math.abs(p[axis]-q[axis])<.105&&
      Math.abs(p[1-axis]-q[1-axis]-.55)<.145))pairs++;
    return {good,phase,pairs};
  }

  function candidates(model,groups,prediction,out,radius){
    const {shift,edge}=model;
    const series=groups.map(({good,phase},axis)=>{
      const base=prediction[axis]-shift;
      const values=[];
      if(!good.length){
        for(let i=-4;i<=4;i++)values.push(base+i*.5);
      }else{
        for(let i=Math.ceil(base+phase-radius);i<=base+phase+radius;i++)values.push(i-phase);
      }
      return values;
    });
    for(const x of series[0])for(const y of series[1]){
      const at=[x,y],hits=[0,0];
      for(let axis=0;axis<2;axis++)for(const p of groups[axis].good){
        const u=at[axis]+p[axis],v=at[1-axis]+p[1-axis];
        const line=Math.round(u),cell=Math.floor(v);
        const has=k=>axis?edge(k,line,1):edge(line,k,0);
        if(has(cell))hits[axis]++;
        else if(Math.abs(fraction(v))<.13&&has(cell+(fraction(v)<0?1:-1)))hits[axis]+=.55;
      }
      const position=[x+shift,y+shift],sum=hits[0]+hits[1];
      const distance=Math.hypot(position[0]-prediction[0],position[1]-prediction[1]);
      out.push({position,hits,sum,score:sum-(radius>3?.12:.32)*distance});
    }
  }
  function register(doc,g,image,scope){
    if(!doc?.templateId||!doc.zones||typeof doc.zones!=='object'||
      doc.width*doc.height!==doc.zones.length||!g||
      ![g.x,g.y,g.fx,g.fy,g.pitchX,g.pitchY,g.sw,g.sh,g.angle].every(Number.isFinite)||
      g.sw<=0||g.sh<=0||Math.max(Math.abs(g.fx),Math.abs(g.fy))>2048||
      !Number.isInteger(image?.width)||!Number.isInteger(image.height)||image.width<20||image.height<20||
      image.width*image.height*4!==image.data?.length)return null;
    const strokes=dashes(g,image);
    if(strokes.length<8)return null;
    const groups=[family(strokes,0),family(strokes,1)];
    const count=groups[0].good.length+groups[1].good.length;
    if(count<8||count<.55*strokes.length||groups[0].pairs+groups[1].pairs<4)return null;
    // Only search beyond the immediate neighbourhood for a substantial
    // two-axis staircase. A long straight beach does not identify a place.
    const recover=scope==='south',wide=scope==='wide';
    if(recover){
      // At the dock a one-cell riser may contain only one visible dash.
      // Require several distinct runs, even if the short axis is sparse.
      if(count<14||groups.some(t=>t.good.length<2)||
        !groups.some(({good},i)=>good.length>=10&&good.some(p=>Math.abs(p[i]-good[0][i])>.7)))return null;
    }else if(wide&&(count<16||groups.some(t=>t.good.length<4)))return null;
    const prediction=[g.fx,g.fy],results=[];
    const modes=['object','terrain','grass'].includes(g.shoreKind)?[g.shoreKind]:['grass','object'];
    for(const mode of modes)candidates(outline(doc,mode),groups,prediction,results,recover?12:wide?24:2.6);
    results.sort((a,b)=>b.score-a.score);
    const best=results[0];
    if(!best||best.sum<.78*count||best.sum<8)return null;
    // A different tool can present a similar contour a whole zone away.
    // With the tool unknown a periodic zone line cannot undo that jump.
    if(wide&&modes.length>1&&best.position.some((v,i)=>Math.abs(v-prediction[i])>=16))return null;
    if(recover){
      // A distant fix must be unique on both axes, without relying on the
      // distance penalty to break ties between similar stretches of sand.
      if(best.sum<.88*count||best.hits.some((n,i)=>n<Math.max(2,.7*groups[i].good.length))||
        results.some(q=>q!==best&&best.sum-q.sum<2.5))return null;
      return {fx:best.position[0],fy:best.position[1],confidence:best.sum/count};
    }
    const position=prediction.slice();
    let axes=0;
    for(let i=0;i<2;i++){
      const group=groups[i],delta=Math.abs(best.position[i]-prediction[i]);
      if(best.hits[i]<Math.max(2,group.good.length*.68))continue;
      // Flat runs can determine the distance to shore, never distance along
      // it. Reject ties per axis so the perpendicular correction still works.
      const alt=results.find(q=>Math.abs(q.position[i]-best.position[i])>.45);
      const gap=alt?best.sum-alt.sum:best.sum;
      if(gap<(delta<.45?1:2)||delta>1.5&&gap<4)continue;
      if(group.good.length<4&&gap<3)continue;
      position[i]=best.position[i];axes++;
    }
    if(!axes)return null;
    return {fx:position[0],fy:position[1],confidence:Math.min(1,best.sum/count)*(axes===1?.9:1)};
  }
  function match(doc,g,image,wide=false){
    return register(doc,g,image,wide?'wide':'local');
  }

  // Item mode outlines the active 16 × 16 zone in green. Its edges keep
  // providing a reference on the way inland, after the beach leaves view.
  // Vote in ground coordinates so perspective and camera roll do not split
  // one line across several bins. The camera pose is centred on the image.
  function zoneLines(doc,g,{width:w,height:h,data}){
    const a=g.angle*rad,c=Math.cos(a),s=Math.sin(a);
    const px=g.pitchX*w/g.sw,py=g.pitchY*h/g.sh;
    if(Math.min(px,py)<9||Math.abs(g.skew||0)>.5||w<64||h<64)return {};
    const columns=new Uint16Array(w),rows=new Uint16Array(h);
    // A thin overlay brightens green against similar backgrounds on its
    // two sides. Reject white grid lines, tree silhouettes and the toolbars.
    function ridge(i,step,green,chroma){
      const l=i-3*step,r=i+3*step;
      return green>data[i-step]&&green>=data[i+step]&&
        green-data[l]>=14&&green-data[r]>=14&&
        chroma>2*data[l]-data[l-1]-data[l+1]+20&&
        chroma>2*data[r]-data[r-1]-data[r+1]+20&&
        Math.abs(data[l]-data[r])+Math.abs(data[l-1]-data[r-1])+Math.abs(data[l+1]-data[r+1])<65;
    }
    for(let y=Math.ceil(.12*h);y<.78*h;y++)for(let x=Math.ceil(.04*w);x<.92*w;x++){
      const i=(x+y*w)*4+1,green=data[i];
      if(green<68||green>200||green<data[i-1]-8||green<data[i+1]-18)continue;
      const chroma=2*green-data[i-1]-data[i+1];
      const vertical=ridge(i,4,green,chroma),horizontal=ridge(i,4*w,green,chroma);
      if(!vertical&&!horizontal)continue;
      const dx=x+.5-w/2,dy=y+.5-h/2,v=dy*c-dx*s,z=1+(g.perspective||0)*v/py;
      if(vertical)columns[Math.floor(w/2+(dx*c+dy*s)/z)]++;
      if(horizontal)rows[Math.floor(h/2+v/z)]++;
    }
    function correction(votes,pitch,origin,center){
      let best=0,index=0;
      for(let i=1;i<votes.length-1;i++){
        const n=votes[i-1]+votes[i]+votes[i+1];
        if(n>best){best=n;index=i}
      }
      if(best<h*.155||!Number.isFinite(origin))return;
      const line=index+.5+(votes[index+1]-votes[index-1])/best;
      // Both sides of the same zone can be visible. A competing line at a
      // different phase is ambiguous, even if it persists across frames.
      for(let i=1;i<votes.length-1;i++){
        if(Math.abs(i-index)<=3||votes[i-1]+votes[i]+votes[i+1]<best*.85)continue;
        if(Math.abs(fraction((i+.5-line)/(16*pitch))*16)>.2)return;
      }
      const distance=(line-votes.length/2)/pitch;
      // The boundary uses furniture coordinates even when the user displays
      // terrain coordinates. Near half a zone the nearest repeat is ambiguous.
      const delta=16*fraction((origin+.5-center-distance)/16);
      if(Math.abs(delta)>6.75||Math.abs(delta)>2.25&&best<h*.27)return;
      return delta;
    }
    return {fx:correction(columns,px,doc.originX,g.fx),fy:correction(rows,py,doc.originY,g.fy)};
  }
  function south(doc,g,image){
    // Prefer an unambiguous contour, which can recover more than half a
    // zone. A zone line alone may only correct its perpendicular axis.
    const fit=g.fy>=doc.height-16&&register(doc,g,image,'south');
    if(fit)return {fx:fit.fx-g.fx,fy:fit.fy-g.fy};
    return zoneLines(doc,g,image);
  }
  globalThis.PetitPerimeter={match,south};
})();

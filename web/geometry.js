// Measurements use source image pixels, never CSS pixels. The same pitch
// and origin are converted to the contained preview and Windows separately.
(() => {
  const tr = globalThis.PetitI18n?.t || (key=>key);
  const rad=Math.PI/180;
  const normalize=a=>((a+180)%360+360)%360-180;
  function validate(g){
    if(!Number.isFinite(g.angle)||!Number.isFinite(g.skew)||Math.abs(g.skew)>65||
       ![g.pitchX,g.pitchY].every(n=>n>=2 && n<=1024))
      throw Error(tr('두 축의 간격과 방향을 다시 확인하세요. 한 칸은 2~1024 px입니다.'));
    return {...g,angle:normalize(g.angle)};
  }
  // A quarter turn exchanges the measured bases, including foreshortening.
  function turn(g,steps){
    const r={...g};
    if(steps%4){delete r.perspective;delete r.plazaKind}
    for(let i=0;i<(steps%4+4)%4;i++){
      r.angle=normalize(r.angle+90+r.skew);
      r.skew=-r.skew;
      [r.pitchX,r.pitchY]=[r.pitchY,r.pitchX];
    }
    return r;
  }
  function nearest(g,angle){
    return [0,1,2,3].map(n=>turn(g,n)).sort((a,b)=>Math.abs(normalize(a.angle-angle))-Math.abs(normalize(b.angle-angle)))[0];
  }
  // Perspective is measured along the plaza's north-south axis. Keep the
  // far edge of the full sheet safely in front of the vanishing line.
  function perspective(g,area){
    return Math.max(0,Math.min(.03,g.perspective||0,.75/Math.max(1,area.h-g.fy)));
  }
  function offset(g,area,x,y){
    const a=g.angle*rad,b=(g.angle+90+g.skew)*rad,det=Math.sin(b-a);
    const dx=x-g.x,dy=y-g.y;
    const u=(Math.sin(b)*dx-Math.cos(b)*dy)/(g.pitchX*det);
    const v=(Math.cos(a)*dy-Math.sin(a)*dx)/(g.pitchY*det);
    const z=1+perspective(g,area)*v;
    return {u:u/z,v:v/z};
  }
  function layout(g,view,area){
    const {k,x,y}=view,p=perspective(g,area);
    const a=g.angle*rad,b=(g.angle+90+g.skew)*rad;
    return [[0,0],[area.w,0],[area.w,area.h],[0,area.h]].map(([u,v])=>{
      const z=1-p*(v-g.fy);
      const dx=(u-g.fx)*g.pitchX/z,dy=(v-g.fy)*g.pitchY/z;
      return {x:x+k*(g.x+dx*Math.cos(a)+dy*Math.cos(b)),y:y+k*(g.y+dx*Math.sin(a)+dy*Math.sin(b))};
    });
  }
  function contain(w,h,sw,sh,density){
    if(!sw||!sh)return {x:w/2,y:h/2,k:1/density};
    const k=Math.min(w/sw,h/sh);return {k,x:(w-sw*k)/2,y:(h-sh*k)/2};
  }
  function measure(source,w,h){
    if(!(w>=76&&h>=76))return null;
    // Sample only the selected source, never the guides in the preview.
    const tile=typeof document==='undefined'?new OffscreenCanvas(1,1):document.createElement('canvas');
    const ctx=tile.getContext('2d',{willReadFrequently:true});
    function scan(center,fraction,limit,threshold){
      const side=Math.min(w,Math.round(h*fraction));
      const l=Math.min(w-side,Math.max(0,Math.round(w*center-side/2))),t=Math.round((h-side)/2);
      const n=Math.min(limit,side);
      tile.width=tile.height=n;ctx.drawImage(source,l,t,side,side,0,0,n,n);
      const d=PetitGrid.detect(ctx.getImageData(0,0,n,n));
      if(!d||d.confidence<threshold)return null;
      const ratio=side/n;
      return validate({...d,x:l+d.x*ratio,y:t+d.y*ratio,pitchX:d.pitchX*ratio,pitchY:d.pitchY*ratio});
    }
    const main=scan(.5,.56,1152,.4)||scan(.5,.83,1152,.4);
    if(main||w<=h*.5)return main;
    // The game draws the lattice near the brush, which can be far to either
    // side. Bound the extra work on a miss and require stronger evidence
    // here because repeated silhouettes and toolbar icons can mimic a grid.
    const left=scan(.25,.5,320,.72),right=scan(.75,.5,320,.72);
    return !left||right?.confidence>left.confidence?right:left;
  }
  function workerMain(){
    self.onmessage=({data:{frame,w,h}})=>{
      try{self.postMessage(measure(frame,w,h))}
      finally{frame.close()}
    };
  }
  // One frame at a time. Never queue old video frames behind the detector.
  function scanner(callback){
    let worker=null,url=null,current=null,closed=false;
    function release(){
      if(worker){
        worker.onmessage=worker.onerror=worker.onmessageerror=null;
        worker.terminate();worker=null;
      }
      if(url){URL.revokeObjectURL(url);url=null}
    }
    function finish(job,result){
      if(!job||job!==current)return;
      clearTimeout(job.timer);current=null;
      callback(result,job.w,job.h);
    }
    function fallback(job){
      if(!job||job!==current)return;
      clearTimeout(job.timer);
      // Even without a worker the caller always receives an asynchronous
      // response, and closing the scanner can cancel a pending fallback.
      job.timer=setTimeout(()=>{
        if(job!==current)return;
        let result=null;
        try{result=measure(job.source,job.w,job.h)}catch{/* source ended */}
        finish(job,result);
      },0);
    }
    function failed(){
      release();fallback(current);
    }
    if(globalThis.Worker&&globalThis.OffscreenCanvas&&globalThis.createImageBitmap){
      try{
        // Only local, static functions enter the worker script. The actual
        // source frame is transferred separately and closed in workerMain.
        const js=[PetitGrid.workerSource(),'const normalize='+normalize.toString()+';',
          validate.toString(),measure.toString(),'('+workerMain.toString()+')();'].join('\n');
        url=URL.createObjectURL(new Blob([js],{type:'text/javascript'}));
        worker=new Worker(url);
        worker.onmessage=e=>finish(current,e.data);
        worker.onerror=e=>{e.preventDefault();failed()};
        worker.onmessageerror=failed;
      }catch{release()}
    }
    async function transfer(job){
      let frame;
      try{frame=await createImageBitmap(job.source)}
      catch{fallback(job);return}
      if(job!==current||!worker){frame.close();return}
      try{worker.postMessage({frame,w:job.w,h:job.h},[frame])}
      catch{frame.close();failed()}
    }
    function sample(source,w,h){
      if(closed||current)return false;
      current={source,w,h};
      if(worker){
        current.timer=setTimeout(failed,5000);
        transfer(current);
      }else fallback(current);
      return true;
    }
    function close(){
      closed=true;clearTimeout(current?.timer);current=null;release();
    }
    return {sample,close};
  }
  globalThis.GridGeometry={normalize,nearest,turn,layout,contain,validate,measure,scanner,perspective,offset};
})();

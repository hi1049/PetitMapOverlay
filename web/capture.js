// Temporary frames from the selected window only. Nothing here accesses the
// desktop, writes a file or shares an image with the Windows helper.
(() => {
  'use strict';
  // Keep original source coordinates even on a high-DPI or 4K display.
  function copy(el,sw,sh,tile=document.createElement('canvas')){
    const k=Math.min(1,Math.sqrt(2500000/(sw*sh)));
    const w=Math.max(1,Math.round(sw*k)),h=Math.max(1,Math.round(sh*k));
    if(tile.width!==w)tile.width=w;
    if(tile.height!==h)tile.height=h;
    const pen=tile.getContext('2d',{alpha:false});
    pen.imageSmoothingQuality='high';
    pen.drawImage(el,0,0,w,h);
    return {el:tile,sw,sh,at:performance.now()};
  }
  function measure({el,sw,sh}){
    const w=el instanceof HTMLCanvasElement?el.width:sw,h=el instanceof HTMLCanvasElement?el.height:sh;
    const g=GridGeometry.measure(el,w,h);
    if(!g||w===sw&&h===sh)return g;
    return {...g,x:g.x*sw/w,y:g.y*sh/h,pitchX:g.pitchX*sw/w,pitchY:g.pitchY*sh/h};
  }
  function open(video,onFrame){
    const history=[];
    let reader,track,loop,paused=false,closed=false,returned=false,previous=0,wasAway=false;
    // Capture only a short rolling set. On focus return the game may have
    // already erased its grid, so keep the samples from before the switch.
    function away(){
      if(!wasAway){returned=false;previous=-Infinity;wasAway=true}
    }
    function back(){
      if(wasAway){returned=true;wasAway=false}
    }
    const visibility=()=>document.hidden?away():back();
    window.addEventListener('blur',away);
    window.addEventListener('focus',back);
    document.addEventListener('visibilitychange',visibility);
    if(!document.hasFocus()||document.hidden)away();
    function sample(el,w,h,force=false){
      if(!w||!h||closed)return;
      const now=performance.now();
      if(!paused&&(force||(!returned&&now-previous>=320))){
        const old=history.length>=5?history.pop():null;
        history.unshift(copy(el,w,h,old?.el));
        previous=now;
      }
      if(!force)onFrame(el,w,h);
    }
    // Read frames while the game covers this tab. Hold no VideoFrame after
    // its callback and never let old frames queue behind the current one.
    async function pump(){
      if(globalThis.MediaStreamTrackProcessor){
        try{
          track=video.srcObject.getVideoTracks()[0].clone();
          reader=new MediaStreamTrackProcessor({track,maxBufferSize:1}).readable.getReader();
          while(!closed){
            const {value:frame,done}=await reader.read();
            if(done)break;
            try{sample(frame,frame.displayWidth,frame.displayHeight)}
            finally{frame.close()}
          }
        }catch{/* Some browsers support only the preview element. */}
        finally{
          reader?.releaseLock();reader=null;
          track?.stop();track=null;
        }
      }
      if(!closed)loop=setInterval(()=>{
        if(video.readyState>=2){
          try{sample(video,video.videoWidth,video.videoHeight)}
          catch{/* A transient empty frame can accompany window resizing. */}
        }
      },66);
    }
    function recent(el=video){
      const w=video.videoWidth,h=video.videoHeight;
      if(!w||!h)return [];
      const now=performance.now();
      const frames=history.filter(p=>p.sw===w&&p.sh===h&&now-p.at<30000);
      return [copy(el,w,h),...frames];
    }
    function close(){
      closed=true;clearInterval(loop);
      window.removeEventListener('blur',away);
      window.removeEventListener('focus',back);
      document.removeEventListener('visibilitychange',visibility);
      reader?.cancel().catch(()=>{});
      track?.stop();
      history.length=0;
    }
    sample(video,video.videoWidth,video.videoHeight,true);
    // Also retain the first changed frame of a low-frame-rate source.
    previous=-Infinity;
    pump();
    return {recent,close,pause(value){paused=value}};
  }
  globalThis.PetitCapture={open,copy,measure};
})();

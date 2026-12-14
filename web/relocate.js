// A separate preview keeps the live document, undo history and calibration intact
// until the user confirms the exact destination.
(() => {
  'use strict';
  const $=id=>document.getElementById(id),tr=PetitI18n.t;
  const dialog=$('moveDialog'),left=$('moveFrom'),right=$('moveTo');
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  let dest,src,sourceImage,destImage,area,pos,selection,plan,drag,commit,request,job=0,copy=false;
  const fields={moveX:'x',moveY:'y',moveW:'w',moveH:'h',placeX:'x',placeY:'y'};
  const texture=d=>PetitPaint.texture(d,{x:0,y:0,w:d.width,h:d.height},
    {mode:'overview',objectGrid:false,base:true,mini:true,items:true,floors:true});
  const target=()=>({...area,...pos});
  function status(s,error){
    $('moveStatus').textContent=s;
    $('moveStatus').classList.toggle('problem',!!error);
  }
  function draw(canvas,d,img,r,active=true){
    const scale=Math.min(canvas.clientWidth/d.width,canvas.clientHeight/d.height);
    const ratio=Math.min(3,window.devicePixelRatio||1);
    canvas.width=Math.max(1,Math.round(canvas.clientWidth*ratio));
    canvas.height=Math.max(1,Math.round(canvas.clientHeight*ratio));
    const ctx=canvas.getContext('2d');
    const x=(canvas.clientWidth-d.width*scale)/2,y=(canvas.clientHeight-d.height*scale)/2;
    canvas.view={x,y,scale};
    ctx.setTransform(ratio,0,0,ratio,x*ratio,y*ratio);
    ctx.imageSmoothingEnabled=false;ctx.drawImage(img,0,0,d.width*scale,d.height*scale);
    const a=r.x*scale,b=r.y*scale,w=r.w*scale,h=r.h*scale;
    ctx.beginPath();ctx.rect(0,0,d.width*scale,d.height*scale);ctx.clip();
    if(canvas===left){
      ctx.fillStyle='rgba(5,37,40,.40)';
      ctx.beginPath();ctx.rect(0,0,d.width*scale,d.height*scale);ctx.rect(a,b,w,h);ctx.fill('evenodd');
    }else if(plan?.error&&(src!==dest||pos.x!==area.x||pos.y!==area.y)){
      const sx=sourceImage.width/src.width,sy=sourceImage.height/src.height;
      ctx.globalAlpha=.72;
      ctx.drawImage(sourceImage,area.x*sx,area.y*sy,area.w*sx,area.h*sy,a,b,w,h);
      ctx.globalAlpha=1;ctx.fillStyle='#cb392739';ctx.fillRect(a,b,w,h);
    }else if(plan?.added?.size){
      ctx.fillStyle='#ffae24';
      for(const i of plan.added)ctx.fillRect(i%d.width*scale,Math.floor(i/d.width)*scale,scale,scale);
    }
    ctx.lineWidth=4;ctx.strokeStyle='#fff';ctx.strokeRect(a,b,w,h);
    ctx.lineWidth=2;ctx.strokeStyle=active?'#005749':'#b43821';ctx.strokeRect(a,b,w,h);
    for(const [u,v] of [[a,b],[a+w,b],[a,b+h],[a+w,b+h]]){
      ctx.fillStyle=ctx.strokeStyle;ctx.fillRect(u-3,v-3,6,6);
    }
  }
  function render(){
    cancelAnimationFrame(job);job=0;
    if(!dialog.open||!src||request)return;
    const same=src===dest&&area.x===pos.x&&area.y===pos.y;
    plan=PetitRegion.plan(dest,selection,pos,{copy,replace:$('moveReplace').checked,
      strict:$('moveCheck').checked,assist:$('moveSupport').checked});
    $('moveApply').disabled=!!plan.error;
    const delta=n=>n>0?'+'+n:String(n);
    $('moveDelta').textContent='ΔX '+delta(pos.x-area.x)+'   ΔY '+delta(pos.y-area.y);
    $('moveStats').textContent=selection.error?'':tr('물 {0}칸 · 설치물 {1}개',selection.wet,selection.objects.length);
    $('moveHint').textContent=copy?tr('왼쪽에서 드래그해 선택하고 오른쪽에서 놓을 곳을 누르세요. 대상 지형이 교체됩니다.'):
      tr('왼쪽에서 드래그해 선택하고 오른쪽에서 놓을 곳을 누르세요. 원래 자리는 평탄화됩니다.');
    if(plan.error)status(plan.error,!same||selection.error);
    else status(tr('지형 {0}칸 변경 · 받침 {1}칸 조정 · 설치물 {2}개 교체',plan.replaced,plan.added.size,plan.removed),plan.removed>0);
    draw(left,src,sourceImage,area,!selection.error);
    draw(right,dest,plan.next?texture(plan.next):destImage,target(),!plan.error||same);
  }
  function refresh(sourceChanged=false){
    if(sourceChanged){
      area.w=clamp(area.w,1,src.width);area.h=clamp(area.h,1,src.height);
      area.x=clamp(area.x,0,src.width-area.w);area.y=clamp(area.y,0,src.height-area.h);
      selection=PetitRegion.select(src,area);
    }
    pos.x=clamp(pos.x,0,dest.width-area.w);pos.y=clamp(pos.y,0,dest.height-area.h);
    for(const [id,k] of Object.entries(fields)){
      const source=id.startsWith('move'),d=source?src:dest,v=source?area:pos;
      $(id).value=v[k];
      $(id).max=Math.max(0,({x:d.width-area.w,y:d.height-area.h,w:d.width,h:d.height})[k]);
    }
    plan=null;$('moveApply').disabled=true;
    if(!job)job=requestAnimationFrame(render);
  }
  function choose(d,name,r){
    src=d;copy=d!==dest;
    $('moveSource').textContent=$('moveSource').title=name;
    sourceImage=src===dest?destImage:texture(src);
    $('moveCurrent').hidden=!copy;$('moveCut').disabled=copy;
    $('moveCut').setAttribute('aria-pressed',String(!copy));
    $('moveCopy').setAttribute('aria-pressed',String(copy));
    $('moveReplace').checked=false;
    area=r&&r.x>=0&&r.y>=0&&r.x+r.w<=d.width&&r.y+r.h<=d.height?r:PetitRegion.suggest(d);
    pos={x:area.x,y:area.y};refresh(true);
  }
  function open(d,name,r,strict,onApply){
    dest=d;commit=onApply;destImage=texture(d);
    $('moveTarget').textContent=$('moveTarget').title=name;
    $('moveCheck').checked=strict;$('moveSupport').checked=true;
    dialog.showModal();dialog.scrollTop=0;
    choose(d,name,r);render();
  }
  function finish(){
    cancelAnimationFrame(job);job=0;
    request?.abort();
    src=dest=selection=plan=drag=sourceImage=destImage=commit=request=null;
    left.width=right.width=1;
    $('moveSource').textContent=$('moveTarget').textContent='';
    $('moveSource').title=$('moveTarget').title='';
  }
  dialog.addEventListener('close',finish);
  $('moveCancel').onclick=()=>dialog.close();
  $('moveApply').onclick=()=>{
    if(!plan?.next||request||drag)return;
    commit(plan);dialog.close();
  };
  $('moveAuto').onclick=()=>{
    area=PetitRegion.suggest(src);pos={x:area.x,y:area.y};refresh(true);
  };
  $('moveCurrent').onclick=()=>{
    request?.abort();request=null;choose(dest,$('moveTarget').textContent);
  };
  $('moveHome').onclick=()=>{pos={x:area.x,y:area.y};refresh()};
  for(const id of ['moveCheck','moveReplace','moveSupport'])$(id).onchange=()=>refresh();
  for(const id of ['moveCut','moveCopy'])$(id).onclick=()=>{
    copy=id==='moveCopy';
    $('moveCut').setAttribute('aria-pressed',String(!copy));
    $('moveCopy').setAttribute('aria-pressed',String(copy));
    refresh();
  };
  $('moveImport').onclick=()=>$('moveFile').click();
  async function read(file){
    if(!file||!dest)return;
    request?.abort();
    const controller=request=new AbortController();
    plan=null;$('moveApply').disabled=true;status(tr('지도를 읽고 있습니다…'));
    try{
      const d=await PetitFiles.readMap(file,controller.signal);
      if(request!==controller||!dialog.open)return;
      request=null;choose(d,file.name);
    }catch(e){
      if(request!==controller||!dialog.open)return;
      request=null;cancelAnimationFrame(job);job=0;status(tr(e.message),true);
    }
  }
  $('moveFile').onchange=e=>{read(e.target.files[0]);e.target.value=''};
  dialog.addEventListener('drop',e=>{e.preventDefault();e.stopPropagation();read(e.dataTransfer.files[0])});
  for(const [id,k] of Object.entries(fields)){
    const input=$(id),source=id.startsWith('move');
    input.oninput=()=>{
      if(!input.validity.valid||!Number.isInteger(input.valueAsNumber)){
        plan=null;cancelAnimationFrame(job);job=0;
        $('moveApply').disabled=true;status(tr('지도 범위 안에서 편집하세요.'),true);return;
      }
      (source?area:pos)[k]=input.valueAsNumber;
      refresh(source);
    };
    input.onchange=()=>{
      if(!input.validity.valid||!Number.isInteger(input.valueAsNumber))refresh();
    };
  }
  function point(e,canvas){
    const b=canvas.getBoundingClientRect(),v=canvas.view,d=canvas===left?src:dest;
    return {x:clamp(Math.floor((e.clientX-b.left-v.x)/v.scale),0,d.width-1),
      y:clamp(Math.floor((e.clientY-b.top-v.y)/v.scale),0,d.height-1)};
  }
  for(const canvas of [left,right]){
    const source=canvas===left;
    canvas.onpointerdown=e=>{
      if(e.button!==0||drag||request||!canvas.view)return;
      const p=point(e,canvas);
      const grip=p.x>=pos.x&&p.x<pos.x+area.w&&p.y>=pos.y&&p.y<pos.y+area.h;
      drag={id:e.pointerId,p,dx:grip?p.x-pos.x:Math.floor(area.w/2),dy:grip?p.y-pos.y:Math.floor(area.h/2)};
      canvas.setPointerCapture(e.pointerId);
      canvas.focus({preventScroll:true});
    };
    function adjust(e,end){
      if(!drag||drag.id!==e.pointerId||request)return;
      const p=point(e,canvas),start=drag.p;
      if(source){
        area={x:Math.min(p.x,start.x),y:Math.min(p.y,start.y),
          w:Math.abs(p.x-start.x)+1,h:Math.abs(p.y-start.y)+1};
        pos={x:area.x,y:area.y};
      }else{
        const click=end&&p.x===start.x&&p.y===start.y;
        pos={x:p.x-(click?Math.floor(area.w/2):drag.dx),y:p.y-(click?Math.floor(area.h/2):drag.dy)};
      }
      if(end)drag=null;
      refresh(source);
    }
    canvas.onpointermove=e=>adjust(e,false);
    canvas.onpointerup=e=>adjust(e,true);
    canvas.onlostpointercapture=()=>{drag=null};
    canvas.onkeydown=e=>{
      if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
      e.preventDefault();e.stopPropagation();
      const v=source?area:pos,n=e.shiftKey?10:1;
      v.x+=n*((e.key==='ArrowRight')-(e.key==='ArrowLeft'));
      v.y+=n*((e.key==='ArrowDown')-(e.key==='ArrowUp'));
      refresh(source);
    };
  }
  new ResizeObserver(()=>{if(dialog.open&&src)refresh()}).observe(left);
  globalThis.PetitRelocate={open};
})();

(() => {
'use strict';
const CONNECTED = false;
const tr=PetitI18n.t;
const $=id=>document.getElementById(id), each=(selector,fn)=>document.querySelectorAll(selector).forEach(fn);
const cap=(n,min,max)=>Math.max(min,Math.min(max,n)), on=(id,fn)=>$(id).addEventListener('click',fn);
const pressed=(b,yes)=>b.setAttribute('aria-pressed',yes?'true':'false');
const shapes={
 pen:'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4M4 16l4 4',
 help:'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M9 9a3 3 0 1 1 4 3q-1 .4-1 2M12 17v.2',
 folder:'M3 19V5h6l3 3h9v4M3 19l3-7h16l-3 7z',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',pip:'M21 3H3v17h18zM20 11h-9v8M6 6l3 3m0-3v3H6',
 layers:'M2 7 12 2l10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',hide:'M3 3l18 18M9 5q8-1 13 7l-3 4M6 6l-4 6q5 9 14 6M10 10a3 3 0 0 0 4 4',
 image:'M3 3h18v18H3zM3 18l6-6 3 3 4-4 5 5M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
 share:'M2 4h20v13H2zM12 17v3M7 20h10M9 10l3-3 3 3m-3-3v7',
 close:'M6 6l12 12M6 18 18 6',minus:'M5 12h14',plus:'M5 12h14M12 5v14',
 rotate:'M20 8a9 9 0 1 0 0 8M20 2v6h-6',fit:'M3 9V3h6M15 3h6v6M3 15v6h6m6 0h6v-6',
 unlock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0M12 14v3',lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3'
};
function icon(node,symbol,text){
  if(text!=null)node.textContent=tr(text);
  node.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+shapes[symbol]+'"/></svg>');
}
each('[data-icon]',b=>icon(b,b.dataset.icon));
let timeout,noticeKey;
function note(text,ms=3900){
  noticeKey=Object.hasOwn(PetitStringsApp,text)?text:null;
  clearTimeout(timeout);$('notice').textContent=tr(text);$('notice').hidden=false;
  timeout=setTimeout(()=>$('notice').hidden=true,ms);
}
let expanded=false;
const whole=()=>expanded&&doc.templateId?{x:doc.originX,y:doc.originY,w:208,h:192}:{x:0,y:0,w:doc.width,h:doc.height};
const full=()=>area.w===whole().w&&area.h===whole().h;
const basis=()=>options.objectGrid&&options.mode==='overview'?.5:0;
const layerColors=['','#b1e291','#a3d070','#93c956','#79c440','#5cb837','#4ca42a','#3e941d','#298c19','#1b7511','#0e640d'];
const stage=$('stage'), board=$('map'), handles=$('handles'), mini=$('mini');
let doc,area,options,texture,overview,snap=0,pip=null,selectedName;
let editor,editing=false,stroke=null,dirty=false,gridFit=null,scanRunning=false,freeTurn=0,hover=null;
const G=GridGeometry;
const work=PetitWorkshop.init(note,()=>{if(editing)outlineBrush()});
let miniScale=1,miniFocus,box,rangeDrag=null;
let quad,viewLock=false,drag=null,activeHandle=-1,drawRequest=0,lastSize;
let stream=null,sourceUrl=null,readSequence=0;
function alpha(){return Number($('alpha').value)}
function syncOpacity(){
  $('percent').value=alpha()+'%';
  board.style.opacity=(sourceUrl||stream)?alpha()/100:1;
}
function areaLabel(r){
  const zone=(x,y)=>String.fromCharCode(65+Math.floor((y-doc.originY)/16))+(Math.floor((x-doc.originX)/16)+1);
  const a=doc.image?'그림':zone(r.x,r.y), b=doc.image?'그림':zone(r.x+r.w-1,r.y+r.h-1);
  const label=r.w===whole().w&&r.h===whole().h?(expanded?'외해':'전체'):a===b?a:a+'–'+b;
  return tr(label)+' · '+(doc.image?r.w+' × '+r.h+' px':PetitI18n.cells(r.w,r.h));
}
function fitCanvas(el){
  const ratio=Math.min(2,window.devicePixelRatio||1);
  const w=Math.max(1,Math.round(el.clientWidth*ratio)),h=Math.max(1,Math.round(el.clientHeight*ratio));
  if(el.width!==w)el.width=w;if(el.height!==h)el.height=h;
  return w/Math.max(1,el.clientWidth);
}
function drawMini(){
  const d=fitCanvas(mini),w=mini.clientWidth,h=mini.clientHeight;
  const pen=mini.getContext('2d');pen.setTransform(d,0,0,d,0,0);pen.clearRect(0,0,w,h);
  const bounds=whole();
  const k=Math.min((w-10)/bounds.w,(h-10)/bounds.h)*miniScale;
  if(k<=0)return;
  const x=w/2-miniFocus.x*k,y=h/2-miniFocus.y*k;
  box={x,y,k};
  const ox=x+bounds.x*k,oy=y+bounds.y*k;
  pen.drawImage(overview,ox,oy,bounds.w*k,bounds.h*k);
  pen.save();pen.beginPath();pen.rect(ox,oy,bounds.w*k,bounds.h*k);pen.clip();
  if(!doc.image){
    const lines=(step,offsetX,offsetY,color)=>{
      pen.beginPath();pen.strokeStyle=color;pen.lineWidth=1;
      for(let i=offsetX;i<=bounds.x+bounds.w;i+=step){pen.moveTo(x+i*k,0);pen.lineTo(x+i*k,h)}
      for(let i=offsetY;i<=bounds.y+bounds.h;i+=step){pen.moveTo(0,y+i*k);pen.lineTo(w,y+i*k)}
      pen.stroke();
    };
    if(k>7)lines(1,bounds.x+basis(),bounds.y+basis(),'#ffffff22');
    lines(16,doc.originX+.5,doc.originY+.5,'#ffffff66');
    if(k>=2.6){
      pen.font='600 10px Segoe UI, sans-serif';
      for(let i=doc.originX,c=1;i<bounds.x+bounds.w;i+=16,c++)for(let j=doc.originY,r=0;j<bounds.y+bounds.h;j+=16,r++){
        const l=x+(i+.5)*k+2,t=y+(j+.5)*k+2;
        pen.fillStyle='#102c36b8';pen.fillRect(l,t,23,14);
        pen.fillStyle='white';pen.fillText(String.fromCharCode(65+r)+c,l+3,t+11);
      }
    }
  }
  const r=rangeDrag?.draft||area;
  const l=x+r.x*k,t=y+r.y*k;
  pen.beginPath();pen.rect(0,0,w,h);pen.rect(l,t,r.w*k,r.h*k);pen.fillStyle='#06192580';pen.fill('evenodd');
  pen.restore();pen.strokeStyle='#ffdc72';pen.lineWidth=1.75;pen.strokeRect(l,t,r.w*k,r.h*k);
  if(quad && !rangeDrag && !doc.image){
    if(gridFit){
      const a=stage.clientWidth,b=stage.clientHeight;
      const corners=[[0,0],[a,0],[a,b],[0,b]].map(([x,y])=>PetitPaint.unproject(quad,{x,y}));
      if(corners.every(Boolean)){
        pen.save();pen.beginPath();pen.rect(l,t,r.w*k,r.h*k);pen.clip();pen.beginPath();
        for(const pt of corners)pen.lineTo(l+pt.x*r.w*k,t+pt.y*r.h*k);
        pen.closePath();pen.fillStyle='#ffffed35';pen.fill();
        pen.strokeStyle='#052d31';pen.lineWidth=3;pen.stroke();
        pen.strokeStyle='#fffcec';pen.lineWidth=1.5;pen.stroke();pen.restore();
      }
    }
    const v=PetitPaint.unproject(quad,{x:stage.clientWidth/2,y:stage.clientHeight/2});
    if(v&&v.x>=0&&v.x<1&&v.y>=0&&v.y<1){
      const cx=l+v.x*r.w*k,cy=t+v.y*r.h*k;
      pen.beginPath();pen.arc(cx,cy,4,0,2*Math.PI);pen.fillStyle='#fff';pen.fill();pen.strokeStyle='#11362d';pen.stroke();
    }
  }
  $('region').textContent=areaLabel(r);$('region').title=tr('X {0}   Y {1} (0부터)',r.x,r.y);
}
function local(e,el){const b=el.getBoundingClientRect();return{x:e.clientX-b.left,y:e.clientY-b.top}}
function indexAt(p){
  const {x,y,w,h}=whole();
  return{x:cap(Math.floor((p.x-box.x)/box.k),x,x+w-1),y:cap(Math.floor((p.y-box.y)/box.k),y,y+h-1)};
}
function snapped(c){
  const x=doc.originX+Math.floor((c.x-doc.originX)/snap)*snap,y=doc.originY+Math.floor((c.y-doc.originY)/snap)*snap;
  const b=whole(),l=Math.max(b.x,x),t=Math.max(b.y,y);
  return {x:l,y:t,w:Math.min(b.x+b.w,x+snap)-l,h:Math.min(b.y+b.h,y+snap)-t};
}
function defaultMini(){const b=whole();miniScale=1;miniFocus={x:b.x+b.w/2,y:b.y+b.h/2}}
function setArea(r,keepPosition=false){
  const changed=area.w!==r.w || area.h!==r.h;
  if(keepPosition&&gridFit){
    // Only the sheet origin changes. Keep both landmark recognition and
    // manual pins, including the tracker's reference and any off-map pan.
    const dx=area.x-r.x,dy=area.y-r.y;
    for(const g of new Set([gridFit,follower?.reference,follower?.outside?.fit])){
      if(g){g.fx+=dx;g.fy+=dy}
    }
  }
  area=r;if(options.mode==='water')firstWater();update(changed);
  if(!gridFit)return;
  if(keepPosition){placeGrid();syncGrid()}
  else locate(Math.floor(r.w/2)+basis(),Math.floor(r.h/2)+basis());
}
mini.onpointerdown=e=>{
  if(e.button!==0||!box||rangeDrag)return;
  const p=local(e,mini),c=indexAt(p);
  const r=whole();
  if(p.x<box.x+r.x*box.k||p.y<box.y+r.y*box.k||p.x>=box.x+(r.x+r.w)*box.k||p.y>=box.y+(r.y+r.h)*box.k)return;
  mini.focus({preventScroll:true});mini.setPointerCapture(e.pointerId);
  rangeDrag={p,c,draft:doc.image||!snap?area:snapped(c)};drawMini();
};
mini.onpointermove=e=>{
  if(!rangeDrag||!mini.hasPointerCapture(e.pointerId))return;
  const {p,c}=rangeDrag,b=local(e,mini),f=indexAt(b);
  if(Math.hypot(b.x-p.x,b.y-p.y)>3)
    rangeDrag.draft={x:Math.min(c.x,f.x),y:Math.min(c.y,f.y),w:1+Math.abs(c.x-f.x),h:1+Math.abs(c.y-f.y)};
  drawMini();
};
mini.onpointerup=e=>{
  if(!rangeDrag)return;
  mini.onpointermove(e);const {draft:r,c}=rangeDrag;rangeDrag=null;
  if(!doc.image&&!snap&&r===area)jumpTo(c);
  else setArea(r);
};
mini.onlostpointercapture=()=>{if(rangeDrag){rangeDrag=null;drawMini()}};
mini.oncontextmenu=e=>{e.preventDefault();defaultMini();drawMini()};
mini.addEventListener('wheel',e=>{
  e.preventDefault(); if(rangeDrag)return;
  const p=local(e,mini), k=box.k;
  const scale=cap(miniScale*Math.exp(-e.deltaY*.0023),1,32);
  const factor=(1-miniScale/scale)/k,r=whole();
  miniFocus.x=cap(miniFocus.x+(p.x-mini.clientWidth/2)*factor,r.x,r.x+r.w);
  miniFocus.y=cap(miniFocus.y+(p.y-mini.clientHeight/2)*factor,r.y,r.y+r.h);
  miniScale=scale;if(scale===1)defaultMini();drawMini();
},{passive:false});
function arrow(e){
  return{x:(e.key==='ArrowRight')-(e.key==='ArrowLeft'),y:(e.key==='ArrowDown')-(e.key==='ArrowUp')};
}
mini.onkeydown=e=>{
  const delta=arrow(e);if(!delta.x&&!delta.y)return;
  e.preventDefault();
  const {x,y,w,h}=area,b=whole();
  if(!snap&&gridFit&&full()){
    const n=e.shiftKey?16:1;
    locate(cap(gridFit.fx+n*delta.x,0,w),cap(gridFit.fy+n*delta.y,0,h));return;
  }
  setArea({x:cap(x+delta.x*(e.shiftKey?w:1),b.x,b.x+b.w-w),y:cap(y+delta.y*(e.shiftKey?h:1),b.y,b.y+b.h-h),w,h});
};
each('[data-snap]',b=>b.onclick=()=>{
  snap=Number(b.dataset.snap);
  pressed($('world'),false);
  each('[data-snap]',s=>pressed(s,s===b));
  if(!full())setArea(snapped({x:Math.floor(area.x+(area.w-1)/2),y:Math.floor(area.y+(area.h-1)/2)}));
});
function world(keepPosition=false){
  snap=0;pressed($('world'),true);each('[data-snap]',s=>pressed(s,false));
  defaultMini();setArea(whole(),keepPosition);
}
on('all',()=>world());on('world',()=>world());
function showOcean(enabled){
  expanded=enabled;pressed($('ocean'),enabled);
  overview=miniTexture();
  world(true);
}
on('ocean',()=>showOcean(!expanded));
on('dock',()=>{
  const calibrated=gridFit?.sw>0;
  showOcean(true);
  if(!editing)options.objectGrid=true;
  if(calibrated){
    if(held){releaseStill();calInfo()}
    const src=sourceInfo(),match=src&&PetitShore.find(doc,gridFit,src);
    if(!editing&&match)options.objectGrid=match.kind!=='terrain';
    locate((match?.x??24.5)-area.x,(match?.y??137.5)-area.y);
    if(match)gridFit.shoreKind=match.kind;
    note(match?'남서 해안의 점선과 도면을 맞췄습니다.':'남서 해안으로 이동했습니다. 지형 위치를 확인하세요.');
  }else{
    const pitch=cap(Math.min(stage.clientWidth/43,stage.clientHeight/34)*devicePixelRatio,8,90);
    calibrate({sw:0,sh:0,x:0,y:0,pitchX:pitch,pitchY:pitch,angle:0,skew:0,fx:18.5-area.x,fy:124.5-area.y});
  }
  update(false);
});
function firstWater(){
  let low=Infinity;
  for(let y=area.y;y<area.y+area.h;y++)for(let x=area.x;x<area.x+area.w;x++){
    if(x<0||x>=doc.width||y<0||y>=doc.height)continue;
    const i=y*doc.width+x;if(doc.water[i])low=Math.min(low,doc.levels[i]);
  }
  options.level=Number.isFinite(low)?low:1;
}
each('[data-mode]',b=>b.onclick=()=>{
  if(editing)setEditing(false);
  if(options.mode===b.dataset.mode)return;
  options.mode=b.dataset.mode;options.level=2;
  if(options.mode==='water')firstWater();
  update(false);
});
on('prev',()=>{options.level--;update(false)});
on('next',()=>{options.level++;update(false)});
$('alpha').oninput=()=>{syncOpacity();alphaChanged()};
function miniTexture(){
  return PetitPaint.texture(doc,whole(),{...options,mode:'overview',mini:true,base:true});
}
const editLayer=tab=>tab==='objects'?'items':tab==='floors'?'floors':null;
for(const id of ['grid','numbers','base','items','floors'])$(id).onchange=()=>{
  if(editing&&id===editLayer(work.tab)&&!$(id).checked){
    setEditing(false);
    note('레이어를 숨겨 편집을 마쳤습니다. 다시 편집하려면 해당 도구를 선택하세요.');
  }
  options[id]=$(id).checked;
  if(id==='items'||id==='floors')overview=miniTexture();
  update(false);
};
on('gridType',()=>{
  if(editing)setEditing(false);
  options.mode='overview';options.objectGrid=!options.objectGrid;update(false);
});
function describe(){
  const all=options.mode==='overview',land=options.mode==='land';
  each('[data-mode]',b=>{
    pressed(b,b.dataset.mode===options.mode);
    b.disabled=!!doc.image||b.dataset.mode==='land'&&doc.highest<2;
  });
  $('gridType').textContent=tr(basis()?'가구 기준':'지형 기준');
  $('layers').hidden=!all||!!doc.image;
  $('level').textContent=all?tr('전체'):tr('{0}층',options.level);
  $('prev').disabled=all||options.level<=(land?2:1);$('next').disabled=all||options.level>=doc.highest;
  $('qty').textContent=doc.image?tr('그림'):all?tr('최고 {0}층',doc.highest):PetitI18n.cells(texture.marked);
  const legend=$('legend');legend.replaceChildren();
  function swatch(color,name){
    const item=document.createElement('span'),dot=document.createElement('i');dot.style.background=color;
    item.append(dot,tr(name));legend.append(item);
  }
  if(doc.image)swatch('#e5eee8','이미지  ·  레이어 미지원');
  else if(all){
    if(options.base){swatch('#b1e291','잔디');swatch('#ffe793','모래');if(doc.zones){swatch('#f7c68c','해안선');swatch('#97e1ff','바다')}}
    swatch('#4ca42a','산');
    swatch('#37b5ff','물');if(doc.plaza)swatch('#99a8be','광장');
  }else if(land){swatch('#48f5a5','쌓을 땅');swatch('#ffc85c','모서리')}
  else swatch('#37b5ff',tr('{0}층 물길',options.level));
}
function update(reset){
  if(options.mode==='land' && doc.highest===1)options.mode='overview';
  options.level=Math.min(options.level,doc.highest);
  texture=PetitPaint.texture(doc,area,options);
  describe();drawMini();
  if(reset&&!gridFit)fit();else scheduleDraw();
  frameChanged();
}
function describeMap(){
  $('name').textContent=$('name').title=tr(selectedName);
  $('meta').textContent=doc.image?tr('{0} × {1} px  ·  이미지',doc.width,doc.height):
    tr('{0}  ·  지형 도면',PetitI18n.cells(doc.width,doc.height));
  $('mapHint').textContent=tr(doc.image?'드래그로 영역 선택 · 휠로 확대':'전체 모드에서 클릭으로 이동 · 드래그로 선택');
}
function load(newDoc,name){
  const newEditor=newDoc.image?null:TerrainTools.create(newDoc);
  if(dirty&&!confirm(tr('저장하지 않은 지형 변경이 있습니다. 변경을 버리고 다른 지도를 여시겠어요?')))return false;
  if($('resetDialog').open)$('resetDialog').close();
  dirty=false;$('saveReceipt').hidden=true;expanded=false;guideCenter=false;pressed($('ocean'),false);
  stroke=null;releaseStill();gridFit=null;stopTracking();
  editor=newEditor;snap=0;pressed($('world'),true);each('[data-snap]',s=>pressed(s,false));
  clearTimeout(timeout);$('notice').hidden=true;
  selectedName=name;doc=newDoc;
  each('[data-world]',b=>pressed(b,b.dataset.world===doc.templateId));
  area=whole();options={mode:'overview',level:2,numbers:false,grid:!doc.image,base:!doc.image,items:true,floors:true,objectGrid:!!doc.templateId};
  $('maker').hidden=$('references').hidden=!doc.templateId;
  $('center').hidden=!PetitCamera.flowerCenter(doc);
  $('workbench').hidden=$('gridType').hidden=!!doc.image;
  $('strict').checked=!!doc.zones;
  work.select('mountain',false);
  describeMap();
  $('snap').hidden=!!doc.image;
  $('calbar').hidden=!!doc.image;$('edit').disabled=$('save').disabled=!!doc.image;
  setEditing(false);
  for(const id of ['grid','numbers','items','floors','base']){$(id).checked=options[id];$(id).disabled=!!doc.image}
  defaultMini();rangeDrag=null;overview=miniTexture();
  update(true);return true;
}
let opening=null;
function cancelOpen(){
  readSequence++;
  opening?.abort();opening=null;
}
async function openFile(file){
  if(!file)return;
  cancelOpen();
  const seq=readSequence;
  opening=new AbortController();
  let source;
  try{
    if(/\.(json|planet)$/i.test(file.name)){
      source=await PetitFiles.readMap(file,opening.signal);
    }else{
      if(!/\.(png|jpe?g)$/i.test(file.name))throw Error('지도 JSON 또는 96 MB 이하의 PNG, JPG 파일을 선택하세요.');
      await PetitFiles.inspectImage(file);
      if(seq!==readSequence)return;
      const image=await createImageBitmap(file);
      source={image,width:image.width,height:image.height};
    }
    if(seq===readSequence){const old=doc.image;if(load(source,file.name))old?.close?.()}
  }catch(e){
    if(seq===readSequence&&e.name!=='AbortError')
      note(e instanceof DOMException?'이미지를 읽지 못했습니다.':e.message,5200);
  }finally{
    if(source?.image&&source.image!==doc.image)source.image.close();
    if(seq===readSequence)opening=null;
  }
}
on('open',()=>$('mapFile').click());
$('mapFile').onchange=e=>{openFile(e.target.files[0]);e.target.value=''};
window.addEventListener('dragover',e=>e.preventDefault());
window.addEventListener('drop',e=>{
  e.preventDefault();
  if(!document.querySelector('dialog[open]'))openFile(e.dataTransfer.files[0]);
});
on('help',()=>{
  $('moreHelp').open=false;$('guide').showModal();
  $('guide').scrollTop=0;
});
on('demo',()=>{
  const oldImage=doc.image;
  if(!load(PetitMaps.demo(),'연습 지도 · 언덕과 호수'))return;
  cancelOpen();oldImage?.close?.();$('guide').close();
});
function png(canvas){return new Promise((yes,no)=>canvas.toBlob(b=>b?yes(b):no(Error('PNG를 만들지 못했습니다.')),'image/png'))}
on('png',async()=>{
  try{
    const a=document.createElement('a');
    a.download=tr(selectedName).replace(/\.[a-z]+$/i,'')+'_'+area.x+'-'+area.y+'_'+(options.mode==='overview'?tr('종합'):tr('{0}층',options.level)+'_'+tr(options.mode==='land'?'쌓기':'물길'))+'.png';
    const output=PetitPaint.forExport(texture);
    const url=URL.createObjectURL(await png(output));a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
    note('게임 화면을 제외한 선택 구역을 PNG로 저장합니다.');
  }catch(e){note(e.message)}
});

// Work on terrain cell data, independent of preview zoom and rotation.
function historyButtons(){
  $('undo').disabled=!editor?.canUndo;$('redo').disabled=!editor?.canRedo;
}
function setEditing(flag,kind=work.tab){
  endPaint();hover=null;editing=!!(flag&&editor);pressed($('edit'),editing);
  icon($('edit'),'pen',editing?'편집 마치기':'지도 편집');
  work.select(kind,editing);
  if(editing){
    setLock(false);releaseStill();
    options.mode='overview';options.objectGrid=work.onObjects();
    const id=editLayer(kind);
    if(id&&!options[id]){$(id).checked=options[id]=true;overview=miniTexture()}
    update(false);
  }
  historyButtons();calInfo();scheduleDraw();
}
each('[data-tab]',b=>b.onclick=()=>setEditing(true,b.dataset.tab));
function cellAt(p){
  const uv=PetitPaint.unproject(quad,p);
  if(!uv||uv.x<0||uv.x>=1||uv.y<0||uv.y>=1)return null;
  const x=area.x+uv.x*area.w,y=area.y+uv.y*area.h;
  return editing?work.point(x,y):{x:Math.floor(x-basis()),y:Math.floor(y-basis())};
}
function outlineBrush(){
  if(!editing||originPick||viewLock)return;
  const ctx=handles.getContext('2d');
  ctx.clearRect(0,0,handles.clientWidth,handles.clientHeight);
  if(gridFit&&guideCenter&&!held)crosshair(ctx);
  if(!hover||drag)return;
  const c=cellAt(hover);if(!c)return;
  const box=work.footprint(doc,c);
  const x0=box.x-area.x,y0=box.y-area.y,x1=x0+box.w,y1=y0+box.h;
  ctx.beginPath();
  const point=(x,y)=>PetitPaint.pointAt(quad,x/area.w,y/area.h);
  if(stroke?.shape&&stroke.shape!=='stroke'){
    const a=work.footprint(doc,stroke.start);
    const x=a.x-area.x,y=a.y-area.y;
    const l=Math.min(x,x0),r=Math.max(x+a.w,x1),t=Math.min(y,y0),b=Math.max(y+a.h,y1);
    if(stroke.shape==='ellipse'){
      for(let i=0;i<50;i++){
        const angle=i*Math.PI/25;
        const p=point((l+r+(r-l)*Math.cos(angle))/2,(t+b+(b-t)*Math.sin(angle))/2);ctx.lineTo(p.x,p.y);
      }
    }else if(stroke.shape==='line'){
      const a=point(x+box.w/2,y+box.h/2),b=point(x0+box.w/2,y0+box.h/2);
      ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
    }else for(const [u,v] of [[l,t],[r,t],[r,b],[l,b]]){const p=point(u,v);ctx.lineTo(p.x,p.y)}
  }else for(const [x,y] of [[x0,y0],[x1,y0],[x1,y1],[x0,y1]]){
    const p=point(x,y);if(!p)return;ctx.lineTo(p.x,p.y);
  }
  ctx.closePath();ctx.fillStyle='#ffffff33';ctx.fill();
  ctx.lineWidth=3;ctx.strokeStyle='#0e232d';ctx.stroke();
  ctx.lineWidth=1.5;ctx.strokeStyle='#ffdf73';ctx.stroke();
}
function beginPaint(p,id){
  const c=cellAt(p);if(!c)return;
  const level=cap(Math.round(Number($('raise').value)||1),1,10);
  $('raise').value=level;
  stage.focus({preventScroll:true});
  if(work.single){
    if(work.click(doc,editor,c,area))edited();
    return;
  }
  handles.setPointerCapture(id);
  editor.start($('strict').checked);
  stroke={id,tool:work.tool(),level,radius:work.radius(),start:c,shape:$('shape').hidden?'stroke':$('shape').value,
    tiles:work.isFloor()?work.tileStroke(doc,area):null};
  paintTo(c);
}
let paintRequest=0;
function brushPoint(x,y,quarter){
  const {tool,level,radius,tiles}=stroke;
  if(tiles)return tiles.put(x,y,radius);
  if(['round','square','bevel'].includes(tool)&&work.tab==='river'&&!doc.water[y*doc.width+x])return false;
  return editor.paint(x,y,tool,level,radius,area,quarter);
}
function paintTo(cell){
  if(!cell){if(stroke.shape==='stroke')stroke.last=null;return}
  const {last,shape}=stroke;
  stroke.last=cell;
  if(shape!=='stroke')return;
  const dx=last?cell.x-last.x:0,dy=last?cell.y-last.y:0;
  const steps=last?Math.max(Math.abs(dx),Math.abs(dy),last.quarter!==cell.quarter?1:0):1;
  let changed=false;
  for(let i=0;i<steps;i++){
    if(brushPoint(Math.round(cell.x-dx*i/steps),Math.round(cell.y-dy*i/steps),cell.quarter))changed=true;
  }
  if(changed&&!paintRequest)paintRequest=requestAnimationFrame(()=>{
    paintRequest=0;
    if(stroke){stroke.tiles?.apply(editor);texture=PetitPaint.texture(doc,area,options);scheduleDraw()}
  });
}
function edited(){
  dirty=true;$('saveReceipt').hidden=true;overview=miniTexture();
  historyButtons();update(false);
}
function endPaint(){
  if(!stroke)return;
  const {start,last,shape,tiles}=stroke;
  if(shape!=='stroke'&&last)PetitWorkshop.shape(start,last,shape,brushPoint);
  tiles?.apply(editor);
  stroke=null;
  if(editor.finish())edited();
  else {
    historyButtons();update(false);
    if(editor.message)note(editor.message);
    else if(!tiles&&doc.zones&&!PetitRules.canPaint(doc,start.x,start.y,work.tool()))note('산과 강은 광장과 해안 경계를 피해 잔디에 그리세요.');
  }
  if(tiles?.error)note(tiles.error);
}
function replay(action){
  if(!editing||stroke)return;
  work.cancel();if(editor[action]())edited();
}
on('edit',()=>setEditing(!editing));
on('undo',()=>replay('undo'));on('redo',()=>replay('redo'));
on('relocate',()=>{
  if(!editor||stroke)return;
  cancelOpen();work.cancel();
  const selected=full()?null:{...area};
  PetitRelocate.open(doc,$('name').textContent,selected,$('strict').checked,plan=>{
    if(!editor.applyRegion(plan))return;
    if(!editing)setEditing(true,'mountain');
    options.mode='overview';
    dirty=true;$('saveReceipt').hidden=true;overview=miniTexture();
    historyButtons();
    if(gridFit)world(true);
    else {
      snap=0;pressed($('world'),true);each('[data-snap]',b=>pressed(b,false));
      defaultMini();setArea(plan.target);
    }
    note('구역을 배치했습니다. Ctrl + Z로 되돌릴 수 있습니다.');
  });
});
on('resetMap',()=>{
  if(!editing||stroke)return;
  $('resetDialog').showModal();
});
on('cancelReset',()=>$('resetDialog').close());
on('confirmReset',()=>{
  if(!$('resetDialog').open)return;
  $('resetDialog').close();
  if(!editing||stroke)return;
  work.cancel();
  if(!editor.resetMap()){note('이미 빈 지도입니다.');return}
  edited();
  note('지도 전체를 초기화했습니다. Ctrl + Z로 되돌릴 수 있습니다.');
});

window.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&($('centerDialog').open||$('resetDialog').open||$('moveDialog').open))return;
  if(e.key==='Escape'&&(originPick||held||captureAt)){cancelPoint();return}
  if(editing&&!e.target.matches('input,select')&&!document.querySelector('dialog[open]')){
    if(e.key==='Escape'&&work.cancel()){outlineBrush();return}
    if(!e.ctrlKey&&e.key.toLowerCase()==='q'&&!$('spin').hidden){$('spin').click();return}
  }
  if(!editing||!(e.ctrlKey||e.metaKey)||e.target.matches('input,select')||document.querySelector('dialog[open]'))return;
  const key=e.key.toLowerCase();
  if(key==='z'||key==='y'){e.preventDefault();replay(key==='y'||e.shiftKey?'redo':'undo')}
});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
// Only explicit planet choices affect startup. Imported files can have a
// different template, and edits always belong to the user's saved plan.
const planetKey='petit-overlay.planet';
function startingPlanet(){
  let id=globalThis.PetitHostPlanet;
  if(!CONNECTED){
    try{id=localStorage.getItem(planetKey)}catch{ /* Storage is optional. */ }
  }
  return id==='tafa'?'tafa':'hexia';
}
let preferredPlanet=startingPlanet(),newType=preferredPlanet,renderedPlanets=false,pendingPlanet=null;
async function syncPlanet(){
  // Importing a plan must never count as a startup preference. Keep an
  // explicit choice local until this tab may update the Windows helper.
  const id=pendingPlanet;
  if(!id||state.otherTab)return;
  if(state.planet!==id)await cmd('planet '+id);
  if(id===pendingPlanet)pendingPlanet=null;
}
function planetName(id,flat=false){
  return (id==='tafa'?'Taffeh':'Hexia')+(flat?' · 평탄화':' · 기본 지형');
}
function startMap(type,flat,editTab){
  const oldImage=doc.image;
  if(!load(PetitMaps.planet(type,flat),planetName(type,flat)))return;
  cancelOpen();oldImage?.close?.();
  if(editTab)setEditing(true,editTab);
  preferredPlanet=type;
  if(CONNECTED){pendingPlanet=type;queue(syncPlanet)}
  else try{localStorage.setItem(planetKey,type)}catch{ /* Session only. */ }
}
each('[data-world]',b=>b.onclick=()=>{
  const type=b.dataset.world;
  if(type===doc.templateId||stroke)return;
  try{startMap(type,false,editing&&work.tab)}catch(err){note(err.message)}
});
function choosePlanet(type){
  newType=type;
  each('[data-planet]',b=>pressed(b,b.dataset.planet===type));
}
on('create',()=>{
  if(!renderedPlanets){
    each('#planets button',b=>{
      const c=b.querySelector('canvas'),m=PetitMaps.planet(b.dataset.planet);
      const tex=PetitPaint.texture(m,{x:0,y:0,w:m.width,h:m.height},{mode:'overview',mini:true});
      c.getContext('2d').drawImage(tex,0,0,c.width,c.height);
    });
    renderedPlanets=true;
  }
  $('newForm').elements.origin.value='original';
  choosePlanet(doc.templateId||preferredPlanet);$('newDialog').showModal();
});
each('[data-planet]',b=>b.onclick=()=>choosePlanet(b.dataset.planet));
on('cancelNew',()=>$('newDialog').close());
$('newForm').onsubmit=e=>{
  e.preventDefault();
  try{
    startMap(newType,$('flat').checked,'mountain');
  }catch(err){note(err.message)}
  $('newDialog').close();
};
function saveMap(maker){
  if(!editor)return;
  endPaint();
  // Only another plan download, a document change or explicit dismissal
  // supersedes the pending confirmation. A PNG is independent of it.
  $('saveReceipt').hidden=true;
  let json,converted=false;
  try{
    if(maker)({json,converted}=PetitMaps.prepareExport(doc));
    else json=editor.save();
  }
  catch(e){note(e.message,9000);return}
  try{
    const data=new Blob([json],{type:'application/json'});
    if(data.size>(maker?PetitMaps.maxBytes:TerrainTools.maxBytes)){
      note(maker?'메이커 지도가 32 MiB를 넘습니다. 도면 저장을 사용하세요.':'도면이 128 MiB를 넘습니다. 아이템 수를 줄인 뒤 다시 저장하세요.',8000);
      return;
    }
    const a=document.createElement('a');
    a.download=tr(selectedName).replace(/(?:\.(?:petit|maker))?\.(json|planet)$/i,'')+(maker?'.maker.json':'.petit.json');
    a.href=URL.createObjectURL(data);
    try{a.click()}finally{setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
    // Browsers expose no success event for a download link. Only a user's
    // confirmation for this exact revision can dismiss the discard guard.
    if(converted){
      note('메이커용 파일에서 일부 아이템 규격을 변경했습니다. 원래 배치를 보관하려면 도면 저장도 하세요.',9000);
    }else if(dirty){
      $('notice').hidden=true;
      $('receiptName').textContent=$('receiptName').title=a.download;
      $('saveReceipt').hidden=false;
    }else note(maker?'쁘띠 메이커용 v3 지도 JSON을 저장합니다.':'전체 지형, 아이템과 바닥재를 도면 JSON으로 저장합니다.');
  }catch{note('다운로드를 시작하지 못했습니다. 도면을 다시 저장하세요.')}
}
on('confirmSaved',()=>{
  if($('saveReceipt').hidden||stroke)return;
  dirty=false;$('saveReceipt').hidden=true;
});
on('dismissReceipt',()=>{$('saveReceipt').hidden=true});
on('save',()=>saveMap(false));on('maker',()=>saveMap(true));

// Freeze one of the last frames of the shared window. Keep the preview
// running underneath, so tracking can start from a fresh frame afterwards.
let feed=null,held=null,captureAt=0,captureTimer,markerPointer=null;
function stopCountdown(){
  clearInterval(captureTimer);captureAt=0;
  pressed($('hold'),!!held);
  describeHold();
}
function describeHold(){
  $('hold').textContent=captureAt?tr('{0}초 · 취소',Math.max(0,Math.ceil((captureAt-performance.now())/1000))):tr(held?'실시간 복귀':'3초 뒤 고정');
  $('hold').title=tr(captureAt?'예약 취소':held?'정지 화면을 닫고 실시간 미리보기로 돌아갑니다':'3초 동안 게임으로 돌아가 격자를 표시하세요');
  if(held){
    const i=held.i||0;
    $('frameInfo').textContent=i?tr('정지 · {0}초 전',((held.frames[0].at-held.frames[i].at)/1000).toFixed(1)):tr('화면 고정됨');
  }else $('frameInfo').textContent='';
}
function releaseStill(){
  if(originPick||held||captureAt)$('notice').hidden=true;
  markerPointer=originPick=null;
  stage.classList.remove('picking');pressed($('center'),false);
  $('notice').classList.remove('low');
  held=null;stopCountdown();feed?.pause(false);
  $('frameBar').hidden=true;
  $('calbar').classList.remove('holding');stage.classList.remove('holding');
  const still=$('still');
  still.hidden=true;still.width=still.height=0;
}
function chooseFrame(i){
  if(!held||!held.frames[i])return;
  held.i=i;markerPointer=null;
  const {el,sw,sh}=held.frames[i];
  held.src=PetitCapture.copy(el,sw,sh,$('still'));
  $('still').hidden=false;
  describeHold();
  $('older').disabled=i===held.frames.length-1;
  $('newer').disabled=!i;
  calInfo();scheduleDraw();
}
function holdFrames(frames,i){
  if(!frames.length)return;
  feed.pause(true);held={frames};stopCountdown();
  $('calbar').classList.add('holding');stage.classList.add('holding');
  $('frameBar').hidden=false;
  chooseFrame(i);
}
on('older',()=>{if(held)chooseFrame(held.i+1)});
on('newer',()=>{if(held)chooseFrame(held.i-1)});
function finishCountdown(el){
  if(!feed||!captureAt)return;
  const frames=feed.recent(el);
  stopCountdown();
  if(!frames.length){note('공유 창을 확인한 뒤 다시 시도하세요.');return}
  holdFrames(frames,0);
  note('화면을 고정했습니다. 자동 맞춤을 누르세요.',12000);
}
on('hold',()=>{
  if(!feed)return;
  if(held||captureAt){cancelPoint();return}
  stopTracking();
  captureAt=performance.now()+3000;
  pressed($('hold'),true);describeHold();
  note('게임으로 돌아가서 격자가 보이게 하세요. 3초 뒤 화면을 고정합니다.',4000);
  function count(){
    const left=Math.ceil((captureAt-performance.now())/1000);
    if(left<=0)finishCountdown($('video'));
    else $('hold').textContent=tr('{0}초 · 취소',left);
  }
  count();captureTimer=setInterval(count,150);
});
function previewFrame(el,w,h){
  if(captureAt&&performance.now()>=captureAt)finishCountdown(el);
  if(follower)followFrame(follower,el,w,h);
}
// Always prefer the current view. If the game hid the grid on blur, inspect
// the immediately preceding samples in reverse chronological order.
function findGrid(frames){
  for(let i=0;i<frames.length;i++){
    const g=PetitCapture.measure(frames[i]);
    if(g)return {g,i};
  }
  return {g:null,i:0};
}

// Plaza landmarks are stored on the object lattice, half a terrain cell
// from the underlying map origin. Convert once before positioning the map.
let originPick=null,guideCenter=false;
function centerReadout(){
  const target=$('centerPoint');
  const v=gridFit&&quad&&PetitPaint.unproject(quad,{x:stage.clientWidth/2,y:stage.clientHeight/2});
  target.hidden=!v||!!doc.image;
  if(target.hidden){target.textContent='';return}
  const x=+(area.x+v.x*area.w-basis()).toFixed(2),y=+(area.y+v.y*area.h-basis()).toFixed(2);
  target.dataset.x=x;target.dataset.y=y;
  target.textContent=tr('화면 중심 · X {0}  Y {1}',x,y);
  pressed(target,guideCenter);
}
function crosshair(ctx){
  const x=stage.clientWidth/2,y=stage.clientHeight/2;
  ctx.save();ctx.translate(x,y);ctx.beginPath();ctx.arc(0,0,7,0,2*Math.PI);
  for(const n of [-1,1]){
    ctx.moveTo(0,n*4);ctx.lineTo(0,n*15);ctx.moveTo(n*4,0);ctx.lineTo(n*15,0);
  }
  ctx.strokeStyle='#102728';ctx.lineWidth=4;ctx.stroke();
  ctx.strokeStyle='#ffeb87';ctx.lineWidth=1.8;ctx.stroke();ctx.restore();
}
on('centerPoint',()=>{guideCenter=!guideCenter;scheduleDraw()});
function describeOrigin(){
  const pos=PetitCamera.flowerCenter(doc);
  $('originSummary').textContent=pos?'X '+(pos.x-basis())+'   Y '+(pos.y-basis()):'';
}
on('center',()=>{
  if(originPick){cancelPoint();return}
  if(!PetitCamera.flowerCenter(doc))return;
  if(captureAt)stopCountdown();
  describeOrigin();$('centerDialog').showModal();
});
on('cancelCenter',()=>$('centerDialog').close());
function originGrid(){
  if(gridFit)return gridFit;
  return G.validate({pitchX:$('pitchX').valueAsNumber,pitchY:$('pitchY').valueAsNumber,
    angle:$('degrees').valueAsNumber,skew:0});
}
function resumeFollow(){
  if(feed&&gridFit?.sw){$('tracking').checked=true;startTracking()}
}
function cancelPoint(){
  const resume=originPick?.resume;
  releaseStill();calInfo();scheduleDraw();
  if(resume)resumeFollow();
}
function applyOrigin(target,grid,src,point,resume){
  const sw=src?.sw||0,sh=src?.sh||0;
  // Use the motif as a scale reference even before the cursor reveals a grid.
  if(src&&!grid.sw)grid=PetitCamera.preview(doc,src)||grid;
  const {pitchX,pitchY,angle,skew}=grid;
  const r=whole();
  // The detected intersection may be far from screen centre. Rebase the
  // two measured axes on the true centre, also for the desktop helper.
  let g={sw,sh,pitchX,pitchY,angle,skew,x:sw/2,y:sh/2,fx:target.x-r.x,fy:target.y-r.y};
  if(grid.perspective&&grid.sw===sw&&grid.sh===sh){
    g.x=grid.x;g.y=grid.y;g.perspective=grid.perspective;
  }
  const {u,v}=G.offset(g,r,point.x,point.y);
  g.fx-=u;g.fy-=v;
  // Unlike a free pan, the plaza pick gives us a known world landmark.
  g.pinned=true;g.flowerPin=true;
  if(!(Math.abs(g.fx)<=1024&&Math.abs(g.fy)<=1024))throw Error('기준점이 너무 멉니다. 칸 크기를 다시 확인하세요.');
  if(!full()||snap)world();
  guideCenter=true;calibrate(g);
  if(resume)resumeFollow();
  else note(feed?'광장 꽃무늬에 맞췄습니다. 자동 추적을 켜세요.':'광장 꽃무늬에 맞췄습니다.');
}
on('pickOrigin',()=>{
  const target=PetitCamera.flowerCenter(doc);
  $('centerDialog').close();
  if(!target)return;
  const resume=!!follower;
  try{
    const grid=originGrid();
    if(feed&&!held){
      const frames=feed.recent();
      if(!frames.length)return note('창 미리보기가 준비되면 다시 시도하세요.');
      holdFrames(frames,0);
    }
    stopTracking();
    originPick={target,grid,resume};markerPointer=null;
    pressed($('center'),true);setLock(false);calInfo();scheduleDraw();
  }catch(e){releaseStill();calInfo();note(e.message)}
});
function chooseOrigin(p){
  const src=sourceInfo(),v=viewFor(src||{sw:0,sh:0});
  const pt={x:(p.x-v.x)/v.k,y:(p.y-v.y)/v.k};
  if(src&&(pt.x<0||pt.y<0||pt.x>src.sw||pt.y>src.sh))return;
  const {target,grid,resume}=originPick;
  try{applyOrigin(target,grid,src,pt,resume)}
  catch(e){note(tr(e.message)+' '+tr('기준점을 다시 찍으세요.'));scheduleDraw()}
}

// A calibration pairs a terrain intersection (fx,fy) with an image point (x,y).
function sourceInfo(){
  if(held)return held.src;
  const el=stream?$('video'):$('photo');
  const sw=stream?el.videoWidth:el.naturalWidth,sh=stream?el.videoHeight:el.naturalHeight;
  if(el.hidden||!sw||!sh)return null;
  return {el,sw,sh};
}
function viewFor(g){
  return G.contain(stage.clientWidth,stage.clientHeight,g.sw,g.sh,devicePixelRatio||1);
}
function placeGrid(){
  if(!gridFit)return;
  quad=G.layout(gridFit,viewFor(gridFit),area);scheduleDraw();
}
function rememberPan(){
  if(!gridFit)return;
  const v=viewFor(gridFit);
  const pos=PetitPaint.unproject(quad,{x:v.x+v.k*gridFit.x,y:v.y+v.k*gridFit.y});
  if(!pos)return;
  const fx=pos.x*area.w,fy=pos.y*area.h;
  if(Math.hypot(fx-gridFit.fx,fy-gridFit.fy)>1e-6)locate(fx,fy);
}
function locate(fx,fy){
  // A deliberate move overrides automatic shore registration.
  if(follower)follower.outside=follower.reference=null;
  delete gridFit.shoreKind;delete gridFit.plazaKind;delete gridFit.flower;delete gridFit.flowerPin;
  gridFit.pinned=true;
  gridFit.fx=cap(fx,-1024,1024);gridFit.fy=cap(fy,-1024,1024);
  placeGrid();syncGrid();
}
function jumpTo(c){
  if(!gridFit){
    const step=cap(Math.max(24,devicePixelRatio*distance(quad[0],quad[1])/area.w),2,1024);
    const angle=Math.atan2(quad[1].y-quad[0].y,quad[1].x-quad[0].x)*180/Math.PI;
    const {sw=0,sh=0}=sourceInfo()||{};
    gridFit={sw,sh,x:sw/2,y:sh/2,pitchX:step,pitchY:step,angle,skew:0};
    calInfo();setLock(false);
  }
  if(!full()){area=whole();if(options.mode==='water')firstWater();update(false)}
  locate(c.x-area.x+basis(),c.y-area.y+basis());
}
// A live session owns its downsampled frame buffer and grid scanner.
// It never changes the stream used by the preview, even when disabled.
let follower=null;
function trackState(state){
  const el=$('trackState');
  const grid=state==='live'&&follower?.seen;
  const label=tr(grid?'격자 추적':{off:'',watch:'준비됨',live:'추적 중',lost:'위치 유지'}[state]);
  if(el.dataset.state!==state||el.textContent!==label){
    el.dataset.state=state;
    el.textContent=label;
    el.title=state==='lost'?tr('지형이 잘 보이지 않습니다. 위치가 어긋났다면 추적을 끄고 다시 맞추세요.'):'';
  }
  const x=(follower?.x||0).toFixed(2),y=(follower?.y||0).toFixed(2);
  if(el.dataset.x!==x)el.dataset.x=x;
  if(el.dataset.y!==y)el.dataset.y=y;
}
function stopTracking(){
  const s=follower;
  follower=null;$('tracking').checked=false;trackState('off');
  if(!s)return;
  s.scanner.close();
  clearInterval(s.scanTimer);
}
function updatePitch(s,result,w,h){
  if(s!==follower||!gridFit||drag||stroke||originPick||document.activeElement?.matches('.inputs input'))return;
  if(w!==gridFit.sw||h!==gridFit.sh){s.pending=null;return}
  // A new view of the other end of the plaza gives us an absolute fix
  // after a fast pan, even if the two frames have no overlap. Never reset
  // coordinates the user has moved or chosen by hand.
  if(gridFit.plazaKind){
    if(performance.now()-s.lastPan<250)return;
    const src=sourceInfo();
    const fit=src&&src.sw===w&&src.sh===h&&PetitPlaza.find(doc,result,src);
    if(fit){
      const {u,v}=G.offset(gridFit,area,fit.x,fit.y);
      const dx=gridFit.fx+area.x+u-fit.fx,dy=gridFit.fy+area.y+v-fit.fy;
      if(gridFit.plazaKind!==fit.kind||Math.hypot(dx,dy)>.13||
         Math.abs(gridFit.pitchX/fit.pitchX-1)>.025||Math.abs(gridFit.pitchY/fit.pitchY-1)>.025){
        const a=fit.angle*Math.PI/180,b=(fit.angle+90+fit.skew)*Math.PI/180;
        s.x+=dx*fit.pitchX*Math.cos(a)+dy*fit.pitchY*Math.cos(b);
        s.y+=dx*fit.pitchX*Math.sin(a)+dy*fit.pitchY*Math.sin(b);
        s.step=s.pending=s.outside=null;
        calibrate({...fit,sw:w,sh:h,fx:fit.fx-area.x,fy:fit.fy-area.y,plazaKind:fit.kind},true);
        trackState('live');
      }
      return;
    }
  }
  // A current-frame measurement outranks an older asynchronous line scan.
  if(s.ground||s.outside){s.pending=null;return}
  if(!result){s.pending=null;return}
  const g=G.nearest(result,gridFit.angle);
  if(gridFit.perspective){
    // Farther grid crossings are smaller. A cursor moving down the screen
    // should not cause the calibrated scale to change.
    const {v}=G.offset(gridFit,area,g.x,g.y),z=1-G.perspective(gridFit,area)*v;
    if(Math.abs(g.pitchX*z/gridFit.pitchX-1)<.055&&Math.abs(g.pitchY*z*z/gridFit.pitchY-1)<.055&&
      Math.abs(G.normalize(g.angle-gridFit.angle))<3){s.pending=null;return}
  }
  const differs=(a,b)=>Math.abs(a.pitchX/b.pitchX-1)>.022||Math.abs(a.pitchY/b.pitchY-1)>.022||
    Math.abs(G.normalize(a.angle-b.angle))>1.1||Math.abs(a.skew-b.skew)>1.8;
  if(!differs(g,gridFit)){s.pending=null;return}
  const kx=g.pitchX/gridFit.pitchX,ky=g.pitchY/gridFit.pitchY;
  if(Math.abs(kx/ky-1)>.19||kx<.65||kx>1.55||Math.abs(G.normalize(g.angle-gridFit.angle))>9){
    s.pending=null;return;
  }
  if(!s.pending||differs(g,s.pending)){s.pending=g;return}
  // The detected crossing can move with the brush. Only use its two axes.
  // Preserve the ground coordinates at the camera centre when refining them.
  const cx=w/2-gridFit.x,cy=h/2-gridFit.y;
  const pan=(fit,dx,dy)=>PetitMotion.move(fit,{a:1,b:0,dx,dy});
  const center=pan(gridFit,-cx,-cy);
  if(!center)return;
  const next=pan({...center,pitchX:g.pitchX,pitchY:g.pitchY,angle:g.angle,skew:g.skew},cx,cy);
  s.pending=null;
  if(next){delete next.perspective;calibrate(next,true)}
}
// After lost motion, a recognisable shoreline can provide an absolute
// position again. Require agreement on two samples before changing the map.
function recoverCoast(s,m,source,w,h){
  const g=gridFit,now=performance.now();
  if(!g.shoreKind)return;
  if(m.state==='lost')s.recoverUntil=now+3500;
  if(!s.recoverUntil||now>s.recoverUntil){s.check=null;return}
  if(now<s.checkAt)return;
  s.checkAt=now+240;
  const coast=PetitShore.find(doc,g,{el:source,sw:w,sh:h});
  if(!coast||coast.kind!==g.shoreKind||coast.score<.75){s.check=null;return}
  const u=g.fx+area.x-coast.x,v=g.fy+area.y-coast.y;
  if(Math.hypot(u,v)<.32){s.recoverUntil=0;s.check=null;return}
  if(!s.check||Math.hypot(s.check.u-u,s.check.v-v)>.22){s.check={u,v};return}
  const a=g.angle*Math.PI/180,b=(g.angle+90+g.skew)*Math.PI/180;
  s.x+=u*g.pitchX*Math.cos(a)+v*g.pitchY*Math.cos(b);
  s.y+=u*g.pitchX*Math.sin(a)+v*g.pitchY*Math.sin(b);
  g.fx=coast.x-area.x;g.fy=coast.y-area.y;
  s.recoverUntil=0;s.check=s.step=null;
  placeGrid();syncFollow();m.state='live';
}
// Keep the physical screen centre in the active map, including optional
// offshore margins. Do this in terrain coordinates, independent of any crop.
function insideWorld(g){
  if(!doc.templateId||!g.sw)return true;
  const {u,v}=G.offset(g,area,g.sw/2,g.sh/2),r=whole();
  const x=area.x+g.fx+u-basis(),y=area.y+g.fy+v-basis();
  // Absorb subpixel noise at an exact edge within the readout's precision.
  const epsilon=.005;
  return x>=r.x-epsilon&&y>=r.y-epsilon&&x<=r.x+r.w+epsilon&&y<=r.y+r.h+epsilon;
}
function followFrame(s,source,w,h){
  if(s!==follower||!gridFit||!w||!h)return;
  if(drag?.moving||stroke||originPick){
    s.step=null;trackState('watch');return;
  }
  if(w!==gridFit.sw||h!==gridFit.sh){
    const k=h/gridFit.sh;
    const resize=g=>({...g,sw:w,sh:h,x:g.x*w/g.sw,y:g.y*k,pitchX:g.pitchX*k,pitchY:g.pitchY*k});
    const g=resize(gridFit);
    if(s.outside)s.outside.fit=resize(s.outside.fit);
    s.step=s.pending=null;
    if(g.pitchX<2||g.pitchY<2||Math.max(g.pitchX,g.pitchY)>1024){stopTracking();note('창 크기를 변경했습니다. 자동 맞춤으로 다시 시작하세요.');return}
    calibrate(g,true);
  }
  if(!s.step){
    const k=Math.min(1,512/w,432/h);
    s.tile.width=Math.round(w*k);s.tile.height=Math.round(h*k);
    s.pen.imageSmoothingQuality='medium';s.step=PetitMotion.engine();
    s.camera=PetitCamera.tracker();s.ground=false;s.reference=null;
  }
  const {width,height}=s.tile;
  s.pen.drawImage(source,0,0,width,height);
  const image=s.pen.getImageData(0,0,width,height);
  // Both engines advance their frame reference even beyond the map. Keep
  // integrating that motion privately while the last valid overlay is held.
  const pose=s.outside||{fit:gridFit,x:s.x,y:s.y};
  const ground=s.camera(doc,image,pose.fit,area,basis());
  if(ground){
    s.ground=true;
    const {next,dx,dy}=ground;
    if(!insideWorld(next)){
      s.outside={...pose,fit:next};trackState('lost');return;
    }
    s.outside=null;
    if(dx||dy)s.lastPan=performance.now();
    s.seen=ground.seen;
    // Report the movement of the registered sheet, including the grid
    // and coastline corrections, rather than accumulating raw optical flow.
    const ref=s.reference??={fx:next.fx,fy:next.fy,x:pose.x,y:pose.y};
    const depth=1-G.perspective(next,area)*(ref.fy-next.fy);
    const u=(ref.fx-next.fx)*next.pitchX/depth,v=(ref.fy-next.fy)*next.pitchY/depth;
    const ax=next.angle*Math.PI/180,ay=(next.angle+90+next.skew)*Math.PI/180;
    s.x=ref.x+u*Math.cos(ax)+v*Math.cos(ay);
    s.y=ref.y+u*Math.sin(ax)+v*Math.sin(ay);
    if(['fx','fy','x','y','angle','pitchX','pitchY','perspective','skew'].some(k=>Math.abs((next[k]||0)-(gridFit[k]||0))>.00001)){
      gridFit=next;placeGrid();syncFollow();
      if(!document.activeElement?.matches('.inputs input'))calInfo();
    }
    trackState(ground.state);
    return;
  }
  const m=s.step(image,w,h);
  const moved=m.dx||m.dy||m.a!==1||m.b;
  if(moved||s.outside){
    if(moved)s.lastPan=performance.now();
    const next=moved?PetitMotion.move(pose.fit,m):pose.fit;
    if(!next){stopTracking();note('추적 범위를 벗어났습니다. 자동 맞춤으로 다시 시작하세요.');return}
    const x=m.a*pose.x-m.b*pose.y+m.dx,y=m.b*pose.x+m.a*pose.y+m.dy;
    if(!insideWorld(next)){
      s.outside={fit:next,x,y};trackState('lost');return;
    }
    const resized=next.pitchX!==gridFit.pitchX||next.pitchY!==gridFit.pitchY||next.angle!==gridFit.angle;
    s.outside=null;s.x=x;s.y=y;
    gridFit=next;placeGrid();syncFollow();
    if(resized&&!document.activeElement?.matches('.inputs input'))calInfo();
  }
  recoverCoast(s,m,source,w,h);
  trackState(m.state);
}
function startTracking(){
  if(captureAt)stopCountdown();
  const src=sourceInfo();
  if(!src||!feed||held||originPick||doc.image||scanRunning){
    stopTracking();note('게임 창을 공유하고 자동 맞춤을 먼저 누르세요.');return;
  }
  // Tracking can be the first action on a new stream. Get a fresh
  // measurement from it and never fall back to a previous window's pitch.
  const firstFit=!gridFit?.sw;
  if(firstFit){
    try{measureCurrent(src)}catch(e){note(e.message)}
    if(!gridFit?.sw){stopTracking();return}
  }
  const pitchOnly=firstFit&&!gridFit.shoreKind&&!gridFit.plazaKind&&!gridFit.flower;
  const tile=document.createElement('canvas');
  const s=follower={x:0,y:0,tile,pen:tile.getContext('2d',{willReadFrequently:true,alpha:false})};
  s.scanner=G.scanner((...args)=>updatePitch(s,...args));
  s.scanTimer=setInterval(()=>{
    const v=sourceInfo();
    if(v&&s===follower&&!drag&&!stroke&&(!s.ground||gridFit?.plazaKind))s.scanner.sample(v.el,v.sw,v.sh);
  },1500);
  try{
    followFrame(s,src.el,src.sw,src.sh);
    if(s!==follower)return;
    if(pitchOnly)note('격자 크기에 맞춰 추적을 시작했습니다. 위치가 다르면 도면을 끌어 맞추세요.',5500);
    else note('자동 추적을 켰습니다. 게임에서 카메라를 천천히 움직여 보세요.',2600);
  }catch{stopTracking();note('창 미리보기가 준비되면 다시 시도하세요.')}
}
function calInfo(){
  const g=gridFit;
  if(!doc.image){
    $('pitchX').value=g?+g.pitchX.toFixed(2):48;$('pitchY').value=g?+g.pitchY.toFixed(2):48;
    $('degrees').value=+(g?.angle??freeTurn).toFixed(2);
  }
  stage.classList.toggle('picking',!!originPick);
  handles.style.cursor=originPick||editing?'crosshair':viewLock?'default':'move';
  describeTip();
}
function describeTip(){
  $('tip').textContent=tr(originPick?'기준 위치를 클릭하세요 · Esc로 취소':held?'자동 맞춤을 누르세요.':editing?'Shift + 드래그로 이동 · Ctrl + Z로 실행 취소':
    gridFit?'드래그로 이동 · 휠로 확대 · Ctrl + 휠로 회전':'모서리로 원근 조절 · 휠로 확대 · Ctrl + 휠로 회전');
  if(originPick)note('광장 꽃무늬 중심을 클릭하세요 · Esc 취소',60000);
}
function calibrate(next,tracking=false){
  const focus=Number.isFinite(next.fx)?next:gridFit||{fx:Math.floor(area.w/2)+basis(),fy:Math.floor(area.h/2)+basis()};
  gridFit=G.validate({...next,fx:focus.fx,fy:focus.fy});
  if(!tracking){releaseStill();setLock(false)}
  placeGrid();calInfo();if(tracking)syncFollow();else syncGrid();
}
function rescale(factor){
  if(!gridFit){transform(factor,0);return}
  stopTracking();
  const {pitchX:x,pitchY:y}=gridFit;
  factor=cap(factor,2/Math.min(x,y),1024/Math.max(x,y));
  calibrate({...gridFit,pitchX:x*factor,pitchY:y*factor});
}
function rotateBy(delta){
  if(viewLock||originPick)return;
  if(!gridFit){
    transform(1,delta*Math.PI/180);
    freeTurn=G.normalize(freeTurn+delta);
    $('degrees').value=+freeTurn.toFixed(2);
    if(bound)queue(()=>cmd('rotate '+delta));
    return;
  }
  stopTracking();calibrate(Math.abs(delta)===90?G.turn(gridFit,delta/90):{...gridFit,angle:gridFit.angle+delta});
}
on('apply',()=>{
  try{
    const {sw=gridFit?.sw||0,sh=gridFit?.sh||0}=sourceInfo()||{};
    const same=gridFit&&gridFit.sw===sw&&gridFit.sh===sh;
    // Editing the pitch must not silently discard a manual origin or the
    // camera perspective. Keep full precision for unchanged inputs.
    const next=same?{...gridFit}:{sw,sh,x:sw/2,y:sh/2,skew:0};
    for(const key of ['pitchX','pitchY','angle']){
      const value=$(key==='angle'?'degrees':key).valueAsNumber;
      if(!same||value!==+gridFit[key].toFixed(2))next[key]=value;
    }
    stopTracking();calibrate(next);note('입력한 크기와 각도를 적용했습니다.');
  }catch(e){note(e.message)}
});
each('.inputs input',el=>el.onkeydown=e=>{if(e.key==='Enter')$('apply').click()});
function drawMagnifier(ctx){
  const src=sourceInfo();if(!src)return;
  const v=viewFor(src);
  const pointer=markerPointer;
  $('notice').classList.toggle('low',!!pointer&&pointer.y<90);
  // Keep a magnified view on the opposite side of the flower target.
  if(pointer&&stage.clientWidth>=320&&stage.clientHeight>=200){
    const x=(pointer.x-v.x)/v.k,y=(pointer.y-v.y)/v.k;
    const w=src.el.width&&src.el.tagName==='CANVAS'?src.el.width:src.sw;
    const h=src.el.height&&src.el.tagName==='CANVAS'?src.el.height:src.sh;
    const cx=pointer.x<stage.clientWidth/2?stage.clientWidth-79:79;
    const cy=cap(pointer.y,79,stage.clientHeight-79);
    if(x>=0&&x<src.sw&&y>=0&&y<src.sh){
      ctx.save();ctx.translate(cx,cy);ctx.beginPath();ctx.arc(0,0,64,0,2*Math.PI);
      ctx.lineWidth=3;ctx.strokeStyle='#b0ffdc';ctx.stroke();ctx.clip();
      ctx.fillStyle='#0f272a';ctx.fill();
      const r=64/Math.max(1.75,v.k*3);
      ctx.drawImage(src.el,(x-r)*w/src.sw,(y-r)*h/src.sh,2*r*w/src.sw,2*r*h/src.sh,-64,-64,128,128);
      ctx.beginPath();
      for(const n of [-1,1]){
        ctx.moveTo(0,n*4);ctx.lineTo(0,n*21);ctx.moveTo(n*4,0);ctx.lineTo(n*21,0);
      }
      ctx.strokeStyle='#10292e';ctx.lineWidth=3;ctx.stroke();
      ctx.strokeStyle='#ffeb74';ctx.lineWidth=1.5;ctx.stroke();ctx.restore();
    }
  }
}
function registerGrid(grid,src,prior=false){
  const {sw,sh}=src;
  let g=grid,coast=null;
  const plaza=doc.templateId&&PetitPlaza.find(doc,g,src);
  // Only an automatically identified plaza can reacquire the flower itself.
  if(plaza){
    if(!full())world();
    if(!editing&&!options.objectGrid){options.objectGrid=true;update(false)}
    guideCenter=true;
    calibrate({...plaza,sw,sh,fx:plaza.fx-area.x,fy:plaza.fy-area.y,plazaKind:plaza.kind});
    const part=tr(plaza.kind==='bottom'?'아래쪽 · 꽃무늬':'위쪽 · 돌길');
    note((prior?tr('직전 화면')+' · ':'')+tr(grid?'중앙 광장 {0} 기준으로 정렬했습니다.':'중앙 광장 {0} 기준으로 칸 크기와 위치를 추정했습니다.',part),5000);
    return;
  }
  const flower=PetitCamera.preview(doc,src);
  if(flower){
    if(!full())world();
    if(!editing&&!options.objectGrid){options.objectGrid=true;update(false)}
    guideCenter=true;
    calibrate({...flower,fx:flower.fx-area.x,fy:flower.fy-area.y});
    note('광장 꽃무늬로 위치와 크기를 맞췄습니다. 자동 추적을 켜면 흰 격자로 계속 보정합니다.',4800);
    return;
  }
  if(g&&(gridFit||freeTurn))g=G.nearest(g,gridFit?.angle??freeTurn);
  if(doc.templateId){
    if(g)coast=PetitShore.find(doc,g,src);
    if(!g){
      const guess=PetitShore.estimate(doc,src);
      if(guess){
        g=guess;
        coast={x:guess.fx,y:guess.fy,kind:guess.kind};
      }
    }
  }
  if(!g){
    note(stream&&!held?'격자를 찾지 못했습니다. 3초 뒤 고정을 누르고 게임에서 격자를 띄워 주세요.':'격자를 찾지 못했습니다. 격자가 잘 보이는 화면에서 다시 시도하세요.',6000);
    return;
  }
  if(coast){
    // Recheck the live dashes before leaving a frozen or historical frame.
    if((held||prior)&&feed){
      const el=$('video');
      if(el.videoWidth===sw&&el.videoHeight===sh&&el.readyState>=2){
        const current=PetitShore.find(doc,g,{el,sw,sh});
        if(current&&current.kind===coast.kind&&current.score>=.75)coast=current;
      }
    }
    if(!expanded||!full())showOcean(true);
    g.shoreKind=coast.kind;
    if(!editing)options.objectGrid=coast.kind!=='terrain';
    g.fx=coast.x-area.x;g.fy=coast.y-area.y;
    update(false);
  }
  if(!coast&&gridFit?.sw===sw&&gridFit.sh===sh){
    const {u,v}=G.offset(gridFit,area,g.x,g.y);
    g.fx=gridFit.fx+u;g.fy=gridFit.fy+v;
  }
  calibrate({...g,sw,sh});
  const label=prior?tr('직전 화면')+' · ':'';
  if(coast)return note(label+tr(grid?'남서 해안 점선으로 위치를 맞췄습니다. 모래사장 경계를 확인하세요.':'남서 해안 점선으로 칸 크기와 위치를 추정했습니다. 모래사장 경계를 확인하세요.'),5600);
  const pitch=tr('한 칸 {0} × {1} px',g.pitchX.toFixed(1),g.pitchY.toFixed(1))+' · '+g.angle.toFixed(1)+'°';
  note(label+pitch+'  ·  '+tr(stream?'도면을 끌어 위치를 맞추세요. 그다음 자동 추적을 켜세요.':'도면을 끌어 위치를 맞추세요.'),5200);
}
function measureCurrent(src){
  const frames=feed&&!held?feed.recent():[src];
  if(!frames.length){note('창 미리보기가 준비되면 다시 시도하세요.');return}
  const {g,i}=findGrid(frames);
  registerGrid(g,frames[i],!!(i||held?.i));
}
async function measure(){
  if(scanRunning||doc.image||drag||stroke)return;
  scanRunning=true;$('auto').disabled=true;
  try{
    if(!sourceInfo()){
      if(!navigator.mediaDevices?.getDisplayMedia)return note('배경 이미지를 열고 자동 맞춤을 눌러 주세요.');
      if(!await shareWindow())return;
    }
    const src=sourceInfo();if(!src||doc.image)return;
    measureCurrent(src);
  }catch(e){note(e.message)}
  finally{scanRunning=false;$('auto').disabled=false}
}
on('auto',()=>{stopTracking();stopCountdown();if(originPick)releaseStill();calInfo();scheduleDraw();measure()});
$('tracking').onchange=()=>{
  if($('tracking').checked)startTracking();
  else{stopTracking();note('추적을 끄고 현재 도면 위치를 유지합니다.',2000)}
};

// Free adjustments stay local. Measured grid size, angle, focus and direction
// are shared with the desktop, regardless of the preview's CSS scale.
function center(q){return q.reduce((a,p)=>({x:a.x+p.x/4,y:a.y+p.y/4}),{x:0,y:0})}
function baseRect(w=stage.clientWidth,height=stage.clientHeight){
  const h=height-61;
  const k=Math.min(Math.max(1,w-62)/area.w,Math.max(1,h-54)/area.h);
  return {x:w/2,y:h/2+6,w:area.w*k,h:area.h*k};
}
function fit(){
  $('notice').hidden=true;
  if(bound&&(gridFit||freeTurn||lastCalibration))queue(async()=>{await cmd('fit');lastCalibration=''});
  releaseStill();guideCenter=false;gridFit=null;freeTurn=0;stopTracking();calInfo();
  const {x,y,w,h}=baseRect();
  lastSize={w:stage.clientWidth,h:stage.clientHeight};
  quad=[{x:x-w/2,y:y-h/2},{x:x+w/2,y:y-h/2},{x:x+w/2,y:y+h/2},{x:x-w/2,y:y+h/2}];
  activeHandle=-1;drag=null;setLock(false);
}
function setLock(lock){
  viewLock=lock;drag=null;activeHandle=-1;pressed($('lock'),lock);
  icon($('lock'),lock?'lock':'unlock',lock?'고정 해제':'위치 고정');
  handles.style.cursor=lock?'default':'move';
  for(const id of ['smaller','zoom','larger','turn','leftTurn'])$(id).disabled=lock;
  scheduleDraw();
}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
// Move controls apart on narrow strips without stretching the actual cells.
// Both drawing and hit testing use these positions. Drags are relative.
function handlePoints(){
  return quad.map((p,i)=>{
    let {x,y}=p;
    for(const q of [quad[(i+1)%4],quad[(i+3)%4]]){
      const length=distance(p,q);
      if(length>0&&length<36){
        const amount=(36-length)/(2*length);
        x+=(p.x-q.x)*amount;y+=(p.y-q.y)*amount;
      }
    }
    return {x,y};
  });
}
function handleAt(p,radius){
  let closest=-1;
  handlePoints().forEach((point,i)=>{
    const d=distance(point,p);
    if(d<radius){closest=i;radius=d}
  });
  return closest;
}
function change(q){
  const rect=baseRect(),minimum=Math.min(1,rect.w,rect.h);
  for(let i=0;i<4;i++){
    const a=q[i],b=q[(i+1)%4],c=q[(i+2)%4];
    if((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)<.045*distance(a,b)*distance(b,c)||distance(a,b)<minimum-1e-8||distance(a,b)>270000)return;
  }
  quad=q;scheduleDraw();
}
function transform(factor,angle,anchor={x:stage.clientWidth/2,y:stage.clientHeight/2}){
  if(viewLock)return;
  const f=factor*Math.cos(angle),s=factor*Math.sin(angle);
  change(quad.map(p=>({x:anchor.x+f*(p.x-anchor.x)-s*(p.y-anchor.y),y:anchor.y+s*(p.x-anchor.x)+f*(p.y-anchor.y)})));
}
function scheduleDraw(){
  // A visible mini window can keep displaying the latest map even when
  // animation callbacks in the covered main window are suspended.
  if(document.hidden&&pip&&!pip.closed&&texture&&quad&&follower){
    const k=fitCanvas(board);
    PetitPaint.project(board,texture,quad.map(p=>({x:p.x*k,y:p.y*k})));paintPip();
  }
  if(!drawRequest)drawRequest=requestAnimationFrame(()=>{
    drawRequest=0;
    if(!texture||!quad)return;
    const k=fitCanvas(board),d=fitCanvas(handles);
    if(originPick&&sourceInfo())board.getContext('2d').clearRect(0,0,board.width,board.height);
    else {PetitPaint.project(board,texture,quad.map(p=>({x:p.x*k,y:p.y*k})));paintPip()}
    drawMini();centerReadout();
    const ctx=handles.getContext('2d');ctx.setTransform(d,0,0,d,0,0);
    ctx.clearRect(0,0,handles.clientWidth,handles.clientHeight);
    $('zoom').textContent=Math.round(distance(quad[0],quad[1])/baseRect().w*100)+'%';
    const g=gridFit,point=(x,y)=>PetitPaint.pointAt(quad,x,y);
    const size=Math.min(distance(point(0,.5),point(1,.5))/area.w,distance(point(.5,0),point(.5,1))/area.h);
    const step=PetitPaint.gridStep(size);
    $('stamp').textContent=options.grid&&step>1?tr('격자 한 칸 = 지형 {0} × {0}칸',step):
      g?tr(g.sw?'원본 {0} × {1} px':'한 칸 {0} × {1} px',g.pitchX.toFixed(1),g.pitchY.toFixed(1))+' · '+g.angle.toFixed(1)+'°':'';
    $('stamp').hidden=!!originPick||!$('stamp').textContent;
    if(originPick){drawMagnifier(ctx);return}
    if(editing){outlineBrush();return}
    if(gridFit&&guideCenter&&!held)crosshair(ctx);
    if(viewLock||gridFit)return;
    ctx.beginPath();quad.forEach(p=>ctx.lineTo(p.x,p.y));ctx.closePath();
    ctx.lineWidth=3;ctx.strokeStyle='#0c262ccc';ctx.stroke();ctx.lineWidth=1.6;ctx.strokeStyle='#8ef9cf';ctx.stroke();
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 12px Segoe UI, sans-serif';
    handlePoints().forEach((p,i)=>{
      ctx.beginPath();ctx.arc(p.x,p.y,10.5,0,Math.PI*2);
      ctx.fillStyle=i===activeHandle?'#ffde76':'#adffdb';ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='#143a39';ctx.stroke();
      ctx.fillStyle='#0f3436';ctx.fillText(i+1,p.x,p.y+.5);
    });
  });
}
handles.onpointerdown=e=>{
  if(e.button!==0||drag||stroke)return;
  const p=local(e,handles);
  if(originPick){chooseOrigin(p);return}
  if(held)return;
  if(viewLock)return;
  if(editing&&!e.shiftKey){beginPaint(p,e.pointerId);return}
  activeHandle=gridFit||editing?-1:handleAt(p,e.pointerType==='touch'?26:17);
  handles.setPointerCapture(e.pointerId);stage.focus({preventScroll:true});
  drag={id:e.pointerId,p,quad,moving:false};scheduleDraw();
};
handles.onpointermove=e=>{
  const p=local(e,handles);
  if(originPick){markerPointer=p;scheduleDraw();return}
  if(held)return;
  if(editing){hover=e.shiftKey?null:p;outlineBrush()}
  const cell=cellAt(p);
  $('cursor').textContent=cell&&!doc.image?'X '+cell.x+'  Y '+cell.y:'';
  if(stroke&&stroke.id===e.pointerId){paintTo(cell);return}
  if(viewLock||originPick)return;
  if(!drag){handles.style.cursor=editing&&!e.shiftKey||!gridFit&&handleAt(p,17)>=0?'crosshair':'move';return}
  if(drag.id!==e.pointerId||!handles.hasPointerCapture(e.pointerId))return;
  // Keep tracking during a click. Only a real pan should override an
  // automatic landmark, even if the pointer trembles or returns to origin.
  if(!drag.moving){
    if(gridFit&&distance(p,drag.p)<3)return;
    drag.quad=quad;
    drag.moving=true;
  }
  change(drag.quad.map((a,i)=>(i===activeHandle||activeHandle===-1)?{x:a.x+p.x-drag.p.x,y:a.y+p.y-drag.p.y}:a));
};
handles.onpointercancel=e=>{
  if(drag?.id===e.pointerId){
    if(drag.moving){quad=drag.quad;scheduleDraw()}
    drag=null;
  }
};
handles.onlostpointercapture=e=>{
  if(drag?.id===e.pointerId){
    if(gridFit&&drag.moving){
      if(distance(quad[0],drag.quad[0])>=3)rememberPan();
      else placeGrid();
    }
    drag=null;
  }
  if(stroke?.id===e.pointerId)endPaint();
};
handles.onpointerleave=()=>{$('cursor').textContent='';hover=markerPointer=null;if(originPick)scheduleDraw();else outlineBrush()};
handles.addEventListener('wheel',e=>{
  if(viewLock||originPick||held)return;
  e.preventDefault();
  const delta=cap(-e.deltaY/100,-3,3)*(e.shiftKey ? .18 : 1);
  if(gridFit){
    if(e.ctrlKey)rotateBy(delta*4);
    else rescale(Math.exp(delta*.09));
  }else if(e.ctrlKey)rotateBy(delta*4);
  else transform(Math.exp(delta*.09),0,local(e,handles));
},{passive:false});
stage.onkeydown=e=>{
  if(e.target!==stage||originPick||held)return;
  if(e.key.toLowerCase()==='l'){setLock(!viewLock);return}
  if(viewLock)return;
  if(e.key.toLowerCase()==='r'){rotateBy(90);return}
  const {x,y}=arrow(e),step=e.shiftKey?10:1;
  if(!x&&!y)return;
  e.preventDefault();change(quad.map((p,i)=>activeHandle<0||activeHandle===i?{x:p.x+x*step,y:p.y+y*step}:p));
  rememberPan();
};
on('lock',()=>setLock(!viewLock));on('fit',fit);on('zoom',fit);
on('smaller',()=>rescale(1/1.12));on('larger',()=>rescale(1.12));on('turn',()=>rotateBy(90));on('leftTurn',()=>rotateBy(-90));
const ro=new ResizeObserver(()=>{
  if(!doc)return;drawMini();
  const w=stage.clientWidth,h=stage.clientHeight;
  if(lastSize&&w>0&&h>0&&(w!==lastSize.w||h!==lastSize.h)){
    if(gridFit)placeGrid();
    else {
      // Localized toolbars can wrap. Compare the two fitted scales so
      // switching back restores the exact zoom, pan and corner adjustments.
      const source=sourceInfo();
      const rect=(width,height)=>source?
        {x:width/2,y:height/2,w:Math.min(width/source.sw,height/source.sh)}:
        baseRect(width,height);
      const before=rect(lastSize.w,lastSize.h),after=rect(w,h),k=after.w/before.w;
      quad=quad.map(p=>({x:after.x+(p.x-before.x)*k,y:after.y+(p.y-before.y)*k}));
    }
  }
  if(w>0&&h>0)lastSize={w,h};
  scheduleDraw();
});
ro.observe(stage);ro.observe(mini);

// A background is displayed by the browser only. Never composite it into the
// export/desktop texture, and never request microphone, audio or recording.
// A display picker cannot be cancelled by script. Ignore a late result if
// the preview was closed, replaced, or disconnected while it was open.
let backgroundRevision=0,pickingWindow=false,closingDesktop=false;
function clearBackground(){
  backgroundRevision++;pickingWindow=false;$('share').disabled=closingDesktop;
  const previous=stream;stream=null;
  if(previous)for(const t of previous.getTracks())t.stop();
  stopTracking();releaseStill();feed?.close();feed=null;
  $('tracker').hidden=$('hold').hidden=true;
  if(sourceUrl){URL.revokeObjectURL(sourceUrl);sourceUrl=null}
  $('video').srcObject=null;$('video').hidden=true;$('photo').hidden=true;$('photo').removeAttribute('src');
  $('image').hidden=false;$('share').hidden=!navigator.mediaDevices?.getDisplayMedia;$('clear').hidden=true;
  syncOpacity();
  if(doc){calInfo();scheduleDraw()}
}
function showing(){
  // Closing the preview leaves the last overlay usable. A new source,
  // including one with identical dimensions, needs its own calibration.
  if(gridFit?.sw)fit();
  $('clear').hidden=false;$('share').hidden=$('image').hidden=true;syncOpacity();
}
on('image',()=>$('imageFile').click());
let imageRead=0;
$('imageFile').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  const seq=++imageRead,revision=backgroundRevision;
  const current=()=>seq===imageRead&&revision===backgroundRevision;
  try{await PetitFiles.inspectImage(file)}
  catch(error){if(current())note(error instanceof DOMException?'배경 이미지를 읽을 수 없습니다.':error.message);return}
  if(!current())return;
  clearBackground();
  const url=sourceUrl=URL.createObjectURL(file);
  $('photo').onerror=()=>{
    if(sourceUrl===url){clearBackground();note('배경 이미지를 읽을 수 없습니다.')}
  };
  $('photo').src=url;$('photo').hidden=false;showing();
};
async function shareWindow(){
  if(closingDesktop||pickingWindow||stream)return;
  let revision=++backgroundRevision;
  pickingWindow=true;$('share').disabled=true;
  try{
    const picked=await navigator.mediaDevices.getDisplayMedia({
      video:{displaySurface:'window',frameRate:{ideal:24,max:30}},audio:false,
      selfBrowserSurface:'exclude',monitorTypeSurfaces:'exclude',surfaceSwitching:'exclude'
    });
    if(revision!==backgroundRevision){
      for(const t of picked.getTracks())t.stop();
      return;
    }
    clearBackground();revision=backgroundRevision;stream=picked;
    const track=picked.getVideoTracks()[0];
    if(!track||track.readyState==='ended'){clearBackground();return}
    if(track.getSettings().displaySurface==='monitor'){clearBackground();note('미리보기에는 게임 창 하나를 골라 주세요.');return}
    track.addEventListener('ended',()=>{if(stream===picked)clearBackground()},{once:true});
    $('video').srcObject=picked;$('video').hidden=false;showing();await $('video').play();
    if(stream!==picked)return;
    feed=PetitCapture.open($('video'),previewFrame);
    $('tracker').hidden=$('hold').hidden=false;return true;
  }catch(e){
    if(revision!==backgroundRevision)return;
    clearBackground();note(e.name==='NotAllowedError'?'창 선택을 취소했거나 권한이 없습니다.':'창을 열 수 없습니다. 배경 이미지로도 맞출 수 있어요.');
  }
}
on('share',shareWindow);
on('clear',clearBackground);
function paintPip(){
  if(!pip||pip.closed)return;
  const c=pip.document.querySelector('canvas');if(!c)return;
  // Mirror only our projected terrain, never the image/video behind it.
  if(c.width!==board.width)c.width=board.width;
  if(c.height!==board.height)c.height=board.height;
  const ctx=c.getContext('2d');ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(board,0,0);
  pip.document.querySelector('strong').textContent=areaLabel(area)+(options.mode==='overview'?'':'  ·  '+tr('{0}층',options.level)+' '+tr(options.mode==='water'?'물길':'쌓기'));
}
on('pip',async()=>{
  if(pip&&!pip.closed){pip.close();return}
  try{
    pip=window.documentPictureInPicture?await documentPictureInPicture.requestWindow({width:400,height:370}):
      window.open('','_blank','popup,width=420,height=420');
    if(!pip)throw Error('popup');
    const w=pip,d=w.document; d.title=tr('쁘띠 맵 오버레이 · 미니 창');d.documentElement.lang=PetitI18n.lang;
    const style=d.createElement('style');
    style.textContent='body{margin:0;background:#173538;color:#edfff6;display:grid;height:100vh;grid-template-rows:auto 1fr;font:13px Segoe UI,Malgun Gothic,sans-serif}strong{text-align:center;padding:9px}canvas{width:100%;height:100%;min-height:0;min-width:0;object-fit:contain;box-sizing:border-box;padding:4px 10px 10px}';
    d.head.append(style);d.body.replaceChildren(d.createElement('strong'),d.createElement('canvas'));
    w.addEventListener('pagehide',()=>{if(pip===w){pip=null;icon($('pip'),'pip','미니 창 열기')}},{once:true});
    icon($('pip'),'close','미니 창 닫기');paintPip();
  }catch(e){note('미니 창을 열 수 없습니다. 브라우저의 팝업 또는 화면 속 화면 설정을 확인하세요.')}
});
window.addEventListener('pagehide',()=>{
  clearBackground();pip?.close();
  if(CONNECTED&&!stopped&&(bound||controlsBusy)){
    // Keep the native sheet visible when the tab closes. The helper ignores
    // a late release from an old tab if another one has already taken over.
    bound=false;lastCalibration='';
    clearTimeout(frameTimer);clearTimeout(alphaTimer);clearTimeout(gridTimer);gridTimer=null;
    releaseTab(tabId);
  }
});

// Optional loopback adapter. The offline HTML alone never opens a connection.
const tabId=CONNECTED?crypto.randomUUID():null;
function releaseTab(id){
  return fetch('./cmd',{method:'POST',headers:{'X-Petit-Tab':id},body:'release',
    keepalive:true,signal:AbortSignal.timeout(2400)}).catch(()=>{});
}
function previousTabOnReload(){
  // A browser may cancel the previous document's pagehide request. Release
  // only that document on reload, and never reuse its identity for commands.
  try{
    const key='petit-overlay.tab';
    const prior=sessionStorage.getItem(key);
    sessionStorage.setItem(key,tabId);
    if(performance.getEntriesByType('navigation')[0]?.type==='reload'&&
       /^[0-9a-f-]{36}$/.test(prior))return prior;
  }catch{/* The pagehide release works without storage. */}
}
let state={},bound=false,controlsBusy=false,stopped=false,chain=Promise.resolve(),frameTimer,alphaTimer;
let lastCalibration='',gridTimer,followQueued=false,followDirty=false;
function detachOverlay(){
  if(!bound)return;
  bound=false;lastCalibration='';followDirty=false;
  clearTimeout(frameTimer);clearTimeout(alphaTimer);clearTimeout(gridTimer);gridTimer=null;
  note('다른 탭에서 도면을 띄웠습니다. 이 탭에서 다시 연결하려면 도면 띄우기를 누르세요.',6500);
}
function showStatus(s){
  if(s.otherTab)detachOverlay();
  if(s.alignError&&state.alignError!==s.alignError)note(s.alignError,6000);
  else if(s.outOfView&&!state.outOfView)note('도면이 화면을 벗어났습니다. 게임에서 돌아오거나 작업 구역을 다시 선택하세요.');
  state=s;
  $('hoststate').textContent=tr(stopped?'연결 종료됨':s.otherTab?'다른 탭 사용 중':!s.hasMap?'연결됨':!s.visible?'숨김':s.locked?'클릭 통과':'위치 조정 중');
  icon($('live'),s.visible&&bound?s.locked?'unlock':'lock':'layers',
       !s.visible||!bound?'도면 띄우기':s.locked?'위치 다시 맞추기':'고정하고 클릭 통과');
  $('live').disabled=stopped||closingDesktop||controlsBusy;
  $('resetWin').disabled=stopped||closingDesktop||controlsBusy||!bound;
  $('hideWin').disabled=stopped||closingDesktop||controlsBusy||!s.visible||!bound;
  $('quit').disabled=stopped||closingDesktop||!!s.otherTab;
  $('shortcuts').textContent=tr(stopped?'다시 연결하려면 웹 도우미를 실행하세요.':s.keys?'Ctrl+Alt+L 고정 전환 · Ctrl+Alt+H 표시 전환':'도면을 우클릭해 고정하세요. 웹에서 위치 조정을 다시 켤 수 있습니다.');
  if(bound&&s.gridKey&&gridFit?.sw)$('shortcuts').textContent=tr(s.aligned?'창 맞춤 완료':'게임 창에서 Ctrl+Alt+G로 맞춤')+' · '+$('shortcuts').textContent;
}
async function request(route,body){
  const resp=await fetch('./'+route,{method:'POST',cache:'no-store',headers:{'X-Petit-Tab':tabId},body,signal:AbortSignal.timeout(15000)});
  const data=await resp.json();
  if(data.detached){
    showStatus({...state,otherTab:true});
    throw Error('다른 탭에서 도면을 띄웠습니다. 이 탭에서 다시 연결하려면 도면 띄우기를 누르세요.');
  }
  if(!resp.ok||data.error)throw Error(data.error||'도면을 표시하지 못했습니다.');
  // A pan can arrive for every video frame. Avoid rebuilding controls
  // unless the host actually changed a visible status.
  if(route==='cmd'&&body.startsWith('follow ')&&
    ['hasMap','visible','locked','keys','gridKey','aligned','adjusted','outOfView','alignError'].every(k=>state[k]===data[k]))state=data;
  else showStatus(data);
  return data;
}
function queue(job){
  if(!CONNECTED||stopped)return;
  chain=chain.then(async()=>{if(!stopped)await job()}).catch(e=>{
    if(e instanceof TypeError||e.name==='TimeoutError'||e.name==='AbortError'){
      stopped=true;
      if(stream||pickingWindow)clearBackground();
      showStatus({});note('연결이 끊어졌습니다. 웹 도우미를 다시 실행하세요.');
    }else note(e.message);
  });
  return chain;
}
const cmd=s=>request('cmd',s);
if(CONNECTED)PetitRelease.setHostPreference(value=>cmd('updates '+(value?'on':'off')));
async function postGrid(freshLabels=false,follow=false){
  const g=gridFit;
  if(!g){
    if(lastCalibration)await cmd('ungrid');
    lastCalibration='';return;
  }
  if(!freshLabels&&(state.metrics?.cols!==area.w||state.metrics?.rows!==area.h))return;
  const values=[g.pitchX,g.pitchY,g.angle,g.skew,g.fx,g.fy,g.x,g.y,g.sw,g.sh].map(n=>+n.toFixed(5));
  const perspective=G.perspective(g,area);
  if(perspective)values.push(+perspective.toFixed(8));
  const command=values.join(' ');
  const key=area.w+'x'+area.h+' '+command;
  if(key===lastCalibration)return;
  await cmd((follow?'follow ':'grid ')+command);lastCalibration=key;
}
function syncGrid(){
  if(!bound||stopped)return;
  clearTimeout(gridTimer);
  gridTimer=setTimeout(()=>{
    gridTimer=null;
    queue(async()=>{if(gridFit)lastCalibration='';await postGrid()});
  },60);
}
// Coalesce live updates under backpressure. Always use the latest position,
// with no trailing debounce that could starve motion during a long drag.
function syncFollow(){
  if(!bound||stopped||gridTimer)return;
  followDirty=true;
  if(followQueued)return;
  followQueued=true;
  queue(async()=>{
    followDirty=false;
    try{if(gridFit&&!gridTimer)await postGrid(false,true)}
    finally{
      followQueued=false;
      if(followDirty)syncFollow();
    }
  });
}
async function sendFrame(current){
  const {ground,bytes}=PetitPaint.desktop(current,area,!!doc.image);
  const base=await png(ground);
  if(current!==texture&&bound)return;
  await request('frame',base);
  if(bytes)await request('labels',bytes);
  if(current===texture)await postGrid(!!bytes,!!follower&&bound&&!gridTimer);
}
function frameChanged(){
  if(!CONNECTED||!bound||stopped)return;
  clearTimeout(frameTimer);frameTimer=setTimeout(()=>{
    const current=texture;
    queue(async()=>{if(texture===current)await sendFrame(current)});
  },100);
}
function alphaChanged(){
  if(!CONNECTED||!bound)return;
  clearTimeout(alphaTimer);alphaTimer=setTimeout(()=>queue(()=>cmd('alpha '+alpha())),70);
}
async function desktopAction(job){
  if(controlsBusy||closingDesktop||stopped)return;
  controlsBusy=true;showStatus(state);
  await queue(job);
  controlsBusy=false;showStatus(state);
}
on('live',()=>{
  const wasBound=bound;
  return desktopAction(()=>showOverlay(wasBound));
});
async function showOverlay(wasBound){
  const s=await request('state');
  // A click intended to lock a previously bound sheet must not take over
  // a different tab's map if ownership changed before the next status poll.
  if(wasBound&&!bound)return;
  if(!s.visible||!bound){
    const current=texture;
    const first=!bound;
    if(first){
      const claimed=await cmd('claim');
      if(claimed.hasMap)await cmd('fit');
    }
    await sendFrame(current);bound=true;
    await cmd('alpha '+alpha());await cmd(first&&gridFit?'lock':'show');
    if(gridFit)await postGrid(false,!!follower);
    if(first&&freeTurn&&!gridFit)await cmd('rotate '+freeTurn);
    if(texture!==current)frameChanged();
    note(gridFit?.sw&&state.gridKey?'게임 창을 선택하고 Ctrl+Alt+G를 누르면 해당 창에 맞추고 고정합니다.':
      state.locked?'도면을 고정했습니다. 이동하려면 위치 다시 맞추기를 누르세요.':'별도 도면 창을 게임의 격자에 맞추세요. 도면을 우클릭하면 고정됩니다.');
    if(first){
      if(state.language!==PetitI18n.lang)await cmd('lang '+PetitI18n.lang);
      await syncPlanet();
    }
  }else await cmd(s.locked?'edit':'lock');
}
on('hideWin',()=>desktopAction(()=>cmd('hide')));
on('resetWin',()=>desktopAction(async()=>{await cmd('reset');lastCalibration='';await postGrid()}));
on('quit',async()=>{
  if(stopped||closingDesktop||state.otherTab)return;
  // Stop locally before waiting for the helper, even behind a slow command.
  closingDesktop=true;clearBackground();showStatus(state);
  try{
    await queue(async()=>{
      await cmd('quit');stopped=true;showStatus({});
      note('윈도우 도면과 연결을 종료했습니다. 브라우저 탭은 닫아도 됩니다.');
    });
  }finally{
    closingDesktop=false;$('share').disabled=false;showStatus(state);
  }
});
function describePlatform(){
  if(CONNECTED)$('badge').textContent=tr('PC 연결');
  else if(!window.documentPictureInPicture)$('pipTip').textContent=tr('이 브라우저에서는 일반 팝업으로 열립니다.');
}
$('language').onchange=e=>{
  const lang=PetitI18n.select(e.target.value,true);
  // Refresh labels in place. Loading the document again would lose history,
  // the current stroke, camera alignment and the shared video stream.
  if(!noticeKey)$('notice').hidden=true;
  $('notice').textContent=noticeKey?tr(noticeKey):'';
  describeMap();describe();describePlatform();describeHold();describeTip();
  describeOrigin();PetitRelease.render();
  icon($('edit'),'pen',editing?'편집 마치기':'지도 편집');
  icon($('lock'),viewLock?'lock':'unlock',viewLock?'고정 해제':'위치 고정');
  work.localize();
  trackState($('trackState').dataset.state);
  if(pip&&!pip.closed){
    pip.document.title=tr('쁘띠 맵 오버레이 · 미니 창');pip.document.documentElement.lang=lang;
    icon($('pip'),'close','미니 창 닫기');
  }else icon($('pip'),'pip','미니 창 열기');
  if(CONNECTED){
    showStatus(state);
    queue(()=>{if(!state.otherTab)return cmd('lang '+lang)});
  }
  scheduleDraw();
};
describePlatform();
if(CONNECTED){
  $('browser').hidden=true;$('desk').hidden=false;
  $('guideDesktop').hidden=false;$('guideWeb').hidden=true;
  const previousTab=previousTabOnReload();
  queue(async()=>{
    if(previousTab)await releaseTab(previousTab);
    await request('state');
  });
  // Tracking often runs behind the game. Keep checking for tray exits during
  // capture and while choosing a window, but never queue a backlog of polls.
  let polling=false;
  async function pollHost(){
    if(stopped||controlsBusy||closingDesktop||polling)return;
    if(document.hidden&&!stream&&!pickingWindow)return;
    polling=true;
    try{await queue(()=>request('state'))}finally{polling=false}
  }
  setInterval(pollHost,1800);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)pollHost()});
}
clearBackground();syncOpacity();load(PetitMaps.planet(preferredPlanet),planetName(preferredPlanet));
})();

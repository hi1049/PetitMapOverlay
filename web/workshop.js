// Local planning tools. The camera uses terrain-edge coordinates, so add
// half a unit only when drawing an object (subtract it when picking one).
(()=>{
  'use strict';
  const C=PetitCatalog,R=PetitRules;
  const $=id=>document.getElementById(id);
  const floor=o=>C.byId(o.catalogId)?.floor===true;
  const token=()=>crypto.randomUUID?.()||('edit-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10));
  const inside=(r,x,y)=>x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.h;
  const corner=t=>['bevel','round','square'].includes(t);
  const tr=globalThis.PetitI18n?.t || ((key,...args)=>key.replace(/\{(\d+)\}/g,(_,n)=>args[n]));
  const label=globalThis.PetitI18n?.itemName || (item=>item.name);
  const details=(name,w,h)=>name+' · '+PetitI18n.cells(w,h,'×');
  function init(note,refresh){
    let tab='mountain',active=false,choice,turn=0,moving=null;
    const isItem=()=>tab==='objects',isFloor=()=>tab==='floors';
    const onObjects=()=>isItem()||isFloor();
    const tool=()=>onObjects()?$('action').value:$(tab==='river'?'river':'brush').value;
    const groups = isTile=>[...new Set(C.items.filter(i=>i.floor===isTile).map(i=>i.group))];
    function help(){
      const t=tool(),item=moving?C.byId(moving.catalogId):choice;
      $('heightControl').hidden=t!=='height';$('raise').disabled=t!=='height';
      $('brushSize').hidden=isItem()||corner(t)||isFloor()&&!['put','remove'].includes(t);
      $('shape').hidden=$('brushSize').hidden;
      $('spin').hidden=!onObjects()||t!=='put';
      $('spin').textContent=tr('방향 {0}°',turn);
      $('spin').disabled=!item?.rotatable;
      let hint=tr('Shift + 드래그로 지도 이동');
      if(t==='move')hint=tr(moving?'새 위치를 누르세요 · Esc 취소':'옮길 대상을 먼저 클릭하세요.');
      else if(t==='rotate')hint=tr('회전할 대상을 클릭하세요.');
      else if(t==='remove')hint=tr(isFloor()?'선택한 칸의 바닥과 무늬를 지웁니다.':'지울 아이템을 클릭하세요.');
      else if(corner(t))hint=tr('바꿀 칸의 모서리 쪽을 클릭하세요.');
      else if(onObjects()){
        if(item){
          const {w,h}=C.size({catalogId:item.id,rotation:turn});
          hint=details(label(item),w,h)+(item.rotatable?' · '+tr('Q 회전'):'');
          if(item.category==='bridge')hint=tr('다리 · 두 둑 사이를 클릭하세요.');
          if(item.category==='ramp')hint=tr('경사로 · 한 층 차이의 절벽을 클릭하세요.');
        }else hint=tr('검색 결과가 없습니다.');
      }
      $('brushHelp').textContent=hint;$('brushHelp').title=hint;
    }
    function labelButton(b,item){
      const name=label(item);
      b.title=details(name,item.width,item.height)+(name===item.en?'':'\n'+item.en);
      b.setAttribute('aria-label',name);
      b.querySelector('span').textContent=name;
    }
    // Relabel in place: a locale change must not act like a new selection.
    function localize(){
      for(const option of $('group').options)option.textContent=tr(option.value);
      const results=$('products');
      for(const b of results.children)labelButton(b,C.byId(b.dataset.product));
      if(!results.childElementCount&&results.textContent)results.textContent=tr('일치하는 품목이 없습니다.');
      help();
    }
    function showChoices(){
      const results=$('products'),query=$('search').value.toLowerCase().trim();
      const filtered=C.items.filter(i=>i.floor===isFloor()&&(!query?i.group===$('group').value:
        [i.id,i.en,i.name,i.group,...(globalThis.PetitStringsEditor?.[i.group]||[]),
          ...(globalThis.PetitItemNames?.[i.name]||[])].join(' ').toLowerCase().includes(query)));
      choice=filtered[0];moving=null;turn=0;results.replaceChildren();results.scrollLeft=0;
      if(!choice)results.textContent=tr('일치하는 품목이 없습니다.');
      for(const i of filtered){
        const b=document.createElement('button'),pic=document.createElement('canvas'),span=document.createElement('span');
        pic.width=pic.height=80;PetitScenery.icon(pic.getContext('2d'),i,80);
        b.dataset.product=i.id;
        b.setAttribute('aria-pressed',String(choice===i));
        b.append(pic,span);labelButton(b,i);results.append(b);
        b.onclick=()=>{
          results.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false');
          b.setAttribute('aria-pressed','true');choice=i;turn=0;moving=null;$('action').value='put';help();refresh();
        };
      }
      help();
    }
    $('products').onwheel=e=>{
      const el=$('products');if(Math.abs(e.deltaY)>Math.abs(e.deltaX)&&el.scrollWidth>el.clientWidth){
        e.preventDefault();el.scrollLeft+=e.deltaY;
      }
    };
    $('moreProducts').onclick=()=>{
      const el=$('products');el.scrollTo({left:el.scrollLeft+el.clientWidth>=el.scrollWidth-2?0:el.scrollLeft+el.clientWidth*.85,behavior:'smooth'});
    };
    $('group').onchange=()=>{$('search').value='';showChoices()};
    $('search').oninput=showChoices;
    $('action').onchange=()=>{moving=null;help()};
    $('brush').onchange=$('river').onchange=help;
    $('spin').onclick=()=>{turn=(turn+90)%360;help();refresh()};
    function select(next,enabled=true){
      active=enabled;tab=next;moving=null;
      document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(active&&b.dataset.tab===tab)));
      $('toolhint').hidden=active;$('history').hidden=$('brushbar').hidden=!active;
      $('strict').parentNode.hidden=onObjects();
      $('shelf').hidden=!active||!onObjects();
      $('brush').hidden=tab!=='mountain';$('river').hidden=tab!=='river';
      $('action').hidden=!onObjects();
      if(active&&onObjects()){
        $('action').value='put';$('search').value='';
        $('group').replaceChildren(...groups(isFloor()).map(g=>new Option(tr(g),g)));
        showChoices();
      }
      help();
    }
    function point(u,v){
      const x=u-.5,y=v-.5;
      if(onObjects()){
        const step=isFloor()?1:moving?(C.byId(moving.catalogId)?.step||1):choice?.step||1;
        return {x:Math.floor(x/step)*step,y:Math.floor(y/step)*step,u:x,v:y};
      }
      return {x:Math.floor(u),y:Math.floor(v),quarter:Number(u%1>=.5)+2*Number(v%1>=.5)};
    }
    function target(doc,p){
      return C.topAt(doc.objects||[],p.u,p.v,isFloor());
    }
    function footprint(doc,p){
      if(onObjects()&&(isItem()||tool()==='rotate'||tool()==='move')){
        let o=moving?{...moving,x:p.x,y:p.y}:tool()==='put'&&choice?
          {catalogId:choice.id,x:p.x,y:p.y,rotation:turn}:target(doc,p);
        if(o){
          const category=C.byId(o.catalogId)?.category;
          if((moving||tool()==='put')&&(category==='ramp'||category==='bridge'))o=R.snap(doc,o);
          const {w,h}=C.size(o);
          return {x:o.x+.5,y:o.y+.5,w,h};
        }
      }
      const offset=onObjects()?.5:0,r=radius();
      if(corner(tool()))return {x:p.x+(p.quarter%2)*.5,y:p.y+(p.quarter>>1)*.5,w:.5,h:.5};
      return {x:p.x+offset-r,y:p.y+offset-r,w:r*2+1,h:r*2+1};
    }
    function cancel(){if(moving){moving=null;help();return true}return false}
    function click(doc,edit,p,area){
      const op=tool(),list=doc.objects||[],old=op==='put'?null:moving||target(doc,p);
      if(op!=='put'&&!old)return note(tr(isFloor()?'먼저 바닥재를 선택하세요.':'먼저 아이템을 선택하세요.'));
      if(op==='remove'){edit.replaceObjects(list.filter(o=>o!==old));return true}
      if(op==='move'&&!moving){moving=old;help();return}
      const def=old?C.byId(old.catalogId):choice;
      if(!def)return note(tr('목록에서 배치할 품목을 선택하세요.'));
      if(op==='rotate'&&!def.rotatable)return note(tr('이 품목은 직접 돌릴 수 없습니다.'));
      const base=old||{id:token(),catalogId:def.id,rotation:turn,elevation:0};
      const obj=R.snap(doc,op==='rotate'?{...base,rotation:(base.rotation+90)%360}:{...base,x:p.x,y:p.y});
      const {w,h}=C.size(obj);
      if(obj.x<0||obj.y<0||obj.x+w>doc.width||obj.y+h>doc.height||obj.x<area.x||obj.y<area.y||
        obj.x+w>area.x+area.w||obj.y+h>area.y+area.h)return note(tr('선택한 구역 안에 전체가 들어가야 합니다.'));
      const reason=R.placement(doc,obj,old?.id);
      if(reason)return note(reason);
      let result=old?list.map(o=>o===old?obj:o):list.concat(obj);
      if(isFloor())result=result.filter(o=>o===obj||!floor(o)||o.x!==obj.x||o.y!==obj.y||C.byId(o.catalogId)?.layer!==def.layer);
      edit.replaceObjects(result);cancel();return true;
    }
    // Batch floors by coordinate. Validate against non-floor objects once per
    // tile, independently from existing paint on the same layer.
    function tileStroke(doc,area){
      const list=doc.objects||[],other=[],tiles=new Map(),seen=new Set(),op=tool();
      const key=(x,y,l)=>(y*doc.width+x)*2+l;
      for(const o of list){
        if(!floor(o))other.push(o);
        else tiles.set(key(o.x,o.y,C.byId(o.catalogId).layer),o);
      }
      const check={...doc,objects:other};
      let error='',changed=false;
      function put(x,y,r){
        let any=false;
        for(let b=y-r;b<=y+r;b++)for(let a=x-r;a<=x+r;a++){
          if(!inside(area,a,b)||a<0||b<0||a>=doc.width||b>=doc.height)continue;
          const k=key(a,b,0);if(seen.has(k))continue;seen.add(k);
          if(op==='remove'){
            if(tiles.delete(k))any=true;
            if(tiles.delete(k+1))any=true;
          }else if(choice){
            const index=k+choice.layer,old=tiles.get(index);
            if(old?.catalogId===choice.id&&old.rotation===turn&&!old.corners)continue;
            const obj=R.snap(check,{id:old?.id||token(),catalogId:choice.id,x:a,y:b,rotation:turn,elevation:0});
            const issue=R.placement(check,obj);
            if(issue){error=issue;continue}
            tiles.set(index,obj);any=true;
          }else error=tr('품목을 선택하세요.');
        }
        changed=changed||any;return any;
      }
      return {put,apply(edit){if(changed)edit.replaceObjects(other.concat([...tiles.values()]))},get error(){return error}};
    }
    function radius(){return $('brushSize').hidden?0:+$('brushSize').value}
    return {select,localize,point,footprint,click,tileStroke,cancel,radius,tool,onObjects,isFloor,
      get tab(){return tab},get single(){return isItem()||isFloor()&&['move','rotate'].includes(tool())}};
  }
  function shape(a,b,style,draw){
    const dx=b.x-a.x,dy=b.y-a.y;
    if(style==='line'){
      const n=Math.max(1,Math.abs(dx),Math.abs(dy));
      for(let i=0;i<=n;i++)draw(Math.round(a.x+dx*i/n),Math.round(a.y+dy*i/n));
    }else{
      const cx=(a.x+b.x)/2,cy=(a.y+b.y)/2,rx=(Math.abs(dx)+1)/2,ry=(Math.abs(dy)+1)/2;
      for(let y=Math.min(a.y,b.y);y<=Math.max(a.y,b.y);y++)for(let x=Math.min(a.x,b.x);x<=Math.max(a.x,b.x);x++)
        if(style==='rect'||((x-cx)/rx)**2+((y-cy)/ry)**2<=1)draw(x,y);
    }
  }
  globalThis.PetitWorkshop={init,shape};
})();

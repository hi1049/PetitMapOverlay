// Geometry is always in native map cells, independent of camera and display grid.
// Work on a private candidate. An overlapping move never reads an erased cell.
(() => {
  'use strict';
  const tr=globalThis.PetitI18n?.t || ((s,...args)=>s.replace(/\{(\d+)\}/g,(_,n)=>args[n]));
  const fields=['levels','baseLevels','water','patchOnly','corners'];
  const inside=(d,r)=>[r.x,r.y,r.w,r.h].every(Number.isInteger)&&r.x>=0&&r.y>=0&&r.w>0&&r.h>0&&
    r.x+r.w<=d.width&&r.y+r.h<=d.height;
  const intersects=(r,o,s)=>o.x<r.x+r.w&&o.y<r.y+r.h&&o.x+s.w>r.x&&o.y+s.h>r.y;
  const contains=(r,o,s)=>o.x>=r.x&&o.y>=r.y&&o.x+s.w<=r.x+r.w&&o.y+s.h<=r.y+r.h;
  const cells=(d,r,fn)=>{
    for(let y=r.y;y<r.y+r.h;y++)for(let x=r.x;x<r.x+r.w;x++)fn(y*d.width+x,x,y);
  };
  const different=(a,i,b,j)=>fields.some(k=>a[k][i]!==b[k][j]);
  const natural=d=>d.templateId?PetitMaps.planet(d.templateId):null;

  // A Maker save describes the whole planet. The water and placed items are
  // more useful anchors for finding a build than the planet's existing hills.
  function suggest(d){
    const base=natural(d);
    let x=d.width,y=d.height,endX=0,endY=0;
    function add(left,top,w=1,h=1){
      x=Math.min(x,Math.floor(left));y=Math.min(y,Math.floor(top));
      endX=Math.max(endX,Math.ceil(left+w));endY=Math.max(endY,Math.ceil(top+h));
    }
    for(const o of d.objects||[]){
      const s=PetitCatalog.size(o);add(o.x,o.y,s.w,s.h);
    }
    for(let i=0;i<d.water.length;i++){
      if(d.water[i]&&(!base||!base.water[i]||different(d,i,base,i)))add(i%d.width,Math.floor(i/d.width));
    }
    if(!endX){
      for(let i=0;i<d.levels.length;i++){
        if(base?different(d,i,base,i):d.levels[i]>1||d.corners[i])add(i%d.width,Math.floor(i/d.width));
      }
    }
    if(!endX)return {x:0,y:0,w:d.width,h:d.height};
    // Keep the banks and support on the north side of a compact build.
    const pad=endX-x>=6&&endY-y>=6?3:0;
    x=Math.max(0,x-pad);y=Math.max(0,y-pad);
    return {x,y,w:Math.min(d.width,endX+pad)-x,h:Math.min(d.height,endY)-y};
  }

  function select(d,r){
    if(!inside(d,r))return {error:tr('지도 범위 안에서 편집하세요.')};
    const objects=[],tiles=[],supports=new Set();
    let wet=0;
    for(const o of d.objects||[]){
      const s=PetitCatalog.size(o);
      if(!intersects(r,o,s))continue;
      if(!contains(r,o,s))return {error:tr('경계에 걸친 설치물 전체를 선택하세요.')};
      objects.push(o);
      // Floors may abut the plaza. Carry the level of the supporting edge,
      // never the fixed facility or an uneditable patch of beach.
      if(PetitCatalog.byId(o.catalogId)?.floor){
        for(let y=Math.floor(o.y+.5);y<Math.min(d.height,o.y+s.h+.5);y++)
          for(let x=Math.floor(o.x+.5);x<Math.min(d.width,o.x+s.w+.5);x++)supports.add(y*d.width+x);
      }
    }
    cells(d,r,(i,x,y)=>{
      if(PetitRules.canPaint(d,x,y,'erase'))tiles.push({i,x,y});
      else if(supports.has(i)&&d.levels[i])tiles.push({i,x,y,support:true});
      else return;
      if(d.water[i])wet++;
    });
    if(!tiles.length&&!objects.length)return {error:tr('옮길 수 있는 지형이나 설치물을 선택하세요.')};
    return {source:d,r:{...r},objects,tiles,wet,supports};
  }

  function plan(dest,selection,at,{copy=false,replace=false,strict=true,assist=true}={}){
    if(selection.error)return selection;
    const {source,r,objects,tiles}=selection;
    const target={...r,x:at.x,y:at.y},dx=target.x-r.x,dy=target.y-r.y;
    if(!inside(dest,target))return {error:tr('지도 범위 안에서 편집하세요.')};
    if(source===dest&&!dx&&!dy)return {error:tr('오른쪽 지도에서 새 위치를 지정하세요.')};
    const cutting=source===dest&&!copy;
    const copying=source===dest&&copy;
    if(copying&&intersects(r,target,target))return {error:tr('원본과 겹치지 않게 복사하세요.')};
    const selected=new Set(objects);
    const next={...dest,objects:[]};
    for(const k of fields)next[k]=dest[k].slice();
    const touched=new Set(),destination=new Set();
    function put(i,d,j){
      if(d){
        for(const k of fields)next[k][i]=d[k][j];
      }else{
        next.levels[i]=next.baseLevels[i]=1;next.water[i]=next.patchOnly[i]=false;next.corners[i]=0;
      }
      touched.add(i);
    }
    if(cutting){
      for(const t of tiles)if(!t.support)put(t.i,null);
    }
    for(const t of tiles){
      const x=t.x+dx,y=t.y+dy,i=y*dest.width+x;
      if(!PetitRules.canPaint(dest,x,y,'erase')){
        if(t.support&&!different(dest,i,source,t.i))continue;
        return {error:tr('광장, 부두, 해안을 피해 놓으세요.')};
      }
      put(i,source,t.i);destination.add(i);
    }
    const ids=new Set();
    let removed=0;
    for(const o of dest.objects||[]){
      if(cutting&&selected.has(o))continue;
      const size=PetitCatalog.size(o);
      if(intersects(target,o,size)){
        if(!replace)
          return {error:tr('놓을 곳에 설치물이 있습니다.')};
        if(!contains(target,o,size))return {error:tr('경계에 걸친 설치물 전체를 선택하세요.')};
        removed++;continue;
      }
      ids.add(o.id);next.objects.push(o);
    }
    if(strict&&objects.length*(next.objects.length+objects.length)>4000000)
      return {error:tr('설치물이 많습니다. 더 작은 구역을 선택하세요.')};
    if(next.objects.length+objects.length>dest.width*dest.height*8)
      return {error:tr('지도 크기나 아이템 수가 올바르지 않습니다.')};
    const moved=[];
    let serial=0;
    for(const obj of objects){
      const o={...obj,x:obj.x+dx,y:obj.y+dy};
      const {w,h}=PetitCatalog.size(o);
      if(!PetitRules.siteAvailable(dest,o.x,o.y,w,h))return {error:tr('광장, 부두, 해안을 피해 놓으세요.')};
      if(ids.has(o.id)){
        do {o.id='area-'+(++serial)} while(ids.has(o.id));
      }
      ids.add(o.id);moved.push(o);
    }
    // Only extend support into editable dry cells. Never overwrite a body
    // of water, a landmark, an object, or a cell inside the pasted design.
    const added=new Set();
    function support(x,y,h,exact=false){
      if(x<0||y<0||x>=dest.width||y>=dest.height)return;
      if(copying&&x>=r.x&&y>=r.y&&x<r.x+r.w&&y<r.y+r.h)return;
      const i=y*dest.width+x;
      if((exact?h===next.baseLevels[i]:h<=next.baseLevels[i])||destination.has(i)||next.water[i]||
        !PetitRules.canPaint(dest,x,y,'height'))return;
      put(i,null);next.levels[i]=next.baseLevels[i]=h;added.add(i);
    }
    if(assist){
      for(const i of selection.supports){
        const x=i%source.width,y=Math.floor(i/source.width);
        if((x>=r.x+r.w||y>=r.y+r.h)&&source.baseLevels[i])support(x+dx,y+dy,source.baseLevels[i],true);
      }
      for(let h=10;h>=5;h--)for(const i of touched){
        if(next.baseLevels[i]!==h||next.water[i])continue;
        const x=i%dest.width,y=Math.floor(i/dest.width);
        for(let v=y-1;v<=y+1;v++)for(let u=x-1;u<=x+1;u++)support(u,v,h-3);
      }
    }
    // A move vacates the original footprint to low ground. Keep enough
    // support at its edges for neighbouring high ground, without modifying
    // any terrain outside the old and new rectangles.
    if(cutting){
      const w=dest.width;
      for(let level=10;level>=5;level--)for(const i of touched){
        if(destination.has(i)||next.baseLevels[i]>=level-3)continue;
        const x=i%w,y=Math.floor(i/w);
        for(let v=Math.max(0,y-1);v<=Math.min(dest.height-1,y+1);v++){
          for(let u=Math.max(0,x-1);u<=Math.min(w-1,x+1);u++){
            if(next.baseLevels[v*w+u]===level)next.levels[i]=next.baseLevels[i]=level-3;
          }
        }
      }
    }
    const changed=Array.from(touched).filter(i=>different(dest,i,next,i));
    if(!changed.length&&!moved.length&&!removed)return {error:tr('바뀌는 칸이 없습니다.')};
    if(strict||added.size){
      const error=PetitRules.checkStroke(next,strict?changed:added,{objectsOnly:!strict});
      if(error)return {error};
    }
    next.objects=next.objects.concat(moved);
    if(strict){
      for(const o of moved){
        const error=PetitRules.placement(next,o,o.id);
        if(error)return {error};
      }
    }
    const replaced=changed.reduce((n,i)=>n+Number(destination.has(i)),0);
    return {next,changed,removed,target,moved:moved.length,added,replaced};
  }
  globalThis.PetitRegion={suggest,select,plan};
})();

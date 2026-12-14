// Geometry facts and rules checked against Stry233/PetitMaker, 72de374d,
// src/core/game/profile.ts and src/rules. This is a local drawing validator.
// Terrain cells are centered on integer coordinates. Furniture, floors and
// zones start at integer (or permitted half-integer) coordinates.
(() => {
  'use strict';
  const tr = globalThis.PetitI18n?.t || ((key,...args)=>key.replace(/\{(\d+)\}/g,(_,n)=>args[n]));
  const itemOf = o => globalThis.PetitCatalog?.byId(o.catalogId);
  const body = o => ({ x:o.x, y:o.y, ...PetitCatalog.size(o) });
  const within = (d,x,y) => x>=0 && x<d.width && y>=0 && y<d.height;
  const index = (d,x,y) => y*d.width+x;
  // The cosmetic tier of a rounded inside corner carries no structural load.
  const level = (d,i) => Math.max(1, d.patchOnly?.[i] ? d.baseLevels[i] : d.levels[i]);
  const zone = (d,x,y) => {
    if(!within(d,x,y)) return 0;
    const i=index(d,x,y);
    return d.zones ? d.zones[i] : d.levels[i] ? 2 : 0;
  };
  function ground(d,x,y) {
    const z=zone(d,x,y);
    if(z!==4) return z;
    if(d.rimSand) return d.rimSand.includes(index(d,x,y)) ? 1 : 0;
    for(let j=y-1;j<=y+1;j++) for(let i=x-1;i<=x+1;i++) if(zone(d,i,j)===1) return 1;
    return 0;
  }
  function hitsLandmark(d,r) {
    const intersects=l => l && r.x<l.x+l.width && r.x+r.w>l.x && r.y<l.y+l.height && r.y+r.h>l.y;
    return intersects(d.plaza) || d.landmarks?.some(intersects);
  }
  // Return true on the first affected cell. In terrain space an integer
  // 1x1 object touches four cells, and a half-offset 1x1 touches just one.
  function someCell(r,offset,fn) {
    const x0=Math.floor(r.x+offset),y0=Math.floor(r.y+offset);
    const x1=Math.ceil(r.x+r.w+offset),y1=Math.ceil(r.y+r.h+offset);
    for(let y=y0;y<y1;y++) for(let x=x0;x<x1;x++) if(fn(x,y)) return true;
    return false;
  }
  function canPaint(d,x,y,tool) {
    if(!Number.isInteger(x) || !Number.isInteger(y) || zone(d,x,y)!==2) return false;
    if(hitsLandmark(d,{x:x-.5,y:y-.5,w:1,h:1})) return false;
    if(tool==='dry' || tool==='erase' || tool==='down') return true;
    for(let v=Math.max(y-1,0);v<=y;v++) for(let u=Math.max(x-1,0);u<=x;u++) {
      if(zone(d,u,v)!==2) return false;
    }
    return true;
  }

  function flatSurface(d,r,item) {
    let base,wet;
    const uneven=someCell(r,.5,(x,y)=>{
      if(!within(d,x,y)) return false;
      const i=index(d,x,y),h=level(d,i),water=!!d.water[i];
      if(base===undefined) { base=h;wet=water; }
      return base!==h || wet!==water;
    });
    if(uneven) return tr('같은 높이로 이어진 평평한 곳에 배치하세요.');
    if(wet && !item.onWater) return tr('물 위에 놓을 수 없습니다.');
    if(!wet && item.onGround===false) return tr('물 위에 놓는 아이템입니다.');
    return null;
  }

  // A house needs an unobstructed landing along its whole door side.
  function porch(r,turn,n) {
    if(turn===90) return {x:r.x-n,y:r.y,w:n,h:r.h};
    if(turn===180) return {x:r.x,y:r.y-n,w:r.w,h:n};
    if(turn===270) return {x:r.x+r.w,y:r.y,w:n,h:r.h};
    return {x:r.x,y:r.y+r.h,w:r.w,h:n};
  }
  function blockedDoor(d,r,turn) {
    const near=porch(r,turn,1.5),far=porch(r,turn,2.5);
    const base=level(d,index(d,Math.round(r.x),Math.round(r.y)));
    if(someCell(near,0,(x,y)=>!ground(d,x,y))) return true;
    if(someCell(near,.5,(x,y)=>within(d,x,y) && level(d,index(d,x,y))<base)) return true;
    return someCell(far,.5,(x,y)=>{
      if(!within(d,x,y)) return false;
      const i=index(d,x,y);
      return d.water[i] || level(d,i)>base;
    });
  }
  const doorError=()=>tr('집 입구 앞 1.5칸을 같은 높이로 두고 2.5칸 안의 물이나 높은 지형을 치우세요.');
  const house=(item,r)=>item?.category==='building' && r.w*r.h>=4;

  // A crossing rests on a series of transverse strips of terrain. Check
  // every cell in each strip, including the bank beyond the far edge.
  function crossingLevel(d,o,item) {
    const bridge=item.category==='bridge',turn=o.rotation||0;
    const alongX=bridge ? turn%180===0 : turn%180!==0;
    const start=alongX?o.x:o.y, across=alongX?o.y:o.x;
    const span=bridge?o.spanLength:item.height;
    if(!Number.isInteger(start) || !Number.isInteger(span) || (bridge && (span<4 || span>7))) return null;
    const upper=bridge || turn===0 || turn===90 ? 0 : span;
    const left=Math.floor(across+.5),right=Math.ceil(across+item.width+.5);
    function read(s,t) {
      const x=alongX?start+s:t,y=alongX?t:start+s;
      if(!within(d,x,y)) return null;
      const i=index(d,x,y);
      return d.water[i] ? 0 : level(d,i);
    }
    const deck=read(upper,left);
    if(!deck || (!bridge && deck<2)) return null;
    for(let t=left;t<right;t++) for(let s=0;s<=span;s++) {
      const h=read(s,t);
      if(h===null) return null;
      if(bridge) {
        if(s===0 || s===span ? h!==deck : h>=deck) return null;
      } else if(h!==(s===upper?deck:deck-1)) return null;
    }
    return deck-1;
  }
  function snap(d,o) {
    const item=itemOf(o), bridge=item?.category==='bridge',ramp=item?.category==='ramp';
    if(bridge || ramp) {
      // Repositioning uses the catalog's current span, so the new anchor
      // must not carry an older footprint through a second Maker migration.
      // Leave the source object intact for cancel, rejected moves and undo.
      if(o.width!==undefined){
        const {width,height,...current}=o;
        o=current;
      }
      const direct=crossingLevel(d,o,item);
      if(direct!==null) return {...o,elevation:direct};
      const directions=bridge?[0,90]:[0,90,180,270];
      for(const rotation of directions) {
        const axis=(bridge ? rotation===0 : rotation%180!==0)?'x':'y';
        const probe=o[axis];
        // Bridge probes are inside the gap. Ramp probes are on either
        // side of the single step. The other coordinate stays untouched.
        for(let span=bridge?4:item.height;span<=(bridge?7:item.height);span++) {
          const first=bridge ? Math.floor(probe-span)+1 : Math.ceil(probe-1);
          const last=bridge ? Math.ceil(probe)-1 : Math.floor(probe+1);
          for(let p=first;p<=last;p++) {
            const start=bridge || rotation<180 ? p : p-span;
            const trial={...o,[axis]:start,rotation};
            if(bridge) trial.spanLength=span;
            const h=crossingLevel(d,trial,item);
            if(h!==null) return {...trial,elevation:h};
          }
        }
      }
      return {...o};
    }
    const x=Math.round(o.x),y=Math.round(o.y);
    return {...o,elevation:within(d,x,y)?level(d,index(d,x,y))-1:0};
  }

  function placement(d,o,ignoreId=null) {
    const item=itemOf(o);
    if(!item) return tr('목록에 없는 아이템입니다.');
    const r=body(o);
    const step=item.step || (item.halfStep ? .5 : 1);
    if(!Number.isInteger(r.x/step) || !Number.isInteger(r.y/step)) return tr('아이템의 배치 간격에 맞는 위치를 선택하세요.');
    if(!(r.w>0 && r.h>0 && r.x>=0 && r.y>=0 && r.x+r.w<=d.width && r.y+r.h<=d.height))
      return tr('아이템 전체가 지도 안에 들어와야 합니다.');
    if(hitsLandmark(d,r)) return tr('광장이나 부두를 비워 두세요.');
    let sand=false,grass=false;
    const unavailable=someCell(r,0,(x,y)=>{
      const z=ground(d,x,y);
      if(z===1) sand=true;
      if(z===2) grass=true;
      return z===0;
    });
    if(unavailable) return tr('바다나 해안 경계 위에는 배치할 수 없습니다.');
    if(sand && !item.sand) return tr('잔디 위에 배치하세요.');
    if(grass && item.grass===false) return tr('모래사장 위에 배치하세요.');
    if(sand && grass && !item.across) return tr('잔디와 모래에 걸치지 않도록 위치를 옮기세요.');
    const crossing=item.category==='bridge' || item.category==='ramp';
    if(crossing) {
      if(crossingLevel(d,o,item)===null) return item.category==='bridge'?
        tr('높이가 같은 두 둑 사이 3~6칸의 물길이나 낮은 곳을 선택하세요.'):tr('한 층 차이의 절벽과 평평한 아래쪽 공간이 필요합니다.');
    } else {
      const reason=flatSurface(d,r,item);
      if(reason) return reason;
    }
    if(house(item,r) && blockedDoor(d,r,o.rotation)) return doorError();

    let count=0;
    const sameTable=item.tableTop && ignoreId!=null && d.objects?.some(old=>{
      if(old.id!==ignoreId || old.catalogId!==o.catalogId || old.x!==o.x || old.y!==o.y) return false;
      const oldSize=PetitCatalog.size(old);
      return r.w===oldSize.w && r.h===oldSize.h;
    });
    for(const other of d.objects||[]) {
      if(ignoreId!=null && other.id===ignoreId) continue;
      if(other.catalogId===o.catalogId) count++;
      const b=body(other);
      const gap=Math.max(r.x-b.x-b.w,b.x-r.x-r.w,r.y-b.y-b.h,b.y-r.y-r.h);
      if(gap>=0 && (!item.exclusionRadius || gap>=item.exclusionRadius)) continue;
      const otherItem=itemOf(other);
      if(item.exclusionRadius && otherItem?.exclusionRadius && gap<Math.max(item.exclusionRadius,otherItem.exclusionRadius))
        return tr('나무와 건물 사이에 한 칸 이상 비워 주세요.');
      if(gap>=0) continue;
      if(item.floor && otherItem?.floor) continue; // repainting replaces the old tile on its layer
      if(item.floor || otherItem?.floor) {
        const floor=item.floor?item:otherItem,solid=item.floor?otherItem:item;
        if(solid?.onFloor || (solid?.canPlant && floor.plantable)) continue;
        if(solid?.category==='bridge' || solid?.category==='ramp') {
          if(!item.floor || (o.elevation??0)<other.elevation) continue;
        }
        return tr('이 아이템과 바닥재를 함께 놓을 수 없습니다.');
      }
      if(!!item.rug!==!!otherItem?.rug) continue;
      if(item.onTable && otherItem?.tableTop && r.x>=b.x && r.y>=b.y && r.x+r.w<=b.x+b.w && r.y+r.h<=b.y+b.h) continue;
      // A table may turn in place under its decorations, but a newly
      // placed table must not scoop up items standing on the ground.
      if(sameTable && otherItem?.onTable && b.x>=r.x && b.y>=r.y && b.x+b.w<=r.x+r.w && b.y+b.h<=r.y+r.h) continue;
      return tr('이미 다른 아이템이 있는 자리입니다.');
    }
    if(item.maxCount>0 && count>=item.maxCount) return tr('이 아이템은 최대 {0}개까지 놓을 수 있습니다.',item.maxCount);
    return null;
  }

  // Inspect a contiguous strip of water once per axis. The strip only needs
  // caps where there is a drop. The row below that drop includes both caps.
  function waterStrip(d,i,vertical,seen) {
    const mask=vertical?2:1;
    if(seen[i]&mask) return null;
    const n=d.width,along=vertical?n:1,side=vertical?1:n;
    const a=vertical?Math.floor(i/n):i%n,b=vertical?i%n:Math.floor(i/n);
    if(!b || b===(vertical?n:d.height)-1) return tr('지도 바깥쪽 가장자리에는 물길을 낼 수 없습니다.');
    const h=level(d,i),end=(vertical?d.height:n)-1;
    const wet=j=>d.water[j] && level(d,j)===h;
    let lo=a,hi=a;
    while(lo>0 && wet(i+(lo-a-1)*along)) lo--;
    while(hi<end && wet(i+(hi-a+1)*along)) hi++;
    const start=i+(lo-a)*along,finish=i+(hi-a)*along;
    let before=false,after=false;
    for(let j=start;j<=finish;j+=along) {
      seen[j]|=mask;
      if(level(d,j-side)<h) before=true;
      if(level(d,j+side)<h) after=true;
    }
    if(!before && !after) return null;
    const cap=j=>!d.water[j] && level(d,j)===h;
    if(!lo || hi===end || !cap(start-along) || !cap(finish+along))
      return tr('폭포 양옆에 물과 높이가 같은 산을 남겨 주세요.');
    for(let j=start;j<=finish+along;j+=along) {
      if((before && level(d,j-side)!==level(d,start-along-side)) ||
         (after && level(d,j+side)!==level(d,start-along+side)))
        return tr('폭포 앞줄은 양옆의 산 앞까지 같은 높이로 맞춰 주세요.');
    }
    return null;
  }

  function unsupported(d,x,y,target) {
    if(x===0 || y===0 || x===d.width-1 || y===d.height-1) return true;
    for(let v=y-1;v<=y+1;v++) for(let u=x-1;u<=x+1;u++) {
      if(level(d,index(d,u,v))<target-3) return true;
    }
    return false;
  }

  function checkStroke(d,indices,{objectsOnly=false}={}) {
    if(!indices.length && !indices.size) return null;
    const size=d.width*d.height, changed=new Uint8Array(size);
    for(const i of indices) {
      if(!Number.isInteger(i) || i<0 || i>=size) return tr('지도 범위 안에서 편집하세요.');
      const x=i%d.width,y=Math.floor(i/d.width);
      if(!canPaint(d,x,y,'erase')) return tr('잔디 위에서 광장과 부두를 피해 편집하세요.');
      changed[i]=1;
    }
    const touched=r=>someCell(r,.5,(x,y)=>within(d,x,y) && changed[index(d,x,y)]);
    for(const o of d.objects||[]) {
      const item=itemOf(o),r=body(o);
      if(touched(r)) {
        if(!item?.floor) return tr('아이템 아래의 지형입니다. 아이템을 먼저 옮기세요.');
        if(flatSurface(d,r,item)) return tr('바닥재 아래는 높이를 맞춰 주세요. 강을 내려면 먼저 바닥재를 지우세요.');
      }
      if(house(item,r) && touched(porch(r,o.rotation,2.5)) && blockedDoor(d,r,o.rotation))
        return doorError();
    }
    if(objectsOnly)return null;
    // A single edit can remove support from any of the eight neighbours,
    // or remove a cap at the far end of a waterfall. Do not reject separate
    // pre-existing features elsewhere in an imported drawing.
    const seen=new Uint8Array(size);
    for(const i of indices) {
      const x=i%d.width,y=Math.floor(i/d.width);
      for(let v=Math.max(0,y-1);v<=Math.min(d.height-1,y+1);v++) {
        for(let u=Math.max(0,x-1);u<=Math.min(d.width-1,x+1);u++) {
          const j=index(d,u,v);
          if(seen[j]&4) continue;
          seen[j]|=4;
          if(d.water[j]) {
            const error=waterStrip(d,j,false,seen) || waterStrip(d,j,true,seen);
            if(error) return error;
          } else {
            const h=level(d,j);
            if(h>=5 && unsupported(d,u,v,h))
              return tr('{0}층 산을 받치려면 주변 3×3칸이 모두 {1}층 이상이어야 합니다.',h,h-3);
          }
        }
      }
    }
    return null;
  }

  // Fixed landmarks and sea are protected even in free-layout mode.
  function siteAvailable(d,x,y,w,h){
    const r={x,y,w,h};
    return x>=0&&y>=0&&x+w<=d.width&&y+h<=d.height&&!hitsLandmark(d,r)&&
      !someCell(r,0,(u,v)=>!ground(d,u,v));
  }
  globalThis.PetitRules={canPaint,checkStroke,placement,snap,siteAvailable};
})();

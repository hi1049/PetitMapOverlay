// Terrain-only working documents. No game, network, storage or DOM bindings.
(() => {
  'use strict';
  const tr = globalThis.PetitI18n?.t || (key=>key);
  const format = 'petit-overlay-terrain';
  // A dense 256 × 256 drawing with several object layers can exceed 32 MiB.
  const maxBytes = 128 * 1024 * 1024;
  const fields = ['levels', 'baseLevels', 'water', 'patchOnly', 'corners'];
  const tools = new Set(['height','water','erase','dry','up','down','round','bevel','square']);
  const integer = (n, min, max) => Number.isInteger(n) && min <= n && n <= max;

  function blank(width, height) {
    if (!integer(width, 1, 256) || !integer(height, 1, 256))
      throw new Error(tr('가로와 세로는 각각 1~256칸의 정수로 입력하세요.'));
    const n = width * height;
    return {
      width, height, originX: 0, originY: 0, plaza: null, highest: 1,
      levels: new Uint8Array(n).fill(1), baseLevels: new Uint8Array(n).fill(1),
      water: Array(n).fill(false), patchOnly: Array(n).fill(false), corners: new Uint16Array(n)
    };
  }

  // The plaza uses the object grid. A terrain cell is centered on (x, y),
  // so also protect any cell partially covered by the plaza's half-cell rim.
  function overlaps(p, x, y) {
    return p && x + .5 > p.x && y + .5 > p.y &&
      x - .5 < p.x + p.width && y - .5 < p.y + p.height;
  }

  function newMap(width = 169, height = 140) {
    const doc = blank(width, height);
    if (width === 169 && height === 140) {
      doc.originX = -15;
      doc.originY = -23;
      doc.plaza = { x: 79, y: 64, width: 20, height: 27 };
      doc.highest = 2;
      for (let i = 0; i < doc.levels.length; i++) {
        if (overlaps(doc.plaza, i % width, Math.floor(i / width))) doc.levels[i] = doc.baseLevels[i] = 2;
      }
    }
    return doc;
  }

  function validCorners(code) {
    if (!integer(code, 0, 0x6666)) return false;
    for (let shift = 0; shift < 16; shift += 4) if (((code >>> shift) & 15) > 6) return false;
    return true;
  }

  function check(doc) {
    const { width, height, originX, originY, plaza } = doc;
    if (!integer(width, 1, 256) || !integer(height, 1, 256) ||
        !integer(originX, -256, 256) || !integer(originY, -256, 256))
      throw new Error(tr('지도 크기나 기준 좌표가 올바르지 않습니다.'));
    if (plaza !== null && (!plaza || !integer(plaza.width, 1, width) || !integer(plaza.height, 1, height) ||
        !Number.isFinite(plaza.x) || !Number.isFinite(plaza.y) ||
        (plaza.rotation!==undefined && ![0,90,180,270].includes(plaza.rotation)) ||
        !integer(plaza.x * 2, 0, (width - plaza.width) * 2) ||
        !integer(plaza.y * 2, 0, (height - plaza.height) * 2)))
      throw new Error(tr('광장의 크기나 위치가 올바르지 않습니다.'));
    for (const key of fields) {
      const a = doc[key];
      if (!(Array.isArray(a) || ArrayBuffer.isView(a)) || a.length !== width * height)
        throw new Error(tr('저장된 지형 칸 수와 지도 크기가 다릅니다.'));
    }
    const { levels, baseLevels, water, patchOnly, corners } = doc;
    let highest = 1;
    for (let i = 0; i < levels.length; i++) {
      const level = levels[i], base = baseLevels[i], cuts = corners[i];
      if (!integer(level, 0, 10) || !integer(base, 0, 10) ||
          typeof water[i] !== 'boolean' || typeof patchOnly[i] !== 'boolean' ||
          (patchOnly[i] ? base < 1 || base > level : base !== level) ||
          (level === 0 && (water[i] || cuts || patchOnly[i])) || !validCorners(cuts))
        throw new Error(tr('지형 높이, 물 또는 모서리 값이 올바르지 않습니다.'));
      highest = Math.max(highest, level);
    }
    return highest;
  }

  function open(text, {allowMaker=false}={}) {
    if (typeof text !== 'string' || !text.length || text.length > maxBytes ||
        (text.length > maxBytes / 3 && new TextEncoder().encode(text).length > maxBytes))
      throw new Error(tr('비어 있거나 너무 큰 도면입니다.'));
    let data;
    try { data = JSON.parse(text.replace(/^\uFEFF/, '')); }
    catch { throw new Error(tr('도면 JSON을 읽을 수 없습니다.')); }
    // Inspect the actual top-level property, regardless of its position.
    // Share one parsed document with the selected reader for large files.
    if (allowMaker && data?.format !== format) {
      const limit = PetitMaps.maxBytes;
      if (text.length > limit || (text.length > limit / 3 && new TextEncoder().encode(text).length > limit))
        throw Error(tr('32 MB 이하의 JSON 파일을 선택하세요.'));
    }
    return fromData(data,{allowMaker});
  }

  // The file picker also uses this validator after enforcing byte limits and
  // parsing JSON in a worker. Keep the schema checks identical on both paths.
  function fromData(data,{allowMaker=false}={}) {
    if (allowMaker && data?.format !== format) return PetitMaps.fromSave(data);
    if (data?.format !== format || ![1,2].includes(data.version))
      throw new Error(tr('지원하지 않는 쁘띠 맵 오버레이 파일입니다.'));
    // Check all values before narrowing them to typed arrays.
    const highest = check(data);
    const { width, height, originX, originY, levels, baseLevels, water, corners, patchOnly } = data;
    const p=data.plaza,plaza=p && {x:p.x,y:p.y,width:p.width,height:p.height,
      ...(p.rotation!==undefined?{rotation:p.rotation}:{})};
    const extras={};
    if(data.version===2){
      if(data.templateId!==undefined){
        if(!['hexia','tafa'].includes(data.templateId)||width!==169||height!==140)throw Error(tr('기본 지도 크기를 확인하세요.'));
        const base=PetitMaps.planet(data.templateId);
        Object.assign(extras,{templateId:data.templateId,landmarks:base.landmarks,zones:base.zones});
        if(originX!==base.originX||originY!==base.originY||!plaza||(plaza.rotation??0)!==(base.plaza.rotation??0)||
          Object.keys(base.plaza).some(k=>plaza[k]!==base.plaza[k]))throw Error(tr('행성 기준 좌표가 일치하지 않습니다.'));
      }else{
        if(data.zones!==undefined){
          if(!Array.isArray(data.zones)||data.zones.length!==width*height||data.zones.some(n=>![0,1,2,4].includes(n)))
            throw Error(tr('해안 지형 정보가 올바르지 않습니다.'));
          extras.zones=Uint8Array.from(data.zones);
        }
        if(data.landmarks)extras.landmarks=PetitMaps.landmarks(data.landmarks,plaza);
      }
      extras.objects=PetitCatalog.normalize(data.objects,undefined,width,height);
    }
    return {
      ...extras,width, height, originX, originY, highest,
      plaza,
      levels: Uint8Array.from(levels), baseLevels: Uint8Array.from(baseLevels),
      water, patchOnly, corners: Uint16Array.from(corners)
    };
  }

  function create(doc) {
    doc.highest = check(doc);
    const { levels, baseLevels, water, patchOnly, corners, width, height } = doc;
    const counts = new Uint32Array(11);
    for (const h of levels) counts[h]++;
    let stroke = null, bytes = 0, prior, guard=false, message='';
    const visited=new Set();
    const history = [], future = [];
    // A stroke stores one (index, before, after) triple per changed cell.
    // Packing is for history only; saved files use readable value arrays.
    const read = i => levels[i] | baseLevels[i] << 4 | water[i] << 8 | patchOnly[i] << 9 | corners[i] << 10;
    function write(i, value) {
      counts[levels[i]]--;
      levels[i] = value & 15;
      baseLevels[i] = value >>> 4 & 15;
      water[i] = !!(value & 256);
      patchOnly[i] = !!(value & 512);
      corners[i] = value >>> 10;
      counts[levels[i]]++;
      doc.highest = Math.max(doc.highest, levels[i]);
      while (doc.highest > 1 && !counts[doc.highest]) doc.highest--;
    }
    function finish() {
      if(!stroke)return false;
      const changes=[],touched=[];
      for(const [i,old] of stroke){
        const current=read(i);
        if(old!==current){changes.push(i,old,current);touched.push(i)}
      }
      stroke=null;
      if(!changes.length&&doc.objects===prior)return false;
      if(guard&&touched.length){
        message=PetitRules.checkStroke(doc,touched)||'';
        if(message){
          for(let n=0;n<changes.length;n+=3)write(changes[n],changes[n+1]);
          if(prior)doc.objects=prior;
          return false;
        }
      }
      if(touched.length&&doc.objects?.length){
        const changed=new Set(touched);
        let moved=false;
        const next=doc.objects.map(o=>{
          if(!PetitCatalog.byId(o.catalogId)?.floor)return o;
          const i=Math.floor(o.y+.5)*width+Math.floor(o.x+.5);
          if(![i,i+1,i+width,i+width+1].some(n=>changed.has(n)))return o;
          const elevation=Math.max(0,baseLevels[i]-1);
          if(elevation===o.elevation)return o;
          moved=true;return {...o,elevation};
        });
        if(moved)doc.objects=next;
      }
      future.length=0;
      const cells=Uint32Array.from(changes);
      const weight=cells.byteLength+(prior===doc.objects?0:16*((prior?.length||0)+(doc.objects?.length||0)));
      history.push({cells,prior,next:doc.objects,weight});bytes+=weight;
      while(history.length>1&&(history.length>128||bytes>12*1024*1024))bytes-=history.shift().weight;
      return true;
    }
    function start(checkRules=false) {
      finish();stroke=new Map();prior=doc.objects;guard=checkRules;message='';visited.clear();
    }
    // Each stroke owns an immutable list of placed objects. Replacement,
    // deletion and a whole floor brush are undone in the same timeline.
    function replaceObjects(objects){
      const single=!stroke;
      if(single)start();
      doc.objects=objects;
      if(single)return finish();
      return true;
    }

    // Reset the whole document as one undoable stroke, independent of the
    // current brush, selection and visibility of the two object layers.
    function resetMap() {
      start();
      const flat = 1 | (1 << 4); // visible and solid level 1, no water or cuts
      for (let i = 0; i < levels.length; i++) {
        const old = read(i);
        if (!levels[i] || old === flat) continue;
        // The erase rule protects sand, the coastline and landmark support,
        // including partially covered cells on the furniture grid.
        if (!PetitRules.canPaint(doc, i % width, Math.floor(i / width), 'erase')) continue;
        stroke.set(i, old);
        write(i, flat);
      }
      if (doc.objects?.length) replaceObjects([]);
      return finish();
    }

    // Commit the already validated preview as a single undoable edit.
    function applyRegion(plan){
      if(!plan?.next||plan.error||stroke)return false;
      const {next,changed}=plan;
      start();
      for(const i of changed){
        stroke.set(i,read(i));
        write(i,next.levels[i] | next.baseLevels[i]<<4 | next.water[i]<<8 |
          next.patchOnly[i]<<9 | next.corners[i]<<10);
      }
      if(doc.objects||next.objects.length)replaceObjects(next.objects);
      return finish();
    }

    function paint(x, y, tool, level, radius = 0, clip = null, quarter = 0) {
      if (!integer(x, 0, width - 1) || !integer(y, 0, height - 1) ||
          !tools.has(tool) || !integer(radius, 0, 3) || (tool === 'height' && !integer(level, 1, 10)))
        return false;
      const single = !stroke;
      if (single) start();
      let changed = false;
      const left = Math.max(0, x - radius, clip ? clip.x : 0);
      const top = Math.max(0, y - radius, clip ? clip.y : 0);
      const right = Math.min(width, x + radius + 1, clip ? clip.x + clip.w : width);
      const bottom = Math.min(height, y + radius + 1, clip ? clip.y + clip.h : height);
      for (let row = top; row < bottom; row++) {
        for (let col = left; col < right; col++) {
          const i = row * width + col;
          if (!levels[i] || overlaps(doc.plaza, col, row)) continue;
          if((guard||doc.templateId)&&!PetitRules.canPaint(doc,col,row,tool))continue;
          if(visited.has(i)&&['up','down'].includes(tool))continue;
          const old=read(i);
          let value;
          if(tool==='water')value=old|256;
          else if(tool==='dry')value=old&~256;
          else if(tool==='round'||tool==='bevel'||tool==='square'){
            if(!(levels[i]>1||water[i]))continue;
            const q=quarter&3,shift=10+q*4;
            const cut=tool==='round'?1:tool==='bevel'?5-q:0;
            value=(old&~(15<<shift)) | (cut<<shift);
          }else{
            let h=tool==='height'?level:tool==='erase'?1:
              Math.max(1,Math.min(10,baseLevels[i]+(tool==='up'?1:-1)));
            if(tool==='up'||tool==='down')visited.add(i);
            value=h|h<<4;
          }
          if (old === value) continue;
          if (!stroke.has(i)) stroke.set(i, old);
          write(i, value);
          changed = true;
        }
      }
      if (single) finish();
      return changed;
    }

    function replay(back) {
      finish();
      const item = (back ? history : future).pop();
      if (!item) return false;
      const {cells,prior,next,weight}=item;
      for(let n=0;n<cells.length;n+=3)write(cells[n],cells[n+(back?1:2)]);
      if(prior||next)doc.objects=(back?prior:next)||[];
      (back ? future : history).push(item);
      bytes+=back?-weight:weight;
      return true;
    }

    function save() {
      const { originX, originY, plaza } = doc;
      return JSON.stringify({
        format,version:doc.objects||doc.zones?2:1,width,height,originX,originY,plaza,
        templateId:doc.templateId,objects:doc.objects,
        zones:!doc.templateId&&doc.zones?Array.from(doc.zones):undefined,
        landmarks:!doc.templateId?doc.landmarks:undefined,
        levels: Array.from(levels), baseLevels: Array.from(baseLevels),
        corners: Array.from(corners), water: Array.from(water), patchOnly: Array.from(patchOnly)
      });
    }

    return {
      start, paint, finish, save, replaceObjects, resetMap, applyRegion, get message(){return message},
      undo: () => replay(true), redo: () => replay(false),
      get canUndo() { return history.length > 0 || !!stroke?.size; },
      get canRedo() { return future.length > 0 && !stroke?.size; }
    };
  }

  globalThis.TerrainTools = { newMap, blank, create, open, fromData, format, maxBytes };
})();

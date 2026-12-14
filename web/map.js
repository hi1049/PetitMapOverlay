// PetitMaker v3 maps and v1–3 planets, shared by the preview and overlay.
// Format reference: github.com/Stry233/PetitMaker/tree/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/io/save
(() => {
  'use strict';
  const tr = globalThis.PetitI18n?.t || ((key,...args)=>key.replace(/\{(\d+)\}/g,(_,n)=>args[n]));

  if(typeof require==='function'&&typeof document==='undefined'){
    require('./planets.js');require('./catalog.js');require('./rules.js');
  }
  const maxBytes = 32 * 1024 * 1024;
  const terrainToken = /^t([012]):([0-9])(?::([SF1234TE]{4})?)?(?::(P)(?::B([0-9]))?)?$/;

  // Each array has width * height entries, indexed by y * width + x.
  // originX/Y and plaza are object-grid coordinates. On the terrain grid,
  // cell (x,y) is centered at the object-grid intersection (x,y).
  // levels are displayed 1..10, with 0 for known sea. baseLevels are solid
  // heights, which may differ from visible heights on patchOnly corners.
  // corners stores one nibble per quadrant, low to high TL, TR, BL, BR.
  // 0 square, 1 rounded, 2..5 NW/NE/SW/SE triangle, 6 empty.
  function empty(width, height, originX = 0, originY = 0, plaza = null) {
    const n = width * height;
    return {
      width, height, originX, originY, plaza, highest: 1,
      levels: new Uint8Array(n).fill(1),
      baseLevels: new Uint8Array(n).fill(1),
      water: Array(n).fill(false),
      corners: new Uint16Array(n),
      patchOnly: Array(n).fill(false)
    };
  }

  function integer(value, min, max) {
    if (!Number.isInteger(value) || value < min || value > max) {
      throw new Error(tr('행성 크기 또는 구역 좌표가 올바르지 않습니다.'));
    }
    return value;
  }

  function readPlaza(template, width, height) {
    const landmarks = Array.isArray(template.landmarks) ? template.landmarks : [];
    const plaza = landmarks.find(item => item?.id === '__plaza__') ?? template.plaza;
    if (plaza == null) return null;
    const { x, y } = plaza;
    const w = integer(plaza.width, 1, width);
    const h = integer(plaza.height, 1, height);
    for (const pos of [x, y]) {
      if (typeof pos !== 'number' || !Number.isInteger(pos * 2) || pos < 0) {
        throw new Error(tr('광장 좌표가 올바르지 않습니다.'));
      }
    }
    if (x + w > width || y + h > height) throw new Error(tr('광장이 지도 범위를 벗어났습니다.'));
    // A landmark's stored width and height already describe its rotated
    // footprint. Only the artwork needs to turn inside that rectangle.
    const {rotation}=plaza;
    if(rotation!==undefined && ![0,90,180,270].includes(rotation))throw Error(tr('광장 좌표가 올바르지 않습니다.'));
    return { x, y, width: w, height: h, ...(rotation!==undefined?{rotation}:{}) };
  }

  function customMap(template) {
    const width = integer(template.width, 1, 256);
    const height = integer(template.height, 1, 256);
    const grid = template.chunkGrid;
    let ox = 0, oy = 0;
    if (grid != null) {
      ox = integer(grid.origin?.x, -256, 256);
      oy = integer(grid.origin?.y, -256, 256);
      integer(grid.columns, 1, 16);
      integer(grid.rows, 1, 16);
    }
    const map = empty(width, height, ox, oy, readPlaza(template, width, height));
    if (template.zones !== undefined) {
      map.zones=new Uint8Array(width*height);
      runs(template.zones, width * height, (zone, from, to) => {
        map.zones.fill(Number(zone),from,to);
        if (zone === '1' || zone === '2') return;
        if (zone !== '0' && zone !== '4') throw new Error(tr('알 수 없는 행성 바탕 데이터입니다.'));
        map.levels.fill(0, from, to);
        map.baseLevels.fill(0, from, to);
      });
    }
    return map;
  }

  // Check counts before expansion and avoid creating an array of all tokens.
  function runs(text, area, apply) {
    if (typeof text !== 'string' || !text.length || text.length > area * 32) {
      throw new Error(tr('지형 정보가 없거나 길이가 잘못되었습니다.'));
    }
    let pos = 0, index = 0;
    while (pos < text.length) {
      let end = text.indexOf(',', pos);
      if (end === -1) end = text.length;
      if (end === pos || end - pos > 32 || end === text.length - 1) {
        throw new Error(tr('지형 데이터에 빈 칸이나 잘못된 값이 있습니다.'));
      }
      const part = text.slice(pos, end);
      const star = part.indexOf('*');
      const prefix = star < 0 ? '1' : part.slice(0, star);
      const count = Number(prefix);
      if (!/^[0-9]+$/.test(prefix) || !Number.isSafeInteger(count) || count < 1 || count > area - index) {
        throw new Error(tr('지형의 반복 횟수가 올바르지 않습니다.'));
      }
      apply(part.slice(star + 1), index, index + count);
      index += count;
      pos = end + 1;
    }
    if (index !== area) throw new Error(tr('행성 크기와 지형 칸 수가 맞지 않습니다.'));
  }

  // Older planet templates store two independent RLE planes. Heights are
  // zero-based, including the height under water. Only grass is buildable.
  function readLegacyPlanet(map, template) {
    for (const key of ['terrain','water']) {
      if (template[key] === undefined) continue;
      const water = key === 'water';
      runs(template[key], map.levels.length, (token, from, to) => {
        const value = Number(token);
        if (!/^[0-9]{1,3}$/.test(token) || value > (water ? 1 : 9))
          throw Error(tr('지형 높이, 물 또는 모서리 값이 올바르지 않습니다.'));
        if (!value) return;
        for (let i = from; i < to; i++) {
          if (map.zones && map.zones[i] !== 2) continue;
          if (water) map.water[i] = true;
          else {
            map.levels[i] = map.baseLevels[i] = value + 1;
            map.highest = Math.max(map.highest, value + 1);
          }
        }
      });
    }
    return map;
  }

  function parse(text) {
    if (typeof text !== 'string' || !text.length || text.length > maxBytes ||
        (text.length > maxBytes / 3 && new TextEncoder().encode(text).length > maxBytes)) {
      throw new Error(tr('비어 있거나 32MB를 넘는 파일입니다. 편집 기록을 제외하고 다시 내보내세요.'));
    }
    let save;
    try {
      save = JSON.parse(text.replace(/^\uFEFF/, ''));
    } catch {
      throw new Error(tr('JSON을 읽을 수 없습니다. 쁘띠 메이커의 원본 지도 파일을 선택하세요.'));
    }
    return fromSave(save);
  }

  function fromSave(save) {
    const planet = save?.format === 'petitmaker.planet';
    if (save?.version !== 3 && !(planet && [1, 2].includes(save.version))) {
      throw new Error(tr('쁘띠 메이커에서 지도를 열고 Save and share → Keep working으로 v3 JSON을 내보내세요.'));
    }
    const id = planet ? save.template?.id : save.templateId;
    const builtIn = id === 'hexia' || id === 'tafa';
    if (!builtIn && (typeof id !== 'string' || !id || save.template?.id !== id)) {
      throw new Error(tr('행성 정보가 없습니다. 설계도 대신 전체 지도 JSON을 선택하세요.'));
    }
    // A v3 map supplies the COMPLETE edited elevation plane, including
    // intentional removals. Only fixed features and the zone matrix come
    // from the planet id. A new original starts from the template plane.
    const definition=builtIn?PetitPlanets[id]:save.template;
    const map=customMap(definition);
    if(builtIn)map.templateId=id;
    map.landmarks=landmarks(definition.landmarks, map.plaza);
    map.objects=PetitCatalog.normalize(save.objects??[],save.footprints,map.width,map.height,{maker:true});
    const cells = planet ? save.template.cells : save.cells;
    if (planet && cells === undefined && (!builtIn || save.template.terrain !== undefined || save.template.water !== undefined))
      return readLegacyPlanet(map, save.template);
    runs(planet && builtIn && cells === undefined ? definition.cells : cells, map.width * map.height, (token, from, to) => {
      if (token === '_') return;
      const match = terrainToken.exec(token);
      if (!match) throw new Error(tr('지원되지 않는 지형 값입니다. 최신 쁘띠 메이커에서 다시 내보내세요.'));
      const [, type, elevation, cuts = '', patch, base] = match;
      const level = Number(elevation) + 1;
      let support = level;
      if (patch) support = base === undefined ? Math.max(1, level - 1) : Number(base) + 1;
      let code = 0;
      for (let i = 0; i < cuts.length; i++) {
        const trim = cuts[i] === 'T' ? 2 : 'SF1234E'.indexOf(cuts[i]);
        code |= trim << (i * 4);
      }
      map.levels.fill(level, from, to);
      map.baseLevels.fill(support, from, to);
      map.water.fill(type === '2', from, to);
      map.patchOnly.fill(Boolean(patch), from, to);
      map.corners.fill(code, from, to);
      map.highest = Math.max(map.highest, level);
    });
    return map;
  }

  function landmarks(raw,plaza){
    const output=plaza?[{id:'__plaza__',...plaza}]:[];
    const station=Array.isArray(raw)&&raw.find(o=>o?.id==='facility-station');
    if(station){
      const {x,y,width,height,rotation}=station;
      if(![x,y,width,height].every(n=>Number.isFinite(n)&&Number.isInteger(n*2)&&Math.abs(n)<=512)||width<=0||height<=0||
         (rotation!==undefined&&![0,90,180,270].includes(rotation)))
        throw Error(tr('정거장 좌표를 확인하세요.'));
      output.push({id:'facility-station',x,y,width,height,...(rotation!==undefined?{rotation}:{})});
    }
    return output;
  }
  function planet(id='hexia',flat=false){
    if(id!=='hexia'&&id!=='tafa')throw Error(tr('알 수 없는 행성입니다.'));
    const map=parse(JSON.stringify({version:3,templateId:id,cells:PetitPlanets[id].cells,objects:[]}));
    if(flat){
      map.highest=1;
      for(let i=0;i<map.levels.length;i++){
        const x=i%map.width,y=Math.floor(i/map.width);
        if(!map.landmarks.some(l=>x+.5>l.x&&x-.5<l.x+l.width&&y+.5>l.y&&y-.5<l.y+l.height)){
          map.levels[i]=map.baseLevels[i]=map.levels[i]?1:0;
          map.patchOnly[i]=map.water[i]=false;map.corners[i]=0;
        }
        map.highest=Math.max(map.highest,map.levels[i]);
      }
    }
    return map;
  }
  // A Maker file has a single size entry per catalog id. Preserve a uniform
  // legacy size for Maker's own migration. For mixed sizes, keep the door or
  // landing in place and validate all converted objects against one another.
  function makerObjects(map) {
    const list = map.objects || [], sizes = new Map(), mixed = new Set();
    function conflict(o) {
      const item = PetitCatalog.byId(o.catalogId);
      const name = item ? globalThis.PetitI18n?.itemName(item) || item.name : o.catalogId;
      throw Error(tr('{0} (X {1}, Y {2})의 크기를 변환할 수 없습니다. 도면 저장으로 보관한 뒤 해당 아이템을 다시 배치하세요.', name, o.x, o.y));
    }
    for (const o of list) {
      const id = o.catalogId, item = PetitCatalog.byId(id);
      const w = o.width ?? item?.width ?? 1, h = o.height ?? item?.height ?? 1;
      const stored = sizes.get(id);
      if (!stored) sizes.set(id,[w,h]);
      else if (w !== stored[0] || h !== stored[1]) mixed.add(id);
    }
    const footprints = Object.create(null);
    for (const [id, size] of sizes) {
      const item = PetitCatalog.byId(id);
      if (mixed.has(id)) {
        if (!item) conflict(list.find(o=>o.catalogId===id));
        footprints[id] = [item.width,item.height];
      } else if (size[0] !== 1 || size[1] !== 1 || item && (item.width !== 1 || item.height !== 1)) {
        footprints[id] = size;
      }
    }
    const changed = [];
    const prepared = mixed.size ? list.map(o=>{
      if (!mixed.has(o.catalogId) || o.width === undefined) return o;
      const next = PetitCatalog.atCurrentSize(o,map.width,map.height);
      if (!next) conflict(o);
      changed.push({before:o,after:next});
      return next;
    }) : list;
    if (changed.length) {
      const target = {...map,objects:prepared};
      for (const {before,after} of changed) {
        if (PetitRules.placement(target,after,after.id)) conflict(before);
      }
    }
    const objects = prepared.map(({width,height,...o})=>o);
    return {objects,footprints,converted:changed.length>0};
  }

  // Keep editable heights, cuts, water and object positions in the v3 map
  // dialect. No private history, annotations, game data or foreground capture.
  function prepareExport(map){
    if(!['hexia','tafa'].includes(map.templateId))throw Error(tr('기본 행성에서만 메이커용 지도를 저장할 수 있습니다.'));
    const tokens=[];
    let last='',count=0;
    function flush(){if(count)tokens.push((count>1?count+'*':'')+last)}
    for(let i=0;i<map.levels.length;i++){
      const h=map.levels[i],wet=map.water[i],mask=map.corners[i];
      let t='_';
      if(h>1||wet||mask||map.patchOnly[i]){
        t=(wet?'t2:':'t1:')+Math.max(0,h-1);
        if(mask)t+=':'+Array.from({length:4},(_,n)=>'SF1234E'[(mask>>n*4)&15]).join('');
        if(map.patchOnly[i])t+=(mask?':P:B':'::P:B')+(map.baseLevels[i]-1);
      }
      if(last===t)count++;else{flush();last=t;count=1}
    }
    flush();
    const {objects,footprints,converted}=makerObjects(map);
    const json=JSON.stringify({version:3,templateId:map.templateId,cells:tokens.join(','),objects,footprints,metadata:{savedAt:new Date().toISOString()}});
    return {json,converted};
  }
  function exportMap(map){return prepareExport(map).json}

  function demo() {
    const w = 32, h = 24, map = empty(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const distance = ((x - 15.5) / 13) ** 2 + ((y - 11.5) / 10) ** 2;
        const ridge = ((x - 11.5) / 7) ** 2 + ((y - 9) / 5.5) ** 2;
        const height = distance > 1 ? 1 : ridge < .39 ? 4 : ridge < 1 ? 3 : 2;
        map.levels[i] = map.baseLevels[i] = height;
        map.highest = Math.max(map.highest, height);
        map.water[i] = ((x - 21) / 4.2) ** 2 + ((y - 13) / 3.8) ** 2 < 1 ||
          (y >= 13 && y < 21 && Math.abs(x - 20 - 1.7 * Math.cos(y * .65)) < 1.25);
      }
    }
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        for (let q = 0; q < 4; q++) {
          const a = i + (q % 2 === 0 ? -1 : 1);
          const b = i + (q < 2 ? -w : w);
          const trim = map.water[i]
            ? !map.water[a] && !map.water[b]
            : map.levels[a] < map.levels[i] && map.levels[b] < map.levels[i];
          if (trim) map.corners[i] |= 1 << (4 * q);
        }
      }
    }
    return map;
  }

  globalThis.PetitMaps = { parse, fromSave, maxBytes, demo, planet, landmarks, prepareExport, exportMap };
})();

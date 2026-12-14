/* PetitMaker terrain renderer. All coordinates in a rect are terrain cells
   (source pixels for a picture). The caller owns the destination canvas. */
(() => {
  'use strict';
  const land=[null,'#b1e291','#a3d070','#93c956','#79c440','#5cb837','#4ca42a','#3e941d','#298c19','#1b7511','#0e640d'];
  const zones=['#97e1ff','#ffe793','#b1e291',null,'#f7c68c'];
  // The fixed coast is on the object grid. A terrain brush is instead
  // centred on a crossing of that grid, half a tile up and left.
  function ground(ctx,doc,{x,y,w,h},unit){
    ctx.fillStyle=doc.zones?zones[0]:zones[2];ctx.fillRect(0,0,w*unit,h*unit);
    if(!doc.zones)return;
    const end=Math.min(doc.width,x+w);
    for(let j=Math.max(0,y-1);j<Math.min(doc.height,y+h);j++){
      const offset=j*doc.width;
      for(let i=Math.max(0,x-1);i<end;){
        const type=doc.zones[offset+i];let next=i+1;
        while(next<end&&doc.zones[offset+next]===type)next++;
        if(type){
          ctx.fillStyle=zones[type];
          ctx.fillRect((i+.5-x)*unit,(j+.5-y)*unit,(next-i)*unit,unit);
        }
        i=next;
      }
    }
  }
  const atlas = new WeakMap();
  const buffers = new WeakMap();
  const circle = 2 * Math.PI;
  function surface(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  // Trim codes, in nibble order, give the part of each quarter that survives.
  function trimmed(ctx, x, y, half, code, inside) {
    ctx.beginPath();
    for (let q = 0; q < 4; ++q) {
      const dx = q & 1, dy = q >> 1;
      const a = x + half * dx, b = y + half * dy, r = a + half, s = b + half;
      switch ((code >> (q * 4)) & 15) {
        case 0: ctx.rect(a, b, half, half); break;
        case 1: {
          const right = inside ? dx : 1 - dx, bottom = inside ? dy : 1 - dy;
          const cx = right ? r : a, cy = bottom ? s : b;
          const angle = (bottom ? (right ? 2 : 3) : right) * Math.PI / 2;
          ctx.moveTo(cx, cy);
          ctx.arc(cx, cy, half, angle, angle + Math.PI / 2);
          break;
        }
        case 2: ctx.moveTo(a, b); ctx.lineTo(r, b); ctx.lineTo(a, s); break;
        case 3: ctx.moveTo(a, b); ctx.lineTo(r, b); ctx.lineTo(r, s); break;
        case 4: ctx.moveTo(a, b); ctx.lineTo(r, s); ctx.lineTo(a, s); break;
        case 5: ctx.moveTo(r, b); ctx.lineTo(r, s); ctx.lineTo(a, s); break;
        default: continue;
      }
      ctx.closePath();
    }
    ctx.fill();
  }

  function drawTerrain(ctx, doc, rect, opt, unit) {
    const { x, y, w, h } = rect;
    const build = opt.mode === 'land', waterOnly = opt.mode === 'water';
    const level = Math.max(build ? 2 : 1, opt.level || 1);
    const labels = !opt.mini && opt.numbers ? [] : null;
    const plaza = doc.plaza;
    const fixed = plaza && plaza.width > 0 && plaza.height > 0;
    const overview=!build&&!waterOnly;
    if(overview&&opt.base!==false)ground(ctx,doc,rect,unit);
    let marked = 0;
    for (let j = 0; j < h; ++j) {
      for (let i = 0; i < w; ++i) {
        const col = x + i, row = y + j, index = row * doc.width + col;
        if(col<0||col>=doc.width||row<0||row>=doc.height)continue;
        const height = doc.levels[index], water = doc.water[index];
        if (waterOnly ? !water || height !== level : build ? height < level : !water && height <= 1) continue;
        // The half-tile support around the fixed plaza remains visible on
        // the normal map, but is never a numbered construction target.
        const support=fixed && col+.5>plaza.x && row+.5>plaza.y &&
            col-.5<plaza.x+plaza.width && row-.5<plaza.y+plaza.height;
        if(support&&(!overview||opt.base===false))continue;
        const patch = doc.patchOnly[index], base = doc.baseLevels[index];
        const accent = patch && (!build || level > base);
        if (!accent) marked++;
        const l = i * unit, t = j * unit;
        let mask = doc.corners[index];
        if (build && (patch ? level <= base : level < height || water)) mask = 0;
        const below=patch?base:water?height:height-1;
        const lower=overview&&(opt.base!==false||below>1)?land[below]:null;
        if (lower && mask) {
          ctx.fillStyle = lower;
          ctx.fillRect(l, t, unit, unit);
        }
        ctx.fillStyle = build ? (accent ? '#ffc85c' : '#48f5a5') : water ? '#37b5ff' : land[height];
        if (mask) trimmed(ctx, l, t, unit / 2, mask, patch);
        else ctx.fillRect(l, t, unit, unit);
        if (labels&&!support) labels.push({ x: i + .5, y: j + .5, tag: accent ? '' : String(build ? level : height) });
      }
    }
    if(overview)PetitScenery.draw(ctx,doc,rect,opt,unit);
    return {w,h,labels,grid:!opt.mini&&opt.grid,marked,objects:overview&&opt.objectGrid,
      ground:overview&&opt.base!==false,chunkX:doc.originX+.5-x,chunkY:doc.originY+.5-y};
  }

  // Geometry and labels are separate. Projecting a grid bitmap would make
  // thin lines disappear and turn the digits upside down on rotated maps.
  function gridStep(size){return size<4?8:size<8?4:1}
  function guides(ctx, meta, point, dpi) {
    const { w, h, labels, grid } = meta;
    const dist = (p, q) => Math.hypot(q.x - p.x, q.y - p.y);
    const size = Math.min(dist(point(0, h / 2), point(w, h / 2)) / w,
      dist(point(w / 2, 0), point(w / 2, h)) / h) / dpi;
    if (grid) {
      const step = gridStep(size);
      for (const major of [false, true]) {
        ctx.beginPath();
        for (let axis = 0; axis < 2; axis++) {
          const count = axis ? h : w;
          const offset=meta.objects?.5:0;
          for (let k = 0; k+offset <= count; k++) {
            if (k !== count && k % step !== 0) continue;
            if ((k === count || k % 4 === 0) !== major) continue;
            const n=k+offset;
            const a = axis ? point(0, n) : point(n, 0), b = axis ? point(w, n) : point(n, h);
            ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
          }
        }
        if(meta.ground){
          ctx.lineWidth=dpi*(major?1.25:.92);
          ctx.strokeStyle=step>1?'rgba(32,72,50,.13)':major?'rgba(255,255,255,.54)':'rgba(255,255,255,.38)';
          ctx.stroke();continue;
        }
        if(step>1){
          ctx.lineWidth=dpi;ctx.strokeStyle='rgba(20,65,62,.22)';ctx.stroke();continue;
        }
        ctx.lineWidth = (major ? 2.3 : 1.55) * dpi;
        ctx.strokeStyle = 'rgba(4,23,38,.48)'; ctx.stroke();
        ctx.lineWidth = (major ? 1.35 : .76) * dpi;
        ctx.strokeStyle = major ? 'rgba(255,255,255,.96)' : 'rgba(255,255,255,.72)'; ctx.stroke();
      }
      if(meta.ground&&size>9){
        ctx.save();ctx.setLineDash([size*dpi*.52,size*dpi*.48]);ctx.beginPath();
        for(let axis=0;axis<2;axis++){
          const offset=axis?meta.chunkY:meta.chunkX;
          for(let i=((offset%16)+16)%16;i<(axis?h:w);i+=16){
            const a=axis?point(0,i):point(i,0),b=axis?point(w,i):point(i,h);
            ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
          }
        }
        ctx.strokeStyle='rgba(24,64,46,.19)';ctx.lineWidth=dpi*2.4;ctx.stroke();ctx.restore();
      }
    }
    if (!labels || size < 12) return;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    let previous = 0;
    for (const { x, y, tag } of labels) {
      const p = point(x, y);
      if(p.x < -36 || p.y < -36 || p.x > ctx.canvas.width+36 || p.y > ctx.canvas.height+36) continue;
      const cell = Math.min(dist(point(x - .5, y), point(x + .5, y)), dist(point(x, y - .5), point(x, y + .5)));
      if (cell < 12 * dpi) continue;
      const font = Math.round(Math.max(8 * dpi, Math.min(cell * .45, 18 * dpi)));
      const radius = tag ? font * (tag.length > 1 ? .77 : .69) : 3.1 * dpi;
      ctx.beginPath(); ctx.arc(p.x, p.y, radius, 0, circle);
      ctx.fillStyle = tag ? 'rgba(11,33,46,.91)' : '#ffd158'; ctx.fill();
      ctx.lineWidth = (tag ? .72 : 1.6) * dpi;
      ctx.strokeStyle = tag ? 'rgba(255,255,255,.36)' : '#112539'; ctx.stroke();
      if (tag) {
        if (previous !== font) {
          ctx.font = '700 ' + font + 'px "Segoe UI", Arial, sans-serif';
          previous = font;
        }
        ctx.fillStyle = '#fff';
        ctx.fillText(tag, p.x, p.y + font * .035);
      }
    }
  }

  function texture(doc, rect, opt = {}) {
    const { x, y, w, h } = rect;
    const side = Math.max(w, h), limit = opt.mini ? 768 : 2048;
    if (doc.image) {
      const ratio = Math.min(1, limit / side);
      const picture = surface(w * ratio, h * ratio);
      const ctx = picture.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(doc.image, x, y, w, h, 0, 0, picture.width, picture.height);
      picture.marked = 0;
      return picture;
    }
    // Use even pixel counts to keep half-cell cuts and plaza edges exact.
    const unit = 2 * Math.max(opt.printNumbers ? 8 : 1, Math.min(opt.mini ? 12 : 40, Math.floor(limit / (2 * side))));
    const ground = surface(w * unit, h * unit);
    const meta = drawTerrain(ground.getContext('2d'), doc, rect, opt, unit);
    let display = ground;
    if (meta.grid || meta.labels) {
      display = surface(ground.width, ground.height);
      const ctx = display.getContext('2d');
      ctx.drawImage(ground, 0, 0);
      guides(ctx, meta, (u, v) => ({ x: u * unit, y: v * unit }), Math.max(1, unit / 38));
      atlas.set(display, { ground, meta });
    }
    if(!opt.mini){
      const record=atlas.get(display)||{};
      record.scene={doc,rect,opt:{...opt},unit};
      atlas.set(display,record);
    }
    display.marked = meta.marked;
    return display;
  }

  // Homography from the unit square to the four screen anchors, clockwise
  // starting at the upper left. Reject folded and degenerate projections.
  function transform(pts) {
    if (!pts || pts.length !== 4) return null;
    for (let i = 0; i < 4; ++i) {
      const p = pts[i], q = pts[(i + 1) % 4], r = pts[(i + 2) % 4];
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y) ||
          (q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x) <= 1e-5) return null;
    }
    const [p, q, r, s] = pts;
    const ux = q.x - r.x, uy = q.y - r.y, vx = s.x - r.x, vy = s.y - r.y;
    const kx = p.x - q.x + r.x - s.x, ky = p.y - q.y + r.y - s.y;
    const den = ux * vy - uy * vx;
    const g = (kx * vy - ky * vx) / den, h = (ux * ky - uy * kx) / den;
    return { a: q.x * (1 + g) - p.x, b: s.x * (1 + h) - p.x, c: p.x,
      d: q.y * (1 + g) - p.y, e: s.y * (1 + h) - p.y, f: p.y, g, h };
  }

  // Cache successive half-resolution samples per texture. This avoids
  // reading the canvas again during drag, and filters detail on tiny views.
  function samples(source, ratio) {
    const record = atlas.get(source) || {};
    if (ratio < .5 && source.width >= 2 && source.height >= 2) {
      if (!record.half) {
        record.half = surface(source.width / 2, source.height / 2);
        record.half.getContext('2d').drawImage(source, 0, 0, record.half.width, record.half.height);
        atlas.set(source, record);
      }
      return samples(record.half, ratio * 2);
    }
    if (!record.rgba) {
      const image = source.getContext('2d').getImageData(0, 0, source.width, source.height);
      record.rgba = { data: image.data, words: new Uint32Array(image.data.buffer), w: source.width, h: source.height };
      atlas.set(source, record);
    }
    return record.rgba;
  }

  // Inverse-map a clipped rectangle, interpolating in premultiplied alpha
  // so that differently coloured tiles never bleed black into clear areas.
  function warp(ctx, source, pts, tr) {
    const { a,b,c,d,e,f,g,h } = tr;
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    const l = Math.max(0, Math.floor(Math.min(...xs))), t = Math.max(0, Math.floor(Math.min(...ys)));
    const w = Math.min(ctx.canvas.width, Math.ceil(Math.max(...xs))) - l;
    const ht = Math.min(ctx.canvas.height, Math.ceil(Math.max(...ys))) - t;
    if (w <= 0 || ht <= 0) return;
    const scale = Math.min(1, Math.sqrt(2100000 / (w * ht)));
    const nx = Math.ceil(w * scale), ny = Math.ceil(ht * scale);
    const ratio = scale * Math.max((Math.max(...xs) - Math.min(...xs)) / source.width,
      (Math.max(...ys) - Math.min(...ys)) / source.height);
    const { data, words, w: sw, h: sh } = samples(source, ratio);
    let pool = buffers.get(ctx.canvas);
    if (!pool || nx > pool.image.width || ny > pool.image.height || pool.image.width * pool.image.height > 4200000) {
      const scratch = surface(Math.ceil(nx / 64) * 64, Math.ceil(ny / 64) * 64);
      const pen = scratch.getContext('2d');
      const image = pen.createImageData(scratch.width, scratch.height);
      pool = { pen, image, scratch, pixels: new Uint32Array(image.data.buffer) };
      buffers.set(ctx.canvas, pool);
    }
    const dst = pool.image.data, packed = pool.pixels, stride = pool.image.width;
    const dx = w / nx, left = l + .5 * dx;
    const du = (e - f*h) * dx, dv = (f*g - d) * dx, dz = (d*h - e*g) * dx;
    for (let y = 0; y < ny; ++y) {
      const v = t + (y + .5) * ht / ny;
      let px = (e - f*h)*left + (c*h - b)*v + b*f - c*e;
      let py = (f*g - d)*left + (a - c*g)*v + c*d - a*f;
      let pz = (d*h - e*g)*left + (b*g - a*h)*v + a*e - b*d;
      let out = y * stride;
      for (let x = 0; x < nx; ++x, ++out, px += du, py += dv, pz += dz) {
        if (pz <= 0 || px < 0 || px >= pz || py < 0 || py >= pz) { packed[out] = 0; continue; }
        const inv = 1 / pz;
        const u0 = Math.max(0, px * sw * inv - .5), v0 = Math.max(0, py * sh * inv - .5);
        const sx = u0 | 0, sy = v0 | 0;
        const i = sy * sw + sx, j = sx + 1 < sw ? i + 1 : i;
        const k = sy + 1 < sh ? i + sw : i, m = k + j - i;
        const rgba = words[i];
        if (rgba === words[j] && rgba === words[k] && rgba === words[m]) { packed[out] = rgba; continue; }
        const fx = u0 - sx, fy = v0 - sy;
        const p = i * 4, q = j * 4, r = k * 4, s = m * 4;
        const aa = data[p+3] * (1-fx) * (1-fy), ab = data[q+3] * fx * (1-fy);
        const ac = data[r+3] * (1-fx) * fy, ad = data[s+3] * fx * fy;
        const alpha = aa + ab + ac + ad;
        if (alpha < .5) { packed[out] = 0; continue; }
        const di = out * 4;
        for (let v = 0; v < 3; v++) dst[di+v] = (data[p+v]*aa + data[q+v]*ab + data[r+v]*ac + data[s+v]*ad) / alpha;
        dst[di+3] = alpha;
      }
    }
    pool.pen.putImageData(pool.image, 0, 0, 0, 0, nx, ny);
    ctx.drawImage(pool.scratch, 0, 0, nx, ny, l, t, w, ht);
  }

  // Repaint the visible tiles when the overview bitmap has too few samples
  // for a zoomed tile. The world can span more than 200,000 physical pixels.
  function detail(ctx,record,pts,tr){
    const {doc,rect,opt,unit}=record.scene;
    const {a,b,c,d,e,f}=tr;
    const dx=Math.hypot(a,d)/rect.w,dy=Math.hypot(b,e)/rect.h;
    if(Math.max(dx,dy)<unit*1.1)return false;
    const w=ctx.canvas.width,h=ctx.canvas.height;
    const uv=[[0,0],[0,h],[w,0],[w,h]].map(([x,y])=>unproject(pts,{x,y}));
    if(!uv.every(Boolean))return false;
    const xx=uv.map(p=>p.x*rect.w),yy=uv.map(p=>p.y*rect.h);
    const left=Math.max(0,Math.floor(Math.min(...xx))-1),top=Math.max(0,Math.floor(Math.min(...yy))-1);
    const nx=Math.min(rect.w,Math.ceil(Math.max(...xx))+1)-left;
    const ny=Math.min(rect.h,Math.ceil(Math.max(...yy))+1)-top;
    if(nx<=0||ny<=0)return true;
    const step=Math.min(64,Math.ceil(Math.max(dx,dy)/2),Math.floor(1536/Math.max(nx,ny)))*2;
    if(step<=unit)return false;
    const key=[left,top,nx,ny,step].join(',');
    if(record.cache?.key!==key){
      const tile=surface(nx*step,ny*step);
      drawTerrain(tile.getContext('2d'),doc,{x:rect.x+left,y:rect.y+top,w:nx,h:ny},{...opt,numbers:false},step);
      record.cache={key,tile};
    }
    ctx.setTransform(a/(step*rect.w),d/(step*rect.w),b/(step*rect.h),e/(step*rect.h),c,f);
    ctx.drawImage(record.cache.tile,left*step,top*step);return true;
  }
  function project(canvas, tex, pts) {
    const ctx = canvas.getContext('2d');
    ctx.save();
    try {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const tr = transform(pts);
      if (!tr || !tex) return false;
      const { a,b,c,d,e,f,g,h } = tr;
      const record=atlas.get(tex)||{};
      const {ground=tex,meta}=record;
      ctx.imageSmoothingEnabled = true;
      if (Math.abs(g) + Math.abs(h) < 1e-7) {
        // The usual translate/rotate/scale case stays on the GPU.
        if(!record.scene||!detail(ctx,record,pts,tr)){
          ctx.setTransform(a / ground.width, d / ground.width, b / ground.height, e / ground.height, c, f);
          ctx.drawImage(ground, 0, 0);
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      } else warp(ctx, ground, pts, tr);
      if (meta) {
        const dpi = canvas.clientWidth ? Math.max(1, Math.min(4, canvas.width / canvas.clientWidth)) : 1;
        guides(ctx, meta, (x, y) => {
          const u = x / meta.w, v = y / meta.h, z = 1 + g*u + h*v;
          return { x: (a*u + b*v + c) / z, y: (d*u + e*v + f) / z };
        }, dpi);
      }
      return true;
    } finally { ctx.restore(); }
  }

  // Render a larger numbered PNG only on demand. Never send it to the
  // desktop helper or allocate it during editing or camera tracking.
  function forExport(tex){
    const scene=atlas.get(tex)?.scene;
    if(!scene?.opt.numbers||scene.unit>=12)return tex;
    return texture(scene.doc,scene.rect,{...scene.opt,printNumbers:true});
  }
  function desktop(tex,area,isImage){
    const {ground=tex,meta}=atlas.get(tex)||{};
    if(isImage)return {ground};
    const {w,h}=area;
    const bytes=new Uint8Array(5+(meta?.labels?.length?w*h:0));
    bytes.set([w>>8,w&255,h>>8,h&255,(meta?.grid?1:0)|(meta?.objects?2:0)]);
    if(meta?.labels)for(const {x,y,tag} of meta.labels)bytes[5+Math.floor(y)*w+Math.floor(x)]=tag?Number(tag):255;
    return {ground,bytes};
  }
  function unproject(pts,p){
    const tr=transform(pts);
    if(!tr)return null;
    const {a,b,c,d,e,f,g,h}=tr;
    const u=a-g*p.x,v=b-h*p.x,w=d-g*p.y,z=e-h*p.y;
    const det=u*z-v*w;
    if(Math.abs(det)<1e-8)return null;
    return {x:((p.x-c)*z-(p.y-f)*v)/det,y:(u*(p.y-f)-w*(p.x-c))/det};
  }
  function pointAt(pts,u,v){
    const tr=transform(pts);if(!tr)return null;
    const {a,b,c,d,e,f,g,h}=tr,z=1+g*u+h*v;
    return {x:(a*u+b*v+c)/z,y:(d*u+e*v+f)/z};
  }
  globalThis.PetitPaint = { texture, project, desktop, forExport, unproject, pointAt, gridStep };
})();

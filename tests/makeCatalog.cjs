// Regenerate only static placement metadata from a local PetitMaker source tree.
// The reference version is pinned in web/catalog.js. No icons or model data are read.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = process.argv[2];
if (!root) throw Error('Usage: node tests/makeCatalog.cjs <PetitMaker checkout>');
const src=path.resolve(root,'src/config/catalog'), out=path.resolve(__dirname,'../web/catalog.js');
const colors={pink:'#f099b9',brown:'#c4804f',green:'#76b859',grey:'#adc0c7',orange:'#ee9d4f',white:'#f4e9d2',
  red:'#db6256',blue:'#609ed3',yellow:'#f0c055',black:'#555d68',purple:'#a483ca'};
const categories = ['furniture','utility','fixture','decoration','greenery','outdoor','facility','building','tree','flora','bridge','ramp','other','road'];
// Keep human translations by stable id even if an item changes group or order.
const original=fs.readFileSync(out,'utf8');
const tablePattern=/(    \/\/ BEGIN TABLE\r?\n)([\s\S]*?)(    \/\/ END TABLE)/;
const prior=original.match(tablePattern)[2].trim().split(/\r?\n/).filter(Boolean);
const korean=new Map(prior.map(line=>{
  const [id,,ko]=JSON.parse(line.trim().replace(/,$/,''));
  return [id,ko];
}));
const rows = [];
for(const category of categories) {
  const folder=path.join(src,category);
  const order=fs.readFileSync(path.join(folder,'index.ts'),'utf8').split('export const ').at(-1);
  const all=fs.readdirSync(folder).filter(fn=>fn.endsWith('.json')&&!fn.endsWith('.model.json')&&fn!=='facility-station.json');
  const records=all.map(fn=>JSON.parse(fs.readFileSync(path.join(folder,fn),'utf8')));
  const index = id => order.indexOf(id.replaceAll('-','_'));
  records.sort((a,b)=>index(a.id)-index(b.id));
  for(const item of records){
    const {id,name,width,height,traits}=item;
    assert.equal(category,item.category);
    const trait = type=>traits.find(t=>t.type===type);
    const zones=trait('groundZones'),surfaces=trait('surfaces')?.on||['ground'];
    const flags={
      R:item.rotatable,H:trait('halfStep'),P:trait('surfaceCoating')?.layer,G:zones?.onGrass??true,
      S:zones?.onSand,A:zones?.acrossBoundary,C:trait('coatingSupport'),F:trait('plantable'),
      V:trait('growsOnPlantable'),W:surfaces.includes('water'),L:surfaces.includes('ground'),
      T:surfaces.includes('table'),D:trait('tableTop'),U:trait('rug'),J:trait('joinsSameItem'),
      X:item.disabled,B:item.placementMode==='brush'
    };
    const color=item.color||item.iconColor||colors[item.mainColors?.[0]]||'#c78a51';
    assert.match(color,/^#[0-9a-f]{6}$/i,id);
    const record=[id,name.en,korean.get(id)||'',category,width,height,color,item.furnishing?.part||'',
      Object.keys(flags).filter(k=>flags[k]).join(''),item.loadValue||0,item.maxCount||0,trait('exclusionRadius')?.radius||0];
    rows.push(record);
  }
}
assert.equal(rows.length,new Set(rows.map(r=>r[0])).size);
const encoded=rows.map(record=>'    '+JSON.stringify(record).replaceAll('<','\\u003c')+',').join('\n');
const baseline=JSON.parse(fs.readFileSync(path.join(src,'footprint-baseline.json'),'utf8'));
const oldSizes=rows.filter(([id,,,,w,h])=>baseline[id]&&(w!==baseline[id][0]||h!==baseline[id][1]))
  .map(([id])=>'    '+JSON.stringify([id,baseline[id]])+',').join('\n');
const legacyPattern=/(    \/\/ BEGIN ORIGINAL SIZES\r?\n)[\s\S]*?(    \/\/ END ORIGINAL SIZES)/;
assert(legacyPattern.test(original));
const updated=original.replace(tablePattern,(_,a,prior,b)=>a+encoded+'\n'+b)
  .replace(legacyPattern,(_,a,b)=>a+oldSizes+'\n'+b);
assert(updated.includes(encoded)&&updated.includes(oldSizes));
fs.writeFileSync(out,updated);
console.log(rows.length,'known items,',rows.filter(r=>!r[8].includes('X')).length,'offered,',rows.filter(r=>r[2]).length,'Korean labels.');

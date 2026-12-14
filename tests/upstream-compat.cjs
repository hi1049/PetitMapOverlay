// Optional interoperability check. Use Node 24 or later with a local checkout
// of Stry233/PetitMaker at revision 72de374d5780cd570ee7f1ae114aff2287ff2f9a.
// node tests/upstream-compat.cjs <checkout> [decompressed fixture directory] [brand-palette.ts]
// The final parameter is only for sparse checkouts excluding src/assets.
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const nodeModule=require('node:module');
const assert=require('node:assert/strict');
const { pathToFileURL,fileURLToPath }=require('node:url');
const test=require('node:test');
require('../web/map.js');
require('../web/terrain.js');
require('../web/rules.js');

if(!process.argv[2]){
  test('PetitMaker source checkout is optional',{skip:true},()=>{});
  return;
}
const root=path.resolve(process.argv[2],'src');
const base=pathToFileURL(root+path.sep).href;

// The shipped source uses Vite-style extensionless imports, JSON imports and a
// glob for the map registry. Supply those build-time services in memory. The
// codecs, validators, load repair and serializers below run as written.
const hooks=nodeModule.registerHooks({
  resolve(spec,ctx,next){
    if(ctx.parentURL?.startsWith(base) && spec.startsWith('.')){
      const name=fileURLToPath(new URL(spec,ctx.parentURL));
      for(const f of [name+'.ts',path.join(name,'index.ts'),name]){
        if(fs.existsSync(f) && fs.statSync(f).isFile())
          return {shortCircuit:true,url:pathToFileURL(f).href};
      }
      if(spec==='../assets/brand-palette' && process.argv[4])
        return {shortCircuit:true,url:base+'assets/brand-palette.ts'};
    }
    return next(spec,ctx);
  },
  load(url,ctx,next){
    if(!url.startsWith(base)) return next(url,ctx);
    const file=fileURLToPath(url);
    if(url.endsWith('.json')) return {shortCircuit:true,format:'module',source:'export default '+fs.readFileSync(file,'utf8')};
    if(!url.endsWith('.ts')) return next(url,ctx);
    const palette=url===base+'assets/brand-palette.ts' && !fs.existsSync(file);
    let source=fs.readFileSync(palette?process.argv[4]:file,'utf8');
    if(url===base+'config/maps/index.ts'){
      const maps=path.dirname(file),templates={};
      for(const name of fs.readdirSync(maps).filter(f=>f.endsWith('.json')))
        templates['./'+name]={default:JSON.parse(fs.readFileSync(path.join(maps,name),'utf8'))};
      source=source.replace("import.meta.glob('./*.json', { eager: true })",()=>JSON.stringify(templates));
    }
    return {shortCircuit:true,format:'module',source:nodeModule.stripTypeScriptTypes(source,{mode:'transform'})};
  },
});
const {parseSave}=require(path.join(root,'io/save/parse.ts'));
const {decodeSave,saveCellsAndObjects}=require(path.join(root,'io/save/json-codec.ts'));
const {loadParsedSave}=require(path.join(root,'io/import/open-save.ts'));
const {readPlanetFile,writePlanetFile}=require(path.join(root,'io/save/planet-codec.ts'));
const {planetTemplateId}=require(path.join(root,'core/model/planet.ts'));
const {terrainArrays}=require(path.join(root,'core/model/template.ts'));
const {oldRampMap,newRamp,legacyPlanet}=require('./legacy-map.cjs');
hooks.deregister();


function edited(id){
  const d=PetitMaps.planet(id,true);
  const editor=TerrainTools.create(d);
  editor.start(true);
  for(let y=60;y<70;y++)for(let x=35;x<44;x++) editor.paint(x,y,'up');
  editor.paint(35,60,'bevel',1,0,null,0);
  editor.paint(43,60,'round',1,0,null,1);
  for(let y=60;y<70;y++)for(let x=55;x<59;x++)editor.paint(x,y,'water');
  assert(editor.finish(),editor.message);
  for(const [catalogId,x,y,rotation=0] of [
    ['tree-apple',40,65],
    ['path-blue-board',48,68],
    ['furniture-fresh-start-floral-bed',47.5,67.5,90],
    ['ramp-park-steps',39,69],
    ['bridge-floradise',55,65.5],
  ]){
    const obj=PetitRules.snap(d,{id:'item-'+d.objects.length,catalogId,x,y,rotation,elevation:0});
    assert.equal(PetitRules.placement(d,obj),null,catalogId);
    editor.replaceObjects([...d.objects,obj]);
  }
  return d;
}

for(const id of ['hexia','tafa']){
  for(const mode of ['original','flat','edited']) test(id+' '+mode+' through the actual loader',()=>{
    const d=mode==='edited'?edited(id):PetitMaps.planet(id,mode==='flat');
    const output=JSON.parse(PetitMaps.exportMap(d));
    const {state,cleared}=loadParsedSave(parseSave(output));
    assert.equal(state.template.id,id);
    assert.equal(cleared.cells,0);
    assert.equal(cleared.objects,0);
    assert.deepEqual(saveCellsAndObjects(state),{cells:output.cells,objects:output.objects});
  });
}

test('All catalog identifiers and footprint records are admitted by the decoder',()=>{
  const d=PetitMaps.planet('hexia',true);
  // Wire format only. Overlapping probes deliberately do not form a buildable map.
  d.objects=PetitCatalog.items.map((item,i)=>({
    id:'test-'+i,catalogId:item.id,x:35,y:35,rotation:item.rotatable?90:0,elevation:0,
    ...(item.category==='bridge'?{spanLength:5}:{})
  }));
  const file=JSON.parse(PetitMaps.exportMap(d));
  const objects=saveCellsAndObjects(decodeSave(parseSave(file))).objects;
  assert.equal(objects.length,PetitCatalog.items.length);
  assert.deepEqual(objects,file.objects);
});

test('legacy and explicitly resized objects match Maker at all four rotations',()=>{
  const original=JSON.parse(fs.readFileSync(path.join(root,'config/catalog/footprint-baseline.json'),'utf8'));
  const changed=PetitCatalog.items.filter(o=>original[o.id]&&
    (o.width!==original[o.id][0]||o.height!==original[o.id][1]));
  assert(changed.some(o=>o.id==='building-myhouse'));
  const models=changed.concat(PetitCatalog.byId('furniture-fresh-start-floral-bed'));
  const file=JSON.parse(PetitMaps.exportMap(PetitMaps.planet('hexia',true)));
  file.objects=models.flatMap(item=>[0,90,180,270].map(rotation=>({
    id:item.id+'-'+rotation,catalogId:item.id,x:45,y:56,rotation,elevation:0
  })));
  for(const table of [undefined,{'building-myhouse':[4,6],'furniture-fresh-start-floral-bed':[2,4]}]){
    file.footprints=table;
    const doc=PetitMaps.parse(JSON.stringify(file));
    const decoded=data=>saveCellsAndObjects(decodeSave(parseSave(data))).objects;
    // Explicit sizes remain as drawn for Maker's own collision repairs.
    // Missing entries should already occupy their modern coordinates.
    const implicit=o=>!table?.[o.catalogId];
    assert.deepEqual(doc.objects.filter(implicit),decoded(file).filter(implicit));
    if(table)for(const o of doc.objects.filter(o=>!implicit(o))){
      assert.deepEqual([o.width,o.height],table[o.catalogId]);
      assert.deepEqual([o.x,o.y],[45,56]);
    }
    assert.deepEqual(decoded(JSON.parse(PetitMaps.exportMap(doc))),decoded(file));
  }
  // Check the actual load-and-repair path on a buildable site too.
  delete file.footprints;
  file.objects=file.objects.filter(o=>o.catalogId==='building-myhouse'&&o.rotation===0);
  const load=data=>saveCellsAndObjects(loadParsedSave(parseSave(data)).state).objects;
  const doc=PetitMaps.parse(JSON.stringify(file));
  assert.deepEqual(load(file),doc.objects);
  assert.deepEqual(load(JSON.parse(PetitMaps.exportMap(doc))),doc.objects);
});

test('legacy height and water planes agree with the original reader for every cell',()=>{
  for(const version of [1,2,3]){
    const raw=JSON.stringify(legacyPlanet(version));
    const {terrain,water}=terrainArrays(readPlanetFile(raw).template);
    const d=PetitMaps.parse(raw);
    assert.deepEqual(d.levels,terrain.map(h=>h+1));
    assert.deepEqual(d.water,Array.from(water,Boolean));
  }
});

for(const id of ['hexia','tafa'])test(id+' mixed old and new ramps both survive Maker load repair',()=>{
  const old=oldRampMap(id),d=PetitMaps.parse(JSON.stringify(old));
  const before=saveCellsAndObjects(loadParsedSave(parseSave(old)).state);
  const ramp=newRamp(d);
  assert.equal(PetitRules.placement(d,ramp),null);
  d.objects.push(ramp);
  assert.equal(before.objects.length,1);
  for(const list of [d.objects,[...d.objects].reverse()]){
    const file=JSON.parse(PetitMaps.exportMap({...d,objects:list}));
    const {state,cleared}=loadParsedSave(parseSave(file));
    assert.equal(cleared.objects,0);
    assert.equal(cleared.cells,0);
    const result=saveCellsAndObjects(state);
    assert.equal(result.objects.length,2);
    assert.deepEqual(result.objects.find(o=>o.id==='old'),before.objects[0]);
    assert.deepEqual(result.objects.find(o=>o.id==='new'),ramp);
  }
});

test('moving an explicit legacy ramp must not cause a second re-anchor on load',()=>{
  const d=PetitMaps.parse(JSON.stringify(oldRampMap()));
  const editor=TerrainTools.create(d),before=editor.save(),original=d.objects[0];
  const moved=PetitRules.snap(d,{...original,x:53,y:58});
  assert.equal(PetitRules.placement(d,moved,original.id),null);
  editor.replaceObjects([moved]);
  const {state,cleared}=loadParsedSave(parseSave(JSON.parse(PetitMaps.exportMap(d))));
  assert.equal(cleared.objects,0);
  assert.deepEqual(saveCellsAndObjects(state).objects,[{...newRamp(d),id:original.id}]);
  editor.undo();
  assert.equal(editor.save(),before);
});

test('rotated custom landmarks survive a Maker-authored planet and native save',()=>{
  const landmarks=[
    {id:'__plaza__',x:10,y:8,width:20,height:27,rotation:180},
    {id:'facility-station',x:40,y:40,width:20,height:16,rotation:90}
  ];
  const zones=Array.from({length:64},()=>Array(64).fill(2));
  for(let y=40;y<56;y++)for(let x=40;x<60;x++)zones[y][x]=x===59?1:0;
  const template={name:{en:'Rotation'},width:64,height:64,zones,landmarks};
  template.id=planetTemplateId(template);
  const file=writePlanetFile('Rotation',template);
  assert.deepEqual(readPlanetFile(file).template.landmarks,landmarks);
  const doc=PetitMaps.parse(file);
  assert.deepEqual(doc.landmarks,landmarks);
  assert.deepEqual(TerrainTools.open(TerrainTools.create(doc).save()).landmarks,landmarks);
});

if(process.argv[3]) for(const name of fs.readdirSync(process.argv[3]).filter(f=>f.endsWith('.json'))){
  const raw=fs.readFileSync(path.join(process.argv[3],name),'utf8');
  const original=JSON.parse(raw);
  if(!['hexia','tafa'].includes(original.templateId)) continue;
  test(name+' opens identically with and without an overlay round trip',()=>{
    const before=parseSave(original);
    const after=parseSave(JSON.parse(PetitMaps.exportMap(PetitMaps.parse(raw))));
    const decoded=parsed=>saveCellsAndObjects(decodeSave(parsed));
    assert.deepEqual(decoded(after),decoded(before));
    // Old saves can be adjusted by upstream after item size changes. Compare
    // against the result of its own load operation on the untouched file.
    const opened=parsed=>saveCellsAndObjects(loadParsedSave(parsed).state);
    assert.deepEqual(opened(after),opened(before));
  });
}

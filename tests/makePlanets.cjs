// Transcribe measured cell values as compact run lengths for offline planning.
// Source revision pinned in web/planets.js. Invoke with a local PetitMaker checkout.
const fs=require('node:fs'),path=require('node:path');
const tables={};
for(const name of ['hexia','tafa']){
  const file=path.join(process.argv[2],'src/config/maps',name+'.json');
  const {width,height,zones,chunkGrid,landmarks,cells,signature}=JSON.parse(fs.readFileSync(file,'utf8'));
  if(width!==169||height!==140||zones.flat().length!==width*height)throw Error('Map dimensions changed');
  const plane=zones.flat(),runs=[];
  for(let i=0;i<plane.length;){
    let j=i+1;while(j<plane.length&&plane[j]===plane[i])j++;
    runs.push((j-i>1?(j-i)+'*':'')+plane[i]);i=j;
  }
  tables[name]={width,height,chunkGrid,landmarks:landmarks.map(({id,x,y,width,height,rotation})=>({id,x,y,width,height,...(rotation?{rotation}:{})})),zones:runs.join(','),cells,signature};
}
fs.writeFileSync(path.join(__dirname,'../web/planets.js'),
  '// Measured grid values, source: https://github.com/Stry233/PetitMaker/tree/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/config/maps\n'+
  '// Game-derived layouts. See https://github.com/Stry233/PetitMaker/blob/main/docs/ASSET_LICENSES.md\n'+
  'globalThis.PetitPlanets='+JSON.stringify(tables)+';\n');

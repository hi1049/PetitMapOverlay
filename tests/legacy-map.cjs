'use strict';

// Public, synthetic repros. No game frames or user maps are needed.
function oldRampMap(id='hexia'){
  const d=PetitMaps.planet(id,true);
  for(let y=58;y<=64;y++)for(let x=30;x<60;x++){
    d.levels[y*d.width+x]=d.baseLevels[y*d.width+x]=2;
  }
  const data=JSON.parse(PetitMaps.exportMap(d));
  data.objects=[{id:'old',catalogId:'ramp-plank',x:45,y:56,rotation:180,elevation:1}];
  data.footprints={'ramp-plank':[1,2]};
  return data;
}
function newRamp(d){
  return PetitRules.snap(d,{id:'new',catalogId:'ramp-plank',x:53,y:58,rotation:0,elevation:0});
}
function legacyPlanet(version=3){
  return {
    format:'petitmaker.planet',version,name:'Array testing',
    template:{
      id:'custom-330c692e',name:'Array testing',width:64,height:64,zones:'4096*2',landmarks:[],
      chunkGrid:{origin:{x:0,y:0},columns:4,rows:4},
      terrain:'500*0,2,3595*0',water:'990*0,1,3105*0'
    }
  };
}
module.exports={oldRampMap,newRamp,legacyPlanet};

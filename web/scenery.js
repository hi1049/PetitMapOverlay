// Original schematic marks. Each glyph uses a local 100 × 100 coordinate
// system, scaled to the item's actual footprint before clockwise rotation.
(() => {
  'use strict';
  const ink='#34454a', paper='#fff8dc', timber='#b1774e', shade='#25374245', light='#ffffff75';
  const tau=2*Math.PI;
  function box(c,x,y,w,h,fill,r=0,stroke='',weight=3){
    c.fillStyle=fill;
    if(!r&&!stroke){c.fillRect(x,y,w,h);return}
    c.beginPath();c.roundRect(x,y,w,h,r);c.fill();
    if(stroke){c.strokeStyle=stroke;c.lineWidth=weight;c.stroke()}
  }
  function dot(c,x,y,r,fill,edge='',weight=3){
    c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=fill;c.fill();
    if(edge){c.lineWidth=weight;c.strokeStyle=edge;c.stroke()}
  }
  function path(c,p,fill,stroke='',weight=3){
    c.beginPath();c.moveTo(p[0],p[1]);
    for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);
    if(fill){c.closePath();c.fillStyle=fill;c.fill()}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=weight;c.stroke()}
  }
  const line=(c,color,width,...points)=>path(c,points,null,color,width);
  function star(c,x,y,r,col){
    const points=[];
    for(let i=0;i<10;i++){
      const a=i*tau/10,s=i%2?.51*r:r;
      points.push(x+s*Math.sin(a),y-s*Math.cos(a));
    }
    path(c,points,col);
  }
  function petals(c,x,y,r,color){
    for(let i=0;i<5;i++)dot(c,x+Math.sin(i*tau/5)*r*.58,y-Math.cos(i*tau/5)*r*.58,r*.45,color);
    dot(c,x,y,.29*r,'#ffda68','#845e37',r*.09);
  }
  function print(c,id,col){
    if(id.startsWith('print-field-')){
      // N–S straight, N–E–S junction, E–S elbow and quarter-arc.
      if(id.endsWith('-arc')){
        c.beginPath();c.arc(100,100,50,Math.PI,Math.PI*1.5);
        c.lineWidth=13;c.strokeStyle=col;c.stroke();return;
      }
      const corner=id.endsWith('-corner');
      line(c,col,13,50,corner?50:0,50,100);
      if(!id.endsWith('-line'))line(c,col,13,id.endsWith('-cross')?0:50,50,100,50);
    }else if(id.includes('-leaves-')){
      for(const [x,y,d] of [[35,25,1],[65,55,-1],[27,76,1]]){
        path(c,[x-18,y-10*d,x+2,y-14*d,x+18,y+10*d,x-3,y+12*d],col);
        line(c,shade,3,x-12,y-6*d,x+14,y+7*d);
      }
    }else{
      dot(c,50,50,39,col,paper,6);
      if(id.includes('-jump-')){
        const n=+id.slice(-1);
        for(let i=0;i<n;i++)dot(c,50+21*Math.sin(i*tau/n),50-21*Math.cos(i*tau/n),6,paper);
      }else if(id.endsWith('-goal'))star(c,50,50,27,paper);
      else if(id.endsWith('-airport'))path(c,[50,17,57,42,79,56,55,54,55,69,64,77,36,77,45,69,45,54,21,56,43,42],paper);
      else line(c,paper,9,28,61,50,38,72,61);
    }
  }
  function paving(c,id,col){
    box(c,0,0,100,100,col);
    if(/-board$|soil/.test(id)){
      for(let k=0;k<100;k+=25){box(c,0,k,100,4,shade);box(c,0,k+4,100,3,light)}
      if(!id.includes('soil'))for(let k=0;k<4;k++)dot(c,k%2?84:16,k*25+14,2.6,shade);
    }else if(/dirt|asphalt/.test(id)){
      for(const [x,y] of [[12,46],[40,22],[79,61],[34,82],[60,39]])dot(c,x,y,4,shade);
      if(id.includes('overgrown'))line(c,'#8da24e',6,77,11,84,25,90,7);
    }else if(/flower|floral/.test(id)){
      petals(c,32,32,24,paper);petals(c,74,69,19,'#ffb899');
      line(c,'#477c58',6,30,61,36,78,48,69);
    }else if(/wave|wavy|fan-/.test(id)){
      for(let y=13;y<100;y+=26)line(c,light,6,0,y,25,y-9,50,y,75,y+9,100,y);
    }else if(/mosaic|geometric|pattern|lattice|basketweave/.test(id)){
      path(c,[50,3,97,50,50,97,3,50],shade,light,5);
      path(c,[50,27,73,50,50,73,27,50],light);
    }else if(id.includes('star')){
      star(c,50,50,40,paper);star(c,50,50,23,col);
    }else if(id.includes('stone')){
      box(c,2,2,56,42,shade,10);box(c,63,2,34,60,light,10);
      box(c,2,49,42,48,light,10);box(c,49,68,48,29,shade,9);
    }else if(id.includes('herringbone')){
      for(let y=0;y<=60;y+=30)line(c,light,5,0,y,50,y+28,100,y);
    }else{
      box(c,0,0,100,5,light);box(c,0,48,100,5,light);
      box(c,0,0,5,48,light);box(c,id.includes('square')?0:48,52,5,48,light);
      box(c,0,42,100,6,shade);
    }
  }
  function house(c,col,shop=false){
    box(c,10,20,80,74,paper,7,ink,4);
    box(c,6,9,88,51,col,6,ink,4);
    box(c,8,12,84,18,light,3);
    box(c,8,46,84,12,shade,3);
    line(c,ink,3,8,33,92,33);
    if(shop){
      for(let i=1;i<8;i+=2)box(c,6+i*11,34,10,24,paper,2);
    }else{
      box(c,69,6,12,15,timber,2,ink);
      path(c,[35,59,50,40,65,59],paper,ink,3);
    }
    box(c,41,65,18,29,timber,2,ink,3);
    for(const x of [16,68])box(c,x,65,16,17,'#93dcec',2,ink,3);
    dot(c,54,80,2,paper);
  }
  // Ground plan of the central plaza, in the 20 × 27 footprint. The flower
  // sits ten tiles from the south edge, not at the centre of the whole lot.
  function plaza(c){
    c.save();c.scale(100/20,100/27);
    const rim='#687f8c',tile='#c2d5db',pave='#9bb9c3',ice='#edf0da';
    box(c,0,0,20,27,'#eea95a33',.1,'#db805d',.1);
    box(c,3,0,14,10,tile,2.4,rim,.14);
    box(c,3.8,.8,12.4,8.6,pave,1.65,rim,.1);
    // North entrance, roof and the little garden on either side.
    box(c,6.6,.6,6.8,6.35,'#be9067',.55,'#775443',.14);
    box(c,7,3.8,6,2.86,'#ffdc91',.38);
    box(c,8.7,3,2.6,2.8,'#8f5744',.5);
    for(const [x,y,r] of [[7.2,4.4,1.48],[12.65,4.45,1.42],[8,2.3,2.2],[11.25,2.15,2.18],[9.6,2.75,2.42]]){
      dot(c,x,y,r,'#337c6a','#275f59',.13);
      dot(c,x-.26*r,y-.22*r,.65*r,'#48967b');
    }
    for(const [x,y] of [[8,5.4],[10,5],[12.5,5.4]])petals(c,x,y,.32,'#ffb06d');
    dot(c,6.25,3.3,1.42,'#76d5f3',ice,.15);
    petals(c,6.25,3.3,1.17,'#defbff');
    box(c,0,7,20,20,tile,2.5,rim,.14);
    box(c,.88,7.9,18.24,18.24,pave,1.66,rim,.12);
    box(c,2,9,16,16,'#90b1bc',.28,'#d8edbd',.09);
    // Octagonal paving and circular flower mosaic.
    c.save();c.translate(10,17);
    const octagon=r=>Array.from({length:8},(_,i)=>{
      const a=(i+.5)*tau/8;
      return [r*Math.cos(a),r*Math.sin(a)];
    }).flat();
    path(c,octagon(6.65),'#568f9f','#ecf0e1',.36);
    path(c,octagon(6.15),'#77b9b8');
    for(let i=0;i<8;i++){
      const a=(i+.5)*tau/8;
      line(c,'#c0e2ce',.075,0,0,6.45*Math.cos(a),6.45*Math.sin(a));
      star(c,4.9*Math.cos(i*tau/8),4.9*Math.sin(i*tau/8),.18,'#ffedb9');
    }
    dot(c,0,0,3.04,'#70ad9f','#f7ebd3',.32);
    dot(c,0,0,2.47,'#f1bd68','#ffedbb',.12);
    dot(c,0,0,1.42,'#719f83',paper,.13);
    petals(c,0,0,1.13,'#ffefb9');
    c.restore();
    for(const k of [0,1]){
      c.save();
      if(k){c.translate(20,0);c.scale(-1,1)}
      for(let j=0;j<4;j++){
        dot(c,1.55,25.25-j*.83,.57,'#66a34e','#4f8651',.09);
        dot(c,1.55+.78*j,25.25,.57,'#71b354','#4f8651',.09);
      }
      dot(c,2.55,24.36,.35,'#ffdd80',rim,.1);
      box(c,4.55,24.94,1.95,.65,'#b78053',.1,'#885633',.1);
      c.restore();
    }
    c.restore();
  }
  function monument(c,isStation){
    if(isStation){
      // The landing has a narrow 4-cell connection to the beach. Its deck
      // starts 3.3 cells down a 16×20 footprint and continues 3 cells into sea.
      box(c,0,0,100,100,'#ffa73e59',1);
      box(c,37.5,0,25,31,'#f8c555',2,ink,1.6);
      for(let k=4;k<21;k+=4)box(c,39,k,22,1,'#c78742');
      box(c,10,22,80.6,93,'#916345',5,ink,1.8);
      box(c,12,23,76.6,88,'#f2c177',4);
      for(let k=27;k<110;k+=5)box(c,13,k,74,1,'#d79355');
      for(const x of [25,74]){
        box(c,x-5,16.5,10,10,ink,2);box(c,x-3,17.5,6,5,'#9ac5d0',1);
      }
      for(const x of [11,89])for(const y of [25,53,81,109])dot(c,x,y,2.6,paper,ink,1.3);
      c.save();c.translate(24,40);c.scale(.52,.48);house(c,'#467d96',true);c.restore();
    }else plaza(c);
  }
  function plant(c,id,col,tree,flower){
    if(flower){
      dot(c,34,68,23,'#32754c');dot(c,66,68,23,'#498854');
      dot(c,50,41,40,'#734f7666');petals(c,50,41,37,col);
    }else if(/-fir$|-pine$/.test(id)){
      box(c,42,67,16,28,timber,3,ink);
      path(c,[50,5,78,42,69,42,93,81,7,81,31,42,22,42],'#34705c',ink,4);
      path(c,[50,13,50,73,25,73,42,43,32,43],'#6dab71');
    }else{
      if(tree)box(c,42,62,16,34,timber,3,ink);
      const y=tree?40:49;
      dot(c,50,y,38,'#3e8450','#324e3d',5);
      dot(c,34,y+7,24,col);dot(c,65,y+3,21,col);dot(c,48,y-11,23,col);
      dot(c,39,y-14,11,light);
      if(/apple|mango|peach|plum/.test(id))
        for(const [x,dy] of [[27,6],[59,-10],[63,16]])dot(c,x,y+dy,7,id.includes('mango')?'#ffc458':'#f88563','#754a39',2);
    }
  }
  function object(c,item){
    const {id,category,part}=item,col=item.color||'#e0ac68';
    if(item.floor){
      if(item.layer===1||id.startsWith('print-'))print(c,id,col);
      else paving(c,id,col);
      return;
    }
    if(id==='facility-station'||id==='__plaza__')return monument(c,id==='facility-station');
    if(category==='building'||category==='facility'||part==='pavilion'||part==='stall')
      return house(c,col,id==='facility-shop'||part==='stall');
    if(category==='tree'||category==='flora'||part==='topiary')
      return plant(c,id,col,category==='tree',id.startsWith('flower-'));
    if(category==='bridge'||category==='ramp'){
      if(category==='ramp'){c.translate(100,0);c.rotate(Math.PI/2)}
      box(c,0,5,100,90,timber);box(c,0,10,100,78,col);
      for(let x=0;x<100;x+=10){box(c,x,12,1.5,76,shade);box(c,x+1.5,12,1,76,light)}
      for(const y of [8,92]){
        box(c,0,y-4,100,8,ink);
        for(const x of [3,50,97])box(c,x-2,y-6,4,12,paper);
      }
      if(category==='ramp')line(c,ink,6,61,31,43,50,61,69);
      return;
    }
    if(part==='fence'||part==='screen'||part==='arch'){
      box(c,5,25,90,50,col,4,ink,4);box(c,6,42,88,12,shade);
      for(const x of [4,78])box(c,x,12,18,76,paper,4,ink,4);
      if(part==='arch')path(c,[24,55,50,20,76,55],col,ink,4);
    }else if(part==='rug'){
      box(c,3,3,94,94,col,5,ink,3);box(c,10,10,80,80,shade,2,paper);
      path(c,[50,15,85,50,50,85,15,50],light);star(c,50,50,22,paper);
    }else if(part==='seat'||part==='bench'||part==='swing'){
      box(c,11,13,78,79,timber,10,ink,4);box(c,14,27,72,55,col,7);
      box(c,5,8,90,23,col,6,ink,4);box(c,8,11,84,6,light);
      for(const x of [6,81])box(c,x,36,13,45,timber,4,ink,3);
      if(part==='bench')box(c,49,36,2,43,shade);
    }else if(part==='bed'||part==='lounger'){
      box(c,7,4,86,92,timber,7,ink,4);box(c,13,9,74,82,col,5);
      box(c,21,11,58,20,paper,6);box(c,13,35,74,7,light);
      box(c,13,77,74,14,shade);star(c,50,60,13,paper);
    }else if(part==='on-water'){
      line(c,'#e1f5fa',7,9,74,29,82,49,74,69,82,90,74);
      path(c,[4,50,96,50,77,72,22,72],col,ink,4);
      path(c,[27,42,50,7,50,42],paper,ink,4);path(c,[56,17,81,42,56,42],col,ink,4);
    }else if(part==='fountain'){
      dot(c,50,50,45,paper,ink,4);dot(c,50,50,37,'#6cbdd9');
      dot(c,50,50,23,'#419cc9',paper,4);dot(c,50,50,10,paper);
    }else if(part==='plush'){
      for(const x of [23,77])dot(c,x,26,17,col,ink,4);
      box(c,11,22,78,68,col,31,ink,4);
      for(const x of [32,68])dot(c,x,48,5,ink);
      dot(c,50,66,13,paper);dot(c,50,61,5,ink);
    }else if(part==='tabletop'){
      box(c,10,74,80,7,col,3,ink,3);dot(c,73,43,17,paper,ink,4);
      box(c,16,22,55,51,col,13,ink,4);box(c,22,26,43,8,paper,3);
    }else if(part==='play'){
      dot(c,50,50,43,paper,ink,4);
      path(c,[50,31,69,46,61,68,39,68,31,46],col,ink,3);
      for(const [x,y] of [[50,15],[80,39],[69,78],[31,78],[20,39]])dot(c,x,y,6,col);
    }else if(part==='statue'){
      box(c,13,72,74,20,col,3,ink,4);box(c,27,59,46,14,paper,3,ink,4);
      dot(c,50,35,27,col,ink,4);star(c,50,35,18,paper);
    }else if(part==='street-fixture'){
      box(c,24,6,52,88,col,5,ink,4);box(c,30,14,40,41,'#b4e6e9',2,ink);
      line(c,ink,3,50,14,50,55);box(c,33,63,15,4,paper);
    }else if(part==='camp-piece'){
      box(c,30,9,40,20,paper,6,ink,4);box(c,12,20,76,70,col,13,ink,4);
      box(c,20,42,60,38,shade,8,ink,3);box(c,22,49,56,5,paper);
    }else if(/clock$/.test(id)){
      dot(c,50,50,44,col,ink,4);dot(c,50,50,35,paper);
      line(c,ink,6,50,25,50,50,68,61);dot(c,50,50,4,ink);
    }else if(/windmill|turbine/.test(id)){
      path(c,[43,43,57,43,67,94,33,94],col,ink,4);
      line(c,ink,8,19,12,81,74);line(c,ink,8,19,74,81,12);
      dot(c,50,43,8,paper,ink,3);
    }else if(part==='planter'||part==='farm'||category==='greenery'){
      box(c,6,33,88,60,timber,8,ink,4);box(c,9,42,82,15,light);
      for(const x of [26,50,74]){dot(c,x,38,20,'#41865b');petals(c,x,30,16,col)}
    }else if(part==='parasol'){
      dot(c,50,50,44,col,ink,4);
      for(let i=0;i<4;i++){
        path(c,[50,50,50,7,80,20],paper);c.translate(100,0);c.rotate(tau/4);
      }
      dot(c,50,50,8,timber);
    }else if(part==='tent'){
      path(c,[50,6,96,91,4,91],col,ink,5);path(c,[50,36,68,89,32,89],ink);
    }else if(part==='sign'){
      box(c,43,43,14,52,timber,3,ink);box(c,5,10,90,47,col,6,ink,4);
      line(c,paper,7,26,34,74,34,60,22);line(c,paper,7,74,34,60,46);
    }else if(part==='hearth'){
      line(c,timber,12,15,88,85,72);line(c,timber,12,15,72,85,88);
      path(c,[23,72,14,29,38,44,52,5,83,43,73,72],'#e66441',ink,4);
      path(c,[36,71,50,41,65,71],'#ffdd58');
    }else if(part?.includes('lamp')){
      box(c,44,43,12,48,ink);box(c,24,83,52,12,ink,3);
      dot(c,50,36,30,col,ink,5);dot(c,50,36,18,'#ffdf78',paper,4);
    }else if(part==='table'||part==='desk'||part==='low-table'||part==='workbench'){
      box(c,7,9,86,86,col,id.includes('round')?43:12,ink,5);
      line(c,light,6,33,18,67,18);dot(c,59,53,13,paper);dot(c,59,53,8,timber);
    }else if(['appliance','counter','shelf','side-cabinet','crate','bin'].includes(part)){
      box(c,7,6,86,88,col,6,ink,4);box(c,12,10,76,16,light,3);
      for(const y of [34,61]){box(c,12,y,76,22,shade,3);box(c,38,y+6,24,5,paper,2)}
    }else{
      box(c,9,9,82,82,col,18,ink,4);box(c,17,17,66,66,shade,12);
      if(part==='rockery'||id.includes('gem'))path(c,[24,41,39,27,61,27,76,41,50,76],light,paper,4);
      else star(c,50,50,30,paper);
    }
  }

  function place(c,item,x,y,w,h,rotation,small){
    const col=item.color||'#e0ac68';
    if(small&&item.floor){
      if(item.layer===1)box(c,x+w*.25,y+h*.25,w*.5,h*.5,col);
      else box(c,x,y,w,h,col);
      return;
    }
    if(small&&Math.min(w,h)<7){
      box(c,x,y,w,h,ink);box(c,x+w*.09,y+h*.09,w*.82,h*.73,col);
      return;
    }
    const swap=rotation===90||rotation===270;
    c.save();c.translate(x+w/2,y+h/2);c.rotate(rotation*Math.PI/180);
    c.scale((swap?h:w)/100,(swap?w:h)/100);c.translate(-50,-50);
    c.lineJoin='round';c.lineCap='butt';
    object(c,item);
    c.restore();
  }

  // A road's four codes name one end-cap. Its shape faces the first
  // adjoining tile of the same material, even outside the selected rect.
  const cuts=new Set(['SSSF','SFSS','44SS','SS22','SFSF']);
  function roadClip(c,p,roads){
    const tile=p.tile,token=tile.corners;
    const links=[[ -1,0,0 ],[1,0,180],[0,-1,90],[0,1,270]];
    let side=tile.rotation;
    for(const [dx,dy,angle] of links){
      if(roads.get((tile.y+dy)*512+tile.x+dx)===tile.catalogId){side=angle;break}
    }
    c.save();c.translate(p.x,p.y);c.scale(p.w,p.h);
    if(side===180)c.transform(-1,0,0,1,1,0);
    if(side===90)c.transform(0,1,1,0,0,0);
    if(side===270)c.transform(0,-1,-1,0,1,1);
    c.beginPath();c.moveTo(0,0);
    if(token==='SSSF')c.arc(0,0,1,0,Math.PI/2);
    if(token==='SFSS')c.arc(0,1,1,-Math.PI/2,0);
    if(token==='SS22')c.lineTo(1,0);
    if(token==='44SS')c.lineTo(1,1);
    if(token==='SFSF')c.lineTo(.5,.5);
    c.lineTo(0,1);c.closePath();c.restore();c.clip();
  }
  function draw(c,doc,rect,opt,unit){
    const sx=(.5-rect.x)*unit,sy=(.5-rect.y)*unit;
    const maxX=rect.w*unit,maxY=rect.h*unit;
    if(opt.base!==false){
      const marks=doc.landmarks??(doc.plaza?[{...doc.plaza,id:'__plaza__'}]:[]);
      for(const p of marks){
        if(!(p.width>0&&p.height>0))continue;
        place(c,p,sx+p.x*unit,sy+p.y*unit,p.width*unit,p.height*unit,p.rotation||0,false);
      }
    }
    if(!doc.objects?.length||!globalThis.PetitCatalog)return;
    // Coatings, prints, loose rugs and then furniture. Stable order inside
    // each group keeps saved plans independent of the active editing tool.
    const layers=[[],[],[],[]];
    let roads;
    for(const o of doc.objects){
      const item=PetitCatalog.byId(o.catalogId)??{id:o.catalogId,color:'#95a4b8'};
      if(item.id==='facility-station'||item.id==='__plaza__')continue;
      if(item.floor?opt.floors===false:opt.items===false)continue;
      const x=sx+o.x*unit,y=sy+o.y*unit;
      if(x>=maxX||y>=maxY)continue;
      const size=PetitCatalog.size(o),w=size.w*unit,h=size.h*unit;
      if(x+w<=0||y+h<=0||!(w>0&&h>0))continue;
      const layer=PetitCatalog.drawLayer(item);
      const tile=layer===0&&cuts.has(o.corners)?o:null;
      if(tile&&!roads){
        roads=new Map();
        for(const other of doc.objects)if(!other.patchOnly&&PetitCatalog.byId(other.catalogId)?.floor&&
          !PetitCatalog.byId(other.catalogId).layer)roads.set(other.y*512+other.x,other.catalogId);
      }
      layers[layer].push({item,x,y,w,h,rotation:o.rotation||0,tile});
    }
    // Stamp repeated paving at native resolution. Bound the cache to this
    // draw and skip it on small minimaps, which already use solid blocks.
    const tiles=new Map();
    for(const layer of layers)for(const p of layer){
      if(p.tile){c.save();roadClip(c,p,roads)}
      if(!opt.mini&&p.item.floor&&p.w===unit&&p.h===unit&&unit>=8&&unit<=80&&
         layer.length>64&&typeof OffscreenCanvas!=='undefined'){
        const key=p.item.id+':'+p.rotation;
        let stamp=tiles.get(key);
        if(!stamp){
          stamp=new OffscreenCanvas(unit,unit);
          place(stamp.getContext('2d'),p.item,0,0,unit,unit,p.rotation,false);
          tiles.set(key,stamp);
        }
        c.drawImage(stamp,p.x,p.y);
      }else place(c,p.item,p.x,p.y,p.w,p.h,p.rotation,opt.mini||Math.min(p.w,p.h)<7);
      if(p.tile)c.restore();
    }
  }
  function icon(c,item,size){
    if(!item||!c||!(size>0))return;
    c.save();c.clearRect(0,0,size,size);
    if(item.floor&&item.layer===1)box(c,0,0,size,size,'#5d845d');
    const aspect=item.category==='bridge'?2:Math.max(.62,Math.min(1.62,(item.width||1)/(item.height||1)));
    const w=Math.min(1,aspect)*size,h=Math.min(1,1/aspect)*size;
    place(c,item,(size-w)/2,(size-h)/2,w,h,0,false);c.restore();
  }
  globalThis.PetitScenery={draw,icon};
})();

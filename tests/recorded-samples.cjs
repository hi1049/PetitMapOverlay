// Only for independent observations at whole seconds. Do not use these
// stills as a substitute for the full optical-flow sequence in camera.test.
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const width=512,height=328;
const frames=process.env.LATTICE_FRAMES_QA;

function open(t,file){
  if(!file){
    const sharp=require('sharp');
    t.diagnostic('Using one PNG per second');
    return async second=>{
      const data=await sharp(path.join(frames,second+'.png')).resize(width,height,{kernel:'linear'})
        .ensureAlpha().raw().toBuffer();
      return {width,height,data};
    };
  }
  const fd=fs.openSync(file,'r'),bytes=Buffer.alloc(width*height*3);
  t.after(()=>fs.closeSync(fd));
  const data=new Uint8ClampedArray(width*height*4);
  return second=>{
    assert.equal(fs.readSync(fd,bytes,0,bytes.length,second*15*bytes.length),bytes.length);
    for(let i=0,j=0;i<data.length;i+=4,j+=3){
      data[i]=bytes[j];data[i+1]=bytes[j+1];data[i+2]=bytes[j+2];data[i+3]=255;
    }
    return {width,height,data};
  };
}
module.exports={open,frames};

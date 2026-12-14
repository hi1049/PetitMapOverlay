// Shared by the map and background pickers. Check encoded headers before
// handing the image to either createImageBitmap or a browser <img>.
(() => {
  'use strict';
  const invalidImage = () => Error('이미지를 읽지 못했습니다.');
  const maxEdge = 16384, maxPixels = 64000000;

  function dimensions(width, height) {
    if (!width || !height) throw invalidImage();
    if (width > maxEdge || height > maxEdge || width * height > maxPixels)
      throw Error('이미지는 각 변 16,384픽셀, 전체 6,400만 픽셀 이하로 줄여 주세요.');
    return {width,height};
  }

  async function inspectImage(file) {
    if (!/\.(png|jpe?g)$/i.test(file.name) || file.size > 96*1024*1024)
      throw Error('96 MB 이하의 PNG 또는 JPG를 선택하세요.');
    // JPEG application segments (including EXIF) need not fit in one read.
    // Skip their declared lengths instead of allocating the whole file.
    const read = async start => new DataView(await file.slice(start,start+65536).arrayBuffer());
    let start = 0, bytes = await read(0);
    if (bytes.byteLength < 4) throw invalidImage();
    if (bytes.getUint32(0) === 0x89504e47) {
      if (bytes.byteLength < 33 || bytes.getUint32(4) !== 0x0d0a1a0a ||
          bytes.getUint32(8) !== 13 || bytes.getUint32(12) !== 0x49484452)
        throw invalidImage();
      return dimensions(bytes.getUint32(16),bytes.getUint32(20));
    }
    if (bytes.getUint16(0) !== 0xffd8) throw invalidImage();
    let offset = 2;
    while (offset + 4 <= file.size) {
      if (offset + 9 > start + bytes.byteLength) {
        start = offset;
        bytes = await read(start);
      }
      const i = offset - start;
      if (bytes.getUint8(i) !== 0xff) break;
      const marker = bytes.getUint8(i+1);
      if (marker === 0xff) { offset++; continue; } // marker padding
      if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xda)) break;
      if (marker === 0x01) { offset += 2; continue; }
      const length = bytes.getUint16(i+2);
      if (length < 2 || offset + 2 + length > file.size) break;
      // SOF (including progressive JPEG) gives the full frame size.
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4,0xc8,0xcc].includes(marker)) {
        if (length < 8) break;
        return dimensions(bytes.getUint16(i+7),bytes.getUint16(i+5));
      }
      offset += length + 2;
    }
    throw invalidImage();
  }

  // Only this fixed function becomes worker code. A selected file travels as
  // a File object, never as script source.
  function parseInWorker() {
    self.onmessage = async ({data:{file,format,limit}}) => {
      try {
        const text = await file.text();
        const data = JSON.parse(text.replace(/^\uFEFF/,''));
        if (data?.format !== format && file.size > limit) {
          self.postMessage({tooLarge:true});
          return;
        }
        self.postMessage({data});
      } catch {
        self.postMessage({invalid:true});
      }
    };
  }

  async function readMap(file,signal) {
    if (!/\.(json|planet)$/i.test(file.name)) throw Error('도면 JSON을 읽을 수 없습니다.');
    if (!file.size || file.size > TerrainTools.maxBytes)
      throw Error('도면은 128 MiB, 메이커 지도는 32 MiB까지 열 수 있습니다.');
    if (signal?.aborted) throw new DOMException('','AbortError');
    const url = URL.createObjectURL(new Blob(['(',parseInWorker.toString(),')()'],{type:'text/javascript'}));
    let worker,abort;
    try {
      worker = new Worker(url);
      const result = await new Promise((resolve,reject) => {
        abort = () => reject(new DOMException('','AbortError'));
        signal?.addEventListener('abort',abort,{once:true});
        worker.onmessage = e => resolve(e.data);
        worker.onerror = worker.onmessageerror = () => reject(Error('도면 JSON을 읽을 수 없습니다.'));
        worker.postMessage({file,format:TerrainTools.format,limit:PetitMaps.maxBytes});
      });
      if (result.tooLarge) throw Error('32 MB 이하의 JSON 파일을 선택하세요.');
      if (result.invalid) throw Error('도면 JSON을 읽을 수 없습니다.');
      return TerrainTools.fromData(result.data,{allowMaker:true});
    } finally {
      if (abort) signal?.removeEventListener('abort',abort);
      worker?.terminate();
      URL.revokeObjectURL(url);
    }
  }

  globalThis.PetitFiles = {inspectImage, readMap};
})();

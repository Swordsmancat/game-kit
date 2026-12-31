import assert from 'node:assert/strict';

// ANGLE can round isolated channels to adjacent bytes on a redraw. Compare the displayed RGB,
// keeping the affected area and largest error in the report instead of comparing PNG encodings.
export async function millFrameDifference(page, label, a, b, changed = false) {
  const delta = a.equals(b) ? { pixels:0, max:0 } : await page.evaluate(async images => {
    const [first,second] = await Promise.all(images.map(async image => {
      const bitmap = await createImageBitmap(new Blob([Uint8Array.fromBase64(image)],{type:'image/png'}));
      const {width,height} = bitmap;
      if (width!==1440 || height!==810) throw Error('Unexpected capture size');
      const ctx = new OffscreenCanvas(width,height).getContext('2d');
      ctx.drawImage(bitmap,0,0);
      bitmap.close();
      return ctx.getImageData(0,0,width,height).data;
    }));
    let pixels = 0, max = 0, left = 1440, top = 810, right = -1, bottom = -1;
    for (let i=0;i<first.length;i+=4) {
      const difference = Math.max(Math.abs(first[i]-second[i]),Math.abs(first[i+1]-second[i+1]),Math.abs(first[i+2]-second[i+2]));
      if (!difference) continue;
      pixels++;
      max = Math.max(max,difference);
      const x = (i/4)%1440, y = Math.floor(i/(4*1440));
      left = Math.min(left,x); right = Math.max(right,x);
      top = Math.min(top,y); bottom = Math.max(bottom,y);
    }
    return {pixels,max,...(pixels && {bounds:[left,top,right,bottom]})};
  },[a.toString('base64'),b.toString('base64')]);
  assert(changed ? delta.max>1 : delta.max<=1 && delta.pixels<1440*810*.0001, `${label}: ${JSON.stringify(delta)}`);
  return delta;
}

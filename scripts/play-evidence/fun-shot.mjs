import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { digest } from './measurements.mjs';

// Only a trusted driver names the crop and directory. No page mutation or path
// loading by the offline analyzer. Exclude changing HUD/numbers from the crop.
export async function sampleFunShot(page, { name, view, clip, dir }) {
  if (typeof name !== 'string' || !/^[\w-]+$/.test(name) || typeof view !== 'string' || !view.trim()) {
    throw new Error('需要独立截图名与机位标识');
  }
  const { x, y, width, height } = clip;
  if (![x, y, width, height].every(Number.isSafeInteger) || x < 0 || y < 0 || width < 16 || height < 9) {
    throw new Error('取景范围须为整数且不小于 16×9');
  }
  const png = await page.screenshot({ clip: { x, y, width, height }, scale: 'css', type: 'png' });
  const rgb = await page.evaluate(async ({ bytes, width, height }) => {
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob(bytes), c => c.charCodeAt(0))], { type: 'image/png' }));
    try {
      if (image.width !== width || image.height !== height) throw new Error('截图被裁切');
      const ctx = new OffscreenCanvas(16, 9).getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, 0, 0, 16, 9);
      const pixels = ctx.getImageData(0, 0, 16, 9).data;
      let grid = '';
      for (let i = 0; i < pixels.length; i++) if (i % 4 !== 3) grid += pixels[i].toString(16).padStart(2, '0');
      return grid;
    } finally { image.close(); }
  }, { bytes: png.toString('base64'), width, height });
  writeFileSync(join(dir, `${name}.png`), png, { flag: 'wx' });
  return { name, view: JSON.stringify([view, x, y, width, height]), sha256: digest(png), rgb };
}

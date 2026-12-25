// Render only a copy of the captured PNG in a blank, isolated page. No access
// to game DOM, labels, hit regions or simulation. Inputs stay in CSS pixels.
export async function pixelView(browser, mode) {
  if (!mode || mode === 'raw') return { render: png => png };
  const canvasPage = await browser.newPage();
  return {
    render: png => canvasPage.evaluate(async ({ png, zoom }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      const w = image.naturalWidth, h = image.naturalHeight;
      canvas.width = w * zoom;
      canvas.height = h * zoom;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.scale(zoom, zoom);
      ctx.drawImage(image, 0, 0);
      ctx.font = 'bold 11px monospace';
      ctx.lineWidth = 2.5;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#00131e';
      function label(value, x, y) {
        ctx.fillStyle = '#fff';
        ctx.strokeText(value, x, y);
        ctx.fillText(value, x, y);
      }
      for (let x = 0; x < w; x += 50) {
        ctx.fillStyle = x % 100 ? '#09354a38' : '#127baa70';
        ctx.fillRect(x, 0, 1, h);
        if (!(x % 100)) for (const y of [12, h - 4]) label(x, x + 2, y);
      }
      for (let y = 50; y < h; y += 50) {
        ctx.fillStyle = y % 100 ? '#09354a38' : '#127baa70';
        ctx.fillRect(0, y, w, 1);
        for (const x of [2, w - 24]) label(y, x, y - 2);
      }
      return canvas.toDataURL().split(',')[1];
    }, { png, zoom: mode === 'zoom' ? 2 : 1 }),
    close: () => canvasPage.close(),
  };
}

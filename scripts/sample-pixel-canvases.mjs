import { chromium, errors } from '@playwright/test';

// Runs only in the probe's new page. Never request a context ourselves: that would
// lock an uninitialized canvas to the first backend we happened to try.
function observeCanvases() {
  const records = new WeakMap();
  const stack = () => new Error().stack.split('\n').slice(3).map(line => line.trim().replace(/[?#][^\s)]*/g, ''));
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind) {
    const context = getContext.apply(this, arguments);
    if (context && !records.has(this)) records.set(this, { context: kind, createdAt: stack(), draw: null });
    return context;
  };
  function observe(type, methods) {
    if (!type) return;
    for (const method of methods) {
      const original = type.prototype[method];
      if (!original) continue;
      type.prototype[method] = function () {
        const result = original.apply(this, arguments);
        const record = records.get(this.canvas);
        if (record && !record.draw) record.draw = { method, stack: stack() };
        return result;
      };
    }
  }
  const draws = ['drawArrays', 'drawElements'];
  observe(window.WebGLRenderingContext, draws);
  observe(window.WebGL2RenderingContext, [...draws, 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements', 'blitFramebuffer']);
  observe(window.CanvasRenderingContext2D, ['drawImage', 'fillRect', 'strokeRect', 'putImageData', 'fill', 'stroke', 'fillText', 'strokeText']);
  observe(window.ImageBitmapRenderingContext, ['transferFromImageBitmap']);
  window.__gkPixelCanvases = selector => Array.from(document.querySelectorAll(selector)).flatMap(canvas => {
    if (!(canvas instanceof HTMLCanvasElement)) throw Error('Expected a canvas selector');
    const rect = canvas.getBoundingClientRect();
    if (!canvas.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || !rect.width || !rect.height ||
        rect.right <= 0 || rect.bottom <= 0 || rect.left >= innerWidth || rect.top >= innerHeight) return [];
    return [{ id: canvas.id, width: canvas.width, height: canvas.height,
      ...(records.get(canvas) ?? { context: null, draw: null }) }];
  });
}

export async function samplePixelCanvases(url, selector = 'canvas') {
  const channel = process.env.E2E_CHANNEL ?? 'msedge';
  const browser = await chromium.launch(channel === 'bundled' ? {} : { channel });
  try {
    const page = await browser.newPage();
    await page.addInitScript(observeCanvases);
    const response = await page.goto(url);
    if (response && !response.ok()) throw Error(`Page returned HTTP ${response.status()}`);
    try {
      await page.waitForFunction(css => window.__gkPixelCanvases(css).some(canvas => canvas.draw), selector, { timeout: 5000 });
    } catch (error) {
      if (!(error instanceof errors.TimeoutError)) throw error;
    }
    return await page.evaluate(css => window.__gkPixelCanvases(css), selector);
  } finally {
    await browser.close();
  }
}

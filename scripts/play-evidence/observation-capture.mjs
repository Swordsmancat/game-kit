import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { digest } from './measurements.mjs';

// This function runs in the tab. Never scroll, focus, reveal or dispatch DOM events.
function probe({ ids, point }) {
  const result = {};
  for (const id of ids) {
    const matches = document.querySelectorAll(`[data-testid="${CSS.escape(id)}"]`);
    const el = matches[0];
    if (matches.length !== 1) {
      result[id] = { status: el ? 'ambiguous' : 'missing' };
      continue;
    }
    const { x, y, width, height } = el.getBoundingClientRect();
    const box = { x, y, width, height };
    const enabled = !el.matches(':disabled') && !el.closest('[inert], [aria-disabled="true"]');
    const center = { x: Math.floor(x + width / 2), y: Math.floor(y + height / 2) };
    let status = 'visible';
    const blocked = [];
    if (!width || !height || !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) status = 'hidden';
    else if (x < 0 || y < 0 || x + width > innerWidth || y + height > innerHeight) status = 'clipped';
    else {
      const points = [point ?? center];
      for (const u of [0.2, 0.8]) for (const v of [0.25, 0.75]) points.push({ x: x + width * u, y: y + height * v });
      for (const p of points) {
        const hit = document.elementFromPoint(p.x, p.y);
        if (!el.contains(hit)) blocked.push({ ...p, by: hit?.closest('[data-testid]')?.dataset.testid ?? hit?.localName ?? null });
      }
      if (blocked.length) status = 'occluded';
    }
    result[id] = { box, center, enabled, status, blocked, text: el.innerText?.trim() };
  }
  return result;
}

export function observationDriver(recipe, side, baseline) {
  return {
    trial: { recipe: recipe.id, side },
    async play({ page, dir, script, shots }) {
      const first = page.getByTestId(recipe.samples[0].click);
      await first.first().waitFor({ state: 'attached', timeout: 3000 }).catch(error => {
        if (error.name !== 'TimeoutError') throw error;
      });
      const origin = await page.evaluate(async () => {
        await document.fonts.ready;
        return window.playEvidence.timestamp();
      });
      for (const [index, sample] of recipe.samples.entries()) {
        const { name, at, click, clickAt } = sample;
        const { enabled, feedback } = recipe.expect(name, side);
        const ids = Object.keys({ ...enabled, ...feedback });
        const ms = await page.evaluate(async due => {
          const now = window.playEvidence.timestamp;
          if (due > now()) await new Promise(resolve => setTimeout(resolve, due - now()));
          return now();
        }, origin + at);
        const targets = await page.evaluate(probe, { ids });
        const observation = await page.evaluate(recipe.read);
        const png = await page.screenshot({ scale: 'css' });
        const endMs = await page.evaluate(() => window.playEvidence.timestamp());
        writeFileSync(join(dir, name + '.png'), png, { flag: 'wx' });
        const shot = { name, ms, endMs, origin, sha256: digest(png), targets, ...observation };
        shots.push(shot);
        if (!click) continue;

        // Keep the same physical point and absolute deadlines even if a new layout moves the button.
        const point = baseline?.shots[index]?.input?.point ?? targets[click].center;
        const number = script.length + 1;
        script.push({ click, waitMs: clickAt - (script.at(-1)?.at ?? 0), at: clickAt, point });
        await page.evaluate(async ({ number, due }) => {
          const clock = window.playEvidence;
          await clock.arm({ number, waitMs: Math.max(0, due - clock.timestamp()) });
        }, { number, due: origin + clickAt });
        const target = (await page.evaluate(probe, { ids: [click], point }))[click];
        shot.input = { number, point, target };
        const canClick = point && target.status === 'visible' && target.enabled;
        if (canClick) await page.mouse.click(point.x, point.y);
        await page.evaluate(error => window.playEvidence.complete(error), canClick ? undefined : '目标不可点击');
        if (!canClick) break;
      }
    },
  };
}

// Decode CSS-pixel PNGs in an isolated blank tab. Neither project sees the other's images.
async function analyzePixels(frames) {
  const ctx = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
  let width, height;
  async function decode(base64) {
    const file = new Blob([Uint8Array.from(atob(base64), c => c.charCodeAt(0))], { type: 'image/png' });
    const bitmap = await createImageBitmap(file);
    try {
      if (!width) {
        ctx.canvas.width = width = bitmap.width;
        ctx.canvas.height = height = bitmap.height;
      }
      if (bitmap.width !== width || bitmap.height !== height) throw new Error('帧尺寸不同');
      ctx.drawImage(bitmap, 0, 0);
      return new Uint32Array(ctx.getImageData(0, 0, width, height).data.buffer);
    } finally { bitmap.close(); }
  }
  function diff(a, b, region) {
    if (!a || !b) return null;
    let changed = 0, inRegion = 0, left = width, right = -1, top = height, bottom = -1;
    for (let i = 0; i < a.length; i++) {
      if (a[i] === b[i]) continue;
      const x = i % width, y = Math.floor(i / width);
      changed++;
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
      if (region && x >= region.x && y >= region.y && x < region.x + region.width && y < region.y + region.height) inRegion++;
    }
    return { changed, inRegion: region ? inRegion : null, bounds: changed ? { left, top, right, bottom } : null };
  }
  const results = [];
  let previous = [];
  for (const { images, region, motionBoxes } of frames) {
    const current = [];
    for (const image of images) current.push(image ? await decode(image) : null);
    const motion = current.map((pixels, i) => diff(previous[i], pixels, motionBoxes[i]));
    results.push({ frame: diff(...current, region), motion,
      motionDelta: motion.every(Boolean) ? motion[1].changed - motion[0].changed : null });
    previous = current;
  }
  return results;
}

export async function comparePixels(browser, recipe, dirs, timelines) {
  const frames = recipe.samples.map(({ name, region, motionRegion }, i) => {
    const images = dirs.map((dir, side) => {
      const shot = timelines[side].shots[i];
      if (!shot) return null;
      const png = readFileSync(join(dir, name + '.png'));
      if (shot.name !== name || digest(png) !== shot.sha256) throw new Error(`截图不符 ${name}`);
      return png.toString('base64');
    });
    const motionBoxes = timelines.map(timeline => timeline.shots[i]?.targets[motionRegion]?.box);
    return { images, motionBoxes, region: timelines[1].shots[i]?.targets[region]?.box };
  });
  const page = await browser.newPage();
  try { return await page.evaluate(analyzePixels, frames); }
  finally { await page.close(); }
}

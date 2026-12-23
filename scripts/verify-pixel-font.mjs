// node scripts/verify-pixel-font.mjs --font test-results/pixel-font/fusion-pixel-12px-monospaced-zh_hans.otf.woff2
// Extract the zh_hans face, OFL.txt and LICENSES from the release below. No installed font is required.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';

const repo = resolve(import.meta.dirname, '..');
const output = join(repo, 'test-results/pixel-font');
const channel = process.env.E2E_CHANNEL ?? 'msedge';
const { values } = parseArgs({ options: { font: { type: 'string' } } });
const source = {
  version: '2026.11.10',
  url: 'https://github.com/TakWolf/fusion-pixel-font/releases/download/2026.11.10/fusion-pixel-font-12px-monospaced-otf.woff2-v2026.11.10.zip',
  archiveSha256: 'a7ac098e3515a8e0766a2e740000b9a10711252ca64c8e300983a3fbbaebd471',
  file: 'fusion-pixel-12px-monospaced-zh_hans.otf.woff2',
  sha256: '0e49529cca455fb1a2c3d7095a3e4f0478a9d43a52591d7d43c91658ae3ae5fd',
  license: 'OFL-1.1 (OFL.txt and LICENSES/ in archive)',
};
const fontPath = values.font ?? join(output, source.file);
assert(existsSync(fontPath), `Extract ${source.file}, OFL.txt and LICENSES/ from ${source.url} to ${output}, or pass --font <path>`);
const font = readFileSync(fontPath);
// A CSS family alias alone would also accept the wrong language, size or width variant.
assert.equal(createHash('sha256').update(font).digest('hex'), source.sha256, `Expected ${source.file} from ${source.url}`);
const pipeline = join(repo, 'tools/asset-pipelines');
const presetDir = join(pipeline, 'presets/dark-amber-pixel');
const biblePath = join(presetDir, 'visual-bible.json');
const preset = JSON.parse(readFileSync(biblePath, 'utf8'));
const { typography: type, palette_tokens: palette } = preset;
const family = '"Fusion Pixel 12px Monospaced SC"';
for (const stack of [type.display_font, type.body_font, type.mono_font]) assert.equal(stack.split(',')[0], family);
const sizes = [...new Set(Object.values(type.scale))];
assert(sizes.every(px => px >= 12 && px % 12 === 0));
const url = 'https://pixel-font.test/fusion.woff2';

mkdirSync(output, { recursive: true });
const themePath = join(output, 'theme.tokens.css');
execFileSync(process.env.PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3'), [
  join(pipeline, 'compile_visual_bible.py'), '--bible', biblePath, '--out-css', themePath,
]);
const theme = readFileSync(themePath, 'utf8');
const frame = readFileSync(join(presetDir, preset.ui_chrome.texture_uri)).toString('base64');
const bundle = await build({
  stdin: {
    resolveDir: repo,
    contents: `export { createGameHost } from '@game-kit/core';
      export { createUiCorePlugin } from '@game-kit/plugin-ui-core';
      export { createUiKitPlugin, UI_KIT_SERVICE } from '@game-kit/plugin-ui-kit';`,
  },
  tsconfig: join(repo, 'tsconfig.paths.json'),
  bundle: true, write: false, platform: 'browser', format: 'iife', globalName: 'Kit',
});
const sampleSelector = 'header span, article span, footer span, .gk-btn, .gk-meter-label, .gk-intent-badge span, .gk-preview-badge, .gk-icon-node-badge, .gk-icon-node-glyph';

function fixture() {
  const [night] = palette.bg_abyss.hex;
  const [bronze, gold, light] = palette.accent_amber.hex;
  return `<!doctype html><html lang="zh-Hans"><meta charset="utf-8"><style>
    ${theme}
    @font-face { font-family:${family}; src:url(${url}) }
    /* Only the comparison pair on the right omits 炉 (U+7089). */
    @font-face { font-family:Limited; src:url(${url}); unicode-range:U+0-7088,U+708A-10FFFF }
    body { margin:0; height:100vh; display:grid; place-items:center; color:var(--gk-ui-ink); background:${night};
      font:var(--gk-text-md)/32px var(--gk-font-body); font-synthesis:none; white-space:nowrap }
    main { width:80%; max-width:1368px; display:grid; gap:16px }
    header, footer, aside { display:flex; align-items:center; justify-content:space-between }
    aside { justify-content:start; gap:36px }
    aside > .gk-btn { margin-left:auto }
    header { padding-bottom:12px; border-bottom:2px solid ${bronze} }
    .display { font:var(--gk-text-lg)/48px var(--gk-font-display) }
    header .display { font-size:var(--gk-text-xl); line-height:64px; color:${light} }
    .mono { font-family:var(--gk-font-mono); color:${gold} }
    article > div { display:grid; grid-template-columns:1fr 168px 240px; align-items:center }
    article > div > button { justify-self:end }
    section { display:flex; flex-direction:column; align-items:start }
    footer { border-top:2px solid var(--gk-ui-border); padding-top:12px }
    footer .mono { font-size:var(--gk-text-xs); line-height:2 }
    footer div { display:flex; gap:18px; align-items:center }
    footer div span:nth-child(even) { font-size:var(--gk-text-lg); line-height:48px }
    .limited { font-family:${type.body_font.replace(family, 'Limited')} }
    @media (min-height:1000px) { main { gap:32px } article > div[data-chrome] { padding:32px } }
  </style><main>
    <header><span class="display">余火工坊</span><span class="mono">持有铁币：128</span></header>
    <article><section><span class="display">淬火长刃</span><span>连续命中3次，下一击伤害提升25%。</span></section><span class="mono">96铁币</span></article>
    <article><section><span class="display">熔金重锤</span><span>击碎护盾，震退周围的敌人。</span></section><span class="mono">180铁币</span></article>
    <article><section><span class="display">余烬护甲</span><span>每场战斗开始时，获得护盾（HP+30）。</span></section><span class="mono">Lv.02</span></article>
    <aside></aside>
    <footer><section><span>字形对照</span><span class="mono">铁币0123456789，攻击+25%！</span></section>
      <div><span>原字</span><span>熔炉</span><span>模拟缺字回退</span><span class="limited">熔炉</span></div></footer>
  </main></html>`;
}

async function mountKit() {
  const host = Kit.createGameHost({ appId: 'verify.pixel-font', storage: null, hostBridge: null })
    .use(Kit.createUiCorePlugin()).use(Kit.createUiKitPlugin({ chromeStyle: 'pixel-9slice' }));
  await host.start();
  const ui = host.require(Kit.UI_KIT_SERVICE);
  const main = document.querySelector('main');
  const onClick = () => { main.dataset.clicks = String(Number(main.dataset.clicks ?? 0) + 1); };
  const rows = [
    ['确认购买', 216, { variant: 'accent' }],
    ['铁币不足还差五十二枚请完成下一轮挑战', 136, { disabled: true }],
    ['已生效', 160, { pressed: true }],
  ];
  document.querySelectorAll('article').forEach((row, i) => {
    const [label, width, options] = rows[i];
    const action = ui.button({ onClick, ...options }, label);
    action.style.width = `${width}px`;
    row.append(ui.panel({}, ...row.children, action));
  });
  const icon = ui.iconNode({ id: 'blade', label: '刃', icon: '刃' });
  icon.patch({ level: 1, maxLevel: 4, visible: true, unlocked: true, cost: 96, currency: 128 });
  const back = ui.button({ onClick }, '返回工坊');
  back.style.width = '96px';
  document.querySelector('aside').append(
    ui.lagMeter({ max: 120, initial: 80 }).element,
    ui.intentBadge({ icon: '攻', value: 42, summary: '攻击' }),
    ui.previewOverlay([{ targetId: 'blade', field: '攻击', before: 3, after: 8 }]), icon.element, back,
  );

  const paper = ui.panel({ chrome: 'paper-card' }, ui.button({ onClick, chrome: 'bevel-cut' }, '普通'));
  const bare = ui.panel(undefined, ui.button({ onClick }, '无贴图'));
  bare.style.setProperty('--gk-ui-frame-image', 'initial');
  bare.style.setProperty('--gk-ui-frame-width', 'initial');
  main.append(paper, bare);
  for (const [node, chrome] of [[paper, 'paper-card'], [paper.firstChild, 'bevel-cut'], [bare, 'pixel-9slice'], [bare.firstChild, 'pixel-9slice']]) {
    const style = getComputedStyle(node);
    if (node.dataset.chrome !== chrome || style.borderImageSource !== 'none' || style.borderStyle !== 'solid') {
      throw new Error(`Unexpected fallback for ${chrome}`);
    }
  }
  paper.remove();
  bare.remove();
  await document.fonts.ready;
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

// Compare the painted result with the source, including every opaque corner pixel.
// Each stretched strip in the reference frame has constant colour along its long axis.
async function checkFrames({ frame, screenshot, dpr }) {
  const [source, screen] = await Promise.all([frame, screenshot].map(async data => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    return ctx.getImageData(0, 0, image.width, image.height);
  }));
  if (source.width !== 17 || source.height !== 17) throw new Error('Unexpected frame dimensions');
  const positions = (length, start, end) => Array.from({ length }, (_, i) =>
    i < start ? i : i >= length - end ? 17 - length + i : start);
  return Array.from(document.querySelectorAll('article:first-of-type .gk-panel, article:first-of-type .gk-btn, aside .gk-btn'), node => {
    const style = getComputedStyle(node);
    if (node.dataset.chrome !== 'pixel-9slice' || style.borderImageSlice.replace('fill', '').trim() !== '4 5 6 7' ||
        style.borderWidth !== '4px 5px 6px 7px' || style.borderImageRepeat !== 'stretch') {
      throw new Error(`Incorrect nine-slice layout for ${node.className}`);
    }
    const { x, y, width, height } = node.getBoundingClientRect();
    if (![x, y, width, height].every(Number.isInteger)) throw new Error(`Off-grid frame ${node.className}`);
    const xs = positions(width, 7, 5);
    const ys = positions(height, 4, 6);
    // Skip the transparent interior occupied by live text and child controls.
    let compared = 0;
    for (let j = 0; j < height; j++) {
      for (let i = 0; i < width; i++) {
        if (i === 7 && j >= 4 && j < height - 6) i = width - 5;
        const src = (ys[j] * source.width + xs[i]) * 4;
        if (source.data[src + 3] !== 255) continue;
        const dest = ((y + j) * screen.width + x + i) * dpr * 4;
        for (let c = 0; c < 3; c++) {
          if (source.data[src + c] !== screen.data[dest + c]) {
            throw new Error(`${node.className} ${width}×${height}: frame mismatch at ${i},${j} from ${xs[i]},${ys[j]}`);
          }
        }
        compared++;
      }
    }
    return { control: node.className, width, height, compared };
  });
}

async function verify(browser, width, height, dpr) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr });
  try {
    await page.route(url, route => route.fulfill({ contentType: 'font/woff2', body: font, headers: { 'Access-Control-Allow-Origin': '*' } }));
    await page.setContent(fixture());
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    await page.evaluate(mountKit);
    await page.keyboard.press('Tab');
    const samples = await page.evaluate(selector => {
      const focus = document.querySelector('article:first-of-type .gk-btn:focus-visible');
      if (!focus || getComputedStyle(focus).outlineStyle === 'none') throw new Error('Missing keyboard focus');
      const long = document.querySelector('.gk-btn:disabled');
      const range = document.createRange();
      range.selectNodeContents(long);
      if (range.getClientRects().length < 2 || getComputedStyle(long).fontSize !== '12px' ||
          getComputedStyle(document.querySelector('aside .gk-btn')).fontSize !== '12px') {
        throw new Error('Expected whole-cell shrinking and multiline Chinese at the minimum');
      }
      return Array.from(document.querySelectorAll(selector), node => {
        const { x, y, right, bottom } = node.getBoundingClientRect();
        const { fontSize, fontFamily } = getComputedStyle(node);
        if (x < 0 || y < 0 || right > innerWidth || bottom > innerHeight || node.scrollWidth > node.clientWidth || node.scrollHeight > node.clientHeight) {
          throw new Error(`Clipped sample: ${node.textContent}`);
        }
        if (!Number.isInteger(x) || !Number.isInteger(y)) throw new Error(`Off grid: ${node.textContent} at ${x},${y}`);
        return { text: node.textContent, x, y, px: parseFloat(fontSize), fontFamily, limited: node.classList.contains('limited') };
      });
    }, sampleSelector);
    assert.deepEqual(new Set(samples.map(s => s.px)), new Set(sizes));
    assert.equal(samples.filter(s => s.limited).length, 1);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const { root } = await cdp.send('DOM.getDocument');
    const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: sampleSelector });
    assert.equal(nodeIds.length, samples.length);
    for (const [i, nodeId] of nodeIds.entries()) {
      const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
      const sample = samples[i];
      sample.fonts = fonts;
      const custom = fonts.filter(f => f.isCustomFont);
      const native = fonts.filter(f => !f.isCustomFont);
      const detail = JSON.stringify(sample);
      assert.equal(custom.length, 1, detail);
      assert.equal(custom[0].postScriptName, 'Fusion-Pixel-12px-Mono-zh-Hans-Regular', detail);
      assert.equal(custom[0].glyphCount, [...sample.text].length - Number(sample.limited), detail);
      assert.equal(native.length, Number(sample.limited), detail);
      if (sample.limited) assert.equal(native[0].glyphCount, 1, detail);
    }
    const screenshot = `${width}x${height}-dpr${dpr}.png`;
    const png = await page.screenshot({ path: join(output, screenshot) });
    assert.equal(png.readUInt32BE(16), width * dpr);
    assert.equal(png.readUInt32BE(20), height * dpr);
    const frames = await page.evaluate(checkFrames, { frame, screenshot: png.toString('base64'), dpr });
    assert.equal(frames.length, 3);
    const buy = page.locator('article:first-of-type .gk-btn');
    const disabled = page.locator('.gk-btn:disabled');
    const selected = page.locator('.gk-btn[aria-pressed="true"]');
    const state = node => getComputedStyle(node).filter;
    const clicks = () => page.locator('main').getAttribute('data-clicks');
    assert.equal(await clicks(), null, 'Tab focus must not activate a purchase');
    await page.keyboard.press('Enter');
    assert.equal(await clicks(), '1', 'One Enter press must activate once');
    await page.keyboard.press('Tab');
    assert(await selected.evaluate(node => node.matches(':focus-visible')), 'Tab must skip the disabled button');
    assert.equal(await selected.evaluate(state), 'brightness(0.8)');
    assert.equal(await buy.evaluate(state), 'none');
    await buy.hover();
    assert.equal(await buy.evaluate(state), 'brightness(1.2)');
    await page.mouse.down();
    assert.equal(await buy.evaluate(state), 'brightness(0.8)');
    assert.equal(await clicks(), '1', 'Focus, hover and pointer down must not activate');
    await page.mouse.up();
    assert.equal(await clicks(), '2', 'One pointer click must activate once');
    await disabled.click({ force: true });
    assert.equal(await disabled.evaluate(state), 'none');
    assert(await disabled.evaluate(node => Number(getComputedStyle(node).opacity) < 1));
    assert.equal(await clicks(), '2', 'Disabled controls must ignore pointer clicks');
    return { width, height, dpr, screenshot, samples, frames };
  } finally {
    await page.close();
  }
}

const browser = await chromium.launch(channel === 'bundled' ? {} : { channel });
try {
  const runs = [];
  for (const [width, height] of [[1280, 720], [1920, 1080]]) {
    for (const dpr of [1, 2]) runs.push(await verify(browser, width, height, dpr));
  }
  const report = { channel, version: browser.version(), source, preset: preset.preset, typography: type, runs };
  writeFileSync(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ channel, version: report.version, output, screenshots: runs.map(r => r.screenshot) }));
} finally {
  await browser.close();
}

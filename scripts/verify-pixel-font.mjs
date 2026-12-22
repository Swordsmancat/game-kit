// node scripts/verify-pixel-font.mjs --font test-results/pixel-font/fusion-pixel-12px-monospaced-zh_hans.otf.woff2
// Extract the zh_hans face, OFL.txt and LICENSES from the release below. No installed font is required.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';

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
const preset = JSON.parse(readFileSync(join(repo, 'tools/asset-pipelines/presets/dark-amber-pixel/visual-bible.json'), 'utf8'));
const { typography: type, palette_tokens: palette } = preset;
const family = '"Fusion Pixel 12px Monospaced SC"';
for (const stack of [type.display_font, type.body_font, type.mono_font]) assert.equal(stack.split(',')[0], family);
const sizes = [...new Set(Object.values(type.scale))];
assert(sizes.every(px => px >= 12 && px % 12 === 0));
const url = 'https://pixel-font.test/fusion.woff2';

function fixture() {
  const { xs, md, lg, xl } = type.scale;
  const [night, dark] = palette.bg_abyss.hex;
  const [stone, raised] = palette.surface_stone.hex;
  const [ink, muted] = palette.ink_parchment.hex;
  const [bronze, gold, light] = palette.accent_amber.hex;
  const edge = palette.border_iron.hex[0];
  return `<!doctype html><html lang="zh-Hans"><meta charset="utf-8"><style>
    @font-face { font-family:${family}; src:url(${url}) }
    /* Only the comparison pair on the right omits 炉 (U+7089). */
    @font-face { font-family:Limited; src:url(${url}); unicode-range:U+0-7088,U+708A-10FFFF }
    body { margin:0; height:100vh; display:grid; place-items:center; color:${ink}; background:${night};
      font:${md}px/32px ${type.body_font}; font-synthesis:none; white-space:nowrap }
    main { width:80%; max-width:1368px }
    header, footer, section { display:flex; align-items:center; justify-content:space-between }
    header { padding-bottom:24px; border-bottom:3px solid ${bronze}; margin-bottom:24px }
    .display { font:${lg}px/48px ${type.display_font} }
    header .display { font-size:${xl}px; line-height:64px; color:${light} }
    .mono { font-family:${type.mono_font}; color:${gold} }
    button { appearance:none; font:inherit; text-align:left; color:inherit; background:${stone};
      display:grid; grid-template-columns:1fr 6em 6em; align-items:center; gap:24px;
      border:none; border-left:6px solid ${edge}; padding:24px 30px; width:100%; margin:12px 0 }
    section { flex-direction:column; align-items:start; gap:8px }
    button > span { text-align:right }
    button:focus { outline:3px solid ${gold}; background:${raised}; border-color:${gold} }
    button:focus > span:last-child { background:${gold}; color:${night}; padding:12px; text-align:center }
    button:disabled { color:${muted} }
    button:disabled .mono { color:inherit }
    button:disabled > span:last-child { color:${palette.alert_crimson.hex[1]} }
    button[aria-pressed=true] { border-color:${palette.fx_teal.hex[0]} }
    button[aria-pressed=true] > span { color:${palette.fx_teal.hex[1]} }
    footer { border-top:3px solid ${edge}; margin-top:24px; padding-top:18px; color:${muted} }
    footer .mono { font-size:${xs}px; line-height:2; color:${ink} }
    footer div { display:flex; gap:18px; align-items:center }
    footer div span:nth-child(even) { color:${ink}; font-size:${lg}px; line-height:48px }
    .limited { font-family:${type.body_font.replace(family, 'Limited')} }
    @media (min-height:1000px) { button { padding:42px; margin:24px 0 } header,footer { padding-block:36px } }
  </style><main>
    <header><span class="display">余火工坊</span><span class="mono">持有铁币：128</span></header>
    <button><section><span class="display">淬火长刃</span><span>连续命中3次，下一击伤害提升25%。</span></section>
      <span class="mono">96铁币</span><span>确认购买</span></button>
    <button disabled><section><span class="display">熔金重锤</span><span>击碎护盾，震退周围的敌人。</span></section>
      <span class="mono">180铁币</span><span>还差52枚</span></button>
    <button aria-pressed="true"><section><span class="display">余烬护甲</span><span>每场战斗开始时，获得护盾（HP+30）。</span></section>
      <span class="mono">Lv.02</span><span>已生效</span></button>
    <footer><section><span>字形对照</span><span class="mono">铁币0123456789，攻击+25%！</span></section>
      <div><span>原字</span><span>熔炉</span><span>模拟缺字回退</span><span class="limited">熔炉</span></div></footer>
  </main></html>`;
}

async function verify(browser, width, height, dpr) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr });
  try {
    await page.route(url, route => route.fulfill({ contentType: 'font/woff2', body: font, headers: { 'Access-Control-Allow-Origin': '*' } }));
    await page.setContent(fixture());
    await page.keyboard.press('Tab');
    const samples = await page.evaluate(async () => {
      await document.fonts.ready;
      if (!document.querySelector('button:first-of-type:focus-visible')) throw new Error('Missing keyboard focus');
      return Array.from(document.querySelectorAll('span'), node => {
        const { x, y, right, bottom } = node.getBoundingClientRect();
        const { fontSize, fontFamily } = getComputedStyle(node);
        if (x < 0 || y < 0 || right > innerWidth || bottom > innerHeight || node.scrollWidth > node.clientWidth) {
          throw new Error(`Clipped sample: ${node.textContent}`);
        }
        if (!Number.isInteger(x) || !Number.isInteger(y)) throw new Error(`Off grid: ${node.textContent} at ${x},${y}`);
        return { text: node.textContent, x, y, px: parseFloat(fontSize), fontFamily, limited: node.classList.contains('limited') };
      });
    });
    assert.deepEqual(new Set(samples.map(s => s.px)), new Set(sizes));
    assert.equal(samples.filter(s => s.limited).length, 1);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const { root } = await cdp.send('DOM.getDocument');
    const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: 'span' });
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
    return { width, height, dpr, screenshot, samples };
  } finally {
    await page.close();
  }
}

mkdirSync(output, { recursive: true });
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

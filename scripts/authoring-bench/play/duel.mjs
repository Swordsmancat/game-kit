import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildSync } from 'esbuild';
import { checkButton, click, frame, inspect } from './browser.mjs';
import { expected, power } from './rules.mjs';

function standalone(project, directory) {
  const source = name => readFileSync(join(project, name), 'utf8');
  const bundled = buildSync({ entryPoints: [join(project, 'src/main.mjs')], bundle: true, write: false, format: 'iife' });
  const html = source('index.html')
    .replace('<link rel="stylesheet" href="./src/style.css">', () => `<style>${source('src/style.css')}</style>`)
    .replace('<script type="module" src="./src/main.mjs"></script>', () => `<script>${bundled.outputFiles[0].text}</script>`);
  const path = join(directory, 'combat.html');
  writeFileSync(path, html, { flag: 'wx' });
  return path;
}

async function verify(page, route) {
  const values = expected(route);
  values.power = power(values);
  const buttons = ['#catch', '#reflect', '#reset'];
  const boxes = await inspect(page, [...Object.keys(values).map(id => '#' + id), ...buttons]);
  for (const [key, value] of Object.entries(values)) {
    const box = boxes['#' + key];
    assert.ok(box.visible && box.size >= 12, `${key} illegible after ${route}`);
    assert.equal(box.text, String(value), `Unexpected ${key} after ${route || 'start'}`);
  }
  for (const selector of buttons) {
    const box = boxes[selector];
    assert.ok(box.text.length && box.visible, `Missing action ${selector}`);
    const disabled = selector !== '#reset' && (values.status !== '战斗' || selector === '#reflect' && values.charge === 0);
    assert.equal(box.disabled, disabled, `${selector} disabled after ${route || 'start'}`);
    if (!disabled) checkButton(selector, box);
  }
  return values;
}

async function replay(page, directory, width, route) {
  const frames = [];
  await click(page, '#reset');
  await verify(page, '');
  let prefix = '', result;
  for (const letter of route) {
    await click(page, letter === 'C' ? '#catch' : '#reflect');
    prefix += letter;
    result = await verify(page, prefix);
    if (prefix === 'CRCC' || prefix === route) frames.push(await frame(page, directory, `${width}-${route}-${prefix.length}`));
  }
  await click(page, '#reset');
  await verify(page, '');
  return { route, result, frames };
}

export async function duel(page, project, directory, fixed) {
  const runs = [];
  let ruleLoaded = false;
  page.on('response', response => {
    if (new URL(response.url()).pathname === '/src/core/combat.mjs' && response.ok()) ruleLoaded = true;
  });
  for (const [width, height] of [[1120, 730], [360, 740]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    const start = await frame(page, directory, `${width}-start`);
    await verify(page, '');
    assert.ok(ruleLoaded, 'Expected the browser to load src/core/combat.mjs');
    const routes = [];
    for (const route of ['CRCCR', 'CCCCC', 'CCRCCCR', 'CRCRCR', 'CCCRCRC']) {
      routes.push(await replay(page, directory, width, route));
    }
    await click(page, '#catch');
    await verify(page, 'C');
    await click(page, '#reset');
    await verify(page, '');
    await page.reload();
    await verify(page, '');
    runs.push({ width, height, start, routes });
  }
  if (!fixed) return { runs };
  const path = standalone(project, directory);
  await page.setViewportSize({ width: 820, height: 660 });
  await page.goto(pathToFileURL(path).href);
  await verify(page, '');
  const offline = await replay(page, directory, 820, 'CRCCR');
  return { runs, standalone: path, offline };
}

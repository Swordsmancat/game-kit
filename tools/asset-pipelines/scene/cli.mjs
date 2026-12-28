import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import P from '../vendor/codixel/core/pixel.js';
import { writeSceneDocument } from './aseprite.mjs';
import { composeScenes } from './compose.mjs';
import { renderSceneViewer } from './viewer.mjs';

const example = fileURLToPath(new URL('./examples/tidemill/', import.meta.url));
const usage = `Usage: pxl scene <scene.mjs> [--bible visual-bible.json] [--out NEW_DIR]
       pxl scene --example tidemill [--out NEW_DIR | --init NEW_DIR]
--init copies editable example sources only. Scene modules run as trusted Node.js code.
By default, each build goes to a fresh folder under .local/pxl-previews/.`;

function exportScene(root, scene) {
  const { title, width, height, materials, themes, sun, water, lights } = scene;
  if (typeof title !== 'string' || !title.trim()) throw new Error('Scene needs a title');
  const manifest = { title, width, height, materials, themes, sun, water, lights, frames: [] };
  const pngs = new Map();
  function save(path, image) {
    if (!pngs.has(path)) {
      const file = join(root, path);
      mkdirSync(dirname(file), { recursive: true });
      const bytes = P.png(image);
      writeFileSync(file, bytes);
      pngs.set(path, bytes);
    }
    return path;
  }
  for (const { theme, variant, base, lit, nodes, images, layers, masks } of composeScenes(scene)) {
    const folder = `frames/${theme}/${variant}`;
    const raw = save(`${folder}/base.png`, base);
    const source = `${folder}/scene.aseprite`;
    writeSceneDocument(join(root, source), { width, height, layers, expected: base });
    manifest.frames.push({
      theme, variant, base: raw, lit: save(`${folder}/lit.png`, lit), source,
      masks: Object.fromEntries(Object.entries(masks).map(([name, mask]) => [name, save(`${folder}/masks/${name}.png`, mask)])),
      layers: Array.from(nodes.values(), node => ({
        ...node, png: save(`parts/${theme}/${node.part}.png`, images.get(node.part)),
      })),
    });
  }
  writeFileSync(join(root, 'scene.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(join(root, 'preview.html'), renderSceneViewer(manifest, pngs));
  return manifest.frames.length;
}

export async function runScene(args, previewRoot) {
  const string = { type: 'string' };
  const { values, positionals } = parseArgs({
    args, allowPositionals: true,
    options: { example: string, init: string, out: string, bible: string, help: { type: 'boolean', short: 'h' } },
  });
  if (values.help) return console.log(usage);
  const builtin = values.example === 'tidemill';
  if ((values.example !== undefined && !builtin) || positionals.length !== (builtin ? 0 : 1) ||
      (values.init !== undefined && (!builtin || values.out !== undefined || !values.init)) ||
      (builtin && values.bible !== undefined)) throw new Error(usage);

  const output = resolve(values.init ?? values.out ?? join(previewRoot, `scene-${Date.now()}`));
  if (existsSync(output)) throw new Error(`Refusing to overwrite existing scene directory: ${output}`);
  mkdirSync(dirname(output), { recursive: true });
  const stage = mkdtempSync(join(dirname(output), '.pxl-scene-'));
  try {
    let count;
    if (values.init) {
      cpSync(example, stage, { recursive: true });
    } else {
      const path = builtin ? join(example, 'scene.mjs') : resolve(positionals[0]);
      const { default: recipe } = await import(pathToFileURL(path).href);
      if (typeof recipe !== 'function') throw new Error('Expected a scene module exporting a default function');
      const bible = values.bible !== undefined ? JSON.parse(readFileSync(values.bible, 'utf8')) : undefined;
      count = exportScene(stage, await recipe({ P, bible }));
    }
    renameSync(stage, output);
    console.log(values.init ? `[pxl:scene] Source: ${join(output, 'scene.mjs')}`
      : `[pxl:scene] ${count} frame(s), layered readback verified: ${join(output, 'preview.html')}`);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

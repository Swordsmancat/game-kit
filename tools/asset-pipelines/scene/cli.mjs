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
       Add --select lamp-edit.json --out NEW_DIR to preview, or --edits selection.json --out NEW_DIR to apply.
--init copies editable example sources only. Scene modules run as trusted Node.js code.
By default, each build goes to a fresh folder under .local/pxl-previews/.`;

function exportScene(root, scene, edit, digest) {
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
  for (const frame of composeScenes(scene)) {
    const { theme, variant, base, lit, nodes, images, layers, masks } = frame;
    const folder = `frames/${theme}/${variant}`;
    const target = theme === edit?.period ? edit.frame(frame) : undefined;
    if (target) save(`${folder}/selection.png`, target.marked);
    if (target?.proposal) save(`${folder}/proposal.png`, target.proposal);
    const raw = save(`${folder}/base.png`, base);
    const source = `${folder}/scene.aseprite`;
    writeSceneDocument(join(root, source), { width, height, layers, expected: base });
    manifest.frames.push({
      theme, variant, base: raw, lit: save(`${folder}/lit.png`, target?.image ?? lit), source,
      masks: Object.fromEntries(Object.entries(masks).map(([name, mask]) => [name, save(`${folder}/masks/${name}.png`, mask)])),
      layers: Array.from(nodes.values(), node => ({
        ...node, png: save(`parts/${theme}/${node.part}.png`, images.get(node.part)),
      })),
    });
  }
  const ticket = edit?.finish(manifest, pngs);
  const json = `${JSON.stringify(manifest, null, 2)}\n`;
  writeFileSync(join(root, 'scene.json'), json);
  if (ticket) {
    writeFileSync(join(root, 'selection.json'), `${JSON.stringify(ticket, null, 2)}\n`);
    if (edit.apply) {
      const receipt = { version: 'pxl-scene/receipt-v1', selection: ticket.digest, scene: digest(json),
        period: edit.period, field: 'color', indices: ticket.views[0].yes, color: ticket.recipe.color };
      writeFileSync(join(root, 'receipt.json'), `${JSON.stringify(receipt, null, 2)}\n`);
    }
  }
  writeFileSync(join(root, 'preview.html'), renderSceneViewer(manifest, pngs, ticket, edit?.apply));
  return manifest.frames.length;
}

export async function runScene(args, previewRoot) {
  const string = { type: 'string' };
  const { values, positionals } = parseArgs({
    args, allowPositionals: true,
    options: { example: string, init: string, out: string, bible: string, select: string, edits: string, help: { type: 'boolean', short: 'h' } },
  });
  if (values.help) return console.log(usage);
  const builtin = values.example === 'tidemill';
  const selection = values.select ?? values.edits;
  if (selection !== undefined && (!selection || !values.out || values.init !== undefined ||
      (values.select !== undefined && values.edits !== undefined))) throw new Error(usage);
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
      const url = pathToFileURL(path);
      const bibleText = values.bible !== undefined ? readFileSync(values.bible, 'utf8') : undefined;
      const { digest } = selection ? await import('../selection/scene-view.mjs') : {};
      const revision = selection && digest(JSON.stringify([digest(readFileSync(path)), bibleText]));
      if (revision) url.searchParams.set('revision', revision);
      const { default: recipe } = await import(url.href);
      if (typeof recipe !== 'function') throw new Error('Expected a scene module exporting a default function');
      const scene = await recipe({ P, bible: bibleText === undefined ? undefined : JSON.parse(bibleText) });
      const edit = selection && (await import('./selection.mjs')).lightEdit(
        scene, JSON.parse(readFileSync(selection, 'utf8')), values.edits !== undefined, revision);
      count = exportScene(stage, scene, edit, digest);
    }
    renameSync(stage, output);
    console.log(values.init ? `[pxl:scene] Source: ${join(output, 'scene.mjs')}`
      : `[pxl:scene] ${count} frame(s), layered readback verified: ${join(output, 'preview.html')}`);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

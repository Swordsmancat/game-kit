#!/usr/bin/env node
/**
 * Unified `game-kit` CLI for browsing, authoring, previewing, checking, and exporting `pixelfx` effects.
 *
 * Subcommands:
 *   list   [words...]                           Search the 244-effect MIT library
 *   render <id|file> [--bible ...] [--gif ...]  Render contact.png into `.local/pixelfx-records/`
 *   act    <id> [--gif] [--mp4] [--sheet]       Render consecutive 12fps character act frames
 *   new    <name> [--project <dir>] [--loop]    Scaffold a portable custom effect
 *   verify --provenance <path> [--file <path>]  Inspect or explicitly re-export a trusted effect
 *   check  <id|file...>                         Run quality gates (overflow, empty end, loop seam, seeded RNG, <2ms)
 *   export ...                                  Dual-plane offline sprite sheet + manifest + provenance exporter
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, parse } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { extractBibleRamp, runExportCli } from './export_pixelfx.mjs';
import { importEffect, installAuthoringCore, projectPath, projectRoot, REPO_ROOT, VENDOR_DIR } from './pixelfx_project.mjs';

function runVendorTool(toolName, args) {
  const toolPath = join(VENDOR_DIR, 'tools', `${toolName}.mjs`);
  const res = spawnSync(process.execPath, [toolPath, ...args], {
    cwd: VENDOR_DIR,
    stdio: 'inherit',
  });
  process.exit(res.status ?? 1);
}

async function renderCustomFile(filePath, flags, root) {
  const fxlib = await import(pathToFileURL(join(VENDOR_DIR, 'tools', 'lib', 'fxlib.mjs')).href);
  const absFile = projectPath(root, filePath);
  if (!existsSync(absFile)) throw new Error(`Custom effect file not found: ${absFile}`);
  const mod = await importEffect(absFile, root);
  const slug = parse(absFile).name;
  const fx = { id: `custom/${slug}`, file: absFile, mod, meta: mod.meta };

  const userOpts = flags.options;

  const r = fxlib.renderFrames(fx, {
    fps: flags.fps ? Number(flags.fps) : undefined,
    seed: flags.seed ? Number(flags.seed) : undefined,
    bg: flags.bg,
    actor: flags['no-actor'] ? false : undefined,
    options: Object.keys(userOpts).length ? userOpts : undefined,
  });

  const dir = projectPath(root, join(flags.out, 'custom', slug));
  for (const name of ['contact.png', 'anim.gif', 'anim.mp4']) projectPath(root, join(dir, name));
  const made = [];
  made.push(
    fxlib.save(
      join(dir, 'contact.png'),
      fxlib.contactSheet(fx, r, {
        max: flags.all ? 400 : Number(flags.max ?? 16),
        zoom: flags.zoom ? Number(flags.zoom) : undefined,
      }),
    ),
  );
  const k = Number(flags.scale ?? Math.max(2, Math.min(8, Math.floor(480 / Math.max(r.w, r.h)))));
  const loops = Number(flags.loops ?? (fx.meta.loop ? 2 : 1));
  if (flags.gif && fxlib.writeVideo(join(dir, 'anim.gif'), r, k, { loops })) {
    made.push(join(dir, 'anim.gif'));
  }
  if (flags.mp4 && fxlib.writeVideo(join(dir, 'anim.mp4'), r, k, { loops: Math.max(loops, fx.meta.loop ? 3 : 1) })) {
    made.push(join(dir, 'anim.mp4'));
  }
  console.log(`custom/${slug}  ${r.n} frames  ->  ${made.join('  ')}`);
}

async function checkCustomFile(filePath, root) {
  const core = await import(pathToFileURL(join(VENDOR_DIR, 'src', 'core', 'index.js')).href);
  const absFile = projectPath(root, filePath);
  if (!existsSync(absFile)) throw new Error(`Custom effect file not found: ${absFile}`);
  const src = readFileSync(absFile, 'utf8');
  const mod = await importEffect(absFile, root);
  const meta = mod.meta;
  const errs = [];
  const warns = [];

  if (!meta) errs.push('meta export missing');
  if (/\bMath\.random\s*\(/.test(src)) errs.push('uses Math.random() — use seeded Rng from pixelfx core');
  if (!meta?.name) errs.push('meta.name missing');
  if (!meta?.desc || String(meta.desc).length < 12) errs.push('meta.desc missing or too short (<12 chars)');
  if (!Array.isArray(meta?.tags) || meta.tags.length === 0) errs.push('meta.tags missing');
  if (!Array.isArray(meta?.size) || meta.size.length !== 2) errs.push('meta.size must be [w, h]');
  if (!Array.isArray(meta?.origin) || meta.origin.length !== 2) errs.push('meta.origin must be [ox, oy]');

  if (errs.length === 0) {
    const [w, h] = meta.size;
    const [ox, oy] = meta.origin;
    const margin = 24;
    const frame = core.createFrame(w + margin * 2, h + margin * 2);
    const fps = Number(meta.fps ?? 24);
    const duration = Number(meta.duration ?? 1);
    const totalFrames = Math.max(1, Math.round(duration * fps));
    const inst = core.createFx(mod, { x: ox + margin, y: oy + margin, seed: 1, actor: null });

    let spilled = 0;
    let maxMs = 0;
    let nonEmptyFrames = 0;
    let lastPixels = 0;

    for (let i = 0; i < totalFrames; i += 1) {
      if (i > 0) inst.update(1 / fps);
      core.clearFrame(frame);
      const t0 = performance.now();
      inst.draw(frame);
      const elapsed = performance.now() - t0;
      if (elapsed > maxMs) maxMs = elapsed;

      let inside = 0;
      for (let y = 0; y < frame.h; y += 1) {
        const outY = y < margin || y >= margin + h;
        for (let x = 0; x < frame.w; x += 1) {
          const idx = y * frame.w + x;
          const visible = (frame.color[idx] >>> 24) > 0 || (frame.light[idx] & 0xffffff) !== 0;
          if (!visible) continue;
          if (outY || x < margin || x >= margin + w) spilled += 1;
          else inside += 1;
        }
      }
      if (inside > 0) nonEmptyFrames += 1;
      lastPixels = inside;
    }

    if (nonEmptyFrames === 0) errs.push('effect drew 0 visible pixels across its duration');
    if (spilled > 0) warns.push(`${spilled} pixel(s) spilled outside meta.size [${w}x${h}]`);
    if (!meta.loop && lastPixels > Math.max(8, Math.floor(w * h * 0.01))) {
      warns.push(`one-shot does not end clean (${lastPixels} pixels still visible on final frame)`);
    }
    if (maxMs > 2.5) warns.push(`slow frame detected: ${maxMs.toFixed(2)} ms (target <= 2.0 ms)`);
  }

  if (errs.length > 0) {
    console.error(`FAIL  ${filePath}`);
    for (const e of errs) console.error(`  error: ${e}`);
    for (const w of warns) console.error(`  warn:  ${w}`);
    return false;
  }
  console.log(`ok    ${filePath}${warns.length ? ` (${warns.length} warning(s))` : ''}`);
  for (const w of warns) console.log(`  warn:  ${w}`);
  return true;
}

function scaffoldGameEffect(targetName, root, isLoop) {
  const cleanSlug = targetName.includes('/') ? targetName.split('/').pop() : targetName;
  if (!cleanSlug || !/^[a-z][a-z0-9-]*$/.test(cleanSlug)) {
    throw new Error(`Invalid effect slug "${targetName}". Use kebab-case (e.g. ember-slash).`);
  }
  const gameName = basename(root).replace(/[^a-z0-9-]+/gi, '-') || 'project';
  const outDir = projectPath(root, 'art/pixelfx');
  const outFile = projectPath(root, join(outDir, `${cleanSlug}.js`));
  if (existsSync(outFile)) {
    throw new Error(`Effect file already exists: ${outFile}`);
  }
  const coreRel = installAuthoringCore(root, outDir);
  const title = cleanSlug
    .split('-')
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ');

  const template = `// Project-local pixelfx effect. Keep the adjacent pinned core and license notices with this file.
// Preview: npm run gk:pixelfx -- render --project . art/pixelfx/${cleanSlug}.js
// Check:   npm run gk:pixelfx -- check --project . art/pixelfx/${cleanSlug}.js
// Export:  npm run gk:pixelfx -- export --project . --file art/pixelfx/${cleanSlug}.js --license "$PROJECT_LICENSE" --out-dir src/assets/vfx --provenance assets/asset-provenance.json

import { PAL, Rng, at, ease, seg, hex, clamp } from '${coreRel}';

export const meta = {
  name: '${title}',
  desc: 'Custom ${isLoop ? 'looping' : 'one-shot'} pixel VFX for ${gameName}; refine silhouette, light, and decay over 3+ render passes.',
  tags: ['${gameName}', '${isLoop ? 'loop' : 'burst'}'],
  size: [96, 96],
  origin: [48, 48],
  duration: ${isLoop ? 1.2 : 0.65},
  loop: ${isLoop ? 'true' : 'false'},
  fps: 24,
  options: {
    palette: PAL.fire,
    size: 1,
  },
};

export function draw(p, t, o) {
  const ramp = o.palette.map(hex);
  const scale = o.size ?? 1;
  const rng = new Rng((o.seed ?? 1) * 101 + 17);
  const u = clamp(t / meta.duration);
  const burst = ${isLoop ? '0.65 + 0.35 * Math.sin(u * Math.PI * 2)' : 'ease.outExpo(seg(u, 0, 0.28)) * (1 - ease.inQuad(seg(u, 0.32, 1)))'};
  const r = (10 + 18 * burst) * scale;

  // Soft additive glow pool + crisp hot core
  p.glow(0, 0, r * 1.4, ramp[ramp.length - 1], 0.45 * burst);
  p.ring(0, 0, r, 2, (a) => at(ramp, 0.4 + 0.55 * burst * (0.6 + 0.4 * Math.sin(a * 3))), burst);
  if (burst > 0.45) {
    p.circle(0, 0, 4 * burst * scale, ramp[ramp.length - 1], burst);
  }

  for (let i = 0; i < 10; i += 1) {
    const ang = rng.range(0, Math.PI * 2);
    const spd = rng.range(14, 34) * scale;
    const dist = spd * ${isLoop ? '((u + rng.next()) % 1)' : 'ease.outQuart(u)'};
    const alpha = clamp(1 - dist / (36 * scale));
    if (alpha > 0.08) {
      p.dot(Math.cos(ang) * dist, Math.sin(ang) * dist, at(ramp, alpha), alpha);
      p.light(Math.cos(ang) * dist, Math.sin(ang) * dist, ramp[ramp.length - 1], 0.35 * alpha);
    }
  }
}
`;
  writeFileSync(outFile, template, { flag: 'wx' });
  console.log(`[pixelfx:new] Created game-local effect: ${outFile}`);
}

async function main() {
  const args = process.argv.slice(2);
  const index = args.indexOf('--project');
  const project = index >= 0 ? args.splice(index, 2)[1] : undefined;
  if (index >= 0 && (!project || project.startsWith('--') || args.includes('--project'))) throw new Error('Expected one --project <directory>');
  const [cmd, ...rest] = args;
  const external = process.cwd() !== REPO_ROOT && !rest.includes('--game');
  const root = project || external ? projectRoot(project ?? '.') : null;
  const records = join(root ?? REPO_ROOT, '.local/pixelfx-records');
  if (!cmd || cmd === '--help' || cmd === '-h') {
    console.log(`Usage: node tools/asset-pipelines/pixelfx_cli.mjs <command> [args...]
Commands:
  list   [words...]
  render <id|file> [--bible <path>] [--ramp <token>] [--gif] [--mp4] [--all] [--out <dir>]
  act    <id> [--gif] [--mp4] [--sheet] [--out <dir>]
  new    <name> [--project <directory> | --game <game-slug>] [--loop]
  check  <id|file...>
  export (--id <id> | --file <path> --license <declaration>) --out-dir <dir> [--bible <path>] [--ramp <token>] [--provenance <path>]
  verify --provenance <path> [--asset pixelfx/<slug>] [--file <trusted-source> | --id <library-id>]
Use --project <directory> for project-relative inputs, previews, outputs and provenance.`);
    process.exit(0);
  }

  if (cmd === 'list') {
    runVendorTool('list', rest);
    return;
  }

  if (cmd === 'act') {
    const out = rest.indexOf('--out');
    if (out >= 0) rest[out + 1] = projectPath(root, rest[out + 1]);
    else rest.push('--out', projectPath(root, records));
    runVendorTool('act', rest);
    return;
  }

  if (cmd === 'render') {
    const flags = {};
    const targets = [];
    for (let i = 0; i < rest.length; i += 1) {
      const a = rest[i];
      if (!a.startsWith('--')) targets.push(a);
      else if (['gif', 'mp4', 'sheet', 'all', 'no-actor'].includes(a.slice(2))) flags[a.slice(2)] = true;
      else flags[a.slice(2)] = rest[++i];
    }
    if (targets.length === 0) {
      console.error('Usage: npm run pixelfx:render -- <id|file> [--bible <path>] [--ramp <token>] [--gif]');
      process.exit(1);
    }

    const customTargets = targets.filter((t) => /\.m?js$/.test(t) || existsSync(projectPath(root, t)));
    const vendorTargets = targets.filter((t) => !customTargets.includes(t));
    flags.out = projectPath(root, flags.out ?? records);
    const mergedOpts = flags.opts ? JSON.parse(flags.opts) : {};
    if (flags.bible && !mergedOpts.palette) {
      const bible = JSON.parse(readFileSync(projectPath(root, flags.bible), 'utf8'));
      mergedOpts.palette = extractBibleRamp(bible, flags.ramp);
      if (!mergedOpts.palette) throw new Error(`Missing palette ramp: ${flags.ramp ?? 'accent'}`);
    }
    flags.options = mergedOpts;
    for (const fileTarget of customTargets) await renderCustomFile(fileTarget, flags, root);

    if (vendorTargets.length > 0) {
      const forwarded = [...vendorTargets];
      if (Object.keys(mergedOpts).length > 0) {
        forwarded.push('--opts', JSON.stringify(mergedOpts));
      }
      for (const flag of ['gif', 'mp4', 'sheet', 'all', 'no-actor']) {
        if (flags[flag]) forwarded.push(`--${flag}`);
      }
      for (const kv of ['max', 'zoom', 'scale', 'bg', 'seed', 'fps', 'loops']) {
        if (flags[kv] !== undefined) forwarded.push(`--${kv}`, String(flags[kv]));
      }
      forwarded.push('--out', flags.out);
      runVendorTool('render', forwarded);
    }
    return;
  }

  if (cmd === 'new') {
    const { values, positionals } = parseArgs({ args: rest, allowPositionals: true, options: { game: { type: 'string' }, loop: { type: 'boolean' } } });
    const [target] = positionals;
    if (!target || positionals.length !== 1 || (root && values.game)) throw new Error('Usage: new <name> [--project <directory> | --game <game-slug>] [--loop]');
    if (values.game !== undefined) {
      if (!/^[a-z0-9][a-z0-9-]*$/.test(values.game)) throw new Error('Invalid --game slug');
      scaffoldGameEffect(target, projectPath(REPO_ROOT, `games/${values.game}`), values.loop);
    } else if (root) scaffoldGameEffect(target, root, values.loop);
    else runVendorTool('new', values.loop ? [target, '--loop'] : [target]);
    return;
  }

  if (cmd === 'check') {
    const customTargets = rest.filter((t) => !t.startsWith('--') && (/\.m?js$/.test(t) || existsSync(projectPath(root, t))));
    const vendorTargets = rest.filter((t) => !customTargets.includes(t));
    let failed = false;
    for (const fileTarget of customTargets) {
      const ok = await checkCustomFile(fileTarget, root);
      if (!ok) failed = true;
    }
    if (vendorTargets.length > 0 || customTargets.length === 0) {
      const res = spawnSync(process.execPath, [join(VENDOR_DIR, 'tools', 'check.mjs'), ...vendorTargets], {
        cwd: VENDOR_DIR,
        stdio: 'inherit',
      });
      if (res.status !== 0) failed = true;
    }
    process.exit(failed ? 1 : 0);
  }

  if (cmd === 'export') return runExportCli(rest, root);
  if (cmd === 'verify') {
    const { verifyCli } = await import('./verify_pixelfx.mjs');
    return verifyCli(rest, root ?? projectRoot('.'));
  }

  console.error(`Unknown pixelfx command: ${cmd}`);
  process.exit(1);
}

main().catch((err) => {
  console.error(`[pixelfx] FAILED: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});

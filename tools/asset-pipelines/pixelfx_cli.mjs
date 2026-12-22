#!/usr/bin/env node
/**
 * Unified `game-kit` CLI for browsing, authoring, previewing, checking, and exporting `pixelfx` effects.
 *
 * Subcommands:
 *   list   [words...]                           Search the 244-effect MIT library
 *   render <id|file> [--bible ...] [--gif ...]  Render contact.png into `.local/pixelfx-records/`
 *   act    <id> [--gif] [--mp4] [--sheet]       Render consecutive 12fps character act frames
 *   new    <cat/name> [--game <slug>] [--loop]  Scaffold a custom effect (defaults to game-local when --game is set)
 *   check  <id|file...>                         Run quality gates (overflow, empty end, loop seam, seeded RNG, <2ms)
 *   export ...                                  Dual-plane offline sprite sheet + manifest + provenance exporter
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { exportPixelfxDualPlane, extractBibleRamp } from './export_pixelfx.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const VENDOR_DIR = join(REPO_ROOT, 'packages', 'plugin-pixelfx', 'vendor');
const DEFAULT_RECORDS_DIR = join(REPO_ROOT, '.local', 'pixelfx-records');

function runVendorTool(toolName, args) {
  const toolPath = join(VENDOR_DIR, 'tools', `${toolName}.mjs`);
  const res = spawnSync(process.execPath, [toolPath, ...args], {
    cwd: VENDOR_DIR,
    stdio: 'inherit',
  });
  process.exit(res.status ?? 1);
}

function toPosix(p) {
  return p.replace(/\\/g, '/');
}

async function renderCustomFile(filePath, flags) {
  const fxlib = await import(pathToFileURL(join(VENDOR_DIR, 'tools', 'lib', 'fxlib.mjs')).href);
  const absFile = resolve(filePath);
  if (!existsSync(absFile)) throw new Error(`Custom effect file not found: ${absFile}`);
  const mod = await import(`${pathToFileURL(absFile).href}?t=${Date.now()}`);
  const slug = basename(absFile, '.js');
  const fx = { id: `custom/${slug}`, file: absFile, mod, meta: mod.meta };

  const userOpts = flags.opts ? JSON.parse(flags.opts) : {};
  if (flags.bible && !userOpts.palette) {
    const bible = JSON.parse(readFileSync(resolve(flags.bible), 'utf8'));
    const palette = extractBibleRamp(bible, flags.ramp);
    if (palette) userOpts.palette = palette;
  }

  const r = fxlib.renderFrames(fx, {
    fps: flags.fps ? Number(flags.fps) : undefined,
    seed: flags.seed ? Number(flags.seed) : undefined,
    bg: flags.bg,
    actor: flags['no-actor'] ? false : undefined,
    options: Object.keys(userOpts).length ? userOpts : undefined,
  });

  const outRoot = flags.out ? resolve(flags.out) : DEFAULT_RECORDS_DIR;
  const dir = join(outRoot, 'custom', slug);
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

async function checkCustomFile(filePath) {
  const core = await import(pathToFileURL(join(VENDOR_DIR, 'src', 'core', 'index.js')).href);
  const absFile = resolve(filePath);
  if (!existsSync(absFile)) throw new Error(`Custom effect file not found: ${absFile}`);
  const src = readFileSync(absFile, 'utf8');
  const mod = await import(`${pathToFileURL(absFile).href}?t=${Date.now()}`);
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

function scaffoldGameEffect(targetName, gameName, isLoop) {
  const cleanSlug = targetName.includes('/') ? targetName.split('/').pop() : targetName;
  if (!cleanSlug || !/^[a-z][a-z0-9-]*$/.test(cleanSlug)) {
    throw new Error(`Invalid effect slug "${targetName}". Use kebab-case (e.g. ember-slash).`);
  }
  const outDir = join(REPO_ROOT, 'games', gameName, 'art', 'pixelfx');
  const outFile = join(outDir, `${cleanSlug}.js`);
  if (existsSync(outFile)) {
    throw new Error(`Effect file already exists: ${outFile}`);
  }
  mkdirSync(outDir, { recursive: true });
  const coreRel = toPosix(relative(outDir, join(VENDOR_DIR, 'src', 'core', 'index.js')));
  const title = cleanSlug
    .split('-')
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ');

  const template = `// Custom game-local pixelfx effect for games/${gameName}
// Preview: npm run pixelfx:render -- ${toPosix(relative(REPO_ROOT, outFile))}
// Check:   npm run pixelfx:check -- ${toPosix(relative(REPO_ROOT, outFile))}
// Export:  npm run pixelfx:export -- --file ${toPosix(relative(REPO_ROOT, outFile))} --out-dir games/${gameName}/src/assets/vfx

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
    const ang = rng.float(0, Math.PI * 2);
    const spd = rng.float(14, 34) * scale;
    const dist = spd * ${isLoop ? '((u + rng.float(0, 1)) % 1)' : 'ease.outQuart(u)'};
    const alpha = clamp(1 - dist / (36 * scale));
    if (alpha > 0.08) {
      p.dot(Math.cos(ang) * dist, Math.sin(ang) * dist, at(ramp, alpha), alpha);
      p.light(Math.cos(ang) * dist, Math.sin(ang) * dist, ramp[ramp.length - 1], 0.35 * alpha);
    }
  }
}
`;
  writeFileSync(outFile, template, 'utf8');
  console.log(`[pixelfx:new] Created game-local effect: ${toPosix(relative(REPO_ROOT, outFile))}`);
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  if (!cmd || cmd === '--help' || cmd === '-h') {
    console.log(`Usage: node tools/asset-pipelines/pixelfx_cli.mjs <command> [args...]
Commands:
  list   [words...]
  render <id|file> [--bible <path>] [--ramp <token>] [--gif] [--mp4] [--all] [--out <dir>]
  act    <id> [--gif] [--mp4] [--sheet] [--out <dir>]
  new    <cat/name> [--game <game-slug>] [--loop]
  check  <id|file...>
  export --id <id> | --file <path> --out-dir <dir> [--bible <path>] [--ramp <token>] [--provenance <path>]`);
    process.exit(0);
  }

  if (cmd === 'list') {
    runVendorTool('list', rest);
    return;
  }

  if (cmd === 'act') {
    const hasOut = rest.includes('--out');
    runVendorTool('act', hasOut ? rest : [...rest, '--out', DEFAULT_RECORDS_DIR]);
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

    const customTargets = targets.filter((t) => t.endsWith('.js') || existsSync(resolve(t)));
    const vendorTargets = targets.filter((t) => !customTargets.includes(t));

    for (const fileTarget of customTargets) {
      await renderCustomFile(fileTarget, flags);
    }

    if (vendorTargets.length > 0) {
      const forwarded = [...vendorTargets];
      const mergedOpts = flags.opts ? JSON.parse(flags.opts) : {};
      if (flags.bible && !mergedOpts.palette) {
        const bible = JSON.parse(readFileSync(resolve(flags.bible), 'utf8'));
        const palette = extractBibleRamp(bible, flags.ramp);
        if (palette) mergedOpts.palette = palette;
      }
      if (Object.keys(mergedOpts).length > 0) {
        forwarded.push('--opts', JSON.stringify(mergedOpts));
      }
      for (const flag of ['gif', 'mp4', 'sheet', 'all', 'no-actor']) {
        if (flags[flag]) forwarded.push(`--${flag}`);
      }
      for (const kv of ['max', 'zoom', 'scale', 'bg', 'seed', 'fps', 'loops']) {
        if (flags[kv] !== undefined) forwarded.push(`--${kv}`, String(flags[kv]));
      }
      forwarded.push('--out', flags.out ? resolve(flags.out) : DEFAULT_RECORDS_DIR);
      runVendorTool('render', forwarded);
    }
    return;
  }

  if (cmd === 'new') {
    let gameName = null;
    let isLoop = false;
    let target = null;
    for (let i = 0; i < rest.length; i += 1) {
      const a = rest[i];
      if (a === '--game') gameName = rest[++i] ?? null;
      else if (a === '--loop') isLoop = true;
      else if (!a.startsWith('--') && !target) target = a;
    }
    if (!target) {
      console.error('Usage: npm run pixelfx:new -- <name> --game <game-slug> [--loop]');
      process.exit(1);
    }
    if (gameName) {
      scaffoldGameEffect(target, gameName, isLoop);
    } else {
      runVendorTool('new', isLoop ? [target, '--loop'] : [target]);
    }
    return;
  }

  if (cmd === 'check') {
    const customTargets = rest.filter((t) => !t.startsWith('--') && (t.endsWith('.js') || existsSync(resolve(t))));
    const vendorTargets = rest.filter((t) => !customTargets.includes(t));
    let failed = false;
    for (const fileTarget of customTargets) {
      const ok = await checkCustomFile(fileTarget);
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

  if (cmd === 'export') {
    const res = spawnSync(
      process.execPath,
      [join(REPO_ROOT, 'tools', 'asset-pipelines', 'export_pixelfx.mjs'), ...rest],
      { cwd: REPO_ROOT, stdio: 'inherit' },
    );
    process.exit(res.status ?? 1);
  }

  console.error(`Unknown pixelfx command: ${cmd}`);
  process.exit(1);
}

main().catch((err) => {
  console.error(`[pixelfx] FAILED: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});

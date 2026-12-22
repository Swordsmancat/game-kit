#!/usr/bin/env node
/**
 * Quantitative pixel-craft quality gate powered by vendored MIT-clean `mankidev/codixel` (`core/pixel.js`).
 *
 * Complements `audit_visual_readability.py` (which checks global halo contrast & palette drift)
 * with pixel-art craft metrics that catch defects human/AI eyes miss at a glance:
 *   1. Silhouette hygiene (`P.edgeCheck`): 1px nubs/bumps, 1px stray strips, 1px interior holes
 *   2. Palette utilization (`P.colorCount`): unique color count, anti-aliasing color bloat, single-color dominance
 *   3. Alpha crispness: detects accidental semi-transparent fringe pixels (unless `--allow-translucent`)
 *   4. Animation stability: slices horizontal strips (`--frames N`) or grids (`--grid CxR`) and measures
 *      adjacent-frame pixel change ratio to catch frozen duplicates (`0%`) or boiling/too-fast loops (`> maxDelta`)
 *
 * Usage:
 *   npm run pixel:audit -- sprite.png
 *   npm run pixel:audit -- walk_strip.png --frames 6 --max-frame-delta 0.35
 *   npm run pixel:audit -- water_loop.png --frames 8 --calm-loop --json
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import P from './vendor/codixel/core/pixel.js';

function countTranslucentPixels(buf) {
  let translucent = 0;
  let opaque = 0;
  const px = buf.px;
  for (let i = 0; i < px.length; i += 1) {
    const a = px[i] >>> 24;
    if (a === 255) opaque += 1;
    else if (a > 0) translucent += 1;
  }
  return { opaque, translucent };
}

function sliceFrames(buf, cols, rows, count) {
  const fw = Math.floor(buf.w / cols);
  const fh = Math.floor(buf.h / rows);
  if (fw <= 0 || fh <= 0) {
    throw new Error(`Invalid grid ${cols}x${rows} for ${buf.w}x${buf.h} image.`);
  }
  const total = Math.min(count ?? cols * rows, cols * rows);
  const out = [];
  for (let i = 0; i < total; i += 1) {
    const cx = (i % cols) * fw;
    const cy = Math.floor(i / cols) * fh;
    out.push(P.crop(buf, cx, cy, fw, fh));
  }
  return out;
}

function measureFrameDelta(a, b) {
  const n = Math.min(a.px.length, b.px.length);
  let changed = 0;
  let active = 0;
  for (let i = 0; i < n; i += 1) {
    const va = a.px[i];
    const vb = b.px[i];
    if ((va >>> 24) > 0 || (vb >>> 24) > 0) active += 1;
    if (va !== vb) changed += 1;
  }
  return {
    changedPixels: changed,
    fullFrameRatio: n > 0 ? changed / n : 0,
    activeAreaRatio: active > 0 ? changed / active : 0,
  };
}

/**
 * Runs quantitative pixel-craft audit on a PNG path or a `codixel` `Buf`.
 */
export function auditPixelCraft(input, options = {}) {
  const {
    maxNubs = 0,
    maxStrips = 0,
    maxHoles = 0,
    minColors = 2,
    maxColors = 64,
    maxDominantShare = 0.85,
    allowTranslucent = false,
    frames = 1,
    cols = null,
    rows = null,
    calmLoop = false,
    maxFrameDelta = calmLoop ? 0.2 : 0.65,
    checkLoopWrap = calmLoop,
  } = options;

  let buf;
  let label = '<buffer>';
  if (typeof input === 'string') {
    const abs = resolve(input);
    if (!existsSync(abs)) throw new Error(`PNG file not found: ${abs}`);
    buf = P.load(abs);
    label = abs;
  } else {
    buf = input;
  }

  const gridCols = cols ?? Math.max(1, frames);
  const gridRows = rows ?? 1;
  const frameList = gridCols * gridRows > 1 ? sliceFrames(buf, gridCols, gridRows, frames) : [buf];

  const issues = [];
  const frameReports = [];

  for (let i = 0; i < frameList.length; i += 1) {
    const f = frameList[i];
    const alpha = countTranslucentPixels(f);
    const edges = P.edgeCheck(f);
    const colors = P.colorCount(f);
    const topShare = colors.length > 0 ? colors[0].share : 0;

    frameReports.push({
      frameIndex: i,
      size: [f.w, f.h],
      opaquePixels: alpha.opaque,
      translucentPixels: alpha.translucent,
      uniqueColors: colors.length,
      dominantColorShare: Number(topShare.toFixed(4)),
      nubs: edges.nubs.length,
      strips: edges.strips.length,
      holes: edges.holes.length,
    });

    const tag = frameList.length > 1 ? `frame[${i}]` : 'sprite';
    if (alpha.opaque === 0 && alpha.translucent === 0) {
      issues.push({ code: 'EMPTY_FRAME', frameIndex: i, message: `${tag} has 0 visible pixels.` });
      continue;
    }
    if (!allowTranslucent && alpha.translucent > 0) {
      issues.push({
        code: 'TRANSLUCENT_FRINGE',
        frameIndex: i,
        count: alpha.translucent,
        message: `${tag} has ${alpha.translucent} semi-transparent pixel(s); pixel sprites must have crisp 0/255 alpha (or pass --allow-translucent).`,
      });
    }
    if (edges.nubs.length > maxNubs) {
      issues.push({
        code: 'SILHOUETTE_NUBS',
        frameIndex: i,
        count: edges.nubs.length,
        message: `${tag} has ${edges.nubs.length} silhouette nub(s) (limit ${maxNubs}); run P.smoothEdge or trim 1-2px bumps.`,
      });
    }
    if (edges.strips.length > maxStrips) {
      issues.push({
        code: 'SILHOUETTE_STRIPS',
        frameIndex: i,
        count: edges.strips.length,
        message: `${tag} has ${edges.strips.length} stray 1px strip(s) (limit ${maxStrips}).`,
      });
    }
    if (edges.holes.length > maxHoles) {
      issues.push({
        code: 'SILHOUETTE_HOLES',
        frameIndex: i,
        count: edges.holes.length,
        message: `${tag} has ${edges.holes.length} 1px interior hole(s) (limit ${maxHoles}).`,
      });
    }
    if (colors.length < minColors) {
      issues.push({
        code: 'TOO_FEW_COLORS',
        frameIndex: i,
        count: colors.length,
        message: `${tag} uses only ${colors.length} color(s) (min ${minColors}); sprite reads flat.`,
      });
    }
    if (colors.length > maxColors) {
      issues.push({
        code: 'COLOR_BLOAT',
        frameIndex: i,
        count: colors.length,
        message: `${tag} uses ${colors.length} unique colors (max ${maxColors}); likely anti-aliased gradient or unquantized source.`,
      });
    }
    if (topShare > maxDominantShare && colors.length >= 2) {
      issues.push({
        code: 'FLAT_DOMINANT_COLOR',
        frameIndex: i,
        share: Number(topShare.toFixed(4)),
        message: `${tag} has one color covering ${(topShare * 100).toFixed(1)}% of opaque pixels (max ${(maxDominantShare * 100).toFixed(1)}%); widen ramp usage.`,
      });
    }
  }

  const transitions = [];
  if (frameList.length > 1) {
    const pairCount = checkLoopWrap ? frameList.length : frameList.length - 1;
    for (let i = 0; i < pairCount; i += 1) {
      const next = (i + 1) % frameList.length;
      const delta = measureFrameDelta(frameList[i], frameList[next]);
      transitions.push({
        from: i,
        to: next,
        changedPixels: delta.changedPixels,
        fullFrameRatio: Number(delta.fullFrameRatio.toFixed(4)),
        activeAreaRatio: Number(delta.activeAreaRatio.toFixed(4)),
      });
      if (delta.changedPixels === 0) {
        issues.push({
          code: 'DUPLICATE_ADJACENT_FRAME',
          frameIndex: next,
          message: `frame[${i}] -> frame[${next}] has 0 changed pixels (frozen duplicate frame).`,
        });
      }
      if (delta.fullFrameRatio > maxFrameDelta) {
        issues.push({
          code: 'EXCESSIVE_FRAME_DELTA',
          frameIndex: next,
          ratio: Number(delta.fullFrameRatio.toFixed(4)),
          message: `frame[${i}] -> frame[${next}] changed ${(delta.fullFrameRatio * 100).toFixed(1)}% of pixels (max ${(maxFrameDelta * 100).toFixed(1)}%); motion likely boils or pops.`,
        });
      }
    }
  }

  return {
    target: label,
    passed: issues.length === 0,
    frameCount: frameList.length,
    frames: frameReports,
    transitions,
    issues,
  };
}

function parseCli(argv) {
  const opts = { json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--frames') opts.frames = Number(argv[++i]);
    else if (a === '--grid') {
      const [c, r] = String(argv[++i]).toLowerCase().split('x').map(Number);
      opts.cols = c;
      opts.rows = r;
    } else if (a === '--max-nubs') opts.maxNubs = Number(argv[++i]);
    else if (a === '--max-strips') opts.maxStrips = Number(argv[++i]);
    else if (a === '--max-holes') opts.maxHoles = Number(argv[++i]);
    else if (a === '--min-colors') opts.minColors = Number(argv[++i]);
    else if (a === '--max-colors') opts.maxColors = Number(argv[++i]);
    else if (a === '--max-dominant-share') opts.maxDominantShare = Number(argv[++i]);
    else if (a === '--max-frame-delta') opts.maxFrameDelta = Number(argv[++i]);
    else if (a === '--allow-translucent') opts.allowTranslucent = true;
    else if (a === '--calm-loop') opts.calmLoop = true;
    else if (a === '--check-loop-wrap') opts.checkLoopWrap = true;
    else if (a === '--json') opts.json = true;
    else if (!a.startsWith('--') && !opts.input) opts.input = a;
  }
  return opts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { input, json, ...opts } = parseCli(process.argv.slice(2));
  if (!input) {
    console.error(
      'Usage: npm run pixel:audit -- <sprite.png> [--frames N] [--grid CxR] [--calm-loop] [--max-nubs 0] [--max-colors 64] [--json]',
    );
    process.exit(1);
  }
  try {
    const report = auditPixelCraft(input, opts);
    if (json) {
      console.log(JSON.stringify(report, null, 2));
    } else if (report.passed) {
      const f0 = report.frames[0];
      console.log(
        `[pixel:audit] PASS ${report.target} (${report.frameCount}f, ${f0?.size[0]}x${f0?.size[1]}, ${f0?.uniqueColors} colors, nubs=${f0?.nubs}, strips=${f0?.strips}, holes=${f0?.holes})`,
      );
    } else {
      console.error(`[pixel:audit] FAIL ${report.target} (${report.issues.length} issue(s)):`);
      for (const iss of report.issues) {
        console.error(`  - [${iss.code}] ${iss.message}`);
      }
    }
    process.exit(report.passed ? 0 : 1);
  } catch (err) {
    console.error(`[pixel:audit] ERROR: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}

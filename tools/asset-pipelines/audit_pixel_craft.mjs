#!/usr/bin/env node
/**
 * Quantitative pixel-craft quality gate powered by MIT-clean `mankidev/codixel` (`core/pixel.js`)
 * plus distilled metrics from `xikhar/pixelcore` (MIT License: specks vs ditherField, scene
 * flatness/contrast/dead8/hot bands, PULSE/LARGE_STEP animation rhythm, and 16x16 normalized
 * twin-silhouette detection).
 *
 * Modes:
 *   - `sprite` (default): silhouette nubs/strips/holes, palette utilization, alpha crispness,
 *                         optional specks/ditherField, and multi-frame animation checks
 *   - `scene`:            full-frame pixel-art composition audit (specks <= 0.15%, ditherField <= 0.25%,
 *                         largestFlat <= 2.5%, flat <= 22%, contrast >= 0.11, dead8 <= 15%, hot <= 0.5%)
 *   - `twins`:            detects copy-pasted / mirror-cloned variants across multiple PNGs or a
 *                         sprite-sheet grid (`LIKENESS_TWIN >= 0.88`, adapted from pixelcore form-likeness)
 *
 * Usage:
 *   npm run pixel:audit -- sprite.png
 *   npm run pixel:audit -- scene.png --mode scene [--dark | --calm]
 *   npm run pixel:audit -- walk_strip.png --frames 6 --max-frame-delta 0.35
 *   npm run pixel:audit -- --mode twins prop_a.png prop_b.png prop_c.png
 *   npm run pixel:audit -- props_sheet.png --mode twins --grid 4x1
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import P from './vendor/codixel/core/pixel.js';

export const LIKENESS_TWIN = 0.88;

function pixelLuma(c) {
  const r = c & 255;
  const g = (c >>> 8) & 255;
  const b = (c >>> 16) & 255;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function pixelSat(c) {
  const r = c & 255;
  const g = (c >>> 8) & 255;
  const b = (c >>> 16) & 255;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  return mx === 0 ? 0 : (mx - mn) / mx;
}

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

/**
 * Distilled from `xikhar/pixelcore` (`checks.md §2` / `look.mjs`):
 * - `specks`: opaque px whose 8 neighbours are ALL the same opaque colour, different from center
 *             (isolates single stray noise pixels without false-positiving on 1px lines or dither seams).
 * - `ditherField`: centres of a full 3x3 alternating two-colour checkerboard (catches wide stipple fields
 *                  without flagging narrow 1-2px band-edge dithering).
 */
export function measureSpecksAndDither(buf) {
  const { w, h, px } = buf;
  let opaque = 0;
  let specks = 0;
  let ditherField = 0;

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const c = px[y * w + x];
      if ((c >>> 24) === 0) continue;
      opaque += 1;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) continue;

      const tl = px[(y - 1) * w + (x - 1)];
      const tc = px[(y - 1) * w + x];
      const tr = px[(y - 1) * w + (x + 1)];
      const ml = px[y * w + (x - 1)];
      const mr = px[y * w + (x + 1)];
      const bl = px[(y + 1) * w + (x - 1)];
      const bc = px[(y + 1) * w + x];
      const br = px[(y + 1) * w + (x + 1)];

      // Speck: all 8 neighbours identical opaque colour != center.
      if (
        (tl >>> 24) > 0 &&
        tl !== c &&
        tc === tl &&
        tr === tl &&
        ml === tl &&
        mr === tl &&
        bl === tl &&
        bc === tl &&
        br === tl
      ) {
        specks += 1;
        continue;
      }

      // 3x3 checkerboard centre: 4 orthogonal neighbours share colour B (!= center),
      // and 4 diagonal neighbours share colour A (== center).
      if (
        (tc >>> 24) > 0 &&
        tc !== c &&
        ml === tc &&
        mr === tc &&
        bc === tc &&
        tl === c &&
        tr === c &&
        bl === c &&
        br === c
      ) {
        ditherField += 1;
      }
    }
  }

  const denom = Math.max(1, opaque);
  return {
    opaquePixels: opaque,
    specksCount: specks,
    specksRatio: Number((specks / denom).toFixed(5)),
    ditherFieldCount: ditherField,
    ditherFieldRatio: Number((ditherField / denom).toFixed(5)),
  };
}

/**
 * Distilled from `xikhar/pixelcore` (`checks.md §2` / `look.mjs`) full-frame scene metrics:
 * `flat`, `contrast`, `largestFlat`, `dead8`, and `hot`.
 */
export function measureSceneMetrics(buf) {
  const { w, h, px } = buf;
  const n = w * h;
  const lumas = new Float32Array(n);
  let hot = 0;

  for (let i = 0; i < n; i += 1) {
    const c = px[i];
    const l = (c >>> 24) > 0 ? pixelLuma(c) : 0;
    lumas[i] = l;
    if ((c >>> 24) > 0 && l > 0.75 && pixelSat(c) > 0.5) hot += 1;
  }

  // 1. 9x9 sliding window flatness & local contrast (sampled on stride 2 for speed)
  const ranges = [];
  let flatWindows = 0;
  let nonDarkWindows = 0;
  const step = w * h > 64 * 64 ? 2 : 1;
  for (let y = 4; y < h - 4; y += step) {
    for (let x = 4; x < w - 4; x += step) {
      let lo = 1;
      let hi = 0;
      let sum = 0;
      for (let dy = -4; dy <= 4; dy += 1) {
        const row = (y + dy) * w + x;
        for (let dx = -4; dx <= 4; dx += 1) {
          const l = lumas[row + dx];
          if (l < lo) lo = l;
          if (l > hi) hi = l;
          sum += l;
        }
      }
      const range = hi - lo;
      ranges.push(range);
      if (sum / 81 >= 0.135) {
        nonDarkWindows += 1;
        if (range < 0.04) flatWindows += 1;
      }
    }
  }
  ranges.sort((a, b) => a - b);
  const medianContrast = ranges.length > 0 ? ranges[Math.floor(ranges.length / 2)] : 0;
  const flatRatio = nonDarkWindows > 0 ? flatWindows / nonDarkWindows : 0;

  // 2. Largest connected non-dark single-colour region
  const visited = new Uint8Array(n);
  let largestFlat = 0;
  const stack = new Int32Array(n);
  for (let i = 0; i < n; i += 1) {
    if (visited[i]) continue;
    const c = px[i];
    if ((c >>> 24) === 0 || lumas[i] < 0.135) continue;
    let sp = 0;
    let area = 0;
    visited[i] = 1;
    stack[sp++] = i;
    while (sp > 0) {
      const idx = stack[--sp];
      area += 1;
      const x = idx % w;
      if (x > 0 && !visited[idx - 1] && px[idx - 1] === c) {
        visited[idx - 1] = 1;
        stack[sp++] = idx - 1;
      }
      if (x + 1 < w && !visited[idx + 1] && px[idx + 1] === c) {
        visited[idx + 1] = 1;
        stack[sp++] = idx + 1;
      }
      if (idx >= w && !visited[idx - w] && px[idx - w] === c) {
        visited[idx - w] = 1;
        stack[sp++] = idx - w;
      }
      if (idx + w < n && !visited[idx + w] && px[idx + w] === c) {
        visited[idx + w] = 1;
        stack[sp++] = idx + w;
      }
    }
    if (area > largestFlat) largestFlat = area;
  }

  // 3. Dead 8x8 dark blocks (luma range < 0.02 and mean < 0.135)
  let totalBlocks = 0;
  let deadBlocks = 0;
  for (let by = 0; by + 8 <= h; by += 8) {
    for (let bx = 0; bx + 8 <= w; bx += 8) {
      totalBlocks += 1;
      let lo = 1;
      let hi = 0;
      let sum = 0;
      for (let dy = 0; dy < 8; dy += 1) {
        const row = (by + dy) * w + bx;
        for (let dx = 0; dx < 8; dx += 1) {
          const l = lumas[row + dx];
          if (l < lo) lo = l;
          if (l > hi) hi = l;
          sum += l;
        }
      }
      if (hi - lo < 0.02 && sum / 64 < 0.135) deadBlocks += 1;
    }
  }

  return {
    flatRatio: Number(flatRatio.toFixed(4)),
    medianContrast: Number(medianContrast.toFixed(4)),
    largestFlatRatio: Number((n > 0 ? largestFlat / n : 0).toFixed(4)),
    dead8Ratio: Number((totalBlocks > 0 ? deadBlocks / totalBlocks : 0).toFixed(4)),
    hotRatio: Number((n > 0 ? hot / n : 0).toFixed(5)),
  };
}

/**
 * Distilled from `xikhar/pixelcore` (`paint/form-likeness.js`, MIT):
 * Computes a scale-invariant g x g occupancy + normalized-luma signature for any sprite buffer,
 * resilient to 1px texture speckle and able to spot mirrored copy-paste twins.
 */
export function computeRegionSign(buf, grid = 16) {
  const { w, h, px } = buf;
  const g = Math.max(4, grid);
  let bx0 = w;
  let by0 = h;
  let bx1 = -1;
  let by1 = -1;
  let area = 0;
  const hist = new Uint32Array(256);

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const c = px[y * w + x];
      if ((c >>> 24) === 0) continue;
      if (x < bx0) bx0 = x;
      if (x > bx1) bx1 = x;
      if (y < by0) by0 = y;
      if (y > by1) by1 = y;
      hist[Math.min(255, Math.round(pixelLuma(c) * 255))] += 1;
      area += 1;
    }
  }

  const occ = new Float32Array(g * g);
  const tone = new Float32Array(g * g).fill(0.5);
  if (area === 0) return { g, occ, tone, aspect: 1, area: 0, w: 0, h: 0 };

  let lo = 0;
  let hi = 255;
  let acc = 0;
  for (let v = 0; v < 256; v += 1) {
    acc += hist[v];
    if (acc >= area * 0.05) {
      lo = v;
      break;
    }
  }
  acc = 0;
  for (let v = 255; v >= 0; v -= 1) {
    acc += hist[v];
    if (acc >= area * 0.05) {
      hi = v;
      break;
    }
  }

  const bw = bx1 - bx0 + 1;
  const bh = by1 - by0 + 1;
  const cnt = new Float32Array(g * g);
  const all = new Float32Array(g * g);
  const sum = new Float32Array(g * g);
  for (let y = by0; y <= by1; y += 1) {
    for (let x = bx0; x <= bx1; x += 1) {
      const cy = Math.min(g - 1, Math.floor(((y - by0 + 0.5) / bh) * g));
      const cx = Math.min(g - 1, Math.floor(((x - bx0 + 0.5) / bw) * g));
      const cell = cy * g + cx;
      all[cell] += 1;
      const c = px[y * w + x];
      if ((c >>> 24) === 0) continue;
      cnt[cell] += 1;
      sum[cell] += pixelLuma(c) * 255;
    }
  }

  const span = Math.max(12, hi - lo);
  for (let c = 0; c < g * g; c += 1) {
    if (all[c] === 0) {
      const cy = Math.floor(c / g);
      const cx = c % g;
      const sx = Math.min(bx1, bx0 + Math.floor(((cx + 0.5) / g) * bw));
      const sy = Math.min(by1, by0 + Math.floor(((cy + 0.5) / g) * bh));
      const col = px[sy * w + sx];
      if ((col >>> 24) > 0) {
        occ[c] = 1;
        tone[c] = Math.max(0, Math.min(1, (pixelLuma(col) * 255 - lo) / span));
      }
    } else {
      occ[c] = cnt[c] / all[c];
      if (cnt[c] > 0) {
        tone[c] = Math.max(0, Math.min(1, (sum[c] / cnt[c] - lo) / span));
      }
    }
  }

  return { g, occ, tone, aspect: bw / bh, area, w: bw, h: bh };
}

/** Compares two region signatures (testing both upright and horizontal mirror). */
export function compareRegionSigns(a, b) {
  const g = a.g;
  const aspectRatio = Math.min(a.aspect, b.aspect) / Math.max(a.aspect, b.aspect);
  const evalOrientation = (flip) => {
    let inter = 0;
    let union = 0;
    let toneDiff = 0;
    let toneWeight = 0;
    for (let y = 0; y < g; y += 1) {
      for (let x = 0; x < g; x += 1) {
        const ia = y * g + x;
        const ib = y * g + (flip ? g - 1 - x : x);
        const oa = a.occ[ia];
        const ob = b.occ[ib];
        inter += Math.min(oa, ob);
        union += Math.max(oa, ob);
        const wgt = Math.min(oa, ob);
        if (wgt > 0.15) {
          toneDiff += Math.abs(a.tone[ia] - b.tone[ib]) * wgt;
          toneWeight += wgt;
        }
      }
    }
    const shape = (union > 0 ? inter / union : 0) * (0.35 + 0.65 * aspectRatio);
    const inner = toneWeight > 0 ? 1 - toneDiff / toneWeight : shape;
    const all = shape * 0.65 + inner * 0.35;
    return {
      shape: Number(shape.toFixed(4)),
      inner: Number(inner.toFixed(4)),
      all: Number(all.toFixed(4)),
      flipped: flip,
    };
  };
  const normal = evalOrientation(false);
  const mirrored = evalOrientation(true);
  return mirrored.all > normal.all ? mirrored : normal;
}

/**
 * Checks a set of sprites (PNG paths or `Buf` objects) for copy-pasted / mirrored twin silhouettes.
 */
export function auditTwinSprites(inputs, options = {}) {
  const { threshold = LIKENESS_TWIN, grid = 16 } = options;
  const items = inputs.map((item, idx) => {
    if (typeof item === 'string') {
      const abs = resolve(item);
      if (!existsSync(abs)) throw new Error(`PNG file not found: ${abs}`);
      return { label: item, sign: computeRegionSign(P.load(abs), grid) };
    }
    return { label: item.label ?? `item[${idx}]`, sign: computeRegionSign(item.buf ?? item, grid) };
  });

  const twins = [];
  let worst = 0;
  for (let i = 0; i < items.length; i += 1) {
    for (let j = i + 1; j < items.length; j += 1) {
      const score = compareRegionSigns(items[i].sign, items[j].sign);
      if (score.all > worst) worst = score.all;
      if (score.all >= threshold) {
        twins.push({
          a: items[i].label,
          b: items[j].label,
          ...score,
        });
      }
    }
  }

  return {
    passed: twins.length === 0,
    count: items.length,
    threshold,
    worstLikeness: Number(worst.toFixed(4)),
    twins,
    issues: twins.map((t) => ({
      code: 'TWIN_SPRITES',
      frameIndex: 0,
      message: `"${t.a}" and "${t.b}" read as duplicate silhouettes (likeness=${t.all}, flipped=${t.flipped}, limit<${threshold}). Vary silhouette proportions/parts instead of reskinning noise or mirroring.`,
    })),
  };
}

function measureFrameDelta(a, b) {
  const n = Math.min(a.px.length, b.px.length);
  const w = a.w;
  let changed = 0;
  let active = 0;
  let minX = w;
  let maxX = -1;
  let minY = a.h;
  let maxY = -1;
  for (let i = 0; i < n; i += 1) {
    const va = a.px[i];
    const vb = b.px[i];
    if ((va >>> 24) > 0 || (vb >>> 24) > 0) active += 1;
    if (va !== vb) {
      changed += 1;
      const x = i % w;
      const y = Math.floor(i / w);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  const spanX = maxX >= minX ? maxX - minX + 1 : 0;
  const spanY = maxY >= minY ? maxY - minY + 1 : 0;
  return {
    changedPixels: changed,
    fullFrameRatio: n > 0 ? changed / n : 0,
    activeAreaRatio: active > 0 ? changed / active : 0,
    changedSpanPx: Math.max(spanX, spanY),
  };
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor(p * (sorted.length - 1)));
  return sorted[idx];
}

/**
 * Runs quantitative pixel-craft audit on a PNG path or a `codixel` `Buf`.
 */
export function auditPixelCraft(input, options = {}) {
  const role = options.role ?? 'character';
  const roleDefaultHoles = role === 'foliage' || role === 'architecture' ? 6 : role === 'prop' ? 2 : 0;
  const roleDefaultNubs = role === 'foliage' ? 2 : 0;
  const {
    mode = 'sprite',
    dark = false,
    calm = false,
    maxNubs = roleDefaultNubs,
    maxStrips = 0,
    maxHoles = roleDefaultHoles,
    minColors = 2,
    maxColors = mode === 'scene' ? 256 : 64,
    maxDominantShare = 0.85,
    allowTranslucent = false,
    checkSpecks = mode === 'scene',
    maxSpecksRatio = 0.0015,
    maxDitherFieldRatio = 0.0025,
    maxLargestFlat = 0.025,
    maxFlatRatio = calm ? 0.5 : 0.22,
    minContrast = calm ? 0.05 : dark ? 0.06 : 0.11,
    maxDead8Ratio = dark ? 0.35 : calm ? 0.3 : 0.15,
    maxHotRatio = dark ? 0.01 : 0.005,
    frames = 1,
    cols = null,
    rows = null,
    calmLoop = false,
    maxFrameDelta = calmLoop ? 0.2 : 0.65,
    checkLoopWrap = calmLoop,
    checkPulse = calmLoop,
    checkMover = false,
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

  if (mode === 'twins') {
    return auditTwinSprites(
      frameList.map((f, i) => ({ label: `cell[${i}]`, buf: f })),
      { threshold: options.twinThreshold ?? LIKENESS_TWIN },
    );
  }

  const issues = [];
  const frameReports = [];

  for (let i = 0; i < frameList.length; i += 1) {
    const f = frameList[i];
    const alpha = countTranslucentPixels(f);
    const edges = mode === 'sprite' ? P.edgeCheck(f) : { nubs: [], strips: [], holes: [] };
    const colors = P.colorCount(f);
    const topShare = colors.length > 0 ? colors[0].share : 0;
    const specksInfo = measureSpecksAndDither(f);
    const sceneInfo = mode === 'scene' ? measureSceneMetrics(f) : null;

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
      specksRatio: specksInfo.specksRatio,
      ditherFieldRatio: specksInfo.ditherFieldRatio,
      ...(sceneInfo ? { scene: sceneInfo } : {}),
    });

    const tag = frameList.length > 1 ? `frame[${i}]` : mode;
    if (alpha.opaque === 0 && alpha.translucent === 0) {
      issues.push({ code: 'EMPTY_FRAME', frameIndex: i, message: `${tag} has 0 visible pixels.` });
      continue;
    }
    if (!allowTranslucent && alpha.translucent > 0) {
      issues.push({
        code: 'TRANSLUCENT_FRINGE',
        frameIndex: i,
        count: alpha.translucent,
        message: `${tag} has ${alpha.translucent} semi-transparent pixel(s); pixel art must have crisp 0/255 alpha (or pass --allow-translucent).`,
      });
    }
    if (mode === 'sprite') {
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
      if (topShare > maxDominantShare && colors.length >= 2) {
        issues.push({
          code: 'FLAT_DOMINANT_COLOR',
          frameIndex: i,
          share: Number(topShare.toFixed(4)),
          message: `${tag} has one color covering ${(topShare * 100).toFixed(1)}% of opaque pixels (max ${(maxDominantShare * 100).toFixed(1)}%); widen ramp usage.`,
        });
      }
    }

    if (colors.length < minColors) {
      issues.push({
        code: 'TOO_FEW_COLORS',
        frameIndex: i,
        count: colors.length,
        message: `${tag} uses only ${colors.length} color(s) (min ${minColors}); asset reads flat.`,
      });
    }
    if (colors.length > maxColors) {
      issues.push({
        code: 'COLOR_BLOAT',
        frameIndex: i,
        count: colors.length,
        message: `${tag} uses ${colors.length} unique colors (max ${maxColors}); likely anti-aliased gradient or missing palette snap.`,
      });
    }

    if (checkSpecks) {
      if (specksInfo.specksRatio > maxSpecksRatio) {
        issues.push({
          code: 'SURFACE_SPECKS',
          frameIndex: i,
          count: specksInfo.specksCount,
          ratio: specksInfo.specksRatio,
          message: `${tag} has ${(specksInfo.specksRatio * 100).toFixed(2)}% isolated surface specks (limit ${(maxSpecksRatio * 100).toFixed(2)}%); group marks into >=2px clusters.`,
        });
      }
      if (specksInfo.ditherFieldRatio > maxDitherFieldRatio) {
        issues.push({
          code: 'WIDE_DITHER_FIELD',
          frameIndex: i,
          count: specksInfo.ditherFieldCount,
          ratio: specksInfo.ditherFieldRatio,
          message: `${tag} has ${(specksInfo.ditherFieldRatio * 100).toFixed(2)}% 3x3 checkerboard stipple field (limit ${(maxDitherFieldRatio * 100).toFixed(2)}%); keep dither strictly at narrow band seams.`,
        });
      }
    }

    if (sceneInfo) {
      if (sceneInfo.largestFlatRatio > maxLargestFlat) {
        issues.push({
          code: 'SCENE_FLAT_REGION',
          frameIndex: i,
          ratio: sceneInfo.largestFlatRatio,
          message: `${tag} largest single non-dark colour region covers ${(sceneInfo.largestFlatRatio * 100).toFixed(2)}% of frame (limit ${(maxLargestFlat * 100).toFixed(2)}%).`,
        });
      }
      if (sceneInfo.flatRatio > maxFlatRatio) {
        issues.push({
          code: 'SCENE_OVER_FLAT',
          frameIndex: i,
          ratio: sceneInfo.flatRatio,
          message: `${tag} flat 9x9 window share is ${(sceneInfo.flatRatio * 100).toFixed(1)}% (limit ${(maxFlatRatio * 100).toFixed(1)}%).`,
        });
      }
      if (sceneInfo.medianContrast < minContrast) {
        issues.push({
          code: 'SCENE_LOW_CONTRAST',
          frameIndex: i,
          ratio: sceneInfo.medianContrast,
          message: `${tag} median 9x9 local contrast is ${sceneInfo.medianContrast.toFixed(3)} (min ${minContrast.toFixed(3)}).`,
        });
      }
      if (sceneInfo.dead8Ratio > maxDead8Ratio) {
        issues.push({
          code: 'SCENE_DEAD_DARK_BLOCKS',
          frameIndex: i,
          ratio: sceneInfo.dead8Ratio,
          message: `${tag} featureless dark 8x8 block share is ${(sceneInfo.dead8Ratio * 100).toFixed(1)}% (limit ${(maxDead8Ratio * 100).toFixed(1)}%).`,
        });
      }
      if (sceneInfo.hotRatio > maxHotRatio) {
        issues.push({
          code: 'SCENE_HOT_OVEREXPOSED',
          frameIndex: i,
          ratio: sceneInfo.hotRatio,
          message: `${tag} hot saturated highlight share is ${(sceneInfo.hotRatio * 100).toFixed(2)}% (limit ${(maxHotRatio * 100).toFixed(2)}%); reserve hot colours for small emitters.`,
        });
      }
    }
  }

  const transitions = [];
  let transitionStats = null;
  if (frameList.length > 1) {
    const pairCount = checkLoopWrap ? frameList.length : frameList.length - 1;
    let maxChangedSpan = 0;
    for (let i = 0; i < pairCount; i += 1) {
      const next = (i + 1) % frameList.length;
      const delta = measureFrameDelta(frameList[i], frameList[next]);
      if (delta.changedSpanPx > maxChangedSpan) maxChangedSpan = delta.changedSpanPx;
      transitions.push({
        from: i,
        to: next,
        changedPixels: delta.changedPixels,
        fullFrameRatio: Number(delta.fullFrameRatio.toFixed(4)),
        activeAreaRatio: Number(delta.activeAreaRatio.toFixed(4)),
        changedSpanPx: delta.changedSpanPx,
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

    const ratios = transitions.map((t) => t.fullFrameRatio).sort((a, b) => a - b);
    const mean = ratios.reduce((s, v) => s + v, 0) / Math.max(1, ratios.length);
    const median = percentile(ratios, 0.5);
    const p95 = percentile(ratios, 0.95);
    const max = ratios[ratios.length - 1] ?? 0;
    transitionStats = {
      mean: Number(mean.toFixed(4)),
      median: Number(median.toFixed(4)),
      p95: Number(p95.toFixed(4)),
      max: Number(max.toFixed(4)),
      maxChangedSpanPx: maxChangedSpan,
    };

    // D2: PULSE & LARGE_FRAME_STEP rhythm checks (distilled from pixelcore checks.md §7)
    if (transitions.length >= 3) {
      const heavySteps = transitions.filter((t) => t.fullFrameRatio >= 0.08);
      if (checkPulse && heavySteps.length >= 2) {
        issues.push({
          code: 'MOTION_PULSE',
          frameIndex: heavySteps[0].to,
          count: heavySteps.length,
          message: `${heavySteps.length} frame steps re-toned >=8% of the frame (PULSE); flicker flame pixels instead of cast light, or use ordered spread.`,
        });
      } else if (median > 0 && max >= 0.08 && max >= median * 6) {
        const spike = transitions.find((t) => t.fullFrameRatio === max);
        issues.push({
          code: 'LARGE_FRAME_STEP',
          frameIndex: spike?.to ?? 0,
          ratio: max,
          message: `frame[${spike?.from}] -> frame[${spike?.to}] spiked to ${(max * 100).toFixed(1)}% (>=6x median ${(median * 100).toFixed(1)}%); check for loop seam pop.`,
        });
      }
    }

    if (checkMover && maxChangedSpan < 2) {
      issues.push({
        code: 'FAINT_MOVER',
        frameIndex: 0,
        message: `animated subject changed across <=1px span (maxChangedSpanPx=${maxChangedSpan}); reads as static shimmer at 1x.`,
      });
    }
  }

  return {
    target: label,
    mode,
    passed: issues.length === 0,
    frameCount: frameList.length,
    frames: frameReports,
    transitions,
    transitionStats,
    issues,
  };
}

function parseCli(argv) {
  const opts = { json: false, inputs: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--mode') opts.mode = argv[++i];
    else if (a === '--role') opts.role = argv[++i];
    else if (a === '--frames') opts.frames = Number(argv[++i]);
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
    else if (a === '--twin-threshold') opts.twinThreshold = Number(argv[++i]);
    else if (a === '--allow-translucent') opts.allowTranslucent = true;
    else if (a === '--check-specks') opts.checkSpecks = true;
    else if (a === '--check-pulse') opts.checkPulse = true;
    else if (a === '--check-mover') opts.checkMover = true;
    else if (a === '--calm-loop') opts.calmLoop = true;
    else if (a === '--check-loop-wrap') opts.checkLoopWrap = true;
    else if (a === '--dark') opts.dark = true;
    else if (a === '--calm') opts.calm = true;
    else if (a === '--json') opts.json = true;
    else if (!a.startsWith('--')) opts.inputs.push(a);
  }
  return opts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { inputs, json, ...opts } = parseCli(process.argv.slice(2));
  if (inputs.length === 0) {
    console.error(
      'Usage: npm run pixel:audit -- <sprite.png> [--mode sprite|scene|twins] [--frames N] [--grid CxR] [--calm-loop] [--dark] [--calm] [--check-specks] [--json]',
    );
    process.exit(1);
  }
  try {
    const report =
      opts.mode === 'twins' && inputs.length > 1
        ? auditTwinSprites(inputs, { threshold: opts.twinThreshold })
        : auditPixelCraft(inputs[0], opts);
    if (json) {
      console.log(JSON.stringify(report, null, 2));
    } else if (report.passed) {
      console.log(`[pixel:audit] PASS (${opts.mode ?? 'sprite'}) ${inputs.join(', ')}`);
    } else {
      console.error(`[pixel:audit] FAIL (${report.issues.length} issue(s)):`);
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

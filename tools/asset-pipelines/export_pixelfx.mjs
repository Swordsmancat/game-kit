#!/usr/bin/env node
/**
 * Offline dual-plane sprite sheet exporter for `game-kit`'s MIT-clean `pixelfx` library.
 *
 * Unlike single-pass baking (which muddies additive glow over bright floors or multiply lightmaps),
 * this exporter separates `frame.color` and `frame.light` into two crisp PNG sprite sheets:
 *   - `<slug>.color.png`     -> pure pixel colors (`units` / `fx` layer)
 *   - `<slug>.light.png`     -> additive glow plane (`emissiveOverlay.glowRoot` / `bloomRoot`)
 *   - `<slug>.manifest.json` -> DualPlaneSheetManifest + Aseprite-compatible `frames[]` + `act` timing
 *   - `<slug>.manifest.ts`   -> typed TS manifest for `loadDualPlanePixelfxSheet()`
 *
 * Also supports:
 *   - `--bible <visual-bible.json>` + `--ramp <token-or-role>` for automatic palette unification
 *   - `--provenance <assets/asset-provenance.json>` to upsert a `validate_asset_manifest.py`-compliant entry
 *   - Both built-in library IDs (`--id ice/frost-nova`) and custom game effect files (`--file games/.../fx.js`)
 */
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, parse, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import {
  fileHash, importEffect, pin, posixRelative, projectPath, projectRoot, REPO_ROOT, sha256, VENDOR_DIR,
} from './pixelfx_project.mjs';

export const exporter = { name: 'game-kit/export_pixelfx', version: 2, upstream: pin.repo, versionPin: pin.version, commit: pin.commitSha };

const coreMod = await import(pathToFileURL(join(VENDOR_DIR, 'src', 'core', 'index.js')).href);
const pngMod = await import(pathToFileURL(join(VENDOR_DIR, 'tools', 'lib', 'png.mjs')).href);

const {
  createFrame,
  clearFrame,
  createFx,
  composite,
  actTiming,
  fit,
  hex,
  toHex,
} = coreMod;
const { encodePNG } = pngMod;

function hexLuminance(h) {
  const c = hex(h);
  const r = c & 255;
  const g = (c >>> 8) & 255;
  const b = (c >>> 16) & 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function darkenHex(h, factor) {
  const c = hex(h);
  const r = Math.max(0, Math.min(255, Math.round((c & 255) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(((c >>> 8) & 255) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(((c >>> 16) & 255) * factor)));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

function brightenTowardWhite(h, mix) {
  const c = hex(h);
  const r = Math.round((c & 255) * (1 - mix) + 255 * mix);
  const g = Math.round(((c >>> 8) & 255) * (1 - mix) + 255 * mix);
  const b = Math.round(((c >>> 16) & 255) * (1 - mix) + 255 * mix);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

export function extractBibleRamp(bible, tokenOrRole, steps = 5, includeHotCore = true) {
  const tokens = bible?.palette_tokens;
  if (!tokens) return null;
  const collected = [];
  const target = tokenOrRole?.trim();
  if (target && tokens[target]?.hex?.length) {
    collected.push(...tokens[target].hex);
  } else if (target) {
    for (const tok of Object.values(tokens)) {
      if (tok.role === target && tok.hex?.length) collected.push(...tok.hex);
    }
  } else {
    for (const key of bible?.layers_60_30_10?.accent_alert_10 ?? []) {
      if (tokens[key]?.hex?.length) {
        collected.push(...tokens[key].hex);
        break;
      }
    }
    if (collected.length === 0) {
      for (const tok of Object.values(tokens)) {
        if ((tok.role === 'accent' || tok.role === 'fx') && tok.hex?.length) {
          collected.push(...tok.hex);
          break;
        }
      }
    }
  }
  const unique = Array.from(new Set(collected.map((s) => String(s).trim()).filter(Boolean)));
  if (unique.length === 0) return null;
  unique.sort((a, b) => hexLuminance(a) - hexLuminance(b));
  const expanded = [...unique];
  if (hexLuminance(unique[0]) > 55) expanded.unshift(darkenHex(unique[0], 0.42));
  if (includeHotCore && hexLuminance(unique[unique.length - 1]) < 238) {
    expanded.push(brightenTowardWhite(unique[unique.length - 1], 0.72));
  }
  return fit(expanded, Math.max(2, steps)).map(toHex);
}

function extractColorRgba(frame) {
  const n = frame.w * frame.h;
  const out = new Uint8ClampedArray(n * 4);
  const C = frame.color;
  for (let i = 0; i < n; i += 1) {
    const c = C[i];
    const j = i * 4;
    out[j] = c & 255;
    out[j + 1] = (c >>> 8) & 255;
    out[j + 2] = (c >>> 16) & 255;
    out[j + 3] = c >>> 24;
  }
  return out;
}

function extractLightRgba(frame, lightK = 1) {
  const n = frame.w * frame.h;
  const out = new Uint8ClampedArray(n * 4);
  const L = frame.light;
  let visible = false;
  for (let i = 0; i < n; i += 1) {
    const l = L[i] & 0xffffff;
    if (!l || lightK <= 0) continue;
    const r = Math.min(255, Math.round((l & 255) * lightK));
    const g = Math.min(255, Math.round(((l >>> 8) & 255) * lightK));
    const b = Math.min(255, Math.round(((l >>> 16) & 255) * lightK));
    const a = Math.max(r, g, b);
    if (a <= 0) continue;
    visible = true;
    const j = i * 4;
    out[j] = Math.min(255, Math.round((r * 255) / a));
    out[j + 1] = Math.min(255, Math.round((g * 255) / a));
    out[j + 2] = Math.min(255, Math.round((b * 255) / a));
    out[j + 3] = a;
  }
  return { rgba: out, visible };
}

function blitSheet(frames, w, h, cols, rows) {
  const sheetW = cols * w;
  const sheetH = rows * h;
  const out = new Uint8Array(sheetW * sheetH * 4);
  for (let i = 0; i < frames.length; i += 1) {
    const src = frames[i];
    const ox = (i % cols) * w;
    const oy = Math.floor(i / cols) * h;
    for (let y = 0; y < h; y += 1) {
      const srcOff = y * w * 4;
      const dstOff = ((oy + y) * sheetW + ox) * 4;
      out.set(src.subarray(srcOff, srcOff + w * 4), dstOff);
    }
  }
  return { width: sheetW, height: sheetH, data: out };
}

function kebabToCamel(str) {
  return str.replace(/[^a-zA-Z0-9]+([a-zA-Z0-9])/g, (_, ch) => ch.toUpperCase()).replace(/^[^a-zA-Z_$]/, '_');
}

export function recipeDigest(entry) {
  const { source, license, rawFile, outputPath, importParams, rebuild } = entry;
  return sha256(JSON.stringify({ source, license, rawFile, outputPath, importParams, rebuild }, (_, item) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.keys(item).sort().map((key) => [key, item[key]])) : item));
}

// Verification uses the same writer, with a private empty destination tree.
export async function exportPixelfxDualPlane(config, destination) {
  const {
    id,
    file,
    outDir,
    name: customName,
    biblePath,
    ramp,
    optsJson,
    fps: customFps,
    seed = 1,
    noActor = true,
    includeComposite = false,
    provenancePath,
    layer = 'both',
  } = config;

  if (Boolean(id) === Boolean(file)) {
    throw new Error('Provide exactly one of --id <category/name> or --file <path/to/effect.js>.');
  }
  const license = file ? (typeof config.license === 'string' && config.license.trim()) : 'MIT';
  if (!license || license.startsWith('--')) throw new Error('Custom --file requires an explicit project --license declaration.');
  if (id && (!/^[a-z0-9-]+\/[a-z0-9-]+$/.test(id) || config.license !== undefined)) {
    throw new Error('Use --id category/name for built-in effects only; --license is for --file.');
  }
  if (!outDir) {
    throw new Error('Missing required --out-dir <directory>.');
  }

  const root = config.project != null ? projectRoot(config.project) : null;
  const outputRoot = destination ?? root;
  const effectFile = file ? projectPath(root, file) : join(VENDOR_DIR, 'src', 'fx', `${id}.js`);
  const absOutDir = projectPath(outputRoot, outDir);
  const absProv = provenancePath ? projectPath(outputRoot, provenancePath) : null;
  const absBible = biblePath ? projectPath(root, biblePath) : null;
  const slug = customName ?? parse(effectFile).name;
  if (!/^[a-z0-9_]+(?:[-._][a-z0-9_]+)*$/i.test(slug)) throw new Error(`Invalid effect name: ${slug}`);
  if (!['both', 'back', 'front'].includes(layer) || !Number.isFinite(seed) || (customFps != null && !(Number.isFinite(customFps) && customFps > 0))) {
    throw new Error('Expected a finite --seed, positive --fps and --layer both|front|back.');
  }
  if (ramp && !absBible) throw new Error('--ramp requires --bible');
  for (const suffix of ['color.png', 'light.png', 'composite.png', 'manifest.ts', 'manifest.json']) {
    const path = projectPath(outputRoot, join(absOutDir, `${slug}.${suffix}`));
    if ([absProv, effectFile, absBible].includes(path)) throw new Error(`Conflicting output: ${path}`);
  }
  if (absProv && [effectFile, absBible].includes(absProv)) throw new Error('Provenance must not overwrite an input');
  const existing = absProv && existsSync(absProv)
    ? JSON.parse(readFileSync(absProv, 'utf8')) : { formatVersion: 1, assets: [] };
  if (existing.formatVersion !== 1 || !Array.isArray(existing.assets)) throw new Error('Expected asset-provenance formatVersion 1 and assets[]');
  if (!existsSync(effectFile)) {
    throw new Error(`Effect module not found: ${effectFile}`);
  }

  if (id && realpathSync(effectFile) !== join(realpathSync(VENDOR_DIR), 'src', 'fx', `${id}.js`)) {
    throw new Error('Built-in effect must resolve inside the pinned library.');
  }
  const dependencies = Object.create(null);
  const mod = await importEffect(effectFile, file && root, absProv && dependencies);
  const meta = mod.meta;
  if (!meta || !Array.isArray(meta.size) || !Array.isArray(meta.origin)) {
    throw new Error(`Invalid pixelfx module (missing meta.size/origin): ${effectFile}`);
  }

  const effectId = id ?? `custom/${parse(effectFile).name}`;
  const userOpts = optsJson ? JSON.parse(optsJson) : {};
  if (!userOpts || typeof userOpts !== 'object' || Array.isArray(userOpts)) throw new Error('--opts must be a JSON object');
  const bible = absBible ? readFileSync(absBible) : null;
  let biblePalette = null;
  if (bible && !userOpts.palette) {
    biblePalette = extractBibleRamp(JSON.parse(bible), ramp);
    if (!biblePalette) throw new Error(`Missing palette ramp: ${ramp ?? 'accent'}`);
  }

  const [w, h] = meta.size;
  const [ox, oy] = meta.origin;
  const fps = Math.max(1, Number(customFps ?? meta.fps ?? 24));
  const duration = Number(meta.duration ?? 1);
  const frameCount = Math.max(1, Math.round(duration * fps));

  if (![w, h, frameCount].every((n) => Number.isSafeInteger(n) && n > 0) || frameCount > 100000 || w * h * frameCount > 64 * 1024 * 1024) {
    throw new Error('Invalid or oversized pixelfx sheet');
  }
  const playOpts = {
    x: ox,
    y: oy,
    seed,
    ...(biblePalette ? { palette: biblePalette } : {}),
    ...userOpts,
    ...(noActor ? { actor: null } : {}),
  };

  if (!Number.isFinite(playOpts.seed)) throw new Error('Expected finite seed in --opts');
  const inst = createFx(mod, playOpts);
  const frame = createFrame(w, h);
  const dt = 1 / fps;
  const lightK = Number(playOpts.light ?? 1);

  const colorFrames = [];
  const lightFrames = [];
  const compositeFrames = [];
  let hasLight = false;

  for (let i = 0; i < frameCount; i += 1) {
    if (i > 0) inst.update(dt);
    clearFrame(frame);
    if (layer === 'back') inst.draw(frame, 'back');
    else if (layer === 'front') inst.draw(frame, 'front');
    else inst.draw(frame);

    colorFrames.push(extractColorRgba(frame));
    const lightPlane = extractLightRgba(frame, lightK);
    if (lightPlane.visible) hasLight = true;
    lightFrames.push(lightPlane.rgba);
    if (includeComposite) {
      const comp = new Uint8ClampedArray(w * h * 4);
      composite(frame, comp, null, lightK);
      compositeFrames.push(comp);
    }
  }

  const cols = Math.min(frameCount, Math.max(1, Math.ceil(Math.sqrt((frameCount * h) / w))));
  const rows = Math.ceil(frameCount / cols);

  mkdirSync(absOutDir, { recursive: true });

  const colorFileName = `${slug}.color.png`;
  const lightFileName = hasLight ? `${slug}.light.png` : null;
  const compositeFileName = includeComposite ? `${slug}.composite.png` : null;

  const colorSheet = blitSheet(colorFrames, w, h, cols, rows);
  const colorPath = join(absOutDir, colorFileName);
  writeFileSync(colorPath, encodePNG(colorSheet.width, colorSheet.height, colorSheet.data));

  let lightPath = null;
  if (hasLight && lightFileName) {
    const lightSheet = blitSheet(lightFrames, w, h, cols, rows);
    lightPath = join(absOutDir, lightFileName);
    writeFileSync(lightPath, encodePNG(lightSheet.width, lightSheet.height, lightSheet.data));
  }

  let compositePath = null;
  if (includeComposite && compositeFileName) {
    const compSheet = blitSheet(compositeFrames, w, h, cols, rows);
    compositePath = join(absOutDir, compositeFileName);
    writeFileSync(compositePath, encodePNG(compSheet.width, compSheet.height, compSheet.data));
  }

  const rawAct = mod.act ? actTiming(mod) : null;
  const act = rawAct
    ? {
        windup: Number(rawAct.windup ?? 0),
        recovery: Number(rawAct.recovery ?? 0),
        hits: (rawAct.hits ?? []).map((hit, index) => ({
          t: Number(hit.t ?? 0),
          freeze: Number(hit.freeze ?? 0),
          index,
        })),
        duration,
      }
    : null;

  const rawFile = posixRelative(root && id ? VENDOR_DIR : root ?? REPO_ROOT, effectFile);
  const sourceUri = file ? `local:${rawFile}` : `github:${pin.repo}@${pin.commitSha.slice(0, 12)}#${effectId}`;

  const manifest = {
    formatVersion: 1,
    id: effectId,
    name: String(meta.name ?? slug),
    source: sourceUri,
    license,
    frameSize: [w, h],
    pivot: [ox, oy],
    fps,
    loop: Boolean(meta.loop),
    frameCount,
    columns: cols,
    rows,
    colorImage: colorFileName,
    lightImage: lightFileName,
    hasLight,
    act,
  };

  // Aseprite-compatible JSON metadata alongside DualPlaneSheetManifest
  const asepriteFrames = Array.from({ length: frameCount }, (_, i) => ({
    filename: `${slug} ${i}`,
    frame: { x: (i % cols) * w, y: Math.floor(i / cols) * h, w, h },
    rotated: false,
    trimmed: false,
    spriteSourceSize: { x: 0, y: 0, w, h },
    sourceSize: { w, h },
    duration: Math.round(1000 / fps),
  }));

  const manifestJsonPath = join(absOutDir, `${slug}.manifest.json`);
  const manifestTsPath = join(absOutDir, `${slug}.manifest.ts`);
  const outputPath = (path) => path && posixRelative(outputRoot ?? dirname(absProv), path);
  const entry = absProv && {
    id: `pixelfx/${slug}`,
    kind: '2d-sprite',
    source: sourceUri,
    license,
    rawFile,
    outputPath: outputPath(colorPath),
    selectedInBuild: true,
    ...(root && {
      pathBase: 'project',
      rebuild: {
        version: 1,
        exporter,
        rawFileBase: id ? 'library' : 'project',
        sourceSha256: fileHash(effectFile),
        bibleSha256: bible ? sha256(bible) : null,
        dependencies,
      },
    }),
    importParams: {
      id: effectId, fps, seed: playOpts.seed, layer, noActor,
      bible: absBible ? posixRelative(root ?? REPO_ROOT, absBible) : null,
      ramp: ramp ?? null,
      hasLight,
      lightOutputPath: outputPath(lightPath),
      ...(root && {
        name: slug,
        opts: userOpts,
        palette: inst.options.palette ?? null,
        includeComposite,
        compositeOutputPath: outputPath(compositePath),
        manifestJsonPath: outputPath(manifestJsonPath),
        manifestTsPath: outputPath(manifestTsPath),
      }),
    },
    meta2d: {
      alphaEdgeClean: true,
      anchor: [ox / w, oy / h].map((v) => Number(Math.max(0, Math.min(1, v)).toFixed(4))),
      frameCount,
      clips: [slug],
      frameSize: [w, h],
      fps,
      loop: Boolean(meta.loop),
    },
  };
  writeFileSync(
    manifestJsonPath,
    `${JSON.stringify(
      {
        ...manifest,
        frames: asepriteFrames,
        meta: {
          app: exporter.name,
          version: String(exporter.version),
          ...(entry?.rebuild && { recipeSha256: recipeDigest(entry) }),
          image: colorFileName,
          format: 'RGBA8888',
          size: { w: cols * w, h: rows * h },
          scale: '1',
          frameTags: [{ name: slug, from: 0, to: frameCount - 1, direction: 'forward' }],
        },
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  const varName = `${kebabToCamel(slug)}PixelfxManifest`;
  writeFileSync(
    manifestTsPath,
    `// AUTO-GENERATED by tools/asset-pipelines/export_pixelfx.mjs. Do not edit by hand.\nimport type { DualPlaneSheetManifest } from '@game-kit/plugin-pixelfx/pure';\n\nexport const ${varName}: DualPlaneSheetManifest = ${JSON.stringify(manifest, null, 2)} as const;\n`,
    'utf8',
  );

  if (entry) {
    mkdirSync(dirname(absProv), { recursive: true });
    const idx = existing.assets.findIndex((a) => a.id === entry.id);
    if (idx >= 0) existing.assets[idx] = entry;
    else existing.assets.push(entry);
    writeFileSync(absProv, `${JSON.stringify(existing, null, 2)}\n`, 'utf8');
  }

  return {
    manifest,
    files: {
      colorPath,
      lightPath,
      compositePath,
      manifestJsonPath,
      manifestTsPath,
      provenancePath: absProv,
    },
  };
}

export async function runExportCli(args, project) {
  const strings = ['project', 'id', 'file', 'license', 'out-dir', 'name', 'bible', 'ramp', 'opts', 'fps', 'seed', 'layer', 'provenance'];
  const { values: v, positionals } = parseArgs({ args, allowPositionals: true, options: {
    ...Object.fromEntries(strings.map((key) => [key, { type: 'string' }])),
    'with-actor': { type: 'boolean' }, 'no-actor': { type: 'boolean' }, composite: { type: 'boolean' },
  } });
  if (positionals.length) {
    if (v.file || v.id || positionals.length > 1) throw new Error('Expected one effect file or library id');
    const [target] = positionals;
    if (/\.m?js$/.test(target) || existsSync(projectPath(project ?? v.project, target))) v.file = target;
    else v.id = target;
  }
  const { manifest: m, files } = await exportPixelfxDualPlane({
    project: project ?? v.project, id: v.id, file: v.file, license: v.license, outDir: v['out-dir'], name: v.name,
    biblePath: v.bible, ramp: v.ramp, optsJson: v.opts, fps: v.fps === undefined ? undefined : Number(v.fps),
    seed: v.seed === undefined ? undefined : Number(v.seed), layer: v.layer, provenancePath: v.provenance,
    noActor: !v['with-actor'] || !!v['no-actor'], includeComposite: !!v.composite,
  });
  console.log(`[pixelfx:export] ${m.id} (${m.frameCount}f ${m.frameSize[0]}x${m.frameSize[1]} @${m.fps}fps, light=${m.hasLight}) -> ${files.colorPath}`);
  if (files.lightPath) console.log(`  light:      ${files.lightPath}`);
  console.log(`  manifest:   ${files.manifestTsPath}`);
  if (files.provenancePath) console.log(`  provenance: ${files.provenancePath}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  runExportCli(process.argv.slice(2)).catch((err) => {
    console.error(`[pixelfx:export] FAILED: ${err.message}`);
    process.exitCode = 1;
  });
}

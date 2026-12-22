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
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const VENDOR_DIR = join(REPO_ROOT, 'packages', 'plugin-pixelfx', 'vendor');
const PIN_PATH = join(VENDOR_DIR, 'UPSTREAM_PIN.json');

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

function toPosix(p) {
  return p.replace(/\\/g, '/');
}

export async function exportPixelfxDualPlane(config) {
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

  if (!id && !file) {
    throw new Error('Provide either --id <category/name> or --file <path/to/effect.js>.');
  }
  if (!outDir) {
    throw new Error('Missing required --out-dir <directory>.');
  }

  const effectFile = file
    ? resolve(file)
    : join(VENDOR_DIR, 'src', 'fx', `${id}.js`);
  if (!existsSync(effectFile)) {
    throw new Error(`Effect module not found: ${effectFile}`);
  }

  const mod = await import(`${pathToFileURL(effectFile).href}?t=${Date.now()}`);
  const meta = mod.meta;
  if (!meta || !Array.isArray(meta.size) || !Array.isArray(meta.origin)) {
    throw new Error(`Invalid pixelfx module (missing meta.size/origin): ${effectFile}`);
  }

  const pin = existsSync(PIN_PATH) ? JSON.parse(readFileSync(PIN_PATH, 'utf8')) : null;
  const effectId = id ?? `custom/${basename(effectFile, '.js')}`;
  const slug = customName ?? basename(effectFile, '.js');

  const userOpts = optsJson ? JSON.parse(optsJson) : {};
  let biblePalette = null;
  if (biblePath && !userOpts.palette) {
    const bible = JSON.parse(readFileSync(resolve(biblePath), 'utf8'));
    biblePalette = extractBibleRamp(bible, ramp);
  }

  const [w, h] = meta.size;
  const [ox, oy] = meta.origin;
  const fps = Math.max(1, Number(customFps ?? meta.fps ?? 24));
  const duration = Number(meta.duration ?? 1);
  const frameCount = Math.max(1, Math.round(duration * fps));

  const playOpts = {
    x: ox,
    y: oy,
    seed,
    ...(biblePalette ? { palette: biblePalette } : {}),
    ...userOpts,
    ...(noActor ? { actor: null } : {}),
  };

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

  const absOutDir = resolve(outDir);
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

  const sourceUri = file
    ? `local:${toPosix(relative(REPO_ROOT, effectFile))}`
    : `github:${pin?.repo ?? 'patch-gg/pixelfx'}@${pin?.commitSha?.slice(0, 12) ?? 'main'}#${effectId}`;

  const manifest = {
    formatVersion: 1,
    id: effectId,
    name: String(meta.name ?? slug),
    source: sourceUri,
    license: 'MIT',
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
  writeFileSync(
    manifestJsonPath,
    `${JSON.stringify(
      {
        ...manifest,
        frames: asepriteFrames,
        meta: {
          app: 'game-kit/export_pixelfx',
          version: '1',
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
  const manifestTsPath = join(absOutDir, `${slug}.manifest.ts`);
  writeFileSync(
    manifestTsPath,
    `// AUTO-GENERATED by tools/asset-pipelines/export_pixelfx.mjs. Do not edit by hand.\nimport type { DualPlaneSheetManifest } from '@game-kit/plugin-pixelfx/pure';\n\nexport const ${varName}: DualPlaneSheetManifest = ${JSON.stringify(manifest, null, 2)} as const;\n`,
    'utf8',
  );

  let provenanceUpdated = null;
  if (provenancePath) {
    const absProv = resolve(provenancePath);
    const provDir = dirname(absProv);
    mkdirSync(provDir, { recursive: true });
    const existing = existsSync(absProv)
      ? JSON.parse(readFileSync(absProv, 'utf8'))
      : { formatVersion: 1, assets: [] };
    if (!Array.isArray(existing.assets)) existing.assets = [];

    const entryId = `pixelfx/${slug}`;
    const anchorX = Number(Math.max(0, Math.min(1, ox / w)).toFixed(4));
    const anchorY = Number(Math.max(0, Math.min(1, oy / h)).toFixed(4));
    const provEntry = {
      id: entryId,
      kind: '2d-sprite',
      source: sourceUri,
      license: 'MIT',
      rawFile: toPosix(relative(REPO_ROOT, effectFile)),
      outputPath: toPosix(relative(provDir, colorPath)),
      selectedInBuild: true,
      importParams: {
        id: effectId,
        fps,
        seed,
        layer,
        noActor,
        bible: biblePath ? toPosix(relative(REPO_ROOT, resolve(biblePath))) : null,
        ramp: ramp ?? null,
        hasLight,
        lightOutputPath: lightPath ? toPosix(relative(provDir, lightPath)) : null,
      },
      meta2d: {
        alphaEdgeClean: true,
        anchor: [anchorX, anchorY],
        frameCount,
        clips: [slug],
        frameSize: [w, h],
        fps,
        loop: Boolean(meta.loop),
      },
    };

    const idx = existing.assets.findIndex((a) => a.id === entryId);
    if (idx >= 0) existing.assets[idx] = provEntry;
    else existing.assets.push(provEntry);
    writeFileSync(absProv, `${JSON.stringify(existing, null, 2)}\n`, 'utf8');
    provenanceUpdated = absProv;
  }

  return {
    manifest,
    files: {
      colorPath,
      lightPath,
      compositePath,
      manifestJsonPath,
      manifestTsPath,
      provenancePath: provenanceUpdated,
    },
  };
}

function parseCliArgs(argv) {
  const cfg = {
    noActor: true,
    includeComposite: false,
    seed: 1,
    layer: 'both',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--id') cfg.id = argv[++i];
    else if (a === '--file') cfg.file = argv[++i];
    else if (a === '--out-dir') cfg.outDir = argv[++i];
    else if (a === '--name') cfg.name = argv[++i];
    else if (a === '--bible') cfg.biblePath = argv[++i];
    else if (a === '--ramp') cfg.ramp = argv[++i];
    else if (a === '--opts') cfg.optsJson = argv[++i];
    else if (a === '--fps') cfg.fps = Number(argv[++i]);
    else if (a === '--seed') cfg.seed = Number(argv[++i]);
    else if (a === '--layer') cfg.layer = argv[++i];
    else if (a === '--provenance') cfg.provenancePath = argv[++i];
    else if (a === '--with-actor') cfg.noActor = false;
    else if (a === '--no-actor') cfg.noActor = true;
    else if (a === '--composite') cfg.includeComposite = true;
    else if (!a.startsWith('--') && !cfg.id && !cfg.file) {
      if (a.endsWith('.js') || existsSync(resolve(a))) cfg.file = a;
      else cfg.id = a;
    }
  }
  return cfg;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const cfg = parseCliArgs(process.argv.slice(2));
  exportPixelfxDualPlane(cfg)
    .then((res) => {
      const m = res.manifest;
      console.log(
        `[pixelfx:export] ${m.id} (${m.frameCount}f ${m.frameSize[0]}x${m.frameSize[1]} @${m.fps}fps, light=${m.hasLight}) -> ${res.files.colorPath}`,
      );
      if (res.files.lightPath) console.log(`  light:      ${res.files.lightPath}`);
      console.log(`  manifest:   ${res.files.manifestTsPath}`);
      if (res.files.provenancePath) console.log(`  provenance: ${res.files.provenancePath}`);
    })
    .catch((err) => {
      console.error(`[pixelfx:export] FAILED: ${err instanceof Error ? err.message : String(err)}`);
      console.error(
        'Usage: node tools/asset-pipelines/export_pixelfx.mjs --id <cat/name> --out-dir <dir> [--bible <path>] [--ramp <token>] [--provenance <path>]',
      );
      process.exit(1);
    });
}

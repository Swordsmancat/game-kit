import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { crc32, inflateSync } from 'node:zlib';
import { exporter, exportPixelfxDualPlane, recipeDigest } from './export_pixelfx.mjs';
import { fileHash, posixRelative, projectPath, VENDOR_DIR } from './pixelfx_project.mjs';

const json = (path) => JSON.parse(readFileSync(path, 'utf8'));
const object = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value) => typeof value === 'string' && !!value.trim();

// The exporter writes noninterlaced RGBA8. Check chunk integrity and hash decoded
// scanlines, including transparent RGB, independent of filters/deflate settings.
function pixels(path) {
  const png = readFileSync(path);
  const invalid = () => new Error(`Invalid RGBA8 PNG: ${path}`);
  if (png.toString('hex', 0, 8) !== '89504e470d0a1a0a') throw invalid();
  let width, height, end = false;
  const chunks = [];
  for (let offset = 8; offset < png.length;) {
    const len = png.readUInt32BE(offset);
    const type = png.toString('latin1', offset + 4, offset + 8);
    const next = offset + 12 + len;
    if (next > png.length || crc32(png.subarray(offset + 4, next - 4)) !== png.readUInt32BE(next - 4)) throw invalid();
    const body = png.subarray(offset + 8, next - 4);
    if (type === 'IHDR') {
      if (offset !== 8 || len !== 13 || body.toString('hex', 8) !== '0806000000') throw invalid();
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      if (!width || !height || width * height > 128 * 1024 * 1024) throw invalid();
    } else if (type === 'IDAT') chunks.push(body);
    else if (type === 'IEND') end = len === 0 && next === png.length;
    else if (/^[A-Z]/.test(type) && type !== 'PLTE') throw invalid();
    offset = next;
  }
  if (!end || !width || !chunks.length) throw invalid();
  const stride = 1 + width * 4;
  const raw = inflateSync(chunks.length === 1 ? chunks[0] : Buffer.concat(chunks), { maxOutputLength: stride * height });
  if (raw.length !== stride * height) throw invalid();
  const hash = createHash('sha256');
  for (let row = 0; row < raw.length; row += stride) {
    const filter = raw[row];
    if (filter > 4) throw invalid();
    for (let i = row + 1; filter && i < row + stride; i++) {
      const a = i - row > 4 ? raw[i - 4] : 0;
      const b = row ? raw[i - stride] : 0;
      const c = row && i - row > 4 ? raw[i - stride - 4] : 0;
      const da = Math.abs(b - c), db = Math.abs(a - c), dc = Math.abs(a + b - 2 * c);
      const paeth = da <= db && da <= dc ? a : db <= dc ? b : c;
      raw[i] += filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a + b) >> 1 : paeth;
    }
    hash.update(raw.subarray(row + 1, row + stride));
  }
  return { width, height, rgbaSha256: hash.digest('hex') };
}

function outputs(root, provenance, entry) {
  const p = entry.importParams;
  const legacy = entry.pathBase === undefined;
  const path = (value) => {
    if (!text(value)) throw new Error('Missing output path');
    return legacy ? projectPath(root, resolve(dirname(provenance), value)) : projectPath(root, value, true);
  };
  const color = path(entry.outputPath);
  const result = { color: pixels(color) };
  if (p.hasLight || p.lightOutputPath) result.light = pixels(path(p.lightOutputPath));
  if (legacy) return result;
  if (p.includeComposite || p.compositeOutputPath) result.composite = pixels(path(p.compositeOutputPath));
  const sheet = json(path(p.manifestJsonPath));
  if (sheet.colorImage !== basename(color) || sheet.lightImage !== (p.lightOutputPath ? basename(p.lightOutputPath) : null) ||
      sheet.hasLight !== !!result.light || !Array.isArray(sheet.frames) || sheet.frames.length !== sheet.frameCount ||
      !Array.isArray(sheet.pivot) || !Array.isArray(sheet.frameSize)) throw new Error('Invalid sheet manifest or plane references');
  for (const plane of Object.values(result)) {
    if (plane.width !== sheet.columns * sheet.frameSize[0] || plane.height !== sheet.rows * sheet.frameSize[1]) {
      throw new Error('PNG dimensions do not match sheet grid');
    }
  }
  result.sheet = sheet;
  result.typescript = fileHash(path(p.manifestTsPath));
  return result;
}

function inspectInputs(root, entry, sheet, issues) {
  const { rebuild: r, importParams: p } = entry;
  if (entry.pathBase === undefined && r === undefined) {
    issues.push('Legacy: rawFile/bible were framework-relative, output paths manifest-relative; no pinned recipe. Review custom license.');
    return 'legacy';
  }
  if (entry.pathBase !== 'project' || r?.version !== 1 || !['project', 'library'].includes(r.rawFileBase) ||
      !object(r.dependencies) || !object(p.opts) || !text(p.name) || !text(entry.license) || !text(p.id) ||
      !Number.isFinite(p.seed) || !Number.isFinite(p.fps) || p.fps <= 0 || !['back', 'front', 'both'].includes(p.layer) ||
      typeof p.noActor !== 'boolean' || typeof p.includeComposite !== 'boolean' || typeof p.hasLight !== 'boolean' ||
      !(p.bible === null || text(p.bible)) || !(p.ramp === null || text(p.ramp))) throw new Error('Incomplete or unsupported rebuild recipe');
  const library = r.rawFileBase === 'library';
  if (library && (!/^[a-z0-9-]+\/[a-z0-9-]+$/.test(p.id) || entry.rawFile !== `src/fx/${p.id}.js` || entry.license !== 'MIT')) {
    throw new Error('Invalid library source or license');
  }
  let state = 'ready';
  function changed(reason) {
    issues.push(reason);
    if (state === 'ready') state = 'changed';
  }
  function check(base, kind, path, hash) {
    const file = projectPath(base, path, true);
    if (!statSync(file, { throwIfNoEntry: false })?.isFile()) {
      issues.push(`Missing ${kind}: ${path}`);
      state = 'missing';
    } else if (fileHash(file) !== hash) changed(`Changed ${kind}: ${path}`);
  }
  check(library ? VENDOR_DIR : root, 'source', entry.rawFile, r.sourceSha256);
  for (const [path, hash] of Object.entries(r.dependencies)) check(root, 'dependency', path, hash);
  if (p.bible) check(root, 'palette', p.bible, r.bibleSha256);
  if (!isDeepStrictEqual(r.exporter, exporter)) changed('Changed exporter or upstream pin');
  if (sheet && sheet.meta?.recipeSha256 !== recipeDigest(entry)) changed('Changed recipe: source, license, dependencies or importParams');
  return state;
}

async function verify(root, provenance, entry, trusted) {
  const result = { id: entry.id, outputs: 'available', inputs: 'ready', rebuild: 'not-run', issues: [] };
  let baseline;
  try {
    baseline = outputs(root, provenance, entry);
  } catch (error) {
    result.outputs = error.code === 'ENOENT' ? 'missing' : 'invalid';
    result.issues.push(error.message);
  }
  try {
    result.inputs = inspectInputs(root, entry, baseline?.sheet, result.issues);
  } catch (error) {
    result.inputs = 'invalid';
    result.issues.push(error.message);
  }
  if (!baseline || !['ready', 'changed'].includes(result.inputs)) {
    result.rebuild = 'blocked';
    if (baseline) result.issues.push('只能用现有产物，不能确认可重建。');
    return result;
  }
  if (!trusted.file && !trusted.id) return result;
  // Only the path/id supplied on the command line may be imported. A manifest
  // cannot choose a module, executable, destination tree, or program arguments.
  const p = entry.importParams;
  const temp = mkdtempSync(join(tmpdir(), 'pixelfx-verify-'));
  try {
    const { files } = await exportPixelfxDualPlane({
      project: root, file: trusted.file, id: trusted.id, license: trusted.file ? entry.license : undefined,
      outDir: dirname(entry.outputPath), provenancePath: posixRelative(root, provenance), name: p.name,
      biblePath: p.bible, ramp: p.ramp, optsJson: JSON.stringify(p.opts), fps: p.fps, seed: p.seed,
      layer: p.layer, noActor: p.noActor, includeComposite: p.includeComposite,
    }, temp);
    const [fresh] = json(files.provenancePath).assets;
    const actual = outputs(temp, files.provenancePath, fresh);
    const diff = (field, a, b) => {
      if (!isDeepStrictEqual(a, b)) result.issues.push(`Mismatch: ${field}`);
    };
    for (const key of ['color', 'light', 'composite', 'typescript']) diff(key, baseline[key], actual[key]);
    for (const key of new Set([...Object.keys(baseline.sheet), ...Object.keys(actual.sheet)])) {
      diff(`sheet.${key}`, baseline.sheet[key], actual.sheet[key]);
    }
    for (const key of Object.keys(fresh)) {
      if (key !== 'selectedInBuild') diff(`provenance.${key}`, entry[key], fresh[key]);
    }
    result.rebuild = result.issues.length ? 'mismatch' : 'match';
  } catch (error) {
    result.rebuild = 'failed';
    result.issues.push(error.message);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
  return result;
}

export async function verifyCli(args, root) {
  const { values } = parseArgs({ args, options: {
    provenance: { type: 'string' }, asset: { type: 'string' }, file: { type: 'string' }, id: { type: 'string' },
  } });
  if (!values.provenance || (values.file && values.id)) throw new Error('Expected --provenance <path> [--asset pixelfx/<name>] [--file <trusted-source> | --id <library-id>]');
  const provenance = projectPath(root, values.provenance);
  const manifest = json(provenance);
  if (manifest.formatVersion !== 1 || !Array.isArray(manifest.assets)) throw new Error('Expected asset-provenance formatVersion 1 and assets[]');
  const file = values.file && posixRelative(root, projectPath(root, values.file));
  const id = values.id;
  const entries = manifest.assets.filter((entry) => text(entry?.id) && entry.id.startsWith('pixelfx/') &&
    (!values.asset || entry.id === values.asset) && (!file || (entry.rawFile === file && entry.rebuild?.rawFileBase === 'project')) &&
    (!id || (entry.importParams?.id === id && entry.rebuild?.rawFileBase === 'library')));
  if (!entries.length || ((file || id) && entries.length !== 1) || new Set(entries.map((e) => e.id)).size !== entries.length) {
    throw new Error('Missing, duplicate or ambiguous pixelfx entry; select one matching --asset and trusted source');
  }
  const assets = [];
  for (const entry of entries) assets.push(await verify(root, provenance, entry, { file, id }));
  const ok = assets.every((a) => a.issues.length === 0);
  console.log(JSON.stringify({ ok, assets }, null, 2));
  if (!ok) process.exitCode = 1;
}

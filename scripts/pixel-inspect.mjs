import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { build } from 'esbuild';

const world = '@game-kit/plugin-pixel-world';
const stage = '@game-kit/plugin-pixel-stage';
const probes = new Map([
  [world, ['createPixelWorld', 'createPixelWorldPlugin', 'createPixelLandscape', 'createPixelShoreHeight', 'createPixelWheelSpray',
    'createPixelPond', 'createPixelPainting', 'createPixelFocus']],
  [stage, ['createPixelStage', 'createPixelStagePlugin', 'loadPixelEnvironment', 'mountPixelEnvironment']],
]);
const names = [...probes.keys(), 'three', '@types/three', 'pixi.js'];
const readJson = file => JSON.parse(readFileSync(file, 'utf8'));

// esbuild parses ESM and re-exports without executing project code, Vite plugins or installed packages.
async function graph(project, entry) {
  const { metafile, warnings } = await build({
    absWorkingDir: project, entryPoints: [entry], bundle: true, platform: 'browser', format: 'esm',
    packages: 'external', external: [...names, '*.css', '*.png', '*.webp', '*.svg', '*.woff2'],
    outdir: 'out', write: false, metafile: true, logLevel: 'silent',
  });
  const output = Object.values(metafile.outputs).find(item => item.entryPoint);
  return { inputs: metafile.inputs, output, warnings: warnings.map(warning => warning.text) };
}

async function inventory(project) {
  const pkg = readJson(join(project, 'package.json'));
  const packages = {};
  for (const name of names) {
    const declared = {};
    for (const group of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
      if (pkg[group]?.[name]) declared[group] = pkg[group][name];
    }
    const record = packages[name] = { declared, installed: null };
    // Do not let an unrelated ancestor's node_modules or the CLI's own dependencies satisfy a game.
    const dir = join(project, 'node_modules', name);
    if (!existsSync(join(dir, 'package.json'))) continue;
    const installed = readJson(join(dir, 'package.json'));
    if (installed.name !== name) throw Error(`Unexpected package at ${dir}: ${installed.name}`);
    record.installed = installed.version;
    if (!probes.has(name)) continue;
    record.source = relative(project, realpathSync(dir)).split(sep).join('/');
    record.peers = installed.peerDependencies ?? {};
    const root = installed.exports?.['.'];
    const file = typeof root === 'string' ? root : root?.import ?? root?.default;
    if (!file) throw Error(`Missing SDK root export: ${name}`);
    const { output } = await graph(project, resolve(dir, file));
    record.exports = Object.fromEntries(probes.get(name).map(key => [key, output.exports.includes(key)]));
  }
  return packages;
}

async function entryImports(project, file) {
  const path = realpathSync(resolve(project, file));
  const rel = relative(project, path);
  if (isAbsolute(rel) || rel.startsWith('..' + sep) || !/\.[cm]?[jt]sx?$/i.test(rel)) {
    throw Error('Expected --entry <JS/TS module inside the project>');
  }
  const { inputs, output, warnings } = await graph(project, path);
  // An ordinary import inside a lazily loaded scene is also behind a dynamic boundary.
  const eager = new Set([output.entryPoint]);
  for (const id of eager) {
    for (const edge of inputs[id].imports) {
      if (!edge.external && edge.kind !== 'dynamic-import') eager.add(edge.path);
    }
  }
  const imports = [];
  for (const [from, input] of Object.entries(inputs)) {
    for (const { path: specifier, kind, external } of input.imports) {
      if (!external || !names.some(name => specifier === name || specifier.startsWith(name + '/'))) continue;
      imports.push({ from, specifier, kind, viaDynamicImport: !eager.has(from) || kind === 'dynamic-import' });
    }
  }
  return { entry: output.entryPoint, imports, warnings };
}

const { values } = parseArgs({ options: {
  project: { type: 'string', default: '.' }, entry: { type: 'string' }, url: { type: 'string' },
  canvas: { type: 'string' }, help: { type: 'boolean', short: 'h' },
} });
if (values.help) {
  console.log(`Usage: pixel:inspect [--project DIR] [--entry src/main.ts] [--url URL [--canvas CSS]]
Inspect project-local npm packages and selected SDK exports. Optional JS/TS import graph excludes package internals.
--url samples visible canvas calls in a fresh browser. Verify the entry, renderer and visible effect together.`);
} else {
  if (values.canvas && !values.url) throw Error('--canvas requires --url');
  const project = realpathSync(values.project);
  const metadata = join(project, '.game-kit.json');
  const sdk = existsSync(metadata) ? readJson(metadata) : {};
  const report = { project, sdkVersion: sdk.sdkVersion ?? null, linked: sdk.linkedPackages ?? [],
    packages: await inventory(project), imports: null, canvases: null,
    renderer: 'unverified', scope: 'Package availability, source imports and browser calls are independent observations.' };
  if (values.entry) Object.assign(report, await entryImports(project, values.entry));
  if (values.url) {
    const { samplePixelCanvases } = await import('./sample-pixel-canvases.mjs');
    report.canvases = await samplePixelCanvases(values.url, values.canvas);
    if (!report.canvases.some(canvas => canvas.draw)) process.exitCode = 1;
  }
  console.log(JSON.stringify(report, null, 2));
}

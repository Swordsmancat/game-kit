/**
 * npm run sdk:pack -- --version 0.2.0 [--out <dir>] [--only core,plugin-runtime]
 * Full releases are immutable. Subsets (including their SDK dependencies) are
 * candidates with their own --release-root and never advance latest.json.
 */
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import {
  copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync,
} from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import { build } from 'esbuild';
import { checkPackageImports, consumeTarballs, runNpm, tsc } from './sdk-consumer.mjs';
import { digest, jsonText } from './sdkProject.mjs';

const execFileAsync = promisify(execFile);
const INTERNAL_ONLY = new Set(['game-cli', 'game-mcp', 'fun-calibration']);
const posix = path => path.replaceAll('\\', '/');
const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
const sdkName = name => name.startsWith('@game-kit/');

async function gitCommit(repoRoot) {
  if (!existsSync(join(repoRoot, '.git'))) return null;
  const { stdout } = await execFileAsync('git', ['rev-parse', '--short', 'HEAD'], { cwd: repoRoot });
  return stdout.trim();
}

function selectPackages(repoRoot, only, version, rootPkg) {
  const root = join(repoRoot, 'packages');
  const dirs = new Set(readdirSync(root, { withFileTypes: true })
    .filter(d => d.isDirectory() && !INTERNAL_ONLY.has(d.name)).map(d => d.name));
  const selected = new Set(only ? only.map(token => token.replace(/^@game-kit\//, '')) : dirs);
  if (!selected.size) throw new Error('No SDK packages selected');
  const packages = [];
  for (const dir of selected) {
    if (!dirs.has(dir)) throw new Error(`Unknown SDK package: ${dir}`);
    const pkgDir = join(root, dir);
    const raw = readJson(join(pkgDir, 'package.json'));
    if (raw.name !== `@game-kit/${dir}`) throw new Error(`Unexpected package name: ${raw.name} in ${dir}`);
    const pkg = {
      name: raw.name, version, description: raw.description ?? '', type: 'module',
      license: raw.license ?? 'UNLICENSED', files: ['dist'], exports: {},
    };
    for (const group of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
      if (!raw[group]) continue;
      pkg[group] = { ...raw[group] };
      for (const dep of Object.keys(pkg[group])) {
        if (!sdkName(dep)) continue;
        selected.add(dep.slice('@game-kit/'.length));
        pkg[group][dep] = version;
      }
    }
    if (raw.peerDependenciesMeta) pkg.peerDependenciesMeta = { ...raw.peerDependenciesMeta };
    // The workspace supplies these host-only tools at the root. Consumers
    // need them for Electron declarations/main/preload or the /build helper.
    if (dir === 'desktop-host') {
      for (const tool of ['electron', 'esbuild']) {
        (pkg.peerDependencies ??= {})[tool] ??= rootPkg.devDependencies[tool];
        (pkg.peerDependenciesMeta ??= {})[tool] ??= { optional: true };
      }
    }
    packages.push({ dir, pkgDir, pkg, targets: raw.exports });
  }
  return packages;
}

function sourcePath(path) {
  if (!path?.startsWith('./src/') || path.includes('..') || path.includes('\\')) {
    throw new Error(`Expected an SDK entry below ./src/: ${path}`);
  }
  return path.slice(2);
}

async function buildAndPackOne({ dir, pkgDir, pkg, targets }, repoRoot, stage, output) {
  const packageRoot = join(stage, 'packages', dir);
  const dist = join(packageRoot, 'dist');
  const declarations = join(stage, 'declarations', dir);
  mkdirSync(dist, { recursive: true });
  if (!targets?.['.']) throw new Error(`Missing root export for ${pkg.name}`);
  const entries = new Set();
  for (const [subpath, target] of Object.entries(targets)) {
    const entry = sourcePath(typeof target === 'string' ? target : target.default);
    if (!/\.(?:tsx?|m?js)$/.test(entry)) throw new Error(`Unsupported SDK entry: ${entry}`);
    entries.add(entry);
    const types = target.types ? sourcePath(target.types) : entry.replace(/\.[^.]+$/, '.d.ts');
    const js = entry.slice('src/'.length).replace(/\.[^.]+$/, '.js');
    pkg.exports[subpath] = { types: `./dist/${types}`, default: `./dist/${js}` };
  }

  await tsc(repoRoot, ['-p', join(pkgDir, 'tsconfig.json'), '--noEmit', 'false', '--declaration', '--emitDeclarationOnly',
    '--rootDir', join(repoRoot, 'packages'), '--outDir', declarations]);
  // Preserve src/ relative to vendor/ for authored declaration imports. tsc
  // emits imported workspaces too; never ship those as a resolution fallback.
  const emitted = join(declarations, dir, 'src');
  if (existsSync(emitted)) renameSync(emitted, join(dist, 'src'));
  for (const { types } of Object.values(pkg.exports)) {
    const dest = join(packageRoot, types);
    if (existsSync(dest)) continue;
    const authored = join(pkgDir, types.slice('./dist/'.length));
    if (!existsSync(authored)) throw new Error(`${pkg.name}: missing declaration ${types}`);
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(authored, dest);
  }

  // Bundle local .mjs siblings as well as TS. Externalize bare imports before
  // tsconfig paths can substitute sources from other game-kit packages.
  const { metafile } = await build({
    absWorkingDir: pkgDir, entryPoints: [...entries], outbase: 'src', outdir: dist,
    bundle: true, format: 'esm', platform: 'neutral', target: 'es2022', packages: 'external',
    external: ['@game-kit/*'], sourcemap: true, metafile: true,
  });
  const notices = {};
  const inputs = Object.keys(metafile.inputs);
  if (inputs.some(input => !input.startsWith('src/') && !input.startsWith('vendor/'))) {
    throw new Error(`${pkg.name}: bundled code outside src/ or vendor/`);
  }
  if (inputs.some(input => input.startsWith('vendor/'))) {
    mkdirSync(join(packageRoot, 'vendor'));
    for (const file of ['vendor/LICENSE', 'vendor/NOTICE.md']) {
      const bytes = readFileSync(join(pkgDir, file));
      if (!bytes.length) throw new Error(`Empty ${pkg.name} ${file}`);
      notices[file] = digest(bytes);
      writeFileSync(join(packageRoot, file), bytes);
      pkg.files.push(file);
    }
  }
  checkPackageImports(pkg, pkgDir, dist, metafile);
  writeFileSync(join(packageRoot, 'package.json'), jsonText(pkg));
  const [packed] = JSON.parse(await runNpm(packageRoot, ['pack', '--json']));
  const tarball = join(output, packed.filename);
  renameSync(join(packageRoot, packed.filename), tarball);
  return {
    name: pkg.name, dir, version: pkg.version, filename: packed.filename, size: packed.size,
    unpackedSize: packed.unpackedSize, sha256: digest(readFileSync(tarball)), integrity: packed.integrity,
    dependencies: pkg.dependencies ?? {}, peerDependencies: pkg.peerDependencies ?? {},
    peerDependenciesMeta: pkg.peerDependenciesMeta ?? {}, optionalDependencies: pkg.optionalDependencies ?? {},
    license: pkg.license, notices,
    files: Object.fromEntries(packed.files.map(({ path }) => [path, digest(readFileSync(join(packageRoot, path)))])),
  };
}

async function buildPackages(selected, repoRoot, stage, output) {
  const queue = selected.values();
  const packages = {};
  let failure;
  async function worker() {
    for (const item of queue) {
      if (failure) break;
      try {
        packages[item.pkg.name] = await buildAndPackOne(item, repoRoot, stage, output);
      } catch (error) {
        failure ??= error;
      }
    }
  }
  // Drain in-flight tsc/esbuild/npm processes before removing this run's stage.
  const jobs = Math.min(4, availableParallelism(), selected.length);
  await Promise.all(Array.from({ length: jobs }, worker));
  if (failure) throw failure;
  return Object.fromEntries(Object.entries(packages).sort(([a], [b]) => a.localeCompare(b)));
}

function requireNewVersion(releaseDir) {
  if (lstatSync(releaseDir, { throwIfNoEntry: false })) {
    throw new Error(`Immutable SDK version already exists: ${releaseDir}. Choose an unused --version or use --only for an isolated candidate.`);
  }
}

export async function packLocalSdk(options) {
  const repoRoot = resolve(options.repoRoot);
  const rootPkg = readJson(join(repoRoot, 'package.json'));
  const version = options.version ?? rootPkg.version;
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+(?:-[\da-z-]+(?:\.[\da-z-]+)*)?(?:\+[\da-z-]+(?:\.[\da-z-]+)*)?$/i.test(version)) {
    throw new Error(`Invalid SDK version: ${version}`);
  }
  const outRoot = resolve(options.outRoot ?? join(repoRoot, '.local', 'sdk-releases'));
  const candidate = options.only !== undefined;
  if (candidate && !Array.isArray(options.only)) throw new Error('Expected an array of SDK packages for --only');
  const releaseRoot = candidate ? join(outRoot, 'candidates', randomUUID()) : outRoot;
  const releaseDir = join(releaseRoot, version);
  requireNewVersion(releaseDir);
  const selected = selectPackages(repoRoot, options.only, version, rootPkg);
  mkdirSync(outRoot, { recursive: true });
  const stage = mkdtempSync(join(outRoot, '.stage-'));
  try {
    const output = join(stage, 'release');
    mkdirSync(output);
    const packages = await buildPackages(selected, repoRoot, stage, output);
    const verification = await consumeTarballs(repoRoot, output, packages);
    for (const entry of Object.values(packages)) {
      entry.tarball = posix(join(releaseDir, entry.filename));
      if (digest(readFileSync(join(output, entry.filename))) !== entry.sha256) throw new Error(`SDK tarball changed: ${entry.name}`);
    }
    const manifest = {
      schemaVersion: 1, version, candidate, builtAt: new Date().toISOString(), gitCommit: await gitCommit(repoRoot),
      frameworkRoot: posix(repoRoot), releaseDir: posix(releaseDir), packageCount: selected.length, packages, verification,
    };
    const json = jsonText(manifest);
    writeFileSync(join(output, 'manifest.json'), json);
    const next = join(stage, 'latest.json');
    if (candidate) mkdirSync(releaseRoot, { recursive: true });
    else writeFileSync(next, json);

    // No partial directory can win the same-version race: the destination of
    // a successful rename is non-empty and cannot be replaced by a contender.
    requireNewVersion(releaseDir);
    renameSync(output, releaseDir);
    if (!candidate) {
      try {
        renameSync(next, join(outRoot, 'latest.json'));
      } catch (error) {
        renameSync(releaseDir, output);
        throw error;
      }
    }
    return manifest;
  } finally {
    rmSync(stage, { force: true, recursive: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const { values } = parseArgs({ options: { version: { type: 'string' }, out: { type: 'string' }, only: { type: 'string' } } });
  if (values.only === undefined && !values.version) {
    console.error('A full SDK release requires an explicit unused --version. To try an isolated starter candidate instead:\n' +
      'npm run sdk:pack -- --version <version> --only core,plugin-runtime,plugin-dev-console,sim-tools');
    process.exit(2);
  }
  const started = Date.now();
  const manifest = await packLocalSdk({ repoRoot, version: values.version, outRoot: values.out,
    only: values.only?.split(',').map(s => s.trim()) });
  const totalKb = (Object.values(manifest.packages).reduce((sum, p) => sum + p.size, 0) / 1024).toFixed(1);
  const kind = manifest.candidate ? 'Candidate' : 'Release';
  console.log(`[sdk:pack] ${kind}: ${manifest.packageCount} packages (v${manifest.version}, ${totalKb} KB) in ${Date.now() - started}ms -> ${relative(repoRoot, manifest.releaseDir)}`);
  if (manifest.candidate) console.log(`[sdk:pack] --release-root "${dirname(manifest.releaseDir)}" --version ${manifest.version}`);
}

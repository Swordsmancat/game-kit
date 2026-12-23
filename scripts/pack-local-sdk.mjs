/**
 * Builds and packs all publishable `@game-kit/*` SDK packages into standard npm `.tgz` tarballs
 * under `.local/sdk-releases/<version>/` (ready for offline local multi-project consumption AND
 * verbatim `npm publish` to GitHub Packages / npm later).
 *
 * Usage:
 *   npm run sdk:pack [-- --version 0.2.0] [--out <dir>] [--only core,plugin-runtime]
 */
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { build } from 'esbuild';

const execFileAsync = promisify(execFile);

/** Internal host-runner / calibration packages stay in the framework repo rather than game node_modules. */
const INTERNAL_ONLY_PACKAGES = new Set(['game-cli', 'game-mcp', 'fun-calibration']);

const ALWAYS_EXTERNAL = [
  'electron',
  'esbuild',
  'koffi',
  'pixi.js',
  'steamworks-ffi-node',
  'typescript',
  'node:*',
  '@game-kit/*',
];

function sha256File(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

function toPosix(p) {
  return p.replaceAll('\\', '/');
}

async function getGitCommit(repoRoot) {
  try {
    const { stdout } = await execFileAsync('git', ['rev-parse', '--short', 'HEAD'], { cwd: repoRoot });
    return stdout.trim();
  } catch {
    return null;
  }
}

function normalizeExportEntry(rawTarget) {
  if (typeof rawTarget === 'string') {
    return { default: rawTarget, types: null };
  }
  if (rawTarget && typeof rawTarget === 'object') {
    return {
      default: typeof rawTarget.default === 'string' ? rawTarget.default : null,
      types: typeof rawTarget.types === 'string' ? rawTarget.types : null,
    };
  }
  return { default: null, types: null };
}

function srcRelToDist(relSrcPath) {
  const clean = toPosix(relSrcPath).replace(/^\.\//, '');
  if (!clean.startsWith('src/')) return clean;
  return clean.slice(4);
}

async function buildAndPackOne({ repoRoot, dirName, version, stageRoot, releaseDir, tscBin, npmBin }) {
  const pkgDir = join(repoRoot, 'packages', dirName);
  const rawPkg = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
  const pkgName = rawPkg.name;
  const stageDir = join(stageRoot, dirName);
  const dtsTmpDir = join(stageRoot, `_dts_${dirName}`);
  const distDir = join(stageDir, 'dist');

  rmSync(stageDir, { recursive: true, force: true });
  rmSync(dtsTmpDir, { recursive: true, force: true });
  mkdirSync(distDir, { recursive: true });

  // 1. Emit TypeScript declarations (.d.ts) using the package's own tsconfig
  await execFileAsync(
    process.execPath,
    [
      tscBin,
      '-p',
      join(pkgDir, 'tsconfig.json'),
      '--noEmit',
      'false',
      '--declaration',
      '--emitDeclarationOnly',
      '--rootDir',
      join(repoRoot, 'packages'),
      '--outDir',
      dtsTmpDir,
    ],
    { cwd: repoRoot, maxBuffer: 16 << 20 },
  );

  const emittedSrcDts = join(dtsTmpDir, dirName, 'src');
  if (existsSync(emittedSrcDts)) {
    cpSync(emittedSrcDts, distDir, { recursive: true });
  }
  rmSync(dtsTmpDir, { recursive: true, force: true });

  // 2. Compile each declared export target with esbuild (bundling package-internal files, externalizing deps)
  const rawExports = rawPkg.exports && typeof rawPkg.exports === 'object' ? rawPkg.exports : { '.': './src/index.ts' };
  const outExports = {};
  const tsJobs = [];

  for (const [subpath, rawTarget] of Object.entries(rawExports)) {
    const entry = normalizeExportEntry(rawTarget);
    if (!entry.default) continue;
    const relNoSrc = srcRelToDist(entry.default);
    const absIn = resolve(pkgDir, entry.default);

    if (entry.default.endsWith('.ts') || entry.default.endsWith('.tsx')) {
      const jsRel = relNoSrc.replace(/\.tsx?$/, '.js');
      const dtsRel = relNoSrc.replace(/\.tsx?$/, '.d.ts');
      const absOut = join(distDir, jsRel);
      mkdirSync(dirname(absOut), { recursive: true });
      tsJobs.push({ absIn, absOut });
      outExports[subpath] = {
        types: `./dist/${toPosix(dtsRel)}`,
        default: `./dist/${toPosix(jsRel)}`,
      };
    } else {
      // Native .mjs / asset export (e.g. desktop-host/build or plugin-douyin/build)
      const absOut = join(distDir, relNoSrc);
      mkdirSync(dirname(absOut), { recursive: true });
      cpSync(absIn, absOut);
      let typesOut = null;
      if (entry.types) {
        const typesRel = srcRelToDist(entry.types);
        const absTypesIn = resolve(pkgDir, entry.types);
        const absTypesOut = join(distDir, typesRel);
        mkdirSync(dirname(absTypesOut), { recursive: true });
        if (existsSync(absTypesIn)) cpSync(absTypesIn, absTypesOut);
        typesOut = `./dist/${toPosix(typesRel)}`;
      }
      outExports[subpath] = typesOut
        ? { types: typesOut, default: `./dist/${toPosix(relNoSrc)}` }
        : `./dist/${toPosix(relNoSrc)}`;
    }
  }

  // Bundle all TS export entrypoints for this package
  const externalSet = new Set([
    ...ALWAYS_EXTERNAL,
    ...Object.keys(rawPkg.dependencies ?? {}),
    ...Object.keys(rawPkg.peerDependencies ?? {}),
    ...Object.keys(rawPkg.optionalDependencies ?? {}),
  ]);

  await Promise.all(
    tsJobs.map(({ absIn, absOut }) =>
      build({
        entryPoints: [absIn],
        outfile: absOut,
        bundle: true,
        format: 'esm',
        platform: 'neutral',
        target: 'es2022',
        mainFields: ['module', 'main'],
        external: Array.from(externalSet),
        sourcemap: true,
      }),
    ),
  );

  // 3. Emit clean publishable package.json (strips private:true, pins @game-kit/* deps to release version)
  const dependencies = {};
  for (const [dep, depVer] of Object.entries(rawPkg.dependencies ?? {})) {
    dependencies[dep] = dep.startsWith('@game-kit/') ? version : depVer;
  }

  const stagedPkg = {
    name: pkgName,
    version,
    description: rawPkg.description ?? '',
    type: 'module',
    license: rawPkg.license ?? 'MIT',
    files: ['dist'],
    exports: outExports,
    ...(Object.keys(dependencies).length > 0 ? { dependencies } : {}),
    ...(rawPkg.peerDependencies ? { peerDependencies: rawPkg.peerDependencies } : {}),
    ...(rawPkg.optionalDependencies ? { optionalDependencies: rawPkg.optionalDependencies } : {}),
  };
  writeFileSync(join(stageDir, 'package.json'), `${JSON.stringify(stagedPkg, null, 2)}\n`, 'utf8');

  // 4. Pack genuine npm tarball (.tgz)
  const { stdout } = await execFileAsync(
    npmBin,
    ['pack', '--pack-destination', releaseDir, '--json'],
    { cwd: stageDir, shell: process.platform === 'win32', maxBuffer: 16 << 20 },
  );
  const packed = JSON.parse(stdout.trim());
  const info = Array.isArray(packed) ? packed[0] : packed;
  const tarballPath = join(releaseDir, info.filename);

  return {
    name: pkgName,
    dir: dirName,
    version,
    filename: info.filename,
    tarball: toPosix(tarballPath),
    size: info.size,
    unpackedSize: info.unpackedSize,
    sha256: sha256File(tarballPath),
    dependencies,
    peerDependencies: rawPkg.peerDependencies ?? {},
  };
}

export async function packLocalSdk(options) {
  const repoRoot = resolve(options.repoRoot);
  const rootPkg = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8'));
  const version = options.version ?? rootPkg.version ?? '0.1.0';
  const releasesRoot = resolve(options.outRoot ?? join(repoRoot, '.local', 'sdk-releases'));
  const releaseDir = join(releasesRoot, version);
  const stageRoot = join(repoRoot, '.local', 'sdk-stage');
  const tscBin = join(repoRoot, 'node_modules', 'typescript', 'bin', 'tsc');
  const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';

  mkdirSync(releaseDir, { recursive: true });
  mkdirSync(stageRoot, { recursive: true });

  const allDirs = readdirSync(join(repoRoot, 'packages'), { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(repoRoot, 'packages', d.name, 'package.json')))
    .map((d) => d.name)
    .filter((name) => !INTERNAL_ONLY_PACKAGES.has(name))
    .sort();

  const selected = options.only?.length
    ? allDirs.filter((d) => options.only.includes(d) || options.only.includes(`@game-kit/${d}`))
    : allDirs;

  const jobs = Math.min(4, availableParallelism(), Math.max(1, selected.length));
  const queue = selected.values();
  const results = [];

  async function worker() {
    for (const dirName of queue) {
      const res = await buildAndPackOne({
        repoRoot,
        dirName,
        version,
        stageRoot,
        releaseDir,
        tscBin,
        npmBin,
      });
      results.push(res);
    }
  }

  await Promise.all(Array.from({ length: jobs }, () => worker()));
  results.sort((a, b) => a.name.localeCompare(b.name));

  const packages = {};
  for (const item of results) {
    packages[item.name] = item;
  }

  const manifest = {
    schemaVersion: 1,
    version,
    builtAt: new Date().toISOString(),
    gitCommit: await getGitCommit(repoRoot),
    frameworkRoot: toPosix(repoRoot),
    releaseDir: toPosix(releaseDir),
    packageCount: results.length,
    packages,
  };

  writeFileSync(join(releaseDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  writeFileSync(join(releasesRoot, 'latest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  return manifest;
}

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--version') opts.version = argv[++i];
    else if (a === '--out') opts.outRoot = argv[++i];
    else if (a === '--only') opts.only = (argv[++i] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  }
  return opts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const opts = parseArgs(process.argv.slice(2));
  const started = Date.now();
  const manifest = await packLocalSdk({ repoRoot, ...opts });
  const totalKb = (Object.values(manifest.packages).reduce((sum, p) => sum + p.size, 0) / 1024).toFixed(1);
  console.log(
    `[sdk:pack] Packed ${manifest.packageCount} packages (v${manifest.version}, ${totalKb} KB total) in ${Date.now() - started}ms -> ${relative(repoRoot, manifest.releaseDir) || manifest.releaseDir}`,
  );
}

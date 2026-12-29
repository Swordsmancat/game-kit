/** Offline consumer gate for the npm tarballs, never workspace aliases. */
import { execFile } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire, isBuiltin } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { promisify } from 'node:util';
import { build } from 'esbuild';
import { createScanner, SyntaxKind as K } from 'typescript/unstable/ast';
import { digest, jsonText } from './sdkProject.mjs';

const exec = promisify(execFile);
const compiler = join(dirname(createRequire(import.meta.url).resolve('typescript/package.json')), 'bin', 'tsc');
const electronEntries = new Set(['@game-kit/desktop-host/main', '@game-kit/desktop-host/preload']);
const readJson = path => JSON.parse(readFileSync(path, 'utf8'));

async function run(command, args, cwd, shell = false) {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^(?:NODE_PATH$|NODE_OPTIONS$|npm_config_(?!cache$))/i.test(key)) delete env[key];
  }
  try {
    return (await exec(command, args, { cwd, shell, env, maxBuffer: 16 << 20 })).stdout;
  } catch (error) {
    // TypeScript writes diagnostics to stdout, not stderr.
    if (error.stdout) error.message += `\n${error.stdout}`;
    throw error;
  }
}

export const tsc = (cwd, args) => run(process.execPath, [compiler, ...args], cwd);
export const runNpm = (cwd, args) => run(process.platform === 'win32' ? 'npm.cmd' : 'npm',
  [...args, '--offline', '--ignore-scripts', '--workspaces=false'], cwd, process.platform === 'win32');

function inside(root, path) {
  const rel = relative(root, path);
  return !isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep);
}

function checkDependency(pkg, specifier) {
  if (isBuiltin(specifier)) return;
  const dep = specifier.split('/').slice(0, specifier.startsWith('@') ? 2 : 1).join('/');
  if (dep === pkg.name) return;
  if (![pkg.dependencies, pkg.optionalDependencies, pkg.peerDependencies].some(group => group?.[dep])) {
    throw new Error(`${pkg.name}: undeclared dependency or peer ${specifier}`);
  }
  if (['three', 'pixi.js'].includes(dep) && !pkg.peerDependencies?.[dep]) {
    throw new Error(`${pkg.name}: missing peer ${dep}`);
  }
  if (['three', '@types/three', '@game-kit/plugin-pixel-world'].includes(dep) && pkg.name !== '@game-kit/plugin-pixel-world') {
    throw new Error(`${pkg.name}: unexpected 3D dependency ${dep}`);
  }
  if (['steamworks-ffi-node', 'koffi', '@game-kit/plugin-steam', '@game-kit/plugin-steam-ghost'].includes(dep) &&
      !['@game-kit/plugin-steam', '@game-kit/plugin-steam-ghost'].includes(pkg.name)) {
    throw new Error(`${pkg.name}: unexpected Steam dependency ${dep}`);
  }
}

// Installing every tarball together can mask undeclared peers (including
// type-only peers). Check each package's actual emitted imports independently.
export function checkPackageImports(pkg, pkgDir, dist, metafile) {
  for (const group of [pkg.dependencies, pkg.optionalDependencies, pkg.peerDependencies]) {
    for (const [dep, spec] of Object.entries(group ?? {})) {
      checkDependency(pkg, dep);
      if (/[:/\\]/.test(spec) || spec.startsWith('.')) throw new Error(`${pkg.name}: expected a registry version for ${dep}`);
    }
  }
  for (const [file, output] of Object.entries(metafile.outputs)) {
    for (const item of output.imports) {
      if (!item.external) continue;
      checkDependency(pkg, item.path);
      if (item.path === 'electron') {
        const entry = relative(dist, resolve(pkgDir, file)).replaceAll('\\', '/').replace(/\.js$/, '');
        if (!electronEntries.has(`${pkg.name}/${entry}`)) throw new Error(`${pkg.name}: unexpected Electron import in ${entry}`);
      }
    }
  }
  const pending = readdirSync(dist, { recursive: true }).filter(p => /\.d\.[cm]?ts$/.test(p));
  for (const file of pending) {
    const scanner = createScanner(true, undefined, readFileSync(join(dist, file), 'utf8'));
    let prev, before;
    for (let token = scanner.scan(); token !== K.EndOfFile; token = scanner.scan()) {
      if (token === K.StringLiteral && (prev === K.FromKeyword || prev === K.ImportKeyword ||
          (prev === K.OpenParenToken && before === K.ImportKeyword))) {
        const specifier = scanner.getTokenValue();
        if (!specifier.startsWith('.')) checkDependency(pkg, specifier);
        else {
          // tsc resolves handwritten declarations but does not re-emit them,
          // including .d.mts siblings of .mjs modules bundled into another entry.
          const decl = /\.[mc]?js$/.test(specifier) ? specifier.replace(/\.([mc]?)js$/, '.d.$1ts') : specifier + '.d.ts';
          const path = resolve(dist, dirname(file), decl);
          if (!inside(dist, path)) throw new Error(`${pkg.name}: declaration escapes package: ${specifier}`);
          const rel = relative(dist, path);
          if (!existsSync(path) && existsSync(join(pkgDir, rel))) {
            mkdirSync(dirname(path), { recursive: true });
            copyFileSync(join(pkgDir, rel), path);
            pending.push(rel);
          }
        }
      }
      before = prev;
      prev = token;
    }
  }
}

function consumerPackage(repoRoot, output, packages) {
  const overrides = {};
  const peers = {};
  for (const item of Object.values(packages)) {
    overrides[item.name] = `file:${join(output, item.filename).replaceAll('\\', '/')}`;
    for (const [name, range] of Object.entries(item.peerDependencies)) {
      // Never install the native Steam stack in the standalone consumer.
      if (packages[name] || (name === 'steamworks-ffi-node' && item.peerDependenciesMeta[name]?.optional)) continue;
      const installed = join(repoRoot, 'node_modules', name, 'package.json');
      if (existsSync(installed)) peers[name] = readJson(installed).version;
      else if (!item.peerDependenciesMeta[name]?.optional) throw new Error(`${item.name}: missing peer ${name}@${range}`);
    }
  }
  if (peers.three) peers['@types/three'] = readJson(join(repoRoot, 'node_modules/@types/three/package.json')).version;
  return { name: 'sdk-consumer', private: true, type: 'module', dependencies: overrides, devDependencies: peers, overrides };
}

async function probe(dir, packages) {
  const lock = readJson(join(dir, 'package-lock.json'));
  const entries = [];
  for (const item of Object.values(packages)) {
    const key = `node_modules/${item.name}`;
    const installed = readJson(join(dir, key, 'package.json'));
    if (installed.name !== item.name || installed.version !== item.version || lock.packages[key]?.integrity !== item.integrity) {
      throw new Error(`Installed SDK does not match packed tarball: ${item.name}`);
    }
    for (const [file, hash] of Object.entries(item.notices)) {
      if (item.files[file] !== hash) throw new Error(`Missing vendor notice: ${item.name} ${file}`);
    }
    for (const [file, hash] of Object.entries(item.files)) {
      if (digest(readFileSync(join(dir, key, file))) !== hash) throw new Error(`Invalid ${item.name} ${file}`);
    }
    for (const [subpath, target] of Object.entries(installed.exports)) {
      const specifier = item.name + subpath.slice(1);
      if (!/\.d\.[cm]?ts$/.test(target.types) || !existsSync(join(dir, key, target.types))) {
        throw new Error(`Missing declaration: ${specifier}`);
      }
      const entry = realpathSync(join(dir, key, target.default));
      if (!inside(dir, entry)) throw new Error(`Non-local SDK entry: ${specifier}`);
      entries.push({ specifier, entry, electron: electronEntries.has(specifier) });
    }
  }
  writeFileSync(join(dir, 'consumer.ts'), entries.map(({ specifier }, i) =>
    `import * as entry${i} from ${JSON.stringify(specifier)};`).join('\n'));
  writeFileSync(join(dir, 'tsconfig.json'), jsonText({
    compilerOptions: { target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler', types: [],
      strict: true, noEmit: true, verbatimModuleSyntax: true, skipLibCheck: false },
    files: ['consumer.ts'],
  }));
  await tsc(dir, ['-p', 'tsconfig.json', '--pretty', 'false']);
  writeFileSync(join(dir, 'consumer.mjs'), `
    import { fileURLToPath } from 'node:url';
    for (const { specifier, entry, electron } of ${JSON.stringify(entries)}) {
      if (fileURLToPath(import.meta.resolve(specifier)) !== entry) throw new Error('Wrong entry: ' + specifier);
      if (!electron) await import(specifier);
    }
  `);
  await run(process.execPath, ['consumer.mjs'], dir);
  const hostOnly = entries.filter(e => e.electron).map(e => e.specifier);
  return { bundlerDeclarations: entries.length, nodeImports: entries.length - hostOnly.length, electronOnly: hostOnly };
}

async function withConsumer(repoRoot, inspect) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'gk-sdk-consumer-')));
  try {
    if (inside(realpathSync(repoRoot), dir)) throw new Error('Use a temporary directory outside the framework');
    return await inspect(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// Check the actual sources against selected tarballs, even for old manifests
// without a file inventory. Never install tools or run scripts in the project.
export function checkStarterSdk(repoRoot, overrides, writeStarter) {
  return withConsumer(repoRoot, async dir => {
    writeFileSync(join(dir, 'package.json'), jsonText({ private: true, type: 'module', dependencies: overrides, overrides }));
    await runNpm(dir, ['install', '--no-audit', '--no-fund', '--package-lock=false', '--legacy-peer-deps', '--omit=optional']);
    writeStarter(dir);
    // Only the CSS ambient declarations come from the framework's Vite.
    writeFileSync(join(dir, 'tsconfig.probe.json'), jsonText({ extends: './tsconfig.json', compilerOptions: { types: [] },
      files: [join(repoRoot, 'node_modules/vite/client.d.ts')] }));
    for (const config of ['tsconfig.core.json', 'tsconfig.probe.json']) {
      try {
        await tsc(dir, ['-p', config, '--pretty', 'false']);
      } catch (error) {
        if (!/error TS\d+:/.test(error.stdout)) throw error;
        const reason = /error TS(?:2307|7016):/.test(error.stdout)
          ? 'Starter compatibility unverified: missing entry or declaration' : 'Incompatible starter template';
        throw new Error(`${reason}:\n${error.stdout.trim()}`, { cause: error });
      }
    }
    // A declaration alone does not guarantee that runtime imports resolve.
    await build({ absWorkingDir: dir, entryPoints: ['src/main.ts', 'src/dev/adapter.ts'], outdir: 'dist',
      bundle: true, format: 'esm', write: false, logLevel: 'silent' });
  });
}

export function consumeTarballs(repoRoot, output, packages) {
  return withConsumer(repoRoot, async dir => {
    const pkg = consumerPackage(repoRoot, output, packages);
    writeFileSync(join(dir, 'package.json'), jsonText(pkg));
    // Cached registry metadata may offer newer transitive versions whose
    // tarballs were never downloaded. Seed npm with the known registry pins
    // only; do not supply workspace links, SDK versions or unrelated tools.
    const lockPath = join(repoRoot, 'package-lock.json');
    if (Object.keys(pkg.devDependencies).length && existsSync(lockPath)) {
      const pins = { '': { dependencies: pkg.dependencies, devDependencies: pkg.devDependencies } };
      for (const [path, entry] of Object.entries(readJson(lockPath).packages)) {
        if (path.startsWith('node_modules/') && entry.integrity && entry.resolved?.startsWith('https:')) pins[path] = entry;
      }
      writeFileSync(join(dir, 'package-lock.json'), jsonText({ lockfileVersion: 3, packages: pins }));
    }
    await runNpm(dir, ['install', '--strict-peer-deps', '--legacy-peer-deps=false', '--no-fund', '--no-audit', '--package-lock=true',
      '--include=dev', '--omit=optional']);
    for (const forbidden of ['steamworks-ffi-node', 'koffi', ...(!pkg.devDependencies.three ? ['three'] : [])]) {
      if (existsSync(join(dir, 'node_modules', forbidden))) throw new Error(`Unexpected consumer dependency: ${forbidden}`);
    }
    return { ...await probe(dir, packages), peers: pkg.devDependencies };
  });
}

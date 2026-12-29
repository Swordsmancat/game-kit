import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { isBuiltin } from 'node:module';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { build } from 'esbuild';
import { prepareGameKitBundle } from './gameKitBuild.mjs';
import { digest, readProject } from './sdkProject.mjs';
import { discoverExternalAdapterManifest } from './workspaceAdapters.mjs';

const framework = resolve(import.meta.dirname, '..');
const json = file => JSON.parse(readFileSync(file, 'utf8'));

// Resolve the game as a standalone consumer before attaching it to the workspace's audit tool.
async function installedInputs({ projectDir, pkg, meta }, entry) {
  const lockFile = ['npm-shrinkwrap.json', 'package-lock.json'].map(file => join(projectDir, file)).find(existsSync);
  if (!lockFile) throw new Error('No npm lock; installed consumption is unverified');
  const locked = json(lockFile).packages;
  const result = await build({ absWorkingDir: projectDir, entryPoints: [entry], platform: 'node', format: 'esm', target: 'node22',
    tsconfigRaw: {}, bundle: true, write: false, metafile: true, logLevel: 'silent' });
  const packages = new Map();
  for (const [input, info] of Object.entries(result.metafile.inputs)) {
    if (info.imports.some(edge => edge.external && !isBuiltin(edge.path))) throw new Error(`Unresolved project dependency: ${input}`);
    const file = realpathSync(resolve(projectDir, input));
    const path = relative(projectDir, file);
    if (isAbsolute(path) || path.startsWith('..' + sep)) throw new Error(`Input outside project: ${input}`);
    const local = path.split(sep).join('/');
    if (!local.includes('node_modules/@game-kit/')) continue;
    const match = /^node_modules\/(@game-kit\/[\w-]+)\/(.+)$/u.exec(local);
    if (!match) throw new Error(`Unexpected nested SDK: ${input}`);
    const [, name, subpath] = match;
    if (!packages.has(name)) {
      const spec = pkg.overrides?.[name] ?? pkg.dependencies?.[name] ?? pkg.devDependencies?.[name];
      const item = locked?.[`node_modules/${name}`];
      if (!spec?.startsWith('file:') || !item?.resolved?.startsWith('file:')) throw new Error(`Missing local SDK pin: ${name}`);
      const tarball = resolve(projectDir, spec.slice(5));
      const manifest = json(join(dirname(tarball), 'manifest.json'));
      const artifact = manifest.packages[name];
      const linked = meta.linkedPackages?.includes(name) ?? false;
      const installedManifest = readFileSync(join(projectDir, 'node_modules', name, 'package.json'));
      const { version, name: installedName } = JSON.parse(installedManifest);
      if (installedName !== name || (artifact?.files && artifact.files['package.json'] !== digest(installedManifest))) {
        throw new Error(`Installed SDK manifest differs: ${name}`);
      }
      if (resolve(projectDir, item.resolved.slice(5)) !== tarball || !artifact || artifact.filename !== tarball.split(sep).at(-1) ||
          digest(readFileSync(tarball)) !== artifact.sha256 || item.version !== version || version !== artifact.version ||
          version !== (linked ? '0.0.0-dev' : meta.sdkVersion) || (artifact.integrity && artifact.integrity !== item.integrity)) {
        throw new Error(`SDK declaration, lock, manifest or installed version differs: ${name}`);
      }
      packages.set(name, { name, version, linked, sha256: artifact.sha256, expected: artifact.files, inputs: {} });
    }
    const record = packages.get(name);
    const sha256 = digest(readFileSync(file));
    if (record.expected && record.expected[subpath] !== sha256) throw new Error(`Installed SDK bytes differ: ${local}`);
    record.inputs[subpath] = sha256;
  }
  if (!packages.size) throw new Error('Adapter uses no installed SDK runtime entries');
  return { bytes: result.outputFiles[0].contents, packages: [...packages.values()].map(({ expected, ...item }) =>
    ({ ...item, fileIdentity: expected ? 'matched' : 'unverified' })) };
}

export async function compareSdkConsumption(directory) {
  const project = readProject(framework, directory);
  const { projectDir, meta } = project;
  const [adapter] = discoverExternalAdapterManifest(projectDir);
  if (!adapter) throw new Error('Missing project adapter');
  async function audit(installed) {
    const file = await prepareGameKitBundle(framework, 'api', adapter.id, projectDir, installed);
    const bundleSha256 = digest(readFileSync(file));
    const api = await import(`${pathToFileURL(file).href}?sha=${bundleSha256}`);
    const result = await api.runCli(['audit', '--game', adapter.id]);
    return { ok: result.exitCode === 0, bundleSha256, result: result.response };
  }
  const report = { game: adapter.id, declared: meta.sdkVersion ?? null, linked: meta.linkedPackages ?? [],
    scope: { workspace: 'workspace-audit', installed: 'adapter-runtime-inputs-and-audit',
      equivalence: 'not-compared', projectTypecheck: 'not-run', projectBuild: 'not-run' } };
  try { report.workspace = await audit(); }
  catch (error) { report.workspace = { ok: false, reason: error.message }; }
  try {
    const { bytes, packages } = await installedInputs(project, adapter.devAdapterEntry);
    report.installed = { packages, fileIdentity: packages.every(pkg => pkg.fileIdentity === 'matched') ? 'matched' : 'unverified' };
    Object.assign(report.installed, await audit(bytes));
  } catch (error) { report.installed = { ...report.installed, ok: false, reason: error.message }; }
  report.ok = report.workspace.ok && report.installed.ok && report.installed.fileIdentity === 'matched';
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { values } = parseArgs({ options: { project: { type: 'string' } } });
  const result = await compareSdkConsumption(values.project);
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
}

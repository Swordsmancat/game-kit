// node --experimental-strip-types scripts/asset-impact.mjs --config tools/asset-pipelines/presets/dark-amber-pixel/asset-impact.json [--before snapshot.json]
// Capture prints a snapshot; comparison prints a review plan. Never run recipe/check names from JSON.
import { createHash } from 'node:crypto';
import { createReadStream, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, posix, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { analyzeAssetImpact } from '../packages/sim-tools/src/assetImpact.ts';

function projectPath(path, base = '.') {
  if (!path.trim() || /^[/\\]|:/.test(path)) throw new Error(`Expected project-relative path: ${path}`);
  const name = posix.join(base, path.replaceAll('\\', '/'));
  if (name === '..' || name.startsWith('../')) throw new Error(`Path escapes project: ${path}`);
  return name;
}

function localFile(root, path) {
  const file = realpathSync(resolve(root, path));
  const name = relative(root, file);
  if (name === '..' || name.startsWith(`..${sep}`) || isAbsolute(name)) throw new Error(`Path escapes project: ${path}`);
  return file;
}

const readJson = file => JSON.parse(readFileSync(file, 'utf8'));

/** Manifest rawFile and recipe paths are relative to root. outputRoot relocates manifest products only. */
export async function readAssetSnapshot(root, configPath) {
  root = realpathSync(root);
  const config = readJson(localFile(root, projectPath(configPath)));
  const manifest = readJson(localFile(root, projectPath(config.manifest)));
  if (manifest.formatVersion !== 1) throw new Error('Unsupported provenance manifest version');
  const outputRoot = projectPath(config.outputRoot ?? '.');
  const files = Object.create(null);
  const documents = new Map();
  async function digest(path, json = false) {
    if (!Object.hasOwn(files, path) || (json && !documents.has(path))) {
      try {
        const hash = createHash('sha256');
        const file = localFile(root, path);
        if (json) {
          const bytes = readFileSync(file);
          hash.update(bytes);
          documents.set(path, JSON.parse(bytes.toString('utf8')));
        } else {
          for await (const chunk of createReadStream(file)) hash.update(chunk);
        }
        files[path] = hash.digest('hex');
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        files[path] = null;
      }
    }
    return files[path];
  }

  const assets = manifest.assets.map(({ id, rawFile, outputPath, selectedInBuild, importParams }) => ({
    id, rawFile: projectPath(rawFile), outputPath: projectPath(outputPath, outputRoot), selectedInBuild, importParams,
  }));
  const inactive = new Set();
  for (const asset of assets) {
    if (!asset.selectedInBuild) inactive.add(asset.id);
    else {
      await digest(asset.rawFile);
      await digest(asset.outputPath);
    }
  }
  const recipes = [];
  for (const { inputs = [], outputs = [], unresolved = [], versionFile, jsonInputs = [], ...recipe } of config.recipes) {
    if (inactive.has(recipe.id)) continue;
    const paths = inputs.map(path => projectPath(path));
    if (versionFile) {
      const path = projectPath(versionFile);
      paths.push(path);
      recipe.version = await digest(path);
    }
    // Some compilers read file references relative to a JSON input. Resolve them afresh on both sides.
    for (const { path, key } of jsonInputs) {
      const file = projectPath(path);
      paths.push(file);
      await digest(file, true);
      const value = key.split('.').reduce((object, field) => object?.[field], documents.get(file));
      if (typeof value === 'string' && value.trim()) paths.push(projectPath(value, posix.dirname(file)));
      else unresolved.push(`${file}#${key}`);
    }
    const products = outputs.map(path => projectPath(path));
    for (const path of paths) await digest(path);
    for (const path of products) await digest(path);
    recipes.push({ ...recipe, inputs: paths, outputs: products, unresolved });
  }
  return { formatVersion: 1, project: config.project, assets, recipes, consumers: config.consumers, files };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({ options: {
    config: { type: 'string' }, before: { type: 'string' }, root: { type: 'string', default: process.cwd() },
  } });
  if (!values.config) throw new Error('Usage: asset-impact.mjs --config <project-relative JSON> [--root <dir>] [--before <snapshot.json>]');
  const current = await readAssetSnapshot(values.root, values.config);
  const result = values.before ? analyzeAssetImpact(readJson(values.before), current) : current;
  console.log(JSON.stringify(result, null, 2));
  if (result.unverified?.length) process.exitCode = 2;
}

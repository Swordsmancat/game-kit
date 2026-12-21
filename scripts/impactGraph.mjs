import { globSync, readFileSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { parseSync, Visitor } from 'vite';
import { adapterRegistryId, discoverWorkspaceAdapterManifests } from './workspaceAdapters.mjs';
import { discoverWorkspaceAliases } from './workspaceAliases.mjs';

const testPattern = 'tests/**/*.test.{ts,mjs}';
const extensions = ['.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx', '.cts', '.cjs'];
const sourcePattern = `**/*{${extensions.join(',')}}`;

export function workspacePath(root, file) {
  return relative(root, resolve(root, file.replaceAll('\\', '/'))).replaceAll('\\', '/');
}

function resolveFile(base) {
  const isFile = (file) => statSync(file, { throwIfNoEntry: false })?.isFile();
  if (isFile(base)) return base;
  const stem = base.replace(/\.[cm]?jsx?$/, '');
  for (const prefix of [stem, join(base, 'index')]) {
    for (const ext of extensions) if (isFile(prefix + ext)) return prefix + ext;
  }
}

function dependencies(file, source, warn) {
  const result = parseSync(file, source);
  if (result.errors.length) warn(`Parse error in ${file}: ${result.errors[0].message}`);
  const imports = new Set(result.module.staticImports.map(({ moduleRequest }) => moduleRequest.value));
  for (const { entries } of result.module.staticExports) {
    for (const { moduleRequest } of entries) if (moduleRequest) imports.add(moduleRequest.value);
  }
  // Vite's module records include type-only imports. Inspect expressions only when needed.
  if (result.module.dynamicImports.length || /\b(?:import\s*\(|require\b|glob\b)/.test(source)) {
    const add = (node) => {
      if (typeof node?.value === 'string') imports.add(node.value);
      else warn(`Computed module request in ${file}`);
    };
    new Visitor({
      ImportExpression: (node) => add(node.source),
      TSImportType: (node) => add(node.source),
      CallExpression({ callee, arguments: args }) {
        if (callee.name === 'require') add(args[0]);
        if (callee.object?.meta?.name === 'import' && callee.property?.name === 'glob') {
          warn(`Dynamic glob in ${file}`);
        }
      },
    }).visit(result.program);
  }
  return imports;
}

/** Index files without loading workspace code. A reverse edge points from input to consumer. */
export function impactGraph(root, uncovered) {
  const callers = new Map();
  function edge(input, consumer) {
    if (!callers.has(input)) callers.set(input, new Set());
    callers.get(input).add(consumer);
  }
  const tests = new Set(globSync(testPattern, { cwd: root }).map((file) => workspacePath(root, file)));
  const queue = new Set(tests);
  const sources = globSync([
    `{packages,games,experiments,templates}/*/{src,electron,scripts,e2e}/${sourcePattern}`,
    `scripts/${sourcePattern}`,
  ], { cwd: root });
  for (const path of sources) queue.add(workspacePath(root, path));

  const aliases = discoverWorkspaceAliases(root);
  const pureEntries = new Map();
  for (const [specifier, target] of Object.entries(aliases)) {
    const file = workspacePath(root, target);
    if (specifier.endsWith('/pure')) pureEntries.set(file, specifier);
    edge(`${file.split('/').slice(0, 2).join('/')}/package.json`, file);
  }
  edge('scripts/workspaceAdapters.mjs', adapterRegistryId);
  for (const { devAdapterEntry, packageDir } of discoverWorkspaceAdapterManifests(root)) {
    const file = workspacePath(root, devAdapterEntry);
    queue.add(file);
    edge(file, adapterRegistryId);
    edge(workspacePath(root, join(packageDir, 'package.json')), adapterRegistryId);
  }

  // Follow imports into helpers and experiment modules outside the entry globs as well.
  for (const file of queue) {
    if (file.startsWith('templates/starter-game/')) edge(file, 'scripts/new-game.mjs');
    const absolute = resolve(root, file);
    const imports = dependencies(file, readFileSync(absolute, 'utf8'), (message) => uncovered.add(message));
    for (const specifier of imports) {
      if (specifier === adapterRegistryId) {
        edge(adapterRegistryId, file);
        continue;
      }
      const local = specifier.startsWith('.') || isAbsolute(specifier);
      const target = local ? resolve(dirname(absolute), specifier.split(/[?#]/, 1)[0])
        : Object.hasOwn(aliases, specifier) && aliases[specifier];
      if (!target && !specifier.startsWith('@game-kit/')) continue;
      const path = target && resolveFile(target);
      const input = path && workspacePath(root, path);
      if (!input || input.startsWith('../') || isAbsolute(input)) {
        uncovered.add(`Unresolved workspace import ${specifier} in ${file}`);
        continue;
      }
      edge(input, file);
      if (extensions.some((ext) => input.endsWith(ext))) queue.add(input);
    }
  }
  return { callers, tests, sources: queue, pureEntries };
}

/**
 * Automatic architecture boundary checker for `game-kit`:
 * 1. Auto-discovers `@game-kit/core`, every `packages/*` `./pure` export, `@game-kit/desktop-host`
 *    root entry, and every game's `src/core/**` under `templates/*` and `games/*`.
 * 2. Strips TypeScript types via `esbuild` (`verbatimModuleSyntax: true`) so `import type` /
 *    `export type` and type-only positions are ignored cleanly (compatible with TypeScript 7+).
 * 3. Walks transitive runtime imports to catch leaked rendering/Electron/native dependencies
 *    with exact package, file, line, and dependency chain.
 * 4. Flags DOM/WebGL/Audio globals in pure entries and non-deterministic time/random calls in
 *    gameplay rule layers (`src/core/**`).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { transformSync } from 'esbuild';
import { discoverWorkspaceAliases } from './workspaceAliases.mjs';

const FORBIDDEN_PURE_EXTERNALS = [
  /^electron$/,
  /^pixi\.js(?:\/|$)/,
  /^@pixi\//,
  /^three(?:\/|$)/,
  /^babylonjs(?:\/|$)/,
  /^@babylonjs\//,
  /^playcanvas(?:\/|$)/,
  /^steamworks-ffi-node$/,
  /^koffi$/,
  /^playwright(?:\/|$)/,
  /^@playwright\//,
];

const FORBIDDEN_DOM_GLOBALS = new Set([
  'window',
  'document',
  'HTMLElement',
  'HTMLCanvasElement',
  'CanvasRenderingContext2D',
  'WebGLRenderingContext',
  'WebGL2RenderingContext',
  'AudioContext',
  'webkitAudioContext',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'localStorage',
  'sessionStorage',
]);

const DECL_KEYWORDS = new Set(['var', 'let', 'const', 'function', 'class', 'import', 'export', 'as']);
const SOURCE_EXTENSIONS = ['.ts', '.mts', '.tsx', '.js', '.mjs'];

function toPosixRel(repoRoot, absPath) {
  return relative(repoRoot, absPath).replace(/\\/g, '/');
}

function collectTsFiles(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectTsFiles(full));
    } else if (entry.isFile() && /\.(?:ts|mts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      out.push(full);
    }
  }
  return out.sort((a, b) => a.localeCompare(b));
}

function resolveLocalModule(fromFile, specifier, aliases) {
  if (specifier.startsWith('.')) {
    const base = resolve(dirname(fromFile), specifier);
    if (existsSync(base) && statSync(base).isFile()) return base;
    const stripped = base.replace(/\.(?:js|mjs)$/, '');
    for (const ext of SOURCE_EXTENSIONS) {
      const candidate = `${stripped}${ext}`;
      if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
    }
    for (const ext of SOURCE_EXTENSIONS) {
      const idxCandidate = join(base, `index${ext}`);
      if (existsSync(idxCandidate) && statSync(idxCandidate).isFile()) return idxCandidate;
    }
    return null;
  }
  if (Object.prototype.hasOwnProperty.call(aliases, specifier)) {
    const target = aliases[specifier];
    if (existsSync(target) && statSync(target).isFile()) return target;
  }
  return null;
}

function isForbiddenExternal(specifier, forbiddenPatterns) {
  return forbiddenPatterns.some((pattern) => pattern.test(specifier));
}

/**
 * Lightweight JS tokenizer for esbuild-emitted ESM code.
 * Skips comments and string/template text so only real runtime tokens are inspected.
 */
function tokenizeJs(code) {
  const tokens = [];
  const len = code.length;
  let i = 0;
  let line = 1;
  let col = 1;

  const advance = () => {
    const ch = code[i++];
    if (ch === '\n') {
      line += 1;
      col = 1;
    } else {
      col += 1;
    }
    return ch;
  };

  while (i < len) {
    const ch = code[i];

    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      advance();
      continue;
    }

    if (ch === '/' && code[i + 1] === '/') {
      while (i < len && code[i] !== '\n') advance();
      continue;
    }

    if (ch === '/' && code[i + 1] === '*') {
      advance();
      advance();
      while (i < len && !(code[i] === '*' && code[i + 1] === '/')) advance();
      if (i < len) {
        advance();
        advance();
      }
      continue;
    }

    if (ch === "'" || ch === '"') {
      const startLine = line;
      const startCol = col;
      const quote = advance();
      let value = '';
      while (i < len && code[i] !== quote) {
        if (code[i] === '\\' && i + 1 < len) {
          advance();
          value += advance();
        } else {
          value += advance();
        }
      }
      if (i < len) advance();
      tokens.push({ type: 'string', value, line: startLine, column: startCol });
      continue;
    }

    if (ch === '`') {
      advance();
      while (i < len && code[i] !== '`') {
        if (code[i] === '\\' && i + 1 < len) {
          advance();
          advance();
        } else if (code[i] === '$' && code[i + 1] === '{') {
          advance();
          advance();
          let depth = 1;
          const exprStart = i;
          while (i < len && depth > 0) {
            if (code[i] === '{') depth += 1;
            else if (code[i] === '}') depth -= 1;
            if (depth > 0) advance();
            else break;
          }
          const inner = tokenizeJs(code.slice(exprStart, i));
          for (const t of inner) {
            tokens.push({ ...t, line, column: col });
          }
          if (i < len && code[i] === '}') advance();
        } else {
          advance();
        }
      }
      if (i < len) advance();
      continue;
    }

    if (/[A-Za-z_$]/.test(ch)) {
      const startLine = line;
      const startCol = col;
      let value = '';
      while (i < len && /[A-Za-z0-9_$]/.test(code[i])) {
        value += advance();
      }
      tokens.push({ type: 'ident', value, line: startLine, column: startCol });
      continue;
    }

    if (/[0-9]/.test(ch)) {
      while (i < len && /[0-9a-zA-Z_.]/.test(code[i])) advance();
      continue;
    }

    const startLine = line;
    const startCol = col;
    tokens.push({ type: 'punct', value: advance(), line: startLine, column: startCol });
  }

  return tokens;
}

function parseRuntimeModule(absFile) {
  const raw = readFileSync(absFile, 'utf8');
  const ext = extname(absFile);
  if (ext === '.json') {
    // Imported catalogs are data. Validate the syntax without interpreting keys as runtime globals.
    JSON.parse(raw);
    return { tokens: [], imports: [] };
  }
  const loader = ext === '.tsx' ? 'tsx' : ext === '.ts' || ext === '.mts' ? 'ts' : 'js';
  const transformed = transformSync(raw, {
    loader,
    format: 'esm',
    target: 'es2022',
    tsconfigRaw: {
      compilerOptions: {
        verbatimModuleSyntax: true,
      },
    },
  }).code;

  const tokens = tokenizeJs(transformed);
  const imports = [];

  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (tok.type === 'ident' && (tok.value === 'import' || tok.value === 'export')) {
      const prev = tokens[i - 1];
      if (prev && prev.type === 'punct' && prev.value === '.') continue;

      const next = tokens[i + 1];
      if (tok.value === 'import' && next && next.type === 'string') {
        imports.push({ specifier: next.value, line: next.line, column: next.column });
        continue;
      }
      if (
        tok.value === 'import' &&
        next &&
        next.type === 'punct' &&
        next.value === '(' &&
        tokens[i + 2]?.type === 'string'
      ) {
        const specTok = tokens[i + 2];
        imports.push({ specifier: specTok.value, line: specTok.line, column: specTok.column });
        continue;
      }
      for (let j = i + 1; j < tokens.length; j += 1) {
        const cur = tokens[j];
        if (cur.type === 'punct' && cur.value === ';') break;
        if (cur.type === 'ident' && cur.value === 'from' && tokens[j + 1]?.type === 'string') {
          const specTok = tokens[j + 1];
          imports.push({ specifier: specTok.value, line: specTok.line, column: specTok.column });
          i = j + 1;
          break;
        }
      }
    }
  }

  return { tokens, imports };
}

function scanTokensForRules(tokens, options) {
  const findings = [];

  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    if (tok.type !== 'ident') continue;

    const prev = tokens[i - 1];
    const next = tokens[i + 1];

    if (options.checkDomGlobals && FORBIDDEN_DOM_GLOBALS.has(tok.value)) {
      const isPropertyAccess = prev?.type === 'punct' && prev.value === '.';
      const isPropertyKey = next?.type === 'punct' && next.value === ':';
      const isDeclaration = prev?.type === 'ident' && DECL_KEYWORDS.has(prev.value);
      if (!isPropertyAccess && !isPropertyKey && !isDeclaration) {
        findings.push({
          rule: 'pure-dom-global',
          line: tok.line,
          column: tok.column,
          message: `Forbidden DOM/browser global "${tok.value}" referenced in pure module.`,
        });
      }
    }

    if (options.checkDeterminism) {
      if (
        next?.type === 'punct' &&
        next.value === '.' &&
        tokens[i + 2]?.type === 'ident' &&
        tokens[i + 3]?.type === 'punct' &&
        tokens[i + 3].value === '('
      ) {
        const prop = tokens[i + 2].value;
        if (tok.value === 'Math' && prop === 'random') {
          findings.push({
            rule: 'core-nondeterministic-random',
            line: tok.line,
            column: tok.column,
            message: 'Non-deterministic Math.random() in gameplay core; use seeded Rng from @game-kit/core.',
          });
        } else if ((tok.value === 'Date' && prop === 'now') || (tok.value === 'performance' && prop === 'now')) {
          findings.push({
            rule: 'core-nondeterministic-time',
            line: tok.line,
            column: tok.column,
            message: `Non-deterministic ${tok.value}.${prop}() in gameplay core; pass time/tick as action input.`,
          });
        } else if (tok.value === 'crypto' && (prop === 'randomUUID' || prop === 'getRandomValues')) {
          findings.push({
            rule: 'core-nondeterministic-random',
            line: tok.line,
            column: tok.column,
            message: `Non-deterministic crypto.${prop}() in gameplay core; use seeded Rng from @game-kit/core.`,
          });
        }
      }

      if (
        tok.value === 'new' &&
        next?.type === 'ident' &&
        next.value === 'Date' &&
        tokens[i + 2]?.type === 'punct' &&
        tokens[i + 2].value === '(' &&
        tokens[i + 3]?.type === 'punct' &&
        tokens[i + 3].value === ')'
      ) {
        findings.push({
          rule: 'core-nondeterministic-time',
          line: tok.line,
          column: tok.column,
          message: 'Non-deterministic new Date() in gameplay core; pass time/tick as action input.',
        });
      }
    }
  }

  return findings;
}

function discoverBoundaryTargets(repoRoot) {
  const rootAbs = resolve(repoRoot);
  const targets = [];

  const packagesDir = join(rootAbs, 'packages');
  if (existsSync(packagesDir)) {
    const dirs = readdirSync(packagesDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort((a, b) => a.localeCompare(b));

    for (const dirName of dirs) {
      const pkgDir = join(packagesDir, dirName);
      const pkgJsonPath = join(pkgDir, 'package.json');
      if (!existsSync(pkgJsonPath)) continue;
      const pkg = JSON.parse(readFileSync(pkgJsonPath, 'utf8'));
      const pkgName = typeof pkg.name === 'string' ? pkg.name : dirName;
      const exportsMap = pkg.exports && typeof pkg.exports === 'object' ? pkg.exports : {};

      if (pkgName === '@game-kit/core') {
        const entryRel = typeof exportsMap['.'] === 'string' ? exportsMap['.'] : './src/index.ts';
        const entryAbs = resolve(pkgDir, entryRel);
        if (existsSync(entryAbs)) {
          targets.push({
            pkg: pkgName,
            entry: entryAbs,
            forbiddenExternals: FORBIDDEN_PURE_EXTERNALS,
            checkDomGlobals: true,
            checkDeterminism: false,
          });
        }
      }

      if (pkgName === '@game-kit/desktop-host') {
        const entryRel = typeof exportsMap['.'] === 'string' ? exportsMap['.'] : './src/index.ts';
        const entryAbs = resolve(pkgDir, entryRel);
        if (existsSync(entryAbs)) {
          targets.push({
            pkg: pkgName,
            entry: entryAbs,
            forbiddenExternals: [/^electron$/],
            checkDomGlobals: false,
            checkDeterminism: false,
            ruleOverride: 'desktop-root-electron-import',
          });
        }
      }

      const pureTarget = exportsMap['./pure'];
      const pureRel = typeof pureTarget === 'string' ? pureTarget : pureTarget?.default;
      if (typeof pureRel === 'string') {
        const entryAbs = resolve(pkgDir, pureRel);
        if (existsSync(entryAbs)) {
          targets.push({
            pkg: `${pkgName}/pure`,
            entry: entryAbs,
            forbiddenExternals: FORBIDDEN_PURE_EXTERNALS,
            checkDomGlobals: true,
            checkDeterminism: false,
          });
        }
      }
    }
  }

  for (const group of ['templates', 'games', 'experiments']) {
    const groupDir = join(rootAbs, group);
    if (!existsSync(groupDir)) continue;
    const dirs = readdirSync(groupDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort((a, b) => a.localeCompare(b));

    for (const dirName of dirs) {
      const gameDir = join(groupDir, dirName);
      const pkgJsonPath = join(gameDir, 'package.json');
      const pkg = existsSync(pkgJsonPath) ? JSON.parse(readFileSync(pkgJsonPath, 'utf8')) : null;
      const pkgName = typeof pkg?.name === 'string' ? pkg.name : `${group}/${dirName}`;
      const coreFiles = collectTsFiles(join(gameDir, 'src', 'core'));
      for (const file of coreFiles) {
        targets.push({
          pkg: `${pkgName} (src/core)`,
          entry: file,
          forbiddenExternals: FORBIDDEN_PURE_EXTERNALS,
          checkDomGlobals: true,
          checkDeterminism: true,
        });
      }
    }
  }

  return targets;
}

/** Runs all workspace boundary checks and returns `{ checkedEntries, violations }`. */
export function checkWorkspaceBoundaries(repoRoot) {
  const rootAbs = resolve(repoRoot);
  const aliases = discoverWorkspaceAliases(rootAbs);
  const targets = discoverBoundaryTargets(rootAbs);
  const parseCache = new Map();
  const violations = [];

  const getParsed = (absFile) => {
    let parsed = parseCache.get(absFile);
    if (!parsed) {
      parsed = parseRuntimeModule(absFile);
      parseCache.set(absFile, parsed);
    }
    return parsed;
  };

  for (const target of targets) {
    const visited = new Set();
    const queue = [{ file: target.entry, chain: [toPosixRel(rootAbs, target.entry)] }];

    while (queue.length > 0) {
      const { file, chain } = queue.shift();
      if (visited.has(file)) continue;
      visited.add(file);

      const { tokens, imports } = getParsed(file);
      const relFile = toPosixRel(rootAbs, file);

      if (target.checkDomGlobals || target.checkDeterminism) {
        const findings = scanTokensForRules(tokens, {
          checkDomGlobals: target.checkDomGlobals,
          checkDeterminism: target.checkDeterminism && file === target.entry,
        });
        for (const f of findings) {
          violations.push({
            pkg: target.pkg,
            rule: f.rule,
            file: relFile,
            line: f.line,
            column: f.column,
            chain,
            message: f.message,
          });
        }
      }

      for (const imp of imports) {
        if (isForbiddenExternal(imp.specifier, target.forbiddenExternals)) {
          violations.push({
            pkg: target.pkg,
            rule: target.ruleOverride ?? 'pure-forbidden-import',
            file: relFile,
            line: imp.line,
            column: imp.column,
            chain: [...chain, imp.specifier],
            message: `Forbidden runtime import "${imp.specifier}" reachable from ${target.pkg}.`,
          });
          continue;
        }
        const resolved = resolveLocalModule(file, imp.specifier, aliases);
        if (resolved && !visited.has(resolved)) {
          queue.push({ file: resolved, chain: [...chain, toPosixRel(rootAbs, resolved)] });
        }
      }
    }
  }

  return {
    checkedEntries: targets.map((t) => ({ pkg: t.pkg, entry: toPosixRel(rootAbs, t.entry) })),
    violations,
  };
}

function runCli() {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const result = checkWorkspaceBoundaries(repoRoot);

  if (result.violations.length > 0) {
    console.error(`[check:boundaries] Found ${result.violations.length} boundary violation(s):`);
    for (const v of result.violations) {
      console.error(`  - [${v.rule}] ${v.pkg} @ ${v.file}:${v.line}:${v.column}`);
      console.error(`    ${v.message}`);
      console.error(`    chain: ${v.chain.join(' -> ')}`);
    }
    process.exit(1);
  }

  console.log(`[check:boundaries] Passed ${result.checkedEntries.length} pure/boundary entry target(s).`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  runCli();
}

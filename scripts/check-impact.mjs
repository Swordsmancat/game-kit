import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { adapterRegistryId } from './workspaceAdapters.mjs';
import { impactGraph, workspacePath } from './impactGraph.mjs';

const fullRegression = [
  'npm run typecheck', 'npm run check:boundaries', 'npm test',
  'npm run build:starter', 'npm run build:starter:standalone', 'npm run test:e2e',
];

function trace(path, { callers, tests }) {
  const direct = new Set(callers.get(path));
  // The scaffold copies non-module inputs such as HTML too. Conservatively include the whole starter.
  if (path.startsWith('templates/starter-game/')) direct.add('scripts/new-game.mjs');
  const affected = new Set([path, ...direct]);
  for (const file of affected) {
    for (const caller of callers.get(file) ?? []) affected.add(caller);
  }
  const directTests = [];
  const transitiveTests = [];
  const workspaces = new Set();
  for (const file of affected) {
    if (tests.has(file)) {
      if (direct.has(file) || file === path) directTests.push(file);
      else transitiveTests.push(file);
    }
    const workspace = /^(?:packages|games|experiments|templates)\/[^/]+/.exec(file);
    if (workspace) workspaces.add(workspace[0]);
  }
  return {
    directCallers: [...direct].sort(), directTests: directTests.sort(), transitiveTests: transitiveTests.sort(),
    affectedWorkspaces: [...workspaces].sort(),
    registry: affected.has(adapterRegistryId), scaffold: affected.has('scripts/new-game.mjs'),
  };
}

/** Advisory only. No checks are executed, and a static match never authorizes skipping regression. */
export function planImpact(root, paths, { release = false } = {}) {
  const uncovered = new Set();
  const checks = new Set();
  let syncPaths = false;
  let calibrate = false;
  const files = new Set(paths.map((file) => workspacePath(root, file)));
  let graph;
  if (!files.size) uncovered.add('No explicit changed files supplied.');
  else {
    try {
      graph = impactGraph(root, uncovered);
    } catch (error) {
      uncovered.add(`Workspace scan incomplete: ${error.message}`);
    }
  }
  const changes = [];
  for (const path of files) {
    const reasons = [];
    const { registry, scaffold, ...impact } = trace(path, graph ?? { callers: new Map(), tests: new Set() });
    if (!graph?.sources.has(path)) uncovered.add(`${path}: missing, deleted or outside the indexed modules.`);
    if (!impact.directTests.length && !impact.transitiveTests.length) uncovered.add(`${path}: no mapped Vitest coverage.`);
    if (impact.directTests.length) reasons.push('Changed test or direct import.');
    if (impact.transitiveTests.length) reasons.push('Transitive import, re-export or generated consumer.');
    if (registry) {
      reasons.push(`Workspace adapter discovery via ${adapterRegistryId}.`);
      uncovered.add(`${path}: dynamic registration and CLI/MCP bundle cache need runtime checks.`);
      checks.add('Check adapter discovery in Vitest, CLI and MCP, including warm-cache additions and removals.');
    }
    if (scaffold || path.startsWith('templates/')) {
      reasons.push('Template or scaffold input.');
      uncovered.add(`${path}: generated files and production bundle contents require separate verification.`);
      checks.add('Build the template and an isolated generated game. Verify production excludes development tools.');
    }
    const pure = graph?.pureEntries.get(path);
    if (pure || path.includes('/src/core/')) {
      reasons.push(pure ? `Pure workspace entry ${pure}.` : 'Game rules.');
      checks.add('Check pure boundaries, module edge cases and direct callers with deterministic inputs.');
    }
    if (/^packages\/plugin-/.test(path)) {
      reasons.push('Shared plugin with opt-in consumers.');
      checks.add('Exercise dependent plugins and games with the plugin enabled, disabled and disposed.');
    }
    if (/^(games|experiments)\//.test(path)) {
      reasons.push('Game or experiment input.');
      checks.add('Replay affected levels or simulations and confirm actions and outcomes from the normal game entry.');
    }
    if (/\/(?:visual|presentation|ui|audio|vfx)\/|plugin-(?:ui-|audio|feel|pixel-stage)|\/main\.ts$|\.(?:css|png|svg|wav|ogg|mp3)$/i.test(path)) {
      reasons.push('Presentation or feedback.');
      checks.add('Capture the target viewport in motion and check input feedback and the corresponding audio track.');
    }
    if (/^packages\/(?:core|desktop-host|plugin-steam[^/]*|plugin-douyin)\//.test(path) || path.includes('/electron/')) {
      reasons.push('Core or platform dependency.');
      checks.add('Verify host isolation, including no Steam or native dependencies in web and standalone builds.');
    }
    if (/^packages\/[^/]+\/package\.json$|^tsconfig\.paths\.json$|^scripts\/(?:workspaceAliases|sync-workspace-paths)\.mjs$/.test(path)) {
      reasons.push('Workspace export or generated path mapping may have changed.');
      syncPaths = true;
    }
    if (/^packages\/(?:sim-tools|fun-calibration)\/|audit/i.test(path)) {
      reasons.push('Potential audit gate, threshold or calibration change.');
      calibrate = true;
    }
    if (!reasons.length) reasons.push('Impact cannot be established from imports.');
    changes.push({ path, reasons, ...impact });
  }
  const requiredChecks = [...fullRegression];
  if (syncPaths) requiredChecks.unshift('npm run sync:paths');
  if (calibrate) requiredChecks.push('npm run calibrate:fun');
  if (release) {
    requiredChecks.push('npm run verify:p3');
    checks.add('Release requested. Build all target channels and update docs/RELEASE_DELIVERY_RECORD.md with artifact and device evidence.');
  }
  return {
    advisory: true, fullRegressionRequired: true,
    authority: 'AGENTS.md governs verification. Static impact estimates have not been validated to replace full regression.',
    requiredChecks, additionalChecks: [...checks], changes,
    uncovered: [...uncovered].sort(),
    limits: 'Import reachability includes type and barrel edges. It cannot prove behavior, runtime file reads, optional activation or test assertions.',
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  if (args.includes('--help')) {
    console.log('node scripts/check-impact.mjs [--release] <repo-relative changed file>...\nPrint an advisory JSON plan. Full regression remains required.');
  } else {
    const paths = args.filter((arg) => arg !== '--release' && arg !== '--');
    const report = planImpact(resolve(import.meta.dirname, '..'), paths, { release: args.includes('--release') });
    console.log(JSON.stringify(report, null, 2));
  }
}

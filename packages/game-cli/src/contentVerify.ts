import { spawnSync } from 'node:child_process';
import { lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ContentDocument } from '@game-kit/plugin-selector/pure';
import type { DirectChanges } from '../../../scripts/content-verification/plan.mjs';
import type { ProjectRoutes } from '../../../scripts/content-verification/project-routes.mjs';
import type { ContentChanges } from './contentImpact';
import { digest } from './contentStore';

interface VerificationInput {
  root: string;
  source: string;
  game: string;
  domain: string;
  revision: string;
  before: ContentDocument;
  after: ContentDocument;
  changes: ContentChanges;
  direct?: DirectChanges;
  routes?: ProjectRoutes;
  affected: readonly { table: string; id: string | number }[];
}
export interface VerificationReport {
  durationMs: number;
  status: 'passed' | 'failed' | 'unverified';
  environment: 'workspace';
  checks: readonly {
    id: string;
    status: string;
    checkpoints?: unknown;
    diagnosis?: unknown;
    comparison?: unknown;
    scope?: 'route' | 'representative' | 'aggregate' | 'target';
    targets?: readonly { table: string; id: string | number; status: string }[];
  }[];
  evidence?: string;
}

// Both the TypeScript module and the bundled CLI live three directories below the framework root.
const runner = fileURLToPath(new URL('../../../scripts/content-verification/index.mjs', import.meta.url));

export interface VerificationJob {
  input: VerificationInput;
  required: readonly string[];
  checkSources?: () => void;
}

function validateReport({ input, required, checkSources }: VerificationJob, report: VerificationReport) {
  if (report.status === 'passed' && (!required.length || !required.every(id =>
    report.checks.some(check => check.id === id && check.status === 'passed')))) {
    throw new Error('Incomplete verification report');
  }
  if (digest(readFileSync(join(input.root, input.source), 'utf8')) !== input.revision) {
    throw new Error('Content changed while verifying. Recheck the current revision.');
  }
  checkSources?.();
  return report;
}

function reserveDirectory(path: string, root: string) {
  const dir = resolve(path);
  // Resolve existing ancestors before creating anything. A symlink must not redirect evidence into watched code.
  let ancestor = dirname(dir);
  while (dirname(ancestor) !== ancestor && !lstatSync(ancestor, { throwIfNoEntry: false })) ancestor = dirname(ancestor);
  const target = resolve(realpathSync(ancestor), relative(ancestor, dir));
  const fromSource = relative(join(realpathSync(root), 'src'), target);
  if (!isAbsolute(fromSource) && fromSource !== '..' && !fromSource.startsWith(`..${sep}`)) {
    throw new Error('Choose an --evidence-dir outside project src.');
  }
  mkdirSync(dirname(target), { recursive: true });
  mkdirSync(target);
  return target;
}

function finishEvidence(path: string, input: VerificationInput, report: VerificationReport) {
  const { game, source, revision, changes, affected, direct } = input;
  const data = { game, source, revision, changes, affected, direct, ...report, evidence: basename(path) };
  // Coverage results also reference check files. Leave unrelated project fields and paths alone.
  const dir = dirname(path);
  const json = JSON.stringify(data, (key, value) =>
    key === 'evidence' && typeof value === 'string' && dirname(value) === dir ? basename(value) : value, 2);
  writeFileSync(`${path}.final`, json + '\n', { flag: 'wx' });
  renameSync(`${path}.final`, path);
  report.evidence = path;
}

// One process per invocation. The runner shares only its browser, never project pages or rule bundles.
export function verifyBatch(jobs: readonly VerificationJob[], evidenceDir?: string): (VerificationReport | Error)[] {
  if (!jobs.length) return [];
  let evidence: string | undefined;
  try {
    const args = [runner];
    if (evidenceDir !== undefined) {
      if (jobs.length !== 1 || !jobs[0]!.input.direct) throw new Error('Evidence export requires one direct verification');
      const { root, game, revision, source } = jobs[0]!.input;
      const dir = reserveDirectory(evidenceDir, root);
      args.push('--evidence-dir', dir);
      evidence = join(dir, 'report.json');
      writeFileSync(evidence, JSON.stringify({ game, revision, source, environment: 'workspace', status: 'unverified',
        incomplete: true, checks: [], evidence: 'report.json' }) + '\n', { flag: 'wx' });
    }
    const child = spawnSync(process.execPath, args, {
      input: JSON.stringify(jobs.map(job => job.input)), encoding: 'utf8', timeout: 90_000 * jobs.length,
      maxBuffer: 1024 * 1024 * jobs.length,
    });
    if (child.error) throw child.error;
    if (child.status !== 0) throw new Error(child.stderr.trim() || 'Verification process did not complete');
    const reports: VerificationReport[] = JSON.parse(child.stdout);
    if (!Array.isArray(reports) || reports.length !== jobs.length) throw new Error('Missing project verification reports');
    return jobs.map((job, index) => {
      try {
        const report = validateReport(job, reports[index]!);
        if (evidence) finishEvidence(evidence, job.input, report);
        return report;
      } catch (error) {
        if (evidence) throw error;
        return error instanceof Error ? error : new Error(String(error));
      }
    });
  } catch (error) {
    const failure = error instanceof Error ? error : new Error(String(error));
    if (evidence) Object.assign(failure, { evidence });
    return jobs.map(() => failure);
  }
}

export function verifyContent(input: VerificationInput, required: readonly string[]): VerificationReport {
  const result = verifyBatch([{ input, required }])[0]!;
  if (result instanceof Error) throw result;
  return result;
}

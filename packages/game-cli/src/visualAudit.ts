/**
 * Visual audit runner for `game-kit audit --visual`.
 * Bridges pixel-level CV checks (`audit_visual_readability.py`), 5-frame contact sheets,
 * and V2 VLM inspection rubric packaging (`build_vlm_rubric_pack.py --rubric-version 2`).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

export interface VisualAuditInput {
  readonly game: string;
  readonly frame?: string;
  readonly frameMeta?: string;
  readonly bible?: string;
  readonly contactFrames?: readonly string[];
  readonly artifactDir?: string;
  readonly requestId: string;
}

export interface VisualAuditSummary {
  readonly status: 'pass' | 'fail' | 'uncovered';
  readonly frameAudit: Readonly<Record<string, unknown>> | null;
  readonly contactSheet: Readonly<Record<string, unknown>> | null;
  readonly vlmRubricPack: Readonly<Record<string, unknown>> | null;
  readonly artifacts: Readonly<Record<string, string>>;
  readonly issues: readonly string[];
}

const pythonBin = process.platform === 'win32' ? 'python' : 'python3';

function execPythonJson(args: readonly string[]): { readonly ok: boolean; readonly data: Record<string, unknown> | null; readonly error?: string } {
  try {
    const out = execFileSync(pythonBin, [...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { ok: true, data: JSON.parse(out) as Record<string, unknown> };
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string; message?: string };
    if (e.stdout) {
      try {
        return { ok: false, data: JSON.parse(e.stdout) as Record<string, unknown> };
      } catch {
        // fall through
      }
    }
    return { ok: false, data: null, error: e.stderr || e.message || String(err) };
  }
}

export function runVisualAudit(input: VisualAuditInput): VisualAuditSummary {
  const issues: string[] = [];
  const artifacts: Record<string, string> = {};
  let frameAudit: Record<string, unknown> | null = null;
  let contactSheet: Record<string, unknown> | null = null;
  let vlmRubricPack: Record<string, unknown> | null = null;
  let checkedAny = false;

  const outDir = join(input.artifactDir ?? 'test-results/game-kit', `visual-${input.requestId}`);
  const ensureOutDir = (): void => {
    mkdirSync(outDir, { recursive: true });
  };

  if (input.frame && !existsSync(input.frame) && !input.frameMeta) {
    checkedAny = true;
    issues.push('Missing frame: ' + input.frame);
  }
  if (input.frame && input.frameMeta) {
    checkedAny = true;
    if (!existsSync(input.frame) || !existsSync(input.frameMeta)) {
      issues.push(`Missing frame or frameMeta: frame=${input.frame}, frameMeta=${input.frameMeta}`);
    } else {
      const args = [
        'tools/asset-pipelines/audit_visual_readability.py',
        '--mode', 'frame',
        '--image', input.frame,
        '--meta', input.frameMeta,
      ];
      if (input.bible) args.push('--bible', input.bible);
      const res = execPythonJson(args);
      frameAudit = res.data;
      if (!res.ok) {
        const rawIssues = (res.data?.issues as Array<{ message?: string }> | undefined) ?? [];
        if (rawIssues.length > 0) {
          for (const item of rawIssues) issues.push(item.message ?? 'Frame readability gate failed');
        } else {
          issues.push(res.error ?? 'Frame readability audit failed');
        }
      }
    }
  }

  let contactSheetPath: string | null = null;
  if (input.contactFrames && input.contactFrames.length >= 2) {
    checkedAny = true;
    const missing = input.contactFrames.filter((p) => !existsSync(p));
    if (missing.length > 0) {
      issues.push(`Missing contact frame(s): ${missing.join(', ')}`);
    } else {
      ensureOutDir();
      contactSheetPath = join(outDir, 'contact-sheet.png');
      const res = execPythonJson([
        'tools/asset-pipelines/audit_visual_readability.py',
        '--mode', 'contact-sheet',
        '--frames', ...input.contactFrames,
        '--out', contactSheetPath,
      ]);
      contactSheet = res.data;
      if (existsSync(contactSheetPath)) {
        artifacts.contactSheet = contactSheetPath.replace(/\\/g, '/');
      }
      if (!res.ok) {
        const rawIssues = (res.data?.issues as Array<{ message?: string }> | undefined) ?? [];
        if (rawIssues.length > 0) {
          for (const item of rawIssues) issues.push(item.message ?? 'Contact-sheet gate failed');
        } else {
          issues.push(res.error ?? 'Contact-sheet audit failed');
        }
      }
    }
  }

  if (input.frame || contactSheetPath) {
    ensureOutDir();
    const vlmOut = join(outDir, 'vlm-rubric-v2.json');
    const packArgs = [
      'tools/asset-pipelines/build_vlm_rubric_pack.py',
      '--mode', 'pack',
      '--game', input.game,
      '--rubric-version', '2',
      '--out', vlmOut,
    ];
    if (input.frame && existsSync(input.frame)) packArgs.push('--frames', input.frame);
    if (contactSheetPath && existsSync(contactSheetPath)) {
      packArgs.push('--contact-sheets', contactSheetPath.replace(/\\/g, '/'));
    }
    if (input.bible) packArgs.push('--bible', input.bible);
    const res = execPythonJson(packArgs);
    vlmRubricPack = res.data;
    if (existsSync(vlmOut)) {
      artifacts.vlmRubricPack = vlmOut.replace(/\\/g, '/');
    }
  }

  const status: 'pass' | 'fail' | 'uncovered' = !checkedAny
    ? 'uncovered'
    : issues.length === 0
      ? 'pass'
      : 'fail';

  return {
    status,
    frameAudit,
    contactSheet,
    vlmRubricPack,
    artifacts,
    issues,
  };
}

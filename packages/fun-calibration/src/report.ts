/**
 * Markdown rendering of a calibration report: gate grid per game × variant, catch rate per
 * flaw, false alarms on originals, and optional raw evidence.
 * ZERO DOM / ZERO Node I/O.
 */
import type { CalibrationCell, GateStatus, VariantVerdict } from './judge';
import { CALIBRATION_VARIANTS, VARIANT_FLAWS, type AuditGateId, type BrokenVariant } from './variants';

export interface RenderableReport {
  readonly seeds: readonly number[];
  readonly cells: readonly CalibrationCell[];
  readonly verdicts: readonly VariantVerdict[];
  readonly falseAlarms: readonly { readonly game: string; readonly gate: AuditGateId; readonly status: GateStatus }[];
  readonly totals: {
    readonly games: number;
    readonly broken: number;
    readonly caught: number;
    readonly caughtByCriterion: number;
    readonly cleanOriginals: number;
  };
}

const PLAYFEEL_GATES: readonly AuditGateId[] = [
  'actionEntropy', 'dominantOption', 'skillGap', 'tension', 'agency', 'challenge', 'synergy', 'expertPlay',
];
const MARK: Readonly<Record<GateStatus, string>> = { pass: '✓', warn: '⚠', fail: '✗', uncovered: '—' };

const fmt = (value: number | string | null | undefined): string =>
  value === null || value === undefined ? '—' : typeof value === 'number' ? (Number.isInteger(value) ? String(value) : value.toFixed(2)) : value;

function verdictCell(verdict: VariantVerdict | undefined): string {
  if (!verdict) return '';
  if (verdict.caughtByCriterion) return `抓到（${verdict.criterionGates.join(', ')}）`;
  if (verdict.caught) return `误打误撞（${verdict.separatingGates.join(', ')}）`;
  return '漏掉';
}

export function renderCalibrationMarkdown(report: RenderableReport, options: { readonly evidence?: boolean } = {}): string {
  const { totals } = report;
  const lines: string[] = [
    `# 好玩检测校准（${totals.games} 款 × ${CALIBRATION_VARIANTS.length} 版，${report.seeds.length} 个种子）`,
    '',
    `- 坏版本被对应判据的检测抓到：${totals.caughtByCriterion}/${totals.broken}`,
    `- 被任何检测分开（含误打误撞）：${totals.caught}/${totals.broken}`,
    `- 原版没被误报：${totals.cleanOriginals}/${totals.games}`,
    '',
    `| 游戏 | 版本 | ${PLAYFEEL_GATES.join(' | ')} | 判定 |`,
    `|---|---|${PLAYFEEL_GATES.map(() => '---').join('|')}|---|`,
  ];
  const verdictOf = new Map(report.verdicts.map((v) => [`${v.game}/${v.variant}`, v]));
  for (const cell of report.cells) {
    const label = cell.variant === 'original' ? '原版' : `${cell.variant} ${VARIANT_FLAWS[cell.variant].label}`;
    const marks = PLAYFEEL_GATES.map((g) => (cell.gates?.[g] ? MARK[cell.gates[g]] : cell.error ? '错误' : '—'));
    lines.push(`| ${cell.game} | ${label} | ${marks.join(' | ')} | ${verdictCell(verdictOf.get(`${cell.game}/${cell.variant}`))} |`);
  }

  lines.push('', '| 缺陷 | 违反的判据 | 文档说的信号 | 抓到 | 误打误撞 | 漏掉 |', '|---|---|---|---|---|---|');
  for (const variant of CALIBRATION_VARIANTS) {
    if (variant === 'original') continue;
    const flaw = VARIANT_FLAWS[variant as BrokenVariant];
    const vs = report.verdicts.filter((v) => v.variant === variant);
    const right = vs.filter((v) => v.caughtByCriterion).length;
    const lucky = vs.filter((v) => v.caught && !v.caughtByCriterion).length;
    lines.push(`| ${variant} ${flaw.label} | ${flaw.criterion} | ${flaw.signals.join(', ')} | ${right} | ${lucky} | ${vs.length - right - lucky} |`);
  }

  if (report.falseAlarms.length > 0) {
    lines.push('', '原版上的误报：');
    for (const alarm of report.falseAlarms) lines.push(`- ${alarm.game}: ${alarm.gate} = ${alarm.status}`);
  }
  const errors = report.cells.filter((c) => c.error);
  if (errors.length > 0) {
    lines.push('', '运行错误：');
    for (const cell of errors) lines.push(`- ${cell.game}/${cell.variant}: ${cell.error}`);
  }

  if (options.evidence) {
    const keys = [...new Set(report.cells.flatMap((c) => Object.keys(c.evidence)))];
    lines.push('', `| 游戏 | 版本 | ${keys.join(' | ')} |`, `|---|---|${keys.map(() => '---').join('|')}|`);
    for (const cell of report.cells) {
      lines.push(`| ${cell.game} | ${cell.variant} | ${keys.map((k) => fmt(cell.evidence[k])).join(' | ')} |`);
    }
  }
  return lines.join('\n');
}

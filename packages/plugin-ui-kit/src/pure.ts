/**
 * Pure models for game-grade UI artifacts (ZERO DOM / ZERO Node I/O).
 * - Dual-layer lag meter (instant primary bar + delayed trailing bar + danger state)
 * - Delta-Only tooltip entry filter (strips zero/unchanged stats)
 * - Action preview badge formatter (lethal/risk/synergy/chain tags)
 */

export type UiChromeStyle = 'pixel-9slice' | 'bevel-cut' | 'paper-card';

export interface UiKitOptions {
  readonly enabled?: boolean;
  readonly chromeStyle?: UiChromeStyle;
  readonly injectStyles?: boolean;
}

export interface LagMeterOptions {
  readonly max: number;
  readonly initial?: number;
  /** Hold time in ms before trailing bar starts catching up (default 140). */
  readonly holdMs?: number;
  /** Trailing catch-up speed in fraction of max per second (default 1.2). */
  readonly decayRatePerSec?: number;
  /** Ratio at or below which the meter enters danger pulse state (default 0.3). */
  readonly dangerRatio?: number;
}

export interface LagMeterState {
  readonly current: number;
  readonly trailing: number;
  readonly max: number;
  readonly ratio: number;
  readonly trailingRatio: number;
  readonly trailingKind: 'none' | 'damage' | 'heal';
  readonly danger: boolean;
}

export interface LagMeterModel {
  setValue(next: number, max?: number): LagMeterState;
  tick(dtMs: number): LagMeterState;
  getState(): LagMeterState;
}

export function createLagMeterModel(options: LagMeterOptions): LagMeterModel {
  let max = Math.max(1e-6, options.max);
  let current = Math.max(0, Math.min(max, options.initial ?? max));
  let trailing = current;
  let holdRemainingMs = 0;
  const holdMs = Math.max(0, options.holdMs ?? 140);
  const decayRate = Math.max(0.05, options.decayRatePerSec ?? 1.2);
  const dangerRatio = Math.max(0, Math.min(1, options.dangerRatio ?? 0.3));

  const getState = (): LagMeterState => {
    const ratio = Math.max(0, Math.min(1, current / max));
    const trailingRatio = Math.max(0, Math.min(1, trailing / max));
    const diff = trailing - current;
    const trailingKind: 'none' | 'damage' | 'heal' =
      Math.abs(diff) <= 1e-4 ? 'none' : diff > 0 ? 'damage' : 'heal';
    return {
      current,
      trailing,
      max,
      ratio,
      trailingRatio,
      trailingKind,
      danger: ratio <= dangerRatio && current > 0,
    };
  };

  return {
    setValue(next, nextMax) {
      if (nextMax !== undefined && Number.isFinite(nextMax) && nextMax > 0) {
        max = nextMax;
      }
      if (!Number.isFinite(next)) return getState();
      const clamped = Math.max(0, Math.min(max, next));
      if (Math.abs(clamped - current) > 1e-6) {
        holdRemainingMs = holdMs;
      }
      current = clamped;
      return getState();
    },
    tick(dtMs) {
      if (dtMs <= 0 || Math.abs(trailing - current) <= 1e-4) {
        trailing = current;
        return getState();
      }
      if (holdRemainingMs > 0) {
        holdRemainingMs = Math.max(0, holdRemainingMs - dtMs);
        return getState();
      }
      const step = decayRate * max * (dtMs / 1000);
      if (trailing > current) {
        trailing = Math.max(current, trailing - step);
      } else {
        trailing = Math.min(current, trailing + step);
      }
      return getState();
    },
    getState,
  };
}

export interface RawDeltaEntry {
  readonly label: string;
  readonly before?: number;
  readonly after?: number;
  readonly delta?: number;
  readonly unit?: string;
  /** Optional explicit sentiment; if omitted, positive deltas are 'positive', negative are 'negative'. */
  readonly sentiment?: 'positive' | 'negative' | 'neutral' | 'risk';
}

export interface FormattedDeltaEntry {
  readonly label: string;
  readonly delta: number;
  readonly formattedDelta: string;
  readonly sentiment: 'positive' | 'negative' | 'neutral' | 'risk';
}

/**
 * Delta-Only Tooltip filter: removes zero/unchanged entries so tooltips never clutter
 * with `+0%` or unchanged stats.
 */
export function filterDeltaEntries(entries: readonly RawDeltaEntry[]): readonly FormattedDeltaEntry[] {
  const out: FormattedDeltaEntry[] = [];
  for (const entry of entries) {
    const delta =
      entry.delta !== undefined
        ? entry.delta
        : entry.before !== undefined && entry.after !== undefined
          ? entry.after - entry.before
          : 0;
    if (!Number.isFinite(delta) || Math.abs(delta) < 1e-9) continue;
    const rounded = Number.isInteger(delta) ? String(delta) : delta.toFixed(1).replace(/\.0$/, '');
    const sign = delta > 0 ? '+' : '';
    const unit = entry.unit ?? '';
    const sentiment = entry.sentiment ?? (delta > 0 ? 'positive' : 'negative');
    out.push({
      label: entry.label,
      delta,
      formattedDelta: `${sign}${rounded}${unit}`,
      sentiment,
    });
  }
  return out;
}

export interface PreviewBadgeInput {
  readonly targetId: string;
  readonly field: string;
  readonly before: number;
  readonly after: number;
  readonly lethal?: boolean;
  readonly tag?: 'positive' | 'negative' | 'risk' | 'synergy';
  readonly stepIndex?: number;
}

export interface PreviewBadgeItem {
  readonly targetId: string;
  readonly field: string;
  readonly text: string;
  readonly tone: 'positive' | 'negative' | 'risk' | 'synergy' | 'lethal';
  readonly stepIndex: number | null;
}

export function formatPreviewBadges(deltas: readonly PreviewBadgeInput[]): readonly PreviewBadgeItem[] {
  const out: PreviewBadgeItem[] = [];
  for (const d of deltas) {
    const diff = d.after - d.before;
    if (!d.lethal && Math.abs(diff) < 1e-9) continue;
    const rounded = Number.isInteger(diff) ? String(diff) : diff.toFixed(1).replace(/\.0$/, '');
    const sign = diff > 0 ? '+' : '';
    const text = d.lethal ? `${sign}${rounded} ✕` : `${sign}${rounded}`;
    const tone = d.lethal ? 'lethal' : d.tag ?? (diff > 0 ? 'positive' : 'negative');
    out.push({
      targetId: d.targetId,
      field: d.field,
      text,
      tone,
      stepIndex: d.stepIndex ?? null,
    });
  }
  return out;
}

export interface IntentBadgeSpec {
  readonly icon: string;
  readonly value: number | string;
  readonly tone?: 'attack' | 'defend' | 'hazard' | 'buff';
  readonly summary: string;
}

export type UpgradeNodeTier = 'core' | 'keystone' | 'boss';
export type UpgradeNodeStatus = 'hidden' | 'sealed' | 'locked-cost' | 'affordable' | 'maxed';

export interface UpgradeNodeStatusInput {
  readonly level: number;
  readonly maxLevel: number;
  readonly visible: boolean;
  readonly unlocked: boolean;
  readonly cost: number;
  readonly currency: number;
}

export interface UpgradeNodeStatusResult {
  readonly status: UpgradeNodeStatus;
  readonly owned: boolean;
  readonly canBuy: boolean;
  readonly badgeText: string;
  /** 0..1 affordability fill shown only when unlocked, not maxed, and short on currency. */
  readonly progressRatio: number | null;
}

/**
 * Pure state classifier for compact icon-node upgrade graphs / skill trees.
 * Keeps canvas nodes free of multi-line text walls by distilling state into badge + fill ratio.
 */
export function computeUpgradeNodeStatus(input: UpgradeNodeStatusInput): UpgradeNodeStatusResult {
  if (!input.visible) {
    return { status: 'hidden', owned: false, canBuy: false, badgeText: '', progressRatio: null };
  }
  const maxLv = Math.max(1, Math.floor(input.maxLevel));
  const lv = Math.max(0, Math.min(maxLv, Math.floor(input.level)));
  const owned = lv > 0;
  if (lv >= maxLv) {
    return { status: 'maxed', owned: true, canBuy: false, badgeText: 'MAX', progressRatio: null };
  }
  if (!input.unlocked) {
    return { status: 'sealed', owned, canBuy: false, badgeText: '?', progressRatio: null };
  }
  const cost = Math.max(0, input.cost);
  const currency = Math.max(0, input.currency);
  if (currency >= cost) {
    return { status: 'affordable', owned, canBuy: true, badgeText: `${lv}/${maxLv}`, progressRatio: null };
  }
  const ratio = cost > 0 ? Math.max(0.04, Math.min(0.99, currency / cost)) : 0;
  return {
    status: 'locked-cost',
    owned,
    canBuy: false,
    badgeText: `${lv}/${maxLv}`,
    progressRatio: ratio,
  };
}

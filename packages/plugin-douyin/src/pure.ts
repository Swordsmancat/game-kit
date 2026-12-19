/**
 * Pure, zero-DOM / zero-tt / zero-Node logic for @game-kit/plugin-douyin.
 *
 * Covers viewport safe-area + capsule avoidance math, touch coordinate mapping,
 * sidebar return detection, and leaderboard score normalization/deduplication.
 */

export interface LaunchOptionsLike {
  readonly scene?: string;
  readonly launch_from?: string;
  readonly location?: string;
  readonly query?: Readonly<Record<string, string>>;
}

export interface GameViewport {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface RectLike {
  readonly top?: number;
  readonly bottom?: number;
  readonly left?: number;
  readonly right?: number;
}

export interface ComputeViewportOptions {
  /** Maximum horizontal stretch ratio before letterboxing left/right (default 1.06). */
  readonly maxHorizontalStretch?: number;
  /** Vertical gap in CSS px between menu capsule bottom and game top (default 4). */
  readonly menuButtonGap?: number;
  /** Max fraction of screenHeight accepted as top inset (default 0.2). */
  readonly maxTopRatio?: number;
  /** Max fraction of screenHeight accepted as bottom inset (default 0.12). */
  readonly maxBottomRatio?: number;
}

export type RankRelationType = 'default' | 'friend' | 'all';
export type RankPeriodType = 'day' | 'week' | 'month' | 'all';

export interface RankScoreEntry {
  readonly score: number;
  readonly runToken: string;
}

export const DEFAULT_MAX_HORIZONTAL_STRETCH = 1.06;
export const DEFAULT_MENU_BUTTON_GAP = 4;
export const DEFAULT_MAX_TOP_RATIO = 0.2;
export const DEFAULT_MAX_BOTTOM_RATIO = 0.12;
export const SIDEBAR_SCENE_ID = '021036';
export const MAX_IM_RANK_SCORE = 2147483646;

function finiteNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : Number.NaN;
}

/**
 * Computes the playable viewport rectangle (CSS px, top-left origin) while
 * respecting notch/safeArea insets, Douyin's top-right menu capsule, and
 * clamping horizontal stretch on wide screens (foldables/tablets).
 */
export function computeGameViewport(
  screenWidth: number,
  screenHeight: number,
  safeArea: RectLike | null | undefined,
  menuButton: RectLike | null | undefined,
  designWidth: number,
  designHeight: number,
  options: ComputeViewportOptions = {},
): GameViewport {
  const maxStretch = options.maxHorizontalStretch ?? DEFAULT_MAX_HORIZONTAL_STRETCH;
  const menuGap = options.menuButtonGap ?? DEFAULT_MENU_BUTTON_GAP;
  const maxTop = screenHeight * (options.maxTopRatio ?? DEFAULT_MAX_TOP_RATIO);
  const maxBottom = screenHeight * (options.maxBottomRatio ?? DEFAULT_MAX_BOTTOM_RATIO);

  let top = 0;
  const safeTop = finiteNumber(safeArea?.top);
  if (safeTop > 0 && safeTop <= maxTop) {
    top = safeTop;
  }
  const menuBottom = finiteNumber(menuButton?.bottom);
  if (menuBottom > 0 && menuBottom + menuGap <= maxTop) {
    top = Math.max(top, menuBottom + menuGap);
  }

  let bottom = 0;
  const safeBottom = finiteNumber(safeArea?.bottom);
  if (safeBottom > 0 && safeBottom < screenHeight && screenHeight - safeBottom <= maxBottom) {
    bottom = screenHeight - safeBottom;
  }

  const height = Math.max(1, screenHeight - top - bottom);
  let width = screenWidth;
  const uniformWidth = (height * designWidth) / designHeight;
  if (width > uniformWidth * maxStretch) {
    width = uniformWidth * maxStretch;
  }
  return {
    x: (screenWidth - width) / 2,
    y: top,
    width,
    height,
  };
}

/** Maps screen-space CSS touch coordinates into logical stage coordinates. */
export function mapViewportPoint(
  clientX: number,
  clientY: number,
  viewport: GameViewport,
  stageWidth: number,
  stageHeight: number,
): { readonly x: number; readonly y: number } {
  const w = viewport.width > 0 ? viewport.width : 1;
  const h = viewport.height > 0 ? viewport.height : 1;
  return {
    x: ((clientX - viewport.x) / w) * stageWidth,
    y: ((clientY - viewport.y) / h) * stageHeight,
  };
}

/** Returns true when launch/onShow options match a Douyin homepage sidebar card return. */
export function isSidebarLaunchOptions(opts: LaunchOptionsLike | null | undefined): boolean {
  if (!opts) return false;
  return (
    (opts.launch_from === 'homepage' && opts.location === 'sidebar_card') ||
    opts.scene === SIDEBAR_SCENE_ID
  );
}

/** Normalizes a raw score into Douyin IM leaderboard's valid positive int32 range. */
export function normalizeRankScore(rawScore: number): number {
  if (!Number.isFinite(rawScore)) return 0;
  return Math.max(0, Math.min(MAX_IM_RANK_SCORE, Math.floor(rawScore)));
}

export interface RankQueueState {
  enqueue(zoneId: string, rawScore: number, runToken: string): { readonly accepted: boolean; readonly score: number };
  peek(zoneId: string): RankScoreEntry | undefined;
  isAlreadySubmitted(zoneId: string, entry: RankScoreEntry): boolean;
  /** Records a successful submission. Returns true if no higher pending score remains for zoneId. */
  markSubmitted(zoneId: string, entry: RankScoreEntry): boolean;
  clearPending(zoneId: string): void;
  reset(): void;
}

/**
 * Pure per-zone leaderboard deduplication & high-watermark pending queue.
 * Prevents duplicate submissions for the same (zoneId, runToken) and coalesces
 * rapid score updates while an async upload is in flight.
 */
export function createRankQueueState(): RankQueueState {
  const pending = new Map<string, RankScoreEntry>();
  const submitted = new Map<string, number>();

  const dedupeKey = (zoneId: string, runToken: string): string => `${zoneId}:${runToken}`;

  return {
    enqueue(zoneId, rawScore, runToken) {
      const score = normalizeRankScore(rawScore);
      if (score <= 0) {
        return { accepted: false, score: 0 };
      }
      const key = dedupeKey(zoneId, runToken);
      if ((submitted.get(key) ?? -1) >= score) {
        return { accepted: false, score };
      }
      const existing = pending.get(zoneId);
      if (!existing || score > existing.score) {
        pending.set(zoneId, { score, runToken });
      }
      return { accepted: true, score };
    },

    peek(zoneId) {
      return pending.get(zoneId);
    },

    isAlreadySubmitted(zoneId, entry) {
      const key = dedupeKey(zoneId, entry.runToken);
      return (submitted.get(key) ?? -1) >= entry.score;
    },

    markSubmitted(zoneId, entry) {
      const key = dedupeKey(zoneId, entry.runToken);
      const prev = submitted.get(key) ?? -1;
      if (entry.score > prev) {
        submitted.set(key, entry.score);
      }
      const cur = pending.get(zoneId);
      if (!cur || cur.score <= entry.score) {
        pending.delete(zoneId);
        return true;
      }
      return false;
    },

    clearPending(zoneId) {
      pending.delete(zoneId);
    },

    reset() {
      pending.clear();
      submitted.clear();
    },
  };
}

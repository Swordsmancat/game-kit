/**
 * Pure, idempotent cross-slot settlement ledger primitive.
 *
 * Coordinates committing a pending in-run reward into a cross-run meta profile slot
 * without ever double-granting rewards across crashes, partial writes, or corrupt-slot refusals.
 */

export type SettlementReconcileStatus =
  | 'none'
  | 'committed'
  | 'already_applied'
  | 'meta_write_failed'
  | 'run_confirm_failed';

export interface SettlementReconcileResult {
  readonly status: SettlementReconcileStatus;
  readonly settlementId: string | null;
  readonly metaCommitted: boolean;
  readonly runConfirmed: boolean;
}

export interface ReconcileCrossSlotSettlementOptions<
  TSettlement extends { readonly settlementId: string },
> {
  /** Pending settlement record from the in-run save slot, or `null` if none is pending. */
  readonly pending: TSettlement | null;
  /** Returns `true` if `settlementId` has already been durably recorded in the meta profile. */
  readonly isApplied: (settlementId: string) => boolean;
  /**
   * Commits the settlement reward and records `settlementId` in the meta profile slot.
   * Must return `false` if persistence failed (e.g. corrupt slot protection or I/O failure).
   */
  readonly applyToMeta: (settlement: TSettlement) => boolean;
  /**
   * Clears the pending settlement marker from the in-run state and persists the run slot.
   * Returns `false` if the run slot could not be persisted (safe to retry on next boot).
   */
  readonly confirmInRun: (settlementId: string) => boolean;
  /** Optional hook invoked once meta persistence is confirmed (e.g. achievement sync). */
  readonly onCommitted?: (settlement: TSettlement) => void;
}

/**
 * Reconciles a pending in-run settlement against a cross-run meta profile slot:
 * 1. If `pending` is `null`, returns `none`.
 * 2. If `settlementId` is already recorded in meta, skips `applyToMeta` and retries `confirmInRun`.
 * 3. Otherwise runs `applyToMeta`; if it fails (`false`), leaves the run pending for retry.
 * 4. Once meta is committed, invokes `onCommitted` and clears the pending marker via `confirmInRun`.
 */
export function reconcileCrossSlotSettlement<
  TSettlement extends { readonly settlementId: string },
>(options: ReconcileCrossSlotSettlementOptions<TSettlement>): SettlementReconcileResult {
  const { pending } = options;
  if (!pending) {
    return {
      status: 'none',
      settlementId: null,
      metaCommitted: false,
      runConfirmed: false,
    };
  }

  const { settlementId } = pending;
  const alreadyApplied = options.isApplied(settlementId);
  if (!alreadyApplied) {
    const metaOk = options.applyToMeta(pending);
    if (!metaOk) {
      return {
        status: 'meta_write_failed',
        settlementId,
        metaCommitted: false,
        runConfirmed: false,
      };
    }
  }

  options.onCommitted?.(pending);
  const runOk = options.confirmInRun(settlementId);
  if (!runOk) {
    return {
      status: 'run_confirm_failed',
      settlementId,
      metaCommitted: true,
      runConfirmed: false,
    };
  }

  return {
    status: alreadyApplied ? 'already_applied' : 'committed',
    settlementId,
    metaCommitted: true,
    runConfirmed: true,
  };
}

/**
 * Pure helper to append a `settlementId` into a bounded deduplicated history list
 * so meta profiles never grow unboundedly across long-lived saves.
 */
export function recordAppliedSettlementId(
  appliedIds: readonly string[],
  settlementId: string,
  maxHistory = 64,
): readonly string[] {
  const cap = Math.max(1, Math.floor(maxHistory));
  if (appliedIds.includes(settlementId)) {
    return appliedIds.length <= cap ? appliedIds : appliedIds.slice(appliedIds.length - cap);
  }
  const next = [...appliedIds, settlementId];
  return next.length <= cap ? next : next.slice(next.length - cap);
}

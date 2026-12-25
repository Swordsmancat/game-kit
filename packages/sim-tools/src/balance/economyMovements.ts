/** One leg crossing the selected resource boundary. Transfers, conversions and resets can move either way. */
export interface EconomyMovement {
  readonly kind: 'source' | 'sink' | 'transfer' | 'conversion' | 'reset';
  /** Positive into the balance, negative out. Report both legs separately even when they cancel. */
  readonly amount: number;
  readonly channel: string;
  readonly turn: number;
}

export interface EconomyMovementIssue {
  readonly policyId: string;
  readonly seed: number;
  /** One-based action index. */
  readonly step: number;
  readonly reason: 'missing-balance' | 'missing-movements' | 'invalid-movement' | 'balance-mismatch' | 'overflow';
  readonly opening: number | null;
  readonly closing: number | null;
  readonly eventNet: number | null;
}

interface Totals {
  inflow: number;
  outflow: number;
  net: number;
}

type Breakdown<K extends string | number> = Readonly<Partial<Record<K, Readonly<Totals>>>>;

/** All amounts are totals over the same completed runs as the balance observations. */
export interface EconomyGrossFlow extends Readonly<Totals> {
  readonly opening: number;
  readonly closing: number;
  readonly byKind: Breakdown<EconomyMovement['kind']>;
  readonly byChannel: Breakdown<string>;
  readonly byTurn: Breakdown<number>;
  readonly byStep: Breakdown<number>;
}

function totals(): Totals {
  return { inflow: 0, outflow: 0, net: 0 };
}

function add(group: Totals, amount: number): void {
  if (amount > 0) group.inflow += amount;
  else group.outflow -= amount;
  group.net += amount;
}

function valid(movement: EconomyMovement): boolean {
  if (!movement || !Number.isFinite(movement.amount) || movement.amount === 0 ||
      !Number.isSafeInteger(movement.turn) || movement.turn < 0 ||
      typeof movement.channel !== 'string' || !movement.channel.trim()) return false;
  switch (movement.kind) {
    case 'source': return movement.amount > 0;
    case 'sink': return movement.amount < 0;
    case 'transfer': case 'conversion': case 'reset': return true;
    default: return false;
  }
}

export class MovementLedger {
  readonly issues: EconomyMovementIssue[] = [];
  readonly gross = {
    ...totals(), opening: 0, closing: 0,
    byKind: Object.create(null) as Record<string, Totals>,
    byChannel: Object.create(null) as Record<string, Totals>,
    byTurn: Object.create(null) as Record<number, Totals>,
    byStep: Object.create(null) as Record<number, Totals>,
  };

  addMovement(step: number, { amount, channel, turn, kind }: EconomyMovement): void {
    const { gross } = this;
    add(gross, amount);
    add(gross.byStep[step]!, amount);
    add(gross.byKind[kind] ??= totals(), amount);
    add(gross.byChannel[channel] ??= totals(), amount);
    add(gross.byTurn[turn] ??= totals(), amount);
  }
}

/** Reconcile each action independently so errors on adjacent actions or seeds cannot cancel. */
export function recordMovements(
  ledgers: readonly MovementLedger[], policyId: string, seed: number, values: readonly number[],
  steps: readonly (readonly EconomyMovement[] | null)[],
): void {
  for (const { gross } of ledgers) {
    gross.opening += values[0]!;
    gross.closing += values[values.length - 1]!;
  }
  for (let step = 1; step < values.length; step++) {
    const opening = values[step - 1]!;
    const closing = values[step]!;
    const movements = steps[step - 1];
    let reason: EconomyMovementIssue['reason'] | undefined;
    let eventNet = 0;
    if (movements == null) reason = 'missing-movements';
    else if (!Array.isArray(movements)) reason = 'invalid-movement';
    else {
      for (const { gross } of ledgers) gross.byStep[step] ??= totals();
      for (const movement of movements) {
        if (!valid(movement)) {
          reason = 'invalid-movement';
          break;
        }
        eventNet += movement.amount;
        for (const ledger of ledgers) ledger.addMovement(step, movement);
      }
      // Preserve exact integer accounting and tolerate roundoff for fractional balances.
      if (!reason && closing - opening !== eventNet) {
        const error = Math.abs(closing - opening - eventNet);
        const scale = Math.max(Math.abs(opening), Math.abs(closing), Math.abs(eventNet));
        if (!Number.isFinite(eventNet)) reason = 'overflow';
        else if ((Number.isInteger(opening) && Number.isInteger(closing) && Number.isInteger(eventNet)) ||
            error > 8 * Number.EPSILON * scale) reason = 'balance-mismatch';
      }
    }
    if (reason) {
      const issue = { policyId, seed, step, reason, opening, closing, eventNet: reason === 'balance-mismatch' ? eventNet : null };
      for (const ledger of ledgers) ledger.issues.push(issue);
      return;
    }
    for (const { gross, issues } of ledgers) {
      if (!issues.length && (!Number.isFinite(gross.inflow) || !Number.isFinite(gross.outflow) ||
          !Number.isFinite(gross.opening) || !Number.isFinite(gross.closing))) {
        issues.push({ policyId, seed, step, reason: 'overflow', opening, closing, eventNet: null });
      }
    }
  }
}

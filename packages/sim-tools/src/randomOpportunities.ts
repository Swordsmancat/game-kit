/** A draw's ordinal is local to its stream, not to the whole game. Pool includes candidate order/weights. */
export interface RandomOpportunity {
  readonly stream: string;
  readonly seed: number;
  readonly ordinal: number;
  readonly purpose: string;
  readonly opportunity: string;
  readonly pool: string;
  readonly result: string | number;
}

/** Retain unmatched draws on both sides. A matching result alone is never a pairing key. */
export function compareRandomOpportunities(before: readonly RandomOpportunity[], after: readonly RandomOpportunity[]) {
  function index(draws: readonly RandomOpportunity[]) {
    const byOpportunity = new Map<string, RandomOpportunity>();
    const positions = new Set<string>();
    for (const draw of draws) {
      const key = JSON.stringify([draw.stream, draw.purpose, draw.opportunity]);
      const position = JSON.stringify([draw.stream, draw.ordinal]);
      if (!draw.stream || !draw.purpose || !draw.opportunity || !draw.pool || !Number.isSafeInteger(draw.seed) ||
          !Number.isSafeInteger(draw.ordinal) || draw.ordinal < 0 || byOpportunity.has(key) || positions.has(position)) {
        throw new Error(`Invalid or ambiguous random opportunity: ${key}`);
      }
      byOpportunity.set(key, draw);
      positions.add(position);
    }
    return byOpportunity;
  }
  const previous = index(before), current = index(after);
  const pairs = [...new Set([...previous.keys(), ...current.keys()])].map(key => {
    const left = previous.get(key), right = current.get(key);
    const status = !left ? 'added' : !right ? 'removed' : left.seed !== right.seed ? 'different-seed' :
      left.ordinal !== right.ordinal ? 'shifted' : left.pool !== right.pool ? 'different-pool' :
      left.result !== right.result ? 'different-result' : 'aligned';
    return { before: left, after: right, status };
  });
  // Independent streams have no implied global ordering.
  const first = new Map<string, number>();
  for (const pair of pairs) {
    if (pair.status === 'aligned') continue;
    const stream = (pair.before ?? pair.after)!.stream;
    first.set(stream, Math.min(first.get(stream) ?? Infinity, pair.before?.ordinal ?? Infinity, pair.after?.ordinal ?? Infinity));
  }
  return { pairs, firstDivergence: Object.fromEntries(first) };
}

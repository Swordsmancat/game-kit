import type { Ghost, GhostProvider, GhostQuery } from '../types';

/**
 * Publishes snapshots to one provider while drawing opponents from another
 * (e.g. seeding a PvP pool during a PvE/bot-only mode).
 */
export class SplitGhostProvider<TSnapshot> implements GhostProvider<TSnapshot> {
  private readonly publishTo: GhostProvider<TSnapshot>;
  private readonly opponentsFrom: GhostProvider<TSnapshot>;

  constructor(publishTo: GhostProvider<TSnapshot>, opponentsFrom: GhostProvider<TSnapshot>) {
    this.publishTo = publishTo;
    this.opponentsFrom = opponentsFrom;
  }

  submit(snapshot: TSnapshot, signal?: AbortSignal): Promise<void> {
    return this.publishTo.submit(snapshot, signal);
  }

  fetchOpponent(query: GhostQuery, signal?: AbortSignal): Promise<Ghost<TSnapshot> | null> {
    return this.opponentsFrom.fetchOpponent(query, signal);
  }
}

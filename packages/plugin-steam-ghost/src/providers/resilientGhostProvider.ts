import { withTimeout } from '@game-kit/core';
import type { Ghost, GhostProvider, GhostQuery } from '../types';

export interface ResilientGhostOptions {
  /** Give up on the primary provider after this duration (ms). Default: `5000`. */
  readonly timeoutMs?: number;
  readonly onError?: (stage: 'submit' | 'fetch', error: unknown) => void;
}

/**
 * Keeps runs playable when the online pool is slow, failing, or empty:
 * upload errors are reported and swallowed, and missing/failed fetches fall back cleanly.
 */
export class ResilientGhostProvider<TSnapshot> implements GhostProvider<TSnapshot> {
  private readonly primary: GhostProvider<TSnapshot>;
  private readonly fallback: GhostProvider<TSnapshot>;
  private readonly timeoutMs: number;
  private readonly onError: (stage: 'submit' | 'fetch', error: unknown) => void;

  constructor(
    primary: GhostProvider<TSnapshot>,
    fallback: GhostProvider<TSnapshot>,
    options: ResilientGhostOptions = {},
  ) {
    this.primary = primary;
    this.fallback = fallback;
    this.timeoutMs = options.timeoutMs ?? 5000;
    this.onError = options.onError ?? (() => {});
  }

  async submit(snapshot: TSnapshot): Promise<void> {
    try {
      await withTimeout((signal) => this.primary.submit(snapshot, signal), this.timeoutMs, 'ghost upload');
    } catch (error) {
      this.onError('submit', error);
    }
  }

  async fetchOpponent(query: GhostQuery): Promise<Ghost<TSnapshot> | null> {
    try {
      const ghost = await withTimeout(
        (signal) => this.primary.fetchOpponent(query, signal),
        this.timeoutMs,
        'ghost download',
      );
      if (ghost) return ghost;
    } catch (error) {
      this.onError('fetch', error);
    }
    return this.fallback.fetchOpponent(query);
  }
}

/**
 * Calibration game registry. `breach` was built after detector thresholds were fixed on the
 * other games and is the held-out check against overfitting them.
 * ZERO DOM / ZERO Node I/O.
 */
import type { GameAdapter } from '@game-kit/plugin-dev-console/pure';

import { createCalibrationAdapter as createBalatro } from './games/balatro/adapter';
import { createCalibrationAdapter as createBreach } from './games/breach/adapter';
import { createCalibrationAdapter as createMerge } from './games/merge/adapter';
import { createCalibrationAdapter as createSpire } from './games/spire/adapter';

export type CalibrationRole = 'calibration' | 'holdout';

export const CALIBRATION_ROLES: Readonly<Record<string, CalibrationRole>> = {
  'cal-balatro': 'calibration',
  'cal-spire': 'calibration',
  'cal-merge': 'calibration',
  'cal-breach': 'holdout',
};

/** Erases game-specific state types at the registry boundary, as SessionManager.registerAdapter does. */
function erase<S, A extends { readonly kind: string }, E, C>(adapter: GameAdapter<S, A, E, C>): GameAdapter {
  return adapter as unknown as GameAdapter;
}

export function createCalibrationAdapters(): readonly GameAdapter[] {
  return [erase(createBalatro()), erase(createSpire()), erase(createMerge()), erase(createBreach())];
}

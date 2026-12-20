/**
 * Dev-console adapter for the merge calibration mini (合成大西瓜 core: drop, fuse, cascade,
 * overflow). ZERO DOM / ZERO Node I/O.
 */
import type { GameAdapter } from '@game-kit/plugin-dev-console/pure';
import { readVariant, VARIANT_PARAMETER } from '../../variants';
import { jarHeight } from './board';
import { createMergePolicies } from './bots';
import { COLUMNS, FRUITS } from './content';
import { applyDrop, createInitialState, listDropActions, previewDrop, progressOf, resampleHidden, rulesOf } from './rules';
import type { MergeAction, MergeEvent, MergeState } from './types';
import { findMergeIssue, validateMergeState } from './validate';

export interface MergeCheckpoint {
  readonly phase: MergeState['phase'];
  readonly dropsUsed: number;
  readonly score: number;
  readonly maxTier: number;
  readonly height: number;
  readonly totalMerges: number;
}

export function createCalibrationAdapter(): GameAdapter<MergeState, MergeAction, MergeEvent, MergeCheckpoint> {
  return {
    id: 'cal-merge',
    title: 'Merge calibration mini (合成大西瓜)',
    gameVersion: '0.1.0',
    contentVersion: '0.1.0',
    modes: ['headless', 'replay'],
    defaultScenario: 'standard',
    scenarios: [
      {
        id: 'standard',
        description: '6-column jar: drop the fruit in hand (next previewed); equal neighbours fuse and cascade; overflow loses.',
        origin: 'gameplay',
        defaultSeed: 1,
        createInitialState: (seed, params) => createInitialState(seed, readVariant(params)),
      },
    ],
    actions: [
      {
        kind: 'drop',
        description: `Drop the fruit in hand into column 0..${COLUMNS - 1}`,
        example: { kind: 'drop', decision: 2 },
      },
    ],
    parameters: { version: '0.1.0', parameters: [VARIANT_PARAMETER] },
    policies: createMergePolicies(),
    metrics: [
      { id: 'score', description: 'Fusion points (+ win bonus)', unit: 'pts', higherIsBetter: true, requireCompleted: false, extract: (s) => s.score },
      { id: 'won', description: '1 if the target fruit was made', unit: 'ratio', higherIsBetter: true, requireCompleted: false, extract: (s) => (s.phase === 'won' ? 1 : 0) },
      { id: 'maxTier', description: 'Largest fruit tier reached', unit: 'tier', higherIsBetter: true, requireCompleted: false, extract: (s) => s.maxTier },
      { id: 'maxChain', description: 'Longest fusion cascade from one drop', unit: 'merges', higherIsBetter: true, requireCompleted: false, extract: (s) => s.maxChain },
      { id: 'drops', description: 'Drops used', unit: 'drops', requireCompleted: false, extract: (s) => s.dropsUsed },
    ],
    applyAction: (state, action) => applyDrop(state, action),
    summarizeState: (s) => ({
      variant: s.variant,
      phase: s.phase,
      endReason: s.endReason,
      dropsUsed: s.dropsUsed,
      score: s.score,
      current: s.current,
      next: s.next,
      maxTier: s.maxTier,
      jar: s.jar,
    }),
    extractCheckpoint: (s) => ({
      phase: s.phase,
      dropsUsed: s.dropsUsed,
      score: s.score,
      maxTier: s.maxTier,
      height: jarHeight(s.jar),
      totalMerges: s.totalMerges,
    }),
    isTerminal: (s) => s.phase !== 'play',
    isWin: (s) => s.phase === 'won',
    actionBoundary: () => 'nextAction',
    validateState: validateMergeState,
    resampleHidden,
    detectAnomaly: (s) => findMergeIssue(s),
    listAvailableActions: (s) => ({
      availableActions: listDropActions(s).map(({ kind, decision }) => ({ kind, action: { kind, decision }, label: `drop column ${decision}` })),
      blockedActions: [],
    }),
    previewAction: (s, action) => {
      if (s.phase !== 'play') return { legal: false, reason: `run is ${s.phase}`, deltas: [] };
      const placed = previewDrop(s, action.decision);
      return {
        legal: true,
        deltas: [
          { targetId: 'run', field: 'score', before: s.score, after: s.score + placed.points, tag: placed.merges >= 2 ? 'synergy' : 'positive' },
          { targetId: 'jar', field: 'height', before: jarHeight(s.jar), after: jarHeight(placed.jar), lethal: placed.overflow, tag: placed.overflow ? 'risk' : 'negative' },
        ],
        warnings: rulesOf(s).fatePerMille > 0 ? ['a sky melon or a quake may end the run after any drop'] : undefined,
      };
    },
    extractPacing: (s) => {
      const rules = rulesOf(s);
      const heightPressure = rules.flat ? 0 : jarHeight(s.jar) / rules.rows;
      const behind = s.dropsUsed / rules.dropBudget - progressOf(s);
      return {
        pressure: Math.max(0, Math.min(1, Math.max(heightPressure, behind))),
        output: s.last?.gain ?? 0,
        synergyTriggered: (s.last?.merges ?? 0) >= 2,
        burstValue: s.last?.gain ?? 0,
        droughtMiss: s.last !== null && s.last.gain === 0,
      };
    },
    extractBuildTags: (s) => {
      const tags = FRUITS.filter((_, i) => (s.createdMask & (1 << i)) !== 0).map((fruit) => `fruit:${fruit}`);
      if (s.maxChain >= 2) tags.push(`chain:${Math.min(s.maxChain, 5)}`);
      return tags;
    },
  };
}

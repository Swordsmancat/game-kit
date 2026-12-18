/**
 * Dev-only GameAdapter for `p1-3d-explorer`.
 * Exposes 3D zone exploration rules to the unified Game Debug API and Balance Lab.
 */
import type { GameAdapter } from '@game-kit/plugin-dev-console/pure';
import type { ParameterSchema } from '@game-kit/plugin-tuning/pure';
import {
  createInitialExplorerState,
  EXPLORER_CONTENT_VERSION,
  EXPLORER_GAME_VERSION,
  stepExplorer,
  validateExplorerState,
  type ExplorerDomainEvent,
  type ExplorerInput,
  type ExplorerState,
} from '../core/explorerState';

export interface ExplorerCheckpoint {
  readonly tick: number;
  readonly zone: string;
  readonly x: number;
  readonly z: number;
  readonly cameraYaw: number;
  readonly bag: readonly string[];
  readonly shrineActivated: boolean;
  readonly objectiveCompleted: boolean;
  readonly triggerCount: number;
}

export const EXPLORER_PARAMETER_SCHEMA: ParameterSchema = {
  version: EXPLORER_CONTENT_VERSION,
  parameters: [
    {
      id: 'render.quality',
      description: 'Visual quality tier (never affects deterministic simulation)',
      type: 'enum',
      enumValues: ['low', 'high'],
      defaultValue: 'high',
      defaultSource: 'experiments/p1-3d-explorer/src/main.ts',
      group: 'render',
      tags: ['visual'],
      boundary: 'immediate',
    },
  ],
};

export function createExplorerDevAdapter(): GameAdapter<
  ExplorerState,
  ExplorerInput,
  ExplorerDomainEvent,
  ExplorerCheckpoint
> {
  return {
    id: 'p1-3d-explorer',
    title: 'P1 3D Zone Explorer',
    gameVersion: EXPLORER_GAME_VERSION,
    contentVersion: EXPLORER_CONTENT_VERSION,
    modes: ['headless', 'replay'],
    defaultScenario: 'explorer-courtyard',
    scenarios: [
      {
        id: 'explorer-courtyard',
        description: 'Official 3D courtyard starting point (0,0) with empty bag',
        origin: 'gameplay',
        defaultSeed: 303,
        createInitialState: (seed) => createInitialExplorerState(seed),
      },
    ],
    actions: [
      {
        kind: 'step',
        description: 'Advance fixed-step movement (moveX, moveZ, yawDelta, stepSec)',
        example: { kind: 'step', moveX: 1, moveZ: 0, yawDelta: 0, stepSec: 0.02 },
        validate: (a) =>
          Number.isFinite(a.moveX) && Number.isFinite(a.moveZ) && Number.isFinite(a.yawDelta) && Number.isFinite(a.stepSec)
            ? null
            : 'step requires finite numeric moveX, moveZ, yawDelta, stepSec',
      },
      {
        kind: 'interact',
        description: 'Attempt item pickup, shrine activation, or altar completion at current position',
        example: { kind: 'interact' },
      },
      {
        kind: 'set_zone',
        description: 'Synthetic debug zone switch (courtyard | sanctum | observatory)',
        example: { kind: 'set_zone', zone: 'sanctum' },
        validate: (a) =>
          a.zone === 'courtyard' || a.zone === 'sanctum' || a.zone === 'observatory'
            ? null
            : 'zone must be courtyard | sanctum | observatory',
      },
    ],
    parameters: EXPLORER_PARAMETER_SCHEMA,
    policies: [
      {
        id: 'full-loop',
        description: 'Walk to sun-shard, pick up, cross to sanctum shrine, return to courtyard altar',
        decideAction: (state) => {
          if (state.objectiveCompleted) return null;
          if (!state.bag.includes('sun-shard')) {
            if (Math.abs(state.x - 3.0) <= 0.4) return { kind: 'interact' };
            return { kind: 'step', moveX: state.x < 3.0 ? 1 : -1, moveZ: 0, yawDelta: 0, stepSec: 0.05 };
          }
          if (!state.shrineActivated) {
            return { kind: 'step', moveX: 1, moveZ: 0, yawDelta: 0, stepSec: 0.05 };
          }
          return { kind: 'step', moveX: -1, moveZ: 0, yawDelta: 0, stepSec: 0.05 };
        },
      },
    ],
    metrics: [
      {
        id: 'objectiveCompleted',
        description: '1 if full courtyard -> sanctum -> altar loop completed',
        higherIsBetter: true,
        extract: (s) => (s.objectiveCompleted ? 1 : 0),
      },
      {
        id: 'triggerCount',
        description: 'Total unique objective triggers fired (expected 2)',
        extract: (s) => s.triggerCount,
      },
    ],
    validateState: validateExplorerState,
    isSyntheticAction: (action) => action.kind === 'set_zone',
    applyAction: (state, action) => stepExplorer(state, action),
    summarizeState: (state) => ({
      tick: state.tick,
      zone: state.zone,
      x: Number(state.x.toFixed(2)),
      z: Number(state.z.toFixed(2)),
      cameraYaw: state.cameraYaw,
      bag: state.bag,
      shrineActivated: state.shrineActivated,
      objectiveCompleted: state.objectiveCompleted,
      triggerCount: state.triggerCount,
    }),
    extractCheckpoint: (state) => ({
      tick: state.tick,
      zone: state.zone,
      x: Number(state.x.toFixed(4)),
      z: Number(state.z.toFixed(4)),
      cameraYaw: state.cameraYaw,
      bag: state.bag,
      shrineActivated: state.shrineActivated,
      objectiveCompleted: state.objectiveCompleted,
      triggerCount: state.triggerCount,
    }),
    isTerminal: (state) => state.objectiveCompleted,
    listAvailableActions: (state) => {
      const action = { kind: 'interact' } as const;
      const canInteract = stepExplorer(state, action).events.length > 0;
      return {
        availableActions: [
          { kind: 'step', action: { kind: 'step', moveX: 1, moveZ: 0, yawDelta: 0, stepSec: 0.05 }, label: 'Move +X' },
          { kind: 'step', action: { kind: 'step', moveX: -1, moveZ: 0, yawDelta: 0, stepSec: 0.05 }, label: 'Move -X' },
          ...(canInteract ? [{ kind: 'interact', action, label: 'Interact at current position' }] : []),
        ],
        blockedActions: canInteract
          ? []
          : [{ kind: 'interact', action, reason: state.objectiveCompleted ? 'OBJECTIVE_ALREADY_COMPLETED' : 'NO_INTERACTION_IN_RANGE' }],
      };
    },
    detectAnomaly: (state) =>
      state.bag.length !== new Set(state.bag).size ? `duplicate_bag_item:${state.bag.join(',')}` : null,
    diagnostics: [
      {
        id: 'idempotent-pickup-invariant',
        description: 'Repeated interact on sun-shard never duplicates bag entry',
        run: () => {
          let s = createInitialExplorerState(303);
          for (let i = 0; i < 25; i += 1) {
            s = stepExplorer(s, { kind: 'step', moveX: 1, moveZ: 0, yawDelta: 0, stepSec: 0.02 }).state;
          }
          s = stepExplorer(s, { kind: 'interact' }).state;
          s = stepExplorer(s, { kind: 'interact' }).state;
          const ok = s.bag.length === 1 && s.bag[0] === 'sun-shard';
          return {
            id: 'idempotent-pickup-invariant',
            status: ok ? 'pass' : 'fail',
            summary: ok ? 'sun-shard picked up exactly once across repeated interacts' : `Unexpected bag: ${s.bag.join(',')}`,
          };
        },
      },
    ],
  };
}

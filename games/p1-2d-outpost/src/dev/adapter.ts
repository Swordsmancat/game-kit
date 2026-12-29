/**
 * Dev-only GameAdapter for `p1-2d-outpost`.
 * Registers scenarios, validated actions, tuning parameters, Balance Lab policies,
 * metrics, and content/asset diagnostics without polluting `src/core/`.
 */
import type {
  AvailableActionEntry,
  AvailableActionsReport,
  BlockedActionEntry,
  GameAdapter,
} from '@game-kit/plugin-dev-console/pure';
import type { ParameterSchema, ParameterValue } from '@game-kit/plugin-tuning/pure';
import { createHumanizedPolicy, validateAssetManifest, validateContentPack, type EconomyMovement } from '@game-kit/sim-tools';
import {
  buildOutpostContentPack,
  CORE_SHOP_ITEMS,
  EXISTING_OUTPOST_ASSETS,
  OUTPOST_ASSET_MANIFEST,
  OUTPOST_EVENTS,
  OUTPOST_ITEMS,
  SHOP_ROWS,
} from '../core/contentCatalog';
import {
  applyOutpostAction,
  BASE_GOLD,
  MERCHANT_BONUS,
  canPurchaseOffer,
  createInitialOutpostState,
  resampleOutpostHidden,
  validateOutpostState,
  type OpeningDoctrine,
  type OutpostAction,
  type OutpostDomainEvent,
  type OutpostRuleOverrides,
  type OutpostState,
} from '../core/outpostState';
import { CONTENT_VERSION, GAME_VERSION } from '../gameConfig';
import { shopContent } from './shopContent';

const [compassItem, flaskItem] = CORE_SHOP_ITEMS;

export interface OutpostCheckpoint {
  readonly phase: string;
  readonly turn: number;
  readonly gold: number;
  readonly hull: number;
  readonly score: number;
  readonly bag: readonly string[];
}

export const OUTPOST_PARAMETER_SCHEMA: ParameterSchema = {
  version: CONTENT_VERSION,
  parameters: [
    {
      id: 'shop.relic-compass.cost',
      description: 'Gold cost of Relic Compass in the outpost shop',
      type: 'int',
      unit: 'gold',
      min: 1,
      max: 50,
      step: 1,
      defaultValue: compassItem.cost,
      defaultSource: `${shopContent.source}#items/relic-compass`,
      group: 'shop',
      tags: ['economy', 'compass'],
      boundary: 'nextRun',
    },
    {
      id: 'shop.ember-flask.cost',
      description: 'Gold cost of Ember Flask in the outpost shop',
      type: 'int',
      unit: 'gold',
      min: 1,
      max: 60,
      step: 1,
      defaultValue: flaskItem.cost,
      defaultSource: `${shopContent.source}#items/ember-flask`,
      group: 'shop',
      tags: ['economy', 'flask'],
      boundary: 'nextRun',
    },
    {
      id: 'opening.baseGold',
      description: 'Starting gold before doctrine bonus',
      type: 'int',
      unit: 'gold',
      min: 5,
      max: 50,
      step: 1,
      defaultValue: BASE_GOLD,
      defaultSource: 'games/p1-2d-outpost/src/core/outpostState.ts#BASE_GOLD',
      group: 'opening',
      tags: ['economy'],
      boundary: 'nextRun',
    },
    {
      id: 'opening.merchant.bonusGold',
      description: 'Bonus gold granted when choosing Merchant doctrine',
      type: 'int',
      unit: 'gold',
      min: 0,
      max: 50,
      step: 1,
      defaultValue: MERCHANT_BONUS,
      defaultSource: 'games/p1-2d-outpost/src/core/outpostState.ts#MERCHANT_BONUS',
      group: 'opening',
      tags: ['economy', 'doctrine'],
      boundary: 'nextAction',
    },
    {
      id: 'turn.scout.hullCost',
      description: 'Hull wear taken when choosing the high-score scout turn decision',
      type: 'int',
      unit: 'hull',
      min: 0,
      max: 6,
      step: 1,
      defaultValue: 2,
      defaultSource: 'games/p1-2d-outpost/src/core/outpostState.ts#decide',
      group: 'survival',
      tags: ['tension', 'hull'],
      boundary: 'nextAction',
    },
    {
      id: 'event.convoy.hullDamage',
      description: 'Hull damage taken when accepting the turn-2 convoy escort event',
      type: 'int',
      unit: 'hull',
      min: 0,
      max: 8,
      step: 1,
      defaultValue: -OUTPOST_EVENTS[0]!.hullDelta,
      defaultSource: 'games/p1-2d-outpost/src/core/contentCatalog.ts#convoy-t2',
      group: 'survival',
      tags: ['tension', 'hull', 'event'],
      boundary: 'nextAction',
    },
  ],
  constraints: [
    {
      id: 'compass-not-more-expensive-than-flask',
      description: 'Relic Compass must remain <= Ember Flask cost to preserve prerequisite progression',
      validate: (values) => {
        const compass = Number(values['shop.relic-compass.cost'] ?? compassItem.cost);
        const flask = Number(values['shop.ember-flask.cost'] ?? flaskItem.cost);
        return compass <= flask ? null : `shop.relic-compass.cost (${compass}) > shop.ember-flask.cost (${flask})`;
      },
    },
  ],
};

const ruleOverridesCache = new WeakMap<Readonly<Record<string, ParameterValue>>, OutpostRuleOverrides>();

function toRuleOverrides(params: Readonly<Record<string, ParameterValue>>): OutpostRuleOverrides {
  const cached = ruleOverridesCache.get(params);
  if (cached) return cached;
  const resolved: OutpostRuleOverrides = {
    shopCostOverrides: {
      'relic-compass': Number(params['shop.relic-compass.cost'] ?? compassItem.cost),
      'ember-flask': Number(params['shop.ember-flask.cost'] ?? flaskItem.cost),
    },
    baseGold: Number(params['opening.baseGold'] ?? BASE_GOLD),
    merchantBonusGold: Number(params['opening.merchant.bonusGold'] ?? MERCHANT_BONUS),
    scoutHullCost: Number(params['turn.scout.hullCost'] ?? 2),
    convoyHullDamage: Number(params['event.convoy.hullDamage'] ?? -OUTPOST_EVENTS[0]!.hullDelta),
  };
  ruleOverridesCache.set(params, resolved);
  return resolved;
}

function listOutpostAvailableActions(state: OutpostState): AvailableActionsReport {
  const availableActions: AvailableActionEntry[] = [];
  const blockedActions: BlockedActionEntry[] = [];

  if (state.phase === 'opening') {
    for (const doctrine of ['merchant', 'engineer', 'alchemist'] as const) {
      availableActions.push({
        kind: 'choose_opening',
        action: { kind: 'choose_opening', doctrine },
        label: `Choose ${doctrine} opening`,
      });
    }
    blockedActions.push({
      kind: 'buy_item',
      action: { kind: 'buy_item', itemId: 'relic-compass' },
      reason: 'WRONG_PHASE',
      details: { phase: state.phase },
    });
    return { availableActions, blockedActions };
  }

  if (state.phase === 'settled') {
    availableActions.push({
      kind: 'restart',
      action: { kind: 'restart', seed: state.seed },
      label: 'Start a fresh run',
    });
    if (state.pendingSettlement) {
      availableActions.push({
        kind: 'confirm_settlement',
        action: { kind: 'confirm_settlement', settlementId: state.pendingSettlement.settlementId },
        label: 'Confirm pending settlement',
      });
    }
    return { availableActions, blockedActions };
  }

  if (state.activeEvent) {
    availableActions.push(
      { kind: 'resolve_event', action: { kind: 'resolve_event', accept: true }, label: `Accept ${state.activeEvent.id}` },
      { kind: 'resolve_event', action: { kind: 'resolve_event', accept: false }, label: `Decline ${state.activeEvent.id}` },
    );
    blockedActions.push({
      kind: 'decide',
      action: { kind: 'decide', decision: 'harvest' },
      reason: 'EVENT_PENDING',
      details: { activeEvent: state.activeEvent.id },
    });
    return { availableActions, blockedActions };
  }

  for (const offer of state.shop) {
    const act = { kind: 'buy_item', itemId: offer.id };
    if (canPurchaseOffer(state, offer)) {
      availableActions.push({
        kind: 'buy_item',
        action: act,
        label: `Buy ${offer.id}`,
        details: { cost: offer.cost },
      });
    } else if (offer.sold) {
      blockedActions.push({ kind: 'buy_item', action: act, reason: 'ALREADY_SOLD' });
    } else if (offer.requires.some((req) => !state.bag.includes(req))) {
      blockedActions.push({
        kind: 'buy_item',
        action: act,
        reason: 'MISSING_REQUIREMENT',
        details: { requires: offer.requires.filter((req) => !state.bag.includes(req)) },
      });
    } else {
      blockedActions.push({
        kind: 'buy_item',
        action: act,
        reason: 'INSUFFICIENT_GOLD',
        details: { required: offer.cost, available: state.gold },
      });
    }
  }

  for (const decision of ['harvest', 'scout', 'fortify'] as const) {
    availableActions.push({
      kind: 'decide',
      action: { kind: 'decide', decision },
      label: `Turn decision: ${decision}`,
    });
  }
  availableActions.push({ kind: 'settle', action: { kind: 'settle' }, label: 'Settle run early' });
  return { availableActions, blockedActions };
}

function createDoctrinePolicy(doctrine: OpeningDoctrine) {
  return {
    id: `${doctrine}-first`,
    description: `Choose ${doctrine} opening, prioritize relic-compass then ember-flask, accept convoy event, and harvest/scout deterministically.`,
    decideAction: (state: OutpostState): OutpostAction | null => {
      if (state.phase === 'settled') return null;
      if (state.phase === 'opening') return { kind: 'choose_opening', doctrine };
      if (state.activeEvent) return { kind: 'resolve_event', accept: true };
      const priorityIds = ['relic-compass', 'ember-flask', 'aegis-plate'];
      for (const id of priorityIds) {
        const offer = state.shop.find((o) => o.id === id);
        if (offer && canPurchaseOffer(state, offer)) {
          return { kind: 'buy_item', itemId: offer.id };
        }
      }
      return { kind: 'decide', decision: state.turn === 1 ? 'harvest' : 'scout' };
    },
  };
}

export function createOutpostDevAdapter(): GameAdapter<
  OutpostState,
  OutpostAction,
  OutpostDomainEvent,
  OutpostCheckpoint
> {
  return {
    id: 'p1-2d-outpost',
    title: 'P1 2D Outpost Expedition',
    gameVersion: GAME_VERSION,
    contentVersion: CONTENT_VERSION,
    modes: ['headless', 'replay'],
    defaultScenario: 'outpost-opening',
    scenarios: [
      {
        id: 'outpost-opening',
        description: 'Official player-reachable opening state with blank meta profile',
        origin: 'gameplay',
        defaultSeed: 101,
        createInitialState: (seed, params) =>
          createInitialOutpostState(seed, { metaCompletedRuns: 0, overrides: toRuleOverrides(params) }),
      },
      {
        id: 'outpost-meta1',
        description: 'Opening state after 1 completed meta run (unlocks solar-astrolabe)',
        origin: 'gameplay',
        defaultSeed: 101,
        createInitialState: (seed, params) =>
          createInitialOutpostState(seed, { metaCompletedRuns: 1, overrides: toRuleOverrides(params) }),
      },
    ],
    actions: [
      {
        kind: 'choose_opening',
        description: 'Select opening doctrine (merchant | engineer | alchemist)',
        example: { kind: 'choose_opening', doctrine: 'merchant' },
        validate: (a) =>
          a.doctrine === 'merchant' || a.doctrine === 'engineer' || a.doctrine === 'alchemist'
            ? null
            : 'doctrine must be merchant | engineer | alchemist',
      },
      {
        kind: 'buy_item',
        description: 'Purchase an available item offer from the outpost shop',
        example: { kind: 'buy_item', itemId: 'relic-compass' },
        validate: (a) => (typeof a.itemId === 'string' && a.itemId.length > 0 ? null : 'itemId must be a non-empty string'),
      },
      {
        kind: 'decide',
        description: 'Advance one turn with harvest | scout | fortify',
        example: { kind: 'decide', decision: 'harvest' },
        validate: (a) =>
          a.decision === 'harvest' || a.decision === 'scout' || a.decision === 'fortify'
            ? null
            : 'decision must be harvest | scout | fortify',
      },
      {
        kind: 'resolve_event',
        description: 'Accept or decline the active expedition event',
        example: { kind: 'resolve_event', accept: true },
        validate: (a) => (typeof a.accept === 'boolean' ? null : 'accept must be boolean'),
      },
      {
        kind: 'settle',
        description: 'End the current run early and calculate settlement rewards',
        example: { kind: 'settle' },
      },
      {
        kind: 'confirm_settlement',
        description: 'Clear pending settlement marker after meta profile commit',
        example: { kind: 'confirm_settlement', settlementId: 'settle-run-101-1' },
        validate: (a) => (typeof a.settlementId === 'string' ? null : 'settlementId must be string'),
      },
      {
        kind: 'restart',
        description: 'Start a fresh run with optional seed and metaCompletedRuns',
        example: { kind: 'restart', seed: 101, metaCompletedRuns: 1 },
        validate: (a) => [a.seed, a.metaCompletedRuns].every((v) => v === undefined ||
          (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= 0xffffffff))
          ? null : 'seed and metaCompletedRuns must be unsigned 32-bit integers',
      },
    ],
    parameters: OUTPOST_PARAMETER_SCHEMA,
    content: shopContent,
    economyResources: ['gold'],
    observeEconomy(resource, state, action) {
      if (resource !== 'gold') return null;
      const item = action.kind === 'buy_item' ? action.itemId : undefined;
      const affordable: string[] = [];
      let insufficientFunds = false;
      if (state.phase === 'playing' && !state.activeEvent) {
        for (const offer of state.shop) {
          if (canPurchaseOffer(state, offer)) affordable.push(offer.id);
          else if (offer.id === item && !offer.sold && offer.cost > state.gold &&
            offer.requires.every(id => state.bag.includes(id))) insufficientFunds = true;
        }
      }
      return { turn: state.turn, channel: item ?? action.kind, affordable, insufficientFunds,
        purchased: item && affordable.includes(item) ? item : undefined };
    },
    policies: [
      {
        id: 'naive-bot',
        description: 'Greedy single-doctrine bot that always harvests and never plans shop prerequisites.',
        decideAction: (state) => {
          if (state.phase === 'settled') return null;
          if (state.phase === 'opening') return { kind: 'choose_opening', doctrine: 'engineer' };
          if (state.activeEvent) return { kind: 'resolve_event', accept: false };
          return { kind: 'decide', decision: 'harvest' };
        },
      },
      {
        id: 'random-bot',
        description: 'Uniform random selection from currently legal non-settle actions (lower-bound baseline).',
        decideAction: (state, _step, rng) => {
          if (state.phase === 'settled') return null;
          const { availableActions } = listOutpostAvailableActions(state);
          const nonSettle = availableActions.filter((entry) => entry.kind !== 'settle');
          const pool = nonSettle.length > 0 ? nonSettle : availableActions;
          return pool.length > 0 ? (rng.pick(pool).action as OutpostAction) : null;
        },
      },
      {
        ...createHumanizedPolicy(createDoctrinePolicy('merchant'), {
          id: 'softmax-merchant',
          softmaxTemperature: 4,
          evalNoiseStdDev: 1,
          scoreActions: (state) => {
            const actions = listOutpostAvailableActions(state)
              .availableActions
              .filter((entry) => entry.kind !== 'settle')
              .map((entry) => entry.action as OutpostAction);
            return actions.map((action) => {
              let score = 0;
              if (action.kind === 'choose_opening') score = action.doctrine === 'merchant' ? 8 : 3;
              else if (action.kind === 'buy_item') score = action.itemId === 'ember-flask' ? 10 : 7;
              else if (action.kind === 'decide') score = action.decision === 'scout' ? 6 : action.decision === 'harvest' ? 4 : 3;
              else if (action.kind === 'resolve_event') score = action.accept ? 5 : 4;
              return { action, score };
            });
          },
        }),
        description: 'Turn-based Softmax noisy merchant policy simulating intuitive human sub-optimal evaluation.',
      },
      {
        ...createHumanizedPolicy(createDoctrinePolicy('merchant'), {
          id: 'humanized-merchant',
          mistakeRate: 0.25,
          listAlternatives: (state) =>
            listOutpostAvailableActions(state)
              .availableActions
              .filter((entry) => entry.kind !== 'settle')
              .map((entry) => entry.action as OutpostAction),
        }),
        description: 'Humanized merchant policy with 25% controlled decision noise to measure fairness tolerance.',
      },
      createDoctrinePolicy('engineer'),
      createDoctrinePolicy('alchemist'),
      createDoctrinePolicy('merchant'),
    ],
    metrics: [
      {
        id: 'flaskPurchaseByTurn2',
        description: '1 if ember-flask was purchased by end of turn 2, else 0',
        unit: 'ratio',
        higherIsBetter: true,
        extract: (state, _steps, history) => {
          if (history.some((s) => s.turn <= 2 && s.bag.includes('ember-flask'))) return 1;
          return state.turn <= 2 && state.phase !== 'settled' ? null : 0;
        },
      },
      {
        id: 'firstFlaskTurn',
        description: 'Turn number when ember-flask first entered the bag (null if never bought)',
        unit: 'turn',
        higherIsBetter: false,
        extract: (_finalState, _steps, history) => {
          const hit = history.find((s) => s.bag.includes('ember-flask'));
          return hit ? hit.turn : null;
        },
      },
      {
        id: 'finalScore',
        description: 'Final run score at completion',
        unit: 'points',
        higherIsBetter: true,
        requireCompleted: true,
        extract: (finalState) => finalState.score,
      },
      {
        id: 'finalGold',
        description: 'Remaining gold at end of run',
        unit: 'gold',
        higherIsBetter: true,
        requireCompleted: true,
        extract: (finalState) => finalState.gold,
      },
    ],
    applyAction(state, action, params, economyResource) {
      const overrides = toRuleOverrides(params);
      const outcome = applyOutpostAction(state, action, overrides);
      if (economyResource !== 'gold') return outcome;
      const movements: EconomyMovement[] = [];
      const turn = state.turn;
      for (const event of outcome.events) {
        switch (event.kind) {
          case 'opening_selected':
            if (event.doctrine === 'merchant' && overrides.merchantBonusGold) {
              movements.push({ kind: 'source', channel: event.doctrine, turn, amount: overrides.merchantBonusGold });
            }
            break;
          case 'turn_resolved':
            movements.push({ kind: 'source', channel: event.decision, turn: event.turn, amount: event.goldDelta });
            break;
          case 'item_bagged':
            if (event.cost) movements.push({ kind: 'sink', channel: event.itemId, turn, amount: -event.cost });
            break;
          case 'event_resolved':
            if (event.accepted && state.activeEvent?.rewardGold) {
              movements.push({ kind: 'source', channel: event.eventId, turn, amount: state.activeEvent.rewardGold });
            }
            break;
          case 'run_restarted':
            if (state.gold) movements.push({ kind: 'reset', channel: 'restart', turn, amount: -state.gold });
            if (outcome.state.gold) movements.push({ kind: 'reset', channel: 'restart', turn, amount: outcome.state.gold });
            break;
        }
      }
      return { ...outcome, movements };
    },
    summarizeState: (state) => ({
      phase: state.phase,
      doctrine: state.doctrine,
      turn: state.turn,
      maxTurns: state.maxTurns,
      gold: state.gold,
      hull: state.hull,
      score: state.score,
      bag: state.bag,
      activeEvent: state.activeEvent?.id ?? null,
      shop: state.shop.map((o) => ({ id: o.id, cost: o.cost, sold: o.sold, requires: o.requires })),
    }),
    extractCheckpoint: (state) => ({
      phase: state.phase,
      turn: state.turn,
      gold: state.gold,
      hull: state.hull,
      score: state.score,
      bag: state.bag,
    }),
    isTerminal: (state) => state.phase === 'settled',
    actionBoundary: (action) => action.kind === 'restart' ? 'nextRun' : 'nextAction',
    validateState: validateOutpostState,
    resampleHidden: resampleOutpostHidden,
    listAvailableActions: (state) => listOutpostAvailableActions(state),
    detectAnomaly: (state) =>
      state.gold < 0 || state.hull < 0 ? `invalid_resource:gold=${state.gold},hull=${state.hull}` : null,
    extractVisitedContent: (state) => [...state.bag, ...(state.activeEvent ? [state.activeEvent.id] : [])],
    allContentIds: OUTPOST_ITEMS.slice(0, 4).map((i) => i.id),
    extractPacing: (state, stepIndex, history) => {
      const maxHull = state.doctrine === 'engineer' ? 14 : 10;
      const prevScore = stepIndex > 0 ? (history[stepIndex - 1]?.score ?? state.score) : 0;
      const stepGain = Math.max(0, state.score - prevScore);
      const hasPrereqCombo = state.bag.includes('relic-compass') && state.bag.includes('ember-flask');
      return {
        pressure: Math.max(0, Math.min(1, 1 - state.hull / maxHull)),
        output: state.score,
        synergyTriggered: hasPrereqCombo,
        burstValue: stepGain,
        droughtMiss: state.phase === 'playing' && !state.activeEvent && state.bag.length === 0 && state.turn >= 2,
      };
    },
    extractBuildTags: (finalState) => [...finalState.bag, ...(finalState.doctrine ? [`doctrine:${finalState.doctrine}`] : [])],
    classifyArchetype: (finalState) => finalState.doctrine,
    isWin: (finalState) => finalState.phase === 'settled' && finalState.hull > 0 && finalState.score >= 120,
    previewAction: (state, action, params) => {
      const next = applyOutpostAction(state, action, toRuleOverrides(params)).state;
      if (next === state) {
        return { legal: false, reason: 'Action not currently available', deltas: [] };
      }
      const deltas = [];
      if (next.gold !== state.gold) {
        deltas.push({ targetId: 'outpost', field: 'gold', before: state.gold, after: next.gold });
      }
      if (next.hull !== state.hull) {
        deltas.push({
          targetId: 'outpost',
          field: 'hull',
          before: state.hull,
          after: next.hull,
          lethal: next.hull <= 0,
        });
      }
      if (next.score !== state.score) {
        deltas.push({
          targetId: 'outpost',
          field: 'score',
          before: state.score,
          after: next.score,
          tag: next.bag.includes('ember-flask') && !state.bag.includes('ember-flask') ? ('synergy' as const) : ('positive' as const),
        });
      }
      return { legal: true, deltas };
    },
    validateContent: () => {
      const contentReport = validateContentPack(buildOutpostContentPack());
      const assetReport = validateAssetManifest(OUTPOST_ASSET_MANIFEST, {
        packagedPaths: EXISTING_OUTPOST_ASSETS,
      });
      const shopIssues = shopContent.validate!({ version: 1, tables: { items: SHOP_ROWS } });
      const ok = contentReport.ok && assetReport.ok && !shopIssues.length;
      return {
        id: 'content-and-assets',
        status: ok ? 'pass' : 'fail',
        summary: ok
          ? `Content pack (${contentReport.totalEntries} entries) and asset manifest valid`
          : `Content issues=${contentReport.issues.length}, asset issues=${assetReport.issues.length}, shop issues=${shopIssues.length}`,
        details: { contentIssues: contentReport.issues, assetIssues: assetReport.issues, shopIssues },
      };
    },
    diagnostics: [
      {
        id: 'shop-compass-affordable-merchant',
        description: 'Verify relic-compass is affordable on turn 1 for merchant opening',
        run: (_state, params) => {
          const start = createInitialOutpostState(101, { overrides: toRuleOverrides(params) });
          const afterOpen = applyOutpostAction(start, { kind: 'choose_opening', doctrine: 'merchant' }, toRuleOverrides(params)).state;
          const compass = afterOpen.shop.find((o) => o.id === 'relic-compass');
          if (!compass) return { id: 'shop-compass-affordable-merchant', status: 'fail', summary: 'relic-compass missing from shop' };
          const ok = canPurchaseOffer(afterOpen, compass);
          return {
            id: 'shop-compass-affordable-merchant',
            status: ok ? 'pass' : 'fail',
            summary: ok ? `Merchant gold=${afterOpen.gold} >= compass cost=${compass.cost}` : `Merchant cannot afford compass (${compass.cost})`,
          };
        },
      },
    ],
  };
}

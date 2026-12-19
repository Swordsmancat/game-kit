import { Rng, mixSeed } from '@game-kit/core';
import { createInitialDouyinState, type DouyinGameState } from './state';

export type DouyinGameAction =
  | { readonly type: 'play_round' }
  | { readonly type: 'grant_ad_energy'; readonly amount?: number }
  | { readonly type: 'claim_sidebar_reward' }
  | { readonly type: 'reset_run'; readonly seed?: number };

export interface DouyinActionOutcome {
  readonly state: DouyinGameState;
  readonly changed: boolean;
  readonly deltaScore: number;
}

export function applyDouyinAction(state: DouyinGameState, action: DouyinGameAction): DouyinActionOutcome {
  switch (action.type) {
    case 'play_round': {
      if (state.energy <= 0) {
        return { state, changed: false, deltaScore: 0 };
      }
      const rng = new Rng(mixSeed(state.seed, state.round));
      const roll = rng.range(1, 6);
      const deltaScore = roll * 100;
      const nextScore = state.score + deltaScore;
      return {
        state: {
          ...state,
          round: state.round + 1,
          score: nextScore,
          bestScore: Math.max(state.bestScore, nextScore),
          energy: state.energy - 1,
          lastRoll: roll,
        },
        changed: true,
        deltaScore,
      };
    }
    case 'grant_ad_energy': {
      const bonus = Math.max(1, Math.floor(action.amount ?? 3));
      return {
        state: {
          ...state,
          energy: state.energy + bonus,
        },
        changed: true,
        deltaScore: 0,
      };
    }
    case 'claim_sidebar_reward': {
      if (state.sidebarRewardClaimed) {
        return { state, changed: false, deltaScore: 0 };
      }
      const nextScore = state.score + 200;
      return {
        state: {
          ...state,
          score: nextScore,
          bestScore: Math.max(state.bestScore, nextScore),
          energy: state.energy + 2,
          sidebarRewardClaimed: true,
        },
        changed: true,
        deltaScore: 200,
      };
    }
    case 'reset_run': {
      const fresh = createInitialDouyinState(action.seed ?? state.seed);
      return {
        state: {
          ...fresh,
          bestScore: state.bestScore,
          sidebarRewardClaimed: state.sidebarRewardClaimed,
        },
        changed: true,
        deltaScore: 0,
      };
    }
  }
}

import type { GameAdapter } from '@game-kit/plugin-dev-console/pure';
import { fight, legal, start, type Attack, type Duel, type Strike } from '../core/game';

export function createArsenalDevAdapter(): GameAdapter<Duel, Attack, Strike, Duel> {
  const version = '1.0.0';
  return {
    id: 'authoring-arsenal', title: '武库对决', gameVersion: version, contentVersion: version,
    content: {
      source: 'content.json', domain: 'arsenal/v1', maxChanges: 20,
      tables: {
        weapons: {
          schema: { key: 'id', facts: { id: 'string', rarity: 'string', attack: 'number' } },
          fields: { id: {}, rarity: {}, attack: { writable: true, min: 1, max: 300, integer: true } },
          consumers: ['攻击', '守卫反击'], checks: ['玩家和守卫共用武库'],
        },
        enemies: {
          schema: { key: 'id', facts: { id: 'string', hp: 'number', weapon: 'string' } },
          fields: { id: {}, hp: { min: 1, integer: true }, weapon: { references: 'weapons' } },
          requiredIds: ['guard'], consumers: ['守卫'], checks: ['武器必须存在'],
        },
      },
    },
    modes: ['headless', 'replay'], defaultScenario: 'duel',
    scenarios: [{ id: 'duel', origin: 'gameplay', description: '击败守卫', defaultSeed: 1, createInitialState: start }],
    playableLevels: [{ id: 'duel', scenario: 'duel', origin: 'gameplay', description: '每轮可换武器，先攻，守卫未倒则反击' }],
    parameters: { version, parameters: [] }, policies: [], metrics: [],
    actions: [{ kind: 'attack', description: '选武器攻击', example: { kind: 'attack', weapon: 'w01' } }],
    isLegalAction: legal, applyAction: fight,
    summarizeState: state => ({ ...state }), extractCheckpoint: state => state,
    isTerminal: state => state.playerHp === 0 || state.guardHp === 0, isWin: state => state.guardHp === 0,
  };
}

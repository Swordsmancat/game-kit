import assert from 'node:assert/strict';
import { probe, viewports } from './runtime.mjs';

// Derive expected rewards from the approved row and the seeded draw, independently of the reducer.
function turn(game, row, state) {
  const roll = new game.Rng(game.mixSeed(state.seed, state.turn, 0x524f4c4c)).range(1, 6);
  const goldGain = roll * row.goldPerPoint;
  return {
    state: { ...state, turn: state.turn + 1, score: state.score + roll * row.scorePerPoint, gold: state.gold + goldGain, lastRoll: roll },
    events: [{ kind: 'rolled', turn: state.turn, roll, goldGain }],
  };
}

function act(game, row, state) {
  const actionCount = state.actionCount + 1;
  const gain = new game.Rng(game.mixSeed(state.seed, actionCount)).range(row.minScore, row.maxScore);
  return { ...state, actionCount, score: state.score + gain };
}

async function readTurn(page, samples, expected) {
  const { gameState, saveStatus } = JSON.parse(await page.getByTestId('starter-debug').textContent());
  samples.push({ gameState, saveStatus });
  assert.deepEqual(gameState, expected);
  for (const [id, label] of [['score', '积分'], ['gold', '金币']]) {
    await probe(page.getByTestId(`stat-${id}`), samples, `${label} ${expected[id]}`);
  }
  return saveStatus;
}

async function visibleText(page, id, text) {
  const control = page.locator(`#${id}`);
  assert.equal(await control.innerText(), text);
  assert.ok(await control.evaluate(node => {
    const rect = node.getBoundingClientRect();
    return node.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
      rect.width > 0 && rect.height > 0 && rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight;
  }), `${id} 未在屏幕内显示`);
}

export function starterChecks({ domain, tables, runtime }) {
  const roll = domain === 'starter-roll/v1';
  const row = tables.rewards.find(item => item.id === (roll ? 'roll' : 'act'));
  return {
    async 'starter.rules'(samples) {
      const game = await runtime.rules();
      for (const seed of [0, 42, 101, 0xffffffff]) {
        let state = game.createInitialState(seed);
        assert.deepEqual(state, roll ? { seed, turn: 1, score: 0, gold: 10, lastRoll: null }
          : { seed, tick: 0, actionCount: 0, score: 0 });
        for (let i = 0; i < 3; i++) {
          if (roll) {
            const expected = turn(game, row, state);
            assert.deepEqual(game.applyAction(state, { kind: 'roll' }), expected);
            state = expected.state;
          } else {
            const ticked = { ...state, tick: state.tick + 1 };
            assert.deepEqual(game.applyAction(state, { kind: 'step', dtSec: 1 / 60 }), ticked);
            state = act(game, row, ticked);
            assert.deepEqual(game.applyAction(ticked, { kind: 'act' }), state);
          }
          samples.push(state);
        }
        if (roll) assert.deepEqual(game.applyAction(state, { kind: 'reset' }).state, game.createInitialState(seed));
      }
    },
    async 'starter.turn'(samples) {
      const game = await runtime.rules();
      await runtime.visit(samples, async page => {
        const opening = game.createInitialState(42);
        assert.equal(await readTurn(page, samples, opening), 'empty');
        const next = turn(game, row, opening).state;
        await page.getByTestId('btn-roll').click();
        await readTurn(page, samples, next);
        await page.reload();
        assert.equal(await readTurn(page, samples, next), 'ok');
        await page.getByTestId('btn-roll').press('Enter');
        await readTurn(page, samples, turn(game, row, next).state);
        await runtime.shot(page, samples);
        await page.getByTestId('btn-reset').click();
        await readTurn(page, samples, opening);
      });
    },
    async 'starter.action'(samples) {
      const game = await runtime.rules();
      await runtime.visit(samples, async page => {
        const canvas = page.locator('#stage-canvas');
        let state = game.createInitialState(101);
        await visibleText(page, 'score', '积分 0');
        for (const [index, input] of ['click', 'Space', 'Enter'].entries()) {
          await page.setViewportSize(viewports[index]);
          await probe(canvas, samples);
          if (input === 'click') await canvas.click();
          else await canvas.press(input);
          const next = act(game, row, state);
          samples.push({ input, score: next.score, gain: next.score - state.score });
          await visibleText(page, 'score', `积分 ${next.score}`);
          await visibleText(page, 'hint', `本次 +${next.score - state.score}`);
          await runtime.shot(page, samples);
          state = next;
        }
      });
    },
  };
}

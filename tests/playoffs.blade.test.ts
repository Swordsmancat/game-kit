import { expect, it } from 'vitest';
import { Left, Right } from '../experiments/playoffs/v33/core/types';
import { games, type State } from '../experiments/playoffs/v34/rhythm/core/games';

function play(s: State, until: number, taps: Record<number, number> = {}) {
  const game = games[s.mode];
  while (!s.end && s.frame < until) s = game.step(s, { mask: taps[s.frame + 1] ?? 0, x: 0, y: 0 });
  return s;
}

it('counts in a full bar, accepts both ends of the first parry window, and clears its sound immediately', () => {
  for (const frame of [115, 121, 127]) {
    const hit = play(games.beat.init(0), frame, { 1: Left, 31: Right, 61: Left, 91: Left, [frame]: Left });
    expect(hit.tone).toBe('guard');
    expect(hit.hits).toBe(1);
    expect(hit.metrics.hurt).toBe(0);
    expect(play(hit, frame + 1).tone).toBeNull();
    expect(play(hit, 181, { 181: Right }).special).toBe(1);
  }
  for (const frame of [114, 128]) {
    const missed = play(games.beat.init(0), 181, { [frame]: Left, 181: Right });
    expect(missed.metrics.hurt).toBe(1);
    expect(missed.special).toBe(0);
  }
});

it('requires a fresh parry for each slash and rejects a two-key hedge', () => {
  const two = games.beat.init(1);
  const held: Record<number, number> = { 181: Right };
  for (let i = 121; i <= 151; i++) held[i] = Left;
  expect(play(two, 181, held).special).toBe(0);
  expect(play(two, 181, { 121: Left | Right, 151: Left, 181: Right }).special).toBe(0);
  expect(play(two, 181, { 121: Left, 151: Left, 181: Right }).special).toBe(1);
});

it('requires the rests as well as the notes of a reply, then allows recovery next phrase', () => {
  const call = play(games.reply.init(0), 233, { 121: Left, 181: Left });
  expect(play(call, 353, { 241: Right, 301: Right }).special).toBe(1);
  const spoiled = play(call, 353, { 241: Right, 271: Right, 301: Right });
  expect(spoiled.special).toBe(0);
  expect(spoiled.enemy).toBe(call.enemy);
  const recovered = play(spoiled, 593, { 361: Left, 391: Left, 451: Left, 481: Right, 511: Right, 571: Right });
  expect(recovered.special).toBe(1);
});

it('echoes exactly the authored eighths and pitches, including the last late cut across a bar line', () => {
  for (const seed of [0, 1]) {
    let s = games.mirror.init(seed);
    const pitches: number[] = [];
    for (const frame of [115, 170, 232]) {
      s = play(s, frame, { [frame]: Right });
      expect(s.tone).toBe('strike');
      pitches.push(s.pitch);
    }
    const authored = s;
    for (const [i, frame] of [241, 286, 346].entries()) {
      s = play(s, frame, { [frame]: Left });
      expect(s.tone).toBe('guard');
      expect(s.pitch).toBe(pitches[i]);
    }
    const defended = play(s, 353);
    expect(defended.special).toBe(1);
    expect(defended.metrics.hurt).toBe(0);
    expect(defended.enemy).toBeLessThan(authored.enemy);
    const failed = play(authored, 353, { 241: Left, 346: Left });
    expect(failed.special).toBe(0);
    expect(failed.metrics.echoMisses).toBe(1);
    expect(failed.enemy).toBe(authored.enemy);
  }
});

it('rewards a richer defended phrase and denies damage for silence, single cuts, flooding and stale repeats', () => {
  const start = games.mirror.init(0);
  const two = { 121: Right, 181: Right, 241: Left, 301: Left };
  const simple = play(start, 353, two);
  const rich = play(start, 353, { ...two, 166: Right, 286: Left });
  expect(rich.enemy).toBeLessThan(simple.enemy);
  expect(play(start, 353).enemy).toBe(start.enemy);
  expect(play(start, 353, { 121: Right, 241: Left }).enemy).toBe(start.enemy);
  const flood: Record<number, number> = {};
  for (let f = 121; f <= 346; f += 15) flood[f] = f < 241 ? Right : Left;
  expect(play(start, 353, flood).enemy).toBe(start.enemy);
  const stale = play(simple, 593, { 361: Right, 421: Right, 481: Left, 541: Left });
  expect(stale.enemy).toBe(simple.enemy);
});

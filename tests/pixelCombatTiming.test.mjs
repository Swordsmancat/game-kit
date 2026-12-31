import { describe, expect, it } from 'vitest';
import { encounter, exhibition, heroProgress, step } from '../tools/asset-pipelines/tide-bell/src/core/battle.ts';

function replay(hammer, commands, until, walk = 44) {
  const state = encounter(hammer), events = [], inputs = [], contacts = [];
  function observe(event, command) { inputs.push([state.frame, state.tick, event, command]); }
  for (let frame = 1; frame <= until; frame++) {
    const previous = state.tick;
    step(state, { move: frame <= walk ? 1 : 0, command: commands[frame] }, observe);
    if (state.tick === previous) continue;
    if (state.hero === 'strike' && heroProgress(state) === .55) contacts.push(frame);
    if (state.tick === state.at) events.push([frame, state.signal]);
  }
  return { state, events, inputs, contacts };
}

for (const [hammer, length, contact] of [['original', 40, 22], ['recovery', 41, 22], ['late', 41, 23]]) {
  describe(`60 Hz hammer / ${hammer}`, () => {
    it('spends exactly one contact on a clean hit, miss or guarded sword', () => {
      for (const start of [44, 45, 46]) {
        const hit = replay(hammer, { [start]: 'strike' }, 100);
        expect(hit.events).toEqual([[start + contact - 1, 'dent']]);
        expect(hit.contacts).toEqual([start + contact - 1]);
        expect(hit.state.armor).toBe(1);
      }
      expect(replay(hammer, { 1: 'strike' }, 75, 0).events).toEqual([[contact, 'miss']]);
      expect(replay(hammer, { 45: 'swap', 67: 'strike' }, 100).events).toEqual([[77, 'guard']]);
    });

    it('distinguishes the last exposed step from a boss-first trade, with no deferred damage', () => {
      for (const offset of [-1, 0, 1]) {
        const close = replay(hammer, { [98 - contact + offset]: 'strike' }, 125);
        expect(close.events).toEqual([[97 + offset, offset < 0 ? 'dent' : 'miss']]);
        const clash = replay(hammer, { [165 - contact + offset]: 'strike' }, 210);
        expect(clash.events).toEqual(offset < 0 ? [[163, 'miss'], [164, 'hurt']] : [[164, 'hurt']]);
        expect(clash.contacts).toEqual(offset < 0 ? [163] : []);
        expect(clash.state.armor).toBe(2);
      }
    });

    it('accepts a dodge through age 11, then lets the late intention expire', () => {
      for (const frame of [55, 56, 57]) {
        const result = replay(hammer, { 45: 'strike', [frame]: 'dodge' }, 100);
        expect(result.inputs.at(-1)).toEqual(frame <= 56 ? [frame, frame, 'cancel', 'dodge'] : [66, 66, 'expire', 'dodge']);
        expect(result.state.armor).toBe(frame <= 56 ? 2 : 1);
      }
    });

    it('keeps the newest hit-stop command and counts only active ticks toward expiry', () => {
      const free = 45 + length + 4;
      for (const offset of [-1, 0, 1]) {
        const run = replay(hammer, { 45: 'strike', 68: 'dodge', 69: 'swap', [free - 8 + offset]: 'strike' }, free);
        expect(run.inputs.slice(2, 5)).toEqual([[68, 44 + contact, 'queue', 'dodge'],
          [69, 44 + contact, 'replace', 'dodge'], [69, 44 + contact, 'queue', 'swap']]);
        expect(run.inputs.at(-1)).toEqual([free, free - 4, offset < 0 ? 'expire' : 'start', 'strike']);
        expect(run.state.hero).toBe(offset < 0 ? 'idle' : 'strike');
      }
    });

    it('finishes an exhibition via the normal controls after a retime', () => {
      const state = encounter(hammer);
      while (!state.result && state.frame < 1600) step(state, exhibition(state));
      expect([state.result, state.hp, state.armor, state.heart]).toEqual(['win', 3, 0, 0]);
    });
  });
}

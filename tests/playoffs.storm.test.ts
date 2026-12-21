import { expect, it } from 'vitest';
import { Action, idle, Left, Pointer } from '../experiments/playoffs/v33/core/types';
import { games } from '../experiments/playoffs/v34/survival/core/games';
import { herd, spirit } from '../experiments/playoffs/v34/survival/core/herd';
import { lure } from '../experiments/playoffs/v34/survival/core/lure';
import { full, recovery, surge, trigger } from '../experiments/playoffs/v34/survival/core/surge';

it('one bolt can kill several enemies, drop their crystals and still hurt the player', () => {
  const s = lure(0);
  s.storm = { ...s.player, delay: 1 };
  s.enemies = s.enemies.slice(0, 2);
  for (const e of s.enemies) { e.x = s.player.x + 53; e.y = s.player.y; }
  const next = games.lure.step(s, idle);
  expect(next).toMatchObject({ special: 1, hits: 2, hp: s.hp - 1, metrics: { lightningKills: 2, caught: 1 } });
  expect(next.drops).toHaveLength(2);
  expect(s.enemies).toHaveLength(2);
  expect(s.drops).toEqual([]);
});

it('crossing a live circle pulls in nearby pursuers after escape, without dragging distant threats', () => {
  const s = lure(0);
  s.storm = { ...s.player, delay: 35 };
  s.enemies = [130, 350].map(dx => ({ ...s.enemies[0]!, x: s.player.x + dx, y: s.player.y, age: 0 }));
  s.reload = 60;
  const dash = { ...idle, mask: Left };
  let during = games.lure.step(s, dash);
  expect(during).toMatchObject({ armed: true });
  expect(during.enemies[0]!.x).toBeLessThan(s.enemies[0]!.x);
  expect(during.enemies[1]!.x).toBe(s.enemies[1]!.x);
  while (during.storm) during = games.lure.step(during, dash);
  expect(during).toMatchObject({ armed: false, hp: s.hp, special: 1, metrics: { charged: 1, chargedKills: 1 } });
});
it('manual and timed choices pause a pending strike and index the deck independently of successful strikes', () => {
  const s = lure(0);
  s.special = 5;
  s.storm = { ...s.player, delay: 1 };
  s.choice = 1;
  s.xp = 3;
  for (const input of [idle, { ...idle, mask: Left }]) {
    const card = games.lure.step(s, input);
    expect(card).toMatchObject({ tick: s.tick, hp: s.hp, special: 5, storm: { delay: 1 }, xp: 0,
      upgrades: [{ skill: '分裂箭', automatic: input === idle }] });
    expect(games.lure.step(card, idle).hp).toBe(s.hp - 1);
  }
});

it('a bite at the exposed tail costs recruits while a flank contact kills and recruits the attacker', () => {
  const s = herd(0);
  s.souls = 6;
  s.track = Array.from({ length: 43 }, (_, i) => ({ x: s.player.x - 3.5 * (42 - i), y: s.player.y }));
  const enemy = s.enemies[0]!;
  s.enemies = [{ ...enemy, ...spirit(s, 6) }];
  const bitten = games.herd.step(s, idle);
  expect(bitten).toMatchObject({ souls: 4, special: 0, hits: 0, metrics: { tailBites: 1, lost: 2 } });
  s.enemies = [{ ...enemy, ...spirit(s, 2) }];
  const swept = games.herd.step(s, idle);
  expect(swept).toMatchObject({ souls: 7, special: 1, hits: 1, metrics: { recruited: 1, lost: 0 } });
});

it('reeling the tail close prevents a pursuing enemy from closing the gap at sprint speed', () => {
  const s = herd(0);
  s.souls = 6;
  const start = s.player.x - 240;
  s.enemies = [{ ...s.enemies[0]!, x: start, y: s.player.y }];
  s.track = Array.from({ length: 43 }, (_, i) => ({ x: s.player.x - 3.5 * (42 - i), y: s.player.y }));
  const stretched = games.herd.step(s, idle);
  const tucked = games.herd.step({ ...s, track: [s.player] }, idle);
  expect(stretched.enemies[0]!.x).toBeGreaterThan(tucked.enemies[0]!.x + 4);
  expect(tucked.enemies[0]!.x).toBeCloseTo(start + s.enemies[0]!.speed);
  expect(s.enemies[0]!.x).toBe(start);
});
it('dragging and firing together keeps movement, while tapping the meter consumes the tap', () => {
  const s = surge(0);
  s.charge = full;
  const drag = { mask: Pointer | Action, x: 520, y: s.player.y };
  const fired = games.surge.step(s, drag);
  expect(fired.player.x).toBeGreaterThan(s.player.x);
  expect(fired).toMatchObject({ charge: 0, special: 1, metrics: { discharges: 1, blastKills: 3 } });
  const tap = { mask: Pointer, x: trigger.x + 40, y: trigger.y + 20 };
  const clicked = games.surge.step(s, tap);
  expect(clicked).toMatchObject({ player: s.player, charge: 0, special: 1 });
  expect(games.surge.step(clicked, tap).player).toEqual(s.player);
});

it('full charge strengthens a fresh hit once, leaving a wounded guard alive through the remaining flash', () => {
  const s = surge(0);
  const guard = s.enemies.find(e => e.kind === 'guard')!;
  s.enemies = [guard];
  s.shots = [{ x: guard.x - 11, y: guard.y, dx: 11, dy: 0, life: 5 }];
  const normal = games.surge.step(s, idle);
  const boosted = games.surge.step({ ...s, charge: full }, idle);
  expect(normal.enemies[0]?.hp).toBe(2);
  expect(boosted.enemies[0]?.hp).toBe(1);
  expect(boosted.reload).toBeLessThan(normal.reload);
  expect(games.surge.step(boosted, idle).enemies[0]?.hp).toBe(1);
  expect(guard.hp).toBe(3);
});

it('holding action cannot spend a new charge, and even an empty discharge costs two seconds of power', () => {
  const s = surge(0);
  s.enemies = [];
  s.charge = full;
  s.prev = Action;
  const fire = { ...idle, mask: Action };
  expect(games.surge.step(s, fire)).toMatchObject({ charge: full, weak: 0 });
  let state = games.surge.step(games.surge.step(s, idle), fire);
  expect(state).toMatchObject({ special: 0, charge: 0, weak: recovery - 1, metrics: { discharges: 1 } });
  for (let i = 1; i < recovery; i++) state = games.surge.step(state, fire);
  expect(state).toMatchObject({ weak: 0, charge: 0, metrics: { weakTicks: recovery } });
  expect(games.surge.step(state, fire)).toMatchObject({ charge: 1 });
});

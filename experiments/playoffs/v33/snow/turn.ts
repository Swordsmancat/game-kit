import { Down, Left, Right, Up, opening, type Input, type Round } from '../core/types';

export const directions = [Up, Down, Left, Right] as const;
export const stepSize: Record<number, number> = { [Up]: -7, [Down]: 7, [Left]: -1, [Right]: 1 };
export const streams = [[8, 9, 10, 17, 24, 23, 22, 15], [19, 20, 27, 34, 33, 26]];
export const drift = Array<number>(35).fill(-1);
for (const loop of streams) loop.forEach((cell, i) => { drift[cell] = loop[(i + 1) % loop.length]!; });

export interface Snow extends Round {
  variant: number;
  position: number;
  camp: number;
  rocks: readonly number[];
  waiting: readonly number[];
  train: readonly number[];
  aboard: number;
  home: number;
  left: number;
  from: number;
  picked: number;
  delivered: number;
  signature: boolean;
}

export function start(variant: number, position: number, camp: number, rocks: readonly number[], waiting: readonly number[], left: number): Snow {
  return { ...opening, variant, position, camp, rocks, waiting, train: [], aboard: 0, home: 0, left,
    from: position, picked: 0, delivered: 0, signature: false };
}

export function adjacent(position: number, mask: number) {
  const delta = stepSize[mask];
  if (!delta) return -1;
  const next = position + delta;
  if (next < 0 || next >= 35 || (Math.abs(delta) === 1 && Math.floor(position / 7) !== Math.floor(next / 7))) return -1;
  return next;
}

export function destination(s: Snow, mask: number) {
  const next = adjacent(s.position, mask);
  if (next < 0 || s.rocks.includes(next)) return -1;
  const i = s.train.indexOf(next);
  return i >= 0 && i < s.train.length - 1 ? -1 : next;
}

export function advance<S extends Snow>(s: S, position: number, waiting: readonly number[], train: readonly number[], signature: boolean): S {
  const picked = s.waiting.length - waiting.length;
  const delivered = position === s.camp ? s.aboard + picked : 0;
  const home = s.home + delivered;
  const left = s.left - 1;
  const next: S = { ...s, position, waiting, train, left, from: s.position, picked, delivered, signature,
    frame: s.frame + 1, aboard: s.aboard + picked - delivered, home, score: home * 100 + left,
    hits: s.hits + picked + delivered, special: s.special + Number(signature),
    sound: signature || delivered ? 'chain' : picked ? 'pick' : null };
  const won = !waiting.length && !next.aboard;
  const stuck = train.length > 0 && !directions.some(d => destination(next, d) >= 0);
  if (won || stuck || !left) {
    if (won) next.sound = 'win';
    next.end = { won, title: won ? '全员到家' : stuck ? '车队堵住了出口' : '步数用完',
      detail: won ? `${next.frame} 步送回 ${home} 只企鹅` : `到家 ${home} 只，车上 ${next.aboard} 只，湖上 ${waiting.length} 只` };
  }
  return next;
}

const masks: Record<string, number> = { 上: Up, 下: Down, 左: Left, 右: Right };
export function follow(s: Snow, first: string, second: string): Input {
  const mask = masks[(s.variant % 2 ? second : first).charAt(s.frame)] ?? 0;
  return { mask: s.variant >= 2 && (mask === Left || mask === Right) ? mask ^ (Left | Right) : mask, x: 0, y: 0 };
}

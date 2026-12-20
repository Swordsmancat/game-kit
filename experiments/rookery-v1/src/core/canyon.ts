import { Rng, mixSeed } from '@game-kit/core';
import {
  INNER, MOVES, canMove, count, occupied, shift, square, supported,
  type Bird, type Move, type Wall,
} from './formation';

export const ROCKS = { min: 2, defaultValue: 3, max: 5 } as const;
export const WALL_COUNT = 12;
export const START: readonly Bird[] = [
  { id: 'teal', column: 1, row: 2 }, { id: 'green', column: 1, row: 4 },
  { id: 'red', column: 2, row: 2 },
  { id: 'gold', column: 3, row: 3 }, { id: 'amber', column: 3, row: 4 },
  { id: 'violet', column: 4, row: 1 },
];

function pickSquare(rng: Rng, choices: number): number {
  for (let skip = rng.int(count(choices)); skip > 0; skip--) choices &= choices - 1;
  return choices & -choices;
}

// From four abreast, each column can reach the next row in at most one shift.
// A spaced pair against the boundary can meet it by moving the other way.
function regroup(rng: Rng, mask: number, target: number): Move[] {
  const moves: Move[] = [];
  for (let column = 1; column <= 4; column++) {
    const goal = square(column, target);
    if (mask & goal) continue;
    const options = MOVES.filter(move => move.column === column && canMove(mask, move) && (shift(mask, move) & goal));
    moves.splice(rng.int(moves.length + 1), 0, rng.pick(options));
  }
  return moves;
}

export function canyon(seed: number, rocksPerWall: number) {
  if (!Number.isInteger(rocksPerWall) || rocksPerWall < ROCKS.min || rocksPerWall > ROCKS.max) {
    throw new RangeError('Invalid number of rocks per wall');
  }
  const rng = new Rng(mixSeed(seed, 0));
  const mirror = rng.chance(50);
  const invert = rng.chance(50);
  const flock = START.map(({ id, column, row }) => ({
    id, column: mirror ? 5 - column : column, row: invert ? 5 - row : row,
  }));
  const walls: Wall[] = [];
  let row = invert ? 3 : 2;
  let mask = occupied(flock);

  // Place terrain around a possible crossing, then discard the route. More rocks
  // on the same seed narrow other options without changing the ice or later walls' layout rolls.
  function addWall(ice: number, rocks = 0) {
    const stones = new Rng(mixSeed(seed, 1, walls.length));
    for (let i = count(rocks); i < rocksPerWall; i++) {
      rocks |= pickSquare(stones, 0xffff & ~(mask | rocks | ice));
    }
    walls.push({ rocks, ice });
  }

  const opening = regroup(rng, mask, row);
  // The paired yellow birds must align before the far wing joins them.
  for (const column of mirror ? [2, 1] : [3, 4]) {
    mask = shift(mask, opening.find(move => move.column === column)!);
    addWall(supported(mask));
  }

  for (let section = 0; section < 2; section++) {
    const target = row === 1 ? 2 : row === 4 ? 3 : row + rng.pick([-1, 1]);
    const moves = regroup(rng, mask, target);
    // Spread three or four shifts over five beats, including the double-ice crossing.
    while (moves.length < 5) moves.splice(rng.int(moves.length + 1), 0, MOVES[0]!);
    // Seal the old row before the next double ice. Both solitary birds must
    // leave their old cells, so at least one will vacate a cell before beat five.
    const closing = rng.pick(moves.filter((move, index) =>
      index < 4 && move.delta && !(shift(mask, move) & square(move.column, row))));
    for (let i = 0; i < moves.length; i++) {
      const move = moves[i]!;
      mask = shift(mask, move);
      const rock = move === closing ? square(move.column, row) : 0;
      const ice = i === 4 ? square(2, target) | square(3, target)
        : pickSquare(rng, supported(mask) || (INNER & ~(mask | rock)));
      addWall(ice, rock);
    }
    row = target;
  }
  return { flock, walls, rocksPerWall };
}

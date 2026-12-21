import { Left, Right, Up, Down, type Rules } from '../../core/types';
import { lakes, rules as original, type State as Ride, type Direction } from '../../../entries/fb19c64bf2/src/core/game';
import { advance, start, type Snow } from '../../snow/turn';

const moves: Record<number, Direction> = { [Left]: 'left', [Right]: 'right', [Up]: 'up', [Down]: 'down' };
export type State = Snow & { ride: Ride };
export const rules: Rules<State> = {
  init(seed) {
    const ride = original.start(seed);
    const board = lakes[ride.lake]!;
    return { ...start(ride.lake, ride.position, board.camp, board.rocks, board.flock, ride.left), ride };
  },
  step(s, { mask }) {
    const move = moves[mask];
    if (s.end || !move) return s;
    const ride = original.apply(s.ride, move);
    if (ride === s.ride) return s;
    const waiting = ride.last!.pickup ? s.waiting.filter(cell => cell !== ride.position) : s.waiting;
    const next = advance(s, ride.position, waiting, s.train, ride.last!.delivered > 1);
    next.ride = ride;
    next.end = original.end(ride);
    return next;
  },
};

export const Left = 1, Right = 2, Up = 4, Down = 8, Action = 16, Pointer = 32;
export const hz = 60;
export type Input = { mask: number; x: number; y: number };
export const idle: Input = { mask: 0, x: 0, y: 0 };
export type Sound = 'hit' | 'chain' | 'hurt' | 'beat' | 'kick' | 'snare' | 'jump' | 'pick' | 'win';
export type Ending = { won: boolean; title: string; detail: string };
export interface Round {
  frame: number; // starts at 0, one per tick (or legal turn for snow)
  score: number;
  hits: number; // cumulative positive actions as specified in protocol.json
  special: number; // cumulative signature events
  upgrades?: readonly { skill: string; automatic: boolean }[];
  sound: Sound | null; // only for this tick
  end: Ending | null;
}
export interface Rules<S extends Round = Round> {
  init(seed: number): S;
  step(state: S, input: Input): S;
}
export const opening: Round = { frame: 0, score: 0, hits: 0, special: 0, sound: null, end: null };

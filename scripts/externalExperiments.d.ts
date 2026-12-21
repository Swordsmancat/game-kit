declare module '*experiments/otter-blind/core.mjs' {
  export interface OtterBlindState {
    kind: 'bridge' | 'wave' | 'shell';
    stage: number;
    player: [number, number];
    helper: [number, number];
    goal: [number, number];
    moves: number;
    done: boolean;
    bridge: { wood: string[]; edges: string[] } | null;
    wave: { ttl: number; cells: Record<string, number> } | null;
  }
  export function createGame(kind: 'bridge' | 'wave' | 'shell', stage?: number): OtterBlindState;
  export function stepGame(current: OtterBlindState, direction: 'up' | 'down' | 'left' | 'right'): OtterBlindState;
}

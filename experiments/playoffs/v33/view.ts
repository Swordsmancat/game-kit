import type { Round } from './core/types';

/** 800 × 450 logical pixels, canvas is cleared each frame. Input buttons sit outside it. */
export interface View<S extends Round = Round> {
  goal: string;
  controls: string;
  buttons: readonly { mask: number; label: string }[];
  draw(ctx: CanvasRenderingContext2D, state: S): void;
}
export const palette = { bg: '#101926', ink: '#f4f5ef', muted: '#adbbcd', line: '#33465d', mint: '#52e8c2',
  hot: '#ff7973', gold: '#ffcd64', sky: '#6dbaff', violet: '#bd9cff' };
export function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number,
    size = 20, color = palette.ink, align: CanvasTextAlign = 'center') {
  ctx.font = `bold ${size}px "Microsoft YaHei", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

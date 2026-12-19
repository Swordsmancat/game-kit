import { GRID_SIZE, type ActionPreviewV2, type EnemyUnitV2, type GridPos, type RailBreachV2State } from '../core/types';

export const BOARD_PX = 500;
export const CELL_PX = BOARD_PX / GRID_SIZE;

const PALETTE = {
  bg0: '#1c2128',
  bg1: '#252c35',
  bg2: '#313a46',
  border: '#526072',
  ink: '#f2f5f8',
  ally: '#3a9ad9',
  allyHi: '#74c2f5',
  foe: '#d9534f',
  foeHi: '#f58a87',
  accent: '#f0b429',
  accentHi: '#ffe07d',
  alert: '#e6492d',
  shadow: 'rgba(7, 10, 15, 0.44)',
} as const;

export interface FloatingPop { x: number; y: number; text: string; color: string; ttl: number }

export function cellCenter(p: GridPos): { cx: number; cy: number } {
  return { cx: (p.x + 0.5) * CELL_PX, cy: (p.y + 0.5) * CELL_PX };
}

export function renderV2Board(
  ctx: CanvasRenderingContext2D,
  state: RailBreachV2State,
  preview: ActionPreviewV2 | null,
  hoverCell: GridPos | null,
  pops: readonly FloatingPop[],
  shake: number,
  flashAlpha: number,
  flashColor: string,
): void {
  ctx.save();
  ctx.fillStyle = PALETTE.bg0;
  ctx.fillRect(0, 0, BOARD_PX, BOARD_PX);
  if (shake > 0.2) ctx.translate((Math.sin(shake * 17) * shake) | 0, (Math.cos(shake * 23) * shake) | 0);

  const heatBorder = state.overheat >= 3 ? PALETTE.alert : state.overheat >= 2 ? PALETTE.accent : PALETTE.border;
  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? PALETTE.bg1 : PALETTE.bg2;
      ctx.fillRect(x * CELL_PX + 2, y * CELL_PX + 2, CELL_PX - 4, CELL_PX - 4);
      ctx.strokeStyle = heatBorder;
      ctx.lineWidth = state.overheat >= 3 ? 2 : 1.5;
      ctx.strokeRect(x * CELL_PX + 2, y * CELL_PX + 2, CELL_PX - 4, CELL_PX - 4);
    }
  }

  // Enemy intents (scaled by overheat)
  for (const e of state.enemies) {
    const dmg = e.baseDmg + state.overheat;
    for (const c of e.intentCells) {
      ctx.fillStyle = state.overheat >= 3 ? 'rgba(230, 73, 45, 0.32)' : 'rgba(240, 180, 41, 0.18)';
      ctx.fillRect(c.x * CELL_PX + 4, c.y * CELL_PX + 4, CELL_PX - 8, CELL_PX - 8);
      ctx.fillStyle = PALETTE.accentHi;
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`-${dmg}`, (c.x + 1) * CELL_PX - 8, (c.y + 1) * CELL_PX - 8);
    }
  }

  if (hoverCell) {
    ctx.strokeStyle = PALETTE.accentHi;
    ctx.lineWidth = 3;
    ctx.strokeRect(hoverCell.x * CELL_PX + 4, hoverCell.y * CELL_PX + 4, CELL_PX - 8, CELL_PX - 8);
  }

  if (preview && preview.legal) {
    for (const seg of preview.segments) {
      const a = cellCenter(seg.from);
      const b = cellCenter(seg.to);
      ctx.save();
      ctx.strokeStyle = seg.kind === 'dash' ? PALETTE.allyHi : seg.kind === 'relay' ? PALETTE.accentHi : PALETTE.alert;
      ctx.lineWidth = seg.kind === 'relay' ? 3.5 : 3;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(a.cx, a.cy);
      ctx.lineTo(b.cx, b.cy);
      ctx.stroke();
      ctx.restore();
    }
  }

  const killedSet = new Set(preview?.killedIds ?? []);
  for (const e of state.enemies) drawEnemyV2(ctx, e, killedSet.has(e.id));

  // Player Overclock Striker (glows hotter with overheat)
  const pc = cellCenter({ x: state.playerX, y: state.playerY });
  ctx.fillStyle = PALETTE.shadow;
  ctx.beginPath();
  ctx.ellipse(pc.cx, pc.cy + 26, 25, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = state.overheat >= 3 ? PALETTE.alert : state.overheat >= 2 ? PALETTE.accent : PALETTE.ally;
  ctx.strokeStyle = state.empowered ? PALETTE.accentHi : PALETTE.allyHi;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(pc.cx, pc.cy - 26);
  ctx.lineTo(pc.cx + 24, pc.cy);
  ctx.lineTo(pc.cx, pc.cy + 24);
  ctx.lineTo(pc.cx - 24, pc.cy);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '700 12px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`HP ${state.hull}`, pc.cx, pc.cy + 36);

  for (const pop of pops) {
    ctx.fillStyle = pop.color;
    ctx.font = '800 15px "Space Grotesk", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(pop.text, pop.x, pop.y);
  }
  if (flashAlpha > 0.01) {
    ctx.fillStyle = flashColor;
    ctx.globalAlpha = Math.min(0.28, flashAlpha);
    ctx.fillRect(0, 0, BOARD_PX, BOARD_PX);
  }
  ctx.restore();
}

function drawEnemyV2(ctx: CanvasRenderingContext2D, e: EnemyUnitV2, willDie: boolean): void {
  const { cx, cy } = cellCenter({ x: e.x, y: e.y });
  ctx.fillStyle = PALETTE.shadow;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 24, 23, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineWidth = 2.5;
  if (e.role === 'anchor') {
    ctx.fillStyle = '#4a3d28';
    ctx.strokeStyle = PALETTE.accentHi;
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (e.role === 'laser') {
    ctx.fillStyle = PALETTE.alert;
    ctx.strokeStyle = PALETTE.accentHi;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 24);
    ctx.lineTo(cx + 22, cy + 18);
    ctx.lineTo(cx - 22, cy + 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = PALETTE.foe;
    ctx.strokeStyle = PALETTE.foeHi;
    ctx.beginPath();
    ctx.roundRect(cx - 20, cy - 20, 40, 38, 6);
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = PALETTE.ink;
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(e.role === 'anchor' ? '热导' : e.role === 'laser' ? '激光' : '推土', cx, cy - 2);
  ctx.fillText(`${e.hp}/${e.maxHp}`, cx, cy + 14);

  if (willDie) {
    ctx.fillStyle = '#1c2128';
    ctx.strokeStyle = PALETTE.alert;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx + 22, cy - 22, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.accentHi;
    ctx.font = '800 12px sans-serif';
    ctx.fillText('☠', cx + 22, cy - 18);
  }
}

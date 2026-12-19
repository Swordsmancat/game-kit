import { GRID_SIZE, type ActionPreviewV1, type EnemyUnit, type GridPos, type RailBreachV1State } from '../core/types';

export const BOARD_PX = 500;
export const CELL_PX = BOARD_PX / GRID_SIZE;

const PALETTE = {
  bg0: '#1c2128',
  bg1: '#252c35',
  bg2: '#313a46',
  border: '#526072',
  ink: '#f2f5f8',
  muted: '#b9c5d3',
  ally: '#3a9ad9',
  allyHi: '#74c2f5',
  foe: '#d9534f',
  foeHi: '#f58a87',
  accent: '#f0b429',
  accentHi: '#ffe07d',
  alert: '#e6492d',
  shadow: 'rgba(7, 10, 15, 0.44)',
} as const;

export interface FloatingPop {
  x: number;
  y: number;
  text: string;
  color: string;
  ttl: number;
}

export function cellCenter(p: GridPos): { cx: number; cy: number } {
  return { cx: (p.x + 0.5) * CELL_PX, cy: (p.y + 0.5) * CELL_PX };
}

export function renderV1Board(
  ctx: CanvasRenderingContext2D,
  state: RailBreachV1State,
  preview: ActionPreviewV1 | null,
  hoverCell: GridPos | null,
  pops: readonly FloatingPop[],
  shake: number,
  flashAlpha: number,
  flashColor: string,
): void {
  ctx.save();
  ctx.fillStyle = PALETTE.bg0;
  ctx.fillRect(0, 0, BOARD_PX, BOARD_PX);

  if (shake > 0.2) {
    ctx.translate((Math.sin(shake * 17) * shake) | 0, (Math.cos(shake * 23) * shake) | 0);
  }

  // 5x5 tactical tiles
  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? PALETTE.bg1 : PALETTE.bg2;
      ctx.fillRect(x * CELL_PX + 2, y * CELL_PX + 2, CELL_PX - 4, CELL_PX - 4);
      ctx.strokeStyle = PALETTE.border;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x * CELL_PX + 2, y * CELL_PX + 2, CELL_PX - 4, CELL_PX - 4);
    }
  }

  // 100% transparent enemy attack intents
  for (const e of state.enemies) {
    for (const c of e.intentCells) {
      ctx.fillStyle = e.role === 'laser' ? 'rgba(230, 73, 45, 0.24)' : 'rgba(240, 180, 41, 0.16)';
      ctx.fillRect(c.x * CELL_PX + 4, c.y * CELL_PX + 4, CELL_PX - 8, CELL_PX - 8);
    }
    if (e.role === 'laser' && e.intentCells.length > 0) {
      const from = cellCenter({ x: e.x, y: e.y });
      const to = cellCenter(e.intentCells[e.intentCells.length - 1]!);
      ctx.save();
      ctx.strokeStyle = PALETTE.alert;
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(from.cx, from.cy);
      ctx.lineTo(to.cx, to.cy);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Hover cell highlight
  if (hoverCell) {
    ctx.strokeStyle = PALETTE.accentHi;
    ctx.lineWidth = 3;
    ctx.strokeRect(hoverCell.x * CELL_PX + 4, hoverCell.y * CELL_PX + 4, CELL_PX - 8, CELL_PX - 8);
  }

  // Live preview trajectories
  if (preview && preview.legal) {
    for (const seg of preview.segments) {
      const a = cellCenter(seg.from);
      const b = cellCenter(seg.to);
      ctx.save();
      ctx.strokeStyle =
        seg.kind === 'dash'
          ? PALETTE.allyHi
          : seg.kind === 'laser'
            ? PALETTE.alert
            : PALETTE.accentHi;
      ctx.lineWidth = seg.kind === 'ricochet' ? 4 : 3;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(a.cx, a.cy);
      ctx.lineTo(b.cx, b.cy);
      ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath();
      ctx.arc(b.cx, b.cy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  const killedSet = new Set(preview?.killedIds ?? []);

  // Draw enemies with distinct silhouettes + contact shadows
  for (const e of state.enemies) {
    drawEnemy(ctx, e, killedSet.has(e.id));
  }

  // Draw player Heavy Rammer (armored wedge)
  const pc = cellCenter({ x: state.playerX, y: state.playerY });
  ctx.fillStyle = PALETTE.shadow;
  ctx.beginPath();
  ctx.ellipse(pc.cx, pc.cy + 26, 26, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.ally;
  ctx.strokeStyle = PALETTE.allyHi;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(pc.cx, pc.cy - 28);
  ctx.lineTo(pc.cx + 26, pc.cy + 16);
  ctx.lineTo(pc.cx, pc.cy + 8);
  ctx.lineTo(pc.cx - 26, pc.cy + 16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = PALETTE.ink;
  ctx.font = '700 12px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`HP ${state.hull}`, pc.cx, pc.cy + 34);

  // Floating damage / chain pops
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

function drawEnemy(ctx: CanvasRenderingContext2D, e: EnemyUnit, willDie: boolean): void {
  const { cx, cy } = cellCenter({ x: e.x, y: e.y });
  // Contact shadow
  ctx.fillStyle = PALETTE.shadow;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 25, 24, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineWidth = 2.5;
  if (e.role === 'laser') {
    ctx.fillStyle = PALETTE.alert;
    ctx.strokeStyle = PALETTE.accentHi;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 26);
    ctx.lineTo(cx + 24, cy);
    ctx.lineTo(cx, cy + 22);
    ctx.lineTo(cx - 24, cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (e.role === 'shield') {
    ctx.fillStyle = '#3b4a62';
    ctx.strokeStyle = e.shield > 0 ? PALETTE.accentHi : PALETTE.foeHi;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const px = cx + Math.cos(a) * 24;
      const py = cy + Math.sin(a) * 24;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = PALETTE.foe;
    ctx.strokeStyle = PALETTE.foeHi;
    ctx.beginPath();
    ctx.roundRect(cx - 21, cy - 20, 42, 38, 6);
    ctx.fill();
    ctx.stroke();
  }

  // Role tag + HP
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  const label = e.role === 'laser' ? '激光' : e.role === 'shield' ? (e.shield > 0 ? '护盾' : '破盾') : '推土';
  ctx.fillText(label, cx, cy - 2);
  ctx.fillText(`${e.hp}/${e.maxHp}`, cx, cy + 14);

  // Lethal skull indicator from previewAction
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

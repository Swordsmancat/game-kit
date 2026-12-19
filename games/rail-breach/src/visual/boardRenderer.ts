import { computeBoardAffordances } from '../core/railBreach';
import { GRID_SIZE, type ActionPreview, type Dir, type EnemyUnit, type GridPos, type RailBreachState } from '../core/types';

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

export interface ActiveVfx {
  readonly kind: 'shockwave' | 'laser';
  readonly from: GridPos;
  readonly cells?: readonly GridPos[];
  ttl: number;
  readonly maxTtl: number;
}

export interface RenderOverrides {
  readonly playerPos?: { readonly x: number; readonly y: number };
  readonly enemyPositions?: ReadonlyMap<number, { readonly x: number; readonly y: number }>;
  readonly hiddenEnemyIds?: ReadonlySet<number>;
  readonly isAnimating?: boolean;
  readonly pullMode?: boolean;
}

export function cellCenter(p: GridPos): { cx: number; cy: number } {
  return { cx: (p.x + 0.5) * CELL_PX, cy: (p.y + 0.5) * CELL_PX };
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width: number,
  dashed = false,
): void {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const head = Math.max(9, width * 3);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  if (dashed) ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function dirArrowGlyph(dir: Dir): string {
  return dir === 'right' ? '▶' : dir === 'left' ? '◀' : dir === 'up' ? '▲' : '▼';
}

export function renderRailBoard(
  ctx: CanvasRenderingContext2D,
  state: RailBreachState,
  preview: ActionPreview | null,
  hoverCell: GridPos | null,
  pops: readonly FloatingPop[],
  vfxList: readonly ActiveVfx[],
  shake: number,
  flashAlpha: number,
  flashColor: string,
  animTime: number,
  overrides: RenderOverrides = {},
): void {
  ctx.save();
  ctx.fillStyle = PALETTE.bg0;
  ctx.fillRect(0, 0, BOARD_PX, BOARD_PX);

  if (shake > 0.2) {
    ctx.translate((Math.sin(shake * 17) * shake) | 0, (Math.cos(shake * 23) * shake) | 0);
  }

  const pulse = 0.5 + 0.5 * Math.sin(animTime * 5.2);
  const aff = overrides.isAnimating ? null : computeBoardAffordances(state);

  // 1. 5x5 tactical tiles
  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? PALETTE.bg1 : PALETTE.bg2;
      ctx.fillRect(x * CELL_PX + 2, y * CELL_PX + 2, CELL_PX - 4, CELL_PX - 4);
      ctx.strokeStyle = PALETTE.border;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x * CELL_PX + 2, y * CELL_PX + 2, CELL_PX - 4, CELL_PX - 4);
    }
  }

  // 2. Always-on Move affordances (subtle cyan step markers)
  if (aff && !overrides.pullMode) {
    for (const c of aff.moveCells) {
      const { cx, cy } = cellCenter(c);
      ctx.fillStyle = 'rgba(58, 154, 217, 0.14)';
      ctx.fillRect(c.x * CELL_PX + 5, c.y * CELL_PX + 5, CELL_PX - 10, CELL_PX - 10);
      ctx.fillStyle = 'rgba(116, 194, 245, 0.72)';
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. 100% transparent enemy attack intents with directional arrows + damage badges
  if (!overrides.isAnimating) {
    for (const e of state.enemies) {
      if (overrides.hiddenEnemyIds?.has(e.id)) continue;
      for (const c of e.intentCells) {
        ctx.fillStyle = e.role === 'laser' ? 'rgba(230, 73, 45, 0.25)' : 'rgba(240, 180, 41, 0.18)';
        ctx.fillRect(c.x * CELL_PX + 4, c.y * CELL_PX + 4, CELL_PX - 8, CELL_PX - 8);
      }
      if (e.intentCells.length > 0) {
        const from = cellCenter({ x: e.x, y: e.y });
        const last = e.intentCells[e.intentCells.length - 1]!;
        const to = cellCenter(last);
        if (e.role === 'laser') {
          drawArrow(ctx, from.cx, from.cy, to.cx, to.cy, PALETTE.alert, 3, true);
        } else {
          const mx = from.cx + (to.cx - from.cx) * 0.72;
          const my = from.cy + (to.cy - from.cy) * 0.72;
          drawArrow(ctx, from.cx + (to.cx - from.cx) * 0.28, from.cy + (to.cy - from.cy) * 0.28, mx, my, 'rgba(240, 180, 41, 0.85)', 2.5, false);
        }
        // Small damage badge on bottom-right of first threatened tile
        const badgeCell = e.intentCells[0]!;
        ctx.fillStyle = e.role === 'laser' ? PALETTE.alert : '#c98a18';
        ctx.font = '800 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`-${e.intentDmg}`, (badgeCell.x + 1) * CELL_PX - 7, (badgeCell.y + 1) * CELL_PX - 7);
      }
    }
  }

  // 4. Always-on Ram target highlights (pulsing amber frame + direction glyph)
  const ramTargetIds = new Map<number, Dir>();
  if (aff && !overrides.pullMode) {
    for (const r of aff.ramTargets) {
      ramTargetIds.set(r.enemy.id, r.dir);
      ctx.save();
      ctx.strokeStyle = PALETTE.accent;
      ctx.globalAlpha = 0.55 + pulse * 0.45;
      ctx.lineWidth = 3;
      ctx.strokeRect(r.enemy.x * CELL_PX + 4, r.enemy.y * CELL_PX + 4, CELL_PX - 8, CELL_PX - 8);
      ctx.restore();
    }
  }
  // Pull mode highlights
  if (aff && overrides.pullMode) {
    for (const e of aff.pullTargets) {
      ctx.save();
      ctx.strokeStyle = PALETTE.allyHi;
      ctx.lineWidth = 3;
      ctx.strokeRect(e.x * CELL_PX + 4, e.y * CELL_PX + 4, CELL_PX - 8, CELL_PX - 8);
      ctx.restore();
    }
  }

  // 5. Hover cell highlight + live preview trajectories
  if (hoverCell && !overrides.isAnimating) {
    ctx.strokeStyle = PALETTE.accentHi;
    ctx.lineWidth = 3;
    ctx.strokeRect(hoverCell.x * CELL_PX + 3, hoverCell.y * CELL_PX + 3, CELL_PX - 6, CELL_PX - 6);
  }

  if (preview && preview.legal && !overrides.isAnimating) {
    for (const seg of preview.segments) {
      const a = cellCenter(seg.from);
      const b = cellCenter(seg.to);
      const col =
        seg.kind === 'dash'
          ? PALETTE.allyHi
          : seg.kind === 'laser'
            ? PALETTE.alert
            : PALETTE.accentHi;
      drawArrow(ctx, a.cx, a.cy, b.cx, b.cy, col, seg.kind === 'ricochet' ? 4 : 3, seg.kind !== 'dash');
    }
    // Ghost player destination outline
    if (preview.playerEndPos.x !== state.playerX || preview.playerEndPos.y !== state.playerY) {
      const gp = cellCenter(preview.playerEndPos);
      ctx.save();
      ctx.strokeStyle = PALETTE.allyHi;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(gp.cx, gp.cy, 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 6. Active playback VFX (laser beam flash / expanding shockwave ring)
  for (const v of vfxList) {
    const ratio = Math.max(0, v.ttl / v.maxTtl);
    if (v.kind === 'shockwave') {
      const c = cellCenter(v.from);
      ctx.save();
      ctx.strokeStyle = PALETTE.accentHi;
      ctx.lineWidth = 4 * ratio;
      ctx.globalAlpha = ratio;
      ctx.beginPath();
      ctx.arc(c.cx, c.cy, (1 - ratio) * CELL_PX * 1.45 + 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (v.kind === 'laser' && v.cells && v.cells.length > 0) {
      const a = cellCenter(v.from);
      const b = cellCenter(v.cells[v.cells.length - 1]!);
      ctx.save();
      ctx.strokeStyle = PALETTE.alert;
      ctx.lineWidth = 14 * ratio;
      ctx.globalAlpha = ratio * 0.85;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.cx, a.cy);
      ctx.lineTo(b.cx, b.cy);
      ctx.stroke();
      ctx.strokeStyle = '#fff5d6';
      ctx.lineWidth = 4 * ratio;
      ctx.stroke();
      ctx.restore();
    }
  }

  // 7. Draw enemies with distinct silhouettes + contact shadows
  const killedSet = new Set(overrides.isAnimating ? [] : (preview?.killedIds ?? []));
  for (const e of state.enemies) {
    if (overrides.hiddenEnemyIds?.has(e.id)) continue;
    const pos = overrides.enemyPositions?.get(e.id) ?? { x: e.x, y: e.y };
    drawEnemy(ctx, e, pos, killedSet.has(e.id), ramTargetIds.get(e.id));
  }

  // 8. Draw player Heavy Rammer
  const pPos = overrides.playerPos ?? { x: state.playerX, y: state.playerY };
  const pc = { cx: (pPos.x + 0.5) * CELL_PX, cy: (pPos.y + 0.5) * CELL_PX };
  if (aff?.playerInDanger) {
    ctx.save();
    ctx.strokeStyle = PALETTE.alert;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.5 + pulse * 0.5;
    ctx.beginPath();
    ctx.arc(pc.cx, pc.cy, 33, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = PALETTE.shadow;
  ctx.beginPath();
  ctx.ellipse(pc.cx, pc.cy + 26, 26, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.ally;
  ctx.strokeStyle = PALETTE.allyHi;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(pc.cx, pc.cy - 27);
  ctx.lineTo(pc.cx + 25, pc.cy + 15);
  ctx.lineTo(pc.cx, pc.cy + 7);
  ctx.lineTo(pc.cx - 25, pc.cy + 15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = PALETTE.ink;
  ctx.font = '800 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('你', pc.cx, pc.cy - 3);
  ctx.fillText(`HP ${state.hull}`, pc.cx, pc.cy + 34);

  // 9. Preview impact callout pills (撞墙 -2 / 连撞 -2 / 激光友伤 -3)
  if (preview && preview.legal && !overrides.isAnimating) {
    for (const imp of preview.impacts) {
      const c = cellCenter(imp.at);
      ctx.fillStyle = 'rgba(28, 33, 40, 0.92)';
      ctx.strokeStyle = imp.kind === 'laser' ? PALETTE.alert : PALETTE.accentHi;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(c.cx - 32, c.cy - 44, 64, 18, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PALETTE.accentHi;
      ctx.font = '800 10px "Inter", "Noto Sans SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(imp.label, c.cx, c.cy - 31);
    }
  }

  // 10. Floating damage / chain pops
  for (const pop of pops) {
    ctx.fillStyle = pop.color;
    ctx.font = '800 15px "Space Grotesk", "Noto Sans SC", sans-serif';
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

function drawEnemy(
  ctx: CanvasRenderingContext2D,
  e: EnemyUnit,
  pos: { readonly x: number; readonly y: number },
  willDie: boolean,
  ramDir?: Dir,
): void {
  const cx = (pos.x + 0.5) * CELL_PX;
  const cy = (pos.y + 0.5) * CELL_PX;

  ctx.fillStyle = PALETTE.shadow;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 25, 24, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineWidth = 2.5;
  if (e.role === 'laser') {
    ctx.fillStyle = PALETTE.alert;
    ctx.strokeStyle = PALETTE.accentHi;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 25);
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

  ctx.fillStyle = PALETTE.ink;
  ctx.font = '700 11px "JetBrains Mono", "Noto Sans SC", sans-serif';
  ctx.textAlign = 'center';
  const label = e.role === 'laser' ? '激光' : e.role === 'shield' ? (e.shield > 0 ? '护盾' : '破盾') : '推土';
  ctx.fillText(label, cx, cy - 2);
  ctx.fillText(`${e.hp}/${e.maxHp}`, cx, cy + 14);

  // Ram affordance tag (top-left) when directly rammable
  if (ramDir && !willDie) {
    ctx.fillStyle = PALETTE.accent;
    ctx.beginPath();
    ctx.roundRect(cx - 38, cy - 38, 34, 17, 4);
    ctx.fill();
    ctx.fillStyle = '#1c2128';
    ctx.font = '800 10px "Noto Sans SC", sans-serif';
    ctx.fillText(`${dirArrowGlyph(ramDir)}撞`, cx - 21, cy - 26);
  }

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

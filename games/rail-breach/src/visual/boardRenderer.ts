import { computeBoardAffordances } from '../core/railBreach';
import { GRID_SIZE, type ActionPreview, type Dir, type EnemyUnit, type GridPos, type RailBreachState } from '../core/types';
import type { BoardVisualTheme } from './themeAdapter';

export const BOARD_PX = 500;
export const CELL_PX = BOARD_PX / GRID_SIZE;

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

const grainCache = new Map<string, CanvasPattern | null>();

function getGrainPattern(ctx: CanvasRenderingContext2D, theme: BoardVisualTheme): CanvasPattern | null {
  if (grainCache.has(theme.id)) return grainCache.get(theme.id) ?? null;
  if (typeof document === 'undefined') return null;
  const tile = document.createElement('canvas');
  tile.width = 64;
  tile.height = 64;
  const g = tile.getContext('2d');
  if (!g) return null;
  // Deterministic micro-grain: brushed metal lines for foundry, woven felt dots for sandtable
  let seed = theme.id === 'rail-foundry' ? 1337 : 7331;
  const next = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  for (let y = 0; y < 64; y += 2) {
    for (let x = 0; x < 64; x += 2) {
      const v = next();
      if (v > 0.52) {
        g.fillStyle = v > 0.78 ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.45)';
        if (theme.id === 'rail-foundry') {
          g.fillRect(x, y, 6, 1);
        } else {
          g.fillRect(x, y, 2, 2);
        }
      }
    }
  }
  const pat = ctx.createPattern(tile, 'repeat');
  grainCache.set(theme.id, pat);
  return pat;
}

export function cellCenter(p: GridPos): { cx: number; cy: number } {
  return { cx: (p.x + 0.5) * CELL_PX, cy: (p.y + 0.5) * CELL_PX };
}

function shadowOffset(deg: number): { dx: number; dy: number } {
  const rad = ((deg + 180) * Math.PI) / 180;
  return { dx: Math.cos(rad) * 5, dy: Math.sin(rad) * 5 + 22 };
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
  theme: BoardVisualTheme,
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
  ctx.fillStyle = theme.bgOuter;
  ctx.fillRect(0, 0, BOARD_PX, BOARD_PX);

  if (shake > 0.2) {
    ctx.translate((Math.sin(shake * 17) * shake) | 0, (Math.cos(shake * 23) * shake) | 0);
  }

  const pulse = 0.5 + 0.5 * Math.sin(animTime * 5.2);
  const aff = overrides.isAnimating ? null : computeBoardAffordances(state);
  const shOff = shadowOffset(theme.lightDirectionDeg);

  // 1. 60% Ground: recessed tactical tiles + subtle rail/sandtable grooves
  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      const tx = x * CELL_PX + 3;
      const ty = y * CELL_PX + 3;
      const ts = CELL_PX - 6;
      ctx.fillStyle = (x + y) % 2 === 0 ? theme.tileEven : theme.tileOdd;
      ctx.fillRect(tx, ty, ts, ts);

      // Subtle recessed rail track or brass sandtable corner ticks
      ctx.save();
      ctx.strokeStyle = theme.tileBorder;
      ctx.globalAlpha = theme.id === 'rail-foundry' ? 0.55 : 0.45;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(tx, ty, ts, ts);
      if (theme.id === 'rail-foundry') {
        ctx.globalAlpha = 0.16;
        ctx.strokeStyle = theme.tileRail;
        ctx.beginPath();
        ctx.moveTo(tx + 12, ty + ts * 0.5);
        ctx.lineTo(tx + ts - 12, ty + ts * 0.5);
        ctx.moveTo(tx + ts * 0.5, ty + 12);
        ctx.lineTo(tx + ts * 0.5, ty + ts - 12);
        ctx.stroke();
      } else {
        ctx.globalAlpha = 0.28;
        ctx.strokeStyle = theme.tileRail;
        ctx.beginPath();
        ctx.moveTo(tx + 4, ty + 11);
        ctx.lineTo(tx + 4, ty + 4);
        ctx.lineTo(tx + 11, ty + 4);
        ctx.moveTo(tx + ts - 11, ty + ts - 4);
        ctx.lineTo(tx + ts - 4, ty + ts - 4);
        ctx.lineTo(tx + ts - 4, ty + ts - 11);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // Micro-grain surface texture overlay
  const grain = getGrainPattern(ctx, theme);
  if (grain) {
    ctx.save();
    ctx.globalAlpha = theme.grainAlpha;
    ctx.fillStyle = grain;
    ctx.fillRect(0, 0, BOARD_PX, BOARD_PX);
    ctx.restore();
  }

  // 2. Always-on Move affordances (subtle step markers)
  if (aff && !overrides.pullMode) {
    for (const c of aff.moveCells) {
      const { cx, cy } = cellCenter(c);
      ctx.save();
      ctx.fillStyle = theme.ally;
      ctx.globalAlpha = 0.11;
      ctx.fillRect(c.x * CELL_PX + 6, c.y * CELL_PX + 6, CELL_PX - 12, CELL_PX - 12);
      ctx.globalAlpha = 0.78;
      ctx.fillStyle = theme.allyHi;
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 3. 100% transparent enemy attack intents with directional arrows + damage badges
  if (!overrides.isAnimating) {
    for (const e of state.enemies) {
      if (overrides.hiddenEnemyIds?.has(e.id)) continue;
      for (const c of e.intentCells) {
        ctx.save();
        ctx.fillStyle = e.role === 'laser' ? theme.alert : theme.accent;
        ctx.globalAlpha = e.role === 'laser' ? 0.2 : 0.14;
        ctx.fillRect(c.x * CELL_PX + 5, c.y * CELL_PX + 5, CELL_PX - 10, CELL_PX - 10);
        ctx.restore();
      }
      if (e.intentCells.length > 0) {
        const from = cellCenter({ x: e.x, y: e.y });
        const last = e.intentCells[e.intentCells.length - 1]!;
        const to = cellCenter(last);
        if (e.role === 'laser') {
          drawArrow(ctx, from.cx, from.cy, to.cx, to.cy, theme.alertHi, 3, true);
        } else {
          const mx = from.cx + (to.cx - from.cx) * 0.72;
          const my = from.cy + (to.cy - from.cy) * 0.72;
          drawArrow(
            ctx,
            from.cx + (to.cx - from.cx) * 0.28,
            from.cy + (to.cy - from.cy) * 0.28,
            mx,
            my,
            theme.accent,
            2.5,
            false,
          );
        }
        const badgeCell = e.intentCells[0]!;
        ctx.fillStyle = e.role === 'laser' ? theme.alertHi : theme.accentHi;
        ctx.font = '800 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`-${e.intentDmg}`, (badgeCell.x + 1) * CELL_PX - 7, (badgeCell.y + 1) * CELL_PX - 8);
      }
    }
  }

  // 4. Always-on Ram target highlights
  const ramTargetIds = new Map<number, Dir>();
  if (aff && !overrides.pullMode) {
    for (const r of aff.ramTargets) {
      ramTargetIds.set(r.enemy.id, r.dir);
      ctx.save();
      ctx.strokeStyle = theme.accent;
      ctx.globalAlpha = 0.58 + pulse * 0.42;
      ctx.lineWidth = 3;
      ctx.strokeRect(r.enemy.x * CELL_PX + 5, r.enemy.y * CELL_PX + 5, CELL_PX - 10, CELL_PX - 10);
      ctx.restore();
    }
  }
  if (aff && overrides.pullMode) {
    for (const e of aff.pullTargets) {
      ctx.save();
      ctx.strokeStyle = theme.allyHi;
      ctx.lineWidth = 3;
      ctx.strokeRect(e.x * CELL_PX + 5, e.y * CELL_PX + 5, CELL_PX - 10, CELL_PX - 10);
      ctx.restore();
    }
  }

  // 5. Hover cell highlight + live preview trajectories
  if (hoverCell && !overrides.isAnimating) {
    ctx.strokeStyle = theme.accentHi;
    ctx.lineWidth = 3;
    ctx.strokeRect(hoverCell.x * CELL_PX + 4, hoverCell.y * CELL_PX + 4, CELL_PX - 8, CELL_PX - 8);
  }

  if (preview && preview.legal && !overrides.isAnimating) {
    for (const seg of preview.segments) {
      const a = cellCenter(seg.from);
      const b = cellCenter(seg.to);
      const col = seg.kind === 'dash' ? theme.allyHi : seg.kind === 'laser' ? theme.alertHi : theme.accentHi;
      drawArrow(ctx, a.cx, a.cy, b.cx, b.cy, col, seg.kind === 'ricochet' ? 4 : 3, seg.kind !== 'dash');
    }
    if (preview.playerEndPos.x !== state.playerX || preview.playerEndPos.y !== state.playerY) {
      const gp = cellCenter(preview.playerEndPos);
      ctx.save();
      ctx.strokeStyle = theme.allyHi;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(gp.cx, gp.cy, 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 6. Active playback VFX
  for (const v of vfxList) {
    const ratio = Math.max(0, v.ttl / v.maxTtl);
    if (v.kind === 'shockwave') {
      const c = cellCenter(v.from);
      ctx.save();
      ctx.strokeStyle = theme.accentHi;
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
      ctx.strokeStyle = theme.alert;
      ctx.lineWidth = 14 * ratio;
      ctx.globalAlpha = ratio * 0.85;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.cx, a.cy);
      ctx.lineTo(b.cx, b.cy);
      ctx.stroke();
      ctx.strokeStyle = theme.accentHi;
      ctx.lineWidth = 4 * ratio;
      ctx.stroke();
      ctx.restore();
    }
  }

  // 7. 30% Interactive Enemies with directional contact shadows & high-contrast silhouettes
  const killedSet = new Set(overrides.isAnimating ? [] : (preview?.killedIds ?? []));
  for (const e of state.enemies) {
    if (overrides.hiddenEnemyIds?.has(e.id)) continue;
    const pos = overrides.enemyPositions?.get(e.id) ?? { x: e.x, y: e.y };
    drawEnemy(ctx, theme, shOff, e, pos, killedSet.has(e.id), ramTargetIds.get(e.id));
  }

  // 8. 30% Interactive Player Heavy Rammer
  const pPos = overrides.playerPos ?? { x: state.playerX, y: state.playerY };
  const pc = { cx: (pPos.x + 0.5) * CELL_PX, cy: (pPos.y + 0.5) * CELL_PX };
  if (aff?.playerInDanger) {
    ctx.save();
    ctx.strokeStyle = theme.alertHi;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.55 + pulse * 0.45;
    ctx.beginPath();
    ctx.arc(pc.cx, pc.cy, 33, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = theme.shadowRgba;
  ctx.beginPath();
  ctx.ellipse(pc.cx + shOff.dx, pc.cy + shOff.dy, 27, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Heavy Rammer chassis + top specular highlight
  ctx.fillStyle = theme.ally;
  ctx.strokeStyle = theme.allyHi;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(pc.cx, pc.cy - 27);
  ctx.lineTo(pc.cx + 25, pc.cy + 14);
  ctx.lineTo(pc.cx, pc.cy + 7);
  ctx.lineTo(pc.cx - 25, pc.cy + 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = theme.allyHi;
  ctx.beginPath();
  ctx.moveTo(pc.cx, pc.cy - 20);
  ctx.lineTo(pc.cx + 12, pc.cy + 4);
  ctx.lineTo(pc.cx - 12, pc.cy + 4);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = theme.inkDark;
  ctx.font = '800 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('你', pc.cx, pc.cy + 1);
  ctx.fillStyle = theme.ink;
  ctx.fillText(`HP ${state.hull}`, pc.cx, pc.cy + 34);

  // 9. Preview impact callout pills
  if (preview && preview.legal && !overrides.isAnimating) {
    for (const imp of preview.impacts) {
      const c = cellCenter(imp.at);
      ctx.fillStyle = theme.bgOuter;
      ctx.strokeStyle = imp.kind === 'laser' ? theme.alertHi : theme.accentHi;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(c.cx - 32, c.cy - 44, 64, 18, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = theme.accentHi;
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

  // 11. Subtle radial edge vignette from atmosphere tokens
  const vig = ctx.createRadialGradient(BOARD_PX / 2, BOARD_PX / 2, BOARD_PX * 0.36, BOARD_PX / 2, BOARD_PX / 2, BOARD_PX * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, theme.vignetteRgba);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, BOARD_PX, BOARD_PX);

  if (flashAlpha > 0.01) {
    ctx.fillStyle = flashColor;
    ctx.globalAlpha = Math.min(0.28, flashAlpha);
    ctx.fillRect(0, 0, BOARD_PX, BOARD_PX);
  }
  ctx.restore();
}

function drawEnemy(
  ctx: CanvasRenderingContext2D,
  theme: BoardVisualTheme,
  shOff: { readonly dx: number; readonly dy: number },
  e: EnemyUnit,
  pos: { readonly x: number; readonly y: number },
  willDie: boolean,
  ramDir?: Dir,
): void {
  const cx = (pos.x + 0.5) * CELL_PX;
  const cy = (pos.y + 0.5) * CELL_PX;

  // Directional contact shadow
  ctx.fillStyle = theme.shadowRgba;
  ctx.beginPath();
  ctx.ellipse(cx + shOff.dx, cy + shOff.dy, 25, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineWidth = 2.5;
  if (e.role === 'laser') {
    ctx.fillStyle = theme.alert;
    ctx.strokeStyle = theme.accentHi;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 25);
    ctx.lineTo(cx + 24, cy);
    ctx.lineTo(cx, cy + 22);
    ctx.lineTo(cx - 24, cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Bright emitter core
    ctx.fillStyle = theme.accentHi;
    ctx.beginPath();
    ctx.arc(cx, cy - 11, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (e.role === 'shield') {
    ctx.fillStyle = theme.shieldBody;
    ctx.strokeStyle = e.shield > 0 ? theme.accentHi : theme.foeHi;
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
    ctx.fillStyle = theme.foe;
    ctx.strokeStyle = theme.foeHi;
    ctx.beginPath();
    ctx.roundRect(cx - 21, cy - 20, 42, 38, theme.id === 'rail-foundry' ? 4 : 8);
    ctx.fill();
    ctx.stroke();
    // Top specular band for crisp value separation
    ctx.fillStyle = theme.foeHi;
    ctx.fillRect(cx - 15, cy - 16, 30, 5);
  }

  const textColor = e.role === 'shield' && theme.id === 'brass-sandtable' ? theme.inkDark : theme.ink;
  ctx.fillStyle = textColor;
  ctx.font = '800 11px "JetBrains Mono", "Noto Sans SC", sans-serif';
  ctx.textAlign = 'center';
  const label = e.role === 'laser' ? '激光' : e.role === 'shield' ? (e.shield > 0 ? '护盾' : '破盾') : '推土';
  ctx.fillText(label, cx, cy - 1);
  ctx.fillText(`${e.hp}/${e.maxHp}`, cx, cy + 14);

  if (ramDir && !willDie) {
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.roundRect(cx - 38, cy - 38, 34, 17, 4);
    ctx.fill();
    ctx.fillStyle = theme.inkDark;
    ctx.font = '800 10px "Noto Sans SC", sans-serif';
    ctx.fillText(`${dirArrowGlyph(ramDir)}撞`, cx - 21, cy - 26);
  }

  if (willDie) {
    ctx.fillStyle = theme.bgOuter;
    ctx.strokeStyle = theme.alertHi;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx + 22, cy - 22, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = theme.accentHi;
    ctx.font = '800 12px sans-serif';
    ctx.fillText('☠', cx + 22, cy - 18);
  }
}

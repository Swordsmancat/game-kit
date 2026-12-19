import { computeBoardAffordances } from '../core/railBreach';
import { GRID_SIZE, type ActionPreview, type Dir, type EnemyUnit, type GridPos, type RailBreachState } from '../core/types';
import { BRASS_THEME, type BoardVisualTheme } from './themeAdapter';

export const BOARD_PX = 500;
export const CELL_PX = BOARD_PX / GRID_SIZE;

export interface FloatingPop {
  x: number;
  y: number;
  text: string;
  color: string;
  ttl: number;
  scale?: number;
}

export interface ActiveVfx {
  readonly kind: 'shockwave' | 'laser' | 'impact_ring';
  readonly from: GridPos;
  readonly cells?: readonly GridPos[];
  ttl: number;
  readonly maxTtl: number;
}

export interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  ttl: number;
  maxTtl: number;
}

export interface RenderOverrides {
  readonly playerPos?: { readonly x: number; readonly y: number };
  readonly enemyPositions?: ReadonlyMap<number, { readonly x: number; readonly y: number }>;
  readonly hiddenEnemyIds?: ReadonlySet<number>;
  readonly flashEnemyIds?: ReadonlySet<number>;
  readonly playerFlash?: boolean;
  readonly playerSquash?: number;
  readonly isAnimating?: boolean;
  readonly pullMode?: boolean;
}

let cachedGrain: CanvasPattern | null | undefined;

function getFeltGrain(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (cachedGrain !== undefined) return cachedGrain;
  if (typeof document === 'undefined') return null;
  const tile = document.createElement('canvas');
  tile.width = 64;
  tile.height = 64;
  const g = tile.getContext('2d');
  if (!g) return null;
  let seed = 7331;
  const next = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  for (let y = 0; y < 64; y += 2) {
    for (let x = 0; x < 64; x += 2) {
      const v = next();
      if (v > 0.5) {
        g.fillStyle = v > 0.78 ? 'rgba(255,250,235,0.52)' : 'rgba(0,0,0,0.45)';
        g.fillRect(x, y, 2, 2);
      }
    }
  }
  cachedGrain = ctx.createPattern(tile, 'repeat');
  return cachedGrain;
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

const COL_LABELS = ['A', 'B', 'C', 'D', 'E'] as const;

export function renderRailBoard(
  ctx: CanvasRenderingContext2D,
  state: RailBreachState,
  preview: ActionPreview | null,
  hoverCell: GridPos | null,
  pops: readonly FloatingPop[],
  vfxList: readonly ActiveVfx[],
  particles: readonly SparkParticle[],
  shake: number,
  flashAlpha: number,
  flashColor: string,
  animTime: number,
  overrides: RenderOverrides = {},
  theme: BoardVisualTheme = BRASS_THEME,
): void {
  ctx.save();
  ctx.fillStyle = theme.bgOuter;
  ctx.fillRect(0, 0, BOARD_PX, BOARD_PX);

  if (shake > 0.2) {
    ctx.translate((Math.sin(shake * 17) * shake) | 0, (Math.cos(shake * 23) * shake) | 0);
  }

  const pulse = 0.5 + 0.5 * Math.sin(animTime * 5.2);
  const breath = Math.sin(animTime * 2.6) * 1.1;
  const aff = overrides.isAnimating ? null : computeBoardAffordances(state);
  const shOff = shadowOffset(theme.lightDirectionDeg);

  // 1. 60% Ground: woven green baize sandtable tiles with inlaid brass corner ticks & coordinates
  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      const tx = x * CELL_PX + 3;
      const ty = y * CELL_PX + 3;
      const ts = CELL_PX - 6;
      ctx.fillStyle = (x + y) % 2 === 0 ? theme.tileEven : theme.tileOdd;
      ctx.fillRect(tx, ty, ts, ts);

      ctx.save();
      ctx.strokeStyle = theme.tileBorder;
      ctx.globalAlpha = 0.48;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(tx, ty, ts, ts);

      // Inlaid brass corner brackets
      ctx.globalAlpha = 0.34;
      ctx.strokeStyle = theme.tileRail;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(tx + 4, ty + 12);
      ctx.lineTo(tx + 4, ty + 4);
      ctx.lineTo(tx + 12, ty + 4);
      ctx.moveTo(tx + ts - 12, ty + ts - 4);
      ctx.lineTo(tx + ts - 4, ty + ts - 4);
      ctx.lineTo(tx + ts - 4, ty + ts - 12);
      ctx.stroke();

      // Subtle brass rail track crosshair
      ctx.globalAlpha = 0.1;
      ctx.beginPath();
      ctx.moveTo(tx + 16, ty + ts * 0.5);
      ctx.lineTo(tx + ts - 16, ty + ts * 0.5);
      ctx.moveTo(tx + ts * 0.5, ty + 16);
      ctx.lineTo(tx + ts * 0.5, ty + ts - 16);
      ctx.stroke();

      // Discreet coordinate stamp on top row / left column
      if (y === 0) {
        ctx.globalAlpha = 0.32;
        ctx.fillStyle = theme.tileRail;
        ctx.font = '700 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(COL_LABELS[x]!, tx + 7, ty + 14);
      }
      if (x === 0) {
        ctx.globalAlpha = 0.32;
        ctx.fillStyle = theme.tileRail;
        ctx.font = '700 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(String(y + 1), tx + 7, ty + ts - 6);
      }
      ctx.restore();
    }
  }

  // Woven felt micro-grain overlay
  const grain = getFeltGrain(ctx);
  if (grain) {
    ctx.save();
    ctx.globalAlpha = theme.grainAlpha;
    ctx.fillStyle = grain;
    ctx.fillRect(0, 0, BOARD_PX, BOARD_PX);
    ctx.restore();
  }

  // 2. Always-on Move affordances (enamel-blue step pips)
  if (aff && !overrides.pullMode) {
    for (const c of aff.moveCells) {
      const { cx, cy } = cellCenter(c);
      ctx.save();
      ctx.fillStyle = theme.ally;
      ctx.globalAlpha = 0.11;
      ctx.fillRect(c.x * CELL_PX + 6, c.y * CELL_PX + 6, CELL_PX - 12, CELL_PX - 12);
      ctx.globalAlpha = 0.82;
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
        ctx.globalAlpha = e.role === 'laser' ? 0.21 : 0.14;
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

  // 4. Always-on Ram target highlights (pulsing brass lock-on frame)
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

  // 6. Active playback VFX (shockwave rings, impact rings, laser beams)
  for (const v of vfxList) {
    const ratio = Math.max(0, v.ttl / v.maxTtl);
    if (v.kind === 'shockwave') {
      const c = cellCenter(v.from);
      ctx.save();
      ctx.strokeStyle = theme.accentHi;
      ctx.lineWidth = 5 * ratio;
      ctx.globalAlpha = ratio;
      ctx.beginPath();
      ctx.arc(c.cx, c.cy, (1 - ratio) * CELL_PX * 1.55 + 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = theme.ink;
      ctx.lineWidth = 2 * ratio;
      ctx.beginPath();
      ctx.arc(c.cx, c.cy, (1 - ratio) * CELL_PX * 1.2 + 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (v.kind === 'impact_ring') {
      const c = cellCenter(v.from);
      ctx.save();
      ctx.strokeStyle = theme.accentHi;
      ctx.lineWidth = 3.5 * ratio;
      ctx.globalAlpha = ratio;
      ctx.beginPath();
      ctx.arc(c.cx, c.cy, (1 - ratio) * 44 + 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (v.kind === 'laser' && v.cells && v.cells.length > 0) {
      const a = cellCenter(v.from);
      const b = cellCenter(v.cells[v.cells.length - 1]!);
      ctx.save();
      ctx.strokeStyle = theme.alert;
      ctx.lineWidth = 16 * ratio;
      ctx.globalAlpha = ratio * 0.9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.cx, a.cy);
      ctx.lineTo(b.cx, b.cy);
      ctx.stroke();
      ctx.strokeStyle = theme.accentHi;
      ctx.lineWidth = 5 * ratio;
      ctx.stroke();
      ctx.restore();
    }
  }

  // 7. 30% Interactive Enemies (weighted brass-rimmed enamel miniatures)
  const killedSet = new Set(overrides.isAnimating ? [] : (preview?.killedIds ?? []));
  for (const e of state.enemies) {
    if (overrides.hiddenEnemyIds?.has(e.id)) continue;
    const pos = overrides.enemyPositions?.get(e.id) ?? { x: e.x, y: e.y };
    const isFlashing = overrides.flashEnemyIds?.has(e.id) ?? false;
    drawEnemy(ctx, theme, shOff, e, pos, killedSet.has(e.id), isFlashing, breath, ramTargetIds.get(e.id));
  }

  // 8. 30% Interactive Player Heavy Rammer (enamel-blue wedge on brass plinth)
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
  ctx.ellipse(pc.cx + shOff.dx, pc.cy + shOff.dy, 28, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  const sq = overrides.playerSquash ?? 0;
  ctx.translate(pc.cx, pc.cy + (overrides.isAnimating ? 0 : breath * 0.5));
  ctx.scale(1 + sq * 0.16, 1 - sq * 0.14);

  // Weighted brass plinth base
  ctx.fillStyle = theme.tileBorder;
  ctx.beginPath();
  ctx.ellipse(0, 14, 24, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Enamel chassis + specular crest
  ctx.fillStyle = overrides.playerFlash ? theme.ink : theme.ally;
  ctx.strokeStyle = theme.allyHi;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -27);
  ctx.lineTo(25, 14);
  ctx.lineTo(0, 7);
  ctx.lineTo(-25, 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = theme.allyHi;
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.lineTo(12, 4);
  ctx.lineTo(-12, 4);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = theme.inkDark;
  ctx.font = '800 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('你', 0, 1);
  ctx.restore();

  ctx.fillStyle = theme.ink;
  ctx.font = '800 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`HP ${state.hull}`, pc.cx, pc.cy + 34);

  // 9. Pooled directional brass sparks & enamel debris
  for (const pt of particles) {
    const alpha = Math.max(0, pt.ttl / pt.maxTtl);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    ctx.restore();
  }

  // 10. Preview impact callout pills
  if (preview && preview.legal && !overrides.isAnimating) {
    for (const imp of preview.impacts) {
      const c = cellCenter(imp.at);
      ctx.fillStyle = theme.walnut;
      ctx.strokeStyle = imp.kind === 'laser' ? theme.alertHi : theme.accentHi;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(c.cx - 32, c.cy - 44, 64, 18, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = theme.accentHi;
      ctx.font = '800 10px "Noto Sans SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(imp.label, c.cx, c.cy - 31);
    }
  }

  // 11. Floating damage / chain pops
  for (const pop of pops) {
    ctx.save();
    const sc = pop.scale ?? 1;
    ctx.translate(pop.x, pop.y);
    ctx.scale(sc, sc);
    ctx.fillStyle = theme.inkDark;
    ctx.font = '800 15px "Fraunces", "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    ctx.fillText(pop.text, 1, 1.5);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, 0, 0);
    ctx.restore();
  }

  // 12. Subtle radial edge vignette + walnut inner rim
  const vig = ctx.createRadialGradient(BOARD_PX / 2, BOARD_PX / 2, BOARD_PX * 0.36, BOARD_PX / 2, BOARD_PX / 2, BOARD_PX * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, theme.vignetteRgba);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, BOARD_PX, BOARD_PX);

  if (flashAlpha > 0.01) {
    ctx.fillStyle = flashColor;
    ctx.globalAlpha = Math.min(0.26, flashAlpha);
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
  isFlashing: boolean,
  breath: number,
  ramDir?: Dir,
): void {
  const cx = (pos.x + 0.5) * CELL_PX;
  const cy = (pos.y + 0.5) * CELL_PX;

  // Directional contact shadow
  ctx.fillStyle = theme.shadowRgba;
  ctx.beginPath();
  ctx.ellipse(cx + shOff.dx, cy + shOff.dy, 25, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Weighted brass tabletop plinth
  ctx.fillStyle = theme.tileBorder;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 16, 22, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  const bobY = cy + breath * 0.4;
  ctx.lineWidth = 2.5;
  if (e.role === 'laser') {
    ctx.fillStyle = isFlashing ? theme.ink : theme.alert;
    ctx.strokeStyle = theme.accentHi;
    ctx.beginPath();
    ctx.moveTo(cx, bobY - 25);
    ctx.lineTo(cx + 24, bobY);
    ctx.lineTo(cx, bobY + 22);
    ctx.lineTo(cx - 24, bobY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Brass lens core
    ctx.fillStyle = theme.accentHi;
    ctx.beginPath();
    ctx.arc(cx, bobY - 11, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (e.role === 'shield') {
    ctx.fillStyle = isFlashing ? theme.accentHi : theme.shieldBody;
    ctx.strokeStyle = e.shield > 0 ? theme.accentHi : theme.foeHi;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const px = cx + Math.cos(a) * 24;
      const py = bobY + Math.sin(a) * 24;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Inner brass shield rim
    if (e.shield > 0) {
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, bobY, 17, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = isFlashing ? theme.ink : theme.foe;
    ctx.strokeStyle = theme.foeHi;
    ctx.beginPath();
    ctx.roundRect(cx - 21, bobY - 20, 42, 38, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = theme.foeHi;
    ctx.fillRect(cx - 15, bobY - 16, 30, 5);
  }

  const textColor = e.role === 'shield' || isFlashing ? theme.inkDark : theme.ink;
  ctx.fillStyle = textColor;
  ctx.font = '800 11px "JetBrains Mono", "Noto Sans SC", sans-serif';
  ctx.textAlign = 'center';
  const label = e.role === 'laser' ? '激光' : e.role === 'shield' ? (e.shield > 0 ? '护盾' : '破盾') : '推土';
  ctx.fillText(label, cx, bobY - 1);
  ctx.fillText(`${e.hp}/${e.maxHp}`, cx, bobY + 14);

  if (ramDir && !willDie) {
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.roundRect(cx - 38, bobY - 38, 34, 17, 4);
    ctx.fill();
    ctx.fillStyle = theme.inkDark;
    ctx.font = '800 10px "Noto Sans SC", sans-serif';
    ctx.fillText(`${dirArrowGlyph(ramDir)}撞`, cx - 21, bobY - 26);
  }

  if (willDie) {
    ctx.fillStyle = theme.walnut;
    ctx.strokeStyle = theme.alertHi;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx + 22, bobY - 22, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = theme.accentHi;
    ctx.font = '800 12px sans-serif';
    ctx.fillText('☠', cx + 22, bobY - 18);
  }
}

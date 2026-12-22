/**
 * Tabletop-craft 2D Canvas diorama renderer for 《移阵反杀》(Vector Breach).
 * Features:
 *  - Beveled 8x8 volcanic-tactical arena (bubbling magma pits, glowing city power towers,
 *    blinking seismic mines, cracked magma slabs, obsidian peaks, swirling burrow rifts)
 *  - Distinct silhouettes for 3 Mechs & 6 Enemies + pip-style HP bars + attack order pills (①②③)
 *  - Vivid telegraphed red enemy intent arrows, laser lines, mortar arcs & spore blast zones
 *  - 100% Exact Live Hover Consequence Preview (knockback trajectories, ghost landing positions,
 *    redirected friendly-fire arrows, 💀 Magma Kill / ⚡ Friendly Fire / ⚠ Grid Hit pills!)
 *  - Animated resolution FX (beams, mortar arcs, shockwaves, sparks, floating popups, screen kick)
 */
import { getIntentThreatTiles, idxAt } from '../core/vectorBreachCore';
import {
  BOARD_SIZE,
  type ActionPreviewSummary,
  type ResolutionCue,
  type SkillId,
  type UnitEntity,
  type VectorBreachState,
} from '../core/types';

export const CELL_PX = 76;

export interface FxParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  ttl: number;
  maxTtl: number;
}

export interface FxRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  ttl: number;
  maxTtl: number;
}

export interface FxBeam {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  color: string;
  width: number;
  ttl: number;
  maxTtl: number;
}

export interface FxPop {
  x: number;
  y: number;
  text: string;
  color: string;
  ttl: number;
  maxTtl: number;
  big?: boolean;
}

export interface VectorVfxState {
  particles: FxParticle[];
  rings: FxRing[];
  beams: FxBeam[];
  pops: FxPop[];
  shake: number;
  flashAlpha: number;
}

export function createVectorVfxState(): VectorVfxState {
  return { particles: [], rings: [], beams: [], pops: [], shake: 0, flashAlpha: 0 };
}

export function emitCueVfx(vfx: VectorVfxState, cue: ResolutionCue): void {
  const ax = (cue.ax + 0.5) * CELL_PX;
  const ay = (cue.ay + 0.5) * CELL_PX;
  const bx = (cue.bx + 0.5) * CELL_PX;
  const by = (cue.by + 0.5) * CELL_PX;

  const spawnBurst = (cx: number, cy: number, color: string, count: number, speed = 130) => {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 45 + Math.random() * speed;
      vfx.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 3 + Math.random() * 2.5,
        color: i % 3 === 0 ? '#ffffff' : color,
        ttl: 0.34 + Math.random() * 0.22,
        maxTtl: 0.56,
      });
    }
  };

  if (cue.kind === 'beam' || cue.kind === 'boss_attack') {
    vfx.beams.push({
      ax,
      ay,
      bx,
      by,
      color: cue.color ?? '#48e8ff',
      width: cue.kind === 'boss_attack' ? 8 : 5,
      ttl: 0.32,
      maxTtl: 0.32,
    });
    spawnBurst(bx, by, cue.color ?? '#48e8ff', 10, 95);
    if (cue.kind === 'boss_attack') vfx.shake = Math.max(vfx.shake, 10);
  } else if (cue.kind === 'lob') {
    vfx.beams.push({ ax, ay, bx, by, color: '#ff922b', width: 4, ttl: 0.34, maxTtl: 0.34 });
    vfx.rings.push({ x: bx, y: by, radius: 8, maxRadius: CELL_PX * 1.15, color: '#ff7038', ttl: 0.36, maxTtl: 0.36 });
    spawnBurst(bx, by, '#ff922b', 14, 115);
    vfx.shake = Math.max(vfx.shake, 7);
  } else if (cue.kind === 'magma_kill' || cue.kind === 'mine_boom' || cue.kind === 'spore_boom') {
    const col = cue.kind === 'spore_boom' ? '#7dff9c' : '#ff8a24';
    vfx.rings.push({ x: bx, y: by, radius: 10, maxRadius: CELL_PX * 1.35, color: col, ttl: 0.44, maxTtl: 0.44 });
    spawnBurst(bx, by, col, 22, 165);
    vfx.shake = Math.max(vfx.shake, 11);
    vfx.flashAlpha = Math.max(vfx.flashAlpha, 0.34);
  } else if (cue.kind === 'friendly_fire') {
    vfx.rings.push({ x: bx, y: by, radius: 8, maxRadius: CELL_PX * 1.05, color: '#ffe066', ttl: 0.42, maxTtl: 0.42 });
    spawnBurst(bx, by, '#ffe066', 18, 150);
    vfx.shake = Math.max(vfx.shake, 9);
    vfx.flashAlpha = Math.max(vfx.flashAlpha, 0.28);
  } else if (cue.kind === 'grid_hit') {
    vfx.rings.push({ x: bx, y: by, radius: 8, maxRadius: CELL_PX * 1.25, color: '#ff5666', ttl: 0.46, maxTtl: 0.46 });
    spawnBurst(bx, by, '#ff5666', 18, 140);
    vfx.shake = Math.max(vfx.shake, 13);
  } else if (cue.kind === 'swap' || cue.kind === 'vortex') {
    vfx.beams.push({ ax, ay, bx, by, color: '#d294ff', width: 5, ttl: 0.34, maxTtl: 0.34 });
    vfx.rings.push({ x: bx, y: by, radius: 6, maxRadius: CELL_PX * 1.2, color: '#d294ff', ttl: 0.38, maxTtl: 0.38 });
    spawnBurst(bx, by, '#d294ff', 14, 110);
  } else if (cue.kind === 'bump' || cue.kind === 'freeze' || cue.kind === 'spawn_block') {
    spawnBurst(bx, by, cue.color ?? '#ffe066', 10, 95);
    vfx.shake = Math.max(vfx.shake, 5);
  }

  if (cue.label) {
    const big =
      cue.kind === 'magma_kill' ||
      cue.kind === 'friendly_fire' ||
      cue.kind === 'spore_boom' ||
      cue.kind === 'grid_hit';
    vfx.pops.push({
      x: bx,
      y: by - 14 - (vfx.pops.length % 3) * 16,
      text: cue.label,
      color: cue.color ?? '#ffffff',
      ttl: big ? 1.15 : 0.8,
      maxTtl: big ? 1.15 : 0.8,
      big,
    });
  }
}

export function stepVectorVfx(vfx: VectorVfxState, dt: number): void {
  vfx.shake = Math.max(0, vfx.shake - dt * 32);
  vfx.flashAlpha = Math.max(0, vfx.flashAlpha - dt * 1.8);
  vfx.particles = vfx.particles.filter((p) => {
    p.ttl -= dt;
    p.vx *= Math.max(0, 1 - dt * 3.8);
    p.vy *= Math.max(0, 1 - dt * 3.8);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    return p.ttl > 0;
  });
  vfx.rings = vfx.rings.filter((r) => {
    r.ttl -= dt;
    r.radius = r.maxRadius * (1 - r.ttl / r.maxTtl);
    return r.ttl > 0;
  });
  vfx.beams = vfx.beams.filter((b) => {
    b.ttl -= dt;
    return b.ttl > 0;
  });
  vfx.pops = vfx.pops.filter((p) => {
    p.ttl -= dt;
    p.y -= dt * 28;
    return p.ttl > 0;
  });
}

export interface VectorRenderExtras {
  selectedUnitId: number | null;
  selectedSkill: SkillId | null;
  reachableTiles: readonly { x: number; y: number }[];
  attackTargets: readonly { x: number; y: number }[];
  hoverTile: { x: number; y: number } | null;
  preview: ActionPreviewSummary | null;
  activeCueSpotlight?: { x: number; y: number } | null;
  animTime: number;
  vfx: VectorVfxState;
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  color: string,
  width = 3,
  dashed = false,
): void {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len < 4) return;
  const ang = Math.atan2(dy, dx);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  if (dashed) ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx - Math.cos(ang) * 8, by - Math.sin(ang) * 8);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(bx - Math.cos(ang - 0.5) * 11, by - Math.sin(ang - 0.5) * 11);
  ctx.lineTo(bx - Math.cos(ang + 0.5) * 11, by - Math.sin(ang + 0.5) * 11);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawUnitSilhouette(
  ctx: CanvasRenderingContext2D,
  u: UnitEntity,
  cx: number,
  cy: number,
  animTime: number,
  orderNum?: number,
): void {
  ctx.save();
  const isActed = u.team === 'player' && Boolean(u.acted);
  if (isActed) ctx.globalAlpha = 0.62;

  // Hover drop shadow for flying hornets
  if (u.flying) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 20, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    cy -= 5 + Math.sin(animTime * 5 + u.id) * 2.5;
  } else {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 19, 20, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (u.team === 'player') {
    const role = u.role!;
    const fill = role === 'vanguard' ? '#1e5e8c' : role === 'weaver' ? '#582b88' : '#0f6a75';
    const edge = role === 'vanguard' ? '#5ed4ff' : role === 'weaver' ? '#d48eff' : '#6ef7ff';
    ctx.fillStyle = fill;
    ctx.strokeStyle = u.shielded ? '#9effff' : edge;
    ctx.lineWidth = u.shielded ? 3.2 : 2.4;

    if (role === 'vanguard') {
      // Heavy fortress shield-prow Mech
      ctx.beginPath();
      ctx.roundRect(cx - 20, cy - 18, 40, 36, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#9be8ff';
      ctx.fillRect(cx - 12, cy - 12, 24, 7);
      ctx.fillStyle = '#0e283b';
      ctx.fillRect(cx - 8, cy, 16, 11);
    } else if (role === 'weaver') {
      // Magnetic double-ring grappler Mech
      ctx.beginPath();
      ctx.arc(cx, cy, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Crystalline diamond Prism Sniper Mech
      ctx.beginPath();
      ctx.moveTo(cx, cy - 22);
      ctx.lineTo(cx + 21, cy);
      ctx.lineTo(cx, cy + 20);
      ctx.lineTo(cx - 21, cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d4ffff';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 10);
      ctx.lineTo(cx + 9, cy);
      ctx.lineTo(cx, cy + 10);
      ctx.lineTo(cx - 9, cy);
      ctx.closePath();
      ctx.fill();
    }

    if (u.shielded) {
      ctx.strokeStyle = 'rgba(110, 247, 255, 0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(cx, cy, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Mech short tag
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(role === 'vanguard' ? '先锋' : role === 'weaver' ? '牵引' : '折光', cx, cy + 31);
  } else {
    const kind = u.enemyKind!;
    if (kind === 'colossus') {
      // Massive Sector 4 Final Boss dreadnought!
      ctx.fillStyle = '#691224';
      ctx.strokeStyle = '#ffbe38';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
        const px = cx + Math.cos(a) * 26;
        const py = cy + Math.sin(a) * 26;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff5666';
      ctx.beginPath();
      ctx.arc(cx, cy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe066';
      ctx.font = '900 10px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('BOSS', cx, cy + 3.5);
    } else if (kind === 'juggernaut') {
      ctx.fillStyle = '#472536';
      ctx.strokeStyle = '#b4c9e8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(cx - 21, cy - 19, 42, 38, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#b4c9e8';
      ctx.font = 'bold 11px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('重甲', cx, cy + 4);
    } else if (kind === 'spore') {
      const pulse = 1 + Math.sin(animTime * 7 + u.id) * 0.08;
      ctx.fillStyle = '#1f5e36';
      ctx.strokeStyle = '#7dff9c';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(cx, cy, 18 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d9ffe2';
      ctx.font = 'bold 11px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('💥孢', cx, cy + 4);
    } else if (kind === 'mortar_bug') {
      ctx.fillStyle = '#6b2d16';
      ctx.strokeStyle = '#ff922b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy + 2, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffbe38';
      ctx.beginPath();
      ctx.arc(cx, cy - 3, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff0cc';
      ctx.font = 'bold 10px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('迫击', cx, cy + 16);
    } else if (kind === 'hornet') {
      ctx.fillStyle = '#73213c';
      ctx.strokeStyle = '#ff6b9d';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 18);
      ctx.lineTo(cx + 20, cy + 10);
      ctx.lineTo(cx, cy + 4);
      ctx.lineTo(cx - 20, cy + 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffd1e2';
      ctx.font = 'bold 10px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('飞蜂', cx, cy + 20);
    } else {
      // Beetle
      ctx.fillStyle = '#7c2430';
      ctx.strokeStyle = '#ff6b7a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffd4d9';
      ctx.font = 'bold 10px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('甲虫', cx, cy + 4);
    }

    // Frozen icy crystal block overlay!
    if (u.frozen) {
      ctx.fillStyle = 'rgba(110, 232, 255, 0.36)';
      ctx.strokeStyle = '#9ef4ff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(cx - 22, cy - 22, 44, 44, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('❄冻结', cx, cy - 10);
    }

    // Enemy execution order badge (①②③④) or quiet 待机 badge when not attacking
    if (orderNum !== undefined && !u.frozen && u.intent) {
      ctx.fillStyle = '#141926';
      ctx.strokeStyle = '#ffbe38';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx + 20, cy - 20, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe066';
      ctx.font = 'bold 10px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(String(orderNum), cx + 20, cy - 16.5);
    } else if (!u.frozen && !u.intent) {
      ctx.fillStyle = 'rgba(20, 28, 42, 0.85)';
      ctx.fillRect(cx + 6, cy - 27, 24, 12);
      ctx.fillStyle = '#8fa4c4';
      ctx.font = 'bold 9px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('待机', cx + 18, cy - 18);
    }
  }

  // Discrete Pip-Style HP bar (Into-the-Breach crispness!)
  const pipCount = Math.min(9, u.maxHp);
  const pipW = pipCount >= 7 ? 5 : 7;
  const gap = 2;
  const totalW = pipCount * pipW + (pipCount - 1) * gap;
  const startX = cx - totalW * 0.5;
  const barY = cy - 28;
  for (let i = 0; i < pipCount; i++) {
    ctx.fillStyle = 'rgba(6, 9, 15, 0.85)';
    ctx.fillRect(startX + i * (pipW + gap) - 1, barY - 1, pipW + 2, 6);
    ctx.fillStyle =
      i < u.hp
        ? u.team === 'player'
          ? '#4ce39a'
          : u.enemyKind === 'colossus'
            ? '#ffbe38'
            : '#ff5666'
        : '#2a3346';
    ctx.fillRect(startX + i * (pipW + gap), barY, pipW, 4);
  }

  if (u.armored) {
    ctx.fillStyle = '#b4d0f8';
    ctx.font = 'bold 9px system-ui';
    ctx.textAlign = 'left';
    ctx.fillText('甲', startX + totalW + 3, barY + 5);
  }

  ctx.restore();
}

export function renderVectorBreach(
  ctx: CanvasRenderingContext2D,
  state: VectorBreachState,
  extras: VectorRenderExtras,
): void {
  const size = BOARD_SIZE * CELL_PX;
  if (ctx.canvas.width !== size || ctx.canvas.height !== size) {
    ctx.canvas.width = size;
    ctx.canvas.height = size;
  }

  ctx.save();
  ctx.clearRect(0, 0, size, size);

  if (extras.vfx.shake > 0.2) {
    ctx.translate(
      Math.sin(extras.animTime * 97) * extras.vfx.shake,
      Math.cos(extras.animTime * 117) * extras.vfx.shake,
    );
  }

  // Pre-compute threatened tiles for crisp danger highlights
  const threatenedTiles = new Map<string, number>();
  for (const e of state.units) {
    if (e.team !== 'enemy' || e.hp <= 0 || e.frozen || !e.intent) continue;
    for (const t of getIntentThreatTiles(state, e)) {
      const k = `${t.x},${t.y}`;
      threatenedTiles.set(k, (threatenedTiles.get(k) ?? 0) + t.damage);
    }
  }

  // 1. Render 8x8 Tactical Diorama Tiles
  for (let y = 0; y < BOARD_SIZE; y++) {
    for (let x = 0; x < BOARD_SIZE; x++) {
      const px = x * CELL_PX;
      const py = y * CELL_PX;
      const tile = state.tiles[idxAt(x, y)]!;
      const even = (x + y) % 2 === 0;

      ctx.fillStyle = even ? '#141c2b' : '#101724';
      ctx.fillRect(px, py, CELL_PX, CELL_PX);
      ctx.strokeStyle = 'rgba(72, 102, 146, 0.22)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, CELL_PX - 1, CELL_PX - 1);

      if (tile === 'magma') {
        const pulse = 0.78 + Math.sin(extras.animTime * 3.5 + x * 1.3 + y) * 0.22;
        const grad = ctx.createRadialGradient(
          px + CELL_PX * 0.5,
          py + CELL_PX * 0.5,
          6,
          px + CELL_PX * 0.5,
          py + CELL_PX * 0.5,
          CELL_PX * 0.56,
        );
        grad.addColorStop(0, `rgba(255, 196, 62, ${0.82 * pulse})`);
        grad.addColorStop(0.55, `rgba(235, 76, 20, ${0.85 * pulse})`);
        grad.addColorStop(1, '#4f1208');
        ctx.fillStyle = grad;
        ctx.fillRect(px + 2, py + 2, CELL_PX - 4, CELL_PX - 4);
        ctx.strokeStyle = '#ff922b';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(px + 3, py + 3, CELL_PX - 6, CELL_PX - 6);
        ctx.fillStyle = 'rgba(255, 240, 180, 0.75)';
        ctx.font = 'bold 10px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('熔岩', px + CELL_PX * 0.5, py + CELL_PX - 8);
      } else if (tile === 'cracked') {
        ctx.strokeStyle = '#ff7b29';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(px + 12, py + 14);
        ctx.lineTo(px + 34, py + 36);
        ctx.lineTo(px + 62, py + 26);
        ctx.moveTo(px + 34, py + 36);
        ctx.lineTo(px + 28, py + 62);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 168, 76, 0.7)';
        ctx.font = 'bold 9.5px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('脆裂', px + CELL_PX * 0.5, py + CELL_PX - 7);
      } else if (tile === 'mine') {
        const blink = 0.5 + 0.5 * Math.sin(extras.animTime * 8 + x);
        ctx.fillStyle = '#3d2215';
        ctx.strokeStyle = '#ffb840';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px + CELL_PX * 0.5, py + CELL_PX * 0.5, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = `rgba(255, 86, 86, ${0.4 + blink * 0.6})`;
        ctx.beginPath();
        ctx.arc(px + CELL_PX * 0.5, py + CELL_PX * 0.5, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffe082';
        ctx.font = 'bold 10px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('震荡雷', px + CELL_PX * 0.5, py + CELL_PX - 7);
      } else if (tile === 'mountain') {
        const hp = state.mountainHp[idxAt(x, y)] ?? 2;
        ctx.fillStyle = '#252f42';
        ctx.strokeStyle = hp === 1 ? '#ff922b' : '#586f94';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px + CELL_PX * 0.5, py + 10);
        ctx.lineTo(px + CELL_PX - 10, py + CELL_PX - 12);
        ctx.lineTo(px + 10, py + CELL_PX - 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        if (hp === 1) {
          ctx.strokeStyle = '#ffb840';
          ctx.beginPath();
          ctx.moveTo(px + 34, py + 24);
          ctx.lineTo(px + 42, py + 48);
          ctx.stroke();
        }
        ctx.fillStyle = hp === 1 ? '#ffcc70' : '#9fb4d4';
        ctx.font = 'bold 10px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText(hp === 1 ? '裂岩' : '岩石', px + CELL_PX * 0.5, py + CELL_PX - 14);
      } else if (tile === 'building') {
        const inDanger = threatenedTiles.has(`${x},${y}`);
        ctx.fillStyle = inDanger ? '#3e1824' : '#182b47';
        ctx.strokeStyle = inDanger ? '#ff5666' : '#48c6ff';
        ctx.lineWidth = inDanger ? 2.8 : 2;
        ctx.beginPath();
        ctx.roundRect(px + 9, py + 9, CELL_PX - 18, CELL_PX - 18, 7);
        ctx.fill();
        ctx.stroke();

        // Glowing city grid windows
        ctx.fillStyle = inDanger ? '#ff8e99' : '#ffe066';
        ctx.fillRect(px + 18, py + 18, 12, 10);
        ctx.fillRect(px + 44, py + 18, 12, 10);
        ctx.fillRect(px + 18, py + 34, 12, 10);
        ctx.fillRect(px + 44, py + 34, 12, 10);

        ctx.fillStyle = inDanger ? '#ff8e99' : '#9ee8ff';
        ctx.font = 'bold 10px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText(inDanger ? '⚠ 电网受袭' : '城市电网', px + CELL_PX * 0.5, py + CELL_PX - 12);
      }

      // Active Danger Tile Diagonal Hatching
      if (threatenedTiles.has(`${x},${y}`)) {
        ctx.fillStyle = 'rgba(255, 68, 92, 0.16)';
        ctx.fillRect(px + 2, py + 2, CELL_PX - 4, CELL_PX - 4);
      }
    }
  }

  // 2. Burrowing Reinforcement Rifts
  for (const r of state.rifts) {
    const cx = (r.x + 0.5) * CELL_PX;
    const cy = (r.y + 0.5) * CELL_PX;
    ctx.save();
    ctx.strokeStyle = '#d278ff';
    ctx.shadowColor = '#b955ff';
    ctx.shadowBlur = 12;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([5, 4]);
    ctx.lineDashOffset = -extras.animTime * 34;
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ebc2ff';
    ctx.font = 'bold 10px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('增援裂隙', cx, cy + 4);
    ctx.restore();
  }

  // 3. Move Reachable Tiles (Cyan) & Valid Attack Targets (Amber/Red)
  for (const t of extras.reachableTiles) {
    const px = t.x * CELL_PX;
    const py = t.y * CELL_PX;
    ctx.fillStyle = 'rgba(72, 232, 255, 0.16)';
    ctx.strokeStyle = 'rgba(72, 232, 255, 0.72)';
    ctx.lineWidth = 2;
    ctx.fillRect(px + 3, py + 3, CELL_PX - 6, CELL_PX - 6);
    ctx.strokeRect(px + 3, py + 3, CELL_PX - 6, CELL_PX - 6);
  }
  for (const t of extras.attackTargets) {
    const px = t.x * CELL_PX;
    const py = t.y * CELL_PX;
    ctx.fillStyle = 'rgba(255, 176, 56, 0.22)';
    ctx.strokeStyle = '#ffbe38';
    ctx.lineWidth = 2.4;
    ctx.fillRect(px + 4, py + 4, CELL_PX - 8, CELL_PX - 8);
    ctx.strokeRect(px + 4, py + 4, CELL_PX - 8, CELL_PX - 8);
  }

  // 4. Live Telegraphed Enemy Attack Vectors (Glowing Red!)
  const enemyOrder = new Map<number, number>();
  let orderCounter = 1;
  for (const e of state.units) {
    if (e.team !== 'enemy' || e.hp <= 0 || e.frozen || !e.intent) continue;
    enemyOrder.set(e.id, orderCounter++);
    const it = e.intent;
    const sx = (e.x + 0.5) * CELL_PX;
    const sy = (e.y + 0.5) * CELL_PX;

    if (it.kind === 'mortar') {
      const tx = (it.targetX + 0.5) * CELL_PX;
      const ty = (it.targetY + 0.5) * CELL_PX;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 118, 48, 0.9)';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([6, 4]);
      ctx.lineDashOffset = -extras.animTime * 28;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo((sx + tx) * 0.5, Math.min(sy, ty) - 48, tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#ff5666';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(tx, ty, 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (it.kind === 'spore_boom') {
      // Vivid danger orange-red arrows so enemy threats NEVER share player-safe green!
      for (const t of getIntentThreatTiles(state, e)) {
        drawArrow(ctx, sx, sy, (t.x + 0.5) * CELL_PX, (t.y + 0.5) * CELL_PX, '#ff7838', 3);
      }
    } else if (it.kind === 'colossus_dual') {
      const ex = (e.x + it.dx * 3 + 0.5) * CELL_PX;
      const ey = (e.y + it.dy * 3 + 0.5) * CELL_PX;
      drawArrow(ctx, sx, sy, ex, ey, '#ff4d6a', 4, true);
      const sdx = it.secondaryDx ?? -it.dy;
      const sdy = it.secondaryDy ?? it.dx;
      drawArrow(ctx, sx, sy, (e.x + sdx + 0.5) * CELL_PX, (e.y + sdy + 0.5) * CELL_PX, '#ff922b', 4);
    } else {
      const reach = it.kind === 'beam' ? 2 : 1;
      const ex = Math.max(0, Math.min(BOARD_SIZE - 1, e.x + it.dx * reach));
      const ey = Math.max(0, Math.min(BOARD_SIZE - 1, e.y + it.dy * reach));
      drawArrow(ctx, sx, sy, (ex + 0.5) * CELL_PX, (ey + 0.5) * CELL_PX, '#ff5666', 3.4, it.kind === 'beam');
    }
  }

  // 5. Units (Mechs & Enemies)
  for (const u of state.units) {
    if (u.hp <= 0) continue;
    const cx = (u.x + 0.5) * CELL_PX;
    const cy = (u.y + 0.5) * CELL_PX;
    if (u.id === extras.selectedUnitId) {
      ctx.save();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6;
      ctx.strokeRect(u.x * CELL_PX + 2, u.y * CELL_PX + 2, CELL_PX - 4, CELL_PX - 4);
      ctx.restore();
    }
    drawUnitSilhouette(ctx, u, cx, cy, extras.animTime, enemyOrder.get(u.id));
  }

  // 6. 100% Exact Live Hover Consequence Preview Overlay (including AoE Vortex & Skull Kill Badges!)
  if (extras.preview?.legal && extras.hoverTile) {
    const prev = extras.preview;
    const hcx = (extras.hoverTile.x + 0.5) * CELL_PX;
    const hcy = (extras.hoverTile.y + 0.5) * CELL_PX;

    // Dedicated AoE Vortex 4-way inward suction arrows + pulsing singularity halo!
    if (extras.selectedSkill === 'vortex_cast') {
      ctx.save();
      ctx.strokeStyle = '#d294ff';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([5, 4]);
      ctx.lineDashOffset = -extras.animTime * 36;
      ctx.beginPath();
      ctx.arc(hcx, hcy, 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = extras.hoverTile.x + dx;
        const ny = extras.hoverTile.y + dy;
        if (nx >= 0 && nx < BOARD_SIZE && ny >= 0 && ny < BOARD_SIZE) {
          drawArrow(ctx, (nx + 0.5) * CELL_PX, (ny + 0.5) * CELL_PX, hcx + dx * 12, hcy + dy * 12, '#e29eff', 3.6);
        }
      }
      ctx.restore();
    }

    // Draw predicted push/swap/beam cues in vivid electric cyan & gold!
    for (const cue of prev.cues) {
      const ax = (cue.ax + 0.5) * CELL_PX;
      const ay = (cue.ay + 0.5) * CELL_PX;
      const bx = (cue.bx + 0.5) * CELL_PX;
      const by = (cue.by + 0.5) * CELL_PX;
      if (cue.kind === 'push' || cue.kind === 'move' || cue.kind === 'swap') {
        drawArrow(ctx, ax, ay, bx, by, cue.kind === 'swap' ? '#e29eff' : '#6ef7ff', 4);
      } else if (cue.kind === 'beam') {
        drawArrow(ctx, ax, ay, bx, by, '#ffe066', 3.5, true);
      } else if (cue.kind === 'magma_kill' || cue.kind === 'spore_boom' || cue.kind === 'friendly_fire' || cue.kind === 'grid_hit') {
        ctx.save();
        ctx.strokeStyle = cue.kind === 'grid_hit' ? '#ff5666' : '#ffe066';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(bx, by, 26, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Draw ghost outlines of displaced enemies, NEW redirected arrows, AND crisp 💀 kill badges on lethal hits!
    for (const ru of prev.resultingUnits) {
      const orig = state.units.find((u) => u.id === ru.id);
      if (!orig) continue;
      if (ru.dead && orig.team === 'enemy') {
        const kx = (ru.x + 0.5) * CELL_PX;
        const ky = (ru.y + 0.5) * CELL_PX;
        ctx.save();
        ctx.fillStyle = 'rgba(255, 62, 82, 0.28)';
        ctx.strokeStyle = '#ffe066';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(kx, ky, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff5b8';
        ctx.font = 'bold 15px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('💀', kx, ky + 6);
        ctx.restore();
        continue;
      }
      if (orig.x !== ru.x || orig.y !== ru.y) {
        const gx = (ru.x + 0.5) * CELL_PX;
        const gy = (ru.y + 0.5) * CELL_PX;
        ctx.save();
        ctx.strokeStyle = '#6ef7ff';
        ctx.setLineDash([4, 3]);
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(gx, gy, 19, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        if (ru.team === 'enemy' && ru.intent) {
          const tx = ru.intent.kind === 'mortar' ? ru.intent.targetX : ru.x + ru.intent.dx;
          const ty = ru.intent.kind === 'mortar' ? ru.intent.targetY : ru.y + ru.intent.dy;
          if (tx >= 0 && tx < BOARD_SIZE && ty >= 0 && ty < BOARD_SIZE) {
            drawArrow(ctx, gx, gy, (tx + 0.5) * CELL_PX, (ty + 0.5) * CELL_PX, '#4ce39a', 3, true);
          }
        }
        ctx.restore();
      }
    }

    // Floating crisp outcome summary pill positioned cleanly above hovered tile
    const badges: string[] = [];
    if (prev.gridDamageCaused > 0) badges.push(`⚠ 误伤电网 -${prev.gridDamageCaused}`);
    if (prev.gridThreatDelta < 0) badges.push(`🛡 解除 ${-prev.gridThreatDelta} 处电网危机`);
    if (prev.magmaKills > 0) badges.push(`💀 坠岩秒杀 ×${prev.magmaKills}`);
    if (prev.friendlyFirePredicted > 0) badges.push(`⚡ 触发友军误伤!`);
    if (prev.kills > prev.magmaKills) badges.push(`击杀 ×${prev.kills}`);
    if (badges.length === 0 && prev.totalDamage > 0) badges.push(`造成 ${prev.totalDamage} 伤`);
    if (badges.length > 0) {
      const label = badges.join(' · ');
      const y = extras.hoverTile.y * CELL_PX - 14;
      ctx.save();
      ctx.font = 'bold 12px system-ui';
      ctx.textAlign = 'center';
      const halfW = ctx.measureText(label).width * 0.5 + 10;
      const clampedX = Math.max(halfW, Math.min(size - halfW, hcx));
      const clampedY = y < 22 ? extras.hoverTile.y * CELL_PX + CELL_PX + 20 : y;
      ctx.fillStyle = prev.gridDamageCaused > 0 ? 'rgba(84, 14, 24, 0.94)' : 'rgba(9, 14, 24, 0.94)';
      ctx.strokeStyle = prev.gridDamageCaused > 0 ? '#ff5666' : '#ffe066';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(clampedX - halfW, clampedY - 15, halfW * 2, 21, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = prev.gridDamageCaused > 0 ? '#ff99a4' : '#ffe678';
      ctx.fillText(label, clampedX, clampedY);
      ctx.restore();
    }
  } else if (extras.hoverTile) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(extras.hoverTile.x * CELL_PX + 2, extras.hoverTile.y * CELL_PX + 2, CELL_PX - 4, CELL_PX - 4);
  }

  // Active enemy-resolution spotlight ring (when stepping through End-Turn beats!)
  if (extras.activeCueSpotlight) {
    const sx = (extras.activeCueSpotlight.x + 0.5) * CELL_PX;
    const sy = (extras.activeCueSpotlight.y + 0.5) * CELL_PX;
    ctx.save();
    ctx.strokeStyle = '#ffe066';
    ctx.shadowColor = '#ffbe38';
    ctx.shadowBlur = 16;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(sx, sy, 31, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 7. Animated Resolution FX (Beams, Rings, Particles, Floating Pops, Climax Edge Flash)
  for (const b of extras.vfx.beams) {
    const alpha = Math.max(0, b.ttl / b.maxTtl);
    ctx.save();
    ctx.strokeStyle = b.color;
    ctx.shadowColor = b.color;
    ctx.shadowBlur = 14;
    ctx.globalAlpha = alpha * 0.7;
    ctx.lineWidth = b.width * 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(b.ax, b.ay);
    ctx.lineTo(b.bx, b.by);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = alpha;
    ctx.lineWidth = Math.max(2, b.width * 0.6);
    ctx.stroke();
    ctx.restore();
  }
  for (const r of extras.vfx.rings) {
    const alpha = Math.max(0, r.ttl / r.maxTtl);
    ctx.save();
    ctx.strokeStyle = r.color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(r.x, r.y, Math.max(3, r.radius), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  for (const p of extras.vfx.particles) {
    const alpha = Math.max(0, p.ttl / p.maxTtl);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(1.2, p.size * alpha), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (extras.vfx.flashAlpha > 0.02) {
    const vig = ctx.createRadialGradient(size * 0.5, size * 0.5, size * 0.25, size * 0.5, size * 0.5, size * 0.65);
    vig.addColorStop(0, 'rgba(255, 180, 56, 0)');
    vig.addColorStop(1, `rgba(255, 130, 32, ${extras.vfx.flashAlpha})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, size, size);
  }
  for (const p of extras.vfx.pops) {
    const alpha = Math.min(1, (p.ttl / p.maxTtl) * 1.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = p.big ? '900 17px system-ui' : 'bold 13px system-ui';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(8, 10, 16, 0.92)';
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
    ctx.restore();
  }

  ctx.restore();
}

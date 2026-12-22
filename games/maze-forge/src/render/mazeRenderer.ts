/**
 * Tabletop-craft 2D Canvas renderer for 《折路熔阵》(Maze Forge).
 * Features:
 *  - Procedural VFX particle pool (sparks, embers, mortar smoke trails, scorch puffs)
 *  - Jagged crackling multi-segment Tesla/Storm lightning arcs + relay highlights
 *  - Tower barrel recoil kickback + directional muzzle flash stars
 *  - Live BFS path preview, blueprint synergy link lines, and live [Q] Sunflare target counter
 *  - Unmistakable enemy status badges (Oiled droplets, Burning flames, Slowed frost, Vulnerable ×1.6)
 *  - Clamped clean hover tooltips (zero red "已有建筑" spam over clickable towers)
 */
import { idxOf, previewPlacement, tracePathFrom } from '../core/pathfinding';
import {
  GRID_COLS,
  GRID_ROWS,
  STRUCTURE_SPECS,
  TILE_SIZE,
  type MazeForgeState,
  type StructureKind,
} from '../core/types';

export interface MazeParticle {
  x: number; // pixel coords
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  ttl: number;
  maxTtl: number;
  drag: number;
  kind: 'spark' | 'smoke' | 'ember';
}

export interface MazeVfxPool {
  particles: MazeParticle[];
}

export function createMazeVfxPool(): MazeVfxPool {
  return { particles: [] };
}

function pushParticle(pool: MazeVfxPool, p: MazeParticle): void {
  if (pool.particles.length >= 340) pool.particles.shift();
  pool.particles.push(p);
}

/**
 * Ingest newly emitted core FX at the exact end of each fixed-step simulation tick.
 * Any ring/beam created during the tick has ttl === maxTtl (zero duplicates, zero core coupling).
 */
export function ingestMazeTickVfx(pool: MazeVfxPool, state: MazeForgeState): void {
  const ts = TILE_SIZE;

  // 1. Fresh shockwave rings -> explosive ember & smoke bursts!
  for (const ring of state.rings) {
    if (ring.maxTtl - ring.ttl > 0.001) continue;
    const cx = ring.x * ts;
    const cy = ring.y * ts;

    if (ring.kind === 'oil_boom' || ring.kind === 'sunflare') {
      const count = ring.kind === 'sunflare' ? 30 : 16;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + Math.random() * 0.35;
        const spd = (ring.kind === 'sunflare' ? 110 : 72) + Math.random() * 145;
        pushParticle(pool, {
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: ring.kind === 'sunflare' ? 4.2 : 3.2,
          color: i % 3 === 0 ? '#fff5b8' : i % 2 === 0 ? '#ffae38' : '#ff5a1f',
          alpha: 1,
          ttl: 0.32 + Math.random() * 0.24,
          maxTtl: 0.56,
          drag: 3.4,
          kind: 'ember',
        });
      }
      for (let i = 0; i < 6; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 18 + Math.random() * 44;
        pushParticle(pool, {
          x: cx + (Math.random() - 0.5) * 14,
          y: cy + (Math.random() - 0.5) * 14,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 14,
          size: 9 + Math.random() * 8,
          color: '#2a1a14',
          alpha: 0.62,
          ttl: 0.42 + Math.random() * 0.25,
          maxTtl: 0.67,
          drag: 2.2,
          kind: 'smoke',
        });
      }
    } else if (ring.kind === 'mortar') {
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.3;
        const spd = 55 + Math.random() * 95;
        pushParticle(pool, {
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: 2.8,
          color: i % 2 === 0 ? '#ffe066' : '#ff7038',
          alpha: 0.95,
          ttl: 0.24 + Math.random() * 0.18,
          maxTtl: 0.42,
          drag: 3.8,
          kind: 'spark',
        });
      }
      for (let i = 0; i < 4; i++) {
        pushParticle(pool, {
          x: cx + (Math.random() - 0.5) * 10,
          y: cy + (Math.random() - 0.5) * 10,
          vx: (Math.random() - 0.5) * 28,
          vy: -16 - Math.random() * 20,
          size: 8 + Math.random() * 6,
          color: '#34241e',
          alpha: 0.5,
          ttl: 0.36 + Math.random() * 0.18,
          maxTtl: 0.54,
          drag: 2.4,
          kind: 'smoke',
        });
      }
    } else if (ring.kind === 'emp' || ring.kind === 'core_hit') {
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2 + Math.random() * 0.25;
        const spd = 65 + Math.random() * 90;
        pushParticle(pool, {
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: 3,
          color: i % 2 === 0 ? '#ff6b7a' : '#ffd1dc',
          alpha: 1,
          ttl: 0.28 + Math.random() * 0.16,
          maxTtl: 0.44,
          drag: 3.6,
          kind: 'spark',
        });
      }
    }
  }

  // 2. Fresh beams -> crackling Tesla jump sparks & Rail muzzle/bounce sparks!
  for (const b of state.beams) {
    if (b.maxTtl - b.ttl > 0.001 || b.points.length < 2) continue;
    const isElectric = b.color === 'tesla' || b.color === 'storm';
    const sparkColor =
      b.color === 'thermal'
        ? '#ff9d3b'
        : b.color === 'prism'
          ? '#8cfaff'
          : isElectric
            ? '#e8b3ff'
            : b.color === 'sunflare'
              ? '#fff29c'
              : '#6eefff';
    const ptsToSpark = isElectric ? b.points.slice(1) : b.points;
    for (const pt of ptsToSpark) {
      const px = pt.x * ts;
      const py = pt.y * ts;
      const count = isElectric ? 5 : 4;
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 45 + Math.random() * 90;
        pushParticle(pool, {
          x: px,
          y: py,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: isElectric ? 2.6 : 2.3,
          color: i === 0 ? '#ffffff' : sparkColor,
          alpha: 1,
          ttl: 0.18 + Math.random() * 0.14,
          maxTtl: 0.32,
          drag: 4.5,
          kind: 'spark',
        });
      }
    }
  }

  // 3. Flying mortar shells -> trailing parabolic smoke & ember puffs!
  for (const sh of state.shells) {
    const px = (sh.ax + (sh.tx - sh.ax) * sh.progress) * ts;
    const py = (sh.ay + (sh.ty - sh.ay) * sh.progress) * ts - Math.sin(sh.progress * Math.PI) * 52;
    pushParticle(pool, {
      x: px + (Math.random() - 0.5) * 3,
      y: py + (Math.random() - 0.5) * 3,
      vx: (Math.random() - 0.5) * 14,
      vy: 6 + Math.random() * 10,
      size: 4.4,
      color: sh.inferno ? '#ff8b38' : '#7a685f',
      alpha: 0.52,
      ttl: 0.24,
      maxTtl: 0.24,
      drag: 1.5,
      kind: 'smoke',
    });
  }

  // 4. Burning enemies -> rising micro fire embers
  for (const e of state.enemies) {
    if (e.burnTimer > 0 && Math.random() < 0.24) {
      pushParticle(pool, {
        x: e.x * ts + (Math.random() - 0.5) * 10,
        y: e.y * ts - e.radius * ts * 0.5,
        vx: (Math.random() - 0.5) * 18,
        vy: -28 - Math.random() * 24,
        size: 2.2,
        color: Math.random() < 0.5 ? '#ffe066' : '#ff6a26',
        alpha: 0.9,
        ttl: 0.22,
        maxTtl: 0.22,
        drag: 1.8,
        kind: 'ember',
      });
    }
  }
}

export function stepMazeVfxPool(pool: MazeVfxPool, dt: number): void {
  const kept: MazeParticle[] = [];
  for (const p of pool.particles) {
    p.ttl -= dt;
    if (p.ttl <= 0) continue;
    const damp = Math.max(0, 1 - p.drag * dt);
    p.vx *= damp;
    p.vy *= damp;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'smoke') p.size += dt * 10;
    kept.push(p);
  }
  pool.particles = kept;
}

export interface MazeRenderExtras {
  hoverCol: number | null;
  hoverRow: number | null;
  shake: number;
  animTime: number;
  vfx?: MazeVfxPool;
}

const TOWER_PALETTE: Record<StructureKind, { base: string; accent: string }> = {
  wall: { base: '#34445c', accent: '#8ca5c7' },
  tar: { base: '#3d2810', accent: '#e09a38' },
  rail: { base: '#12384a', accent: '#48e8ff' },
  mortar: { base: '#4a2016', accent: '#ff7038' },
  tesla: { base: '#2c1747', accent: '#c278ff' },
};

function drawClampedLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  y: number,
  color: string,
  boardW: number,
  boardH: number,
): void {
  ctx.save();
  ctx.font = 'bold 12px system-ui';
  ctx.textAlign = 'center';
  const metrics = ctx.measureText(text);
  const halfW = metrics.width * 0.5 + 10;
  const clampedX = Math.max(halfW, Math.min(boardW - halfW, cx));
  const clampedY = y < 18 ? Math.min(boardH - 8, y + TILE_SIZE + 22) : Math.min(boardH - 8, y);

  // Dark pill backdrop so hover callouts never clash with grid icons
  ctx.fillStyle = 'rgba(9, 13, 22, 0.9)';
  ctx.strokeStyle = 'rgba(96, 132, 180, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(clampedX - halfW + 2, clampedY - 14, halfW * 2 - 4, 19, 5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.fillText(text, clampedX, clampedY);
  ctx.restore();
}

function drawSynergyLinks(
  ctx: CanvasRenderingContext2D,
  state: MazeForgeState,
  originCol: number,
  originRow: number,
  kind: StructureKind,
  animTime: number,
): void {
  const ts = TILE_SIZE;
  const ox = (originCol + 0.5) * ts;
  const oy = (originRow + 0.5) * ts;

  ctx.save();
  ctx.setLineDash([5, 5]);
  ctx.lineDashOffset = -animTime * 28;
  ctx.lineWidth = 1.8;

  if (kind === 'tesla') {
    // Highlight friendly Tesla relay links within 4.5 tiles!
    for (const tw of state.towers) {
      if (tw.kind !== 'tesla' || (tw.col === originCol && tw.row === originRow)) continue;
      if (Math.hypot(tw.col - originCol, tw.row - originRow) <= 4.5) {
        const tx = (tw.col + 0.5) * ts;
        const ty = (tw.row + 0.5) * ts;
        ctx.strokeStyle = 'rgba(202, 134, 255, 0.72)';
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      }
    }
  } else if (kind === 'tar' || kind === 'mortar') {
    const partnerKind: StructureKind = kind === 'tar' ? 'mortar' : 'tar';
    for (const tw of state.towers) {
      if (tw.kind !== partnerKind) continue;
      if (Math.hypot(tw.col - originCol, tw.row - originRow) <= 5.8) {
        ctx.strokeStyle = 'rgba(255, 168, 56, 0.65)';
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo((tw.col + 0.5) * ts, (tw.row + 0.5) * ts);
        ctx.stroke();
      }
    }
  } else if (kind === 'rail') {
    // Highlight nearby Runic Braziers that amplify rail beams by +40%!
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        if (state.terrain[idxOf(c, r)] !== 'brazier') continue;
        if (Math.hypot(c - originCol, r - originRow) <= 7.2) {
          ctx.strokeStyle = 'rgba(255, 214, 90, 0.6)';
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo((c + 0.5) * ts, (r + 0.5) * ts);
          ctx.stroke();
        }
      }
    }
  }
  ctx.restore();
}

function drawJaggedLightningSegment(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  seed: number,
  jitterPx: number,
): void {
  const dx = bx - ax;
  const dy = by - ay;
  const segLen = Math.hypot(dx, dy);
  if (segLen < 1) return;
  const nx = -dy / segLen;
  const ny = dx / segLen;
  const steps = Math.max(4, Math.min(10, Math.ceil(segLen / 18)));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const wave = Math.sin(seed * 13.7 + i * 7.3) * 0.65 + Math.cos(seed * 29.1 + i * 11.1) * 0.35;
    const off = wave * jitterPx * Math.sin(t * Math.PI);
    ctx.lineTo(ax + dx * t + nx * off, ay + dy * t + ny * off);
  }
  ctx.lineTo(bx, by);
}

export function renderMazeForge(
  ctx: CanvasRenderingContext2D,
  state: MazeForgeState,
  extras: MazeRenderExtras,
): void {
  const ts = TILE_SIZE;
  const w = GRID_COLS * ts;
  const h = GRID_ROWS * ts;
  if (ctx.canvas.width !== w || ctx.canvas.height !== h) {
    ctx.canvas.width = w;
    ctx.canvas.height = h;
  }

  ctx.save();
  ctx.clearRect(0, 0, w, h);

  if (extras.shake > 0.2) {
    ctx.translate(Math.sin(extras.animTime * 91) * extras.shake, Math.cos(extras.animTime * 113) * extras.shake);
  }

  // 1. Forged tabletop stone grid + terrain tiles
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const x = c * ts;
      const y = r * ts;
      const t = state.terrain[idxOf(c, r)]!;
      const even = (c + r) % 2 === 0;

      ctx.fillStyle = even ? '#131925' : '#101520';
      ctx.fillRect(x, y, ts, ts);
      ctx.strokeStyle = 'rgba(62, 86, 122, 0.16)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, ts - 1, ts - 1);

      if (t === 'rock') {
        ctx.fillStyle = '#070a10';
        ctx.fillRect(x + 6, y + 8, ts - 8, ts - 8);
        ctx.fillStyle = '#252e3f';
        ctx.strokeStyle = '#4c5f7d';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(x + 5, y + 5, ts - 10, ts - 10, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(180, 208, 248, 0.12)';
        ctx.fillRect(x + 9, y + 9, ts - 18, 10);
      } else if (t === 'brazier') {
        const pulse = 0.72 + Math.sin(extras.animTime * 5 + c) * 0.28;
        const grad = ctx.createRadialGradient(x + ts * 0.5, y + ts * 0.5, 4, x + ts * 0.5, y + ts * 0.5, ts * 0.52);
        grad.addColorStop(0, `rgba(255, 196, 68, ${0.46 * pulse})`);
        grad.addColorStop(0.65, `rgba(255, 102, 34, ${0.2 * pulse})`);
        grad.addColorStop(1, 'rgba(255, 90, 24, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, ts, ts);

        ctx.strokeStyle = '#ffae38';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x + ts * 0.5, y + 8);
        ctx.lineTo(x + ts - 8, y + ts * 0.5);
        ctx.lineTo(x + ts * 0.5, y + ts - 8);
        ctx.lineTo(x + 8, y + ts * 0.5);
        ctx.closePath();
        ctx.stroke();

        ctx.fillStyle = '#ffe082';
        ctx.font = 'bold 10px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('🔥+40%', x + ts * 0.5, y + ts * 0.5 + 3.5);
      } else if (t === 'spawn') {
        const cx = x + ts * 0.5;
        const cy = y + ts * 0.5;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(extras.animTime * 2.2);
        ctx.strokeStyle = '#ff5c7c';
        ctx.shadowColor = '#ff3860';
        ctx.shadowBlur = 14;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, ts * 0.34, 0, Math.PI * 1.5);
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#ffd1dc';
        ctx.font = 'bold 11px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText(r < 5 ? '入口A' : '入口B', cx, cy + 4);
      } else if (t === 'core') {
        const cx = x + ts * 0.5;
        const cy = y + ts * 0.5;
        const low = state.lives <= 6;
        ctx.save();
        ctx.shadowColor = low ? '#ff4455' : '#4ce39a';
        ctx.shadowBlur = 18;
        ctx.fillStyle = low ? '#4a141f' : '#12382b';
        ctx.strokeStyle = low ? '#ff5666' : '#4ce39a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, ts * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 15px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText(String(state.lives), cx, cy + 5);
      }
    }
  }

  // 2. Seamless Connected Oil Puddles & Volatile Oil Rivers
  for (const p of state.puddles) {
    const cx = (p.col + 0.5) * ts;
    const cy = (p.row + 0.5) * ts;
    const alpha = Math.min(1, p.ttl / 1.2);
    ctx.save();
    ctx.globalAlpha = alpha * 0.88;
    for (const q of state.puddles) {
      if (q === p || q.col < p.col || (q.col === p.col && q.row < p.row)) continue;
      const d = Math.hypot(p.col - q.col, p.row - q.row);
      if (d <= (p.volatile || q.volatile ? 1.55 : 1.1)) {
        ctx.strokeStyle = p.ignitedFlash > 0 ? '#ff9d2e' : p.volatile ? '#5c3412' : '#291c10';
        ctx.lineWidth = ts * 0.48;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo((q.col + 0.5) * ts, (q.row + 0.5) * ts);
        ctx.stroke();
      }
    }
    ctx.fillStyle = p.ignitedFlash > 0 ? '#ff8a24' : p.gravity ? '#2c163d' : p.volatile ? '#4f2c0e' : '#281b0e';
    ctx.strokeStyle = p.ignitedFlash > 0 ? '#fff080' : p.gravity ? '#c282ff' : p.volatile ? '#ff9933' : '#855826';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, ts * 0.37, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Subtle shimmering sheen on oil puddle
    ctx.fillStyle = p.ignitedFlash > 0 ? 'rgba(255, 250, 180, 0.7)' : 'rgba(255, 196, 102, 0.22)';
    ctx.beginPath();
    ctx.ellipse(cx - 5, cy - 5, 6, 3.2, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 3. Live BFS Path Trails (plus hypothetical preview path when building on an empty tile!)
  const hoverTower =
    extras.hoverCol !== null && extras.hoverRow !== null
      ? state.towers.find((t) => t.col === extras.hoverCol && t.row === extras.hoverRow) ?? null
      : null;
  const isBuildTool = state.selectedTool !== 'sunflare' && state.selectedTool !== 'inspect';
  const hoverValidCheck =
    extras.hoverCol !== null &&
    extras.hoverRow !== null &&
    isBuildTool &&
    !hoverTower &&
    state.phase !== 'won' &&
    state.phase !== 'lost'
      ? previewPlacement(
          state.terrain,
          state.towers,
          state.spawns,
          state.core,
          state.enemies,
          extras.hoverCol,
          extras.hoverRow,
        )
      : null;

  const drawPaths = (field: readonly number[], preview: boolean) => {
    state.spawns.forEach((sp, i) => {
      const pts = tracePathFrom(sp, field);
      if (pts.length < 2) return;
      ctx.save();
      ctx.strokeStyle = preview
        ? '#ffe066'
        : i === 0
          ? 'rgba(72, 232, 255, 0.34)'
          : 'rgba(185, 117, 255, 0.32)';
      ctx.lineWidth = preview ? 3.2 : 2.2;
      ctx.setLineDash([7, 7]);
      ctx.lineDashOffset = -extras.animTime * (preview ? 52 : 28);
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach((pt, idx) => {
        const px = (pt.col + 0.5) * ts;
        const py = (pt.row + 0.5) * ts;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.restore();
    });
  };

  drawPaths(state.distField, false);
  if (hoverValidCheck?.legal) {
    drawPaths(hoverValidCheck.distField, true);
  }

  // 4. Selected Tower Range Circle + Blueprint Synergy Links
  if (state.selectedTowerId !== null) {
    const sel = state.towers.find((t) => t.id === state.selectedTowerId);
    if (sel) {
      const r = STRUCTURE_SPECS[sel.kind].rangeTiles * ts;
      const cx = (sel.col + 0.5) * ts;
      const cy = (sel.row + 0.5) * ts;
      if (r > 0) {
        ctx.save();
        ctx.fillStyle = 'rgba(72, 232, 255, 0.08)';
        ctx.strokeStyle = 'rgba(72, 232, 255, 0.58)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      drawSynergyLinks(ctx, state, sel.col, sel.row, sel.kind, extras.animTime);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(sel.col * ts + 2, sel.row * ts + 2, ts - 4, ts - 4);
    }
  }

  // 5. Towers & Fortress Walls (with recoil kickback & glowing muzzle flash!)
  for (const tw of state.towers) {
    const x = tw.col * ts;
    const y = tw.row * ts;
    const cx = x + ts * 0.5;
    const cy = y + ts * 0.5;
    const pal = TOWER_PALETTE[tw.kind];
    const disrupted = tw.disruptedTimer > 0;
    const upgraded = tw.branch !== 'base';
    const kick = tw.recoil * 5.2;

    ctx.save();
    // Base pad shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.fillRect(x + 6, y + 7, ts - 10, ts - 10);

    // Pedestal
    ctx.fillStyle = disrupted ? '#3b151e' : pal.base;
    ctx.strokeStyle = disrupted ? '#ff5666' : upgraded ? '#ffe066' : tw.fireFlash > 0.08 ? '#ffffff' : pal.accent;
    ctx.lineWidth = upgraded ? 2.8 : 2;
    ctx.beginPath();
    ctx.roundRect(x + 5, y + 5, ts - 10, ts - 10, tw.kind === 'wall' ? 5 : 9);
    ctx.fill();
    ctx.stroke();

    if (tw.kind === 'wall') {
      ctx.strokeStyle = 'rgba(180, 206, 240, 0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 12, y + 12);
      ctx.lineTo(x + ts - 12, y + ts - 12);
      ctx.moveTo(x + ts - 12, y + 12);
      ctx.lineTo(x + 12, y + ts - 12);
      ctx.stroke();
    } else if (tw.kind === 'tar') {
      const pulse = 1 + tw.recoil * 0.16;
      ctx.translate(cx, cy);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = tw.branch === 'gravity_tar' ? '#9e5eff' : tw.branch === 'volatile_oil' ? '#ff922b' : '#c98630';
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffe6a8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(-4, -3, 3.5, 0, Math.PI * 2);
      ctx.stroke();
    } else if (tw.kind === 'rail') {
      ctx.translate(cx, cy);
      ctx.rotate(tw.angle);
      ctx.translate(-kick, 0);
      ctx.fillStyle = tw.branch === 'thermal_rail' ? '#ff7c38' : '#48e8ff';
      ctx.fillRect(-4, -8, 25, 5);
      ctx.fillRect(-4, 3, 25, 5);
      if (tw.branch === 'prism_rail') {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(15, 0);
        ctx.lineTo(4, -9);
        ctx.lineTo(4, 9);
        ctx.closePath();
        ctx.fill();
      }
      if (tw.fireFlash > 0.08) {
        ctx.fillStyle = tw.branch === 'thermal_rail' ? '#ffcf66' : '#c6fbff';
        ctx.shadowColor = tw.branch === 'thermal_rail' ? '#ff7c38' : '#48e8ff';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(22, 0, 6.5 * (tw.fireFlash / 0.24), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (tw.kind === 'mortar') {
      ctx.translate(cx, cy);
      ctx.rotate(tw.angle);
      ctx.translate(-kick, 0);
      ctx.fillStyle = tw.branch === 'inferno_mortar' ? '#ff9d2e' : '#ff6e38';
      ctx.beginPath();
      ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#24100a';
      ctx.beginPath();
      ctx.arc(6.5, 0, 6.5, 0, Math.PI * 2);
      ctx.fill();
      if (tw.branch === 'cluster_mortar') {
        ctx.strokeStyle = '#ffe066';
        ctx.lineWidth = 2;
        ctx.strokeRect(-11, -11, 22, 22);
      }
      if (tw.fireFlash > 0.08) {
        ctx.fillStyle = '#ffe47a';
        ctx.shadowColor = '#ff6a1a';
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(13, 0, 8 * (tw.fireFlash / 0.26), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (tw.kind === 'tesla') {
      const surge = tw.fireFlash > 0.04;
      ctx.strokeStyle = tw.branch === 'amp_tesla' ? '#ffe066' : '#d294ff';
      ctx.lineWidth = surge ? 3.2 : 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy, 13 + (surge ? 2 : 0), 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = tw.branch === 'amp_tesla' ? '#ffe066' : '#c278ff';
      ctx.shadowBlur = surge ? 22 : 12;
      ctx.beginPath();
      ctx.arc(cx, cy, surge ? 7.2 : 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (upgraded) {
      ctx.fillStyle = '#ffe066';
      ctx.font = 'bold 11px system-ui';
      ctx.textAlign = 'right';
      ctx.fillText('★', x + ts - 7, y + 16);
    }
    if (disrupted) {
      ctx.fillStyle = '#ff6b7a';
      ctx.font = 'bold 10px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(`瘫痪 ${tw.disruptedTimer.toFixed(1)}s`, cx, y - 3);
    }
  }

  // 6. Hover Placement Ghost / Inspect Highlight / Unmistakable [Q] Sunflare Reticle!
  if (extras.hoverCol !== null && extras.hoverRow !== null && state.phase !== 'won' && state.phase !== 'lost') {
    const hx = extras.hoverCol * ts;
    const hy = extras.hoverRow * ts;
    const hcx = hx + ts * 0.5;
    const hcy = hy + ts * 0.5;

    if (state.selectedTool === 'sunflare') {
      const radPx = 2.1 * ts;
      const pulse = 0.85 + Math.sin(extras.animTime * 9) * 0.15;
      ctx.save();
      const grad = ctx.createRadialGradient(hcx, hcy, 8, hcx, hcy, radPx);
      grad.addColorStop(0, 'rgba(255, 238, 128, 0.34)');
      grad.addColorStop(0.75, 'rgba(255, 168, 42, 0.16)');
      grad.addColorStop(1, 'rgba(255, 120, 28, 0.04)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(hcx, hcy, radPx, 0, Math.PI * 2);
      ctx.fill();

      // Rotating dashed targeting ring + inner crosshair
      ctx.strokeStyle = '#ffe678';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([10, 6]);
      ctx.lineDashOffset = -extras.animTime * 40;
      ctx.beginPath();
      ctx.arc(hcx, hcy, radPx * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = 'rgba(255, 250, 200, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(hcx - 16, hcy);
      ctx.lineTo(hcx + 16, hcy);
      ctx.moveTo(hcx, hcy - 16);
      ctx.lineTo(hcx, hcy + 16);
      ctx.stroke();
      ctx.restore();

      // Live target & oil preview count right above reticle!
      const tx = extras.hoverCol + 0.5;
      const ty = extras.hoverRow + 0.5;
      const hitEnemies = state.enemies.filter((e) => e.hp > 0 && Math.hypot(e.x - tx, e.y - ty) <= 2.1 + e.radius).length;
      const hitOils = state.puddles.filter((p) => Math.hypot(p.col + 0.5 - tx, p.row + 0.5 - ty) <= 2.3).length;
      const flareLabel =
        hitEnemies > 0 || hitOils > 0
          ? `☀ 点击降临！命中 ${hitEnemies} 敌${hitOils > 0 ? ` · 引爆 ${hitOils} 油池` : ''}`
          : '☀ 炽日瞄准中 · 左键施放 / 右键取消';
      drawClampedLabel(ctx, flareLabel, hcx, hy - 8, '#ffe678', w, h);
    } else if (hoverTower) {
      // Hovering an existing tower ALWAYS offers clean inspect/upgrade cue (never red "已有建筑" spam!)
      const sp = STRUCTURE_SPECS[hoverTower.kind];
      ctx.save();
      ctx.strokeStyle = '#6ef4ff';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(hx + 2, hy + 2, ts - 4, ts - 4);
      ctx.restore();
      const tip = hoverTower.kind === 'wall' ? '折路石墙 · 左键原地升塔/拆除' : `${sp.name} · 左键查看数值/升级分支`;
      drawClampedLabel(ctx, tip, hcx, hy - 8, '#8cfaff', w, h);
    } else if (state.terrain[idxOf(extras.hoverCol, extras.hoverRow)] === 'brazier') {
      drawClampedLabel(ctx, '🔥+40% 增幅火盆：光束/炮弹/油爆经过增伤点火（不可建塔）', hcx, hy - 8, '#ffe082', w, h);
    } else if (isBuildTool && hoverValidCheck) {
      const toolKind = state.selectedTool as StructureKind;
      const spec = STRUCTURE_SPECS[toolKind];
      const afford = state.gold >= spec.cost;
      const ok = hoverValidCheck.legal && afford;
      ctx.save();
      if (hoverValidCheck.legal && spec.rangeTiles > 0) {
        ctx.fillStyle = afford ? 'rgba(72, 232, 255, 0.08)' : 'rgba(255, 184, 64, 0.05)';
        ctx.strokeStyle = afford ? 'rgba(72, 232, 255, 0.48)' : 'rgba(255, 184, 64, 0.32)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(hcx, hcy, spec.rangeTiles * ts, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        drawSynergyLinks(ctx, state, extras.hoverCol, extras.hoverRow, toolKind, extras.animTime);
      }
      ctx.fillStyle = ok ? 'rgba(76, 227, 154, 0.25)' : 'rgba(255, 86, 102, 0.3)';
      ctx.strokeStyle = ok ? '#4ce39a' : '#ff5666';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(hx + 3, hy + 3, ts - 6, ts - 6);
      ctx.fillRect(hx + 3, hy + 3, ts - 6, ts - 6);
      ctx.restore();

      const curMean =
        state.spawns.reduce((acc, sp) => acc + (state.distField[idxOf(sp.col, sp.row)] ?? 0), 0) / state.spawns.length;
      const delta = hoverValidCheck.meanPathLength - curMean;
      const txt = !hoverValidCheck.legal
        ? hoverValidCheck.reason ?? '不可建造'
        : !afford
          ? `金币不足 (${spec.cost}g)`
          : delta > 0.1
            ? `折路 +${delta.toFixed(1)} 格！(${spec.cost}g)`
            : `${spec.name} (${spec.cost}g)`;
      drawClampedLabel(ctx, txt, hcx, hy - 8, ok ? (delta > 0.1 ? '#ffe066' : '#8ef7c5') : '#ff7b89', w, h);
    }
  }

  // 7. Enemies, Unmistakable Status Badges & Boss EMP 900-950ms Telegraphs!
  for (const e of state.enemies) {
    const ex = e.x * ts;
    const ey = e.y * ts;
    const er = e.radius * ts;

    // Boss EMP telegraph beam
    if (e.telegraphTimer > 0 && e.telegraphTargetTowerId !== null) {
      const tw = state.towers.find((t) => t.id === e.telegraphTargetTowerId);
      if (tw) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 72, 92, 0.94)';
        ctx.lineWidth = 3 + (1 - e.telegraphTimer / 0.95) * 5;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo((tw.col + 0.5) * ts, (tw.row + 0.5) * ts);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Slowed icy ring beneath enemy
    if (e.slowTimer > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(92, 224, 255, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ex, ey, er + 2.5, 0.2, Math.PI - 0.2);
      ctx.stroke();
      ctx.restore();
    }

    // Oiled glossy amber rim + dripping beads
    if (e.oiledTimer > 0) {
      ctx.save();
      ctx.strokeStyle = '#ff9d2e';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(ex, ey, er + 4.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffae38';
      for (let d = 0; d < 3; d++) {
        const a = extras.animTime * 2.8 + (d / 3) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(ex + Math.cos(a) * (er + 4.2), ey + Math.sin(a) * (er + 4.2), 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Vulnerable (+60%) pulsing violet cross-reticle!
    if (e.vulnerableTimer > 0) {
      ctx.save();
      ctx.strokeStyle = '#df9eff';
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(ex, ey, er + 7.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#f2ccff';
      ctx.font = 'bold 9px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('易伤', ex, ey + er + 13);
      ctx.restore();
    }

    ctx.save();
    ctx.fillStyle =
      e.hitFlash > 0
        ? '#ffffff'
        : e.kind === 'leviathan'
          ? '#7a1628'
          : e.kind === 'wallbreaker'
            ? '#8f2432'
            : e.kind === 'armored'
              ? '#495a73'
              : e.kind === 'splitter'
                ? '#45a86b'
                : e.kind === 'minisplit'
                  ? '#7be39b'
                  : e.kind === 'runner'
                    ? '#ff9242'
                    : '#e24c60';
    ctx.strokeStyle = e.burnTimer > 0 ? '#ffe066' : e.armor >= 0.35 ? '#9fc5f8' : '#120c10';
    ctx.lineWidth = e.armor >= 0.35 ? 3 : 1.6;

    if (e.kind === 'armored' || e.kind === 'wallbreaker' || e.kind === 'leviathan') {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const px = ex + Math.cos(a) * er;
        const py = ey + Math.sin(a) * er;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (e.kind === 'runner') {
      ctx.beginPath();
      ctx.moveTo(ex + er, ey);
      ctx.lineTo(ex, ey - er);
      ctx.lineTo(ex - er, ey);
      ctx.lineTo(ex, ey + er);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(ex, ey, er, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Flickering flame tongues on Burning enemies!
    if (e.burnTimer > 0) {
      const flick = Math.sin(extras.animTime * 28 + e.id) * 2.5;
      ctx.fillStyle = '#ff8824';
      ctx.beginPath();
      ctx.moveTo(ex - 5, ey - er * 0.4);
      ctx.lineTo(ex + flick * 0.6, ey - er - 9 - Math.abs(flick));
      ctx.lineTo(ex + 5, ey - er * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff080';
      ctx.beginPath();
      ctx.moveTo(ex - 2.5, ey - er * 0.4);
      ctx.lineTo(ex + flick * 0.4, ey - er - 5);
      ctx.lineTo(ex + 2.5, ey - er * 0.4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Crisp HP bar
    if (e.hp < e.maxHp || e.kind === 'leviathan' || e.kind === 'wallbreaker') {
      const bw = Math.max(22, er * 2.1);
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillRect(ex - bw * 0.5, ey - er - 10, bw, 4.5);
      ctx.fillStyle = e.kind === 'leviathan' ? '#ffbe38' : '#ff5666';
      ctx.fillRect(ex - bw * 0.5, ey - er - 10, bw * Math.max(0, e.hp / e.maxHp), 4.5);
    }
  }

  // 8. Arcing Mortar Shells (Ground Shadow + Impact Ring + Fiery Comet Tail!)
  for (const sh of state.shells) {
    const gx = (sh.ax + (sh.tx - sh.ax) * sh.progress) * ts;
    const gy = (sh.ay + (sh.ty - sh.ay) * sh.progress) * ts;
    const arcH = Math.sin(sh.progress * Math.PI) * 52;
    const px = gx;
    const py = gy - arcH;

    // Ground drop shadow + subtle landing zone cue
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(gx, gy + 3, 6.5 - arcH * 0.04, 3.6 - arcH * 0.02, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 132, 48, ${0.15 + sh.progress * 0.35})`;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(sh.tx * ts, sh.ty * ts, sh.radius * ts * (0.4 + sh.progress * 0.6), 0, Math.PI * 2);
    ctx.stroke();

    // Parabolic fiery comet tail
    for (let k = 1; k <= 4; k++) {
      const tp = Math.max(0, sh.progress - k * 0.055);
      const txp = (sh.ax + (sh.tx - sh.ax) * tp) * ts;
      const typ = (sh.ay + (sh.ty - sh.ay) * tp) * ts - Math.sin(tp * Math.PI) * 52;
      ctx.fillStyle = k <= 2 ? `rgba(255, 192, 68, ${0.7 - k * 0.14})` : `rgba(255, 102, 34, ${0.5 - k * 0.09})`;
      ctx.beginPath();
      ctx.arc(txp, typ, Math.max(1.8, 5.5 - k * 0.9), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#fff5b8';
    ctx.shadowColor = '#ff6a1a';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(px, py, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 9. Beams (Jagged Crackling Tesla/Storm Arcs + Radiant Rail/Prism/Sunflare!)
  for (let bi = 0; bi < state.beams.length; bi++) {
    const b = state.beams[bi]!;
    if (b.points.length < 2) continue;
    const alpha = Math.max(0, b.ttl / b.maxTtl);
    const isElectric = b.color === 'tesla' || b.color === 'storm';
    const col =
      b.color === 'thermal'
        ? '#ff8833'
        : b.color === 'prism'
          ? '#6ef7ff'
          : b.color === 'storm'
            ? '#e89eff'
            : b.color === 'tesla'
              ? '#c57dff'
              : b.color === 'sunflare'
                ? '#ffe066'
                : '#48e8ff';

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const buildPath = (jitter: number) => {
      ctx.beginPath();
      ctx.moveTo(b.points[0]!.x * ts, b.points[0]!.y * ts);
      for (let idx = 1; idx < b.points.length; idx++) {
        const prev = b.points[idx - 1]!;
        const cur = b.points[idx]!;
        if (isElectric) {
          drawJaggedLightningSegment(
            ctx,
            prev.x * ts,
            prev.y * ts,
            cur.x * ts,
            cur.y * ts,
            extras.animTime * 2.5 + bi * 3.1 + idx * 1.7,
            jitter,
          );
        } else {
          ctx.lineTo(cur.x * ts, cur.y * ts);
        }
      }
    };

    // Outer luminous bloom
    buildPath(isElectric ? 10 : 0);
    ctx.strokeStyle = col;
    ctx.shadowColor = col;
    ctx.shadowBlur = isElectric ? 18 : 12;
    ctx.globalAlpha = alpha * (isElectric ? 0.72 : 0.55);
    ctx.lineWidth = b.width * (isElectric ? 3.0 : 2.6);
    ctx.stroke();

    // Hot white-core arc
    buildPath(isElectric ? 7 : 0);
    ctx.strokeStyle = '#ffffff';
    ctx.shadowBlur = 0;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = Math.max(1.8, b.width * 0.62);
    ctx.stroke();

    // Electric node flashes on jumped targets/relays
    if (isElectric) {
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = col;
      ctx.shadowBlur = 14;
      for (let idx = 1; idx < b.points.length; idx++) {
        const pt = b.points[idx]!;
        ctx.beginPath();
        ctx.arc(pt.x * ts, pt.y * ts, (b.color === 'storm' ? 5.5 : 4.2) * alpha, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 10. Shockwave Rings (Oil Wildfire Booms, Mortar, Sunflare, Gravity Pull, EMP)
  for (const ring of state.rings) {
    const alpha = Math.max(0, ring.ttl / ring.maxTtl);
    const rx = ring.x * ts;
    const ry = ring.y * ts;
    const rad = Math.max(3, ring.radius * ts);
    ctx.save();
    ctx.beginPath();
    ctx.arc(rx, ry, rad, 0, Math.PI * 2);
    if (ring.kind === 'oil_boom') {
      const grad = ctx.createRadialGradient(rx, ry, rad * 0.15, rx, ry, rad);
      grad.addColorStop(0, `rgba(255, 240, 140, ${alpha * 0.65})`);
      grad.addColorStop(0.55, `rgba(255, 118, 28, ${alpha * 0.48})`);
      grad.addColorStop(1, `rgba(255, 72, 16, 0)`);
      ctx.fillStyle = grad;
      ctx.strokeStyle = `rgba(255, 232, 118, ${alpha})`;
      ctx.lineWidth = 5.5;
      ctx.fill();
      ctx.stroke();
    } else if (ring.kind === 'sunflare') {
      const grad = ctx.createRadialGradient(rx, ry, rad * 0.1, rx, ry, rad);
      grad.addColorStop(0, `rgba(255, 255, 224, ${alpha * 0.8})`);
      grad.addColorStop(0.6, `rgba(255, 200, 56, ${alpha * 0.45})`);
      grad.addColorStop(1, `rgba(255, 120, 24, 0)`);
      ctx.fillStyle = grad;
      ctx.strokeStyle = `rgba(255, 250, 180, ${alpha})`;
      ctx.lineWidth = 7.5;
      ctx.fill();
      ctx.stroke();
    } else if (ring.kind === 'gravity') {
      ctx.strokeStyle = `rgba(185, 117, 255, ${alpha})`;
      ctx.lineWidth = 3.2;
      ctx.stroke();
    } else if (ring.kind === 'emp' || ring.kind === 'core_hit') {
      ctx.strokeStyle = `rgba(255, 86, 102, ${alpha})`;
      ctx.lineWidth = 4.2;
      ctx.stroke();
    } else {
      ctx.fillStyle = `rgba(255, 130, 56, ${alpha * 0.28})`;
      ctx.strokeStyle = `rgba(255, 184, 78, ${alpha})`;
      ctx.lineWidth = 3.2;
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // 11. Procedural Sparks, Embers & Blast Smoke!
  if (extras.vfx) {
    for (const p of extras.vfx.particles) {
      const ratio = Math.max(0, p.ttl / p.maxTtl);
      ctx.save();
      ctx.globalAlpha = p.alpha * ratio;
      ctx.fillStyle = p.color;
      if (p.kind !== 'smoke') {
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 8;
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1, p.size * (p.kind === 'smoke' ? 1 : ratio * 0.8 + 0.3)), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 12. Subtle Thermal Vignette Pulse on >=3-Chain Dominoes & Sunflare Strikes!
  if (state.wildfireFlash > 0.02) {
    ctx.save();
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.3, w * 0.5, h * 0.5, Math.max(w, h) * 0.62);
    vig.addColorStop(0, 'rgba(255, 140, 32, 0)');
    vig.addColorStop(1, `rgba(255, 112, 24, ${state.wildfireFlash * 0.32})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // 13. Floating Domino Chain & Gold Pop Callouts
  for (const p of state.pops) {
    const alpha = Math.min(1, (p.ttl / p.maxTtl) * 1.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = p.big ? '900 17px system-ui' : 'bold 12px system-ui';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(8, 10, 16, 0.92)';
    ctx.strokeText(p.text, p.x * ts, p.y * ts);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x * ts, p.y * ts);
    ctx.restore();
  }

  ctx.restore();
}

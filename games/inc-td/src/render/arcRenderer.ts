/**
 * High-contrast, zero-mystery 2D Canvas renderer for Toy A: 《电弧熔炉》(Arc Relay).
 */
import {
  computeArcPreviewLinks,
  CORE_RADIUS,
  getArcStats,
  LINK_RANGE,
  MAX_BUILD_RADIUS,
  MIN_CORE_DIST,
  type ArcRelayState,
  type RelayKind,
} from '../core/arcRelay';
import { ARENA_HALF_H, ARENA_HALF_W, dist } from '../core/math';

const NODE_COLORS: Record<RelayKind, { fill: string; stroke: string; glow: string }> = {
  prism: { fill: '#103b4a', stroke: '#38e8ff', glow: 'rgba(56, 232, 255, 0.45)' },
  capacitor: { fill: '#472c0c', stroke: '#ffb638', glow: 'rgba(255, 182, 56, 0.5)' },
  vortex: { fill: '#33144a', stroke: '#c46bff', glow: 'rgba(196, 107, 255, 0.48)' },
};

const BEAM_COLORS = {
  core: '#6ae8ff',
  prism: '#38f2ff',
  capacitor: '#ffbe44',
  vortex: '#cf7aff',
  cascade: '#ffe878',
};

export interface ArcRenderExtras {
  hoverX: number;
  hoverY: number;
  pointerInCanvas: boolean;
  draggingNodeId: number | null;
  shake: number;
}

export function renderArcRelay(
  ctx: CanvasRenderingContext2D,
  state: ArcRelayState,
  extras: ArcRenderExtras,
): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const scaleX = w / (ARENA_HALF_W * 2);
  const scaleY = h / (ARENA_HALF_H * 2);
  const scale = Math.min(scaleX, scaleY);

  ctx.save();
  ctx.clearRect(0, 0, w, h);

  // Deep volcanic foundry backdrop
  const bg = ctx.createRadialGradient(cx, cy, 40, cx, cy, w * 0.65);
  bg.addColorStop(0, '#121b2c');
  bg.addColorStop(0.55, '#0b101b');
  bg.addColorStop(1, '#06080f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle camera shake
  if (extras.shake > 0.2) {
    const jx = (Math.sin(state.time * 73) * extras.shake);
    const jy = (Math.cos(state.time * 91) * extras.shake);
    ctx.translate(jx, jy);
  }

  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Subtle grid & build zone boundaries
  ctx.strokeStyle = 'rgba(72, 104, 152, 0.12)';
  ctx.lineWidth = 1;
  for (let gx = -440; gx <= 440; gx += 40) {
    ctx.beginPath();
    ctx.moveTo(gx, -ARENA_HALF_H);
    ctx.lineTo(gx, ARENA_HALF_H);
    ctx.stroke();
  }
  for (let gy = -280; gy <= 280; gy += 40) {
    ctx.beginPath();
    ctx.moveTo(-ARENA_HALF_W, gy);
    ctx.lineTo(ARENA_HALF_W, gy);
    ctx.stroke();
  }

  // Build zone outer ring + core link range ring
  ctx.save();
  ctx.setLineDash([7, 7]);
  ctx.strokeStyle = 'rgba(56, 232, 255, 0.17)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, MAX_BUILD_RADIUS, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.beginPath();
  ctx.arc(0, 0, MIN_CORE_DIST, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const stats = getArcStats(state.meta);

  // Cursor magnet ring
  if (extras.pointerInCanvas && state.phase === 'playing') {
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.16)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(extras.hoverX, extras.hoverY, stats.magnetRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Ghost node preview + live topology links preview!
  const canSpawnMore = state.nodes.length < stats.nodeCap;
  const hoverDist = Math.hypot(extras.hoverX, extras.hoverY);
  const validPlacement =
    extras.pointerInCanvas &&
    extras.draggingNodeId === null &&
    canSpawnMore &&
    hoverDist >= MIN_CORE_DIST &&
    hoverDist <= MAX_BUILD_RADIUS &&
    state.nodes.every((n) => dist(extras.hoverX, extras.hoverY, n.x, n.y) >= 50);

  const previewLinks = computeArcPreviewLinks(
    state.nodes,
    state.meta,
    validPlacement ? { kind: state.selectedKind, x: extras.hoverX, y: extras.hoverY } : null,
  );

  // Draw dashed topology conduit preview
  ctx.save();
  ctx.setLineDash([6, 6]);
  ctx.lineDashOffset = -state.time * 42;
  for (const link of previewLinks) {
    ctx.strokeStyle = link.kind === 'core' ? 'rgba(106, 232, 255, 0.34)' : `${NODE_COLORS[link.kind].stroke}55`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(link.ax, link.ay);
    ctx.lineTo(link.bx, link.by);
    ctx.stroke();
  }
  ctx.restore();

  // Expanding / contracting rings (Nova / Vortex / Overdrive)
  for (const ring of state.rings) {
    const alpha = Math.max(0, ring.ttl / ring.maxTtl);
    ctx.save();
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, Math.max(2, ring.radius), 0, Math.PI * 2);
    if (ring.kind === 'nova') {
      ctx.strokeStyle = `rgba(255, 190, 68, ${alpha})`;
      ctx.fillStyle = `rgba(255, 168, 42, ${alpha * 0.22})`;
      ctx.lineWidth = 5 * alpha + 1;
      ctx.fill();
      ctx.stroke();
    } else if (ring.kind === 'vortex') {
      ctx.strokeStyle = `rgba(196, 107, 255, ${alpha * 0.9})`;
      ctx.lineWidth = 3;
      ctx.stroke();
    } else if (ring.kind === 'overdrive') {
      ctx.strokeStyle = `rgba(255, 118, 64, ${alpha * 0.9})`;
      ctx.lineWidth = 4;
      ctx.stroke();
    } else if (ring.kind === 'shield_break') {
      ctx.strokeStyle = `rgba(98, 245, 255, ${alpha})`;
      ctx.lineWidth = 4;
      ctx.stroke();
    } else {
      ctx.strokeStyle = `rgba(255, 80, 96, ${alpha})`;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Active energy beams (outer glow + crisp inner core)
  for (const b of state.beams) {
    const alpha = Math.max(0, b.ttl / b.maxTtl);
    const col = BEAM_COLORS[b.color];
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = col;
    ctx.globalAlpha = alpha * 0.4;
    ctx.lineWidth = b.width * 2.5;
    ctx.beginPath();
    ctx.moveTo(b.ax, b.ay);
    ctx.lineTo(b.bx, b.by);
    ctx.stroke();

    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.5, b.width * 0.58);
    ctx.beginPath();
    ctx.moveTo(b.ax, b.ay);
    ctx.lineTo(b.bx, b.by);
    ctx.stroke();
    ctx.restore();
  }

  // Crystals on floor
  for (const c of state.crystals) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(state.time * 3 + c.id);
    ctx.fillStyle = '#5ef4ff';
    ctx.shadowColor = '#38e8ff';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.5, 0);
    ctx.lineTo(0, 6);
    ctx.lineTo(-4.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Draw Relay Nodes with unmistakable geometric silhouettes
  for (const node of state.nodes) {
    const pal = NODE_COLORS[node.kind];
    const disrupted = node.disruptedTimer > 0;
    ctx.save();
    ctx.translate(node.x, node.y);
    if (node.pulseFlash > 0) {
      const s = 1 + node.pulseFlash * 0.6;
      ctx.scale(s, s);
    }
    ctx.shadowColor = disrupted ? 'rgba(255, 72, 92, 0.5)' : pal.glow;
    ctx.shadowBlur = node.pulseFlash > 0 ? 22 : 12;
    ctx.fillStyle = disrupted ? '#2b1218' : pal.fill;
    ctx.strokeStyle = disrupted ? '#ff5666' : pal.stroke;
    ctx.lineWidth = 2.6;

    if (node.kind === 'prism') {
      // Faceted triangular prism
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(17, 13);
      ctx.lineTo(-17, 13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Inner refraction chevron
      ctx.strokeStyle = '#e8fcff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(7, 6);
      ctx.lineTo(-7, 6);
      ctx.closePath();
      ctx.stroke();
    } else if (node.kind === 'capacitor') {
      // Octagonal coil with visible charge pips (0..threshold)
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      const totalPips = stats.novaThreshold;
      for (let i = 0; i < totalPips; i++) {
        const ang = -Math.PI / 2 + (i / totalPips) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * 9, Math.sin(ang) * 9, 3.3, 0, Math.PI * 2);
        ctx.fillStyle = i < node.charge ? '#ffe680' : 'rgba(255, 182, 56, 0.2)';
        ctx.fill();
      }
    } else {
      // Vortex spiral turbine
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.rotate(-state.time * 4.2);
      ctx.strokeStyle = '#f0ccff';
      ctx.lineWidth = 2;
      for (let arm = 0; arm < 3; arm++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, 1.3);
        ctx.stroke();
      }
    }
    ctx.restore();

    if (disrupted) {
      ctx.save();
      ctx.fillStyle = '#ff6b7a';
      ctx.font = 'bold 11px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(`瘫痪 ${node.disruptedTimer.toFixed(1)}s`, node.x, node.y - 24);
      ctx.restore();
    }
  }

  // Ghost node under cursor when placing
  if (validPlacement && state.phase === 'playing') {
    const pal = NODE_COLORS[state.selectedKind];
    ctx.save();
    ctx.globalAlpha = 0.65;
    ctx.strokeStyle = pal.stroke;
    ctx.fillStyle = pal.fill;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(extras.hoverX, extras.hoverY, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Link range ring of ghost
    ctx.setLineDash([4, 6]);
    ctx.strokeStyle = `${pal.stroke}44`;
    ctx.beginPath();
    ctx.arc(extras.hoverX, extras.hoverY, LINK_RANGE, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Enemies & Crusher telegraphs
  for (const e of state.enemies) {
    // Draw crusher 900ms floor charge telegraph FIRST
    if (e.kind === 'crusher' && e.telegraphTimer > 0) {
      const targetNode = state.nodes.find((n) => n.id === e.telegraphTargetNodeId);
      const tx = targetNode ? targetNode.x : 0;
      const ty = targetNode ? targetNode.y : 0;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 72, 92, 0.85)';
      ctx.lineWidth = 3 + (1 - e.telegraphTimer / 0.9) * 5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(e.x, e.y);
    const angle = Math.atan2(-e.y, -e.x);
    ctx.rotate(angle);

    if (e.kind === 'crusher') {
      // Heavy hexagonal juggernaut
      ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#5e1d2f';
      ctx.strokeStyle = '#ff6b81';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const px = Math.cos(a) * e.radius;
        const py = Math.sin(a) * e.radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Thick bright cyan-gold frontal Aegis Shield arc!
      if (e.shield > 0) {
        ctx.strokeStyle = '#6cf4ff';
        ctx.lineWidth = 5;
        ctx.shadowColor = '#38e8ff';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 5, -1.15, 1.15);
        ctx.stroke();
      }
    } else if (e.kind === 'runner') {
      // Sleek fast dart triangle
      ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#ff8c42';
      ctx.beginPath();
      ctx.moveTo(e.radius + 3, 0);
      ctx.lineTo(-e.radius, -e.radius * 0.85);
      ctx.lineTo(-e.radius * 0.5, 0);
      ctx.lineTo(-e.radius, e.radius * 0.85);
      ctx.closePath();
      ctx.fill();
    } else {
      // Diamond construct swarmer
      ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : e.slowTimer > 0 ? '#9c6bff' : '#e8485f';
      ctx.beginPath();
      ctx.moveTo(e.radius + 1, 0);
      ctx.lineTo(0, e.radius);
      ctx.lineTo(-e.radius - 1, 0);
      ctx.lineTo(0, -e.radius);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Compact HP bar on damaged enemies
    if (e.hp < e.maxHp || e.shield > 0) {
      const bw = e.radius * 2;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(e.x - bw * 0.5, e.y - e.radius - 9, bw, 4);
      ctx.fillStyle = e.shield > 0 ? '#6cf4ff' : '#ff5f74';
      const frac = e.shield > 0 ? e.shield / e.maxShield : e.hp / e.maxHp;
      ctx.fillRect(e.x - bw * 0.5, e.y - e.radius - 9, bw * Math.max(0, frac), 4);
    }
  }

  // Central Pulse Core Furnace
  ctx.save();
  ctx.shadowColor = state.coreFlash > 0 ? '#ff5666' : '#38e8ff';
  ctx.shadowBlur = 22;
  ctx.fillStyle = state.coreFlash > 0 ? '#5c1824' : '#0f2738';
  ctx.strokeStyle = state.coreFlash > 0 ? '#ff5666' : '#4ceeff';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(0, 0, CORE_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner spinning reactor ring
  ctx.rotate(state.time * 2.2);
  ctx.strokeStyle = 'rgba(130, 245, 255, 0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, CORE_RADIUS * 0.56, 0, Math.PI * 1.4);
  ctx.stroke();
  ctx.restore();

  // HP Ring directly around Core
  const hpFrac = Math.max(0, state.coreHp / state.coreMaxHp);
  ctx.save();
  ctx.strokeStyle = hpFrac > 0.4 ? '#4be39a' : '#ff5666';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, CORE_RADIUS + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hpFrac);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

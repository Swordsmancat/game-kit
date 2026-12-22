/**
 * High-impact 2D Canvas renderer for 《熔核重炮》(Slag Bastion).
 * Renders glowing Molten Slag marks, Red-Zone ignition tethers, full-screen Magma Rail-Laser,
 * staggered domino chain-detonation rings, volatile exploding Gold Ore veins, and floating combo banners!
 */
import {
  BASTION_RADIUS,
  getRecoilStats,
  RED_ZONE_THRESHOLD,
  type RecoilBastionState,
} from '../core/recoilBastion';
import { ARENA_HALF_H, ARENA_HALF_W } from '../core/math';

export interface RecoilRenderExtras {
  shake: number;
}

export function renderRecoilBastion(
  ctx: CanvasRenderingContext2D,
  state: RecoilBastionState,
  extras: RecoilRenderExtras,
): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const scale = Math.min(w / (ARENA_HALF_W * 2), h / (ARENA_HALF_H * 2));

  ctx.save();
  ctx.clearRect(0, 0, w, h);

  const inRed = state.heat >= RED_ZONE_THRESHOLD && state.overheatTimer <= 0;
  const markedEnemies = state.enemies.filter((e) => e.hp > 0 && e.slagStacks > 0);

  // Warm industrial foundry-steel backdrop (heats up subtly in Red Zone!)
  const bg = ctx.createRadialGradient(cx, cy, 30, cx, cy, w * 0.65);
  bg.addColorStop(0, inRed ? '#331a12' : '#211615');
  bg.addColorStop(0.55, '#130e0e');
  bg.addColorStop(1, '#080608');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  if (extras.shake > 0.2) {
    ctx.translate(Math.sin(state.time * 95) * extras.shake, Math.cos(state.time * 113) * extras.shake);
  }

  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  const stats = getRecoilStats(state.meta);

  // Arena radial rings + Vent shockwave preview
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 168, 92, 0.08)';
  ctx.lineWidth = 1;
  for (const r of [110, 215, 310]) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (inRed) {
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = `rgba(255, 128, 48, ${0.42 + Math.sin(state.time * 18) * 0.22})`;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, stats.ventRadius, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Global gold siphon swirl ring
  if (state.siphonTimer > 0) {
    const prog = (state.time * 3) % 1;
    ctx.strokeStyle = `rgba(255, 224, 96, ${Math.min(0.5, state.siphonTimer * 0.4) * (1 - prog)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 380 * (1 - prog) + 28, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // RED-ZONE IGNITION TETHERS: visually wire turret to every Slag-Marked enemy ready to explode!
  if (inRed && markedEnemies.length > 0) {
    ctx.save();
    ctx.setLineDash([5, 6]);
    ctx.lineDashOffset = -state.time * 65;
    ctx.strokeStyle = 'rgba(255, 182, 56, 0.48)';
    ctx.lineWidth = 1.8;
    for (const e of markedEnemies) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(e.x, e.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Aim sightline
  ctx.save();
  ctx.strokeStyle = inRed ? 'rgba(255, 180, 72, 0.45)' : 'rgba(255, 224, 178, 0.16)';
  ctx.setLineDash([6, 8]);
  ctx.lineWidth = inRed && stats.hasMagmaLaser ? 3 : 1.6;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(state.turretAngle) * 420, Math.sin(state.turretAngle) * 420);
  ctx.stroke();
  ctx.restore();

  // Outer Orbiting Volatile Gold Ore Veins
  for (const ore of state.ores) {
    if (ore.respawnTimer > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 188, 72, 0.2)';
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.arc(ore.x, ore.y, ore.radius * 0.65, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      continue;
    }

    ctx.save();
    ctx.translate(ore.x, ore.y);
    ctx.rotate(ore.angle * 1.3);
    ctx.fillStyle = ore.hitFlash > 0 ? '#fff6d6' : '#5e3d14';
    ctx.strokeStyle = '#ffc94d';
    ctx.shadowColor = 'rgba(255, 186, 56, 0.55)';
    ctx.shadowBlur = 14;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    const pts = 7;
    for (let i = 0; i < pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const rad = ore.radius * (i % 2 === 0 ? 1.1 : 0.82);
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing molten gold core
    ctx.fillStyle = '#ffe066';
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Magma Rail-Laser Beams (Tier 3 Red-Zone morphological upgrade!)
  for (const b of state.beams) {
    const alpha = Math.max(0, b.ttl / b.maxTtl);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.globalAlpha = alpha * 0.45;
    ctx.strokeStyle = '#ff6a1a';
    ctx.lineWidth = b.width * 2.4;
    ctx.beginPath();
    ctx.moveTo(b.ax, b.ay);
    ctx.lineTo(b.bx, b.by);
    ctx.stroke();

    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#fff8c8';
    ctx.lineWidth = b.width * 0.72;
    ctx.beginPath();
    ctx.moveTo(b.ax, b.ay);
    ctx.lineTo(b.bx, b.by);
    ctx.stroke();
    ctx.restore();
  }

  // FX rings (Vent wave, Slag Chain Booms, Bowling crashes, Ore explosions)
  for (const f of state.fx) {
    const alpha = Math.max(0, f.ttl / f.maxTtl);
    ctx.save();
    ctx.beginPath();
    ctx.arc(f.x, f.y, Math.max(2, f.radius), 0, Math.PI * 2);
    if (f.kind === 'vent') {
      ctx.strokeStyle = `rgba(255, 162, 56, ${alpha})`;
      ctx.fillStyle = `rgba(255, 96, 32, ${alpha * 0.25})`;
      ctx.lineWidth = 8 * alpha + 2;
      ctx.fill();
      ctx.stroke();
    } else if (f.kind === 'slag_boom') {
      ctx.strokeStyle = `rgba(255, 224, 96, ${alpha})`;
      ctx.fillStyle = `rgba(255, 118, 28, ${alpha * 0.42})`;
      ctx.lineWidth = 6 * alpha + 2;
      ctx.fill();
      ctx.stroke();
    } else if (f.kind === 'crash') {
      ctx.strokeStyle = `rgba(255, 224, 112, ${alpha})`;
      ctx.fillStyle = `rgba(255, 156, 48, ${alpha * 0.25})`;
      ctx.lineWidth = 3.5;
      ctx.fill();
      ctx.stroke();
    } else if (f.kind === 'ore_shatter') {
      ctx.strokeStyle = `rgba(255, 226, 84, ${alpha})`;
      ctx.fillStyle = `rgba(255, 198, 42, ${alpha * 0.28})`;
      ctx.lineWidth = 5;
      ctx.fill();
      ctx.stroke();
    } else if (f.kind === 'overheat') {
      ctx.strokeStyle = `rgba(255, 64, 78, ${alpha})`;
      ctx.lineWidth = 5;
      ctx.stroke();
    } else {
      ctx.strokeStyle = `rgba(255, 72, 86, ${alpha})`;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Alloy chunks
  for (const c of state.chunks) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(state.time * 6 + c.id);
    ctx.fillStyle = '#ffd84d';
    ctx.shadowColor = '#ffaa2b';
    ctx.shadowBlur = 9;
    ctx.fillRect(-4.5, -4.5, 9, 9);
    ctx.restore();
  }

  // Projectiles (Red-Zone slugs are noticeably HUGE and fiery!)
  for (const p of state.projectiles) {
    ctx.save();
    const ang = Math.atan2(p.vy, p.vx);
    ctx.translate(p.x, p.y);
    ctx.rotate(ang);
    ctx.fillStyle = p.isRedZone ? '#fff0a6' : '#ffe49e';
    ctx.strokeStyle = p.isRedZone ? '#ff6a1a' : '#ffaa38';
    ctx.lineWidth = p.isRedZone ? 2.5 : 1;
    ctx.shadowColor = p.isRedZone ? '#ff551a' : '#ffcf66';
    ctx.shadowBlur = p.isRedZone ? 18 : 8;
    const len = p.isRedZone ? 28 : 18;
    const thick = p.isRedZone ? 10 : 6;
    ctx.beginPath();
    ctx.roundRect(-len * 0.5, -thick * 0.5, len, thick, 4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Enemies (with fiery bowling skid trails + glowing MOLTEN SLAG aura & stacks!)
  for (const e of state.enemies) {
    const spd = Math.hypot(e.vx, e.vy);
    const bowling = e.knockbackTimer > 0.06 && spd > 130;

    if (e.kind === 'rammer' && e.telegraphTimer > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 64, 78, 0.88)';
      ctx.lineWidth = 4 + (1 - e.telegraphTimer / 0.9) * 6;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(0, 0);
      ctx.stroke();
      ctx.restore();
    }

    if (bowling) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 168, 52, 0.82)';
      ctx.lineWidth = e.radius * 1.15;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.x - e.vx * 0.08, e.y - e.vy * 0.08);
      ctx.stroke();
      ctx.restore();
    }

    // Glowing pulsating Molten Slag ring around marked enemies!
    if (e.slagStacks > 0) {
      const pulse = 1 + Math.sin(state.time * 16 + e.id) * 0.14;
      ctx.save();
      ctx.strokeStyle = e.slagStacks >= 2 ? '#ffe066' : '#ff922b';
      ctx.shadowColor = '#ff5e1a';
      ctx.shadowBlur = 14;
      ctx.lineWidth = 2.2 + e.slagStacks * 1.1;
      ctx.beginPath();
      ctx.arc(e.x, e.y, (e.radius + 5) * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(e.x, e.y);
    const faceAngle = Math.atan2(-e.y, -e.x);
    ctx.rotate(faceAngle);

    if (e.kind === 'rammer') {
      ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : e.slagStacks > 0 ? '#cc4b1f' : '#5e1d26';
      ctx.strokeStyle = e.slagStacks > 0 ? '#ffd24d' : '#ff6878';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(e.radius + 4, 0);
      ctx.lineTo(-e.radius * 0.7, -e.radius);
      ctx.lineTo(-e.radius, 0);
      ctx.lineTo(-e.radius * 0.7, e.radius);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (e.shieldActive && e.shieldBrokenTimer <= 0) {
        ctx.strokeStyle = '#8de4ff';
        ctx.lineWidth = 6;
        ctx.shadowColor = '#4ad8ff';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 5, -1.1, 1.1);
        ctx.stroke();
      }
    } else if (e.kind === 'bruiser') {
      ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : e.slagStacks > 0 ? '#e86822' : '#9c362e';
      ctx.strokeStyle = e.slagStacks > 0 ? '#ffe066' : '#ff8a6b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : e.slagStacks > 0 ? '#ff8b2b' : '#d94854';
      ctx.beginPath();
      ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Slag stack pips or HP bar
    if (e.hp < e.maxHp) {
      const bw = e.radius * 2;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(e.x - bw * 0.5, e.y - e.radius - 9, bw, 3.5);
      ctx.fillStyle = e.slagStacks > 0 ? '#ffbe3b' : '#ff6b54';
      ctx.fillRect(e.x - bw * 0.5, e.y - e.radius - 9, bw * Math.max(0, e.hp / e.maxHp), 3.5);
    }
  }

  // Central Bastion Turret Base + Wrapped Heat Arc (Red Zone starts at 70%!)
  const heatFrac = state.heat / 100;
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(0, 0, BASTION_RADIUS + 12, 0, Math.PI * 2);
  ctx.stroke();

  // Red-zone sector indicator (70%..100%)
  ctx.strokeStyle = 'rgba(255, 92, 48, 0.42)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(0, 0, BASTION_RADIUS + 12, -Math.PI / 2 + Math.PI * 2 * (RED_ZONE_THRESHOLD / 100), -Math.PI / 2 + Math.PI * 2);
  ctx.stroke();

  // Live heat fill arc
  ctx.strokeStyle = state.overheatTimer > 0 ? '#ff3b5c' : inRed ? '#ffbe38' : '#4ce0ff';
  ctx.shadowColor = state.overheatTimer > 0 ? '#ff3b5c' : inRed ? '#ff6a1a' : '#38e8ff';
  ctx.shadowBlur = inRed || state.overheatTimer > 0 ? 18 : 6;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(0, 0, BASTION_RADIUS + 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * heatFrac);
  ctx.stroke();
  ctx.restore();

  // HP inner ring
  const hpFrac = Math.max(0, state.coreHp / state.coreMaxHp);
  ctx.save();
  ctx.strokeStyle = hpFrac > 0.4 ? '#4be39a' : '#ff5666';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, 0, BASTION_RADIUS + 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hpFrac);
  ctx.stroke();
  ctx.restore();

  // Rotating recoil barrel (widens & glows white-hot in Red Zone!)
  ctx.save();
  ctx.rotate(state.turretAngle);
  ctx.translate(-state.recoilOffset, 0);
  const spread = inRed ? 3 : 0;
  ctx.fillStyle = state.overheatTimer > 0 ? '#4d1a22' : inRed ? '#803414' : '#2c384a';
  ctx.strokeStyle = state.overheatTimer > 0 ? '#ff5266' : inRed ? '#ffe066' : '#8da9c9';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(6, -12 - spread, 36, 24 + spread * 2, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = state.overheatTimer > 0 ? '#ff3b5c' : inRed ? '#ffffff' : '#58e2ff';
  ctx.fillRect(10, -4 - spread * 0.5, 28, 8 + spread);
  ctx.restore();

  // Turret dome
  ctx.save();
  ctx.fillStyle = state.coreFlash > 0 ? '#5c1a24' : inRed ? '#381e18' : '#1d2533';
  ctx.strokeStyle = state.overheatTimer > 0 ? '#ff4d63' : inRed ? '#ffd24d' : '#7b97b8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, BASTION_RADIUS - 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Crisp diegetic callout right below bastion
  if (state.overheatTimer > 0) {
    ctx.save();
    ctx.fillStyle = '#ff5666';
    ctx.font = 'bold 13px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(`过热熔毁停火 ${state.overheatTimer.toFixed(1)}s`, 0, BASTION_RADIUS + 36);
    ctx.restore();
  } else if (inRed) {
    ctx.save();
    ctx.fillStyle = '#ffe066';
    ctx.shadowColor = '#ff6a1a';
    ctx.shadowBlur = 10;
    ctx.font = 'bold 14px system-ui';
    ctx.textAlign = 'center';
    const label =
      markedEnemies.length > 0
        ? `🔥 红区就绪！右键 / 空格 引爆 ${markedEnemies.length} 处熔核！`
        : '🔥 红区超频！扫射挂熔火 → 右键/空格 爆震！';
    ctx.fillText(label, 0, BASTION_RADIUS + 36);
    ctx.restore();
  }

  // Floating Chain Banners & Pop Callouts
  for (const c of state.callouts) {
    const alpha = Math.min(1, (c.ttl / c.maxTtl) * 1.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = c.big ? '900 18px system-ui' : 'bold 13px system-ui';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(10, 8, 12, 0.85)';
    ctx.strokeText(c.text, c.x, c.y);
    ctx.fillStyle = c.color;
    ctx.fillText(c.text, c.x, c.y);
    ctx.restore();
  }

  ctx.restore();
}

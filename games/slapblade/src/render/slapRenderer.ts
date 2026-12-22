/**
 * High-contrast kinetic forge arena renderer for 《抽刃弹穹》(Slapblade).
 * Features:
 *  - Unmistakable Strike Ring anticipation halo (glows gold/crimson + aim laser when blade is in slap range!)
 *  - Escalating Tier 1->4 chakram blade silhouette + incandescent motion ribbon + sparks
 *  - Crackling jagged Tether Arc electric wire, Overdrive fire wakes, and Kinetic Bumpers
 *  - Distinct enemy silhouettes (Chaser, Front-Arc Shielder, Magnet Thief, Explosive Bomber, Boss Blade Tyrant)
 *  - Clear 750ms Boss Catch crimson laser lock-on sightline & Hostile Crimson Blade warning vector!
 */
import { getSlapRadius, hasMod } from '../core/slapbladeCore';
import { ARENA_H, ARENA_W, type SlapbladeState } from '../core/types';

export interface SlapParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  ttl: number;
  maxTtl: number;
}

export interface SlapVfxPool {
  particles: SlapParticle[];
  shake: number;
}

export function createSlapVfxPool(): SlapVfxPool {
  return { particles: [], shake: 0 };
}

export function ingestSlapTickVfx(pool: SlapVfxPool, s: SlapbladeState): void {
  const push = (p: SlapParticle) => {
    if (pool.particles.length >= 260) pool.particles.shift();
    pool.particles.push(p);
  };
  for (const cue of s.sfxQueue) {
    if (cue.kind === 'slap') {
      const col = cue.parry || (cue.tier ?? 1) >= 4 ? '#fff29c' : (cue.tier ?? 1) === 3 ? '#ff7038' : '#ffbe38';
      const count = cue.parry ? 28 : 12 + (cue.tier ?? 1) * 4;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + Math.random() * 0.3;
        const spd = 90 + Math.random() * (cue.parry ? 220 : 140);
        push({ x: s.blade.x, y: s.blade.y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, size: 3.4, color: i % 3 === 0 ? '#ffffff' : col, ttl: 0.34, maxTtl: 0.34 });
      }
      pool.shake = Math.max(pool.shake, cue.parry ? 14 : 4 + (cue.tier ?? 1) * 2.2);
    } else if (cue.kind === 'bounce') {
      for (let i = 0; i < 8; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 60 + Math.random() * 110;
        push({ x: s.blade.x, y: s.blade.y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, size: 2.5, color: '#8cfaff', ttl: 0.24, maxTtl: 0.24 });
      }
      pool.shake = Math.max(pool.shake, 3.5);
    } else if (cue.kind === 'bomber' || cue.kind === 'player_hit') {
      const cx = cue.kind === 'player_hit' ? s.player.x : s.blade.x;
      const cy = cue.kind === 'player_hit' ? s.player.y : s.blade.y;
      const col = cue.kind === 'player_hit' ? '#ff5666' : '#ff922b';
      for (let i = 0; i < 20; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 70 + Math.random() * 170;
        push({ x: cx, y: cy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, size: 3.5, color: col, ttl: 0.38, maxTtl: 0.38 });
      }
      pool.shake = Math.max(pool.shake, 11);
    } else if (cue.kind === 'shield_deflect' || cue.kind === 'boss_catch') {
      for (let i = 0; i < 14; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 70 + Math.random() * 120;
        push({ x: s.blade.x, y: s.blade.y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, size: 3, color: '#ff5666', ttl: 0.3, maxTtl: 0.3 });
      }
      pool.shake = Math.max(pool.shake, 8);
    }
  }
}

export function stepSlapVfxPool(pool: SlapVfxPool, dt: number): void {
  pool.shake = Math.max(0, pool.shake - dt * 36);
  pool.particles = pool.particles.filter((p) => {
    p.ttl -= dt;
    p.vx *= Math.max(0, 1 - dt * 4.2);
    p.vy *= Math.max(0, 1 - dt * 4.2);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    return p.ttl > 0;
  });
}

function tierColor(tier: number, hostile: boolean): string {
  if (hostile) return '#ff3b5c';
  if (tier >= 4) return '#fff29c';
  if (tier === 3) return '#ff6e38';
  if (tier === 2) return '#ffbe38';
  return '#48e8ff';
}

function drawJaggedWire(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  animTime: number,
  color: string,
): void {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len < 6) return;
  const nx = -dy / len;
  const ny = dx / len;
  const segs = Math.max(6, Math.min(18, Math.floor(len / 24)));
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const off = Math.sin(animTime * 42 + i * 3.7) * 9 * Math.sin(t * Math.PI);
    ctx.lineTo(ax + dx * t + nx * off, ay + dy * t + ny * off);
  }
  ctx.lineTo(bx, by);
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 14;
  ctx.lineWidth = 5;
  ctx.globalAlpha = 0.65;
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1.8;
  ctx.globalAlpha = 1;
  ctx.stroke();
  ctx.restore();
}

function drawChakram(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  spin: number,
  color: string,
  hostile: boolean,
  tier: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin);
  ctx.shadowColor = color;
  ctx.shadowBlur = hostile ? 22 : 12 + tier * 5;

  // 4 curved serrated scythe fins
  ctx.fillStyle = color;
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI * 0.5);
    ctx.beginPath();
    ctx.moveTo(radius * 0.45, -radius * 0.25);
    ctx.lineTo(radius * 1.18, -radius * 0.05);
    ctx.lineTo(radius * 0.72, radius * 0.35);
    ctx.closePath();
    ctx.fill();
  }

  // Hollow glowing kinetic ring
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(2.6, radius * 0.18);
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.68, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = hostile ? '#4a0814' : '#0a1220';
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.38, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function renderSlapblade(
  ctx: CanvasRenderingContext2D,
  s: SlapbladeState,
  extras: {
    aimX: number;
    aimY: number;
    animTime: number;
    vfx: SlapVfxPool;
    awaitingStart?: boolean;
    paused?: boolean;
  },
): void {
  if (ctx.canvas.width !== ARENA_W || ctx.canvas.height !== ARENA_H) {
    ctx.canvas.width = ARENA_W;
    ctx.canvas.height = ARENA_H;
  }

  ctx.save();
  ctx.clearRect(0, 0, ARENA_W, ARENA_H);

  if (extras.vfx.shake > 0.2) {
    ctx.translate(
      Math.sin(extras.animTime * 95) * extras.vfx.shake,
      Math.cos(extras.animTime * 119) * extras.vfx.shake,
    );
  }

  // 1. Forged Kinetic Arena Floor + crisp metallic walls
  const bg = ctx.createRadialGradient(ARENA_W * 0.5, ARENA_H * 0.5, 40, ARENA_W * 0.5, ARENA_H * 0.5, ARENA_W * 0.65);
  bg.addColorStop(0, '#141d2e');
  bg.addColorStop(1, '#090e18');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, ARENA_W, ARENA_H);

  // Subtle geometric arena grid
  ctx.strokeStyle = 'rgba(72, 112, 168, 0.12)';
  ctx.lineWidth = 1;
  for (let gx = 60; gx < ARENA_W; gx += 60) {
    ctx.beginPath();
    ctx.moveTo(gx, 14);
    ctx.lineTo(gx, ARENA_H - 14);
    ctx.stroke();
  }
  for (let gy = 60; gy < ARENA_H; gy += 60) {
    ctx.beginPath();
    ctx.moveTo(14, gy);
    ctx.lineTo(ARENA_W - 14, gy);
    ctx.stroke();
  }

  // Ricochet Arena Rim
  ctx.strokeStyle = '#365682';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, ARENA_W - 28, ARENA_H - 28);

  // 2. Overdrive Nova Fire Patches
  for (const fp of s.firePatches) {
    const a = Math.min(1, fp.ttl / 0.8);
    const grad = ctx.createRadialGradient(fp.x, fp.y, 4, fp.x, fp.y, fp.radius);
    grad.addColorStop(0, `rgba(255, 224, 96, ${a * 0.55})`);
    grad.addColorStop(0.6, `rgba(255, 102, 28, ${a * 0.38})`);
    grad.addColorStop(1, 'rgba(255, 70, 16, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(fp.x, fp.y, fp.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Kinetic Ricochet Bumpers
  for (const bm of s.bumpers) {
    ctx.save();
    ctx.translate(bm.x, bm.y);
    ctx.fillStyle = bm.hitFlash > 0 ? '#ffe066' : bm.temporary ? '#2e1d4a' : '#1b2840';
    ctx.strokeStyle = bm.hitFlash > 0 ? '#ffffff' : bm.temporary ? '#d294ff' : '#4fa3d8';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = Math.cos(a) * bm.radius;
      const py = Math.sin(a) * bm.radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = bm.temporary ? '#e5b8ff' : '#85d6ff';
    ctx.font = 'bold 9.5px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('弹柱', 0, 3.5);
    ctx.restore();
  }

  const p = s.player;
  const b = s.blade;

  // 4. Tether Arc Mod Wire OR Recall Tractor Beam!
  if (b.mode === 'recalling') {
    drawJaggedWire(ctx, p.x, p.y, b.x, b.y, extras.animTime, hasMod(s, 'gravity_pin') ? '#e29eff' : '#48e8ff');
  } else if (hasMod(s, 'tether_arc') && b.mode === 'flying') {
    drawJaggedWire(ctx, p.x, p.y, b.x, b.y, extras.animTime, tierColor(b.tier, false));
  }

  // 5. Strike Ring Anticipation Halo around Player (THE CORE VERB READABILITY!)
  const isHostile = b.mode === 'hostile';
  const slapR = getSlapRadius(s, isHostile);
  const dBlade = Math.hypot(b.x - p.x, b.y - p.y);
  const canSlapNow =
    (b.mode === 'flying' || b.mode === 'hostile' || b.mode === 'stolen') &&
    b.launchGrace <= 0 &&
    dBlade <= slapR + b.radius;
  const approaching =
    !canSlapNow &&
    (b.mode === 'flying' || b.mode === 'hostile') &&
    b.launchGrace <= 0 &&
    dBlade <= slapR + b.radius + 78;

  ctx.save();
  if (canSlapNow) {
    // HIGH-ENERGY UNMISTAKABLE "IN WINDOW — SLAP NOW" HALO + AIM VECTOR!
    const pulse = 0.5 + 0.5 * Math.sin(extras.animTime * 28);
    ctx.fillStyle = isHostile
      ? `rgba(255, 59, 92, ${0.24 + pulse * 0.14})`
      : `rgba(255, 224, 102, ${0.20 + pulse * 0.14})`;
    ctx.strokeStyle = isHostile ? '#ff5666' : '#ffe86b';
    ctx.shadowColor = isHostile ? '#ff3b5c' : '#ffbe38';
    ctx.shadowBlur = 24;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, slapR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Outer pulsing confirmation rim
    ctx.shadowBlur = 0;
    ctx.strokeStyle = isHostile ? 'rgba(255, 210, 218, 0.85)' : 'rgba(255, 250, 200, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, slapR + 5 + pulse * 5, 0, Math.PI * 2);
    ctx.stroke();

    // Live predicted slap launch trajectory toward mouse cursor!
    const ang = Math.atan2(extras.aimY - b.y, extras.aimX - b.x);
    ctx.setLineDash([8, 5]);
    ctx.strokeStyle = isHostile ? '#fff29c' : '#7efaff';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x + Math.cos(ang) * 200, b.y + Math.sin(ang) * 200);
    ctx.stroke();
    ctx.setLineDash([]);

    const promptText = isHostile ? '⚡ 立即反抽 · 直冲4阶!!' : '⚡ 左键/空格 抽刃升阶!!';
    ctx.font = '900 13px system-ui';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(8, 12, 22, 0.92)';
    ctx.strokeText(promptText, p.x, p.y - slapR - 11);
    ctx.fillStyle = isHostile ? '#fff29c' : '#ffe975';
    ctx.fillText(promptText, p.x, p.y - slapR - 11);
  } else if (b.mode !== 'held') {
    // Always-visible dashed Strike Ring boundary
    ctx.strokeStyle = isHostile
      ? 'rgba(255, 86, 102, 0.65)'
      : approaching
        ? 'rgba(255, 224, 102, 0.65)'
        : 'rgba(72, 232, 255, 0.30)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = approaching ? 2.4 : 1.7;
    ctx.beginPath();
    ctx.arc(p.x, p.y, slapR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Tightening anticipation ring as the blade approaches slap range!
    if (approaching) {
      const rem = Math.max(0, dBlade - (slapR + b.radius));
      ctx.strokeStyle = isHostile ? 'rgba(255, 90, 110, 0.55)' : 'rgba(255, 230, 120, 0.55)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, slapR + rem * 0.55, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Directional blade pointer chevron on the Strike Ring rim so you NEVER lose track of your blade!
    if (dBlade > 24) {
      const bAng = Math.atan2(b.y - p.y, b.x - p.x);
      const px = p.x + Math.cos(bAng) * (slapR + 2);
      const py = p.y + Math.sin(bAng) * (slapR + 2);
      const ptrCol =
        isHostile || b.mode === 'boss_held'
          ? '#ff4d6a'
          : b.mode === 'stolen'
            ? '#e29eff'
            : tierColor(b.tier, false);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(bAng);
      ctx.fillStyle = ptrCol;
      ctx.shadowColor = ptrCol;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-5, -5.5);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-5, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else {
    // Held aim guide line
    ctx.strokeStyle = 'rgba(72, 232, 255, 0.42)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(p.aimAngle) * 155, p.y + Math.sin(p.aimAngle) * 155);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();

  // 6. Boss Catch 750ms Crimson Lock-On Sightline & Hostile Blade Warning Line!
  if (b.mode === 'boss_held') {
    const boss = s.enemies.find((e) => e.id === b.holderEnemyId);
    if (boss) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 59, 92, 0.92)';
      ctx.lineWidth = 2.5 + (1 - b.bossHoldTimer / 0.75) * 4.5;
      ctx.setLineDash([8, 5]);
      ctx.beginPath();
      ctx.moveTo(boss.x, boss.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ff99a8';
      ctx.font = 'bold 12px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(`✊ 暴君掷刃倒计时 ${b.bossHoldTimer.toFixed(2)}s`, boss.x, boss.y - boss.radius - 16);
      ctx.restore();
    }
  } else if (b.mode === 'hostile') {
    const spd = Math.max(1, Math.hypot(b.vx, b.vy));
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 59, 92, 0.78)';
    ctx.setLineDash([7, 5]);
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x + (b.vx / spd) * 260, b.y + (b.vy / spd) * 260);
    ctx.stroke();
    ctx.restore();
  }

  // 7. Enemies
  for (const e of s.enemies) {
    ctx.save();
    ctx.fillStyle =
      e.hitFlash > 0
        ? '#ffffff'
        : e.kind === 'blade_tyrant'
          ? '#691224'
          : e.kind === 'shielder'
            ? '#24456b'
            : e.kind === 'magnet_thief'
              ? '#4b1f6e'
              : e.kind === 'bomber'
                ? '#7a3110'
                : '#802336';
    ctx.strokeStyle =
      e.kind === 'blade_tyrant'
        ? '#ffbe38'
        : e.kind === 'shielder'
          ? '#7cc8ff'
          : e.kind === 'magnet_thief'
            ? '#d294ff'
            : e.kind === 'bomber'
              ? '#ffae38'
              : '#ff6b7a';
    ctx.lineWidth = e.kind === 'blade_tyrant' ? 3.5 : 2.2;

    if (e.kind === 'blade_tyrant') {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + extras.animTime * 0.5;
        const px = e.x + Math.cos(a) * e.radius;
        const py = e.y + Math.sin(a) * e.radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe066';
      ctx.font = '900 11px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('夺刃暴君', e.x, e.y + 4);
    } else if (e.kind === 'shielder') {
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Thick glowing reflective shield arc facing player!
      ctx.strokeStyle = '#9ef4ff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius + 3, e.facing - 1.1, e.facing + 1.1);
      ctx.stroke();
      ctx.fillStyle = '#d6f0ff';
      ctx.font = 'bold 10px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('反盾', e.x, e.y + 3.5);
    } else if (e.kind === 'magnet_thief') {
      ctx.beginPath();
      ctx.moveTo(e.x, e.y - e.radius);
      ctx.lineTo(e.x + e.radius, e.y);
      ctx.lineTo(e.x, e.y + e.radius);
      ctx.lineTo(e.x - e.radius, e.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#efd1ff';
      ctx.font = 'bold 10px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('夺磁', e.x, e.y + 3.5);
    } else if (e.kind === 'bomber') {
      const pulse = 1 + Math.sin(extras.animTime * 9 + e.id) * 0.08;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe082';
      ctx.font = 'bold 10px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('💥桶', e.x, e.y + 3.5);
    } else {
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // Enemy HP bar
    if (e.hp < e.maxHp || e.kind === 'blade_tyrant') {
      const bw = Math.max(28, e.radius * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.78)';
      ctx.fillRect(e.x - bw * 0.5, e.y - e.radius - 10, bw, 5);
      ctx.fillStyle = e.kind === 'blade_tyrant' ? '#ffbe38' : '#ff5666';
      ctx.fillRect(e.x - bw * 0.5, e.y - e.radius - 10, bw * Math.max(0, e.hp / e.maxHp), 5);
    }
  }

  // 8. Player Striker Silhouette
  ctx.save();
  if (p.invulnTimer > 0 && Math.floor(extras.animTime * 18) % 2 === 0) ctx.globalAlpha = 0.5;
  ctx.translate(p.x, p.y);
  ctx.rotate(p.aimAngle);
  ctx.fillStyle = b.mode === 'held' ? '#1c6d8a' : '#2d3f5e'; // Visually dims slightly when unarmed!
  ctx.strokeStyle = p.slapSwingFlash > 0 ? '#fff29c' : '#6ef7ff';
  ctx.lineWidth = p.slapSwingFlash > 0 ? 3.5 : 2.4;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-14, -14);
  ctx.lineTo(-8, 0);
  ctx.lineTo(-14, 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (p.slapSwingFlash > 0) {
    // Crisp slap swing arc!
    ctx.strokeStyle = '#ffe066';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(4, 0, 32, -1.1, 1.1);
    ctx.stroke();
  }
  ctx.restore();

  // 9. Blade Motion Ribbon Trail + Echo Blades + THE ONE KINETIC CHAKRAM!
  if (b.trail.length >= 2) {
    for (let i = 1; i < b.trail.length; i++) {
      const prev = b.trail[i - 1]!;
      const cur = b.trail[i]!;
      const frac = i / b.trail.length;
      ctx.save();
      ctx.strokeStyle = tierColor(cur.tier, cur.hostile);
      ctx.globalAlpha = frac * 0.55;
      ctx.lineWidth = b.radius * 1.15 * frac;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(cur.x, cur.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  for (const eb of s.echoBlades) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, eb.ttl / 0.5) * 0.85;
    drawChakram(ctx, eb.x, eb.y, eb.radius, eb.spin, '#8cfaff', false, 2);
    ctx.restore();
  }

  drawChakram(ctx, b.x, b.y, b.radius, b.spin, tierColor(b.tier, isHostile), isHostile, b.tier);

  // 10. Shockwave Rings, Particles, Overdrive Edge Glow, Floating Pops
  for (const r of s.rings) {
    const a = Math.max(0, r.ttl / r.maxTtl);
    ctx.save();
    ctx.strokeStyle = r.color;
    ctx.globalAlpha = a;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(r.x, r.y, Math.max(3, r.radius), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  for (const pt of extras.vfx.particles) {
    const a = Math.max(0, pt.ttl / pt.maxTtl);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = pt.color;
    ctx.shadowColor = pt.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, Math.max(1.2, pt.size * a), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (s.overdriveFlash > 0.02) {
    const vig = ctx.createRadialGradient(ARENA_W * 0.5, ARENA_H * 0.5, 180, ARENA_W * 0.5, ARENA_H * 0.5, ARENA_W * 0.62);
    vig.addColorStop(0, 'rgba(255, 196, 56, 0)');
    vig.addColorStop(1, `rgba(255, 152, 32, ${s.overdriveFlash * 0.34})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, ARENA_W, ARENA_H);
  }
  for (const pop of s.pops) {
    const a = Math.min(1, (pop.ttl / pop.maxTtl) * 1.4);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = pop.big ? '900 17px system-ui' : 'bold 12.5px system-ui';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(8, 10, 16, 0.92)';
    ctx.strokeText(pop.text, pop.x, pop.y);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y);
    ctx.restore();
  }

  // 11. Zero-Ambush Wave-1 Start Prompt & Pause Overlay
  if (extras.awaitingStart && s.phase === 'wave') {
    const bw = 460;
    const bh = 46;
    const bx = (ARENA_W - bw) * 0.5;
    const by = ARENA_H - 76;
    ctx.save();
    ctx.fillStyle = 'rgba(12, 20, 36, 0.88)';
    ctx.strokeStyle = '#48e8ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffe975';
    ctx.font = '800 14px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('⚡ 按 [左键 / 空格] 掷出唯一飞刃开战 · [WASD] 移动 · [右键/E] 强拉', ARENA_W * 0.5, by + 28);
    ctx.restore();
  }

  if (extras.paused && s.phase === 'wave') {
    ctx.save();
    ctx.fillStyle = 'rgba(6, 10, 20, 0.62)';
    ctx.fillRect(0, 0, ARENA_W, ARENA_H);
    ctx.fillStyle = '#e8f1ff';
    ctx.font = '900 28px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('⏸ 战局已暂停', ARENA_W * 0.5, ARENA_H * 0.47);
    ctx.fillStyle = '#8ec5ff';
    ctx.font = '600 14px system-ui';
    ctx.fillText('按 [P / Esc] 或点击顶部「继续」返回战斗', ARENA_W * 0.5, ARENA_H * 0.54);
    ctx.restore();
  }

  ctx.restore();
}

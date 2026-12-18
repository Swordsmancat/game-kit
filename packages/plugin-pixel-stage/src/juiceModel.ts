/**
 * Pure 2D "Life & Juice" math models (ZERO DOM / ZERO PixiJS / ZERO Node I/O):
 * 1. Contact shadow transform solver (grounds sprites & responds to jump altitude)
 * 2. Second-order spring squash/stretch, idle bob, recoil, and single-sprite hit-flash
 * 3. Fixed-capacity zero-allocation particle pool (ambient dust, impact sparks, Bezier fly-to-HUD)
 */

export interface ContactShadowOptions {
  readonly baseRadiusX: number;
  readonly baseRadiusY?: number;
  readonly baseAlpha?: number;
  /** Light direction in degrees (default 315: top-left key light casts bottom-right shadow). */
  readonly lightDirectionDeg?: number;
  readonly altitudeScaleFactor?: number;
}

export interface ContactShadowTransform {
  readonly x: number;
  readonly y: number;
  readonly radiusX: number;
  readonly radiusY: number;
  readonly alpha: number;
}

export function computeContactShadow(
  entityX: number,
  entityY: number,
  altitude: number,
  options: ContactShadowOptions,
): ContactShadowTransform {
  const alt = Math.max(0, altitude);
  const rad = (((options.lightDirectionDeg ?? 315) + 180) * Math.PI) / 180;
  const shift = alt * 0.22;
  const shrink = 1 / (1 + alt * (options.altitudeScaleFactor ?? 0.025));
  const rx = Math.max(1, options.baseRadiusX * shrink);
  const ry = Math.max(0.5, (options.baseRadiusY ?? options.baseRadiusX * 0.42) * shrink);
  const alpha = Math.max(0.06, Math.min(0.85, (options.baseAlpha ?? 0.38) * shrink));
  return {
    x: entityX + Math.cos(rad) * shift,
    y: entityY + Math.sin(rad) * shift * 0.5,
    radiusX: rx,
    radiusY: ry,
    alpha,
  };
}

export interface SpriteJuiceOptions {
  readonly stiffness?: number;
  readonly damping?: number;
  readonly idleBobPx?: number;
  readonly idleBobHz?: number;
  readonly reducedMotion?: boolean;
}

export interface SpriteJuiceState {
  readonly scaleX: number;
  readonly scaleY: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly hitFlashAlpha: number;
}

export interface SpriteJuiceModel {
  triggerSquash(scaleX: number, scaleY: number): void;
  triggerRecoil(dx: number, dy: number): void;
  /** Single-sprite 60ms white flash (never fullscreen). */
  triggerHitFlash(durationMs?: number): void;
  setReducedMotion(reduced: boolean): void;
  tick(dtSec: number): SpriteJuiceState;
  getState(): SpriteJuiceState;
}

export function createSpriteJuiceModel(options: SpriteJuiceOptions = {}): SpriteJuiceModel {
  const stiffness = Math.max(20, options.stiffness ?? 260);
  const damping = Math.max(4, options.damping ?? 18);
  const idleBobPx = Math.max(0, options.idleBobPx ?? 0);
  const idleBobHz = Math.max(0.1, options.idleBobHz ?? 1.6);
  let reducedMotion = options.reducedMotion === true;

  let sx = 1;
  let sy = 1;
  let vsx = 0;
  let vsy = 0;
  let ox = 0;
  let oy = 0;
  let vox = 0;
  let voy = 0;
  let elapsed = 0;
  let flashRemainingSec = 0;
  let flashDurationSec = 0;

  const getState = (): SpriteJuiceState => {
    const bobY = !reducedMotion && idleBobPx > 0 ? Math.sin(elapsed * Math.PI * 2 * idleBobHz) * idleBobPx : 0;
    const hitFlashAlpha =
      flashDurationSec > 0 && flashRemainingSec > 0
        ? Math.max(0, Math.min(1, flashRemainingSec / flashDurationSec))
        : 0;
    return {
      scaleX: sx,
      scaleY: sy,
      offsetX: ox,
      offsetY: oy + bobY,
      hitFlashAlpha,
    };
  };

  return {
    triggerSquash(nextX, nextY) {
      if (reducedMotion) return;
      sx = Math.max(0.5, Math.min(1.8, nextX));
      sy = Math.max(0.5, Math.min(1.8, nextY));
    },
    triggerRecoil(dx, dy) {
      if (reducedMotion) return;
      ox += dx;
      oy += dy;
    },
    triggerHitFlash(durationMs = 60) {
      if (durationMs <= 0) return;
      flashDurationSec = durationMs / 1000;
      flashRemainingSec = flashDurationSec;
    },
    setReducedMotion(reduced) {
      reducedMotion = reduced;
      if (reduced) {
        sx = 1;
        sy = 1;
        vsx = 0;
        vsy = 0;
        ox = 0;
        oy = 0;
        vox = 0;
        voy = 0;
      }
    },
    tick(dtSec) {
      const dt = Math.min(0.05, Math.max(0, dtSec));
      if (dt <= 0) return getState();
      elapsed += dt;
      if (flashRemainingSec > 0) {
        flashRemainingSec = Math.max(0, flashRemainingSec - dt);
      }
      if (!reducedMotion) {
        vsx += ((1 - sx) * stiffness - vsx * damping) * dt;
        vsy += ((1 - sy) * stiffness - vsy * damping) * dt;
        sx += vsx * dt;
        sy += vsy * dt;

        vox += (-ox * stiffness - vox * damping) * dt;
        voy += (-oy * stiffness - voy * damping) * dt;
        ox += vox * dt;
        oy += voy * dt;

        if (Math.abs(1 - sx) < 0.001 && Math.abs(vsx) < 0.001) { sx = 1; vsx = 0; }
        if (Math.abs(1 - sy) < 0.001 && Math.abs(vsy) < 0.001) { sy = 1; vsy = 0; }
        if (Math.abs(ox) < 0.01 && Math.abs(vox) < 0.01) { ox = 0; vox = 0; }
        if (Math.abs(oy) < 0.01 && Math.abs(voy) < 0.01) { oy = 0; voy = 0; }
      }
      return getState();
    },
    getState,
  };
}

export type ParticleMode = 'ambient' | 'burst' | 'flyTo';

export interface ActiveParticle {
  active: boolean;
  mode: ParticleMode;
  x: number;
  y: number;
  vx: number;
  vy: number;
  startX: number;
  startY: number;
  ctrlX: number;
  ctrlY: number;
  endX: number;
  endY: number;
  ageSec: number;
  lifeSec: number;
  size: number;
  color: number;
  alpha: number;
  gravity: number;
  tag?: string;
}

export interface ParticlePoolModel {
  readonly capacity: number;
  readonly activeCount: number;
  readonly slots: readonly ActiveParticle[];
  spawnAmbient(x: number, y: number, vx: number, vy: number, lifeSec: number, size: number, color: number): boolean;
  spawnBurst(x: number, y: number, vx: number, vy: number, lifeSec: number, size: number, color: number, gravity?: number): boolean;
  spawnFlyTo(
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    lifeSec: number,
    size: number,
    color: number,
    arcHeight?: number,
    tag?: string,
  ): boolean;
  tick(dtSec: number, onArrive?: (particle: ActiveParticle) => void): number;
  clear(): void;
}

export function createParticlePoolModel(capacity = 128): ParticlePoolModel {
  const cap = Math.max(8, Math.floor(capacity));
  const slots: ActiveParticle[] = Array.from({ length: cap }, () => ({
    active: false,
    mode: 'burst',
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    startX: 0,
    startY: 0,
    ctrlX: 0,
    ctrlY: 0,
    endX: 0,
    endY: 0,
    ageSec: 0,
    lifeSec: 0.5,
    size: 2,
    color: 0xffffff,
    alpha: 1,
    gravity: 0,
  }));
  let cursor = 0;
  let activeCount = 0;

  const acquire = (): ActiveParticle => {
    for (let i = 0; i < cap; i += 1) {
      const idx = (cursor + i) % cap;
      if (!slots[idx]!.active) {
        cursor = (idx + 1) % cap;
        activeCount += 1;
        return slots[idx]!;
      }
    }
    // Overwrite oldest slot cleanly when saturated (zero allocation).
    const slot = slots[cursor]!;
    cursor = (cursor + 1) % cap;
    return slot;
  };

  return {
    capacity: cap,
    get activeCount() {
      return activeCount;
    },
    slots,
    spawnAmbient(x, y, vx, vy, lifeSec, size, color) {
      const p = acquire();
      p.active = true;
      p.mode = 'ambient';
      p.x = x;
      p.y = y;
      p.vx = vx;
      p.vy = vy;
      p.ageSec = 0;
      p.lifeSec = Math.max(0.1, lifeSec);
      p.size = Math.max(1, size);
      p.color = color;
      p.alpha = 0.6;
      p.gravity = 0;
      p.tag = undefined;
      return true;
    },
    spawnBurst(x, y, vx, vy, lifeSec, size, color, gravity = 180) {
      const p = acquire();
      p.active = true;
      p.mode = 'burst';
      p.x = x;
      p.y = y;
      p.vx = vx;
      p.vy = vy;
      p.ageSec = 0;
      p.lifeSec = Math.max(0.05, lifeSec);
      p.size = Math.max(1, size);
      p.color = color;
      p.alpha = 1;
      p.gravity = gravity;
      p.tag = undefined;
      return true;
    },
    spawnFlyTo(startX, startY, endX, endY, lifeSec, size, color, arcHeight = 36, tag) {
      const p = acquire();
      p.active = true;
      p.mode = 'flyTo';
      p.startX = startX;
      p.startY = startY;
      p.x = startX;
      p.y = startY;
      p.endX = endX;
      p.endY = endY;
      p.ctrlX = (startX + endX) * 0.5;
      p.ctrlY = Math.min(startY, endY) - Math.abs(arcHeight);
      p.ageSec = 0;
      p.lifeSec = Math.max(0.08, lifeSec);
      p.size = Math.max(1, size);
      p.color = color;
      p.alpha = 1;
      p.gravity = 0;
      p.tag = tag;
      return true;
    },
    tick(dtSec, onArrive) {
      const dt = Math.min(0.05, Math.max(0, dtSec));
      if (dt <= 0) return activeCount;
      let alive = 0;
      for (const p of slots) {
        if (!p.active) continue;
        p.ageSec += dt;
        const t = p.ageSec / p.lifeSec;
        if (t >= 1) {
          p.active = false;
          if (p.mode === 'flyTo') {
            p.x = p.endX;
            p.y = p.endY;
            onArrive?.(p);
          }
          continue;
        }
        alive += 1;
        if (p.mode === 'flyTo') {
          const inv = 1 - t;
          p.x = inv * inv * p.startX + 2 * inv * t * p.ctrlX + t * t * p.endX;
          p.y = inv * inv * p.startY + 2 * inv * t * p.ctrlY + t * t * p.endY;
          p.alpha = 1;
        } else if (p.mode === 'ambient') {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          // Smooth fade-in and fade-out envelope
          p.alpha = Math.sin(t * Math.PI) * 0.65;
        } else {
          p.vy += p.gravity * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.alpha = 1 - t;
        }
      }
      activeCount = alive;
      return activeCount;
    },
    clear() {
      for (const p of slots) p.active = false;
      activeCount = 0;
    },
  };
}

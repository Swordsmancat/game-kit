import { Rng } from '@game-kit/core';

export interface StressSprite {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly radius: number;
}

export interface StressParticle {
  readonly x: number;
  readonly y: number;
  readonly ttl: number;
}

export interface RealtimeStressInput {
  readonly moveX: number;
  readonly moveY: number;
}

export interface RealtimeStressState {
  readonly width: number;
  readonly height: number;
  readonly tick: number;
  readonly playerX: number;
  readonly playerY: number;
  readonly playerRadius: number;
  readonly sprites: readonly StressSprite[];
  readonly particles: readonly StressParticle[];
  readonly collisionCount: number;
}

/**
 * Pure deterministic 2D realtime stress simulation (zero DOM, zero PixiJS).
 * Shares `createFixedStepClock` conventions with the 3D slice so stepping is backend-agnostic.
 */
export function createRealtimeStressState(seed = 2026, spriteCount = 120): RealtimeStressState {
  const width = 640;
  const height = 300;
  const rng = new Rng(seed);
  const sprites: StressSprite[] = [];
  for (let i = 0; i < spriteCount; i += 1) {
    sprites.push({
      id: i,
      x: rng.range(40, width - 40),
      y: rng.range(40, height - 40),
      vx: rng.range(-80, 80),
      vy: rng.range(-80, 80),
      radius: 5,
    });
  }
  return {
    width,
    height,
    tick: 0,
    playerX: width / 2,
    playerY: height / 2,
    playerRadius: 12,
    sprites,
    particles: [],
    collisionCount: 0,
  };
}

export function stepRealtimeStress(
  state: RealtimeStressState,
  input: RealtimeStressInput,
  stepSec: number,
): RealtimeStressState {
  const speed = 220;
  const mag = Math.hypot(input.moveX, input.moveY);
  const nx = mag > 1 ? input.moveX / mag : input.moveX;
  const ny = mag > 1 ? input.moveY / mag : input.moveY;

  const playerX = Math.max(
    state.playerRadius,
    Math.min(state.width - state.playerRadius, state.playerX + nx * speed * stepSec),
  );
  const playerY = Math.max(
    state.playerRadius,
    Math.min(state.height - state.playerRadius, state.playerY + ny * speed * stepSec),
  );

  let collisionCount = state.collisionCount;
  const nextParticles: StressParticle[] = [];
  for (const p of state.particles) {
    const ttl = p.ttl - stepSec;
    if (ttl > 0) nextParticles.push({ ...p, ttl });
  }

  const nextSprites: StressSprite[] = state.sprites.map((sp) => {
    let x = sp.x + sp.vx * stepSec;
    let y = sp.y + sp.vy * stepSec;
    let vx = sp.vx;
    let vy = sp.vy;
    if (x < sp.radius || x > state.width - sp.radius) {
      vx = -vx;
      x = Math.max(sp.radius, Math.min(state.width - sp.radius, x));
    }
    if (y < sp.radius || y > state.height - sp.radius) {
      vy = -vy;
      y = Math.max(sp.radius, Math.min(state.height - sp.radius, y));
    }
    const dist = Math.hypot(x - playerX, y - playerY);
    if (dist < sp.radius + state.playerRadius) {
      collisionCount += 1;
      vx = -vx;
      vy = -vy;
      if (nextParticles.length < 160) {
        nextParticles.push({ x, y, ttl: 0.35 });
      }
    }
    return { ...sp, x, y, vx, vy };
  });

  return {
    ...state,
    tick: state.tick + 1,
    playerX,
    playerY,
    sprites: nextSprites,
    particles: nextParticles,
    collisionCount,
  };
}

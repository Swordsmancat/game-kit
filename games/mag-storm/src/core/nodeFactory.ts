import type { Rng } from '@game-kit/core';
import { SECTOR_SPECS } from './sectors';
import { getArmorDamageFactor, getBitMultiplier, getShieldDamageMult } from './skillTree';
import {
  ARENA_H,
  ARENA_W,
  isBossNodeKind,
  type GeoNode,
  type GeoNodeKind,
  type SectorId,
  type StormNodeId,
} from './types';

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Splits `totalValue` across at most `desiredCount` particles with exact integer sum.
 * Prevents rounding inflation (e.g., value=4 split into 5 particles must never yield 5).
 */
export function splitExactDrop(totalValue: number, desiredCount: number): number[] {
  const total = Math.max(1, Math.round(totalValue));
  const count = Math.max(1, Math.min(desiredCount, total));
  const base = Math.floor(total / count);
  const rem = total % count;
  const out: number[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push(base + (i < rem ? 1 : 0));
  }
  return out;
}

export function pickSectorNodeKind(
  rng: Rng,
  sector: SectorId,
  skills: Readonly<Record<StormNodeId, number>>,
): GeoNodeKind {
  const goldChance = 8 + skills.gold_nodes * 7;
  if (skills.gold_nodes > 0 && rng.chance(goldChance)) {
    return 'gold';
  }
  const spec = SECTOR_SPECS[sector];
  if (spec.specialWeights.length > 0 && rng.chance(52)) {
    let totalWeight = 0;
    for (const w of spec.specialWeights) totalWeight += w.weight;
    let roll = rng.int(totalWeight);
    for (const w of spec.specialWeights) {
      if (roll < w.weight) return w.kind;
      roll -= w.weight;
    }
  }
  return 'normal';
}

export function createGeoNode(
  rng: Rng,
  id: number,
  sector: SectorId,
  unlockedSector: SectorId,
  skills: Readonly<Record<StormNodeId, number>>,
  forcedKind?: GeoNodeKind,
  fx?: number,
  fy?: number,
): GeoNode {
  const spec = SECTOR_SPECS[sector];
  const kind = forcedKind ?? pickSectorNodeKind(rng, sector, skills);
  const pad = isBossNodeKind(kind) ? 72 : 44;
  const x = fx ?? rng.range(pad, ARENA_W - pad);
  const y = fy ?? rng.range(pad, ARENA_H - pad);
  const angle = (rng.int(360) * Math.PI) / 180;
  const speed = isBossNodeKind(kind)
    ? kind === 'boss_twin'
      ? 28
      : 16
    : kind === 'mini'
      ? 46
      : kind === 'armor'
        ? 12
        : 18 + rng.int(16);
  const vx = Math.cos(angle) * speed;
  const vy = Math.sin(angle) * speed;
  const valMult = getBitMultiplier(skills, unlockedSector);

  if (isBossNodeKind(kind)) {
    const armor = kind === 'boss_drill' ? 0.15 : kind === 'boss_twin' ? 0.35 : 0.45;
    const radius = kind === 'boss_twin' ? 36 : 46;
    return {
      id,
      kind,
      x: fx ?? ARENA_W * 0.65,
      y: fy ?? ARENA_H * 0.5,
      vx,
      vy,
      radius,
      hp: spec.bossHp,
      maxHp: spec.bossHp,
      shield: spec.bossShield,
      maxShield: spec.bossShield,
      armor,
      value: Math.round(spec.bossValue * valMult),
      hitFlash: 0,
      abilityTimer: 3.5,
      phaseFlag: false,
    };
  }

  const baseHp = spec.oreHp;
  const baseVal = spec.oreValue * valMult;

  if (kind === 'gold') {
    const hp = Math.round(baseHp * 1.7);
    return {
      id,
      kind,
      x,
      y,
      vx,
      vy,
      radius: 22,
      hp,
      maxHp: hp,
      shield: 0,
      maxShield: 0,
      armor: 0,
      value: Math.max(1, Math.round(baseVal * 2.8)),
      hitFlash: 0,
      abilityTimer: 0,
      phaseFlag: false,
    };
  }
  if (kind === 'mini') {
    const hp = Math.max(8, Math.round(baseHp * 0.45));
    return {
      id,
      kind,
      x,
      y,
      vx,
      vy,
      radius: 12,
      hp,
      maxHp: hp,
      shield: 0,
      maxShield: 0,
      armor: 0,
      value: Math.max(1, Math.round(baseVal * 0.7)),
      hitFlash: 0,
      abilityTimer: 0,
      phaseFlag: false,
    };
  }
  if (kind === 'armor') {
    const hp = Math.round(baseHp * 1.65);
    return {
      id,
      kind,
      x,
      y,
      vx,
      vy,
      radius: 21,
      hp,
      maxHp: hp,
      shield: 0,
      maxShield: 0,
      armor: 0.6,
      value: Math.max(1, Math.round(baseVal * 2.2)),
      hitFlash: 0,
      abilityTimer: 0,
      phaseFlag: false,
    };
  }
  if (kind === 'volt') {
    const hp = Math.round(baseHp * 1.1);
    return {
      id,
      kind,
      x,
      y,
      vx,
      vy,
      radius: 19,
      hp,
      maxHp: hp,
      shield: 0,
      maxShield: 0,
      armor: 0,
      value: Math.max(1, Math.round(baseVal * 1.8)),
      hitFlash: 0,
      abilityTimer: 0,
      phaseFlag: false,
    };
  }
  if (kind === 'brood') {
    const hp = Math.round(baseHp * 2.2);
    return {
      id,
      kind,
      x,
      y,
      vx,
      vy,
      radius: 24,
      hp,
      maxHp: hp,
      shield: 0,
      maxShield: 0,
      armor: 0.1,
      value: Math.max(1, Math.round(baseVal * 2.8)),
      hitFlash: 0,
      abilityTimer: 3.4,
      phaseFlag: false,
    };
  }
  if (kind === 'fusion') {
    const hp = Math.round(baseHp * 1.45);
    return {
      id,
      kind,
      x,
      y,
      vx,
      vy,
      radius: 20,
      hp,
      maxHp: hp,
      shield: 0,
      maxShield: 0,
      armor: 0,
      value: Math.max(1, Math.round(baseVal * 2.4)),
      hitFlash: 0,
      abilityTimer: 0,
      phaseFlag: false,
    };
  }
  if (kind === 'shield') {
    const hp = Math.round(baseHp * 1.35);
    const sh = Math.round(baseHp * 1.65);
    return {
      id,
      kind,
      x,
      y,
      vx,
      vy,
      radius: 22,
      hp,
      maxHp: hp,
      shield: sh,
      maxShield: sh,
      armor: 0.15,
      value: Math.max(1, Math.round(baseVal * 3.1)),
      hitFlash: 0,
      abilityTimer: 0,
      phaseFlag: false,
    };
  }
  return {
    id,
    kind: 'normal',
    x,
    y,
    vx,
    vy,
    radius: 18,
    hp: baseHp,
    maxHp: baseHp,
    shield: 0,
    maxShield: 0,
    armor: 0,
    value: Math.max(1, Math.round(baseVal)),
    hitFlash: 0,
    abilityTimer: 0,
    phaseFlag: false,
  };
}

export interface MutableGeoNode {
  id: number;
  kind: GeoNodeKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  armor: number;
  value: number;
  hitFlash: number;
  abilityTimer: number;
  phaseFlag: boolean;
}

export function applyDamageToNode(
  node: MutableGeoNode,
  rawDmg: number,
  skills: Readonly<Record<StormNodeId, number>>,
  ignoreArmor = false,
): void {
  if (rawDmg <= 0 || node.hp <= 0) return;
  let remaining = rawDmg;
  if (node.shield > 0) {
    const shieldMult = getShieldDamageMult(skills);
    const shieldDmg = remaining * shieldMult;
    if (shieldDmg >= node.shield) {
      const usedRaw = node.shield / shieldMult;
      node.shield = 0;
      remaining -= usedRaw;
    } else {
      node.shield -= shieldDmg;
      node.hitFlash = 1;
      return;
    }
  }
  if (remaining > 0) {
    const armorFactor = ignoreArmor ? 1 : getArmorDamageFactor(skills, node.armor);
    node.hp -= remaining * armorFactor;
    node.hitFlash = 1;
  }
}

export function particleColorForKind(kind: GeoNodeKind): string {
  if (isBossNodeKind(kind)) return '#ff4d6d';
  if (kind === 'gold' || kind === 'fusion') return '#f5b82e';
  if (kind === 'volt' || kind === 'shield') return '#7cecf8';
  if (kind === 'brood') return '#34d399';
  return '#22b8cf';
}

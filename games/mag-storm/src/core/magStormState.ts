import { Rng, mixSeed } from '@game-kit/core';
import {
  applyDamageToNode,
  clamp,
  createGeoNode,
  particleColorForKind,
  splitExactDrop,
  type MutableGeoNode,
} from './nodeFactory';
import { SECTOR_SPECS } from './sectors';
import {
  STORM_NODE_IDS,
  STORM_SKILL_SPECS,
  createEmptySkills,
  getBeamDps,
  getBitMultiplier,
  getMagnetRadius,
  getMaxBeams,
  getOverdriveDuration,
  getRingRadius,
  getRunDuration,
  getSkillCost,
  isSkillUnlocked,
  isSkillVisible,
} from './skillTree';
import {
  ARENA_H,
  ARENA_W,
  isBossNodeKind,
  type BitParticle,
  type BurnZone,
  type DroneUnit,
  type GeoNode,
  type MagStormAction,
  type MagStormDomainEvent,
  type MagStormOutcome,
  type MagStormState,
  type SectorId,
  type VisualRing,
  type VisualZap,
} from './types';

export {
  STORM_NODE_IDS,
  STORM_SKILL_SPECS,
  getBeamDps,
  getBitMultiplier,
  getMagnetRadius,
  getMaxBeams,
  getOverdriveDuration,
  getRingRadius,
  getRunDuration,
  getSkillCost,
  isSkillUnlocked,
  isSkillVisible,
};

function buildRunStartState(base: MagStormState): MagStormState {
  const rng = new Rng(mixSeed(base.seed, base.runNumber + 1, base.rngStep + 13));
  const nodes: GeoNode[] = [];
  let nextId = base.nextEntityId;
  const sector = base.activeSector;
  const spec = SECTOR_SPECS[sector];

  const initialCount = 12 + base.skills.spawn_rate * 4;
  for (let i = 0; i < initialCount; i += 1) {
    nodes.push(createGeoNode(rng, nextId++, sector, base.unlockedSector, base.skills));
  }

  // Spawn Sector Boss(es) when contract bought and not yet defeated (or in endless Sector 4)
  const bossContractBought = base.skills[spec.bossSkillId] >= 1;
  const shouldSpawnBoss = bossContractBought && (!base.defeatedBosses[sector] || (sector === 4 && base.endless));
  if (shouldSpawnBoss) {
    for (let b = 0; b < spec.bossCount; b += 1) {
      const bx = spec.bossCount === 2 ? (b === 0 ? ARENA_W * 0.3 : ARENA_W * 0.72) : ARENA_W * 0.68;
      const by = spec.bossCount === 2 ? (b === 0 ? ARENA_H * 0.34 : ARENA_H * 0.66) : ARENA_H * 0.5;
      nodes.push(createGeoNode(rng, nextId++, sector, base.unlockedSector, base.skills, spec.bossKind, bx, by));
    }
  }

  const drones: DroneUnit[] = [];
  for (let d = 0; d < base.skills.auto_drone; d += 1) {
    const a = (d / Math.max(1, base.skills.auto_drone)) * Math.PI * 2;
    drones.push({
      id: nextId++,
      x: ARENA_W / 2 + Math.cos(a) * 110,
      y: ARENA_H / 2 + Math.sin(a) * 90,
      targetX: ARENA_W / 2,
      targetY: ARENA_H / 2,
      beamToX: null,
      beamToY: null,
    });
  }

  const maxTime = getRunDuration(base.skills);
  return {
    ...base,
    rngStep: base.rngStep + 1,
    phase: 'run',
    runNumber: base.runNumber + 1,
    runBits: 0,
    timeLeft: maxTime,
    maxTime,
    cursorX: ARENA_W / 2,
    cursorY: ARENA_H / 2,
    overdriveCharge: 0,
    overdriveLeft: 0,
    comboCount: 0,
    comboTimer: 0,
    arcKillCounter: 0,
    arcTimeGranted: 0,
    ramSpawnTimer: 2.0,
    nextEntityId: nextId,
    spawnAccum: 0,
    nodes,
    particles: [],
    drones,
    beams: [],
    zaps: [],
    rings: [],
    burnZones: [],
  };
}

export function createInitialMagStormState(seed = 101): MagStormState {
  const base: MagStormState = {
    seed,
    rngStep: 1,
    phase: 'tree',
    endless: false,
    activeSector: 1,
    unlockedSector: 1,
    defeatedBosses: { 1: false, 2: false, 3: false, 4: false },
    runNumber: 0,
    bits: 0,
    runBits: 0,
    lifetimeBits: 0,
    totalDestroyed: 0,
    timeLeft: 16,
    maxTime: 16,
    cursorX: ARENA_W / 2,
    cursorY: ARENA_H / 2,
    overdriveCharge: 0,
    overdriveLeft: 0,
    comboCount: 0,
    comboTimer: 0,
    arcKillCounter: 0,
    arcTimeGranted: 0,
    ramSpawnTimer: 2.0,
    nextEntityId: 1,
    spawnAccum: 0,
    nodes: [],
    particles: [],
    drones: [],
    beams: [],
    zaps: [],
    rings: [],
    burnZones: [],
    skills: createEmptySkills(),
    bossDefeated: false,
    lastRunSummary: '移动鼠标自动激光切割晶矿，磁吸收集晶矿后返航升级 30 节点工业技能树。',
  };
  return buildRunStartState(base);
}

function stepSubframe(
  state: MagStormState,
  dt: number,
  cursorX: number,
  cursorY: number,
  events: MagStormDomainEvent[],
): MagStormState {
  const rng = new Rng(mixSeed(state.seed, state.rngStep, Math.round(state.timeLeft * 100)));
  type MParticle = { -readonly [K in keyof BitParticle]: BitParticle[K] };
  const nodes: MutableGeoNode[] = state.nodes.map((n) => ({ ...n, hitFlash: Math.max(0, n.hitFlash - dt * 5) }));
  const particles: MParticle[] = state.particles.map((p) => ({ ...p }));
  const zaps: VisualZap[] = state.zaps.map((z) => ({ ...z, ttl: z.ttl - dt })).filter((z) => z.ttl > 0);
  const rings: VisualRing[] = state.rings
    .map((r) => ({
      ...r,
      radius: r.radius + (r.maxRadius - r.radius) * Math.min(1, dt * 8),
      ttl: r.ttl - dt,
    }))
    .filter((r) => r.ttl > 0);
  const burnZones: BurnZone[] = state.burnZones
    .map((b) => ({ ...b, ttl: b.ttl - dt }))
    .filter((b) => b.ttl > 0);

  let nextId = state.nextEntityId;
  let bits = state.bits;
  let runBits = state.runBits;
  let lifetimeBits = state.lifetimeBits;
  let totalDestroyed = state.totalDestroyed;
  let overdriveCharge = state.overdriveCharge;
  const wasOverdrive = state.overdriveLeft > 0;
  let overdriveLeft = Math.max(0, state.overdriveLeft - dt);
  let comboCount = state.comboCount;
  let comboTimer = Math.max(0, state.comboTimer - dt);
  if (comboTimer <= 0) comboCount = 0;
  let arcKillCounter = state.arcKillCounter;
  let arcTimeGranted = state.arcTimeGranted;
  let ramSpawnTimer = state.ramSpawnTimer;
  let timeLeft = Math.max(0, state.timeLeft - dt);

  // Auto-overdrive module trigger
  if (state.skills.auto_overdrive >= 1 && state.skills.overdrive_core >= 1 && overdriveLeft <= 0 && overdriveCharge >= 100) {
    overdriveCharge = 0;
    overdriveLeft = getOverdriveDuration(state.skills);
    events.push({ type: 'overdrive_started', duration: overdriveLeft });
    rings.push({ x: cursorX, y: cursorY, radius: 24, maxRadius: 190, color: '#f5b82e', ttl: 0.35 });
  }

  // Vacuum well: instant screen-wide pickup when overdrive ends
  if (wasOverdrive && overdriveLeft <= 0 && state.skills.vacuum_well >= 1 && particles.length > 0) {
    const wellBonus = 1 + state.skills.vacuum_well * 0.25;
    for (const p of particles) {
      const gain = Math.max(1, Math.round(p.value * wellBonus));
      bits += gain;
      runBits += gain;
      lifetimeBits += gain;
      events.push({ type: 'bit_collected', value: gain });
    }
    particles.length = 0;
    rings.push({ x: cursorX, y: cursorY, radius: 190, maxRadius: 18, color: '#c084fc', ttl: 0.3 });
  }

  const overdriveActive = overdriveLeft > 0;
  const ringR = getRingRadius(state.skills, overdriveActive);
  const magR = getMagnetRadius(state.skills, overdriveActive);
  const baseDps = getBeamDps(state.skills, state.unlockedSector);
  const dps = overdriveActive ? baseDps * 2.0 : baseDps;
  const maxBeams = getMaxBeams(state.skills);
  const spawnedThisStep: MutableGeoNode[] = [];

  // 1. Move nodes, bounce off walls, run special node/boss abilities
  for (const n of nodes) {
    const speedMult = n.kind === 'boss_core' && n.phaseFlag ? 1.8 : 1;
    n.x += n.vx * speedMult * dt;
    n.y += n.vy * speedMult * dt;
    if (n.x < n.radius + 8) {
      n.x = n.radius + 8;
      n.vx = Math.abs(n.vx);
    } else if (n.x > ARENA_W - n.radius - 8) {
      n.x = ARENA_W - n.radius - 8;
      n.vx = -Math.abs(n.vx);
    }
    if (n.y < n.radius + 8) {
      n.y = n.radius + 8;
      n.vy = Math.abs(n.vy);
    } else if (n.y > ARENA_H - n.radius - 8) {
      n.y = ARENA_H - n.radius - 8;
      n.vy = -Math.abs(n.vy);
    }

    // Shield regeneration for shielded ores & Sector 4 Boss
    if (n.maxShield > 0 && n.shield < n.maxShield && n.hitFlash <= 0) {
      n.shield = Math.min(n.maxShield, n.shield + n.maxShield * 0.06 * dt);
    }

    // Brood ore spawns mini ores periodically
    if (n.kind === 'brood') {
      n.abilityTimer -= dt;
      if (n.abilityTimer <= 0 && nodes.length + spawnedThisStep.length < 38) {
        n.abilityTimer = 3.6;
        const ang = (rng.int(360) * Math.PI) / 180;
        spawnedThisStep.push({
          ...createGeoNode(
            rng,
            nextId++,
            state.activeSector,
            state.unlockedSector,
            state.skills,
            'mini',
            clamp(n.x + Math.cos(ang) * 30, 20, ARENA_W - 20),
            clamp(n.y + Math.sin(ang) * 30, 20, ARENA_H - 20),
          ),
        });
      }
    }

    // Boss 1 (Drill): 50% HP shockwave burst spawning 6 mini ores
    if (n.kind === 'boss_drill' && !n.phaseFlag && n.hp <= n.maxHp * 0.5) {
      n.phaseFlag = true;
      rings.push({ x: n.x, y: n.y, radius: 36, maxRadius: 150, color: '#f5b82e', ttl: 0.35 });
      for (let m = 0; m < 6; m += 1) {
        const a = (m / 6) * Math.PI * 2;
        spawnedThisStep.push({
          ...createGeoNode(
            rng,
            nextId++,
            state.activeSector,
            state.unlockedSector,
            state.skills,
            'mini',
            clamp(n.x + Math.cos(a) * 52, 24, ARENA_W - 24),
            clamp(n.y + Math.sin(a) * 52, 24, ARENA_H - 24),
          ),
        });
      }
    }

    // Boss 2 (Storm): periodic magnetic repulsion pulse pushing particles away
    if (n.kind === 'boss_storm') {
      n.abilityTimer -= dt;
      if (n.abilityTimer <= 0) {
        n.abilityTimer = 4.2;
        rings.push({ x: n.x, y: n.y, radius: 30, maxRadius: 190, color: '#ff4d6d', ttl: 0.35 });
        for (const p of particles) {
          const dx = p.x - n.x;
          const dy = p.y - n.y;
          const dist = Math.hypot(dx, dy) || 1;
          if (dist < 220) {
            p.vx += (dx / dist) * 260;
            p.vy += (dy / dist) * 260;
          }
        }
      }
    }

    // Boss 4 (Core): 50% HP core overdrive rush + mini ore wave
    if (n.kind === 'boss_core' && !n.phaseFlag && n.hp <= n.maxHp * 0.5) {
      n.phaseFlag = true;
      rings.push({ x: n.x, y: n.y, radius: 42, maxRadius: 210, color: '#ff4d6d', ttl: 0.42 });
      for (let m = 0; m < 4; m += 1) {
        const a = (m / 4) * Math.PI * 2 + 0.3;
        spawnedThisStep.push({
          ...createGeoNode(
            rng,
            nextId++,
            state.activeSector,
            state.unlockedSector,
            state.skills,
            'mini',
            clamp(n.x + Math.cos(a) * 60, 24, ARENA_W - 24),
            clamp(n.y + Math.sin(a) * 60, 24, ARENA_H - 24),
          ),
        });
      }
    }
  }

  // 1b. Burn zones deal continuous melting damage
  for (const bz of burnZones) {
    for (const n of nodes) {
      if (n.hp <= 0) continue;
      const d2 = (n.x - bz.x) ** 2 + (n.y - bz.y) ** 2;
      const reach = bz.radius + n.radius;
      if (d2 <= reach * reach) {
        applyDamageToNode(n, bz.dps * dt, state.skills, true);
      }
    }
  }

  // 2. Cursor auto-beams: target nearest nodes within ringR
  const inRange: { node: MutableGeoNode; distSq: number }[] = [];
  for (const n of nodes) {
    const dx = n.x - cursorX;
    const dy = n.y - cursorY;
    const reach = ringR + n.radius;
    const d2 = dx * dx + dy * dy;
    if (d2 <= reach * reach) inRange.push({ node: n, distSq: d2 });
  }
  inRange.sort((a, b) => a.distSq - b.distSq);
  const beams: { x: number; y: number; isSub?: boolean }[] = [];
  const beamDamage = dps * dt;
  for (let i = 0; i < Math.min(maxBeams, inRange.length); i += 1) {
    const target = inRange[i]!.node;
    applyDamageToNode(target, beamDamage, state.skills);
    beams.push({ x: target.x, y: target.y });
  }

  // 2b. Twin Cannon sub-beam targeting highest-HP boss/ore within 1.65x ringR
  if (state.skills.twin_cannon >= 1) {
    let bestSub: MutableGeoNode | null = null;
    let bestWeight = -1;
    const subReach = ringR * 1.65;
    for (const n of nodes) {
      if (n.hp <= 0) continue;
      const dist = Math.hypot(n.x - cursorX, n.y - cursorY);
      if (dist <= subReach + n.radius) {
        const weight = (isBossNodeKind(n.kind) ? 10 : 1) * n.maxHp;
        if (weight > bestWeight) {
          bestWeight = weight;
          bestSub = n;
        }
      }
    }
    if (bestSub) {
      const subMult = 1.25 + (state.skills.twin_cannon - 1) * 0.55;
      applyDamageToNode(bestSub, beamDamage * subMult, state.skills);
      beams.push({ x: bestSub.x, y: bestSub.y, isSub: true });
    }
  }

  // 3. Auto-drones & Ram drones
  const drones: DroneUnit[] = [];
  const droneFocusMult = 1 + state.skills.drone_focus * 0.45;
  const fleetOverclockMult = overdriveActive && state.skills.fleet_overclock >= 1 ? 1 + state.skills.fleet_overclock * 0.65 : 1;
  const droneDps = dps * 0.55 * droneFocusMult * fleetOverclockMult;

  const activeDrones = [...state.drones];
  if (state.skills.ram_drone >= 1) {
    ramSpawnTimer -= dt;
    if (ramSpawnTimer <= 0 && activeDrones.filter((d) => d.isRam).length < state.skills.ram_drone) {
      ramSpawnTimer = Math.max(2.2, 6.2 - state.skills.ram_drone * 1.2);
      activeDrones.push({
        id: nextId++,
        x: cursorX,
        y: cursorY,
        targetX: ARENA_W / 2,
        targetY: ARENA_H / 2,
        beamToX: null,
        beamToY: null,
        isRam: true,
      });
    }
  }

  for (const d of activeDrones) {
    let target: MutableGeoNode | null = null;
    let bestScore = -Infinity;
    for (const n of nodes) {
      if (n.hp <= 0) continue;
      const dist = Math.hypot(n.x - d.x, n.y - d.y);
      const priority = d.isRam
        ? (isBossNodeKind(n.kind) ? 10000 : n.maxHp) - dist
        : state.skills.drone_focus >= 1
          ? (isBossNodeKind(n.kind) ? 4000 : n.kind === 'gold' || n.kind === 'shield' ? 900 : 100) - dist
          : -dist;
      if (priority > bestScore) {
        bestScore = priority;
        target = n;
      }
    }

    if (d.isRam) {
      if (!target) continue;
      const dx = target.x - d.x;
      const dy = target.y - d.y;
      const dist = Math.hypot(dx, dy) || 1;
      const ramSpeed = 290;
      const nx = d.x + (dx / dist) * ramSpeed * dt;
      const ny = d.y + (dy / dist) * ramSpeed * dt;
      if (dist <= target.radius + 14) {
        const burstDmg = baseDps * (3.2 + state.skills.ram_drone * 1.6);
        applyDamageToNode(target, burstDmg, state.skills, true);
        rings.push({ x: target.x, y: target.y, radius: 12, maxRadius: 72, color: '#f97316', ttl: 0.28 });
        continue; // Ram drone consumed on detonation
      }
      drones.push({
        id: d.id,
        x: clamp(nx, 16, ARENA_W - 16),
        y: clamp(ny, 16, ARENA_H - 16),
        targetX: target.x,
        targetY: target.y,
        beamToX: null,
        beamToY: null,
        isRam: true,
      });
      continue;
    }

    let nx = d.x;
    let ny = d.y;
    let beamToX: number | null = null;
    let beamToY: number | null = null;
    if (target) {
      const dx = target.x - d.x;
      const dy = target.y - d.y;
      const dist = Math.hypot(dx, dy) || 1;
      const speed = 165;
      if (dist > 64) {
        nx += (dx / dist) * speed * dt;
        ny += (dy / dist) * speed * dt;
      }
      if (dist <= 155) {
        applyDamageToNode(target, droneDps * dt, state.skills);
        beamToX = target.x;
        beamToY = target.y;
      }
    }
    drones.push({
      id: d.id,
      x: clamp(nx, 20, ARENA_W - 20),
      y: clamp(ny, 20, ARENA_H - 20),
      targetX: target?.x ?? d.targetX,
      targetY: target?.y ?? d.targetY,
      beamToX,
      beamToY,
    });
  }

  // 4. Resolve destroyed nodes
  const brokenQueue: { node: MutableGeoNode; fromChain: boolean }[] = [];
  for (const n of nodes) {
    if (n.hp <= 0) brokenQueue.push({ node: n, fromChain: false });
  }
  const brokenIds = new Set<number>(brokenQueue.map((b) => b.node.id));
  const bossKindsPresentBefore = nodes.some((n) => isBossNodeKind(n.kind));

  let qHead = 0;
  while (qHead < brokenQueue.length) {
    const { node, fromChain } = brokenQueue[qHead++]!;
    totalDestroyed += 1;
    events.push({ type: 'node_broken', kind: node.kind, x: node.x, y: node.y, chain: fromChain });

    // Overdrive charging
    if (state.skills.overdrive_core >= 1) {
      const baseGain =
        node.kind === 'volt' || node.kind === 'fusion'
          ? 22 + state.skills.fusion_resonance * 15
          : node.kind === 'gold' || node.kind === 'armor' || node.kind === 'shield' || node.kind === 'brood'
            ? 13
            : 7;
      overdriveCharge = Math.min(100, overdriveCharge + baseGain);
    }

    // Fusion core grants instant overdrive burst / extension
    if (node.kind === 'fusion') {
      const bonusDur = 2.6 + state.skills.fusion_resonance * 0.6;
      if (overdriveLeft > 0) {
        overdriveLeft = Math.min(10, overdriveLeft + bonusDur);
      } else if (state.skills.overdrive_core >= 1) {
        overdriveLeft = bonusDur;
        events.push({ type: 'overdrive_started', duration: bonusDur });
      }
    }

    // Arc time refund on chain kills (capped at +2.5s per level per run so runs stay finite)
    if (fromChain && state.skills.arc_time >= 1) {
      const maxBonus = state.skills.arc_time * 2.5;
      if (arcTimeGranted < maxBonus) {
        arcKillCounter += 1;
        if (arcKillCounter >= 4) {
          arcKillCounter = 0;
          const add = Math.min(0.25 * state.skills.arc_time, maxBonus - arcTimeGranted);
          arcTimeGranted += add;
          timeLeft = Math.min(state.maxTime + maxBonus, timeLeft + add);
        }
      }
    }

    // Exact integer drop splitting (eliminates 2.5x rounding bug)
    const desiredCount = isBossNodeKind(node.kind) ? 24 : node.kind === 'gold' || node.kind === 'shield' ? 8 : node.kind === 'mini' ? 3 : 5;
    const dropValues = splitExactDrop(node.value, desiredCount);
    const pColor = particleColorForKind(node.kind);
    for (const val of dropValues) {
      const ang = (rng.int(360) * Math.PI) / 180;
      const spd = 70 + rng.int(110);
      particles.push({
        id: nextId++,
        x: node.x,
        y: node.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        value: val,
        color: pColor,
        age: 0,
      });
    }

    rings.push({
      x: node.x,
      y: node.y,
      radius: node.radius,
      maxRadius: isBossNodeKind(node.kind) ? 170 : node.radius * 2.5,
      color: pColor,
      ttl: 0.28,
    });

    // Gold node splits into 3 mini nodes
    if (node.kind === 'gold') {
      for (let m = 0; m < 3; m += 1) {
        const ang = (m / 3) * Math.PI * 2 + 0.4;
        spawnedThisStep.push({
          ...createGeoNode(
            rng,
            nextId++,
            state.activeSector,
            state.unlockedSector,
            state.skills,
            'mini',
            clamp(node.x + Math.cos(ang) * 26, 20, ARENA_W - 20),
            clamp(node.y + Math.sin(ang) * 26, 20, ARENA_H - 20),
          ),
        });
      }
    }

    // Thermal burn zone left behind on node break
    if (state.skills.thermal_burn >= 1 && burnZones.length < 10) {
      burnZones.push({
        x: node.x,
        y: node.y,
        radius: 46 + state.skills.thermal_burn * 10,
        dps: baseDps * (0.28 * state.skills.thermal_burn),
        ttl: 3.0,
      });
    }

    // Chain arc lightning (regular skill or Volt ore built-in discharge)
    const arcCount = state.skills.chain_arc + (node.kind === 'volt' ? 3 : 0);
    if (arcCount > 0) {
      const arcRange = (node.kind === 'volt' ? 240 : 145) + state.skills.chain_arc * 22;
      const bounceBonus = 1 + state.skills.arc_bounce * 0.4;
      const arcDmg = dps * (0.45 + state.skills.chain_arc * 0.25 + (node.kind === 'volt' ? 0.55 : 0)) * bounceBonus;
      const candidates = nodes
        .filter((other) => !brokenIds.has(other.id) && other.hp > 0)
        .map((other) => ({ other, d2: (other.x - node.x) ** 2 + (other.y - node.y) ** 2 }))
        .filter((c) => c.d2 <= arcRange * arcRange)
        .sort((a, b) => a.d2 - b.d2);

      const hitByFirstArc: MutableGeoNode[] = [];
      for (let a = 0; a < Math.min(arcCount, candidates.length); a += 1) {
        const tgt = candidates[a]!.other;
        applyDamageToNode(tgt, arcDmg, state.skills);
        zaps.push({ x1: node.x, y1: node.y, x2: tgt.x, y2: tgt.y, color: '#7cecf8', ttl: 0.22 });
        hitByFirstArc.push(tgt);
        if (tgt.hp <= 0) {
          brokenIds.add(tgt.id);
          brokenQueue.push({ node: tgt, fromChain: true });
        }
      }

      // High-voltage secondary bounce
      if (state.skills.arc_bounce >= 1 && hitByFirstArc.length > 0) {
        for (const src of hitByFirstArc.slice(0, state.skills.arc_bounce)) {
          let bestNext: MutableGeoNode | null = null;
          let bestD2 = 160 * 160;
          for (const other of nodes) {
            if (brokenIds.has(other.id) || other.hp <= 0 || other.id === src.id) continue;
            const d2 = (other.x - src.x) ** 2 + (other.y - src.y) ** 2;
            if (d2 < bestD2) {
              bestD2 = d2;
              bestNext = other;
            }
          }
          if (bestNext) {
            applyDamageToNode(bestNext, arcDmg * 0.65, state.skills);
            zaps.push({ x1: src.x, y1: src.y, x2: bestNext.x, y2: bestNext.y, color: '#60a5fa', ttl: 0.2 });
            if (bestNext.hp <= 0) {
              brokenIds.add(bestNext.id);
              brokenQueue.push({ node: bestNext, fromChain: true });
            }
          }
        }
      }
    }

    // Crit nova shockwave (armor-piercing)
    if (state.skills.crit_nova > 0) {
      const novaR = 95 + state.skills.crit_nova * 26;
      const novaDmg = dps * (0.38 + state.skills.crit_nova * 0.24);
      rings.push({ x: node.x, y: node.y, radius: 14, maxRadius: novaR, color: '#ff4d6d', ttl: 0.3 });
      for (const other of nodes) {
        if (brokenIds.has(other.id) || other.hp <= 0) continue;
        const d2 = (other.x - node.x) ** 2 + (other.y - node.y) ** 2;
        if (d2 <= novaR * novaR) {
          applyDamageToNode(other, novaDmg, state.skills, true);
          if (other.hp <= 0) {
            brokenIds.add(other.id);
            brokenQueue.push({ node: other, fromChain: true });
          }
        }
      }
    }
  }

  const survivingNodes = nodes.filter((n) => !brokenIds.has(n.id)).concat(spawnedThisStep);

  // Check if all sector bosses present in this run were defeated
  const bossKindsPresentAfter = survivingNodes.some((n) => isBossNodeKind(n.kind));
  let defeatedBosses = state.defeatedBosses;
  let unlockedSector = state.unlockedSector;
  let activeSector = state.activeSector;
  let bossDefeated = state.bossDefeated;
  let sectorBossJustCleared = false;

  if (bossKindsPresentBefore && !bossKindsPresentAfter) {
    sectorBossJustCleared = true;
    if (!defeatedBosses[state.activeSector]) {
      defeatedBosses = { ...defeatedBosses, [state.activeSector]: true };
    }
    if (state.activeSector < 4) {
      const nextSec = (state.activeSector + 1) as SectorId;
      if (nextSec > unlockedSector) {
        unlockedSector = nextSec;
        activeSector = nextSec;
        events.push({ type: 'sector_unlocked', sector: nextSec });
      }
    } else {
      bossDefeated = true;
    }
  }

  // 5. Maintain node density
  const maxNodes = 14 + state.skills.spawn_rate * 5;
  let spawnAccum = state.spawnAccum + dt * (1.7 + state.skills.spawn_rate * 0.9);
  while (spawnAccum >= 1 && survivingNodes.length < maxNodes) {
    spawnAccum -= 1;
    survivingNodes.push(createGeoNode(rng, nextId++, state.activeSector, unlockedSector, state.skills));
  }

  // 6. Particle physics & magnetic vacuum
  const drag = Math.pow(0.08, dt);
  const pullSpeed = (340 + state.skills.magnet_pull * 185) * (overdriveActive ? 1.6 : 1);
  const keptParticles: BitParticle[] = [];
  for (const p of particles) {
    p.age += dt;
    p.vx *= drag;
    p.vy *= drag;
    const dx = cursorX - p.x;
    const dy = cursorY - p.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist <= magR) {
      const force = pullSpeed * (1.2 - (dist / magR) * 0.4);
      p.vx += (dx / dist) * force * dt * 6;
      p.vy += (dy / dist) * force * dt * 6;
    }
    p.x = clamp(p.x + p.vx * dt, 6, ARENA_W - 6);
    p.y = clamp(p.y + p.vy * dt, 6, ARENA_H - 6);
    const nd = Math.hypot(cursorX - p.x, cursorY - p.y);
    if (nd <= 22) {
      comboCount = Math.min(40, comboCount + 1);
      comboTimer = 2.2;
      const comboMult = state.skills.combo_amp >= 1 ? 1 + (comboCount / 40) * 0.3 * state.skills.combo_amp : 1;
      const gain = Math.max(1, Math.round(p.value * comboMult));
      bits += gain;
      runBits += gain;
      lifetimeBits += gain;
      events.push({ type: 'bit_collected', value: gain });
    } else if (p.age < 12) {
      keptParticles.push(p);
    }
  }

  // Final Sector 4 Boss victory
  if (bossDefeated && !state.endless) {
    for (const p of keptParticles) {
      bits += p.value;
      runBits += p.value;
      lifetimeBits += p.value;
    }
    events.push({ type: 'run_finished', runBits, bossDefeated: true });
    return {
      ...state,
      rngStep: state.rngStep + 1,
      phase: 'won',
      activeSector,
      unlockedSector,
      defeatedBosses,
      bits,
      runBits,
      lifetimeBits,
      totalDestroyed,
      timeLeft,
      cursorX,
      cursorY,
      overdriveCharge,
      overdriveLeft,
      comboCount,
      comboTimer,
      arcKillCounter,
      arcTimeGranted,
      ramSpawnTimer,
      nextEntityId: nextId,
      spawnAccum,
      nodes: survivingNodes,
      particles: [],
      drones,
      beams,
      zaps,
      rings,
      burnZones,
      bossDefeated: true,
      lastRunSummary: `★ 终极母核反应堆已瓦解！第 ${state.runNumber} 局狂收 +${runBits} 晶矿，累计 ${lifetimeBits} 晶矿`,
    };
  }

  if (timeLeft <= 0) {
    for (const p of keptParticles) {
      bits += p.value;
      runBits += p.value;
      lifetimeBits += p.value;
    }
    events.push({ type: 'run_finished', runBits, bossDefeated });
    const unlockMsg = sectorBossJustCleared && activeSector > state.activeSector
      ? ` · 已解锁 ${SECTOR_SPECS[activeSector].code} ${SECTOR_SPECS[activeSector].name}！`
      : '';
    return {
      ...state,
      rngStep: state.rngStep + 1,
      phase: 'tree',
      activeSector,
      unlockedSector,
      defeatedBosses,
      bits,
      runBits,
      lifetimeBits,
      totalDestroyed,
      timeLeft: 0,
      cursorX,
      cursorY,
      overdriveCharge: 0,
      overdriveLeft: 0,
      comboCount: 0,
      comboTimer: 0,
      arcKillCounter: 0,
      arcTimeGranted: 0,
      ramSpawnTimer: 2.0,
      nextEntityId: nextId,
      spawnAccum: 0,
      nodes: [],
      particles: [],
      drones: [],
      beams: [],
      zaps: [],
      rings: [],
      burnZones: [],
      bossDefeated,
      lastRunSummary: `第 ${state.runNumber} 局返航 · 收获 +${runBits} 晶矿${unlockMsg}`,
    };
  }

  return {
    ...state,
    rngStep: state.rngStep + 1,
    activeSector,
    unlockedSector,
    defeatedBosses,
    bits,
    runBits,
    lifetimeBits,
    totalDestroyed,
    timeLeft,
    cursorX,
    cursorY,
    overdriveCharge,
    overdriveLeft,
    comboCount,
    comboTimer,
    arcKillCounter,
    arcTimeGranted,
    ramSpawnTimer,
    nextEntityId: nextId,
    spawnAccum,
    nodes: survivingNodes,
    particles: keptParticles,
    drones,
    beams,
    zaps,
    rings,
    burnZones,
    bossDefeated,
  };
}

export function applyMagStormAction(state: MagStormState, action: MagStormAction): MagStormOutcome {
  if (action.kind === 'restart') {
    return { state: createInitialMagStormState(action.seed ?? state.seed), events: [] };
  }
  if (action.kind === 'continue_endless') {
    if (state.phase !== 'won') return { state, events: [] };
    return { state: { ...state, phase: 'tree', endless: true }, events: [] };
  }
  if (action.kind === 'select_sector') {
    if (state.phase !== 'tree') return { state, events: [] };
    if (action.sector < 1 || action.sector > state.unlockedSector) return { state, events: [] };
    return {
      state: {
        ...state,
        activeSector: action.sector,
        lastRunSummary: `已切换至 ${SECTOR_SPECS[action.sector].code} ${SECTOR_SPECS[action.sector].name}：${SECTOR_SPECS[action.sector].subtitle}`,
      },
      events: [],
    };
  }
  if (action.kind === 'start_run') {
    if (state.phase !== 'tree') return { state, events: [] };
    return { state: buildRunStartState(state), events: [] };
  }
  if (action.kind === 'trigger_overdrive') {
    if (state.phase !== 'run') return { state, events: [] };
    if (state.skills.overdrive_core <= 0 || state.overdriveCharge < 100 || state.overdriveLeft > 0) {
      return { state, events: [] };
    }
    const dur = getOverdriveDuration(state.skills);
    return {
      state: {
        ...state,
        overdriveCharge: 0,
        overdriveLeft: dur,
        rings: [...state.rings, { x: state.cursorX, y: state.cursorY, radius: 24, maxRadius: 190, color: '#f5b82e', ttl: 0.35 }],
      },
      events: [{ type: 'overdrive_started', duration: dur }],
    };
  }
  if (action.kind === 'end_run_early') {
    if (state.phase !== 'run') return { state, events: [] };
    let bits = state.bits;
    let runBits = state.runBits;
    let lifetimeBits = state.lifetimeBits;
    for (const p of state.particles) {
      bits += p.value;
      runBits += p.value;
      lifetimeBits += p.value;
    }
    return {
      state: {
        ...state,
        phase: 'tree',
        bits,
        runBits,
        lifetimeBits,
        timeLeft: 0,
        overdriveCharge: 0,
        overdriveLeft: 0,
        comboCount: 0,
        comboTimer: 0,
        nodes: [],
        particles: [],
        drones: [],
        beams: [],
        zaps: [],
        rings: [],
        burnZones: [],
        lastRunSummary: `提前返航 · 带回 +${runBits} 晶矿`,
      },
      events: [{ type: 'run_finished', runBits, bossDefeated: state.bossDefeated }],
    };
  }
  if (action.kind === 'buy') {
    if (state.phase !== 'tree') return { state, events: [] };
    const spec = STORM_SKILL_SPECS[action.nodeId];
    const lv = state.skills[action.nodeId];
    if (lv >= spec.maxLevel || !isSkillUnlocked(state.skills, action.nodeId)) {
      return { state, events: [] };
    }
    const cost = getSkillCost(action.nodeId, lv);
    if (state.bits < cost) return { state, events: [] };
    const nextLv = lv + 1;
    return {
      state: {
        ...state,
        bits: state.bits - cost,
        skills: { ...state.skills, [action.nodeId]: nextLv },
        lastRunSummary: `已升级「${spec.name}」Lv.${nextLv} · ${spec.desc}`,
      },
      events: [{ type: 'skill_bought', nodeId: action.nodeId, level: nextLv, cost }],
    };
  }
  if (action.kind === 'step') {
    if (state.phase !== 'run') return { state, events: [] };
    const totalDt = clamp(action.dt, 0.005, 4.0);
    const subSteps = Math.max(1, Math.ceil(totalDt / 0.1));
    const subDt = totalDt / subSteps;
    const cx = clamp(action.cursorX, 0, ARENA_W);
    const cy = clamp(action.cursorY, 0, ARENA_H);
    const events: MagStormDomainEvent[] = [];
    let cur = state;
    for (let s = 0; s < subSteps && cur.phase === 'run'; s += 1) {
      cur = stepSubframe(cur, subDt, cx, cy, events);
    }
    return { state: cur, events };
  }
  return { state, events: [] };
}

export function listAvailableMagStormActions(state: MagStormState): MagStormAction[] {
  if (state.phase === 'won') return [{ kind: 'restart' }];
  if (state.phase === 'run') {
    const actions: MagStormAction[] = [
      { kind: 'step', dt: 1.5, cursorX: ARENA_W / 2, cursorY: ARENA_H / 2 },
    ];
    if (state.nodes.length > 0) {
      const n = state.nodes[0]!;
      actions.push({ kind: 'step', dt: 1.5, cursorX: n.x, cursorY: n.y });
    }
    if (state.skills.overdrive_core >= 1 && state.overdriveCharge >= 100 && state.overdriveLeft <= 0) {
      actions.push({ kind: 'trigger_overdrive' });
    }
    actions.push({ kind: 'end_run_early' });
    return actions;
  }
  const actions: MagStormAction[] = [{ kind: 'start_run' }];
  for (let s = 1; s <= state.unlockedSector; s += 1) {
    if (s !== state.activeSector) {
      actions.push({ kind: 'select_sector', sector: s as SectorId });
    }
  }
  for (const id of STORM_NODE_IDS) {
    const lv = state.skills[id];
    const spec = STORM_SKILL_SPECS[id];
    if (lv < spec.maxLevel && isSkillUnlocked(state.skills, id) && state.bits >= getSkillCost(id, lv)) {
      actions.push({ kind: 'buy', nodeId: id });
    }
  }
  return actions;
}

export function findMagStormStateIssues(state: MagStormState): readonly string[] {
  const issues: string[] = [];
  if (!Number.isFinite(state.bits) || state.bits < 0) issues.push(`Invalid bits=${state.bits}`);
  if (!Number.isFinite(state.lifetimeBits) || state.lifetimeBits < 0) {
    issues.push(`Invalid lifetimeBits=${state.lifetimeBits}`);
  }
  if (state.timeLeft < 0) issues.push(`Negative timeLeft=${state.timeLeft}`);
  if (state.activeSector < 1 || state.activeSector > state.unlockedSector) {
    issues.push(`Invalid sector active=${state.activeSector} unlocked=${state.unlockedSector}`);
  }
  return issues;
}

/**
 * Every future random event (node kinds/positions/HP of spawns, bit scatter, the next run's layout,
 * a seedless restart) is drawn from `Rng(mixSeed(state.seed, rngStep, …))`, so `seed` is the only
 * hidden field: everything else is either on screen or a deterministic timer/counter. Reseeding it
 * redraws the whole future while leaving the visible arena, economy and skill tree untouched.
 */
export function resampleMagStormHidden(state: MagStormState, seed: number): MagStormState {
  return { ...state, seed: mixSeed(seed, 0x6d61_6773) };
}

export function validateMagStormState(raw: unknown): MagStormState | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<MagStormState>;
  if (
    typeof s.seed !== 'number' ||
    (s.phase !== 'run' && s.phase !== 'tree' && s.phase !== 'won') ||
    typeof s.bits !== 'number' ||
    typeof s.lifetimeBits !== 'number' ||
    !s.skills
  ) {
    return null;
  }
  const st = s as MagStormState;
  return findMagStormStateIssues(st).length === 0 ? st : null;
}

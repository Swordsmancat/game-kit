/**
 * HD-Pixel Kinetic Forge Stage for 《抽刃弹穹》(Slapblade) M1.
 * Powered by `@game-kit/plugin-pixel-stage` (PixiJS v8 HD-Pixel dual-track stage, dynamic 2D lights,
 * contact shadows) + `@game-kit/plugin-pixelfx` (dual-plane procedural pixel VFX) + audited `pxl` sprites.
 *
 * Logical arena: 900×580 -> Art pixel viewport: 450×290 (exact 2:1 integer scale at 900×580).
 */
import { Assets, Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import {
  createContactShadowLayer,
  createLightPass,
  createPixelStage,
  type ContactShadowEntry,
  type PixelStage,
  type PointLight,
} from '@game-kit/plugin-pixel-stage';
import {
  createPixelfxStageHost,
  type PixelfxStageHost,
  type VisualBibleLike,
} from '@game-kit/plugin-pixelfx';
import { critHit, groundSlam, hitSpark, parry, ricochet, shieldBlock } from '@game-kit/plugin-pixelfx/fx/impacts';
import { barrelExplosion } from '@game-kit/plugin-pixelfx/fx/explosions';
import { getSlapRadius, getSweetSpotRadius, hasMod } from '../core/slapbladeCore';
import { ARENA_H, ARENA_W, type EnemyKind, type SlapbladeState } from '../core/types';

import heroUrl from '../assets/sprites/sprites/hero.png';
import bladeT1Url from '../assets/sprites/sprites/blade_t1.png';
import bladeOverdriveUrl from '../assets/sprites/sprites/blade_overdrive.png';
import bladeHostileUrl from '../assets/sprites/sprites/blade_hostile.png';
import bumperUrl from '../assets/sprites/sprites/bumper.png';
import chaserUrl from '../assets/sprites/sprites/chaser.png';
import shielderUrl from '../assets/sprites/sprites/shielder.png';
import magnetThiefUrl from '../assets/sprites/sprites/magnet_thief.png';
import bomberUrl from '../assets/sprites/sprites/bomber.png';
import bladeTyrantUrl from '../assets/sprites/sprites/blade_tyrant.png';

const ART_W = ARENA_W / 2; // 450
const ART_H = ARENA_H / 2; // 290
const S = 0.5; // arena -> art pixel factor

const SLAPBLADE_VISUAL_BIBLE: VisualBibleLike = {
  palette_tokens: {
    bg_abyss: { hex: ['#090d16', '#111827', '#1c273b'], role: 'bg' },
    surface_iron: { hex: ['#223047', '#334766'], role: 'surface' },
    bronze_pillar: { hex: ['#5c3e26', '#8c5f38', '#c88d55'], role: 'surface' },
    actor_steel: { hex: ['#6e839e', '#a9bdd6', '#e6f0fa'], role: 'actor' },
    hero_cyan: { hex: ['#1f7a96', '#42d4f0', '#b8fbff'], role: 'fx' },
    overdrive_amber: { hex: ['#c9541e', '#f7a42b', '#fff199'], role: 'accent' },
    alert_crimson: { hex: ['#7a1628', '#d92b48', '#ff6b81'], role: 'alert' },
    magnet_violet: { hex: ['#4b1f6e', '#954ce0', '#ddb8ff'], role: 'fx' },
  },
};

export interface SlapStageExtras {
  readonly aimX: number;
  readonly aimY: number;
  readonly animTime: number;
  readonly awaitingStart: boolean;
  readonly paused: boolean;
  readonly activeDevice: 'kbm' | 'gamepad';
}

export interface SlapStageController {
  readonly stage: PixelStage;
  readonly canvas: HTMLCanvasElement;
  ingestCues(state: SlapbladeState): void;
  render(state: SlapbladeState, extras: SlapStageExtras): void;
  screenToArena(clientX: number, clientY: number): { x: number; y: number };
  resetVfx(): void;
  destroy(): void;
}

function tierHexNum(tier: number, hostile: boolean): number {
  if (hostile) return 0xff3b5c;
  if (tier >= 5) return 0xffffff;
  if (tier === 4) return 0xfff199;
  if (tier === 3) return 0xff7038;
  if (tier === 2) return 0xf7a42b;
  return 0x42d4f0;
}

function parseHexColor(color: string): number {
  const clean = color.replace('#', '');
  const n = Number.parseInt(clean, 16);
  return Number.isFinite(n) ? n : 0xffffff;
}

function drawDashedCircle(
  g: Graphics,
  cx: number,
  cy: number,
  r: number,
  segments: number,
  color: number,
  alpha: number,
  width: number,
): void {
  const step = (Math.PI * 2) / segments;
  for (let i = 0; i < segments; i += 2) {
    const a0 = i * step;
    const a1 = (i + 1) * step;
    g.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
    g.lineTo(cx + Math.cos(a1) * r, cy + Math.sin(a1) * r);
  }
  g.stroke({ color, alpha, width });
}

function drawDashedLine(
  g: Graphics,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  dashLen: number,
  color: number,
  alpha: number,
  width: number,
): void {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;
  const nx = dx / len;
  const ny = dy / len;
  for (let d = 0; d < len; d += dashLen * 2) {
    const end = Math.min(len, d + dashLen);
    g.moveTo(ax + nx * d, ay + ny * d);
    g.lineTo(ax + nx * end, ay + ny * end);
  }
  g.stroke({ color, alpha, width });
}

function drawJaggedWire(
  g: Graphics,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  animTime: number,
  color: number,
): void {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len < 3) return;
  const nx = -dy / len;
  const ny = dx / len;
  const segs = Math.max(5, Math.min(16, Math.floor(len / 12)));
  g.moveTo(ax, ay);
  for (let i = 1; i < segs; i += 1) {
    const t = i / segs;
    const off = Math.sin(animTime * 42 + i * 3.7) * 4.5 * Math.sin(t * Math.PI);
    g.lineTo(ax + dx * t + nx * off, ay + dy * t + ny * off);
  }
  g.lineTo(bx, by);
  g.stroke({ color, alpha: 0.78, width: 2.6 });
  g.moveTo(ax, ay);
  for (let i = 1; i < segs; i += 1) {
    const t = i / segs;
    const off = Math.sin(animTime * 42 + i * 3.7) * 4.5 * Math.sin(t * Math.PI);
    g.lineTo(ax + dx * t + nx * off, ay + dy * t + ny * off);
  }
  g.lineTo(bx, by);
  g.stroke({ color: 0xffffff, alpha: 0.95, width: 1.0 });
}

export async function createSlapStage(host: HTMLElement): Promise<SlapStageController> {
  const stage = await createPixelStage({
    host,
    mode: 'embedded',
    viewport: {
      artWidth: ART_W,
      artHeight: ART_H,
      worldOriginX: 0,
      worldOriginY: 0,
      worldWidth: ART_W,
      worldHeight: ART_H,
      simWidth: ARENA_W,
      simHeight: ARENA_H,
    },
    backgroundColor: 0x090d16,
    testId: 'slapblade-stage',
  });

  // Load all 10 audited pxl PNG sprites and track them for crisp nearest-neighbor scaling
  const [
    heroTex,
    bladeT1Tex,
    bladeOverdriveTex,
    bladeHostileTex,
    bumperTex,
    chaserTex,
    shielderTex,
    magnetThiefTex,
    bomberTex,
    bladeTyrantTex,
  ] = await Promise.all([
    Assets.load<Texture>(heroUrl),
    Assets.load<Texture>(bladeT1Url),
    Assets.load<Texture>(bladeOverdriveUrl),
    Assets.load<Texture>(bladeHostileUrl),
    Assets.load<Texture>(bumperUrl),
    Assets.load<Texture>(chaserUrl),
    Assets.load<Texture>(shielderUrl),
    Assets.load<Texture>(magnetThiefUrl),
    Assets.load<Texture>(bomberUrl),
    Assets.load<Texture>(bladeTyrantUrl),
  ]);

  const allTextures = [
    heroTex,
    bladeT1Tex,
    bladeOverdriveTex,
    bladeHostileTex,
    bumperTex,
    chaserTex,
    shielderTex,
    magnetThiefTex,
    bomberTex,
    bladeTyrantTex,
  ];
  for (const tex of allTextures) {
    stage.trackPixelSource(tex.source, 'nearest');
  }

  const enemyTextures: Record<EnemyKind, Texture> = {
    chaser: chaserTex,
    shielder: shielderTex,
    magnet_thief: magnetThiefTex,
    bomber: bomberTex,
    blade_tyrant: bladeTyrantTex,
  };

  // 1. Static industrial forge floor (painted once in art-pixel coordinates 450×290)
  const floorLayer = stage.getLayer('floor');
  const floorGfx = new Graphics();
  floorGfx.rect(0, 0, ART_W, ART_H).fill(0x0b101a);
  floorGfx.rect(7, 7, ART_W - 14, ART_H - 14).fill(0x111827);
  // Forged floor plate grid (clean structural lines, zero filler noise)
  for (let gx = 30; gx < ART_W - 7; gx += 30) {
    floorGfx.moveTo(gx, 7).lineTo(gx, ART_H - 7);
  }
  for (let gy = 30; gy < ART_H - 7; gy += 30) {
    floorGfx.moveTo(7, gy).lineTo(ART_W - 7, gy);
  }
  floorGfx.stroke({ color: 0x1e2c44, alpha: 0.55, width: 1 });
  // Center forge ring insignia
  floorGfx.circle(ART_W * 0.5, ART_H * 0.5, 58).stroke({ color: 0x22324d, alpha: 0.6, width: 1 });
  floorGfx.circle(ART_W * 0.5, ART_H * 0.5, 22).stroke({ color: 0x22324d, alpha: 0.45, width: 1 });
  // Ricochet metallic rim
  floorGfx.rect(7, 7, ART_W - 14, ART_H - 14).stroke({ color: 0x3b5882, alpha: 1, width: 2 });
  floorLayer.addChild(floorGfx);

  // 2. Contact shadows + Ground overlays (fire patches, strike rings, telegraphs)
  const shadows = createContactShadowLayer(stage, { color: 0x04060b, baseAlpha: 0.48, lightDirectionDeg: 315 });
  const groundLayer = stage.getLayer('groundMark');
  const groundGfx = new Graphics();
  groundLayer.addChild(groundGfx);

  // 3. Pixel-space Units Layer (bumpers, enemies, hero, echo blades, chakram blade, HP bars)
  const unitsLayer = stage.getLayer('units');
  const worldFxGfx = new Graphics();
  worldFxGfx.zIndex = 2;
  unitsLayer.addChild(worldFxGfx);

  const bumperSprites = new Map<number, Sprite>();
  const enemySprites = new Map<number, Sprite>();
  const echoSprites = new Map<number, Sprite>();

  const heroSprite = new Sprite(heroTex);
  heroSprite.anchor.set(0.5);
  heroSprite.zIndex = 20;
  unitsLayer.addChild(heroSprite);

  const bladeSprite = new Sprite(bladeT1Tex);
  bladeSprite.anchor.set(0.5);
  bladeSprite.zIndex = 30;
  unitsLayer.addChild(bladeSprite);

  const overlayGfx = new Graphics();
  overlayGfx.zIndex = 45;
  unitsLayer.addChild(overlayGfx);

  // 4. Dynamic 2D Lighting Pass + Live Dual-Plane Pixelfx Host
  const lightPass = createLightPass(stage, {
    ambient: 0x7c8ca8,
    blend: 'multiply',
    lights: [],
  });

  const pixelfx: PixelfxStageHost = createPixelfxStageHost(stage, {
    colorLayer: 'fx',
    lightLayer: 'lighting',
    visualBible: SLAPBLADE_VISUAL_BIBLE,
    defaultRamp: { tokenOrRole: 'overdrive_amber' },
    maxActive: 18,
    defaultScale: 1,
  });

  // 5. Crisp Screen-Space UI Layer (topmost native layer above lighting/fx)
  const uiLayer = stage.getLayer('weather');
  const uiOverlayGfx = new Graphics();
  uiLayer.addChild(uiOverlayGfx);

  const popContainer = new Container();
  uiLayer.addChild(popContainer);
  const popPool: Text[] = [];

  const promptText = new Text({
    text: '',
    style: {
      fill: 0xfff199,
      fontSize: 13,
      fontWeight: 'bold',
      fontFamily: '"Segoe UI", "Microsoft YaHei", monospace',
      stroke: { color: 0x060912, width: 3 },
    },
  });
  promptText.anchor.set(0.5);
  uiLayer.addChild(promptText);

  const bannerText = new Text({
    text: '',
    style: {
      fill: 0xfff199,
      fontSize: 14,
      fontWeight: 'bold',
      fontFamily: '"Segoe UI", "Microsoft YaHei", sans-serif',
      align: 'center',
      stroke: { color: 0x060912, width: 4 },
    },
  });
  bannerText.anchor.set(0.5);
  uiLayer.addChild(bannerText);

  const bossBannerText = new Text({
    text: '',
    style: {
      fill: 0xff8c9c,
      fontSize: 12,
      fontWeight: 'bold',
      fontFamily: '"Segoe UI", "Microsoft YaHei", sans-serif',
      stroke: { color: 0x060912, width: 3 },
    },
  });
  bossBannerText.anchor.set(0.5);
  uiLayer.addChild(bossBannerText);

  let shake = 0;
  let fxSeed = 17;

  const nextFxSeed = (): number => {
    fxSeed = (fxSeed * 1664525 + 1013904223) >>> 0;
    return fxSeed;
  };

  const ingestCues = (s: SlapbladeState): void => {
    const bx = s.blade.x * S;
    const by = s.blade.y * S;
    for (const cue of s.sfxQueue) {
      if (cue.kind === 'slap') {
        const isHigh = Boolean(cue.parry || cue.sweet || cue.tier >= 4);
        pixelfx.play(cue.parry ? parry : cue.sweet ? critHit : hitSpark, {
          x: bx,
          y: by,
          scale: cue.tier >= 5 ? 0.85 : isHigh ? 0.65 : 0.5,
          seed: nextFxSeed(),
          ramp: { tokenOrRole: cue.parry ? 'alert_crimson' : 'overdrive_amber' },
        });
        shake = Math.max(shake, cue.tier >= 5 ? 9 : cue.parry ? 7 : cue.sweet ? 6 : 2.5 + cue.tier * 0.9);
      } else if (cue.kind === 'bounce') {
        pixelfx.play(ricochet, {
          x: bx,
          y: by,
          scale: 0.42,
          seed: nextFxSeed(),
          ramp: { tokenOrRole: 'hero_cyan' },
        });
        shake = Math.max(shake, 1.8);
      } else if (cue.kind === 'shield_deflect' || cue.kind === 'boss_catch') {
        pixelfx.play(shieldBlock, {
          x: bx,
          y: by,
          scale: 0.55,
          seed: nextFxSeed(),
          ramp: { tokenOrRole: 'alert_crimson' },
        });
        shake = Math.max(shake, 4.5);
      } else if (cue.kind === 'bomber') {
        pixelfx.play(barrelExplosion, {
          x: bx,
          y: by,
          scale: 0.55,
          seed: nextFxSeed(),
          ramp: { tokenOrRole: 'overdrive_amber' },
        });
        shake = Math.max(shake, 6);
      } else if (cue.kind === 'pillar_smash' || cue.kind === 'boss_phase') {
        const boss = s.enemies.find((e) => e.kind === 'blade_tyrant');
        pixelfx.play(groundSlam, {
          x: (boss?.x ?? ARENA_W * 0.5) * S,
          y: (boss?.y ?? ARENA_H * 0.5) * S,
          scale: 0.55,
          seed: nextFxSeed(),
          ramp: { tokenOrRole: 'alert_crimson' },
        });
        shake = Math.max(shake, 7.5);
      } else if (cue.kind === 'kick_hit') {
        pixelfx.play(hitSpark, {
          x: (s.player.x + Math.cos(s.player.aimAngle) * 32) * S,
          y: (s.player.y + Math.sin(s.player.aimAngle) * 32) * S,
          scale: 0.48,
          seed: nextFxSeed(),
          ramp: { tokenOrRole: 'hero_cyan' },
        });
        shake = Math.max(shake, 3.2);
      } else if (cue.kind === 'player_hit') {
        pixelfx.play(critHit, {
          x: s.player.x * S,
          y: s.player.y * S,
          scale: 0.55,
          seed: nextFxSeed(),
          ramp: { tokenOrRole: 'alert_crimson' },
        });
        shake = Math.max(shake, 6.5);
      }
    }
  };

  const render = (s: SlapbladeState, extras: SlapStageExtras): void => {
    const layout = stage.getLayout();
    const scale = layout.scale;

    // Camera shake decay
    if (shake > 0.15) {
      stage.setCameraOffset(
        Math.round(Math.sin(extras.animTime * 92) * shake * scale),
        Math.round(Math.cos(extras.animTime * 116) * shake * scale),
      );
      shake = Math.max(0, shake - 0.55);
    } else {
      shake = 0;
      stage.setCameraOffset(0, 0);
    }

    const p = s.player;
    const b = s.blade;
    const isHostile = b.mode === 'hostile';
    const px = p.x * S;
    const py = p.y * S;
    const bx = b.x * S;
    const by = b.y * S;

    // 1. Contact shadows
    const shadowEntries: ContactShadowEntry[] = [
      { id: 'hero', x: px, y: py + 5, radiusX: 8, radiusY: 4 },
      { id: 'blade', x: bx, y: by + 6, radiusX: Math.max(6, b.radius * S * 0.75), radiusY: 4, altitude: 4 },
    ];
    for (const bm of s.bumpers) {
      shadowEntries.push({ id: `bm-${bm.id}`, x: bm.x * S, y: bm.y * S + 7, radiusX: bm.radius * S, radiusY: 6 });
    }
    for (const e of s.enemies) {
      shadowEntries.push({ id: `e-${e.id}`, x: e.x * S, y: e.y * S + 6, radiusX: e.radius * S * 0.9, radiusY: 5 });
    }
    shadows.draw(shadowEntries);

    // 2. Ground layer: Fire patches + Strike Ring (outer + inner Sweet-Spot!) + Directional pointer
    groundGfx.clear();
    for (const fp of s.firePatches) {
      const a = Math.min(1, fp.ttl / 0.8);
      groundGfx.circle(fp.x * S, fp.y * S, fp.radius * S).fill({ color: 0xc9541e, alpha: a * 0.42 });
      groundGfx.circle(fp.x * S, fp.y * S, fp.radius * S * 0.58).fill({ color: 0xf7a42b, alpha: a * 0.52 });
    }

    const slapR = getSlapRadius(s, isHostile) * S;
    const sweetR = getSweetSpotRadius(s, isHostile) * S;
    const dBlade = Math.hypot(b.x - p.x, b.y - p.y);
    const inOuterRing =
      (b.mode === 'flying' || b.mode === 'hostile' || b.mode === 'stolen') &&
      b.launchGrace <= 0 &&
      dBlade <= getSlapRadius(s, isHostile) + b.radius;
    const inSweetSpot = inOuterRing && dBlade <= getSweetSpotRadius(s, isHostile) + b.radius * 0.45;
    const approaching =
      !inOuterRing &&
      (b.mode === 'flying' || b.mode === 'hostile') &&
      b.launchGrace <= 0 &&
      dBlade <= getSlapRadius(s, isHostile) + b.radius + 78;

    if (inOuterRing) {
      const pulse = 0.5 + 0.5 * Math.sin(extras.animTime * 28);
      groundGfx
        .circle(px, py, slapR)
        .fill({ color: isHostile ? 0xd92b48 : 0xf7a42b, alpha: 0.16 + pulse * 0.1 })
        .stroke({ color: isHostile ? 0xff6b81 : 0xfff199, alpha: 0.95, width: 2 });
      // Inner Sweet-Spot Ring flares bright white-gold!
      groundGfx
        .circle(px, py, sweetR)
        .fill({ color: inSweetSpot ? 0xffffff : 0xfff199, alpha: inSweetSpot ? 0.28 : 0.08 })
        .stroke({ color: inSweetSpot ? 0xffffff : 0xf7a42b, alpha: inSweetSpot ? 1 : 0.72, width: inSweetSpot ? 2 : 1 });

      // Predicted launch trajectory toward aim
      const ang = Math.atan2(extras.aimY - b.y, extras.aimX - b.x);
      drawDashedLine(groundGfx, bx, by, bx + Math.cos(ang) * 95, by + Math.sin(ang) * 95, 5, isHostile ? 0xfff199 : 0xb8fbff, 0.9, 1.5);
    } else if (b.mode !== 'held') {
      drawDashedCircle(groundGfx, px, py, slapR, 28, isHostile ? 0xff6b81 : approaching ? 0xfff199 : 0x42d4f0, approaching ? 0.72 : 0.34, 1);
      // Subtle always-readable inner Sweet-Spot ring!
      drawDashedCircle(groundGfx, px, py, sweetR, 18, 0xf7a42b, approaching ? 0.55 : 0.22, 1);
      if (approaching) {
        const rem = Math.max(0, dBlade - (getSlapRadius(s, isHostile) + b.radius)) * S;
        groundGfx.circle(px, py, slapR + rem * 0.55).stroke({ color: isHostile ? 0xff6b81 : 0xfff199, alpha: 0.5, width: 1 });
      }
      if (dBlade > 24) {
        const bAng = Math.atan2(b.y - p.y, b.x - p.x);
        const cx = px + Math.cos(bAng) * (slapR + 2);
        const cy = py + Math.sin(bAng) * (slapR + 2);
        const ptrCol = isHostile || b.mode === 'boss_held' ? 0xff3b5c : b.mode === 'stolen' ? 0xddb8ff : tierHexNum(b.tier, false);
        groundGfx
          .poly([
            cx + Math.cos(bAng) * 5,
            cy + Math.sin(bAng) * 5,
            cx + Math.cos(bAng + 2.4) * 4,
            cy + Math.sin(bAng + 2.4) * 4,
            cx + Math.cos(bAng - 2.4) * 4,
            cy + Math.sin(bAng - 2.4) * 4,
          ])
          .fill(ptrCol);
      }
    } else {
      drawDashedLine(groundGfx, px, py, px + Math.cos(p.aimAngle) * 76, py + Math.sin(p.aimAngle) * 76, 4, 0x42d4f0, 0.45, 1);
    }

    // 3. World FX layer: Tether Arc, Recall beam, Blade motion ribbon, Shockwave rings, Telegraphs
    worldFxGfx.clear();
    if (b.mode === 'recalling') {
      drawJaggedWire(worldFxGfx, px, py, bx, by, extras.animTime, hasMod(s, 'gravity_pin') ? 0xddb8ff : 0x42d4f0);
    } else if (hasMod(s, 'tether_arc') && b.mode === 'flying') {
      drawJaggedWire(worldFxGfx, px, py, bx, by, extras.animTime, tierHexNum(b.tier, false));
    }

    if (b.trail.length >= 2) {
      for (let i = 1; i < b.trail.length; i += 1) {
        const prev = b.trail[i - 1]!;
        const cur = b.trail[i]!;
        const frac = i / b.trail.length;
        worldFxGfx
          .moveTo(prev.x * S, prev.y * S)
          .lineTo(cur.x * S, cur.y * S)
          .stroke({
            color: tierHexNum(cur.tier, cur.hostile),
            alpha: frac * 0.58,
            width: Math.max(1.5, b.radius * S * 1.1 * frac),
            cap: 'round',
          });
      }
    }

    for (const r of s.rings) {
      const a = Math.max(0, r.ttl / r.maxTtl);
      worldFxGfx.circle(r.x * S, r.y * S, Math.max(2, r.radius * S)).stroke({
        color: parseHexColor(r.color),
        alpha: a,
        width: 2.2,
      });
    }

    // Boss Catch / Shielder Windup / Boss P2 Pillar Smash telegraphs!
    bossBannerText.visible = false;
    const boss = s.enemies.find((e) => e.kind === 'blade_tyrant');
    if (b.mode === 'boss_held' && boss) {
      const ratio = 1 - b.bossHoldTimer / Math.max(0.1, b.bossHoldDuration);
      drawDashedLine(worldFxGfx, boss.x * S, boss.y * S, px, py, 5, 0xff3b5c, 0.92, 1.5 + ratio * 2.5);
      bossBannerText.visible = true;
      bossBannerText.text =
        b.rallyCount > 0
          ? `🔥 乒乓第 ${b.rallyCount + 1} 拍回抽 ${b.bossHoldTimer.toFixed(2)}s`
          : `✊ 暴君掷刃倒计时 ${b.bossHoldTimer.toFixed(2)}s`;
      bossBannerText.position.set(boss.x * S * scale, (boss.y * S - 28) * scale);
    } else if (isHostile) {
      const vx = b.hostileWindupTimer > 0 ? b.hostileLaunchVx : b.vx;
      const vy = b.hostileWindupTimer > 0 ? b.hostileLaunchVy : b.vy;
      const spd = Math.max(1, Math.hypot(vx, vy));
      drawDashedLine(worldFxGfx, bx, by, bx + (vx / spd) * 130, by + (vy / spd) * 130, 4, 0xff3b5c, 0.85, 1.6);
    }
    if (boss && boss.pillarSmashTargetId !== null) {
      const target = s.bumpers.find((bm) => bm.id === boss.pillarSmashTargetId);
      if (target) {
        const pulse = 0.5 + 0.5 * Math.sin(extras.animTime * 24);
        drawDashedLine(worldFxGfx, boss.x * S, boss.y * S, target.x * S, target.y * S, 4, 0xf7a42b, 0.85, 1.8);
        worldFxGfx
          .circle(target.x * S, target.y * S, 51)
          .fill({ color: 0xff3b5c, alpha: 0.1 + pulse * 0.12 })
          .stroke({ color: 0xf7a42b, alpha: 0.9, width: 1.5 });
      }
    }

    // 4. Sync Bumper Sprites
    const activeBumpers = new Set<number>();
    for (const bm of s.bumpers) {
      activeBumpers.add(bm.id);
      let sp = bumperSprites.get(bm.id);
      if (!sp) {
        sp = new Sprite(bumperTex);
        sp.anchor.set(0.5);
        sp.zIndex = 8;
        unitsLayer.addChild(sp);
        bumperSprites.set(bm.id, sp);
      }
      sp.position.set(bm.x * S, bm.y * S);
      const sc = (bm.radius * 2 * S) / 16;
      sp.scale.set(sc);
      sp.tint = bm.hitFlash > 0 ? 0xfff199 : bm.temporary ? 0xddb8ff : 0xffffff;
    }
    for (const [id, sp] of bumperSprites) {
      if (!activeBumpers.has(id)) {
        sp.destroy();
        bumperSprites.delete(id);
      }
    }

    // 5. Sync Enemy Sprites & HP Bars
    overlayGfx.clear();
    const activeEnemies = new Set<number>();
    for (const e of s.enemies) {
      activeEnemies.add(e.id);
      let sp = enemySprites.get(e.id);
      if (!sp) {
        sp = new Sprite(enemyTextures[e.kind]);
        sp.anchor.set(0.5);
        sp.zIndex = e.kind === 'blade_tyrant' ? 18 : 14;
        unitsLayer.addChild(sp);
        enemySprites.set(e.id, sp);
      }
      sp.position.set(e.x * S, e.y * S);
      sp.rotation = e.kind === 'bomber' ? 0 : e.facing + Math.PI * 0.5;
      const pulse = e.kind === 'bomber' ? 1 + Math.sin(extras.animTime * 10 + e.id) * 0.08 : 1;
      const baseSpan = e.kind === 'blade_tyrant' ? 22 : 14;
      sp.scale.set(((e.radius * 2 * S) / baseSpan) * pulse);
      sp.tint = e.hitFlash > 0 ? 0xffffff : e.stunTimer > 0 ? 0x99d6ff : 0xffffff;
      if (e.hitFlash > 0) {
        overlayGfx.circle(e.x * S, e.y * S, e.radius * S).fill({ color: 0xffffff, alpha: 0.45 });
      }

      // Crisp pixel HP bar
      if (e.hp < e.maxHp || e.kind === 'blade_tyrant') {
        const bw = Math.max(16, e.radius * 2 * S);
        const bh = e.kind === 'blade_tyrant' ? 4 : 2.5;
        const hx = e.x * S - bw * 0.5;
        const hy = e.y * S - e.radius * S - 7;
        overlayGfx.rect(hx - 1, hy - 1, bw + 2, bh + 2).fill({ color: 0x060912, alpha: 0.85 });
        const barCol =
          e.kind === 'blade_tyrant' ? (e.bossPhase === 3 ? 0xfff199 : e.bossPhase === 2 ? 0xff7038 : 0xf7a42b) : 0xd92b48;
        overlayGfx.rect(hx, hy, bw * Math.max(0, e.hp / e.maxHp), bh).fill(barCol);
      }
    }
    for (const [id, sp] of enemySprites) {
      if (!activeEnemies.has(id)) {
        sp.destroy();
        enemySprites.delete(id);
      }
    }

    // 6. Sync Hero Sprite + Slap / Kick Arcs
    heroSprite.position.set(px, py);
    heroSprite.rotation = p.aimAngle + Math.PI * 0.5;
    heroSprite.scale.set(1.25);
    heroSprite.alpha = p.invulnTimer > 0 && Math.floor(extras.animTime * 18) % 2 === 0 ? 0.45 : 1;
    heroSprite.tint = b.mode === 'held' ? 0xffffff : 0xb8d4f0;

    if (p.slapSwingFlash > 0) {
      const a0 = p.aimAngle - 1.1;
      const a1 = p.aimAngle + 1.1;
      overlayGfx.arc(px, py, 17, a0, a1).stroke({ color: s.sweetFlash > 0.2 ? 0xffffff : 0xfff199, width: 2.5 });
    }
    if (p.kickFlash > 0) {
      const a0 = p.aimAngle - 0.65;
      const a1 = p.aimAngle + 0.65;
      overlayGfx.arc(px + Math.cos(p.aimAngle) * 8, py + Math.sin(p.aimAngle) * 8, 15, a0, a1).stroke({
        color: 0xb8fbff,
        width: 2.4,
      });
    }

    // 7. Sync Echo Blades + THE ONE Chakram Blade
    const activeEchoes = new Set<number>();
    for (const eb of s.echoBlades) {
      activeEchoes.add(eb.id);
      let sp = echoSprites.get(eb.id);
      if (!sp) {
        sp = new Sprite(bladeT1Tex);
        sp.anchor.set(0.5);
        sp.zIndex = 24;
        unitsLayer.addChild(sp);
        echoSprites.set(eb.id, sp);
      }
      sp.position.set(eb.x * S, eb.y * S);
      sp.rotation = eb.spin;
      sp.scale.set(0.62);
      sp.alpha = Math.min(1, eb.ttl / 0.5) * 0.85;
    }
    for (const [id, sp] of echoSprites) {
      if (!activeEchoes.has(id)) {
        sp.destroy();
        echoSprites.delete(id);
      }
    }

    bladeSprite.texture = isHostile ? bladeHostileTex : b.tier >= 2 ? bladeOverdriveTex : bladeT1Tex;
    bladeSprite.position.set(bx, by);
    bladeSprite.rotation = b.spin;
    bladeSprite.scale.set((b.radius * 2 * S) / 18);
    bladeSprite.tint = b.tier >= 5 ? 0xffffff : b.tier === 4 ? 0xfff8cc : 0xffffff;

    // 8. Dynamic 2D Forge Lights
    const lights: PointLight[] = [
      { x: px, y: py, radius: 95, color: 0x42d4f0, intensity: 0.72, squash: 0.85 },
      {
        x: bx,
        y: by,
        radius: isHostile ? 110 : 75 + b.tier * 18,
        color: tierHexNum(b.tier, isHostile),
        intensity: isHostile ? 0.95 : 0.7 + b.tier * 0.08,
        flicker: 0.06,
        squash: 0.9,
      },
    ];
    if (boss) {
      lights.push({
        x: boss.x * S,
        y: boss.y * S,
        radius: 120,
        color: boss.bossPhase === 3 ? 0xfff199 : 0xd92b48,
        intensity: 0.82,
        flicker: 0.08,
        squash: 0.85,
      });
    }
    for (const fp of s.firePatches.slice(0, 4)) {
      lights.push({ x: fp.x * S, y: fp.y * S, radius: 52, color: 0xf7a42b, intensity: 0.55, squash: 0.85 });
    }
    lightPass.setLights(lights);

    // 9. Screen-Space UI: Overdrive/Sweet Flash + Strike Ring Prompt + Floating Pops + Start/Pause Banners
    uiOverlayGfx.clear();
    if (s.sweetFlash > 0.05) {
      uiOverlayGfx.rect(0, 0, layout.displayWidth, layout.displayHeight).fill({
        color: 0xffffff,
        alpha: s.sweetFlash * 0.14,
      });
    } else if (s.overdriveFlash > 0.05) {
      uiOverlayGfx.rect(0, 0, layout.displayWidth, layout.displayHeight).stroke({
        color: 0xf7a42b,
        alpha: s.overdriveFlash * 0.45,
        width: 10,
      });
    }

    if (inOuterRing) {
      promptText.visible = true;
      promptText.text = isHostile
        ? inSweetSpot
          ? '⚡ 甜点绝杀反抽!!'
          : '⚡ 立即反抽 · 直冲4阶!'
        : inSweetSpot
          ? '★ 完美甜点 +2阶!!'
          : extras.activeDevice === 'gamepad'
            ? '⚡ [RT/A] 抽刃升阶!'
            : '⚡ [左键/空格] 抽刃升阶!';
      promptText.style.fill = inSweetSpot ? 0xffffff : 0xfff199;
      promptText.position.set(px * scale, Math.max(18, (py - slapR - 10) * scale));
    } else {
      promptText.visible = false;
    }

    // Floating Pops
    while (popPool.length < s.pops.length) {
      const t = new Text({
        text: '',
        style: {
          fill: 0xffffff,
          fontSize: 13,
          fontWeight: 'bold',
          fontFamily: '"Segoe UI", "Microsoft YaHei", sans-serif',
          stroke: { color: 0x060912, width: 3 },
        },
      });
      t.anchor.set(0.5);
      popContainer.addChild(t);
      popPool.push(t);
    }
    for (let i = 0; i < popPool.length; i += 1) {
      const node = popPool[i]!;
      const pop = s.pops[i];
      if (!pop) {
        node.visible = false;
        continue;
      }
      node.visible = true;
      node.text = pop.text;
      node.style.fill = parseHexColor(pop.color);
      node.style.fontSize = pop.big ? 15 : 12;
      node.alpha = Math.min(1, (pop.ttl / pop.maxTtl) * 1.4);
      node.position.set(pop.x * S * scale, pop.y * S * scale);
    }

    // Start / Pause banner
    if (extras.awaitingStart && s.phase === 'wave') {
      const bw = Math.min(layout.displayWidth - 32, 540);
      const bh = 42;
      const rx = (layout.displayWidth - bw) * 0.5;
      const ry = layout.displayHeight - 66;
      uiOverlayGfx
        .roundRect(rx, ry, bw, bh, 8)
        .fill({ color: 0x0b1220, alpha: 0.9 })
        .stroke({ color: 0x42d4f0, width: 2 });
      bannerText.visible = true;
      bannerText.text =
        extras.activeDevice === 'gamepad'
          ? '⚡ 按 [RT/A] 掷刃开战 · [左摇杆] 移动 · [右摇杆] 瞄准 · [LT/B] 强拉'
          : '⚡ 按 [左键/空格] 掷刃开战（内环完美甜点 +2阶 · 空手按出飞踢）· [右键/E] 强拉';
      bannerText.position.set(layout.displayWidth * 0.5, ry + bh * 0.5);
    } else if (extras.paused && s.phase === 'wave') {
      uiOverlayGfx.rect(0, 0, layout.displayWidth, layout.displayHeight).fill({ color: 0x060a14, alpha: 0.65 });
      bannerText.visible = true;
      bannerText.text = '⏸ 战局已暂停\n按 [P / Esc / Start] 或点击画面继续';
      bannerText.position.set(layout.displayWidth * 0.5, layout.displayHeight * 0.5);
    } else {
      bannerText.visible = false;
    }
  };

  const screenToArena = (clientX: number, clientY: number): { x: number; y: number } => {
    const rect = stage.canvas.getBoundingClientRect();
    const layout = stage.getLayout();
    const localX = clientX - rect.left - layout.offsetX;
    const localY = clientY - rect.top - layout.offsetY;
    const normX = layout.displayWidth > 0 ? localX / layout.displayWidth : 0.5;
    const normY = layout.displayHeight > 0 ? localY / layout.displayHeight : 0.5;
    return {
      x: Math.max(0, Math.min(ARENA_W, normX * ARENA_W)),
      y: Math.max(0, Math.min(ARENA_H, normY * ARENA_H)),
    };
  };

  return {
    stage,
    canvas: stage.canvas,
    ingestCues,
    render,
    screenToArena,
    resetVfx() {
      shake = 0;
      pixelfx.clear();
    },
    destroy() {
      pixelfx.destroy();
      lightPass.destroy();
      shadows.destroy();
      stage.destroy();
    },
  };
}

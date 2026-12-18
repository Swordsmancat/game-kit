import { getMagnetRadius, getRingRadius } from '../core/magStormState';
import { ARENA_H, ARENA_W, isBossNodeKind, type GeoNodeKind, type MagStormState } from '../core/types';
import { MAGSTORM_ATLAS_URL, MAGSTORM_SPRITES, type MagStormSpriteId } from '../sprites/magstormAtlas';
import { DEEP_MINE_THEME, type MagStormTheme } from './themes';

const PIXEL_SCALE = 2;

interface BgRockInstance {
  readonly sprite: 'bg_rock_lg' | 'bg_rock_md' | 'bg_rock_sm';
  readonly x: number;
  readonly y: number;
  readonly depth: number;
}

interface StarDot {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly color: string;
}

interface SparkBurst {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  ttl: number;
  maxTtl: number;
}

const BG_ROCKS: readonly BgRockInstance[] = [
  { sprite: 'bg_rock_lg', x: 108, y: 112, depth: 0.018 },
  { sprite: 'bg_rock_md', x: 356, y: 78, depth: 0.014 },
  { sprite: 'bg_rock_lg', x: 688, y: 92, depth: 0.022 },
  { sprite: 'bg_rock_sm', x: 196, y: 422, depth: 0.012 },
  { sprite: 'bg_rock_md', x: 726, y: 418, depth: 0.016 },
  { sprite: 'bg_rock_sm', x: 468, y: 274, depth: 0.010 },
];

function buildStarfield(): StarDot[] {
  const stars: StarDot[] = [];
  let s = 48271;
  const next = (): number => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < 95; i += 1) {
    const x = Math.floor(next() * (ARENA_W / 2)) * 2;
    const y = Math.floor(next() * (ARENA_H / 2)) * 2;
    const roll = next();
    const size = roll > 0.86 ? 2 : 1;
    const color =
      roll > 0.92
        ? 'rgba(245, 184, 46, 0.28)'
        : roll > 0.65
          ? 'rgba(186, 206, 232, 0.28)'
          : 'rgba(120, 140, 168, 0.18)';
    stars.push({ x, y, size, color });
  }
  return stars;
}

export class MagStormArenaRenderer {
  private readonly atlasImg = new Image();
  private atlasReady = false;
  private readonly backdropCanvas: HTMLCanvasElement;
  private readonly stars: StarDot[] = buildStarfield();
  private readonly theme: MagStormTheme = DEEP_MINE_THEME;
  private readonly sparks: SparkBurst[] = [];
  private lightPulseAlpha = 0;
  private lightPulseColor = '#7cecf8';

  constructor(onAtlasLoad?: () => void) {
    this.backdropCanvas = document.createElement('canvas');
    this.backdropCanvas.width = ARENA_W;
    this.backdropCanvas.height = ARENA_H;
    this.bakeStaticBackdrop();

    this.atlasImg.onload = () => {
      this.atlasReady = true;
      onAtlasLoad?.();
    };
    this.atlasImg.src = MAGSTORM_ATLAS_URL;
  }

  public isAtlasReady(): boolean {
    return this.atlasReady;
  }

  public triggerLightPulse(intensity: number, paletteToken?: string): void {
    this.lightPulseAlpha = Math.max(this.lightPulseAlpha, Math.min(0.24, intensity * 0.28));
    if (paletteToken === 'alert_reactor') this.lightPulseColor = this.theme.bossMain;
    else if (paletteToken === 'accent_gold_ore') this.lightPulseColor = this.theme.goldMain;
    else this.lightPulseColor = this.theme.cyanHi;
  }

  public spawnBurst(x: number, y: number, kind: GeoNodeKind, chain: boolean): void {
    const isBoss = isBossNodeKind(kind);
    const isGoldLike = kind === 'gold' || kind === 'fusion';
    const count = isBoss ? 28 : isGoldLike ? 14 : chain ? 10 : 8;
    const primary = isBoss ? this.theme.bossHi : isGoldLike ? this.theme.goldHi : kind === 'brood' ? this.theme.droneHi : this.theme.cyanHi;
    const secondary = isBoss ? this.theme.goldMain : isGoldLike ? this.theme.goldMain : '#9aa8bd';
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.21;
      const speed = (isBoss ? 110 : 65) + ((i * 37) % 85);
      const maxTtl = (isBoss ? 0.55 : 0.34) + ((i * 19) % 14) * 0.01;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: isBoss ? 4 : i % 2 === 0 ? 3 : 2,
        color: i % 3 === 0 ? secondary : primary,
        ttl: maxTtl,
        maxTtl,
      });
    }
    if (this.sparks.length > 160) {
      this.sparks.splice(0, this.sparks.length - 160);
    }
  }

  public stepVfx(dtSec: number): void {
    if (this.lightPulseAlpha > 0) {
      this.lightPulseAlpha = Math.max(0, this.lightPulseAlpha - dtSec * 0.9);
    }
    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const sp = this.sparks[i]!;
      sp.x += sp.vx * dtSec;
      sp.y += sp.vy * dtSec;
      sp.vx *= Math.pow(0.08, dtSec);
      sp.vy *= Math.pow(0.08, dtSec);
      sp.ttl -= dtSec;
      if (sp.ttl <= 0) this.sparks.splice(i, 1);
    }
  }

  private bakeStaticBackdrop(): void {
    const bctx = this.backdropCanvas.getContext('2d');
    if (!bctx) return;
    bctx.imageSmoothingEnabled = false;

    // Deep desaturated charcoal-slate void with subtle depth falloff
    const bgGrad = bctx.createRadialGradient(ARENA_W * 0.45, ARENA_H * 0.46, 40, ARENA_W * 0.5, ARENA_H * 0.5, ARENA_W * 0.68);
    bgGrad.addColorStop(0, '#181b20');
    bgGrad.addColorStop(0.6, '#121417');
    bgGrad.addColorStop(1, '#0c0e11');
    bctx.fillStyle = bgGrad;
    bctx.fillRect(0, 0, ARENA_W, ARENA_H);

    // Subtle dithered asteroid dust belt diagonal band (low saturation, 32-bit pixel texture)
    bctx.fillStyle = 'rgba(46, 50, 56, 0.24)';
    for (let y = 0; y < ARENA_H; y += 4) {
      for (let x = 0; x < ARENA_W; x += 4) {
        const diag = (x * 0.55 + y) / 140;
        const band = Math.sin(diag * 1.4) * Math.cos((x - y) / 190);
        if (band > 0.36 && ((x >> 2) + (y >> 2)) % 2 === 0) {
          bctx.fillRect(x, y, 2, 2);
        }
      }
    }

    // Starfield dots
    for (const st of this.stars) {
      bctx.fillStyle = st.color;
      bctx.fillRect(st.x, st.y, st.size, st.size);
    }

    // Subtle industrial mining sector framing ticks (no noisy full-screen grid)
    bctx.fillStyle = 'rgba(85, 101, 125, 0.26)';
    for (let x = 40; x < ARENA_W; x += 40) {
      bctx.fillRect(x, 6, 2, 6);
      bctx.fillRect(x, ARENA_H - 12, 2, 6);
    }
    for (let y = 40; y < ARENA_H; y += 40) {
      bctx.fillRect(6, y, 6, 2);
      bctx.fillRect(ARENA_W - 12, y, 6, 2);
    }

    // Corner industrial sector crosshairs
    const corners: readonly [number, number][] = [
      [22, 22],
      [ARENA_W - 22, 22],
      [22, ARENA_H - 22],
      [ARENA_W - 22, ARENA_H - 22],
    ];
    bctx.fillStyle = 'rgba(130, 148, 174, 0.36)';
    for (const [cx, cy] of corners) {
      bctx.fillRect(cx - 8, cy - 1, 16, 2);
      bctx.fillRect(cx - 1, cy - 8, 2, 16);
      bctx.fillStyle = 'rgba(245, 184, 46, 0.42)';
      bctx.fillRect(cx - 2, cy - 2, 4, 4);
      bctx.fillStyle = 'rgba(130, 148, 174, 0.36)';
    }
  }

  private drawSprite(
    ctx: CanvasRenderingContext2D,
    id: MagStormSpriteId,
    cx: number,
    cy: number,
    scale: number = PIXEL_SCALE,
  ): void {
    if (!this.atlasReady) return;
    const r = MAGSTORM_SPRITES[id];
    const dw = r.w * scale;
    const dh = r.h * scale;
    ctx.drawImage(this.atlasImg, r.x, r.y, r.w, r.h, Math.round(cx - dw / 2), Math.round(cy - dh / 2), dw, dh);
  }

  private drawContactShadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number): void {
    ctx.fillStyle = `rgba(6, 8, 13, ${this.theme.shadowAlpha})`;
    ctx.beginPath();
    ctx.ellipse(Math.round(x + 5), Math.round(y + 7), rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawPlasmaBeam(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    outerColor: string,
    coreColor: string,
    width: number,
    animTime: number,
  ): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    // Wide plasma bloom
    ctx.strokeStyle = outerColor;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = width * 2.6;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Focused mid plasma
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // White-hot inner filament
    ctx.strokeStyle = coreColor;
    ctx.globalAlpha = 0.96;
    ctx.lineWidth = Math.max(1.4, width * 0.4);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Traveling plasma pulse bead along beam
    const t = (animTime * 2.8) % 1;
    const px = x1 + (x2 - x1) * t;
    const py = y1 + (y2 - y1) * t;
    ctx.fillStyle = coreColor;
    ctx.fillRect(Math.round(px - 2), Math.round(py - 2), 4, 4);

    // Impact plasma flare at target point
    ctx.fillStyle = outerColor;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.arc(x2, y2, width * 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.95;
    ctx.fillRect(Math.round(x2 - 3), Math.round(y2 - 3), 6, 6);
    ctx.restore();
  }

  private drawChainZap(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    showcaseMode: boolean,
    seed: number,
  ): void {
    const segs = 5;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / len;
    const ny = dx / len;
    const pts: Array<[number, number]> = [[x1, y1]];
    for (let i = 1; i < segs; i += 1) {
      const t = i / segs;
      const jitter = showcaseMode
        ? Math.sin(seed * 3.1 + i * 2.4) * 11
        : (Math.random() - 0.5) * 18;
      pts.push([x1 + dx * t + nx * jitter, y1 + dy * t + ny * jitter]);
    }
    pts.push([x2, y2]);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'miter';

    ctx.strokeStyle = this.theme.cyanMain;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 6;
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.stroke();

    ctx.strokeStyle = '#e8fdff';
    ctx.globalAlpha = 0.95;
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.stroke();
    ctx.restore();
  }

  private drawCollectorField(
    ctx: CanvasRenderingContext2D,
    state: MagStormState,
    animTime: number,
  ): void {
    const overdriveActive = state.overdriveLeft > 0;
    const ringR = getRingRadius(state.skills, overdriveActive);
    const magR = getMagnetRadius(state.skills, overdriveActive);
    const cx = state.cursorX;
    const cy = state.cursorY;

    ctx.save();
    // Outer magnetic pull boundary: segmented tactical ticks
    ctx.strokeStyle = overdriveActive ? 'rgba(245, 184, 46, 0.42)' : 'rgba(154, 168, 189, 0.28)';
    ctx.lineWidth = overdriveActive ? 2 : 1.5;
    ctx.setLineDash([4, 8]);
    ctx.beginPath();
    ctx.arc(cx, cy, magR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Inner plasma cutting ring subtle wash
    const fieldGrad = ctx.createRadialGradient(cx, cy, ringR * 0.25, cx, cy, ringR);
    if (overdriveActive) {
      fieldGrad.addColorStop(0, 'rgba(245, 184, 46, 0.04)');
      fieldGrad.addColorStop(0.85, 'rgba(245, 184, 46, 0.14)');
      fieldGrad.addColorStop(1, 'rgba(255, 240, 179, 0.24)');
    } else {
      fieldGrad.addColorStop(0, 'rgba(34, 184, 207, 0.02)');
      fieldGrad.addColorStop(0.85, 'rgba(34, 184, 207, 0.09)');
      fieldGrad.addColorStop(1, 'rgba(124, 236, 248, 0.16)');
    }
    ctx.fillStyle = fieldGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
    ctx.fill();

    // Mechanical ring rim + 4 rotating amber caliper clamps
    ctx.strokeStyle = overdriveActive ? 'rgba(255, 240, 179, 0.88)' : 'rgba(124, 236, 248, 0.72)';
    ctx.lineWidth = overdriveActive ? 2.5 : 2;
    ctx.beginPath();
    ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
    ctx.stroke();

    const rot = animTime * (overdriveActive ? 2.1 : 0.55);
    for (let i = 0; i < 4; i += 1) {
      const a = rot + (i * Math.PI) / 2;
      ctx.strokeStyle = this.theme.goldMain;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, ringR + 2, a - 0.16, a + 0.16);
      ctx.stroke();

      const bx = cx + Math.cos(a) * (ringR - 4);
      const by = cy + Math.sin(a) * (ringR - 4);
      ctx.fillStyle = this.theme.goldHi;
      ctx.fillRect(Math.round(bx - 2), Math.round(by - 2), 4, 4);
    }
    ctx.restore();
  }

  private drawPixelHealthBar(
    ctx: CanvasRenderingContext2D,
    cx: number,
    topY: number,
    width: number,
    pct: number,
    fillColor: string,
    isBoss: boolean,
  ): void {
    const h = isBoss ? 8 : 5;
    const x = Math.round(cx - width / 2);
    const y = Math.round(topY);
    ctx.fillStyle = '#090c12';
    ctx.fillRect(x - 2, y - 2, width + 4, h + 4);
    ctx.fillStyle = '#232b38';
    ctx.fillRect(x, y, width, h);
    const fillW = Math.max(2, Math.round(width * Math.max(0, Math.min(1, pct))));
    ctx.fillStyle = fillColor;
    ctx.fillRect(x, y, fillW, h);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(x, y, fillW, 1);
  }

  public render(
    ctx: CanvasRenderingContext2D,
    state: MagStormState,
    options: { screenShake: number; animTime: number; showcaseMode: boolean },
  ): void {
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    if (options.screenShake > 0.2) {
      ctx.translate(
        Math.round((Math.random() - 0.5) * options.screenShake),
        Math.round((Math.random() - 0.5) * options.screenShake),
      );
    }

    // 1. Static deep-space industrial mining backdrop
    ctx.drawImage(this.backdropCanvas, 0, 0);

    // 2. Parallax distant asteroid silhouettes (low-contrast 60% layer)
    const pxOff = state.cursorX - ARENA_W / 2;
    const pyOff = state.cursorY - ARENA_H / 2;
    ctx.save();
    ctx.globalAlpha = 0.72;
    for (const rock of BG_ROCKS) {
      this.drawSprite(ctx, rock.sprite, rock.x - pxOff * rock.depth, rock.y - pyOff * rock.depth, PIXEL_SCALE);
    }
    ctx.restore();

    // 2b. Thermal burn molten zones
    for (const bz of state.burnZones) {
      const alpha = Math.max(0.15, Math.min(0.5, bz.ttl * 0.22));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(bz.x, bz.y, 4, bz.x, bz.y, bz.radius);
      g.addColorStop(0, `rgba(249, 115, 22, ${alpha})`);
      g.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bz.x, bz.y, bz.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3. Shockwave blast rings
    for (const r of state.rings) {
      const alpha = Math.max(0, Math.min(1, r.ttl * 3.0));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = r.color || this.theme.goldMain;
      ctx.globalAlpha = alpha * 0.72;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Magnetic collector field around cursor
    this.drawCollectorField(ctx, state, options.animTime);

    // 5. Salvage & Ram drone beams & sprites
    for (const d of state.drones) {
      if (d.beamToX !== null && d.beamToY !== null) {
        this.drawPlasmaBeam(
          ctx,
          d.x,
          d.y,
          d.beamToX,
          d.beamToY,
          this.theme.droneMain,
          '#d1fae5',
          2.4,
          options.animTime + d.id * 0.3,
        );
      }
      this.drawContactShadow(ctx, d.x, d.y, 13, 9);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = d.isRam ? 'rgba(249, 115, 22, 0.32)' : 'rgba(52, 211, 153, 0.25)';
      ctx.beginPath();
      ctx.arc(d.x, d.y + 4, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      this.drawSprite(ctx, d.isRam ? 'drone_ram' : 'drone_salvage', d.x, d.y, PIXEL_SCALE);
    }

    // 6. Ore clusters & Sector Bosses
    for (const n of state.nodes) {
      const shakeX = n.hitFlash > 0.25 && !options.showcaseMode ? (Math.random() - 0.5) * 4 : 0;
      const shakeY = n.hitFlash > 0.25 && !options.showcaseMode ? (Math.random() - 0.5) * 4 : 0;
      const nx = n.x + shakeX;
      const ny = n.y + shakeY;

      if (isBossNodeKind(n.kind)) {
        const isTwin = n.kind === 'boss_twin';
        const spriteId: MagStormSpriteId =
          n.kind === 'boss_drill'
            ? 'boss_drill'
            : n.kind === 'boss_storm'
              ? 'boss_storm'
              : n.kind === 'boss_twin'
                ? 'boss_twin'
                : 'boss_reactor';
        this.drawContactShadow(ctx, nx, ny, isTwin ? 40 : 50, isTwin ? 30 : 38);
        this.drawSprite(ctx, spriteId, nx, ny, PIXEL_SCALE);

        if (n.shield > 0) {
          ctx.save();
          ctx.strokeStyle = 'rgba(216, 180, 254, 0.88)';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([8, 4]);
          ctx.beginPath();
          ctx.arc(nx, ny, n.radius - 2, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }

        // Corner target lock brackets on boss
        const br = isTwin ? 44 : 58;
        ctx.strokeStyle = this.theme.bossHi;
        ctx.lineWidth = 2;
        const bLen = 10;
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
          ctx.beginPath();
          ctx.moveTo(nx + sx * br, ny + sy * (br - bLen));
          ctx.lineTo(nx + sx * br, ny + sy * br);
          ctx.lineTo(nx + sx * (br - bLen), ny + sy * br);
          ctx.stroke();
        }

        const barY = ny + (isTwin ? 46 : 60);
        if (n.maxShield > 0 && n.shield > 0) {
          this.drawPixelHealthBar(ctx, nx, barY - 10, isTwin ? 76 : 96, n.shield / n.maxShield, '#c084fc', false);
        }
        if (n.hp < n.maxHp || n.shield < n.maxShield) {
          this.drawPixelHealthBar(ctx, nx, barY, isTwin ? 76 : 96, n.hp / n.maxHp, this.theme.bossMain, true);
        }
      } else if (n.kind === 'gold') {
        this.drawContactShadow(ctx, nx, ny, 24, 18);
        this.drawSprite(ctx, n.id % 2 === 0 ? 'ore_gold_0' : 'ore_gold_1', nx, ny, PIXEL_SCALE);
        if (n.hp < n.maxHp) {
          this.drawPixelHealthBar(ctx, nx, ny + 32, 44, n.hp / n.maxHp, this.theme.goldMain, false);
        }
      } else if (n.kind === 'armor') {
        this.drawContactShadow(ctx, nx, ny, 22, 16);
        this.drawSprite(ctx, 'ore_armor', nx, ny, PIXEL_SCALE);
        if (n.hp < n.maxHp) {
          this.drawPixelHealthBar(ctx, nx, ny + 30, 42, n.hp / n.maxHp, '#9aa8bd', false);
        }
      } else if (n.kind === 'volt') {
        this.drawContactShadow(ctx, nx, ny, 20, 15);
        this.drawSprite(ctx, 'ore_volt', nx, ny, PIXEL_SCALE);
        if (n.hp < n.maxHp) {
          this.drawPixelHealthBar(ctx, nx, ny + 28, 38, n.hp / n.maxHp, '#60a5fa', false);
        }
      } else if (n.kind === 'brood') {
        this.drawContactShadow(ctx, nx, ny, 25, 19);
        this.drawSprite(ctx, 'ore_brood', nx, ny, PIXEL_SCALE);
        if (n.hp < n.maxHp) {
          this.drawPixelHealthBar(ctx, nx, ny + 34, 46, n.hp / n.maxHp, this.theme.droneMain, false);
        }
      } else if (n.kind === 'fusion') {
        this.drawContactShadow(ctx, nx, ny, 21, 16);
        this.drawSprite(ctx, 'ore_fusion', nx, ny, PIXEL_SCALE);
        if (n.hp < n.maxHp) {
          this.drawPixelHealthBar(ctx, nx, ny + 30, 40, n.hp / n.maxHp, '#f97316', false);
        }
      } else if (n.kind === 'shield') {
        this.drawContactShadow(ctx, nx, ny, 23, 17);
        this.drawSprite(ctx, 'ore_shield', nx, ny, PIXEL_SCALE);
        if (n.shield > 0) {
          ctx.save();
          ctx.strokeStyle = 'rgba(216, 180, 254, 0.9)';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 3]);
          ctx.beginPath();
          ctx.arc(nx, ny, n.radius - 2, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
        if (n.hp < n.maxHp || n.shield < n.maxShield) {
          if (n.shield > 0) {
            this.drawPixelHealthBar(ctx, nx, ny + 26, 42, n.shield / n.maxShield, '#c084fc', false);
          }
          this.drawPixelHealthBar(ctx, nx, ny + 34, 42, n.hp / n.maxHp, this.theme.cyanMain, false);
        }
      } else if (n.kind === 'mini') {
        this.drawContactShadow(ctx, nx, ny, 14, 10);
        this.drawSprite(ctx, 'ore_mini', nx, ny, PIXEL_SCALE);
      } else {
        this.drawContactShadow(ctx, nx, ny, 20, 15);
        this.drawSprite(ctx, n.id % 2 === 0 ? 'ore_cyan_0' : 'ore_cyan_1', nx, ny, PIXEL_SCALE);
        if (n.hp < n.maxHp) {
          this.drawPixelHealthBar(ctx, nx, ny + 28, 38, n.hp / n.maxHp, this.theme.cyanMain, false);
        }
      }

      // Brief bright hit flash
      if (n.hitFlash > 0.35) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
        ctx.beginPath();
        ctx.arc(nx, ny, n.radius * 0.75, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 7. Player plasma cutting beams & Twin Cannon sub-beam
    const overdriveActive = state.overdriveLeft > 0;
    for (let i = 0; i < state.beams.length; i += 1) {
      const b = state.beams[i]!;
      this.drawPlasmaBeam(
        ctx,
        state.cursorX,
        state.cursorY,
        b.x,
        b.y,
        b.isSub || overdriveActive ? this.theme.goldMain : this.theme.cyanMain,
        b.isSub || overdriveActive ? '#fff7d6' : '#e8fdff',
        b.isSub ? 4.6 : overdriveActive ? 4.2 : 3.6,
        options.animTime + i * 0.25,
      );
    }

    // 8. Chain lightning arcs
    for (let i = 0; i < state.zaps.length; i += 1) {
      const z = state.zaps[i]!;
      this.drawChainZap(ctx, z.x1, z.y1, z.x2, z.y2, options.showcaseMode, i + 1);
    }

    // 9. Magnetized ore shards with magnetic pull trails
    for (const p of state.particles) {
      const isGold = p.color === '#fbbf24' || p.color === '#f5b82e';
      ctx.save();
      ctx.strokeStyle = isGold ? 'rgba(245, 184, 46, 0.48)' : 'rgba(124, 236, 248, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      const dx = state.cursorX - p.x;
      const dy = state.cursorY - p.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      ctx.lineTo(p.x - (dx / dist) * 10, p.y - (dy / dist) * 10);
      ctx.stroke();
      ctx.restore();
      this.drawSprite(ctx, isGold ? 'shard_gold' : 'shard_cyan', p.x, p.y, PIXEL_SCALE);
    }

    // 9b. Presentation-only shatter debris sparks
    for (const sp of this.sparks) {
      const ratio = Math.max(0, sp.ttl / sp.maxTtl);
      ctx.fillStyle = sp.color;
      ctx.globalAlpha = ratio;
      ctx.fillRect(Math.round(sp.x - sp.size / 2), Math.round(sp.y - sp.size / 2), sp.size, sp.size);
    }
    ctx.globalAlpha = 1;

    // 10. Collector buoy sprite at cursor center
    this.drawContactShadow(ctx, state.cursorX, state.cursorY, 15, 11);
    this.drawSprite(ctx, 'collector_buoy', state.cursorX, state.cursorY, PIXEL_SCALE);

    // 10b. Subtle reactive light pulse from @game-kit/plugin-feel
    if (this.lightPulseAlpha > 0.005) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = this.lightPulseColor;
      ctx.globalAlpha = this.lightPulseAlpha;
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);
      ctx.restore();
    }

    // 11. Subtle edge vignette for cockpit framing
    const vig = ctx.createRadialGradient(
      ARENA_W / 2,
      ARENA_H / 2,
      ARENA_H * 0.42,
      ARENA_W / 2,
      ARENA_H / 2,
      ARENA_W * 0.7,
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(6, 8, 13, ${this.theme.vignetteAlpha})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, ARENA_W, ARENA_H);

    ctx.restore();
  }
}

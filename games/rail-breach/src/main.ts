import {
  mountBlindTestExportWidget,
  resolveBlindTestEnabled,
  type BlindTestExportWidgetHandle,
} from '@game-kit/plugin-telemetry';
import {
  createArtifactButton,
  createArtifactPanel,
  createLagMeter,
  injectUiKitStyles,
} from '@game-kit/plugin-ui-kit';
import {
  applyRailBreachAction,
  computeBoardAffordances,
  createClimaxReproState,
  createInitialRailBreachState,
  previewRailBreachAction,
} from './core/railBreach';
import {
  GRID_SIZE,
  type ActionPreview,
  type GridPos,
  type RailBreachAction,
  type RailBreachEvent,
  type RailBreachState,
} from './core/types';
import { createRailPresentationHost, type RailPresentationHost } from './presentation/audioFeelHost';
import {
  BOARD_PX,
  CELL_PX,
  cellCenter,
  renderRailBoard,
  type ActiveVfx,
  type FloatingPop,
  type RenderOverrides,
  type SparkParticle,
} from './visual/boardRenderer';
import { applyLockedThemeCss, BRASS_THEME } from './visual/themeAdapter';

const app = document.getElementById('app');
if (!app) throw new Error('Missing #app');

const params = new URLSearchParams(window.location.search);
const blindTest = resolveBlindTestEnabled(window.location.search);

injectUiKitStyles();
applyLockedThemeCss();

let state: RailBreachState =
  params.get('repro') === 'climax' ? createClimaxReproState() : createInitialRailBreachState(101);
let hoverCell: GridPos | null = null;
let hoverPreview: ActionPreview | null = null;
let pullMode = false;
let shake = 0;
let flashAlpha = 0;
let flashColor = BRASS_THEME.accent;
let animTime = 0;
let playerSquash = 0;
let playerFlashMs = 0;
const pops: FloatingPop[] = [];
const vfxList: ActiveVfx[] = [];
const particles: SparkParticle[] = [];
let presentation: RailPresentationHost | null = null;
let telemetryWidget: BlindTestExportWidgetHandle | null = null;

interface PlaybackState {
  readonly startState: RailBreachState;
  readonly finalState: RailBreachState;
  readonly events: readonly RailBreachEvent[];
  beatIndex: number;
  beatElapsedMs: number;
  playerPos: { x: number; y: number };
  readonly enemyPositions: Map<number, { x: number; y: number }>;
  readonly hiddenEnemyIds: Set<number>;
  readonly flashEnemyMs: Map<number, number>;
  triggeredCurrentBeat: boolean;
  chainHits: number;
}
let playback: PlaybackState | null = null;

// Token-driven layout stylesheet (100% locked Visual SSoT — zero hardcoded hexes)
const layoutStyle = document.createElement('style');
layoutStyle.textContent = `
  * { box-sizing: border-box; }
  body {
    margin: 0;
    min-height: 100vh;
    background: var(--gk-ui-surface-alt);
    color: var(--gk-ui-ink);
    font-family: var(--gk-font-body);
    display: flex;
    justify-content: center;
    align-items: flex-start;
    padding: 16px;
  }
  .rb-shell { width: 544px; display: flex; flex-direction: column; gap: 10px; }
  .rb-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .rb-title { font-family: var(--gk-font-display); font-weight: 800; font-size: var(--gk-text-lg); letter-spacing: 0.04em; }
  .rb-badge {
    background: var(--gk-ui-surface-alt);
    border: var(--gk-ui-border-width) solid var(--gk-ui-border);
    border-radius: var(--gk-ui-corner);
    padding: 4px 10px;
    font: 700 var(--gk-text-xs) var(--gk-font-mono);
    color: var(--gk-ui-accent);
  }
  .rb-bar { display: flex; gap: 7px; align-items: center; flex-wrap: wrap; }
  .rb-stat {
    background: var(--gk-ui-surface-alt);
    border: var(--gk-ui-border-width) solid var(--gk-ui-border);
    border-radius: var(--gk-ui-corner);
    padding: 5px 10px;
    font: 700 var(--gk-text-sm) var(--gk-font-mono);
    color: var(--gk-ui-accent);
  }
  .rb-hud-meter { width: 124px; }
  .rb-hud-meter .gk-meter-label { color: var(--gk-token-surface-parchment, var(--gk-ui-ink)); }
  .rb-bar .gk-btn { min-height: 30px; padding: 4px 11px; font-size: var(--gk-text-xs); }
  .rb-board {
    display: block;
    margin: 0 auto;
    border: 3px solid var(--gk-ui-border);
    border-radius: var(--gk-ui-corner);
    cursor: pointer;
  }
  .rb-status {
    padding: 7px 10px;
    background: var(--gk-ui-surface-alt);
    border: var(--gk-ui-border-width) solid var(--gk-ui-border);
    border-radius: var(--gk-ui-corner);
    font: 700 var(--gk-text-sm) var(--gk-font-body);
    color: var(--gk-ui-accent);
    min-height: 36px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .rb-danger { color: var(--gk-ui-alert); font-weight: 800; }
  .rb-legend { display: flex; justify-content: space-between; gap: 6px; font-size: var(--gk-text-xs); }
  .rb-legend span {
    background: var(--gk-ui-surface-alt);
    border: 1px solid var(--gk-ui-border);
    border-radius: var(--gk-ui-corner);
    padding: 4px 8px;
    color: var(--gk-ui-accent);
  }
  .rb-banner {
    padding: 9px 11px;
    border-radius: var(--gk-ui-corner);
    border: var(--gk-ui-border-width) solid var(--gk-ui-accent);
    background: var(--gk-ui-surface-alt);
    color: var(--gk-ui-accent);
    font-weight: 800;
    font-size: var(--gk-text-sm);
    display: none;
  }
  .rb-banner.won, .rb-banner.lost { display: block; }
  .rb-banner.lost { border-color: var(--gk-ui-alert); color: var(--gk-ui-alert); }
`;
document.head.appendChild(layoutStyle);

const waveBadge = document.createElement('span');
waveBadge.className = 'rb-badge';
waveBadge.id = 'wave-badge';

const titleEl = document.createElement('div');
titleEl.className = 'rb-title';
titleEl.textContent = '折轨破阵 · RAIL BREACH';

const topRow = document.createElement('div');
topRow.className = 'rb-top';
topRow.append(titleEl, waveBadge);

const hullMeter = createLagMeter({
  max: state.maxHull,
  initial: state.hull,
  segments: state.maxHull,
  unit: '装甲',
  testId: 'hull-meter',
});
hullMeter.element.classList.add('rb-hud-meter');

const scoreStat = document.createElement('div');
scoreStat.className = 'rb-stat';
scoreStat.id = 'score-stat';

const btnPull = createArtifactButton(
  {
    chrome: BRASS_THEME.chromeStyle,
    variant: 'accent',
    onClick: () => {
      if (playback) finishPlayback();
      if (state.magnetCharge >= 2) {
        pullMode = !pullMode;
        syncHud();
      }
    },
  },
  '⚡ 磁吸牵引',
);
btnPull.style.display = 'none';
const btnClimax = createArtifactButton(
  {
    chrome: BRASS_THEME.chromeStyle,
    variant: 'default',
    onClick: () => {
      playback = null;
      state = createClimaxReproState();
      pullMode = false;
      hoverPreview = null;
      syncHud();
    },
  },
  '高潮残局',
);
if (blindTest) {
  btnClimax.style.display = 'none';
}
const btnMute = createArtifactButton(
  {
    chrome: BRASS_THEME.chromeStyle,
    variant: 'default',
    onClick: () => {
      const muted = presentation?.toggleMute() ?? false;
      btnMute.textContent = muted ? '静音' : '音效';
    },
  },
  '音效',
);
const btnRestart = createArtifactButton(
  {
    chrome: BRASS_THEME.chromeStyle,
    variant: 'alert',
    onClick: () => {
      playback = null;
      presentation?.telemetry.record('restart', `wave_${state.wave}`);
      state = createInitialRailBreachState(101);
      pullMode = false;
      hoverPreview = null;
      syncHud();
      telemetryWidget?.refresh();
    },
  },
  '重开',
);

const hudBar = document.createElement('div');
hudBar.className = 'rb-bar';
hudBar.id = 'hud-bar';
hudBar.append(hullMeter.element, scoreStat, btnPull, btnClimax, btnMute, btnRestart);

const canvas = document.createElement('canvas');
canvas.id = 'board';
canvas.className = 'rb-board';
canvas.width = BOARD_PX;
canvas.height = BOARD_PX;
const ctx = canvas.getContext('2d')!;

const previewText = document.createElement('span');
previewText.id = 'preview-text';
const dangerBadge = document.createElement('span');
dangerBadge.id = 'danger-badge';
dangerBadge.className = 'rb-danger';
const statusRow = document.createElement('div');
statusRow.className = 'rb-status';
statusRow.append(previewText, dangerBadge);

const legendRow = document.createElement('div');
legendRow.className = 'rb-legend';
for (const item of ['■ 推土：撞墙/连撞即死', '⬡ 护盾：撞击爆 3×3 震荡', '◆ 激光：红线敌我不分']) {
  const sp = document.createElement('span');
  sp.textContent = item;
  legendRow.appendChild(sp);
}

const endBanner = document.createElement('div');
endBanner.className = 'rb-banner';
endBanner.id = 'end-banner';

const shell = createArtifactPanel(
  { class: 'rb-shell', chrome: BRASS_THEME.chromeStyle },
  topRow,
  hudBar,
  canvas,
  statusRow,
  legendRow,
  endBanner,
);
app.replaceChildren(shell);

function spawnSparks(at: GridPos, count: number, color: string, speed = 155): void {
  const c = cellCenter(at);
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (i % 3) * 0.25;
    const spd = speed * (0.55 + ((i * 37) % 10) / 14);
    particles.push({
      x: c.cx,
      y: c.cy,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd,
      size: i % 2 === 0 ? 5 : 3.5,
      color,
      ttl: 0.34,
      maxTtl: 0.34,
    });
  }
}

function actionForCell(cell: GridPos): RailBreachAction | null {
  if (state.phase !== 'play') return null;
  const aff = computeBoardAffordances(state);
  if (pullMode && state.magnetCharge >= 2) {
    const target = aff.pullTargets.find((e) => e.x === cell.x && e.y === cell.y);
    return target ? { kind: 'pull', enemyId: target.id } : null;
  }
  const ram = aff.ramTargets.find((r) => r.enemy.x === cell.x && r.enemy.y === cell.y);
  if (ram) return { kind: 'ram', dir: ram.dir };
  const move = aff.moveCells.find((c) => c.x === cell.x && c.y === cell.y);
  if (move) return { kind: 'reposition', x: move.x, y: move.y };
  for (const r of aff.ramTargets) {
    if (
      (r.dir === 'right' && cell.y === state.playerY && cell.x >= r.enemy.x) ||
      (r.dir === 'left' && cell.y === state.playerY && cell.x <= r.enemy.x) ||
      (r.dir === 'down' && cell.x === state.playerX && cell.y >= r.enemy.y) ||
      (r.dir === 'up' && cell.x === state.playerX && cell.y <= r.enemy.y)
    ) {
      return { kind: 'ram', dir: r.dir };
    }
  }
  return null;
}

function syncHud(): void {
  const aff = computeBoardAffordances(state);
  waveBadge.textContent = `波次 ${state.wave}/3`;
  hullMeter.setValue(state.hull, state.maxHull);
  scoreStat.textContent = `得分 ${state.score}`;

  if (state.magnetCharge >= 2) {
    btnPull.style.display = 'inline-flex';
    btnPull.dataset.variant = pullMode ? 'alert' : 'accent';
    btnPull.textContent = pullMode ? '点敌人拉近1格' : `⚡ 磁吸(${state.magnetCharge})`;
  } else {
    btnPull.style.display = 'none';
    pullMode = false;
  }

  dangerBadge.textContent = aff.playerInDanger ? '⚠ 处于火力内' : '';
  if (!hoverPreview) {
    previewText.textContent = pullMode
      ? '点击高亮蓝框敌人，将其拉近 1 格（不消耗回合）'
      : '点发光敌人【撞飞连撞】 · 点蓝点【移动躲避】';
  }

  endBanner.className = state.phase === 'won' ? 'rb-banner won' : state.phase === 'lost' ? 'rb-banner lost' : 'rb-banner';
  endBanner.textContent =
    state.phase === 'won'
      ? `胜利！总分 ${state.score}（友伤击杀 ${state.friendlyFireKills}，连撞击杀 ${state.ricochetKills}）`
      : state.phase === 'lost'
        ? `装甲击穿，波次 ${state.wave} 战败 — 点击重开再试`
        : '';
}

function finishPlayback(): void {
  if (!playback) return;
  state = playback.finalState;
  playback = null;
  hoverPreview = hoverCell
    ? actionForCell(hoverCell)
      ? previewRailBreachAction(state, actionForCell(hoverCell)!)
      : null
    : null;
  syncHud();
}

function triggerBeatFx(ev: RailBreachEvent, idx: number): void {
  presentation?.dispatchEvent(ev, idx);
  if (ev.type === 'ram_dash') {
    playerSquash = 1;
    spawnSparks(ev.to, 6, BRASS_THEME.allyHi, 110);
  } else if (ev.type === 'collision') {
    const c = cellCenter(ev.at);
    if (playback) {
      playback.chainHits += 1;
      playback.flashEnemyMs.set(ev.targetId, 95);
    }
    vfxList.push({ kind: 'impact_ring', from: ev.at, ttl: 0.24, maxTtl: 0.24 });
    spawnSparks(ev.at, 10, BRASS_THEME.accentHi, 175);
    const label =
      ev.cause === 'wall'
        ? `撞墙 -${ev.dmg}`
        : ev.cause === 'ricochet'
          ? `连撞 -${ev.dmg}`
          : ev.cause === 'laser_ff'
            ? `友伤 -${ev.dmg}`
            : `-${ev.dmg}`;
    pops.push({ x: c.cx, y: c.cy - 14, text: label, color: BRASS_THEME.accentHi, ttl: 0.85 });
    if (playback && playback.chainHits >= 2) {
      pops.push({
        x: c.cx,
        y: c.cy - 44,
        text: `×${playback.chainHits} 连撞!`,
        color: BRASS_THEME.ink,
        ttl: 0.9,
        scale: 1.15,
      });
    }
  } else if (ev.type === 'enemy_killed') {
    playback?.hiddenEnemyIds.add(ev.id);
    spawnSparks(ev.at, 14, BRASS_THEME.alertHi, 200);
    const c = cellCenter(ev.at);
    pops.push({
      x: c.cx,
      y: c.cy - 30,
      text: ev.cause === 'laser_ff' ? '激光友伤击破!' : '击破!',
      color: BRASS_THEME.alertHi,
      ttl: 0.95,
      scale: 1.1,
    });
  } else if (ev.type === 'shockwave') {
    vfxList.push({ kind: 'shockwave', from: ev.at, ttl: 0.36, maxTtl: 0.36 });
    spawnSparks(ev.at, 16, BRASS_THEME.accentHi, 220);
    const c = cellCenter(ev.at);
    pops.push({ x: c.cx, y: c.cy - 22, text: '3×3 震荡波!', color: BRASS_THEME.allyHi, ttl: 0.95, scale: 1.15 });
  } else if (ev.type === 'laser_fire') {
    vfxList.push({ kind: 'laser', from: ev.from, cells: ev.cells, ttl: 0.34, maxTtl: 0.34 });
    if (ev.cells.length > 0) {
      spawnSparks(ev.cells[ev.cells.length - 1]!, 10, BRASS_THEME.alertHi, 160);
    }
  } else if (ev.type === 'player_hit') {
    playerFlashMs = 120;
    spawnSparks(ev.at, 12, BRASS_THEME.alertHi, 180);
    const c = cellCenter(ev.at);
    pops.push({ x: c.cx, y: c.cy - 24, text: `装甲 -${ev.dmg}`, color: BRASS_THEME.alertHi, ttl: 0.95 });
  }
}

function executeAction(action: RailBreachAction): void {
  if (playback) finishPlayback();
  const prevState = state;
  const out = applyRailBreachAction(prevState, action);
  if (out.state === prevState) return;
  pullMode = false;
  hoverPreview = null;
  presentation?.telemetry.record(
    action.kind,
    `wave_${prevState.wave}`,
    action.kind === 'ram' || action.kind === 'pull' ? 'core' : undefined,
  );
  if (out.state.wave > prevState.wave) {
    presentation?.telemetry.record('wave_cleared', `wave_${out.state.wave}`);
  }
  if (out.state.phase === 'won') {
    presentation?.telemetry.record('run_won', `wave_${out.state.wave}`);
  } else if (out.state.phase === 'lost') {
    presentation?.telemetry.record('run_lost', `wave_${out.state.wave}`, 'failure');
  } else if (out.state.hull < prevState.hull) {
    presentation?.telemetry.record('player_hit', `wave_${out.state.wave}`, 'failure');
  }
  telemetryWidget?.refresh();

  const visualEvents = out.events.filter((e) => e.type !== 'wave_cleared');
  if (visualEvents.length === 0) {
    state = out.state;
    syncHud();
    return;
  }

  const enemyPositions = new Map<number, { x: number; y: number }>();
  for (const e of prevState.enemies) enemyPositions.set(e.id, { x: e.x, y: e.y });

  playback = {
    startState: prevState,
    finalState: out.state,
    events: out.events,
    beatIndex: 0,
    beatElapsedMs: 0,
    playerPos: { x: prevState.playerX, y: prevState.playerY },
    enemyPositions,
    hiddenEnemyIds: new Set<number>(),
    flashEnemyMs: new Map<number, number>(),
    triggeredCurrentBeat: false,
    chainHits: 0,
  };
}

canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  const gx = Math.floor(((e.clientX - r.left) / r.width) * GRID_SIZE);
  const gy = Math.floor(((e.clientY - r.top) / r.height) * GRID_SIZE);
  if (gx >= 0 && gx < GRID_SIZE && gy >= 0 && gy < GRID_SIZE) {
    hoverCell = { x: gx, y: gy };
    if (playback) return;
    const act = actionForCell(hoverCell);
    hoverPreview = act ? previewRailBreachAction(state, act) : null;
    if (hoverPreview && hoverPreview.legal) {
      const verb = act?.kind === 'ram' ? '冲撞' : act?.kind === 'pull' ? '磁吸' : '移动';
      const safeTag = hoverPreview.hullDelta < 0 ? `自身受伤 ${hoverPreview.hullDelta}` : '自身安全';
      previewText.textContent = `${verb}预演：击杀 ${hoverPreview.killedIds.length} · 连撞 ×${hoverPreview.chainCount} · ${safeTag}`;
    } else {
      previewText.textContent = '点发光敌人【撞飞连撞】 · 点蓝点【移动躲避】';
    }
  }
});

canvas.addEventListener('pointerleave', () => {
  hoverCell = null;
  hoverPreview = null;
  syncHud();
});

canvas.addEventListener('click', () => {
  if (playback) {
    finishPlayback();
    return;
  }
  if (!hoverCell) return;
  const act = actionForCell(hoverCell);
  if (act) executeAction(act);
});

(window as unknown as { __getFrameMeta?: () => unknown }).__getFrameMeta = () => {
  const r = canvas.getBoundingClientRect();
  const sx = r.width / BOARD_PX;
  const sy = r.height / BOARD_PX;
  const hr = hudBar.getBoundingClientRect();
  const unitBox = (gx: number, gy: number) => {
    const cx = r.left + (gx + 0.5) * CELL_PX * sx;
    const cy = r.top + (gy + 0.5) * CELL_PX * sy;
    const w = 44 * sx;
    const h = 44 * sy;
    return { x: cx - w / 2, y: cy - h / 2, width: w, height: h };
  };
  return {
    preset: BRASS_THEME.id,
    phase: state.phase,
    wave: state.wave,
    hull: state.hull,
    entities: [
      { id: 'player', role: 'player', bbox: unitBox(state.playerX, state.playerY) },
      ...state.enemies.map((e) => ({
        id: `${e.role}_${e.id}`,
        role: 'enemy',
        bbox: unitBox(e.x, e.y),
      })),
    ],
    hud: [{ id: 'hud_bar', bbox: { x: hr.left, y: hr.top, width: hr.width, height: hr.height } }],
  };
};

function stepPlayback(dtMs: number): RenderOverrides {
  if (!playback) return { pullMode, playerSquash, playerFlash: playerFlashMs > 0 };
  const ev = playback.events[playback.beatIndex];
  if (!ev) {
    finishPlayback();
    return { pullMode };
  }
  if (!playback.triggeredCurrentBeat) {
    playback.triggeredCurrentBeat = true;
    triggerBeatFx(ev, playback.beatIndex);
  }
  const frozen = presentation?.isHitstopActive() ?? false;
  if (!frozen) {
    playback.beatElapsedMs += dtMs;
  }
  for (const [id, ms] of playback.flashEnemyMs.entries()) {
    const next = ms - dtMs;
    if (next <= 0) playback.flashEnemyMs.delete(id);
    else playback.flashEnemyMs.set(id, next);
  }

  const dur =
    ev.type === 'ram_dash' || ev.type === 'unit_slide' || ev.type === 'enemy_move' || ev.type === 'magnet_pull'
      ? 140
      : ev.type === 'laser_fire' || ev.type === 'shockwave'
        ? 165
        : 75;
  const t = Math.min(1, playback.beatElapsedMs / dur);
  const ease = 1 - (1 - t) * (1 - t);

  if (ev.type === 'ram_dash') {
    playback.playerPos = {
      x: ev.from.x + (ev.to.x - ev.from.x) * ease,
      y: ev.from.y + (ev.to.y - ev.from.y) * ease,
    };
  } else if (ev.type === 'unit_slide' || ev.type === 'enemy_move' || ev.type === 'magnet_pull') {
    playback.enemyPositions.set(ev.enemyId, {
      x: ev.from.x + (ev.to.x - ev.from.x) * ease,
      y: ev.from.y + (ev.to.y - ev.from.y) * ease,
    });
  }

  if (t >= 1) {
    playback.beatIndex += 1;
    playback.beatElapsedMs = 0;
    playback.triggeredCurrentBeat = false;
    if (playback.beatIndex >= playback.events.length) {
      finishPlayback();
      return { pullMode };
    }
  }
  return {
    isAnimating: true,
    playerPos: playback.playerPos,
    enemyPositions: playback.enemyPositions,
    hiddenEnemyIds: playback.hiddenEnemyIds,
    flashEnemyIds: new Set(playback.flashEnemyMs.keys()),
    playerFlash: playerFlashMs > 0,
    playerSquash,
    pullMode: false,
  };
}

let lastTs = performance.now();
function frame(now: number): void {
  const dtMs = Math.min(50, Math.max(0, now - lastTs));
  lastTs = now;
  const dt = dtMs / 1000;
  animTime += dt;
  presentation?.tick(dtMs);
  hullMeter.tick(dtMs);
  if (shake > 0.1) shake *= 0.85;
  if (flashAlpha > 0.01) flashAlpha *= 0.88;
  if (playerSquash > 0.01) playerSquash *= 0.84;
  if (playerFlashMs > 0) playerFlashMs = Math.max(0, playerFlashMs - dtMs);
  for (let i = pops.length - 1; i >= 0; i--) {
    pops[i]!.y -= dt * 30;
    pops[i]!.ttl -= dt;
    if (pops[i]!.ttl <= 0) pops.splice(i, 1);
  }
  for (let i = vfxList.length - 1; i >= 0; i--) {
    vfxList[i]!.ttl -= dt;
    if (vfxList[i]!.ttl <= 0) vfxList.splice(i, 1);
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i]!;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= 0.91;
    pt.vy *= 0.91;
    pt.ttl -= dt;
    if (pt.ttl <= 0) particles.splice(i, 1);
  }
  const overrides = stepPlayback(dtMs);
  const renderState = playback ? playback.startState : state;
  renderRailBoard(
    ctx,
    renderState,
    hoverPreview,
    hoverCell,
    pops,
    vfxList,
    particles,
    shake,
    flashAlpha,
    flashColor,
    animTime,
    overrides,
  );
  requestAnimationFrame(frame);
}

void createRailPresentationHost(
  {
    onShake: (px) => {
      shake = Math.min(12, shake + px);
    },
    onFlash: (intensity, color) => {
      flashAlpha = Math.max(flashAlpha, intensity * 0.36);
      flashColor = color;
    },
  },
  blindTest,
).then((host) => {
  presentation = host;
  if (blindTest) {
    telemetryWidget = mountBlindTestExportWidget(host.telemetry, {
      getExitState: () => {
        const s = playback ? playback.finalState : state;
        return { phase: s.phase, wave: s.wave, hull: s.hull, score: s.score };
      },
    });
  }
});

window.addEventListener('beforeunload', () => {
  telemetryWidget?.dispose();
  void presentation?.dispose();
});

syncHud();
requestAnimationFrame(frame);

import {
  mountBlindTestExportWidget,
  resolveBlindTestEnabled,
  type BlindTestExportWidgetHandle,
} from '@game-kit/plugin-telemetry';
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
} from './visual/boardRenderer';

const app = document.getElementById('app');
if (!app) throw new Error('Missing #app');

const params = new URLSearchParams(window.location.search);
const blindTest = resolveBlindTestEnabled(window.location.search);

let state: RailBreachState =
  params.get('repro') === 'climax' ? createClimaxReproState() : createInitialRailBreachState(101);
let hoverCell: GridPos | null = null;
let hoverPreview: ActionPreview | null = null;
let pullMode = false;
let shake = 0;
let flashAlpha = 0;
let flashColor = '#f0b429';
let animTime = 0;
const pops: FloatingPop[] = [];
const vfxList: ActiveVfx[] = [];
let presentation: RailPresentationHost | null = null;
let telemetryWidget: BlindTestExportWidgetHandle | null = null;

// Beat-by-beat playback state so actions never teleport in 1 frame
interface PlaybackState {
  readonly startState: RailBreachState;
  readonly finalState: RailBreachState;
  readonly events: readonly RailBreachEvent[];
  beatIndex: number;
  beatElapsedMs: number;
  readonly beatDurationMs: number;
  playerPos: { x: number; y: number };
  readonly enemyPositions: Map<number, { x: number; y: number }>;
  readonly hiddenEnemyIds: Set<number>;
  triggeredCurrentBeat: boolean;
}
let playback: PlaybackState | null = null;

app.innerHTML = `
  <style>
    *{box-sizing:border-box} body{margin:0;background:#1c2128;color:#f2f5f8;font-family:"Inter","Noto Sans SC",sans-serif;display:flex;justify-content:center;padding:16px}
    .shell{width:544px;background:#222933;border:2px solid #526072;border-radius:4px;padding:14px;box-shadow:0 12px 32px rgba(0,0,0,.45)}
    .top{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px}
    .title{font-weight:800;font-size:18px;letter-spacing:.5px}
    .badge{background:#313a46;border:1px solid #75869c;padding:3px 9px;border-radius:3px;font:700 12px "JetBrains Mono",monospace;color:#ffe07d}
    .bar{display:flex;gap:7px;align-items:center;margin-bottom:10px;flex-wrap:wrap}
    .stat{background:#1c2128;border:1px solid #526072;padding:5px 9px;border-radius:3px;font:700 13px "JetBrains Mono",monospace}
    .btn{background:#2d3643;color:#f2f5f8;border:2px solid #526072;border-radius:4px;padding:5px 10px;font:700 12px inherit;cursor:pointer}
    .btn:hover{border-color:#f0b429}
    .btn.ready{background:#f0b429;color:#1c2128;border-color:#ffe07d}
    .btn.active{background:#74c2f5;color:#1c2128;border-color:#f2f5f8}
    .btn.warn{border-color:#e6492d}
    canvas{display:block;margin:0 auto;border:2px solid #75869c;border-radius:3px;cursor:pointer}
    .status{margin-top:9px;padding:7px 10px;background:#1c2128;border:1px solid #526072;border-radius:3px;font:700 13px "Inter","Noto Sans SC",sans-serif;color:#ffe07d;min-height:34px;display:flex;align-items:center;justify-content:space-between}
    .legend{margin-top:7px;display:flex;justify-content:space-between;gap:8px;font-size:12px;color:#b9c5d3}
    .legend span{background:#1c2128;border:1px solid #3c4858;padding:3px 7px;border-radius:3px}
    .banner{margin-top:8px;padding:9px 11px;border-radius:3px;font-weight:700;font-size:13px;display:none}
    .banner.won{display:block;background:rgba(58,154,217,.22);border:1px solid #74c2f5;color:#f2f5f8}
    .banner.lost{display:block;background:rgba(230,73,45,.22);border:1px solid #ff7a59;color:#f2f5f8}
  </style>
  <div class="shell">
    <div class="top">
      <div class="title">折轨破阵 · Rail Breach</div>
      <span class="badge" id="wave-badge">波次 1/3</span>
    </div>
    <div class="bar" id="hud-bar">
      <div class="stat" id="hull-stat">装甲 6/6</div>
      <div class="stat" id="score-stat">得分 0</div>
      <button class="btn" id="btn-pull" type="button" style="display:none">⚡ 磁吸牵引</button>
      <button class="btn" id="btn-climax" type="button">高潮残局</button>
      <button class="btn" id="btn-mute" type="button">音效</button>
      <button class="btn warn" id="btn-restart" type="button">重开</button>
    </div>
    <canvas id="board" width="${BOARD_PX}" height="${BOARD_PX}"></canvas>
    <div class="status">
      <span id="preview-text">点发光敌人【撞飞连撞】 · 点蓝点【移动躲避】</span>
      <span id="danger-badge" style="color:#ff7a59"></span>
    </div>
    <div class="legend">
      <span>■ 推土：撞墙/连撞即死</span>
      <span>⬡ 护盾：撞击爆 3×3 震荡</span>
      <span>◆ 激光：红线敌我不分</span>
    </div>
    <div class="banner" id="end-banner"></div>
  </div>
`;

const canvas = document.getElementById('board') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const waveBadge = document.getElementById('wave-badge')!;
const hullStat = document.getElementById('hull-stat')!;
const scoreStat = document.getElementById('score-stat')!;
const previewText = document.getElementById('preview-text')!;
const dangerBadge = document.getElementById('danger-badge')!;
const endBanner = document.getElementById('end-banner')!;
const btnPull = document.getElementById('btn-pull') as HTMLButtonElement;
const btnClimax = document.getElementById('btn-climax')!;
const btnMute = document.getElementById('btn-mute')!;
const btnRestart = document.getElementById('btn-restart')!;
const hudBar = document.getElementById('hud-bar')!;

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
  // Also allow clicking any cell behind a rammable enemy along that same ray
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
  hullStat.textContent = `装甲 ${state.hull}/${state.maxHull}`;
  scoreStat.textContent = `得分 ${state.score}`;

  // Hide Magnet Pull until charged so Turn 1 stays zero-clutter
  if (state.magnetCharge >= 2) {
    btnPull.style.display = 'inline-block';
    btnPull.className = pullMode ? 'btn active' : 'btn ready';
    btnPull.textContent = pullMode ? '点击敌人拉近1格' : `⚡ 磁吸牵引(${state.magnetCharge})`;
  } else {
    btnPull.style.display = 'none';
    pullMode = false;
  }

  dangerBadge.textContent = aff.playerInDanger ? '⚠ 当前在敌方火力内' : '';
  if (!hoverPreview) {
    previewText.textContent = pullMode
      ? '点击高亮蓝框敌人，将其拉近 1 格（不消耗回合）'
      : '点发光敌人【撞飞连撞】 · 点蓝点【移动躲避】';
  }

  endBanner.className = state.phase === 'won' ? 'banner won' : state.phase === 'lost' ? 'banner lost' : 'banner';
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
  if (ev.type === 'collision') {
    const c = cellCenter(ev.at);
    const label =
      ev.cause === 'wall'
        ? `撞墙 -${ev.dmg}`
        : ev.cause === 'ricochet'
          ? `连撞 -${ev.dmg}`
          : ev.cause === 'laser_ff'
            ? `友伤 -${ev.dmg}`
            : `-${ev.dmg}`;
    pops.push({ x: c.cx, y: c.cy - 14, text: label, color: '#ffe07d', ttl: 0.85 });
  } else if (ev.type === 'enemy_killed') {
    playback?.hiddenEnemyIds.add(ev.id);
    const c = cellCenter(ev.at);
    pops.push({
      x: c.cx,
      y: c.cy - 30,
      text: ev.cause === 'laser_ff' ? '激光友伤击破!' : '击破!',
      color: '#ff7a59',
      ttl: 0.95,
    });
  } else if (ev.type === 'shockwave') {
    vfxList.push({ kind: 'shockwave', from: ev.at, ttl: 0.34, maxTtl: 0.34 });
    const c = cellCenter(ev.at);
    pops.push({ x: c.cx, y: c.cy - 22, text: '3×3 震荡波!', color: '#74c2f5', ttl: 0.9 });
  } else if (ev.type === 'laser_fire') {
    vfxList.push({ kind: 'laser', from: ev.from, cells: ev.cells, ttl: 0.32, maxTtl: 0.32 });
  } else if (ev.type === 'player_hit') {
    const c = cellCenter(ev.at);
    pops.push({ x: c.cx, y: c.cy - 24, text: `装甲 -${ev.dmg}`, color: '#ff7a59', ttl: 0.95 });
  }
}

function executeAction(action: RailBreachAction): void {
  if (playback) finishPlayback();
  const prevState = state;
  const out = applyRailBreachAction(prevState, action);
  if (out.state === prevState) return;
  pullMode = false;
  hoverPreview = null;
  presentation?.telemetry.record(action.kind, `wave_${prevState.wave}`, action.kind === 'ram' ? 'core' : undefined);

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
    beatDurationMs: 135,
    playerPos: { x: prevState.playerX, y: prevState.playerY },
    enemyPositions,
    hiddenEnemyIds: new Set<number>(),
    triggeredCurrentBeat: false,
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

btnPull.addEventListener('click', () => {
  if (playback) finishPlayback();
  if (state.magnetCharge >= 2) {
    pullMode = !pullMode;
    syncHud();
  }
});
btnClimax.addEventListener('click', () => {
  playback = null;
  state = createClimaxReproState();
  pullMode = false;
  hoverPreview = null;
  syncHud();
});
btnRestart.addEventListener('click', () => {
  playback = null;
  state = createInitialRailBreachState(101);
  pullMode = false;
  hoverPreview = null;
  syncHud();
});
btnMute.addEventListener('click', () => {
  const muted = presentation?.toggleMute() ?? false;
  btnMute.textContent = muted ? '静音' : '音效';
});

(window as unknown as { __getFrameMeta?: () => unknown }).__getFrameMeta = () => {
  const r = canvas.getBoundingClientRect();
  const sx = r.width / BOARD_PX;
  const sy = r.height / BOARD_PX;
  const hr = hudBar.getBoundingClientRect();
  return {
    preset: 'tactical-high-contrast',
    phase: state.phase,
    wave: state.wave,
    hull: state.hull,
    entities: [
      { id: 'player', role: 'player', bbox: { x: r.left + state.playerX * CELL_PX * sx, y: r.top + state.playerY * CELL_PX * sy, width: CELL_PX * sx, height: CELL_PX * sy } },
      ...state.enemies.map((e) => ({
        id: `${e.role}_${e.id}`,
        role: 'enemy',
        bbox: { x: r.left + e.x * CELL_PX * sx, y: r.top + e.y * CELL_PX * sy, width: CELL_PX * sx, height: CELL_PX * sy },
      })),
    ],
    hud: [{ id: 'hud_bar', bbox: { x: hr.left, y: hr.top, width: hr.width, height: hr.height } }],
  };
};

function stepPlayback(dtMs: number): RenderOverrides {
  if (!playback) return { pullMode };
  const ev = playback.events[playback.beatIndex];
  if (!ev) {
    finishPlayback();
    return { pullMode };
  }
  if (!playback.triggeredCurrentBeat) {
    playback.triggeredCurrentBeat = true;
    triggerBeatFx(ev, playback.beatIndex);
  }
  playback.beatElapsedMs += dtMs;
  const dur =
    ev.type === 'ram_dash' || ev.type === 'unit_slide' || ev.type === 'enemy_move' || ev.type === 'magnet_pull'
      ? 145
      : ev.type === 'laser_fire' || ev.type === 'shockwave'
        ? 160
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
  if (shake > 0.1) shake *= 0.85;
  if (flashAlpha > 0.01) flashAlpha *= 0.88;
  for (let i = pops.length - 1; i >= 0; i--) {
    pops[i]!.y -= dt * 30;
    pops[i]!.ttl -= dt;
    if (pops[i]!.ttl <= 0) pops.splice(i, 1);
  }
  for (let i = vfxList.length - 1; i >= 0; i--) {
    vfxList[i]!.ttl -= dt;
    if (vfxList[i]!.ttl <= 0) vfxList.splice(i, 1);
  }
  const overrides = stepPlayback(dtMs);
  const renderState = playback ? playback.startState : state;
  renderRailBoard(ctx, renderState, hoverPreview, hoverCell, pops, vfxList, shake, flashAlpha, flashColor, animTime, overrides);
  requestAnimationFrame(frame);
}

void createRailPresentationHost(
  {
    onShake: (px) => { shake = Math.min(12, shake + px); },
    onFlash: (intensity, color) => { flashAlpha = Math.max(flashAlpha, intensity * 0.4); flashColor = color; },
  },
  blindTest,
).then((host) => {
  presentation = host;
  if (blindTest) {
    telemetryWidget = mountBlindTestExportWidget(host.telemetry, {
      getExitState: () => ({ phase: state.phase, wave: state.wave, hull: state.hull, score: state.score }),
    });
  }
});

window.addEventListener('beforeunload', () => {
  telemetryWidget?.dispose();
  void presentation?.dispose();
});

syncHud();
requestAnimationFrame(frame);

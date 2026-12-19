import {
  mountBlindTestExportWidget,
  resolveBlindTestEnabled,
  type BlindTestExportWidgetHandle,
} from '@game-kit/plugin-telemetry';
import {
  applyRailBreachV1Action,
  createClimaxReproStateV1,
  createInitialRailBreachV1State,
  previewRailBreachV1Action,
} from './core/railBreachV1';
import { GRID_SIZE, type ActionPreviewV1, type Dir, type GridPos, type RailBreachV1Action, type RailBreachV1State } from './core/types';
import { createV1PresentationHost, type V1PresentationHost } from './presentation/audioFeelHost';
import { BOARD_PX, CELL_PX, cellCenter, renderV1Board, type FloatingPop } from './visual/boardRenderer';

const app = document.getElementById('app');
if (!app) throw new Error('Missing #app');

const params = new URLSearchParams(window.location.search);
const blindTest = resolveBlindTestEnabled(window.location.search);

let state: RailBreachV1State = params.get('repro') === 'climax' ? createClimaxReproStateV1() : createInitialRailBreachV1State(101);
let hoverCell: GridPos | null = null;
let hoverPreview: ActionPreviewV1 | null = null;
let pullMode = false;
let shake = 0;
let flashAlpha = 0;
let flashColor = '#f0b429';
const pops: FloatingPop[] = [];
let presentation: V1PresentationHost | null = null;
let telemetryWidget: BlindTestExportWidgetHandle | null = null;

app.innerHTML = `
  <style>
    *{box-sizing:border-box} body{margin:0;background:#1c2128;color:#f2f5f8;font-family:"Inter","Noto Sans SC",sans-serif;display:flex;justify-content:center;padding:16px}
    .shell{width:540px;background:#222933;border:2px solid #526072;border-radius:4px;padding:14px;box-shadow:0 12px 32px rgba(0,0,0,.45)}
    .top{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px}
    .title{font-weight:800;font-size:17px;letter-spacing:.5px}
    .badge{background:#313a46;border:1px solid #75869c;padding:3px 8px;border-radius:3px;font:700 12px "JetBrains Mono",monospace;color:#ffe07d}
    .bar{display:flex;gap:8px;align-items:center;margin-bottom:10px;flex-wrap:wrap}
    .stat{background:#1c2128;border:1px solid #526072;padding:5px 9px;border-radius:3px;font:700 13px "JetBrains Mono",monospace}
    .btn{background:#2d3643;color:#f2f5f8;border:2px solid #526072;border-radius:4px;padding:6px 10px;font:700 12px inherit;cursor:pointer}
    .btn:hover{border-color:#f0b429}
    .btn.active{background:#f0b429;color:#1c2128;border-color:#ffe07d}
    .btn.warn{border-color:#e6492d}
    canvas{display:block;margin:0 auto;border:2px solid #75869c;border-radius:3px;cursor:crosshair}
    .hint{margin-top:8px;font-size:12px;color:#b9c5d3;display:flex;justify-content:space-between}
    .banner{margin-top:8px;padding:8px 10px;border-radius:3px;font-weight:700;font-size:13px;display:none}
    .banner.won{display:block;background:rgba(58,154,217,.22);border:1px solid #74c2f5;color:#f2f5f8}
    .banner.lost{display:block;background:rgba(230,73,45,.22);border:1px solid #ff7a59;color:#f2f5f8}
  </style>
  <div class="shell">
    <div class="top">
      <div class="title">折轨破阵 V1：撞击传导</div>
      <span class="badge" id="wave-badge">波次 1/3</span>
    </div>
    <div class="bar" id="hud-bar">
      <div class="stat" id="hull-stat">装甲 6/6</div>
      <div class="stat" id="score-stat">得分 0</div>
      <div class="stat" id="mag-stat">磁能 0/2</div>
      <button class="btn" id="btn-pull" type="button">磁吸牵引</button>
      <button class="btn" id="btn-climax" type="button">高潮残局</button>
      <button class="btn" id="btn-mute" type="button">音效</button>
      <button class="btn warn" id="btn-restart" type="button">重开</button>
    </div>
    <canvas id="board" width="${BOARD_PX}" height="${BOARD_PX}"></canvas>
    <div class="hint">
      <span id="preview-text">悬停同行/列格子预演冲撞弹射，点击执行</span>
      <span>红虚线 = 激光友伤线</span>
    </div>
    <div class="banner" id="end-banner"></div>
  </div>
`;

const canvas = document.getElementById('board') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const waveBadge = document.getElementById('wave-badge')!;
const hullStat = document.getElementById('hull-stat')!;
const scoreStat = document.getElementById('score-stat')!;
const magStat = document.getElementById('mag-stat')!;
const previewText = document.getElementById('preview-text')!;
const endBanner = document.getElementById('end-banner')!;
const btnPull = document.getElementById('btn-pull') as HTMLButtonElement;
const btnClimax = document.getElementById('btn-climax')!;
const btnMute = document.getElementById('btn-mute')!;
const btnRestart = document.getElementById('btn-restart')!;
const hudBar = document.getElementById('hud-bar')!;

function actionForCell(cell: GridPos): RailBreachV1Action | null {
  if (state.phase !== 'play') return null;
  const enemy = state.enemies.find((e) => e.x === cell.x && e.y === cell.y);
  if (pullMode && enemy && state.magnetCharge >= 2) {
    return { kind: 'pull', enemyId: enemy.id };
  }
  if (cell.x === state.playerX && cell.y === state.playerY) {
    return { kind: 'end_turn' };
  }
  if (cell.x === state.playerX || cell.y === state.playerY) {
    const dir: Dir =
      cell.x > state.playerX ? 'right' : cell.x < state.playerX ? 'left' : cell.y > state.playerY ? 'down' : 'up';
    const ramAction: RailBreachV1Action = { kind: 'ram', dir };
    if (enemy || previewRailBreachV1Action(state, ramAction).legal && state.enemies.some((e) =>
      (dir === 'right' && e.y === state.playerY && e.x > state.playerX && e.x <= cell.x) ||
      (dir === 'left' && e.y === state.playerY && e.x < state.playerX && e.x >= cell.x) ||
      (dir === 'down' && e.x === state.playerX && e.y > state.playerY && e.y <= cell.y) ||
      (dir === 'up' && e.x === state.playerX && e.y < state.playerY && e.y >= cell.y),
    )) {
      return ramAction;
    }
    const dist = Math.abs(cell.x - state.playerX) + Math.abs(cell.y - state.playerY);
    if (!enemy && dist >= 1 && dist <= 2) {
      return { kind: 'reposition', x: cell.x, y: cell.y };
    }
    if (previewRailBreachV1Action(state, ramAction).legal) return ramAction;
  }
  return null;
}

function syncHud(): void {
  waveBadge.textContent = `波次 ${state.wave}/3`;
  hullStat.textContent = `装甲 ${state.hull}/${state.maxHull}`;
  scoreStat.textContent = `得分 ${state.score}`;
  magStat.textContent = `磁能 ${state.magnetCharge}/2`;
  btnPull.disabled = state.magnetCharge < 2;
  btnPull.classList.toggle('active', pullMode && state.magnetCharge >= 2);
  endBanner.className = state.phase === 'won' ? 'banner won' : state.phase === 'lost' ? 'banner lost' : 'banner';
  endBanner.textContent =
    state.phase === 'won'
      ? `胜利！总分 ${state.score}（友伤击杀 ${state.friendlyFireKills}，弹射击杀 ${state.ricochetKills}）`
      : state.phase === 'lost'
        ? `装甲击穿，波次 ${state.wave} 战败`
        : '';
}

function executeAction(action: RailBreachV1Action): void {
  const out = applyRailBreachV1Action(state, action);
  if (out.state === state) return;
  state = out.state;
  pullMode = false;
  presentation?.telemetry.record(action.kind, `wave_${state.wave}`, action.kind === 'ram' ? 'core' : undefined);
  presentation?.dispatchEvents(out.events);
  for (const ev of out.events) {
    if (ev.type === 'collision') {
      const c = cellCenter(ev.at);
      pops.push({ x: c.cx, y: c.cy - 12, text: `-${ev.dmg}`, color: '#ffe07d', ttl: 0.75 });
    } else if (ev.type === 'enemy_killed') {
      const c = cellCenter(ev.at);
      pops.push({ x: c.cx, y: c.cy - 26, text: ev.cause === 'laser_ff' ? '友伤击杀!' : '击破!', color: '#ff7a59', ttl: 0.9 });
    }
  }
  hoverPreview = hoverCell ? (actionForCell(hoverCell) ? previewRailBreachV1Action(state, actionForCell(hoverCell)!) : null) : null;
  syncHud();
}

canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  const gx = Math.floor(((e.clientX - r.left) / r.width) * GRID_SIZE);
  const gy = Math.floor(((e.clientY - r.top) / r.height) * GRID_SIZE);
  if (gx >= 0 && gx < GRID_SIZE && gy >= 0 && gy < GRID_SIZE) {
    hoverCell = { x: gx, y: gy };
    const act = actionForCell(hoverCell);
    hoverPreview = act ? previewRailBreachV1Action(state, act) : null;
    if (hoverPreview && hoverPreview.legal) {
      previewText.textContent = `预演：击杀 ${hoverPreview.killedIds.length}，连锁 ${hoverPreview.chainCount}，受击 ${hoverPreview.hullDelta < 0 ? hoverPreview.hullDelta : 0}`;
    } else {
      previewText.textContent = '悬停同行/列格子预演冲撞弹射，点击执行';
    }
  }
});

canvas.addEventListener('pointerleave', () => {
  hoverCell = null;
  hoverPreview = null;
});

canvas.addEventListener('click', () => {
  if (!hoverCell) return;
  const act = actionForCell(hoverCell);
  if (act) executeAction(act);
});

btnPull.addEventListener('click', () => {
  if (state.magnetCharge >= 2) {
    pullMode = !pullMode;
    syncHud();
  }
});
btnClimax.addEventListener('click', () => {
  state = createClimaxReproStateV1();
  pullMode = false;
  hoverPreview = null;
  syncHud();
});
btnRestart.addEventListener('click', () => {
  state = createInitialRailBreachV1State(101);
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

let lastTs = performance.now();
function frame(now: number): void {
  const dtMs = Math.min(50, Math.max(0, now - lastTs));
  lastTs = now;
  const dt = dtMs / 1000;
  presentation?.tick(dtMs);
  if (shake > 0.1) shake *= 0.85;
  if (flashAlpha > 0.01) flashAlpha *= 0.88;
  for (let i = pops.length - 1; i >= 0; i--) {
    pops[i]!.y -= dt * 28;
    pops[i]!.ttl -= dt;
    if (pops[i]!.ttl <= 0) pops.splice(i, 1);
  }
  renderV1Board(ctx, state, hoverPreview, hoverCell, pops, shake, flashAlpha, flashColor);
  requestAnimationFrame(frame);
}

void createV1PresentationHost(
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

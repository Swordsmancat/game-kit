import {
  mountBlindTestExportWidget,
  resolveBlindTestEnabled,
  type BlindTestExportWidgetHandle,
} from '@game-kit/plugin-telemetry';
import {
  applyRailBreachV2Action,
  canStrikeTarget,
  createClimaxReproStateV2,
  createInitialRailBreachV2State,
  heatMultiplier,
  predictEndTurnHullLoss,
  previewRailBreachV2Action,
} from './core/railBreachV2';
import { GRID_SIZE, MAX_OVERHEAT, type ActionPreviewV2, type GridPos, type RailBreachV2Action, type RailBreachV2State } from './core/types';
import { createV2PresentationHost, type V2PresentationHost } from './presentation/audioFeelHost';
import { BOARD_PX, CELL_PX, cellCenter, renderV2Board, type FloatingPop } from './visual/boardRenderer';

const app = document.getElementById('app');
if (!app) throw new Error('Missing #app');

const params = new URLSearchParams(window.location.search);
const blindTest = resolveBlindTestEnabled(window.location.search);

let state: RailBreachV2State = params.get('repro') === 'climax' ? createClimaxReproStateV2() : createInitialRailBreachV2State(202);
let hoverCell: GridPos | null = null;
let hoverPreview: ActionPreviewV2 | null = null;
let shake = 0;
let flashAlpha = 0;
let flashColor = '#f0b429';
const pops: FloatingPop[] = [];
let presentation: V2PresentationHost | null = null;
let telemetryWidget: BlindTestExportWidgetHandle | null = null;

app.innerHTML = `
  <style>
    *{box-sizing:border-box} body{margin:0;background:#1c2128;color:#f2f5f8;font-family:"Inter","Noto Sans SC",sans-serif;display:flex;justify-content:center;padding:16px}
    .shell{width:540px;background:#222933;border:2px solid #526072;border-radius:4px;padding:14px;box-shadow:0 12px 32px rgba(0,0,0,.45)}
    .top{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
    .title{font-weight:800;font-size:17px}
    .badge{background:#313a46;border:1px solid #75869c;padding:3px 8px;border-radius:3px;font:700 12px "JetBrains Mono",monospace;color:#ffe07d}
    .bar{display:flex;gap:8px;align-items:center;margin-bottom:8px;flex-wrap:wrap}
    .stat{background:#1c2128;border:1px solid #526072;padding:5px 9px;border-radius:3px;font:700 13px "JetBrains Mono",monospace}
    .stat.hot{border-color:#e6492d;color:#ff7a59}
    .btn{background:#2d3643;color:#f2f5f8;border:2px solid #526072;border-radius:4px;padding:6px 10px;font:700 12px inherit;cursor:pointer}
    .btn:hover{border-color:#f0b429}
    .btn.cool{border-color:#74c2f5}
    .btn.warn{border-color:#e6492d}
    canvas{display:block;margin:0 auto;border:2px solid #75869c;border-radius:3px;cursor:crosshair}
    .hint{margin-top:8px;font-size:12px;color:#b9c5d3;display:flex;justify-content:space-between}
    .banner{margin-top:8px;padding:8px 10px;border-radius:3px;font-weight:700;font-size:13px;display:none}
    .banner.won{display:block;background:rgba(58,154,217,.22);border:1px solid #74c2f5}
    .banner.lost{display:block;background:rgba(230,73,45,.22);border:1px solid #ff7a59}
  </style>
  <div class="shell">
    <div class="top">
      <div class="title">折轨破阵 V2：过热透支</div>
      <span class="badge" id="wave-badge">波次 1/3</span>
    </div>
    <div class="bar" id="hud-bar">
      <div class="stat" id="hull-stat">装甲 6/6</div>
      <div class="stat" id="heat-stat">过热 0/4 (1x)</div>
      <div class="stat" id="score-stat">得分 0</div>
      <button class="btn cool" id="btn-vent" type="button">泄压结束(-2热)</button>
      <button class="btn" id="btn-end" type="button">结束回合</button>
      <button class="btn" id="btn-climax" type="button">高潮残局</button>
      <button class="btn" id="btn-mute" type="button">音效</button>
      <button class="btn warn" id="btn-restart" type="button">重开</button>
    </div>
    <canvas id="board" width="${BOARD_PX}" height="${BOARD_PX}"></canvas>
    <div class="hint">
      <span id="preview-text">点击射程内敌人连续追加过热打击，或点击同行/列空格冲刺增幅</span>
      <span id="risk-text">结束预计受击 0</span>
    </div>
    <div class="banner" id="end-banner"></div>
  </div>
`;

const canvas = document.getElementById('board') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const waveBadge = document.getElementById('wave-badge')!;
const hullStat = document.getElementById('hull-stat')!;
const heatStat = document.getElementById('heat-stat')!;
const scoreStat = document.getElementById('score-stat')!;
const previewText = document.getElementById('preview-text')!;
const riskText = document.getElementById('risk-text')!;
const endBanner = document.getElementById('end-banner')!;
const btnVent = document.getElementById('btn-vent') as HTMLButtonElement;
const btnEnd = document.getElementById('btn-end')!;
const btnClimax = document.getElementById('btn-climax')!;
const btnMute = document.getElementById('btn-mute')!;
const btnRestart = document.getElementById('btn-restart')!;
const hudBar = document.getElementById('hud-bar')!;

function actionForCell(cell: GridPos): RailBreachV2Action | null {
  if (state.phase !== 'play') return null;
  const enemy = state.enemies.find((e) => e.x === cell.x && e.y === cell.y);
  if (enemy && canStrikeTarget({ x: state.playerX, y: state.playerY }, { x: enemy.x, y: enemy.y })) {
    return { kind: 'strike', enemyId: enemy.id };
  }
  const dist = Math.abs(cell.x - state.playerX) + Math.abs(cell.y - state.playerY);
  if (!enemy && (cell.x === state.playerX || cell.y === state.playerY) && dist >= 1 && dist <= 2) {
    return { kind: 'dash', x: cell.x, y: cell.y };
  }
  return null;
}

function syncHud(): void {
  waveBadge.textContent = `波次 ${state.wave}/3`;
  hullStat.textContent = `装甲 ${state.hull}/${state.maxHull}`;
  heatStat.textContent = `过热 ${state.overheat}/${MAX_OVERHEAT} (${heatMultiplier(state.overheat)}x)`;
  heatStat.classList.toggle('hot', state.overheat >= 3);
  scoreStat.textContent = `得分 ${state.score}`;
  btnVent.disabled = state.overheat <= 0 || state.phase !== 'play';
  riskText.textContent = `结束预计受击 -${predictEndTurnHullLoss(state)}`;
  endBanner.className = state.phase === 'won' ? 'banner won' : state.phase === 'lost' ? 'banner lost' : 'banner';
  endBanner.textContent =
    state.phase === 'won'
      ? `胜利！总分 ${state.score}（自动泄压 ${state.autoVentCount} 次，最高过热 ${state.peakOverheat}）`
      : state.phase === 'lost'
        ? `过热反噬击穿装甲，波次 ${state.wave} 战败`
        : '';
}

function executeAction(action: RailBreachV2Action): void {
  const out = applyRailBreachV2Action(state, action);
  if (out.state === state) return;
  state = out.state;
  presentation?.telemetry.record(action.kind, `wave_${state.wave}`, action.kind === 'strike' ? 'core' : undefined);
  presentation?.dispatchEvents(out.events);
  for (const ev of out.events) {
    if (ev.type === 'strike' || ev.type === 'relay_arc') {
      const c = cellCenter(ev.to);
      pops.push({ x: c.cx, y: c.cy - 12, text: `-${ev.dmg}`, color: '#ffe07d', ttl: 0.75 });
    } else if (ev.type === 'auto_vent') {
      const c = cellCenter({ x: state.playerX, y: state.playerY });
      pops.push({ x: c.cx, y: c.cy - 28, text: '自动泄压 +1甲!', color: '#74c2f5', ttl: 1.0 });
    }
  }
  hoverPreview = hoverCell ? (actionForCell(hoverCell) ? previewRailBreachV2Action(state, actionForCell(hoverCell)!) : null) : null;
  syncHud();
}

canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  const gx = Math.floor(((e.clientX - r.left) / r.width) * GRID_SIZE);
  const gy = Math.floor(((e.clientY - r.top) / r.height) * GRID_SIZE);
  if (gx >= 0 && gx < GRID_SIZE && gy >= 0 && gy < GRID_SIZE) {
    hoverCell = { x: gx, y: gy };
    const act = actionForCell(hoverCell);
    hoverPreview = act ? previewRailBreachV2Action(state, act) : null;
    if (hoverPreview && hoverPreview.legal) {
      previewText.textContent = `预演：过热→${hoverPreview.nextOverheat}(${hoverPreview.nextMultiplier}x)，击杀 ${hoverPreview.killedIds.length}${hoverPreview.autoVentTriggered ? '，触发自动泄压!' : ''}`;
    } else {
      previewText.textContent = '点击射程内敌人连续追加过热打击，或点击同行/列空格冲刺增幅';
    }
  }
});
canvas.addEventListener('pointerleave', () => { hoverCell = null; hoverPreview = null; });
canvas.addEventListener('click', () => {
  if (!hoverCell) return;
  const act = actionForCell(hoverCell);
  if (act) executeAction(act);
});

btnVent.addEventListener('click', () => executeAction({ kind: 'vent' }));
btnEnd.addEventListener('click', () => executeAction({ kind: 'end_turn' }));
btnClimax.addEventListener('click', () => { state = createClimaxReproStateV2(); hoverPreview = null; syncHud(); });
btnRestart.addEventListener('click', () => { state = createInitialRailBreachV2State(202); hoverPreview = null; syncHud(); });
btnMute.addEventListener('click', () => { const muted = presentation?.toggleMute() ?? false; btnMute.textContent = muted ? '静音' : '音效'; });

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
      ...state.enemies.map((e) => ({ id: `${e.role}_${e.id}`, role: 'enemy', bbox: { x: r.left + e.x * CELL_PX * sx, y: r.top + e.y * CELL_PX * sy, width: CELL_PX * sx, height: CELL_PX * sy } })),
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
  renderV2Board(ctx, state, hoverPreview, hoverCell, pops, shake, flashAlpha, flashColor);
  requestAnimationFrame(frame);
}

void createV2PresentationHost(
  { onShake: (px) => { shake = Math.min(12, shake + px); }, onFlash: (i, c) => { flashAlpha = Math.max(flashAlpha, i * 0.4); flashColor = c; } },
  blindTest,
).then((host) => {
  presentation = host;
  if (blindTest) {
    telemetryWidget = mountBlindTestExportWidget(host.telemetry, {
      getExitState: () => ({ phase: state.phase, wave: state.wave, hull: state.hull, overheat: state.overheat, score: state.score }),
    });
  }
});

window.addEventListener('beforeunload', () => { telemetryWidget?.dispose(); void presentation?.dispose(); });
syncHud();
requestAnimationFrame(frame);

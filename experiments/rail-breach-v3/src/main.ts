import {
  mountBlindTestExportWidget,
  resolveBlindTestEnabled,
  type BlindTestExportWidgetHandle,
} from '@game-kit/plugin-telemetry';
import {
  applyRailBreachV3Action,
  createClimaxReproStateV3,
  createInitialRailBreachV3State,
  previewRailBreachV3Action,
} from './core/railBreachV3';
import { GRID_SIZE, type ActionPreviewV3, type GridPos, type RailBreachV3Action, type RailBreachV3State } from './core/types';
import { createV3PresentationHost, type V3PresentationHost } from './presentation/audioFeelHost';
import { BOARD_PX, CELL_PX, cellCenter, renderV3Board, type FloatingPop } from './visual/boardRenderer';

const app = document.getElementById('app');
if (!app) throw new Error('Missing #app');

const params = new URLSearchParams(window.location.search);
const blindTest = resolveBlindTestEnabled(window.location.search);

let state: RailBreachV3State = params.get('repro') === 'climax' ? createClimaxReproStateV3() : createInitialRailBreachV3State(303);
let selectedSlot: number | null = null;
let hoverCell: GridPos | null = null;
let activePreview: ActionPreviewV3 | null = null;
let shake = 0;
let flashAlpha = 0;
let flashColor = '#f0b429';
const pops: FloatingPop[] = [];
let presentation: V3PresentationHost | null = null;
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
    .btn{background:#2d3643;color:#f2f5f8;border:2px solid #526072;border-radius:4px;padding:6px 10px;font:700 12px inherit;cursor:pointer}
    .btn:hover{border-color:#f0b429}
    .btn.exec{background:#f0b429;color:#1c2128;border-color:#ffe07d}
    .btn.warn{border-color:#e6492d}
    .track{display:flex;gap:6px;margin-bottom:10px;padding:8px;background:#1c2128;border:1px solid #526072;border-radius:4px}
    .slot{flex:1;background:#2d3643;border:2px solid #526072;border-radius:4px;padding:6px 4px;text-align:center;cursor:pointer;font:700 12px "JetBrains Mono",monospace;color:#f2f5f8}
    .slot:hover{border-color:#f0b429}
    .slot.sel{border-color:#74c2f5;background:#313a46}
    canvas{display:block;margin:0 auto;border:2px solid #75869c;border-radius:3px;cursor:crosshair}
    .hint{margin-top:8px;font-size:12px;color:#b9c5d3;display:flex;justify-content:space-between}
    .banner{margin-top:8px;padding:8px 10px;border-radius:3px;font-weight:700;font-size:13px;display:none}
    .banner.won{display:block;background:rgba(58,154,217,.22);border:1px solid #74c2f5}
    .banner.lost{display:block;background:rgba(230,73,45,.22);border:1px solid #ff7a59}
  </style>
  <div class="shell">
    <div class="top">
      <div class="title">折轨破阵 V3：时序插队</div>
      <span class="badge" id="wave-badge">波次 1/3</span>
    </div>
    <div class="bar" id="hud-bar">
      <div class="stat" id="hull-stat">装甲 6/6</div>
      <div class="stat" id="edit-stat">改写 2</div>
      <div class="stat" id="score-stat">得分 0</div>
      <button class="btn exec" id="btn-exec" type="button">执行行动轨 [Space]</button>
      <button class="btn" id="btn-climax" type="button">高潮残局</button>
      <button class="btn" id="btn-mute" type="button">音效</button>
      <button class="btn warn" id="btn-restart" type="button">重开</button>
    </div>
    <div class="track" id="timeline-track"></div>
    <canvas id="board" width="${BOARD_PX}" height="${BOARD_PX}"></canvas>
    <div class="hint">
      <span id="preview-text">点两个轨道槽位互换顺序，或点相邻格走位，再执行行动轨</span>
      <span id="exec-summary">预计击杀 0</span>
    </div>
    <div class="banner" id="end-banner"></div>
  </div>
`;

const canvas = document.getElementById('board') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const waveBadge = document.getElementById('wave-badge')!;
const hullStat = document.getElementById('hull-stat')!;
const editStat = document.getElementById('edit-stat')!;
const scoreStat = document.getElementById('score-stat')!;
const trackEl = document.getElementById('timeline-track')!;
const previewText = document.getElementById('preview-text')!;
const execSummary = document.getElementById('exec-summary')!;
const endBanner = document.getElementById('end-banner')!;
const btnExec = document.getElementById('btn-exec')!;
const btnClimax = document.getElementById('btn-climax')!;
const btnMute = document.getElementById('btn-mute')!;
const btnRestart = document.getElementById('btn-restart')!;
const hudBar = document.getElementById('hud-bar')!;

function roleName(role: string): string {
  return role === 'bomber' ? '自爆' : role === 'laser' ? '激光' : role === 'anchor' ? '锁序' : '推土';
}

function renderTrack(): void {
  trackEl.innerHTML = state.timeline
    .map((id, idx) => {
      const u = state.enemies.find((e) => e.id === id);
      if (!u) return '';
      const sel = selectedSlot === idx ? 'sel' : '';
      return `<button type="button" class="slot ${sel}" data-slot="${idx}">#${idx + 1} ${roleName(u.role)}</button>`;
    })
    .join('');

  trackEl.querySelectorAll<HTMLButtonElement>('[data-slot]').forEach((btn) => {
    const idx = Number(btn.dataset.slot);
    btn.addEventListener('pointerenter', () => {
      if (selectedSlot !== null && selectedSlot !== idx && state.chronoEditsLeft > 0) {
        activePreview = previewRailBreachV3Action(state, { kind: 'swap_slots', indexA: selectedSlot, indexB: idx });
        previewText.textContent = `预演互换 #${selectedSlot + 1}↔#${idx + 1}：击杀 ${activePreview.killedIds.length}，受击 ${activePreview.playerHullDelta < 0 ? activePreview.playerHullDelta : 0}`;
      }
    });
    btn.addEventListener('pointerleave', () => {
      activePreview = previewRailBreachV3Action(state, { kind: 'execute_timeline' });
    });
    btn.addEventListener('click', () => {
      if (state.phase !== 'play' || state.chronoEditsLeft <= 0) return;
      if (selectedSlot === null) {
        selectedSlot = idx;
        renderTrack();
      } else if (selectedSlot === idx) {
        selectedSlot = null;
        renderTrack();
      } else {
        const a = selectedSlot;
        selectedSlot = null;
        executeAction({ kind: 'swap_slots', indexA: a, indexB: idx });
      }
    });
  });
}

function syncHud(): void {
  waveBadge.textContent = `波次 ${state.wave}/3`;
  hullStat.textContent = `装甲 ${state.hull}/${state.maxHull}`;
  editStat.textContent = `改写 ${state.chronoEditsLeft}`;
  scoreStat.textContent = `得分 ${state.score}`;
  activePreview = state.phase === 'play' ? previewRailBreachV3Action(state, { kind: 'execute_timeline' }) : null;
  execSummary.textContent = activePreview
    ? `当前轨预计：击杀 ${activePreview.killedIds.length}，受击 ${activePreview.playerHullDelta < 0 ? activePreview.playerHullDelta : 0}`
    : '';
  renderTrack();
  endBanner.className = state.phase === 'won' ? 'banner won' : state.phase === 'lost' ? 'banner lost' : 'banner';
  endBanner.textContent =
    state.phase === 'won'
      ? `胜利！总分 ${state.score}（友伤击杀 ${state.friendlyFireKills}，自爆连锁 ${state.bomberChainKills}）`
      : state.phase === 'lost'
        ? `装甲击穿，波次 ${state.wave} 战败`
        : '';
}

function executeAction(action: RailBreachV3Action): void {
  const out = applyRailBreachV3Action(state, action);
  if (out.state === state) return;
  state = out.state;
  selectedSlot = null;
  presentation?.telemetry.record(action.kind, `wave_${state.wave}`, action.kind === 'execute_timeline' ? 'core' : undefined);
  presentation?.dispatchEvents(out.events);
  for (const ev of out.events) {
    if (ev.type === 'bomber_blast') {
      const c = cellCenter(ev.at);
      pops.push({ x: c.cx, y: c.cy - 18, text: '3x3自爆!', color: '#ff7a59', ttl: 0.95 });
    } else if (ev.type === 'enemy_killed') {
      const c = cellCenter(ev.at);
      pops.push({ x: c.cx, y: c.cy - 28, text: ev.cause === 'laser_ff' ? '激光友伤!' : '连锁击破!', color: '#ffe07d', ttl: 0.85 });
    }
  }
  syncHud();
}

canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  const gx = Math.floor(((e.clientX - r.left) / r.width) * GRID_SIZE);
  const gy = Math.floor(((e.clientY - r.top) / r.height) * GRID_SIZE);
  if (gx >= 0 && gx < GRID_SIZE && gy >= 0 && gy < GRID_SIZE) {
    hoverCell = { x: gx, y: gy };
    const dist = Math.abs(gx - state.playerX) + Math.abs(gy - state.playerY);
    if (dist === 1 && state.chronoEditsLeft > 0 && !state.enemies.some((u) => u.x === gx && u.y === gy)) {
      activePreview = previewRailBreachV3Action(state, { kind: 'step', x: gx, y: gy });
      previewText.textContent = `预演走位(${gx},${gy})：击杀 ${activePreview.killedIds.length}，受击 ${activePreview.playerHullDelta < 0 ? activePreview.playerHullDelta : 0}`;
    }
  }
});
canvas.addEventListener('pointerleave', () => {
  hoverCell = null;
  activePreview = state.phase === 'play' ? previewRailBreachV3Action(state, { kind: 'execute_timeline' }) : null;
});
canvas.addEventListener('click', () => {
  if (!hoverCell || state.phase !== 'play') return;
  const dist = Math.abs(hoverCell.x - state.playerX) + Math.abs(hoverCell.y - state.playerY);
  if (dist === 1) executeAction({ kind: 'step', x: hoverCell.x, y: hoverCell.y });
});

btnExec.addEventListener('click', () => executeAction({ kind: 'execute_timeline' }));
btnClimax.addEventListener('click', () => { state = createClimaxReproStateV3(); selectedSlot = null; syncHud(); });
btnRestart.addEventListener('click', () => { state = createInitialRailBreachV3State(303); selectedSlot = null; syncHud(); });
btnMute.addEventListener('click', () => { const muted = presentation?.toggleMute() ?? false; btnMute.textContent = muted ? '静音' : '音效'; });
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && state.phase === 'play') {
    e.preventDefault();
    executeAction({ kind: 'execute_timeline' });
  }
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
  renderV3Board(ctx, state, activePreview, hoverCell, pops, shake, flashAlpha, flashColor);
  requestAnimationFrame(frame);
}

void createV3PresentationHost(
  { onShake: (px) => { shake = Math.min(12, shake + px); }, onFlash: (i, c) => { flashAlpha = Math.max(flashAlpha, i * 0.4); flashColor = c; } },
  blindTest,
).then((host) => {
  presentation = host;
  if (blindTest) {
    telemetryWidget = mountBlindTestExportWidget(host.telemetry, {
      getExitState: () => ({ phase: state.phase, wave: state.wave, hull: state.hull, score: state.score }),
    });
  }
});

window.addEventListener('beforeunload', () => { telemetryWidget?.dispose(); void presentation?.dispose(); });
syncHud();
requestAnimationFrame(frame);

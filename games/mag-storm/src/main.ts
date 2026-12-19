import './visual/industrialHud.css';
import {
  mountBlindTestExportWidget,
  resolveBlindTestEnabled,
  type BlindTestExportWidgetHandle,
} from '@game-kit/plugin-telemetry';
import { applyMagStormAction, createInitialMagStormState } from './core/magStormState';
import { SECTOR_IDS, SECTOR_SPECS } from './core/sectors';
import { ARENA_H, ARENA_W, type MagStormState, type SectorId, type StormNodeId } from './core/types';
import { createMagStormPresentationHost, type MagStormPresentationHost } from './presentation/audioFeelHost';
import { formatCompactNumber, renderIndustrialSkillTree } from './ui/skillTreeView';
import { MagStormArenaRenderer } from './visual/arenaRenderer';
import { DEEP_MINE_THEME } from './visual/themes';

const app = document.getElementById('app');
if (!app) throw new Error('Missing #app');

const params = new URLSearchParams(window.location.search);
const sampleParam = params.get('sample');
const showcaseMode = sampleParam === '1';
const blindTestEnabled = resolveBlindTestEnabled(
  window.location.search,
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_BLIND_TEST,
);

function buildShowcaseState(): MagStormState {
  const base = createInitialMagStormState(101);
  return {
    ...base,
    phase: 'run',
    activeSector: 4,
    unlockedSector: 4,
    defeatedBosses: { 1: true, 2: true, 3: true, 4: false },
    runNumber: 18,
    bits: 148000,
    runBits: 42600,
    lifetimeBits: 1240000,
    timeLeft: 18.4,
    maxTime: 26.5,
    cursorX: 350,
    cursorY: 250,
    overdriveCharge: 100,
    overdriveLeft: 0,
    comboCount: 16,
    comboTimer: 1.8,
    skills: {
      ...base.skills,
      beam_dmg: 4,
      ring_size: 3,
      run_time: 3,
      multi_beam: 3,
      armor_pierce: 3,
      chain_arc: 3,
      crit_nova: 2,
      magnet_pull: 3,
      overdrive_core: 2,
      gold_nodes: 2,
      bit_value: 3,
      spawn_rate: 2,
      auto_drone: 2,
      drone_focus: 2,
      shield_breaker: 2,
      boss_s1: 1,
      boss_s2: 1,
      boss_s3: 1,
      boss_s4: 1,
    },
    nodes: [
      { id: 1, kind: 'armor', x: 245, y: 185, vx: 0, vy: 0, radius: 21, hp: 1400, maxHp: 2000, shield: 0, maxShield: 0, armor: 0.6, value: 400, hitFlash: 0, abilityTimer: 0, phaseFlag: false },
      { id: 2, kind: 'volt', x: 430, y: 195, vx: 0, vy: 0, radius: 19, hp: 1200, maxHp: 1400, shield: 0, maxShield: 0, armor: 0, value: 360, hitFlash: 0, abilityTimer: 0, phaseFlag: false },
      { id: 3, kind: 'gold', x: 310, y: 315, vx: 0, vy: 0, radius: 24, hp: 1500, maxHp: 2200, shield: 0, maxShield: 0, armor: 0, value: 600, hitFlash: 0, abilityTimer: 0, phaseFlag: false },
      { id: 4, kind: 'brood', x: 165, y: 335, vx: 0, vy: 0, radius: 24, hp: 2200, maxHp: 2200, shield: 0, maxShield: 0, armor: 0.1, value: 520, hitFlash: 0, abilityTimer: 2, phaseFlag: false },
      { id: 5, kind: 'fusion', x: 560, y: 145, vx: 0, vy: 0, radius: 20, hp: 1800, maxHp: 1800, shield: 0, maxShield: 0, armor: 0, value: 480, hitFlash: 0, abilityTimer: 0, phaseFlag: false },
      { id: 6, kind: 'boss_core', x: 645, y: 295, vx: 0, vy: 0, radius: 46, hp: 3100000, maxHp: 4200000, shield: 450000, maxShield: 1300000, armor: 0.45, value: 95000, hitFlash: 0, abilityTimer: 2, phaseFlag: false },
      { id: 7, kind: 'shield', x: 495, y: 385, vx: 0, vy: 0, radius: 22, hp: 2000, maxHp: 2000, shield: 1800, maxShield: 2200, armor: 0.15, value: 680, hitFlash: 0, abilityTimer: 0, phaseFlag: false },
    ],
    drones: [
      { id: 20, x: 540, y: 255, targetX: 645, targetY: 295, beamToX: 645, beamToY: 295 },
      { id: 21, x: 205, y: 255, targetX: 165, targetY: 335, beamToX: 165, beamToY: 335 },
    ],
    beams: [
      { x: 245, y: 185 },
      { x: 430, y: 195 },
      { x: 310, y: 315 },
    ],
    zaps: [
      { x1: 245, y1: 185, x2: 165, y2: 335, color: '#7cecf8', ttl: 0.2 },
      { x1: 430, y1: 195, x2: 560, y2: 145, color: '#7cecf8', ttl: 0.2 },
    ],
    rings: [{ x: 310, y: 315, radius: 44, maxRadius: 72, color: '#f5b82e', ttl: 0.22 }],
    burnZones: [],
    particles: [
      { id: 30, x: 330, y: 280, vx: 0, vy: 0, value: 200, color: '#f5b82e', age: 0.1 },
      { id: 31, x: 375, y: 235, vx: 0, vy: 0, value: 200, color: '#22b8cf', age: 0.1 },
      { id: 32, x: 300, y: 225, vx: 0, vy: 0, value: 200, color: '#22b8cf', age: 0.1 },
      { id: 33, x: 392, y: 270, vx: 0, vy: 0, value: 200, color: '#f5b82e', age: 0.1 },
    ],
  };
}

function buildInitialState(): MagStormState {
  if (sampleParam === '1') return buildShowcaseState();
  if (sampleParam === 'tree') {
    const base = buildShowcaseState();
    return {
      ...base,
      phase: 'tree',
      bits: 18500,
      activeSector: 3,
      unlockedSector: 3,
      defeatedBosses: { 1: true, 2: true, 3: false, 4: false },
      skills: {
        ...base.skills,
        boss_s3: 0,
        boss_s4: 0,
        shield_breaker: 1,
      },
      lastRunSummary: '第 14 局返航 · 收获 +11,400 晶矿 · 已解锁 SEC-03 晶核深渊',
    };
  }
  if (sampleParam === 'won') {
    const base = buildShowcaseState();
    return {
      ...base,
      phase: 'won',
      bossDefeated: true,
      runNumber: 21,
      bits: 920000,
      lifetimeBits: 5640000,
      totalDestroyed: 942,
      lastRunSummary: '终极母核反应堆瓦解 · 历时 21 局 · 累计采矿 5.64M · 摧毁 942 座矿簇',
    };
  }
  return createInitialMagStormState(101);
}

let state: MagStormState = buildInitialState();
let pointerX = state.cursorX;
let pointerY = state.cursorY;
let screenShake = 0;
let animTime = showcaseMode ? 1.25 : 0;
let lastFrameTime = performance.now();
let presentation: MagStormPresentationHost | null = null;
let telemetryWidget: BlindTestExportWidgetHandle | null = null;

app.innerHTML = `
  <div id="rig-shell">
    <div class="rig-chassis">
      <div id="hud-deck">
        <div class="rig-plate-title">
          <div class="rig-led"></div>
          <div class="rig-title-text">
            <span class="rig-title-main">磁暴扫荡</span>
            <span id="hud-run" class="rig-title-sub">SEC-01 · 第 1 局</span>
          </div>
        </div>

        <div class="rig-gauge-wrap">
          <span class="rig-gauge-label">采矿倒计时</span>
          <div class="rig-gauge-housing">
            <div id="timer-bar"></div>
          </div>
          <span id="hud-timer">16.0s</span>
        </div>

        <div class="rig-right-cluster">
          <button id="btn-overdrive" class="rig-btn rig-btn-overdrive" style="display:none;">过载 0%</button>
          <div class="rig-ore-counter">
            <div class="rig-crystal-pip"></div>
            <span id="hud-bits">0</span>
            <span id="hud-run-bits">+0</span>
          </div>
          <button id="btn-early" class="rig-btn rig-btn-amber">返航</button>
          <button id="btn-mute" class="rig-btn">音效</button>
          <button id="btn-reset" class="rig-btn">重开</button>
        </div>
      </div>

      <div id="run-view">
        <div class="rig-viewport-bezel">
          <canvas id="arena" width="${ARENA_W}" height="${ARENA_H}"></canvas>
        </div>
      </div>

      <div id="tree-view" style="display:none;">
        <div id="tree-header">
          <div>
            <div id="tree-summary" style="font-size:14px;font-weight:800;color:#e8eef7;"></div>
            <div id="sector-subtitle" style="font-size:12px;color:#9aa8bd;margin-top:3px;"></div>
          </div>
          <button id="btn-launch" class="rig-btn rig-btn-primary" style="padding:9px 18px;font-size:14px;">再次出击 [Space]</button>
        </div>
        <div id="sector-bar" class="rig-sector-bar"></div>
        <div id="tree-board"></div>
      </div>

      <div id="won-view">
        <div class="rig-won-badge">ALL 4 SECTORS CLEARED</div>
        <h2 style="margin:0 0 8px;font-size:24px;color:#a7f3d0;letter-spacing:1px;">★ 终极母核反应堆已瓦解</h2>
        <div id="won-summary" style="font-size:14px;color:#e8eef7;margin-bottom:20px;"></div>
        <div style="display:flex;justify-content:center;gap:12px;">
          <button id="btn-endless" class="rig-btn rig-btn-primary" style="padding:9px 18px;">继续无尽采矿</button>
          <button id="btn-won-restart" class="rig-btn rig-btn-amber" style="padding:9px 18px;">新开一局</button>
        </div>
      </div>
    </div>
  </div>
`;

const canvas = document.getElementById('arena') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const hudDeck = document.getElementById('hud-deck')!;
const btnOverdrive = document.getElementById('btn-overdrive')!;
const btnMute = document.getElementById('btn-mute')!;
const btnReset = document.getElementById('btn-reset')!;
const btnEarly = document.getElementById('btn-early')!;
const btnLaunch = document.getElementById('btn-launch')!;
const runView = document.getElementById('run-view')!;
const treeView = document.getElementById('tree-view')!;
const wonView = document.getElementById('won-view')!;
const sectorBar = document.getElementById('sector-bar')!;
const sectorSubtitle = document.getElementById('sector-subtitle')!;
const treeBoard = document.getElementById('tree-board')!;
const hudBits = document.getElementById('hud-bits')!;
const hudRunBits = document.getElementById('hud-run-bits')!;
const hudRun = document.getElementById('hud-run')!;
const hudTimer = document.getElementById('hud-timer')!;
const timerBar = document.getElementById('timer-bar')!;
const treeSummary = document.getElementById('tree-summary')!;
const wonSummary = document.getElementById('won-summary')!;

const renderer = new MagStormArenaRenderer(() => {
  if (state.phase === 'run') drawArena();
});

function drawArena(): void {
  renderer.render(ctx, state, { screenShake, animTime, showcaseMode });
  if (screenShake > 0.2) screenShake *= 0.84;
}

function updateHudNumbers(): void {
  const countUpState = presentation?.bitsCountUp.getState();
  const shownBits = countUpState ? countUpState.current : state.bits;
  const secSpec = SECTOR_SPECS[state.activeSector];
  hudBits.textContent = formatCompactNumber(shownBits);
  hudBits.classList.toggle('is-pulsing', Boolean(countUpState?.pulsing));
  hudRunBits.textContent = `+${formatCompactNumber(state.runBits)}`;
  hudRun.textContent = `${secSpec.code} ${secSpec.name} · 第 ${state.runNumber} 局`;
  hudTimer.textContent = `${state.timeLeft.toFixed(1)}s`;
  const pct = Math.max(0, Math.min(100, (state.timeLeft / Math.max(0.1, state.maxTime)) * 100));
  timerBar.style.width = `${pct}%`;

  const hasOverdrive = state.phase === 'run' && state.skills.overdrive_core >= 1;
  btnOverdrive.style.display = hasOverdrive ? 'inline-block' : 'none';
  if (hasOverdrive) {
    const active = state.overdriveLeft > 0;
    const ready = !active && state.overdriveCharge >= 100;
    btnOverdrive.classList.toggle('is-active', active);
    btnOverdrive.classList.toggle('is-ready', ready);
    btnOverdrive.textContent = active
      ? `过载 ${state.overdriveLeft.toFixed(1)}s`
      : ready
        ? '⚡ 启动过载'
        : `过载 ${Math.floor(state.overdriveCharge)}%`;
  }
}

function renderSectorBar(): void {
  sectorBar.innerHTML = SECTOR_IDS.map((sid) => {
    const spec = SECTOR_SPECS[sid];
    const unlocked = sid <= state.unlockedSector;
    const active = sid === state.activeSector;
    const cleared = state.defeatedBosses[sid];
    const mark = cleared ? '✓ ' : unlocked ? '' : '🔒 ';
    return `<button type="button" class="rig-sector-tab ${active ? 'is-active' : ''}" data-sector="${sid}" ${unlocked ? '' : 'disabled'}>${mark}${spec.code} ${spec.name}</button>`;
  }).join('');

  sectorBar.querySelectorAll<HTMLButtonElement>('[data-sector]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sec = Number(btn.dataset.sector) as SectorId;
      const out = applyMagStormAction(state, { kind: 'select_sector', sector: sec });
      state = out.state;
      presentation?.telemetry.record(`select_sector:${sec}`, 'tree');
      syncViews();
    });
  });
}

function handleSkillBuy(nodeId: StormNodeId): void {
  const out = applyMagStormAction(state, { kind: 'buy', nodeId });
  state = out.state;
  presentation?.bitsCountUp.setTarget(state.bits, 220, 8);
  presentation?.dispatchDomainEvents(out.events);
  syncViews();
}

function triggerOverdrive(): void {
  const out = applyMagStormAction(state, { kind: 'trigger_overdrive' });
  if (out.events.length === 0) return;
  state = out.state;
  presentation?.dispatchDomainEvents(out.events);
  updateHudNumbers();
}

function syncViews(): void {
  presentation?.setPhaseScene(state.phase);
  presentation?.bitsCountUp.setTarget(state.bits, showcaseMode ? 0 : 220, 10);
  updateHudNumbers();
  runView.style.display = state.phase === 'run' ? 'block' : 'none';
  treeView.style.display = state.phase === 'tree' ? 'block' : 'none';
  wonView.style.display = state.phase === 'won' ? 'block' : 'none';
  btnEarly.style.display = state.phase === 'run' ? 'inline-block' : 'none';
  if (state.phase === 'tree') {
    treeSummary.textContent = state.lastRunSummary;
    const sec = SECTOR_SPECS[state.activeSector];
    sectorSubtitle.textContent = `当前出击矿区：${sec.code} ${sec.name}（${sec.subtitle}）`;
    renderSectorBar();
    renderIndustrialSkillTree(treeBoard, state, handleSkillBuy);
  }
  if (state.phase === 'won') wonSummary.textContent = state.lastRunSummary;
  if (state.phase === 'run') drawArena();
}

canvas.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  pointerX = ((e.clientX - rect.left) / rect.width) * ARENA_W;
  pointerY = ((e.clientY - rect.top) / rect.height) * ARENA_H;
});
canvas.addEventListener('pointerdown', () => {
  if (state.phase === 'run' && !showcaseMode) triggerOverdrive();
});

// Expose deterministic viewport-space frame metadata & atlas readiness for E2E + readability audit
(window as unknown as { __atlasReady?: () => boolean }).__atlasReady = () => renderer.isAtlasReady();
(window as unknown as { __getFrameMeta?: () => unknown }).__getFrameMeta = () => {
  const cRect = canvas.getBoundingClientRect();
  const sx = cRect.width / ARENA_W;
  const sy = cRect.height / ARENA_H;
  const deckRect = hudDeck.getBoundingClientRect();
  const entities = [
    {
      id: 'collector_buoy',
      role: 'player',
      bbox: {
        x: cRect.left + (state.cursorX - 14) * sx,
        y: cRect.top + (state.cursorY - 14) * sy,
        width: 28 * sx,
        height: 28 * sy,
      },
    },
    ...state.nodes.map((n) => ({
      id: `${n.kind}_${n.id}`,
      role: 'enemy',
      bbox: {
        x: cRect.left + (n.x - n.radius) * sx,
        y: cRect.top + (n.y - n.radius) * sy,
        width: n.radius * 2 * sx,
        height: n.radius * 2 * sy,
      },
    })),
    ...state.drones.map((d) => ({
      id: `drone_${d.id}`,
      role: 'player',
      bbox: {
        x: cRect.left + (d.x - 14) * sx,
        y: cRect.top + (d.y - 14) * sy,
        width: 28 * sx,
        height: 28 * sy,
      },
    })),
  ];
  return {
    preset: DEEP_MINE_THEME.preset,
    phase: state.phase,
    activeSector: state.activeSector,
    bits: state.bits,
    entities,
    hud: [{ id: 'hud_deck', bbox: { x: deckRect.left, y: deckRect.top, width: deckRect.width, height: deckRect.height } }],
  };
};

function loop(now: number): void {
  const dt = Math.min(0.05, Math.max(0, (now - lastFrameTime) / 1000));
  lastFrameTime = now;
  const dtMs = dt * 1000;

  presentation?.tick(dtMs);
  renderer.stepVfx(dt);

  if (state.phase === 'run' && !showcaseMode) {
    if (!presentation?.isHitstopActive()) {
      animTime += dt;
      const prevPhase = state.phase;
      const prevBits = state.bits;
      const out = applyMagStormAction(state, {
        kind: 'step',
        dt,
        cursorX: pointerX,
        cursorY: pointerY,
      });
      state = out.state;
      if (state.bits !== prevBits) {
        presentation?.bitsCountUp.setTarget(state.bits, 220, 8);
      }
      presentation?.dispatchDomainEvents(out.events);
      if (state.phase !== prevPhase) syncViews();
    }
    updateHudNumbers();
    drawArena();
  } else if (presentation?.bitsCountUp.getState().active) {
    updateHudNumbers();
  }
  requestAnimationFrame(loop);
}

btnOverdrive.addEventListener('click', () => triggerOverdrive());
btnLaunch.addEventListener('click', () => {
  state = applyMagStormAction(state, { kind: 'start_run' }).state;
  presentation?.emitRunLaunch();
  syncViews();
});
btnEarly.addEventListener('click', () => {
  const out = applyMagStormAction(state, { kind: 'end_run_early' });
  state = out.state;
  presentation?.telemetry.record('end_run_early', 'run');
  presentation?.dispatchDomainEvents(out.events);
  syncViews();
});
document.getElementById('btn-endless')!.addEventListener('click', () => {
  state = applyMagStormAction(state, { kind: 'continue_endless' }).state;
  presentation?.emitRunLaunch();
  syncViews();
});
btnReset.addEventListener('click', () => {
  state = createInitialMagStormState(Math.floor(Math.random() * 100000));
  presentation?.bitsCountUp.setTarget(state.bits, 0);
  syncViews();
});
document.getElementById('btn-won-restart')!.addEventListener('click', () => {
  state = createInitialMagStormState(Math.floor(Math.random() * 100000));
  presentation?.bitsCountUp.setTarget(state.bits, 0);
  syncViews();
});
btnMute.addEventListener('click', () => {
  const muted = presentation?.toggleMute() ?? false;
  btnMute.textContent = muted ? '静音' : '音效';
});
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    if (state.phase === 'tree') {
      e.preventDefault();
      state = applyMagStormAction(state, { kind: 'start_run' }).state;
      presentation?.emitRunLaunch();
      syncViews();
    } else if (state.phase === 'run' && !showcaseMode) {
      e.preventDefault();
      triggerOverdrive();
    }
  }
});
window.addEventListener('beforeunload', () => {
  telemetryWidget?.dispose();
  void presentation?.dispose();
});

void createMagStormPresentationHost(
  {
    onCameraPulse(impulsePx, intensity) {
      screenShake = Math.min(14, screenShake + impulsePx * intensity);
    },
    onLightPulse(intensity, paletteToken) {
      renderer.triggerLightPulse(intensity, paletteToken);
    },
    onNodeBurst(x, y, kind, chain) {
      renderer.spawnBurst(x, y, kind, chain);
    },
  },
  state.bits,
  blindTestEnabled,
).then((host) => {
  presentation = host;
  host.setPhaseScene(state.phase);
  if (blindTestEnabled) {
    telemetryWidget = mountBlindTestExportWidget(host.telemetry, {
      getExitState: () => ({
        phase: state.phase,
        activeSector: state.activeSector,
        runNumber: state.runNumber,
        bits: state.bits,
        lifetimeBits: state.lifetimeBits,
        bossDefeated: state.bossDefeated,
      }),
    });
  }
});

syncViews();
requestAnimationFrame(loop);

import './style.css';
import {
  STANDARD_GAMEPAD_BUTTONS,
  createFixedStepClock,
  createGamepadMapper,
  createInputBindingStore,
  readBrowserGamepads,
  rumbleBrowserGamepad,
} from '@game-kit/plugin-runtime';
import { applySlapbladeAction, createSlapbladeState, getSlapRadius, getTierStats } from './core/slapbladeCore';
import {
  ARENA_H,
  ARENA_W,
  FIXED_DT,
  MOD_SPECS,
  TOTAL_WAVES,
  type ModId,
  type SlapbladeState,
} from './core/types';
import { SlapAudio } from './audio/slapAudio';
import { createSlapStage, type SlapStageController } from './render/slapStage';

type SlapControlAction = 'primary' | 'recall' | 'pause';

const WAVE_INTEL: readonly string[] = [
  '第 1 波：内环完美甜点抽刃直接 +2 阶并刷新强拉！飞刃离手时按 [左键/空格] 发动空手飞踢踹飞熔桶！',
  '第 2 波：反盾卫登场！低阶飞刃会被 360ms 红闪弹反成【猩红红刃】——迎面反抽直冲 4 阶秒杀！',
  '第 3 波：夺刃磁虫会吸走你的飞刃！用 [右键/E] 强拉扯爆，或贴脸一记【空手飞踢】踹松夺刃！',
  '第 4 波：多波混编压迫！借 4 座锻铜弹柱连抽保连击倍率，冲刺 5–8 分钟高分 S 评级！',
  '第 5 波：最终战前哨！贪甜点抽刃刷高倍连击 vs 用强拉保命留血迎战暴君！',
  '第 6 波 · 夺刃暴君（三阶段）：P1 抓刃红线掷回 → P2 砸碎弹柱 → P3 三连拍乒乓对抽顶出 5 阶白炽超频！',
];

const audio = new SlapAudio();
const clock = createFixedStepClock({ stepMs: FIXED_DT * 1000, maxCatchUpSteps: 4 });
const gamepadMapper = createGamepadMapper({ moveDeadzone: 0.18, aimDeadzone: 0.22, triggerThreshold: 0.35 });
const bindings = createInputBindingStore<SlapControlAction>({
  key: 'slapblade.bindings.v1',
  defaults: () => ({
    keyboard: {
      primary: ['Space'],
      recall: ['KeyE'],
      pause: ['KeyP', 'Escape'],
    },
    gamepad: {
      primary: [STANDARD_GAMEPAD_BUTTONS.rt, STANDARD_GAMEPAD_BUTTONS.rb, STANDARD_GAMEPAD_BUTTONS.south],
      recall: [STANDARD_GAMEPAD_BUTTONS.lt, STANDARD_GAMEPAD_BUTTONS.lb, STANDARD_GAMEPAD_BUTTONS.east],
      pause: [STANDARD_GAMEPAD_BUTTONS.start],
    },
  }),
});

let state: SlapbladeState = createSlapbladeState(101);
let stageCtrl: SlapStageController | null = null;
let animTime = 0;
let aimX = ARENA_W * 0.65;
let aimY = ARENA_H * 0.5;
const heldCodes = new Set<string>();
let queuedPrimary = false;
let queuedRecall = false;
let awaitingStart = true;
let paused = false;
let wasInSlapWindow = false;
let prevPhase: SlapbladeState['phase'] = 'wave';
let modalLockUntilMs = 0;
let lastUiSig = '';
let rebindingAction: SlapControlAction | null = null;
let activePadIndex: number | null = null;

function blurActiveElement(): void {
  const el = document.activeElement;
  if (el && el instanceof HTMLElement) el.blur();
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const d = Math.floor((sec * 10) % 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${d}`;
}

function formatKeyCode(code: string): string {
  return code.replace(/^Key/, '').replace(/^Digit/, '');
}

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <header class="topbar">
    <div class="brand">
      <span class="brand-badge">SLAPBLADE · M1</span>
      <strong>抽刃弹穹 · HD-Pixel 街机冲分版</strong>
    </div>
    <div class="stats-row" id="stats-row"></div>
    <div class="top-controls">
      <button class="util-btn" id="btn-pause">暂停 (P)</button>
      <button class="util-btn" id="btn-mute">音效：开</button>
      <button class="util-btn" id="btn-reset">重开战局</button>
    </div>
  </header>

  <main class="workspace">
    <section class="arena-stage">
      <div class="wave-banner" id="wave-banner"></div>
      <div class="arena-host" id="arena-host"></div>
      <div class="modal-overlay hidden" id="modal-overlay">
        <div class="modal-card" id="modal-card"></div>
      </div>
    </section>

    <aside class="sidebar">
      <div class="side-card">
        <div class="side-title"><span>唯一飞刃实时状态</span><span id="blade-badge">持刃待发</span></div>
        <div class="blade-status" id="blade-status"></div>
      </div>

      <div class="side-card">
        <div class="side-title"><span>已装形态模组</span><span id="mod-count">0/6</span></div>
        <div class="mods-list" id="mods-list"></div>
      </div>

      <div class="side-card">
        <div class="side-title">
          <span>键鼠 / 手柄改键</span>
          <span class="device-pill" id="device-pill">键鼠</span>
        </div>
        <div id="bindings-panel"></div>
      </div>

      <div class="side-card" style="flex:1">
        <div class="side-title"><span>M1 动作纵深与三阶段暴君</span></div>
        <div class="guide-body">
          <div><strong style="color:#fff199">内环甜点抽刃</strong>：贴近内环按下直冲 <strong>+2 阶</strong> + 刷新强拉冷却！</div>
          <div><strong style="color:#6ef7ff">空手飞踢</strong>：刀在环外按攻击键 → 轻身加速 + 踹飞熔桶/踹松夺刃磁虫！</div>
          <div><strong style="color:#ff8c9c">夺刃暴君三阶段</strong>：P1 抓刃红线 → P2 砸碎弹柱 → P3 <strong>三连乒乓对抽 5 阶白炽斩杀</strong>！</div>
        </div>
      </div>
    </aside>
  </main>
`;

const arenaHost = document.querySelector<HTMLDivElement>('#arena-host')!;
const statsRow = document.querySelector<HTMLDivElement>('#stats-row')!;
const waveBanner = document.querySelector<HTMLDivElement>('#wave-banner')!;
const bladeBadge = document.querySelector<HTMLSpanElement>('#blade-badge')!;
const bladeStatusEl = document.querySelector<HTMLDivElement>('#blade-status')!;
const modCountEl = document.querySelector<HTMLSpanElement>('#mod-count')!;
const modsListEl = document.querySelector<HTMLDivElement>('#mods-list')!;
const bindingsPanel = document.querySelector<HTMLDivElement>('#bindings-panel')!;
const devicePill = document.querySelector<HTMLSpanElement>('#device-pill')!;
const modalOverlay = document.querySelector<HTMLDivElement>('#modal-overlay')!;
const modalCard = document.querySelector<HTMLDivElement>('#modal-card')!;
const pauseBtn = document.querySelector<HTMLButtonElement>('#btn-pause')!;
const muteBtn = document.querySelector<HTMLButtonElement>('#btn-mute')!;
const resetBtn = document.querySelector<HTMLButtonElement>('#btn-reset')!;

function renderBindingsPanel(): void {
  const b = bindings.getBindings();
  const rows: Array<{ action: SlapControlAction; label: string; gpHint: string }> = [
    { action: 'primary', label: '掷刃 / 抽刃 / 飞踢', gpHint: 'RT / A' },
    { action: 'recall', label: '磁力强拉', gpHint: 'LT / B' },
    { action: 'pause', label: '暂停', gpHint: 'Start' },
  ];
  bindingsPanel.innerHTML = `
    ${rows
      .map((r) => {
        const keyText = b.keyboard[r.action].map(formatKeyCode).join('/');
        const active = rebindingAction === r.action;
        return `<div class="bind-row">
          <span>${r.label}</span>
          <button class="bind-btn ${active ? 'listening' : ''}" data-rebind="${r.action}">
            ${active ? '请按键…' : `${keyText} · ${r.gpHint}`}
          </button>
        </div>`;
      })
      .join('')}
    <div class="bind-row" style="margin-top:7px">
      <span style="color:#7e96b8">自动持久化</span>
      <button class="bind-btn" id="btn-reset-binds">恢复默认</button>
    </div>
  `;
  bindingsPanel.querySelectorAll<HTMLButtonElement>('[data-rebind]').forEach((btn) => {
    btn.onclick = () => {
      blurActiveElement();
      const act = btn.dataset.rebind as SlapControlAction;
      rebindingAction = rebindingAction === act ? null : act;
      renderBindingsPanel();
    };
  });
  bindingsPanel.querySelector<HTMLButtonElement>('#btn-reset-binds')!.onclick = () => {
    blurActiveElement();
    rebindingAction = null;
    bindings.reset();
    renderBindingsPanel();
  };
}

function renderShopOrEndModal(): void {
  if (state.phase === 'wave') {
    modalOverlay.classList.add('hidden');
    prevPhase = 'wave';
    return;
  }
  if (prevPhase === 'wave') {
    modalLockUntilMs = performance.now() + 420;
  }
  prevPhase = state.phase;
  modalOverlay.classList.remove('hidden');

  if (state.phase === 'shop') {
    const mods = Object.values(MOD_SPECS);
    modalCard.innerHTML = `
      <div class="shop-head">
        <h2>⚙ 第 ${state.waveIndex} 波清空 · 熔核改装台</h2>
        <div class="shop-cores">可用熔核：<strong>${state.cores} 熔核</strong></div>
      </div>
      <p class="shop-sub">当前生命：<strong>${state.player.hp}/${state.player.maxHp}</strong> · 街机分 <strong>${state.arcade.score}</strong>（最高连击 ${state.arcade.maxCombo}）</p>
      <div class="mod-grid">
        ${mods
          .map((m) => {
            const owned = state.installedMods.includes(m.id);
            const afford = state.cores >= m.cost;
            return `
              <button class="mod-card ${owned ? 'owned' : ''}" data-mod="${m.id}" ${owned || !afford ? 'disabled' : ''}>
                <div class="mod-top"><strong>${m.name}</strong><span class="mod-cost">${owned ? '已安装' : `${m.cost} 熔核`}</span></div>
                <div class="mod-tag">${m.tag}</div>
                <div class="mod-desc">${m.desc}</div>
              </button>
            `;
          })
          .join('')}
      </div>
      <div class="shop-actions">
        <button class="repair-btn" id="btn-repair" ${state.cores < 2 || state.player.hp >= state.player.maxHp ? 'disabled' : ''}>❤ 紧急修复生命 +2（2 熔核）</button>
        <button class="next-btn" id="btn-next-wave">▶ 进入第 ${state.waveIndex + 1} 波${state.waveIndex + 1 === TOTAL_WAVES ? ' · 三阶段 BOSS【夺刃暴君】！' : ''}</button>
      </div>
    `;
    modalCard.querySelectorAll<HTMLButtonElement>('.mod-card').forEach((btn) => {
      btn.onclick = () => {
        if (performance.now() < modalLockUntilMs) return;
        blurActiveElement();
        audio.unlock();
        state = applySlapbladeAction(state, { kind: 'buy_mod', mod: btn.dataset.mod as ModId });
        for (const c of state.sfxQueue) audio.play(c);
        lastUiSig = '';
        syncUi();
      };
    });
    modalCard.querySelector<HTMLButtonElement>('#btn-repair')!.onclick = () => {
      if (performance.now() < modalLockUntilMs) return;
      blurActiveElement();
      audio.unlock();
      state = applySlapbladeAction(state, { kind: 'repair_hp' });
      for (const c of state.sfxQueue) audio.play(c);
      lastUiSig = '';
      syncUi();
    };
    modalCard.querySelector<HTMLButtonElement>('#btn-next-wave')!.onclick = () => {
      if (performance.now() < modalLockUntilMs) return;
      blurActiveElement();
      audio.unlock();
      state = applySlapbladeAction(state, { kind: 'next_wave' });
      stageCtrl?.resetVfx();
      paused = false;
      for (const c of state.sfxQueue) audio.play(c);
      lastUiSig = '';
      syncUi();
    };
    return;
  }

  const won = state.phase === 'won';
  modalCard.innerHTML = `
    <h2>${won ? `🏆 抽刃弹穹制霸 · 评级 ${state.arcade.grade}（${state.arcade.score} 分）` : `💥 竞技场失守 · 评级 ${state.arcade.grade}`}</h2>
    <p class="shop-sub">${won ? `用时 ${formatTimer(state.time)} · 完美甜点 ${state.telemetry.sweetSpotSlaps} 次 · 空手飞踢命中 ${state.telemetry.tacticalKickHits} 次 · 最高 ${state.telemetry.maxTierReached} 阶！` : `倒在第 ${state.waveIndex} 波（用时 ${formatTimer(state.time)}）——瞄准内环触发甜点 +2 阶并刷新强拉，被围时用空手飞踢踹飞熔桶解围！`}</p>
    <div class="end-stats">
      <div class="end-stat"><div class="n">${state.arcade.score}</div><div class="t">街机冲分 (${state.arcade.grade})</div></div>
      <div class="end-stat"><div class="n">${state.telemetry.sweetSpotSlaps}/${state.telemetry.slapBoosts}</div><div class="t">甜点 / 总抽刃</div></div>
      <div class="end-stat"><div class="n">${state.telemetry.hostileParries}</div><div class="t">红刃反抽</div></div>
      <div class="end-stat"><div class="n">${state.telemetry.maxTierReached} 阶</div><div class="t">最高刃阶</div></div>
    </div>
    <button class="next-btn" id="btn-again" style="width:100%">再来一局（新种子 ${state.seed + 19} 冲榜）</button>
  `;
  modalCard.querySelector<HTMLButtonElement>('#btn-again')!.onclick = () => {
    if (performance.now() < modalLockUntilMs) return;
    blurActiveElement();
    audio.unlock();
    state = createSlapbladeState(state.seed + 19);
    stageCtrl?.resetVfx();
    awaitingStart = true;
    paused = false;
    lastUiSig = '';
    syncUi();
  };
}

function syncUi(): void {
  const b = state.blade;
  const remEnemies = state.enemies.length + state.spawnQueue.length;
  const dev = bindings.getActiveDevice();
  const boss = state.enemies.find((e) => e.kind === 'blade_tyrant');
  const sig = `${state.phase}:${state.waveIndex}:${state.player.hp}:${state.cores}:${b.mode}:${b.tier}:${Math.ceil(state.player.recallCooldown * 2)}:${remEnemies}:${state.installedMods.join(',')}:${state.arcade.score}:${state.arcade.combo}:${Math.floor(state.time)}:${dev}:${boss?.bossPhase ?? 0}`;
  if (sig === lastUiSig) return;
  lastUiSig = sig;

  devicePill.textContent = dev === 'gamepad' ? '手柄' : '键鼠';
  const mult = (1 + Math.min(3.0, Math.floor(state.arcade.combo / 3) * 0.25)).toFixed(2);
  statsRow.innerHTML = `
    <div class="stat-pill hp ${state.player.hp <= 2 ? 'low' : ''}"><span class="lbl">生命</span><span class="val">${state.player.hp}/${state.player.maxHp}</span></div>
    <div class="stat-pill wave"><span class="lbl">波次</span><span class="val">${state.waveIndex}/${state.totalWaves}${boss ? ` · P${boss.bossPhase}` : ''}</span></div>
    <div class="stat-pill tier"><span class="lbl">刃阶</span><span class="val">${b.mode === 'hostile' ? '⚠ 红刃' : `${b.tier} 阶`}</span></div>
    <div class="stat-pill"><span class="lbl">冲分 (${state.arcade.grade})</span><span class="val" style="color:#fff199">${state.arcade.score} ×${mult}</span></div>
    <div class="stat-pill"><span class="lbl">速通</span><span class="val">${formatTimer(state.time)}</span></div>
    <div class="stat-pill cores"><span class="lbl">熔核</span><span class="val">${state.cores}</span></div>
  `;

  const tip = WAVE_INTEL[Math.min(WAVE_INTEL.length - 1, state.waveIndex - 1)]!;
  waveBanner.innerHTML = `<strong>剩余敌数 ${remEnemies}</strong><span>${tip}</span>`;

  const modeNames: Record<string, [string, string]> = {
    held: ['持刃待发', '#6ef7ff'],
    flying: [`高速弹射 · ${b.tier} 阶`, b.tier >= 5 ? '#ffffff' : b.tier >= 3 ? '#ff922b' : '#ffe066'],
    recalling: ['磁力强拉穿串中!', '#e29eff'],
    stolen: ['⚠ 被吸走·强拉或飞踢夺回!', '#e29eff'],
    boss_held: ['⚠ 暴君蓄力掷刃中!', '#ff5666'],
    hostile: ['⚠ 敌意红刃·迎面反抽!', '#ff5666'],
  };
  const [mLabel, mCol] = modeNames[b.mode]!;
  bladeBadge.textContent = mLabel;
  bladeBadge.style.color = mCol;

  const st = getTierStats(b.tier);
  const cdText = state.player.recallCooldown > 0 ? `冷却 ${state.player.recallCooldown.toFixed(1)}s` : '就绪';
  bladeStatusEl.innerHTML = `
    <div class="mini-grid">
      <div class="mini-box"><span>当前斩击伤害</span><strong style="color:${mCol}">${st.damage}${b.tier >= 3 ? ' (破甲)' : ''}</strong></div>
      <div class="mini-box"><span>磁力强拉</span><strong style="color:${state.player.recallCooldown > 0 ? '#93a7c4' : '#4ce39a'}">${cdText}</strong></div>
    </div>
    <div class="tier-bar">
      ${[1, 2, 3, 4, 5].map((t) => `<span class="tier-pip ${b.tier >= t ? `on t${t}` : ''}">${t}阶</span>`).join('')}
    </div>
  `;

  modCountEl.textContent = `${state.installedMods.length}/6`;
  modsListEl.innerHTML =
    state.installedMods.length === 0
      ? `<div style="font-size:11.5px;color:#7e96b8">过关进入熔核改装台即可安装规则质变模组</div>`
      : state.installedMods
          .map((id) => `<div class="installed-mod"><strong>★ ${MOD_SPECS[id].name}</strong><span>${MOD_SPECS[id].tag}</span></div>`)
          .join('');

  renderShopOrEndModal();
}

function triggerHapticsForCues(s: SlapbladeState): void {
  if (activePadIndex === null || bindings.getActiveDevice() !== 'gamepad') return;
  for (const cue of s.sfxQueue) {
    if (cue.kind === 'slap') {
      rumbleBrowserGamepad(activePadIndex, {
        strong: cue.tier >= 5 ? 1.0 : cue.parry ? 0.85 : cue.sweet ? 0.72 : 0.25 + cue.tier * 0.12,
        weak: cue.sweet || cue.parry ? 0.85 : 0.35,
        durationMs: cue.parry || cue.sweet ? 85 : 45,
      });
    } else if (cue.kind === 'pillar_smash' || cue.kind === 'bomber' || cue.kind === 'player_hit') {
      rumbleBrowserGamepad(activePadIndex, { strong: 0.9, weak: 0.65, durationMs: 110 });
    } else if (cue.kind === 'kick_hit') {
      rumbleBrowserGamepad(activePadIndex, { strong: 0.45, weak: 0.5, durationMs: 50 });
    }
  }
}

// Keyboard & Pointer Controls
arenaHost.addEventListener('contextmenu', (e) => e.preventDefault());
arenaHost.addEventListener('pointermove', (e) => {
  bindings.setActiveDevice('kbm');
  if (!stageCtrl) return;
  const pt = stageCtrl.screenToArena(e.clientX, e.clientY);
  aimX = pt.x;
  aimY = pt.y;
});
arenaHost.addEventListener('pointerdown', (e) => {
  blurActiveElement();
  audio.unlock();
  bindings.setActiveDevice('kbm');
  if (stageCtrl) {
    const pt = stageCtrl.screenToArena(e.clientX, e.clientY);
    aimX = pt.x;
    aimY = pt.y;
  }
  if (state.phase === 'wave' && paused) {
    paused = false;
    pauseBtn.textContent = '暂停 (P)';
    return;
  }
  awaitingStart = false;
  if (e.button === 2) queuedRecall = true;
  else if (e.button === 0) queuedPrimary = true;
});

window.addEventListener('keydown', (e) => {
  if (rebindingAction) {
    e.preventDefault();
    if (e.code !== 'Escape') {
      bindings.rebindKeyboard(rebindingAction, [e.code]);
    }
    rebindingAction = null;
    renderBindingsPanel();
    return;
  }
  bindings.setActiveDevice('kbm');
  if (bindings.matchesKeyboard('pause', e.code)) {
    if (state.phase === 'wave' && !awaitingStart) {
      paused = !paused;
      pauseBtn.textContent = paused ? '继续 (P)' : '暂停 (P)';
    }
    return;
  }
  heldCodes.add(e.code);
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
    awaitingStart = false;
  }
  if (bindings.matchesKeyboard('primary', e.code)) {
    e.preventDefault();
    blurActiveElement();
    audio.unlock();
    if (state.phase === 'wave' && !paused) {
      awaitingStart = false;
      queuedPrimary = true;
    }
  } else if (bindings.matchesKeyboard('recall', e.code)) {
    audio.unlock();
    if (state.phase === 'wave' && !paused) {
      awaitingStart = false;
      queuedRecall = true;
    }
  }
});
window.addEventListener('keyup', (e) => {
  heldCodes.delete(e.code);
});
window.addEventListener('blur', () => {
  heldCodes.clear();
  clock.onBlur();
});

pauseBtn.onclick = () => {
  blurActiveElement();
  if (state.phase === 'wave' && !awaitingStart) {
    paused = !paused;
    pauseBtn.textContent = paused ? '继续 (P)' : '暂停 (P)';
  }
};
muteBtn.onclick = () => {
  blurActiveElement();
  audio.setMuted(!audio.isMuted());
  muteBtn.textContent = audio.isMuted() ? '音效：关' : '音效：开';
};
resetBtn.onclick = () => {
  blurActiveElement();
  audio.unlock();
  state = createSlapbladeState(101);
  stageCtrl?.resetVfx();
  awaitingStart = true;
  paused = false;
  pauseBtn.textContent = '暂停 (P)';
  lastUiSig = '';
  syncUi();
};

(window as unknown as Record<string, unknown>).__SLAPBLADE__ = {
  getState: () => state,
  getBindings: () => bindings.getBindings(),
};

renderBindingsPanel();
syncUi();

async function boot(): Promise<void> {
  stageCtrl = await createSlapStage(arenaHost);
  window.addEventListener('beforeunload', () => {
    audio.dispose();
    stageCtrl?.destroy();
  });

  let lastTs = performance.now();
  let lastSync = 0;

  const loop = (now: number): void => {
    const dtMs = Math.min(50, Math.max(0, now - lastTs));
    lastTs = now;
    animTime += dtMs / 1000;

    // Poll browser gamepads via `@game-kit/plugin-runtime`
    const padSnap = gamepadMapper.poll(readBrowserGamepads());
    activePadIndex = padSnap.index;
    if (padSnap.anyInput) {
      bindings.setActiveDevice('gamepad');
      audio.unlock();
      if (rebindingAction && padSnap.justPressedButtons.size > 0) {
        const firstBtn = Array.from(padSnap.justPressedButtons)[0]!;
        bindings.rebindGamepad(rebindingAction, [firstBtn]);
        rebindingAction = null;
        renderBindingsPanel();
      } else {
        if (bindings.anyGamepadJustPressed('pause', padSnap) && state.phase === 'wave' && !awaitingStart) {
          paused = !paused;
          pauseBtn.textContent = paused ? '继续 (P)' : '暂停 (P)';
        }
        if (bindings.anyGamepadJustPressed('primary', padSnap) && state.phase === 'wave' && !paused) {
          awaitingStart = false;
          queuedPrimary = true;
        }
        if (bindings.anyGamepadJustPressed('recall', padSnap) && state.phase === 'wave' && !paused) {
          awaitingStart = false;
          queuedRecall = true;
        }
        if (padSnap.move.magnitude > 0.25) awaitingStart = false;
      }
    }

    // Right-stick aiming (with fallback to movement direction when using gamepad)
    if (bindings.getActiveDevice() === 'gamepad') {
      if (padSnap.aimActive) {
        aimX = state.player.x + padSnap.aim.x * 220;
        aimY = state.player.y + padSnap.aim.y * 220;
      } else if (padSnap.move.magnitude > 0.2) {
        aimX = state.player.x + padSnap.move.x * 220;
        aimY = state.player.y + padSnap.move.y * 220;
      }
    }

    clock.advance(dtMs, (_stepIndex, stepDtSec) => {
      if (paused) {
        queuedPrimary = false;
        queuedRecall = false;
        return;
      }
      if (awaitingStart && state.phase === 'wave') {
        state.player.aimAngle = Math.atan2(aimY - state.player.y, aimX - state.player.x);
        state.blade.x = state.player.x + Math.cos(state.player.aimAngle) * 28;
        state.blade.y = state.player.y + Math.sin(state.player.aimAngle) * 28;
        state.blade.spin += stepDtSec * 7;
        return;
      }

      const kbX =
        (heldCodes.has('KeyD') || heldCodes.has('ArrowRight') ? 1 : 0) -
        (heldCodes.has('KeyA') || heldCodes.has('ArrowLeft') ? 1 : 0);
      const kbY =
        (heldCodes.has('KeyS') || heldCodes.has('ArrowDown') ? 1 : 0) -
        (heldCodes.has('KeyW') || heldCodes.has('ArrowUp') ? 1 : 0);
      const moveX = Math.abs(kbX) > 0 ? kbX : padSnap.move.x;
      const moveY = Math.abs(kbY) > 0 ? kbY : padSnap.move.y;

      state = applySlapbladeAction(state, {
        kind: 'tick',
        dt: stepDtSec,
        input: {
          moveX,
          moveY,
          aimX,
          aimY,
          primaryPressed: queuedPrimary,
          recallPressed: queuedRecall,
        },
      });
      queuedPrimary = false;
      queuedRecall = false;

      stageCtrl?.ingestCues(state);
      triggerHapticsForCues(state);
      for (const c of state.sfxQueue) audio.play(c);

      const b = state.blade;
      const isHostile = b.mode === 'hostile';
      const inRingNow =
        state.phase === 'wave' &&
        (b.mode === 'flying' || b.mode === 'hostile' || b.mode === 'stolen') &&
        b.launchGrace <= 0 &&
        Math.hypot(b.x - state.player.x, b.y - state.player.y) <= getSlapRadius(state, isHostile) + b.radius;
      if (inRingNow && !wasInSlapWindow) {
        audio.play({ kind: 'ready_ping' });
      }
      wasInSlapWindow = inRingNow;
    });

    stageCtrl?.render(state, {
      aimX,
      aimY,
      animTime,
      awaitingStart,
      paused,
      activeDevice: bindings.getActiveDevice(),
    });

    if (now - lastSync >= 90) {
      lastSync = now;
      syncUi();
    }
    requestAnimationFrame(loop);
  };

  requestAnimationFrame(loop);
}

void boot();

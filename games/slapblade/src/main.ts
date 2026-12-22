import './style.css';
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
import {
  createSlapVfxPool,
  ingestSlapTickVfx,
  renderSlapblade,
  stepSlapVfxPool,
} from './render/slapRenderer';

const WAVE_INTEL: readonly string[] = [
  '第 1 波：扔出唯一飞刃，待它反弹进光环时按 [左键/空格] 迎面抽刃加速（升阶 2→3→4 阶伤害高达 6×）！',
  '第 2 波：反盾卫登场！低阶飞刃会被弹成【猩红红刃】反飞向你——迎面反抽立刻变 4 阶超频秒杀它！',
  '第 3 波：夺刃磁虫会吸走你的飞刃护体！立刻按 [右键/E] 磁力强拉扯爆它，或贴脸强行抽刃夺回！',
  '第 4 波：多波混编压迫！利用场地 4 座弹柱制造高速反弹与爆裂熔桶连爆清屏！',
  '第 5 波：最终战前哨！合理用 [右键] 强拉保命 vs 冒险追刃保 4 阶超频！',
  '第 6 波 · BOSS【夺刃暴君】：它会伸手抓住你的飞刃，蓄力 0.75s 红线瞄准掷回——迎面反抽红刃即可破盾重创暴君！',
];

const audio = new SlapAudio();
let state: SlapbladeState = createSlapbladeState(101);
let vfx = createSlapVfxPool();
let animTime = 0;
let aimX = ARENA_W * 0.65;
let aimY = ARENA_H * 0.5;
const keys = new Set<string>();
let queuedPrimary = false;
let queuedRecall = false;
let awaitingStart = true;
let paused = false;
let wasInSlapWindow = false;
let prevPhase: SlapbladeState['phase'] = 'wave';
let modalLockUntilMs = 0;
let lastUiSig = '';

function blurActiveElement(): void {
  const el = document.activeElement;
  if (el && el instanceof HTMLElement) el.blur();
}

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <header class="topbar">
    <div class="brand">
      <span class="brand-badge">SLAPBLADE</span>
      <strong>抽刃弹穹</strong>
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
      <canvas id="arena" width="900" height="580"></canvas>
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

      <div class="side-card" style="flex:1">
        <div class="side-title"><span>核心操作与敌方反制</span></div>
        <div class="guide-body">
          <div><strong style="color:#6ef7ff">WASD / 方向键</strong>：高速走位追刃与躲避</div>
          <div><strong style="color:#ffe066">左键 / 空格</strong>：掷出飞刃；飞刃进入光环时按下发动<strong>「抽刃加速」</strong>（1→2→3→4阶，伤最高 6×！）</div>
          <div><strong style="color:#e29eff">右键 / E</strong>：<strong>「磁力强拉」</strong>直线穿串收回（可从夺刃磁虫手中强抢，代价：掉阶+冷却）</div>
          <div style="margin-top:8px;padding-top:7px;border-top:1px solid #243652;color:#ff9aa6">
            <strong>⚠ 特殊敌军与飞刃反制：</strong><br>
            • <strong style="color:#ffae42">熔桶怪（橙）</strong>：击杀触发大范围殉爆，可借高阶飞刃连爆清屏!<br>
            • <strong style="color:#78c8ff">反盾卫（蓝）</strong>：弹反 1–2 阶飞刃成红刃 → 迎面反抽直冲 4 阶!<br>
            • <strong style="color:#d294ff">夺刃磁虫（紫）</strong>：吸走飞刃绕身护体 → 右键强拉或贴身抢回!<br>
            • <strong>夺刃暴君（BOSS）</strong>：抓住飞刃红线掷回 → 反抽破盾重创!
          </div>
        </div>
      </div>
    </aside>
  </main>
`;

const canvas = document.querySelector<HTMLCanvasElement>('#arena')!;
const ctx = canvas.getContext('2d')!;
const statsRow = document.querySelector<HTMLDivElement>('#stats-row')!;
const waveBanner = document.querySelector<HTMLDivElement>('#wave-banner')!;
const bladeBadge = document.querySelector<HTMLSpanElement>('#blade-badge')!;
const bladeStatusEl = document.querySelector<HTMLDivElement>('#blade-status')!;
const modCountEl = document.querySelector<HTMLSpanElement>('#mod-count')!;
const modsListEl = document.querySelector<HTMLDivElement>('#mods-list')!;
const modalOverlay = document.querySelector<HTMLDivElement>('#modal-overlay')!;
const modalCard = document.querySelector<HTMLDivElement>('#modal-card')!;
const pauseBtn = document.querySelector<HTMLButtonElement>('#btn-pause')!;
const muteBtn = document.querySelector<HTMLButtonElement>('#btn-mute')!;
const resetBtn = document.querySelector<HTMLButtonElement>('#btn-reset')!;

function renderShopOrEndModal(): void {
  if (state.phase === 'wave') {
    modalOverlay.classList.add('hidden');
    prevPhase = 'wave';
    return;
  }
  if (prevPhase === 'wave') {
    // 420ms grace lockout prevents an in-flight combat click from accidentally buying a Mod or skipping the shop!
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
      <p class="shop-sub">当前生命：<strong>${state.player.hp}/${state.player.maxHp}</strong>（熔核极度稀缺，请抉择规则质变模组或紧急回血）</p>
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
        <button class="next-btn" id="btn-next-wave">▶ 进入第 ${state.waveIndex + 1} 波${state.waveIndex + 1 === TOTAL_WAVES ? ' · 最终 BOSS【夺刃暴君】！' : ''}</button>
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
      vfx = createSlapVfxPool();
      paused = false;
      for (const c of state.sfxQueue) audio.play(c);
      lastUiSig = '';
      syncUi();
    };
    return;
  }

  const won = state.phase === 'won';
  modalCard.innerHTML = `
    <h2>${won ? '🏆 抽刃弹穹 · 夺刃暴君已斩落！' : '💥 竞技场失守'}</h2>
    <p class="shop-sub">${won ? '你用单把物理飞刃的迎面连抽与红刃反杀制霸全部 6 波！试试换一套完全不同的形态模组重玩吧。' : `倒在第 ${state.waveIndex} 波——飞刃弹回光环时果断按 [左键/空格] 连抽升阶，遇到猩红红刃迎面反抽即可直冲 4 阶！`}</p>
    <div class="end-stats">
      <div class="end-stat"><div class="n">${state.telemetry.slapBoosts}</div><div class="t">成功抽刃</div></div>
      <div class="end-stat"><div class="n">${state.telemetry.hostileParries}</div><div class="t">红刃绝杀反抽</div></div>
      <div class="end-stat"><div class="n">${state.telemetry.maxTierReached} 阶</div><div class="t">最高刃阶</div></div>
      <div class="end-stat"><div class="n">${state.telemetry.totalKills}</div><div class="t">总击杀</div></div>
    </div>
    <button class="next-btn" id="btn-again" style="width:100%">再来一局（换套模组流派）</button>
  `;
  modalCard.querySelector<HTMLButtonElement>('#btn-again')!.onclick = () => {
    if (performance.now() < modalLockUntilMs) return;
    blurActiveElement();
    audio.unlock();
    state = createSlapbladeState(state.seed + 19);
    vfx = createSlapVfxPool();
    awaitingStart = true;
    paused = false;
    lastUiSig = '';
    syncUi();
  };
}

function syncUi(): void {
  const b = state.blade;
  const remEnemies = state.enemies.length + state.spawnQueue.length;
  const sig = `${state.phase}:${state.waveIndex}:${state.player.hp}:${state.cores}:${b.mode}:${b.tier}:${Math.ceil(state.player.recallCooldown * 2)}:${remEnemies}:${state.installedMods.join(',')}:${state.telemetry.slapBoosts}:${state.telemetry.hostileParries}`;
  if (sig === lastUiSig) return;
  lastUiSig = sig;

  statsRow.innerHTML = `
    <div class="stat-pill hp ${state.player.hp <= 2 ? 'low' : ''}"><span class="lbl">生命</span><span class="val">${state.player.hp}/${state.player.maxHp}</span></div>
    <div class="stat-pill wave"><span class="lbl">波次</span><span class="val">${state.waveIndex}/${state.totalWaves}</span></div>
    <div class="stat-pill tier"><span class="lbl">当前刃阶</span><span class="val">${b.mode === 'hostile' ? '⚠ 红刃' : `${b.tier} 阶`}</span></div>
    <div class="stat-pill cores"><span class="lbl">熔核</span><span class="val">${state.cores}</span></div>
    <div class="stat-pill"><span class="lbl">抽刃 / 反抽</span><span class="val">${state.telemetry.slapBoosts} / ${state.telemetry.hostileParries}</span></div>
  `;

  const tip = WAVE_INTEL[Math.min(WAVE_INTEL.length - 1, state.waveIndex - 1)]!;
  waveBanner.innerHTML = `<strong>剩余敌数 ${remEnemies}</strong><span>${tip}</span>`;

  const modeNames: Record<string, [string, string]> = {
    held: ['持刃待发', '#6ef7ff'],
    flying: [`高速弹射 · ${b.tier} 阶`, b.tier >= 3 ? '#ff922b' : '#ffe066'],
    recalling: ['磁力强拉穿串中!', '#e29eff'],
    stolen: ['⚠ 被夺刃磁虫吸走!', '#e29eff'],
    boss_held: ['⚠ 暴君抓住蓄力中!', '#ff5666'],
    hostile: ['⚠ 敌意红刃来袭·迎面反抽!', '#ff5666'],
  };
  const [mLabel, mCol] = modeNames[b.mode]!;
  bladeBadge.textContent = mLabel;
  bladeBadge.style.color = mCol;

  const st = getTierStats(b.tier);
  const cdText = state.player.recallCooldown > 0 ? `冷却 ${state.player.recallCooldown.toFixed(1)}s` : '就绪 [右键/E]';
  bladeStatusEl.innerHTML = `
    <div class="mini-grid">
      <div class="mini-box"><span>当前斩击伤害</span><strong style="color:${mCol}">${st.damage}${b.tier >= 3 ? ' (破甲)' : ''}</strong></div>
      <div class="mini-box"><span>磁力强拉</span><strong style="color:${state.player.recallCooldown > 0 ? '#93a7c4' : '#4ce39a'}">${cdText}</strong></div>
    </div>
    <div class="tier-bar">
      ${[1, 2, 3, 4].map((t) => `<span class="tier-pip ${b.tier >= t ? `on t${t}` : ''}">${t}阶</span>`).join('')}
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

// Controls
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  aimX = ((e.clientX - rect.left) / rect.width) * ARENA_W;
  aimY = ((e.clientY - rect.top) / rect.height) * ARENA_H;
});
canvas.addEventListener('pointerdown', (e) => {
  blurActiveElement();
  audio.unlock();
  const rect = canvas.getBoundingClientRect();
  aimX = ((e.clientX - rect.left) / rect.width) * ARENA_W;
  aimY = ((e.clientY - rect.top) / rect.height) * ARENA_H;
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
  const k = e.key.toLowerCase();
  if (k === 'p' || e.code === 'Escape') {
    if (state.phase === 'wave' && !awaitingStart) {
      paused = !paused;
      pauseBtn.textContent = paused ? '继续 (P)' : '暂停 (P)';
    }
    return;
  }
  keys.add(k);
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
    awaitingStart = false;
  }
  if (e.code === 'Space') {
    e.preventDefault();
    blurActiveElement();
    audio.unlock();
    if (state.phase === 'wave' && !paused) {
      awaitingStart = false;
      queuedPrimary = true;
    }
  } else if (k === 'e') {
    audio.unlock();
    if (state.phase === 'wave' && !paused) {
      awaitingStart = false;
      queuedRecall = true;
    }
  }
});
window.addEventListener('keyup', (e) => {
  keys.delete(e.key.toLowerCase());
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
  vfx = createSlapVfxPool();
  awaitingStart = true;
  paused = false;
  pauseBtn.textContent = '暂停 (P)';
  lastUiSig = '';
  syncUi();
};

(window as unknown as Record<string, unknown>).__SLAPBLADE__ = {
  getState: () => state,
};

syncUi();

let lastTs = performance.now();
let accum = 0;
let lastSync = 0;

function loop(now: number): void {
  const dt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;
  animTime += dt;
  accum += dt;

  while (accum >= FIXED_DT) {
    accum -= FIXED_DT;
    if (paused) {
      queuedPrimary = false;
      queuedRecall = false;
      continue;
    }
    if (awaitingStart && state.phase === 'wave') {
      // Keep aim angle live while waiting for the player's very first throw/move!
      state.player.aimAngle = Math.atan2(aimY - state.player.y, aimX - state.player.x);
      state.blade.x = state.player.x + Math.cos(state.player.aimAngle) * 28;
      state.blade.y = state.player.y + Math.sin(state.player.aimAngle) * 28;
      state.blade.spin += FIXED_DT * 7;
      continue;
    }
    const moveX = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    const moveY = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
    state = applySlapbladeAction(state, {
      kind: 'tick',
      dt: FIXED_DT,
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
    ingestSlapTickVfx(vfx, state);
    for (const c of state.sfxQueue) audio.play(c);

    // Rising-edge metallic ready ping when blade enters Strike Ring!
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
  }

  stepSlapVfxPool(vfx, paused ? 0 : dt);
  renderSlapblade(ctx, state, { aimX, aimY, animTime, vfx, awaitingStart, paused });

  if (now - lastSync >= 90) {
    lastSync = now;
    syncUi();
  }
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);

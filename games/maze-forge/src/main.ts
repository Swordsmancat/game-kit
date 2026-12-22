import './style.css';
import { applyMazeForgeAction, createMazeForgeState } from './core/mazeForgeCore';
import { idxOf } from './core/pathfinding';
import {
  FIXED_DT,
  GRID_COLS,
  GRID_ROWS,
  STRUCTURE_SPECS,
  type MazeForgeState,
  type StructureKind,
  type TargetingMode,
  type TowerBranch,
} from './core/types';
import { MazeAudio } from './audio/mazeAudio';
import {
  createMazeVfxPool,
  ingestMazeTickVfx,
  renderMazeForge,
  stepMazeVfxPool,
} from './render/mazeRenderer';

const WAVE_FORECASTS: readonly { title: string; tip: string }[] = [
  {
    title: '第 1 波 · 步兵群 ×12（上入口）',
    tip: '提示：先用 10g 石墙把路径折弯经过 🔥+40% 火盆格（光束穿过/炮弹落点/油爆经过即获 +40% 增幅并自动点火，火盆不可建塔）！',
  },
  { title: '第 2 波 · 疾行猎手 ×12 + 步兵 ×8（双入口）', tip: '高移速怪极易冲穿短路径！用焦油池减速或继续拉长 S 弯折路。' },
  { title: '第 3 波 · 重甲铁卫 ×7（55%护甲）+ 步兵 ×12', tip: '纯低伤刮痧打不动重甲！靠穿甲磁轨穿透增伤、油火引爆或电弧易伤破甲。' },
  { title: '第 4 波 · 分裂母体 ×8（死亡裂出 3 小怪）+ 猎手 ×10', tip: '单体塔克星！铺易燃石油河连爆或风暴电弧连锁清场最爽。' },
  { title: '第 5 波 · 精英 Boss【碎墙巨兽】+ 重甲 ×8', tip: '900ms 预警震撼瘫痪前排 1 座炮塔！别把输出全赌在单个前排塔上。' },
  { title: '第 6 波 · 双入口疾袭 ×16 + 分裂母体 ×10 + 重甲 ×8', tip: '趁早把关键塔升至 ★2 级形态分支（折射棱镜 / 易燃石油河 / 炼狱炮 / 风暴网）！' },
  { title: '第 7 波 · 双碎墙巨兽 + 重甲 ×12 + 分裂母体 ×12', tip: '留好 Q【炽日点火】在石油河或怪堆最密处一键引爆！' },
  { title: '第 8 波 · 最终 Boss【钢铁利维坦】+ 护卫潮', tip: '利维坦会定期召唤猎手并释放 950ms 电磁瘫痪，用全阵迷宫火力集火击溃！' },
];

const TARGETING_LABELS: Record<TargetingMode, string> = {
  first: '最先(近核)',
  strong: '最强(重甲/Boss)',
  oiled: '优先浸油',
};

const audio = new MazeAudio();
let state: MazeForgeState = createMazeForgeState(101);
let vfxPool = createMazeVfxPool();
let simSpeed: 1 | 2 = 1;
let hoverCol: number | null = null;
let hoverRow: number | null = null;
let shake = 0;
let animTime = 0;
let lastUiSignature = '';

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <header class="topbar">
    <div class="brand">
      <span class="brand-badge">MAZE FORGE</span>
      <strong>折路熔阵</strong>
    </div>
    <div class="stats-row" id="stats-row"></div>
    <div class="top-controls">
      <button class="util-btn" id="btn-speed">倍速：1×</button>
      <button class="util-btn" id="btn-mute">音效：开</button>
      <button class="util-btn" id="btn-reset">重开战局</button>
    </div>
  </header>

  <main class="workspace">
    <section class="board-stage">
      <canvas id="board" width="840" height="560"></canvas>
      <div class="end-overlay hidden" id="end-overlay">
        <div class="end-card" id="end-card"></div>
      </div>
    </section>

    <aside class="sidebar">
      <div class="side-card">
        <div class="side-title"><span>波次战况与出击</span><span id="phase-badge">建造休整</span></div>
        <div class="wave-forecast" id="wave-forecast"></div>
        <div style="margin-top:10px;display:flex;flex-direction:column;gap:7px">
          <button class="wave-btn" id="btn-wave">▶ [空格] 启动第 1 波</button>
          <button class="sunflare-btn" id="btn-sunflare" title="2.1 格范围 95 破甲伤害，直接引爆范围内整条石油河（仅交战阶段可用）">☀ [Q] 炽日点火（充能 55%）</button>
          <div class="flare-hint" id="flare-hint"></div>
        </div>
      </div>

      <div class="side-card" style="flex:1">
        <div class="side-title"><span>选中建筑 / 数值与分支</span><span style="color:#6d85a8">点场上建筑查看</span></div>
        <div class="inspector-body" id="inspector"></div>
      </div>
    </aside>
  </main>

  <footer class="bottombar">
    <div class="tool-dock" id="tool-dock"></div>
    <div class="hint-line">左键建塔/点塔升级 · <strong>右键/Esc 退出建造</strong> · 石墙可原地补差价升塔</div>
  </footer>
`;

const canvas = document.querySelector<HTMLCanvasElement>('#board')!;
const ctx = canvas.getContext('2d')!;
const statsRow = document.querySelector<HTMLDivElement>('#stats-row')!;
const phaseBadge = document.querySelector<HTMLSpanElement>('#phase-badge')!;
const waveForecastEl = document.querySelector<HTMLDivElement>('#wave-forecast')!;
const waveBtn = document.querySelector<HTMLButtonElement>('#btn-wave')!;
const sunflareBtn = document.querySelector<HTMLButtonElement>('#btn-sunflare')!;
const flareHintEl = document.querySelector<HTMLDivElement>('#flare-hint')!;
const inspectorEl = document.querySelector<HTMLDivElement>('#inspector')!;
const toolDock = document.querySelector<HTMLDivElement>('#tool-dock')!;
const endOverlay = document.querySelector<HTMLDivElement>('#end-overlay')!;
const endCard = document.querySelector<HTMLDivElement>('#end-card')!;
const speedBtn = document.querySelector<HTMLButtonElement>('#btn-speed')!;
const muteBtn = document.querySelector<HTMLButtonElement>('#btn-mute')!;
const resetBtn = document.querySelector<HTMLButtonElement>('#btn-reset')!;

function clientToTile(clientX: number, clientY: number): { col: number; row: number } {
  const rect = canvas.getBoundingClientRect();
  const nx = (clientX - rect.left) / rect.width;
  const ny = (clientY - rect.top) / rect.height;
  return {
    col: Math.max(0, Math.min(GRID_COLS - 1, Math.floor(nx * GRID_COLS))),
    row: Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(ny * GRID_ROWS))),
  };
}

function renderToolDock(): void {
  const kinds: StructureKind[] = ['wall', 'tar', 'rail', 'mortar', 'tesla'];
  const inspectSel = state.selectedTool === 'inspect';
  toolDock.innerHTML =
    `
      <button class="tool-btn ${inspectSel ? 'selected' : ''}" data-tool="inspect" title="取消建造笔刷，自由点击查看或升级场上建筑（右键 / Esc）">
        <span class="tool-swatch sw-inspect"></span>
        <span class="tool-meta">
          <span class="tool-name">[Esc] 查看</span>
          <span class="tool-cost" style="color:#8cfaff">不建塔</span>
        </span>
      </button>
    ` +
    kinds
      .map((k, idx) => {
        const sp = STRUCTURE_SPECS[k];
        const sel = state.selectedTool === k;
        const afford = state.gold >= sp.cost;
        return `
          <button class="tool-btn ${sel ? 'selected' : ''} ${afford ? '' : 'cant-afford'}" data-tool="${k}" title="${sp.damageText} · 冷却${sp.cooldown}s · ${sp.shortDesc}">
            <span class="tool-swatch sw-${k}"></span>
            <span class="tool-meta">
              <span class="tool-name">[${idx + 1}] ${sp.name}</span>
              <span class="tool-cost">${sp.cost}g</span>
            </span>
          </button>
        `;
      })
      .join('');

  toolDock.querySelectorAll<HTMLButtonElement>('.tool-btn').forEach((btn) => {
    btn.onclick = () => {
      audio.unlock();
      const targetTool = btn.dataset.tool as StructureKind | 'inspect';
      state.selectedTool = state.selectedTool === targetTool && targetTool !== 'inspect' ? 'inspect' : targetTool;
      lastUiSignature = '';
      syncUi();
    };
  });
}

function renderInspector(): void {
  const tw = state.selectedTowerId !== null ? state.towers.find((t) => t.id === state.selectedTowerId) : null;
  if (!tw) {
    if (state.selectedTool === 'sunflare') {
      inspectorEl.innerHTML = `
        <div style="color:#ffe066;font-weight:800;margin-bottom:4px">☀ 炽日点火已瞄准！</div>
        <div>点击棋盘任意格降下太阳光束（半径 2.1 格），瞬间造成 <strong>95 破甲伤害</strong> 并引爆范围内整条石油河！右键取消。</div>
      `;
      return;
    }
    if (state.selectedTool === 'inspect') {
      inspectorEl.innerHTML = `
        <div style="color:#8cfaff;font-weight:800;margin-bottom:4px">🔍 查看模式（右键 / Esc）</div>
        <div>点击场上任意石墙或炮塔可查看实时伤害、切换【目标优先级】或升至 ★2 级形态分支。</div>
        <div style="margin-top:8px;color:#7e98bc">💡 三大经典流派：<br>
        • <strong>油火多米诺</strong>：焦油(石油河) + 烈焰迫击炮(炼狱)<br>
        • <strong>长廊折射</strong>：石墙造直廊 + 磁轨(折射棱镜) + 磁吸焦油<br>
        • <strong>风暴电网</strong>：电弧(风暴网/易伤炉) 4.5格友塔中继</div>
      `;
      return;
    }

    const sp = STRUCTURE_SPECS[state.selectedTool];
    inspectorEl.innerHTML = `
      <div style="color:#eaf1fc;font-weight:800;margin-bottom:4px">当前建造：${sp.name}（${sp.cost}g）</div>
      <div class="stat-grid">
        <div class="mini-stat"><span>伤害</span><strong>${sp.damageText}</strong></div>
        <div class="mini-stat"><span>射程 / 冷却</span><strong>${sp.rangeTiles > 0 ? `${sp.rangeTiles}格 / ${sp.cooldown}s` : '路径障碍'}</strong></div>
      </div>
      <div style="margin-top:5px;color:#d0def2">${sp.specialText}</div>
      <div style="margin-top:4px">${sp.shortDesc}</div>
      <div style="margin-top:8px;color:#7e98bc">💡 右键 / Esc 可随时退出建造模式，避免误放建筑。</div>
    `;
    return;
  }

  const sp = STRUCTURE_SPECS[tw.kind];
  const refundRate = state.phase === 'build' ? 1.0 : 0.75;
  const refund = Math.round(tw.investedGold * refundRate);

  if (tw.kind === 'wall') {
    const targets: Array<Exclude<StructureKind, 'wall'>> = ['tar', 'rail', 'mortar', 'tesla'];
    inspectorEl.innerHTML = `
      <div style="color:#eaf1fc;font-weight:800;margin-bottom:4px">折路石墙（原地升级补差价）</div>
      <div>不拆墙直接原地改造为炮塔，怪物路径完全不变！</div>
      ${targets
        .map((k) => {
          const tsp = STRUCTURE_SPECS[k];
          const delta = tsp.cost - STRUCTURE_SPECS.wall.cost;
          const ok = state.gold >= delta;
          return `
            <button class="promote-btn" data-promote="${k}" ${ok ? '' : 'disabled'}>
              <div class="branch-head"><span>升级为 ${tsp.name}</span><span class="branch-cost">${delta}g</span></div>
              <div class="branch-delta">${tsp.damageText} · ${tsp.rangeTiles}格 / ${tsp.cooldown}s</div>
              <div class="branch-desc">${tsp.specialText}</div>
            </button>
          `;
        })
        .join('')}
      <button class="sell-btn" id="btn-sell">拆除回收 +${refund}g（${state.phase === 'build' ? '建造期全额' : '波次中 75%'}）</button>
    `;
    inspectorEl.querySelectorAll<HTMLButtonElement>('.promote-btn').forEach((btn) => {
      btn.onclick = () => {
        audio.unlock();
        state = applyMazeForgeAction(state, {
          kind: 'upgrade_wall',
          towerId: tw.id,
          structure: btn.dataset.promote as Exclude<StructureKind, 'wall'>,
        });
        lastUiSignature = '';
        syncUi();
      };
    });
    inspectorEl.querySelector<HTMLButtonElement>('#btn-sell')!.onclick = () => {
      audio.unlock();
      state = applyMazeForgeAction(state, { kind: 'sell', towerId: tw.id });
      lastUiSignature = '';
      syncUi();
    };
    return;
  }

  const activeBranch = tw.branch === 'base' ? null : sp.branches?.find((b) => b.id === tw.branch);
  const modes: TargetingMode[] = ['first', 'strong', 'oiled'];
  const currentDamageText = activeBranch?.damageText ?? sp.damageText;
  inspectorEl.innerHTML = `
    <div style="color:#eaf1fc;font-weight:800;margin-bottom:4px">${sp.name} ${activeBranch ? `· ★ ${activeBranch.name}` : '· 1 级'}</div>
    <div class="stat-grid">
      <div class="mini-stat"><span>${activeBranch ? '当前伤害' : '基础伤害'}</span><strong>${currentDamageText}</strong></div>
      <div class="mini-stat"><span>射程 / 冷却</span><strong>${sp.rangeTiles}格 / ${sp.cooldown}s</strong></div>
      <div class="mini-stat"><span>累计伤害</span><strong style="color:#48e8ff">${Math.round(tw.totalDamage)}</strong></div>
      <div class="mini-stat"><span>击杀数</span><strong style="color:#ffb840">${tw.kills}</strong></div>
    </div>
    <div class="targeting-row">
      <span class="targeting-lbl">目标优先级</span>
      <div class="targeting-pills">
        ${modes
          .map(
            (m) => `
              <button class="target-pill ${tw.targeting === m ? 'active' : ''}" data-target="${m}">${TARGETING_LABELS[m]}</button>
            `,
          )
          .join('')}
      </div>
    </div>
    ${
      activeBranch
        ? `<div style="padding:8px;margin-top:6px;border-radius:8px;background:#0e1624;border:1px solid #355078;color:#d6e6ff">
            <strong>★ ${activeBranch.name}</strong>
            <div class="branch-delta" style="margin:2px 0">${activeBranch.statDelta}</div>
            <span style="color:#96adc9;font-size:11px">${activeBranch.shortDesc}</span>
           </div>`
        : sp.branches
            ?.map((br) => {
              const ok = state.gold >= br.cost;
              return `
                <button class="branch-btn" data-branch="${br.id}" ${ok ? '' : 'disabled'}>
                  <div class="branch-head"><span>★ ${br.name}</span><span class="branch-cost">${br.cost}g</span></div>
                  <div class="branch-delta">${br.statDelta}</div>
                  <div class="branch-desc">${br.shortDesc}</div>
                </button>
              `;
            })
            .join('') ?? ''
    }
    <button class="sell-btn" id="btn-sell">出售回收 +${refund}g（${state.phase === 'build' ? '建造期全额' : '波次中 75%'}）</button>
  `;
  inspectorEl.querySelectorAll<HTMLButtonElement>('.target-pill').forEach((btn) => {
    btn.onclick = () => {
      audio.unlock();
      state = applyMazeForgeAction(state, {
        kind: 'set_targeting',
        towerId: tw.id,
        targeting: btn.dataset.target as TargetingMode,
      });
      lastUiSignature = '';
      syncUi();
    };
  });
  inspectorEl.querySelectorAll<HTMLButtonElement>('.branch-btn').forEach((btn) => {
    btn.onclick = () => {
      audio.unlock();
      state = applyMazeForgeAction(state, {
        kind: 'branch',
        towerId: tw.id,
        branch: btn.dataset.branch as Exclude<TowerBranch, 'base'>,
      });
      lastUiSignature = '';
      syncUi();
    };
  });
  inspectorEl.querySelector<HTMLButtonElement>('#btn-sell')!.onclick = () => {
    audio.unlock();
    state = applyMazeForgeAction(state, { kind: 'sell', towerId: tw.id });
    lastUiSignature = '';
    syncUi();
  };
}

function syncUi(): void {
  const meanPath =
    state.spawns.reduce((acc, sp) => acc + (state.distField[idxOf(sp.col, sp.row)] ?? 0), 0) / state.spawns.length;
  const activeSel = state.selectedTowerId !== null ? state.towers.find((t) => t.id === state.selectedTowerId) : null;
  const remaining = state.enemies.length + state.spawnQueue.length;
  const sig = `${state.phase}:${state.gold}:${state.lives}:${state.waveIndex}:${remaining}:${Math.floor(state.sunflareCharge)}:${state.selectedTool}:${state.selectedTowerId}:${activeSel?.targeting ?? ''}:${Math.round(activeSel?.totalDamage ?? 0)}:${state.towers.length}:${meanPath.toFixed(1)}:${state.telemetry.maxSingleChain}:${state.telemetry.totalKills}`;
  if (sig === lastUiSignature) return;
  lastUiSignature = sig;

  canvas.style.cursor = state.selectedTool === 'inspect' ? 'default' : 'crosshair';

  statsRow.innerHTML = `
    <div class="stat-pill gold"><span class="lbl">金币</span><span class="val">${state.gold}g</span></div>
    <div class="stat-pill lives ${state.lives <= 6 ? 'low' : ''}"><span class="lbl">核心</span><span class="val">${state.lives}/${state.maxLives}</span></div>
    <div class="stat-pill wave"><span class="lbl">波次</span><span class="val">${state.waveIndex}/${state.totalWaves}</span></div>
    <div class="stat-pill path"><span class="lbl">迷宫路径</span><span class="val">${meanPath.toFixed(0)} 格</span></div>
    <div class="stat-pill"><span class="lbl">最高油爆 / 击杀</span><span class="val">${state.telemetry.maxSingleChain} / ${state.telemetry.totalKills}</span></div>
  `;

  phaseBadge.textContent =
    state.phase === 'build' ? '建造休整' : state.phase === 'wave' ? `交战中 · 剩 ${remaining} 敌` : state.phase === 'won' ? '守城大捷' : '防线失守';

  const nextIdx = Math.min(WAVE_FORECASTS.length - 1, state.waveIndex);
  const fc = WAVE_FORECASTS[nextIdx]!;
  if (state.phase === 'wave') {
    const denom = Math.max(1, state.waveTotalEnemies);
    const pct = Math.max(0, Math.min(100, Math.round((1 - remaining / denom) * 100)));
    waveForecastEl.innerHTML = `
      <div class="wave-live-box">
        <div class="wave-live-head">
          <strong>当前第 ${state.waveIndex} 波</strong>
          <span>场上 <b>${state.enemies.length}</b> · 待出 <b>${state.spawnQueue.length}</b></span>
        </div>
        <div class="wave-progress-track"><div class="wave-progress-fill" style="width:${pct}%"></div></div>
      </div>
      ${
        state.waveIndex < state.totalWaves
          ? `<div style="margin-top:6px;font-size:11px;color:#a8bedc"><strong>下波预告：</strong>${fc.title}</div>`
          : `<div class="wave-tip">最终波次进行中：击溃钢铁利维坦即可通关！</div>`
      }
    `;
  } else {
    waveForecastEl.innerHTML =
      state.waveIndex >= state.totalWaves
        ? `<div><strong>最终波次已准备就绪！</strong></div><div class="wave-tip">击溃钢铁利维坦即可通关！</div>`
        : `<div><strong>${fc.title}</strong></div><div class="wave-tip">${fc.tip}</div>`;
  }

  const canStart = (state.phase === 'build' || state.phase === 'wave') && state.waveIndex < state.totalWaves;
  waveBtn.disabled = !canStart;
  const earlyBounty = 16 + (state.waveIndex + 1) * 3;
  waveBtn.classList.toggle('early', state.phase === 'wave' && canStart);
  waveBtn.textContent =
    state.waveIndex >= state.totalWaves
      ? '最终波次已出击'
      : state.phase === 'wave'
        ? `⚡ [空格] 提前宣战第 ${state.waveIndex + 1} 波 (+${earlyBounty}g)`
        : `▶ [空格] 启动第 ${state.waveIndex + 1} 波`;

  const flareReady = state.phase === 'wave' && state.sunflareCharge >= 100;
  sunflareBtn.disabled = !flareReady;
  sunflareBtn.classList.toggle('ready', flareReady);
  sunflareBtn.classList.toggle('armed', flareReady && state.selectedTool === 'sunflare');
  sunflareBtn.textContent = flareReady
    ? state.selectedTool === 'sunflare'
      ? '☀ 瞄准中：点击棋盘降下炽日！'
      : '☀ [Q] 炽日点火就绪！点击施放'
    : `☀ [Q] 炽日点火（充能 ${Math.floor(state.sunflareCharge)}%）`;
  flareHintEl.textContent =
    state.sunflareCharge >= 100 && state.phase === 'build'
      ? '已充满 · 启动波次后按 [Q] 可大范围破甲并引爆整条石油河'
      : flareReady
        ? '半径 2.1 格 · 95 破甲伤 + 一键引爆石油河（右键取消瞄准）'
        : '击杀怪物 / 提前宣战可充能 · 2.1 格 95 破甲 + 点燃整条油河';

  renderToolDock();
  renderInspector();

  if (state.phase === 'won' || state.phase === 'lost') {
    endOverlay.classList.remove('hidden');
    const synPct =
      state.telemetry.totalKills > 0
        ? Math.round((state.telemetry.synergyKills / state.telemetry.totalKills) * 100)
        : 0;
    endCard.innerHTML = `
      <h2>${state.phase === 'won' ? '🏆 折路熔阵 · 守城大捷！' : '💥 熔炉防线失守'}</h2>
      <p style="color:#9ab0cf;font-size:13px;margin:0 0 8px">
        ${state.phase === 'won' ? '你用亲手构筑的迷宫与元素连爆击溃了钢铁利维坦！试试换一条完全不同的构筑流派挑战吧。' : `倒在第 ${state.waveIndex} 波——试试把石墙拉长成 S 弯过火盆格，并及早升出 2 级形态分支！`}
      </p>
      <div class="end-stats">
        <div class="end-stat"><div class="n">${Math.round(state.telemetry.maxPathLength)} 格</div><div class="t">最长迷宫路径</div></div>
        <div class="end-stat"><div class="n">${state.telemetry.maxSingleChain} 连</div><div class="t">单次最高油爆</div></div>
        <div class="end-stat"><div class="n">${synPct}%</div><div class="t">协同击杀占比</div></div>
      </div>
      <button class="wave-btn" id="btn-play-again">再来一局（尝试新流派）</button>
    `;
    endCard.querySelector<HTMLButtonElement>('#btn-play-again')!.onclick = () => {
      audio.unlock();
      state = createMazeForgeState(state.seed + 17);
      vfxPool = createMazeVfxPool();
      lastUiSignature = '';
      syncUi();
    };
  } else {
    endOverlay.classList.add('hidden');
  }
}

// Event bindings
waveBtn.onclick = () => {
  audio.unlock();
  state = applyMazeForgeAction(state, { kind: 'start_wave' });
  lastUiSignature = '';
  syncUi();
};

sunflareBtn.onclick = () => {
  audio.unlock();
  if (state.phase === 'wave' && state.sunflareCharge >= 100) {
    state.selectedTool = state.selectedTool === 'sunflare' ? 'inspect' : 'sunflare';
    lastUiSignature = '';
    syncUi();
  }
};

speedBtn.onclick = () => {
  simSpeed = simSpeed === 1 ? 2 : 1;
  speedBtn.textContent = `倍速：${simSpeed}×`;
  speedBtn.classList.toggle('active', simSpeed === 2);
};

muteBtn.onclick = () => {
  audio.setMuted(!audio.isMuted());
  muteBtn.textContent = audio.isMuted() ? '音效：关' : '音效：开';
};

resetBtn.onclick = () => {
  audio.unlock();
  state = createMazeForgeState(101);
  vfxPool = createMazeVfxPool();
  lastUiSignature = '';
  syncUi();
};

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('pointermove', (e) => {
  const { col, row } = clientToTile(e.clientX, e.clientY);
  hoverCol = col;
  hoverRow = row;
});

canvas.addEventListener('pointerleave', () => {
  hoverCol = null;
  hoverRow = null;
});

canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  const { col, row } = clientToTile(e.clientX, e.clientY);
  if (e.button === 2) {
    // Cleanly exit build/sunflare mode into neutral inspect mode!
    state.selectedTowerId = null;
    state.selectedTool = 'inspect';
    lastUiSignature = '';
    syncUi();
    return;
  }

  if (state.selectedTool === 'sunflare') {
    if (state.phase === 'wave' && state.sunflareCharge >= 100) {
      state = applyMazeForgeAction(state, { kind: 'cast_sunflare', col, row });
      ingestMazeTickVfx(vfxPool, state);
      state.selectedTool = 'inspect';
      shake = Math.max(shake, 14);
      lastUiSignature = '';
      syncUi();
    }
    return;
  }

  // Click existing tower -> select it for Wall Promotion / Targeting / Lv.2 Branch Upgrade / Sell!
  const existing = state.towers.find((t) => t.col === col && t.row === row);
  if (existing) {
    state.selectedTowerId = existing.id;
    lastUiSignature = '';
    syncUi();
    return;
  }

  if (state.selectedTool === 'inspect') {
    state.selectedTowerId = null;
    lastUiSignature = '';
    syncUi();
    return;
  }

  // Otherwise place selected structure!
  state = applyMazeForgeAction(state, { kind: 'place', col, row, structure: state.selectedTool });
  lastUiSignature = '';
  syncUi();
});

window.addEventListener('keydown', (e) => {
  audio.unlock();
  const map: Record<string, StructureKind> = { '1': 'wall', '2': 'tar', '3': 'rail', '4': 'mortar', '5': 'tesla' };
  if (map[e.key]) {
    state.selectedTool = map[e.key]!;
    lastUiSignature = '';
    syncUi();
  } else if (e.code === 'Space') {
    e.preventDefault();
    if ((state.phase === 'build' || state.phase === 'wave') && state.waveIndex < state.totalWaves) {
      state = applyMazeForgeAction(state, { kind: 'start_wave' });
      lastUiSignature = '';
      syncUi();
    }
  } else if (e.key.toLowerCase() === 'q') {
    if (state.phase === 'wave' && state.sunflareCharge >= 100) {
      state.selectedTool = state.selectedTool === 'sunflare' ? 'inspect' : 'sunflare';
      lastUiSignature = '';
      syncUi();
    }
  } else if (e.key === 'Escape') {
    state.selectedTowerId = null;
    state.selectedTool = 'inspect';
    lastUiSignature = '';
    syncUi();
  }
});

// Debug inspection hook
(window as unknown as Record<string, unknown>).__MAZE_FORGE__ = {
  getState: () => state,
};

syncUi();

let lastTs = performance.now();
let accum = 0;
let lastSyncMs = 0;

function loop(now: number): void {
  const dt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;
  animTime += dt;
  accum += dt * simSpeed;
  shake = Math.max(0, shake - dt * 30);

  while (accum >= FIXED_DT) {
    accum -= FIXED_DT;
    state = applyMazeForgeAction(state, { kind: 'tick', dt: FIXED_DT });
    ingestMazeTickVfx(vfxPool, state);
    for (const cue of state.sfxQueue) {
      audio.play(cue);
      if (cue.kind === 'sunflare') shake = Math.max(shake, 14);
      else if (cue.kind === 'oil_chain') shake = Math.max(shake, Math.min(16, 5 + (cue.step ?? 1) * 1.8));
      else if (cue.kind === 'core_hit' || cue.kind === 'emp') shake = Math.max(shake, 9);
    }
  }
  stepMazeVfxPool(vfxPool, dt);

  renderMazeForge(ctx, state, { hoverCol, hoverRow, shake, animTime, vfx: vfxPool });

  if (now - lastSyncMs >= 100) {
    lastSyncMs = now;
    syncUi();
  }

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);

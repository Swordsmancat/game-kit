import './style.css';
import {
  applyArcRelayAction,
  ARC_UPGRADES,
  createArcRelayState,
  getArcStats,
  isArcUpgradeUnlocked,
  isRelayKindUnlocked,
  type ArcRelayState,
  type ArcUpgradeId,
  type RelayKind,
} from './core/arcRelay';
import {
  applyRecoilBastionAction,
  createRecoilBastionState,
  isRecoilUpgradeUnlocked,
  RECOIL_UPGRADES,
  RED_ZONE_THRESHOLD,
  type RecoilBastionState,
  type RecoilUpgradeId,
} from './core/recoilBastion';
import { ARENA_HALF_H, ARENA_HALF_W, dist, FIXED_DT } from './core/math';
import { ToyAudioSynth } from './audio/synthAudio';
import { renderArcRelay } from './render/arcRenderer';
import { renderRecoilBastion } from './render/recoilRenderer';

type ToyId = 'arc-relay' | 'recoil-bastion';

const audio = new ToyAudioSynth();
let activeToy: ToyId = 'recoil-bastion';
let arcState: ArcRelayState = createArcRelayState(101);
let recoilState: RecoilBastionState = createRecoilBastionState(202);

let pointerX = 140;
let pointerY = 0;
let pointerInCanvas = false;
let draggingNodeId: number | null = null;
let shake = 0;
let lastUpgradeOverlayKey = '';

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <header class="topbar">
    <div class="brand">
      <span class="brand-tag">Phase 1 · 人工闸门 1</span>
      <strong>增量塔防双原型试玩</strong>
    </div>
    <nav class="switcher">
      <button class="tab-btn active" data-toy="recoil-bastion">切片 B：熔核重炮（撞击×熔核连爆）</button>
      <button class="tab-btn" data-toy="arc-relay">切片 A：电弧熔炉（递归导能链）</button>
    </nav>
    <div class="top-actions">
      <button class="util-btn" id="btn-reset">重开本切片</button>
      <button class="util-btn" id="btn-mute">音效：开</button>
    </div>
  </header>

  <main class="stage-wrap">
    <canvas id="arena" width="1104" height="720"></canvas>
    <div class="hud-overlay" id="hud"></div>
    <div class="upgrade-backdrop hidden" id="upgrade-backdrop">
      <div class="upgrade-modal" id="upgrade-modal"></div>
    </div>
  </main>

  <footer class="bottombar" id="bottombar"></footer>
`;

const canvas = document.querySelector<HTMLCanvasElement>('#arena')!;
const ctx = canvas.getContext('2d')!;
const hudEl = document.querySelector<HTMLDivElement>('#hud')!;
const bottomBarEl = document.querySelector<HTMLElement>('#bottombar')!;
const upgradeBackdrop = document.querySelector<HTMLDivElement>('#upgrade-backdrop')!;
const upgradeModal = document.querySelector<HTMLDivElement>('#upgrade-modal')!;
const muteBtn = document.querySelector<HTMLButtonElement>('#btn-mute')!;
const resetBtn = document.querySelector<HTMLButtonElement>('#btn-reset')!;

function canvasToWorld(clientX: number, clientY: number): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  const nx = (clientX - rect.left) / rect.width;
  const ny = (clientY - rect.top) / rect.height;
  return {
    x: (nx - 0.5) * ARENA_HALF_W * 2,
    y: (ny - 0.5) * ARENA_HALF_H * 2,
  };
}

function renderBottomBar(): void {
  if (activeToy === 'arc-relay') {
    const stats = getArcStats(arcState.meta);
    const sel = arcState.selectedKind;
    const capUnlocked = isRelayKindUnlocked(arcState.meta, 'capacitor');
    const vorUnlocked = isRelayKindUnlocked(arcState.meta, 'vortex');
    const canOverdrive = arcState.phase === 'playing' && arcState.greedMult < 3.0;
    bottomBarEl.innerHTML = `
      <div class="dock">
        <button class="node-btn ${sel === 'prism' ? 'selected' : ''}" data-kind="prism">
          <span class="dot prism"></span>[1] 棱镜分裂 (${stats.prismSplits}束)
        </button>
        <button class="node-btn ${sel === 'capacitor' ? 'selected' : ''} ${capUnlocked ? '' : 'locked-node'}" data-kind="capacitor" ${capUnlocked ? '' : 'disabled'}>
          <span class="dot capacitor"></span>${capUnlocked ? `[2] 聚能电容 (×1.95+${stats.novaThreshold}充爆震)` : '🔒 [2] 聚能电容（科技树解锁）'}
        </button>
        <button class="node-btn ${sel === 'vortex' ? 'selected' : ''} ${vorUnlocked ? '' : 'locked-node'}" data-kind="vortex" ${vorUnlocked ? '' : 'disabled'}>
          <span class="dot vortex"></span>${vorUnlocked ? '[3] 涡旋引力 (聚怪+断冲锋)' : '🔒 [3] 涡旋引力（科技树解锁）'}
        </button>
        <button class="action-btn ${canOverdrive ? 'hot' : ''}" id="btn-overdrive" ${canOverdrive ? '' : 'disabled'}>
          ⚡ [空格] 提前抽波 (当前 ×${arcState.greedMult.toFixed(2)})
        </button>
      </div>
      <div class="hint">
        左键放/拖节点（${arcState.nodes.length}/${stats.nodeCap}）· 右键拆 · 鼠标吸晶 · 前期压力大，先攒晶逐步解锁分支！
      </div>
    `;
    bottomBarEl.querySelectorAll<HTMLButtonElement>('.node-btn:not(:disabled)').forEach((btn) => {
      btn.onclick = () => {
        audio.unlock();
        arcState = applyArcRelayAction(arcState, { kind: 'select_kind', relayKind: btn.dataset.kind as RelayKind });
        renderBottomBar();
      };
    });
    const odBtn = bottomBarEl.querySelector<HTMLButtonElement>('#btn-overdrive');
    if (odBtn) {
      odBtn.onclick = () => {
        audio.unlock();
        arcState = applyArcRelayAction(arcState, { kind: 'overdrive_wave' });
        shake = Math.max(shake, 8);
        renderBottomBar();
      };
    }
  } else {
    const inRed = recoilState.heat >= RED_ZONE_THRESHOLD && recoilState.overheatTimer <= 0;
    const markedCount = recoilState.enemies.filter((e) => e.hp > 0 && e.slagStacks > 0).length;
    bottomBarEl.innerHTML = `
      <div class="dock">
        <button class="action-btn ${inRed ? 'hot' : ''}" id="btn-vent" ${recoilState.overheatTimer > 0 ? 'disabled' : ''}>
          🔥 [右键 / 空格] 熔核引爆 ${inRed ? `（红区就绪！引爆 ${markedCount} 处熔核）` : `（热量 ${Math.round(recoilState.heat)}% / 70%进红区）`}
        </button>
      </div>
      <div class="hint">
        <strong>按住左键超频</strong>扫射挂【熔火烙印】并冲进 70%–99% 红区（满 100% 熔毁熄灭烙印！）→ <strong>右键 / 空格</strong> 连锁引爆全场熔核 + 炸碎金矿！
      </div>
    `;
    const ventBtn = bottomBarEl.querySelector<HTMLButtonElement>('#btn-vent');
    if (ventBtn) {
      ventBtn.onclick = () => {
        audio.unlock();
        const wasRed = recoilState.heat >= RED_ZONE_THRESHOLD;
        recoilState = applyRecoilBastionAction(recoilState, { kind: 'vent' });
        shake = Math.max(shake, wasRed ? 14 : 4);
      };
    }
  }
}

function renderHud(): void {
  if (activeToy === 'arc-relay') {
    const rem = Math.max(0, arcState.runDuration - arcState.time);
    hudEl.innerHTML = `
      <div class="hud-group">
        <div class="pill cyan"><span class="lbl">第</span><span class="val">${arcState.meta.runNumber}</span><span class="lbl">局 · 波次 ${arcState.waveIndex}</span></div>
        <div class="pill ${arcState.coreHp <= 35 ? 'red' : 'green'}"><span class="lbl">核心血量</span><span class="val">${Math.round(arcState.coreHp)}</span></div>
        <div class="pill"><span class="lbl">剩余</span><span class="val">${rem.toFixed(1)}s</span></div>
      </div>
      <div class="hud-group">
        <div class="pill amber"><span class="lbl">倍率</span><span class="val">×${arcState.greedMult.toFixed(2)}</span></div>
        <div class="pill cyan"><span class="lbl">晶体</span><span class="val">${arcState.meta.crystals}</span></div>
        <div class="pill"><span class="lbl">连爆 / 击杀</span><span class="val">${arcState.telemetry.novaCount} / ${arcState.telemetry.totalKills}</span></div>
      </div>
    `;
  } else {
    const rem = Math.max(0, recoilState.runDuration - recoilState.time);
    const inRed = recoilState.heat >= RED_ZONE_THRESHOLD && recoilState.overheatTimer <= 0;
    const markedCount = recoilState.enemies.filter((e) => e.hp > 0 && e.slagStacks > 0).length;
    hudEl.innerHTML = `
      <div class="hud-group">
        <div class="pill amber"><span class="lbl">第</span><span class="val">${recoilState.meta.runNumber}</span><span class="lbl">局 · 波次 ${recoilState.waveIndex}</span></div>
        <div class="pill ${recoilState.coreHp <= 25 ? 'red' : 'green'}"><span class="lbl">堡垒血量</span><span class="val">${Math.round(recoilState.coreHp)}</span></div>
        <div class="pill"><span class="lbl">剩余</span><span class="val">${rem.toFixed(1)}s</span></div>
      </div>
      <div class="hud-group">
        <div class="pill ${recoilState.overheatTimer > 0 ? 'red' : inRed ? 'amber' : 'cyan'}"><span class="lbl">热槽</span><span class="val">${Math.round(recoilState.heat)}%</span></div>
        <div class="pill amber"><span class="lbl">熔核目标</span><span class="val">${markedCount}</span></div>
        <div class="pill amber"><span class="lbl">合金</span><span class="val">${recoilState.meta.alloy}</span></div>
        <div class="pill"><span class="lbl">最高连爆 / 破矿</span><span class="val">${recoilState.telemetry.maxSingleVentChain} / ${recoilState.telemetry.oreShatters}</span></div>
      </div>
    `;
  }
}

function renderUpgradeModal(): void {
  const isArc = activeToy === 'arc-relay';
  const phase = isArc ? arcState.phase : recoilState.phase;
  if (phase !== 'upgrade') {
    upgradeBackdrop.classList.add('hidden');
    lastUpgradeOverlayKey = '';
    return;
  }

  const key = isArc
    ? `arc:${arcState.meta.runNumber}:${arcState.meta.crystals}:${JSON.stringify(arcState.meta.upgrades)}`
    : `rec:${recoilState.meta.runNumber}:${recoilState.meta.alloy}:${JSON.stringify(recoilState.meta.upgrades)}`;
  if (key === lastUpgradeOverlayKey) return;
  lastUpgradeOverlayKey = key;

  upgradeBackdrop.classList.remove('hidden');

  const renderTieredTree = <T extends string>(
    specs: ReadonlyArray<{
      readonly id: T;
      readonly tier: 1 | 2 | 3;
      readonly requires?: T;
      readonly name: string;
      readonly shortDesc: string;
      readonly maxLevel: number;
      readonly costs: readonly number[];
    }>,
    levels: Record<T, number>,
    isUnlocked: (id: T) => boolean,
    bank: number,
    currencyLabel: string,
  ): string => {
    const byId = new Map(specs.map((s) => [s.id, s]));
    const tierTitles: Record<1 | 2 | 3, string> = {
      1: '第 1 层 · 初始基座（第 1 局解锁）',
      2: '第 2 层 · 分支协议（点亮第 1 层后逐步开启）',
      3: '第 3 层 · 指数质变（点亮第 2 层对应分支后显现）',
    };
    return ([1, 2, 3] as const)
      .map((tier) => {
        const items = specs.filter((s) => s.tier === tier);
        const gridCls = items.length === 2 ? 'tier-grid-2' : 'tier-grid-3';
        const cards = items
          .map((u) => {
            const unlocked = isUnlocked(u.id);
            const parent = u.requires ? byId.get(u.requires) : undefined;
            const lv = levels[u.id];
            const maxed = lv >= u.maxLevel;
            const cost = maxed ? 0 : u.costs[lv]!;
            const afford = unlocked && !maxed && bank >= cost;

            // Fog-of-war on Tier 3 whose Tier 2 parent is still locked
            if (!unlocked && tier === 3) {
              return `
                <div class="upg-card fogged">
                  <div>
                    <div class="upg-top">
                      <span class="upg-name">??? · 未知高阶节点</span>
                      <span class="upg-lv">未显现</span>
                    </div>
                    <div class="upg-desc">先解锁前置分支【${parent?.name ?? '第 2 层'}】即可揭开该质变能力</div>
                  </div>
                  <div class="upg-req">🔒 前置未解锁</div>
                </div>
              `;
            }

            if (!unlocked) {
              return `
                <div class="upg-card locked">
                  <div>
                    <div class="upg-top">
                      <span class="upg-name">🔒 ${u.name}</span>
                      <span class="upg-lv">0/${u.maxLevel}</span>
                    </div>
                    <div class="upg-desc">${u.shortDesc}</div>
                  </div>
                  <div class="upg-req">需先升级：${parent?.name ?? ''} Lv.1</div>
                </div>
              `;
            }

            return `
              <button class="upg-card ${afford ? 'affordable' : ''}" data-upg="${u.id}" ${afford ? '' : 'disabled'}>
                <div>
                  <div class="upg-top">
                    <span class="upg-name">${u.name}</span>
                    <span class="upg-lv">Lv.${lv}/${u.maxLevel}</span>
                  </div>
                  <div class="upg-desc">${u.shortDesc}</div>
                </div>
                <div class="upg-cost">${maxed ? '已满级' : `消耗 ${cost} ${currencyLabel}`}</div>
              </button>
            `;
          })
          .join('');
        return `
          <div class="tier-section">
            <div class="tier-label">${tierTitles[tier]}</div>
            <div class="${gridCls}">${cards}</div>
          </div>
        `;
      })
      .join('');
  };

  if (isArc) {
    const won = arcState.runWon === true;
    const bank = arcState.meta.crystals;
    const pct = Math.min(100, Math.round((arcState.time / arcState.runDuration) * 100));
    upgradeModal.innerHTML = `
      <div class="upgrade-head">
        <div>
          <h2>${won ? '⚡ 第 4 波彻底击穿！熔炉破墙胜利' : `💥 第 ${arcState.waveIndex} 波防线告破（已回收晶体）`}</h2>
          <div class="upgrade-sub">本局收获 +${arcState.runCrystals} 晶体 · 电容连爆 ${arcState.telemetry.novaCount} 次 · 导能击杀 ${arcState.telemetry.relayKills}/${arcState.telemetry.totalKills}</div>
        </div>
        <div class="bank-box">
          <div style="font-size:11px;color:#93a6c2">可用晶体</div>
          <div class="num">${bank}</div>
        </div>
      </div>
      <div class="progress-strip">
        <span>本局推进 ${arcState.time.toFixed(1)}s / ${arcState.runDuration}s</span>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        <span>历史最佳 ${arcState.meta.bestSurvivalSec.toFixed(1)}s · 波次 ${arcState.meta.bestWave}</span>
      </div>
      ${renderTieredTree(ARC_UPGRADES, arcState.meta.upgrades, (id) => isArcUpgradeUnlocked(arcState.meta, id), bank, '晶体')}
      <div class="upgrade-footer">
        <span class="hint">每次只能逐步点亮 1–2 个节点，点亮前置后立即揭示下一层分支！布局自动延续至下一局。</span>
        <button class="next-run-btn" id="btn-next-run">进入第 ${arcState.meta.runNumber + 1} 局 →</button>
      </div>
    `;
    upgradeModal.querySelectorAll<HTMLButtonElement>('.upg-card[data-upg]').forEach((btn) => {
      btn.onclick = () => {
        audio.unlock();
        arcState = applyArcRelayAction(arcState, { kind: 'buy_upgrade', upgradeId: btn.dataset.upg as ArcUpgradeId });
        renderUpgradeModal();
        renderBottomBar();
      };
    });
    upgradeModal.querySelector<HTMLButtonElement>('#btn-next-run')!.onclick = () => {
      audio.unlock();
      arcState = applyArcRelayAction(arcState, { kind: 'start_next_run' });
      renderUpgradeModal();
      renderBottomBar();
    };
  } else {
    const won = recoilState.runWon === true;
    const bank = recoilState.meta.alloy;
    const pct = Math.min(100, Math.round((recoilState.time / recoilState.runDuration) * 100));
    upgradeModal.innerHTML = `
      <div class="upgrade-head">
        <div>
          <h2>${won ? '🔥 第 4 波彻底清剿！熔核重炮胜利' : `💥 第 ${recoilState.waveIndex} 波堡垒告破（已回收合金）`}</h2>
          <div class="upgrade-sub">本局收获 +${recoilState.runAlloy} 合金 · 最高单次 ${recoilState.telemetry.maxSingleVentChain} 连熔爆 · 熔爆击杀 ${recoilState.telemetry.slagChainKills} · 破矿 ${recoilState.telemetry.oreShatters} 座</div>
        </div>
        <div class="bank-box">
          <div style="font-size:11px;color:#93a6c2">可用合金</div>
          <div class="num">${bank}</div>
        </div>
      </div>
      <div class="progress-strip">
        <span>本局推进 ${recoilState.time.toFixed(1)}s / ${recoilState.runDuration}s</span>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        <span>历史最佳 ${recoilState.meta.bestSurvivalSec.toFixed(1)}s · 波次 ${recoilState.meta.bestWave}</span>
      </div>
      ${renderTieredTree(RECOIL_UPGRADES, recoilState.meta.upgrades, (id) => isRecoilUpgradeUnlocked(recoilState.meta, id), bank, '合金')}
      <div class="upgrade-footer">
        <span class="hint">前期逐局升级破墙，解锁第 2–3 层贯通弹、熔岩泄压碎弹与红区爆震，感受指数爆发！</span>
        <button class="next-run-btn" id="btn-next-run">进入第 ${recoilState.meta.runNumber + 1} 局 →</button>
      </div>
    `;
    upgradeModal.querySelectorAll<HTMLButtonElement>('.upg-card[data-upg]').forEach((btn) => {
      btn.onclick = () => {
        audio.unlock();
        recoilState = applyRecoilBastionAction(recoilState, {
          kind: 'buy_upgrade',
          upgradeId: btn.dataset.upg as RecoilUpgradeId,
        });
        renderUpgradeModal();
        renderBottomBar();
      };
    });
    upgradeModal.querySelector<HTMLButtonElement>('#btn-next-run')!.onclick = () => {
      audio.unlock();
      recoilState = applyRecoilBastionAction(recoilState, { kind: 'start_next_run' });
      renderUpgradeModal();
      renderBottomBar();
    };
  }
}

// Switcher & utility buttons
document.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((btn) => {
  btn.onclick = () => {
    audio.unlock();
    const next = btn.dataset.toy as ToyId;
    if (next === activeToy) return;
    activeToy = next;
    draggingNodeId = null;
    lastUpgradeOverlayKey = '';
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
    renderBottomBar();
    renderUpgradeModal();
  };
});

muteBtn.onclick = () => {
  audio.setMuted(!audio.isMuted());
  muteBtn.textContent = audio.isMuted() ? '音效：关' : '音效：开';
};

resetBtn.onclick = () => {
  audio.unlock();
  if (activeToy === 'arc-relay') arcState = createArcRelayState(101);
  else recoilState = createRecoilBastionState(202);
  lastUpgradeOverlayKey = '';
  renderBottomBar();
  renderUpgradeModal();
};

// Canvas mouse/pointer controls
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('pointermove', (e) => {
  const pos = canvasToWorld(e.clientX, e.clientY);
  pointerX = pos.x;
  pointerY = pos.y;
  pointerInCanvas = true;
  if (activeToy === 'arc-relay') {
    arcState = applyArcRelayAction(arcState, { kind: 'move_cursor', x: pos.x, y: pos.y });
    if (draggingNodeId !== null) {
      arcState = applyArcRelayAction(arcState, { kind: 'move_node', nodeId: draggingNodeId, x: pos.x, y: pos.y });
    }
  } else {
    recoilState = applyRecoilBastionAction(recoilState, { kind: 'aim', x: pos.x, y: pos.y });
  }
});

canvas.addEventListener('pointerleave', () => {
  pointerInCanvas = false;
  draggingNodeId = null;
  if (activeToy === 'recoil-bastion') {
    recoilState = applyRecoilBastionAction(recoilState, { kind: 'set_overclock', held: false });
  }
});

canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  const pos = canvasToWorld(e.clientX, e.clientY);
  pointerX = pos.x;
  pointerY = pos.y;

  if (activeToy === 'arc-relay') {
    if (arcState.phase !== 'playing') return;
    const hitNode = arcState.nodes.find((n) => dist(n.x, n.y, pos.x, pos.y) <= 24);
    if (e.button === 2) {
      if (hitNode) {
        arcState = applyArcRelayAction(arcState, { kind: 'remove_node', nodeId: hitNode.id });
        renderBottomBar();
      }
      return;
    }
    if (hitNode) {
      draggingNodeId = hitNode.id;
    } else {
      const prevCount = arcState.nodes.length;
      arcState = applyArcRelayAction(arcState, {
        kind: 'place_node',
        relayKind: arcState.selectedKind,
        x: pos.x,
        y: pos.y,
      });
      if (arcState.nodes.length !== prevCount) {
        renderBottomBar();
      }
    }
  } else {
    if (recoilState.phase !== 'playing') return;
    recoilState = applyRecoilBastionAction(recoilState, { kind: 'aim', x: pos.x, y: pos.y });
    if (e.button === 2) {
      const wasRed = recoilState.heat >= RED_ZONE_THRESHOLD;
      recoilState = applyRecoilBastionAction(recoilState, { kind: 'vent' });
      shake = Math.max(shake, wasRed ? 12 : 4);
    } else if (e.button === 0) {
      recoilState = applyRecoilBastionAction(recoilState, { kind: 'set_overclock', held: true });
    }
  }
});

window.addEventListener('pointerup', () => {
  draggingNodeId = null;
  if (activeToy === 'recoil-bastion' && recoilState.overclockHeld) {
    recoilState = applyRecoilBastionAction(recoilState, { kind: 'set_overclock', held: false });
  }
});

window.addEventListener('keydown', (e) => {
  audio.unlock();
  if (activeToy === 'arc-relay') {
    if (e.key === '1') {
      arcState = applyArcRelayAction(arcState, { kind: 'select_kind', relayKind: 'prism' });
      renderBottomBar();
    } else if (e.key === '2') {
      arcState = applyArcRelayAction(arcState, { kind: 'select_kind', relayKind: 'capacitor' });
      renderBottomBar();
    } else if (e.key === '3') {
      arcState = applyArcRelayAction(arcState, { kind: 'select_kind', relayKind: 'vortex' });
      renderBottomBar();
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (arcState.phase === 'playing') {
        arcState = applyArcRelayAction(arcState, { kind: 'overdrive_wave' });
        shake = Math.max(shake, 8);
        renderBottomBar();
      }
    }
  } else {
    if (e.code === 'Space') {
      e.preventDefault();
      if (recoilState.phase === 'playing') {
        const wasRed = recoilState.heat >= RED_ZONE_THRESHOLD;
        recoilState = applyRecoilBastionAction(recoilState, { kind: 'vent' });
        shake = Math.max(shake, wasRed ? 12 : 4);
      }
    }
  }
});

// Expose debug hook for automated browser verification without affecting pure core
(window as unknown as Record<string, unknown>).__INC_TD__ = {
  getActiveToy: () => activeToy,
  getArcState: () => arcState,
  getRecoilState: () => recoilState,
  switchToy: (toy: ToyId) => {
    const btn = document.querySelector<HTMLButtonElement>(`.tab-btn[data-toy="${toy}"]`);
    btn?.click();
  },
};

renderBottomBar();

let lastTs = performance.now();
let accum = 0;
let lastHudMs = 0;

function frame(now: number): void {
  const dt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;
  accum += dt;
  shake = Math.max(0, shake - dt * 28);

  while (accum >= FIXED_DT) {
    accum -= FIXED_DT;
    if (activeToy === 'arc-relay') {
      arcState = applyArcRelayAction(arcState, { kind: 'tick', dt: FIXED_DT });
      for (const cue of arcState.sfxQueue) {
        audio.playArcCue(cue);
        if (cue === 'nova' || cue === 'shield_break') shake = Math.max(shake, 7);
        if (cue === 'hit') shake = Math.max(shake, 9);
      }
    } else {
      recoilState = applyRecoilBastionAction(recoilState, { kind: 'tick', dt: FIXED_DT });
      for (const cue of recoilState.sfxQueue) {
        audio.playRecoilCue(cue);
        if (cue.kind === 'vent') shake = Math.max(shake, 14);
        else if (cue.kind === 'chain_boom') shake = Math.max(shake, Math.min(18, 6 + (cue.step ?? 1) * 1.8));
        else if (cue.kind === 'laser') shake = Math.max(shake, 8);
        else if (cue.kind === 'crash' || cue.kind === 'ore') shake = Math.max(shake, 6.5);
        else if (cue.kind === 'hit' || cue.kind === 'overheat') shake = Math.max(shake, 10);
      }
    }
  }

  if (activeToy === 'arc-relay') {
    renderArcRelay(ctx, arcState, {
      hoverX: pointerX,
      hoverY: pointerY,
      pointerInCanvas,
      draggingNodeId,
      shake,
    });
  } else {
    renderRecoilBastion(ctx, recoilState, { shake });
  }

  if (now - lastHudMs >= 80) {
    lastHudMs = now;
    renderHud();
    if (activeToy === 'recoil-bastion') {
      const ventBtn = bottomBarEl.querySelector<HTMLButtonElement>('#btn-vent');
      if (ventBtn) {
        const inRed = recoilState.heat >= RED_ZONE_THRESHOLD && recoilState.overheatTimer <= 0;
        const markedCount = recoilState.enemies.filter((e) => e.hp > 0 && e.slagStacks > 0).length;
        ventBtn.disabled = recoilState.overheatTimer > 0;
        ventBtn.classList.toggle('hot', inRed);
        ventBtn.textContent = inRed
          ? `🔥 [右键 / 空格] 熔核引爆（红区就绪！引爆 ${markedCount} 处熔核）`
          : `🔥 [右键 / 空格] 熔核引爆（热量 ${Math.round(recoilState.heat)}% / 70%进红区）`;
      }
    }
    renderUpgradeModal();
  }

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

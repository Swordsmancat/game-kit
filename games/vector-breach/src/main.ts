import './style.css';
import { SECTOR_BLUEPRINTS } from './core/sectors';
import {
  applyVectorBreachAction,
  countGridThreats,
  createVectorBreachState,
  getMechSkills,
  getReachableTiles,
  getValidAttackTargets,
  idxAt,
  previewWeaponEffect,
  unitAt,
} from './core/vectorBreachCore';
import {
  BOARD_SIZE,
  MOD_SPECS,
  SKILL_SPECS,
  TOTAL_SECTORS,
  type ActionPreviewSummary,
  type ModId,
  type ResolutionCue,
  type SkillId,
  type UnitEntity,
  type VectorBreachState,
} from './core/types';
import { VectorAudio } from './audio/vectorAudio';
import {
  createVectorVfxState,
  emitCueVfx,
  renderVectorBreach,
  stepVectorVfx,
} from './render/vectorRenderer';

const ENEMY_NAMES: Record<string, { name: string; desc: string }> = {
  beetle: { name: '冲撞甲虫', desc: '近战 2 伤 + 击退 1 格（易被顶进熔岩或改道撞友军）' },
  hornet: { name: '激光飞蜂（飞行）', desc: '悬停越过熔岩！直线 2 格穿透激光（极佳友伤诱饵）' },
  mortar_bug: { name: '迫击酸虫', desc: '隔空 2–4 格轰击 2 伤并震退周围 4 格（推偏 1 格即可反杀友军！）' },
  spore: { name: '自爆孢子', desc: '死亡立即十字连爆 2 破甲伤 + 震退四邻（多米诺连锁引信！）' },
  juggernaut: { name: '重甲犀虫（护甲）', desc: '护甲减免 1 点直伤！必须靠熔岩秒杀、连撞、地雷或友伤破甲！' },
  colossus: { name: '钢铁巨像（BOSS·重型）', desc: '每回合双轴齐射（3 格激光 + 地震推击），坠岩灼伤 3 血并反弹！' },
};

const MECH_NAMES: Record<string, string> = {
  vanguard: '先锋冲锋甲',
  weaver: '相位牵引甲',
  prism: '折光狙击甲',
};

const audio = new VectorAudio();
let state: VectorBreachState = createVectorBreachState(101);
let vfx = createVectorVfxState();
let selectedUnitId: number | null = null;
let selectedSkill: SkillId | null = null;
let hoverTile: { x: number; y: number } | null = null;
let animTime = 0;
let pendingCueQueue: Array<{ cue: ResolutionCue; delay: number; chainIdx: number }> = [];
let visualBoardOverride: VectorBreachState | null = null;
let overrideTimer = 0;
let activeCueSpotlight: { x: number; y: number } | null = null;
let spotlightTimer = 0;
let recentBattleLog: string[] = [];
let lastUiSig = '';

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <header class="topbar">
    <div class="brand">
      <span class="brand-badge">VECTOR BREACH</span>
      <strong>移阵反杀</strong>
    </div>
    <div class="stats-row" id="stats-row"></div>
    <div class="top-controls">
      <button class="util-btn" id="btn-mute">音效：开</button>
      <button class="util-btn" id="btn-reset-campaign">新战役</button>
    </div>
  </header>

  <main class="workspace">
    <section class="board-stage">
      <div class="sector-banner" id="sector-banner"></div>
      <canvas id="board" width="608" height="608"></canvas>
      <div class="modal-overlay hidden" id="modal-overlay">
        <div class="modal-card" id="modal-card"></div>
      </div>
    </section>

    <aside class="sidebar">
      <div class="side-card">
        <div class="side-title"><span>回合战术控制</span><span id="threat-badge"></span></div>
        <div class="turn-controls">
          <button class="end-turn-btn" id="btn-end-turn">▶ [空格] 结束回合（结算敌方攻势）</button>
          <div class="sub-ctrl-row">
            <button class="sub-btn" id="btn-undo">↩ [Z] 撤回移动</button>
            <button class="sub-btn" id="btn-reset-turn">↺ [R] 重置本回合 (1)</button>
          </div>
        </div>
      </div>

      <div class="side-card">
        <div class="side-title"><span>机甲小队（点击选中 / Tab 切换）</span></div>
        <div class="squad-list" id="squad-list"></div>
      </div>

      <div class="side-card" style="flex:1">
        <div class="side-title"><span>技能瞄准 / 战地情报</span><span style="color:#6d85a8">悬停实时推演后果</span></div>
        <div class="intel-body" id="intel-body"></div>
      </div>
    </aside>
  </main>

  <footer class="bottombar">
    <div class="skill-dock" id="skill-dock"></div>
    <div class="hint-line">选机甲 → 蓝格移动 → 选技能悬停看<strong>连撞/坠岩/友伤预演</strong> → 点击发射 · 右键取消瞄准</div>
  </footer>
`;

const canvas = document.querySelector<HTMLCanvasElement>('#board')!;
const ctx = canvas.getContext('2d')!;
const statsRow = document.querySelector<HTMLDivElement>('#stats-row')!;
const sectorBanner = document.querySelector<HTMLDivElement>('#sector-banner')!;
const threatBadge = document.querySelector<HTMLSpanElement>('#threat-badge')!;
const endTurnBtn = document.querySelector<HTMLButtonElement>('#btn-end-turn')!;
const undoBtn = document.querySelector<HTMLButtonElement>('#btn-undo')!;
const resetTurnBtn = document.querySelector<HTMLButtonElement>('#btn-reset-turn')!;
const squadListEl = document.querySelector<HTMLDivElement>('#squad-list')!;
const intelBodyEl = document.querySelector<HTMLDivElement>('#intel-body')!;
const skillDockEl = document.querySelector<HTMLDivElement>('#skill-dock')!;
const modalOverlay = document.querySelector<HTMLDivElement>('#modal-overlay')!;
const modalCard = document.querySelector<HTMLDivElement>('#modal-card')!;
const muteBtn = document.querySelector<HTMLButtonElement>('#btn-mute')!;
const resetCampaignBtn = document.querySelector<HTMLButtonElement>('#btn-reset-campaign')!;

function getSelectedMech(): UnitEntity | null {
  if (selectedUnitId === null) return null;
  return state.units.find((u) => u.id === selectedUnitId && u.team === 'player' && u.hp > 0) ?? null;
}

function autoSelectNextReadyMech(): void {
  const ready = state.units.find((u) => u.team === 'player' && u.hp > 0 && !u.acted);
  selectedUnitId = ready ? ready.id : null;
  selectedSkill = null;
}

function enqueueCues(cues: readonly ResolutionCue[], spacingSec: number): number {
  let acc = 0;
  cues.forEach((cue, i) => {
    pendingCueQueue.push({ cue, delay: acc, chainIdx: i });
    const step = cue.kind === 'push' || cue.kind === 'move' ? 0.06 : spacingSec;
    acc += step;
  });
  return acc;
}

function summarizeCuesToLog(cues: readonly ResolutionCue[], clearWhenEmpty = false): void {
  const entries: string[] = [];
  for (const c of cues) {
    if (c.kind === 'friendly_fire') entries.push(`⚡ 敌军自相残杀 (${c.label ?? '友伤'})`);
    else if (c.kind === 'magma_kill') entries.push(`💀 ${c.label ?? '坠入熔岩秒杀!'}`);
    else if (c.kind === 'spore_boom') entries.push(`💥 孢子连锁爆炸！`);
    else if (c.kind === 'mine_boom') entries.push(`💥 震荡地雷引爆！`);
    else if (c.kind === 'grid_hit') entries.push(`⚠ 城市电网受损 -1！`);
    else if (c.kind === 'spawn_block') entries.push(`🛡 堵死敌方增援裂隙！`);
    else if (c.kind === 'boss_attack') entries.push(`🔥 钢铁巨像双轴齐射！`);
  }
  if (entries.length > 0) {
    recentBattleLog = entries.slice(-4);
  } else if (clearWhenEmpty) {
    recentBattleLog = [];
  }
}

function clientToTile(clientX: number, clientY: number): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  const nx = (clientX - rect.left) / rect.width;
  const ny = (clientY - rect.top) / rect.height;
  return {
    x: Math.max(0, Math.min(BOARD_SIZE - 1, Math.floor(nx * BOARD_SIZE))),
    y: Math.max(0, Math.min(BOARD_SIZE - 1, Math.floor(ny * BOARD_SIZE))),
  };
}

function renderSkillDock(): void {
  const mech = getSelectedMech();
  if (!mech || state.phase !== 'player_turn') {
    skillDockEl.innerHTML = `<div style="color:#8da6c8;font-size:12px">点击右侧小队面板或场上未行动的机甲选择移动与技能</div>`;
    return;
  }
  const skills = getMechSkills(state, mech.role!);
  skillDockEl.innerHTML =
    `<button class="skill-btn ${selectedSkill === null ? 'selected' : ''}" data-skill="">
      <span class="sk-key">[Esc]</span>
      <span class="sk-meta"><span class="sk-name">移动模式</span><span class="sk-sub">${mech.moved ? '已移动(可 Z 撤回)' : `移动力 ${mech.moveRange} 格`}</span></span>
    </button>` +
    skills
      .map((sk, idx) => {
        const sp = SKILL_SPECS[sk];
        const sel = selectedSkill === sk;
        return `
          <button class="skill-btn ${sel ? 'selected' : ''}" data-skill="${sk}" ${mech.acted ? 'disabled' : ''} title="${sp.summary}">
            <span class="sk-key">[${idx + 1}]</span>
            <span class="sk-meta">
              <span class="sk-name">${sp.name}</span>
              <span class="sk-sub">射程 ${sp.range} 格</span>
            </span>
          </button>
        `;
      })
      .join('');

  skillDockEl.querySelectorAll<HTMLButtonElement>('.skill-btn').forEach((btn) => {
    btn.onclick = () => {
      audio.unlock();
      btn.blur();
      const val = btn.dataset.skill;
      selectedSkill = val ? (val as SkillId) : null;
      audio.playUi('select');
      lastUiSig = '';
      syncUi();
    };
  });
}

function renderIntel(preview: ActionPreviewSummary | null): void {
  if (preview?.legal && selectedSkill) {
    const sp = SKILL_SPECS[selectedSkill];
    intelBodyEl.innerHTML = `
      <div style="color:#ffe066;font-weight:800;margin-bottom:4px">🎯 实时推演：${sp.name}</div>
      <div class="preview-pills">
        ${preview.gridThreatDelta < 0 ? `<span class="pill good">🛡 救下 ${-preview.gridThreatDelta} 处电网</span>` : ''}
        ${preview.gridDamageCaused > 0 ? `<span class="pill bad">⚠ 会撞毁我方电网 -${preview.gridDamageCaused}</span>` : ''}
        ${preview.magmaKills > 0 ? `<span class="pill good">💀 坠岩秒杀 ×${preview.magmaKills}</span>` : ''}
        ${preview.friendlyFirePredicted > 0 ? `<span class="pill gold">⚡ 触发友军误伤！</span>` : ''}
        ${preview.kills > 0 ? `<span class="pill good">预计击杀 ${preview.kills} 敌</span>` : `<span class="pill">预计伤害 ${preview.totalDamage}</span>`}
      </div>
      <div style="margin-top:6px;color:#b4cae6">${sp.summary}</div>
    `;
    return;
  }

  if (hoverTile) {
    const occ = unitAt(state, hoverTile.x, hoverTile.y);
    const tile = state.tiles[idxAt(hoverTile.x, hoverTile.y)]!;
    const rift = state.rifts.find((r) => r.x === hoverTile!.x && r.y === hoverTile!.y);
    if (occ && occ.team === 'enemy') {
      const info = ENEMY_NAMES[occ.enemyKind!]!;
      intelBodyEl.innerHTML = `
        <div style="color:#ff8e99;font-weight:800;margin-bottom:3px">${info.name}（HP ${occ.hp}/${occ.maxHp}${occ.armored ? ' · 护甲-1' : ''}${occ.flying ? ' · 飞行' : ''}）</div>
        <div style="color:#d6e4f7">${info.desc}</div>
        ${occ.frozen ? `<div style="margin-top:5px;color:#7ce8ff">❄ 已被冻结：本回合无法攻击！</div>` : occ.intent ? `<div style="margin-top:5px;color:#ffe066">⚠ 下回合意图：造成 ${occ.intent.damage} 点伤害${occ.intent.push > 0 ? `并击退 ${occ.intent.push} 格` : ''}——可用位移把它推偏或改道打友军！</div>` : `<div style="margin-top:5px;color:#8ea6c7">当前未锁定目标</div>`}
      `;
      return;
    }
    if (rift) {
      intelBodyEl.innerHTML = `
        <div style="color:#e29eff;font-weight:800;margin-bottom:3px">🌀 增援裂隙（下回合钻出：${ENEMY_NAMES[rift.enemyKind]?.name ?? rift.enemyKind}）</div>
        <div>让机甲站上去，或把敌人推到裂隙上，即可<strong>堵死增援</strong>并对站立者造成 1 点破甲伤！</div>
      `;
      return;
    }
    if (tile !== 'ground') {
      const tileMap: Record<string, [string, string]> = {
        magma: ['🔥 熔岩深渊', '非飞行单位被推入或拉入即刻秒杀（钢铁巨像受 3 点破甲灼伤并弹回）！'],
        building: ['⚡ 城市电网建筑', '受到敌方攻击或单位撞击会扣 1 点永久电网血量！全战役共享 7 点电网，归零即失败。'],
        mine: ['💥 震荡地雷', '任何单位踩上或被推入即刻引爆：2 点破甲伤害 + 震退周围 4 格！'],
        cracked: ['🪨 脆裂熔岩板', '承受任意伤害或撞击后会塌陷成永久熔岩坑！'],
        mountain: ['⛰ 黑曜石山体', '不可通行；把敌人撞上去造成 +1 破甲撞击伤（撞击 2 次碎裂）。'],
      };
      const [title, desc] = tileMap[tile]!;
      intelBodyEl.innerHTML = `<div style="color:#ffe066;font-weight:800;margin-bottom:3px">${title}</div><div>${desc}</div>`;
      return;
    }
  }

  const mech = getSelectedMech();
  const logHtml =
    recentBattleLog.length > 0
      ? `<div style="margin-top:8px;padding-top:6px;border-top:1px solid #233450;font-size:11px;color:#b8cde8">
          <div style="color:#7e98bc;font-weight:700;margin-bottom:3px">上步结算战报：</div>
          ${recentBattleLog.map((l) => `<div>• ${l}</div>`).join('')}
         </div>`
      : '';
  if (mech) {
    const skills = getMechSkills(state, mech.role!);
    const activeMods = state.installedMods.filter((m) => MOD_SPECS[m].mech === mech.role);
    intelBodyEl.innerHTML = `
      <div style="color:#6ef7ff;font-weight:800;margin-bottom:4px">当前选中：${MECH_NAMES[mech.role!]}（HP ${mech.hp}/${mech.maxHp}）</div>
      ${skills.map((sk, i) => `<div style="margin-bottom:4px"><strong style="color:#eaf1fc">[${i + 1}] ${SKILL_SPECS[sk].name}</strong>：${SKILL_SPECS[sk].summary}</div>`).join('')}
      ${activeMods.length > 0 ? `<div style="margin-top:6px;color:#ffe066">★ 已装模组：${activeMods.map((m) => MOD_SPECS[m].name).join('、')}</div>` : ''}
      ${logHtml}
    `;
  } else {
    intelBodyEl.innerHTML = `
      <div style="color:#eaf1fc;font-weight:800;margin-bottom:4px">所有机甲均已行动！</div>
      <div>按 <strong>[空格]</strong> 结束回合观看敌方攻势与友伤连锁结算，或按 <strong>[R]</strong> 重置本回合尝试更帅的连招！</div>
      ${logHtml}
    `;
  }
}

function renderShopOrEndModal(): void {
  if (state.phase === 'player_turn') {
    modalOverlay.classList.add('hidden');
    return;
  }
  modalOverlay.classList.remove('hidden');

  if (state.phase === 'shop') {
    const perfect = state.sectorGridDamage === 0;
    const bp = SECTOR_BLUEPRINTS[state.sectorIndex - 1]!;
    const modEntries = Object.values(MOD_SPECS);
    modalCard.innerHTML = `
      <div class="shop-head">
        <h2>⚙ 第 ${state.sectorIndex} 战区【${bp.name}】守卫成功！</h2>
        <div class="shop-scrap">可用废料：<strong>${state.scrap} 废料</strong> ${perfect ? '<span class="perfect-tag">✨ 零电网损伤 +1 额外赏金</span>' : ''}</div>
      </div>
      <p class="shop-sub">当前城市电网：<strong>${state.gridHp}/${state.maxGridHp}</strong>（战区间永久保留；全部机甲已自动满血整备！废料稀缺，请谨慎抉择形态模组与电网修复）</p>
      <div class="mod-grid">
        ${modEntries
          .map((m) => {
            const owned = state.installedMods.includes(m.id);
            const afford = state.scrap >= m.cost;
            return `
              <button class="mod-card ${owned ? 'owned' : ''}" data-mod="${m.id}" ${owned || !afford ? 'disabled' : ''}>
                <div class="mod-top"><span>${MECH_NAMES[m.mech]} · <strong>${m.name}</strong></span><span class="mod-cost">${owned ? '已安装' : `${m.cost} 废料`}</span></div>
                <div class="mod-tag">${m.shortTag}</div>
                <div class="mod-desc">${m.desc}</div>
              </button>
            `;
          })
          .join('')}
      </div>
      <div class="service-row">
        <button class="service-btn" id="btn-repair-grid" ${state.scrap < 3 || state.gridHp >= state.maxGridHp ? 'disabled' : ''}>⚡ 修复城市电网 +2（3 废料）</button>
        <button class="service-btn" id="btn-buy-shields" ${state.scrap < 3 || state.nextSectorShields ? 'disabled' : ''}>🛡 ${state.nextSectorShields ? '下战区护盾已装填' : '全队开局护盾电池（3 废料）'}</button>
      </div>
      <button class="end-turn-btn" id="btn-next-sector" style="margin-top:14px">▶ 部署前往第 ${state.sectorIndex + 1} 战区【${SECTOR_BLUEPRINTS[state.sectorIndex]!.name}】</button>
    `;

    modalCard.querySelectorAll<HTMLButtonElement>('.mod-card').forEach((btn) => {
      btn.onclick = () => {
        audio.unlock();
        state = applyVectorBreachAction(state, { kind: 'buy_mod', mod: btn.dataset.mod as ModId });
        audio.playUi('shop');
        lastUiSig = '';
        syncUi();
      };
    });
    modalCard.querySelector<HTMLButtonElement>('#btn-repair-grid')!.onclick = () => {
      audio.unlock();
      state = applyVectorBreachAction(state, { kind: 'repair_grid' });
      audio.playUi('shop');
      lastUiSig = '';
      syncUi();
    };
    modalCard.querySelector<HTMLButtonElement>('#btn-buy-shields')!.onclick = () => {
      audio.unlock();
      state = applyVectorBreachAction(state, { kind: 'buy_shields' });
      audio.playUi('shop');
      lastUiSig = '';
      syncUi();
    };
    modalCard.querySelector<HTMLButtonElement>('#btn-next-sector')!.onclick = () => {
      audio.unlock();
      state = applyVectorBreachAction(state, { kind: 'next_sector' });
      recentBattleLog = [];
      autoSelectNextReadyMech();
      audio.playUi('select');
      lastUiSig = '';
      syncUi();
    };
    return;
  }

  // Won or Lost
  const won = state.phase === 'won';
  modalCard.innerHTML = `
    <h2>${won ? '🏆 移阵反杀 · 钢铁巨像已击溃！' : '💥 城市电网彻底瘫痪'}</h2>
    <p class="shop-sub">${won ? '你用空间位移、熔岩秒杀与友军改道守住了全部 4 座战区！试试换一套完全不同的形态模组重玩吧。' : `防线在第 ${state.sectorIndex} 战区失守——善用 [Z] 撤回与 [R] 本回合重置，多把敌人推偏改道打友军或顶进熔岩！`}</p>
    <div class="end-stats">
      <div class="end-stat"><div class="n">${state.telemetry.magmaKills}</div><div class="t">熔岩秒杀</div></div>
      <div class="end-stat"><div class="n">${state.telemetry.friendlyFireHits}</div><div class="t">友军误伤</div></div>
      <div class="end-stat"><div class="n">${state.telemetry.threatsNegated}</div><div class="t">化解电网危机</div></div>
      <div class="end-stat"><div class="n">${state.gridHp}/${state.maxGridHp}</div><div class="t">最终电网</div></div>
    </div>
    <button class="end-turn-btn" id="btn-play-again">开启新战役（新随机种子）</button>
  `;
  modalCard.querySelector<HTMLButtonElement>('#btn-play-again')!.onclick = () => {
    audio.unlock();
    state = createVectorBreachState(state.seed + 19);
    vfx = createVectorVfxState();
    pendingCueQueue = [];
    recentBattleLog = [];
    autoSelectNextReadyMech();
    lastUiSig = '';
    syncUi();
  };
}

function computeHoverPreview(): ActionPreviewSummary | null {
  const mech = getSelectedMech();
  if (!mech || !selectedSkill || !hoverTile || state.phase !== 'player_turn') return null;
  const targets = getValidAttackTargets(state, mech, selectedSkill);
  if (!targets.some((t) => t.x === hoverTile!.x && t.y === hoverTile!.y)) return null;
  return previewWeaponEffect(state, mech.id, selectedSkill, hoverTile.x, hoverTile.y);
}

function syncUi(): void {
  const preview = computeHoverPreview();
  const threats = countGridThreats(state);
  const sig = `${state.phase}:${state.sectorIndex}:${state.turnIndex}:${state.gridHp}:${state.scrap}:${state.resetsLeft}:${selectedUnitId}:${selectedSkill}:${hoverTile?.x ?? -1},${hoverTile?.y ?? -1}:${state.installedMods.join(',')}:${state.units.map((u) => `${u.id}:${u.x},${u.y}:${u.hp}:${u.moved}:${u.acted}`).join('|')}`;
  if (sig === lastUiSig) return;
  lastUiSig = sig;

  const bp = SECTOR_BLUEPRINTS[state.sectorIndex - 1]!;
  sectorBanner.innerHTML = `<strong>第 ${state.sectorIndex}/${TOTAL_SECTORS} 战区 · ${bp.name}</strong><span>${bp.subtitle}</span>`;

  statsRow.innerHTML = `
    <div class="stat-pill grid ${state.gridHp <= 2 ? 'low' : ''}"><span class="lbl">城市电网</span><span class="val">${state.gridHp}/${state.maxGridHp}</span></div>
    <div class="stat-pill turn"><span class="lbl">坚守回合</span><span class="val">${Math.min(state.turnIndex, state.maxTurns)}/${state.maxTurns}</span></div>
    <div class="stat-pill scrap"><span class="lbl">废料</span><span class="val">${state.scrap}</span></div>
    <div class="stat-pill"><span class="lbl">坠岩 / 友伤</span><span class="val">${state.telemetry.magmaKills} / ${state.telemetry.friendlyFireHits}</span></div>
  `;

  threatBadge.textContent = threats > 0 ? `⚠ ${threats} 处电网受袭` : '✓ 当前电网安全';
  threatBadge.style.color = threats > 0 ? '#ff6b7a' : '#4ce39a';

  const mech = getSelectedMech();
  undoBtn.disabled = !mech || mech.acted || mech.movedFromX === undefined;
  resetTurnBtn.disabled = state.phase !== 'player_turn' || state.resetsLeft <= 0;
  resetTurnBtn.textContent = `↺ [R] 重置本回合 (${state.resetsLeft})`;
  endTurnBtn.disabled = state.phase !== 'player_turn';

  const mechs = state.units.filter((u) => u.team === 'player');
  squadListEl.innerHTML = mechs
    .map((m) => {
      const sel = m.id === selectedUnitId;
      const mods = state.installedMods.filter((id) => MOD_SPECS[id].mech === m.role);
      const dead = m.hp <= 0;
      return `
        <button class="mech-card ${sel ? 'selected' : ''} ${m.acted || dead ? 'done' : ''}" data-unit="${m.id}" ${dead ? 'disabled' : ''}>
          <div class="mech-head">
            <span class="mech-dot dot-${m.role}"></span>
            <strong>${MECH_NAMES[m.role!]}</strong>
            <span class="mech-hp">${dead ? '离线' : `HP ${m.hp}/${m.maxHp}`}${m.shielded ? ' 🛡' : ''}</span>
          </div>
          <div class="mech-meta">
            <span>${dead ? '下战区恢复' : m.acted ? '✓ 本回合已行动' : m.moved ? '已移动 · 待开火' : '● 待命（可移可攻）'}</span>
            ${mods.length > 0 ? `<span class="mod-pill">★ ${mods.map((id) => MOD_SPECS[id].name).join('/')}</span>` : ''}
          </div>
        </button>
      `;
    })
    .join('');

  squadListEl.querySelectorAll<HTMLButtonElement>('.mech-card').forEach((btn) => {
    btn.onclick = () => {
      audio.unlock();
      selectedUnitId = Number(btn.dataset.unit);
      selectedSkill = null;
      audio.playUi('select');
      lastUiSig = '';
      syncUi();
    };
  });

  renderSkillDock();
  renderIntel(preview);
  renderShopOrEndModal();
}

// Controls
function doEndTurn(): void {
  if (state.phase !== 'player_turn' || overrideTimer > 0) return;
  audio.unlock();
  endTurnBtn.blur();
  const preEndState = state;
  const nextState = applyVectorBreachAction(state, { kind: 'end_turn' });
  state = nextState;
  summarizeCuesToLog(state.lastCues, true);
  const totalAnim = enqueueCues(state.lastCues, 0.24);
  if (state.lastCues.length > 0 && state.phase === 'player_turn') {
    // Hold pre-movement board briefly while enemies visibly fire from their telegraphed tiles!
    visualBoardOverride = preEndState;
    overrideTimer = Math.min(0.85, Math.max(0.32, totalAnim * 0.72));
  }
  if (state.phase === 'won') audio.playUi('win');
  else if (state.phase === 'lost') audio.playUi('lose');
  autoSelectNextReadyMech();
  lastUiSig = '';
  syncUi();
}

endTurnBtn.onclick = doEndTurn;

undoBtn.onclick = () => {
  const mech = getSelectedMech();
  if (!mech) return;
  audio.unlock();
  state = applyVectorBreachAction(state, { kind: 'undo_move', unitId: mech.id });
  selectedSkill = null;
  audio.playUi('undo');
  lastUiSig = '';
  syncUi();
};

resetTurnBtn.onclick = () => {
  if (state.phase !== 'player_turn' || state.resetsLeft <= 0) return;
  audio.unlock();
  resetTurnBtn.blur();
  state = applyVectorBreachAction(state, { kind: 'reset_turn' });
  recentBattleLog = [];
  audio.playUi('undo');
  autoSelectNextReadyMech();
  lastUiSig = '';
  syncUi();
};

muteBtn.onclick = () => {
  audio.setMuted(!audio.isMuted());
  muteBtn.textContent = audio.isMuted() ? '音效：关' : '音效：开';
};

resetCampaignBtn.onclick = () => {
  audio.unlock();
  resetCampaignBtn.blur();
  state = createVectorBreachState(101);
  vfx = createVectorVfxState();
  pendingCueQueue = [];
  recentBattleLog = [];
  autoSelectNextReadyMech();
  lastUiSig = '';
  syncUi();
};

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointermove', (e) => {
  const t = clientToTile(e.clientX, e.clientY);
  if (!hoverTile || hoverTile.x !== t.x || hoverTile.y !== t.y) {
    hoverTile = t;
    lastUiSig = '';
    syncUi();
  }
});
canvas.addEventListener('pointerleave', () => {
  hoverTile = null;
  lastUiSig = '';
  syncUi();
});

canvas.addEventListener('pointerdown', (e) => {
  if (state.phase !== 'player_turn') return;
  audio.unlock();
  if (e.button === 2) {
    selectedSkill = null;
    lastUiSig = '';
    syncUi();
    return;
  }

  const { x, y } = clientToTile(e.clientX, e.clientY);
  const mech = getSelectedMech();

  // 1. If aiming a skill & clicked valid target -> FIRE!
  if (mech && selectedSkill) {
    const valid = getValidAttackTargets(state, mech, selectedSkill);
    if (valid.some((t) => t.x === x && t.y === y)) {
      state = applyVectorBreachAction(state, { kind: 'attack', unitId: mech.id, skill: selectedSkill, tx: x, ty: y });
      summarizeCuesToLog(state.lastCues);
      enqueueCues(state.lastCues, 0.13);
      selectedSkill = null;
      if (state.phase === 'won') audio.playUi('win');
      else if (state.phase === 'lost') audio.playUi('lose');
      else autoSelectNextReadyMech();
      lastUiSig = '';
      syncUi();
      return;
    }
  }

  // 2. Clicked a player Mech -> select it!
  const clickedUnit = unitAt(state, x, y);
  if (clickedUnit && clickedUnit.team === 'player' && clickedUnit.hp > 0) {
    selectedUnitId = clickedUnit.id;
    selectedSkill = null;
    audio.playUi('select');
    lastUiSig = '';
    syncUi();
    return;
  }

  // 3. If Mech can move to clicked tile -> MOVE & auto-ready primary skill!
  if (mech && !mech.moved && !mech.acted) {
    const reach = getReachableTiles(state, mech);
    if (reach.some((t) => t.x === x && t.y === y)) {
      state = applyVectorBreachAction(state, { kind: 'move', unitId: mech.id, x, y });
      enqueueCues(state.lastCues, 0.08);
      audio.playUi('move');
      // Auto-arm skill [1] right after moving so player can immediately hover enemies for previews!
      const skills = getMechSkills(state, mech.role!);
      selectedSkill = skills[0] ?? null;
      lastUiSig = '';
      syncUi();
      return;
    }
  }

  // 4. Clicked an enemy while Mech is selected (not yet aiming) -> auto-arm Skill 1 if enemy is a valid target!
  if (mech && !mech.acted && !selectedSkill && clickedUnit?.team === 'enemy') {
    const skills = getMechSkills(state, mech.role!);
    for (const sk of skills) {
      if (getValidAttackTargets(state, mech, sk).some((t) => t.x === x && t.y === y)) {
        selectedSkill = sk;
        audio.playUi('select');
        lastUiSig = '';
        syncUi();
        return;
      }
    }
  }
});

window.addEventListener('keydown', (e) => {
  if (state.phase !== 'player_turn') return;
  audio.unlock();
  const mech = getSelectedMech();
  const digitIdx =
    e.key === '1' || e.code === 'Digit1'
      ? 0
      : e.key === '2' || e.code === 'Digit2'
        ? 1
        : e.key === '3' || e.code === 'Digit3'
          ? 2
          : -1;
  if (e.code === 'Space') {
    e.preventDefault();
    doEndTurn();
  } else if (digitIdx >= 0) {
    e.preventDefault();
    if (mech && !mech.acted) {
      const skills = getMechSkills(state, mech.role!);
      const sk = skills[digitIdx];
      if (sk) {
        selectedSkill = sk;
        audio.playUi('select');
        lastUiSig = '';
        syncUi();
      }
    }
  } else if (e.key.toLowerCase() === 'z') {
    if (mech && !mech.acted && mech.movedFromX !== undefined) {
      state = applyVectorBreachAction(state, { kind: 'undo_move', unitId: mech.id });
      selectedSkill = null;
      audio.playUi('undo');
      lastUiSig = '';
      syncUi();
    }
  } else if (e.key.toLowerCase() === 'r') {
    if (state.resetsLeft > 0) {
      state = applyVectorBreachAction(state, { kind: 'reset_turn' });
      audio.playUi('undo');
      autoSelectNextReadyMech();
      lastUiSig = '';
      syncUi();
    }
  } else if (e.key === 'Tab') {
    e.preventDefault();
    const ready = state.units.filter((u) => u.team === 'player' && u.hp > 0 && !u.acted);
    if (ready.length > 0) {
      const curIdx = ready.findIndex((m) => m.id === selectedUnitId);
      selectedUnitId = ready[(curIdx + 1) % ready.length]!.id;
      selectedSkill = null;
      audio.playUi('select');
      lastUiSig = '';
      syncUi();
    }
  } else if (e.key === 'Escape') {
    selectedSkill = null;
    lastUiSig = '';
    syncUi();
  }
});

(window as unknown as Record<string, unknown>).__VECTOR_BREACH__ = {
  getState: () => state,
};

autoSelectNextReadyMech();
syncUi();

let lastTs = performance.now();
function loop(now: number): void {
  const dt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;
  animTime += dt;

  // Dispatch staggered animated choreography cues!
  if (overrideTimer > 0) {
    overrideTimer = Math.max(0, overrideTimer - dt);
    if (overrideTimer === 0) {
      visualBoardOverride = null;
    }
  }
  if (spotlightTimer > 0) {
    spotlightTimer = Math.max(0, spotlightTimer - dt);
    if (spotlightTimer === 0) activeCueSpotlight = null;
  }
  if (pendingCueQueue.length > 0) {
    const keep: typeof pendingCueQueue = [];
    for (const item of pendingCueQueue) {
      item.delay -= dt;
      if (item.delay <= 0) {
        emitCueVfx(vfx, item.cue);
        audio.playCue(item.cue, item.chainIdx);
        if (item.cue.kind !== 'move' && item.cue.kind !== 'push') {
          activeCueSpotlight = { x: item.cue.ax, y: item.cue.ay };
          spotlightTimer = 0.24;
        }
      } else {
        keep.push(item);
      }
    }
    pendingCueQueue = keep;
  }

  stepVectorVfx(vfx, dt);

  const displayState = visualBoardOverride ?? state;
  const mech = visualBoardOverride ? null : getSelectedMech();
  const reachableTiles =
    displayState.phase === 'player_turn' && mech && !mech.moved && !mech.acted && !selectedSkill
      ? getReachableTiles(displayState, mech)
      : [];
  const attackTargets =
    displayState.phase === 'player_turn' && mech && selectedSkill && !mech.acted
      ? getValidAttackTargets(displayState, mech, selectedSkill)
      : [];
  const preview = visualBoardOverride ? null : computeHoverPreview();

  renderVectorBreach(ctx, displayState, {
    selectedUnitId,
    selectedSkill,
    reachableTiles,
    attackTargets,
    hoverTile,
    preview,
    activeCueSpotlight,
    animTime,
    vfx,
  });

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);

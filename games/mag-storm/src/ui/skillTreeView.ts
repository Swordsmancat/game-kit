import { getSkillCost, isSkillUnlocked, isSkillVisible } from '../core/magStormState';
import {
  SKILL_BOARD_H,
  SKILL_BOARD_W,
  SKILL_HUB_X,
  SKILL_HUB_Y,
  STORM_NODE_IDS,
  STORM_SKILL_SPECS,
} from '../core/skillTree';
import type { MagStormState, StormNodeId } from '../core/types';
import { DEEP_MINE_THEME } from '../visual/themes';
import { BRANCH_META, getSkillDeltaRows, TIER_LABELS } from './skillDelta';
import { renderSkillIconSvg } from './skillIcons';

const SVG_NS = 'http://www.w3.org/2000/svg';

export function formatCompactNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  return Math.round(n).toLocaleString('zh-CN');
}

interface EdgeDom {
  readonly from: StormNodeId | 'hub';
  readonly to: StormNodeId;
  readonly shadow: SVGPathElement;
  readonly line: SVGPathElement;
}

interface NodeDom {
  readonly btn: HTMLButtonElement;
  readonly badge: HTMLSpanElement;
  readonly progressFill: HTMLSpanElement;
  readonly progressBar: HTMLDivElement;
}

interface TreeController {
  viewport: HTMLDivElement;
  stage: HTMLDivElement;
  nodes: Map<StormNodeId, NodeDom>;
  edges: EdgeDom[];
  statText: HTMLSpanElement;
  affordableBtn: HTMLButtonElement;
  // Inspector elements
  inspBranch: HTMLSpanElement;
  inspTier: HTMLSpanElement;
  inspTitle: HTMLDivElement;
  inspLevel: HTMLSpanElement;
  inspDesc: HTMLDivElement;
  inspDeltaBox: HTMLDivElement;
  inspReqBox: HTMLDivElement;
  inspCostVal: HTMLSpanElement;
  inspBuyBtn: HTMLButtonElement;
  // Pan & zoom
  tx: number;
  ty: number;
  scale: number;
  initialized: boolean;
  // Interaction state
  selectedId: StormNodeId;
  lastState: MagStormState;
  onBuy: (nodeId: StormNodeId) => void;
  prevVisible: Set<StormNodeId>;
  prevLevels: Map<StormNodeId, number>;
  holdDelayTimer: number | null;
  holdRepeatTimer: number | null;
  lastPointerBuyTs: number;
}

const controllers = new WeakMap<HTMLElement, TreeController>();

function buildCurvePath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  // Clean 45-degree chamfered industrial PCB trace
  if (Math.abs(dx) > Math.abs(dy)) {
    const midX = x1 + Math.sign(dx) * (Math.abs(dx) - Math.abs(dy) * 0.5);
    return `M ${x1} ${y1} L ${Math.round(midX)} ${y1} L ${x2} ${y2}`;
  }
  const midY = y1 + Math.sign(dy) * (Math.abs(dy) - Math.abs(dx) * 0.5);
  return `M ${x1} ${y1} L ${x1} ${Math.round(midY)} L ${x2} ${y2}`;
}

function applyTransform(ctrl: TreeController): void {
  ctrl.stage.style.transform = `translate(${Math.round(ctrl.tx)}px, ${Math.round(ctrl.ty)}px) scale(${ctrl.scale.toFixed(3)})`;
}

function centerOnPoint(ctrl: TreeController, wx: number, wy: number, nextScale?: number): void {
  const vw = ctrl.viewport.clientWidth || 700;
  const vh = ctrl.viewport.clientHeight || 500;
  if (nextScale !== undefined) ctrl.scale = nextScale;
  ctrl.tx = Math.round(vw / 2 - wx * ctrl.scale);
  ctrl.ty = Math.round(vh / 2 - wy * ctrl.scale);
  applyTransform(ctrl);
}

function stopHoldBuy(ctrl: TreeController): void {
  if (ctrl.holdDelayTimer !== null) {
    window.clearTimeout(ctrl.holdDelayTimer);
    ctrl.holdDelayTimer = null;
  }
  if (ctrl.holdRepeatTimer !== null) {
    window.clearInterval(ctrl.holdRepeatTimer);
    ctrl.holdRepeatTimer = null;
  }
}

function canBuyNode(state: MagStormState, id: StormNodeId): boolean {
  const spec = STORM_SKILL_SPECS[id];
  const lv = state.skills[id];
  if (lv >= spec.maxLevel) return false;
  if (!isSkillUnlocked(state.skills, id)) return false;
  return state.bits >= getSkillCost(id, lv);
}

function pickDefaultSelected(state: MagStormState): StormNodeId {
  for (const id of STORM_NODE_IDS) {
    if (isSkillVisible(state.skills, id) && canBuyNode(state, id)) return id;
  }
  for (const id of STORM_NODE_IDS) {
    if (isSkillVisible(state.skills, id) && state.skills[id] < STORM_SKILL_SPECS[id].maxLevel) return id;
  }
  return 'beam_dmg';
}

function startHoldBuy(ctrl: TreeController, id: StormNodeId): void {
  stopHoldBuy(ctrl);
  ctrl.selectedId = id;
  updateInspector(ctrl, ctrl.lastState);
  if (!canBuyNode(ctrl.lastState, id)) return;

  ctrl.lastPointerBuyTs = performance.now();
  ctrl.onBuy(id);

  ctrl.holdDelayTimer = window.setTimeout(() => {
    ctrl.holdDelayTimer = null;
    ctrl.holdRepeatTimer = window.setInterval(() => {
      if (!canBuyNode(ctrl.lastState, id)) {
        stopHoldBuy(ctrl);
        return;
      }
      ctrl.onBuy(id);
    }, 110);
  }, 260);
}

function updateInspector(ctrl: TreeController, state: MagStormState): void {
  const id = ctrl.selectedId;
  const spec = STORM_SKILL_SPECS[id];
  const branch = BRANCH_META[spec.branch];
  const lv = state.skills[id];
  const maxed = lv >= spec.maxLevel;
  const unlocked = isSkillUnlocked(state.skills, id);
  const cost = getSkillCost(id, lv);
  const canBuy = unlocked && !maxed && state.bits >= cost;

  ctrl.inspBranch.textContent = branch.label;
  ctrl.inspBranch.style.color = branch.color;
  ctrl.inspTier.textContent = TIER_LABELS[spec.tier];
  ctrl.inspTitle.textContent = spec.name;
  ctrl.inspLevel.textContent = maxed ? `MAX (${lv}/${spec.maxLevel})` : `Lv ${lv} / ${spec.maxLevel}`;
  ctrl.inspLevel.classList.toggle('is-max', maxed);
  ctrl.inspDesc.textContent = spec.desc;

  const rows = getSkillDeltaRows(state, id);
  ctrl.inspDeltaBox.innerHTML = rows
    .map((r) => {
      const valHtml = r.next
        ? `<span class="rig-delta-cur">${r.current}</span><span class="rig-delta-arrow">→</span><span class="rig-delta-next">${r.next}</span>`
        : `<span class="rig-delta-next">${r.current}</span>`;
      return `<div class="rig-delta-row"><span class="rig-delta-lbl">${r.label}</span><span class="rig-delta-val">${valHtml}</span></div>`;
    })
    .join('');

  if (!unlocked && spec.requires.length > 0) {
    const missing = spec.requires
      .filter((req) => state.skills[req] < 1)
      .map((req) => STORM_SKILL_SPECS[req].name);
    ctrl.inspReqBox.style.display = 'block';
    ctrl.inspReqBox.textContent = `需先激活：${missing.join('、')}`;
  } else {
    ctrl.inspReqBox.style.display = 'none';
  }

  if (maxed) {
    ctrl.inspCostVal.textContent = '已满级';
    ctrl.inspCostVal.className = 'rig-insp-cost-val is-max';
    ctrl.inspBuyBtn.disabled = true;
    ctrl.inspBuyBtn.textContent = '模块已满级';
    ctrl.inspBuyBtn.className = 'rig-btn rig-insp-buy-btn is-maxed';
  } else if (!unlocked) {
    ctrl.inspCostVal.textContent = `◆ ${formatCompactNumber(cost)}`;
    ctrl.inspCostVal.className = 'rig-insp-cost-val is-locked';
    ctrl.inspBuyBtn.disabled = true;
    ctrl.inspBuyBtn.textContent = '前置未激活';
    ctrl.inspBuyBtn.className = 'rig-btn rig-insp-buy-btn';
  } else {
    ctrl.inspCostVal.textContent = `◆ ${formatCompactNumber(cost)}`;
    ctrl.inspCostVal.className = `rig-insp-cost-val ${canBuy ? 'can-buy' : 'is-short'}`;
    ctrl.inspBuyBtn.disabled = !canBuy;
    ctrl.inspBuyBtn.textContent = canBuy
      ? spec.tier === 'boss'
        ? '签署契约 [按住连升]'
        : '升级模块 [按住连升]'
      : `缺 ◆ ${formatCompactNumber(cost - state.bits)}`;
    ctrl.inspBuyBtn.className = `rig-btn rig-insp-buy-btn ${canBuy ? (spec.tier === 'boss' ? 'is-boss-ready' : 'rig-btn-primary') : ''}`;
  }

  // Keep selected ring synced on canvas
  for (const [nid, dom] of ctrl.nodes) {
    dom.btn.classList.toggle('is-selected', nid === id);
  }
}

function triggerPurchaseVfx(ctrl: TreeController, id: StormNodeId): void {
  const dom = ctrl.nodes.get(id);
  if (dom) {
    dom.btn.classList.remove('is-popping');
    void dom.btn.offsetWidth;
    dom.btn.classList.add('is-popping');
  }
  for (const edge of ctrl.edges) {
    if (edge.to === id || edge.from === id) {
      edge.line.classList.remove('is-pulse');
      void edge.line.getBoundingClientRect();
      edge.line.classList.add('is-pulse');
    }
  }
}

function createTreeController(
  board: HTMLElement,
  initialState: MagStormState,
  onBuy: (nodeId: StormNodeId) => void,
): TreeController {
  board.innerHTML = `
    <div class="rig-tree-layout">
      <div class="rig-tree-viewport">
        <div class="rig-tree-stage" style="width:${SKILL_BOARD_W}px;height:${SKILL_BOARD_H}px;">
          <svg class="rig-circuit-svg" width="${SKILL_BOARD_W}" height="${SKILL_BOARD_H}" viewBox="0 0 ${SKILL_BOARD_W} ${SKILL_BOARD_H}"></svg>
          <div class="rig-quad-label rig-quad-nw" style="color:${BRANCH_META.beam.color};">${BRANCH_META.beam.short}</div>
          <div class="rig-quad-label rig-quad-ne" style="color:${BRANCH_META.storm.color};">${BRANCH_META.storm.short}</div>
          <div class="rig-quad-label rig-quad-sw" style="color:${BRANCH_META.fleet.color};">${BRANCH_META.fleet.short}</div>
          <div class="rig-quad-label rig-quad-se" style="color:${BRANCH_META.sector.color};">${BRANCH_META.sector.short}</div>
          <div class="rig-tree-hub" style="left:${SKILL_HUB_X}px;top:${SKILL_HUB_Y}px;" title="磁暴核心">
            ${renderSkillIconSvg('hub', 34)}
          </div>
        </div>
        <div class="rig-tree-controls">
          <div class="rig-tree-controls-left">
            <span class="rig-tree-stat"></span>
            <button type="button" class="rig-btn rig-btn-focus" data-focus-affordable>可买 0</button>
          </div>
          <div class="rig-tree-zoom-btns">
            <button type="button" class="rig-btn" data-zoom="out">-</button>
            <button type="button" class="rig-btn" data-zoom="reset">居中</button>
            <button type="button" class="rig-btn" data-zoom="in">+</button>
          </div>
        </div>
      </div>
      <aside class="rig-tree-inspector">
        <div class="rig-insp-head">
          <span class="rig-insp-branch"></span>
          <span class="rig-insp-tier"></span>
        </div>
        <div class="rig-insp-title-row">
          <div class="rig-insp-title"></div>
          <span class="rig-insp-level"></span>
        </div>
        <div class="rig-insp-desc"></div>
        <div class="rig-insp-deltas"></div>
        <div class="rig-insp-req" style="display:none;"></div>
        <div class="rig-insp-footer">
          <div class="rig-insp-cost-row">
            <span class="rig-insp-cost-lbl">升级消耗</span>
            <span class="rig-insp-cost-val"></span>
          </div>
          <button type="button" class="rig-btn rig-insp-buy-btn"></button>
          <div class="rig-insp-legend">
            <span><i class="leg-dot leg-buy"></i>可买</span>
            <span><i class="leg-dot leg-max"></i>满级</span>
            <span><i class="leg-dot leg-boss"></i>契约</span>
            <span><i class="leg-dot leg-fog"></i>前沿</span>
          </div>
        </div>
      </aside>
    </div>
  `;

  const viewport = board.querySelector<HTMLDivElement>('.rig-tree-viewport')!;
  const stage = board.querySelector<HTMLDivElement>('.rig-tree-stage')!;
  const svg = board.querySelector<SVGSVGElement>('.rig-circuit-svg')!;
  const statText = board.querySelector<HTMLSpanElement>('.rig-tree-stat')!;
  const affordableBtn = board.querySelector<HTMLButtonElement>('[data-focus-affordable]')!;

  const edges: EdgeDom[] = [];
  const addEdge = (from: StormNodeId | 'hub', to: StormNodeId, x1: number, y1: number, x2: number, y2: number): void => {
    const d = buildCurvePath(x1, y1, x2, y2);
    const shadow = document.createElementNS(SVG_NS, 'path');
    shadow.setAttribute('d', d);
    shadow.setAttribute('fill', 'none');
    shadow.setAttribute('stroke', '#070a0f');
    shadow.setAttribute('stroke-width', '7');
    shadow.setAttribute('stroke-linejoin', 'miter');
    svg.appendChild(shadow);

    const line = document.createElementNS(SVG_NS, 'path');
    line.setAttribute('d', d);
    line.setAttribute('fill', 'none');
    line.setAttribute('class', 'rig-circuit-edge');
    line.setAttribute('stroke-linejoin', 'miter');
    svg.appendChild(line);

    edges.push({ from, to, shadow, line });
  };

  for (const id of STORM_NODE_IDS) {
    const spec = STORM_SKILL_SPECS[id];
    if (spec.requires.length === 0) {
      addEdge('hub', id, SKILL_HUB_X, SKILL_HUB_Y, spec.tx, spec.ty);
    } else {
      for (const req of spec.requires) {
        const parent = STORM_SKILL_SPECS[req];
        addEdge(req, id, parent.tx, parent.ty, spec.tx, spec.ty);
      }
    }
  }

  const nodes = new Map<StormNodeId, NodeDom>();
  const ctrl: TreeController = {
    viewport,
    stage,
    nodes,
    edges,
    statText,
    affordableBtn,
    inspBranch: board.querySelector<HTMLSpanElement>('.rig-insp-branch')!,
    inspTier: board.querySelector<HTMLSpanElement>('.rig-insp-tier')!,
    inspTitle: board.querySelector<HTMLDivElement>('.rig-insp-title')!,
    inspLevel: board.querySelector<HTMLSpanElement>('.rig-insp-level')!,
    inspDesc: board.querySelector<HTMLDivElement>('.rig-insp-desc')!,
    inspDeltaBox: board.querySelector<HTMLDivElement>('.rig-insp-deltas')!,
    inspReqBox: board.querySelector<HTMLDivElement>('.rig-insp-req')!,
    inspCostVal: board.querySelector<HTMLSpanElement>('.rig-insp-cost-val')!,
    inspBuyBtn: board.querySelector<HTMLButtonElement>('.rig-insp-buy-btn')!,
    tx: 0,
    ty: 0,
    scale: 0.92,
    initialized: false,
    selectedId: pickDefaultSelected(initialState),
    lastState: initialState,
    onBuy,
    prevVisible: new Set<StormNodeId>(),
    prevLevels: new Map<StormNodeId, number>(),
    holdDelayTimer: null,
    holdRepeatTimer: null,
    lastPointerBuyTs: 0,
  };

  for (const id of STORM_NODE_IDS) {
    const spec = STORM_SKILL_SPECS[id];
    const iconSize = spec.tier === 'core' ? 26 : 32;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `rig-skill-node tier-${spec.tier}`;
    btn.dataset.node = id;
    btn.style.left = `${spec.tx}px`;
    btn.style.top = `${spec.ty}px`;
    btn.style.setProperty('--node-accent', spec.accent);
    btn.setAttribute('aria-label', spec.name);
    btn.innerHTML = `
      ${renderSkillIconSvg(id, iconSize)}
      <span class="rig-node-badge">0/${spec.maxLevel}</span>
      <div class="rig-node-prog"><span class="rig-node-prog-fill"></span></div>
    `;

    const badge = btn.querySelector<HTMLSpanElement>('.rig-node-badge')!;
    const progressBar = btn.querySelector<HTMLDivElement>('.rig-node-prog')!;
    const progressFill = btn.querySelector<HTMLSpanElement>('.rig-node-prog-fill')!;

    btn.addEventListener('pointerenter', () => {
      ctrl.selectedId = id;
      updateInspector(ctrl, ctrl.lastState);
    });
    btn.addEventListener('focus', () => {
      ctrl.selectedId = id;
      updateInspector(ctrl, ctrl.lastState);
    });
    btn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      startHoldBuy(ctrl, id);
    });
    btn.addEventListener('click', () => {
      ctrl.selectedId = id;
      updateInspector(ctrl, ctrl.lastState);
      if (performance.now() - ctrl.lastPointerBuyTs < 380) return;
      if (canBuyNode(ctrl.lastState, id)) ctrl.onBuy(id);
    });

    stage.appendChild(btn);
    nodes.set(id, { btn, badge, progressBar, progressFill });
  }

  // Inspector Buy / Hold-to-Buy button
  ctrl.inspBuyBtn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    startHoldBuy(ctrl, ctrl.selectedId);
  });
  ctrl.inspBuyBtn.addEventListener('click', () => {
    if (performance.now() - ctrl.lastPointerBuyTs < 380) return;
    if (canBuyNode(ctrl.lastState, ctrl.selectedId)) ctrl.onBuy(ctrl.selectedId);
  });

  window.addEventListener('pointerup', () => stopHoldBuy(ctrl));
  window.addEventListener('pointercancel', () => stopHoldBuy(ctrl));

  // Pan & zoom interactions on viewport
  let dragging = false;
  let startX = 0;
  let startY = 0;
  let origTx = 0;
  let origTy = 0;

  viewport.addEventListener('pointerdown', (e) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button')) return;
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    origTx = ctrl.tx;
    origTy = ctrl.ty;
    viewport.classList.add('is-dragging');
  });

  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const vw = viewport.clientWidth || 700;
    const vh = viewport.clientHeight || 500;
    const minX = vw - SKILL_BOARD_W * ctrl.scale - 90;
    const minY = vh - SKILL_BOARD_H * ctrl.scale - 90;
    ctrl.tx = Math.max(minX, Math.min(90, origTx + (e.clientX - startX)));
    ctrl.ty = Math.max(minY, Math.min(90, origTy + (e.clientY - startY)));
    applyTransform(ctrl);
  });

  window.addEventListener('pointerup', () => {
    if (!dragging) return;
    dragging = false;
    viewport.classList.remove('is-dragging');
  });

  viewport.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      const nextScale = Math.max(0.55, Math.min(1.35, ctrl.scale * factor));
      const rect = viewport.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      ctrl.tx = mx - ((mx - ctrl.tx) / ctrl.scale) * nextScale;
      ctrl.ty = my - ((my - ctrl.ty) / ctrl.scale) * nextScale;
      ctrl.scale = nextScale;
      applyTransform(ctrl);
    },
    { passive: false },
  );

  // Zoom & focus controls
  board.querySelectorAll<HTMLButtonElement>('[data-zoom]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.zoom;
      if (mode === 'in') {
        centerOnPoint(ctrl, SKILL_HUB_X, SKILL_HUB_Y, Math.min(1.35, ctrl.scale * 1.15));
      } else if (mode === 'out') {
        centerOnPoint(ctrl, SKILL_HUB_X, SKILL_HUB_Y, Math.max(0.55, ctrl.scale * 0.87));
      } else {
        centerOnPoint(ctrl, SKILL_HUB_X, SKILL_HUB_Y, 0.9);
      }
    });
  });

  affordableBtn.addEventListener('click', () => {
    const nextId = STORM_NODE_IDS.find(
      (nid) => isSkillVisible(ctrl.lastState.skills, nid) && canBuyNode(ctrl.lastState, nid),
    );
    if (!nextId) return;
    ctrl.selectedId = nextId;
    const spec = STORM_SKILL_SPECS[nextId];
    centerOnPoint(ctrl, spec.tx, spec.ty, Math.max(0.92, ctrl.scale));
    updateInspector(ctrl, ctrl.lastState);
  });

  return ctrl;
}

export function renderIndustrialSkillTree(
  board: HTMLElement,
  state: MagStormState,
  onBuy: (nodeId: StormNodeId) => void,
): void {
  let ctrl = controllers.get(board);
  const isFirstMount = !ctrl;
  if (!ctrl) {
    ctrl = createTreeController(board, state, onBuy);
    controllers.set(board, ctrl);
  }
  ctrl.lastState = state;
  ctrl.onBuy = onBuy;

  const th = DEEP_MINE_THEME;
  let visibleCount = 0;
  let affordableCount = 0;
  let totalLevels = 0;
  let maxLevels = 0;
  const newlyBought: StormNodeId[] = [];

  for (const id of STORM_NODE_IDS) {
    const spec = STORM_SKILL_SPECS[id];
    const dom = ctrl.nodes.get(id)!;
    const lv = state.skills[id];
    totalLevels += lv;
    maxLevels += spec.maxLevel;

    const prevLv = ctrl.prevLevels.get(id);
    if (prevLv !== undefined && lv > prevLv) {
      newlyBought.push(id);
    }
    ctrl.prevLevels.set(id, lv);

    const visible = isSkillVisible(state.skills, id);
    if (!visible) {
      ctrl.prevVisible.delete(id);
      dom.btn.classList.add('is-hidden');
      dom.btn.classList.remove('is-affordable', 'is-boss-ready', 'is-maxed', 'is-locked-cost', 'is-sealed', 'is-owned');
      continue;
    }

    visibleCount += 1;
    const wasVisible = ctrl.prevVisible.has(id);
    ctrl.prevVisible.add(id);
    dom.btn.classList.remove('is-hidden');
    if (!isFirstMount && !wasVisible) {
      dom.btn.classList.remove('is-appearing');
      void dom.btn.offsetWidth;
      dom.btn.classList.add('is-appearing');
    }

    const maxed = lv >= spec.maxLevel;
    const unlocked = isSkillUnlocked(state.skills, id);
    const cost = getSkillCost(id, lv);
    const canBuy = unlocked && !maxed && state.bits >= cost;
    if (canBuy) affordableCount += 1;

    const isBoss = spec.tier === 'boss';
    dom.btn.classList.toggle('is-maxed', maxed);
    dom.btn.classList.toggle('is-affordable', canBuy);
    dom.btn.classList.toggle('is-boss-ready', canBuy && isBoss);
    dom.btn.classList.toggle('is-locked-cost', unlocked && !maxed && !canBuy);
    dom.btn.classList.toggle('is-sealed', !unlocked);
    dom.btn.classList.toggle('is-owned', lv > 0 && !maxed);

    if (maxed) {
      dom.badge.textContent = 'MAX';
      dom.progressBar.style.display = 'none';
    } else if (!unlocked) {
      dom.badge.textContent = '?';
      dom.progressBar.style.display = 'none';
    } else {
      dom.badge.textContent = `${lv}/${spec.maxLevel}`;
      if (canBuy) {
        dom.progressBar.style.display = 'none';
      } else {
        const ratio = Math.max(0.04, Math.min(0.99, state.bits / Math.max(1, cost)));
        dom.progressBar.style.display = 'block';
        dom.progressFill.style.width = `${Math.round(ratio * 100)}%`;
      }
    }
  }

  // Patch SVG edges incrementally
  for (const edge of ctrl.edges) {
    const toVisible = isSkillVisible(state.skills, edge.to);
    const fromVisible = edge.from === 'hub' || isSkillVisible(state.skills, edge.from);
    const show = toVisible && fromVisible;
    edge.shadow.style.display = show ? '' : 'none';
    edge.line.style.display = show ? '' : 'none';
    if (!show) continue;

    const toSpec = STORM_SKILL_SPECS[edge.to];
    const fromActive = edge.from === 'hub' || state.skills[edge.from] >= 1;
    const toOwned = state.skills[edge.to] >= 1;
    const toMaxed = state.skills[edge.to] >= toSpec.maxLevel;
    const branchColor = BRANCH_META[toSpec.branch].color;

    const stroke = toMaxed
      ? th.droneMain
      : toOwned
        ? branchColor
        : fromActive
          ? branchColor
          : '#38465c';
    const width = toOwned ? '3.5' : fromActive ? '2.5' : '1.8';
    const opacity = toOwned ? '0.95' : fromActive ? '0.68' : '0.36';

    edge.line.setAttribute('stroke', stroke);
    edge.line.setAttribute('stroke-width', width);
    edge.line.setAttribute('stroke-opacity', opacity);
    if (toOwned || fromActive) {
      edge.line.removeAttribute('stroke-dasharray');
    } else {
      edge.line.setAttribute('stroke-dasharray', '6 5');
    }
  }

  for (const id of newlyBought) {
    triggerPurchaseVfx(ctrl, id);
  }

  ctrl.statText.textContent = `节点 ${visibleCount}/30 · 等级 ${totalLevels}/${maxLevels}`;
  ctrl.affordableBtn.textContent = affordableCount > 0 ? `可买 ${affordableCount} 项 ↗` : '暂无可买';
  ctrl.affordableBtn.disabled = affordableCount === 0;
  ctrl.affordableBtn.classList.toggle('has-affordable', affordableCount > 0);

  if (!isSkillVisible(state.skills, ctrl.selectedId)) {
    ctrl.selectedId = pickDefaultSelected(state);
  }
  updateInspector(ctrl, state);

  if (!ctrl.initialized) {
    ctrl.initialized = true;
    const vw = ctrl.viewport.clientWidth || 700;
    const defaultScale = Math.max(0.76, Math.min(0.95, vw / 900));
    centerOnPoint(ctrl, SKILL_HUB_X, SKILL_HUB_Y, defaultScale);
  }
}

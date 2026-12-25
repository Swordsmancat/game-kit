import { button, classes, el, fitText, type ButtonOptions, type DomChild, type ElOptions } from '@game-kit/plugin-ui-core';
import {
  computeUpgradeNodeStatus,
  createLagMeterModel,
  filterDeltaEntries,
  formatPreviewBadges,
  type IntentBadgeSpec,
  type LagMeterOptions,
  type LagMeterState,
  type PreviewBadgeInput,
  type RawDeltaEntry,
  type UiChromeStyle,
  type UpgradeNodeStatusInput,
  type UpgradeNodeStatusResult,
  type UpgradeNodeTier,
} from './pure';

export interface ArtifactPanelOptions extends ElOptions {
  readonly chrome?: UiChromeStyle;
}

export function createArtifactPanel(options: ArtifactPanelOptions = {}, ...children: DomChild[]): HTMLDivElement {
  return el(
    'div',
    {
      ...options,
      class: classes('gk-panel', options.class),
      attrs: {
        ...(options.attrs ?? {}),
        'data-chrome': options.chrome ?? 'bevel-cut',
      },
    },
    ...children,
  );
}

export interface ArtifactButtonOptions extends ButtonOptions {
  readonly chrome?: UiChromeStyle;
  readonly variant?: 'default' | 'accent' | 'alert';
  readonly autoFitMinPx?: number;
}

export function createArtifactButton(options: ArtifactButtonOptions, label: string): HTMLButtonElement {
  const chrome = options.chrome ?? 'bevel-cut';
  const node = button(
    {
      ...options,
      class: classes('gk-btn', options.class),
      attrs: {
        ...(options.attrs ?? {}),
        'data-chrome': chrome,
        'data-variant': options.variant ?? 'default',
      },
    },
    label,
  );
  // Pixel-9slice UI uses strict bitmap font grids (`font_grid_px`), so shrinking font-size via
  // `fitText` by default breaks crisp grid alignment unless the caller explicitly requests it.
  const shouldAutoFit =
    options.autoFitMinPx !== undefined
      ? options.autoFitMinPx > 0
      : chrome !== 'pixel-9slice';
  if (shouldAutoFit && typeof document !== 'undefined') {
    fitText(node, options.autoFitMinPx ?? 12);
  }
  return node;
}

export interface LagMeterViewOptions extends LagMeterOptions {
  readonly testId?: string;
  readonly showLabel?: boolean;
  readonly unit?: string;
  /** Optional number of integer breakpoint notches drawn across the meter. */
  readonly segments?: number;
  readonly chrome?: UiChromeStyle;
}

export interface LagMeterView {
  readonly element: HTMLDivElement;
  setValue(next: number, max?: number): LagMeterState;
  tick(dtMs: number): LagMeterState;
  getState(): LagMeterState;
}

export function createLagMeter(options: LagMeterViewOptions): LagMeterView {
  const model = createLagMeterModel(options);
  const lagBar = el('div', 'gk-meter-lag');
  const fillBar = el('div', 'gk-meter-fill');
  const label = options.showLabel === false ? null : el('span', 'gk-meter-label');
  const root = el(
    'div',
    {
      class: 'gk-meter',
      testId: options.testId,
      attrs: options.chrome ? { 'data-chrome': options.chrome } : undefined,
    },
    lagBar,
    fillBar,
    label,
  );

  if (options.segments && options.segments > 1 && options.segments <= 24) {
    for (let i = 1; i < options.segments; i += 1) {
      const tick = el('span', {
        attrs: {
          style: `position:absolute;left:${((i / options.segments) * 100).toFixed(2)}%;top:0;bottom:0;width:1px;background:rgba(0,0,0,0.45);z-index:1;pointer-events:none;`,
        },
      });
      root.appendChild(tick);
    }
  }

  const sync = (st: LagMeterState): LagMeterState => {
    fillBar.style.width = `${(st.ratio * 100).toFixed(2)}%`;
    lagBar.style.width = `${(st.trailingRatio * 100).toFixed(2)}%`;
    root.dataset.danger = String(st.danger);
    root.dataset.trailing = st.trailingKind;
    if (label) {
      const unit = options.unit ? ` ${options.unit}` : '';
      label.textContent = `${Math.round(st.current)}/${Math.round(st.max)}${unit}`;
    }
    return st;
  };

  sync(model.getState());

  return {
    element: root,
    setValue(next, max) {
      return sync(model.setValue(next, max));
    },
    tick(dtMs) {
      return sync(model.tick(dtMs));
    },
    getState: () => model.getState(),
  };
}

export interface DeltaTooltipOptions {
  readonly title?: string;
  readonly entries: readonly RawDeltaEntry[];
  readonly chrome?: UiChromeStyle;
  readonly testId?: string;
}

export function createDeltaTooltip(options: DeltaTooltipOptions): HTMLDivElement {
  const filtered = filterDeltaEntries(options.entries);
  const rows = filtered.map((entry) =>
    el(
      'div',
      'gk-delta-row',
      el('span', null, entry.label),
      el('span', { class: 'gk-delta-val', attrs: { 'data-sentiment': entry.sentiment } }, entry.formattedDelta),
    ),
  );
  return createArtifactPanel(
    { class: 'gk-delta-tooltip', chrome: options.chrome, testId: options.testId },
    options.title ? el('strong', null, options.title) : null,
    ...rows,
  );
}

export function createPreviewOverlay(
  deltas: readonly PreviewBadgeInput[],
  testId?: string,
  chrome?: UiChromeStyle,
): HTMLDivElement {
  const badges = formatPreviewBadges(deltas).map((item) =>
    el(
      'span',
      {
        class: 'gk-preview-badge',
        attrs: {
          'data-target': item.targetId,
          'data-field': item.field,
          'data-tone': item.tone,
          ...(chrome ? { 'data-chrome': chrome } : {}),
        },
      },
      item.stepIndex !== null ? `#${item.stepIndex + 1} ${item.field} ${item.text}` : `${item.field} ${item.text}`,
    ),
  );
  return el('div', { class: 'gk-preview-strip', testId }, ...badges);
}

export function createIntentBadge(spec: IntentBadgeSpec, testId?: string, chrome?: UiChromeStyle): HTMLDivElement {
  return el(
    'div',
    {
      class: 'gk-intent-badge',
      title: spec.summary,
      testId,
      attrs: {
        'data-tone': spec.tone ?? 'attack',
        'aria-label': spec.summary,
        ...(chrome ? { 'data-chrome': chrome } : {}),
      },
    },
    el('span', null, spec.icon),
    el('span', null, String(spec.value)),
  );
}

export interface HudBadgeOptions {
  readonly icon: Node | string;
  readonly value: string | number;
  readonly delta?: string;
  readonly label: string;
  readonly tone?: 'default' | 'accent' | 'alert';
  readonly chrome?: UiChromeStyle;
  readonly testId?: string;
}

export interface HudBadgeView {
  readonly element: HTMLDivElement;
  setValue(value: string | number, delta?: string): void;
}

/**
 * Compact icon-first game HUD counter (replaces web-style full-width stat navbars).
 */
export function createHudBadge(options: HudBadgeOptions): HudBadgeView {
  const iconWrap = el('span', 'gk-hud-badge-icon');
  if (typeof options.icon === 'string') iconWrap.textContent = options.icon;
  else iconWrap.appendChild(options.icon);
  const valEl = el('span', 'gk-hud-badge-val', String(options.value));
  const deltaEl = el('span', 'gk-hud-badge-delta', options.delta ?? '');
  if (!options.delta) deltaEl.style.display = 'none';

  const root = el(
    'div',
    {
      class: 'gk-hud-badge',
      title: options.label,
      testId: options.testId,
      attrs: {
        'aria-label': `${options.label}: ${options.value}`,
        'data-tone': options.tone ?? 'default',
        'data-chrome': options.chrome ?? 'bevel-cut',
      },
    },
    iconWrap,
    valEl,
    deltaEl,
  );

  return {
    element: root,
    setValue(value, delta) {
      valEl.textContent = String(value);
      root.setAttribute('aria-label', `${options.label}: ${value}`);
      if (delta !== undefined && delta.length > 0) {
        deltaEl.textContent = delta;
        deltaEl.style.display = '';
      } else {
        deltaEl.textContent = '';
        deltaEl.style.display = 'none';
      }
    },
  };
}

export interface IconNodeOptions {
  readonly id: string;
  readonly label: string;
  readonly tier?: UpgradeNodeTier;
  readonly icon: Node | string;
  readonly accent?: string;
  readonly chrome?: UiChromeStyle;
  readonly testId?: string;
  readonly onClick?: (event: MouseEvent) => void;
}

export interface IconNodeView {
  readonly element: HTMLButtonElement;
  patch(input: UpgradeNodeStatusInput): UpgradeNodeStatusResult;
}

/**
 * Compact icon-only skill/upgrade graph node designed for incremental DOM patching
 * (pair with a fixed Delta-Only inspector instead of rendering text-wall cards on the canvas).
 */
export function createIconNodeButton(options: IconNodeOptions): IconNodeView {
  const tier: UpgradeNodeTier = options.tier ?? 'core';
  const badge = el('span', 'gk-icon-node-badge');
  const progFill = el('span', 'gk-icon-node-prog-fill');
  const progBar = el('div', 'gk-icon-node-prog', progFill);
  const iconWrap = el('span', 'gk-icon-node-glyph');
  if (typeof options.icon === 'string') { iconWrap.innerHTML = options.icon; }
  else { iconWrap.appendChild(options.icon); }

  const btn = button(
    {
      class: `gk-icon-node gk-tier-${tier}`,
      testId: options.testId,
      onClick: options.onClick ?? (() => {}),
      attrs: {
        'data-node': options.id,
        'data-tier': tier,
        'aria-label': options.label,
        ...(options.chrome ? { 'data-chrome': options.chrome } : {}),
      },
    },
    iconWrap,
    badge,
    progBar,
  );
  if (options.accent) btn.style.setProperty('--gk-node-accent', options.accent);

  return {
    element: btn,
    patch(input) {
      const res = computeUpgradeNodeStatus(input);
      btn.dataset.status = res.status;
      btn.dataset.owned = String(res.owned);
      btn.classList.toggle('is-hidden', res.status === 'hidden');
      btn.classList.toggle('is-affordable', res.canBuy);
      btn.classList.toggle('is-maxed', res.status === 'maxed');
      btn.classList.toggle('is-sealed', res.status === 'sealed');
      badge.textContent = res.badgeText;
      if (res.progressRatio !== null) {
        progBar.style.display = 'block';
        progFill.style.width = `${Math.round(res.progressRatio * 100)}%`;
      } else {
        progBar.style.display = 'none';
      }
      return res;
    },
  };
}

export interface HoldRepeatOptions {
  readonly initialDelayMs?: number;
  readonly repeatIntervalMs?: number;
  readonly canRepeat?: () => boolean;
  readonly onTrigger: () => void;
}

/**
 * Binds tactile hold-to-repeat (e.g. Hold-to-Buy on incremental upgrade nodes) and returns a disposer.
 */
export function bindHoldRepeat(target: HTMLElement, options: HoldRepeatOptions): () => void {
  const initialDelayMs = Math.max(80, options.initialDelayMs ?? 260);
  const repeatIntervalMs = Math.max(40, options.repeatIntervalMs ?? 110);
  let delayId: number | null = null;
  let repeatId: number | null = null;

  const stop = (): void => {
    if (delayId !== null) {
      globalThis.clearTimeout(delayId);
      delayId = null;
    }
    if (repeatId !== null) {
      globalThis.clearInterval(repeatId);
      repeatId = null;
    }
  };

  const onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    stop();
    if (options.canRepeat && !options.canRepeat()) return;
    options.onTrigger();
    delayId = Number(
      globalThis.setTimeout(() => {
        delayId = null;
        repeatId = Number(
          globalThis.setInterval(() => {
            if (options.canRepeat && !options.canRepeat()) {
              stop();
              return;
            }
            options.onTrigger();
          }, repeatIntervalMs),
        );
      }, initialDelayMs),
    );
  };

  target.addEventListener('pointerdown', onPointerDown);
  globalThis.addEventListener('pointerup', stop);
  globalThis.addEventListener('pointercancel', stop);
  return () => {
    stop();
    target.removeEventListener('pointerdown', onPointerDown);
    globalThis.removeEventListener('pointerup', stop);
    globalThis.removeEventListener('pointercancel', stop);
  };
}

export interface KeyedListOptions<TItem, TView extends { readonly element: HTMLElement }> {
  readonly keyOf: (item: TItem) => string;
  readonly create: (item: TItem) => TView;
  readonly patch: (view: TView, item: TItem) => void;
  readonly dispose?: (view: TView) => void;
}

export interface KeyedListView<TItem, TView extends { readonly element: HTMLElement }> {
  readonly container: HTMLElement;
  sync(items: readonly TItem[]): void;
  get(key: string): TView | undefined;
  dispose(): void;
}

/**
 * Reconciles interactive DOM lists in-place by stable key so high-frequency state ticks
 * (e.g. rolling currency count-ups) NEVER wipe `innerHTML` and swallow live pointer clicks.
 */
export function createKeyedList<TItem, TView extends { readonly element: HTMLElement }>(
  container: HTMLElement,
  options: KeyedListOptions<TItem, TView>,
): KeyedListView<TItem, TView> {
  const views = new Map<string, TView>();

  return {
    container,
    sync(items) {
      const nextKeys = new Set<string>();
      const orderedViews: TView[] = [];
      for (const item of items) {
        const key = options.keyOf(item);
        nextKeys.add(key);
        let view = views.get(key);
        if (!view) {
          view = options.create(item);
          views.set(key, view);
        }
        options.patch(view, item);
        orderedViews.push(view);
      }

      for (const [key, view] of Array.from(views.entries())) {
        if (!nextKeys.has(key)) {
          options.dispose?.(view);
          view.element.remove();
          views.delete(key);
        }
      }

      for (let i = 0; i < orderedViews.length; i += 1) {
        const elNode = orderedViews[i]!.element;
        const currentAtPos = container.children[i];
        if (currentAtPos !== elNode) {
          container.insertBefore(elNode, currentAtPos ?? null);
        }
      }
    },
    get(key) {
      return views.get(key);
    },
    dispose() {
      for (const view of views.values()) {
        options.dispose?.(view);
        view.element.remove();
      }
      views.clear();
    },
  };
}

export interface PanelBinderOptions<TState> {
  /** Key representing structural layout only (never include rolling currencies or timers). */
  readonly structureKey: (state: TState) => string;
  /** Rebuilds child controls ONLY when `structureKey(state)` changes. */
  readonly rebuild: (state: TState) => void;
  /** Cheap in-place attribute/text patch safe to run at 60Hz without swallowing clicks. */
  readonly patch: (state: TState) => void;
}

export interface PanelBinder<TState> {
  update(state: TState): boolean;
  invalidate(): void;
}

/**
 * Separates structural DOM rebuilds from high-frequency in-place patching so drawers and
 * upgrade panels remain crisp and responsive even while numbers roll every frame.
 */
export function createPanelBinder<TState>(options: PanelBinderOptions<TState>): PanelBinder<TState> {
  let lastKey: string | null = null;
  return {
    update(state) {
      const key = options.structureKey(state);
      const rebuilt = key !== lastKey;
      if (rebuilt) {
        lastKey = key;
        options.rebuild(state);
      }
      options.patch(state);
      return rebuilt;
    },
    invalidate() {
      lastKey = null;
    },
  };
}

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
  const node = button(
    {
      ...options,
      class: classes('gk-btn', options.class),
      attrs: {
        ...(options.attrs ?? {}),
        'data-chrome': options.chrome ?? 'bevel-cut',
        'data-variant': options.variant ?? 'default',
      },
    },
    label,
  );
  if (options.autoFitMinPx !== 0 && typeof document !== 'undefined') {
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
  const root = el('div', { class: 'gk-meter', testId: options.testId }, lagBar, fillBar, label);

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
        },
      },
      item.stepIndex !== null ? `#${item.stepIndex + 1} ${item.field} ${item.text}` : `${item.field} ${item.text}`,
    ),
  );
  return el('div', { class: 'gk-preview-strip', testId }, ...badges);
}

export function createIntentBadge(spec: IntentBadgeSpec, testId?: string): HTMLDivElement {
  return el(
    'div',
    {
      class: 'gk-intent-badge',
      title: spec.summary,
      testId,
      attrs: {
        'data-tone': spec.tone ?? 'attack',
        'aria-label': spec.summary,
      },
    },
    el('span', null, spec.icon),
    el('span', null, String(spec.value)),
  );
}

export interface IconNodeOptions {
  readonly id: string;
  readonly label: string;
  readonly tier?: UpgradeNodeTier;
  readonly icon: Node | string;
  readonly accent?: string;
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

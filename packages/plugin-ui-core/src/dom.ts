import { fitLabelSize } from './pure';

export type DomChild = Node | string | number | null | undefined | false;

export interface ElOptions {
  readonly class?: string;
  readonly testId?: string;
  readonly title?: string;
  /** Extra HTML/ARIA attributes (`role`, `aria-*`, `data-*`). */
  readonly attrs?: Readonly<Record<string, string>>;
}

function appendChildren(parent: Node, children: readonly DomChild[]): void {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    parent.appendChild(typeof child === 'object' ? child : document.createTextNode(String(child)));
  }
}

/**
 * Builds an HTML element safely: non-Node children always become text nodes (never `innerHTML`),
 * preventing XSS from untrusted player/opponent names or save strings.
 */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: ElOptions | string | null,
  ...children: DomChild[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  const resolved: ElOptions = typeof options === 'string' ? { class: options } : (options ?? {});
  if (resolved.class) node.className = resolved.class;
  if (resolved.testId) node.dataset.testid = resolved.testId;
  if (resolved.title) node.title = resolved.title;
  for (const [name, value] of Object.entries(resolved.attrs ?? {})) node.setAttribute(name, value);
  appendChildren(node, children);
  return node;
}

export interface ButtonOptions extends ElOptions {
  readonly onClick: (event: MouseEvent) => void;
  readonly disabled?: boolean;
  /** Toggle state exposed to assistive technology via `aria-pressed`. */
  readonly pressed?: boolean;
}

export function button(options: ButtonOptions, ...children: DomChild[]): HTMLButtonElement {
  const node = el('button', options, ...children);
  node.type = 'button';
  node.disabled = options.disabled ?? false;
  if (options.pressed !== undefined) node.setAttribute('aria-pressed', String(options.pressed));
  node.addEventListener('click', options.onClick);
  return node;
}

/** Joins truthy class names cleanly. */
export function classes(...names: (string | null | undefined | false)[]): string {
  return names.filter((name): name is string => typeof name === 'string' && name.length > 0).join(' ');
}

let fitCanvas: HTMLCanvasElement | null = null;

/**
 * Shrink-to-fit for single-line labels (critical for multi-language game UIs):
 * waits for web fonts to load, measures text width via Canvas while subtracting inline icon/chrome widths,
 * and steps down by whole pixels or multiples of the theme's `--gk-font-grid`.
 */
export function fitText(node: HTMLElement, minPx = 12): void {
  requestAnimationFrame(async () => {
    if (!node.isConnected) return;
    const style = getComputedStyle(node);
    const base = parseFloat(style.fontSize);
    if (!Number.isFinite(base) || base <= 0) return;

    let text = '';
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) text += child.textContent;
    }
    if (!text.trim()) return;

    // Force layout after mounting so the label's web font is requested before measuring.
    if (!node.clientWidth) return;
    if (document.fonts?.status === 'loading') {
      await document.fonts.ready;
      if (!node.isConnected) return;
    }
    fitCanvas ??= document.createElement('canvas');
    const ctx = fitCanvas.getContext('2d');
    if (!ctx) return;

    let chromeWidth = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    for (const child of node.children) {
      if (child instanceof HTMLElement) chromeWidth += child.offsetWidth;
      else if (child instanceof SVGElement) chromeWidth += child.clientWidth;
    }
    const gap = parseFloat(style.columnGap) || 0;
    const available = node.clientWidth - chromeWidth - gap * node.children.length;
    if (available <= 0) return;

    const weight = style.fontWeight;
    const family = style.fontFamily;
    const grid = parseFloat(style.getPropertyValue('--gk-font-grid')) || 0;
    ctx.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
    const { sizePx, wrap } = fitLabelSize(base, minPx, available, (size) => {
      ctx.font = `${weight} ${size}px ${family}`;
      return ctx.measureText(text).width;
    }, grid);
    if (sizePx !== base) {
      node.style.fontSize = `${sizePx}px`;
      if (!grid) node.style.lineHeight = '1.15';
    }
    if (grid && wrap) {
      node.style.whiteSpace = 'normal';
      node.style.overflowWrap = 'anywhere';
    }
  });
}

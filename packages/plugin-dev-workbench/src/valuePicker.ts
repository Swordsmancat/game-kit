export interface ValueTarget<T> {
  readonly id: string;
  readonly summary?: string;
  readonly value: T;
}

/** One shot. A separate input plane consumes the entire pointer gesture, even over disabled buttons. */
export function mountValuePicker<T>(root: HTMLElement, describe: (element: Element) => ValueTarget<T> | undefined) {
  const glass = document.createElement('div');
  glass.style.cssText = 'position:fixed;inset:0;z-index:2147483647;cursor:crosshair;touch-action:none;box-shadow:inset 0 0 0 3px #73e0cb';
  const output = document.createElement('aside');
  output.dataset.testid = 'value-inspection';
  output.setAttribute('aria-live', 'polite');
  output.style.cssText = 'max-width:1080px;margin:0 auto 16px;overflow-wrap:anywhere;font:14px/1.5 monospace;padding:12px 16px;color:#ddfff9;background:#13232b;border-left:3px solid #73e0cb';
  const headline = document.createElement('strong');
  headline.style.whiteSpace = 'pre-wrap';
  const details = document.createElement('details');
  const label = document.createElement('summary');
  label.textContent = 'JSON';
  label.style.cssText = 'cursor:pointer;color:#9bb9c5';
  const data = document.createElement('pre');
  data.style.cssText = 'white-space:pre-wrap;max-height:none;font-size:13px';
  details.append(label, data);
  output.append(headline, details);
  let selected: ValueTarget<T> | undefined;
  function show(report: unknown, summary?: string) {
    headline.textContent = summary ?? '';
    data.textContent = JSON.stringify(report, null, 2);
    details.open = !summary;
    if (!output.isConnected) root.after(output);
  }
  function pick(event: MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    glass.remove();
    const stack = document.elementsFromPoint(event.clientX, event.clientY);
    const hits: ValueTarget<T>[] = [];
    for (const element of stack) {
      if (!root.contains(element)) continue;
      const hit = describe(element);
      if (hit) hits.push(hit);
    }
    selected = hits.length === 1 ? hits[0] : undefined;
    show(selected ?? { status: hits.length ? 'ambiguous' : 'unknown', candidates: hits.map(hit => hit.id) }, selected?.summary);
    output.scrollIntoView({ block: 'nearest' });
  }
  function key(event: KeyboardEvent) {
    if (event.key !== 'F8' && !(event.key === 'Escape' && glass.isConnected)) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    if (event.repeat) return;
    if (glass.isConnected) glass.remove();
    else document.body.append(glass);
  }
  function dispose() {
    window.removeEventListener('keydown', key, true);
    window.removeEventListener('pagehide', hide);
    glass.removeEventListener('click', pick);
    glass.remove();
    output.remove();
    selected = undefined;
  }
  function hide(event: PageTransitionEvent) { if (!event.persisted) dispose(); }
  glass.addEventListener('click', pick);
  window.addEventListener('keydown', key, true);
  window.addEventListener('pagehide', hide);
  return {
    dispose,
    /** Bind only the next transition to the recorded frame. Never follow a recycled object. */
    settle(resolve: (hit: ValueTarget<T>) => { result: unknown; summary?: string }) {
      if (!selected) return;
      const hit = selected;
      selected = undefined;
      const { result, summary } = resolve(hit);
      show({ ...hit, result }, summary);
    },
  };
}

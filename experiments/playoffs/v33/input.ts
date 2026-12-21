import { idle, Action, Down, Left, Pointer, Right, Up, type Input } from './core/types';

const codes: Record<string, number> = { ArrowLeft: Left, KeyA: Left, ArrowRight: Right, KeyD: Right,
  ArrowUp: Up, KeyW: Up, ArrowDown: Down, KeyS: Down, Space: Action, Enter: Action };

export function controls(canvas: HTMLCanvasElement, pads: HTMLElement, enabled: () => boolean,
    mode: () => 'turn' | 'drums' | 'live', turn: (mask: number) => void, accepts: (mask: number) => boolean) {
  const held = new Map<number | string, number>();
  const queue: Input[] = [];
  let current = idle, swipe: { id: number; x: number; y: number } | null = null;
  const update = (x = current.x, y = current.y) => {
    let mask = 0;
    for (const value of held.values()) mask |= value;
    if (mask === current.mask && x === current.x && y === current.y) return;
    const previous = current;
    current = { mask, x, y };
    // Keep very short taps even when both edges land between animation frames.
    // Multiple finger downs before a tick are a single chord. Coalesce pointer motion.
    const last = queue.at(-1);
    if (last && (previous.mask === mask || (previous.mask && (previous.mask & mask) === previous.mask))) queue[queue.length - 1] = current;
    else queue.push(current);
    if (mask !== previous.mask) for (const pad of pads.querySelectorAll('button')) {
      pad.classList.toggle('pressed', !!(Number(pad.dataset.mask) & mask));
    }
  };
  function release(key: string | number) {
    if (held.delete(key)) update();
    if (swipe?.id === key) swipe = null;
  }
  document.addEventListener('keydown', event => {
    const mask = codes[event.code];
    if (!mask || !enabled() || event.altKey || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    if (event.repeat || !accepts(mask)) return;
    if (mode() === 'turn') {
      if (mask !== Action) turn(mask);
    } else {
      held.set(event.code, mask);
      update();
    }
  });
  document.addEventListener('keyup', e => release(e.code));
  function point(event: PointerEvent) {
    const box = canvas.getBoundingClientRect();
    const x = Math.round(800 * (event.clientX - box.left) / box.width);
    const y = Math.round(450 * (event.clientY - box.top) / box.height);
    return { x: Math.max(0, Math.min(800, x)), y: Math.max(0, Math.min(450, y)) };
  }
  pads.onpointerdown = e => {
    const button = (e.target as HTMLElement).closest('button');
    if (!button || !enabled() || e.button !== 0) return;
    e.preventDefault();
    const mask = Number(button.dataset.mask);
    if (mode() === 'turn') turn(mask);
    else {
      button.setPointerCapture(e.pointerId);
      held.set(e.pointerId, mask);
      update();
    }
  };
  canvas.onpointerdown = e => {
    if (!enabled() || e.button !== 0 || (!e.isPrimary && mode() !== 'drums')) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = point(e);
    if (mode() === 'turn') swipe = { id: e.pointerId, x, y };
    else {
      held.set(e.pointerId, mode() === 'drums' ? (x < 400 ? Left : Right) : Pointer);
      update(x, y);
    }
  };
  canvas.onpointermove = e => {
    if (held.get(e.pointerId) !== Pointer) return;
    const p = point(e);
    update(p.x, p.y);
  };
  document.addEventListener('pointerup', e => {
    if (swipe?.id === e.pointerId && enabled()) {
      const p = point(e), dx = p.x - swipe.x, dy = p.y - swipe.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) >= 20) turn(Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? Right : Left) : (dy > 0 ? Down : Up));
    }
    release(e.pointerId);
  });
  document.addEventListener('pointercancel', e => release(e.pointerId));
  return { read: () => queue.shift() ?? current, clear() {
    held.clear(); queue.length = 0; current = idle; swipe = null;
    for (const pad of pads.querySelectorAll('button')) pad.classList.remove('pressed');
  } };
}

// The server only sees the discrete move selected by a gesture or a beat.
export function bindControls(field, play) {
  let swipe, drag, press, ghost, chosen, over, frame, activeBeat;
  let phaseStart = 0, period = 0, lastPhase = -Infinity;
  let skipClick = false;

  function choose(source) {
    chosen?.removeAttribute('data-chosen');
    chosen = source;
    chosen?.setAttribute('data-chosen', '');
    for (const target of field.querySelectorAll('[data-drop]')) {
      target.toggleAttribute('data-eligible', !!match(target));
    }
  }
  function match(target) {
    return chosen && target?.querySelector(`[data-from="${chosen.dataset.drag}"][data-play]`);
  }
  function endGesture() {
    field.removeAttribute('data-aim');
    over?.removeAttribute('data-over');
    ghost?.remove();
    press = ghost = over = null;
  }
  function direction(dx, dy) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 16) return null;
    return Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
  }
  function strike(keyboard) {
    if (!activeBeat || activeBeat.index === lastPhase || activeBeat.clock.hasAttribute('data-rest')) return;
    lastPhase = activeBeat.index;
    play(activeBeat.node.dataset.play, keyboard);
  }
  function refresh(reset) {
    endGesture();
    chosen = activeBeat = null;
    cancelAnimationFrame(frame);
    swipe = field.querySelector('[data-swipe]');
    drag = field.querySelector('[data-drag]');
    field.classList.toggle('gestures', Boolean(swipe || drag));
    const clock = field.querySelector('[data-clock]');
    if (!clock) { period = 0; return; }
    const beats = clock.querySelectorAll('[data-beat]');
    const cooldown = Number(clock.dataset.cooldownBeats ?? 1);
    const once = clock.hasAttribute('data-once');
    if (reset || period !== Number(clock.dataset.clock)) {
      phaseStart = performance.now();
      period = Number(clock.dataset.clock);
      lastPhase = -Infinity;
    }
    function tick() {
      const index = Math.floor((performance.now() - phaseStart) * beats.length / period);
      if (index !== activeBeat?.index) {
        activeBeat?.node.removeAttribute('data-now');
        activeBeat = { index, node: beats[index % beats.length], clock };
        activeBeat.node.setAttribute('data-now', '');
        const sameLap = Math.floor(index / beats.length) === Math.floor(lastPhase / beats.length);
        clock.toggleAttribute('data-rest', once ? sameLap : index - lastPhase < cooldown);
      }
      frame = requestAnimationFrame(tick);
    }
    tick();
  }

  field.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    skipClick = false;
    if (event.target.closest('[data-clock],[data-strike]')) {
      skipClick = true;
      strike(false);
      return;
    }
    const source = event.target.closest('[data-drag]');
    // Sliding off a held direction button cancels its preview. Only the board starts a swipe.
    if ((!swipe && !source) || event.target.closest('button[data-swipe]')) return;
    press = { x: event.clientX, y: event.clientY, id: event.pointerId, source };
    // Capture on the hit element so a short tap still clicks its original button.
    event.target.setPointerCapture(event.pointerId);
  });
  field.addEventListener('pointermove', event => {
    if (press?.id !== event.pointerId) return;
    const dx = event.clientX - press.x, dy = event.clientY - press.y;
    if (swipe) {
      const aim = direction(dx, dy);
      if (aim) {
        field.dataset.aim = aim;
        skipClick = true;
      } else field.removeAttribute('data-aim');
      return;
    }
    if (!ghost) {
      if (dx * dx + dy * dy < 36) return;
      choose(press.source);
      const box = chosen.getBoundingClientRect();
      ghost = chosen.cloneNode(true);
      ghost.removeAttribute('data-chosen');
      ghost.setAttribute('aria-hidden', 'true');
      ghost.inert = true;
      const scale = field.getBoundingClientRect().width / field.offsetWidth;
      const origin = chosen.offsetParent.getBoundingClientRect();
      Object.assign(ghost.style, { position: 'absolute', top: `${(box.top - origin.top) / scale}px`,
        left: `${(box.left - origin.left) / scale}px`, width: `${box.width / scale}px`, height: `${box.height / scale}px`,
        margin: '0', opacity: '.88', pointerEvents: 'none', animation: 'none', transition: 'none', zIndex: '1000' });
      chosen.parentNode.append(ghost);
    }
    const scale = field.getBoundingClientRect().width / field.offsetWidth;
    ghost.style.transform = `translate(${dx / scale}px,${dy / scale}px)`;
    const next = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-eligible]');
    if (next !== over) {
      over?.removeAttribute('data-over');
      over = next;
      over?.setAttribute('data-over', '');
    }
  });
  field.addEventListener('pointercancel', event => {
    if (press?.id !== event.pointerId) return;
    if (ghost) choose(null);
    endGesture();
  });
  field.addEventListener('pointerup', event => {
    if (press?.id !== event.pointerId) return;
    const dx = event.clientX - press.x, dy = event.clientY - press.y;
    let action;
    if (ghost) {
      skipClick = true;
      action = match(document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-drop]'));
      if (!action) choose(null);
    } else if (swipe && direction(dx, dy)) {
      skipClick = true;
      action = field.querySelector(`[data-swipe="${direction(dx, dy)}"]`);
    }
    endGesture();
    if (action) play(action.dataset.play, false);
  });
  field.addEventListener('click', event => {
    if (skipClick && event.detail) { skipClick = false; return; }
    if (event.target.closest('[data-beat],[data-strike]')) event.preventDefault();
    const target = event.target;
    // Touchscreens implicitly capture a press even if the finger ends outside the button.
    const button = target.closest('button[data-play]');
    if (button && event.detail && !button.contains(document.elementFromPoint(event.clientX, event.clientY))) return;
    const source = target.closest('[data-drag]');
    if (source) return choose(source === chosen ? null : source);
    if (target.closest('[data-strike],[data-clock]')) return strike(event.detail === 0);
    const move = match(target.closest('[data-drop]')) || target.closest('[data-play]');
    if (move) play(move.dataset.play, event.detail === 0);
  });
  document.addEventListener('keydown', event => {
    const target = event.target;
    if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || field.inert ||
        field.closest('[hidden]') || document.querySelector('dialog[open]') ||
        (target !== document.body && !field.contains(target))) return;
    const direction = swipe && event.key.startsWith('Arrow') && event.key.slice(5).toLowerCase();
    const move = direction ? field.querySelector(`[data-swipe="${direction}"]`) : target.closest('[data-play]');
    if (activeBeat && (event.key === ' ' || (event.key === 'Enter' && target.closest('[data-beat],[data-strike]')))) {
      event.preventDefault();
      if (!event.repeat) strike(true);
    } else if (move && (direction || (target.tagName !== 'BUTTON' && ['Enter', ' '].includes(event.key)))) {
      event.preventDefault();
      if (!event.repeat) play(move.dataset.play, true);
    }
  });
  return refresh;
}

// Explicit opt-in for a short DOM/SVG scene in a trusted Playwright driver.
// Track only declared geometry. Canvas projects supply the same frames after projection.
export async function sampleReadability(page, bindings, play) {
  const observer = await page.evaluateHandle(({ targets, labels, blockers = [], startOn, maxFrames = 600 }) => {
    if (!Number.isSafeInteger(maxFrames) || maxFrames < 1) throw new Error('Invalid maxFrames');
    // Re-query: during an animation a component may be mounted, hidden or replaced.
    const rect = element => {
      if (!element.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return;
      const { x, y, width, height } = element.getBoundingClientRect();
      if (width && height) return { x, y, width, height };
    };
    const one = selector => {
      const nodes = document.querySelectorAll(selector);
      if (nodes.length > 1) throw new Error(`Ambiguous binding: ${selector}`);
      return nodes.length ? rect(nodes[0]) : undefined;
    };
    const viewport = { width: innerWidth, height: innerHeight };
    const frames = [];
    const controller = new AbortController();
    const { signal } = controller;
    let origin, pending, interruption;
    function stop(reason) {
      controller.abort();
      cancelAnimationFrame(pending);
      interruption ??= reason;
    }
    function sample() {
      if (document.hidden) return stop('visibility-changed');
      if (innerWidth !== viewport.width || innerHeight !== viewport.height) return stop('viewport-changed');
      const ms = frames.length ? performance.now() - origin : 0;
      if (ms === frames.at(-1)?.ms) {
        pending = requestAnimationFrame(sample);
        return;
      }
      const frame = { ms, targets: [], labels: [], blockers: [] };
      try {
        for (const { id, selector } of targets) {
          const box = one(selector);
          if (box) frame.targets.push({ id, x: box.x + box.width / 2, y: box.y + box.height / 2 });
        }
        for (const { id, selector, target, events } of labels) {
          const box = one(selector);
          if (box) frame.labels.push({ id, target, events, ...box });
        }
        for (const { id, selector } of blockers) {
          for (const [i, element] of document.querySelectorAll(selector).entries()) {
            const box = rect(element);
            if (box) frame.blockers.push({ id: `${id}:${i}`, ...box });
          }
        }
      } catch (error) {
        return stop(error.message);
      }
      frames.push(frame);
      if (frames.length >= maxFrames) return stop('frame-limit');
      pending = requestAnimationFrame(sample);
    }
    function start() {
      origin = performance.now();
      document.addEventListener('visibilitychange', () => stop('visibility-changed'), { signal });
      window.addEventListener('resize', () => stop('viewport-changed'), { signal });
      sample();
    }
    if (startOn !== undefined) {
      const trigger = document.querySelectorAll(startOn);
      if (trigger.length !== 1) throw new Error(`Expected one trigger: ${startOn}`);
      trigger[0].addEventListener('click', start, { once: true, signal });
    } else start();
    return finished => {
      stop(origin === undefined ? 'not-started' : undefined);
      if (finished) return { viewport, frames, complete: !interruption, interruption };
    };
  }, bindings);
  let finished = false, result;
  try {
    await play();
    finished = true;
  } finally {
    try {
      result = await observer.evaluate((stop, done) => stop(done), finished);
    } finally {
      await observer.dispose();
    }
  }
  return result;
}

export const presentationFields = Object.freeze(['speed', 'reducedMotion', 'camera', 'language', 'rules', 'scene']);

// Runs in an isolated Playwright page with the game's opt-in live bridge.
export async function beginCapture({ automated, prefix, browser, observationOnly = false, initialGeneration, fields }) {
  const bridge = observationOnly ? null : window.__GAME_KIT_DEV__;
  function presentation() {
    const state = bridge?.snapshot?.();
    const settings = {};
    // Export only game-reported scalars. Browser locale is not the game's language.
    if (state) for (const key of fields) {
      const value = state[key];
      if (typeof value === 'boolean' || Number.isFinite(value) || (typeof value === 'string' && value.trim())) settings[key] = value;
    }
    return settings;
  }
  const generation = bridge?.replayProgress().generation;
  if (initialGeneration !== undefined && initialGeneration !== generation) throw new Error('起点导出后规则历史已重置');
  const stream = await navigator.mediaDevices.getDisplayMedia({
    preferCurrentTab: true,
    video: { displaySurface: 'browser', frameRate: { ideal: 30 } },
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false,
      suppressLocalAudioPlayback: automated, restrictOwnAudio: false },
  });
  const video = stream.getVideoTracks()[0];
  if (video?.getSettings().displaySurface !== 'browser') {
    stream.getTracks().forEach(track => track.stop());
    throw new Error('只允许录制游戏标签页');
  }
  const hasAudio = stream.getAudioTracks().length > 0;
  const recorder = new MediaRecorder(stream, {
    mimeType: hasAudio ? 'video/webm;codecs=vp8,opus' : 'video/webm;codecs=vp8',
    videoBitsPerSecond: 4_000_000,
  });
  // Starting without a timeslice lets Chromium write duration and seek metadata.
  const recorded = new Promise((resolve, reject) => {
    recorder.ondataavailable = event => resolve(event.data);
    recorder.onerror = event => reject(event.error);
  });
  const inputs = [], observations = [], schedule = [];
  const device = { ...browser, viewport: { width: innerWidth, height: innerHeight }, devicePixelRatio,
    screen: { width: screen.width, height: screen.height }, maxTouchPoints: navigator.maxTouchPoints,
    coordinates: 'viewport-css-pixels', videoFrameRate: video.getSettings().frameRate };
  const timing = { clock: 'performance.now', origin: 'MediaRecorder.start', roundingMs: 1, observationPollMs: 200 };
  const heldKeys = new Set();
  let activeStep;
  let stopped = false, count = prefix, failure;
  const epoch = performance.now();
  recorder.start();
  const now = () => Math.round(performance.now() - epoch);
  if (bridge) timing.settingsSource = 'bridge.snapshot';
  timing.startSettingsMs = now();
  const startSettings = presentation();
  function observe() {
    if (!bridge) return;
    const { steps: length, generation: current } = bridge.replayProgress();
    if (!Number.isSafeInteger(length) || bridge !== window.__GAME_KIT_DEV__ || current !== generation || length < count) throw new Error('录制时规则历史已重置');
    if (length > count) {
      observations.push({ ms: now(), throughStep: length });
      count = length;
    }
  }
  const sample = () => {
    if (!failure && !events.signal.aborted) {
      try { observe(); } catch (error) { failure = error; }
    }
  };
  const poll = setInterval(sample, timing.observationPollMs);
  const events = new AbortController();
  for (const type of ['pointerdown', 'pointerup', 'pointermove', 'pointercancel', 'click', 'wheel', 'keydown', 'keyup', 'blur', 'focus']) {
    window.addEventListener(type, event => {
      if (!event.isTrusted) return;
      if (!automated && event.code === 'F8') {
        stopped = true;
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      const input = { ms: now(), type, target: event.target.closest?.('[data-testid]')?.dataset.testid, step: activeStep };
      if (event instanceof KeyboardEvent) {
        Object.assign(input, { code: event.code, repeat: event.repeat });
        if (type === 'keydown') heldKeys.add(event.code);
        else heldKeys.delete(event.code);
      }
      // Chromium emits a plain Event for the window and a FocusEvent for elements.
      if (type === 'focus' || type === 'blur') {
        input.window = event.target === window;
        if (input.window && type === 'blur') heldKeys.clear();
      }
      if (heldKeys.size) input.heldKeys = [...heldKeys];
      if (event instanceof PointerEvent) Object.assign(input, { pointerId: event.pointerId, pointerType: event.pointerType, isPrimary: event.isPrimary });
      if (event instanceof MouseEvent) Object.assign(input, { x: event.clientX, y: event.clientY, button: event.button, buttons: event.buttons });
      if (event instanceof WheelEvent) Object.assign(input, { dx: event.deltaX, dy: event.deltaY, mode: event.deltaMode });
      inputs.push(input);
      if (type !== 'pointermove' && type !== 'wheel') setTimeout(sample, 0);
    }, { capture: true, passive: type === 'wheel', signal: events.signal });
  }
  window.playEvidence = {
    timestamp: now,
    get stopped() { return stopped || recorder.state === 'inactive' || Boolean(failure); },
    async arm({ number, when, mark, waitMs, offsetMs = 0 }) {
      const entry = { step: number, startedMs: now() };
      schedule.push(entry);
      const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
      if (when) {
        const selector = `[data-testid="${CSS.escape(when.testId)}"]`;
        const deadline = entry.startedMs + when.timeoutMs;
        while (true) {
          const target = document.querySelector(selector);
          const rect = target?.getBoundingClientRect();
          const visible = rect?.width && rect.height && rect.right > 0 && rect.bottom > 0 && rect.left < innerWidth && rect.top < innerHeight &&
            target.checkVisibility({ visibilityProperty: true, opacityProperty: true });
          const ms = now();
          if (ms >= deadline) throw new Error(`when 超时 ${JSON.stringify(when)}`);
          if (visible && (when.text === undefined || target.innerText?.trim() === when.text)) {
            entry.matchedMs = ms;
            if (mark) entry.settings = presentation();
            break;
          }
          await sleep(Math.min(16, deadline - ms));
        }
      }
      entry.plannedMs = (entry.matchedMs ?? entry.startedMs) + waitMs + offsetMs;
      const remaining = entry.plannedMs - now();
      if (remaining > 0) await sleep(remaining);
      activeStep = number;
      entry.armedMs = now();
    },
    complete(error) {
      activeStep = undefined;
      const entry = schedule.at(-1);
      entry.finishedMs = now();
      if (error) entry.error = error;
    },
    async finish() {
      clearInterval(poll);
      events.abort();
      let replay;
      if (recorder.state !== 'recording' || video.readyState !== 'live') failure = new Error('标签页录制提前中断');
      if (bridge && !failure) {
        try {
          const response = await bridge.dispatch({ command: 'replay.record' });
          if (!response.ok) throw new Error('回放导出失败');
          observe();
          replay = response.data;
          if (count !== replay.steps.length) throw new Error('录制结束时动作数量不一致');
        } catch { failure = new Error('录制历史重置或回放导出不一致'); }
      }
      timing.endSettingsMs = now();
      const endSettings = presentation();
      const durationMs = now();
      if (recorder.state === 'recording') recorder.stop();
      const blob = await recorded;
      stream.getTracks().forEach(track => track.stop());
      const download = document.createElement('a');
      download.download = 'play.webm';
      download.href = URL.createObjectURL(blob);
      download.click();
      // Measure the encoded output. A track or an SFX event alone cannot prove a signal.
      let peak = null, decodeError, audioPeaks;
      if (hasAudio) {
        try {
          const audio = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(await blob.arrayBuffer());
          const block = audio.sampleRate / 50;
          audioPeaks = Array(Math.ceil(audio.length / block)).fill(0);
          peak = 0;
          for (let i = 0; i < audio.numberOfChannels; i++) {
            const channel = audio.getChannelData(i);
            for (let j = 0; j < audioPeaks.length; j++) {
              const end = Math.min((j + 1) * block, channel.length);
              let value = audioPeaks[j];
              for (let k = j * block; k < end; k++) value = Math.max(value, Math.abs(channel[k]));
              audioPeaks[j] = value;
              peak = Math.max(peak, value);
            }
          }
        } catch (error) { decodeError = error.message; }
      }
      return { replay, interrupted: failure?.message, inputs, observations, durationMs, peak, audioPeaks, decodeError, device, timing,
        endSettings, schedule: automated ? schedule : undefined };
    },
  };
  return startSettings;
}

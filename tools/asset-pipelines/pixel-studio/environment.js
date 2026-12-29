import { loadPixelEnvironment, validatePixelEnvironmentLook } from '@game-kit/plugin-pixel-stage';
import { $, editor, pressed, slider } from './controls.js';
import { loadSource } from './source.js';

// Keep the inspection point when switching between exports of the same scene.
let time = 0, mode = 'full', paused = false;

export async function environment(refresh, current, previous, signal) {
  const index = $('environmentScene').selectedIndex;
  const response = await fetch(`/environment/${index}/latest`, { signal });
  if (!response.ok) throw new Error('读取导出失败，请检查场景文件与调色台终端。');
  const entry = await response.json();
  if (entry.url === current?.url) return current;
  if (entry.url === previous?.url) return previous;
  const player = await loadPixelEnvironment(entry.url, signal);
  let source;
  try {
    if (entry.editor) source = await loadSource(entry, player, signal);
    const { scene } = player;
    const validate = look => validatePixelEnvironmentLook(look, scene.lamps.length);
    const state = editor(scene.look, `${scene.look.kind}/${entry.key}`, validate, refresh);
    await state.restore();
    signal?.throwIfAborted();
    // Exercise the first frame before detaching the last good player.
    player.draw(time, state.value, mode);
    return controls(state, player, source, index, entry.url);
  } catch (error) {
    source?.destroy();
    player.destroy();
    throw error;
  }
}

function controls(state, player, source, index, url) {
  const { canvas, scene } = player;
  const select = $('environmentScene');
  Object.assign(state, { scene, source, index, url });
  state.size = `${scene.width} × ${scene.height} · ${scene.ppm} px/m`;
  canvas.id = 'environmentCanvas';
  canvas.setAttribute('aria-label', `${scene.title} · 定镜预览`);
  const host = $('environment');
  const clock = $('envTime');
  const modes = document.querySelectorAll('[data-env-mode]');
  const skies = document.querySelectorAll('[data-env-sky]');
  const toggles = document.querySelectorAll('[data-env-toggle]');
  const direction = $('envDirection');
  const change = (key, value) => state.replace({ ...state.value, [key]:value });
  const lampGroup = $('envLamps').cloneNode(false);
  const lamps = scene.lamps.map(([x, y], index) => {
    const button = document.createElement('button');
    button.dataset.envLamp = index;
    button.title = `灯位 ${x}, ${y}`;
    const name = scene.lamps.length === 2 ? (x < scene.lamps[1-index][0] ? '左灯' : '右灯') : `灯 ${index+1}`;
    const mask = 1 << index;
    button.onclick = () => change('off', state.value.off ^ mask);
    lampGroup.append(button);
    return look => {
      button.disabled = look.sky === 'sun';
      const lit = !button.disabled && !(look.off & mask);
      button.setAttribute('aria-pressed', String(lit));
      button.textContent = `${name} · ${lit ? '亮' : '灭'}`;
    };
  });
  state.fields.push(look => {
    for (const button of skies) button.setAttribute('aria-pressed', String(look.sky === button.dataset.envSky));
    for (const button of toggles) button.setAttribute('aria-pressed', String(look[button.dataset.envToggle]));
    for (const sync of lamps) sync(look);
    $('envSunHint').hidden = !lamps.length || look.sky !== 'sun';
    direction.value = String(look.direction);
  });
  const water = $('envWater').cloneNode(false);
  const wind = $('envWind').cloneNode(false);
  let initialized = false;

  let frame = 0, previous = 0;
  function draw() {
    player.draw(time, state.displayed, mode);
    canvas.dataset.time = time.toFixed(4);
    clock.textContent = `${time.toFixed(2)} s`;
  }
  function animate(now) {
    if (previous) {
      time += Math.min(.1, (now-previous)/1000);
      draw();
    }
    previous = now;
    frame = requestAnimationFrame(animate);
  }
  state.suspend = () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('keydown', keydown);
    previous = 0;
  };
  function pause(value) {
    paused = value;
    cancelAnimationFrame(frame);
    previous = 0;
    frame = paused ? 0 : requestAnimationFrame(animate);
    canvas.dataset.paused = String(paused);
    $('envPlay').textContent = paused ? '播放' : '暂停';
    pressed('envPlay', !paused);
  }
  function step(delta) {
    pause(true);
    time = Math.max(0, time + delta/30);
    draw();
  }
  function keydown(event) {
    if (host.hidden || event.altKey || event.ctrlKey || event.metaKey || event.target.matches('input,select,textarea')) return;
    if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
      event.preventDefault();
      step(event.code === 'ArrowLeft' ? -1 : 1);
    } else if (event.code === 'Space' && !event.target.matches('button')) {
      event.preventDefault();
      if (!event.repeat) pause(!paused);
    }
  }
  state.draw = () => {
    for (const button of modes) button.setAttribute('aria-pressed', String(mode === button.dataset.envMode));
    canvas.dataset.mode = mode;
    canvas.dataset.sky = state.displayed.sky;
    canvas.dataset.off = String(state.displayed.off);
    source?.sync(state.value.sky, state.comparing);
    draw();
  };
  state.capture = () => ({ canvas, name:`pixel-${scene.id}-${state.value.sky}-${mode}` });
  state.activate = from => {
    select.selectedIndex = index;
    select.options[index].text = select.length === 1 ? scene.title : `${index+1} · ${scene.title}`;
    select.title = scene.title;
    $('envLamps').replaceWith(lampGroup);
    $('envWater').replaceWith(water);
    $('envWind').replaceWith(wind);
    if (!initialized) {
      slider(state, 'envWater', '波幅', 'wave', [0,2]);
      slider(state, 'envWater', '波速', 'speed', [0,2]);
      slider(state, 'envWater', '碎光', 'breakup', [0,2]);
      slider(state, 'envWind', '风力', 'wind', [0,2]);
      slider(state, 'envWind', '摆幅', 'sway', [0,2]);
      initialized = true;
    }
    for (const button of skies) button.onclick = () => change('sky', button.dataset.envSky);
    for (const button of toggles) {
      const key = button.dataset.envToggle;
      button.onclick = () => change(key, !state.value[key]);
    }
    direction.onchange = () => change('direction', Number(direction.value));
    $('envPlay').onclick = () => pause(!paused);
    $('envRestart').onclick = () => { previous = time = 0; draw(); };
    $('envStep').onclick = () => step(1);
    for (const button of modes) button.onclick = () => { mode = button.dataset.envMode; state.draw(); };
    const related = from?.scene.id === scene.id;
    const carry = from && from.scene.lamps.length === scene.lamps.length;
    host.replaceChildren(canvas);
    $('envSource').hidden = !source;
    source?.mount(related ? from.source : undefined, carry ? from.value.sky : state.value.sky);
    if (carry) {
      // Carry the viewing conditions across exports without overwriting another entry's draft.
      state.replace(from.value, { persist:from.index === index && related });
    } else state.update();
    window.addEventListener('keydown', keydown);
    pause(paused);
  };
  state.deactivate = () => pause(true);
  state.detach = () => { state.suspend(); source?.unmount(); };
  state.dispose = () => {
    state.suspend();
    if (canvas.isConnected) {
      source?.unmount();
      for (const button of [...skies, ...toggles, ...modes]) button.onclick = null;
      direction.onchange = $('envPlay').onclick = $('envRestart').onclick = $('envStep').onclick = null;
      host.replaceChildren();
      for (const id of ['envLamps','envWater','envWind']) $(id).replaceChildren();
      clock.textContent = '';
    }
    source?.destroy();
    player.destroy();
  };
  return state;
}

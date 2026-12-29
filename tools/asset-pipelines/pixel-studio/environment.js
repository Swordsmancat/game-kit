import { loadPixelEnvironment, validatePixelEnvironmentLook } from '@game-kit/plugin-pixel-stage';
import { $, editor, pressed, slider } from './controls.js';

// Keep the inspection point when switching between exports of the same scene.
let time = 0, mode = 'full', paused = false;

export async function environment(refresh) {
  const select = $('environmentScene');
  const entry = STUDIO_MODEL.scenes[select.selectedIndex];
  const player = await loadPixelEnvironment(entry.url);
  const { canvas, scene } = player;
  const validate = look => validatePixelEnvironmentLook(look, scene.lamps.length);
  const state = editor(scene.look, `${scene.look.kind}/${entry.key}`, validate, refresh);
  await state.restore();
  if (STUDIO_MODEL.sample) select.options[0].text = scene.title;
  select.title = scene.title;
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
  for (const button of skies) button.onclick = () => change('sky', button.dataset.envSky);
  for (const button of toggles) {
    const key = button.dataset.envToggle;
    button.onclick = () => change(key, !state.value[key]);
  }
  direction.onchange = () => change('direction', Number(direction.value));
  const lamps = scene.lamps.map(([x, y], index) => {
    const button = document.createElement('button');
    button.dataset.envLamp = index;
    button.title = `灯位 ${x}, ${y}`;
    const name = scene.lamps.length === 2 ? (x < scene.lamps[1-index][0] ? '左灯' : '右灯') : `灯 ${index+1}`;
    const mask = 1 << index;
    button.onclick = () => change('off', state.value.off ^ mask);
    $('envLamps').append(button);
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
  slider(state, 'envWater', '波幅', 'wave', [0,2]);
  slider(state, 'envWater', '波速', 'speed', [0,2]);
  slider(state, 'envWater', '碎光', 'breakup', [0,2]);
  slider(state, 'envWind', '风力', 'wind', [0,2]);
  slider(state, 'envWind', '摆幅', 'sway', [0,2]);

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
  $('envPlay').onclick = () => pause(!paused);
  $('envRestart').onclick = () => { previous = time = 0; draw(); };
  $('envStep').onclick = () => step(1);
  for (const button of modes) button.onclick = () => { mode = button.dataset.envMode; state.draw(); };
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
    draw();
  };
  state.capture = () => ({ canvas, name:`pixel-${scene.id}-${state.value.sky}-${mode}` });
  state.activate = () => {
    state.update();
    host.replaceChildren(canvas);
    window.addEventListener('keydown', keydown);
    pause(paused);
  };
  state.deactivate = () => pause(true);
  state.dispose = () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('keydown', keydown);
    for (const id of ['envLamps','envWater','envWind','environment']) $(id).replaceChildren();
    clock.textContent = '';
    player.destroy();
  };
  return state;
}

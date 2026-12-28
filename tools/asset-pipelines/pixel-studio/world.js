import { applyPixelWorldLook, createPixelWorld, pixelWorldLookRanges, validatePixelWorldLook } from '@game-kit/plugin-pixel-world';
import { createGrove, groveView } from '../../../packages/plugin-pixel-world/example/grove';
import { $, colorField, editor, pressed, slider } from './controls.js';

const defaults = {
  kind:'pixel-world/v1', daylight:.83, turn:0, height:1, bands:5, ink:.87, rays:.30,
  sunTint:'#ffffff', sunPower:1, skyTint:'#ffffff', skyPower:1, lampTint:'#ffffff', lampPower:1,
  exposure:1, saturation:1,
};
const presets = {
  sunset: { daylight:.69, turn:-53, height:.44, sunTint:'#ffab70', sunPower:1.48, skyTint:'#c4baff', skyPower:.8, rays:.52, lampPower:1.4 },
  night: { daylight:.03, turn:82, height:1.4, sunTint:'#83afff', skyTint:'#98baff', skyPower:.83, lampPower:1.7, saturation:1.14, rays:.44 },
  fog: { daylight:.6, turn:23, sunTint:'#e6fff0', sunPower:.61, skyTint:'#aaffef', skyPower:1.35, rays:.61, ink:.34, saturation:.57 },
};

export function realtime(refresh) {
  const host = $('scene');
  const world = createPixelWorld({ host, view:groveView });
  const { view, canvas, lighting } = world;
  const grove = createGrove(world);
  const state = editor(defaults, defaults.kind, validatePixelWorldLook, refresh);
  const range = (section, key, label, step, unit) => slider(state, section, label, key, pixelWorldLookRanges[key], step, unit);
  for (const [source, name] of [['sun','直射光'], ['sky','环境光'], ['lamp','灯火']]) {
    const key = source+'Tint';
    colorField(state, 'tints', key, name, look => look[key], color => state.edit({ ...state.value, [key]:color }));
    range('tints', source+'Power', name+'强度');
  }
  range('sunlight', 'daylight', '日照');
  range('sunlight', 'turn', '方位偏转', 1, '°');
  range('sunlight', 'height', '太阳高度');
  range('sunlight', 'rays', '林间光束');
  range('grade', 'exposure', '亮度');
  range('grade', 'saturation', '饱和度');
  range('grade', 'bands', '明暗分档', 1, ' 档');
  range('grade', 'ink', '描边强度');
  $('presets').onchange = event => {
    if (event.target.value) state.replace({ ...defaults, ...presets[event.target.value] });
    event.target.value = '';
  };
  let time = 0, previous = 0, frame = 0, drag = null;
  function draw() {
    grove.ranger.update(time, false, null);
    grove.draw(time);
  }
  function animate(now) {
    if (previous) time += Math.min(.06, (now - previous)/1000);
    previous = now;
    draw();
    frame = requestAnimationFrame(animate);
  }
  function pause() {
    cancelAnimationFrame(frame);
    frame = previous = 0;
    $('play').textContent = '播放';
    pressed('play', false);
  }
  $('play').onclick = () => {
    if (frame) return pause();
    $('play').textContent = '暂停';
    pressed('play', true);
    frame = requestAnimationFrame(animate);
  };
  $('home').onclick = () => { grove.home(); draw(); };
  canvas.onpointerdown = event => {
    canvas.setPointerCapture(event.pointerId);
    drag = { x:event.clientX, y:event.clientY, yaw:view.yaw, elevation:view.elevation };
  };
  canvas.onpointermove = event => {
    if (!drag) return;
    view.yaw = drag.yaw - (event.clientX-drag.x)*.007;
    view.elevation = Math.max(.39, Math.min(1.15, drag.elevation+(event.clientY-drag.y)*.004));
    draw();
  };
  canvas.onlostpointercapture = () => { drag = null; };
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    view.pixelsPerMetre = Math.min(38, Math.max(16, view.pixelsPerMetre-2*Math.sign(event.deltaY)));
    draw();
  }, { passive:false });
  const observer = new ResizeObserver(() => {
    if (!host.hidden) { draw(); state.status('', `${canvas.width} × ${canvas.height} · WebGL 2`); }
  });
  observer.observe(host);
  state.draw = look => { applyPixelWorldLook(lighting, look); draw(); };
  state.capture = () => { draw(); return { canvas, name:'pixel-world' }; };
  state.activate = state.update;
  state.deactivate = pause;
  state.dispose = () => { pause(); observer.disconnect(); world.dispose(); };
  state.restore();
  return state;
}

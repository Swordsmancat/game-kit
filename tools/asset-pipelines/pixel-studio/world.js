import { applyPixelWorldLook, pixelWorldLookRanges, validatePixelLocalLightLook, validatePixelWoodlandLook, validatePixelWoodlandLookV2, validatePixelWorldLook } from '@game-kit/plugin-pixel-world';
import { baseLook, fixtureIds, localControls, localKind, withBase } from './worldLights.js';
import { createPassageWorld, passageCues, passageFps, passageFrames } from '../../../packages/plugin-pixel-world/example/passage';
import { createGroveWorld } from '../../../packages/plugin-pixel-world/example/grove';
import { $, colorField, editor, lightingField, pressed, slider } from './controls.js';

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

const woodland = 'pixel-world/woodland-v1', passage = 'pixel-world/woodland-v2';
function validate(look) {
  if (look?.kind === localKind) validatePixelLocalLightLook(look, fixtureIds);
  else if (look?.kind === passage) validatePixelWoodlandLookV2(look);
  else if (look?.kind === woodland) validatePixelWoodlandLook(look);
  else validatePixelWorldLook(look);
}

export function realtime(refresh) {
  const host = $('scene');
  const state = editor(defaults, defaults.kind, validate, refresh);
  state.verify = look => {
    if (!state.value.protect?.length) return validate(look);
    if (look?.kind !== localKind) throw new Error('请先解除单灯保护，再导入不带局部设置的配方。');
    validatePixelLocalLightLook(look, fixtureIds, state.value);
  };
  let world, grove, mode;
  const base = () => baseLook(state.value);
  const replaceBase = next => state.replace(withBase(state.value, next));
  const forestLook = () => ({ kind:woodland, lighting:base().lighting ?? base(), brassHighlight:base().brassHighlight ?? 1 });
  $('classic').onclick = () => { if (base().lighting) replaceBase(base().lighting); };
  $('woodland').onclick = () => { if (base().kind !== woodland) replaceBase(forestLook()); };
  $('passage').onclick = () => {
    if (base().kind !== passage) replaceBase({ ...forestLook(), kind:passage, crownCutout:true, wideRing:true });
  };
  const effects = ['crownCutout','wideRing'];
  for (const key of effects) $(key).onclick = () => replaceBase({ ...base(), [key]:!base()[key] });
  const cue = $('cue');
  const position = new Option('当前帧','');
  position.disabled = true;
  cue.add(position);
  for (const { frame, name } of passageCues) cue.add(new Option(`${name} · ${frame}`,frame));
  let stop = 46, routeTime = stop/passageFps;
  const offset = { yaw:0, elevation:0, pixelsPerMetre:0 };
  function resetCamera() { offset.yaw = offset.elevation = offset.pixelsPerMetre = 0; }
  cue.onchange = () => {
    pause();
    stop = Number(cue.value);
    routeTime = stop / passageFps;
    resetCamera();
    draw();
  };
  state.fields.push(value => {
    const look = baseLook(value);
    const dense = look.kind === passage;
    pressed('classic', !look.lighting);
    pressed('woodland', look.kind === woodland);
    pressed('passage', dense);
    $('woodName').textContent = dense ? '林下追光' : '日晷林地';
    $('passageSettings').hidden = !dense;
    $('woodlandSettings').hidden = $('woodlandHint').hidden = !look.lighting;
    if (dense) for (const key of effects) pressed(key,look[key]);
  });
  slider(state, 'woodlandSettings', '铜环高光', 'brassHighlight', [0,1], .01, '%', {
    read:(look,key) => baseLook(look)[key],
    write:(look,key,value) => withBase(look,{ ...baseLook(look), [key]:value }),
  });
  const lighting = {
    read:(look,key) => lightingField.read(baseLook(look),key),
    write:(look,key,value) => withBase(look,lightingField.write(baseLook(look),key,value)),
  };
  const range = (section, key, label, step, unit) => slider(state, section, label, key, pixelWorldLookRanges[key], step, unit, lighting);
  for (const [source, name] of [['sun','直射光'], ['sky','环境光'], ['lamp','灯火']]) {
    const key = source+'Tint';
    colorField(state, 'tints', key, name, look => lighting.read(look, key),
      color => state.edit(lighting.write(state.value, key, color)));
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
    if (!event.target.value) return;
    const lighting = { ...defaults, ...presets[event.target.value] };
    replaceBase(base().lighting ? { ...base(), lighting } : lighting);
    event.target.value = '';
  };
  let time = 0, previous = 0, frame = 0, drag = null;
  const locals = localControls(state, () => ({ grove, pose:mode === passage ? `F${stop}` : `${time.toFixed(2)} 秒` }));
  function draw() {
    if (mode === passage) {
      const pose = grove.stage(stop);
      world.view.yaw += offset.yaw;
      world.view.elevation = Math.max(.39, Math.min(1.15, world.view.elevation + offset.elevation));
      world.view.pixelsPerMetre = Math.min(38, Math.max(16, world.view.pixelsPerMetre + offset.pixelsPerMetre));
      grove.ranger.update(pose.time,pose.moving,pose.attack);
      grove.draw(pose.time);
      cue.value = String(stop);
      if (cue.selectedIndex < 0) {
        position.text = `第 ${stop} 帧`;
        cue.value = '';
      }
      return;
    }
    grove.ranger.update(time, false, null);
    grove.draw(time);
  }
  function animate(now) {
    const dt = previous ? (now-previous)/1000 : 0;
    previous = now;
    if (mode === passage) {
      routeTime += dt;
      const next = Math.min(passageFrames-1, Math.floor(routeTime*passageFps));
      if (stop !== next) { stop = next; draw(); }
      if (stop === passageFrames-1) return pause();
    } else { time += Math.min(.06,dt); draw(); }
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
    if (mode === passage && stop === passageFrames-1) routeTime = 0;
    $('play').textContent = '暂停';
    pressed('play', true);
    frame = requestAnimationFrame(animate);
  };
  $('home').onclick = () => { if (mode === passage) resetCamera(); else grove.home(); draw(); };
  host.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    host.setPointerCapture(event.pointerId);
    const view = mode === passage ? offset : world.view;
    drag = { id:event.pointerId, x:event.clientX, y:event.clientY, yaw:view.yaw, elevation:view.elevation, moved:false };
  };
  host.onpointermove = event => {
    if (drag?.id !== event.pointerId) return;
    if (!drag.moved && Math.hypot(event.clientX-drag.x,event.clientY-drag.y) < 3) return;
    drag.moved = true;
    const view = mode === passage ? offset : world.view;
    view.yaw = drag.yaw - (event.clientX-drag.x)*.007;
    const target = drag.elevation+(event.clientY-drag.y)*.004;
    view.elevation = mode === passage ? Math.max(-.5, Math.min(.75,target)) : Math.max(.39, Math.min(1.15,target));
    draw();
  };
  host.onpointerup = event => {
    if (drag?.id !== event.pointerId || drag.moved || state.comparing) return;
    locals.pick(world.pickLight(event.clientX, event.clientY));
  };
  host.onlostpointercapture = event => { if (drag?.id === event.pointerId) drag = null; };
  host.addEventListener('wheel', event => {
    event.preventDefault();
    const { view } = world;
    const zoom = Math.min(38, Math.max(16, view.pixelsPerMetre-2*Math.sign(event.deltaY)));
    if (mode === passage) offset.pixelsPerMetre += zoom-view.pixelsPerMetre;
    else view.pixelsPerMetre = zoom;
    draw();
  }, { passive:false });
  const observer = new ResizeObserver(() => {
    if (host.hidden) return;
    draw();
    state.status('', `${world.canvas.width} × ${world.canvas.height} · WebGL 2`);
  });
  const unchanged = [];
  let appliedBase, appliedLights;
  state.draw = displayed => {
    const comparingLights = state.comparing && state.value.lights?.length;
    const look = comparingLights ? base() : baseLook(displayed);
    const dense = base().kind === passage;
    const next = dense ? passage : look.kind;
    // Comparing in the glade must not replace the layout, pose, or camera.
    if (mode !== next) {
      pause();
      const view = mode === passage || dense ? null : world?.view;
      observer.disconnect();
      world?.dispose();
      ({ world, grove } = dense ? createPassageWorld(host, base().brassHighlight, true) :
        createGroveWorld(host, look.kind === woodland ? 'woodland' : 'classic', look.brassHighlight, true));
      mode = next;
      appliedBase = appliedLights = undefined;
      if (view) Object.assign(world.view, view);
      observer.observe(world.canvas);
    }
    if (appliedBase !== look) {
      if (dense) grove.setEffects(state.comparing && !comparingLights ? { crownCutout:false, wideRing:false } : look);
      if (world.woodland) world.woodland.setBrassHighlight(look.brassHighlight ?? 1);
      applyPixelWorldLook(world.lighting, look.lighting ?? look);
      appliedBase = look;
    }
    const lights = displayed.lights ?? unchanged;
    if (appliedLights !== lights) {
      grove.locals.apply(lights);
      appliedLights = lights;
    }
    draw();
    locals.inspect();
  };
  state.capture = () => { draw(); return { canvas:world.canvas, name:'pixel-world' }; };
  state.activate = state.update;
  state.deactivate = pause;
  state.dispose = () => { pause(); observer.disconnect(); world?.dispose(); };
  state.restore();
  return state;
}

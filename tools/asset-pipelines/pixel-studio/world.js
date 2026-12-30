import { applyPixelWorldLook, emberLook, pixelWorldLookRanges, validatePixelLocalLightLook, validatePixelPondLook, validatePixelWoodlandLook, validatePixelWoodlandLookV2, validatePixelWorldLook } from '@game-kit/plugin-pixel-world';
import { pond, pondControls } from './worldPond.js';
import { createPondWorld, pondCues, pondFps, pondFrames } from '../../../packages/plugin-pixel-world/example/pond';
import { brokenDial } from '../../../packages/plugin-pixel-world/example/hd/art';
import { preparePond } from '../../../packages/plugin-pixel-world/example/hd/prepare';
import { baseLook, fixtureIds, localControls, localKind, withBase } from './worldLights.js';
import { createPassageWorld, passageCues, passageFps, passageFrames } from '../../../packages/plugin-pixel-world/example/passage';
import { createGroveWorld } from '../../../packages/plugin-pixel-world/example/grove';
import { $, colorField, editor, lightingField, notify, pressed, slider } from './controls.js';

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
  if (look?.kind === localKind) validatePixelLocalLightLook(look, fixtureIds(look.base));
  else if (look?.kind === pond) validatePixelPondLook(look);
  else if (look?.kind === passage) validatePixelWoodlandLookV2(look);
  else if (look?.kind === woodland) validatePixelWoodlandLook(look);
  else validatePixelWorldLook(look);
}

export function realtime(refresh) {
  const host = $('scene');
  const state = editor(defaults, defaults.kind, validate, refresh);
  state.verify = look => {
    if (state.value.protect?.length) {
      if (look?.kind !== localKind) throw new Error('请先解除单灯保护，再导入不带局部设置的配方。');
      validatePixelLocalLightLook(look, fixtureIds(look.base), state.value);
    } else validate(look);
    water.remember(look);
  };
  let world, grove, mode, route, brush;
  const base = () => baseLook(state.value);
  // Resolution follows the editor, never the recipe or its undo history. Compare both looks at the same density.
  const resolution = $('worldDensity');
  const densityKey = hd => hd ? 'pixel-world/density-hd' : 'pixel-world/density';
  function preference(hd) {
    try {
      const saved = Number(localStorage.getItem(densityKey(hd)));
      if (saved === 1 || saved === 2 || saved === 3) return saved;
    } catch { /* Storage may be unavailable. Keep changes for this session. */ }
    return hd ? 3 : 1;
  }
  const densities = { normal:preference(false), hd:preference(true) };
  let scale;
  function updateSize() {
    state.size = `逻辑 ${480*scale} × ${270*scale} · PNG ${world.canvas.width} × ${world.canvas.height}`;
  }
  function syncDensity() {
    const next = base().art ? densities.hd : densities.normal;
    if (next === scale) return;
    world.setDensity(next);
    scale = next;
    resolution.value = scale;
    updateSize();
  }
  resolution.onchange = () => {
    const hd = !!base().art;
    densities[hd ? 'hd' : 'normal'] = Number(resolution.value);
    syncDensity();
    previous = 0;
    draw();
    refresh();
    try { localStorage.setItem(densityKey(hd), resolution.value); }
    catch { notify('分辨率仅在本次打开期间生效。'); }
  };
  function replaceBase(next) {
    const value = state.value;
    if (base().kind === pond && next.kind !== pond && value.kind === localKind) {
      const ids = fixtureIds(next);
      if (value.protect.some(id => !ids.includes(id))) return notify('请先解除池塘岸灯的保护，再离开池塘。');
      const lights = value.lights.filter(light => ids.includes(light.id));
      if (lights.length !== value.lights.length) {
        notify('已移除本路线专用的岸灯调整，可撤销恢复。');
        return state.replace(lights.length || value.protect.length ? { ...value, base:next, lights } : next);
      }
    }
    state.replace(withBase(value, next));
  }
  const forestLook = () => ({ kind:woodland, lighting:base().lighting ?? base(), brassHighlight:base().brassHighlight ?? 1,
    ...(base().style && {style:base().style}) });
  const currentForest = () => base().lighting ? base() : forestLook();
  $('emberPreset').onclick = () => replaceBase({ ...currentForest(), style:'ember', lighting:emberLook });
  $('ember').onclick = () => {
    const { style, ...rest } = currentForest();
    replaceBase(style ? rest : { ...rest, style:'ember' });
  };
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
  const routes = {
    [passage]:{ cues:passageCues, fps:passageFps, frames:passageFrames, initial:46, zoom:38 },
    [pond]:{ cues:pondCues, fps:pondFps, frames:pondFrames, initial:72, zoom:52 },
  };
  let stop, routeTime;
  function openRoute(next) {
    route = routes[next];
    if (!route) return;
    cue.replaceChildren(position);
    for (const { frame, name } of route.cues) cue.add(new Option(`${name} · ${frame}`,frame));
    $('routeFrame').max = route.frames-1;
    stop = route.initial;
    routeTime = stop/route.fps;
    resetCamera();
  }
  const offset = { yaw:0, elevation:0, pixelsPerMetre:0 };
  function resetCamera() { offset.yaw = offset.elevation = offset.pixelsPerMetre = 0; }
  function seek(value) {
    pause();
    stop = Number(value);
    routeTime = stop / route.fps;
    draw();
  }
  cue.onchange = () => { resetCamera(); seek(cue.value); };
  $('routeFrame').oninput = event => seek(event.target.value);
  state.fields.push(value => {
    const look = baseLook(value);
    const dense = look.kind === passage;
    pressed('classic', !look.lighting);
    pressed('woodland', look.kind === woodland);
    pressed('ember', look.style === 'ember');
    pressed('passage', dense);
    $('woodName').textContent = look.art ? '高清池塘' : look.kind === pond ? '森林池塘' : dense ? '林下追光' : '日晷林地';
    $('passageSettings').hidden = !routes[look.kind];
    $('passageEffects').hidden = $('passageHint').hidden = !dense;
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
  const locals = localControls(state, () => ({
    grove, pause, pose:mode === pond ? water.pose(stop, world.view) : route ? `F${stop}` : `${time.toFixed(2)} 秒`,
  }));
  const water = pondControls(state, forestLook, replaceBase);
  function draw() {
    if (route) {
      const pose = grove.stage(stop);
      world.view.yaw += offset.yaw;
      world.view.elevation = Math.max(.39, Math.min(1.15, world.view.elevation + offset.elevation));
      world.view.pixelsPerMetre = Math.min(route.zoom, Math.max(16, world.view.pixelsPerMetre + offset.pixelsPerMetre));
      if (mode === passage) grove.ranger.update(pose.time,pose.moving,pose.attack);
      grove.draw(stop/route.fps);
      if (mode === pond) {
        $('routeFrame').value = stop;
        $('frameNumber').value = `F${stop}`;
      }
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
    if (route) {
      routeTime += dt;
      const next = Math.min(route.frames-1, Math.floor(routeTime*route.fps));
      if (stop !== next) { stop = next; draw(); }
      if (stop === route.frames-1) return pause();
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
    if (route && stop === route.frames-1) routeTime = 0;
    $('play').textContent = '暂停';
    pressed('play', true);
    frame = requestAnimationFrame(animate);
  };
  $('home').onclick = () => { if (route) resetCamera(); else grove.home(); draw(); };
  host.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    host.setPointerCapture(event.pointerId);
    const view = route ? offset : world.view;
    drag = { id:event.pointerId, x:event.clientX, y:event.clientY, yaw:view.yaw, elevation:view.elevation, moved:false };
  };
  host.onpointermove = event => {
    if (drag?.id !== event.pointerId) return;
    if (!drag.moved && Math.hypot(event.clientX-drag.x,event.clientY-drag.y) < 3) return;
    drag.moved = true;
    const view = route ? offset : world.view;
    view.yaw = drag.yaw - (event.clientX-drag.x)*.007;
    const target = drag.elevation+(event.clientY-drag.y)*.004;
    view.elevation = route ? Math.max(-.5, Math.min(.75,target)) : Math.max(.39, Math.min(1.15,target));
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
    const zoom = Math.min(route?.zoom ?? 38, Math.max(16, view.pixelsPerMetre-2*Math.sign(event.deltaY)));
    if (route) offset.pixelsPerMetre += zoom-view.pixelsPerMetre;
    else view.pixelsPerMetre = zoom;
    draw();
  }, { passive:false });
  const observer = new ResizeObserver(() => {
    if (host.hidden) return;
    updateSize();
    draw();
    refresh();
  });
  function createPond(look) {
    const { brassHighlight, style } = look;
    if (!look.art) return createPondWorld(host, brassHighlight, undefined, 1, { style });
    brush = { value:0 };
    const scene = createPondWorld(host, brassHighlight, brokenDial, 1, { style, ripples:true, brush });
    try {
      // Prepare the live pond shader even if this recipe starts with the original water material.
      scene.grove.pond.apply({ ...look.pond, enabled:true });
      preparePond(scene, brush);
      return scene;
    } catch (error) {
      scene.world.dispose();
      throw error;
    }
  }
  const unchanged = [];
  let appliedBase, appliedLights;
  state.draw = displayed => {
    const atPond = base().kind === pond;
    let compareBrush = false;
    if (atPond && state.comparing) {
      const comparison = water.compare(state.value);
      displayed = comparison.look;
      compareBrush = !!comparison.flipBrush;
    }
    const comparingLights = !atPond && state.comparing && state.value.lights?.length;
    const look = comparingLights ? base() : baseLook(displayed);
    const dense = base().kind === passage;
    const next = dense ? passage : look.kind;
    // Comparing in the glade must not replace the layout, pose, or camera.
    if (mode !== next || !!appliedBase?.art !== !!look.art) {
      pause();
      const view = route || routes[next] ? null : world?.view;
      observer.disconnect();
      world?.dispose();
      if (mode !== next) openRoute(next);
      brush = undefined;
      ({ world, grove } = atPond ? createPond(look) :
        dense ? createPassageWorld(host, base().brassHighlight, true, look.style) :
        createGroveWorld(host, look.kind === woodland ? 'woodland' : 'classic', look.brassHighlight, true, look.style));
      mode = next;
      scale = appliedBase = appliedLights = undefined;
      if (view) Object.assign(world.view, view);
      observer.observe(world.canvas);
    }
    syncDensity();
    if (brush) brush.value = (look.art === 'hd') !== compareBrush ? 511 : 0;
    if (appliedBase !== look) {
      if (world.woodland?.style !== look.style) world.woodland.setStyle(look.style);
      if (dense) grove.setEffects(state.comparing && !comparingLights ? { crownCutout:false, wideRing:false } : look);
      if (world.woodland) world.woodland.setBrassHighlight(look.brassHighlight ?? 1);
      applyPixelWorldLook(world.lighting, look.lighting ?? look);
      if (atPond) water.apply(world, grove, look.pond);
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

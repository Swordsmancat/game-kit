import { applyPixelWeather, createPixelWeather } from '@game-kit/plugin-pixel-world';
import { $, pressed, slider } from './controls.js';
import { baseLook, withBase } from './worldLights.js';

export const pond = 'pixel-world/pond-v1';
const names = { sun:'晴日', rain:'雨中', after:'雨后', night:'雨夜' };
const skies = Object.fromEntries(Object.keys(names).map(key => [key, {
  standard:createPixelWeather(key, 'classic'), hd:createPixelWeather(key),
}]));

// Keep custom grades and lamp adjustments. Only follow the HD sky palette where it is still unedited.
function weatherLook(look, weather, defaults) {
  const hd = !!look.art;
  const next = hd ? skies[weather].hd : skies[weather].standard;
  const { daylight, rays, height, turn } = next.lighting;
  const lighting = { ...look.lighting, daylight, rays, height, turn };
  const settings = { ...(look.pond ?? next.pond), weather };
  if (hd) {
    const old = look.pond && skies[look.pond.weather].hd;
    const previous = old?.lighting ?? defaults;
    for (const key of Object.keys(lighting)) {
      if (look.lighting[key] === previous[key]) lighting[key] = next.lighting[key];
    }
    if (old && settings.wetness === old.pond.wetness) settings.wetness = next.pond.wetness;
  }
  return { ...look, lighting, pond:settings };
}

export function pondControls(state, forestLook, replaceBase) {
  const base = () => baseLook(state.value);
  const buttons = document.querySelectorAll('[data-pond-sky]');
  const update = (value, key, n) => {
    const look = baseLook(value);
    return withBase(value, { ...look, pond:{ ...look.pond, [key]:n } });
  };
  function open(hd) {
    if (base().kind === pond) {
      const { art, ...look } = base();
      if (hd !== !!art) replaceBase(hd ? { ...look, art:'eighth' } : look);
      return;
    }
    const look = { ...forestLook(), kind:pond, ...(hd && { art:'eighth' }) };
    replaceBase(weatherLook(look, 'night', state.defaults));
  }
  $('pond').onclick = () => open(false);
  $('pondHD').onclick = () => open(true);
  $('pondEighth').onclick = () => replaceBase({ ...base(), art:'eighth' });
  $('pondTwelfth').onclick = () => replaceBase({ ...base(), art:'hd' });
  $('pondEnabled').onclick = () => state.replace(update(state.value, 'enabled', !base().pond.enabled));
  for (const button of buttons) button.onclick = () => replaceBase(weatherLook(base(), button.dataset.pondSky));
  const levels = {};
  for (const [key, label] of [['reflection','水中倒影'],['wetness','石面湿光'],['rain','雨丝雨圈']]) {
    levels[key] = slider(state, 'pondLevels', label, key, [0,2], .01, '%', {
      read:(look, key) => baseLook(look).pond?.[key], write:update,
    });
  }
  // Only the current import can refer back to its source. Neither belongs in a game recipe.
  let original, candidate;
  function remember(value) {
    if (base().kind !== pond || baseLook(value).kind !== pond) return;
    original = state.value;
    candidate = value;
  }
  function selectedEdit(value) {
    const id = $('worldLocal').value;
    return value.lights?.some(light => light.id === id) && !value.protect.includes(id) ? id : undefined;
  }
  function compare(value) {
    if (value === candidate) return { look:original };
    const id = selectedEdit(value);
    if (id) return { look:{ ...value, lights:value.lights.filter(light => light.id !== id) } };
    if (baseLook(value).art) return { look:value, flipBrush:true };
    return { look:update(value, 'enabled', !baseLook(value).pond.enabled) };
  }
  state.fields.push(value => {
    const { pond:settings, art } = baseLook(value);
    pressed('pond', !!settings && !art);
    pressed('pondHD', !!art);
    $('pondArt').hidden = !art;
    pressed('pondEighth', art === 'eighth');
    pressed('pondTwelfth', art === 'hd');
    $('pondSettings').hidden = $('scrub').hidden = !settings;
    if (!settings) return;
    const { weather, enabled } = settings;
    pressed('pondEnabled', enabled);
    $('pondEnabled').textContent = enabled ? '池塘效果已开' : '基础画法';
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.pondSky === weather));
    levels.reflection.disabled = !enabled;
    levels.wetness.disabled = !enabled || weather === 'sun';
    levels.rain.disabled = !enabled || weather === 'sun' || weather === 'after';
    $('pondHint').textContent = value === candidate ? '对照原版可看导入前的池塘配方。镜头与动作帧保持一致。' :
      selectedEdit(value) ? '对照原版只还原所选灯，保留其他灯和天气。' :
      art === 'eighth' ? '对照原版可同帧查看第十二批九项全开的效果。' :
      art === 'hd' ? '九项画法全开。对照原版可同帧查看第八批。' :
      `对照原版可看${enabled ? '基础画法' : '池塘效果'}。切天气会同步调整日照与风，保留单灯设置。`;
  });
  return {
    remember, compare,
    apply(world, grove, { lighting, pond, art }) {
      const { wind } = art ? skies[pond.weather].hd : skies[pond.weather].standard;
      applyPixelWeather(world, { lighting, pond, wind }, grove.pond);
    },
    pose(frame, view) {
      const { weather } = base().pond;
      return `${names[weather]} (${weather}) · F${frame} / 24 fps · 水平角 ${view.yaw.toFixed(4)}、仰角 ${view.elevation.toFixed(4)} 弧度、${view.pixelsPerMetre.toFixed(2)} px/m`;
    },
  };
}

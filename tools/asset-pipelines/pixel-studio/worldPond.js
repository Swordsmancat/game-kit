import { $, pressed, slider } from './controls.js';
import { baseLook, withBase } from './worldLights.js';

export const pond = 'pixel-world/pond-v1';
const skies = {
  sun:   { name:'晴日', daylight:.97, rays:.32, wind:.82 },
  rain:  { name:'雨中', daylight:.36, rays:.055, wind:1.53 },
  after: { name:'雨后', daylight:.73, rays:.30, wind:.52 },
  night: { name:'雨夜', daylight:0, rays:.16, wind:1.13 },
};

// Match the pond's sun arc without replacing the user's grade or any lamp settings.
function weatherLook(look, weather) {
  const { daylight, rays } = skies[weather];
  const height = Math.round(100 * (.81 + .42 * daylight) / (.37 + .8 * daylight)) / 100;
  const lighting = { ...look.lighting, daylight, rays, height, turn:0 };
  return { ...look, lighting, pond:{ ...look.pond, weather } };
}

export function pondControls(state, forestLook, replaceBase) {
  const base = () => baseLook(state.value);
  const buttons = document.querySelectorAll('[data-pond-sky]');
  const update = (value, key, n) => {
    const look = baseLook(value);
    return withBase(value, { ...look, pond:{ ...look.pond, [key]:n } });
  };
  $('pond').onclick = () => {
    if (base().kind === pond) return;
    const settings = { enabled:true, reflection:1, wetness:1, rain:1 };
    replaceBase(weatherLook({ ...forestLook(), kind:pond, pond:settings }, 'night'));
  };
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
    if (value === candidate) return original;
    const id = selectedEdit(value);
    if (id) {
      return { ...value, lights:value.lights.filter(light => light.id !== id) };
    }
    return update(value, 'enabled', !baseLook(value).pond.enabled);
  }
  state.fields.push(value => {
    const settings = baseLook(value).pond;
    pressed('pond', !!settings);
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
      `对照原版可看${enabled ? '基础画法' : '池塘效果'}。切天气会同步调整日照与风，保留单灯设置。`;
  });
  return {
    remember, compare,
    apply(world, grove, settings) {
      world.lighting.wind = skies[settings.weather].wind;
      grove.pond.apply(settings);
    },
    pose(frame, view) {
      const { weather } = base().pond;
      return `${skies[weather].name} (${weather}) · F${frame} / 24 fps · 水平角 ${view.yaw.toFixed(4)}、仰角 ${view.elevation.toFixed(4)} 弧度、${view.pixelsPerMetre.toFixed(2)} px/m`;
    },
  };
}

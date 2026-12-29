import { $, notify, slider } from './controls.js';

// Bind by the declared receiver, not by a particular model or a user-chosen selection ID.
function receiver({ rule }) {
  return rule.domain === 'pixel-b/night-v1' ? rule.where.test[2] : undefined;
}

function glass(target) { return receiver(target) === 'glass'; }

export function nightLights(state, { presets, source, limits, ramps }, showNight) {
  const lights = presets.filter(receiver);
  if (!lights.length) return presets;
  $('nightLights').hidden = false;
  const all = $('allLights');
  const buttons = lights.map(preset => {
    const button = document.createElement('button');
    button.textContent = preset.label;
    button.onclick = () => toggle([preset]);
    $('receivers').append(button);
    return button;
  });
  all.onclick = () => toggle(lights);
  const enabled = (look, preset) => look.selections?.some(item => receiver(item) === receiver(preset)) ?? false;
  state.fields.push(look => {
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(enabled(look, lights[i]))));
    all.textContent = lights.every(item => enabled(look, item)) ? '还原夜灯' : '全部点亮';
    $('glassLight').hidden = !look.selections?.some(glass);
  });
  const brightness = slider(state, 'glassLight', '玻璃亮度', 'brightness', limits.brightness, .01, '%', {
    read(look) {
      const style = look.selections?.find(glass)?.style;
      return style?.night?.brightness ?? style?.brightness ?? 1;
    },
    write(look, key, value) {
      const selections = look.selections.map(item => !glass(item) ? item : {
        ...item, style:{ ...item.style, night:{ ...item.style.night, [key]:value } },
      });
      return { ...look, selections };
    },
  });
  const mapped = $('nightRamps');
  const hint = $('glassHint'), normalHint = hint.textContent;
  state.fields.push(look => {
    const locked = look.selections?.some(({style}) => style.ramp || style.night?.ramp);
    brightness.disabled = locked || $('night').getAttribute('aria-pressed') !== 'true';
    hint.textContent = locked ? '夜晚使用原色板。请在「分区色阶」调整各区，清除夜间映射后可自由调亮度。' : normalHint;
    const active = look.selections?.filter(item => receiver(item) && ramps[item.id]) ?? [];
    mapped.hidden = active.length < 2;
    mapped.textContent = `套用 ${active.length} 区色阶预设`;
    mapped.title = active.map(item => ramps[item.id].title).join('、');
  });
  mapped.onclick = () => {
    const selections = state.value.selections.map(item => receiver(item) && ramps[item.id]
      ? { ...item, style:{ night:{ ramp:ramps[item.id].ramp } } } : item);
    return apply({ ...state.value, selections });
  };

  async function toggle(group) {
    const start = state.value;
    const missing = group.filter(item => !enabled(start, item));
    // Keep existing styles (including custom glass edits) when adding the other receivers.
    const previous = start.selections ?? [];
    const selections = missing.length
      ? [...previous, ...missing.map(item => ({ ...item, style:{} }))]
      : previous.filter(item => !group.some(preset => receiver(preset) === receiver(item)));
    const next = { ...start, kind:'pixel-b/v2', source, selections };
    if (!selections.length) {
      next.kind = 'pixel-b/v1';
      delete next.source;
      delete next.selections;
    }
    await apply(next);
  }

  async function apply(next) {
    const start = state.value;
    all.disabled = mapped.disabled = true;
    for (const button of buttons) button.disabled = true;
    try {
      if (next.selections) await state.verify(next);
      else await state.checkSource();
      if (state.value !== start || state.comparing || $('paper').hidden) return;
      showNight();
      state.replace(next);
    } catch (error) { notify(`未更改夜灯：${error.message}`); }
    finally {
      all.disabled = mapped.disabled = false;
      for (const button of buttons) button.disabled = false;
    }
  }
  return presets.filter(item => !receiver(item));
}

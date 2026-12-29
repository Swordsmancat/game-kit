import { $, notify } from './controls.js';
import { isCircuit, isSwitch, replaceTargets } from './circuits.js';

function settings(style, period) {
  const { day, night, ...shared } = style ?? {};
  return { ...shared, ...(period === 'day' ? day : night) };
}

// Expand shared adjustments only when editing a single period. Night receivers
// never own daytime samples, so do not create a forbidden daytime override.
function revised(item, period, ramp) {
  const style = {};
  if (item.rule.domain !== 'pixel-b/night-v1' && !isCircuit(item)) {
    const other = period === 'night' ? 'day' : 'night';
    const keep = settings(item.style, other);
    if (Object.keys(keep).length) style[other] = keep;
  }
  if (ramp && Object.keys(ramp).length) style[period] = { ramp };
  return { ...item, style };
}

export function rampPanel(state, { source, ramps }) {
  const panel = $('ramps'), from = $('rampSource'), reset = $('rampReset'), preset = $('rampPreset');
  let current, pending = false;
  const destinations = state.defaults.palette.map((_, slot) => {
    const button = document.createElement('button');
    button.onclick = () => {
      const ramp = { ...current.params.ramp };
      if (slot === Number(from.value)) delete ramp[from.value];
      else ramp[from.value] = slot;
      void apply(ramp);
    };
    $('rampSwatches').append(button);
    return button;
  });
  preset.onclick = () => apply(current.example.ramp);
  reset.onclick = () => apply(null);
  from.onchange = paint;

  async function apply(ramp) {
    if (state.busy || state.comparing || pending || !current) return;
    const start = state.value;
    const { target, period } = current;
    const next = revised(target, period, ramp);
    const look = replaceTargets(start, source, [next]);
    pending = true;
    try {
      await state.verify(look);
      if (state.value === start && !state.comparing && !$('paper').hidden &&
          current?.target === target && current.period === period) state.replace(look);
    } catch (error) { notify(`未调整色阶：${error.message}`); }
    finally { pending = false; }
  }

  function paint() {
    const { palette } = state.value;
    const original = Number(from.value);
    const dest = current.params.ramp?.[original] ?? original;
    $('rampOriginal').style.backgroundColor = palette[original];
    $('rampResult').style.backgroundColor = palette[dest];
    $('rampTo').textContent = `${dest} · ${palette[dest]}`;
    destinations.forEach((button, slot) => {
      button.style.backgroundColor = palette[slot];
      button.title = `映射到 ${slot} · ${palette[slot]}`;
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-pressed', String(slot === dest));
    });
  }

  return (target, mask) => {
    panel.hidden = state.comparing || !mask?.count || isSwitch(target);
    if (panel.hidden) { current = undefined; return; }
    const period = $('night').getAttribute('aria-pressed') === 'true' ? 'night' : 'day';
    const params = settings(target.style, period);
    const example = Object.hasOwn(ramps, target.id) ? ramps[target.id] : undefined;
    const keep = current?.target.id === target.id && current.period === period ? Number(from.value) : null;
    current = { target, period, params, example };
    const count = mask.slots.filter(i => params.ramp?.[i] !== undefined && params.ramp[i] !== i).length;
    const status = params.ramp ? `本图映射 ${count} / ${mask.slots.length} 格` : Object.keys(params).length ? '自由调色' : '沿用原色';
    $('rampStatus').textContent = `${period === 'night' ? '夜晚' : '白天'} · ${status}`;
    preset.hidden = !example;
    if (example) preset.textContent = `套用${example.title}`;
    reset.hidden = !Object.keys(params).length;
    from.replaceChildren(...mask.slots.map(i => new Option(`${i} → ${params.ramp?.[i] ?? i}`, i)));
    if (mask.slots.includes(keep)) from.value = String(keep);
    else if (params.ramp) {
      const changed = mask.slots.find(i => params.ramp[i] !== undefined && params.ramp[i] !== i);
      if (changed !== undefined) from.value = String(changed);
    }
    paint();
  };
}

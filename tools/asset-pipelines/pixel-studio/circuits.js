import { $, notify } from './controls.js';

export const isCircuit = item => item?.rule?.domain === 'pixel-b/circuits-v1';
export const isSwitch = item => isCircuit(item) && item.rule.where.test[0] === 'power';
export const powered = (look, id) => look.selections?.find(item => item.id === id)?.style.night?.power ?? true;

// Reuse the Python preset, including its version and target, rather than synthesizing rules from labels.
export function replaceTargets(look, source, changes) {
  const selections = new Map(look.selections?.map(item => [item.id, item]));
  for (const item of changes) selections.set(item.id, item);
  return { ...look, kind:'pixel-b/v2', source, selections:[...selections.values()] };
}

export function circuits(state, { presets, source, street }, showNight) {
  const switches = presets.filter(isSwitch);
  if (!switches.length) return;
  $('shopPower').hidden = false;
  $('streetView').hidden = !street;
  const group = $('circuitGroup'), all = $('storeHours');
  const buttons = switches.map(item => {
    const button = document.createElement('button');
    button.textContent = item.label;
    button.dataset.circuit = item.id;
    button.onclick = () => set([item], !powered(state.value, item.id));
    group.append(button);
    return button;
  });
  const operating = look => switches.some(item => powered(look, item.id));
  all.onclick = () => set(switches, !operating(state.value));
  state.fields.push(look => {
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(powered(look, switches[i].id))));
    all.textContent = operating(look) ? '整店打烊' : '全部营业';
  });
  async function set(items, power) {
    const start = state.value;
    const next = replaceTargets(start, source, items.map(item => ({ ...item, style:{ night:{ power } } })));
    for (const button of buttons) button.disabled = true;
    all.disabled = true;
    try {
      await state.verify(next);
      if (state.value !== start || state.comparing || $('paper').hidden) return;
      showNight();
      state.replace(next);
    } catch (error) { notify(`未切换供电：${error.message}`); }
    finally {
      for (const button of buttons) button.disabled = false;
      all.disabled = false;
    }
  }
}

// Only the background and the door's two pavement states are cached. Never store a composited sprite.
export function clockStreet(canvas, request, source) {
  const view = $('streetCanvas'), ctx = view.getContext('2d');
  const layers = new Map();
  let current;
  async function load({ density, look }) {
    const data = await request(JSON.stringify({ street:density, lighting:look.lighting }));
    if (data.source !== source) throw new Error('STALE · 街景模型已改变。');
    const images = {};
    await Promise.all(['day','open','shut'].map(async period => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + data[period];
      await img.decode();
      images[period] = img;
    }));
    layers.set(density, { ...images, anchor:data.anchor });
  }
  function draw({ density, look, night }) {
    current = layers.get(density);
    const background = !night ? current.day : powered(look, 'power-entry') ? current.open : current.shut;
    if (view.width !== background.width) {
      view.width = background.width;
      view.height = background.height;
    }
    ctx.drawImage(background, 0, 0);
    ctx.drawImage(canvas, ...current.anchor);
  }
  function pick(event) {
    const box = view.getBoundingClientRect();
    const x = Math.floor((event.clientX-box.left)*view.width/box.width)-current.anchor[0];
    const y = Math.floor((event.clientY-box.top)*view.height/box.height)-current.anchor[1];
    return x<0 || y<0 || x>=canvas.width || y>=canvas.height ? -1 : y*canvas.width+x;
  }
  return { load, draw, pick, ready:density => layers.has(density) };
}

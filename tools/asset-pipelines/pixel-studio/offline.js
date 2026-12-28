import { $, colorField, editor, isHex, notify, pressed, slider } from './controls.js';
import { reviewPanel } from './review.js';

const baseLight = { sun:1, shadow:1, lamps:1, windows:1 };
const rows = ['石墙暗部', '石墙亮部', '夜色与地基', '金属与紫窗', '青瓦与绿植', '彩窗', '木材与靛蓝', '铜饰与暖光'];
function validateLook(look, meta) {
  if (look?.kind !== 'pixel-b/v1' || !Array.isArray(look.palette) || look.palette.length !== 64 || !look.palette.every(isHex)
    || !look.lighting || Object.keys(look.lighting).length !== 4 || !Object.keys(baseLight).every(key => {
      const n = look.lighting[key];
      return Number.isFinite(n) && n >= 0 && n <= 2;
    })) throw new Error('需要方案 B 的 64 色配方，受光范围 0–200%。');
  const record = value => value && typeof value === 'object' && !Array.isArray(value);
  if (Object.keys(look).some(key => !['kind','palette','lighting','parts'].includes(key)) || ('parts' in look && !record(look.parts))) {
    throw new Error('无法识别的配方字段。');
  }
  for (const [id, style] of Object.entries(look.parts ?? {})) {
    if (!meta.parts.some(p => p.id === id) || !record(style)) throw new Error(`部件无效：${id}`);
    const {day = {}, night = {}, ...shared} = style;
    for (const period of [day, night]) {
      if (!record(period)) throw new Error(`时段无效：${id}`);
      const values = { ...shared, ...period };
      if ('amount' in values && !values.tint) throw new Error(`缺少 ${id} 的颜色。`);
      for (const [key, value] of Object.entries(values)) {
        if (key === 'tint' && isHex(value)) continue;
        const range = meta.limits[key];
        if (!Array.isArray(range) || !Number.isFinite(value) || value < range[0] || value > range[1]) throw new Error(`部件参数无效：${id}.${key}`);
      }
    }
  }
}

async function request(body) {
  const response = await fetch('/preview', { method:'POST', headers:{'Content-Type':'application/json'}, body });
  if (!response.ok) throw new Error('B 绘制失败，请检查终端中的 Python 依赖、模型与材质配方。');
  const frame = await response.json();
  if (frame.error) throw new Error(frame.error);
  return frame;
}

function decode(input) {
  const data = atob(input);
  const output = new Uint8Array(data.length);
  for (let i=0; i<data.length; i++) output[i] = data.charCodeAt(i);
  return output;
}

const channel = (hex, i) => parseInt(hex.slice(1+2*i, 3+2*i), 16);
function shifted(hex, from, to) {
  return '#' + [0,1,2].map(i => Math.max(0, Math.min(255, channel(hex,i) + channel(to,i) - channel(from,i)))
    .toString(16).padStart(2,'0')).join('');
}

export async function offline(refresh) {
  const canvas = $('sprite'), ctx = canvas.getContext('2d');
  let selected = 36, night = false, density = 24;
  const key = lighting => JSON.stringify({ density, night, lighting });
  const initial = key(baseLight);
  const maps = new Map();
  async function requestFrame(key) {
    const args = JSON.parse(key);
    const frame = await request(JSON.stringify({...args, includeMap: !maps.has(args.density)}));
    if (frame.owners) maps.set(args.density, decode(frame.owners));
    frame.owners = maps.get(args.density);
    frame.indices = decode(frame.indices);
    return frame;
  }
  const first = await requestFrame(initial);
  const {defaults} = first;
  const validate = look => validateLook(look, first);
  const state = editor(defaults, `pixel-b/v1:${STUDIO_MODEL.key}`, validate, refresh);
  const swatches = defaults.palette.map((_, i) => {
    const button = document.createElement('button');
    button.onclick = () => select(i);
    $('swatches').append(button);
    return button;
  });
  function select(i) {
    selected = i;
    for (const sync of state.fields) sync(state.value);
  }
  state.fields.push(({palette}) => {
    $('slot').textContent = `${rows[selected >> 3]} · ${selected}`;
    swatches.forEach((button, i) => {
      button.style.backgroundColor = palette[i];
      button.title = `${rows[i >> 3]} · ${i} · ${palette[i]}`;
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-pressed', String(i === selected));
    });
  });
  colorField(state, 'picked', 'swatch', '选中色格', look => look.palette[selected], color => {
    const palette = [...state.saved.palette];
    if ($('linked').checked) {
      const start = selected & ~7, from = palette[selected];
      for (let i=start; i<start+8; i++) palette[i] = shifted(palette[i], from, color);
    } else palette[selected] = color;
    state.edit({ ...state.value, palette });
  });
  $('restoreColor').onclick = () => {
    const palette = [...state.value.palette];
    palette[selected] = defaults.palette[selected];
    state.replace({ ...state.value, palette });
  };
  const light = (label, name) => slider(state, 'offlineLight', label, name, [0,2], .01, '%', 'lighting');
  light('直射光', 'sun');
  light('接触暗部', 'shadow');
  const lamps = light('门灯照明', 'lamps'), windows = light('窗光扩散', 'windows');
  lamps.disabled = windows.disabled = true;

  // Light changes need a new index map. Local color edits only need a small lookup table.
  const frames = new Map([[initial, first]]), tables = new Map();
  let pixels, frame, wanted, inFlight = false, timer;
  const panel = reviewPanel(state, first, validate, () => { if (frame && !state.busy) paint(); });
  function paint(focus = panel.isolated) {
    const bank = wanted.bank ? tables.get(wanted.bank)[night ? 'night' : 'day'] : null;
    const palette = bank ? null : state.displayed.palette.map(hex => parseInt(hex.slice(1), 16));
    const data = pixels.data;
    for (let i=0, j=0; i<frame.indices.length; i++, j+=4) {
      const slot = frame.indices[i], part = frame.owners[i];
      if (slot === 255) { data[j+3] = 0; continue; }
      if (bank) {
        const k = (part*64 + slot)*3;
        data[j] = bank[k]; data[j+1] = bank[k+1]; data[j+2] = bank[k+2];
      } else {
        const rgb = palette[slot];
        data[j] = rgb >> 16; data[j+1] = (rgb >> 8) & 255; data[j+2] = rgb & 255;
      }
      data[j+3] = focus < 0 || part === focus ? 255 : 40;
    }
    ctx.putImageData(pixels, 0, 0);
  }
  function display() {
    const next = frames.get(wanted.frame);
    frame = next;
    if (next.width !== canvas.width || next.height !== canvas.height) {
      canvas.width = next.width; canvas.height = next.height;
      pixels = ctx.createImageData(canvas.width, canvas.height);
      panel.setMap(next.owners);
    }
    paint();
    canvas.hidden = false;
    state.status('', `${frame.width} × ${frame.height} · RGBA`);
  }
  function cache(map, id, data) {
    if (map.size === 4) map.delete(map.keys().next().value);
    map.set(id, data);
  }
  const ready = () => frames.has(wanted.frame) && (!wanted.bank || tables.has(wanted.bank));
  async function render() {
    if (inFlight || ready()) return;
    inFlight = true;
    const job = wanted;
    try {
      if (!frames.has(job.frame)) cache(frames, job.frame, await requestFrame(job.frame));
      if (job === wanted && job.bank && !tables.has(job.bank)) {
        const result = await request(JSON.stringify({ look:job.look }));
        cache(tables, job.bank, { day:decode(result.day), night:decode(result.night) });
      }
      if (ready()) display();
    } catch (error) {
      if (job === wanted) state.status(error.message);
    } finally {
      inFlight = false;
      if (job !== wanted && !ready()) void render();
    }
  }
  state.draw = look => {
    wanted = { frame:key(look.lighting), look, bank:Object.keys(look.parts ?? {}).length ? JSON.stringify([look.palette,look.parts]) : null };
    clearTimeout(timer);
    if (ready()) display();
    else {
      state.status(frames.has(wanted.frame) ? '正在调整部件…' : '正在重算受光…');
      timer = setTimeout(render, 70);
    }
  };
  function period(isNight) {
    night = isNight;
    lamps.disabled = windows.disabled = !night;
    $('nightHint').hidden = night;
    pressed('day', !night); pressed('night', night);
    state.update();
  }
  $('day').onclick = () => period(false);
  $('night').onclick = () => period(true);
  $('density').onchange = () => { density = Number($('density').value); state.update(); };
  $('matte').onchange = () => { $('paper').className = $('matte').value; };
  canvas.onclick = event => {
    if (state.busy || state.comparing) return;
    const box = canvas.getBoundingClientRect();
    const x = Math.floor((event.clientX-box.left)*frame.width/box.width);
    const y = Math.floor((event.clientY-box.top)*frame.height/box.height);
    const index = y*frame.width+x;
    panel.select(frame.owners[index]);
    const slot = frame.indices[index];
    if (slot < 64) select(slot);
  };
  const resize = () => {
    const box = $('paper');
    canvas.style.width = `${Math.min(box.clientWidth, box.clientHeight * canvas.width/canvas.height)}px`;
  };
  new ResizeObserver(resize).observe($('paper'));
  state.capture = () => {
    if (panel.isolated >= 0) { paint(-1); queueMicrotask(() => paint()); }
    return { canvas, name:`${STUDIO_MODEL.name}-${night?'night':'day'}-${density}` };
  };
  state.activate = () => { state.update(); resize(); };
  state.restore();
  if (STUDIO_MODEL.review) {
    try { state.review(await (await fetch('/review')).json()); }
    catch (error) { notify(`未载入改稿：${error.message}`); }
  }
  return state;
}

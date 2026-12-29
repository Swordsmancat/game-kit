import { $, notify, pressed } from './controls.js';

const weather = { sun:'晴日', rain:'雨中', after:'雨后', night:'雨夜' };
const point = value => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite);
const color = n => Number.isInteger(n) && n >= 0 && n < 64;
const validId = id => typeof id === 'string' && id.length && !id.includes('/');
const key = (obj, target) => `${obj.id}/${target.id}`;
const powerText = value => value ? '通电' : '断电';
const reasons = {
  clear:'可达水面', unpowered:'断电', bank:'岸墙挡住射线', geometry:'场景几何挡住射线',
  noReceiver:'投影处没有可见水面', unknown:'证据不足，覆盖未知',
};
const caveat = '湿石候选与水面样本仅供选灯，最终差异还受邻灯和波纹影响。';

function validate(meta, scene, bound) {
  const { width, height } = scene;
  function bounds(rect) {
    if (rect === null) return true;
    if (!Array.isArray(rect) || rect.length !== 4 || !rect.every(Number.isInteger)) return false;
    const [l,t,r,b] = rect;
    return l >= 0 && t >= 0 && l < r && t < b && r <= width && b <= height;
  }
  if (meta.kind !== 'pixel-b/environment-editor-v1' || !meta.revision || typeof meta.revision !== 'string' ||
      meta.id !== scene.id || meta.width !== width || meta.height !== height || meta.ppm !== scene.ppm ||
      !Array.isArray(meta.objects) || meta.objects.length > 255) throw new Error('源稿版本或画幅与场景不符。');
  const ids = new Set(), slots = [], targets = new Map();
  for (const [i, obj] of meta.objects.entries()) {
    if (!validId(obj.id) || ids.has(obj.id) || typeof obj.asset !== 'string' ||
        !point(obj.at) || !bounds(obj.bounds) || (obj.look !== undefined &&
          (typeof obj.look !== 'string' || !/^[a-f\d]+$/i.test(obj.look))) ||
        (obj.targets !== undefined && !Array.isArray(obj.targets))) throw new Error('源稿物件信息有误。');
    ids.add(obj.id);
    for (const target of obj.targets ?? []) {
      const { id, label, slot, pixels, skies, kind } = target;
      if (meta.targets !== true || !validId(id) || !label || typeof label !== 'string' || targets.has(key(obj,target)) ||
          !Number.isInteger(slot) || slot < 1 || slot > 255 || slots[slot] || !target.bounds || !bounds(target.bounds) ||
          !Number.isInteger(pixels) || pixels <= 0 || !Array.isArray(skies) || !skies.length ||
          !skies.every(sky => Object.hasOwn(weather, sky) && (kind === 'power' ? typeof target.power?.[sky] === 'boolean' :
            kind === 'ramp' && Array.isArray(target.slots?.[sky]) && target.slots[sky].length && target.slots[sky].every(color)))) {
        throw new Error(`${obj.id} 的部件、供电或可用天气有误。`);
      }
      slots[slot] = { target, owner:i+1, count:0 };
      targets.set(key(obj,target), target);
    }
  }
  if (meta.protect && (!Array.isArray(meta.protect) || !meta.protect.every(id => ids.has(id) || targets.has(id)))) {
    throw new Error('保护列表有误。');
  }
  function validChange(c) {
    if (!ids.has(c.id)) return false;
    if (c.target === undefined) return point(c.before) && point(c.after);
    const target = targets.get(`${c.id}/${c.target}`);
    if (!target?.skies.includes(c.sky)) return false;
    if (target.kind === 'power') return typeof c.power === 'boolean' && c.ramp === undefined;
    return c.power === undefined && c.ramp && typeof c.ramp === 'object' && !Array.isArray(c.ramp) &&
      Object.entries(c.ramp).every(([from,to]) => String(Number(from)) === from && color(Number(from)) && color(to));
  }
  if (meta.changes !== undefined && (!Array.isArray(meta.changes) || !meta.changes.every(validChange))) {
    throw new Error('源稿改动记录有误。');
  }
  const diff = meta.difference;
  const area = n => Number.isInteger(n) && n >= 0 && n <= width * height;
  if (diff && (!bounds(diff.bounds) || !area(diff.pixels) || ((diff.direct !== undefined || diff.related !== undefined) &&
      (!area(diff.direct) || !area(diff.related))))) throw new Error('差异范围有误。');
  // Missing or unbound evidence must not prevent reviewing an earlier export.
  const hints = meta.lightHints;
  const lights = bound && hints?.revision === meta.revision && hints.off === scene.look.off ? hints.lights : null;
  function sample(obj, circuit, sky, off) {
    const light = lights?.[circuit ? key(obj,circuit) : obj.id];
    if (!light) return;
    let record = light[sky];
    if (!circuit) {
      const index = light.lampIndex;
      if (!Number.isInteger(index) || index < 0 || index >= scene.lamps.length) return;
      const bit = 1 << index;
      if (sky !== 'sun' && (off & bit)) return { reason:'unpowered' };
      if (sky !== 'sun' && (hints.off & bit)) record = light.whenPowered;
    }
    if (sky === 'sun' || (circuit && !circuit.power[sky])) return { reason:'unpowered' };
    if (!record || !Object.hasOwn(reasons,record.reason) || record.reason === 'unpowered') return;
    const { visiblePixels, waterSamples, blockedByBank, blockedByGeometry, wetPixels, wetBounds } = record;
    if (![visiblePixels,waterSamples,blockedByBank,blockedByGeometry,wetPixels].every(area) || !visiblePixels ||
        visiblePixels > (circuit ?? obj).pixels || waterSamples + blockedByBank + blockedByGeometry > visiblePixels ||
        !bounds(wetBounds) || !!wetPixels !== !!wetBounds || !!waterSamples !== (record.reason === 'clear')) return;
    return record;
  }
  return { ids, targets, slots, sample };
}

function validateTargets(rgba, slots, owners, width) {
  for (let i = 0; i < owners.length; i++) {
    for (let channel = 0; channel < 3; channel++) {
      const slot = rgba[4*i+channel];
      if (!slot) continue;
      const item = slots[slot];
      if (item?.owner !== owners[i] || (item.target.kind === 'power') !== (channel === 1)) {
        throw new Error('部件或供电选区与物件不符。');
      }
      const [l,t,r,b] = item.target.bounds;
      const x = i % width, y = Math.floor(i / width);
      if (x < l || x >= r || y < t || y >= b) throw new Error('部件选区超出标注范围。');
      item.count++;
    }
  }
  if (slots.some(item => item.count !== item.target.pixels)) throw new Error('部件可见面积与源稿不符。');
}

function describeChange(c) {
  if (!c.target) return `${c.id} [${c.before.join(', ')}] → [${c.after.join(', ')}]`;
  const effect = c.ramp ? Object.entries(c.ramp).map(([a,b]) => `${a} → ${b}`).join('、') : powerText(c.power);
  return `${weather[c.sky]} · ${c.id}/${c.target} · ${effect}`;
}

function lightText(obj, target, sky, off, sample) {
  let circuit;
  if (target?.kind === 'power') circuit = target;
  else if (target?.id.startsWith('glass-')) circuit = obj.targets.find(t => t.kind === 'power' && t.id === `power-${target.id.slice(6)}`);
  if (!circuit && obj?.kind !== 'lamp') return '';
  const title = `${weather[sky]} · ${circuit ? key(obj,circuit) : obj.id}`;
  const record = sample(obj,circuit,sky,off);
  if (!record || record.reason === 'unknown') return `${title} · ${reasons.unknown}。`;
  if (record.reason === 'unpowered') return `${title} · ${sky === 'sun' ? '晴日不点灯' : '断电'} · 可见发光面 0 px · 水面样本 0 · 湿石候选 0 px。`;
  const { visiblePixels,waterSamples,wetPixels,wetBounds,blockedByBank,blockedByGeometry } = record;
  const blocked = blockedByBank && blockedByGeometry ? `（岸墙 ${blockedByBank}，几何 ${blockedByGeometry}）` : '';
  return `${title} · 可见发光面 ${visiblePixels} px · 水面样本 ${waterSamples} · ${reasons[record.reason]}${blocked} · 湿石候选 ${wetPixels} px${wetBounds ? ` [${wetBounds.join(', ')}]` : ''}。`;
}

function brief(meta, obj, target, sky, pixels, protection, request, exposure) {
  const change = { id:obj.id };
  const lines = [
    `Pixel B 场景 ${meta.title} (${meta.id})，版本 ${meta.revision}。`,
    `实例 ${obj.label} (${obj.id})，asset ${obj.asset}，at [${obj.at.join(', ')}]，可见 ${pixels} px，范围 ${JSON.stringify(obj.bounds)}。`,
    `当前天气 ${weather[sky]} (${sky})。`,
  ];
  if (obj.targets?.length || obj.look) lines.push(`建筑配方 ${obj.look ?? '默认'}。`);
  if (exposure.length) lines.push(...exposure, caveat);
  if (target) {
    Object.assign(change, { target:target.id, sky });
    lines.push(`目标 ${target.label} (${key(obj,target)})，可见 ${target.pixels} px，范围 ${JSON.stringify(target.bounds)}。`);
    if (target.kind === 'power') {
      change.power = !target.power[sky];
      lines.push(`当前${powerText(!change.power)}。`, request || `请让此灯区${powerText(change.power)}，保留其余灯区和岸灯。`);
    } else {
      const slots = target.slots[sky];
      const from = slots[0];
      const current = obj.adjustments?.find(item => item.target === target.id && item.sky === sky)?.ramp;
      // Prefer a colour already visible on this part, even for a one-colour override.
      let to = slots.find(n => n !== from && n !== current?.[from]) ?? (from + 1) % 64;
      if (to === current?.[from]) to = (to + 1) % 64;
      change.ramp = { ...current, [from]:to };
      lines.push(`可用原色号 [${slots.join(', ')}]，目标色号 0–63。${current ? `现有映射 ${JSON.stringify(current)}。` : ''}`,
        request || '请建议这个部件的局部色阶，保留其他部件用色。');
    }
    lines.push(`仅改 ${sky} 的这个选区，保持位置、保护项和其他天气不变。检查直接差异及关联的湿石、倒影与光晕。`,
      '先用 --environment source.json --inspect 核对版本、建筑配方和目标。以下为示例，按要求调整并保留 base 和 protect。');
  } else {
    change.at = obj.at;
    lines.push(request || '请建议目标物件的新位置，保留其余物件。',
      '仅移动目标，位置对所有天气生效。保持保护项及固定物件不变。at 使用地面投影坐标，向右、向下为正，每米 16 格。',
      '先用 --environment source.json --inspect 核对版本。以下为原位置，请按要求修改 at，保留 base 和 protect。');
  }
  lines.push(JSON.stringify({ kind:'pixel-b/environment-edits-v1', base:meta.revision, changes:[change], protect:[...protection] }),
    '用 --select 预览差异，确认后用 --edits 应用 selection.json，交付新导出供同刻对照。');
  return lines.join('\n');
}

// Keep the owner index at one byte per pixel. The overlay is independent of the player and PNG export.
export async function loadSource(entry, { scene, canvas }, signal) {
  const base = new URL(entry.url, location.href);
  const { width, height } = scene;
  async function read(name) {
    const response = await fetch(new URL(name, base), { signal });
    if (!response.ok) throw new Error(`无法载入 ${name}`);
    return response;
  }
  async function image(name) {
    const bitmap = await createImageBitmap(await (await read(name)).blob(), { colorSpaceConversion:'none' });
    if (bitmap.width !== width || bitmap.height !== height) {
      bitmap.close();
      throw new Error(`${name} 尺寸与场景不符。`);
    }
    return bitmap;
  }
  const meta = await (await read('editor.json')).json();
  const { ids, targets, slots, sample } = validate(meta, scene, entry.hints);
  const { objects, revision, difference, changes = [] } = meta;
  const overlay = document.createElement('canvas');
  overlay.id = 'envOverlay';
  overlay.width = width;
  overlay.height = height;
  overlay.setAttribute('aria-hidden', 'true');
  const ctx = overlay.getContext('2d');
  async function channels(name) {
    const map = await image(name);
    try {
      ctx.drawImage(map, 0, 0);
      return ctx.getImageData(0, 0, width, height).data;
    } finally { map.close(); }
  }
  const owners = new Uint8Array(width * height);
  const counts = new Uint32Array(objects.length + 1);
  {
    const rgba = await channels('owners.png');
    for (let i = 0; i < owners.length; i++) {
      const index = rgba[4*i];
      if (index > objects.length) throw new Error('物件选区与源稿不符。');
      owners[i] = index;
      counts[index]++;
    }
    if (objects.some((obj,i) => obj.pixels != null && obj.pixels !== counts[i+1])) throw new Error('可见面积与源稿不符。');
  }
  const parts = meta.targets ? await channels('targets.png') : null;
  if (parts) validateTargets(parts, slots, owners, width);
  const masks = {};
  const split = difference?.direct !== undefined;
  try {
    if (difference) masks.all = await image('changes.png');
    if (split) {
      if (difference.direct) masks.direct = await image('direct.png');
      if (difference.related) masks.related = await image('related.png');
    }
  } catch (error) {
    for (const bitmap of Object.values(masks)) bitmap.close();
    throw error;
  }
  canvas.dataset.revision = revision;
  const list = $('envObject'), panel = $('envTargets');
  const select = document.createElement('select');
  select.id = 'envTarget';
  select.setAttribute('aria-label', '可见部件与灯区');
  function button(id) {
    const element = document.createElement('button');
    element.id = id;
    return element;
  }
  const row = document.createElement('div'), details = document.createElement('p');
  const keep = button('envTargetProtect');
  row.className = 'row';
  row.append(select, keep);
  details.id = 'envTargetDetails';
  details.setAttribute('aria-live', 'polite');
  const hint = document.createElement('p');
  hint.id = 'envLightHint';
  hint.setAttribute('aria-live', 'polite');
  const modes = document.createElement('div');
  modes.id = 'envDiffModes';
  modes.className = 'row';
  const buttons = { all:$('envDiff') };
  if (split) {
    buttons.direct = button('envDirect');
    buttons.related = button('envRelated');
    buttons.direct.textContent = `直接 ${difference.direct} px`;
    buttons.related.textContent = `关联 ${difference.related} px`;
    modes.append(buttons.direct, buttons.related);
  }
  const diffSkies = changes.length && changes.every(c => c.target) ? [...new Set(changes.map(c => c.sky))] : null;
  const protection = new Set(meta.protect);
  const hasScope = id => ids.has(id) || targets.has(id);
  let index = 0, obj, target, sky, placeholder, request = '', diff = '';
  let off = scene.look.off;

  function highlight() {
    ctx.clearRect(0, 0, width, height);
    if (diff) { ctx.drawImage(masks[diff], 0, 0); return; }
    const area = target ?? obj;
    if (!area?.bounds || (target && !target.skies.includes(sky))) return;
    const [l,t,r,b] = area.bounds;
    const pixels = ctx.createImageData(r-l, b-t);
    for (let y = t, i = 0; y < b; y++) for (let x = l; x < r; x++, i += 4) {
      const p = y*width+x;
      if (target ? parts[4*p] !== target.slot && parts[4*p+1] !== target.slot && parts[4*p+2] !== target.slot : owners[p] !== index) continue;
      pixels.data[i] = 64;
      pixels.data[i+1] = 255;
      pixels.data[i+2] = 224;
      pixels.data[i+3] = 130;
    }
    ctx.putImageData(pixels, l, t);
  }
  function show(mode) {
    diff = mode;
    for (const [name, button] of Object.entries(buttons)) button.setAttribute('aria-pressed', String(diff === name));
    highlight();
  }
  function updateSky(value) {
    sky = value;
    const available = !diffSkies || diffSkies.includes(sky);
    for (const [name, button] of Object.entries(buttons)) button.disabled = !available || !masks[name];
    const scope = diffSkies ? diffSkies.map(s => weather[s]).join('、') : '四种天气';
    $('envChanges').textContent = [
      ...changes.map(describeChange),
      ...(difference ? [`${scope}差异 ${difference.pixels} px${available ? '' : ' · 切换到对应天气查看'}`] : []),
    ].join('\n');
    pick(index, target, available ? diff : '');
  }
  function pick(next, part, mode = '') {
    index = next;
    obj = objects[index-1];
    target = part;
    list.value = obj?.id ?? '';
    const whole = protection.has(obj?.id);
    const hasParts = !!obj?.targets?.length;
    pressed('envProtect', whole);
    $('envProtect').disabled = !obj;
    $('envProtect').textContent = hasParts ? (whole ? '解除整栋保护' : '保护整栋') : (whole ? '解除保护' : '保护');
    $('envDetails').textContent = obj
      ? `id ${obj.id} · asset ${obj.asset} · ${obj.kind}${obj.locked ? ' · 固定位置' : ''}\nat [${obj.at.join(', ')}] · 可见 ${counts[index]} px${obj.bounds ? ` · 范围 [${obj.bounds.join(', ')}]` : ' · 当前不可见'}` +
        (obj.look || hasParts ? `\n建筑配方 ${obj.look?.slice(0,12) ?? '默认'} · ${weather[sky]} (${sky})` : '')
      : '点画面或从列表选物件。先保护要保留的物件或部件，再选择改稿目标。';
    $('envDetails').title = obj?.look ?? '';
    const message = lightText(obj,target,sky,off,sample);
    hint.hidden = !message;
    hint.textContent = message ? `${message}${caveat}` : '';
    panel.hidden = !hasParts && !split && !message;
    row.hidden = details.hidden = !hasParts;
    const kept = target && protection.has(key(obj,target));
    const partial = hasParts && !target && obj.targets.some(item => protection.has(key(obj,item)));
    const available = !target || target.skies.includes(sky);
    if (hasParts) {
      select.replaceChildren(new Option('整栋建筑 · 移动位置', ''));
      for (const item of obj.targets) {
        const active = item.skies.includes(sky);
        const status = !active ? `仅${item.skies.map(s => weather[s]).join('、')}` :
          item.kind === 'power' ? powerText(item.power[sky]) : '色阶';
        const option = new Option(`${item.label} · ${status} · ${item.id}${protection.has(key(obj,item)) ? '（保护）' : ''}`, item.id);
        option.disabled = !active;
        select.add(option);
      }
      select.value = target?.id ?? '';
      keep.hidden = !target;
      keep.disabled = whole;
      keep.setAttribute('aria-pressed', String(!!kept || whole));
      keep.textContent = whole ? '整栋已保护' : kept ? '解除本区保护' : '保护本区';
      if (!target) details.textContent = partial ? '本栋有部件受保护，不能整体移动。可选择其他部件改稿。' : '可从列表选部件或灯区，也可直接点画面。';
      else {
        const info = !available ? `请切换到${target.skies.map(s => weather[s]).join('、')}` :
          target.kind === 'power' ? `当前${powerText(target.power[sky])} · 改稿示例${powerText(!target.power[sky])}` :
            `原色号 ${target.slots[sky].join('、')}`;
        details.textContent = `${key(obj,target)} · ${target.pixels} px · ${info}`;
      }
    }
    $('envProtected').hidden = !protection.size;
    $('envProtected').textContent = `保护 ${[...protection].join('、')}`;
    $('envRequest').placeholder = !target ? placeholder : target.kind === 'power' ? '例如，只切换选中灯区的供电，保留邻窗和岸灯。' : '例如，只调暖这一区的颜色，保留其他部件。';
    $('envCopyBrief').disabled = !obj || !!obj.locked || whole || partial || !!kept || !available;
    show(mode);
  }
  function toggle(id) {
    if (!protection.delete(id)) protection.add(id);
    pick(index, target);
  }
  async function copy() {
    const exposure = [sky,...Object.keys(weather).filter(s => s !== sky)]
      .map(s => lightText(obj,target,s,off,sample)).filter(Boolean);
    const text = brief(meta, obj, target, sky, counts[index], protection, request.trim(), exposure);
    try {
      await navigator.clipboard.writeText(text);
      notify('已复制场景改稿单，粘贴到 AI 对话即可。');
    } catch { window.prompt('请手动复制改稿单', text); }
  }
  return {
    get selected() { return obj?.id; },
    get target() { return target?.id; },
    get request() { return request; },
    protection, hasScope,
    mount(from, value) {
      placeholder ??= $('envRequest').placeholder;
      if (from) {
        request = from.request;
        index = objects.findIndex(item => item.id === from.selected) + 1;
        target = from.target && targets.get(`${from.selected}/${from.target}`);
        if (from.target && !target) index = 0;
        // On recovery, carry explicit removals too. Legacy exports cannot speak for a sub-target.
        if (sky) for (const id of protection) if (from.hasScope(id) && !from.protection.has(id)) protection.delete(id);
        for (const id of from.protection) if (hasScope(id)) protection.add(id);
      }
      $('environment').append(overlay);
      $('envRevision').textContent = `${meta.id} · ${revision.slice(0, 10)}`;
      $('envRevision').title = `${meta.id} · ${revision}`;
      panel.replaceChildren(row, details, hint, modes);
      modes.hidden = !split;
      buttons.all.hidden = !difference;
      $('envChanges').hidden = !difference && !changes.length;
      list.replaceChildren(new Option('选择物件…', ''));
      for (const item of objects) list.add(new Option(`${item.label} · ${item.id}${item.locked ? '（固定）' : ''}`, item.id));
      list.onchange = () => pick(list.selectedIndex);
      select.onchange = () => pick(index, targets.get(`${obj.id}/${select.value}`));
      canvas.onclick = event => {
        if ($('controls').disabled) return;
        const rect = canvas.getBoundingClientRect();
        const scale = Math.min(rect.width / width, rect.height / height);
        const x = Math.floor((event.clientX - rect.left - rect.width/2) / scale + width/2);
        const y = Math.floor((event.clientY - rect.top - rect.height/2) / scale + height/2);
        if (x < 0 || x >= width || y < 0 || y >= height) return pick(0);
        const p = y*width+x;
        if (parts) for (const channel of [1,2,0]) {
          const hit = slots[parts[4*p+channel]]?.target;
          if (hit?.skies.includes(sky)) return pick(owners[p], hit);
        }
        pick(owners[p]);
      };
      $('envProtect').onclick = () => toggle(obj.id);
      keep.onclick = () => toggle(key(obj,target));
      for (const [name, button] of Object.entries(buttons)) button.onclick = () => show(diff === name ? '' : name);
      $('envRequest').value = request;
      $('envRequest').oninput = event => { request = event.target.value; };
      $('envCopyBrief').onclick = copy;
      updateSky(value);
    },
    sync(value, comparing) {
      overlay.hidden = comparing;
      const displayed = comparing ? canvas.dataset.sky : value;
      const mask = Number(canvas.dataset.off);
      if (displayed !== sky || mask !== off) {
        off = mask;
        updateSky(displayed);
      }
    },
    unmount() {
      canvas.onclick = list.onchange = $('envRequest').oninput = null;
      $('envProtect').onclick = $('envDiff').onclick = $('envCopyBrief').onclick = null;
      panel.replaceChildren();
      $('envRequest').placeholder = placeholder;
      overlay.remove();
    },
    destroy() {
      for (const bitmap of Object.values(masks)) bitmap.close();
      overlay.width = overlay.height = 0;
    },
  };
}

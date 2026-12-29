import { validatePixelLocalLightLook } from '@game-kit/plugin-pixel-world';
import { $, colorField, notify, pressed, slider } from './controls.js';

export const localKind = 'pixel-world/local-lights-v1';
const labels = { 'arch-west':'石拱西灯', 'arch-east':'石拱东灯', dial:'日晷芯与刻度', ranger:'游侠提灯' };
const common = Object.keys(labels);
Object.assign(labels, { 'pond-west':'池塘西灯', 'pond-north':'池塘北灯', 'pond-east':'池塘东灯' });
const shore = Object.keys(labels);
export const fixtureIds = base => base?.kind === 'pixel-world/pond-v1' ? shore : common;
const neutral = { power:true, tint:'#ffffff', intensity:1 };
const hex = n => '#' + n.toString(16).padStart(6, '0');
export const baseLook = look => look.kind === localKind ? look.base : look;
export const withBase = (look, base) => look.kind === localKind ? { ...look, base } : base;

function wrap(look, lights, protect) {
  const base = baseLook(look);
  return lights.length || protect.length ? { kind:localKind, base, lights, protect } : base;
}

export function localControls(state, getScene) {
  const panel = $('worldLocals');
  panel.innerHTML = `<div class="row"><h3>单灯调整</h3><button id="worldLocalReset" class="link">还原此灯</button></div>
    <div class="row"><select id="worldLocal" aria-label="场景灯具"></select><button id="worldPower"></button><button id="worldProtect"></button></div>
    <p id="worldLocalInfo" aria-live="polite"></p>`;
  const select = $('worldLocal');
  let options;
  state.fields.push(look => {
    const ids = fixtureIds(baseLook(look));
    if (ids === options) return;
    const previous = select.value;
    options = ids;
    select.replaceChildren();
    for (const id of ids) select.add(new Option(labels[id], id));
    if (ids === shore) select.value = 'ranger';
    else if (ids.includes(previous)) select.value = previous;
  });
  const current = look => look.lights?.find(light => light.id === select.value) ?? neutral;
  const locked = look => !!look.protect?.includes(select.value);
  function change(look, patch) {
    if (locked(look)) return look;
    const id = select.value, lights = (look.lights ?? []).filter(light => light.id !== id);
    const next = { id, ...current(look), ...patch };
    if (!next.power || next.tint.toLowerCase() !== neutral.tint || next.intensity !== 1) lights.push(next);
    return wrap(look, lights, look.protect ?? []);
  }
  colorField(state, 'worldLocals', 'worldTint', '单灯滤色', look => current(look).tint,
    tint => state.edit(change(state.value, { tint })));
  const label = document.createElement('label');
  label.htmlFor = 'worldTint';
  label.textContent = '单灯滤色';
  $('worldTint').parentElement.prepend(label);
  const intensity = slider(state, 'worldLocals', '单灯强度', 'intensity', [0,2], .01, '%', {
    read:look => current(look).intensity,
    write:(look, key, value) => change(look, { [key]:value }),
  });
  panel.insertAdjacentHTML('beforeend', `<p id="worldLocalHint"></p>
    <textarea id="worldRequest" aria-label="单灯改稿要求" rows="2" placeholder="例如，只熄这盏灯，保留日晷和提灯。"></textarea>
    <button id="worldBrief">复制单灯改稿单给 AI</button>`);
  const editable = [intensity, $('worldTint'), $('worldTint-hex'), $('worldPower'), $('worldBrief'), $('worldRequest')];
  select.onchange = state.update;
  $('worldPower').onclick = () => state.replace(change(state.value, { power:!current(state.value).power }));
  $('worldLocalReset').onclick = () => state.replace(change(state.value, neutral));
  $('worldProtect').onclick = () => {
    const look = state.value, protect = look.protect ?? [];
    state.replace(wrap(look, look.lights ?? [], locked(look) ? protect.filter(id => id !== select.value) : [...protect, select.value]));
  };
  state.fields.push(look => {
    const { power } = current(look), lock = locked(look);
    for (const option of select.options) {
      const item = look.lights?.find(light => light.id === option.value);
      option.text = labels[option.value] + (item ? item.power ? ' · 已调' : ' · 已关' : '') + (look.protect?.includes(option.value) ? ' · 保护' : '');
    }
    pressed('worldPower', power);
    pressed('worldProtect', lock);
    $('worldPower').textContent = power ? '通电' : '断电';
    $('worldProtect').textContent = lock ? '已保护' : '保护';
    for (const field of editable) field.disabled = lock;
    $('worldLocalReset').disabled = lock || current(look) === neutral;
    $('worldLocalHint').textContent = lock ? '本灯的供电、滤色与强度已锁定。全景光色仍会影响画面。' :
      '点画面中可见的灯芯选灯。白色保留原色，断电保留调色。' + (options === common && look.lights?.length ? '对照原版只撤去单灯调整。' : '');
  });
  function inspect() {
    const { grove } = getScene();
    const { light } = grove.fixtures.find(fixture => fixture.id === select.value);
    $('worldLocalInfo').textContent = `${select.value} · 原色 ${hex(light.color)} · 照明 ${light.radius} m · 光晕 ${light.halo} m`;
    return light;
  }
  $('worldBrief').onclick = async () => {
    const id = select.value, value = state.value;
    const target = { id, ...current(value) };
    const lights = value.lights ?? [];
    const look = wrap(value, lights.some(light => light.id === id) ? lights : [...lights, target], value.protect ?? []);
    const { x, y, z, color, radius, halo, intensity } = inspect();
    const { pose, pause } = getScene();
    pause();
    const checks = options === shore ? '灯芯、光晕、湿石与水中碎光，保留相邻灯影。' : '灯芯、光晕和落光。';
    const text = [
      `Pixel World · ${labels[id]} (${id}) · ${pose}。`,
      `当前灯位 [${[x,y,z].map(n => n.toFixed(2)).join(', ')}] 米，光色 ${hex(color)}，原强度 ${intensity}，半径 ${radius} 米，光晕 ${halo} 米。`,
      $('worldRequest').value.trim() || `只让这盏灯${target.power ? '断电' : '通电'}。`,
      `只修改 lights 中 ${id} 的 power（布尔）、tint（#RRGGBB 滤色）或 intensity（0–2 倍）。保留 base、protect、其他灯与运动。`,
      `保护项：${look.protect.join('、') || '无'}。返回可直接导入的完整 JSON。用 validatePixelLocalLightLook 校验，场景灯具为 ${options.join(', ')}。同一姿势核对${checks}`,
      JSON.stringify(look, null, 2),
    ].join('\n');
    validatePixelLocalLightLook(look, options);
    try {
      await navigator.clipboard.writeText(text);
      notify('已复制单灯改稿单与完整配方。');
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.readOnly = true;
      area.setAttribute('aria-label', '单灯改稿单');
      panel.append(area);
      area.select();
      area.onblur = () => area.remove();
      notify('剪贴板不可用，已选中改稿单，请手动复制。');
    }
  };
  function pick(id) {
    if (!id) return notify('未点中可见灯芯，可从单灯列表选择。');
    select.value = id;
    state.update();
    panel.scrollIntoView({ block:'nearest' });
  }
  return { inspect, pick };
}

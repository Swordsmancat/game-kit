import { $, notify, pressed } from './controls.js';

const point = value => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite);

function validate(meta, scene) {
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
  const ids = new Set();
  for (const obj of meta.objects) {
    if (typeof obj.id !== 'string' || !obj.id || ids.has(obj.id) || typeof obj.asset !== 'string' ||
        !point(obj.at) || !bounds(obj.bounds)) throw new Error('源稿物件信息有误。');
    ids.add(obj.id);
  }
  if (meta.protect && (!Array.isArray(meta.protect) || !meta.protect.every(id => ids.has(id)))) throw new Error('保护列表有误。');
  if (meta.changes && (!Array.isArray(meta.changes) || !meta.changes.every(c => ids.has(c.id) && point(c.before) && point(c.after)))) {
    throw new Error('源稿改动记录有误。');
  }
  if (meta.difference && (!bounds(meta.difference.bounds) || !Number.isInteger(meta.difference.pixels))) throw new Error('差异范围有误。');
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
  validate(meta, scene);
  const { objects, revision, difference, changes = [] } = meta;
  const overlay = document.createElement('canvas');
  overlay.id = 'envOverlay';
  overlay.width = width;
  overlay.height = height;
  overlay.setAttribute('aria-hidden', 'true');
  const ctx = overlay.getContext('2d');
  const owners = new Uint8Array(width * height);
  const counts = new Uint32Array(objects.length + 1);
  const map = await image('owners.png');
  try {
    ctx.drawImage(map, 0, 0);
    const rgba = ctx.getImageData(0, 0, width, height).data;
    for (let i = 0; i < owners.length; i++) {
      const index = rgba[4*i];
      if (index > objects.length) throw new Error('物件选区与源稿不符。');
      owners[i] = index;
      counts[index]++;
    }
    if (objects.some((obj,i) => obj.pixels != null && obj.pixels !== counts[i+1])) throw new Error('可见面积与源稿不符。');
  } finally { map.close(); }
  const mask = difference ? await image('changes.png') : null;
  canvas.dataset.revision = revision;
  const list = $('envObject');
  const protection = new Set(meta.protect);
  let selected = '', request = '', diff = false;

  function highlight(index, object) {
    ctx.clearRect(0, 0, width, height);
    if (diff) { ctx.drawImage(mask, 0, 0); return; }
    if (!object?.bounds) return;
    const [l,t,r,b] = object.bounds;
    const pixels = ctx.createImageData(r-l, b-t);
    for (let y = t, i = 0; y < b; y++) for (let x = l; x < r; x++, i += 4) {
      if (owners[y*width+x] !== index) continue;
      pixels.data[i] = 64;
      pixels.data[i+1] = 255;
      pixels.data[i+2] = 224;
      pixels.data[i+3] = 130;
    }
    ctx.putImageData(pixels, l, t);
  }
  function pick(index, differenceVisible = false) {
    const obj = objects[index-1];
    selected = obj?.id ?? '';
    list.value = selected;
    diff = differenceVisible;
    pressed('envDiff', diff);
    const kept = protection.has(selected);
    pressed('envProtect', kept);
    $('envProtect').disabled = !obj;
    $('envProtect').textContent = kept ? '解除保护' : '保护';
    $('envDetails').textContent = obj
      ? `id ${obj.id} · asset ${obj.asset} · ${obj.kind}${obj.locked ? ' · 固定位置' : ''}\nat [${obj.at.join(', ')}] · 可见 ${counts[index]} px${obj.bounds ? ` · 范围 [${obj.bounds.join(', ')}]` : ' · 当前不可见'}`
      : '点画面或从列表选物件。先保护要保留的物件，再选择改稿目标。';
    $('envProtected').hidden = !protection.size;
    $('envProtected').textContent = `保护 ${[...protection].join('、')}`;
    $('envCopyBrief').disabled = !obj || !!obj.locked || kept;
    highlight(index, obj);
  }
  async function copy() {
    const obj = objects[list.selectedIndex-1];
    const edits = { kind:'pixel-b/environment-edits-v1', base:revision, changes:[{ id:obj.id, at:obj.at }], protect:[...protection] };
    const brief = [
      `Pixel B 场景 ${meta.title} (${meta.id})，版本 ${revision}。`,
      `目标 ${obj.label} (${obj.id})，asset ${obj.asset}，可见 ${counts[list.selectedIndex]} px，范围 ${JSON.stringify(obj.bounds)}。`,
      request.trim() || '请建议目标物件的新位置，保留其余物件。',
      '仅移动目标，保持保护项及固定物件不变。at 使用地面投影坐标，向右、向下为正，每米 16 格。',
      '先用 --environment source.json --inspect 核对版本。以下为原位置，请按要求修改 at，保留 base 和 protect。',
      JSON.stringify(edits),
      '用 --select 预览差异，确认后用 --edits 应用 selection.json，交付新导出供同刻对照。',
    ].join('\n');
    try {
      await navigator.clipboard.writeText(brief);
      notify('已复制场景改稿单，粘贴到 AI 对话即可。');
    } catch { window.prompt('请手动复制改稿单', brief); }
  }
  return {
    get selected() { return selected; },
    get request() { return request; },
    protection,
    mount(from) {
      if (from) {
        request = from.request;
        selected = from.selected;
        for (const obj of objects) if (from.protection.has(obj.id)) protection.add(obj.id);
      }
      $('environment').append(overlay);
      $('envRevision').textContent = `${meta.id} · ${revision.slice(0, 10)}`;
      $('envRevision').title = `${meta.id} · ${revision}`;
      $('envDiff').hidden = !mask;
      $('envChanges').hidden = !mask && !changes.length;
      $('envChanges').textContent = [
        ...changes.map(c => `${c.id} [${c.before.join(', ')}] → [${c.after.join(', ')}]`),
        ...(mask ? [`四种天气差异 ${difference.pixels} px · 黄色标记`] : []),
      ].join('\n');
      list.replaceChildren(new Option('选择物件…', ''));
      for (const obj of objects) list.add(new Option(`${obj.label} · ${obj.id}${obj.locked ? '（固定）' : ''}`, obj.id));
      list.onchange = () => pick(list.selectedIndex);
      canvas.onclick = event => {
        if ($('controls').disabled) return;
        const rect = canvas.getBoundingClientRect();
        const scale = Math.min(rect.width / width, rect.height / height);
        const x = Math.floor((event.clientX - rect.left - rect.width/2) / scale + width/2);
        const y = Math.floor((event.clientY - rect.top - rect.height/2) / scale + height/2);
        pick(x >= 0 && x < width && y >= 0 && y < height ? owners[y*width+x] : 0);
      };
      $('envProtect').onclick = () => {
        if (!protection.delete(selected)) protection.add(selected);
        pick(list.selectedIndex);
      };
      $('envDiff').onclick = () => pick(list.selectedIndex, !diff);
      $('envRequest').value = request;
      $('envRequest').oninput = event => { request = event.target.value; };
      $('envCopyBrief').onclick = copy;
      pick(objects.findIndex(obj => obj.id === selected) + 1, diff);
    },
    unmount() {
      canvas.onclick = list.onchange = $('envRequest').oninput = null;
      $('envProtect').onclick = $('envDiff').onclick = $('envCopyBrief').onclick = null;
      overlay.remove();
    },
    destroy() {
      mask?.close();
      overlay.width = overlay.height = 0;
    },
  };
}

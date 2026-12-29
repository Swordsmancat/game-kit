import { $, notify, pressed } from './controls.js';
import { offline } from './offline.js';
import { realtime } from './world.js';

const editors = {}, loading = {};
let mode, active;
let importId = 0;
$('model').textContent = STUDIO_MODEL.name;
function refresh() {
  if (!active) return;
  const comparing = active.comparing;
  pressed('compare', comparing);
  $('compare').textContent = comparing ? '返回调整' : '对照原版';
  $('original').hidden = !comparing;
  $('busy').hidden = !active.busy;
  $('busy').textContent = active.busy;
  $('size').textContent = active.size;
  $('controls').disabled = comparing;
  $('png').disabled = !!active.busy || comparing;
  $('save').disabled = comparing || !!active.busy;
  active.buttons();
}

async function switchMode() {
  const next = location.hash === '#world' ? 'world' : 'b';
  if (next === mode) return;
  mode = next;
  importId++;
  $('load').textContent = mode === 'b' ? '导入改稿 / 配方' : '导入配方';
  active?.deactivate?.();
  active = null;
  for (const el of document.querySelectorAll('[data-for]')) el.hidden = el.dataset.for !== mode;
  for (const button of document.querySelectorAll('[data-tab]')) button.setAttribute('aria-pressed', String(button.dataset.tab === mode));
  const actions = ['load','save','png','compare','undo','redo','reset','day','night','density','matte','play','home'];
  for (const id of actions) $(id).disabled = true;
  $('controls').disabled = true;
  $('controls').scrollTop = 0;
  $('original').hidden = true;
  $('busy').hidden = false;
  $('busy').textContent = mode === 'b' ? '正在计算可见面与阴影…' : '正在载入林地…';
  $('size').textContent = '';
  try {
    loading[next] ??= Promise.resolve(next === 'b' ? offline(refresh) : realtime(refresh));
    editors[next] = await loading[next];
    if (mode !== next) return;
    active = editors[next];
    active.comparing = false;
    for (const id of actions) $(id).disabled = false;
    active.activate();
  } catch (error) {
    delete loading[next];
    if (mode === next) $('busy').textContent = (next === 'world' ? '请检查 WebGL 2 支持。' : '') + error.message;
    console.error(error);
  }
}
for (const button of document.querySelectorAll('[data-tab]')) button.onclick = () => { location.hash = button.dataset.tab; };
window.addEventListener('hashchange', switchMode);
window.addEventListener('pagehide', event => { if (!event.persisted) editors.world?.dispose(); });
$('compare').onclick = () => {
  if (!active.comparing) active.deactivate?.();
  active.comparing = !active.comparing;
  active.update();
};
$('reset').onclick = () => active.replace(active.defaults);
$('undo').onclick = () => active.step(-1);
$('redo').onclick = () => active.step(1);
window.addEventListener('keydown', event => {
  if (!active || event.target.matches('textarea, input[type=text]') || !(event.ctrlKey || event.metaKey)) return;
  if (event.code !== 'KeyZ' && event.code !== 'KeyY') return;
  event.preventDefault();
  active.step(event.shiftKey || event.code === 'KeyY' ? 1 : -1);
});
function download(blob, filename) {
  if (!blob) { notify('导出失败，请检查预览画面。'); return; }
  const link = document.createElement('a');
  link.download = filename;
  link.href = URL.createObjectURL(blob);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
async function save(image) {
  const target = active, look = target.value;
  try {
    if (target.checkSource) await target.checkSource();
    if (active !== target || look !== target.value || target.busy || target.comparing) return;
    if (image) {
      const { canvas, name } = target.capture();
      canvas.toBlob(blob => download(blob, name + '.png'));
    } else {
      const json = look.kind === 'pixel-b/v2' ? JSON.stringify(look) : JSON.stringify(look, null, 2) + '\n';
      download(new Blob([json], { type:'application/json' }), `pixel-${mode}-look.json`);
    }
  } catch (error) { notify(`未导出：${error.message}`); }
}
$('png').onclick = () => save(true);
$('save').onclick = () => save(false);
$('load').onclick = () => $('file').click();
$('file').onchange = async event => {
  const file = event.target.files[0], target = active;
  event.target.value = '';
  if (!file) return;
  const id = ++importId, previous = target.value;
  const current = () => active === target && id === importId && previous === target.value;
  try {
    if (file.size > 262144) throw new Error('文件不能超过 256 KB。');
    const look = JSON.parse(await file.text());
    if (!current()) return;
    if (target.review && ['pixel-b/review-v1','pixel-b/review-v2'].includes(look?.kind)) {
      await target.review(look, current);
      if (current()) notify('已载入改稿。点击稿名查看，不会自动套用。');
      return;
    }
    if (file.size > 32768 && new Blob([JSON.stringify(look)]).size > 32768) throw new Error('配方文件不能超过 32 KB。');
    if (target.verify) await target.verify(look);
    else if (look?.kind !== target.defaults.kind) throw new Error('请选择当前渲染器导出的配方。');
    if (!current()) return;
    target.replace(look);
    notify('已导入配方，可撤销。');
  } catch (error) { if (current()) notify(`未导入：${error.message}`); }
};
void switchMode();

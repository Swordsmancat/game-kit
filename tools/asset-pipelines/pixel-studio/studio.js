import { $, notify, pressed } from './controls.js';
import { offline } from './offline.js';
import { environment } from './environment.js';
import { realtime } from './world.js';

const editors = {}, loading = {};
const factories = { b:offline, world:realtime };
const messages = {
  b:'正在计算可见面与阴影…', world:'正在载入林地…',
  environment:STUDIO_MODEL.sample ? '正在准备桥头示例，首次打开需生成图层…' : '正在载入场景图层…',
};
const scene = $('environmentScene');
for (const [index, entry] of STUDIO_MODEL.scenes.entries()) {
  scene.add(new Option(STUDIO_MODEL.scenes.length === 1 ? entry.title : `${index+1} · ${entry.title}`, index));
}
const actions = ['load','save','png','compare','undo','redo','reset','day','night','density','matte','play','home','worldDensity',
  'environmentScene','envPlay','envRestart','envStep','envReload','envRecover'].map($);
$('envReload').hidden = $('envRecover').hidden = STUDIO_MODEL.sample;
actions.push(...document.querySelectorAll('[data-env-mode]'));
let mode, active, previousScene, sceneRequest;
let importId = 0;
$('model').textContent = STUDIO_MODEL.name;
function refresh() {
  if (!active) return;
  const comparing = active.comparing;
  pressed('compare', comparing);
  $('compare').textContent = comparing ? '返回调整' : mode === 'environment' ? '对照原配方' : '对照原版';
  $('original').textContent = mode === 'environment' ? '原配方对照' : '原版对照';
  $('original').hidden = !comparing;
  $('busy').hidden = !active.busy;
  $('busy').textContent = active.busy;
  $('size').textContent = active.size;
  $('controls').disabled = comparing;
  $('png').disabled = !!active.busy || comparing;
  $('save').disabled = comparing || !!active.busy;
  active.buttons();
}

function activate(state, from) {
  active = state;
  for (const action of actions) action.disabled = false;
  active.activate(from);
}

async function switchMode(reloadScene = false, recover = false) {
  const next = location.hash === '#world' ? 'world' :
    location.hash === '#environment' || (!location.hash && !STUDIO_MODEL.sample) ? 'environment' : 'b';
  if (next === mode && !reloadScene) return;
  mode = next;
  const id = ++importId;
  $('load').textContent = mode === 'b' ? '导入改稿 / 配方' : '导入配方';
  sceneRequest?.abort();
  const current = editors.environment;
  if (reloadScene) current?.suspend();
  else active?.deactivate?.();
  active = null;
  for (const el of document.querySelectorAll('[data-for]')) el.hidden = el.dataset.for !== mode;
  for (const button of document.querySelectorAll('[data-tab]')) button.setAttribute('aria-pressed', String(button.dataset.tab === mode));
  for (const action of actions) action.disabled = true;
  $('controls').disabled = true;
  if (!reloadScene) $('controls').scrollTop = 0;
  $('original').hidden = true;
  $('busy').hidden = false;
  $('busy').textContent = messages[next];
  $('size').textContent = '';
  let candidate;
  try {
    if (next === 'environment') {
      sceneRequest = new AbortController();
      candidate = recover ? previousScene : current && !reloadScene ? current :
        await environment(refresh, current, previousScene, sceneRequest.signal);
      if (id !== importId) {
        if (candidate !== current && candidate !== previousScene) candidate.dispose();
        return;
      }
      const changed = candidate !== current;
      if (changed) current?.detach();
      candidate.comparing = false;
      activate(candidate, changed ? current : undefined);
      if (changed) {
        if (previousScene !== candidate) previousScene?.dispose();
        previousScene = current;
        editors.environment = candidate;
      } else if (reloadScene) notify('当前已是最新导出。');
      $('envRecover').disabled = !previousScene;
      return;
    }
    loading[next] ??= Promise.resolve(factories[next](refresh));
    editors[next] = await loading[next];
    if (id !== importId) return;
    editors[next].comparing = false;
    activate(editors[next]);
  } catch (error) {
    if (next === 'environment') {
      if (id !== importId) return;
      if (candidate && candidate !== current && candidate !== previousScene) candidate.dispose();
      if (current) {
        activate(current);
        $('envRecover').disabled = !previousScene;
        notify(`未切换，已保留当前版本。${error.message}`);
        return;
      }
    }
    delete loading[next];
    if (id === importId) {
      let hint = next === 'world' ? '请检查 WebGL 2 支持。' : '';
      if (next === 'environment') {
        if (STUDIO_MODEL.sample) hint = '桥头示例需要方案 B 的 Python 依赖，请查看调色台终端。';
        scene.disabled = $('envReload').disabled = false;
      }
      $('busy').textContent = hint + error.message;
    }
    console.error(error);
  }
}
for (const button of document.querySelectorAll('[data-tab]')) button.onclick = () => { location.hash = button.dataset.tab; };
scene.onchange = () => switchMode(true);
$('envReload').onclick = () => switchMode(true);
$('envRecover').onclick = () => switchMode(true, true);
window.addEventListener('hashchange', () => switchMode());
window.addEventListener('pagehide', event => {
  if (event.persisted) return;
  importId++;
  sceneRequest?.abort();
  previousScene?.dispose();
  for (const state of Object.values(editors)) state.dispose?.();
});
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

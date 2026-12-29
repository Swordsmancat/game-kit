import { $, notify, pressed } from './controls.js';
import { rampPanel } from './ramps.js';
import { isCircuit } from './circuits.js';

export function reviewPanel(state, meta) {
  const { parts, presets = [] } = meta;
  const selector = $('part');
  const circuits = presets.some(isCircuit);
  const showRamps = rampPanel(state, meta);
  const names = new Map(parts.map(({id,label}) => [id,label]));
  let focus = -1, isolated = false, versions = [], owners, targets, selection, choice = 0;

  function pick(index, target) {
    focus = index === 255 ? -1 : index;
    selection = target;
    if (!target && !parts[focus]) isolated = false;
    state.draw(state.displayed);
  }
  selector.onchange = () => pick(parts.findIndex(part => part.id === selector.value),
    targets.find(item => `@${item.id}` === selector.value));
  $('isolate').onclick = () => {
    isolated = !isolated;
    state.draw(state.displayed);
  };
  $('paper').onclick = event => { if (event.target === $('paper') && !state.comparing) pick(-1); };
  $('copyBrief').onclick = async () => {
    const part = selection ?? parts[focus];
    const target = part ? `${part.label} (${part.id})` : '整栋建筑';
    const brief = [
      `方案 B 改稿，${STUDIO_MODEL.name}，目标为${target}。当前查看${$('night').getAttribute('aria-pressed') === 'true' ? '夜晚' : '白天'}，${$('density').value} px/m。`,
      ...(meta.street ? ['使用 pixel:b --clock，按当前供电状态续改；--street 仅用于选稿后另行合成。'] : []),
      $('request').value.trim() || '请给出两个不同方向的改稿，仅调整目标，保留其他部件。',
      ...(selection ? [
        `选区 ${JSON.stringify({ source:meta.source, id:selection.id, label:selection.label, rule:selection.rule })}`,
        '用 pixel:b --select 预览选区，核对后用 --edits 提交 selection.json。',
      ] : ['用 pixel:b --inspect 核对部件，再用 --edits 改稿。']),
      '从以下 --look 续改，核查日夜两档的变化范围，交付对比图、review.json 和可复用配方。',
      JSON.stringify(state.value),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(brief);
      notify('已复制。粘贴到 AI 对话即可。');
    } catch {
      window.prompt('请手动复制改稿单', brief);
    }
  };

  function markVersion(look) {
    const current = JSON.stringify(look);
    for (const version of versions) version.button.setAttribute('aria-pressed', String(version.json === current));
  }
  state.fields.push(look => {
    markVersion(look);
    const next = circuits && look.selections ? presets.map(item => look.selections.find(s => s.id === item.id) ?? item) : look.selections ?? presets;
    if (targets === next) return;
    targets = next;
    owners = undefined;
    if (selection) selection = targets.find(item => item.id === selection.id);
    if (!selection && focus === -1) {
      selection = look.selections?.[0];
      isolated = false;
    }
  });

  function fields(record, keys) {
    if (!record || Object.keys(record).length !== keys.length || !keys.every(k => Object.hasOwn(record, k))) {
      throw new Error(`改稿字段应为 ${keys.join('、')}`);
    }
  }
  state.review = async (data, current = () => true) => {
    if (!['pixel-b/review-v1', 'pixel-b/review-v2'].includes(data?.kind)) throw new Error('无法识别的改稿版本。');
    fields(data, ['kind', 'source', 'base', 'variants']);
    if (data.source !== meta.source) throw new Error('STALE · 此改稿使用了不同的模型或材质配方。');
    if (!Array.isArray(data.variants) || !data.variants.length || data.variants.length > 6) throw new Error('改稿数量应为 1–6。');
    const ids = new Set(['base']);
    for (const variant of data.variants) {
      fields(variant, ['id', 'title', 'look', 'protect', 'changes']);
      if (typeof variant.id !== 'string' || !variant.id || ids.has(variant.id)) throw new Error('稿件 ID 无效或重复。');
      ids.add(variant.id);
      if (!Array.isArray(variant.protect) || !variant.protect.every(id => names.has(id))) throw new Error('保护部件无效。');
      fields(variant.changes, ['day-16', 'day-24', 'night-16', 'night-24']);
      if (data.base?.kind === 'pixel-b/v2' && variant.look?.kind !== 'pixel-b/v2') throw new Error('续改稿不可丢弃原稿选区。');
    }
    const choices = [{title:'本轮原稿', look:data.base}, ...data.variants];
    const next = [];
    for (const [index, {title, look, changes}] of choices.entries()) {
      if (data.kind === 'pixel-b/review-v1' && look?.kind !== 'pixel-b/v1') throw new Error('旧版报告只能包含 v1 配方。');
      if (typeof title !== 'string' || !title) throw new Error('改稿缺少标题。');
      await state.verify(look);
      if (!current()) return;
      const button = document.createElement('button');
      button.textContent = index ? `${index} · ${title}` : title;
      if (index) {
        const keys = new Set();
        for (const view of ['day-16', 'day-24', 'night-16', 'night-24']) {
          const frame = changes?.[view];
          if (!frame || typeof frame !== 'object' || Array.isArray(frame)) throw new Error(`缺少改动记录 ${view}`);
          for (const [id, count] of Object.entries(frame)) {
            if (!names.has(id) || !Number.isSafeInteger(count) || count <= 0) throw new Error(`改动记录无效 ${view} · ${id}`);
            keys.add(id);
          }
        }
        const caption = document.createElement('small');
        caption.textContent = [...keys].map(key => names.get(key)).join('、');
        button.append(caption);
      }
      button.onclick = async () => {
        const id = ++choice, previous = state.value;
        try {
          await state.checkSource();
          if (choice !== id || state.value !== previous || !button.isConnected || state.comparing) return;
          isolated = false;
          state.replace(look);
        } catch (error) { notify(`未切换改稿：${error.message}`); }
      };
      next.push({ button, json:JSON.stringify(look) });
    }
    await state.checkSource();
    if (!current()) return;
    versions = next;
    $('variants').replaceChildren(...versions.map(version => version.button));
    markVersion(state.value);
    $('review').hidden = false;
    $('controls').scrollTop = 0;
  };
  return {
    select:pick,
    get selection() { return selection; },
    get isolated() { return isolated && !state.comparing ? selection?.id ?? focus : -1; },
    show(frame) {
      if (frame.owners !== owners) {
        owners = frame.owners;
        const visible = new Set(owners);
        selector.replaceChildren(new Option('整栋建筑', ''));
        if (targets.length) {
          const group = document.createElement('optgroup');
          group.label = '语义选区';
          for (const {label,id} of targets) group.append(new Option(label, `@${id}`));
          selector.append(group);
        }
        parts.forEach(({label,id}, i) => { if (visible.has(i)) selector.add(new Option(label, id)); });
        if (focus >= 0 && !visible.has(focus)) { focus = -1; isolated = false; }
      }
      const part = parts[focus];
      selector.value = selection ? `@${selection.id}` : part?.id ?? '';
      const mask = frame.masks?.find(item => item.id === selection?.id);
      showRamps(selection, mask);
      $('isolate').disabled = (!selection && !part) || mask?.count === 0;
      pressed('isolate', isolated && !state.comparing && mask?.count !== 0);
      const inactive = $('night').getAttribute('aria-pressed') === 'true' ? '此窗已熄灯，亮灯后可改色' : '仅夜间生效';
      $('pickHint').textContent = state.comparing ? '工具默认配方' : mask?.count === 0 ? `${selection.label} · ${inactive}` :
        mask ? `${selection.label} · ${mask.count} 像素` :
        part ? `${part.label} · ${part.id}　点空白选整栋` : '点建筑选部件 · 点空白选整栋';
    },
  };
}

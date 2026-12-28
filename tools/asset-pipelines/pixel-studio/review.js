import { $, notify, pressed } from './controls.js';

export function reviewPanel(state, meta, validate, redraw) {
  const { parts } = meta;
  const selector = $('part');
  const names = new Map(parts.map(({id,label}) => [id,label]));
  let focus = -1, isolated = false, versions = [];
  function select(index) {
    focus = index === 255 ? -1 : index;
    const part = parts[focus];
    selector.value = part?.id ?? '';
    $('isolate').disabled = !part;
    if (!part) isolated = false;
    pressed('isolate', isolated);
    $('pickHint').textContent = part ? `${part.label} · ${part.id}　点空白选整栋` : '点建筑选部件 · 点空白选整栋';
    redraw();
  }
  selector.onchange = () => select(parts.findIndex(part => part.id === selector.value));
  $('isolate').onclick = () => {
    isolated = !isolated;
    pressed('isolate', isolated);
    redraw();
  };
  $('paper').onclick = event => { if (event.target === $('paper') && !state.comparing) select(-1); };
  $('copyBrief').onclick = async () => {
    const part = parts[focus];
    const target = part ? `${part.label} (${part.id})` : '整栋建筑';
    const brief = [
      `方案 B 改稿：${STUDIO_MODEL.name}，目标：${target}。当前查看：${$('night').getAttribute('aria-pressed') === 'true' ? '夜晚' : '白天'}，${$('density').value} px/m。`,
      $('request').value.trim() || '请给出两个不同方向的改稿，仅调整目标，保留其他部件。',
      '请用 pixel:b 的 --inspect 和 --edits 从以下 --look 续改，核查日夜两档的变化范围，交付对比图、review.json 和可复用配方。',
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
  state.fields.push(markVersion);
  state.review = data => {
    if (data.source !== meta.source) throw new Error('此改稿使用了不同的模型或材质配方。');
    if (!Array.isArray(data.variants) || !data.variants.length || data.variants.length > 6) throw new Error('改稿数量应为 1–6。');
    const choices = [{title:'本轮原稿', look:data.base}, ...data.variants];
    const next = choices.map(({title, look, changes}, index) => {
      validate(look);
      if (typeof title !== 'string') throw new Error('改稿缺少标题。');
      const button = document.createElement('button');
      button.textContent = index ? `${index} · ${title}` : title;
      if (index) {
        const keys = new Set(Object.values(changes).flatMap(frame => Object.keys(frame)));
        const caption = document.createElement('small');
        caption.textContent = [...keys].map(key => names.get(key)).join('、');
        button.append(caption);
      }
      button.onclick = () => { isolated = false; pressed('isolate', false); state.replace(look); };
      return { button, json:JSON.stringify(look) };
    });
    versions = next;
    $('variants').replaceChildren(...versions.map(version => version.button));
    markVersion(state.value);
    $('review').hidden = false;
    $('controls').scrollTop = 0;
  };
  return {
    select,
    get isolated() { return isolated && !state.comparing ? focus : -1; },
    setMap(owners) {
      const visible = new Set(owners);
      selector.options.length = 1;
      parts.forEach(({label,id}, i) => { if (visible.has(i)) selector.add(new Option(label, id)); });
      if (focus >= 0 && !visible.has(focus)) select(-1);
      else selector.value = parts[focus]?.id ?? '';
    },
  };
}

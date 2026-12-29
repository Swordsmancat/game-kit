// A single drag (or color-picker session) is one undo operation. Preview is not a history entry.
export const $ = id => document.getElementById(id);
export const pressed = (id, value) => $(id).setAttribute('aria-pressed', String(value));
export const isHex = color => typeof color === 'string' && /^#[\da-f]{6}$/i.test(color);
let timer;
export function notify(message) {
  $('notice').hidden = false;
  $('notice').textContent = message;
  clearTimeout(timer);
  timer = setTimeout(() => { $('notice').hidden = true; }, 4000);
}

export function editor(defaults, key, validate, refresh) {
  const history = [defaults];
  const fields = [];
  let index = 0, value = defaults;
  const state = {
    defaults, fields, comparing: false, busy: '', size: '',
    get value() { return value; },
    get saved() { return history[index]; },
    get displayed() { return state.comparing ? defaults : value; },
    update() {
      for (const sync of fields) sync(value);
      state.draw(state.displayed);
      refresh();
    },
    edit(next) { value = next; state.update(); },
    commit({ persist = true } = {}) {
      const json = JSON.stringify(value);
      if (json === JSON.stringify(history[index])) return;
      history.splice(++index, Infinity, value);
      if (history.length > 65) { history.shift(); index--; }
      if (persist) state.persist(json);
      else refresh();
    },
    persist(json) {
      try { localStorage.setItem(key, json); }
      catch { notify('浏览器未保存草稿，请导出配方。'); }
      refresh();
    },
    replace(next, options) {
      validate(next);
      state.comparing = false;
      state.edit(next);
      state.commit(options);
    },
    async restore(verify) {
      try {
        const stored = localStorage.getItem(key);
        if (stored) {
          const saved = JSON.parse(stored);
          validate(saved);
          if (verify) await verify(saved);
          value = history[0] = saved;
        }
      } catch (error) { notify(`本地草稿未载入，已使用默认值。${error.message}`); }
    },
    step(delta) {
      if (!history[index + delta]) return;
      state.comparing = false;
      state.edit(history[index += delta]);
      state.persist(JSON.stringify(value));
    },
    buttons() {
      $('undo').disabled = !index;
      $('redo').disabled = index === history.length - 1;
    },
    status(busy, size = state.size) { state.busy = busy; state.size = size; refresh(); },
  };
  return state;
}

// Lighting is nested in offline and woodland looks, flat in classic Pixel World.
export const lightingField = {
  read: (look, key) => (look.lighting ?? look)[key],
  write: (look, key, value) => look.lighting
    ? { ...look, lighting:{ ...look.lighting, [key]:value } }
    : { ...look, [key]:value },
};

export function slider(state, parent, label, key, range, step = .01, unit = '%', binding) {
  const row = document.createElement('label');
  row.className = 'slider';
  const input = document.createElement('input');
  const count = document.createElement('span');
  count.setAttribute('aria-hidden', 'true');
  const [min, max] = range;
  Object.assign(input, { type:'range', min, max, step, id:`${parent}-${key}` });
  input.setAttribute('aria-label', label);
  row.append(label, input, count);
  $(parent).append(row);
  state.fields.push(look => {
    const n = binding ? binding.read(look, key) : look[key];
    if (n === undefined) return;
    input.value = n;
    input.style.setProperty('--at', `${(n-min)/(max-min)*100}%`);
    count.textContent = (unit === '%' ? Math.round(n*100) : n) + unit;
    input.setAttribute('aria-valuetext', count.textContent);
  });
  input.oninput = () => {
    const look = state.value;
    const value = input.valueAsNumber;
    state.edit(binding ? binding.write(look, key, value) : { ...look, [key]:value });
  };
  input.onchange = state.commit;
  return input;
}

export function colorField(state, parent, key, label, read, change) {
  const row = document.createElement('div');
  row.className = 'color';
  const picker = document.createElement('input');
  const hex = document.createElement('input');
  Object.assign(picker, { type:'color', id:key });
  Object.assign(hex, { type:'text', id:`${key}-hex`, maxLength:7, spellcheck:false });
  picker.setAttribute('aria-label', label);
  hex.setAttribute('aria-label', label + ' HEX');
  if (parent === 'tints') {
    const name = document.createElement('label');
    name.htmlFor = key;
    name.textContent = label;
    row.append(name);
  }
  row.append(picker, hex);
  if (parent === 'picked') $(parent).prepend(row);
  else $(parent).append(row);
  state.fields.push(look => { picker.value = hex.value = read(look); });
  picker.oninput = () => change(picker.value);
  picker.onchange = state.commit;
  hex.onkeydown = event => {
    if (event.key === 'Escape') hex.value = picker.value;
    if (event.key === 'Enter' || event.key === 'Escape') hex.blur();
  };
  hex.onchange = () => {
    const color = '#' + hex.value.trim().replace(/^#/, '').toLowerCase();
    if (!isHex(color)) { hex.value = picker.value; notify('请输入六位颜色，例如 #E39B52。'); return; }
    change(color);
    state.commit();
  };
}

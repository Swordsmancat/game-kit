import { controls } from './input';
import { soundboard } from './audio';
import { button, draw, element, showLobby, type Module, type Page } from './lobby';
import { Action, hz, idle, type Input, type Round } from './core/types';
import { fresh, record, replay, type Tape } from './core/tape';

const canvas = element<HTMLCanvasElement>('game'), pads = element('pads');
const home = element<HTMLButtonElement>('home'), pause = element<HTMLButtonElement>('pause');
const retry = element<HTMLButtonElement>('retry'), next = element<HTMLButtonElement>('next');
const overlay = element('overlay'), note = element('note'), reason = element<HTMLTextAreaElement>('reason');
const audio = soundboard(element('audio'));
const choices = [['yes', '愿意'], ['no', '到此为止'], ['unsure', '说不准']] as const;

type Play = { id: string; mod: Module; turns: boolean; tape: Tape; state: Round; index: number; start: string };
export async function start(modules: Record<string, Module>) {
  let page: Page, active: Play | undefined, running = false, lastTime = 0, clock = 0;
  let dirty = false, answer: string | null = null, scroll = 0;
  const input = controls(canvas, pads, () => running,
    () => active?.turns ? 'turn' : active?.id === 'drums' ? 'drums' : 'live', mask => step({ ...idle, mask }),
    mask => (active?.id === 'duel' && mask === Action) || !!active?.mod.view.buttons.some(pad => pad.mask === mask));
  let queue = Promise.resolve(), failed = false;
  const game = (id: string) => page.groups.flatMap(g => g.games).find(g => g.id === id)!;
  function error() {
    failed = true;
    running = false;
    input.clear();
    element('error').hidden = false;
    element('error').textContent = '无法保存。请确认本机服务仍在运行，关闭其他试玩页后刷新以读取上次存档。';
    element('status').textContent = '未同步';
  }
  function send(command: object) {
    element('status').textContent = '保存中';
    queue = queue.then(async () => {
      if (failed) return;
      const body = JSON.stringify({ ...command, build: page.build, revision: page.revision });
      const response = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
        keepalive: body.length < 60000 });
      if (!response.ok) throw Error(`Save failed ${response.status}`);
      page = await response.json();
      element('status').textContent = '已保存';
    }).catch(error);
    return queue;
  }
  function save(status: string) {
    if (!active || !active.tape.changes.length || active.state.end && status !== 'end') return queue;
    const { id, start, index, tape } = active;
    return send({ type: 'save', id, start, index, status, tape: { ...tape, changes: tape.changes.slice() } });
  }
  function renderLobby() {
    if (failed || active) return;
    element('arena').hidden = home.hidden = true;
    element('lobby').hidden = false;
    showLobby(page, modules, open, async (id, value) => {
      await send({ type: 'pick', id, value });
      renderLobby();
    });
  }
  function displayAnswers() {
    element('answers').replaceChildren(...choices.map(([value, text]) => button(text, () => {
      if (!active) return;
      suspend();
      answer = value;
      displayAnswers();
      sendNote();
    }, answer === value)));
  }
  function sendNote() {
    if (!active || note.hidden) return queue;
    dirty = false;
    return send({ type: 'note', id: active.id, answer, comment: reason.value });
  }
  function screen() {
    if (!active) return;
    const { id, mod, state, index, tape } = active;
    const played = game(id).count > 0 || !!tape.changes.length;
    note.hidden = !played;
    retry.disabled = next.disabled = !played;
    pause.disabled = !!state.end;
    pause.textContent = running ? '暂停' : state.frame ? '继续' : '开始';
    element('attempt').textContent = `第 ${index + 1} 局 · ${tape.seed ? '变化局' : '初始局'}`;
    for (const pad of pads.querySelectorAll('button')) pad.disabled = !running;
    overlay.hidden = running;
    if (running) return;
    element('outcome').textContent = state.end?.title ?? (state.frame ? '已暂停' : mod.view.goal);
    element('detail').textContent = state.end?.detail ?? mod.view.controls;
    const actions = state.end ? [button('再试一次', () => restart(false)), button('回大厅', leave)]
      : [button(state.frame ? '继续游戏' : '开始试玩', resume)];
    actions[0]!.className = 'primary';
    element('actions').replaceChildren(...actions);
  }
  let request = 0;
  function stop() { running = false; cancelAnimationFrame(request); input.clear(); }
  function suspend() {
    if (!running) return;
    stop();
    save('pause');
    screen();
  }
  function resume() {
    if (!active || active.state.end || failed || running) return;
    audio.enable();
    if (dirty) sendNote();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    running = true;
    clock = 0;
    lastTime = performance.now();
    if (!active.turns) request = requestAnimationFrame(tick);
    screen();
  }
  function load(id: string, how: 'open' | 'retry' | 'new') {
    const entry = game(id), mod = modules[id]!;
    const turns = !!page.groups.find(g => g.games.includes(entry))!.optional;
    const pending = how === 'open' ? entry.pending : null;
    const tape = pending ? structuredClone(pending.tape) : fresh(how === 'new' && entry.count ? 1 - entry.seed : entry.seed);
    const state = pending ? replay(mod.rules, tape, turns)!.state : mod.rules.init(tape.seed);
    const start = pending ? pending.start : !entry.count ? 'first' : how === 'new' ? 'new' : 'retry';
    active = { id, mod, tape, state, turns, index: entry.count - Number(!!pending), start };
    dirty = false;
    answer = entry.answer;
    reason.value = entry.comment;
    displayAnswers();
    element('title').textContent = entry.name;
    element('genre').textContent = entry.genre;
    element('controls').textContent = mod.view.controls;
    element('goal').textContent = mod.view.goal;
    pads.replaceChildren(...mod.view.buttons.map(({ mask, label }) => {
      const b = document.createElement('button');
      b.dataset.mask = String(mask);
      b.textContent = label;
      return b;
    }));
    draw(canvas, mod.view, state);
    screen();
  }
  function open(id: string) {
    scroll = window.scrollY;
    element('lobby').hidden = true;
    element('arena').hidden = home.hidden = false;
    load(id, 'open');
    window.scrollTo(0, 0);
  }
  async function restart(change: boolean) {
    const previous = active;
    if (!previous) return;
    suspend();
    if (dirty) sendNote();
    await queue;
    if (previous !== active || failed) return;
    load(previous.id, change ? 'new' : 'retry');
    resume();
  }
  async function leave() {
    if (!active) return;
    stop();
    save('home');
    if (dirty) sendNote();
    active = undefined;
    await queue;
    renderLobby();
    window.scrollTo(0, scroll);
  }
  function step(sample: Input) {
    if (!active || !running) return;
    const p = active;
    const state = p.mod.rules.step(p.state, sample);
    if (state.frame === p.state.frame) return;
    record(p.tape, sample, p.turns);
    p.state = state;
    audio.play(state.sound);
    const first = p.tape.changes.length === 1 && p.tape.changes[0]![0] === state.frame - 1;
    if (state.end) {
      stop();
      save('end');
      screen();
    } else if (p.turns || first || state.frame % (3 * hz) === 0) {
      save('active');
      if (first) screen();
    }
    if (p.turns) draw(canvas, p.mod.view, state);
  }
  function tick(now: number) {
    if (running && active && !active.turns) {
      clock += Math.max(0, Math.min(100, now - lastTime)) * hz;
      lastTime = now;
      if (clock >= 1000) {
        while (clock >= 1000 && running) { clock -= 1000; step(input.read()); }
        draw(canvas, active.mod.view, active.state);
      }
    }
    if (running) request = requestAnimationFrame(tick);
  }
  home.onclick = leave;
  retry.onclick = () => restart(false);
  next.onclick = () => restart(true);
  pause.onclick = () => running ? suspend() : resume();
  reason.onfocus = suspend;
  reason.oninput = () => { dirty = true; };
  element('saveNote').onclick = () => { suspend(); sendNote(); };
  document.addEventListener('keydown', e => {
    if (!active || e.repeat || e.target === reason) return;
    if (e.code === 'Escape') running ? suspend() : resume();
    if (!running && (e.code === 'Enter' || e.code === 'Space') && e.target === document.body) {
      e.preventDefault();
      resume();
    }
  });
  window.addEventListener('blur', suspend);
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); });
  window.addEventListener('pagehide', () => { suspend(); if (dirty) sendNote(); });
  try {
    const response = await fetch('/api');
    if (!response.ok) throw Error('Local server unavailable');
    page = await response.json();
    element('status').textContent = '本机自动保存';
    renderLobby();
  } catch (cause) { error(); throw cause; }
}

import { controls } from '../v33/input';
import { button, draw, element, type Module } from '../v33/lobby';
import { soundboard } from '../v33/audio';
import { Action, hz, type Round } from '../v33/core/types';
import { fresh, record, type Tape } from '../v33/core/tape';
import { view as swarm } from '../v33/swarm/view';
import { view as duel } from '../v33/duel/view';
import { views as survival } from './survival/views';
import { views as rhythm } from './rhythm/views';
import { games, replay } from './core/table';
import { musical } from './core/score';
import { ensemble } from './music';
import { showLobby } from './lobby';
import { connect } from './store';

const views = { swarm, duel, ...survival, ...rhythm };
const modules: Record<string, Module> = {};
for (const id of Object.keys(games) as (keyof typeof games)[]) modules[id] = { rules: games[id], view: views[id] };
const canvas = element<HTMLCanvasElement>('game'), pads = element('pads');
const home = element<HTMLButtonElement>('home'), pause = element<HTMLButtonElement>('pause');
const retry = element<HTMLButtonElement>('retry'), change = element<HTMLButtonElement>('next');
const overlay = element('overlay'), note = element('note'), reason = element<HTMLTextAreaElement>('reason');
const toggle = element<HTMLButtonElement>('audio'), fx = soundboard(toggle), music = ensemble(toggle);
const choices = [['yes', '愿意'], ['no', '到此为止'], ['unsure', '说不准']] as const;
type Play = { id: string; mod: Module; tape: Tape; state: Round; index: number; start: string };

async function start() {
  let active: Play | undefined, running = false, switching = false, request = 0;
  let dirty = false, answer: string | null = null, scroll = 0, previousTime = 0, remainder = 0;
  const input = controls(canvas, pads, () => running, () => active && musical(active.id) ? 'drums' : 'live',
    () => { throw Error('Unexpected turn input'); },
    mask => active?.id === 'duel' && mask === Action || !!active?.mod.view.buttons.some(b => b.mask === mask));
  function stop() {
    running = false;
    input.clear();
    cancelAnimationFrame(request);
    music.stop();
  }
  const connection = await connect(stop);
  if (!connection) return;
  const store = connection;
  function lobby() {
    if (active || store.failed) return;
    element('arena').hidden = home.hidden = true;
    element('lobby').hidden = false;
    showLobby(store.page, modules, open, async vote => { await store.send(vote); lobby(); });
  }
  function save(status: string) {
    if (!active?.tape.changes.length || active.state.end && status !== 'end') return;
    const { id, start, index, tape } = active;
    // Commands can wait behind earlier requests. Only the append-only array needs a snapshot.
    store.send({ type: 'save', id, start, index, status, tape: { ...tape, changes: tape.changes.slice() } });
  }
  function saveNote() {
    if (!active || note.hidden || !dirty) return;
    dirty = false;
    store.send({ type: 'note', id: active.id, answer, comment: reason.value });
  }
  function answers() {
    element('answers').replaceChildren(...choices.map(([value, text]) => button(text, () => {
      suspend();
      answer = value;
      dirty = true;
      answers();
      saveNote();
    }, answer === value)));
  }
  function panel() {
    if (!active) return;
    const { id, mod, state, tape, index } = active;
    const played = !!(store.game(id).count || tape.changes.length);
    note.hidden = retry.disabled = change.disabled = !played;
    pause.disabled = !!state.end;
    pause.textContent = running ? '暂停' : state.frame ? '继续' : '开始';
    element('attempt').textContent = `第 ${index + 1} 局 · ${tape.seed ? '变化局' : '初始局'}`;
    for (const pad of pads.querySelectorAll('button')) pad.disabled = !running;
    overlay.hidden = running;
    if (running) return;
    element('outcome').textContent = state.end?.title ?? (state.frame ? '已暂停' : mod.view.goal);
    element('detail').textContent = state.end?.detail ?? mod.view.controls;
    const actions = state.end ? [button('原局再玩', () => restart(false)), button('换一局', () => restart(true)), button('回大厅', leave)]
      : [button(state.frame ? '继续游戏' : '开始试玩', resume)];
    if (!state.end) actions[0]!.className = 'primary';
    element('actions').replaceChildren(...actions);
  }
  function suspend() {
    if (!running) return;
    stop();
    save('pause');
    panel();
  }
  function resume() {
    if (!active || running || active.state.end || switching || store.failed) return;
    saveNote();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (musical(active.id)) music.start(active.id, active.state.frame);
    else fx.enable();
    running = true;
    previousTime = performance.now();
    remainder = 0;
    request = requestAnimationFrame(tick);
    panel();
  }
  function load(id: string, how: 'open' | 'retry' | 'new') {
    const entry = store.game(id), mod = modules[id]!;
    const pending = how === 'open' ? entry.pending : null;
    const tape = pending?.tape ?? fresh(how === 'new' && entry.count ? 1 - entry.seed : entry.seed);
    const state = pending ? replay(mod.rules, tape)!.state : mod.rules.init(tape.seed);
    const start = pending ? pending.start : !entry.count ? 'first' : how === 'new' ? 'new' : 'retry';
    active = { id, mod, tape, state, index: entry.count - Number(!!pending), start };
    dirty = false;
    answer = entry.answer;
    reason.value = entry.comment;
    answers();
    element('title').textContent = entry.name;
    element('genre').textContent = musical(id) ? `${entry.genre} · 120 BPM` : entry.genre;
    element('goal').textContent = mod.view.goal;
    element('controls').textContent = mod.view.controls;
    pads.replaceChildren(...mod.view.buttons.map(({ mask, label }) => {
      const pad = document.createElement('button');
      pad.dataset.mask = String(mask);
      pad.textContent = label;
      return pad;
    }));
    draw(canvas, mod.view, state);
    panel();
  }
  function open(id: string) {
    if (switching) return;
    scroll = window.scrollY;
    element('lobby').hidden = true;
    element('arena').hidden = home.hidden = false;
    load(id, 'open');
    window.scrollTo(0, 0);
  }
  async function restart(variant: boolean) {
    if (!active || switching) return;
    switching = true;
    suspend();
    saveNote();
    await store.flush();
    switching = false;
    if (store.failed) return;
    load(active.id, variant ? 'new' : 'retry');
    resume();
  }
  async function leave() {
    if (!active || switching) return;
    switching = true;
    stop();
    save('home');
    saveNote();
    active = undefined;
    await store.flush();
    switching = false;
    lobby();
    window.scrollTo(0, scroll);
  }
  function tick(now: number) {
    if (!running || !active) return;
    const p = active;
    remainder += Math.max(0, Math.min(100, now - previousTime)) * hz;
    previousTime = now;
    const frames = Math.floor(remainder / 1000);
    remainder -= 1000 * frames;
    const start = p.state.frame, target = music.target(p.state, start + frames);
    while (running && p.state.frame < target) {
      const sample = input.read();
      const first = !p.tape.changes.length && !!sample.mask;
      record(p.tape, sample, false);
      p.state = p.mod.rules.step(p.state, sample);
      if (musical(p.id)) music.accent(p.state);
      else fx.play(p.state.sound);
      if (p.state.end) {
        running = false;
        input.clear();
        save('end');
        panel();
      } else if (first || p.state.frame % (hz * 3) === 0) {
        save('active');
        if (first) panel();
      }
    }
    if (p.state.frame !== start) draw(canvas, p.mod.view, p.state);
    if (running) request = requestAnimationFrame(tick);
  }
  home.onclick = leave;
  retry.onclick = () => restart(false);
  change.onclick = () => restart(true);
  pause.onclick = () => running ? suspend() : resume();
  reason.onfocus = suspend;
  reason.oninput = () => { dirty = true; };
  element('saveNote').onclick = () => { suspend(); saveNote(); };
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
  window.addEventListener('pagehide', () => { suspend(); saveNote(); });
  lobby();
}
void start();

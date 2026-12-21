import { Left, Right, opening, type Input, type Rules } from '../../../v33/core/types';
import {
  accent, action, barStart, close, counters, eighth, feats, finish, first, maxHp, mirrorPower,
  pitchAt, targets, tolerance, type Mode, type State,
} from './score';

export type { State } from './score';

function init(mode: Mode, seed: number): State {
  return {
    ...opening, mode, seed: seed & 1, hp: maxHp, enemy: targets[mode], prev: 0, bar: 0,
    played: 0, errors: 0, phrase: 0, previousPhrase: 0, notes: 0, guards: 0, broken: false,
    metrics: { ...counters }, tone: null, pitch: 62, contact: null, contactAt: -60,
    message: '', messageAt: -60, fault: false,
  };
}

function tell(s: State, text: string, fault = false) {
  s.messageAt = s.frame;
  s.message = text;
  s.fault = fault;
}

function ring(s: State, tone: NonNullable<State['tone']>, pitch: number) {
  s.contactAt = s.frame;
  s.contact = s.tone = tone;
  s.pitch = pitch;
}

function damage(s: State, amount: number) {
  const dealt = Math.min(amount, s.enemy);
  s.enemy -= dealt;
  s.metrics.damage += dealt;
  s.score += dealt * 100;
  return dealt;
}

function fault(s: State, slot: number, text: string, hurt: boolean) {
  s.broken = true;
  s.errors |= 1 << slot;
  if (hurt) {
    s.hp--;
    s.metrics.hurt++;
    ring(s, 'hurt', pitchAt(s, slot));
  }
  tell(s, text, true);
}

function contact(s: State, slot: number, tap: number, delta: number) {
  const bit = 1 << slot;
  const need = action(s, s.bar, slot);
  if ((s.played | s.errors) & bit) {
    s.metrics.extra++;
    if (!(s.errors & bit)) fault(s, slot, '多按了', true);
    return;
  }
  const counter = s.mode === 'beat' && need === Right;
  const open = !s.broken && s.guards > 0;
  if (counter && !open) {
    // A broken chain leaves no punish window. Waiting it out isn't another miss.
    if (tap) {
      s.metrics.wrong++;
      tell(s, '没防全', true);
    }
    s.errors |= bit;
    s.guards = 0;
    s.broken = false;
    return;
  }
  if (counter) s.metrics.openings++;
  if (tap !== need || Math.abs(delta) > tolerance) {
    if (!tap) s.metrics.missed++;
    else if (!need) s.metrics.extra++;
    else s.metrics.wrong++;
    if (counter) s.metrics.lostOpenings++;
    if (s.mode === 'mirror' && need === Left) s.metrics.echoMisses++;
    const text = !tap ? (need === Left ? '漏防' : counter ? '错过反击' : '漏攻')
      : Math.abs(delta) > tolerance ? (delta < 0 ? '太早' : '太晚')
      : tap === (Left | Right) ? '只点一边' : !need ? '空拍要停'
      : need === Left ? '该防' : '该攻';
    fault(s, slot, text, need === Left || !need || tap === (Left | Right));
  } else {
    const exact = Math.abs(delta) <= 2;
    const timing = exact ? '准拍' : delta < 0 ? '稍早' : '稍晚';
    if (exact) s.metrics.perfect++;
    else if (delta < 0) s.metrics.early++;
    else s.metrics.late++;
    s.played |= bit;
    s.hits++;
    s.score += exact ? 20 : 10;
    ring(s, need === Left ? 'guard' : 'strike', pitchAt(s, slot));
    if (need === Left) {
      s.metrics.guards++;
      s.guards++;
      if (s.mode === 'reply') s.phrase |= bit;
      tell(s, `${timing} 防`);
    } else {
      s.metrics.strikes++;
      if (counter) {
        damage(s, 1);
        s.special++;
        tell(s, `${timing} 反击`);
      } else {
        if (s.mode === 'mirror') {
          s.phrase |= bit;
          s.notes++;
          s.metrics.authoredNotes++;
        }
        tell(s, `${timing} ${s.mode === 'mirror' ? `第${s.notes}刀` : '攻'}`);
      }
    }
  }
  if (counter) {
    s.guards = 0;
    s.broken = false;
  }
}

function resolve(s: State) {
  if (s.mode === 'beat') return;
  if (!(s.bar % 2)) {
    if (s.mode === 'reply') {
      if (!s.broken) s.metrics.callsGuarded++;
      s.broken = !s.guards;
      tell(s, s.broken ? '没接住来刀' : '原拍回击', s.broken);
    } else if (s.notes) {
      s.metrics.authored++;
      s.metrics.longestPhrase = Math.max(s.metrics.longestPhrase, s.notes);
      if (s.phrase === s.previousPhrase) s.metrics.repeats++;
    }
    return;
  }
  if (s.mode === 'reply') {
    if (s.broken) {
      tell(s, '下句再来', true);
      return;
    }
    s.metrics.answers++;
    s.special++;
    damage(s, 1);
    tell(s, '答对！破招');
  } else {
    if (s.broken || s.notes < 2 || s.notes === 8) {
      tell(s, s.broken ? '镜招未破' : s.notes === 8 ? '至少留一格' : '至少编两刀', true);
      return;
    }
    s.special++;
    const power = mirrorPower(s);
    if (!power) {
      tell(s, '同谱被识破', true);
      return;
    }
    if (s.phrase & (1 << accent(s))) s.metrics.accents++;
    const dealt = damage(s, power);
    tell(s, `全接！破镜 −${dealt}`);
  }
  ring(s, 'finish', 72);
}

function nextBar(s: State) {
  s.bar++;
  s.played = s.errors = s.guards = 0;
  if (s.mode === 'beat' || !(s.bar % 2)) {
    s.previousPhrase = s.phrase;
    s.phrase = s.notes = 0;
    s.broken = false;
  }
}

function step(state: State, input: Input): State {
  if (state.end) return state;
  const frame = state.frame + 1;
  const keys = input.mask & (Left | Right);
  const tap = keys & ~state.prev;
  const s: State = { ...state, frame, prev: keys, tone: null };
  if (frame < first - tolerance) {
    if (tap && frame === first - close) tell(s, '太早', true);
    return s;
  }
  if (frame === barStart(s.bar + 1) - close) nextBar(s);
  const age = frame - barStart(s.bar);
  const slot = Math.floor((age + close) / eighth);
  const delta = age - slot * eighth;
  const author = s.mode === 'mirror' && !(s.bar % 2);
  const missed = delta === close && !author && !((s.played | s.errors) & (1 << slot)) && action(s, s.bar, slot);
  const last = slot === 7 && delta === close;
  if (tap || missed || last) {
    s.metrics = { ...state.metrics };
    if (tap || missed) contact(s, slot, tap, delta);
    if (last) resolve(s);
  }
  if (!s.hp || !s.enemy || frame === finish) {
    const won = !s.enemy;
    s.end = {
      won, title: won ? '击倒对手' : s.hp ? '乐曲终了' : '被对手击倒',
      detail: `${feats[s.mode]} ${s.special} 次，准拍 ${s.metrics.perfect} 次，对手剩余 ${s.enemy} 体力`,
    };
    if (won && s.mode === 'beat') s.tone = 'finish';
  }
  return s;
}

function rules(mode: Mode): Rules<State> {
  return { init: seed => init(mode, seed), step };
}

export const games: Record<Mode, Rules<State>> = { beat: rules('beat'), reply: rules('reply'), mirror: rules('mirror') };

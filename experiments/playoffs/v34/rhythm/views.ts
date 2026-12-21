import { Left, Right } from '../../v33/core/types';
import { label, palette as p, type View } from '../../v33/view';
import { arena } from './arena';
import {
  accent, action, bars, barStart, close, eighth, feats, finish, first, maxHp, mirrorPower,
  quarter, targets, tolerance, type Mode, type State,
} from './core/score';

type Canvas = CanvasRenderingContext2D;
const foes = { beat: '赤鬼', reply: '听潮客', mirror: '镜中人' };
const countIn = { beat: '逐刀接住，见攻反击', reply: '左防记拍，右攻复述', mirror: '先编两刀以上，再接自己的刀' };
const guard = p.mint, attack = p.gold;

function health(c: Canvas, s: State, foe: boolean) {
  const value = foe ? s.enemy : s.hp;
  const total = foe ? targets[s.mode] : maxHp;
  const x = foe ? 475 : 20;
  const color = foe ? s.mode === 'mirror' ? p.violet : p.hot : guard;
  label(c, foe ? foes[s.mode] : '我方', x, 23, 23, color, 'left');
  label(c, `${value} / ${total}`, x + 305, 23, 22, p.ink, 'right');
  c.fillStyle = p.line;
  c.fillRect(x, 41, 305, 12);
  const w = 305 * value / total;
  c.fillStyle = color;
  c.fillRect(x + (foe ? 305 - w : 0), 41, w, 12);
}

function hidden(s: State, bar: number) {
  return s.mode === 'reply' && bar % 2 === 1;
}

function composing(s: State, bar: number) {
  return s.mode === 'mirror' && bar % 2 === 0;
}

function cueText(s: State, cue: number) {
  if (s.frame < first - quarter) return countIn[s.mode];
  if (s.mode === 'beat') {
    if (cue === Left) return s.guards ? '连刀！再防' : '来刀，左防';
    if (cue === Right) return s.broken ? '破绽已失' : '破绽！右攻';
    return '收刀，等下一拍';
  }
  if (s.mode === 'reply') return s.bar % 2 ? '右攻复述，空拍停手' : '左防来刀，记住节奏';
  if (!(s.bar % 2)) return '右攻编刀，亮格多伤 1';
  if (!s.notes) return '无刀可接';
  if (s.notes < 2 || s.notes === 8) return '下句编 2 到 7 刀';
  if (s.phrase === s.previousPhrase) return '同谱无伤，换个节奏';
  return s.broken ? '接完余刀，保住体力' : `左防全接，破镜 −${mirrorPower(s)}`;
}

function cueBar(c: Canvas, s: State, age: number, pulse: number) {
  // The answer bar has only a clock. Never wind up a fighter, reveal the next
  // strike or highlight a control from the concealed score.
  let cue = 0, lead = 0;
  if (!hidden(s, s.bar) && !composing(s, s.bar)) {
    for (let i = 0; i < 8; i++) {
      if (((s.played | s.errors) & (1 << i)) || i * eighth < age - tolerance) continue;
      cue = action(s, s.bar, i);
      if (cue) {
        lead = Math.max(0, i * eighth - age);
        break;
      }
    }
  }
  arena(c, s, pulse, cue, lead);
  const intro = s.frame < first - quarter;
  const color = intro ? p.ink : cue === Left || (s.mode === 'mirror' && s.bar % 2) ? guard : attack;
  label(c, cueText(s, cue), 400, 85, 28, color);
  if (intro) {
    const count = 4 - Math.floor(Math.max(0, s.frame - 1) / quarter);
    label(c, `预备  ${count}`, 400, 121, 24 + 4 * pulse, p.gold);
  } else if (s.frame - s.messageAt < 24) {
    label(c, s.message, 400, 121, 25, s.fault ? p.hot : p.ink);
  } else if (s.frame < first - tolerance) {
    label(c, '预备  1', 400, 121, 26, p.gold);
  }
  return cue;
}

function symbol(c: Canvas, x: number, color: string, text: string, small: boolean) {
  c.fillStyle = color;
  c.beginPath();
  if (text === '防') {
    c.moveTo(x - 26, 295);
    c.lineTo(x + 26, 295);
    c.lineTo(x + 24, 331);
    c.lineTo(x, 345);
    c.lineTo(x - 24, 331);
  } else {
    c.moveTo(x, 288);
    c.lineTo(x + 31, 319);
    c.lineTo(x, 350);
    c.lineTo(x - 31, 319);
  }
  c.fill();
  label(c, text, x, 319, small ? 21 : 26, p.bg);
}

function cell(c: Canvas, s: State, bar: number, i: number, x: number, age: number) {
  const preview = bar !== s.bar;
  const bit = 1 << i, elapsed = age - i * eighth;
  const ok = !preview && (s.played & bit);
  const error = !preview && (s.errors & bit);
  const past = !preview && elapsed > tolerance;
  const current = !preview && Math.abs(elapsed) <= tolerance;
  const writing = composing(s, bar);
  const secret = hidden(s, bar);
  const lit = writing && i === accent(s, bar);
  c.fillStyle = current ? '#425672' : lit ? '#705420' : i % 2 ? '#19263a' : '#22344c';
  c.fillRect(x - 33, 282, 66, 74);
  if (error) symbol(c, x, p.hot, '失', preview);
  else if (ok) symbol(c, x, p.ink, '中', preview);
  else if (past) label(c, '−', x, 319, 25, p.muted);
  else if (secret) label(c, '?', x, 319, 30, attack);
  else if (writing) {
    label(c, lit ? '+1' : '＋', x, 319, 27, lit ? p.gold : p.muted);
    if (!preview && (s.previousPhrase & bit)) {
      c.fillStyle = p.violet;
      c.fillRect(x - 12, 346, 24, 5);
    }
  } else {
    const target = action(s, bar, i);
    if (target) symbol(c, x, target === Left ? guard : attack, target === Left ? '防' : '攻', preview);
    else label(c, '−', x, 319, 25, p.muted);
  }
  if (!preview) label(c, i % 2 ? '·' : `${1 + i / 2}`, x, 372, i % 2 ? 28 : 21, current ? p.gold : p.muted);
}

function track(c: Canvas, s: State, age: number) {
  const step = 76;
  for (let i = 0; i < 8; i++) cell(c, s, s.bar, i, 50 + step * i, age);
  c.fillStyle = p.line;
  c.fillRect(633, 281, 4, 76);
  if (s.bar + 1 < bars) {
    c.globalAlpha = .77;
    for (let i = 0; i < 2; i++) cell(c, s, s.bar + 1, i, 680 + i * 73, age);
    c.globalAlpha = 1;
    const next = s.mode === 'beat' ? '下节' : s.mode === 'reply' ? s.bar % 2 ? '听刀' : '回答' : s.bar % 2 ? '编刀' : '接刀';
    label(c, `→ ${next}`, 714, 372, 20, p.muted);
  } else label(c, '尾声', 715, 318, 24, p.gold);
  // A continuous playhead crosses each cell centre at the exact contact frame.
  if (age >= -close) {
    const x = 50 + step * age / eighth;
    c.fillStyle = p.gold;
    c.beginPath();
    c.moveTo(x - 11, 267);
    c.lineTo(x + 11, 267);
    c.lineTo(x, 282);
    c.fill();
    c.fillRect(x - 2, 282, 4, 10);
    c.fillRect(x - 2, 346, 4, 12);
  }
}

function pad(c: Canvas, s: State, left: boolean, cue: number, pulse: number) {
  const ask = left ? Left : Right;
  const color = left ? guard : attack;
  const active = s.mode === 'beat' ? cue === ask && (left || !s.broken)
    : left !== (hidden(s, s.bar) || composing(s, s.bar));
  const x = left ? 12 : 406;
  c.fillStyle = active ? color : p.line;
  c.fillRect(x, 392, 382, 50);
  c.fillStyle = active || s.prev & ask ? p.ink : p.muted;
  c.fillRect(x, 392, s.prev & ask ? 382 : 382 * pulse, 5);
  const text = left ? '← 左防' : '右攻 →';
  label(c, text, x + 191, 419, 26, active ? p.bg : p.ink);
}

function draw(c: Canvas, s: State) {
  const pulse = 1 - Math.min(1, Math.max(0, s.frame - 1) % quarter / 12);
  const age = s.frame - barStart(s.bar);
  c.save();
  c.fillStyle = p.bg;
  c.fillRect(0, 0, 800, 450);
  health(c, s, false);
  health(c, s, true);
  label(c, `${Math.ceil((finish - s.frame) / 60)}s`, 400, 20, 25);
  label(c, `${feats[s.mode]} ${s.special}`, 400, 46, 20, p.gold);
  const cue = cueBar(c, s, age, pulse);
  track(c, s, age);
  pad(c, s, true, cue, pulse);
  pad(c, s, false, cue, pulse);
  c.restore();
}

const buttons = [{ mask: Left, label: '← 左防' }, { mask: Right, label: '右攻 →' }];
export const views: Record<Mode, View<State>> = {
  beat: {
    goal: `逐刀防完，在破绽拍反击 ${targets.beat} 次。`,
    controls: '金针到格心时点左防或右攻。连刀要逐次点防，横杠处停手。', buttons, draw,
  },
  reply: {
    goal: `防住来刀，照原节奏回击，答对 ${targets.reply} 句。`,
    controls: '先左防至少一刀，记住整句。问号处凭记忆右攻，空拍不能按。', buttons, draw,
  },
  mirror: {
    goal: `编刀再全防，打掉镜中人 ${targets.mirror} 体力。`,
    controls: '右攻编 2 到 7 刀，左防全接才算伤害。亮格多伤 1，照抄上一句紫线无伤。', buttons, draw,
  },
};

import { palette, type View } from './view';
import type { Round, Rules } from './core/types';
import type { Tape } from './core/tape';

export type Module = { rules: Rules; view: View };
export type Game = { id: string; name: string; genre: string; count: number; seed: number; comment: string;
  answer: string | null; pending: { tape: Tape; start: string } | null; latest?: { end: { won: boolean } | null } };
type Group = { id: string; name: string; games: Game[]; pick: string | null; optional?: boolean; paper?: string };
export type Page = { revision: number; build: string; groups: Group[] };
export const element = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export function button(text: string, action: () => void, selected?: boolean) {
  const b = document.createElement('button');
  b.textContent = text;
  b.onclick = action;
  if (selected !== undefined) b.setAttribute('aria-pressed', String(selected));
  return b;
}
export function draw(canvas: HTMLCanvasElement, view: View, state: Round) {
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, 800, 450);
  view.draw(ctx, state);
  ctx.restore();
}

export function showLobby(page: Page, modules: Record<string, Module>, open: (id: string) => void,
    pick: (id: string, selection: string) => void) {
  const groups = element('groups');
  const expanded = groups.querySelector('details')?.open;
  groups.replaceChildren();
  const live = page.groups.filter(g => !g.optional).flatMap(g => g.games);
  element('count').textContent = `已玩 ${live.filter(g => g.count).length} / ${live.length}`;
  for (const [index, group] of page.groups.entries()) {
    const section = document.createElement('section');
    const done = group.games.every(g => g.count);
    section.innerHTML = `<div class="row"><h2><span class="number">0${index + 1}</span>${group.name}</h2>
      <p>${done ? '可以选出最想留下的一款' : '三款都试过后可选偏好'}</p></div><div class="grid"></div>`;
    for (const game of group.games) {
      const tile = button('', () => open(game.id));
      tile.className = 'tile';
      tile.dataset.game = game.id;
      const status = !game.count ? '试玩 ›' : game.pending ? '继续 ›' : game.latest?.end?.won ? '已过关' : '再来 ›';
      tile.innerHTML = `<canvas width="800" height="450" aria-hidden="true"></canvas><div class="meta"><strong>${game.name}</strong>
        <span class="tag">${game.genre}</span><span class="progress">${game.answer ? '已评 · ' : ''}${status}</span></div>`;
      const mod = modules[game.id]!;
      draw(tile.querySelector('canvas')!, mod.view, mod.rules.init(0));
      section.querySelector('.grid')!.append(tile);
    }
    if (done) {
      const box = document.createElement('div');
      box.className = 'pick';
      box.innerHTML = '<label>最想留下哪款？</label>';
      for (const option of [...group.games, { id: 'tie', name: '并列' }, { id: 'none', name: '都不留' }]) {
        const b = button(option.name, () => pick(group.id, option.id), group.pick === option.id);
        b.dataset.pick = option.id;
        box.append(b);
      }
      if (group.paper) {
        const result = document.createElement('p');
        result.textContent = `上轮纸面选中的是《${group.games.find(g => g.id === group.paper)!.name}》。`;
        box.append(result);
      }
      section.append(box);
    }
    if (group.optional) {
      const fold = document.createElement('details');
      fold.open = expanded ?? false;
      fold.innerHTML = '<summary>可选试玩 · 上轮雪橇的三种玩法</summary>';
      fold.append(section);
      groups.append(fold);
    } else groups.append(section);
  }
}

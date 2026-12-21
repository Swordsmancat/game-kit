import { button, draw, element, type Game, type Module } from '../v33/lobby';

export type Choice = 'pick' | 'idea';
export type Group = { id: string; name: string; games: Game[]; pick: string | null; idea: string | null };
export type Page = { build: string; revision: number; groups: Group[] };
export type Selection = { type: Choice; id: string; value: string };
const captions: Record<string, string> = {
  swarm: '捡起结晶，选出自己的火力组合。', lure: '穿过红圈聚怪，把落雷留给追兵。',
  herd: '带着灵魂队伍转弯，照看身后。', surge: '攒着火力，还是贴近了引爆？',
  duel: '看对手起手，接住再还一刀。', beat: '跟着鼓点，见招拆招。',
  reply: '记住刚才那句，用刀打回去。', mirror: '先出招，再接下自己的节奏。',
};
function tile(game: Game, mod: Module, open: (id: string) => void) {
  const b = button('', () => open(game.id));
  b.className = 'tile';
  b.dataset.game = game.id;
  const state = game.pending ? '继续' : game.latest?.end?.won ? '已通关' : game.count ? '再来' : '试玩 ›';
  const status = `${game.answer || game.comment ? '已评 · ' : ''}${state}`;
  b.innerHTML = `<canvas width="800" height="450" aria-hidden="true"></canvas>
    <div class="meta"><strong>${game.name}</strong><span class="tag${game.genre === '原版' ? ' baseline' : ''}">${game.genre}</span>
    <span class="progress">${status}</span></div><span class="caption">${captions[game.id]}</span>`;
  draw(b.querySelector('canvas')!, mod.view, mod.rules.init(0));
  return b;
}
function ballot(group: Group, type: Choice, vote: (data: Selection) => void) {
  const box = document.createElement('div');
  box.className = 'pick';
  box.dataset.question = type;
  const question = type === 'pick' ? '现在最想再玩哪款？' : '哪个点子最值得继续做？';
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', question);
  box.innerHTML = `<label>${question}</label>`;
  const none = type === 'pick' ? '都不想玩' : '都不留';
  for (const item of [...group.games, { id: 'tie', name: '并列' }, { id: 'none', name: none }]) {
    const b = button(item.name, () => vote({ type, id: group.id, value: item.id }), group[type] === item.id);
    b.dataset.pick = item.id;
    box.append(b);
  }
  return box;
}
export function showLobby(page: Page, modules: Record<string, Module>, open: (id: string) => void,
    vote: (data: Selection) => void) {
  const groups = element('groups'), all = page.groups.flatMap(g => g.games);
  element('count').textContent = `已玩 ${all.filter(g => g.count).length} / ${all.length}`;
  groups.replaceChildren();
  for (const [i, group] of page.groups.entries()) {
    const remaining = group.games.filter(g => !g.count).length;
    const section = document.createElement('section');
    section.dataset.group = group.id;
    const hint = remaining ? `再试 ${remaining} 款可投票` : '两题可分开选，随时可改';
    section.innerHTML = `<div class="row"><h2><span class="number">0${i + 1}</span>${group.name}</h2><p>${hint}</p></div><div class="grid"></div>`;
    const grid = section.querySelector('.grid')!;
    for (const game of group.games) grid.append(tile(game, modules[game.id]!, open));
    if (!remaining) section.append(ballot(group, 'pick', vote), ballot(group, 'idea', vote));
    groups.append(section);
  }
}

import type { Stage } from '../../contract';
import { cells } from '../../../entries/61d96e9cf3/src/core/game';
import { makeRules, type Layout, type State } from './core/game';
import { lesson } from './core/lesson';
import { render } from './view';

function night(layout: Layout, title: string, change: string, solution: readonly string[], welcome = ''): Stage<State> {
  return {
    title, goal: `接完 ${layout.guests.length - layout.residents.length} 位客人，天亮时至少 ${layout.target} 位安睡。`,
    change, solution, rules: makeRules(layout), lesson, render: s => render(s, welcome),
    gesture: move => move.slice(move.lastIndexOf('-') + 1),
  };
}

export const stages: Stage<State>[] = [
  night({
    beds: [1, 4, 5, 6, 9], residents: [1, 9], target: 3,
    guests: ['rabbit', 'rabbit', 'fox', 'rabbit'],
  }, '一床绒被', '两只小兔隔窝相望，狐狸只有一条尾巴。把尾巴留在它们之间，第三只兔子也能借暖。',
  ['fox-nest-4', 'rabbit-nest-6'], '拖狐狸进窝，让两只小兔共用一条尾巴。'),

  night({
    beds: [0, 1, 2, 4, 5, 6, 7, 8, 9], residents: [4, 9, 6], target: 4,
    guests: ['rabbit', 'rabbit', 'fox', 'rabbit', 'fox', 'marten'],
  }, '借个窝', '两兔移到斜对角，先到的狐狸尾巴朝外。第一位来客没有长尾，光填空窝无法达标，要把旧尾挤回两兔身边。',
  ['rabbit-shift-7', 'fox-nest-1', 'marten-nest-8'], '小兔也能挤尾巴，看看旧尾会转到哪儿。'),

  night({
    beds: [0, 1, 2, 4, 5, 6, 7, 9, 10, 11], residents: [4, 7], target: 5,
    guests: ['rabbit', 'rabbit', 'squirrel', 'fox', 'marten', 'rabbit', 'marten'],
  }, '隔树相望', '两兔分在左右尽头，没有共同的邻窝。分开铺尾，在小兔到来时挤动已有的尾巴，还要给末位小貂留个暖窝。',
  ['squirrel-nest-5', 'fox-nest-10', 'marten-nest-1', 'rabbit-shift-11', 'marten-nest-2'], '两只小兔隔得远了，看看后面还有谁会伸尾巴。'),

  night({
    beds: cells, residents: [2, 5], target: 6,
    guests: ['rabbit', 'rabbit', 'marten', 'fox', 'squirrel', 'squirrel', 'rabbit', 'marten', 'fox'],
  }, '满月客栈', '十二个窝全部开放，两兔占了上一晚松鼠和末位小貂的落点。小貂先到，松鼠连来两位，天亮时只剩三个窝能容纳尾巴。',
  ['marten-nest-0', 'fox-shift-1', 'squirrel-nest-8', 'squirrel-nest-6', 'rabbit-shift-9', 'marten-nest-11', 'fox-nest-3']),
];

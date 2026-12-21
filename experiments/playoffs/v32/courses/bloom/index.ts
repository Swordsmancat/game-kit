import type { Stage } from '../../contract';
import type { Direction } from '../../../entries/e4b7df94c1/src/core/game';
import { garden } from './core/game';
import type { Layout, State } from './core/game';
import { lesson } from './core/lesson';
import { render } from './view';
import type { Cue } from './view';

interface Course {
  title: string;
  change: string;
  rows: Layout;
  limit: number;
  cue: Cue;
  solution: readonly Direction[];
}

function stage({ title, change, rows, limit, cue, solution }: Course): Stage<State> {
  const rules = garden(rows, limit);
  const goal = `${limit} 击内让 ${25 - rules.start(0).count} 朵花苞全部盛开`;
  return { title, goal, change, rules, lesson, solution, render: state => render(state, cue) };
}

export const stages: Stage<State>[] = [
  stage({
    title: '双翼花圃',
    change: '从花心起飞。蜜蜂能穿过盛开的花，碰到普通花苞就停，碰到金卷瓣会顺着卷尖再飞一程。',
    rows: [
      '.....',
      'o.o.o',
      'o.S.^',
      '>.o.o',
      '.....',
    ],
    limit: 8,
    cue: 'launch',
    solution: ['right', 'left', 'left', 'down', 'down', 'right'],
  }),
  stage({
    title: '回蜂谷',
    change: '起点移到谷底。像上关一样往右飞，卷瓣会把蜜蜂送到最左边，第二击没法再往左。沿边起飞时，给横穿花谷的卷瓣留个停点。',
    rows: [
      'o.o.o',
      '^.o.v',
      '>.o..',
      'o...o',
      'o.S.<',
    ],
    limit: 9,
    cue: 'stop',
    solution: ['right', 'up', 'up', 'up', 'left', 'right', 'right', 'down'],
  }),
  stage({
    title: '穿云长廊',
    change: '两枚卷瓣隔着花苞相望。照上关先右再上，这次会折到下半园，第三击再向上就要空滑。先开掉中间的花苞，卷尖就能接上另一枚卷瓣。',
    rows: [
      'v.<.v',
      'ooS.o',
      '..o..',
      'o.oo<',
      '>o^.o',
    ],
    limit: 10,
    cue: 'pair',
    solution: ['right', 'up', 'left', 'left', 'up', 'right', 'down', 'right', 'up'],
  }),
  stage({
    title: '星渡花海',
    change: '回到花心，两路接力在同一朵花苞交会。照搬上关前三击会停在园边，第四击出界。没有引路蜂了，自己决定哪一路要停、哪一路要穿过去。',
    rows: [
      '>o.vo',
      'o..o<',
      '.vS.o',
      'o.o.^',
      'o<.>^',
    ],
    limit: 9,
    cue: 'solo',
    solution: ['right', 'left', 'up', 'right', 'right', 'left', 'up', 'right'],
  }),
];

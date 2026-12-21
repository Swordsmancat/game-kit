import type { Stage } from '../../contract';
import { fork, headland, shallows, swell } from './core/flight';
import type { State } from './core/flight';
import { lesson } from './core/lesson';
import { render } from './view';

export const stages: readonly Stage<State>[] = [
  {
    title: '浅滩起飞',
    goal: '穿过七枚金扣，再穿过塔灯。',
    change: '从平飞起步，前两旗平齐。第三旗高了一格，上牵之后仍会继续升，反向牵线可以收住。',
    rules: shallows,
    lesson,
    solution: [
      'right', 'right', 'up', 'right', 'down', 'right',
      'down', 'up', 'right', 'right', 'right', 'right',
    ],
    render: s => render(s, 'shallows'),
  },
  {
    title: '海风托翅',
    goal: '借箭头旗的风收满七旗，穿过塔灯。',
    change: '首旗已经把纸鸢往上托，照上关第三划再上牵会从第三旗上方掠过。看风后的虚线，留住升势或抵消它。',
    rules: swell,
    lesson,
    solution: [
      'right', 'right', 'right', 'up', 'right', 'down', 'right',
      'right', 'down', 'right', 'up', 'up', 'right', 'right',
    ],
    render: s => render(s, 'swell'),
  },
  {
    title: '云海分岔',
    goal: '任选一条旗路，带七旗穿过塔灯。',
    change: '首旗后没有上升风，继续平飞会穿过两路之间的空档。选一路接回中线，临塔时再决定要不要追高旗。',
    rules: fork,
    lesson,
    solution: [
      'right', 'up', 'up', 'right', 'down', 'right', 'right',
      'right', 'right', 'up', 'right', 'right', 'right', 'right',
    ],
    render: s => render(s, 'fork'),
  },
  {
    title: '回风岬',
    goal: '收满七旗，穿过塔灯。',
    change: '初速朝向变了，沿用上关起手会错过第一旗。两路靠塔前的风向相反，原先平飞入塔的时机不再通用。',
    rules: headland,
    lesson,
    solution: [
      'left', 'right', 'right', 'right', 'down', 'right', 'right', 'right',
      'right', 'up', 'up', 'right', 'right', 'down', 'down', 'right',
    ],
    render: s => render(s, 'headland'),
  },
];

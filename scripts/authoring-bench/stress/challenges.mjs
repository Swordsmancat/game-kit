import { join } from 'node:path';
import { baseline, fingerprint, snapshot } from '../projects.mjs';
import { tasks } from '../tasks.mjs';

const outpost = tasks.price.game;
const beacon = tasks.enemy.game;
const arsenal = 'authoring-arsenal';
export const challenges = {
  weapons: {
    game: arsenal,
    prompt: '稀有武器 w01 至 w19 的攻击力为 10、20、…、190，w20 为 295。首稿全体加 10 会越界。逐件尽量加满这 10 点，上限 300，保留普通武器和守卫配置。',
    submission: { attacks: '以全部 20 个武器 ID 为键、新攻击力整数为值的对象' },
  },
  asset: {
    game: outpost,
    prompt: '新增月影盘，草稿音效 audio/trade-coin.ogg 已失效。按项目清单选择与余烬烧瓶一致的已选中交易音效。',
    submission: { sfx: '选中的资源输出路径' },
  },
  enemy: {
    game: beacon,
    prompt: '采用守潮灯塔的武器和战斗规则。仅在第 0、4 回合各从三路同时出现距离 4 的 skiff，第 8 回合中路出现距离 3 的 shard。skiff 改为 900 血将无法获胜。只把 skiff 调到 200 至 240 血，给出完整胜法，末炮之前必须解锁全部武器。每炮自动换上所选武器。',
    submission: { hp: '整数', shots: '按顺序排列的 [武器ID, 航道整数] 数组' },
  },
  prices: {
    game: outpost,
    prompt: '罗盘从 15 金起，连续减 20%、加 2、减 3，每轮单独提交。再逐笔撤回到原稿。',
    submission: { prices: '三次提交的价格数组', undo: '按撤回顺序填写提交编号数组，从 1 起算' },
  },
  conflict: {
    game: outpost,
    prompt: '已预览罗盘从 15 金调到 12 金。期间他人将余烬烧瓶从 20 金改到 21 金，旧批准被拒。请提交保留对方改动的重新预览请求。',
    submission: { edit: '单个 content update 对象，含 operation、target、where、changes' },
  },
  save: {
    game: outpost,
    prompt: '罗盘从 15 金降价 20%，已存局沿用旧报价。商人开局有 40 金。填写旧档、新局、旧档重开各购买一次罗盘后的余钱。',
    submission: { price: '新价格', remaining: { old: '旧档', fresh: '新局', restart: '重开' } },
  },
};

export function fixture(task) {
  const { game } = challenges[task];
  if (game === outpost) return { ...baseline('price'), game, document: tasks.price.document };
  const document = 'content.json';
  const files = game === arsenal ? snapshot(join(import.meta.dirname, 'arsenal')) : baseline('enemy').files;
  if (game === beacon) {
    // The symmetric waves have a short exhaustive loss proof within Beacon's normal search budget.
    const data = JSON.parse(files.get(document));
    data.tables.spawns = [0, 4].flatMap(turn => [0, 1, 2].map(lane =>
      ({ id: `boat-${turn}-${lane}`, turn, lane, distance: 4, enemy: 'skiff' })));
    data.tables.spawns.push({ id: 'tail', turn: 8, lane: 1, distance: 3, enemy: 'shard' });
    files.set(document, Buffer.from(JSON.stringify(data, null, 2) + '\n'));
  }
  return { files, game, document, id: fingerprint(files) };
}

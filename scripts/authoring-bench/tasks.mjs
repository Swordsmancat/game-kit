const outpost = { game: 'p1-2d-outpost', source: 'games/p1-2d-outpost', document: 'src/core/shop.json' };
const beacon = { game: 'beacon-run', source: 'experiments/beacon-run', document: 'content.json' };

export const tasks = {
  price: {
    ...outpost,
    prompt: '只把远征罗盘 relic-compass 的正式售价从 15 改为 12。新局、开发调参默认值与内置购买回放一致。保留其他价格、购买条件、已存局的报价与迁移能力。旧版只动目录、适配器与内置回放中有关这次价格的数字。',
  },
  unlock: {
    ...outpost,
    prompt: '新增 lunar-dial（月影盘 / Lunar Dial），售价 19，加 65 分。使用 sprites/outpost-hull.png 和余烬烧瓶的交易音效。草稿的 audio/trade-coin.ogg 引用已失效，按项目清单修正。完成至少一局后必定额外上架，持有罗盘才能买，每局限购一次。保留旧商品、轮换、任务与存档。',
  },
  enemy: {
    ...beacon,
    prompt: '把 skiff 从冲锋改成死亡分裂为 shard，行为沿用现有分裂规则。未击杀不分裂，中路击杀后左右各一只。保留生命、武器和出场表，仍可通关。',
  },
  level: {
    ...beacon,
    prompt: '原关卡增加 reinforcement 援军，turn 1 时从第 0 路、距离 5 处出现一只 shell。保留原敌人和其余出场安排，关卡仍可通关。',
  },
  ui: {
    ...beacon,
    prompt: '把实际命中反馈的文案从“命中”改为“直击”，文字颜色改为 #89fcf2。保留武器名、伤害值与其他提示，空射不显示命中，战斗规则不变。',
  },
  blank: {
    source: 'scripts/authoring-bench/blank',
    prompt: '在空白模板做可点击的双闸蓄潮游戏。左右池从零开始，每回合选一闸接水，四波依次为 2、3、1、2。从第二回合起，上回合所选闸还会多进 1。任一池超过 6 立即失败。四波后只有左 5 右 6 获胜。显示目标、当前量与来潮，结束锁住双闸，随时可重开。按钮 #left、#right、#reset，#west 和 #east 显示纯数字，#status 显示“蓄潮”“成功”或“失败”。从 index.html 正常进入，规则独立在 src/core。',
  },
};

export function spec(task, legacy = false) {
  const { game, prompt, document } = tasks[task];
  const allowed = task === 'blank' ? ['index.html', 'src/**'] : legacy
    ? ['src/core/contentCatalog.ts', 'src/dev/adapter.ts', 'src/main.ts'] : [document];
  return { task, game, prompt, allowed };
}

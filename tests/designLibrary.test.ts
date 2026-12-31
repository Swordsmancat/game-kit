import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const pythonBin = process.platform === 'win32' ? 'python' : 'python3';
const script = '.agents/skills/game-design/scripts/library.py';
const tempDirs: string[] = [];

interface Finding {
  file: string;
  line?: number;
  message: string;
}
interface Result {
  status: number | null;
  out: { ok: boolean; problems?: Finding[]; [key: string]: unknown };
}

afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

function run(args: string[]): Result {
  const res = spawnSync(pythonBin, [script, ...args], { encoding: 'utf8' });
  return { status: res.status, out: JSON.parse(res.stdout) };
}

const SECTIONS: Record<string, string> = {
  入选依据: '- 首月售出 100 万份 [S1]',
  核心玩具: '玩家把牌打出去，敌人当场改变站位。',
  循环: ['- **30 秒**：选一张牌', '- **5 分钟**：打完一场战斗', '- **一局**：爬完三层', '- **局外**：解锁新角色'].join('\n'),
  招牌时刻: '最后一张牌清场。',
  决策结构: '拿强牌还是保持精简。',
  规则交互: ['- 力量改写了每次攻击的伤害', '- 消耗改写了牌组厚度', '- 遗物改写了回合起手'].join('\n'),
  心理机制: ['- 明牌意图下的出牌取舍 [原理:flow]', '- 遗物组合越叠越强 [原理:flow]', '- 每局结束解锁新角色 [原理:loop]'].join('\n'),
  节奏与数值骨架: '- sessionMinutes：一局约 45 分钟 [推断]',
  '前 60 秒': '看到地图，打第一场。',
  反馈与美术签名: '大字伤害数字。',
  可借的结构: '公开意图下的出牌取舍。',
  不可搬的外皮: '尖塔外观。',
  反例: '同类作品没有公开意图。',
};

function teardown(id: string, opts: { profiles: string[]; patterns?: string[]; tags?: string[]; sections?: Record<string, string> }): string {
  const meta = {
    formatVersion: 1,
    id,
    title: `作品${id}`,
    originalTitle: id,
    year: 2020,
    platforms: ['PC'],
    scale: 'indie',
    profiles: opts.profiles,
    laws: [5],
    patterns: opts.patterns ?? [],
    tags: opts.tags ?? ['构筑'],
    sources: [{ id: 'S1', kind: 'wiki', title: 'W', url: 'https://example.com/w', accessed: '2026-12-20' }],
  };
  const body = Object.entries({ ...SECTIONS, ...opts.sections }).map(([name, text]) => `## ${name}\n${text}`);
  return ['---', JSON.stringify(meta), '---', `# ${id}`, ...body].join('\n') + '\n';
}

function pattern(id: string, teardowns: string[], numbers = '每层出现 3 个候选 [推断]', mechanism = '定期少选一 [原理:flow]。'): string {
  const meta = { formatVersion: 1, id, title: `模式${id}`, laws: [2], teardowns };
  const body = [
    '## 解决的问题\n选择太多时玩家失焦。',
    `## 机制\n${mechanism}`,
    '## 成立前提\n候选彼此有取舍。',
    `## 数值特征\n${numbers}`,
    '## 常见失败\n候选同质。',
    `## 实例\n${teardowns.map((t) => `- [拆解:${t}#决策结构] 选牌。`).join('\n')}`,
  ];
  return ['---', JSON.stringify(meta), '---', ...body].join('\n') + '\n';
}

function profile(id: string, teardowns: string[]): string {
  return JSON.stringify({
    formatVersion: 1,
    id,
    title: `档案${id}`,
    timeModel: 'action',
    teardowns,
    shapeReference: {
      sessionMinutes: { range: [30, 60], basis: [`${teardowns[0]}#节奏与数值骨架`], confidence: 'inferred' },
      decisionsPerMinute: { range: [2, 6], basis: [`${teardowns[0]}#决策结构`], confidence: 'inferred' },
    },
    coverage: { sim: 'full', agentPlaytest: 'partial', feel: 'auto', notes: '长线留存无法自动判断' },
  });
}

const PRINCIPLE_SECTIONS: Record<string, string> = {
  定义: '挑战与能力匹配时的全神贯注。',
  机制: '清晰目标 → 即时反馈 → 忘记时间 → 继续玩。',
  证据: '- 挑战与能力匹配和心流相关 [S1]',
  在游戏里: '- [拆解:alpha#决策结构] 每回合的取舍。\n- [拆解:beta#决策结构] 同上。',
  设计杠杆: '难度曲线。',
  过量与误用: '一直卡在高压区会疲劳。',
  观测信号: '`idleGaps` 变少。',
  常见误读: '心流不等于好玩。',
};

function principle(id: string, layer: string, sections: Record<string, string> = {}, evidence = 'moderate'): string {
  const meta = {
    formatVersion: 1,
    id,
    title: `原理${id}`,
    originalTitle: id,
    layer,
    evidence,
    related: [],
    sources: [{ id: 'S1', kind: 'paper', title: 'P', url: 'https://example.com/p', accessed: '2026-12-20' }],
  };
  const body = Object.entries({ ...PRINCIPLE_SECTIONS, ...sections }).map(([name, text]) => `## ${name}\n${text}`);
  return ['---', JSON.stringify(meta), '---', ...body].join('\n') + '\n';
}

const DEFAULT_PRINCIPLES: Record<string, string> = {
  'principles/flow.md': principle('flow', 'experience'),
  'principles/loop.md': principle('loop', 'reinforce'),
};

function makeLibrary(files: Record<string, string>, principles = DEFAULT_PRINCIPLES): string {
  const dir = mkdtempSync(join(tmpdir(), 'game-kit-library-'));
  tempDirs.push(dir);
  for (const sub of ['teardowns', 'patterns', 'principles', 'profiles']) mkdirSync(join(dir, sub));
  for (const [path, text] of Object.entries({ ...principles, ...files })) writeFileSync(join(dir, path), text, 'utf8');
  return dir;
}

function consistentLibrary(): string {
  return makeLibrary({
    'teardowns/alpha.md': teardown('alpha', { profiles: ['deck'], patterns: ['pick'] }),
    'teardowns/beta.md': teardown('beta', { profiles: ['deck'], patterns: ['pick'] }),
    'patterns/pick.md': pattern('pick', ['alpha', 'beta']),
    'profiles/deck.json': profile('deck', ['alpha', 'beta']),
  });
}

const messages = (res: Result) => (res.out.problems ?? []).map((p) => p.message);

describe('game-design distillation library (library.py)', () => {
  it('accepts a consistent library and rejects it once index.json goes stale', () => {
    const dir = consistentLibrary();
    expect(run(['--library', dir, 'index']).out.ok).toBe(true);
    const fresh = run(['--library', dir, 'validate']);
    expect(fresh.out.problems).toEqual([]);
    expect(fresh.status).toBe(0);

    writeFileSync(join(dir, 'teardowns/beta.md'), teardown('beta', { profiles: ['deck'], patterns: ['pick'], tags: ['回合'] }), 'utf8');
    const stale = run(['--library', dir, 'validate']);
    expect(stale.status).toBe(1);
    expect(messages(stale)).toEqual(['索引已过期，运行 library.py index']);
  });

  it('flags unsourced numbers, inference in 入选依据 and dangling source ids at their lines', () => {
    const dir = makeLibrary({
      'teardowns/gamma.md': teardown('gamma', {
        profiles: ['deck'],
        sections: {
          入选依据: '- 首月售出 100 万份 [S1]\n- 口碑极好 [推断]',
          决策结构: '每回合拿还是不拿 3 张牌。\n- **前 3 层**：保守 [S9]',
          反例: '《杀戮尖塔2》之前的同类作品没有公开意图。',
        },
      }),
    });
    const res = run(['--library', dir, 'validate', '--file', join(dir, 'teardowns/gamma.md')]);
    expect(res.status).toBe(1);
    expect(res.out.problems).toEqual([
      { file: 'teardowns/gamma.md', line: 7, message: '「入选依据」的每一行都要带 [S#] 来源' },
      { file: 'teardowns/gamma.md', line: 18, message: '含数字的行必须带来源标记或 [推断]' },
      { file: 'teardowns/gamma.md', line: 19, message: '引用了不存在的来源 S9' },
    ]);
  });

  it('requires patterns and profiles to register teardowns in both directions', () => {
    const dir = makeLibrary({
      'teardowns/alpha.md': teardown('alpha', { profiles: ['deck'], patterns: ['pick', 'solo'] }),
      'teardowns/beta.md': teardown('beta', { profiles: ['deck'] }),
      'patterns/pick.md': pattern('pick', ['alpha', 'beta']),
      'patterns/solo.md': pattern('solo', ['alpha']),
      'profiles/deck.json': profile('deck', ['alpha']),
    });
    run(['--library', dir, 'index']);
    expect(messages(run(['--library', dir, 'validate']))).toEqual([
      'teardowns 至少要有 2 份不重复的拆解',
      '声明了档案 deck，但该档案的 teardowns 没有登记本拆解',
      '登记了拆解 beta，但该拆解的 patterns 没有声明本模式',
    ]);
  });

  it('traces pattern numbers to the clause that sources them in the cited teardown section', () => {
    const tagged = { profiles: ['deck'], patterns: ['pick'] };
    const dir = makeLibrary({
      'teardowns/alpha.md': teardown('alpha', { ...tagged, sections: { 决策结构: '- 卡池 72 张 [S1]，一局约 45 分钟 [推断]' } }),
      'teardowns/beta.md': teardown('beta', tagged),
      'patterns/pick.md': pattern(
        'pick',
        ['alpha', 'beta'],
        [
          '- 首月售出 100 万份 [拆解:alpha#入选依据]',
          '- 卡池 72 张 [拆解:alpha#决策结构]',
          '- 一局约 45 分钟 [拆解:alpha#决策结构]',
          '- 每层 7 个候选 [拆解:alpha#决策结构]',
          '- 合计 172 个 [推断]',
        ].join('\n'),
      ),
    });
    const res = run(['--library', dir, 'validate', '--file', join(dir, 'patterns/pick.md')]);
    expect(res.out.problems).toEqual([
      { file: 'patterns/pick.md', line: 13, message: '数字 45 在所引拆解里是 [推断]，这里也要标 [推断]' },
      { file: 'patterns/pick.md', line: 14, message: '数字 7 不在所引拆解章节里；自己推算的数要标 [推断]' },
    ]);
  });

  it('validates principles: evidence grade, sourced evidence lines and at least two teardown examples', () => {
    const dir = makeLibrary({
      'principles/dopamine.md': principle(
        'dopamine',
        'reinforce',
        { 证据: '- 多巴胺编码预测误差 [S1]\n- 游戏和毒品一样上瘾', 在游戏里: '- [拆解:alpha#决策结构] 开宝箱。' },
        'proven',
      ),
    });
    const res = run(['--library', dir, 'validate', '--file', join(dir, 'principles/dopamine.md')]);
    expect(res.status).toBe(1);
    expect(res.out.problems).toEqual([
      { file: 'principles/dopamine.md', message: 'evidence 必须是 strong | moderate | contested | practitioner' },
      { file: 'principles/dopamine.md', line: 10, message: '「证据」的每一行都要带 [S#] 来源' },
      { file: 'principles/dopamine.md', message: '「在游戏里」至少引用 2 份不同的拆解，现有 1 份' },
      { file: 'principles/dopamine.md', line: 12, message: '引用了不存在的拆解 alpha' },
    ]);
  });

  it('requires teardowns to explain both why a moment is fun and why players return, and patterns to cite a principle', () => {
    const dir = makeLibrary({
      'teardowns/alpha.md': teardown('alpha', {
        profiles: ['deck'],
        patterns: ['pick'],
        sections: { 心理机制: '- 明牌取舍 [原理:flow]\n- 解锁新角色 [原理:loop]\n- 大字伤害数字' },
      }),
      'teardowns/beta.md': teardown('beta', {
        profiles: ['deck'],
        patterns: ['pick'],
        sections: { 心理机制: '- 明牌取舍 [原理:flow]\n- 遗物叠加 [原理:flow]\n- 解锁新角色 [原理:flow]' },
      }),
      'patterns/pick.md': pattern('pick', ['alpha', 'beta'], undefined, '定期少选一 [原理:ghost]。'),
      'profiles/deck.json': profile('deck', ['alpha', 'beta']),
    });
    run(['--library', dir, 'index']);
    expect(run(['--library', dir, 'validate']).out.problems).toEqual([
      { file: 'teardowns/alpha.md', line: 25, message: '「心理机制」每一条都要引用原理 [原理:<id>]' },
      { file: 'teardowns/beta.md', message: '「心理机制」至少要有一条讲玩家为什么回来（reinforce 层的原理）' },
      { file: 'patterns/pick.md', line: 7, message: '引用了不存在的原理 ghost' },
    ]);
  });

  function cardFixture() {
    const dir = consistentLibrary();
    const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 400">${body}</svg>`;
    const blocks = Array.from({ length: 16 }, (_, i) => `<rect x="${i * 20}" y="40" width="16" height="16"/>`).join('');
    writeFileSync(join(dir, 'tide.svg'), svg(`${blocks}<text>看潮表</text><text>晾牌</text><text>满潮翻面</text>`), 'utf8');
    writeFileSync(join(dir, 'flat.svg'), svg('<rect width="10" height="10"/><text>一个框</text>'), 'utf8');
    const card = (o: {
      diagram: string;
      hook: string;
      steps: string[];
      why: string;
      interactions: string[];
      contrast: string;
      shape: string[];
    }) =>
      [
        '# 设计卡：潮汐',
        `![玩法示意](${o.diagram})`,
        `- **一句话**：${o.hook}`,
        '- **主乐趣**：预判翻盘',
        '- **核心操作**：拖牌上窗台',
        '- **欲望**：让追兵在满潮时掉头',
        '- **操作手感**：拖近窗沿时牌角翘起，松手扣住',
        '- **兑现**：雾号翻面逼退追兵，下次试着让两张同响',
        '- **难度拆分**：理解满潮翻面／决策等潮还是出牌／执行松手前对齐窗沿',
        '- **掌握后**：双层窗台错峰进水，提前把雾号拖到低层',
        '- **三步**：',
        ...o.steps.map((s, i) => `  ${i + 1}. ${s}`),
        '- **核心张力**：现在出牌还是等潮翻面。',
        `- **为什么好玩**：${o.why}`,
        '- **借用**：《杀戮尖塔》的明牌意图 [拆解:alpha#决策结构]',
        '- **改动**：敌人意图换成公开的潮汐表。',
        '- **新选择**：故意拖一回合等潮水翻面。',
        '- **规则交互**：',
        ...o.interactions.map((i) => `  - ${i}`),
        '- **游戏形状**：[档案:deck]',
        ...o.shape.map((s) => `  - ${s}`),
        `- **对照**：${o.contrast}`,
        '- **反例**：一直等退潮 → 涨潮时敌人回血。',
        '- **砍掉**：商店。',
      ].join('\n');

    const text = card({
      diagram: 'tide.svg',
      hook: '潮水涨落把手里的牌翻成另一面。',
      steps: ['看到：潮汐表写着第三回合满潮。', '操作：把雾号晾上窗台，硬吃一击。', '结果：满潮翻面，船影齐退。'],
      why: '算准潮时的一回合翻盘让人觉得是自己赢的 [原理:flow]',
      interactions: ['涨潮 × 重牌 → 伤害翻倍', '退潮 × 敌人 → 搁浅', '月相 × 牌库 → 换牌'],
      contrast: '[模式:pick] 候选同质会让少选一失效，所以两面效果互斥。',
      shape: ['sessionMinutes: 90', 'decisionsPerMinute: 4'],
    });
    const save = (name: string, body: string) => {
      const path = join(dir, `${name}.md`);
      writeFileSync(path, body, 'utf8');
      return path;
    };
    return { dir, card, text, save };
  }

  it('accepts freeform drafts but locates missing references and empty or missing files', () => {
    const { dir, save } = cardFixture();
    const draft = save('jump', '按住跳跃，松开提前落下。[原理:flow]');
    const clay = save('clay', '捏陶，满意就停。');
    const args = ['--library', dir, 'check-draft'];
    expect(run([...args, draft, clay]).out).toMatchObject({ ok: true, scope: 'draft-references', problems: [] });
    expect(run(['--library', dir, 'check-card', draft]).status).not.toBe(0);
    const invalid = run([...args, save('citation', '第一段\n[原理:unknown]'), save('blank', '  '), join(dir, 'missing.md')]);
    expect(invalid.status).not.toBe(0);
    expect(invalid.out.problems).toEqual([
      expect.objectContaining({ line: 2, message: expect.stringContaining('unknown') }),
      expect.objectContaining({ message: '草稿为空' }),
      expect.objectContaining({ message: expect.stringContaining('无法读取草稿') }),
    ]);
  });

  it('prescreens visual design cards: diagram, text budgets, step order, library contrast and full shape', () => {
    const { dir, card, text, save } = cardFixture();
    const ok = run(['--library', dir, 'check-card', save('good', text)]);
    expect(ok.out.problems).toEqual([]);
    expect(ok.out.shape).toEqual([
      { metric: 'sessionMinutes', declared: 90, reference: [30, 60], inRange: false },
      { metric: 'decisionsPerMinute', declared: 4, reference: [2, 6], inRange: true },
    ]);

    const bad = join(dir, 'bad.md');
    writeFileSync(
      bad,
      card({
        diagram: 'flat.svg',
        hook: '潮水涨落会把你手里所有的牌都翻成另外一面，然后敌人也会跟着潮水移动。',
        steps: ['操作：晾牌。', '看到：潮汐表。', '结果：翻面。'],
        why: '翻盘很爽。',
        interactions: ['涨潮 × 重牌 → 伤害翻倍', '退潮让敌人搁浅'],
        contrast: '候选同质会让少选一失效。',
        shape: ['sessionMinutes: 40'],
      }),
      'utf8',
    );
    const res = run(['--library', dir, 'check-card', bad]);
    expect(res.status).toBe(1);
    expect(messages(res)).toEqual([
      '玩法示意图只有 1 个图形，要画出具体物件（至少 15 个）',
      '玩法示意图至少要有 3 处标注（看到、操作、结果）',
      '「一句话」这一条 34 字，上限 30 字',
      '「三步」要正好三条，依次以 看到、操作、结果 开头',
      '「规则交互」至少要 3 条「A × B → 结果」，现有 1 条',
      '「为什么好玩」要引用至少一条原理，如 [原理:flow]',
      '「对照」要引用库里的反例或模式，如 [拆解:balatro#反例]、[模式:near-miss-retry]',
      '缺少指标 decisionsPerMinute（每分钟有真实取舍的决策数）',
    ]);
  });

  it('requires inline design card fields with real content and three ordered difficulty clauses', () => {
    const { dir, text, save } = cardFixture();
    const bad = text
      .replace('- **主乐趣**：预判翻盘\n', '')
      .replace('拖牌上窗台', '[原理:flow]')
      .replace('让追兵在满潮时掉头', '追兵来了\n  - 逼退追兵')
      .replace('决策等潮还是出牌', '决策：[推断]')
      .replace('双层窗台错峰进水', '双层窗台\n- **掌握后**：错峰进水');
    const res = run(['--library', dir, 'check-card', save('bad', bad)]);
    expect(res.status).toBe(1);
    expect(messages(res)).toEqual(expect.arrayContaining([
      '缺少「主乐趣」', '「核心操作」为空', '「欲望」必须写在字段同一行',
      expect.stringContaining('「难度拆分」'), expect.stringContaining('「掌握后」重复填写'),
    ]));
    const reversed = text.replace('理解满潮翻面／决策等潮还是出牌', '决策等潮还是出牌／理解满潮翻面');
    expect(messages(run(['--library', dir, 'check-card', save('order', reversed)]))).toEqual([expect.stringContaining('难度拆分')]);
  });

  it('counts each new design card field without markers and fits all four shape rows', () => {
    const { dir, text, save } = cardFixture();
    const limits = { 主乐趣: 20, 核心操作: 20, 欲望: 40, 操作手感: 40, 兑现: 40, 难度拆分: 80, 掌握后: 50 };
    const filled = (extra: number) => Object.entries(limits).reduce((body, [label, limit]) =>
      body.replace(new RegExp(`(- \\*\\*${label}\\*\\*：)(.*)`), (_, head, value) =>
        head + value.padEnd(limit + extra, '潮') + ' [原理:flow]'),
    text.replace('[档案:deck]', '无档案\n  - firstSpikeMinute: 1\n  - contentPool: 12'));
    const check = (body: string) => run(['--library', dir, 'check-card', save('limits', body)]);
    expect(check(filled(0)).out.problems).toEqual([]);
    expect(messages(check(filled(1)))).toEqual(Object.entries(limits).map(([label, limit]) =>
      `「${label}」这一条 ${limit + 1} 字，上限 ${limit} 字`));
    const crowded = filled(0).replace('敌人意图换成公开的潮汐表。', '潮'.repeat(60))
      .replace('故意拖一回合等潮水翻面。', '等'.repeat(60)).replace('商店。', '店'.repeat(40))
      .replace('一直等退潮 → 涨潮时敌人回血。', '浪'.repeat(60));
    expect(messages(check(crowded))).toEqual([expect.stringContaining('上限 700 字')]);
    expect(messages(check(`${filled(0)}\n\n\n`))).toEqual([expect.stringContaining('上限 32 行')]);
  });

  function deckFixture() {
    const { dir, text, save } = cardFixture();
    const first = save('one', text);
    const second = text.replace('预判翻盘', '即兴合奏').replace('拖牌上窗台', '敲击Ａ键')
      .replace('现在出牌还是等潮翻面。', '跟拍还是抢拍');
    const third = text.replace('预判翻盘', '欣赏倒影').replace('拖牌上窗台', '旋转镜面')
      .replace('现在出牌还是等潮翻面。', '收全景还是看细节');
    const args = (b = second, c = third) => ['--library', dir, 'check-deck', first, save('two', b), save('three', c)];
    return { dir, second, third, args };
  }

  it('checks all three design cards and identifies each repeated dimension and card pair', () => {
    const { second, third, args } = deckFixture();
    const valid = run(args());
    expect(valid.status).toBe(0);
    expect(valid.out.cards).toEqual(Array(3).fill(expect.objectContaining({ shape: expect.arrayContaining([
      expect.objectContaining({ metric: 'sessionMinutes', inRange: false }),
    ]) })));
    const invalid = run(args(
      second.replace('即兴合奏', '预判 翻盘！[原理:flow]').replace('tide.svg', 'absent.svg'),
      third.replace('旋转镜面', '敲击a键').replace('收全景还是看细节', '现在出牌，还是等潮翻面')
        .replace('原理:flow', '原理:missing'),
    ));
    expect(invalid.status).toBe(1);
    expect(messages(invalid)).toEqual([
      '玩法示意图 absent.svg 不存在', '引用了不存在的原理 missing',
      '第 2 张卡的「主乐趣」与第 1 张卡重复，需重设计',
      '第 3 张卡的「核心操作」与第 2 张卡重复，需重设计',
      '第 3 张卡的「核心张力」与第 1 张卡重复，需重设计',
    ]);
  });

  const tide = {
    card: 1, misread: '以为满潮才该出牌。', signal: '迟出的牌没翻面。', adjust: '提前一回合晾牌。',
    transfer: '低窗先入水，先晾低窗。', remove: '删掉商店仍能算潮翻盘。',
  };
  const beat = {
    card: 2, misread: '以为强拍才该按键。', signal: '按下Ａ键时鼓点已过。', adjust: '在弱拍起手。',
    transfer: '换成三拍，听重音提前起手。', remove: '去掉连击仍能听见合奏。',
  };
  const mirror = {
    card: 3, misread: '以为转镜会让景物同向移动。', signal: '向左转镜，船向右移。', adjust: '往右转镜收船入画。',
    transfer: '换到对岸，按船的位置反转镜子。', remove: '删去倒计时仍可拼全景。',
  };

  it('matches lessons by card number and allows shared clues without changing the deck output', () => {
    const { dir, args } = deckFixture();
    const path = join(dir, 'lessons.json');
    const cards = args();
    const original = run(cards);
    writeFileSync(path, JSON.stringify([mirror, { ...beat, signal: tide.signal }, tide]));
    expect(run([...cards, '--lessons', path])).toEqual(original);
  });

  it('reports missing, malformed, non-array and duplicate-key lesson files as structured problems', () => {
    const { dir, args } = deckFixture();
    const path = join(dir, 'lessons.json');
    const command = [...args(), '--lessons', path];
    for (const [body, reason] of [
      [undefined, '无法读取'], ['[', 'JSON'], ['{}', '数组'], ['[{"card":1,"card":2}]', '「card」键重复'],
    ] as const) {
      if (body !== undefined) writeFileSync(path, body);
      const res = run(command);
      expect(res.status).toBe(1);
      expect(res.out.problems).toEqual([{ file: path.replaceAll('\\', '/'), message: expect.stringContaining(reason) }]);
    }
  });

  it('requires exactly one object per card, rejects booleans and strings, and names missing numbers', () => {
    const { dir, args } = deckFixture();
    const path = join(dir, 'lessons.json');
    writeFileSync(path, JSON.stringify([null, { card: true }, { card: '2' }, { card: 4 }, {}, mirror, mirror]));
    const res = run([...args(), '--lessons', path]);
    expect(res.status).toBe(1);
    expect(messages(res)).toEqual([
      expect.stringContaining('第 1 条学习记录须为对象'),
      ...[2, 3, 4, 5].map((i) => expect.stringContaining(`第 ${i} 条学习记录须有「card」`)),
      expect.stringContaining('第 3 张卡的学习记录重复'), '缺少第 1 张卡的学习记录', '缺少第 2 张卡的学习记录',
    ]);
  });

  it('reports missing and extra keys, non-text and empty lesson phrases alongside card errors', () => {
    const { dir, args, second } = deckFixture();
    const path = join(dir, 'lessons.json');
    writeFileSync(path, JSON.stringify([
      { card: 1, misread: null, signal: ' ！[推断]\u200b', adjust: 1, transfer: [], other: '多余' },
      { ...beat, remove: '   ' }, mirror,
    ]));
    const res = run([...args(second.replace('tide.svg', 'absent.svg')), '--lessons', path]);
    expect(res.status).toBe(1);
    expect(messages(res)).toEqual([
      '玩法示意图 absent.svg 不存在', '第 1 张卡的学习记录有多余字段「other」',
      ...['misread', 'signal', 'adjust', 'transfer'].map((key) => expect.stringContaining(`「${key}」须为非空`)),
      '第 1 张卡的学习记录缺少「remove」', expect.stringContaining('第 2 张卡的学习记录的「remove」须为非空'),
    ]);
  });

  it('detects all five copied lesson phrases even after reordering keys and changing typography', () => {
    const { dir, args } = deckFixture();
    const path = join(dir, 'lessons.json');
    const copy = { signal: '按下 a 键时鼓点已过！[推断]', misread: beat.misread, card: 3,
      remove: beat.remove, adjust: beat.adjust, transfer: beat.transfer };
    writeFileSync(path, JSON.stringify([tide, beat, copy]));
    const res = run([...args(), '--lessons', path]);
    expect(res.status).toBe(1);
    expect(messages(res)).toEqual([expect.stringContaining('第 3 张卡的学习记录与第 2 张卡五项全部重复')]);
  });

  it('reads selected principle text in request order without substituting cited or duplicate entries', () => {
    const dir = consistentLibrary();
    const args = ['--library', dir, 'principles'];
    expect(run(args).out.catalog).toEqual({ flow: '原理flow', loop: '原理loop' });
    const signal = '先观察无提示下的转向。\n- 换布局后再比。';
    writeFileSync(join(dir, 'principles', 'probe.md'), principle('probe', 'craft', { 观测信号: signal }, 'practitioner'));
    const result = run([...args, 'probe', 'flow', 'probe']);
    expect(result.status).toBe(0);
    expect(result.out.principles).toMatchObject([
      { id: 'probe', evidence: 'practitioner', sections: { 观测信号: signal, 过量与误用: PRINCIPLE_SECTIONS.过量与误用 } },
      { id: 'flow', sections: { 机制: PRINCIPLE_SECTIONS.机制, 设计杠杆: PRINCIPLE_SECTIONS.设计杠杆 } },
    ]);
  });

  it('reports missing and invalid selections instead of silently delivering a partial reading', () => {
    const dir = consistentLibrary();
    writeFileSync(join(dir, 'principles', 'bad.md'), principle('bad', 'craft', { 设计杠杆: '' }));
    const result = run(['--library', dir, 'principles', 'flow', 'missing', 'bad']);
    expect(result.status).toBe(1);
    expect(result.out.principles).toBeUndefined();
    expect(messages(result)).toEqual([expect.stringContaining('missing'), expect.stringContaining('设计杠杆')]);
  });

  it('finds a design card review principle by ID even when the profile cites other principles', () => {
    const dir = consistentLibrary();
    const id = 'challenge-clarity';
    const entry = principle(id, 'craft').replace(`原理${id}`, '理解与挑战').replace(`"originalTitle":"${id}"`, '"originalTitle":"Clarity"');
    writeFileSync(join(dir, 'principles', `${id}.md`), entry, 'utf8');
    const res = run(['--library', dir, 'search', '--text', id, '--profile', 'deck']);
    expect((res.out.principles as Array<{ id: string }>)[0]?.id).toBe(id);
  });

  it('indexes deduplicated principle teardown references with context and counterexample relation', () => {
    const dir = consistentLibrary();
    writeFileSync(join(dir, 'principles/flow.md'), principle('flow', 'experience', {
      在游戏里: '- [拆解:alpha#反例] 原型让玩家靠猜。\n- [拆解:alpha#反例] 同一反例再次提及。\n- [拆解:beta#决策结构] 公开信息让取舍可核对。',
    }));
    expect(run(['--library', dir, 'index']).out.ok).toBe(true);
    const index = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')) as {
      principles: Array<{ id: string; teardownRefs: unknown[] }>;
    };
    expect(index.principles.find((entry) => entry.id === 'flow')?.teardownRefs).toEqual([
      expect.objectContaining({
        id: 'alpha', section: '反例', relation: 'counterexample', counterexample: true,
        source: 'principles/flow.md#在游戏里', context: expect.stringContaining('原型让玩家靠猜'),
        additionalLines: [expect.any(Number)],
      }),
      expect.objectContaining({
        id: 'beta', section: '决策结构', relation: 'example', counterexample: false,
        source: 'principles/flow.md#在游戏里', context: expect.stringContaining('公开信息'),
      }),
    ]);
  });

  it('searches full principle content and player symptom aliases with visible match basis', () => {
    const id = 'challenge-clarity';
    const dir = consistentLibrary();
    writeFileSync(join(dir, 'principles', `${id}.md`), principle(id, 'craft', { 机制: '观察转向时机。' })
      .replace('"related":[]', '"related":["flow"],"symptoms":["撞墙"],"aliases":["入弯时机"]'), 'utf8');

    const symptom = run(['--library', dir, 'search', '--text', '玩家明明看懂弯道，还是每次都撞墙']);
    expect((symptom.out.principles as Array<{ id: string; matchBasis: string[] }>)[0]).toMatchObject({ id });
    expect((symptom.out.principles as Array<{ matchBasis: string[] }>)[0]?.matchBasis).toEqual(
      expect.arrayContaining([expect.stringContaining('玩家表达')]),
    );

    const fullText = run(['--library', dir, 'search', '--text', '清晰目标']);
    expect((fullText.out.principles as Array<{ id: string; matchBasis: string[] }>)[0]).toMatchObject({ id: 'flow' });
    expect((fullText.out.principles as Array<{ matchBasis: string[] }>)[0]?.matchBasis).toEqual(
      expect.arrayContaining([expect.stringContaining('原理全文')]),
    );

    expect(run(['--library', dir, 'search', '--text', '无法把握入弯时机']).out.principles).toMatchObject([{ id }]);
    for (const text of ['量子猫完全不相关', '玩家', 'missing-id']) {
      expect(run(['--library', dir, 'search', '--text', text, '--profile', 'deck']).out.principles).toEqual([]);
    }
    const args = ['--library', dir, 'principles', id];
    const brief = run(args).out.principles as Record<string, unknown>[];
    expect(brief[0]).not.toHaveProperty('sources');
    expect(brief[0]).not.toHaveProperty('sections.证据');
    expect(run([...args, '--include', '证据,在游戏里,来源,常见误读', '--related']).out.principles).toMatchObject([{
      id, related: ['flow'], sources: [{ id: 'S1' }], sections: { ...PRINCIPLE_SECTIONS, 机制: '观察转向时机。' },
      teardownRefs: [{ target: 'alpha#决策结构' }, { target: 'beta#决策结构' }],
    }]);
    expect(run([...args, '--include', '未知']).status).toBe(1);
  });

  it('search returns at most 3 teardowns with the profile match ranked first, plus the principles they cite', () => {
    const others = ['b1', 'b2', 'b3', 'b4'];
    const dir = makeLibrary({
      'teardowns/a1.md': teardown('a1', { profiles: ['deck'], tags: ['消除'] }),
      ...Object.fromEntries(others.map((id) => [`teardowns/${id}.md`, teardown(id, { profiles: ['other'], tags: ['构筑'] })])),
      'profiles/deck.json': profile('deck', ['a1']),
      'profiles/other.json': profile('other', others),
    });
    const res = run(['--library', dir, 'search', '--profile', 'deck', '--tags', '构筑']);
    const hits = res.out.teardowns as Array<{ id: string }>;
    expect(hits).toHaveLength(3);
    expect(hits[0]?.id).toBe('a1');
    const principles = res.out.principles as Array<{ id: string; layer: string; evidence: string }>;
    expect(principles.map(({ id, layer, evidence }) => ({ id, layer, evidence }))).toEqual([
      { id: 'flow', layer: 'experience', evidence: 'moderate' },
      { id: 'loop', layer: 'reinforce', evidence: 'moderate' },
    ]);
  });

  it.each([
    ['新手一过弯就刹不住', 'challenge-clarity'],
    ['创作者能不能满意离开', 'self-set-goals'],
    ['换了图也局局那几招', 'mastery-transfer'],
    ['预测骨牌倒下的先后次序', 'emergent-depth'],
    ['开场就只能等它播完', 'evolving-affordances'],
    ['能躲开但一躲就断连，硬吃伤害更划算', 'meaningful-choice'],
    ['操作马上恢复，每次还得重新跑图', 'productive-failure'],
    ['升级了也没感觉，每次强化都没怪可打', 'earned-payoff'],
  ])('finds a relevant reading for %s without a profile', (question, id) => {
    const result = run(['search', '--text', question]);
    expect(result.out.principles).toContainEqual(expect.objectContaining({ id, matchBasis: expect.any(Array) }));
  });

  it('keeps the bundled library valid', () => {
    const res = run(['validate']);
    expect(res.out.problems).toEqual([]);
  });

  it('lists and reads high-ceiling fun chassis entries and rejects missing or malformed ones', () => {
    const catalog = run(['chassis']);
    expect(catalog.status).toBe(0);
    expect(Object.keys(catalog.out.catalog as Record<string, unknown>)).toEqual(expect.arrayContaining([
      'recursive-combinator',
      'realtime-overdrive',
      'physics-momentum-chain',
      'telegraphed-tactics',
      'living-ecology-puzzle',
      'push-your-luck-extraction',
      'responsive-emergent-toy',
    ]));

    const picked = run(['chassis', 'recursive-combinator', 'realtime-overdrive']);
    expect(picked.status).toBe(0);
    const items = picked.out.chassis as Array<{ id: string; sections: Record<string, string> }>;
    expect(items.map((x) => x.id)).toEqual(['recursive-combinator', 'realtime-overdrive']);
    expect(items[0]?.sections['5 分钟后玩家会自发提出的 3 个实验']).toContain('1.');

    const missing = run(['chassis', 'unknown-chassis']);
    expect(missing.status).toBe(1);
    expect(messages(missing)).toEqual([expect.stringContaining('unknown-chassis')]);
  });
});

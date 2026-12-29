import { describe, expect, it } from 'vitest';
import { SELECTOR_LIMITS, SelectorDiagnostic } from '../packages/plugin-selector/src/diagnostic';
import { prepareSemanticProgram } from '../packages/plugin-selector/src/program';

const finish = { intent: '结束回合' };
const prepare = (intent: string) => prepareSemanticProgram({ intent });

function rejected(input: Parameters<typeof prepareSemanticProgram>[0]) {
  expect(() => prepareSemanticProgram(input)).toThrow(SelectorDiagnostic);
}

describe('semantic instructions', () => {
  it('removes preview syntax and keeps predicate commas inside the target', () => {
    expect(prepare(' 预览把距离玩家最近的一个敌人拉近。').steps).toEqual([{ intent: '把距离玩家最近的一个敌人拉近' }]);
    expect(prepare('先向右撞击，然后结束回合').program).toEqual({ version: 1, steps: [{ intent: '向右撞击' }, finish] });
    expect(prepare('先向右撞击再结束回合').steps).toEqual([{ intent: '向右撞击' }, finish]);
    expect(prepare('显示再生规则').steps).toEqual([{ intent: '显示再生规则' }]);
    expect(prepare('拉近最近的敌人，排除燃烧的；向左撞击; 预览结束回合').steps).toEqual([
      { intent: '拉近最近的敌人，排除燃烧的' }, { intent: '向左撞击' }, finish,
    ]);
  });

  it('attaches an existence condition to exactly the next action, ignoring grouped separators', () => {
    const { program, steps } = prepare('如果存在可拉取的敌人，则拉近最近的一个可拉取的敌人；如果不存在（燃烧，或持有(钥匙；盾)）的敌人, 则向右撞击，然后结束回合');
    expect(steps).toEqual([
      { intent: '拉近最近的一个可拉取的敌人', when: { exists: '可拉取的敌人' } },
      { intent: '向右撞击', when: { exists: '（燃烧，或持有(钥匙；盾)）的敌人', not: true } },
      finish,
    ]);
    expect(prepareSemanticProgram({ program }).steps).toEqual(steps);
  });

  it('rejects missing steps, unfinished conditions and unbalanced groups before binding', () => {
    for (const intent of ['', '预览', '；结束回合', '向右撞击; ', '向右撞击；；结束回合', '向右撞击，然后',
      '如果存在敌人', '如果存在，则结束回合', '如果存在敌人，则', '拉近（燃烧的敌人', '拉近敌人）', '拉近(燃烧）的敌人']) {
      rejected({ intent });
    }
    rejected({});
    rejected({ intent: '结束回合', program: { version: 1, steps: [finish] } });
    rejected({ intent: '向${dir}撞击', args: { dir: '右' } });
  });

  it('applies the same step limit to text and JSON, including skipped steps', () => {
    const steps = Array.from({ length: 32 }, () => ({ ...finish, when: { exists: '敌人', not: true } }));
    const source = steps.map(step => step.intent).join(';');
    expect(prepare(source).steps).toEqual(steps.map(() => finish));
    expect(prepareSemanticProgram({ program: { version: 1, steps } }).steps).toEqual(steps);
    rejected({ intent: `${source};结束回合` });
    rejected({ program: { version: 1, steps: [...steps, finish] } });
  });
});

describe('reusable semantic programs', () => {
  it('keeps detached templates, rebinds canonical arguments and preserves explicit dependencies on replay', () => {
    const values = { left: ['左'], right: ['右'] };
    const when = { exists: '${距离}米内的敌人', domain: 'battle', not: false };
    const after = ['ram'];
    const program = {
      version: 1, name: '推进', parameters: {
        dir: { type: 'enum', values }, 距离: { type: 'number', integer: true, min: 1, max: 5 }, enabled: { type: 'boolean' },
      },
      steps: [{ id: 'ram', intent: '预览向${dir}撞击', when }, { intent: '切换${enabled}并前进${距离}米', after }],
    };
    const first = prepareSemanticProgram({ program, args: { dir: 'right', 距离: 5, enabled: false } });
    expect(program.steps[0]!.intent).toBe('预览向${dir}撞击');
    when.exists = '其他目标';
    after[0] = 'changed';
    values.left[0] = 'changed';
    expect(first.program.steps[0]!.intent).toBe('向${dir}撞击');
    expect(first.program.parameters!.dir).toEqual({ type: 'enum', values: { left: ['左'], right: ['右'] } });
    expect(first.steps).toEqual([
      { id: 'ram', intent: '向right撞击', when: { exists: '5米内的敌人', domain: 'battle', not: false } },
      { intent: '切换false并前进5米', after: ['ram'] },
    ]);
    const second = prepareSemanticProgram({ program: JSON.parse(JSON.stringify(first.program)), args: { dir: 'left', 距离: 1, enabled: true } });
    expect(second.steps).toEqual([
      { id: 'ram', intent: '向left撞击', when: { exists: '1米内的敌人', domain: 'battle', not: false } },
      { intent: '切换true并前进1米', after: ['ram'] },
    ]);
  });

  it('does not reinterpret rendered words as command separators or preview controls', () => {
    const program = { version: 1, parameters: { word: { type: 'enum', values: { 然后: [], 预览: [] } } },
      steps: [{ intent: '${word}向右撞击${word}结束回合' }] };
    for (const word of ['然后', '预览']) {
      expect(prepareSemanticProgram({ program, args: { word } }).steps).toEqual([{ intent: `${word}向右撞击${word}结束回合` }]);
    }
  });

  it('requires distinct earlier named dependencies and a closed condition shape', () => {
    const named = { ...finish, id: 'end' };
    for (const steps of [[], Array(1), ['结束回合'], [{ ...finish, id: ' ' }], [named, named], [{ ...named, after: ['end'] }],
      [{ ...finish, after: ['end'] }, named], [named, { ...finish, after: 'end' }], [named, { ...finish, after: ['other'] }],
      [named, { ...finish, after: ['end', 'end'] }], [{ ...finish, execute: true }]]) {
      rejected({ program: { version: 1, steps } });
    }
    for (const when of [null, {}, { exists: ' ' }, { exists: '敌人', not: 'false' }, { exists: '敌人', domain: '' },
      { exists: '敌人', domain: '${where}' }, { exists: '敌人', unknown: 1 }, { exists: '${missing}' }]) {
      rejected({ program: { version: 1, steps: [{ ...finish, when }] } });
    }
    for (const program of [{ version: 2, steps: [finish] }, { version: 1, name: 42, steps: [finish] },
      { version: 1, steps: [finish], extra: true }, { version: 1, steps: [finish], parameters: null }]) rejected({ program });
  });

  it('rejects accessors without evaluating them', () => {
    const step = { get intent(): string { throw new Error('unexpected getter invocation'); } };
    rejected({ program: { version: 1, steps: [step] } });
  });

  it('never coerces argument types, executes expressions or accepts unbound declarations', () => {
    const steps = [{ intent: '调整${n}' }];
    const number = { type: 'number', min: 0, max: 10, integer: true };
    const program = { version: 1, steps, parameters: { n: number } };
    for (const args of [null, [], {}, { n: 2, extra: true }, ...[-1, 11, 2.5, Infinity, NaN, '3', true, null, '2;结束回合'].map(n => ({ n }))]) {
      rejected({ program, args });
    }
    for (const n of [{ type: 'number', min: Infinity }, { type: 'number', max: NaN }, { type: 'number', min: 3, max: 2 },
      { type: 'number', integer: 'yes' }, { type: 'number', relativeTo: 'hp' }, { type: 'string' }]) {
      rejected({ program: { ...program, parameters: { n } }, args: { n: 2 } });
    }
    for (const intent of ['调整${n', '调整${}', '调整${n + 1}', '调整${n}}', '调整$${n}', '调整${n}${unknown}', '调整${constructor}', '结束回合']) {
      rejected({ program: { ...program, steps: [{ intent }] }, args: { n: 2 } });
    }
    rejected({ program: { ...program, parameters: { n: { type: 'boolean' } } }, args: { n: 'false' } });
    const parameters = { n: { type: 'enum', values: { right: ['右'] } } };
    for (const n of ['右', 'right；结束回合', 'toString', 1]) rejected({ program: { ...program, parameters }, args: { n } });
  });

  it('bounds source and rendered lengths in actions and conditions', () => {
    const full = '敌'.repeat(SELECTOR_LIMITS.characters);
    rejected({ intent: `${full}人` });
    rejected({ program: { version: 1, steps: [{ ...finish, when: { exists: `${full}人` } }] } });
    const expands = `${full.slice(4)}\${n}`;
    for (const step of [{ intent: expands }, { ...finish, when: { exists: expands } }]) {
      const program = { version: 1, parameters: { n: { type: 'number' } }, steps: [step] };
      rejected({ program, args: { n: 10000 } });
    }
  });
});

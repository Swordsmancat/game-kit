import { describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { changedFiles, root, snapshot, temporary } from '../scripts/authoring-bench/projects.mjs';
import { referenceFiles, scope, startingPoint } from '../scripts/authoring-bench/play/tasks.mjs';
import { act, start } from '../scripts/authoring-bench/play/combat/src/core/combat.mjs';
import { checkRules } from '../scripts/authoring-bench/play/rules.mjs';

const cli = join(root, 'scripts/authoring-bench/play/index.mjs');
function play(route) {
  return [...route].reduce((state, move) => act(state, move === 'C' ? 'catch' : 'reflect'), start());
}

describe('mirror duel', () => {
  it('lets an exact lethal counter preempt fatal retaliation, but punishes a full mirror', () => {
    const choice = play('CRCC');
    expect(choice).toMatchObject({ hp: 3, boss: 9, charge: 3, turn: 4 });
    const won = act(choice, 'reflect');
    expect(won).toMatchObject({ hp: 3, boss: 0, charge: 0, status: '胜利' });
    expect(act(won, 'catch')).toEqual(won);
    expect(act(choice, 'catch')).toMatchObject({ hp: 1, boss: 9, charge: 4, status: '战斗' });
    expect(play('CRCCCR')).toMatchObject({ hp: 0, boss: 5, status: '失败' });
  });

  it('preserves a last-hit recovery and distinguishes attrition from running out of time', () => {
    expect(play('CCCRCCR')).toMatchObject({ hp: 2, boss: 0, turn: 7, status: '胜利' });
    expect(play('CCCRCRC')).toMatchObject({ hp: 1, boss: 4, turn: 7, status: '失败' });
    expect(play('CCCCC')).toMatchObject({ hp: 0, turn: 5, status: '失败' });
    expect(play('CRCRCR')).toMatchObject({ hp: 0, boss: 4, status: '失败' });
  });

  it('rejects a rule that passes early wins but grants unlimited last-turn retries', () => {
    const { results } = checkRules({ start, act });
    expect(results.胜利).toEqual(['CCCRCCR', 'CCRCCCR', 'CRCCR', 'CRCRCCR']);
    expect(() => checkRules({ start, act(state, action) {
      const next = act(state, action);
      return next.turn === 7 && next.hp && next.boss ? { ...next, status: '战斗' } : next;
    } })).toThrow(/CCCRCRC status/);
  });
});

describe('play trial isolation', () => {
  it('rejects UI fixes that also replace gameplay, and blank submissions without independent rules', () => {
    const layout = startingPoint('occlusion');
    const files = referenceFiles('occlusion', layout);
    expect(scope('occlusion', layout, files)).toMatchObject({ ok: true, changed: ['src/style.css'] });
    files.delete('src/core/game.ts');
    expect(scope('occlusion', layout, files)).toMatchObject({ ok: false, outside: ['src/core/game.ts'] });
    const blank = startingPoint('combat');
    const game = referenceFiles('combat', blank);
    expect(scope('combat', blank, game).ok).toBe(true);
    game.delete('src/core/combat.mjs');
    expect(scope('combat', blank, game)).toMatchObject({ ok: false, missing: ['src/core/combat.mjs'] });
  });

  it('preserves an independent blank submission and its prior report after failed grading', () => {
    temporary(new Map(), dir => {
      const project = join(dir, 'trial');
      const out = join(dir, 'grade.json');
      const prepare = [cli, 'prepare', 'combat', '--project', project];
      execFileSync(process.execPath, prepare);
      writeFileSync(join(project, 'index.html'), '<main>incomplete submission</main>');
      const before = snapshot(project);
      const grade = [cli, 'grade', 'combat', '--project', project, '--out', out];
      expect(spawnSync(process.execPath, grade).status).toBe(1);
      const report = readFileSync(out, 'utf8');
      expect(JSON.parse(report).attempts[0]).toMatchObject({ ok: false, rollback: { ok: true }, scope: { missing: ['src/core/combat.mjs'] } });
      expect(spawnSync(process.execPath, prepare).status).toBe(2);
      expect(spawnSync(process.execPath, grade).status).toBe(2);
      expect(readFileSync(out, 'utf8')).toEqual(report);
      expect(changedFiles(before, snapshot(project))).toEqual([]);
    });
  });
});

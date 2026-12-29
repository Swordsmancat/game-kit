import { execFile, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import contract from '../tools/asset-pipelines/selection/contract.json' with { type: 'json' };

const arena = 'packages/plugin-selector/examples/arena.json';
function command(args, input = '') {
  const run = spawnSync(process.execPath, ['scripts/selector.mjs', ...args], { cwd: import.meta.dirname + '/..', input, encoding: 'utf8' });
  return { status: run.status, result: JSON.parse(run.status === 1 ? run.stderr : run.stdout) };
}

describe('selector command', () => {
  it('corrects an omitted predicate and a strict bound before ranking', () => {
    const rows = [{ id: 'a', hostile: true, distance: 2, burning: false }, { id: 'b', hostile: true, distance: 8, burning: true }];
    const result = command(['--schema', arena, '--intent', '选择玩家周围8米内正在燃烧的最近三个敌人',
      '--candidate', 'select unit where hostile and distance < 8 order by distance limit 3', '--rows', '-'], JSON.stringify(rows));
    expect(result).toMatchObject({ status: 0, result: { verification: 'vocabulary', selection: { yes: [1] },
      revisions: [{ diagnostic: { code: 'INTENT_MISMATCH' } }] } });
  });

  it('keeps the complete same-item constraint when converting Chinese to the DSL', () => {
    const result = command(['--schema', arena, '--intent', '-'], '找出持有稀有钥匙的角色');
    expect(result).toMatchObject({ status: 0, result: { rule: { kind: 'unit', where: { some: ['carries', { all: [
      { test: ['rarity', 'eq', 'rare'] }, { test: ['category', 'eq', 'key'] },
    ] }] } } } });
  });

  it('routes explicit model requests to a chat endpoint and repairs a changed numeric value before reading local rows', async () => {
    const prompts = [];
    const server = createServer(async (req, res) => {
      let body = '';
      req.setEncoding('utf8');
      for await (const chunk of req) body += chunk;
      prompts.push(JSON.parse(JSON.parse(body).messages[1].content));
      const proposal = { domain: 'arena/v1', expression: `select unit where hostile and distance <= ${prompts.length === 1 ? '8e1' : '8'}` };
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(proposal) } }] }));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
      const intent = 'Find enemies within 8 meters';
      const endpoint = `http://127.0.0.1:${server.address().port}/v1/chat/completions`;
      const command = promisify(execFile)(process.execPath, ['scripts/selector.mjs', '--schema', arena, '--intent', intent,
        '--model', 'local', '--rows', '-'], { cwd: import.meta.dirname + '/..', encoding: 'utf8',
        env: { ...process.env, GAME_KIT_SELECTOR_ENDPOINT: endpoint, GAME_KIT_SELECTOR_API_KEY: '' } });
      command.child.stdin.end(JSON.stringify([{ id: 'private-row', hostile: true, distance: 9 }]));
      const { stdout } = await command;
      expect(JSON.parse(stdout)).toMatchObject({ verification: 'schema-only', selection: { yes: [] } });
      expect(prompts).toMatchObject([{ intent, revisions: [] }, { intent, revisions: [{ diagnostic: { code: 'INTENT_MISMATCH' } }] }]);
      expect(JSON.stringify(prompts)).not.toContain('private-row');
    } finally {
      server.close();
    }
  });

  it('accepts a rule from stdin and never silently drops an unsupported operator', () => {
    const args = ['--schema', 'tools/asset-pipelines/selection/contract.json', '--domain', 'pixel-b/v1'];
    expect(command([...args, '--rule', '-'], JSON.stringify(contract.rules.roof))).toEqual({ status: 0, result: contract.rules.roof });
    expect(command([...args, '--query', 'select pixel where alignment <= 0.5'])).toMatchObject({
      status: 1, result: { code: 'UNSUPPORTED', path: '$.where.test[1]', span: { column: 30 } },
    });
  });

  it('separates an empty relation from missing data and enforces the same-item constraint', () => {
    const args = ['--schema', arena, '--query', 'select unit where some carries(category == "key" and rarity == "rare")', '--rows', '-'];
    const rows = [{ carries: [{ category: 'key', rarity: 'common' }, { category: 'sword', rarity: 'rare' }] },
      { carries: [{ category: 'key', rarity: 'rare' }] }, { carries: [] }];
    expect(command(args, JSON.stringify(rows))).toMatchObject({ status: 0, result: { selection: { yes: [1], unknown: [] } } });
    expect(command(args, JSON.stringify([...rows, {}]))).toMatchObject({ status: 2, result: { selection: { status: 'incomplete', unknown: [3] } } });
  });
});

import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, onTestFinished } from 'vitest';
import { checkContent, contentJsonSchema } from '@game-kit/plugin-selector/generate';
import type { ProjectContent } from '@game-kit/plugin-selector/pure';

function command(...args: string[]) {
  return spawnSync(process.execPath, ['scripts/content-schema.mjs', ...args], { encoding: 'utf8', cwd: join(import.meta.dirname, '..') });
}

it('exports the real shop document without closing new IDs or making an empty reference omittable', () => {
  const result = command('--game', 'p1-2d-outpost');
  expect(result.status, result.stderr).toBe(0);
  const doc = JSON.parse(result.stdout);
  expect(doc).toMatchObject({
    $schema: 'http://json-schema.org/draft-07/schema#', additionalProperties: false, required: ['version', 'tables'],
    properties: { version: { const: 1 }, tables: { additionalProperties: false, required: ['items'] } },
  });
  const row = doc.properties.tables.properties.items.items;
  expect(row.additionalProperties).toBe(false);
  expect(row.required).toContain('requires');
  expect(row.properties.id).not.toHaveProperty('enum');
  expect(row.properties).toMatchObject({
    id: { type: 'string', pattern: '\\S' },
    cost: { type: 'integer', minimum: 1, maximum: 60, description: expect.stringContaining('Gold') },
    requires: { type: 'string', anyOf: [{ const: '' }, { pattern: '\\S' }] },
  });
});

it('uses the complete declared vocabulary and safe integer bounds, not rows, aliases or guide samples', () => {
  const codes = Array.from({ length: 19 }, (_, i) => `part-${i}`);
  const spec: ProjectContent = {
    domain: 'parts/v1', source: 'parts.json', maxChanges: 2,
    tables: { parts: {
      schema: { key: 'sku', facts: { sku: 'string', count: 'number', available: 'boolean' },
        terms: { facts: { sku: { values: Object.fromEntries(codes.map(id => [id, [`alias-${id}`]])) } } } },
      fields: { count: { integer: true, min: 0 } }, consumers: [], checks: [],
    } },
  };
  const row = contentJsonSchema(spec).properties.tables.properties.parts!.items;
  expect(row.required).toEqual(['sku', 'count', 'available']);
  expect(row.properties).toMatchObject({ sku: { enum: codes }, available: { type: 'boolean' },
    count: { type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER } });
  const check = (sku: string, count: number) => checkContent(spec,
    { version: 1, tables: { parts: [{ sku, count, available: false }] } });
  expect(check('part-18', 0).issues).toEqual([]);
  expect(() => check('alias-part-18', 0)).toThrow('tables.parts[0].sku');
  expect(check('part-18', Number.MAX_SAFE_INTEGER + 1).issues).toMatchObject([{ code: 'RANGE', field: 'count' }]);
});

it('loads a trusted external adapter without parsing or changing a broken draft, and rejects a mismatched game', () => {
  const project = mkdtempSync(join(tmpdir(), 'schema-project-'));
  onTestFinished(() => rmSync(project, { recursive: true, force: true, maxRetries: 3 }));
  writeFileSync(join(project, 'package.json'), JSON.stringify({ gameKit: { id: 'warehouse', devAdapter: 'adapter.ts' } }));
  writeFileSync(join(project, 'adapter.ts'), `export default () => ({ id: 'warehouse', content: {
    domain: 'warehouse/v1', source: 'stock.json', maxChanges: 1,
    tables: { goods: { schema: { key: 'sku', facts: { sku: 'number', weight: 'number', substitute: 'number' } },
      fields: { weight: { min: 0.25 }, substitute: { references: 'goods', optional: true } }, consumers: [], checks: [] } },
    validate() { throw new Error('a schema export must not simulate the game'); },
  } });`);
  const draft = join(project, 'stock.json');
  writeFileSync(draft, '{');
  const result = command('--project', project);
  expect(result.status, result.stderr).toBe(0);
  const row = JSON.parse(result.stdout).properties.tables.properties.goods.items;
  expect(row.properties).toMatchObject({ sku: { type: 'number' }, weight: { type: 'number', minimum: 0.25 } });
  expect(row.properties.substitute.type).toBe('number');
  expect(row.properties.substitute).not.toHaveProperty('anyOf');
  expect(row.required).toContain('substitute');
  const mismatch = command('--project', project, '--game', 'p1-2d-outpost');
  expect(mismatch.status).toBe(1);
  expect(mismatch.stdout).toBe('');
  expect(mismatch.stderr).toContain('No matching game adapter');
  expect(readFileSync(draft, 'utf8')).toBe('{');
  expect(readdirSync(project).sort()).toEqual(['adapter.ts', 'package.json', 'stock.json']);
});

// Read-only projection. Re-use the same map/v1 geometry and edit validation as selector-map.
import { hash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const root = resolve(import.meta.dirname, '../../..');
const bundle = await build({
  absWorkingDir: root, entryPoints: ['packages/plugin-selector/src/pure.ts'],
  bundle: true, platform: 'node', format: 'esm', write: false,
});
const { applyEdit, createSelectorLanguage, spatialDomain, spatialKinds, spatialView } =
  await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));

function validate(map) {
  const { revision = 0, board, protectedIds = [], rows } = map;
  if (!Number.isSafeInteger(revision) || !Array.isArray(protectedIds) || protectedIds.some(id => typeof id !== 'string')) {
    throw Error('Invalid revision or protectedIds');
  }
  const id = hash('sha256', JSON.stringify([revision, board, protectedIds, rows]));
  return spatialView(rows, board, id);
}

function project(map, view, preview) {
  const { edit, targets } = preview;
  const kind = 'object';
  const language = createSelectorLanguage({ domains: { [spatialDomain]: spatialKinds } });
  const policy = {
    fields: ['type', 'x', 'y', 'width', 'height', 'facing', 'opaque', 'marked'],
    mark: 'marked', create: true, delete: true, maxChanges: 128, protectedIds: map.protectedIds ?? [],
  };
  const selection = edit.op === 'create' ? undefined : {
    domain: spatialDomain, kind, view: view.id, status: 'complete', unknown: [], yes: targets.map(t => t.index),
  };
  const rows = applyEdit({ language, kind, view, policy, selection, edit }, preview);
  return { ...map, rows };
}

try {
  const inputs = JSON.parse(readFileSync(0, 'utf8'));
  const before = inputs[0];
  const view = validate(before);
  const results = inputs.slice(1).map(input => {
    const candidate = input.rows ? input : project(before, view, input.preview ?? input);
    validate(candidate);
    return candidate;
  });
  process.stdout.write(JSON.stringify(results));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

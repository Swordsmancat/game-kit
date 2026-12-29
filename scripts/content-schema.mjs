import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { prepareGameKitBundle } from './gameKitBuild.mjs';

const usage = `node scripts/content-schema.mjs (--game ID | --project DIR [--game ID])
  Print the project's content JSON Schema to stdout. Only load trusted local adapters.
  Associate it with the content file in your editor; do not add $schema to the file.
  Run content verify separately for project rules and cross-row checks.`;

async function run() {
  const { values: { game, project, help } } = parseArgs({ options: {
    game: { type: 'string' }, project: { type: 'string' }, help: { type: 'boolean', short: 'h' },
  } });
  if (help) return usage;
  if ((!game && !project) || game?.trim() === '' || project?.trim() === '') throw new Error(usage);

  const bundle = await prepareGameKitBundle(resolve(import.meta.dirname, '..'), 'api', game, project);
  const { loadBuiltinGameAdapters } = await import(pathToFileURL(bundle).href);
  const [adapter] = loadBuiltinGameAdapters([], game);
  if (!adapter) throw new Error(`No matching game adapter for ${game ?? project}`);
  if (!adapter.content) throw new Error(`Adapter ${adapter.id} does not declare ProjectContent`);
  const { contentJsonSchema } = await import('./selector-api.mjs');
  return JSON.stringify(contentJsonSchema(adapter.content), null, 2);
}

try {
  console.log(await run());
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

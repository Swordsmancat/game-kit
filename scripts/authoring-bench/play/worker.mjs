import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';
import { checkRules } from './rules.mjs';

const [mode, project, directory, scratch] = process.argv.slice(2);
async function run() {
  if (mode === 'rules') {
    const core = pathToFileURL(join(project, 'src/core/combat.mjs'));
    return checkRules(await import(core.href));
  }
  const { withPage } = await import('./browser.mjs');
  if (mode === 'combat' || mode === 'standalone') {
    const { duel } = await import('./duel.mjs');
    return withPage(project, scratch, page => duel(page, project, directory, mode === 'standalone'));
  }
  const { occlusion } = await import('./occlusion.mjs');
  return withPage(project, scratch, page => occlusion(page, directory, mode !== 'after', mode === 'prepare'));
}

try {
  const data = await run();
  writeFileSync(join(scratch, 'result.json'), JSON.stringify(data));
} catch (error) {
  console.error(error.stack);
  process.exitCode = 1;
}

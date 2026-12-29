import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [mode, task, before, project, scratch] = process.argv.slice(2);
const result = join(scratch, 'result.json');
try {
  const evidence = mode === 'rules'
    ? await (await import('./rules.mjs')).checkRules(task, before, project, scratch)
    : await (await import('./browser.mjs')).checkBrowser(task, project, scratch);
  writeFileSync(result, JSON.stringify({ ok: true, evidence }));
} catch (error) {
  writeFileSync(result, JSON.stringify({ ok: false, error: error.message.slice(0, 1800) }));
  process.exitCode = 1;
}

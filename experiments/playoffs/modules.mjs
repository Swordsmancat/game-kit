import { createHash } from 'node:crypto';
import { build } from 'esbuild';

export async function bundle(source, alias) {
  const result = await build({ stdin: { contents: source, resolveDir: import.meta.dirname }, alias,
    write: false, bundle: true, platform: 'node', format: 'esm', target: 'node22' });
  const bytes = result.outputFiles[0].contents;
  const api = await import('data:text/javascript;base64,' + Buffer.from(bytes).toString('base64'));
  return { bytes, api, digest: createHash('sha256').update(bytes).digest('hex') };
}

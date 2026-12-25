// Local handoff for an agent that can read one folder and write a JSON response.
// Keep a separate mailbox for each process. Publish the request only after the PNG.
import { createInterface } from 'node:readline';
import { watch } from 'node:fs/promises';
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readJson, saveJson } from './evidence.mjs';

const root = process.argv[2];
mkdirSync(root, { recursive: true });
let dir;
const closing = new AbortController();
process.stdin.once('end', () => closing.abort());
for await (const line of createInterface({ input: process.stdin })) {
  const { pngBase64, ...request } = JSON.parse(line);
  if (!dir) {
    dir = mkdtempSync(join(root, `${request.personaId ?? 'analysis'}-${request.round}-`));
    console.error(JSON.stringify({ role: request.role, requested: request.requested, personaId: request.personaId, controllerDir: dir }));
  }
  const requestPath = join(dir, 'request.json');
  const reply = join(dir, 'response.json');
  const frame = join(dir, 'current.png');
  if (pngBase64) writeFileSync(frame, Buffer.from(pngBase64, 'base64'));
  const events = watch(dir, { signal: closing.signal });
  try {
    saveJson(`${requestPath}.tmp`, { ...request, ...(pngBase64 && { frame: 'current.png' }) });
    renameSync(`${requestPath}.tmp`, requestPath);
    // The responding process atomically renames its completed response into place.
    while (!existsSync(reply)) await events.next();
    const response = readJson(reply);
    if (response.requestId !== request.requestId) throw new Error('Stale controller response');
    rmSync(requestPath);
    rmSync(reply);
    if (pngBase64) rmSync(frame);
    console.log(JSON.stringify(response));
  } catch (error) {
    if (!closing.signal.aborted) throw error;
    break;
  } finally {
    await events.return();
  }
}

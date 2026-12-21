import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync, copyFileSync, renameSync, mkdtempSync, rmSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { readMemory } from '../../scripts/design-memory.mjs';

const skill = resolve(import.meta.dirname, '../../.agents/skills/game-design');
export function readProtocol(version) {
  if (version !== 1 && version !== 2) throw new Error('Unknown study protocol');
  const file = version === 2 ? 'protocol-v2.json' : 'protocol.json';
  return JSON.parse(readFileSync(join(import.meta.dirname, file), 'utf8'));
}
const sharedReferences = ['design-core', 'systems-mechanics', 'combat-feel', 'art-direction',
  'player-psychology', 'narrative-multiplayer', 'art-motion-audio', 'level-onboarding', 'economy-monetization'];

export function fingerprint(root) {
  const hash = createHash('sha256');
  for (const path of readdirSync(root, { recursive: true }).sort()) {
    const absolute = join(root, path);
    const bytes = readFileIfRegular(absolute);
    if (bytes) hash.update(JSON.stringify([path.replaceAll('\\', '/'), bytes.length])).update(bytes);
  }
  return hash.digest('hex');
}

function readFileIfRegular(path) {
  const stat = lstatSync(path);
  if (stat.isDirectory()) return null;
  if (!stat.isFile()) throw new Error(`Expected regular file: ${path}`);
  return readFileSync(path);
}

function materials(folder, group, history, version) {
  if (group === 'A') return;
  const compact = (version === 2 ? 'BCD' : 'EF').includes(group);
  if (compact) copyFileSync(join(skill, 'SKILL.md'), join(folder, 'SKILL.md'));
  if (version === 2 && 'BC'.includes(group)) return;
  const full = 'DEF'.includes(group);
  for (const file of readdirSync(skill, { recursive: true })) {
    const path = file.replaceAll('\\', '/');
    const knowledge = /^library\/.+\.(json|md)$/.test(path) && path !== 'library/README.md';
    const reference = sharedReferences.some(name => path === `references/${name}.md`);
    const workflow = /^(scripts\/.+\.py|references\/.+\.md|library\/README\.md)$/.test(path);
    if (!(knowledge || reference || (full && workflow))) continue;
    const dest = join(folder, path);
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(join(skill, file), dest);
  }
  if (version === 1 && 'CF'.includes(group)) writeFileSync(join(folder, 'feedback.json'), JSON.stringify(history, null, 2));
}

// Only the operator sees the key. Copy one kit at a time outside the workspace.
export function prepare(root, model, version = 1) {
  if (!model?.trim()) throw new Error('Specify a pinned model version');
  const protocol = readProtocol(version);
  const memory = protocol.history && readMemory(protocol.history.project);
  const history = protocol.history?.ids.map(id => {
    const row = [...memory.decisions, ...memory.evidence].find(r => r.id === id);
    if (!row || !['user', 'playtest'].includes(row.origin)) throw new Error(`Missing human source: ${id}`);
    return row;
  });
  mkdirSync(dirname(root), { recursive: true });
  const temp = mkdtempSync(join(dirname(root), '.prepare-'));
  try {
    const batch = randomUUID();
    const jobs = [];
    for (const brief of protocol.briefs) {
      for (const [group, instruction] of Object.entries(protocol.groups)) {
        const id = randomUUID();
        const folder = join(temp, 'kits', id);
        mkdirSync(folder, { recursive: true });
        const task = { batch, job: id, prompt: brief.prompt, challenge: brief.challenge, delivery: protocol.delivery,
          model, budget: protocol.budget, accounting: protocol.accounting, instruction };
        writeFileSync(join(folder, 'task.json'), JSON.stringify(task, null, 2));
        materials(folder, group, history, version);
        jobs.push({ id, brief: brief.id, group, fingerprint: fingerprint(folder) });
      }
    }
    const manifest = JSON.stringify({ batch, model, protocol, jobs }, null, 2);
    const registration = createHash('sha256').update(manifest).digest('hex');
    writeFileSync(join(temp, 'study.json'), manifest);
    writeFileSync(join(temp, 'registration'), registration);
    renameSync(temp, root);
    return { batch, registration, kits: jobs.length, directory: relative(process.cwd(), root) };
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

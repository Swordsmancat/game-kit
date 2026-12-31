import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';

const json = file => JSON.parse(readFileSync(file, 'utf8'));
const sha = file => createHash('sha256').update(readFileSync(file)).digest('hex');

// Sample the native idle pose and the painted belfry with its walkable quay.
// Only PNGs and the pose export enter the consumer's art pipeline.
async function renderInputs(tide, work) {
  const { outputFiles } = await build({
    stdin: { resolveDir: tide, contents: `export {drawHero} from './hero.mjs'; export {quay, layer} from './quay.mjs'` },
    bundle: true, globalName: 'tide', loader: { '.png': 'dataurl' }, write: false,
  });
  const browser = await chromium.launch({ channel: 'msedge' });
  try {
    const page = await browser.newPage();
    await page.addScriptTag({ content: outputFiles[0].text });
    const images = await page.evaluate(async () => {
      const hero = tide.layer(272, 176), scene = tide.layer();
      tide.drawHero(hero, { x: 128, y: 160 });
      const quay = await tide.quay();
      quay.draw(scene, { x: 162 }, false, true, 0);
      quay.front(scene, { x: 162 }, true);
      return [hero, scene].map(ctx => ctx.canvas.toDataURL().split(',')[1]);
    });
    for (const [i, name] of ['hero.png', 'quay.png'].entries()) {
      writeFileSync(join(work, name), Buffer.from(images[i], 'base64'));
    }
  } finally { await browser.close(); }
  execFileSync(process.execPath, [join(tide, 'poses.mjs'), join(work, 'poses')]);
}

function checkTransitions(work, runTransitions) {
  runTransitions('poses/rules.json', 'joins');
  const rules = json(join(work, 'poses/rules.json'));
  const { revision, tickHz, moves, edges } = json(join(work, 'joins/report.json'));
  assert.equal(revision, rules.revision);
  assert.equal(tickHz, 60);
  const spans = [], heels = [];
  for (const [action, spec] of Object.entries(rules.moves)) {
    const move = moves[action];
    assert.deepEqual(move.skipped, []);
    assert.equal(move.geometry.length, spec.geometry.length);
    for (const [i, check] of move.geometry.entries()) {
      const expected = spec.geometry[i];
      assert.deepEqual(check.points, expected.points);
      assert.deepEqual(check.missing, [], action);
      assert.deepEqual(check.flagged, [], action);
      if (expected.slots) assert.deepEqual(check.samples.map(s => s.slot), expected.slots);
      const samples = check.points[0] === 'heel' ? heels : spans;
      for (const sample of check.samples) samples.push(sample.errorPx);
    }
  }
  assert.equal(spans.length, 300);
  assert.equal(heels.length, 216);
  assert.ok(Math.max(...spans) <= 1.5);
  assert.equal(Math.max(...heels), 0);
  const contacts = ['strike-hammer', 'strike-sword', 'strike-hammer-recovery', 'strike-hammer-late'].map(name => {
    const point = moves[name].events.find(e => e.name === 'contact');
    assert.equal(point.deltaTicks, 0);
    return point.firstTick;
  });
  assert.deepEqual(contacts, [21, 10, 21, 22]);
  assert.equal(edges.length, 10);
  const pairs = edges.reduce((sum, edge) => sum + edge.pairs.length, 0);
  assert.equal(pairs, 107);
  for (const edge of edges) {
    for (const asset of [edge.preview, edge.overlay]) {
      assert.match(asset, /^[\w-]+\.a?png$/);
      assert.ok(statSync(join(work, 'joins', asset)).size > 0);
    }
  }

  // Override one contact annotation without altering the original sheets or their revision.
  const hammer = rules.moves['strike-hammer'];
  const slip = { ...rules, edges: [rules.edges.find(e => e.from === 'strike-hammer' && e.to === 'swap-hammer')],
    moves: { 'strike-hammer': { ...hammer, eventTicks: { contact: 22 }, points: { 21: { grip: [0, 0], heel: [117, 158] } } },
      'swap-hammer': rules.moves['swap-hammer'] } };
  writeFileSync(join(work, 'slip.json'), JSON.stringify(slip));
  runTransitions('slip.json', 'negative');
  const negative = json(join(work, 'negative/report.json')).moves['strike-hammer'];
  assert.equal(negative.events[0].deltaTicks, -1);
  const [grip, heel] = negative.geometry;
  assert.deepEqual(grip.flagged, [21]);
  assert.deepEqual(grip.samples[21].offInk, ['grip']);
  assert.equal(grip.samples[21].outsideTolerance, true);
  assert.deepEqual(heel.flagged, [21]);
  assert.equal(heel.samples[21].errorPx, 3);
  return { pairs, contacts, gripSamples: spans.length, maxGripErrorPx: Math.max(...spans), heelSamples: heels.length,
    maxHeelErrorPx: Math.max(...heels), negative: { flagged: grip.flagged, heelSlipPx: heel.samples[21].errorPx, deltaTicks: negative.events[0].deltaTicks } };
}

export async function verifyArtConsumer(game, repoRoot, out) {
  const work = join(game, 'art-consumer');
  mkdirSync(work);
  const windows = process.platform === 'win32';
  const npm = (cwd, ...args) => execFileSync(windows ? 'npm.cmd' : 'npm',
    ['run', '--silent', ...args.map(arg => windows && arg.includes(' ') ? `"${arg}"` : arg)],
    { cwd, shell: windows, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024,
      env: { ...process.env, NODE_PATH: '', npm_config_offline: 'true', PYTHONUTF8: '1' } });
  const sync = JSON.parse(npm(game, 'gk:sync-skills'));
  assert.deepEqual(sync.conflicts, []);
  const skills = ['game-design', 'pixel-art', 'local-art', 'pixelfx'];
  for (const name of ['mill', 'cave', 'tide']) {
    const file = `.agents/skills/pixel-art/references/${name}-reference.png`;
    assert.equal(sha(join(game, file)), sha(join(repoRoot, file)), file);
  }
  for (const name of skills) {
    assert.ok(sync.skills.includes(name));
    const path = `.agents/skills/${name}/SKILL.md`;
    assert.equal(sha(join(game, path)), sha(join(repoRoot, path)), path);
  }
  await renderInputs(join(repoRoot, 'tools/asset-pipelines/tide-bell'), work);
  // npm runs scripts at the package root. Keep all CLI paths relative to that root.
  const art = (command, ...args) => npm(game, 'gk:art', '--', command, ...args);
  const base = 'art-consumer/';
  const run = (command, ...args) => art(command, ...args, '--out', base + command);
  const foot = [162, 294];
  run('direction', '--look', 'Indigo armor and brass', '--light', 'Amber sunset from the left',
    '--hero', 'Knight with a raised hammer', '--scene', 'Belfry beyond a stone quay',
    '--source-size', '640x360', '--foot', foot.join(','));
  run('master', base + 'hero.png', '--height', '96', '--key', 'alpha', '--canvas', '160x112', '--colors', '48');
  const master = json(join(work, 'master/master.json'));
  assert.equal(master.visibleXYWH[3], 96);
  assert.equal(master.sourceSha256, sha(join(work, 'hero.png')));
  const sprite = base + 'master/sprite.png';
  const actor = sha(join(game, sprite));
  assert.equal(actor, master.spriteSha256);
  writeFileSync(join(work, 'idle-plan.json'), JSON.stringify({ direction: 'right', fps: 8 }));
  run('idle', sprite, '--frames', '8', '--plan', base + 'idle-plan.json');
  run('backdrop', base + 'quay.png', '--size', '640x360', '--sampling', 'nearest', '--colors', '48',
    '--actor', sprite, '--foot', foot.join(','));
  run('dailies', sprite, '--idle', base + 'idle', '--backdrop', base + 'backdrop', '--direction', base + 'direction/direction.json');
  const idle = json(join(work, 'idle/motion.json'));
  const bg = json(join(work, 'backdrop/backdrop.json'));
  const daily = json(join(work, 'dailies/dailies.json'));
  assert.equal(idle.reference.sha256, actor);
  assert.ok(idle.distinctFrames > 1);
  assert.equal(idle.feetLocked, true);
  assert.ok(idle.lockedPixels > 0);
  assert.equal(bg.sourceSha256, sha(join(work, 'quay.png')));
  assert.deepEqual(bg.size, [640, 360]);
  assert.equal(bg.placement.actorSha256, actor);
  assert.equal(daily.inputs.master, actor);
  assert.deepEqual(daily.inputs.foot, foot);
  assert.deepEqual(daily.frames.map(f => f.durationMs), Array(8).fill(125));
  assert.deepEqual(daily.warnings.map(w => w.check), bg.checks.warnings);
  for (const frame of daily.frames) {
    assert.match(frame.rgba, /^\d+\.png$/);
    assert.ok(statSync(join(work, 'dailies', frame.rgba)).size > 0);
  }
  const transitions = checkTransitions(work, (plan, dir) =>
    art('transitions', base + 'poses', '--plan', base + plan, '--out', base + dir));
  cpSync(work, join(out, 'art'), { recursive: true });
  const paths = { world: 'art/dailies/world.png', motion: 'art/dailies/motion.apng',
    review: 'art/joins/index.html', negative: 'art/negative/report.json' };
  for (const path of Object.values(paths)) assert.ok(statSync(join(out, path)).size > 0, path);
  // The standalone reviewer must still resolve its sheets after the SDK project is removed.
  const html = readFileSync(join(out, paths.review), 'utf8');
  const sheets = [...html.matchAll(/"sheet"\s*:\s*"([^"]+)"/g)];
  assert.equal(sheets.length, 9);
  for (const [, sheet] of sheets) {
    assert.match(sheet, /^[\w-]+\.png$/);
    assert.ok(statSync(join(out, 'art/joins', sheet)).size > 0, sheet);
  }
  return { skills, actor, foot, idleFrames: daily.frames.length, distinctFrames: idle.distinctFrames,
    lockedPixels: idle.lockedPixels, warnings: daily.warnings, transitions, ...paths };
}

import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { describe, expect, it, onTestFinished } from 'vitest';
import { initPersonaPanel } from '../scripts/play-evidence/persona-panel.mjs';
import { runLivePanel } from '../scripts/play-evidence/persona-live.mjs';
import { mailbox } from '../scripts/play-evidence/persona-client.mjs';
import { protocolFor, receipt, validateAnalysis } from '../scripts/play-evidence/persona-protocol.mjs';
import { summarizeTimings } from '../scripts/play-evidence/persona-timing.mjs';
import { runStudyCommand } from '../scripts/play-evidence/persona-study.mjs';

const personas = ['first-time-novice', 'gardener-cozy-wanderer'];
const conditions = { model: 'fixture', build: 'demo', prompt: 'neutral', platform: 'edge', seed: '123', scenario: 'opening' };
const config = { genreId: 'cozy-companion', mode: 'focused', focus: 'private-topic', personaIds: personas, conditions };
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const cli = async (...args) => JSON.parse((await promisify(execFile)(process.execPath,
  ['scripts/play-evidence/persona-panel.mjs', ...args], { timeout: 15000 })).stdout);

function workspace() {
  const root = resolve('test-results');
  mkdirSync(root, { recursive: true });
  const dir = mkdtempSync(join(root, '.panel-roles-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

describe('independent protocols', () => {
  it('freezes the exact selected audience without adding untested profiles and rejects mismatched runs', async () => {
    const outRoot = workspace();
    const focused = await initPersonaPanel({ ...config, outRoot, budget: 14 });
    expect(focused.roster.map(x => x.personaId)).toEqual(personas);
    expect(focused.roster.reduce((n,r) => n + r.normalizedWeight, 0)).toBeCloseTo(1);
    expect(read(focused.briefFiles[personas[0]].explore)).not.toHaveProperty('focus');
    const quick = await initPersonaPanel({ genreId: config.genreId, mode: 'quick', outRoot, conditions });
    const full = await initPersonaPanel({ genreId: config.genreId, mode: 'full', outRoot, conditions });
    expect(quick.roster.length).toBeLessThan(full.roster.length);
    await expect(runLivePanel({ panelDir: quick.panelDir, guide: 'secret' })).rejects.toThrow(/极速/);
    await expect(runLivePanel({ panelDir: focused.panelDir, budget: 15 })).rejects.toThrow(/预算/);
    await expect(runLivePanel({ panelDir: focused.panelDir, concurrency: 3 })).rejects.toThrow(/concurrency/);
    await expect(initPersonaPanel({ ...config, outRoot, focus: '' })).rejects.toThrow(/focus/);
    await expect(initPersonaPanel({ ...config, outRoot, personaIds: [personas[0], personas[0]] })).rejects.toThrow(/重复/);
    await expect(initPersonaPanel({ ...config, outRoot, mode: 'quick', personaIds: undefined, budget: 9 })).rejects.toThrow(/预算/);
    await expect(initPersonaPanel({ ...config, outRoot, roles: { play: { model: 'different', effort: 'low' } } })).rejects.toThrow(/模型/);
  });

  it('does not treat requests as actual model receipts, unreported cost as zero, or wrong-frame guesses as audited judgments', () => {
    const protocol = protocolFor({ ...config, model: 'fixture', count: 2 });
    const requested = protocol.roles.play;
    expect(() => receipt({}, requested)).toThrow(/回执/);
    expect(() => receipt({ runtime: { ...requested, effort: 'high' } }, requested)).toThrow(/回执/);
    expect(() => receipt({ runtime: requested, usage: { costUsd: -2 } }, requested)).toThrow(/usage/);
    const report = { protocol, runs: [{ personaId: 'p', sessionId: 's', actions: 2, decisions: [{ stepIndex: 1 }, { stepIndex: 3 }] }],
      feedback: { tasks: [] } };
    const row = { personaId: 'p', sessionId: 's', kind: 'misread', stepIndex: 1, reason: 'wrong glyph' };
    const submit = adjudications => validateAnalysis({ summary: 'test', runtime: protocol.roles.analysis, adjudications, recommendations: [] }, report);
    for (const rows of [[row, row], [{ ...row, sessionId: 'other' }], [{ ...row, stepIndex: 2 }]]) expect(() => submit(rows)).toThrow(/复核/);
    const timing = summarizeTimings(report);
    expect(timing.inputGap.medianMs).toBeNull();
    expect(timing.clocks[0].gameMs).toBeNull();
    expect(timing.quality.errorRate).toBeNull();
    expect(timing.usage.play.costUsd).toBeNull();
  });

  it('does not add overlapping capture spans or count restored clocks, review latency and explicit waits as automatic rewards', () => {
    const run = { startedAt: '2026-01-01T00:00:00Z', finishedAt: '2026-01-01T00:00:04Z', actions: 2, durationMs: 4000,
      waitsMs: 2000, decisions: [{ stepIndex: 1, elapsedMs: 100 }, { stepIndex: 2, elapsedMs: 500 }] };
    const sample = { before: { generation: 1, gameMs: 200, resource: 3 }, after: { generation: 1, gameMs: 350, resource: 5 }, controllerMs: 100 };
    const t = summarizeTimings({ runs: [{ ...run, personaId: 'a', samples: [{ ...sample, usage: { costUsd: 0.1 } },
      { ...sample, after: { ...sample.after, generation: 2 } }, { ...sample, finalFrame: true, controllerMs: 800 }] },
      { ...run, personaId: 'b', finishedAt: '2026-01-01T00:00:05Z' }],
      adjudications: [{ kind: 'unknown' }, { kind: 'correct' }, { kind: 'misclick' }],
      fork: { starts: [{ id: 'first-affordable', startMs: 300 }], stepMs: 50, budgetMs: 1000, resource: 'gold' } });
    expect(t).toMatchObject({ captureSpanMs: 5000, inputGap: { n: 2, medianMs: 400 }, response: { n: 2, medianMs: 100 },
      usage: { play: { requests: 3, costUsd: 0.1, costUsdReported: 1 } }, quality: { errorRate: 0.5, unknown: 1 } });
    expect(t.clocks[0]).toMatchObject({ controllerMs: 200, finalFrameMs: 800, gameMs: 150, observed: 1, resourceChange: 2, crossedReference: 1 });
  });

  it('keeps a rejected wheel operation local and consumes the next pixel request exactly once', async () => {
    const dir = workspace();
    const file = join(dir, 'request.json');
    const requested = { model: 'fixture', effort: 'low' };
    writeFileSync(file, JSON.stringify({ requestId: 'one', role: 'play', requested, frame: 'current.png', remainingBudget: 1 }));
    const client = mailbox(dir, requested);
    await client.next();
    expect(() => client.send({ action: { kind: 'wheel', x: 1, dx: 0, dy: 4 } })).toThrow(/滚轮/);
    expect(existsSync(join(dir, 'response.json'))).toBe(false);
    const next = client.step({ action: { kind: 'wheel', dx: 0, dy: 4 } });
    expect(read(join(dir, 'response.json')).requestId).toBe('one');
    writeFileSync(file, JSON.stringify({ requestId: 'two', role: 'play', requested, frame: 'current.png', remainingBudget: 0 }));
    expect((await next).requestId).toBe('two');
    expect(() => client.send({ action: { kind: 'click', x: 3, y: 4 } })).toThrow(/预算/);
  });
});

// A deterministic, explicitly named protocol fixture. Not a measure of any deployed model.
const controller = `import { createInterface } from 'node:readline';
for await(const line of createInterface({input:process.stdin})) {
  const p=JSON.parse(line);
  const role=p.role;
  const runtime={model:'fixture',effort:{play:'low',review:'medium',analysis:'high'}[role]};
  const send=body=>console.log(JSON.stringify({requestId:p.requestId,runtime,usage:{inputTokens:30,outputTokens:5,costUsd:0.002},...body}));
  if(role==='play') {
    if(/private-topic|hidden-check|elapsedGame|gold|reviewTemplate|veto|rootCause/.test(JSON.stringify({...p,pngBase64:''}))) throw Error('spoiler');
    if(p.view!=='zoom' || Buffer.from(p.pngBase64,'base64').readUInt32BE(16)!==2560 || p.viewport.width!==1280) throw Error('image coordinates');
    if(p.remainingBudget) send({stage:'opening',target:'change',expectation:'new color',action:{kind:'click',x:p.personaId.startsWith('first')?50:200,y:50}});
    else send({previous:{observation:'different color',matchedExpectation:true}});
  } else if(role==='review') {
    if(p.decisions.length!==1 || !p.media.frames['frame-001.png'] || p.runs) throw Error('wrong review scope');
    send({result:{verdict:'mixed',facts:{bestMoment:'color',worstOrBoringMoment:'glyph',exploitOrConfusion:'text'},
      domains:{'ux-feel':{score:2,reach:'verified',fact:'color changed',summary:'unclear why',rootCause:'explanation',evidence:[p.steps[0].evidence]}}}});
  } else {
    const [hit,good]=p.runs;
    send({result:{summary:'one questionable reading',adjudications:[{personaId:hit.personaId,sessionId:hit.sessionId,stepIndex:1,kind:'misread',reason:'glyph'},
      {personaId:good.personaId,sessionId:good.sessionId,stepIndex:1,kind:'correct',reason:'green'}],
      assessments:[{id:p.checks[0].id,personaId:good.personaId,sessionId:good.sessionId,stepIndex:1,passed:true,reason:'green'}],
      recommendations:[{id:p.feedback.tasks[0].id,action:'show label',acceptance:'recognizes label',counterexample:'does not need label'}]}});
  }
}`;

it.runIf(process.platform === 'win32' || process.env.E2E_CHANNEL)('routes isolated play, review and analysis with observed clock data, quarantine and immutable sources', async () => {
  const dir = workspace();
  const script = join(dir,'host.mjs');
  writeFileSync(script, controller);
  const server = createServer((_req, res) => {
    res.setHeader('Content-Type', 'text/html');
    res.end(`<body style="background:blue"><script>
      let ms=0;window.__GAME_KIT_DEV__={replayProgress:()=>({generation:1}),dispatch:()=>({ok:true,data:{elapsedGame:++ms,gold:ms*2}})};
      onclick=e=>document.body.style.background=e.clientX===50?'red':'green';
    </script></body>`);
  });
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
  onTestFinished(()=>new Promise(ok=>server.close(ok)));
  const plan = { issues:[{ id:'color', kind:'fix', criterion:'hidden-check', personaIds:[personas[1]] }] };
  const { panelDir } = await initPersonaPanel({ ...config, outRoot: dir, plan, view: 'zoom', budget: 1, clock: { time:'elapsedGame', resource:'gold' } });
  const url = `http://127.0.0.1:${server.address().port}/`;
  const args = [panelDir, '--controller', script];
  const live = await cli('live', ...args, '--url', url, '--channel', process.env.E2E_CHANNEL ?? 'msedge');
  expect(live.sessions.map(r => r.personaId)).toEqual(personas);
  const original = read(live.sessions[0].playtestRecordPath);
  expect(readFileSync(join(live.sessions[0].playtestRecordPath,'..',original.frames[0])).readUInt32BE(16)).toBe(1280);
  const files = await cli('review', ...args);
  const plain = await cli('aggregate', panelDir, '--phase', 'blind');
  const baseline = read(plain.reportPath);
  expect(baseline.feedback.tasks[0].personaIds).toEqual(personas);
  const { reportPath } = await cli('analyze', ...args);
  const report = read(reportPath);
  expect(report).toMatchObject({ valid:true, scope:'targeted',analysisRuntime:{effort:'high'}, feedback:{tasks:[{action:'show label',personaIds:[personas[1]]}]},
    assessments:[{id:'color',criterion:'hidden-check',passed:true,stepIndex:1}],
    timing:{usage:{play:{requests:4,costUsd:0.008},review:{requests:2},analysis:{requests:1}},quality:{actions:2,judged:2,misread:1}} });
  expect(report.timing.clocks[0]).toMatchObject({ observed:1,gameMs:1,resourceChange:2 });
  expect(report.runs[0]).toMatchObject({ concurrency:2, runtime:{effort:'low'},reviewRuntime:{effort:'medium'} });
  expect(runStudyCommand('repeat',[reportPath, reportPath]).excluded[0].reasons.join(' ')).toContain('disputed');
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch(process.env.E2E_CHANNEL === 'bundled' ? {} : { channel: process.env.E2E_CHANNEL ?? 'msedge' });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const { pathToFileURL } = await import('node:url');
    await page.goto(pathToFileURL(plain.htmlPath).href);
    await page.locator('#checks button').click({ timeout: 3000 });
    expect(await page.locator('#media img').getAttribute('alt')).toBe('frame-001.png');
    expect(await page.locator('#actor').inputValue()).toBe(personas[1]);
    expect(await page.locator('#entry').innerText()).toContain('green');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally { await browser.close(); }
  const changed = read(files.files[0]);
  changed.domains['ux-feel'].summary='changed';
  writeFileSync(files.files[0], JSON.stringify(changed));
  await expect(cli('aggregate', panelDir, '--phase', 'blind')).rejects.toThrow(/不一致/);
}, 25000);

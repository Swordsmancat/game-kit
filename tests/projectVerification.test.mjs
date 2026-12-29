import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join } from 'node:path';
import { expect, it, onTestFinished } from 'vitest';
import { planProjectRoutes } from '../scripts/content-verification/project-routes.mjs';

const firstRow = `
  async quote({runtime, tables, observe}) { observe('ticket price', (await runtime.rules()).open().quote, tables.goods[0].cost); },
  async purchase({runtime, tables, samples, observe}) {
    await runtime.visit(samples, async page => {
      await page.locator('button').first().click();
      observe('paid', await page.locator('output').textContent(), String(20 - tables.goods[0].cost));
      await runtime.shot(page, samples);
    }, {entry:'dock.html'});
  }`;

const bySku = {
  scope: { quote: 'target', purchase: 'target', saved: 'representative', totals: 'aggregate' },
  rulesChecks: ['totals'],
  handlers: `
    async quote({runtime, tables, targets, observe}) {
      const {open} = await runtime.rules();
      for (const target of targets) {
        const offer = open(target.id);
        observe('price', offer.quote, tables.goods.find(row => row.sku === target.id).cost,
          {target, observed:{table:'goods', id:offer.sku}});
      }
    },
    async purchase({runtime, tables, targets, samples, observe}) {
      await runtime.visit(samples, async page => {
        const output = page.locator('output');
        for (const target of targets) {
          const button = page.locator('button[data-sku="' + target.id + '"]');
          if (!await button.count()) continue;
          await button.click();
          const item = tables.goods.find(row => row.sku === target.id);
          observe('paid', await output.textContent(), String(20 - item.cost),
            {target, observed:{table:'goods', id:await output.getAttribute('data-sku')}});
        }
      }, {entry:'dock.html'});
    }`,
};

function shop({ scope, handlers = firstRow, rulesChecks = ['purchase'] } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'gk-sku-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true, maxRetries: 3 }));
  mkdirSync(join(root, 'src/dev'), { recursive: true });
  const write = (file, content) => writeFileSync(join(root, file), content);
  const rows = [{ sku: 'ticket', cost: 7, title: '船票', needs: '' }, { sku: 'cabin', cost: 8, title: '船舱', needs: 'ticket' }];
  const update = () => write('items.json', JSON.stringify({ version: 1, tables: { goods: rows } }));
  update();
  write('package.json', JSON.stringify({ type: 'module', gameKit: { id: 'passage' } }));
  write('src/dev/adapter.ts', `import { open, buy } from '../rules.js';
    export default () => ({ id:'passage', title:'Passage', gameVersion:'1', contentVersion:'1', modes:['headless'],
      defaultScenario:'dock', scenarios:[{id:'dock', description:'Dock', defaultSeed:1, origin:'gameplay', createInitialState:()=>open()}],
      actions:[{kind:'buy',description:'Buy ticket',example:{kind:'buy'}}], policies:[], metrics:[], parameters:{version:'1',parameters:[]},
      applyAction(state) {return {state:buy(state),events:[]}}, summarizeState: state => state.gold, extractCheckpoint: state => state.gold,
      content:{ domain:'ferry/v1', source:'items.json', maxChanges:5,
        tables:{goods:{schema:{key:'sku',facts:{sku:'string',cost:'number',title:'string',needs:'string'}},
          fields:{sku:{},cost:{writable:true,min:1},title:{writable:true},needs:{references:'goods',optional:true}},
          consumers:['desk'],checks:['purchase']}},
        verification:{fields:{goods:{cost:['purchase','saved'],title:['label'],needs:['not-registered']}},
          scope:${JSON.stringify(scope)},requires:{purchase:['quote']},files:{'src/rules.js':${JSON.stringify(rulesChecks)},'dock.html':['purchase']}} } });`);
  const rules = `import stock from '../items.json';
    export const open = (sku = 'ticket') => {
      const row = stock.tables.goods.find(item => item.sku === sku);
      return { gold: 20, quote: row.cost, sku: row.sku };
    };
    export const total = () => stock.tables.goods.reduce((sum,row) => sum + row.cost, 0);
    export const buy = state => ({...state, gold: state.gold - state.quote});`;
  write('src/rules.js', rules);
  write('index.html', '<a href="dock.html">Harbor</a>');
  const dock = `<output></output><script type="module">
    import {open,buy} from './src/rules.js'; import stock from './items.json';
    const output = document.querySelector('output');
    for (const item of stock.tables.goods) {
      const button = document.createElement('button');
      button.dataset.sku = item.sku;
      button.textContent = item.title;
      document.body.append(button);
      button.onclick = () => {
        const receipt = buy(open(item.sku));
        output.dataset.sku = receipt.sku;
        output.textContent = receipt.gold;
      };
    }</script>`;
  write('dock.html', dock);
  write('src/dev/content-checks.mjs', `export const domain = 'ferry/v1', source = 'items.json', modules = ['./src/rules.js'];
    export const checks = {
      ${handlers},
      async totals({runtime, tables, observe}) {
        observe('total', (await runtime.rules()).total(), tables.goods.reduce((sum,row) => sum + row.cost, 0));
      },
      async saved({runtime, before, observe}) {
        const old = (await runtime.oldRules()).open();
        const receipt = (await runtime.rules()).buy(old);
        observe('stored quote', receipt.gold, 20 - before.tables.goods[0].cost, {observed:{table:'goods',id:receipt.sku}});
      },
      async label({runtime, tables, samples, observe}) {
        await runtime.visit(samples, async page => observe('translated name', await page.locator('button').first().innerText(), tables.goods[0].title), {entry:'dock.html'});
      }
    };`);
  const call = (...args) => {
    const proc = spawnSync(process.execPath, ['scripts/game-kit.mjs', '--project', root, 'content', ...args], { encoding: 'utf8', timeout: 20000 });
    if (!proc.stdout) throw proc.error ?? new Error(proc.stderr);
    const result = JSON.parse(proc.stdout);
    const evidence = result.data?.verification?.evidence;
    if (evidence) onTestFinished(() => rmSync(dirname(evidence), { recursive: true, force: true }));
    return result;
  };
  const previous = join(root, 'before.json');
  expect(call('snapshot', '--output', previous).ok).toBe(true);
  return { root, rows, write, update, rules, dock, verify: (...args) => call('verify', '--previous', previous, ...args) };
}

it('keeps default reports temporary and exports portable failed checks without overwriting a previous run', () => {
  const { root, rows, update, verify } = shop({ handlers: `
    quote({tables, observe}) { observe('price', tables.goods[0].cost, 7); },
    purchase() { throw new Error('blocked'); }` });
  rows[0].cost = 9;
  update();
  const original = verify().data.verification;
  expect(isAbsolute(original.evidence)).toBe(true);
  expect(basename(dirname(original.evidence))).toMatch(/^game-kit-verification-/);
  const dir = join(root, 'results', 'first');
  const receipt = join(root, 'cli.json');
  const result = verify('--evidence-dir', dir, '--output', receipt);
  expect(result.ok).toBe(false);
  expect(result.data.verification.status).toBe('failed');
  expect(JSON.parse(readFileSync(receipt)).data.verification.evidence).toBe(join(dir, 'report.json'));
  const saved = readFileSync(join(dir, 'report.json'), 'utf8');
  expect(verify('--evidence-dir', dir).error.code).toBe('REQUEST_CONFLICT');
  expect(readFileSync(join(dir, 'report.json'), 'utf8')).toBe(saved);
  const moved = join(root, 'moved');
  renameSync(dir, moved);
  const report = JSON.parse(readFileSync(join(moved, 'report.json')));
  expect(report).toMatchObject({ status: 'failed', evidence: 'report.json', environment: 'workspace' });
  for (const check of [...report.checks, ...report.coverage.flatMap(reason => reason.results)]) {
    expect(isAbsolute(check.evidence)).toBe(false);
    const log = JSON.parse(readFileSync(join(moved, check.evidence)));
    expect(log).toMatchObject({ id: check.id, evidence: check.evidence });
    if (check.id === 'quote') expect(log.samples).toMatchObject([{ actual: 9, expected: 7 }]);
  }
}, 20000);

it('preserves completed checks when the runner exits before the next check can finish', () => {
  const { root, rows, update, verify } = shop({ handlers: `
    quote({tables, observe}) { observe('price', tables.goods[0].cost, 9); },
    purchase({runtime}) { runtime.progress({stage:'checkout'}); process.exit(17); }` });
  rows[0].cost = 9;
  update();
  const dir = join(root, 'interrupted');
  const result = verify('--evidence-dir', dir);
  expect(result.ok).toBe(false);
  expect(result.data.verification).toMatchObject({ status: 'unverified', evidence: join(dir, 'report.json') });
  const report = JSON.parse(readFileSync(result.data.verification.evidence));
  expect(report).toMatchObject({ status: 'unverified', incomplete: true });
  expect(report.pending).toContain('purchase');
  expect(JSON.parse(readFileSync(join(dir, 'progress.json')))).toMatchObject({ complete: false, stage: 'checkout' });
  const quote = report.checks.find(check => check.id === 'quote');
  expect(JSON.parse(readFileSync(join(dir, quote.evidence))).samples).toMatchObject([{ actual: 9, expected: 9 }]);
  const unsafe = join(root, 'src', 'export');
  expect(verify('--evidence-dir', unsafe).ok).toBe(false);
  expect(existsSync(unsafe)).toBe(false);
}, 20000);

const browser = it.runIf(process.platform === 'win32' || process.env.E2E_CHANNEL);
browser('runs a project-defined browser route on a non-id key and keeps translations out of the economy checks', () => {
  const { root, rows, update, verify, rules, write } = shop();
  rows[0].cost = 9;
  update();
  const dir = join(root, 'screenshots');
  const price = verify('--evidence-dir', dir);
  expect(price.ok, JSON.stringify(price.error ?? price.data.verification)).toBe(true);
  expect(price.data.impact.affected).toContainEqual({ table:'goods', id:'cabin' });
  const { checks, evidence } = price.data.verification;
  expect(checks.map(check => check.id)).toEqual(['source.revision', 'quote', 'purchase', 'saved']);
  const shot = samples(checks[2]).find(sample => sample.image);
  expect(isAbsolute(shot.image)).toBe(false);
  expect(readFileSync(join(dir, shot.image)).subarray(1, 4).toString()).toBe('PNG');
  expect(JSON.parse(readFileSync(evidence)).coverage).toMatchObject([{ field:'cost', id:'ticket', results:[
    {status:'passed',scope:'route'}, {status:'passed',scope:'route'}] }]);
  rows[0].cost = 7;
  rows[0].title = '渡船票';
  update();
  expect(verify().data.verification.checks.map(check => check.id)).toEqual(['source.revision', 'label']);
  rows[0].title = '船票';
  update();
  write('src/rules.js', rules.replace('20, quote:', '20, quote: 1 +'));
  expect(verify().data.verification.checks).toMatchObject([{status:'passed'},{id:'quote',status:'failed'},{id:'purchase',status:'unverified'}]);
  write('src/rules.js', rules.replace('state.gold - state.quote', 'state.gold + state.quote'));
  expect(verify().data.verification.checks.at(-1)).toMatchObject({id:'purchase',status:'failed'});
  write('src/rules.js', rules + '\n');
  expect(verify().data.verification.status).toBe('passed');
  write('src/rules.js', rules);
  write('dock.html', '<button onclick="document.querySelector(\'output\').textContent=20">Buy</button><output></output>');
  expect(verify().data.verification.checks.at(-1)).toMatchObject({id:'purchase',status:'failed'});
}, 30000);

const samples = check => JSON.parse(readFileSync(check.evidence)).samples;

browser('limits a legacy first-row comparison to the route and rejects it as evidence for cabin', () => {
  for (const scope of [undefined, {purchase:'target'}]) {
    const { rows, update, verify } = shop({ scope });
    rows[1].cost = 12;
    update();
    const result = verify();
    const { checks, coverage } = result.data.verification;
    const purchase = checks.find(check => check.id === 'purchase');
    expect(samples(purchase).filter(sample => sample.label === 'paid')).toMatchObject([{actual:'13', expected:'13'}]);
    expect(result.ok).toBe(!scope);
    expect(coverage[0]).toMatchObject({ id:'cabin', results:[
      {id:'purchase', scope:scope ? 'target' : 'route', status:scope ? 'unverified' : 'passed'},
      {id:'saved', scope:'route', status:'passed'},
    ] });
    if (scope) expect(purchase.targets).toEqual([{table:'goods', id:'cabin', status:'unverified'}]);
    else expect(purchase).not.toHaveProperty('targets');
  }
}, 20000);

browser('buys the actual second SKU, keeps a saved ticket representative, and batches both SKUs on one page', () => {
  const { rows, update, verify, rules, write } = shop(bySku);
  rows[1].cost = 12;
  update();
  const second = verify().data.verification;
  const cabin = {table:'goods', id:'cabin'};
  expect(second).toMatchObject({environment:'workspace', status:'passed', checks:[
    {id:'source.revision'}, {id:'quote', scope:'target', targets:[{...cabin,status:'passed'}]},
    {id:'purchase', scope:'target', targets:[{...cabin,status:'passed'}]}, {id:'saved',scope:'representative'},
  ]});
  expect(samples(second.checks[1])).toEqual([{label:'price', target:cabin, observed:cabin, actual:12, expected:12}]);
  expect(samples(second.checks[2])).toEqual([{label:'paid', target:cabin, observed:cabin, actual:'8', expected:'8'}]);
  expect(samples(second.checks[3])).toMatchObject([{observed:{id:'ticket'}, actual:13}]);
  expect(second.coverage[0].results[1]).toMatchObject({scope:'representative',status:'passed'});
  expect(second.checks[3]).not.toHaveProperty('targets');
  rows[0].cost = 9;
  update();
  const both = verify().data.verification;
  expect(both.status).toBe('passed');
  expect(both.timings.entries).toBe(1);
  expect(samples(both.checks[2])).toMatchObject([{observed:{id:'ticket'},actual:'11'}, {observed:cabin,actual:'8'}]);
  expect(both.coverage.map(reason => [reason.id, reason.results[0].status])).toEqual([['ticket','passed'],['cabin','passed']]);
  rows[0].cost = 7;
  rows[1].cost = 8;
  update();
  write('src/rules.js', rules + '\n');
  const file = verify().data.verification;
  expect(file.coverage).toMatchObject([{file:'src/rules.js', results:[{id:'totals',scope:'aggregate',status:'passed'}]}]);
  expect(samples(file.checks[1])).toEqual([{label:'total', actual:15, expected:15}]);
  expect(file.timings.entries).toBe(0);
}, 25000);

browser('separates an omitted SKU, a wrong same-price receipt, and an actual overcharge', () => {
  const { rows, update, verify, dock, rules, write } = shop(bySku);
  rows[0].cost = rows[1].cost = 9;
  update();
  const batch = expected => {
    const report = verify().data.verification;
    expect(report.status).toBe(expected);
    const purchase = report.checks.find(check => check.id === 'purchase');
    expect(purchase.targets).toEqual([
      {table:'goods',id:'ticket',status:'passed'}, {table:'goods',id:'cabin',status:expected},
    ]);
    expect(report.coverage.filter(reason => reason.field).map(reason => [reason.id,reason.results[0].status]))
      .toEqual([['ticket','passed'], ['cabin',expected]]);
    return samples(purchase).filter(sample => sample.label === 'paid');
  };
  write('dock.html', dock.replace('stock.tables.goods)', 'stock.tables.goods.slice(0,1))'));
  expect(batch('unverified')).toMatchObject([{observed:{id:'ticket'}}]);
  write('dock.html', dock.replace('open(item.sku)', 'open()'));
  expect(batch('failed')[1]).toMatchObject({target:{id:'cabin'}, observed:{id:'ticket'}, actual:'11', expected:'11'});
  write('dock.html', dock);
  write('src/rules.js', rules.replace('state.gold - state.quote', "state.gold - state.quote - Number(state.sku === 'cabin')"));
  expect(batch('failed')[1]).toMatchObject({target:{id:'cabin'}, observed:{id:'cabin'}, actual:'10', expected:'11'});
}, 25000);

it('does not certify a missing quote key or treat reverse references as purchase targets', () => {
  const { rows, update, verify, rules, write } = shop(bySku);
  rows[0].cost = 10;
  update();
  write('src/rules.js', rules.replace('sku: row.sku', 'sku: undefined'));
  const { impact, verification } = verify().data;
  expect(impact.affected).toContainEqual({table:'goods',id:'cabin'});
  expect(verification.status).toBe('unverified');
  const targets = [{table:'goods',id:'ticket',status:'unverified'}];
  expect(verification.checks.find(check => check.id === 'quote')).toMatchObject({status:'unverified', targets});
  expect(verification.checks.find(check => check.id === 'purchase')).toMatchObject({
    status:'unverified', reason:expect.stringContaining('quote'), targets,
  });
  expect(verification.timings.entries).toBe(0);
}, 10000);

it('refuses unknown paths, broken references, missing checks and reorders instead of granting coverage', () => {
  const { rows, update, write, verify } = shop();
  rows[1].needs = '';
  update();
  expect(verify().data.verification.checks.at(-1)).toMatchObject({ id:'not-registered', status:'unverified' });
  rows[1].needs = 'ticket';
  rows.reverse();
  update();
  write('src/unmapped.ts', 'export const launch = 2;');
  expect(verify().data.verification.coverage).toMatchObject([{file:'src/unmapped.ts'}, {operation:'reorder'}]);
  rows.pop();
  update();
  expect(verify().error.code).toBe('VALIDATION_FAILED');
  const changes = [{table:'goods',id:'a',before:{cost:1},after:{cost:2}}];
  expect(() => planProjectRoutes({ keys:{goods:'sku'}, fields:{goods:{cost:['a']}}, requires:{a:['b'],b:['a']} }, changes)).toThrow(/Cyclic/);
}, 15000);

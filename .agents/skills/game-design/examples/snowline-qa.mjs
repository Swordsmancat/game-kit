// Optional companion to snowline.html. Run with Node, @playwright/test and system Edge.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

// Paper ledger: expected manifest after pressing oil, lens or mail respectively.
// A refusal must explain the conflict AND preserve the previous cargo.
const moves = {
  '': ['A', 'B', 'C'], A: ['', null, 'AC'], B: [null, '', 'BC'],
  C: ['AC', 'BC', ''], AC: ['C', null, 'A'], BC: [null, 'C', 'B'],
};
const ids = { A: 'A-17', B: 'B-04', C: 'C-09' };
const endings = { A: '旅店', B: '天文台', C: '家书' };
const url = new URL('./snowline.html', import.meta.url).href;
const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL || 'msedge' });
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  page.setDefaultTimeout(2500);
  const get = id => page.locator(`#${id}`);
  const press = id => get(id).press('Enter');
  const inputs = { A: 'oil', B: 'lens', C: 'mail' };
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  async function start(cargo) {
    await page.goto(url);
    for (const item of cargo) await press(inputs[item]);
  }
  async function check(cargo, phase, label) {
    const view = await page.evaluate(() => {
      const text = selector => document.querySelector(selector).innerText;
      return {
        chosen: [...document.querySelectorAll('.cargo:has([aria-pressed=true]) bdi')].map(node => node.innerText).sort(),
        phase: text('#stage'), note: text('#note'), receipt: text('#receipt'),
        actions: [...document.querySelectorAll('button:not([hidden]):enabled')]
          .filter(button => button.closest('article')).map(button => button.id).sort(),
      };
    });
    assert.deepEqual(view.chosen, [...cargo].map(item => ids[item]).sort(), label);
    assert.equal(view.phase, phase, label);
    const actions = phase === '山脚站' ? [...Object.values(inputs), ...(cargo ? ['depart'] : [])]
      : phase === '山顶站' ? ['sign'] : ['again'];
    assert.deepEqual(view.actions, actions.sort(), label);
    assert.equal(view.receipt, phase === '收班' ? '已签收 · 回执 1 张' : '回执 0 张', label);
    if (phase !== '山脚站') {
      for (const [item, outcome] of Object.entries(endings)) {
        assert.equal(view.note.includes(outcome), cargo.includes(item), `${label}: ${view.note}`);
      }
    }
    return view.note;
  }

  let transitions = 0, restored = 0;
  for (const [cargo, row] of Object.entries(moves)) {
    for (const [index, key] of Object.keys(inputs).entries()) {
      await start(cargo);
      await press(inputs[key]);
      const label = `装入 ${cargo || '空车'} → 点 ${key}`;
      const note = await check(row[index] ?? cargo, '山脚站', label);
      assert.equal(note.includes('超载'), row[index] === null, label);
      transitions++;
    }
    await start(cargo);
    await press('ticketTitle');
    const phases = cargo ? ['山脚站', '山顶站', '收班'] : ['山脚站'];
    for (const phase of phases) {
      if (phase === '山顶站') {
        await press('depart');
        await page.waitForSelector('#sign:enabled');
      }
      if (phase === '收班') await press('sign');
      await check(cargo, phase, `原行程 ${cargo} ${phase}`);
      for (const format of ['legacy', 'save']) {
        await press(format);
        const snapshot = await get('paper').inputValue();
        await start('');
        await press('ticketTitle');
        await get('paper').fill(snapshot);
        await press('review');
        await press('restore');
        await check(cargo, phase, `重开 ${format} ${cargo} ${phase}`);
        restored++;
      }
    }
    if (cargo) {
      await press('again');
      await check('', '山脚站', `重试 ${cargo}`);
    }
  }

  // Handwritten old ticket: never rely on a matching reader/writer bug to cancel out.
  const old = '{"v":1,"load":["mail","lens"],"departed":true,"signed":false}';
  const bad = [old.slice(0,-1), old.replace('1','3'), old.replace('mail','lens'), old.replace('mail','oil'),
    old.replace('lens','missing'), old.replace('true,"signed":false','false,"signed":true'),
    '{"v":2,"phase":"summit","cargo":[]}', '{"v":2,"phase":"closed","cargo":["C-09"]}'];
  await start('A');
  await press('ticketTitle');
  const review = async raw => { await get('paper').fill(raw); await press('review'); };
  for (const raw of bad) {
    await review(raw);
    assert.equal(await get('restore').isVisible(), false, raw);
    assert.match(await get('report').innerText(), /原局未改/, raw);
    await check('A', '山脚站', raw);
  }
  await review(old);
  await press('cancel');
  await check('A', '山脚站', '核票后取消');
  await review(old);
  await get('paper').fill(bad[0]);
  assert.equal(await get('restore').isVisible(), false, '修改票文应使核票失效');
  await press('mail');
  await check('AC', '山脚站', '拒读后继续');
  await review(old);
  await press('restore');
  await check('BC', '山顶站', '旧票转入');
  await press('sign');
  await press('save');
  const current = JSON.parse(await get('paper').inputValue());
  assert.equal(current.v, 2);
  assert.equal(current.phase, 'signed');
  assert.deepEqual(current.cargo.sort(), ['B-04', 'C-09']);
  assert.deepEqual(errors, []);
  console.log(`${transitions} loading transitions; ${restored} ticket restores; ${bad.length} rejected tickets; cancel, edit, resume and v1 → v2 passed.`);
} finally {
  await browser.close();
}

import assert from 'node:assert/strict';
import { once } from 'node:events';
import { copyFileSync, cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { createOrder, openPanel } from '../field-trial/trial.mjs';
import { serve } from '../field-trial/play.mjs';
import { hash, json, save } from '../field-trial/stage.mjs';
import { expected, home, panel } from './study.mjs';

const protocol = expected();
const out = mkdtempSync(join(home,'qa-'));
const dir = mkdtempSync(join(tmpdir(),'paired-qa-'));
const original = openPanel(panel,protocol).current().revision;
let server, browser;
try {
  copyFileSync(join(panel,'study.json'),join(dir,'study.json'));
  cpSync(join(panel,'frozen'),join(dir,'frozen'),{recursive:true});
  createOrder(dir,protocol);
  assert.throws(()=>openPanel(dir),/题目或口径/);
  const fixture = openPanel(dir,protocol);
  const { answer, revision } = fixture.current();
  assert.throws(()=>fixture.reveal(),/尚未锁票/);
  assert.throws(()=>fixture.apply({action:'lock',revision}),/No games played/);
  const rows = json(join(dir,'frozen','key.json')).rows;
  const count = rows.length;
  assert.equal(count,answer.groups.length*2);
  const captures=[],errors=[];
  server=serve(dir,0,protocol);
  await once(server,'listening');
  const origin=`http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(origin+'/frozen/key.json')).status,404);
  browser=await chromium.launch({channel:'msedge'});
  const page=await browser.newPage({viewport:{width:1366,height:860},hasTouch:true});
  page.setDefaultTimeout(4000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/')) errors.push(r.url())});
  const at = selector=>page.locator(selector);
  async function post(selector){
    const result=page.waitForResponse(r=>r.url()===origin+'/answer' && r.request().method()==='POST');
    await at(selector).click();
    assert.equal((await result).status(),200);
    await expect(at('form')).not.toHaveAttribute('inert','');
  }
  await page.goto(origin);
  await expect(at('#count')).toHaveText(`已玩 0 / ${count}`);
  await expect(at('progress')).toHaveAttribute('max',String(count));
  await at('#summary').click();
  await expect(at('#lock')).toBeHidden();
  await at('#back').click();
  for(const [g,group] of answer.groups.entries()){
    for(const [i,game] of group.games.entries()){
      const path='/game/'+game.code;
      await expect(at('iframe')).toHaveAttribute('src',path);
      await expect.poll(()=>Boolean(page.frame({url:origin+path}))).toBe(true);
      const frame = page.frame({url:origin+path});
      await frame.waitForSelector('#app > *',{state:'attached'});
      assert.deepEqual(await frame.evaluate(()=>[innerWidth,innerHeight]),[800,560]);
      const row=rows.find(r=>r.code===game.code);
      const trace=json(join(home,'revisions',row.job,'paths.json'))[0];
      const [op,x,y]=trace.steps.find(([op])=>['tap','click','down'].includes(op));
      const area=await at('iframe').boundingBox();
      const start=await at('iframe').screenshot();
      if(!g&&!i){
        await page.screenshot({path:join(out,'room.png'),fullPage:true});
        await page.setViewportSize({width:390,height:844});
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
        await page.screenshot({path:join(out,'mobile.png'),fullPage:true});
        await page.setViewportSize({width:1366,height:860});
        await page.evaluate(()=>window.scrollTo(0,0));
      }
      const px=area.x+x*area.width/800,py=area.y+y*area.height/560;
      if(op==='tap') await page.touchscreen.tap(px,py);
      else await page.mouse.click(px,py,{delay:op==='down'?100:0});
      const sample=await at('iframe').screenshot({path:join(out,`${g}-${i}.png`)});
      captures.push({digest:hash(fixture.games.get(path)),start:hash(start),input:hash(sample)});
      await expect(at('#choices button')).toHaveCount(0);
      await expect(at('fieldset')).toHaveCount(Object.keys(protocol.metrics).length);
      if(i===0){
        await at('#continue [value=yes]').click();
        await at('#save').click();
        await expect(at('#reason')).toBeFocused();
        await at('#reason').fill('仅用于隔离环境的界面验证');
        await at('#again [value=unsure]').click();
      }
      await post('#save');
      const n=2*g+i+1;
      await expect(at('#count')).toHaveText(`已玩 ${n} / ${count}`);
      if(n===1){
        assert.equal(fixture.apply({action:'lock',revision}),null);
        assert.throws(()=>fixture.apply({action:'pick',group:0,metric:'overall',pick:'tie',revision:fixture.current().revision}));
        await page.reload();
        await expect(at('#count')).toHaveText(`已玩 1 / ${count}`);
      } else if(!i) await at('#next').click();
      if(n===count/2){
        await at('#summary').click();
        await expect(at('#lock')).toBeVisible();
        await at('#back').click();
      }
    }
    await post('[data-metric=overall] [value="02"]');
    await post('[data-metric=play] [value=none]');
    await post('[data-metric=presentation] [value=tie]');
    await post('[data-metric=again] [value="01"]');
    await post('[data-metric=again] [value=unset]');
    await at('#next').click();
  }
  await expect(at('#recap section')).toHaveCount(answer.groups.length);
  await post('#lock');
  await page.reload();
  await expect(at('#count')).toHaveText('已锁票');
  await expect(at('#save')).toBeDisabled();
  const reopened=openPanel(dir,protocol);
  const reveal=reopened.reveal();
  for(const b of reveal.briefs){
    assert.equal(b.overall,b.order[1]);
    assert.equal(b.preferences.play.none,1);
    assert.equal(b.preferences.presentation.ties,1);
    assert.equal(b.preferences.again.unanswered,1);
    const first=b.treatments.find(t=>t.group===b.order[0]);
    assert.equal(first.ratings.continue.yes,1);
    assert.equal(first.ratings.again.unsure,1);
  }
  assert.equal(new Set(captures.map(c=>c.digest)).size,count);
  assert.equal(openPanel(panel,protocol).current().revision,original);
  assert.deepEqual(errors,[]);
  save(join(out,'verification.json'),{source:'disposable-browser-check',build:answer.build,browser:browser.version(),captures,errors});
  console.log({out,count,errors,temporaryLock:true,realBallotUnchanged:true});
} finally {
  await browser?.close();
  server?.close();
  rmSync(dir,{recursive:true,force:true});
}

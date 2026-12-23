import { chromium } from 'playwright';
import { bundleGame, hash, json } from '../field-trial/stage.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

// Play authors' input traces without providing access to simulation internals.
export async function playcheck(dir, output, frozen) {
  const html = frozen ?? await bundleGame(dir);
  const paths = json(join(dir, 'paths.json'));
  assert.ok(paths.length >= 2);
  mkdirSync(output,{recursive:true});
  const browser = await chromium.launch({channel:'msedge'});
  const report = { digest: hash(html), browser:browser.version(), paths:[] };
  try {
    for (const [i, path] of paths.entries()) {
      const page = await browser.newPage({ viewport:{width:800,height:560}, hasTouch:true, offline:true });
      const errors = [];
      page.on('pageerror',e=>errors.push(String(e)));
      page.on('request',r=>{if(/^https?:/.test(r.url())) errors.push(r.url())});
      await page.clock.install({time:new Date('2026-01-01T00:00:00Z')});
      await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
      await page.setContent('<style>*{margin:0;border:0}</style><iframe width="800" height="560" sandbox="allow-scripts"></iframe>');
      await page.locator('iframe').evaluate((el,html)=>{el.srcdoc=html},html);
      const frame = page.frames()[1];
      await frame.waitForSelector('#app > *',{state:'attached',timeout:3000});
      await page.clock.runFor(48);
      const shots = [];
      const shot = async () => {
        const file = `${i}-${shots.length}.png`;
        const bytes = await page.screenshot({path:join(output,file)});
        shots.push({file, digest:hash(bytes), text:await frame.locator('body').innerText()});
      };
      await shot();
      let inputs = 0;
      for (const [op,a,b] of path.steps) {
        if(op==='wait') await page.clock.runFor(a);
        else if(op==='shot') await shot();
        else {
          if(op==='tap') await page.touchscreen.tap(a,b);
          else if(op==='click') await page.mouse.click(a,b);
          else if(op==='move') await page.mouse.move(a,b);
          else if(op==='down'||op==='up') {await page.mouse.move(a,b); await page.mouse[op]()}
          else throw Error(`Unknown operation ${op}`);
          inputs++;
        }
      }
      await page.clock.runFor(64);
      await shot();
      assert.deepEqual(errors,[]);
      assert.ok(inputs && shots.length >= 3 && new Set(shots.map(s=>s.digest)).size>1,'Need input, intermediate capture and visible change');
      report.paths.push({...path,shots});
      await page.close();
    }
    writeFileSync(join(output,'check.json'),JSON.stringify(report,null,2));
    return report;
  } finally {await browser.close()}
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const dir = resolve(process.argv[2]);
  const result = await playcheck(dir, join(dir, process.argv[3] || 'check'));
  console.log(result.digest,result.paths.map(p=>p.shots.map(s=>s.text.slice(-120))));
}

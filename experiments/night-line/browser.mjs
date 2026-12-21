import { chromium } from 'playwright'
import { strict as assert } from 'node:assert'
import { pathToFileURL } from 'node:url'
import { existsSync,writeFileSync } from 'node:fs'
import { bundleGame } from '../field-trial/stage.mjs'

const version=process.argv[2],home='test-results/field-trial-01/night-line/',base=home+version+'-',target=home+version+'/index.html'
const frozen=existsSync(target)
const browser=await chromium.launch({channel:'msedge'})
const errors=[], requests=[], traces=[]
try {
  const page=await browser.newPage({viewport:{width:800,height:560},hasTouch:true})
  page.on('pageerror',err=>errors.push(err.message))
  page.on('request',r=>{if(!r.url().startsWith('file:'))requests.push(r.url())})
  if(frozen)await page.goto(pathToFileURL(target).href)
  else await page.setContent(await bundleGame('experiments/night-line'))
  const snap=async name=>page.screenshot({path:base+name+'.png'})
  const text=async()=>page.locator('main').innerText()
  const click=async(x,y,touch=false)=>{
    if(touch)await page.touchscreen.tap(x,y)
    else await page.mouse.click(x,y)
    traces.push({x,y,touch,screen:await text()})
  }
  await snap('opening')
  assert(await page.locator('.go').isDisabled())
  await click(719,32);assert.equal(await page.locator('#sound').getAttribute('aria-label'),'开启声音')
  await click(719,32);assert.equal(await page.locator('#sound').getAttribute('aria-label'),'静音')
  const routes=[
    {id:'weak',slots:[0,0,0,0,0],swaps:[],win:false},
    {id:'light',slots:[1,0,0,1,0],swaps:[[],[[0,1]],[[0,1]],[[2,3]],[]],win:true},
    {id:'furnace',slots:[0,0,0,0,0],swaps:[[],[],[[1,2]],[[1,2]],[[3,4]]],win:true},
    {id:'recover',slots:[1,0,0,1,0],swaps:[[],[],[],[[2,3]],[]],win:true},
    {id:'collapse',slots:[0,1,1,0,0],swaps:[],win:false},
    {id:'dynamo',slots:[0,1,0,1,0],swaps:[[],[],[],[[1,3]],[]],win:true},
  ]
  for(const {id,slots,swaps,win} of routes){
    const touch=id==='recover'
    traces.push({id})
    assert.equal(await page.locator('.stats strong').textContent(),'8');assert.equal(await page.locator('.car').count(),0)
    for(const [i,slot] of slots.entries()){
      await click(slot?410:155,475,touch)
      assert.equal(await page.locator('.car').count(),i+1)
      if(id==='light'&&i===1)await snap('before')
      for(const [a,b] of swaps[i]??[]){
        await click(268+a*113,227,touch);await click(268+b*113,227,touch)
      }
      if(id==='light'&&i===1){
        assert.match(await text(),/无损/);await snap('after')
        await click(410,475);await click(155,475)
        assert.match(await text(),/无损/)
      }
      if(id==='dynamo'&&i===1){
        await snap('fe')
        await click(696,90,true);await snap('choose-power')
        await click(381,225,true);assert.equal(await page.locator('.summary b').innerText(),'车况 −3')
        await snap('mistarget')
        await click(696,90,true);assert.equal(await page.locator('.summary b').innerText(),'车况 −6')
        await click(696,90,true);await click(268,225,true)
        assert.equal(await page.locator('.summary b').innerText(),'车况 −1')
        await snap('powered')
      }
      if(id==='dynamo'&&i>=2)assert(await page.locator('#generator').isDisabled())
      if(i===4&&id==='light')await snap('final-leg')
      await click(681,478,touch)
      if(id==='light'&&i===4){await page.waitForTimeout(822);await snap('rolling')}
      await page.locator('.offer:enabled,.ending').first().waitFor({timeout:5500})
      traces.push({id,after:i+1,screen:await text()})
      if(await page.locator('.ending').count())break
    }
    const title=await page.locator('.ending h2').innerText({timeout:1000})
    assert.match(title,win?/开进了黎明/:/停在了/)
    if(id==='dynamo')assert.equal(await page.locator('.stats strong').innerText(),'3')
    if(win)await page.waitForTimeout(1000)
    await snap(id)
    await click(400,499,touch)
  }
  await click(155,475);await click(680,480);await click(764,29)
  assert.equal(await page.locator('.car').count(),0);assert.equal(await page.locator('.stats strong').textContent(),'8')
  await page.setViewportSize({width:600,height:420});await click(303,350,true);assert.equal(await page.locator('.car').count(),1)
  await snap('touch')
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[])
  console.log({version,frozen,routes:routes.map(r=>r.id),errors,requests})
} finally {
  writeFileSync(base+'browser.json',JSON.stringify({version,frozen,edge:browser.version(),errors,requests,traces},null,2))
  await browser.close()
}

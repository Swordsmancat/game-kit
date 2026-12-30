// Render both takes from the same V2 state, retaining the original course, sky and wind.
import { chromium } from '@playwright/test';
import { mkdirSync,writeFileSync } from 'node:fs';
import { join,resolve } from 'node:path';
import { build } from 'esbuild';
import { discoverWorkspaceAliases } from '../../../scripts/workspaceAliases.mjs';

const root=resolve(import.meta.dirname,'../../..'),out=join(root,'test-results/ember-creek-v3/timing');
mkdirSync(out,{recursive:true});
const source=await build({alias:discoverWorkspaceAliases(root),write:false,bundle:true,format:'iife',minify:true,
  stdin:{resolveDir:import.meta.dirname,contents:`
    import { stage } from '../v2/render';
    import { shots } from '../v2/direction';
    const canvas=document.querySelector('canvas'),{action,draw}=stage(canvas,false);
    const pair=new OffscreenCanvas(canvas.width*2,canvas.height),ctx=pair.getContext('2d');
    const keys=Object.keys(shots.bank);
    window.take=async frame=>{
      if(frame)action.update(1/30);
      draw();ctx.drawImage(canvas,0,0);
      const v=Math.max(0,Math.min(1,(action.elapsed-2.93)/1.42));
      for(const k of keys)action.pose[k]=shots.approach[k]+(shots.bank[k]-shots.approach[k])*v*v*(3-2*v);
      draw();ctx.drawImage(canvas,canvas.width,0);
      const blob=await pair.convertToBlob(),reader=new FileReader();
      return new Promise(resolve=>{reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(blob);});
    };
  `}});
const browser=await chromium.launch({channel:process.env.E2E_CHANNEL??'msedge'});
try{
  const page=await browser.newPage();
  await page.setContent('<canvas></canvas>');await page.addScriptTag({content:source.outputFiles[0].text});
  for(let i=0;i<180;i++){
    const image=await page.evaluate(frame=>window.take(frame),i);
    writeFileSync(join(out,String(i).padStart(3,'0')+'.png'),Buffer.from(image,'base64'));
  }
}finally{await browser.close();}

import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {root} from '../build.mjs';
import {visibilityPass} from '../twentieth/hook.mjs';

const here=import.meta.dirname;
export const out=join(root,'test-results/pixel-environment/twenty-first');
const raster=join(here,'../twentieth/raster.ts');
const study=join(here,'../nineteenth/study.ts');
// Keep old pages executable. Insert a palette refinement immediately before
// ink, emission, haze and beams. Reproject while the old G-buffer is intact.
export const plugins=[visibilityPass(raster),{name:'surface-colour',setup(build){
  build.onResolve({filter:/^surface-colour$/},()=>({path:join(here,'pipeline.ts')}));
  build.onLoad({filter:/(raster|study)\.ts$/},args=>{
    if(args.path!==raster && args.path!==study)return;
    let src=readFileSync(args.path,'utf8').replaceAll('\r\n','\n');
    function edit(from,to){
      if(src.split(from).length!==2)throw Error('Missing unique surface handoff '+from);
      src=src.replace(from,()=>to);
    }
    if(args.path===study){
      edit('function shade(clock:number)', 'function shade(clock:number, refine)');
      edit('draw(resolve,lit);','labels.value=refine(labels.value);\n    if(labels.value)draw(resolve,lit);');
      return {loader:'ts',contents:src};
    }
    edit('let registry:ReturnType<typeof bindIdentities>;',`const colour=createColour(renderer,g,lit,light,screen,camera,fine,tracked,lastVP,lastWorld);
  let registry:ReturnType<typeof bindIdentities>;`);
    edit('function prepare(){','function prepare(){\n    colour.prepare();');
    edit('draw(history,tracked);','draw(history,tracked);\n      colour.project(registry.matrices,reuse.value,advance.value);');
    edit('study.shade(time);',`settings.stage=colour.stage();
    study.shade(time,colour.refine);`);
    edit('registry?.matrices.dispose();','colour.dispose();registry?.matrices.dispose();');
    edit('final:()=>!probe.value','final:()=>colour.final()');
    edit('function offsetCamera(ppm:number){','function offsetCamera(ppm:number){colour.offset();');
    return {loader:'ts',contents:`import {createColour} from 'surface-colour';\n${src}`};
  });
}}];

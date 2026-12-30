import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {root} from '../build.mjs';

export const out=join(root,'test-results/pixel-environment/nineteenth');
const world=join(root,'packages/plugin-pixel-world/src/world.ts');

// Keep the production renderer and all independently built comparisons untouched.
export function studyPass(module) {
  return {name:'whole-frame-shading', setup(build) {
    build.onResolve({filter:/^whole-frame$/},()=>({path:module}));
    build.onLoad({filter:/world\.ts$/},args=>{
      if(args.path!==world) return;
      let code=readFileSync(world,'utf8').replaceAll('\r\n','\n');
      function patch(anchor,replacement) {
        if(code.split(anchor).length!==2) throw new Error(`Expected one renderer hook at ${anchor}`);
        code=code.replace(anchor,()=>replacement);
      }
      const present='const present = pixelOutput(lit, shift);';
      patch(present,`${present}\n  const study=createStudy(renderer,g,lit,light,screen,camera);`);
      patch('renderer.setRenderTarget(lit);\n    screen.material = light;\n    renderer.render(screen,camera);','study.shade(time);');
      patch('if (lighting.rays>0', 'if (study.final() && lighting.rays>0');
      patch('detail?.dispose();','study.dispose();\n    detail?.dispose();');
      return {loader:'ts',contents:`import {createStudy} from 'whole-frame';\n${code}`};
    });
  }};
}

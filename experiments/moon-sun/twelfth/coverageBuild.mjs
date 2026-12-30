import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from '../build.mjs';

const world=join(root,'packages/plugin-pixel-world/src/world.ts');

// Only the study viewers need the extra channels before lighting.
export function coverageStudy(lighting, finishDir) {
  return {
    name:'pond-coverage-study',
    setup(build) {
      build.onResolve({filter:/^\.\/lighting$/},args=>{
        if(args.importer===world) return {path:lighting};
      });
      build.onResolve({filter:/^pond-coverage$/},()=>({path:join(finishDir ?? import.meta.dirname,'coverage.ts')}));
      if (finishDir) build.onResolve({filter:/^pond-finish$/},()=>({path:join(finishDir,'finish.ts')}));
      build.onLoad({filter:/world\.ts$/},args=>{
        if(args.path!==world) return;
        let code=readFileSync(world,'utf8').replaceAll('\r\n','\n');
        function patch(anchor,replacement) {
          if (code.split(anchor).length!==2) throw new Error(`Expected a unique world hook: ${anchor}`);
          code=code.replace(anchor,()=>replacement);
        }
        patch('if (tagged) g.textures[2]!.format = RedFormat;', 'const proof=createProof(g,target);');
        patch('renderer.setRenderTarget(g);\n    renderer.clear();\n    renderer.render(scene,camera);',
          'proof.draw(renderer,scene,camera);');
        patch('const ids = Array.from(new Set(emitters.values()));',
          'const ids = Array.from(new Set(emitters.values()));\n    if (proof.active()) return ids[proof.pick(renderer,x,y)-1];');
        if (finishDir) {
          code=`import { createFinish } from 'pond-finish';\n${code}`;
          const present='const present = pixelOutput(lit, shift);';
          patch(present,`${present}\n  proof.bindLight(light);\n  const finishStudy=createFinish(g,lit,light,present);`);
          patch('renderer.setRenderTarget(null);\n    screen.material = present;',
            'finishStudy.draw(renderer,camera,screen);\n    renderer.setRenderTarget(null);\n    screen.material = present;');
          patch('detail?.dispose();','finishStudy.dispose();\n    detail?.dispose();');
        }
        patch('detail?.dispose();','proof.dispose();\n    detail?.dispose();');
        return {loader:'ts',contents:`import { createProof } from 'pond-coverage';\n${code}`};
      });
    },
  };
}

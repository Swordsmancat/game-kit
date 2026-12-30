import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {root} from '../build.mjs';

export const out=join(root,'test-results/pixel-environment/twentieth');
const world=join(root,'packages/plugin-pixel-world/src/world.ts');
export function visibilityPass(module) {
  return {name:'surface-ownership',setup(build) {
    build.onResolve({filter:/^surface-ownership$/},()=>({path:module}));
    build.onLoad({filter:/world\.ts$/},args=>{
      if(args.path!==world) return;
      let code=readFileSync(world,'utf8').replaceAll('\r\n','\n');
      function patch(anchor,replacement) {
        if(code.split(anchor).length!==2) throw Error('Missing unique visibility hook: '+anchor);
        code=code.replace(anchor,()=>replacement);
      }
      patch('const g = target(width+2, height+2, tagged ? 3 : 2, true);\n  if (tagged) g.textures[2]!.format = RedFormat;',
        'const g = target(width+2, height+2, 4, true);');
      patch('camera.position.copy(focus).addScaledVector(uniforms.toCamera.value,radius);',
        'camera.position.copy(focus).addScaledVector(uniforms.toCamera.value,radius);\n    raster.offsetCamera(ppm);');
      const present='const present = pixelOutput(lit, shift, ember);';
      patch(present,present+'\n  const raster=createRaster(renderer,scene,g,lit,light,screen,camera,lighting);');
      patch('solarPass.value = true;', 'raster.prepare();\n    solarPass.value = true;');
      const paint='renderer.setRenderTarget(g);\n    renderer.clear();\n    renderer.render(scene,camera);\n    detail?.draw(renderer,camera);';
      patch(paint,`if(!raster.geometry(time)){ ${paint} }`);
      const shade='renderer.setRenderTarget(lit);\n    screen.material = light;\n    renderer.render(screen,camera);';
      patch(shade,`if(!raster.shade(time)){ ${shade} }`);
      patch('if (lighting.rays>0', 'if (raster.final() && lighting.rays>0');
      patch('const ids = Array.from(new Set(emitters.values()));','if(raster.active()) return raster.pick(x,y);\n    const ids = Array.from(new Set(emitters.values()));');
      patch('detail?.dispose();','raster.dispose();\n    detail?.dispose();');
      return {loader:'ts',contents:`import {createRaster} from 'surface-ownership';\n${code}`};
    });
  }};
}

import type {Mesh,OrthographicCamera,ShaderMaterial,WebGLRenderer,WebGLRenderTarget} from 'three';
import {splice} from '../eleventh/study';
import {inputs,pass,fullscreen,target} from '../twentieth/samples';
import {config} from './settings';
import {organise,inspect} from './seams';
import {classify} from './geometry';

export function createZones(renderer:WebGLRenderer,g:WebGLRenderTarget,lit:WebGLRenderTarget,
  light:ShaderMaterial,screen:Mesh,camera:OrthographicCamera,field:ShaderMaterial,resolve:ShaderMaterial){
  const draw=fullscreen(renderer,screen,camera);
  const sources=inputs(g,light);
  const diagnostic=pass(classify,sources);
  const plan=target(g.width,g.height,1);
  const isolate={value:0},lightOn={value:false},bridgeOn={value:false};
  const decisions={value:plan.texture};
  const {sun,solarMatrix,solarDepth,bias}=light.uniforms;
  const build=pass(organise,{...sources,sun:sun!,solarMatrix:solarMatrix!,solarDepth:solarDepth!,bias:bias!,lightOn,bridgeOn});
  const show=pass(inspect,{...sources,decisions,probe:isolate});
  const shared={isolate,decisions,lightOn,bridgeOn};
  Object.assign(field.uniforms,shared);Object.assign(resolve.uniforms,shared);
  const declarations='uniform int isolate; uniform sampler2D decisions; uniform bool bridgeOn,lightOn;\n';
  renderer.domElement.dataset.zoneBytes=String(4*g.width*g.height);
  let code=splice(field.fragmentShader,'float lit = visibleSun(p + bias*(n + .4*sun))',
    'float lit = (isolate==5?1.:lightOn?texture2D(decisions,at).r:visibleSun(p + bias*(n + .4*sun)))');
  code=splice(code,'if(j>=count) break;','if(j>=count || isolate==6) break;');
  code=splice(code,'int tag = int(texture2D(surfaceTags,at).r*255.+.5);',
    `if(isolate==4){occlusion=0.;crease=0.;}
     if(bridgeOn){float weight=texture2D(decisions,at).a;occlusion*=weight;crease*=weight;}
     int tag = int(texture2D(surfaceTags,at).r*255.+.5);`);
  field.fragmentShader=declarations+code;
  resolve.fragmentShader=declarations+splice(resolve.fragmentShader,'float edge=lineStrength(z,source.a);',
    `float edge=isolate==3?0.:lineStrength(z,source.a);
     if(bridgeOn)edge*=texture2D(decisions,at).b;`);
  function prepare(){
    isolate.value=config.probe;
    if(config.probe===2){draw(diagnostic,lit);return true;}
    const both=config.probe>=7 || (!config.probe && config.mode==='final');
    lightOn.value=both || (!config.probe && config.mode==='light');
    bridgeOn.value=both || (!config.probe && config.mode==='bridge');
    if(lightOn.value || bridgeOn.value)draw(build,plan);
    if(config.probe>=7){draw(show,lit);return true;}
    return false;
  }
  function dispose(){diagnostic.dispose();show.dispose();build.dispose();plan.dispose();}
  return {prepare,dispose};
}

import {inputs,pass,fullscreen,target} from '../twentieth/samples';
import {splice} from '../eleventh/study';
import {ribbon,rebuild} from './ink';
import {simplify,shadowChanges} from './shapes';
import {createZones as previous} from '../twenty-second/pipeline';
import {historyFor} from './tracking';
import {diagnostic} from './paths';
import {config,strokes,shapes} from './settings';

export function createZones(...args:Parameters<typeof previous>){
  const [renderer,g,lit,light,screen,camera,field,resolve]=args;
  const baseline=previous(...args),draw=fullscreen(renderer,screen,camera);
  const source=inputs(g,light),history=historyFor(g),layer={value:0};
  const trace=pass(diagnostic,{...source,...history,layer});
  const contours=pass(ribbon,{...source,...history});
  const lines=target(g.width,g.height,1),shaped=target(g.width,g.height,1);
  const decisions=field.uniforms.decisions!;
  const {solarMatrix,solarDepth,sun,bias}=light.uniforms;
  const shape=pass(simplify,{...source,decisions,solarMatrix:solarMatrix!,solarDepth:solarDepth!,sun:sun!,bias:bias!});
  const changes=pass(shadowChanges,{...source,decisions,shaped:{value:shaped.texture}});
  const drawInk={value:false},inspectInk={value:false};
  field.uniforms.decisions={value:decisions.value};
  Object.assign(resolve.uniforms,{drawInk,inspectInk,strokes:{value:lines.texture}});
  resolve.fragmentShader=splice(resolve.fragmentShader,'float continues(vec2 q,vec2 normalUV,float z) {',
    rebuild+'\nfloat continues(vec2 q,vec2 normalUV,float z) {');
  resolve.fragmentShader=splice(resolve.fragmentShader,'if(stage==4)',`if(drawInk){
    float nextInk=rebuilt(edge);
    if(inspectInk){
      float delta=(nextInk-edge)*paint.a;
      gl_FragColor=vec4(delta<-.001?vec3(35,220,200)/255.:delta>.001?vec3(255,205,60)/255.:
        vec3(.04+.23*paint.g),1.);return;
    }
    edge=nextInk;
  }
  if(stage==4)`);
  renderer.domElement.dataset.pathBytes=String(8*g.width*g.height);
  function prepare(){
    if(baseline.prepare())return true;
    layer.value=config.probe;
    if(layer.value===2 || layer.value===3){draw(trace,lit);return true;}
    if(shapes())draw(shape,shaped);
    field.uniforms.decisions!.value=shapes()?shaped.texture:decisions.value;
    if(layer.value===5){draw(changes,lit);return true;}
    drawInk.value=strokes();inspectInk.value=layer.value===4;
    if(drawInk.value)draw(contours,lines);
    return false;
  }
  function dispose(){
    for(const pass of [trace,contours,shape,changes])pass.dispose();
    lines.dispose();shaped.dispose();baseline.dispose();
  }
  return {prepare,dispose};
}

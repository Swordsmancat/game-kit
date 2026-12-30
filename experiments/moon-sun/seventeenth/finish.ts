import { ShaderMaterial, type Mesh, type OrthographicCamera, type WebGLRenderer } from 'three';
import { splice } from '../eleventh/study';
import { createFinish as previous } from '../sixteenth/finish';
import { inspect, mode, tags } from './study';

const plates=/* glsl */ `
${tags}
uniform sampler2D parts;
uniform int channel;
void main() {
  int code=int(texelFetch(parts,ivec2(gl_FragCoord.xy),0).a*255.+.5);
  int shape=code==255 ? 0 : code&48;
  vec3 rgb=vec3(0.);
  if(channel==3) {
    rgb=shape==WILLOW ? vec3(255.) : vec3(0.);
  } else if(channel==1) {
    rgb=shape==WILLOW || shape==FRAME ? vec3(235,238,220) : vec3(12,25,36);
  } else {
    if(shape==WILLOW) rgb=vec3(70,192,148);
    if(shape==FRAME) rgb=vec3(225,142,68);
    if(shape==GLASS) rgb=vec3(255,245,192);
  }
  gl_FragColor=vec4(rgb/255.,1.);
}`;

// The study's cool green bounce should not overwhelm a different pigment ramp.
export const leafWash={value:1};
export function createFinish(...args:Parameters<typeof previous>) {
  const [g,lit,light,present]=args;
  const base=previous(...args);
  // A painted cell is one deliberate native sample. It must never borrow
  // the old mesh's quarter-ray normals or its decorative path highlights.
  const original=light.onBeforeRender;
  const incidence='if((studyMask & 512)!=0) {';
  const paths='if(area!=0 && (studyMask&S_paths)!=0)';
  const entry=splice(light.fragmentShader,'void main() {',`void main() {
    bool stroke=(int(texelFetch(surfaceTags,ivec2(gl_FragCoord.xy),0).a*255.+.5)&192)==64;`);
  light.uniforms.leafWash=leafWash;
  const mix='(piece.x==P_leaves?.59:.53)';
  const season='uniform float leafWash;\n'+splice(entry,mix,'(piece.x==P_leaves?.59*(stroke?leafWash:1.):.53)');
  const native=splice(splice(season,incidence,'if(!stroke && (studyMask & 512)!=0) {'),
    paths,'if(!stroke && area!=0 && (studyMask&S_paths)!=0)');
  light.onBeforeRender=function(...input) {
    if(!mode.value) return original.apply(this,input);
    if(light.fragmentShader!==native) {
      light.fragmentShader=native;
      light.needsUpdate=true;
    }
  };
  const probe=new ShaderMaterial({depthTest:false,depthWrite:false,vertexShader:present.vertexShader,
    uniforms:{channel:inspect,parts:{value:g.textures[2]}},fragmentShader:plates});
  function draw(renderer:WebGLRenderer,camera:OrthographicCamera,screen:Mesh) {
    if(!inspect.value) return base.draw(renderer,camera,screen);
    screen.material=probe;
    renderer.setRenderTarget(lit);
    renderer.render(screen,camera);
    present.uniforms.frame!.value=lit.texture;
  }
  return {draw,dispose(){probe.dispose();base.dispose();}};
}

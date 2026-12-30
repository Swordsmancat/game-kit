import { Matrix4, ShaderMaterial, type Mesh, type OrthographicCamera, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { mask, splice } from '../eleventh/study';
import { createFinish as original } from '../fourteenth/finish';
import { stylize } from './light';
import { baseline, layer } from './study';

// Inspect the winning surface before the palette lookup, shafts or haze.
// The spare GB bytes of the export store linear depth to 16 bits.
const inspection=/* glsl */ `
  float key=(vegetation(patchId) || patchId.x==P_stone) ?
    1.+mod(float(patchId.y+patchId.x*37),255.) : 0.;
  vec3 chip=fract(key*vec3(.31271,.74162,.52817));
  vec3 data=key==0. ? vec3(.055,.08,.119) : .18+.8*chip;
  if(channel==1) data=texture2D(surfaces,at).rgb;
  if(channel==3) data=vec3(openSun);
  if(channel==4) data=lampLight+halo;
  if(channel==5) {
    float depth=floor(z*65535.+.5);
    data=vec3(key,floor(depth/256.),mod(depth,256.))/255.;
  }
  gl_FragColor=vec4(data,1.);`;

export function createFinish(g:WebGLRenderTarget,lit:WebGLRenderTarget,light:ShaderMaterial,present:ShaderMaterial) {
  const base=original(g,lit,light,present);
  const reference=light.fragmentShader;
  stylize(light);
  const current=light.fragmentShader;
  // Keep the original compiled expression tree for the independent controls.
  // Three caches both programs on the shared light material.
  light.onBeforeRender=()=>{
    const source=mask.value>baseline ? current : reference;
    if(light.fragmentShader!==source) {
      light.fragmentShader=source;
      light.needsUpdate=true;
    }
  };
  const probe=new ShaderMaterial({
    vertexShader:light.vertexShader,uniforms:{...light.uniforms,channel:layer},defines:light.defines,
    fragmentShader:'uniform int channel;\n'+splice(splice(current,'gl_FragColor = vec4(rgb,1.);',inspection),
      'gl_FragColor = vec4(haze,1.);','gl_FragColor = channel==5 ? vec4(0.,1.,1.,1.) : vec4(haze,1.);'),
    depthTest:false,depthWrite:false,
  });
  const clip=new Matrix4().makeScale(g.width/(g.width-2),g.height/(g.height-2),1);
  const vp=new Matrix4();
  function draw(renderer:WebGLRenderer,camera:OrthographicCamera,screen:Mesh) {
    if(!layer.value) return base.draw(renderer,camera,screen);
    if(layer.value===5) {
      // At native density the fractional shift selects the same centre texel.
      // Exclude the one-texel guard around the actual presentation rectangle.
      vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).premultiply(clip);
      renderer.domElement.dataset.projection=JSON.stringify(vp.elements);
    }
    screen.material=probe;
    renderer.setRenderTarget(lit);
    renderer.render(screen,camera);
    present.uniforms.frame!.value=lit.texture;
  }
  return {draw,dispose(){probe.dispose();base.dispose();}};
}

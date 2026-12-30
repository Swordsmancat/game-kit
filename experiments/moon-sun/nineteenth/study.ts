import { Matrix4, NearestFilter, ShaderMaterial, WebGLRenderTarget, type Mesh, type OrthographicCamera, type WebGLRenderer } from 'three';
import { fieldShader } from './field';
import { partition, vote } from './region';
import { compositeShader } from './compose';
import { history } from './history';
import { settings } from './settings';

export function createStudy(renderer:WebGLRenderer,g:WebGLRenderTarget,lit:WebGLRenderTarget,
  light:ShaderMaterial,screen:Mesh,camera:OrthographicCamera) {
  const {width,height}=g;
  const {toWorld,depthSpan,ppm,depths,normals,surfaces}=light.uniforms;
  const targets:WebGLRenderTarget[]=[];
  const shaders:ShaderMaterial[]=[];
  function buffer(count=1) {
    const target=new WebGLRenderTarget(width,height,{count,depthBuffer:false,minFilter:NearestFilter,magFilter:NearestFilter,generateMipmaps:false});
    targets.push(target);
    renderer.domElement.dataset.bytes=String(width*height*4*targets.reduce((n,t)=>n+t.textures.length,0));
    return target;
  }
  function pass(fragmentShader:string,uniforms:ShaderMaterial['uniforms']) {
    const shader=new ShaderMaterial({vertexShader:light.vertexShader,fragmentShader,uniforms,
      defines:light.defines,depthTest:false,depthWrite:false});
    shaders.push(shader);
    return shader;
  }
  const shadeSurface=fieldShader(light);
  const continuous=buffer(2), regions=buffer(2), scratch=buffer(), solved=buffer();
  const field={value:continuous.texture}, levels={value:15}, filterOn={value:true};
  const group=pass(partition,{toWorld:toWorld!,depthSpan:depthSpan!,ppm:ppm!,depths:depths!,normals:normals!,surfaces:surfaces!,field,levels,filterOn});
  const labels={value:regions.texture}, parity={value:0};
  const step=pass(vote,{labels,levels,parity,links:{value:regions.textures[1]}});
  let previous:WebGLRenderTarget|undefined, next:WebGLRenderTarget|undefined;
  const reproject=new Matrix4(), previousVP=new Matrix4();
  const reuse={value:false};
  const temporal=pass(history,{labels,levels,depths:depths!,normals:normals!,ppm:ppm!,depthSpan:depthSpan!,
    previousLabel:{value:null},previousPlane:{value:null},reuse,reproject:{value:reproject}});
  const contours={value:false},chroma={value:false},stage={value:0};
  const resolve=pass(compositeShader(light.fragmentShader),{...light.uniforms,field,accents:{value:continuous.textures[1]},
    labels,levels,contours,chroma,stage});
  let lastTime=NaN,lastPPM=0,lastFlags=-1,lastDaylight=-1;
  function draw(material:ShaderMaterial,target:WebGLRenderTarget) {
    screen.material=material;
    renderer.setRenderTarget(target);
    renderer.render(screen,camera);
  }
  function shade(clock:number) {
    const mode=settings.mode, full=mode==='full';
    const test=settings.stage;
    const raw=test===1 || test===2 || test===3 || test>=6;
    const enabled=full && settings.temporal && test===0;
    if(!enabled) lastTime=NaN;
    if(mode==='stock' && test===0) return draw(light,lit);
    shadeSurface.uniforms.continuous!.value=test!==7;
    shadeSurface.uniforms.probe!.value=raw ? (test===8?4:test>=6?5:test) : 6;
    draw(shadeSurface,continuous);
    if(raw) {
      draw(probeCopy,lit);
      return;
    }
    stage.value=test;
    contours.value=full && settings.contours;
    chroma.value=full && settings.chroma;
    filterOn.value=full && settings.filter;
    draw(group,regions);
    labels.value=regions.texture;
    if(mode==='joint'||(full && settings.groups)) {
      parity.value=0;
      draw(step,scratch);
      parity.value=1;labels.value=scratch.texture;
      draw(step,solved);
      labels.value=solved.texture;
    }
    if(enabled) {
      const flags=Number(settings.filter)+2*Number(settings.groups);
      previous??=buffer(2);next??=buffer(2);
      reuse.value=settings.drag && clock===lastTime && ppm!.value===lastPPM && flags===lastFlags && lastDaylight===light.uniforms.daylight!.value;
      reproject.multiplyMatrices(previousVP,toWorld!.value);
      temporal.uniforms.previousPlane!.value=previous.textures[1];
      temporal.uniforms.previousLabel!.value=previous.texture;
      draw(temporal,next);
      labels.value=next.texture;
      const swap=previous;previous=next;next=swap;
      previousVP.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      lastTime=clock; lastPPM=ppm!.value; lastFlags=flags; lastDaylight=light.uniforms.daylight!.value;
    }
    draw(resolve,lit);
  }
  const probeCopy=pass(`varying vec2 at;uniform sampler2D field;
    void main() {gl_FragColor=vec4(texture2D(field,at).rgb,1.);}`,{field});
  function final() {return settings.stage===0;}
  function dispose() {
    for(const t of targets) t.dispose();
    for(const s of shaders) s.dispose();
    shadeSurface.dispose();
  }
  return {shade,final,dispose};
}

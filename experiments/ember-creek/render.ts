import {
  DepthTexture, GLSL3, HalfFloatType, Matrix4, Mesh, NearestFilter, OrthographicCamera, PerspectiveCamera,
  Plane, PlaneGeometry, RedFormat, Scene, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderer,
  WebGLRenderTarget, type IUniform,
} from 'three';
import { pixelPainter } from '../../packages/plugin-pixel-world/src/material';
import { type Site, type Walker, type Camp } from './scene';
import { height, shore } from './terrain';
import { bloom, finish, lighting, screen, shafts } from './light';
import { effects } from './effects';

export const clock={value:0}, wind={value:1}, solarPass={value:false};
export const site:Site={scene:new Scene(),height,shore,textures:new Set(),obstacles:[],
  paint:pixelPainter(clock,wind,solarPass,new Set(),true)};
export const options={night:0,rain:0,wet:0,mist:1,reference:false,shafts:true,fire:true,torch:true,bloom:true,block:true};
export const hero=new Vector3(1.65,0,2);
const width=800,heightPx=450;
export const camera=new PerspectiveCamera(35,width/heightPx,.18,70);

function surface(w:number,h:number,count=1) {
  const target=new WebGLRenderTarget(w,h,{count,minFilter:NearestFilter,magFilter:NearestFilter,depthTexture:new DepthTexture(w,h)});
  if(count===3) target.textures[2]!.format=RedFormat;
  return target;
}
function hdr(w:number,h:number) {
  return new WebGLRenderTarget(w,h,{type:HalfFloatType,depthBuffer:false});
}
const mirror=new PerspectiveCamera(), plane=new Plane(), clip=new Vector4(), corner=new Vector4();
function reflection(){
  // Reflect the camera and its basis. Its right vector flips. Clip at y=0 using
  // Lengyel's oblique near plane so the stream bed cannot hide the reflected sky.
  mirror.copy(camera);
  mirror.position.y*=-1;
  mirror.rotation.set(-camera.rotation.x,camera.rotation.y,Math.PI,'YXZ');
  mirror.updateMatrixWorld();
  plane.normal.set(0,1,0); plane.constant=-.006; plane.applyMatrix4(mirror.matrixWorldInverse);
  clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
  const m=mirror.projectionMatrix.elements;
  corner.set(Math.sign(clip.x)/m[0],Math.sign(clip.y)/m[5],-1,(1+m[10])/m[14]);
  clip.multiplyScalar(2/clip.dot(corner));
  m[2]=clip.x; m[6]=clip.y; m[10]=clip.z+1; m[14]=clip.w;
  mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
}

export function renderer(canvas:HTMLCanvasElement,camp:Camp,actor:Walker) {
  const gl=new WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'});
  gl.setSize(width,heightPx,false);
  if(!gl.extensions.has('EXT_color_buffer_float')) throw Error('此显卡未提供 WebGL 2 浮点颜色缓冲。');
  const main=surface(width,heightPx,3), water=surface(width/2,heightPx/2), solar=surface(2048,2048);
  const haze=hdr(width/2,heightPx/2), lit=hdr(width,heightPx), horizontal=hdr(200,114), soft=hdr(200,114);
  const sun=new Vector3(.535,.525,-1).normalize();
  const sunCamera=new OrthographicCamera(-16,16,16,-16,.1,86);
  const focus=new Vector3(0,1,-3);
  sunCamera.position.copy(focus).addScaledVector(sun,44); sunCamera.lookAt(focus); sunCamera.updateMatrixWorld();
  const fx=effects(main.depthTexture!);
  const {wall,roof}=camp;
  const common={
    unproject:{value:new Matrix4()},eye:{value:camera.position},sun:{value:sun},
    toSun:{value:new Matrix4().multiplyMatrices(sunCamera.projectionMatrix,sunCamera.matrixWorldInverse)},
    shadowMapSun:{value:solar.depthTexture},zMap:{value:main.depthTexture},time:clock,
    night:{value:0},rain:{value:0},wet:{value:0},reference:{value:0},mist:{value:1},
  };
  const surfaceLight={...common,baseMap:{value:main.texture},normalMap:{value:main.textures[1]},kindMap:{value:main.textures[2]},
    shaftMap:{value:haze.texture},mirrorMap:{value:water.texture},mirrorZ:{value:water.depthTexture},
    unmirror:{value:new Matrix4()},mirroredEye:{value:mirror.position},hero:{value:hero},
    fire:{value:camp.flame.clone().add(new Vector3(0,.34,0))},torch:{value:new Vector3()},lantern:{value:camp.lamp},
    flamePower:{value:1},torchPower:{value:1},wall:{value:new Vector4(wall.x,wall.y,wall.z,wall.halfWidth)},
    wallTop:{value:wall.y+wall.height},wallShadow:{value:1},rays:{value:1},
    roof:{value:new Vector4(roof.ridge,roof.peak,roof.slope,roof.halfDepth)},eave:{value:new Vector2(roof.front,roof.halfWidth)},
  };
  const output={source:{value:lit.texture},glow:{value:soft.texture},bloomGain:{value:1}};
  const quad=new PlaneGeometry(2,2), flat=new OrthographicCamera(-1,1,1,-1,0,2);
  function pass(dest:WebGLRenderTarget|null,fragmentShader:string,uniforms:Record<string,IUniform>){
    const panel=new Mesh(quad,new ShaderMaterial({vertexShader:screen,fragmentShader,glslVersion:GLSL3,uniforms,depthTest:false,depthWrite:false}));
    panel.frustumCulled=false;
    return ()=>{gl.setRenderTarget(dest); gl.render(panel,flat);};
  }
  const scatter=pass(haze,shafts,common), light=pass(lit,lighting,surfaceLight);
  const blurX=pass(horizontal,bloom,{source:output.source,stepSize:{value:new Vector2(1/200,0)},threshold:{value:true}});
  const blurY=pass(soft,bloom,{source:{value:horizontal.texture},stepSize:{value:new Vector2(0,1/114)},threshold:{value:false}});
  const present=pass(null,finish,output);
  return (t:number)=>{
    clock.value=t; wind.value=1+.8*options.rain;
    common.night.value=options.night; common.rain.value=options.rain; common.wet.value=options.wet;
    common.reference.value=Number(options.reference); common.mist.value=options.mist;
    surfaceLight.rays.value=Number(options.shafts); output.bloomGain.value=Number(options.bloom);
    surfaceLight.wallShadow.value=Number(options.block);
    surfaceLight.flamePower.value=options.fire?1+.036*Math.sin(12*t)+.025*Math.sin(7*t):0;
    surfaceLight.torchPower.value=options.torch?.97+.035*Math.sin(11*t):0;
    surfaceLight.torch.value.copy(actor.tip); surfaceLight.torch.value.y+=.12;
    camera.updateMatrixWorld(); reflection();
    common.unproject.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);
    surfaceLight.unmirror.value.multiplyMatrices(mirror.matrixWorld,mirror.projectionMatrixInverse);
    solarPass.value=true;
    gl.setRenderTarget(solar); gl.render(site.scene,sunCamera);
    solarPass.value=false;
    gl.setRenderTarget(water); gl.render(site.scene,mirror);
    gl.setRenderTarget(main); gl.render(site.scene,camera);
    if(options.shafts) scatter();
    light();
    fx.camp(t,camera,camp.flame,options.fire); fx.staff(t,camera,actor.tip,options.torch); fx.weather(t,options.rain,options.night);
    gl.autoClear=false; gl.render(fx.scene,camera); gl.autoClear=true;
    if(options.bloom){blurX(); blurY();}
    present();
  };
}

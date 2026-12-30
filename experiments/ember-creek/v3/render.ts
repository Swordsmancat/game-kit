import { DepthTexture, GLSL3, HalfFloatType, Matrix4, Mesh, NearestFilter, OrthographicCamera, PerspectiveCamera, Plane,
  PlaneGeometry, RedFormat, Scene, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget, type IUniform } from 'three';
import { pixelPainter } from '../../../packages/plugin-pixel-world/src/material';
import { type Site, tags } from '../scene';
import { terrain, height, shore } from '../terrain';
import { grove } from '../grove';
import { lodge } from '../lodge';
import { effects } from '../effects';
import { bloom,screen } from '../light';
import { woodland } from '../v2/woodland';
import { provisions } from '../v2/provisions';
import { flora } from '../v2/flora';
import { frameCreek } from './framing';
import { ranger } from './ranger';
import { Direction } from './direction';
import { grade,scatter } from './air';
import { shade } from './shade';
import { spray } from '../v2/spray';

function gbuffer(w:number,h:number,count=1){
  const target=new WebGLRenderTarget(w,h,{count,minFilter:NearestFilter,magFilter:NearestFilter,depthTexture:new DepthTexture(w,h)});
  if(count===3)target.textures[2]!.format=RedFormat;
  return target;
}
function hdr(w:number,h:number){return new WebGLRenderTarget(w,h,{type:HalfFloatType,depthBuffer:false});}

export function stage(canvas:HTMLCanvasElement,low:boolean){
  const gl=new WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'});
  if(!gl.extensions.has('EXT_color_buffer_float'))throw Error('需要支持浮点颜色缓冲的 WebGL 2 浏览器。');
  const width=low?658:940,rows=low?280:400,shadowSize=low?1024:2048;
  gl.setSize(width,rows,false);
  const clock={value:0},wind={value:1},solarPass={value:false};
  const paint=pixelPainter(clock,wind,solarPass,new Set(),true);
  const site:Site={scene:new Scene(),height,shore,textures:new Set(),obstacles:[],paint};
  terrain(site);
  // Reconstruct the stream from the bed depth, omitting the opaque surface.
  for(const item of site.scene.children)if(item instanceof Mesh && item.material.defines?.WATER)item.visible=false;
  grove(site);
  const camp=lodge(site),action=new Direction(site,camp);
  woodland(site);flora(site,action.foot);provisions(site,camp.wall);
  const actor=ranger(site);
  const camera=new PerspectiveCamera(24.2,width/rows,.14,70),mirror=new PerspectiveCamera();
  const clipPlane=new Plane(),clip=new Vector4(),corner=new Vector4();
  const main=gbuffer(width,rows,3),water=gbuffer(width/2,rows/2),solar=gbuffer(shadowSize,shadowSize);
  const air=hdr(low?235:width/2,low?100:rows/2),lit=hdr(width,rows),horiz=hdr(Math.ceil(width/4),rows/4),soft=hdr(horiz.width,horiz.height);
  const sun=new Vector3(.526,.435,-1).normalize();
  const sunCam=new OrthographicCamera(-16,16,16,-16,.1,86),pivot=new Vector3(0,1,-3);
  sunCam.position.copy(pivot).addScaledVector(sun,44);sunCam.lookAt(pivot);sunCam.updateMatrixWorld();
  const fx=effects(main.depthTexture!), droplets=spray(fx.scene,main.depthTexture!,action.steps,camp.flame);
  // Flame billboards share a ground pivot. Let the coals brighten first,
  // growing the camp flame and its smoke without scaling the carried torch.
  const hearth=fx.scene.children.filter(item=>item instanceof Mesh);
  const {wall,roof}=camp;
  const common={unproject:{value:new Matrix4()},eye:{value:camera.position},sun:{value:sun},
    toSun:{value:new Matrix4().multiplyMatrices(sunCam.projectionMatrix,sunCam.matrixWorldInverse)},
    solarDepth:{value:solar.depthTexture},zMap:{value:main.depthTexture},time:clock,
    night:{value:0},rain:{value:0},wet:{value:0},mist:{value:1}};
  const surface={...common,baseMap:{value:main.texture},normalMap:{value:main.textures[1]},kindMap:{value:main.textures[2]},
    shaftMap:{value:air.texture},mirrorMap:{value:water.texture},mirrorZ:{value:water.depthTexture},
    unmirror:{value:new Matrix4()},reflectedEye:{value:mirror.position},hero:{value:action.foot},cameraRight:{value:new Vector3()},
    fire:{value:camp.flame.clone().add(new Vector3(0,.34,0))},torch:{value:new Vector3()},lantern:{value:camp.lamp},
    flamePower:{value:1},torchPower:{value:1},wall:{value:new Vector4(wall.x,wall.y,wall.z,wall.halfWidth)},
    wallTop:{value:wall.y+wall.height},block:{value:true},rays:{value:true},steps:{value:action.steps},reflecting:{value:true},
    roof:{value:new Vector4(roof.ridge,roof.peak,roof.slope,roof.halfDepth)},eave:{value:new Vector2(roof.front,roof.halfWidth)}};
  const output={...common,source:{value:lit.texture},glow:{value:soft.texture},bloomGain:{value:1},focus:{value:12},aperture:{value:low?0:.86}};
  const quad=new PlaneGeometry(2,2),flat=new OrthographicCamera(-1,1,1,-1,0,2);
  function pass(dest:WebGLRenderTarget|null,fragmentShader:string,uniforms:Record<string,IUniform>){
    const panel=new Mesh(quad,new ShaderMaterial({vertexShader:screen,fragmentShader,glslVersion:GLSL3,uniforms,
      defines:{SAMPLES:low?18:36},depthTest:false,depthWrite:false}));
    panel.frustumCulled=false;
    return ()=>{gl.setRenderTarget(dest);gl.render(panel,flat);};
  }
  const volume=pass(air,scatter,common),light=pass(lit,shade,surface);
  const blurX=pass(horiz,bloom,{source:output.source,stepSize:{value:new Vector2(1/horiz.width,0)},threshold:{value:true}});
  const blurY=pass(soft,bloom,{source:{value:horiz.texture},stepSize:{value:new Vector2(0,1/horiz.height)},threshold:{value:false}});
  const present=pass(null,grade,output);
  const settings={rays:true,bloom:true,block:true,reflection:true,focus:!low,mist:1};
  // Near branches may cross the shot. Fade a small, world-anchored opening along
  // the eye-to-head ray, leaving solar shadows and the reflection intact.
  const materials=new Set<ShaderMaterial>();
  for(const item of site.scene.children){
    if(!(item instanceof Mesh)||materials.has(item.material))continue;
    const mat:ShaderMaterial=item.material;
    materials.add(mat);
    if(![tags.bark,tags.leaves].includes(mat.defines.SURFACE_TAG))continue;
    mat.uniforms.focusHero=surface.hero;mat.uniforms.viewEye=common.eye;
    mat.fragmentShader='uniform vec3 focusHero,viewEye;\n'+mat.fragmentShader.replace('vec3 c = surfaceColor;',`
      if(!solarPass && cameraPosition.y>0.){
        vec3 axis=focusHero+vec3(0.,.81,0.)-viewEye;
        vec3 delta=restPoint-viewEye;
        float t=dot(delta,axis)/dot(axis,axis);
        float edge=hash(floor(restPoint*12.));
        if(length(delta)<2.6+edge*.62)discard;
        if(t<.966 && t>0. && length(delta-axis*t)<.36+.64*t+.17*edge)discard;
      }
      vec3 c = surfaceColor;`);
  }
  frameCreek(site,action.foot,camera.position);
  function draw(){
    const a=action,t=a.time,v=a.pose,carrying=a.torch&&a.sit<.32;
    camera.rotation.set(-v.tilt,v.yaw,0,'YXZ');
    pivot.set(v.x,v.y,v.z);camera.position.set(0,0,v.radius).applyQuaternion(camera.quaternion).add(pivot);
    camera.updateMatrixWorld();
    actor.pose(a.foot,v.yaw,v.tilt,a.facing,a.stride,a.moving,a.sit,carrying,t,a.gaze,a.settle);
    clock.value=t;wind.value=.94+.69*a.rain;
    common.night.value=a.night;common.rain.value=a.rain;common.wet.value=a.wet;common.mist.value=settings.mist;
    common.unproject.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);
    surface.cameraRight.value.setFromMatrixColumn(camera.matrixWorld,0);
    const near=camera.position.distanceTo(a.foot);
    output.focus.value=near+.45*a.gaze*(camera.position.distanceTo(camp.lamp)-near);
    output.aperture.value=settings.focus?1:0;
    output.bloomGain.value=Number(settings.bloom);surface.block.value=settings.block;
    surface.rays.value=settings.rays;surface.reflecting.value=settings.reflection;
    surface.flamePower.value=a.fireLevel*(.99+.028*Math.sin(t*12)+.023*Math.sin(t*7));
    surface.torchPower.value=carrying?.95+.024*Math.sin(t*11):0;
    surface.torch.value.copy(actor.tip);surface.torch.value.y+=.12;
    solarPass.value=true;gl.setRenderTarget(solar);gl.render(site.scene,sunCam);solarPass.value=false;
    if(settings.reflection){
      // Oblique near clipping at the surface (Lengyel). Camera right is mirrored.
      mirror.copy(camera);mirror.position.y*=-1;mirror.rotation.set(v.tilt,v.yaw,Math.PI,'YXZ');mirror.updateMatrixWorld();
      clipPlane.normal.set(0,1,0);clipPlane.constant=-.004;clipPlane.applyMatrix4(mirror.matrixWorldInverse);
      clip.set(clipPlane.normal.x,clipPlane.normal.y,clipPlane.normal.z,clipPlane.constant);
      const m=mirror.projectionMatrix.elements;
      corner.set(Math.sign(clip.x)/m[0],Math.sign(clip.y)/m[5],-1,(1+m[10])/m[14]);
      clip.multiplyScalar(2/clip.dot(corner));
      m[2]=clip.x;m[6]=clip.y;m[10]=clip.z+1;m[14]=clip.w;
      mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
      surface.unmirror.value.multiplyMatrices(mirror.matrixWorld,mirror.projectionMatrixInverse);
      gl.setRenderTarget(water);gl.render(site.scene,mirror);
    }
    gl.setRenderTarget(main);gl.render(site.scene,camera);
    if(settings.rays)volume();light();
    fx.camp(t,camera,camp.flame,a.fire);fx.staff(t,camera,actor.tip,carrying);fx.weather(t,a.rain,a.night);
    droplets(t,camera,a.fire,a.night);
    for(const item of hearth)if(item.visible&&item.position.equals(camp.flame))item.scale.setScalar(Math.sqrt(a.fireLevel));
    gl.autoClear=false;gl.render(fx.scene,camera);gl.autoClear=true;
    if(settings.bloom){blurX();blurY();}present();
  }
  return {draw,camera,action,settings,tip:actor.tip};
}

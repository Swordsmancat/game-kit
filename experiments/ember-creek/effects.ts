import { BufferGeometry, DataTexture, Float32BufferAttribute, GLSL3, Mesh, PlaneGeometry, Points, Scene, ShaderMaterial, type Camera, type Texture, type Vector3 } from 'three';
import { campfire, torch } from '@game-kit/plugin-pixelfx/fx/fire';
import { clearFrame, createFrame, createFx, type PixelfxModule } from '@game-kit/plugin-pixelfx/pure';
import { random } from './scene';

const depthTest=/* glsl */ `
uniform sampler2D depthMap;
out vec4 frag;
bool occluded(){
  return gl_FragCoord.z>texelFetch(depthMap,ivec2(gl_FragCoord.xy),0).r+.000004;
}`;

// Keep the two Pixelfx buffers separate until blending. The baked bracket and logs
// below the wick are replaced with the actual carried staff and the 3D fireplace.
function flame(scene:Scene,depth:Texture,mod:PixelfxModule,wick:number,meters:number) {
  const [w,h]=mod.meta.size, [cx,cy]=mod.meta.origin;
  const fx=createFx(mod,{x:cx,y:cy}), frame=createFrame(w,h);
  const paint=new DataTexture(new Uint8Array(frame.color.buffer),w,h);
  const light=new DataTexture(new Uint8Array(frame.light.buffer),w,h);
  const material=new ShaderMaterial({glslVersion:GLSL3,transparent:true,premultipliedAlpha:true,depthWrite:false,depthTest:false,
    uniforms:{paint:{value:paint},light:{value:light},depthMap:{value:depth},wick:{value:wick/h}},
    vertexShader:`out vec2 tc;void main(){tc=vec2(uv.x,1.-uv.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:depthTest+/* glsl */ `
      in vec2 tc;
      uniform float wick;
      uniform sampler2D paint,light;
      void main(){
        if(occluded()) discard;
        vec4 body=texture(paint,tc);
        if(tc.y>wick || (tc.y>wick-.046 && body.r<.48)) body=vec4(0.);
        vec3 emission=texture(light,tc).rgb;
        if(body.a<.99) body.rgb+=vec3(.19,.13,.09);
        frag=vec4(body.rgb*body.a+emission*.59,body.a);
      }`});
  const plane=new PlaneGeometry(w*meters,h*meters).translate(0,(wick-h*.5)*meters,0);
  const sprite=new Mesh(plane,material); scene.add(sprite);
  let index=-1;
  return (time:number,camera:Camera,anchor:Vector3,enabled:boolean)=>{
    sprite.visible=enabled;
    if(!enabled) return;
    sprite.position.copy(anchor);
    sprite.quaternion.copy(camera.quaternion);
    const step=Math.floor(time*24);
    if(step===index) return;
    index=step; fx.update(step/24-fx.t);
    fx.draw(clearFrame(frame)); paint.needsUpdate=light.needsUpdate=true;
  };
}

export function effects(depth:Texture) {
  const scene=new Scene();
  const camp=flame(scene,depth,campfire,105,.032), staff=flame(scene,depth,torch,78,.019);
  const rand=random(229), particles=new BufferGeometry(), pos=[];
  for(let i=0;i<3600;i++) pos.push(rand()*24-12,rand()*11,rand()*27-17);
  particles.setAttribute('position',new Float32BufferAttribute(pos,3));
  const uniforms={time:{value:0},rain:{value:0},night:{value:0},depthMap:{value:depth}};
  const material=new ShaderMaterial({glslVersion:GLSL3,transparent:true,depthTest:false,depthWrite:false,uniforms,
    vertexShader:/* glsl */ `
      uniform float time,rain,night;
      out float alpha;
      void main(){
        vec3 p=position;
        float seed=p.x*153.+p.z*15.;
        if(rain>.01){
          float cycle=mod(p.y-time*8.,11.);
          p.x+=.17*(11.-cycle); p.y=cycle;
          gl_PointSize=8.; alpha=.31*rain;
        } else {
          p.y=mod(p.y*.54+.21*time,5.9);
          p.x+=.24*sin(seed+time*.48); p.z+=.27*cos(time*.6+seed);
          gl_PointSize=1.+step(.6,sin(seed+time*1.7));
          alpha=(.24+.58*night)*(.55+.45*sin(seed*.42+time*2.1));
        }
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:depthTest+/* glsl */ `
      uniform float rain;
      in float alpha;
      void main(){
        if(occluded()) discard;
        if(rain>.01){
          if(abs(gl_PointCoord.x-.42-gl_PointCoord.y*.16)>.066) discard;
          frag=vec4(.72,.84,.94,alpha);
        } else frag=vec4(1.,.85,.39,alpha);
      }`});
  scene.add(new Points(particles,material));
  return {scene,camp,staff,weather(time:number,rain:number,night:number){
    uniforms.time.value=time; uniforms.rain.value=rain; uniforms.night.value=night;
    particles.setDrawRange(0,rain>.01?3600:640);
  }};
}

import {
  DepthTexture, Matrix4, Mesh, NearestFilter, OrthographicCamera, PlaneGeometry,
  Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
} from 'three';
import { snapPixelView } from '@game-kit/plugin-pixel-world/pure';
import { focus, geometry, source, type View } from './scene';
import { pigment, swatches } from './ink';
import { createEcho, screenVertex } from './echo';

const {width,height,ppm}=source;
const guard=14;
const w=width+guard*2, h=height+guard*2;
const common=`uniform bool powered; uniform vec3 keyLight, bulb;`;
const surface=/* glsl */ `
${common}
${pigment}
${swatches(source.hues)}
uniform int materialId;
uniform float pieceId;
varying vec3 face,point;
void main(){
  float light=bFace(face,keyLight,pieceId)-.41;
  vec3 color=vec3(0.);
  ${source.hues.map((name,i)=>`if(materialId==${i}) color=ink_${name}(light);`).join('\n  ')}
  bool glass=powered && materialId==10;
  if(powered) {
    float bounce=roundEven(9.*bSpill(distance(point,bulb)))/9.;
    color=glass ? bGlass(face) : bMix(color,vec3(255,162,69),.91*bounce);
  }
  gl_FragColor=vec4(color/255.,glass ? 1. : .75);
}`;

// The surface pass tags shadow, solid and visible glass in alpha. Reconstruct
// ground receivers under this view, including newly revealed paving on turns.
const composite=/* glsl */ `
${common}
${pigment}
${swatches(['rock'])}
uniform sampler2D plate,echoes;
uniform vec3 center,rightAxis,forwardAxis;
uniform vec2 planOrigin;
uniform float pitch;
float reflection(ivec2 p,vec2 uv,RainField rain){
  float curl=sin(uv.y*.172+uv.x*.038)*2.5+sin(uv.y*.479-uv.x*.047)*1.53;
  float chop=(bStreak(uv,17.,1.3,17.)-.5)*9.+(bStreak(uv,39.,2.3,98.)-.5)*5.;
  ivec2 q=p+ivec2(roundEven(vec2((curl+chop)*.44,-5.*(rain.run-.5))*1.5));
  ivec2 size=textureSize(echoes,0);
  if(any(lessThan(q,ivec2(0))) || any(greaterThanEqual(q,size))) return 0.;
  vec4 rays=texelFetch(echoes,q,0);
  float sum=0.;
  int end=min(q.y+19,size.y);
  for(int y=max(0,q.y-17);y<end;y++) sum+=texelFetch(echoes,ivec2(q.x,y),0).r;
  float field=.74*rays.r+.57*sum/36.+.69*rays.g+.35*rays.a;
  return field>.045 ? clamp(field*(.5+rain.wave*.61+rain.run*.31),0.,1.) : 0.;
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec4 top=texelFetch(plate,p,0);
  if(top.a>.5){
    vec3 color=top.rgb*255.;
    if(powered && top.a<.99) {
      float halo=texelFetch(echoes,p,0).b;
      if(halo>.019) color=bMix(color,vec3(248,142,49),halo*.335);
    }
    gl_FragColor=vec4(color/255.,1.); return;
  }
  vec2 d=(gl_FragCoord.xy-vec2(textureSize(plate,0))*.5)/${ppm}.;
  vec2 world=center.xz+rightAxis.xz*d.x-forwardAxis.xz*(d.y/pitch);
  // Source plan coordinates remain anchored to the slabs throughout an orbit.
  vec2 uv=planOrigin+vec2(world.x-world.y,(world.x+world.y)*.5)*(16./sqrt(2.));
  float border=(uv.x-350.)/360.;
  float tone=bStone(world,step(.1,top.a))-min(.8,border*border*.84);
  vec3 color=ink_rock(tone);
  if(powered) color=bMix(color,vec3(239,149,71),bBounce(distance(world,bulb.xz)));
  RainField rain=bRain(uv);
  float aperture;
  color=bWet(color,world,rain,aperture);
  if(powered) color=bFragments(color,aperture*reflection(p,uv,rain),rain.swell);
  gl_FragColor=vec4(color/255.,1.);
}`;

export function createPort(host:HTMLElement) {
  const renderer=new WebGLRenderer({antialias:false});
  renderer.autoClear=false;
  renderer.setClearColor(0,0);
  const canvas=renderer.domElement;
  host.appendChild(canvas);
  const camera=new OrthographicCamera(-w/(2*ppm),w/(2*ppm),h/(2*ppm),-h/(2*ppm),.01,64);
  const scene=new Scene();
  const shared={powered:{value:true},keyLight:{value:new Vector3(...source.sun)},bulb:{value:new Vector3(...source.lamp)}};
  const lamp=source.pieces.map(part=>{
    const material=new ShaderMaterial({
      uniforms:{...shared,materialId:{value:part.material},pieceId:{value:part.id}},
      vertexShader:`varying vec3 face,point;
        void main(){face=normal;point=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
      fragmentShader:surface,
    });
    const mesh=new Mesh(geometry(part),material);
    scene.add(mesh);
    return mesh;
  });
  const shade=new ShaderMaterial({uniforms:shared,depthWrite:false,depthTest:false,
    vertexShader:`uniform vec3 keyLight;
      void main(){vec3 q=position-keyLight*(position.y/keyLight.y);gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);}`,
    fragmentShader:'void main(){gl_FragColor=vec4(0.,0.,0.,.25);}',
  });
  const sampling={minFilter:NearestFilter,magFilter:NearestFilter};
  const plate=new WebGLRenderTarget(w,h,{...sampling,depthTexture:new DepthTexture(w,h)});
  const painted=new WebGLRenderTarget(w,h,{...sampling,depthBuffer:false});
  const toWorld=new Matrix4();
  const echo=createEcho(renderer,plate,toWorld);
  const center=new Vector3(),right=new Vector3(),forward=new Vector3(),offset=new Vector2();
  const pitch={value:0};
  const paint=new ShaderMaterial({depthWrite:false,depthTest:false,
    uniforms:{...shared,plate:{value:plate.texture},echoes:{value:echo.texture},
      center:{value:center},rightAxis:{value:right},forwardAxis:{value:forward},pitch,
      planOrigin:{value:new Vector2(...source.origin).multiplyScalar(16/ppm)}},
    vertexShader:screenVertex,fragmentShader:composite,
  });
  const present=new ShaderMaterial({depthWrite:false,depthTest:false,
    uniforms:{frame:{value:painted.texture},offset:{value:offset},display:{value:new Vector2()}},
    vertexShader:screenVertex,fragmentShader:`uniform sampler2D frame; uniform vec2 offset,display;
      void main(){
        vec2 cell=gl_FragCoord.xy/display*vec2(${width},${height})+${guard}.+offset;
        gl_FragColor=texelFetch(frame,ivec2(cell),0);
      }`,
  });
  const quad=new Mesh(new PlaneGeometry(2,2),paint);
  quad.frustumCulled=false;
  function show() {
    quad.material=present;
    renderer.setRenderTarget(null);
    renderer.render(quad,camera);
  }
  function draw({yaw,elevation,powered}:View) {
    const snapped=snapPixelView({x:focus.x,y:focus.y,z:focus.z,yaw,elevation,pixelsPerMetre:ppm});
    offset.set(snapped.offsetX,snapped.offsetY);
    center.set(snapped.x,snapped.y,snapped.z);
    right.set(Math.cos(yaw),0,-Math.sin(yaw));
    forward.set(Math.sin(yaw),0,Math.cos(yaw));
    pitch.value=Math.sin(elevation);
    camera.rotation.set(-elevation,yaw,0,'YXZ');
    camera.position.set(0,0,32).applyQuaternion(camera.quaternion).add(center);
    camera.updateMatrixWorld();
    toWorld.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);
    shared.powered.value=powered;
    renderer.setRenderTarget(plate);
    renderer.clear();
    scene.overrideMaterial=shade;
    renderer.render(scene,camera);
    scene.overrideMaterial=null;
    renderer.render(scene,camera);
    if(powered) echo.draw(Math.cos(elevation));
    renderer.setRenderTarget(painted);
    quad.material=paint;
    renderer.render(quad,camera);
    show();
  }
  function resize() {
    const scale=Math.min(host.clientWidth/width,host.clientHeight/height);
    if(scale<=0) return;
    renderer.setSize(Math.round(width*scale*devicePixelRatio),Math.round(height*scale*devicePixelRatio),false);
    canvas.style.width=`${width*scale}px`;
    canvas.style.height=`${height*scale}px`;
    present.uniforms.display!.value.set(canvas.width,canvas.height);
    show();
  }
  resize();
  const observer=new ResizeObserver(resize);
  observer.observe(host);
  function dispose() {
    observer.disconnect();
    for(const mesh of lamp) { mesh.geometry.dispose(); mesh.material.dispose(); }
    for(const item of [echo,shade,plate,painted,paint,present,quad.geometry]) item.dispose();
    renderer.dispose();renderer.forceContextLoss();canvas.remove();
  }
  return {canvas,draw,dispose};
}

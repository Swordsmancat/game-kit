import { BufferGeometry, DynamicDrawUsage, InterleavedBuffer, InterleavedBufferAttribute, Points,
  RedFormat, ShaderMaterial, type OrthographicCamera, type Scene, type WebGLRenderer } from 'three';
import { mask } from '../eleventh/study';
import { createProof as previous } from '../fourteenth/coverage';
import { bindEdges } from './lighting';
import { rasterizer } from './raster';
import { constants, drawings, feature, type Drawing } from './regions';

// Rasterize the complete, unoccluded paths once per view. Only sparse
// candidates go to the GPU. Visibility is resolved again on every draw,
// including when the camera is stationary and the ranger crosses a stroke.
const clip=/* glsl */ `
${constants}
uniform highp sampler2D depths;
uniform sampler2D parts;
uniform float ppm, depthSpan;
flat in vec4 nib;
void main() {
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec4 id=texelFetch(parts,p,0);
  int face=int(id.r*255.+.5)>>4;
  int part=int(nib.x);
  if(face!=part && !(part==S_top && face==S_bevel)) discard;
  if(int(id.b*255.+.5)!=int(nib.y)) discard;
  float gap=abs(texelFetch(depths,p,0).r-nib.w)*depthSpan*ppm;
  if(gap>2.4) discard;
  gl_FragColor=vec4(nib.z,0.,0.,1.);
}`;

export function createProof(...args:Parameters<typeof previous>) {
  const [frame,target]=args;
  const proof=previous(...args);
  const {width,height}=frame;
  const ink=target(width,height,1,false);
  ink.texture.format=RedFormat;
  const material=new ShaderMaterial({depthTest:false,depthWrite:false,
    uniforms:{parts:{value:frame.textures[2]},depths:{value:frame.depthTexture}},
    vertexShader:`attribute vec3 stroke;
      flat out vec4 nib;
      void main() {
        gl_PointSize=1.;
        gl_Position=vec4(position.xy*vec2(${2/width},${2/height})-1.,0.,1.);
        nib=vec4(stroke,position.z);
      }`,fragmentShader:clip});
  const geometry=new BufferGeometry();
  const marks=new Points(geometry,material);
  marks.frustumCulled=false;
  function create(plan:Drawing) {
    const paths=rasterizer(plan,width,height);
    const data=new InterleavedBuffer(paths.vertices,6).setUsage(DynamicDrawUsage);
    geometry.setAttribute('position',new InterleavedBufferAttribute(data,3,0));
    geometry.setAttribute('stroke',new InterleavedBufferAttribute(data,3,3));
    return {paths,data};
  }
  let batch:ReturnType<typeof create>|undefined;
  function bindLight(light:ShaderMaterial) {
    proof.bindLight(light);
    const {ppm,depthSpan}=light.uniforms;
    Object.assign(material.uniforms,{ppm,depthSpan});
    bindEdges(light,ink.texture);
  }
  function draw(renderer:WebGLRenderer,scene:Scene,camera:OrthographicCamera) {
    proof.draw(renderer,scene,camera);
    if(!(mask.value&feature.paths)) return;
    const {paths,data}=batch??=create(drawings.get(scene)!);
    if(paths.update(camera,mask.value)) {
      geometry.setDrawRange(0,paths.count);
      data.clearUpdateRanges();
      if(paths.count) data.addUpdateRange(0,paths.count*6);
      data.needsUpdate=true;
    }
    renderer.setRenderTarget(ink);
    renderer.clear();
    if(paths.count) renderer.render(marks,camera);
  }
  function dispose() {
    geometry.dispose(); material.dispose(); ink.dispose(); proof.dispose();
  }
  return {...proof,bindLight,draw,dispose};
}

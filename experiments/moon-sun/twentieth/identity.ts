import { DataTexture, DynamicDrawUsage, FloatType, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh, Matrix4,
  Mesh, RGBAFormat, ShaderMaterial, SkinnedMesh, type Scene } from 'three';
import type {PixelLighting} from '@game-kit/plugin-pixel-world';
import {splice} from '../eleventh/study';

// Keep the painter (including cutouts, rain and skinning). GB and A in its tag
// attachment carry a 24-bit mesh/instance number. Zero means uncovered.
function instrument(paint:ShaderMaterial) {
  if(paint.uniforms.idStart) return;
  paint.vertexShader=`uniform int idStart; flat out int sampleId; out vec3 eyePoint;\n`+
    paint.vertexShader.replace('void main()', 'void originalVertex()')+`
void main(){
  originalVertex();sampleId=idStart+gl_InstanceID;
  eyePoint=gl_Position.xyz/vec3(projectionMatrix[0][0],projectionMatrix[1][1],projectionMatrix[2][2]);
}`;
  const src=splice(paint.fragmentShader,'layout(location=2) out float category;',
    'float category; layout(location=2) out vec4 tagAndId;');
  // A weather material can wrap the base paint using a preprocessor rename.
  const entry=src.lastIndexOf('void main()');
  paint.fragmentShader=src.slice(0,entry)+'void originalFragment()'+src.slice(entry+11)+`
flat in int sampleId;
in vec3 eyePoint;
layout(location=3) out vec4 planeNormal;
void main(){
  // Lighting normals may intentionally point along the soil under a blade.
  vec3 n=normalize(cross(dFdx(eyePoint),dFdy(eyePoint)))*mat3(viewMatrix);
  originalFragment();
  planeNormal=vec4(n*.5+.5,1.);
  tagAndId=vec4(category,vec3(sampleId&255,(sampleId>>8)&255,sampleId>>16)/255.);
}`;
  paint.uniforms.idStart={value:0};paint.needsUpdate=true;
}

// One row per 256 instances, so the shader needs no growing array of uniforms.
// A deforming draw still has a stable key, but cannot use rigid motion on a tick.
export function bindIdentities(scene:Scene,lighting:PixelLighting) {
  const records:{object:Mesh;start:number;end:number;old:Matrix4;version:number}[]=[];
  const emitters=new Map<number,string>();
  let rows=1;
  scene.traverse(object=>{
    if(!(object instanceof Mesh)) return;
    const {material,geometry}=object;
    if(!(material instanceof ShaderMaterial)) throw Error('Expected a Pixel World surface');
    instrument(material);
    let instances=object instanceof InstancedMesh ? object.instanceMatrix.count : 1;
    if(geometry instanceof InstancedBufferGeometry){
      instances=geometry.instanceCount;
      for(const attribute of Object.values(geometry.attributes)){
        if(attribute instanceof InstancedBufferAttribute) instances=Math.min(instances,attribute.count*attribute.meshPerAttribute);
      }
      if(!Number.isFinite(instances)) throw Error('Instanced geometry needs a bounded draw count');
    }
    const deform=object instanceof SkinnedMesh || material.defines.BREEZE || geometry instanceof InstancedBufferGeometry ||
      geometry.attributes.position.usage===DynamicDrawUsage;
    const start=rows;
    const base=256*start+(deform?8388608:0);
    rows+=Math.max(1,Math.ceil(instances/256));
    records.push({object,start,end:rows,old:new Matrix4(),version:-1});
    const name=lighting.localLights?.emitters.get(material);
    if(name) for(let i=0;i<instances;i++) emitters.set(base+i,name);
    const before=object.onBeforeRender;
    object.onBeforeRender=function(...args) {
      before.apply(this,args);
      material.uniforms.idStart!.value=base;
      material.uniformsNeedUpdate=true;
    };
  });
  if(rows>32768) throw Error('Visibility identity table exceeds 23 bits');
  const data=new Float32Array(rows*16);
  const matrices=new DataTexture(data,4,rows,RGBAFormat,FloatType);
  const inverse=new Matrix4(),transform=new Matrix4(),identity=new Matrix4();
  for(let i=0;i<rows;i++) identity.toArray(data,i*16);
  matrices.needsUpdate=true;
  const moving=new Set<number>();
  function advance(reuse:boolean) {
    let dirty=false;
    for(const {start,end} of records) if(moving.delete(start)) {
      for(let i=start;i<end;i++) identity.toArray(data,i*16);
      dirty=true;
    }
    for(const rec of records) {
      const {object,old,start,end}=rec;
      const version=object instanceof InstancedMesh?object.instanceMatrix.version:0;
      if(reuse && (!old.equals(object.matrixWorld) || version!==rec.version)) {
        inverse.copy(object.matrixWorld).invert();
        transform.multiplyMatrices(old,inverse);
        // A rewritten instance array has no previous per-instance transform.
        if(version!==rec.version) transform.elements[15]=0;
        for(let i=start;i<end;i++) transform.toArray(data,i*16);
        moving.add(start);dirty=true;
      }
      old.copy(object.matrixWorld);rec.version=version;
    }
    if(dirty) matrices.needsUpdate=true;
  }
  return {advance,matrices,emitters};
}

import { BufferAttribute, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, Scene, ShaderMaterial, Vector3 } from 'three';
import { splice } from '../eleventh/study';
import { region } from '../fifteenth/regions';
import { lamp } from './lamps';
import { casing, drawings, mode, pane, subject, tags, type Pond } from './study';

// Only remove the selected geometry from the camera rays. Solar and pond
// passes continue to see the original model. This lets the depth buffer
// reveal what is actually behind a shortened bough or a raised eave.
function label(material:ShaderMaterial,glass=false) {
  const start='void main() {';
  if(!glass) material.vertexShader='in float shape;\nflat out float original;\n'+
    splice(material.vertexShader,start,start+'\n  original=shape;');
  const solar='if (solarPass) {';
  material.fragmentShader=tags+`${glass?'':'flat in float original;'}
uniform int experiment,subjects;
`+splice(material.fragmentShader,solar,`
    int label=${glass?`${pane}`:'int(original)'};
    if(label>0) {
      int bit=label==WILLOW ? 1 : 2;
      if(!solarPass && experiment==2 && (subjects&bit)!=0) discard;
      pieceInfo.a+=float(label)/255.;
    }
    ${solar}`);
  Object.assign(material.uniforms,{experiment:mode,subjects:subject});
}

export function prepareShapes(world:Pond['world'], fixtures:Pond['grove']['fixtures'],
  paint:(g:Mesh['geometry'],source:ShaderMaterial,labels:Uint8Array)=>Mesh|undefined) {
  const lamps=fixtures.filter(f=>f.id.startsWith('pond-'));
  const painters=new Set<ShaderMaterial>(),layer=new Scene();
  const matrix=new Matrix4(),centre=new Vector3();
  world.scene.traverse(node=>{
    if(!(node instanceof Mesh) || !(node.material instanceof ShaderMaterial)) return;
    const g=node.geometry,plan=g.getAttribute('drawing');
    if(g.hasAttribute('crownMask')) {
      const labels=new Uint8Array(g.getAttribute('position').count);
      const foliage=paint(g,node.material,labels);
      if(foliage) layer.add(foliage);
      g.setAttribute('shape',new BufferAttribute(labels,1));
    } else if(plan) {
      const instances=node instanceof InstancedMesh;
      const labels=new Uint8Array(plan.count);
      for(let i=0;i<plan.count;i++) {
        const face=plan.getX(i);
        if(!instances) {
          if(face===region.flute) labels[i]=casing;
          continue;
        }
        if(face!==region.trim && face!==region.roof && face!==region.post) continue;
        node.getMatrixAt(i,matrix);
        centre.setFromMatrixPosition(matrix.premultiply(node.matrixWorld));
        // The post below the tray and both of its collars stay in the scene.
        if(lamps.some(({light})=>Math.hypot(centre.x-light.x,centre.z-light.z)<.27 && centre.y>light.y-.32)) labels[i]=casing;
      }
      if(!labels.includes(casing)) return;
      g.setAttribute('shape',new (instances?InstancedBufferAttribute:BufferAttribute)(labels,1));
    } else return;
    painters.add(node.material);
  });
  world.scene.traverse(node=>{
    if(!(node instanceof Mesh) || !painters.has(node.material) || node.geometry.hasAttribute('shape')) return;
    const g=node.geometry;
    g.setAttribute('shape',node instanceof InstancedMesh ? new InstancedBufferAttribute(new Uint8Array(node.count),1) :
      new BufferAttribute(new Uint8Array(g.getAttribute('position').count),1));
  });
  for(const material of painters) label(material);
  for(const fixture of lamps) {
    label(fixture.emitters![0]!.material,true);
    layer.add(lamp(fixture));
  }
  for(const mesh of layer.children) mesh.frustumCulled=false;
  drawings.set(world.scene,layer);
}

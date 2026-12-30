import { BufferAttribute, InstancedBufferAttribute, InstancedMesh, Mesh, ShaderMaterial } from 'three';
import type { createPondWorld } from '../../../packages/plugin-pixel-world/example/pond';
import { splice } from '../eleventh/study';
import { lampGuides } from './guides';
import { constants, drawings } from './regions';

type Pond=ReturnType<typeof createPondWorld>;
const vertex=/* glsl */ `
in vec4 drawing;
uniform float density;
flat out vec4 plan;
`;
const project=/* glsl */ `
  plan=drawing;
  if(drawing.zw!=vec2(0.)) {
    vec3 radius=vec3(drawing.z,0.,drawing.w);
    vec3 tangent=normalize(vec3(-radius.z,0.,radius.x));
    vec2 along=(viewMatrix*vec4(radius,0.)).xy;
    vec2 across=(viewMatrix*vec4(tangent,0.)).xy;
    // Normal separation of adjacent strokes, including foreshortening.
    plan.z=density*length(along);
    plan.w=density*abs(along.x*across.y-along.y*across.x)/length(along);
  }
`;
const marks=/* glsl */ `
  int area=int(plan.x);
  if(area!=0 && brushMask>=S_regions) {
    if((brushMask&(S_regions|S_edges|S_paths))!=0) pieceInfo.r+=float(area*16)/255.;
    if((brushMask&(S_edges|S_paths))!=0) pieceInfo.b=plan.y/255.;
    if((brushMask&S_detail)!=0) {
      // Short quarters disappear first. Half-hours need less space. The
      // original bed is revealed by the same depth test as the rest of the set.
      if(area==S_minor && (plan.z<5.5 || plan.w*.052<2.65)) discard;
      if(area==S_half && (plan.z<3.6 || plan.w*.052<1.45)) discard;
      if(area==S_flute && density*.09*abs(viewMatrix[1].z)<2.7) discard;
    }
  }
`;
const panels=/* glsl */ `
  if(area!=0 && (brushMask&S_regions)!=0) {
    // Preserve the artist's per-flag swatch. Sides and bevels are separate
    // faces, never averaged into a single mean across a thin tread.
    if(area<=S_top) {
      float gain=area==S_side ? .72 : area==S_bevel ? .86 : 1.06;
      c=mix(surfaceColor,vec3(pow(panel.z/255.,2.)),area==S_top?.21:.08)*gain;
    } else if(area==S_post) c=surfaceColor*(.86+.24*step(.3,n.x-n.z));
    else if(area==S_roof || area==S_flute) c=surfaceColor*vec3(.80,.90,.98);
    else if(area==S_bed) c=surfaceColor*.82;
    else c=surfaceColor;
  } else if((brushMask & 256)!=0) c=brushwork(c,r,n,restPoint,panelPoint,key);
  if(area!=0 && (brushMask&S_anchor)!=0) {
    // A broad polish between the hour marks. Its break is in dial space,
    // so neither a nearer blade nor the camera can restart it.
    if((area==S_outer || area==S_inner) && n.y>.55) {
      float angle=atan(restPoint.z+.46,restPoint.x-4.14);
      float u=fract(angle*1.90985932);
      float gleam=step(.16,u)*step(u,.70);
      if(area==S_inner && (brushMask&S_detail)!=0 && density*abs(viewMatrix[1].z)<46.) gleam=0.;
      c=surfaceColor*mix(.88,1.12,gleam)+vec3(.065,.04,.012)*gleam;
    } else if(area==S_trim) {
      float side=step(.24,n.z-.48*n.x);
      c=surfaceColor*(.88+.24*side);
    }
  }
`;

function paint(material:ShaderMaterial,world:Pond['world']) {
  material.uniforms.density={get value(){return world.view.pixelsPerMetre;}};
  material.vertexShader=vertex+splice(material.vertexShader,'panelPoint=position;',`panelPoint=position;${project}`);
  let shader=`${constants}\nuniform float density;\nflat in vec4 plan;\n`+material.fragmentShader;
  shader=splice(shader,'float key=fract(panel.y*.61803399);',marks+'\n  float key=fract(panel.y*.61803399);');
  shader=splice(shader,'if((brushMask & 256)!=0) c=brushwork(c,r,n,restPoint,panelPoint,key);',panels);
  if(material.uniforms.pondMap) {
    const line='vec3 shine=glaze*(.56+.2*puddle+.21*glint);';
    shader=splice(shader,line,`if(plan.x>0. && (brushMask&S_regions)!=0) {
      // Keep the live reflected lamp and the large wet patch. Suppress tiny
      // islands of reflected sky on bevels, where the cut plane is the accent.
      float face=step(.94,surfaceNormal.y);
      puddle=face*.72*step(.55,film);
      glint*=face*step(.62,film);
      gleam*=.56+.44*face;
    }
    if(plan.x>0. && (brushMask&S_detail)!=0 && density*abs(viewMatrix[1].z)<42.) glint=0.;
    ${line}`);
  }
  material.fragmentShader=shader;
}

export function prepareStructure({world,grove}:Pond) {
  const plan=drawings.get(world.scene)!;
  world.scene.updateMatrixWorld();
  const painters=new Set<ShaderMaterial>();
  world.scene.traverse(node=>{
    if(!(node instanceof Mesh) || !(node.material instanceof ShaderMaterial)) return;
    if(node instanceof InstancedMesh) lampGuides(node,grove.fixtures,plan);
    if(node.geometry.hasAttribute('drawing')) painters.add(node.material);
  });
  // WebGL's constant vertex attributes are shared across VAOs. A missing
  // guide on the arch must never replace the white vertex colour of a
  // different draw at the same attribute location.
  world.scene.traverse(node=>{
    if(!(node instanceof InstancedMesh) || !painters.has(node.material)) return;
    const g=node.geometry;
    if(!g.hasAttribute('drawing')) g.setAttribute('drawing',new InstancedBufferAttribute(new Uint8Array(node.count*4),4));
    if(node.material.vertexColors && !g.hasAttribute('color')) {
      g.setAttribute('color',new BufferAttribute(new Uint8Array(g.getAttribute('position').count*3).fill(1),3));
    }
  });
  for(const material of painters) paint(material,world);
}

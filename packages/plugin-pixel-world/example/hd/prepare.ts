import { Mesh, ShaderMaterial } from 'three';
import { woodlandTag } from '@game-kit/plugin-pixel-world';
import type { PondSurfaceScene } from '../pond';
import { roles, role } from '../../src/brush/roles';
import { prepareCanopy } from './canopy';
import { panelWater } from './water';
import { labelPieces } from './pieces';
import { materials } from './materials';

const attributes=/* glsl */ `
#ifdef BRUSH_PARTS
  in vec3 brushPart;
#endif
flat out vec3 panel;
out vec3 panelPoint;
`;
const surface=/* glsl */ `
${roles}
flat in vec3 panel;
in vec3 panelPoint;
uniform int brushMask;
uniform float fixtureNumber;
float category;
layout(location=2) out vec4 pieceInfo;
${materials}
`;

// Use one value across a bough or a flag, keeping the bevel a separate plane.
// Adjacent pieces retain their authored hue and have independent paint steps.
const groupPaint=/* glsl */ `
  float key=fract(panel.y*.61803399);
  if((brushMask & 64)!=0) {
    float mean=panel.z/255.;
    if(mean>0. && (r==P_stone || r==P_leaves || r==P_bark || r==P_grass)) {
      float own=max(.008,dot(surfaceColor,vec3(.25,.64,.11)));
      float tier=r==P_leaves ? (n.y>.45 ? 1.22 : .84) : (n.y>.91 ? 1.14 : .91);
      vec3 paint=surfaceColor*(mean*mean/own)*tier;
      c=mix(c,paint,r==P_stone ? .72 : .88);
    } else if(r==P_ground || r==P_grass || r==P_post || r==P_shade || r==P_metal || r==P_stone) {
      c=mix(c,surfaceColor,.86);
    }
  }
  if((brushMask & 256)!=0) c=brushwork(c,r,n,restPoint,panelPoint,key);
`;

// Shader edits target one stage only. Fail if the underlying paint has changed.
function splice(source:string, anchor:string, replacement:string) {
  const start=source.indexOf(anchor);
  if(start<0 || start!==source.lastIndexOf(anchor)) throw new Error(`Expected a unique shader stage at ${anchor}`);
  return source.slice(0,start)+replacement+source.slice(start+anchor.length);
}

function bind(material:ShaderMaterial,fixture:number,fallback:number,brush:{value:number}) {
  const output='layout(location=2) out float category;';
  if(material.uniforms.rainRange) {
    const shader=splice(material.fragmentShader,output,'layout(location=2) out vec4 pieceInfo;');
    material.fragmentShader=splice(shader,'category=0.;',`pieceInfo=vec4(0.,${role.rain}./255.,0.,0.);`);
    return;
  }
  material.uniforms.brushMask=brush;
  material.uniforms.fixtureNumber={value:fixture};
  material.vertexShader=attributes+splice(material.vertexShader,'texCoord = uv;',`
    texCoord = uv;
    panelPoint=position;
    #ifdef BRUSH_PARTS
      panel=brushPart;
    #else
      panel=vec3(${fallback}.,0.,0.);
    #endif`);
  let shader=splice(material.fragmentShader,output,surface);
  if(material.defines.WATER) {
    material.defines.SURFACE_TAG=woodlandTag.water;
    // The editor swaps back to plain water when the pond is disabled. Both
    // paints write pieceInfo, but only the pond has reflections and contacts.
    if(material.uniforms.pondEnabled) {
      const start='vec3 pondWater(vec3 p,vec2 axis,float slope) {';
      const panel=panelWater(!!material.uniforms.pondContacts);
      shader=splice(shader,start,panel+'\n'+start+'\n  if((brushMask & 2)!=0) return panelWater(p,axis,slope);');
    }
  }
  if(material.defines.CROWN_FOCUS_LIMIT) {
    const vertex='surfaceNormal = normalize(transformedNormal * mat3(viewMatrix));';
    material.vertexShader='in vec3 bough;\nuniform int brushMask;\n'+splice(material.vertexShader,vertex,vertex+`
      if ((brushMask & 8)!=0 && dot(bough,bough)>.1) surfaceNormal=bough;`);
    // The back of a thin spray has the same inherited lighting direction.
    shader=splice(shader,'if (!gl_FrontFacing) n = -n;',`
      if (!gl_FrontFacing && ((brushMask & 8)==0 || crown<.5 || tag<2.5)) n=-n;
      if ((brushMask & 8)!=0 && crown>.5 && tag>=2.5) {
        n.y=floor(n.y*3.+.5)/3.;
        n=normalize(n);
      }`);
  }
  shader=splice(shader,'if (solarPass) {',`
    int r=fixtureNumber>0. ? P_glass : int(panel.x+.5);
    pieceInfo=vec4(category,vec3(float(r),panel.y,fixtureNumber)/255.);
    if (solarPass) {`);
  const pigment='base = vec4(sRGBTransferOETF(vec4(c,1.)).rgb,ink);';
  material.fragmentShader=splice(shader,pigment,groupPaint+pigment);
}

/** Call once with the pond enabled, before drawing. Keep the world's live brush uniform. */
export function preparePond({world,grove}:PondSurfaceScene, brush:{value:number}):void {
  if(grove.water.material===grove.plainWater) throw new Error('Enable the pond before preparing HD surfaces');
  grove.ranger.root.traverse(node=>{
    if(node instanceof Mesh && node.material instanceof ShaderMaterial && node.material.uniforms.grain)
      node.material.defines.SURFACE_TAG=woodlandTag.actor;
  });
  const lamps=world.lighting.localLights?.emitters;
  const ids=Array.from(new Set(lamps?.values()));
  const painters=new Map<ShaderMaterial,number>();
  painters.set(grove.plainWater,role.water);
  world.scene.traverse(node=>{
    if(!(node instanceof Mesh) || !(node.material instanceof ShaderMaterial)) return;
    const mat=node.material;
    const fixture=lamps?.get(mat);
    if(!fixture && !mat.uniforms.rainRange) {
      if(node.geometry.hasAttribute('crownMask')) prepareCanopy(node.geometry);
      labelPieces(node,mat);
      if(node.geometry.hasAttribute('brushPart') && !mat.defines.BRUSH_PARTS) mat.defines={...mat.defines,BRUSH_PARTS:1};
    }
    const fallback=mat.defines.WATER ? role.water : mat.defines.ROOTED_GRASS ? role.grass
      : mat.defines.SURFACE_TAG===woodlandTag.brassRing ? role.metal : node===grove.terrain.mesh ? role.ground : role.plain;
    painters.set(mat,fallback);
  });
  for(const [mat,fallback] of painters) {
    const fixture=lamps?.get(mat);
    bind(mat,fixture ? ids.indexOf(fixture)+1 : 0,fallback,brush);
  }
}

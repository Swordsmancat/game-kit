import { Rng } from '@game-kit/core';
import { leafFocusFragment } from '../focus';
import { samplePixelGrass, type PixelGroveOptions } from '../vegetationSeed';
import type { PixelWorld } from '../world';
import { DataTexture, FloatType, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, RGBAFormat } from 'three';

// Pixel World's G-buffer is also read from the sun. Face the current pass so
// orbiting the viewer can never rotate the shadow underneath the tree.
const vertex = /* glsl */ `
  in vec4 anchor, sprig;
  #ifdef AUTUMN
    in float pigment;
    flat out float palette;
  #endif
  uniform float phase, amplitude;
  #ifdef CROWN_FOCUS_LIMIT
    out vec3 movingPoint, restPoint;
  #endif
  out vec2 st;
  flat out vec4 leaf;
  flat out int id;
  void main() {
    id = gl_InstanceID;
    #ifdef AUTUMN
      palette = pigment;
    #endif
    leaf = sprig;
    st = vec2(sprig.w < 0. ? 1.-uv.x : uv.x, uv.y);
    vec3 p = (modelMatrix*vec4(anchor.xyz,1.)).xyz;
    float gust = dot(p.xz,vec2(.86,.63)) - 2.3*phase;
    float flex = .62*sin(gust)+.24*sin(1.9*gust+p.y+phase);
    vec2 corner = position.xy;
    #ifdef CANOPY
      float bend = amplitude * flex * (.45 + .55*uv.y);
    #else
      corner.y = uv.y-.065;
      corner.x *= 1.18;
      float bend = amplitude*flex*uv.y*uv.y;
    #endif
    #ifdef CROWN_FOCUS_LIMIT
      // Keep the stipple attached to the unbent stamp as the camera turns.
      restPoint = p + vec3(corner*anchor.w,0.);
    #endif
    p.xz += vec2(bend, bend*.38);
    #ifdef CROWN_FOCUS_LIMIT
      // Project the bent pixel, including its billboard offset from the anchor.
      movingPoint = p + vec3(corner*anchor.w,0.) * mat3(viewMatrix);
    #endif
    vec4 centre = viewMatrix * vec4(p,1.);
    centre.xy += corner*anchor.w;
    gl_Position = projectionMatrix*centre;
  }`;

const fragment = /* glsl */ `
  uniform sampler2D atlas;
  #ifdef CROWN_FOCUS_LIMIT
    ${leafFocusFragment}
    in vec3 movingPoint, restPoint;
  #endif
  in vec2 st;
  flat in vec4 leaf;
  flat in int id;
  #ifdef AUTUMN
    flat in float palette;
  #endif
  layout(location=0) out vec4 base;
  layout(location=1) out vec4 directions;
  layout(location=2) out float category;
  void main() {
    int stamp = int(abs(leaf.w))-1;
    ivec2 cell = min(ivec2(st*16.),ivec2(15));
    float mark = texelFetch(atlas,cell+ivec2(stamp*16,0),0).r;
    if(mark < .25) discard;
    #ifdef CROWN_FOCUS_LIMIT
      revealActors(movingPoint, restPoint);
    #endif
    // RG points at the unbent anchor of the entire spray in both passes.
    base = vec4(float(id & 255)/255.,float(id >> 8)/255.,mark,0.);
    #ifdef CANOPY
      directions = vec4(leaf.xyz*.5+.5,0.);
      #ifdef AUTUMN
        category = palette/255.;
      #else
        category = 2./255.;
      #endif
    #else
      directions = vec4(.5,1.,.5,0.);
      base.b = leaf.x;
      category = (float(GRASS_OFFSET)+(mark > .75 ? leaf.y : 4.))/255.;
    #endif
  }`;

export class Sprays {
  private readonly anchors: number[] = [];
  private readonly sprigs: number[] = [];

  add(x: number, y: number, z: number, size: number, nx: number, ny: number, nz: number, stamp: number) {
    this.anchors.push(x,y,z,size);
    this.sprigs.push(nx,ny,nz,stamp);
  }

  mesh(world: PixelWorld, atlas: DataTexture, canopy: boolean, grassOffset = 0) {
    const quad = new PlaneGeometry(1,1);
    const geometry = new InstancedBufferGeometry();
    geometry.setIndex(quad.index);
    geometry.setAttribute('position',quad.attributes.position!);
    geometry.setAttribute('uv',quad.attributes.uv!);
    const count = this.anchors.length/4;
    if (count > 65536) throw new RangeError('Meadow anchor table exceeds two channels');
    const rows = Math.max(1,Math.ceil(count/256));
    const anchors = new Float32Array(256*rows*4);
    anchors.set(this.anchors);
    const table = new DataTexture(anchors,256,rows,RGBAFormat,FloatType);
    table.needsUpdate = true;
    geometry.setAttribute('anchor',new InstancedBufferAttribute(anchors,4));
    geometry.setAttribute('sprig',new InstancedBufferAttribute(new Float32Array(this.sprigs),4));
    geometry.instanceCount = count;
    const material = world.paint({wind:canopy ? .065 : .052});
    material.uniforms.atlas = {value:atlas};
    material.vertexShader = vertex;
    material.fragmentShader = fragment;
    if (canopy) material.defines.CANOPY = 1;
    else material.defines.GRASS_OFFSET = grassOffset;
    const mesh = new Mesh(geometry,material);
    // One batch spans the whole clearing; the unit quad has no useful bounds.
    mesh.frustumCulled = false;
    if (!canopy) {
      // Ground cover receives shadow but must not shade its own roots.
      mesh.onBeforeRender = () => {
        geometry.instanceCount = material.uniforms.solarPass!.value ? 0 : count;
      };
    }
    material.addEventListener('dispose', () => table.dispose());
    return {mesh,table};
  }
}

export function grassCover(world: PixelWorld, atlas: DataTexture, options: PixelGroveOptions, tagOffset = 0, flowers = true) {
  const tufts = samplePixelGrass(options);
  const grass = new Sprays();
  for (const {x,y,z,seed} of tufts) {
    const rng = new Rng(seed);
    const size = .24 + .16*rng.nextU32()/0x100000000;
    const flower = rng.chance(3) && flowers && Math.sin(x*2.6-z)*Math.cos(z*3+x*.4) > .08;
    // Keep the root, colour and stroke streams intact when adding new poses.
    const original = flower ? 7+rng.int(2) : 4+rng.int(3);
    const flip = rng.chance(50);
    const stroke = flower ? 1 : rng.nextU32()/0x100000000;
    const variant = rng.int(flower ? 5 : 6);
    const stamp = flower ? (variant<2 ? original : 10+variant) : (variant<3 ? original : 6+variant);
    const height = flower ? (stamp===13 ? .52 : stamp===12 ? .46 : .42) : size;
    grass.add(x,y,z,height,stroke,original,0,flip ? stamp : -stamp);
  }
  return grass.mesh(world,atlas,false,tagOffset);
}

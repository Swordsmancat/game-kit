import { createPixelGrove, createPixelWorld, type PixelGroveTree, type PixelTerrain, type PixelWorld } from '@game-kit/plugin-pixel-world';
import { BufferAttribute, Mesh, ShaderMaterial, SkinnedMesh, Vector3 } from 'three';
import { createGrove } from '../../../../packages/plugin-pixel-world/example/grove';
import { waystones } from './stones';

const youngWood: PixelGroveTree[] = [
  {x:3.72,z:5.46,scale:1.2}, {x:5.96,z:6.93,scale:.86}, {x:7.91,z:7.35,scale:1.32},
  {x:1.72,z:7.92,scale:.83}, {x:2.84,z:9.63,scale:1.22},
  {x:-3.33,z:.39,scale:1.19}, {x:-4.74,z:5.1,scale:.78}, {x:-6.27,z:4.42,scale:1.31},
  {x:-6.58,z:6.23,scale:.72,color:0xcd5b35}, {x:-3.43,z:9.18,scale:.71},
  {x:-8.2,z:-1.62,scale:.9}, {x:-5.96,z:-5.71,scale:.8}, {x:4.2,z:-6.38,scale:1.46,color:0xde7739},
  {x:8.72,z:-4.47,scale:1.59}, {x:10.27,z:-.63,scale:.71}, {x:-3.32,z:-8.16,scale:.7},
];

// Wrap only this glade's tree material, never Three's shader chunks. The same
// paint uniforms (not copies of their current values) drive wind and both passes.
function sightMaterial(original: ShaderMaterial, foot: Vector3, reach: Vector3) {
  const local = original.clone();
  local.uniforms = { ...original.uniforms, foot: {value: foot}, reach: {value: reach} };
  local.vertexShader = /* glsl */ `
#define main drawBough
${original.vertexShader}
#undef main
in float bough;
flat out float eligible;
out vec3 offset;
flat out vec3 sword;
uniform vec3 foot, reach;
void main() {
  drawBough();
  eligible = bough;
  // Orthographic view: the length of every cross section is in metres.
  vec4 base = projectionMatrix * viewMatrix * vec4(foot, 1.);
  offset = (gl_Position.xyz - base.xyz) / vec3(projectionMatrix[0][0], projectionMatrix[1][1], projectionMatrix[2][2]);
  sword = mat3(viewMatrix) * reach;
}`;
  local.fragmentShader = /* glsl */ `
#define main paintBough
${original.fragmentShader}
#undef main
flat in float eligible;
in vec3 offset;
flat in vec3 sword;
float capsule(vec3 a, vec3 b) {
  vec3 line = b-a;
  vec3 d = offset-a;
  vec3 q = d-line*clamp(dot(d.xy,line.xy)/max(.0001,dot(line.xy,line.xy)),0.,1.);
  return q.z > .14 ? length(q.xy) : 100.;
}
void main() {
  if (!solarPass && eligible > .5) {
    vec3 up = viewMatrix[1].xyz;
    float body = capsule(.12*up, 1.53*up) - .72;
    float blade = capsule(.79*up, sword) - .37;
    // Broken, leaf-sized bites instead of a perfectly round peephole or a
    // screen-space dither. The spears at the edge stay with the moving tree.
    float d = min(body, blade);
    if (d < .38 && d < .11 + .27*hash(floor(restPoint*vec3(4.,6.,4.)))) discard;
  }
  paintBough();
}`;
  return local;
}

function plant(world: PixelWorld) {
  const trunks: PixelGroveTree[] = [];
  const ranges: number[] = [];
  // The W3 crown callback starts *above* the fork. Trunks, flowers, the entire
  // grass batch and every piece of masonry stay outside the eligibility mask.
  function canopy(terrain: PixelTerrain) {
    const planting = world.woodland!.planting(terrain);
    return {
      ...planting,
      crown: ((batch, rng, site, palette, x, y, z) => {
        trunks.push(site);
        const first = batch.vertexCount;
        planting.crown!(batch, rng, site, palette, x, y, z);
        ranges.push(first, batch.vertexCount);
      }) satisfies NonNullable<typeof planting.crown>,
    };
  }
  const trees: Mesh[] = [];
  function mark(object: unknown) {
    if (!(object instanceof Mesh) || !object.geometry.hasAttribute('sway') || !object.geometry.hasAttribute('surfaceTag')) return;
    const mask = new Uint8Array(object.geometry.getAttribute('position').count);
    for (let i=0; i<ranges.length; i+=2) mask.fill(1, ranges[i]!, ranges[i+1]!);
    object.geometry.setAttribute('bough', new BufferAttribute(mask, 1));
    trees.push(object);
    ranges.length = 0;
  }
  const grove = createGrove(world, canopy);
  world.scene.traverse(mark);
  const {terrain, ranger} = grove;
  const extra = createPixelGrove({
    seed: 916, trees: youngWood, heightAt: terrain.heightAt, density: 9,
    bounds: {minX:-9,maxX:10,minZ:-6,maxZ:10},
    mask(x,z) {
      const shoulder = Math.abs(x + 1.3 - 1.85*Math.sin((z+2)*.39));
      const pool = Math.hypot((x-7.5)/5.5,(z-2.8)/3.8);
      if (shoulder < 1.26 || pool < 1.08) return 0;
      return Math.max(0, .31 + .29*Math.sin(x*2+z)*Math.sin(3*z) + .24*Math.cos(x-2*z));
    },
  }, world.paint, canopy(terrain));
  extra.traverse(mark);
  world.scene.add(extra);
  if (trees.length !== 2 || trees[0]!.material !== trees[1]!.material) throw new Error('Expected two W3 tree batches');
  const original = trees[0]!.material as ShaderMaterial;
  const reach = new Vector3();
  const local = sightMaterial(original, ranger.root.position, reach);
  const stones = waystones(world, terrain);
  // The longest local-space part of this rigid-skinned outfit is the blade.
  // Follow its actual tip (including the wrist and lunge), never a second pose track.
  let blade: SkinnedMesh | undefined, tip = 0, length = 0;
  for (const mesh of ranger.root.children) {
    if (!(mesh instanceof SkinnedMesh)) continue;
    const vertices = mesh.geometry.getAttribute('position');
    for (let i=0; i<vertices.count; i++) {
      if (vertices.getY(i) <= length) continue;
      length = vertices.getY(i);
      blade = mesh;
      tip = i;
    }
  }
  if (!blade) throw new Error('Missing ranger blade');
  const weapon = blade;
  function pass(clear: boolean) {
    for (const mesh of trees) mesh.material = clear ? local : original;
    if (clear) weapon.getVertexPosition(tip, reach).applyQuaternion(ranger.root.quaternion);
  }
  function walkable(x: number, z: number, from: number) {
    if (x < -6.1 || x > 7 || z < -6.7 || z > 8.6 || Math.abs(terrain.heightAt(x,z)!-from) > .33) return false;
    if (Math.abs(z+3.29) < .86 && Math.abs(x+1.26) > 1.15) return false;
    if (Math.abs(z-.54) < .47 && Math.abs(Math.abs(x+1.26)-1.66) < .47) return false;
    for (const tree of trunks) if ((x-tree.x)**2 + (z-tree.z)**2 < (.29+.28*(tree.scale ?? 1))**2) return false;
    for (const stone of stones) if ((x-stone.x)**2 + (z-stone.z)**2 < (.25+.46*stone.size)**2) return false;
    return true;
  }
  return { grove, pass, walkable, local };
}

export function glade(host: HTMLElement) {
  const world = createPixelWorld({host, woodland:{}});
  try {
    const {grove, pass, walkable, local} = plant(world);
    function dispose() { local.dispose(); world.dispose(); }
    return {world, grove, pass, walkable, dispose};
  } catch (error) {
    world.dispose();
    throw error;
  }
}

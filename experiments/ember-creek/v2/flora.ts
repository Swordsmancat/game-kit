import { BufferGeometry, Float32BufferAttribute, Mesh, Uint8BufferAttribute, type Vector3 } from 'three';
import { random, stream, width, type Site } from '../scene';
import { herbarium, type Herb } from './herbs';

const tau = Math.PI * 2;

// Distance outside the walking clearances. A narrower worn tread runs through
// them, leaving room for ankle-high plants between successive bends.
function clearance(x: number, z: number) {
  return Math.min(
    Math.max(.9 - x, x - 4, 1 - z, z - 2.5),
    Math.max(.2 - x, x - 2.35, -3.75 - z, z - 2),
    Math.max(1.78 - x, x - 4.7, -5.98 - z, z + 3.3),
    Math.max(2.4 - x, x - 6.78, -5.2 - z, z + .31),
  );
}

export function flora(site: Site, hero: Vector3): void {
  const herbs = herbarium(site), rand = random(451946);
  const pick = (items: Herb[]) => items[Math.floor(rand() * items.length)]!;
  const position: number[] = [], normal: number[] = [], color: number[] = [], uv: number[] = [];
  const root: number[] = [], sway: number[] = [], tag: number[] = [], index: number[] = [];

  function vertex(herb: Herb, x: number, y: number, z: number, nx: number, ny: number, nz: number,
    u: number, v: number, light: number, weight: number, rx: number, rz: number) {
    position.push(x, y, z);
    normal.push(nx, ny, nz);
    color.push(light * (.81 + .22 * v), light, light * (1.12 - .16 * v));
    uv.push(herb.u + u * herb.du, herb.v + v * herb.dv);
    root.push(rx, rz); sway.push(weight); tag.push(herb.tag);
  }

  // A bowed fan with a grounded lower edge. The centre of the fan protrudes
  // between the two wings even when the viewer looks along the planting line.
  function spray(herb: Herb, x: number, z: number, span: number, h: number,
    angle: number, lean: number, light: number, flex = 1) {
    const b = sway.length, dx = Math.cos(angle), dz = Math.sin(angle);
    const across = span * .5, depth = Math.min(span * .24, h * .57);
    const low = site.height(x - dx * across, z - dz * across);
    const high = site.height(x + dx * across, z + dz * across);
    const y = Math.min(site.height(x, z), (low + high) * .5) - Math.min(.048, h * .14);
    const tilt = Math.max(-h * .24, Math.min(h * .24, (high - low) * .5));
    for (let j = 0; j < 5; j++) {
      const mid = j === 4, u = mid ? .5 : j & 1, v = mid ? .48 : j < 2 ? 0 : 1;
      const side = u * 2 - 1, reach = v * lean + (mid ? depth : 0);
      const d = side * across;
      vertex(herb, x + dx * d - dz * reach, y + tilt * side + h * v, z + dz * d + dx * reach,
        dx * side * .4 - dz * .56, .69 + v * .26, dz * side * .4 + dx * .56,
        u, v, light * (.39 + .68 * v), h * flex * v * (.58 + .42 * v), x, z);
    }
    index.push(b, b + 1, b + 4, b + 1, b + 3, b + 4, b + 3, b + 2, b + 4, b + 2, b, b + 4);
  }

  // Carry a strip from a vertical heel, through an arch, to a drooping tip.
  // Roll the vane around its tangent to show the serrations from above and
  // across the water. The same curve carries both faces of each seed head.
  function frond(herb: Herb, x: number, z: number, angle: number, run: number, rise: number,
    drop: number, span: number, roll: number, light: number) {
    const y = site.height(x, z) - .036, dx = Math.cos(angle), dz = Math.sin(angle);
    const c = Math.cos(roll), s = Math.sin(roll), stalk = herb === herbs.cattail;
    const rows = stalk ? 3 : 6;
    for (let j = 0; j <= rows; j++) {
      const v = j / rows, ahead = run * v * (.25 + .75 * v), up = v * (rise - drop * v * v);
      const a = run * (.25 + 1.5 * v), b = rise - 3 * drop * v * v, length = Math.sqrt(a * a + b * b);
      const dr = a / length, dy = b / length;
      const sx = dz * c - dx * dy * s, sz = -dx * c - dz * dy * s;
      const weight = v * (.4 + .6 * v) * (stalk ? rise * .54 : run * .41 + rise * .39);
      const base = sway.length;
      for (let u = 0; u < 2; u++) {
        const d = (u - .5) * span;
        vertex(herb, x + ahead * dx + d * sx, y + up + d * dr * s, z + ahead * dz + d * sz,
          -dx * dy * c - dz * s, .32 + dr * c, -dz * dy * c + dx * s,
          u, v, light * (.45 + .63 * v), weight, x, z);
      }
      if (j) index.push(base - 2, base, base - 1, base, base + 1, base - 1);
    }
  }

  function open(x: number, z: number, margin: number) {
    for (const o of site.obstacles) {
      if ((x - o.x) ** 2 + (z - o.z) ** 2 < (o.r + margin) ** 2) return false;
    }
    return true;
  }

  // Wet margins and hollows carry longer, cooler grass. On the convex parts
  // of the slope the turf thins into dry combs, with pockets of exposed soil.
  for (let layer = 0; layer < 2; layer++) {
    const distant = layer === 1, step = distant ? .46 : .234;
    for (let row = distant ? 12 : 9; row > (distant ? -21 : -11); row -= step) {
      const extent = distant ? 16 : 11;
      for (let col = -extent; col < extent; col += step) {
        if (distant && Math.abs(col) < 11 && row <= 9 && row > -11) continue;
        const x = col + rand() * step, z = row - rand() * step;
        const bank = site.shore(x, z);
        if (bank < -.06) continue;
        const room = clearance(x, z);
        if (x > 2.37 && x < 6.84 && z < -.24 && z > -5.19) continue;
        const wave = Math.sin(1.54 * x - .83 * z + Math.sin(z * 2.1));
        const patch = wave * Math.cos(2.1 * z + x) + .37 * Math.sin(x * 3.72 + z * 2.37);
        const wet = bank < .35 + .21 * wave;
        const tread = Math.min(Math.abs(x - 2.07 - .24 * Math.cos(1.33 * z)), Math.abs(z - .79 - .375 * x));
        if (room < .07 && rand() < (tread < .26 || z < -3.22 ? .93 : .49)) continue;
        if (rand() > .83 + .38 * patch + (wet ? .14 : 0) || !open(x, z, -.05)) continue;
        const shade = .76 + rand() * .31 + wave * .09;
        const dry = !wet && wave > .44 && patch > .2;
        const tuft = pick(dry ? herbs.dry : wet ? herbs.sedges : herbs.grass);
        const growth = Math.max(0, Math.min(1, (room + .04 + rand() * .08) * 1.5));
        const h = .12 + growth * (.19 + rand() * .2 + patch * .105 + (wet ? .086 : 0)) * (distant ? 1.62 : 1);
        const w = Math.max(h * (wet ? 1.05 : 1.52), step * 1.24);
        const angle = rand() * Math.PI, lean = (.21 + .24 * rand()) * h;
        spray(tuft, x, z, w, h, angle, lean, shade);
        if (growth > .36 && patch + rand() > .52) {
          spray(pick(wet ? herbs.sedges : herbs.grass), x, z, w * .91, h * .84,
            angle + 1.15 + rand() * .72, -lean, shade * .79);
        }
      }
    }
  }

  function fern(x: number, z: number, size: number) {
    const start = rand() * tau;
    for (let i = 0; i < 8; i++) {
      const a = start + i * 2.4, s = size * (.82 + .34 * rand());
      const low = i < 5;
      frond(pick(herbs.fern), x, z, a, s * (low ? .84 : .49), s * (low ? 1.12 : 1.45),
        s * (low ? .87 : .65), s * .46, (rand() - .5) * 1.94, .77 + rand() * .32);
    }
    spray(herbs.crozier, x, z, size * .56, size * 1.08, rand() - .5, .12 * size, 1.1, .58);
  }

  function shrub(x: number, z: number, size: number, young: boolean) {
    const start = rand() * tau;
    for (let j = 0; j < (young ? 5 : 9); j++) {
      const a = start + j * 2.4, s = size * (.76 + rand() * .32);
      const inner = j < 3, h = s * (inner ? 1 : .67);
      const herb = young ? herbs.sapling : j === 2 || j === 5 ? herbs.berries : herbs.bramble;
      const d = inner ? 0 : s * .19, lean = inner ? .14 : young ? .26 : .51;
      spray(pick(herb), x - Math.sin(a) * d, z + Math.cos(a) * d, h * (young ? .72 : 1.29),
        h, a, s * lean, .74 + rand() * .26 + (inner ? .09 : 0), young ? .27 : .49);
    }
  }

  // Keep the seated figure clear against low grass and leave the upstream
  // notch open. Taller brambles and whippy seedlings collect in the woods.
  for (let i = 0; i < 360; i++) {
    const x = rand() * 29 - 14, z = rand() * 28 - 18;
    if (clearance(x, z) < .88 || site.shore(x, z) < .81 || !open(x, z, .26)) continue;
    if ((z > -11 && Math.abs(x) < 4.7) || (z < -7 && Math.abs(x + 1) < 2.65)) continue;
    const forest = x < -5.6 || x > 8.3 || z < -8.7;
    const young = forest && rand() < .39;
    shrub(x, z, young ? 1.25 + rand() * 1.26 : .67 + rand() * .62, young);
  }
  for (const [x, z, size] of [[-4.46, 1.25, .92], [-3.14, 3.87, .79], [-3.83, -3.77, .78],
    [-5.66, -1.27, 1.18], [4.66, 3.76, .93], [7.46, -.09, .75], [-4.61, -7.4, .95]] as const) {
    if (site.shore(x, z) > .27 && open(x, z, .05)) shrub(x, z, size, false);
  }

  // Follow the buttresses and stone skirts with wood sorrel and ferns. Leave
  // one sector bare so that the roots still read through the understorey.
  for (const o of site.obstacles) {
    if (o.r < .21 || Math.abs(o.x) > 11 || Math.abs(o.z) > 12) continue;
    const start = rand() * tau;
    for (let i = 0; i < 10; i++) {
      const a = start + i * .41 + rand() * .32, d = o.r + .08 + rand() * .37;
      const x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d;
      if (site.shore(x, z) < .09 || clearance(x, z) < .3 || !open(x, z, 0)) continue;
      if (i % 5 === 0 && clearance(x, z) > .68 && (x < -1.8 || x > 3.6 || z < -6)) fern(x, z, .42 + rand() * .38);
      else spray(pick(herbs.clover), x, z, .49, .24, a, .28, .8 + rand() * .21);
    }
  }
  for (const [x, z, size] of [[-2.45, 3.48, .81], [-3.28, 1.36, .76], [-2.86, -.82, .59],
    [-4.15, 2.04, .93], [-2.03, 5.8, .72], [3.02, 3.31, .63], [4.96, .54, .68], [7.29, -1.8, .57]] as const) {
    if (open(x, z, .04) && site.shore(x, z) > .06) fern(x, z, size);
  }

  // Colonies creep in drifts instead of scattering unrelated flower colours.
  // The dry grass goes to seed in thin ribbons along the sun-facing bank.
  for (let i = 0; i < 226; i++) {
    const cx = rand() * 21 - 10, cz = rand() * 19 - 11;
    const flowers = i < 60, oats = !flowers && i < 118;
    const plant = flowers ? pick(herbs.flowers) : oats ? pick(herbs.ears) : pick(herbs.clover);
    const size = flowers ? .39 + .27 * rand() : oats ? .58 + .33 * rand() : .18 + .16 * rand();
    const angle = rand() * tau, dx = Math.cos(angle), dz = Math.sin(angle);
    for (let j = 0; j < (flowers ? 5 : 10); j++) {
      const run = (rand() - .5) * (flowers ? .86 : 1.74), side = (rand() - .5) * .52;
      const x = cx + dx * run - dz * side, z = cz + dz * run + dx * side;
      if (site.shore(x, z) < (oats ? .04 : .21) || clearance(x, z) < size * .68 || !open(x, z, .04)) continue;
      if (z > 2.5 && x > -.9 && x < 2.36 && size > .4) continue;
      const h = size * (.74 + .33 * rand());
      spray(plant, x, z, h * (flowers ? .87 : oats ? .72 : 1.69), h, angle + rand() * 1.7,
        h * (flowers || oats ? .22 : .96), .83 + rand() * .23);
    }
  }

  // Find the actual scalloped shoreline, including small deviations from the
  // centreline. Stalks root in the shallows, sword leaves rise from the bank.
  function margin(z: number, side: number, inset: number) {
    const x = stream(z) + side * width(z);
    return x + side * (inset - site.shore(x, z));
  }
  // A broken line of oat heads leads the eye upstream from the left boulder.
  // The low white flowers stay on the near side of the plume of seeds.
  for (const [start, depth, length, size, plant] of [[2.97, .38, .86, .51, herbs.flowers[0]!],
    [2.36, .16, 1.28, .82, herbs.ears[0]!], [.63, .23, .78, .68, herbs.ears[1]!],
    [-.44, .57, .97, .62, herbs.flowers[2]!], [-3.1, .24, 1.38, .79, herbs.ears[0]!]] as const) {
    for (let i = 0; i < 8; i++) {
      const t = rand(), z = start - length * t;
      const x = margin(z, -1, depth + rand() * .28 + .19 * Math.sin(t * 4));
      if (!open(x, z, .06)) continue;
      const h = size * (.66 + .27 * Math.sin(t * Math.PI) + rand() * .21);
      spray(plant, x, z, h * .76, h, rand() * 2 - 1, h * .21, .97 + rand() * .14);
    }
  }
  for (const [side, z0, length, height] of [[-1, 5.56, 1.04, 1.22], [-1, 6.84, .59, 1.16],
    [1, 6.82, .91, 1.21], [1, 4.71, .54, .87], [-1, 2.32, .67, .84], [-1, -.84, .68, .72],
    [-1, -5.68, .91, 1.03], [1, -6.47, .68, .72], [-1, -9.1, 1.1, 1.06]] as const) {
    const light = z0 > 4 ? .48 : .82;
    for (let j = 0; j < 5; j++) {
      const z = z0 + length * ((j + rand() * .63) / 5 - .5);
      const x = margin(z, side, rand() * .37 - .24);
      const h = height * (j === 2 ? 1.05 : .63 + rand() * .32);
      const angle = rand() * tau, run = (.06 + rand() * .17) * h;
      for (let i = 0; i < 2; i++) {
        frond(herbs.cattail, x, z, angle, run, h, 0, h * .094, i * Math.PI / 2, light);
      }
      for (let k = 0; k < 8; k++) {
        const a = angle + k * 2.4, s = h * (.63 + rand() * .41), out = rand();
        frond(herbs.blade, x, z, a, s * (.13 + out * .51), s, s * (.04 + .59 * out),
          s * (.042 + rand() * .056), rand() * 2 - 1, light * (.84 + rand() * .31));
      }
    }
    for (let j = 0; j < 12; j++) {
      const z = z0 + length * (rand() - .5) * 1.56, x = margin(z, side, rand() * .33 - .05);
      const h = height * (.34 + .34 * rand());
      spray(pick(herbs.sedges), x, z, h * 1.31, h, rand() * Math.PI, -.32 * h, light);
    }
  }

  // Low patches interrupt the worn tread but leave the ford and seat exposed.
  for (const [start, end, depth] of [[-2.89,-1.64,.29],[-.61,.37,.14],[1.48,2.98,.24]] as const) {
    for (let i=0;i<37;i++) {
      const z=start+rand()*(end-start), x=margin(z,1,rand()*.46+depth);
      if (!open(x,z,0)) continue;
      const h=.124+rand()*.21, angle=rand()*tau;
      spray(pick(i%3 ? herbs.sedges : herbs.clover),x,z,.32+rand()*.2,h,angle,h*.44,1.15);
      if (i%9===0) spray(herbs.flowers[0]!,x,z,.27,h+.105,angle+1,.09,1.09);
    }
  }
  const g = new BufferGeometry();
  for (const [name, data, stride] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2],
    ['color', color, 3], ['sway', sway, 1], ['plantRoot', root, 2]] as const) {
    g.setAttribute(name, new Float32BufferAttribute(data, stride));
  }
  g.setAttribute('surfaceTag', new Uint8BufferAttribute(tag, 1));
  g.setIndex(index);
  const material = site.paint({ surfaceTag: 'attribute', map: herbs.map, wind: .092, doubleSided: true, vertexColors: true });
  // World-space positions are baked into this single mesh. Part from the
  // planted centre, with a smaller contribution from the individual leaf.
  // The painter then applies the same wind in the sun, mirror and main pass.
  material.uniforms.hero = { value: hero };
  material.vertexShader = /* glsl */ `
    uniform vec3 hero;
    in vec2 plantRoot;
  ` + material.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
    #include <begin_vertex>
    vec2 away = mix(plantRoot, transformed.xz, .22) - hero.xz;
    float radius2 = dot(away, away);
    float pressure = 1. - smoothstep(.012, .32, radius2);
    transformed.xz += away * inversesqrt(.012 + radius2) * (.79 * sway * pressure);
    transformed.y -= .53 * sway * pressure * pressure;
  `);
  site.scene.add(new Mesh(g, material));
}

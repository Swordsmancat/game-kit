import { DataTexture, Mesh, NearestFilter, PlaneGeometry, SRGBColorSpace, Vector3 } from 'three';
import { tags, type Site, type Walker } from './scene';
import * as art from './coat';

const width = 48, height = 42, sole = 40, pixel = 1.32 / sole;

// Foot positions are the left edge of each boot and its clearance above the ground.
type Step = [nearX:number, nearLift:number, farX:number, farLift:number, drop:number, swing:number];
const walk: Step[] = [
  [ 4,0, -9,0,  0,-2],
  [ 1,0, -8,2,  1,-1],
  [-3,0, -2,4,  0, 0],
  [-6,0,  3,2, -1, 1],
  [-9,0,  4,0,  0, 2],
  [-8,2,  1,0,  1, 1],
  [-2,4, -3,0,  0, 0],
  [ 3,2, -6,0, -1,-1],
];
const idle: Step = [-6,0, 2,0, 0,0];
const blink = 16, frames = blink + 1;

function makeStrip() {
  const stride = frames * width;
  const pixels = new Uint8Array(stride * height * 4);
  const grips: Vector3[] = [];
  let frame = 0;

  // The drawing uses downward rows from the crown. Texture row zero is at the soles.
  function row(x:number, y:number, keys:string, wave = 0) {
    const start = (sole - 1 - y) * stride + frame * width + width / 2 + x;
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i]!;
      if (key === '.') continue;
      const flutter = wave ? Math.round((17 - i) * .14 * Math.sin(wave + .32 * i)) : 0;
      const at = (start + i - flutter * stride) * 4;
      const rgb = art.palette[key]!;
      pixels[at] = rgb >> 16;
      pixels[at + 1] = rgb >> 8;
      pixels[at + 2] = rgb;
      pixels[at + 3] = 255;
    }
  }
  function stamp(x:number, y:number, rows:string[], wave = 0) {
    for (const keys of rows) row(x, y++, keys, wave);
  }
  function leg(x:number, lift:number, drop:number, far:boolean) {
    const hip = far ? 1 : -5;
    const top = 28 + drop, ankle = 33 - lift;
    const cloth = far ? art.farLeg : art.leg;
    for (let y = top; y < ankle; y++) {
      const t = (y - top + 1) / (ankle - top + 1);
      const knee = lift ? 1 - Math.abs(t - .55) * 2 : 0;
      row(Math.round(hip + (x - hip) * t + knee), y, cloth[y - top]!);
    }
    if (lift && x < 1) stamp(x - 3, ankle, far ? art.farLift : art.lift);
    else stamp(x, ankle, far ? art.farBoot : art.boot);
  }

  for (; frame < frames; frame++) {
    const walking = frame < walk.length;
    const phase = frame === blink ? 7 : frame % 8;
    const [nearX, nearLift, farX, farLift, drop, swing] = walking ? walk[phase]! : idle;
    const lean = walking ? 1 : 0;
    const breath = !walking && phase >= 2 && phase <= 4 ? -1 : 0;
    const shoulder = drop + breath;
    const reach = shoulder - (walking ? Number(swing < 0) : Number(phase === 5 || phase === 6));
    stamp(-6, 27 + drop, art.hip);
    leg(farX, farLift, drop, true);
    leg(nearX, nearLift, drop, false);
    stamp(lean - 13, 16 + shoulder, art.pack);
    const handle = 9 + lean, wick = 1 + reach;
    stamp(handle, wick, art.torch);
    grips.push(new Vector3((handle + 7.5) * pixel, (sole - wick) * pixel, 0));
    stamp(lean + 4, 14 + reach, art.farArm);
    stamp(lean - 7, 16 + shoulder, art.coat);
    if (swing < 0) stamp(lean - 11 + swing, 18 + shoulder, art.armBack);
    else if (swing > 0) stamp(lean - 9 + swing, 18 + shoulder, art.armFront);
    else stamp(lean - 10, 18 + shoulder, art.arm);
    stamp(lean - 9, shoulder, art.head);
    if (frame === blink) stamp(-1, 10 + shoulder, art.blink);
    stamp(lean - 23, 12 + shoulder, art.tail, (phase + 1) * Math.PI / 4);
    stamp(lean - 8, 14 + shoulder, art.wrap);
  }

  const map = new DataTexture(pixels, stride, height);
  map.colorSpace = SRGBColorSpace;
  map.magFilter = map.minFilter = NearestFilter;
  map.generateMipmaps = false;
  map.needsUpdate = true;
  return { map, grips };
}

export function walker(site:Site): Walker {
  const { map, grips } = makeStrip();
  site.textures.add(map);
  const material = site.paint({ map, surfaceTag: tags.person, alphaTest: .5 });
  const geometry = new PlaneGeometry(width * pixel, height * pixel);
  geometry.translate(0, height * pixel / 2, 0);
  const actor = new Mesh(geometry, material);
  site.scene.add(actor);
  const uv = geometry.getAttribute('uv');
  const tip = new Vector3();
  let previous = -1;
  return {
    tip,
    pose(x, y, z, yaw, elevation, side, stride, moving, time) {
      const frame = moving ? (Math.round(stride * 4 / Math.PI) & 7)
        : time % 4 >= 3.88 ? blink : 8 + (Math.floor(time * 4) & 7);
      if (frame !== previous) {
        for (let i = 0; i < 4; i++) uv.setX(i, (frame + (i & 1)) / frames);
        uv.needsUpdate = true;
        previous = frame;
      }
      actor.position.set(x, y, z);
      // Partial pitch keeps the face readable from above without laying the torch on the ground.
      actor.rotation.set(-elevation * .4, yaw, 0, 'YXZ');
      actor.scale.x = side;
      tip.copy(grips[frame]!).multiply(actor.scale).applyQuaternion(actor.quaternion).add(actor.position);
    },
  };
}

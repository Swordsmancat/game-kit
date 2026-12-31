import { DataTexture, LinearFilter, Vector2, type Vector4 } from 'three';

/** Visual current only. Distances are in world metres. */
export interface PixelRiverFlow {
  /** Fill the reusable XZ velocity in metres per second. Each component saturates at ±2. */
  velocity(x: number, z: number, out: Vector2): void;
  /** Depth at which the riverbed disappears. */
  depth: number;
  /** Highest world Y expected during flooding. Pre-sample future wet cells up to this level. */
  maxLevel?: number;
  /** Submerged footprints only. Leave the space under an arch open. */
  obstacles?: readonly { x: number; z: number; radius: number }[];
  /** Switch to the original pond without discarding contacts or rebaking. */
  enabled?: boolean;
}

const encode = (v: number) => 128+Math.round(Math.min(2,Math.max(-2,v))*63.5);

/** Same texel centres as the shore map. RG = signed transport, B = upstream
 * collar and trailing foam, A = occlusion immediately beside a solid foot. */
export function createRiverFlow(flow: PixelRiverFlow, shore: DataTexture, region: Vector4) {
  if (!(flow.depth>0 && Number.isFinite(flow.depth))) throw new RangeError('Invalid river depth');
  const {width,height} = shore.image;
  const bank = shore.image.data as Float32Array;
  const data = new Uint8Array(width*height*4);
  const texture = new DataTexture(data,width,height);
  texture.magFilter = texture.minFilter = LinearFilter;
  const v = new Vector2();
  function rebuild(level: number) {
    if (flow.maxLevel!==undefined) {
      if (!Number.isFinite(flow.maxLevel)) throw new RangeError('Invalid river maximum level');
      level = Math.max(level,flow.maxLevel);
    }
    const dx = region.z/width, dz = region.w/height;
    for (let j=0; j<height; j++) for (let i=0; i<width; i++) {
      const k = (j*width+i)*4;
      v.set(0,0);
      if (bank[k+1]!<level) flow.velocity(region.x+(i+.5)*dx,region.y+(j+.5)*dz,v);
      if (!Number.isFinite(v.x) || !Number.isFinite(v.y)) throw new RangeError('Invalid river velocity');
      data[k] = encode(v.x);
      data[k+1] = encode(v.y);
      data[k+2] = data[k+3] = 0;
    }
    // Visit only the tile around each foot. Divert the normal component into
    // the tangent, accelerate the flanks, and slow the lee behind the foot.
    for (const {x,z,radius:r} of flow.obstacles ?? []) {
      if (!(r>0 && Number.isFinite(r) && Number.isFinite(x) && Number.isFinite(z))) throw new RangeError('Invalid river obstacle');
      const span = 3*r+.68;
      const left = Math.max(0,Math.floor((x-span-region.x)/dx)), right = Math.min(width,(x+span-region.x)/dx);
      const top = Math.max(0,Math.floor((z-span-region.y)/dz)), bottom = Math.min(height,(z+span-region.y)/dz);
      for (let j=top; j<bottom; j++) for (let i=left; i<right; i++) {
        const k = (j*width+i)*4, u = region.x+(i+.5)*dx-x, w = region.y+(j+.5)*dz-z;
        const d = Math.sqrt(u*u+w*w), gap = Math.max(0,d-r);
        if (d>=span) continue;
        data[k+3] = Math.max(data[k+3]!,Math.round(255*Math.max(0,1-gap/(.15+r*.76))));
        if (d<=r) { data[k] = data[k+1] = 128; continue; }
        const vx = (data[k]!-128)/63.5, vz = (data[k+1]!-128)/63.5;
        const speed = Math.sqrt(vx*vx+vz*vz);
        if (!speed) continue;
        const along = (u*vx+w*vz)/speed, side = Math.abs(u*vz-w*vx)/speed;
        const influence = Math.min(1,((r+.055)/d)**2)*(1-gap/(span-r));
        const normal = (u*vx+w*vz)/(d*d);
        const lee = Math.max(0,along/d)*Math.max(0,1-side/(r+.14))*Math.max(0,1-gap/(span-r));
        const gain = 1+.56*influence-.82*lee;
        data[k] = encode((vx-u*normal*influence)*gain);
        data[k+1] = encode((vz-w*normal*influence)*gain);
        const bow = Math.max(0,1-Math.abs(gap-.063)/.112)*(.73-.27*along/d);
        const trail = Math.max(0,1-Math.abs(side-r-.065-.13*along)/.12)*Math.max(0,along/d)*(1-d/span);
        const foam = Math.min(1,(bow+trail*.87)*Math.min(1,speed*1.6));
        data[k+2] = Math.max(data[k+2]!,Math.round(255*foam));
      }
    }
    texture.needsUpdate = true;
  }
  return {texture,rebuild};
}

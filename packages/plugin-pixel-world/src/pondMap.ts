import { DataTexture, FloatType, RGBAFormat, Vector3, Vector4, type Box3, type Mesh } from 'three';
import type { PixelTerrain } from './terrainMesh';

// Rest-pose triangles give the water a broken silhouette even when the foreground
// cutout hides a crown. Retain the top leaf's colour family at each sample.
function paintCrowns(mesh: Mesh, data: Float32Array, region: Vector4, width: number, height: number) {
  const { attributes, index } = mesh.geometry;
  const position = attributes.position!, mask = attributes.crownMask, color = attributes.color;
  mesh.updateWorldMatrix(true,false);
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  function vertex(out: Vector3, i: number) {
    out.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);
    out.x = (out.x-region.x)*width/region.z-.5;
    out.z = (out.z-region.y)*height/region.w-.5;
  }
  const count = index?.count ?? position.count;
  for (let t=0; t<count; t+=3) {
    const first = index ? index.getX(t) : t;
    if (mask && !mask.getX(first)) continue;
    vertex(a,first);
    vertex(b,index ? index.getX(t+1) : t+1);
    vertex(c,index ? index.getX(t+2) : t+2);
    const dx = b.x-a.x, dz = b.z-a.z, ex = c.x-a.x, ez = c.z-a.z;
    const det = dx*ez-dz*ex;
    if (Math.abs(det)<1e-5) continue;
    const left = Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x))), right = Math.min(width-1,Math.max(a.x,b.x,c.x));
    const top = Math.max(0,Math.ceil(Math.min(a.z,b.z,c.z))), bottom = Math.min(height-1,Math.max(a.z,b.z,c.z));
    const amber = color && color.getX(first)>color.getY(first)*1.12 ? 1 : 0;
    for (let j=top; j<=bottom; j++) for (let i=left; i<=right; i++) {
      const u = ((i-a.x)*ez-(j-a.z)*ex)/det, v = ((j-a.z)*dx-(i-a.x)*dz)/det;
      if (u<0 || v<0 || u+v>1) continue;
      const k = (j*width+i)*4, y = a.y*(1-u-v)+b.y*u+c.y*v;
      if (y>data[k+2]!) {
        data[k+2] = y;
        data[k+3] = amber;
      }
    }
  }
}

/** R = distance to the last baked shore, G = bed Y, B = canopy Y, A = warm foliage. */
export function createPondMap(bounds: Box3, terrain: PixelTerrain, crown?: Mesh) {
  const resolution = (span: number) => Math.min(1024,Math.ceil(span*12));
  const width = resolution(bounds.max.x-bounds.min.x), height = resolution(bounds.max.z-bounds.min.z);
  const region = new Vector4(), data = new Float32Array(width*height*4);
  const texture = new DataTexture(data,width,height,RGBAFormat,FloatType);
  const level = {value:0};
  function rebuild(surfaceY: number) {
    level.value = surfaceY;
    const {min,max} = bounds;
    region.set(min.x,min.z,max.x-min.x,max.z-min.z);
    const dx = region.z/width, dz = region.w/height, diagonal = Math.hypot(dx,dz);
    for (let j=0; j<height; j++) for (let i=0; i<width; i++) {
      const k = (j*width+i)*4;
      const y = terrain.heightAt(region.x+(i+.5)*dx,region.y+(j+.5)*dz) ?? -1e20;
      data[k] = y>=surfaceY ? 0 : 4;
      data[k+1] = y;
    }
    // Chamfer sweeps, including border cells. Distances beyond the shoals saturate.
    for (const step of [1,-1]) {
      const startX = step>0 ? 0 : width-1, startZ = step>0 ? 0 : height-1;
      for (let j=startZ; j>=0 && j<height; j+=step) for (let i=startX; i>=0 && i<width; i+=step) {
        const k = (j*width+i)*4;
        let d = data[k]!;
        if (!d) continue;
        if (i!==startX) d = Math.min(d,dx+data[k-step*4]!);
        if (j!==startZ) {
          const back = k-step*width*4;
          d = Math.min(d,dz+data[back]!);
          if (i>0) d = Math.min(d,diagonal+data[back-4]!);
          if (i+1<width) d = Math.min(d,diagonal+data[back+4]!);
        }
        data[k] = d;
      }
    }
    refreshCrown();
  }
  function refreshCrown() {
    for (let k=2; k<data.length; k+=4) {
      data[k] = -1e20;
      data[k+1] = 0;
    }
    if (crown) paintCrowns(crown,data,region,width,height);
    texture.needsUpdate = true;
  }
  return { texture, region, level, rebuild, refreshCrown };
}

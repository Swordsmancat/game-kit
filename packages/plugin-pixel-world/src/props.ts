import { Color, InstancedBufferAttribute, InstancedMesh, Object3D, type BufferGeometry, type ShaderMaterial } from 'three';

/** Stamp repeated parts in local metres. Each shape owns its geometry and uses one draw per pass. */
export function createPixelProps(pigment: ShaderMaterial) {
  const transform = new Object3D(), color = new Color();
  const batches: Array<(parent: Object3D) => void> = [];
  function shape(geometry: BufferGeometry, material = pigment) {
    const matrices: number[] = [], rgb: number[] = [], tags: number[] = [];
    batches.push(parent => {
      if (!tags.length) return;
      const mesh = new InstancedMesh(geometry,material,tags.length);
      mesh.instanceMatrix.array.set(matrices);
      mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(rgb),3);
      geometry.setAttribute('surfaceTag',new InstancedBufferAttribute(new Uint8Array(tags),1));
      parent.add(mesh);
    });
    return (tint: number, x: number, y: number, z: number, w: number, h: number, d: number,
      tag = 0, yaw = 0, pitch = 0, roll = 0) => {
      transform.position.set(x,y,z);
      transform.scale.set(w,h,d);
      transform.rotation.set(pitch,yaw,roll,'YXZ');
      transform.updateMatrix();
      matrices.push(...transform.matrix.elements);
      color.setHex(tint);
      rgb.push(color.r,color.g,color.b);
      tags.push(tag);
    };
  }
  function appendTo(parent: Object3D) {
    for (const build of batches) build(parent);
    batches.length = 0;
  }
  return { shape, appendTo };
}

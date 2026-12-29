import { Mesh, TorusGeometry, type ShaderMaterial } from 'three';

/** The secondary dial line, in metres. No view, light or primary-ring changes. */
export function createPixelSecondaryRing(material: ShaderMaterial, wideRing = false) {
  function tube(wide: boolean) {
    if (typeof wide !== 'boolean') throw new TypeError('Invalid wideRing');
    return new TorusGeometry(1.05, wide ? .037 : .028, 6, 48);
  }
  const mesh = new Mesh(tube(wideRing), material);
  function setWideRing(wide: boolean) {
    if (wide === wideRing) return;
    const previous = mesh.geometry;
    mesh.geometry = tube(wide);
    wideRing = wide;
    previous.dispose();
  }
  return { mesh, setWideRing };
}

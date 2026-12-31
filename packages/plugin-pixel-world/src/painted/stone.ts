import { BufferGeometry, Float32BufferAttribute, Mesh, Vector3 } from 'three';
import type { PixelWorld } from '../world';

// The paired lips of the notch descend to a common seam on the front face.
export function stoneGeometry(carved: boolean) {
  const points = [
    [-1.37,-.15,.05],[-1.05,-.16,.73],[-.23,-.16,.96],[.35,-.16,.83],[1.19,-.16,.58],
    [1.39,-.16,-.24],[.75,-.16,-.92],[-.46,-.16,-.97],[-1.15,-.16,-.53],
    [-1.23,.46,.08],[-.9,.50,.72],[-.16,.38,.93],[.34,.47,.8],[1.03,.79,.42],
    [1.15,.55,-.19],[.62,1.04,-.82],[-.41,1.32,-.67],[-.99,.94,-.42],
    [-.73,1.24,.04],[-.29,1.42,.22],[.08,1.45,.17],[.24,1.30,.08],[.33,1.42,.14],
    [.84,1.11,.02],[.51,1.47,-.37],[-.11,1.64,-.36],[.28,1.53,-.36],[.16,1.38,-.34],
    [.09,.93,.65],
  ];
  const vertices: number[] = [], normals: number[] = [], corners: number[] = [];
  const turns = points.map(()=>new Vector3());
  const normal = new Vector3(), a = new Vector3(), b = new Vector3();
  function face(...ids: number[]) {
    // One normal per authored plane, even where the GPU needs a triangle fan.
    normal.set(0,0,0);
    for (let i=0;i<ids.length;i++) {
      a.fromArray(points[ids[i]!]!);
      b.fromArray(points[ids[(i+1)%ids.length]!]!);
      normal.add(a.cross(b));
    }
    normal.normalize();
    for (const id of ids) turns[id]!.add(normal);
    for (let i=1;i<ids.length-1;i++) {
      for (const id of [ids[0]!,ids[i]!,ids[i+1]!]) {
        vertices.push(...points[id]!);
        corners.push(id);
        normals.push(normal.x,normal.y,normal.z);
      }
    }
  }
  for (let i=0;i<9;i++) {
    const j = (i+1)%9;
    face(i,j,j+9,i+9);
  }
  face(9,10,18,17); face(10,11,19,18); face(11,28,20,19); face(11,12,28);
  face(28,21,20); face(28,22,21); face(28,12,22); face(12,13,23,22);
  face(13,14,23); face(14,15,24,23); face(15,16,25,27,26,24); face(16,17,18,25);
  face(18,19,25); face(19,20,25); face(20,27,25); face(20,21,27);
  face(21,22,26,27); face(22,23,24,26);
  if (!carved) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position',new Float32BufferAttribute(vertices,3));
    geometry.setAttribute('normal',new Float32BufferAttribute(normals,3));
    return geometry;
  }
  // Erode both sides of a shared edge identically, but keep a different
  // lighting normal on each lip. The cleft must remain sharp under grazing sun.
  const worn = new BufferGeometry();
  const rounded: number[] = [], planes: number[] = [], triangles: number[] = [];
  const point = new Vector3(), soft = new Vector3(), outward = new Vector3();
  for (const turn of turns) turn.normalize();
  const divisions = 5;
  for (let i=0;i<corners.length;i+=3) {
    const u = corners[i]!, v = corners[i+1]!, w = corners[i+2]!;
    normal.fromArray(normals,i*3);
    // Share the lattice within each triangle, splitting normals across edges.
    for (let j=0;j<=divisions;j++) for (let k=0;k<=divisions-j;k++) {
      const index = rounded.length/3, next = index+divisions-j+1;
      if (j+k<divisions) triangles.push(index,next,index+1);
      if (j+k+1<divisions) triangles.push(next,next+1,index+1);
      const s = j/divisions, t = k/divisions, r = 1-s-t;
      point.fromArray(points[u]!).multiplyScalar(r).addScaledVector(a.fromArray(points[v]!),s).addScaledVector(b.fromArray(points[w]!),t);
      outward.copy(turns[u]!).multiplyScalar(r).addScaledVector(turns[v]!,s).addScaledVector(turns[w]!,t).normalize();
      const {x,y,z} = point;
      const split = Math.min(1,Math.abs(x-.18)*4.6 + Math.max(0,.91-y)*3.6 + Math.max(0,-.35-z)*4);
      const grain = Math.sin(6.7*x+3.9*y-1.5*z)*Math.cos(7.2*z-4.1*y)+.52*Math.sin(13.6*y+2.5*z-5.4*x);
      point.addScaledVector(outward,split*(.034*grain+.068*(r*s+s*t+t*r)));
      soft.copy(normal).lerp(outward,split*(.43+.11*grain)).normalize();
      rounded.push(point.x,point.y,point.z);
      planes.push(soft.x,soft.y,soft.z);
    }
  }
  worn.setIndex(triangles);
  worn.setAttribute('position',new Float32BufferAttribute(rounded,3));
  worn.setAttribute('normal',new Float32BufferAttribute(planes,3));
  return worn;
}

export function meadowStone(world: PixelWorld) {
  const geometry = stoneGeometry(false), worn = stoneGeometry(true);
  const standard = world.paint({color:0x9397aa,ink:.76,grain:.21,doubleSided:true});
  const carved = world.paint({surfaceTag:1,ink:0,doubleSided:true});
  const mesh = new Mesh(geometry,standard);
  // The inactive alternative is outside the scene when the world disposes it.
  standard.addEventListener('dispose',()=>{
    if (mesh.geometry===worn) geometry.dispose();
    else worn.dispose();
  });
  return {mesh, setCarved(enabled: boolean) {
    mesh.material = enabled ? carved : standard;
    mesh.geometry = enabled ? worn : geometry;
  }};
}

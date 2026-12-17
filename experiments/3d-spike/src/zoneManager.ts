import * as THREE from 'three';

export type ZoneId = 'zoneA' | 'zoneB';

interface ZoneResources {
  readonly id: ZoneId;
  readonly group: THREE.Group;
  readonly geometries: THREE.BufferGeometry[];
  readonly materials: THREE.Material[];
  readonly textures: THREE.Texture[];
}

export interface ZoneSnapshot {
  readonly loadedZones: readonly ZoneId[];
  readonly loadCount: number;
  readonly unloadCount: number;
}

function createCheckerTexture(primary: string, secondary: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = secondary;
    for (let y = 0; y < 4; y += 1) {
      for (let x = 0; x < 4; x += 1) {
        if ((x + y) % 2 === 0) ctx.fillRect(x * 32, y * 32, 32, 32);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.needsUpdate = true;
  return tex;
}

export class ZoneManager {
  readonly #scene: THREE.Scene;
  readonly #zones = new Map<ZoneId, ZoneResources>();
  #loadCount = 0;
  #unloadCount = 0;

  constructor(scene: THREE.Scene) {
    this.#scene = scene;
  }

  loadZone(id: ZoneId): boolean {
    if (this.#zones.has(id)) return false;

    const isA = id === 'zoneA';
    const offsetX = isA ? 0 : 14;
    const group = new THREE.Group();
    group.name = `zone:${id}`;
    group.position.set(offsetX, 0, 0);

    const floorTex = createCheckerTexture(isA ? '#203347' : '#3a2433', isA ? '#2d4864' : '#533248');
    const floorGeo = new THREE.PlaneGeometry(14, 14);
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.85, metalness: 0.05 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

    const pillarGeo = new THREE.BoxGeometry(1.2, 2.8, 1.2);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: isA ? 0x4ea8de : 0xe07a5f,
      roughness: 0.5,
      metalness: 0.2,
    });
    const coords: readonly [number, number][] = [
      [-5, -5],
      [5, -5],
      [-5, 5],
      [5, 5],
    ];
    for (const [px, pz] of coords) {
      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.set(px, 1.4, pz);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      group.add(pillar);
    }

    const beaconGeo = new THREE.OctahedronGeometry(0.65, 0);
    const beaconMat = new THREE.MeshStandardMaterial({
      color: isA ? 0x80ffdb : 0xf2cc8f,
      emissive: isA ? 0x164e63 : 0x5c2b12,
      roughness: 0.35,
    });
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.set(0, 2.4, -3.5);
    group.add(beacon);

    this.#scene.add(group);
    this.#zones.set(id, {
      id,
      group,
      geometries: [floorGeo, pillarGeo, beaconGeo],
      materials: [floorMat, pillarMat, beaconMat],
      textures: [floorTex],
    });
    this.#loadCount += 1;
    return true;
  }

  unloadZone(id: ZoneId): boolean {
    const zone = this.#zones.get(id);
    if (!zone) return false;
    this.#scene.remove(zone.group);
    for (const geo of zone.geometries) geo.dispose();
    for (const mat of zone.materials) mat.dispose();
    for (const tex of zone.textures) tex.dispose();
    this.#zones.delete(id);
    this.#unloadCount += 1;
    return true;
  }

  snapshot(): ZoneSnapshot {
    return {
      loadedZones: [...this.#zones.keys()],
      loadCount: this.#loadCount,
      unloadCount: this.#unloadCount,
    };
  }
}

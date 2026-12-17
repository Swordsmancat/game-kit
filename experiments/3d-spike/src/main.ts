import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ZoneManager, type ZoneId } from './zoneManager';

interface SpikeReport {
  readonly ready: boolean;
  readonly glbLoadMs: number;
  readonly skinnedMeshCount: number;
  readonly boneCount: number;
  readonly clipCount: number;
  readonly clipNames: readonly string[];
  readonly heroPos: { readonly x: number; readonly y: number; readonly z: number };
  readonly cameraYaw: number;
  readonly loadedZones: readonly ZoneId[];
  readonly loadCount: number;
  readonly unloadCount: number;
  readonly memory: { readonly geometries: number; readonly textures: number };
  readonly calls: number;
  readonly triangles: number;
  readonly frameCount: number;
  readonly frameTimesMs: readonly number[];
  readonly error: string | null;
}

interface SpikeApi {
  getReport(): SpikeReport;
  loadZone(id: ZoneId): boolean;
  unloadZone(id: ZoneId): boolean;
  stepControl(input: { forward?: number; right?: number; yawDelta?: number; dt?: number }): void;
  renderNow(): void;
}

async function boot(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#stage');
  const metricsEl = document.querySelector<HTMLElement>('#metrics');
  if (!canvas || !metricsEl) throw new Error('Missing #stage or #metrics');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c1018);

  const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 120);
  const hemiLight = new THREE.HemisphereLight(0xcbe8ff, 0x1b2333, 0.9);
  scene.add(hemiLight);
  const dirLight = new THREE.DirectionalLight(0xffffff, 1.3);
  dirLight.position.set(8, 14, 10);
  dirLight.castShadow = true;
  scene.add(dirLight);

  const zoneManager = new ZoneManager(scene);
  const heroRoot = new THREE.Group();
  heroRoot.name = 'HeroController';
  scene.add(heroRoot);

  let mixer: THREE.AnimationMixer | null = null;
  let glbLoadMs = 0;
  let skinnedMeshCount = 0;
  let boneCount = 0;
  let clipNames: string[] = [];
  let ready = false;
  let errorMessage: string | null = null;

  let cameraYaw = 0;
  const cameraDist = 7.5;
  const cameraHeight = 4.2;
  const keys = new Set<string>();

  const updateCamera = (): void => {
    const cx = heroRoot.position.x + Math.sin(cameraYaw) * cameraDist;
    const cz = heroRoot.position.z + Math.cos(cameraYaw) * cameraDist;
    camera.position.set(cx, heroRoot.position.y + cameraHeight, cz);
    camera.lookAt(heroRoot.position.x, heroRoot.position.y + 1.0, heroRoot.position.z);
  };

  const stepControl = (input: { forward?: number; right?: number; yawDelta?: number; dt?: number }): void => {
    const dt = input.dt ?? 1 / 60;
    cameraYaw += input.yawDelta ?? 0;
    const speed = 5.0;
    const fwd = input.forward ?? 0;
    const rgt = input.right ?? 0;
    if (fwd !== 0 || rgt !== 0) {
      const forwardX = -Math.sin(cameraYaw);
      const forwardZ = -Math.cos(cameraYaw);
      const rightX = Math.cos(cameraYaw);
      const rightZ = -Math.sin(cameraYaw);
      const dx = (forwardX * fwd + rightX * rgt) * speed * dt;
      const dz = (forwardZ * fwd + rightZ * rgt) * speed * dt;
      heroRoot.position.x += dx;
      heroRoot.position.z += dz;
      heroRoot.rotation.y = Math.atan2(dx, dz);
    }
    updateCamera();
  };

  const frameTimesMs: number[] = [];
  let frameCount = 0;
  let lastFrameTs = performance.now();

  const buildReport = (): SpikeReport => {
    const z = zoneManager.snapshot();
    return {
      ready,
      glbLoadMs: Number(glbLoadMs.toFixed(2)),
      skinnedMeshCount,
      boneCount,
      clipCount: clipNames.length,
      clipNames,
      heroPos: {
        x: Number(heroRoot.position.x.toFixed(3)),
        y: Number(heroRoot.position.y.toFixed(3)),
        z: Number(heroRoot.position.z.toFixed(3)),
      },
      cameraYaw: Number(cameraYaw.toFixed(3)),
      loadedZones: z.loadedZones,
      loadCount: z.loadCount,
      unloadCount: z.unloadCount,
      memory: {
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
      },
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      frameCount,
      frameTimesMs: frameTimesMs.slice(-120),
      error: errorMessage,
    };
  };

  const renderMetrics = (): void => {
    const r = buildReport();
    metricsEl.textContent = JSON.stringify(
      {
        ready: r.ready,
        glbLoadMs: r.glbLoadMs,
        bones: r.boneCount,
        clips: r.clipNames,
        zones: r.loadedZones,
        heroPos: r.heroPos,
        cameraYaw: r.cameraYaw,
        memory: r.memory,
        calls: r.calls,
        frames: r.frameCount,
      },
      null,
      2,
    );
  };

  window.addEventListener('keydown', (e) => keys.add(e.code));
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  });

  document.querySelector('#btn-zone-a')?.addEventListener('click', () => zoneManager.loadZone('zoneA'));
  document.querySelector('#btn-zone-b')?.addEventListener('click', () => zoneManager.loadZone('zoneB'));
  document.querySelector('#btn-exit-a')?.addEventListener('click', () => zoneManager.unloadZone('zoneA'));
  document.querySelector('#btn-exit-b')?.addEventListener('click', () => zoneManager.unloadZone('zoneB'));

  const api: SpikeApi = {
    getReport: buildReport,
    loadZone: (id) => zoneManager.loadZone(id),
    unloadZone: (id) => zoneManager.unloadZone(id),
    stepControl,
    renderNow: () => {
      renderer.render(scene, camera);
      renderMetrics();
    },
  };
  Object.assign(window, { __SPIKE_3D__: api });

  try {
    const loader = new GLTFLoader();
    const t0 = performance.now();
    const gltf = await loader.loadAsync('./assets/hero-rigged.glb');
    glbLoadMs = performance.now() - t0;

    heroRoot.add(gltf.scene);
    gltf.scene.traverse((obj) => {
      if (obj instanceof THREE.SkinnedMesh) {
        skinnedMeshCount += 1;
        boneCount += obj.skeleton.bones.length;
        obj.castShadow = true;
      }
    });

    clipNames = gltf.animations.map((clip) => clip.name);
    if (gltf.animations.length > 0) {
      mixer = new THREE.AnimationMixer(gltf.scene);
      const action = mixer.clipAction(gltf.animations[0]!);
      action.play();
    }
    ready = true;
  } catch (err) {
    errorMessage = err instanceof Error ? err.message : String(err);
  }

  updateCamera();

  const animate = (now: number): void => {
    const dtMs = Math.max(0.1, now - lastFrameTs);
    lastFrameTs = now;
    const dt = Math.min(dtMs / 1000, 0.05);

    if (ready) {
      frameTimesMs.push(Number(dtMs.toFixed(2)));
      if (frameTimesMs.length > 240) frameTimesMs.shift();
      frameCount += 1;
    }

    const forward = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
    const right = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    const yawDelta = ((keys.has('KeyQ') ? 1 : 0) - (keys.has('KeyE') ? 1 : 0)) * 1.8 * dt;
    if (forward !== 0 || right !== 0 || yawDelta !== 0) {
      stepControl({ forward, right, yawDelta, dt });
    }

    mixer?.update(dt);
    renderer.render(scene, camera);
    if (frameCount % 10 === 0) renderMetrics();
    requestAnimationFrame(animate);
  };

  renderMetrics();
  requestAnimationFrame(animate);
}

void boot();

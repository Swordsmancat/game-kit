import * as THREE from 'three';
import { createMemoryStorage } from '@game-kit/core';
import { createLiveBridge } from '@game-kit/plugin-dev-workbench';
import {
  createEventPlaybackQueue,
  createFixedStepClock,
  createInputFocusStack,
  createResourceRegistry,
  type ResourceScope,
} from '@game-kit/plugin-runtime/pure';
import {
  COURTYARD_ALTAR_POS,
  createExplorerSaveStore,
  createInitialExplorerState,
  EXPLORER_CONTENT_VERSION,
  EXPLORER_GAME_VERSION,
  EXPLORER_SAVE_FORMAT_VERSION,
  OBSERVATORY_BEACON_POS,
  OBSERVATORY_PORTAL_X,
  SANCTUM_SHRINE_POS,
  stepExplorer,
  WORLD_ITEMS,
  ZONE_PORTAL_X,
  type ExplorerDomainEvent,
  type ExplorerInput,
  type ExplorerState,
  type ExplorerZoneId,
  type QualityTier,
} from './core/explorerState';
import { createExplorerDevAdapter } from './dev/adapter';

interface ExplorerReport {
  readonly ready: boolean;
  readonly gameVersion: string;
  readonly contentVersion: string;
  readonly saveFormatVersion: number;
  readonly state: ExplorerState;
  readonly quality: QualityTier;
  readonly cameraOccluded: boolean;
  readonly cameraDistance: number;
  readonly loadedZones: readonly ExplorerZoneId[];
  readonly pendingAnimCount: number;
  readonly sharedTexRefCount: number;
  readonly lateDisposeCount: number;
  readonly memory: { readonly geometries: number; readonly textures: number };
  readonly drawCalls: number;
  readonly sunShardVisible: boolean;
}

interface ExplorerApi {
  getReport(): ExplorerReport;
  setQuality(tier: QualityTier): void;
  stepFrames(frameMs: number, count: number, input: { moveX?: number; moveZ?: number; yawDelta?: number }): void;
  interact(): void;
  saveNow(): boolean;
  loadZoneWithDelay(zone: ExplorerZoneId, delayMs: number): Promise<void>;
  unloadZone(zone: ExplorerZoneId): Promise<void>;
  renderNow(): void;
}

function createSharedStoneTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#243447';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = '#334a66';
    ctx.fillRect(0, 0, 32, 32);
    ctx.fillRect(32, 32, 32, 32);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

async function boot(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#stage');
  const metricsEl = document.querySelector<HTMLElement>('#metrics');
  if (!canvas || !metricsEl) throw new Error('Missing #stage or #metrics');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight, false);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c1018);

  const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 120);
  scene.add(new THREE.HemisphereLight(0xcbe8ff, 0x1b2333, 0.95));
  const dirLight = new THREE.DirectionalLight(0xffffff, 1.3);
  dirLight.position.set(6, 14, 8);
  scene.add(dirLight);

  let quality: QualityTier = 'high';
  const applyQuality = (tier: QualityTier): void => {
    quality = tier;
    renderer.setPixelRatio(tier === 'high' ? Math.min(window.devicePixelRatio || 1, 2) : 1);
    renderer.shadowMap.enabled = tier === 'high';
    dirLight.castShadow = tier === 'high';
  };
  applyQuality('high');

  const devStorage = import.meta.env.DEV && new URLSearchParams(location.search).get('gameKitDev') === '1'
    ? createMemoryStorage()
    : null;
  const saveStore = createExplorerSaveStore(devStorage ? { getStorage: () => devStorage } : undefined);

  const loadedSave = saveStore.load();
  let state: ExplorerState = loadedSave.state ?? createInitialExplorerState(303);
  if (loadedSave.status === 'migrated') {
    saveStore.save(state);
  }

  const clock = createFixedStepClock({ stepMs: 20, maxCatchUpSteps: 5 });
  const playback = createEventPlaybackQueue<ExplorerDomainEvent>();
  const registry = createResourceRegistry();
  const input = createInputFocusStack<'fwd' | 'back' | 'left' | 'right' | 'yaw_l' | 'yaw_r' | 'interact'>({
    KeyW: 'fwd',
    KeyS: 'back',
    KeyA: 'left',
    KeyD: 'right',
    KeyQ: 'yaw_l',
    KeyE: 'yaw_r',
    KeyF: 'interact',
  });
  input.pushLayer({
    id: 'explore',
    onIntent: (intent) => {
      if (intent === 'interact') triggerInteract();
    },
  });

  // Hero mesh
  const heroMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.35, 0.9, 4, 8),
    new THREE.MeshStandardMaterial({ color: 0x4cc9f0, roughness: 0.45 }),
  );
  heroMesh.position.set(state.x, 0.85, state.z);
  scene.add(heroMesh);

  // Occluder wall placed behind origin at z=3.5 so camera occlusion raycast pulls camera closer when blocked.
  const occluderMeshes: THREE.Object3D[] = [];
  const occluderWall = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 4.2, 0.5),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8 }),
  );
  occluderWall.position.set(0, 2.1, 3.5);
  occluderWall.updateMatrixWorld(true);
  scene.add(occluderWall);
  occluderMeshes.push(occluderWall);

  // Collectible item mesh (sun-shard) — visibility strictly mirrors `state.collectedItemIds`.
  const shardDef = WORLD_ITEMS[0]!;
  const sunShardMesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.45, 0),
    new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0x7c4d00, roughness: 0.25 }),
  );
  sunShardMesh.position.set(shardDef.x, 1.0, shardDef.z);
  scene.add(sunShardMesh);

  // Zone scopes using shared ref-counted ResourceRegistry
  const zoneScopes = new Map<ExplorerZoneId, { scope: ResourceScope; ready: Promise<void> }>();
  const sharedTexDescriptor = {
    key: 'shared-stone-tex',
    load: () => createSharedStoneTexture(),
    dispose: (tex: THREE.CanvasTexture) => tex.dispose(),
  };

  const buildZone = async (scope: ResourceScope, zoneId: ExplorerZoneId, delayMs: number): Promise<void> => {
    const sharedTex = await scope.acquire(sharedTexDescriptor);
    await scope.acquire({
      key: `zone-group:${zoneId}`,
      load: async () => {
        if (delayMs > 0) {
          await new Promise<void>((r) => setTimeout(r, delayMs));
        }
        const g = new THREE.Group();
        const zoneOffsetX = zoneId === 'courtyard' ? 0 : zoneId === 'sanctum' ? 14 : 28;
        const floorColor = zoneId === 'courtyard' ? 0x89c2d9 : zoneId === 'sanctum' ? 0xe07a5f : 0x9b5de5;
        const landmarkColor = zoneId === 'courtyard' ? 0x80ffdb : zoneId === 'sanctum' ? 0xf4a261 : 0xfee440;
        const floorGeo = new THREE.PlaneGeometry(14, 14);
        const floorMat = new THREE.MeshStandardMaterial({
          map: sharedTex,
          color: floorColor,
          roughness: 0.85,
        });
        const floor = new THREE.Mesh(floorGeo, floorMat);
        floor.rotation.x = -Math.PI / 2;
        floor.position.set(zoneOffsetX, 0, 0);
        g.add(floor);

        const landmarkGeo = new THREE.CylinderGeometry(0.7, 0.9, 1.6, 8);
        const landmarkMat = new THREE.MeshStandardMaterial({
          color: landmarkColor,
          roughness: 0.4,
        });
        const landmark = new THREE.Mesh(landmarkGeo, landmarkMat);
        const pos =
          zoneId === 'courtyard'
            ? COURTYARD_ALTAR_POS
            : zoneId === 'sanctum'
              ? SANCTUM_SHRINE_POS
              : OBSERVATORY_BEACON_POS;
        landmark.position.set(pos.x, 0.8, pos.z);
        g.add(landmark);
        scene.add(g);
        return { group: g, geometries: [floorGeo, landmarkGeo], materials: [floorMat, landmarkMat] };
      },
      dispose: (bundle) => {
        scene.remove(bundle.group);
        for (const geo of bundle.geometries) geo.dispose();
        for (const mat of bundle.materials) mat.dispose();
      },
    });
  };

  const loadZone = (zoneId: ExplorerZoneId, delayMs = 0): Promise<void> => {
    const existing = zoneScopes.get(zoneId);
    if (existing) return existing.ready;
    const scope = registry.createScope(`zone:${zoneId}`);
    const ready = buildZone(scope, zoneId, delayMs);
    zoneScopes.set(zoneId, { scope, ready });
    return ready;
  };

  const unloadZone = async (zoneId: ExplorerZoneId): Promise<void> => {
    const zone = zoneScopes.get(zoneId);
    if (!zone) return;
    zoneScopes.delete(zoneId);
    await zone.scope.releaseAll();
  };

  const raycaster = new THREE.Raycaster();
  let cameraOccluded = false;
  let cameraDistance = 7.0;

  const syncVisuals = (): void => {
    const bobY = 0.85 + Math.sin(state.tick * 0.25) * 0.08;
    heroMesh.position.set(state.x, bobY, state.z);
    heroMesh.rotation.y = state.cameraYaw;
    sunShardMesh.visible = !state.collectedItemIds.includes(shardDef.id);

    const target = new THREE.Vector3(state.x, 1.2, state.z);
    const idealDist = 7.0;
    const dir = new THREE.Vector3(Math.sin(state.cameraYaw), 0.45, Math.cos(state.cameraYaw)).normalize();
    raycaster.set(target, dir);
    raycaster.far = idealDist;
    const hits = raycaster.intersectObjects(occluderMeshes, false);
    if (hits.length > 0 && hits[0]!.distance < idealDist) {
      cameraOccluded = true;
      cameraDistance = Math.max(1.8, hits[0]!.distance - 0.35);
    } else {
      cameraOccluded = false;
      cameraDistance = idealDist;
    }
    camera.position.copy(target).addScaledVector(dir, cameraDistance);
    camera.lookAt(target);
  };

  const handleEvents = (events: readonly ExplorerDomainEvent[]): Promise<void>[] | undefined => {
    let loading: Promise<void>[] | undefined;
    for (const ev of events) {
      if (ev.kind === 'zone_changed') {
        (loading ??= []).push(loadZone(ev.to));
      } else {
        playback.enqueue(ev, ev.kind === 'item_picked_up' ? 1200 : 600);
      }
    }
    if (events.length) saveStore.save(state);
    return loading;
  };

  const getReport = (): ExplorerReport => ({
    ready: true,
    gameVersion: EXPLORER_GAME_VERSION,
    contentVersion: EXPLORER_CONTENT_VERSION,
    saveFormatVersion: EXPLORER_SAVE_FORMAT_VERSION,
    state,
    quality,
    cameraOccluded,
    cameraDistance: Number(cameraDistance.toFixed(2)),
    loadedZones: [...zoneScopes.keys()],
    pendingAnimCount: playback.pendingCount,
    sharedTexRefCount: registry.getRefCount('shared-stone-tex'),
    lateDisposeCount: registry.stats().lateDisposeCount,
    memory: {
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
    },
    drawCalls: renderer.info.render.calls,
    sunShardVisible: sunShardMesh.visible,
  });

  const renderMetrics = (): void => {
    metricsEl.textContent = JSON.stringify(getReport(), null, 2);
  };

  const renderFrame = (): void => {
    syncVisuals();
    renderer.render(scene, camera);
    renderMetrics();
  };

  let lastTs = performance.now();
  const resetButton = document.querySelector<HTMLButtonElement>('#btn-reset');
  const setPaused = (paused: boolean): void => {
    input.blur();
    clock.onBlur();
    lastTs = performance.now();
    if (paused) {
      clock.pause();
      playback.pause();
    } else {
      clock.resume();
      playback.resume();
    }
    if (resetButton) resetButton.disabled = paused;
  };

  const bridge = import.meta.env.DEV && devStorage
    ? createLiveBridge({
        adapter: createExplorerDevAdapter(),
        setPaused,
        async present(next, events, restored) {
          state = next;
          if (restored) {
            input.blur();
            clock.reset();
            playback.clear();
            // Synthetic set_zone changes the logical zone without moving the hero.
            const floorZone = next.x >= OBSERVATORY_PORTAL_X ? 'observatory' : next.x >= ZONE_PORTAL_X ? 'sanctum' : 'courtyard';
            for (const zone of zoneScopes.keys()) {
              if (zone !== next.zone && zone !== floorZone) await unloadZone(zone);
            }
            await loadZone(next.zone);
            if (floorZone !== next.zone) await loadZone(floorZone);
          } else {
            const loading = handleEvents(events);
            if (loading) await Promise.all(loading);
          }
          renderFrame();
        },
      })
    : null;
  if (bridge) {
    state = bridge.state;
    setPaused(bridge.paused);
  }

  const dispatchAction = (action: ExplorerInput): void => {
    if (bridge) {
      if (!bridge.paused) bridge.dispatch(action);
      return;
    }
    const out = stepExplorer(state, action);
    state = out.state;
    void handleEvents(out.events);
  };
  const triggerInteract = (): void => {
    dispatchAction({ kind: 'interact' });
    if (!bridge) renderFrame();
  };

  await loadZone(state.zone);
  renderFrame();
  document.body.dataset.sceneReady = 'true';

  document.querySelector('#btn-quality')?.addEventListener('click', () => {
    applyQuality(quality === 'high' ? 'low' : 'high');
    renderFrame();
  });
  document.querySelector('#btn-save')?.addEventListener('click', () => {
    saveStore.save(state);
    renderMetrics();
  });
  resetButton?.addEventListener('click', () => {
    if (clock.paused) return;
    saveStore.clear();
    if (bridge) {
      bridge.reset();
      return;
    }
    state = createInitialExplorerState(303);
    renderFrame();
  });

  window.addEventListener('keydown', (e) => {
    if (!clock.paused) input.pressDevice(e.code, e.repeat);
  });
  window.addEventListener('keyup', (e) => input.releaseDevice(e.code));
  window.addEventListener('blur', () => {
    input.blur();
    clock.onBlur();
  });

  const api: ExplorerApi = {
    getReport,
    setQuality: (tier) => {
      applyQuality(tier);
      renderer.render(scene, camera);
      renderMetrics();
    },
    stepFrames: (frameMs, count, manual) => {
      if (clock.paused) return;
      for (let i = 0; i < count; i += 1) {
        clock.advance(frameMs, (_step, stepSec) => {
          dispatchAction({
            kind: 'step',
            moveX: manual.moveX ?? 0,
            moveZ: manual.moveZ ?? 0,
            yawDelta: manual.yawDelta ?? 0,
            stepSec,
          });
        });
      }
      if (!bridge) renderFrame();
    },
    interact: triggerInteract,
    saveNow: () => saveStore.save(state),
    loadZoneWithDelay: loadZone,
    unloadZone,
    renderNow: renderFrame,
  };
  if (import.meta.env.DEV || import.meta.env.VITE_ENABLE_TEST_API === '1') {
    Object.assign(window, { __EXPLORER_3D__: api });
  }

  const loop = (now: number): void => {
    requestAnimationFrame(loop);
    if (clock.paused) return;
    const dtMs = Math.max(0, now - lastTs);
    lastTs = now;
    if (playback.pendingCount && playback.tick(dtMs).length) renderMetrics();
    const moveX = (input.isIntentHeld('right', 'explore') ? 1 : 0) - (input.isIntentHeld('left', 'explore') ? 1 : 0);
    const moveZ = (input.isIntentHeld('back', 'explore') ? 1 : 0) - (input.isIntentHeld('fwd', 'explore') ? 1 : 0);
    const yawDelta = ((input.isIntentHeld('yaw_l', 'explore') ? 1 : 0) - (input.isIntentHeld('yaw_r', 'explore') ? 1 : 0)) * 0.03;
    if (moveX !== 0 || moveZ !== 0 || yawDelta !== 0) {
      clock.advance(dtMs, (_step, stepSec) => {
        dispatchAction({ kind: 'step', moveX, moveZ, yawDelta, stepSec });
      });
      if (!bridge) syncVisuals();
    }
    if (!bridge) renderer.render(scene, camera);
  };

  requestAnimationFrame(loop);
}

void boot();

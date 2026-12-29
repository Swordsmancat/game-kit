import {
  AdditiveBlending, DepthTexture, InstancedMesh, Matrix4, Mesh, NearestFilter,
  OrthographicCamera, PlaneGeometry, RedFormat, Scene, SkinnedMesh, Vector2, Vector3,
  WebGLRenderer, WebGLRenderTarget, type BufferGeometry, type Ray, type ShaderMaterial,
} from 'three';
import { snapPixelView, type PixelView } from './camera';
import { createLighting, pixelOutput, type PixelAtmosphere, type PixelLighting } from './lighting';
import { pixelPainter, type PixelPaint } from './material';
import { validateBrassHighlight } from './look';
import { createWoodland, type PixelWoodland } from './woodland';
import { woodlandRamp } from './woodlandRamp';

export interface PixelWorldOptions {
  host: HTMLElement;
  /** Logical frame size. Two extra guard texels are hidden from presentation. */
  width?: number;
  height?: number;
  shadowSize?: number;
  view?: Partial<PixelView>;
  lighting?: Partial<PixelLighting>;
  /** Opt into the woodland ramp and atmosphere instead of custom GLSL. */
  woodland?: { brassHighlight?: number };
  /** Custom deferred GLSL for tagged surfaces. Enables an R8 attachment. */
  surfaceRamp?: string;
  /** Optional world-space sun transmission, indirect light and depth falloff. */
  atmosphere?: PixelAtmosphere;
}

export interface PixelWorld {
  readonly scene: Scene;
  readonly view: PixelView;
  readonly lighting: PixelLighting;
  readonly canvas: HTMLCanvasElement;
  readonly paint: PixelPaint;
  readonly woodland?: PixelWoodland;
  /** Explicit animation clock in seconds. No implicit simulation or requestAnimationFrame. */
  render(time: number): void;
  /** Map a CSS client position to a ray through the displayed texel, including guard bands. */
  ray(clientX: number, clientY: number, out: Ray): void;
  /** On-demand readback through the last rendered camera. Only visible emitter surfaces can be picked. */
  pickLight(clientX: number, clientY: number): string | undefined;
  dispose(): void;
}

function target(width: number, height: number, count: number, depth: boolean) {
  return new WebGLRenderTarget(width, height, {
    minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false,
    count, depthBuffer: depth, depthTexture: depth ? new DepthTexture(width, height) : null,
  });
}

function frame(camera: OrthographicCamera, width: number, height: number, radius: number) {
  camera.left = -width / 2;
  camera.right = width / 2;
  camera.bottom = -height / 2;
  camera.top = height / 2;
  camera.near = .01;
  camera.far = 2 * radius;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

const layers = 24;

/** Only meshes painted by this world's paint() write the required two surface attachments. */
export function createPixelWorld(options: PixelWorldOptions): PixelWorld {
  const { host, width = 480, height = 270, shadowSize = 1024 } = options;
  if (![width,height,shadowSize].every(v => Number.isInteger(v) && v > 0)) throw new RangeError('Invalid pixel buffer dimensions');
  const view: PixelView = {x: 0, y: 1, z: 0, yaw: Math.PI/4, elevation: Math.PI/6, pixelsPerMetre: 20, ...options.view};
  const lighting: PixelLighting = {
    sun: new Vector3(-.86,1,-.23), daylight: 1, rays: .26, mistFloor: 0, mistCeiling: 6,
    bands: 5, ink: .87, wind: 1, lights: [], ...options.lighting,
  };
  const style = options.woodland;
  if (style !== undefined) {
    if (!style || typeof style !== 'object' || Array.isArray(style) || Object.keys(style).some(key => key !== 'brassHighlight')) {
      throw new TypeError('Expected woodland options with an optional brassHighlight');
    }
    if (options.surfaceRamp !== undefined || options.atmosphere !== undefined) {
      throw new TypeError('Woodland cannot be combined with a custom surfaceRamp or atmosphere');
    }
    if (style.brassHighlight !== undefined) validateBrassHighlight(style.brassHighlight);
  }
  const snapped = snapPixelView(view);
  const renderer = new WebGLRenderer({ antialias: false, alpha: false });
  const canvas = renderer.domElement;
  canvas.style.display = 'block';
  canvas.style.margin = 'auto';
  const scene = new Scene(), camera = new OrthographicCamera(), solar = new OrthographicCamera();
  const focus = new Vector3(), sunFocus = new Vector3();
  const phase = {value: 0}, wind = {value: 1}, solarPass = {value: false};
  const materials = new Set<ShaderMaterial>();
  const ramp = style ? woodlandRamp : options.surfaceRamp;
  const tagged = !!ramp;
  const pickPass = {value:false};
  const paint = pixelPainter(phase, wind, solarPass, materials, tagged, pickPass);
  const woodland = style && createWoodland(paint, style.brassHighlight ?? 1);
  const shift = new Vector2();
  const g = target(width+2, height+2, tagged ? 3 : 2, true);
  if (tagged) g.textures[2]!.format = RedFormat;
  const shadow = target(shadowSize, shadowSize, 1, true);
  const lit = target(g.width, g.height, 1, false);
  const {light, sheets, uniforms, update} = createLighting(g,shadow,phase,ramp,woodland?.atmosphere ?? options.atmosphere);
  const screen = new Mesh(new PlaneGeometry(2,2), light);
  screen.frustumCulled = false;
  const present = pixelOutput(lit, shift);
  const sunbeams = new InstancedMesh(new PlaneGeometry(1,1).rotateX(-Math.PI/2),sheets,layers);
  sunbeams.frustumCulled = false;
  sheets.blending = AdditiveBlending;
  const layer = new Matrix4();
  for (let i=0; i<layers; i++) sunbeams.setMatrixAt(i,layer.makeTranslation(0,(i+.5)/layers,0));
  renderer.autoClear = false;
  let disposed = false;
  function resize() {
    const ratio = Math.min(host.clientWidth / width, host.clientHeight / height);
    if (ratio <= 0) return;
    const scale = ratio * window.devicePixelRatio;
    renderer.setSize(Math.round(width*scale),Math.round(height*scale),false);
    canvas.style.width = `${width*ratio}px`;
    canvas.style.height = `${height*ratio}px`;
  }
  host.appendChild(canvas);
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();

  function render(time: number) {
    if (disposed) throw new Error('Pixel world has been disposed');
    update(lighting);
    woodland?.update();
    phase.value = time;
    wind.value = lighting.wind;
    const ppm = view.pixelsPerMetre;
    const w = g.width / ppm, h = g.height / ppm;
    const span = Math.max(w,h/Math.max(.12, Math.sin(view.elevation)));
    const radius = Math.max(32, span*1.7);
    snapPixelView(view, snapped);
    shift.set(snapped.offsetX, snapped.offsetY);
    focus.set(snapped.x, snapped.y, snapped.z);
    camera.rotation.set(-view.elevation, view.yaw, 0, 'YXZ');
    uniforms.toCamera.value.set(0,0,1).applyQuaternion(camera.quaternion);
    camera.position.copy(focus).addScaledVector(uniforms.toCamera.value,radius);
    frame(camera,w,h,radius);
    uniforms.toWorld.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);
    uniforms.ppm.value = ppm;
    uniforms.depthSpan.value = camera.far-camera.near;

    // Quantize the shadow window in the sun's own basis so a camera pan does not crawl across a static shadow.
    const sun = uniforms.sun.value, size = span*1.65, pitch = size/shadowSize;
    solar.rotation.set(-Math.asin(sun.y),Math.atan2(sun.x,sun.z),0,'YXZ');
    solar.position.set(0,0,0);
    solar.updateMatrixWorld();
    sunFocus.copy(focus).applyMatrix4(solar.matrixWorldInverse).divideScalar(pitch).round().multiplyScalar(pitch).applyMatrix4(solar.matrixWorld);
    solar.position.copy(sunFocus).addScaledVector(sun,radius);
    frame(solar,size,size,radius);
    uniforms.solarMatrix.value.multiplyMatrices(solar.projectionMatrix,solar.matrixWorldInverse);
    uniforms.bias.value = pitch*.86;
    solarPass.value = true;
    renderer.setRenderTarget(shadow);
    renderer.clear();
    renderer.render(scene,solar);
    solarPass.value = false;
    renderer.setRenderTarget(g);
    renderer.clear();
    renderer.render(scene,camera);
    renderer.setRenderTarget(lit);
    screen.material = light;
    renderer.render(screen,camera);
    if (lighting.rays>0 && lighting.mistCeiling>lighting.mistFloor) {
      sunbeams.position.set(focus.x,lighting.mistFloor,focus.z);
      sunbeams.scale.set(size,lighting.mistCeiling-lighting.mistFloor,size);
      sheets.uniforms.gain!.value = lighting.rays / layers * (.18+.82*lighting.daylight) * (1-.45*Math.abs(sun.dot(uniforms.toCamera.value)));
      renderer.render(sunbeams,camera);
    }
    renderer.setRenderTarget(null);
    screen.material = present;
    present.uniforms.exposure!.value = lighting.grade?.exposure ?? 1;
    present.uniforms.saturation!.value = lighting.grade?.saturation ?? 1;
    renderer.render(screen,camera);
  }

  function ray(clientX: number, clientY: number, out: Ray) {
    const box = canvas.getBoundingClientRect();
    const u = (clientX-box.left)/box.width, v = (box.bottom-clientY)/box.height;
    out.origin.set(2*(Math.floor(u*width+shift.x)+1.5)/g.width-1,
      2*(Math.floor(v*height+shift.y)+1.5)/g.height-1,-1).unproject(camera);
    camera.getWorldDirection(out.direction);
  }

  function pickLight(clientX: number, clientY: number) {
    const emitters = lighting.localLights?.emitters;
    if (disposed || !emitters?.size) return;
    const box = canvas.getBoundingClientRect();
    const u = (clientX-box.left)/box.width, v = (clientY-box.top)/box.height;
    if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) return;
    // Follow the actual presentation pixel centre through pixelOutput, including its guard band.
    const x = Math.floor((Math.floor(u*canvas.width)+.5)*width/canvas.width + shift.x) + 1;
    const y = Math.floor((canvas.height-Math.floor(v*canvas.height)-.5)*height/canvas.height + shift.y) + 1;
    const ids = Array.from(new Set(emitters.values()));
    if (ids.length > 254) throw new RangeError('At most 254 pickable fixtures per world');
    // Borrow base alpha for one scissored texel. The normal paint pass keeps skinning, cutouts,
    // wind, depth and instancing intact. No persistent attachment or extra per-frame pass.
    const saved = Array.from(materials, material => material.uniforms.ink!);
    const pixel = new Uint8Array(4);
    let index = 0;
    try {
      for (const material of materials) {
        const id = emitters.get(material);
        material.uniforms.ink = { value:id ? (ids.indexOf(id)+1)/255 : 0 };
      }
      pickPass.value = true;
      g.scissor.set(x,y,1,1);
      g.scissorTest = true;
      renderer.setRenderTarget(g);
      renderer.clear();
      renderer.render(scene,camera);
      renderer.readRenderTargetPixels(g,x,y,1,1,pixel);
      return ids[pixel[3]!-1];
    } finally {
      pickPass.value = false;
      for (const material of materials) material.uniforms.ink = saved[index++]!;
      g.scissorTest = false;
      g.scissor.set(0,0,g.width,g.height);
      renderer.setRenderTarget(null);
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    observer.disconnect();
    canvas.remove();
    const geometries = new Set<BufferGeometry>();
    scene.traverse(object => {
      if (object instanceof InstancedMesh) object.dispose();
      if (object instanceof Mesh) geometries.add(object.geometry);
      if (object instanceof SkinnedMesh) object.skeleton.dispose();
    });
    scene.clear();
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    woodland?.dispose();
    for (const owned of [g,shadow,lit,sunbeams,sunbeams.geometry,screen.geometry,light,sheets,present]) owned.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return {scene, view, lighting, canvas, paint, render, ray, pickLight, dispose, woodland: woodland?.controller};
}

import {
  AdditiveBlending, DepthTexture, InstancedMesh, Matrix4, Mesh, NearestFilter,
  OrthographicCamera, PlaneGeometry, RedFormat, RGBAFormat, Scene, SkinnedMesh, Vector2, Vector3,
  WebGLRenderer, WebGLRenderTarget, type BufferGeometry, type IUniform, type Ray, type ShaderMaterial, type Texture,
} from 'three';
import { createCoverage } from './brush/coverage';
import { snapPixelView, type PixelView } from './camera';
import { createDetail } from './detail';
import { createLighting, pixelOutput, type PixelAtmosphere, type PixelLighting } from './lighting';
import { pixelPainter, type PixelPaint } from './material';
import { applyPixelWorldLook, emberLook, validateBrassHighlight, validateWoodlandStyle } from './look';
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
  woodland?: { brassHighlight?: number; style?: 'ember' };
  /** Live 9-bit mask shared with brush materials. Their RGBA tags encode category, role, piece and fixture. */
  brush?: {value: number};
  /** Custom deferred GLSL for tagged surfaces. Enables an R8 attachment. */
  surfaceRamp?: string;
  /** Optional world-space sun transmission, indirect light and depth falloff. */
  atmosphere?: PixelAtmosphere;
  /** Optional rigid detail layer. Both scenes use tags 0–127. The high bit
   * identifies resolved samples in the shared lighting pass. */
  detail?: {
    /** GLSL float priority(int tag), relative to an empty sample of weight 1. */
    priority: string;
    /** GLSL vec3 detailFinish(int tag, vec3 lit, vec3 base, vec3 point, vec3 normal,
     * float direct, float edge, float occlusion, float emission), before halo and haze. */
    finish: string;
  };
}

export interface PixelWorld {
  readonly scene: Scene;
  /** Optional non-emitting scenery sampled at 3×3 within its projected bounds. */
  readonly detail?: Scene;
  readonly view: PixelView;
  readonly lighting: PixelLighting;
  readonly canvas: HTMLCanvasElement;
  readonly paint: PixelPaint;
  readonly woodland?: PixelWoodland;
  /** Scale the logical buffer and sampling grid on the next render. View units and framing stay at 1×. */
  setDensity(density: 1 | 2 | 3): void;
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
  return createWorldRenderer(options);
}

/** A landscape pass borrows the lit logical frame before upscaling. */
export interface LitFrame {
  renderer: WebGLRenderer;
  camera: OrthographicCamera;
  scene: Scene;
  lit: WebGLRenderTarget;
  uniforms: Record<string,IUniform>;
  mirrorPass: IUniform<boolean>;
}

// A woodland can acquire its landscape after the host has created the world.
// Keep the renderer and its attachments private to this package.
interface LandscapePass {
  /** The ordinary receiver remains available to raycasts between draws. */
  readonly receiver: Mesh | undefined;
  draw(frame: LitFrame): Texture;
  dispose(): void;
}
export const landscapePasses = new WeakMap<Scene, LandscapePass>();

export function createWorldRenderer(options: PixelWorldOptions, composite?: (frame: LitFrame) => Texture): PixelWorld {
  const { host, width = 480, height = 270, shadowSize = 1024, brush } = options;
  if (brush !== undefined && (!Number.isInteger(brush?.value) || brush.value < 0 || brush.value > 511)) {
    throw new RangeError('Expected a 9-bit brush mask');
  }
  if (![width,height,shadowSize].every(v => Number.isInteger(v) && v > 0)) throw new RangeError('Invalid pixel buffer dimensions');
  const view: PixelView = {x: 0, y: 1, z: 0, yaw: Math.PI/4, elevation: Math.PI/6, pixelsPerMetre: 20, ...options.view};
  const lighting: PixelLighting = {
    sun: new Vector3(-.86,1,-.23), daylight: 1, rays: .26, mistFloor: 0, mistCeiling: 6,
    bands: 5, ink: .87, wind: 1, lights: [],
  };
  const style = options.woodland;
  if (style !== undefined) {
    if (!style || typeof style !== 'object' || Array.isArray(style) || Object.keys(style).some(key => key !== 'brassHighlight' && key !== 'style')) {
      throw new TypeError('Expected woodland options with optional brassHighlight and style');
    }
    validateWoodlandStyle(style.style);
    if (options.surfaceRamp !== undefined || options.atmosphere !== undefined) {
      throw new TypeError('Woodland cannot be combined with a custom surfaceRamp or atmosphere');
    }
    if (style.brassHighlight !== undefined) validateBrassHighlight(style.brassHighlight);
  }
  let ember = style?.style === 'ember';
  if (ember) applyPixelWorldLook(lighting, emberLook);
  Object.assign(lighting, options.lighting);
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
  const tagged = !!ramp || !!options.detail || !!brush;
  const pickPass = {value:false}, mirrorPass = {value:false};
  const paint = pixelPainter(phase, wind, solarPass, materials, tagged, pickPass, mirrorPass);
  const woodland = style && createWoodland(paint, style.brassHighlight ?? 1, style.style);
  const shift = new Vector2();
  const g = target(width+2, height+2, tagged ? 3 : 2, true);
  if (tagged) g.textures[2]!.format = RedFormat;
  if (brush) g.textures[2]!.format = RGBAFormat;
  const coverage = brush && createCoverage(g,target,brush);
  let detail: ReturnType<typeof createDetail> | undefined;
  if (options.detail) {
    const samples = target(1,1,3,true);
    samples.textures[2]!.format = RedFormat;
    detail = createDetail(samples,g,options.detail.priority);
  }
  const shadow = target(shadowSize, shadowSize, 1, true);
  const lit = target(g.width, g.height, 1, false);
  const {light, sheets, uniforms, update, setEmber} = createLighting(g,shadow,phase,ramp,woodland?.atmosphere ?? options.atmosphere,options.detail?.finish,ember,brush);
  const screen = new Mesh(new PlaneGeometry(2,2), light);
  screen.frustumCulled = false;
  const present = pixelOutput(lit, shift, ember);
  const input = (composite || woodland) && {renderer,camera,scene,lit,uniforms,mirrorPass};
  // Pre-Ember gallery build hook: const present = pixelOutput(lit, shift);
  const sunbeams = new InstancedMesh(new PlaneGeometry(1,1).rotateX(-Math.PI/2),sheets,layers);
  sunbeams.frustumCulled = false;
  sheets.blending = AdditiveBlending;
  const layer = new Matrix4();
  for (let i=0; i<layers; i++) sunbeams.setMatrixAt(i,layer.makeTranslation(0,(i+.5)/layers,0));
  renderer.autoClear = false;
  let disposed = false;
  let density: 1 | 2 | 3 = 1;
  function setDensity(value: 1 | 2 | 3) {
    if (disposed) throw new Error('Pixel world has been disposed');
    if (value !== 1 && value !== 2 && value !== 3) throw new RangeError('Pixel density must be 1, 2 or 3');
    // Keep the last rendered camera, buffers and picks coherent until the next draw.
    density = value;
  }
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

  function drawSurfaces(time: number) {
    phase.value = time;
    wind.value = lighting.wind;
    solarPass.value = true;
    renderer.setRenderTarget(shadow);
    renderer.clear();
    renderer.render(scene,solar);
    if (detail) renderer.render(detail.scene,solar);
    solarPass.value = false;
    if (coverage?.draw(renderer,scene,camera,screen)) {
      detail?.draw(renderer,camera);
      return;
    }
    renderer.setRenderTarget(g);
    renderer.clear();
    renderer.render(scene,camera);
    detail?.draw(renderer,camera);
  }

  function render(time: number) {
    if (disposed) throw new Error('Pixel world has been disposed');
    const painting = woodland && landscapePasses.get(scene);
    const receiver = painting?.receiver;
    if (!receiver) return drawFrame(time,painting);
    receiver.visible = false;
    try { drawFrame(time,painting); }
    finally { receiver.visible = true; }
  }

  function drawFrame(time: number, painting?: LandscapePass) {
    update(lighting);
    woodland?.update();
    const useEmber = woodland?.controller.style === 'ember';
    if (useEmber !== ember) {
      setEmber(useEmber,present);
      ember = useEmber;
    }
    const ppm = view.pixelsPerMetre * density;
    snapPixelView(view, snapped, ppm);
    if (g.width !== width*density+2) {
      g.setSize(width*density+2,height*density+2);
      lit.setSize(g.width,g.height);
      coverage?.resize();
      uniforms.texel.value.set(1/g.width,1/g.height);
      sheets.uniforms.resolution!.value.set(g.width,g.height);
      present.uniforms.size!.value.set(g.width,g.height);
    }
    const w = g.width / ppm, h = g.height / ppm;
    const span = Math.max(w,h/Math.max(.12, Math.sin(view.elevation)));
    const radius = Math.max(32, span*1.7);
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
    drawSurfaces(time);
    renderer.setRenderTarget(lit);
    screen.material = light;
    renderer.render(screen,camera);
    if (lighting.rays>0 && lighting.mistCeiling>lighting.mistFloor) {
      sunbeams.position.set(focus.x,lighting.mistFloor,focus.z);
      sunbeams.scale.set(size,lighting.mistCeiling-lighting.mistFloor,size);
      const cosine = sun.dot(uniforms.toCamera.value);
      const scatter = ember ? .58 + 2.4 * Math.max(0, -cosine) ** 3 : 1 - .45 * Math.abs(cosine);
      sheets.uniforms.gain!.value = lighting.rays / layers * (.18+.82*lighting.daylight) * scatter;
      renderer.render(sunbeams,camera);
    }
    if (input) present.uniforms.frame!.value = composite ? composite(input) : painting ? painting.draw(input) : lit.texture;
    renderer.setRenderTarget(null);
    screen.material = present;
    present.uniforms.exposure!.value = lighting.grade?.exposure ?? 1;
    present.uniforms.saturation!.value = lighting.grade?.saturation ?? 1;
    renderer.render(screen,camera);
  }

  // Follow the actual presentation pixel centre through pixelOutput, including its guard band.
  const cell = new Vector2();
  function displayedCell(clientX: number, clientY: number) {
    const box = canvas.getBoundingClientRect();
    const u = (clientX-box.left)/box.width, v = (clientY-box.top)/box.height;
    cell.x = Math.floor((Math.floor(u*canvas.width)+.5)*(g.width-2)/canvas.width + shift.x) + 1;
    cell.y = Math.floor((canvas.height-Math.floor(v*canvas.height)-.5)*(g.height-2)/canvas.height + shift.y) + 1;
    return u >= 0 && u < 1 && v >= 0 && v < 1;
  }

  function ray(clientX: number, clientY: number, out: Ray) {
    displayedCell(clientX,clientY);
    out.origin.set(2*(cell.x+.5)/g.width-1,2*(cell.y+.5)/g.height-1,-1).unproject(camera);
    camera.getWorldDirection(out.direction);
  }

  function pickLight(clientX: number, clientY: number) {
    const emitters = lighting.localLights?.emitters;
    if (disposed || !emitters?.size || !displayedCell(clientX,clientY)) return;
    const {x,y} = cell;
    const ids = Array.from(new Set(emitters.values()));
    if (ids.length > 254) throw new RangeError('At most 254 pickable fixtures per world');
    // A brush may have selected a different piece from the central ray.
    if (coverage && emitters.keys().next().value?.uniforms.fixtureNumber) return ids[coverage.pick(renderer,x,y)-1];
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
      detail?.composite(renderer,camera,true);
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
    landscapePasses.get(scene)?.dispose();
    const geometries = new Set<BufferGeometry>();
    for (const layer of detail ? [scene,detail.scene] : [scene]) {
      layer.traverse(object => {
        if (object instanceof InstancedMesh) object.dispose();
        if (object instanceof Mesh) geometries.add(object.geometry);
        if (object instanceof SkinnedMesh) object.skeleton.dispose();
      });
      layer.clear();
    }
    coverage?.dispose();
    detail?.dispose();
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    woodland?.dispose();
    for (const owned of [g,shadow,lit,sunbeams,sunbeams.geometry,screen.geometry,light,sheets,present]) owned.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return {scene, detail:detail?.scene, view, lighting, canvas, paint, setDensity, render, ray, pickLight, dispose, woodland: woodland?.controller};
}

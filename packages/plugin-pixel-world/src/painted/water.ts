import {
  Mesh, NearestFilter, OrthographicCamera, PlaneGeometry, RedFormat, ShaderMaterial,
  WebGLRenderTarget, type IUniform, type Object3D,
} from 'three';
import type { LitFrame } from '../world';
import { waterShader } from './waterShader';

export interface WaterLook {
  mirror: boolean;
  refraction: boolean;
  ripples: boolean;
  contact: boolean;
}

const nearest = {minFilter:NearestFilter,magFilter:NearestFilter};

export class WaterPass {
  look: WaterLook = {mirror:true,refraction:true,ripples:true,contact:true};
  private readonly camera = new OrthographicCamera();
  private readonly reflected = new WebGLRenderTarget(1,1,{...nearest,count:3});
  private readonly resolved = new WebGLRenderTarget(1,1,{...nearest,depthBuffer:false});
  private readonly panel = new Mesh(new PlaneGeometry(2,2),new ShaderMaterial({
    vertexShader:`varying vec2 at;
      void main() { at=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader:waterShader,depthTest:false,depthWrite:false,
  }));

  private readonly hidden: Object3D[] = [];

  constructor(pond: Record<string,IUniform>, shader = waterShader, extra?: Record<string,IUniform>,
    private readonly exclude: readonly Object3D[] = []) {
    const {textures} = this.reflected;
    textures[2]!.format = RedFormat;
    this.panel.frustumCulled = false;
    // A and B read the same contact queue even when paused or switching views.
    this.panel.material.fragmentShader = shader;
    this.panel.material.uniforms = {
      ...pond, ...extra,
      mirrorBase:{value:textures[0]},mirrorNormal:{value:textures[1]},mirrorTag:{value:textures[2]},
      mirror:{value:false},refraction:{value:false},ripples:{value:false},contact:{value:false},
    };
  }

  draw({renderer,scene,camera,lit,uniforms,mirrorPass}: LitFrame) {
    const {reflected,resolved,panel,look} = this;
    const inputs = panel.material.uniforms;
    if (!inputs.picture) Object.assign(inputs,uniforms,{picture:{value:lit.texture}});
    inputs.mirror!.value = look.mirror;
    inputs.refraction!.value = look.refraction;
    inputs.ripples!.value = look.ripples;
    inputs.contact!.value = look.contact;
    if (look.mirror) {
      const eye = this.camera;
      eye.copy(camera,false);
      const level = inputs.pondLevel!.value;
      eye.position.y = 2*level-camera.position.y;
      eye.rotation.set(-camera.rotation.x,camera.rotation.y,0,'YXZ');
      eye.updateMatrixWorld();
      // For this orthographic camera Y increases along every ray. Use world
      // height as clip depth, preserving XY and rejecting the submerged bed.
      const m = eye.projectionMatrix.elements, v = eye.matrixWorld.elements;
      // A fixed 16 m vertical slab keeps the depth order of nearly touching
      // boards and branches stable as the orthographic view zooms.
      const halfSpan = 8;
      m[2] = v[1]/halfSpan; m[6] = v[5]/halfSpan; m[10] = v[9]/halfSpan; m[14] = (v[13]-level-.001)/halfSpan-1;
      eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
      reflected.setSize(lit.width,lit.height);
      renderer.setRenderTarget(reflected);
      renderer.clear();
      mirrorPass.value = true;
      try {
        for (const node of this.exclude) {
          if (!node.visible) continue;
          this.hidden.push(node);
          node.visible = false;
        }
        renderer.render(scene,eye);
      } finally {
        for (const node of this.hidden) node.visible = true;
        this.hidden.length = 0;
        mirrorPass.value = false;
      }
    }
    resolved.setSize(lit.width,lit.height);
    renderer.setRenderTarget(resolved);
    renderer.render(panel,camera);
    return resolved.texture;
  }

  dispose() {
    this.panel.geometry.dispose();
    this.panel.material.dispose();
    this.reflected.dispose();
    this.resolved.dispose();
  }
}

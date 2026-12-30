import { Box3, GLSL3, Matrix4, Mesh, PlaneGeometry, Scene, ShaderMaterial, Vector2, Vector4,
  type OrthographicCamera, type WebGLRenderer, type WebGLRenderTarget } from 'three';

// A sample contributes its whole surface (including depth), never a blend of
// the foreground's normal and the background's albedo. Empty space also votes.
const resolve = (priority:string) => /* glsl */ `
  uniform sampler2D pigment, direction, roles;
  uniform highp sampler2D depths;
  uniform vec4 crop;
  uniform bool picking;
  layout(location=0) out vec4 base;
  layout(location=1) out vec4 normal;
  layout(location=2) out vec4 category;
  ${priority}
  ivec2 cell(int i) { return ivec2(i%3,i/3); }
  float weight(int i) { return i==4 ? 1.6 : (i%2==1 ? 1. : .78); }
  void main() {
    ivec2 origin = 3*(ivec2(gl_FragCoord.xy)-ivec2(crop.xy));
    int tags[9];
    bool uniformRole=true;
    for(int i=0;i<9;i++) {
      ivec2 q=origin+cell(i);
      int role=int(texelFetch(roles,q,0).r*255.+.5);
      tags[i]=role==0 && texelFetch(depths,q,0).r>=1. ? -1 : role;
      if(i>0 && tags[i]!=tags[0]) uniformRole=false;
    }
    int pick=4;
    if(!uniformRole) {
      float best=-1.;
      for(int i=0;i<9;i++) {
        int role=tags[i];
        float coverage=0.;
        for(int j=0;j<9;j++) if(tags[j]==role) coverage+=weight(j);
        float score=coverage*(role<0 ? 1. : priority(role))+.12*weight(i);
        if(score>best) { pick=i; best=score; }
      }
    }
    if(tags[pick]<0) discard;
    ivec2 q=origin+cell(pick);
    gl_FragDepth=texelFetch(depths,q,0).r;
    base=texelFetch(pigment,q,0);
    if(picking) base.a=0.;
    normal=texelFetch(direction,q,0);
    // The optional brush attachment also carries piece and fixture IDs. Detail is non-emitting.
    category=vec4(float(128+tags[pick])/255.,0.,0.,0.);
  }`;

/** The layer holds non-emitting, rigid meshes. Reuse the same projected crop
 * for the visible scene and the single-texel lamp pick until the next draw. */
export function createDetail(samples:WebGLRenderTarget, frame:WebGLRenderTarget, priority:string) {
  const scene=new Scene(), box=new Box3(), clip=new Matrix4(), crop=new Vector4();
  const picking={value:false};
  const resolution=new Vector2();
  const material=new ShaderMaterial({
    glslVersion:GLSL3,
    uniforms:{crop:{value:crop},resolution:{value:resolution},picking,pigment:{value:samples.textures[0]},direction:{value:samples.textures[1]},
      roles:{value:samples.textures[2]},depths:{value:samples.depthTexture}},
    vertexShader: /* glsl */ `
      uniform vec4 crop;
      uniform vec2 resolution;
      void main(){
        vec2 pixel=crop.xy+uv*crop.zw;
        gl_Position=vec4(pixel*2./resolution-1.,0.,1.);
      }`,
    fragmentShader:resolve(priority),
  });
  const quad=new Mesh(new PlaneGeometry(2,2),material);
  quad.frustumCulled=false;
  let visible=false;
  function composite(renderer:WebGLRenderer, camera:OrthographicCamera, pick:boolean) {
    if(!visible) return;
    picking.value=pick;
    renderer.render(quad,camera);
  }
  function draw(renderer:WebGLRenderer, camera:OrthographicCamera) {
    visible=false;
    box.setFromObject(scene);
    if(box.isEmpty()) return;
    box.applyMatrix4(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const x=Math.max(0,Math.floor((box.min.x+1)*frame.width/2));
    const y=Math.max(0,Math.floor((box.min.y+1)*frame.height/2));
    const w=Math.min(frame.width,Math.ceil((box.max.x+1)*frame.width/2))-x;
    const h=Math.min(frame.height,Math.ceil((box.max.y+1)*frame.height/2))-y;
    if(w<=0 || h<=0 || box.min.z>1 || box.max.z< -1) return;
    visible=true;
    crop.set(x,y,w,h);
    resolution.set(frame.width,frame.height);
    // Grow in tiles. Rotating or zooming must not reallocate on every frame.
    if(w*3>samples.width || h*3>samples.height) {
      samples.setSize(Math.max(samples.width,Math.ceil(w*3/128)*128),Math.max(samples.height,Math.ceil(h*3/128)*128));
    }
    samples.viewport.set(-3*x,-3*y,3*frame.width,3*frame.height);
    samples.scissor.set(0,0,w*3,h*3);
    samples.scissorTest=true;
    renderer.setRenderTarget(samples);
    renderer.clear();
    renderer.render(scene,camera);
    renderer.setRenderTarget(frame);
    composite(renderer,camera,false);
  }
  function dispose() {
    quad.geometry.dispose();
    material.dispose();
    samples.dispose();
  }
  return {scene,draw,composite,dispose};
}

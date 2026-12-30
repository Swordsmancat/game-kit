import {
  BufferGeometry, Camera, HalfFloatType, Matrix4, Mesh, NearestFilter,
  PlaneGeometry, Points, ShaderMaterial, Vector2, WebGLRenderer, WebGLRenderTarget,
} from 'three';

export const screenVertex=`void main(){ gl_Position=vec4(position.xy,0.,1.); }`;

// Separable kernels from environment/reflections.py Echo._field. The axes
// of the original row-major image run right and DOWN, unlike GL texels.
function gaussian(sigma:number) {
  const radius=Math.round(4*sigma);
  const g=Array.from({length:radius+1},(_,i)=>Math.exp(-.5*(i/sigma)**2));
  const sum=2*g.reduce((a,b)=>a+b)-1;
  return g.map(w=>w/sum);
}
function blur(horizontal:boolean) {
  const kernels=[gaussian(1.5*(horizontal?.53:1.3)),gaussian(1.5*(horizontal?3.31:8.5)),gaussian(24*.479)];
  const radius=Math.max(...kernels.map(g=>g.length))-1;
  const weights=Array.from({length:radius+1},(_,i)=>`vec3(${kernels.map(g=>(g[i]??0).toFixed(10))})`);
  return `
    uniform sampler2D field;
    void main() {
      const vec3 kernel[${radius+1}]=vec3[${radius+1}](${weights});
      ivec2 p=ivec2(gl_FragCoord.xy);
      ivec2 last=textureSize(field,0)-1;
      vec4 center=texelFetch(field,p,0);
      vec3 total=center.rgb*kernel[0];
      for(int i=1;i<=${radius};i++) {
        ivec2 d=${horizontal?'ivec2(i,0)':'ivec2(0,i)'};
        total+=kernel[i]*(texelFetch(field,min(p+d,last),0).rgb+texelFetch(field,max(p-d,ivec2(0)),0).rgb);
      }
      gl_FragColor=vec4(total,center.a);
    }`;
}

export function createEcho(renderer:WebGLRenderer,plate:WebGLRenderTarget,toWorld:Matrix4) {
  const {width,height}=plate;
  function field() {
    return new WebGLRenderTarget(width,height,{depthBuffer:false,minFilter:NearestFilter,magFilter:NearestFilter,
      ...(renderer.extensions.has('EXT_color_buffer_float') ? {type:HalfFloatType} : {})});
  }
  const a=field(), b=field();
  const plateColor={value:plate.texture};
  const scatter=new ShaderMaterial({
    uniforms:{plate:plateColor, depths:{value:plate.depthTexture}, toWorld:{value:toWorld},
      extent:{value:new Vector2(width,height)}, rise:{value:0}},
    depthTest:false,depthWrite:false,
    vertexShader:`
      uniform highp sampler2D plate,depths;
      uniform mat4 toWorld;
      uniform vec2 extent;
      uniform float rise;
      void main(){
        int width=int(extent.x);
        ivec2 p=ivec2(gl_VertexID%width,gl_VertexID/width);
        gl_PointSize=1.;
        if(texelFetch(plate,p,0).a<.99){ gl_Position=vec4(2.,2.,0.,1.); return; }
        vec2 xy=(vec2(p)+.5)/extent*2.-1.;
        vec3 pos=(toWorld*vec4(xy,texelFetch(depths,p,0).r*2.-1.,1.)).xyz;
        float shift=roundEven(2.08*24.*min(2.61,pos.y*rise));
        gl_Position=vec4(xy-vec2(0.,2.*shift/extent.y),0.,1.);
      }`,fragmentShader:'void main(){ gl_FragColor=vec4(1.); }',
  });
  // A vertex per source texel. The position itself is reconstructed from the
  // depth buffer, so an opaque rib cuts the luminous silhouette before scatter.
  const grid=new BufferGeometry();
  grid.setDrawRange(0,width*height);
  const marks=new Points(grid,scatter);
  marks.frustumCulled=false;
  function pass(src:WebGLRenderTarget,fragmentShader:string) {
    return new ShaderMaterial({uniforms:{field:{value:src.texture},plate:plateColor},
      vertexShader:screenVertex,fragmentShader,depthTest:false,depthWrite:false});
  }
  const enlarge=pass(a,`
    uniform sampler2D field,plate;
    void main(){
      ivec2 p=ivec2(gl_FragCoord.xy);
      float core=0., streak=0.;
      // Compose the two rectangular maxima (3x4, then 3x20).
      for(int y=-10;y<=12;y++) for(int x=-2;x<=2;x++) {
        float s=texelFetch(field,clamp(p+ivec2(x,y),ivec2(0),textureSize(field,0)-1),0).r;
        streak=max(streak,s);
        if(abs(x)<=1 && y>=-1 && y<=2) core=max(core,s);
      }
      gl_FragColor=vec4(core,streak,step(.99,texelFetch(plate,p,0).a),streak);
    }`);
  const horizontal=pass(b,blur(true)), vertical=pass(a,blur(false));
  const quad=new Mesh(new PlaneGeometry(2,2),enlarge);
  quad.frustumCulled=false;
  function draw(rise:number) {
    scatter.uniforms.rise!.value=rise;
    renderer.setRenderTarget(a);
    renderer.clear();
    renderer.render(marks,camera);
    for(const material of [enlarge,horizontal,vertical]) {
      quad.material=material;
      renderer.setRenderTarget(material===horizontal?a:b);
      renderer.render(quad,camera);
    }
  }
  function dispose() {
    for(const item of [a,b,grid,scatter,enlarge,horizontal,vertical,quad.geometry]) item.dispose();
  }
  const camera=new Camera();
  return {draw,dispose,texture:b.texture};
}

import { DataTexture, GLSL3, Mesh, PlaneGeometry, ShaderMaterial, Vector3, type Camera, type Scene, type Texture, type Vector4 } from 'three';
import { createFrame, createFx, clearFrame } from '@game-kit/plugin-pixelfx/pure';
import { splash } from '@game-kit/plugin-pixelfx/fx/water';

// Bake the first third of the existing splash in memory once, then play a small
// crown for each actual footfall. The long wake is projected onto the stream.
export function spray(scene:Scene,depth:Texture,steps:Vector4[],anchor:Vector3){
  const fx=createFx(splash,{stone:false,x:88,y:78});
  const frame=createFrame(176,100), columns=12;
  const atlas=new Uint8Array(176*100*columns*4);
  for(let i=0;i<columns;i++){
    fx.update(i===0?.16:1/30);fx.draw(clearFrame(frame));
    const src=new Uint8Array(frame.color.buffer);
    for(let y=0;y<100;y++){
      const start=(y*176)*4;
      atlas.set(src.subarray(start,start+704),(y*columns+i)*704);
    }
  }
  const sheet=new DataTexture(atlas,176*columns,100);sheet.needsUpdate=true;
  const quad=new PlaneGeometry(.82,.46).translate(0,.1288,0);
  const vertexShader=`out vec2 tc;void main(){tc=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
  const clip=`in vec2 tc;out vec4 frag;uniform sampler2D depthMap;
  bool hidden(){return gl_FragCoord.z>texelFetch(depthMap,ivec2(gl_FragCoord.xy),0).r+.000003;}`;
  const meshes=steps.map(()=>{
    const mat=new ShaderMaterial({glslVersion:GLSL3,depthWrite:false,depthTest:false,transparent:true,vertexShader,
      uniforms:{depthMap:{value:depth},sheet:{value:sheet},index:{value:0}},
      fragmentShader:clip+`uniform sampler2D sheet;uniform float index;
        void main(){
          if(hidden())discard;
          vec4 c=texture(sheet,vec2((tc.x+index)/12.,1.-tc.y));
          frag=vec4(mix(c.rgb,vec3(.89,.84,.68),.61),c.a*(1.-smoothstep(5.,12.,index))*.84);
        }`});
    const m=new Mesh(quad,mat);scene.add(m);return m;
  });
  const clock={value:0},night={value:0};
  const plume=new Mesh(new PlaneGeometry(2.5,3.8).translate(.38,1.91,0),new ShaderMaterial({
    glslVersion:GLSL3,depthWrite:false,depthTest:false,transparent:true,vertexShader,
    uniforms:{depthMap:{value:depth},clock,night},fragmentShader:clip+/* glsl */ `
      uniform float clock,night;
      float hash(vec2 p){vec3 a=fract(p.xyx*vec3(.1031,.11369,.13787));a+=dot(a,a.yzx+19.19);return fract((a.x+a.y)*a.z);}
      float noise(vec2 p){
        vec2 b=floor(p),t=fract(p);t=t*t*(3.-2.*t);
        return mix(mix(hash(b),hash(b+vec2(1,0)),t.x),mix(hash(b+vec2(0,1)),hash(b+1.),t.x),t.y);
      }
      void main(){
        if(hidden())discard;
        float y=tc.y, t=clock*.54, width=.036+.27*y;
        float x=tc.x-.348-.28*y*y-.12*y*sin(11.*y-t*2.5)-.048*sin(y*19.-t*4.);
        vec2 q=vec2(x*9.,y*10.-t*2.9);
        float wisps=noise(q)+.5*noise(q*2.5)+.14*noise(q*6.);
        float opacity=smoothstep(.15,1.08,wisps-abs(x)/width*.59)*smoothstep(.10,.28,y)*(1.-smoothstep(.52,.96,y));
        vec3 smoke=mix(vec3(1.13,.71,.36),vec3(.67,.625,.616),smoothstep(.15,.51,y));
        frag=vec4(smoke*(1.-night*.17),opacity*.39);
      }`,
  }));
  plume.position.copy(anchor);plume.renderOrder=-1;scene.add(plume);
  return (time:number,camera:Camera,lit:boolean,dusk:number)=>{
    for(let i=0;i<steps.length;i++){
      const wave=steps[i]!,mesh=meshes[i]!,age=time-wave.z;
      mesh.visible=age>=0&&age<.38;
      if(mesh.visible){
        mesh.position.set(wave.x,.016,wave.y);mesh.quaternion.copy(camera.quaternion);
        mesh.scale.setScalar(wave.w===0?.42:1);
        mesh.material.uniforms.index!.value=Math.floor(age*30);
      }
    }
    plume.visible=lit;plume.quaternion.copy(camera.quaternion);clock.value=time;night.value=dusk;
  };
}

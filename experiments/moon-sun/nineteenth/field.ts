import { ShaderMaterial } from 'three';
import { splice } from '../eleventh/study';

// Branch before the individual light thresholds. Keep the real shadow map,
// weather, material response and emitter occlusion shared with the reference.
export function fieldShader(light:ShaderMaterial) {
  let source=splice(light.fragmentShader,'float cut(float v){ return floor(v*bands+.5)/bands; }',`
    uniform int probe;
    uniform bool continuous;
    layout(location=1) out vec4 accents;
    float cut(float v){return continuous ? v : floor(v*bands+.5)/bands;}`);
  source=splice(source,'float z = texture2D(depths,at).r;',`
    float z = texture2D(depths,at).r;
    accents=vec4(0.);
    if(probe==1) { gl_FragColor=vec4(texture2D(surfaces,at).rgb,1.); return; }
    if(probe==2) { gl_FragColor=vec4(vec3(clamp(.5+(.5-z)*depthSpan/24.,0.,1.)),1.);return; }
    if(probe==3) { gl_FragColor=vec4(texture2D(normals,at).rgb,1.);return; }`);
  source=splice(source,'vec3 rim = mix',`
    accents=vec4(halo,direct);
    if(probe==4) {gl_FragColor=vec4(edge,crease,occlusion/.17,1.); return;}
    if(probe==5) {gl_FragColor=vec4(mix(rgb,base.rgb,norm.a),1.);return;}
    if(probe==6) {gl_FragColor=vec4(rgb,edge);return;}
    vec3 rim = mix`);
  return new ShaderMaterial({vertexShader:light.vertexShader,fragmentShader:source,defines:light.defines,
    uniforms:{...light.uniforms,probe:{value:0},continuous:{value:true}},depthTest:false,depthWrite:false});
}

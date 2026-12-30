import { Mesh, ShaderMaterial } from 'three';
import type { createPondWorld } from '../../../packages/plugin-pixel-world/example/pond';
import { mask, splice } from '../eleventh/study';

function rain(material:ShaderMaterial) {
  material.uniforms.brushMask=mask;
  material.vertexShader='out vec2 dropUV;\n'+splice(material.vertexShader,'dropPoint=p;',`dropPoint=p;
  dropUV=position.xy;`);
  const pigment='base=vec4(vec3(.69,.87,1.)*strength,0.);';
  const shader=splice(material.fragmentShader,'void main(){',`uniform int brushMask;
in vec2 dropUV;
void main(){
  float width=abs(dFdx(dropUV.x));`);
  material.fragmentShader=splice(shader,pigment,`if((brushMask & 8192)!=0) {
    // Cut inside the existing quad. A heavier drop ends in a two-pixel nib.
    float nib=1.+step(.53,strength)*step(dropUV.y,-.27);
    float x=dropUV.x/max(.00001,width);
    if(x<-.5*nib || x>=.5*nib) discard;
    float ink=.16+.13*step(.23,strength)+.15*step(.37,strength)+.17*step(.51,strength)+.17*step(.68,strength);
    base=vec4(vec3(.69,.87,1.)*ink,0.);
  } else ${pigment}`);
}

function pond(shader:string) {
  // Differentiate the continuous pond coordinates before tile selection and
  // early returns. Project each pixel onto the moving ring's radial normal.
  const start='float rings(vec2 p,float strength) {';
  shader=splice(shader,start,start+`
  vec2 px=dFdx(p), py=dFdy(p);`);
  const outer='float outer=1.-smoothstep(.012,.047,abs(edge));';
  shader=splice(shader,outer,`if((studyMask & 8192)!=0) {
    vec2 radial=(p-at)/max(.00001,r);
    float unit=max(.00001,length(vec2(dot(px,radial),dot(py,radial))));
    float angle=6.2831853*cell(seed+6.);
    float side=dot(radial,vec2(cos(angle),sin(angle)));
    float bright=step(.64,side);
    float arc=step(-.78,side)*step(abs(edge),unit*(.56+.37*bright));
    float echo=step(.16,age)*step(side,.12)*step(abs(edge+.113),.53*unit);
    float splash=step(age,.1)*step(r,unit);
    float fade=.29*step(age,.93)+.32*step(age,.62)+.39*step(age,.27);
    return max(splash,max(.39*echo,arc*(.64+.36*bright)))*fade*(.66+.34*step(.48,cell(seed+6.)));
  }
  ${outer}`);
  const sky='c+=pondSky*((.19+.30*seed)*line+.22*wake);';
  shader=splice(shader,sky,`if((studyMask & 8192)!=0) {
    float accent=step(.73,seed)*step(.58,cycle);
    float stroke=step(abs(along),row*(.5+.49*accent))*step(abs(across),reach);
    c+=pondSky*((.24+.16*step(.42,seed)+.13*accent)*stroke+.22*wake);
  } else ${sky}`);
  const reflection='c+=lamp*(.18+.79*steps/max(.001,l))*(.58+.42*step(-.29,curl));';
  return splice(shader,reflection,`if((studyMask & 8192)!=0) {
      float stripe=max(line,wake)*step(.105,l);
      c+=lamp*((steps+.17*stripe)/max(.001,l))*(.58+.42*step(-.29,curl));
    } else ${reflection}`);
}

function wetStone(shader:string) {
  const start='vec3 p=restPoint;';
  shader=splice(shader,start,start+`
  float wetPixel=length(vec2(dFdx(p.z),dFdy(p.z)));`);
  const shine='vec3 shine=glaze*(.56+.2*puddle+.21*glint);';
  return splice(shader,shine,`if((brushMask & 8192)!=0) {
      // Short strokes on the existing wet patches. The centre of each row
      // stays fixed in world space as the render density changes.
      float row=abs(fract(p.z*11.2)-.5)/max(.00001,wetPixel*11.2);
      float patchInk=step(.54,film)*step(.55,crest);
      glint=patchInk*step(row,.54+.44*step(.78,crest));
      float peak=max(gleam.r,max(gleam.g,gleam.b));
      float band=.08*step(.055,peak)+.15*step(.16,peak)+.28*step(.36,peak)+.42*step(.72,peak);
      gleam*=band/max(.001,peak)*step(.35,puddle)*(.58+.63*glint);
    }
    ${shine}`);
}

export function prepareStrokes({world}:ReturnType<typeof createPondWorld>) {
  const seen=new Set<ShaderMaterial>();
  world.scene.traverse(node=>{
    if(!(node instanceof Mesh) || !(node.material instanceof ShaderMaterial)) return;
    const mat=node.material;
    if(!mat.uniforms.pondMap || seen.has(mat)) return;
    seen.add(mat);
    if(mat.uniforms.rainRange) rain(mat);
    else mat.fragmentShader=mat.defines.WATER ? pond(mat.fragmentShader) : wetStone(mat.fragmentShader);
  });
}

export function styleStrokes(light:ShaderMaterial) {
  const panel='return mix(c,panel,gain*(1.-smoothstep(.59,.94,l)));';
  let shader=splice(light.fragmentShader,panel,`if((studyMask & 8192)!=0 && l>.59) {
    float highlight=.64+.11*step(.70,l)+.12*step(.81,l)+.12*step(.93,l);
    return c*(mix(l,highlight,.74)/l);
  }
  ${panel}`);
  // Keep the one-texel inward rim on its owning piece. At diagonal turns
  // accept a continuation one cell farther inside the same silhouette.
  const support='if(!prev && !next) continue;';
  shader=splice(shader,support,`if((studyMask & 8192)!=0 && !prev && !next) {
      prev=paperAt(at-t)==other && paperAt(at-t-d*texel)==piece;
      next=paperAt(at+t)==other && paperAt(at+t-d*texel)==piece;
    }
    ${support}`);
  const edge='c=mix(c,midnight,dark*weight*(1.-smoothstep(.47,.83,valueOf(c))));';
  light.fragmentShader=splice(shader,edge,`if((studyMask & 8192)!=0) {
    float l=valueOf(c);
    vec3 ink=mix(midnight,c*.48,step(.32,l));
    vec3 chalk=mix(lip,c,.28+.46*step(.52,l));
    float shadow=step(.5,dark)*(1.-step(.69,l));
    float glint=step(.5,lit)*(1.-shadow)*step(l,.78);
    c=mix(c,ink,shadow*weight);
    return mix(c,chalk,glint*(metal?.62:.36));
  }
  ${edge}`);
}

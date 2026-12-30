import { DataTexture } from 'three';

// Representative RGB swatches from the twelfth F72 night and sun captures.
// The rows span shadow -> local light. Keep wet slate distinct from lit brass
// and the pool's indigo shadows distinct from the dark faces of the leaves.
const ramps=[
  '090e1c 11182c 1a2035 283044 333546 3d404e 4b5363 596474 6e7381 878692 9fa2a6 bcc0be d4d5c6 efeace',
  '231d30 342736 433746 564b54 685552 776663 856b60 88796f 9c8a77 af9b7e c6b291 d9c5a1 e4dba9 f8edb8',
  '060b15 0d1425 0c1c30 0f2436 1b3048 183c50 234858 2e5965 386b74 418486 5e9a99 72b1a4 99caba c0e3c2',
  '10202a 182e32 213a36 22463b 295d4a 366e55 427c5e 488c65 52966b 66aa88 88bc74 97d790 b8e69e d9f8ae',
  '193131 233d3a 304f4a 385f52 4d7061 637d5a 7a9657 91a858 a9bf5e b8cd66 cad975 dce786 eef48c fffbb3',
  '081634 0d1e3b 10224a 142c52 203662 1c4165 244f75 2d6189 39749b 5087ab 71a7cd 95c9db b5e3e7 e7feee',
  '0e192d 102d47 123755 124962 16576d 236880 337d91 409498 4cafa8 59c4bc 5cd0c8 75dabd 98e6c7 c4f6d3',
  '17192c 29202d 362831 4c353a 694139 895737 a06c4e ac7d4b c4a067 e0bb80 f4d193 f6e399 fff6ba ffffe5',
  '180f22 33192a 4c2728 713b2b 8f4926 ad6326 c0802c e59a38 f0af42 ffc448 ffd35e ffe440 fffc91 fffed3',
  '121626 141d30 19293e 213646 30485a 41516d 506682 657d96 8a9eaa a5b8b9 d4dacf f2efe2 f8f8ef ffffff',
  '17132d 2e1e3a 44314b 603d53 854d54 a76159 c17462 d88c76 e7aa8b ffc592 ffd9ac ffe8c2 fff1ce fff7e1',
  '192932 293c42 384b50 465b55 556961 647870 758572 879173 959473 abac8b bfbd9c ced0aa eaedbf fff8dc',
  '19252f 213c40 2b4f52 365f5b 426977 457a70 4a877a 509281 5e9f91 77b29e 8ac7ad a5d9ba c8e6bf e5efd0',
];

// Build once for all view sizes. Each quantized RGB cube stores four candidate
// indices. The shader compares the actual unrounded input within that shortlist.
// No per-frame histogram or camera-dependent palette changes.
function lookup() {
  const chips=ramps.flatMap((line,row)=>line.split(' ').map(hex=>[parseInt(hex,16),row] as const));
  // Extra lamp tints must survive when changing the filter in the light editor.
  for(const line of ['143b85 1b699e 288ada 37afff 6bddff 98edff','562579 8d48b7 c374ea f08ac7 ffabc6 ffd9ee',
    '095b44 0c966c 31d28c 5dfbb5 91ffcc 98ee44','882225 c8312a f04730 ff6344 ff9875 ffb7ac']) {
    for(const hex of line.split(' ')) chips.push([parseInt(hex,16),13]);
  }
  const bytes=new Uint8Array(256*129*4);
  const colors=chips.map(([hex,row],i)=>{
    const r=hex>>16,g=(hex>>8)&255,b=hex&255;
    bytes.set([r,g,b,row],4*i);
    return {r,g,b};
  });
  const best=new Float32Array(4);
  for(let bin=0;bin<32768;bin++) {
    const r=(bin%32)*8+3.5,g=((bin>>5)%32)*8+3.5,b=(bin>>10)*8+3.5;
    const index=(bin+256)*4;
    best.fill(Infinity);
    for(let j=0;j<colors.length;j++) {
      const c=colors[j]!;
      const cost=2*(r-c.r)**2+3*(g-c.g)**2+1.5*(b-c.b)**2;
      if(cost>=best[3]!) continue;
      let k=3;
      while(k>0 && cost<best[k-1]!) {
        best[k]=best[k-1]!;
        bytes[index+k]=bytes[index+k-1]!;
        --k;
      }
      best[k]=cost;
      bytes[index+k]=j;
    }
  }
  return bytes;
}

const table=lookup();
export function paletteTexture() {
  const texture=new DataTexture(table,256,129);
  texture.needsUpdate=true;
  return texture;
}

export const indexShader=/* glsl */ `
uniform sampler2D pigments;
// Prefer chips from the actual material's ramp, allowing shared shade, fog,
// reflections and coloured bulbs to borrow a closer chip when necessary.
float priority(int r,int row) {
  if(r==P_water) return row==5 || row==6 || row==12 ? .55 : 1.;
  if(r==P_leaves || r==P_ground || r==P_grass || r==P_reed)
    return row==2 || row==3 || row==4 || row==12 ? .52 : 1.;
  if(r==P_stone) return row<2 || row==11 ? .48 : 1.;
  if(r==P_bark || r==P_post || r==P_face) return row==1 || row==7 || row==10 ? .52 : 1.;
  if(r==P_metal || r==P_copper || r==P_glass || r==P_hood || r==P_inlay)
    return row==7 || row==8 ? .5 : 1.;
  return row==9 ? .63 : 1.;
}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec3 src=texelFetch(frame,p,0).rgb;
  int role=int(texelFetch(parts,p,0).g*255.+.5);
  ivec3 q=ivec3(src*255.+.5)/8;
  int bin=q.x+32*q.y+1024*q.z;
  ivec4 ids=ivec4(texelFetch(pigments,ivec2(bin%256,1+bin/256),0)*255.+.5);
  float minCost=100.;
  vec3 choice=vec3(0.);
  for(int i=0;i<4;i++) {
    vec4 chip=texelFetch(pigments,ivec2(ids[i],0),0);
    vec3 d=src-chip.rgb;
    float cost=dot(d*d,vec3(2.,3.,1.5))*priority(role,int(chip.a*255.+.5));
    if(cost<minCost) { minCost=cost; choice=chip.rgb; }
  }
  gl_FragColor=vec4(choice,1.);
}`;

import { Box3, BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, ExtrudeGeometry,
  Float32BufferAttribute, Group, Matrix3, Mesh, MeshBasicMaterial, Shape, Vector3, type Object3D } from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { woodlandTag } from '@game-kit/plugin-pixel-world';
import { asset } from './plant';
import { partition } from './seams';

// Material slots describe purpose. Diffuse RGB is passed through even when
// purpose is unknown. For an unannotated mesh retain the original surface.
function isLeaf(name:string) {
  const words=name.replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().split(/[^a-z]+/);
  return words.some(w=>['leaf','leafs','leaves','foliage','canopy'].includes(w));
}

function fromScene(root:Object3D,slot:string|null,reorder=false,join=true) {
  root.updateMatrixWorld(true);
  const bounds=new Box3().setFromObject(root,true), height=bounds.max.y-bounds.min.y;
  const position:number[]=[],normal:number[]=[],color:number[]=[],sway:number[]=[],surface:number[]=[];
  const slots=new Map<string,{color:number;leaf:boolean}>();
  const v=new Vector3(),n=new Vector3(),mat=new Matrix3();
  root.traverse(node=>{
    if(!(node instanceof Mesh)) return;
    const g:BufferGeometry=node.geometry;
    const source=g.getAttribute('position'),ns=g.getAttribute('normal');
    mat.getNormalMatrix(node.matrixWorld);
    const materials=Array.isArray(node.material)?node.material:[node.material];
    const groups=g.groups.length?g.groups:[{start:0,count:g.index?.count??source.count,materialIndex:0}];
    for(const group of groups) {
      const m=materials[group.materialIndex??0]??materials[0];
      const rgb:Color=m.color, leaf=slot===null ? isLeaf(m.name) : slot!=='' && slot===m.name;
      slots.set(m.name,{color:rgb.getHex(),leaf});
      for(let j=group.start;j<group.start+group.count;j++) {
        const i=g.index?g.index.getX(j):j;
        v.fromBufferAttribute(source,i).applyMatrix4(node.matrixWorld);
        n.fromBufferAttribute(ns,i).applyNormalMatrix(mat);
        position.push(v.x,v.y-bounds.min.y,v.z); normal.push(n.x,n.y,n.z);
        color.push(rgb.r,rgb.g,rgb.b);
        surface.push(leaf?woodlandTag.leaf:0);
        sway.push(leaf?.62*(v.y-bounds.min.y)/height:0);
      }
    }
    g.dispose();
    for(const m of materials) m.dispose();
  });
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(position,3));
  geometry.setAttribute('normal',new Float32BufferAttribute(normal,3));
  geometry.setAttribute('color',new Float32BufferAttribute(color,3));
  geometry.setAttribute('sway',new Float32BufferAttribute(sway,1));
  geometry.setAttribute('surfaceTag',new BufferAttribute(Uint8Array.from(surface),1));
  geometry.setAttribute('crownMask',new BufferAttribute(Uint8Array.from(surface,t=>Number(t!==0)),1));
  // Re-export control: reverse vertex storage and triangle order while
  // preserving each face's winding, all attributes and the local transform.
  const count=surface.length;
  const order=Array.from({length:count},(_,i)=>i);
  if(reorder) {
    for(const a of Object.values(geometry.attributes)) {
      const n=a.itemSize;
      for(let i=0;i<count/2;i++) for(let k=0;k<n;k++) {
        const x=i*n+k,y=(count-1-i)*n+k,old=a.array[x]!;
        a.array[x]=a.array[y]!;a.array[y]=old;
      }
    }
    for(let i=0;i<count;i+=3) {order[i]=i+2;order[i+2]=i;}
  }
  geometry.setIndex(order);
  const result=join && surface.some(Boolean) ? partition(geometry) : {tree:asset(geometry),joints:0};
  return {...result,height,slots:Object.fromEntries(slots)};
}

export function loadTree({obj,mtl}:{obj:string;mtl:string},slot:string|null,reorder:boolean,join:boolean) {
  const materials=new MTLLoader().parse(mtl,'');
  const root=new OBJLoader().setMaterials(materials).parse(obj);
  return fromScene(root,slot,reorder,join);
}

// Send the same pigment through the same importer on a roadside direction
// sign. Its enamel must never generate canopy strokes, even in autumn.
export function sign(tint:number) {
  const group=new Group();
  function part(g:BufferGeometry,name:string,color:number,x:number,y:number,z:number) {
    const material=new MeshBasicMaterial({color});
    material.name=name;
    const mesh=new Mesh(g,material);
    mesh.position.set(x,y,z); group.add(mesh);
  }
  part(new BoxGeometry(.14,1.32,.16),'timber',0x674436,0,.66,0);
  const arrow=new Shape();
  arrow.moveTo(-.54,-.17);arrow.lineTo(.26,-.17);arrow.lineTo(.26,-.29);arrow.lineTo(.62,0);
  arrow.lineTo(.26,.29);arrow.lineTo(.26,.17);arrow.lineTo(-.54,.17);arrow.closePath();
  part(new ExtrudeGeometry(arrow,{depth:.068,bevelSize:.024,bevelThickness:.02,bevelSegments:1}),'enamel',tint,0,1.11,.096);
  for(const x of [-.42,.17]) part(new CylinderGeometry(.033,.033,.03,8).rotateX(Math.PI/2),'brass',0xffcf75,x,1.11,.203);
  part(new BoxGeometry(.2,.07,.22),'brass',0xe7a657,0,1.355,0);
  return fromScene(group,null);
}

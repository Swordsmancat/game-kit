export type Point = {x:number, y:number};
export type Season = 0 | 1 | 2 | 3;
export type Branch = { season:Season, path:Point[], parent:number | null };
export type Garden = { brush:Season, sky:number, sealed:boolean, branches:Branch[] };
export type Action = {kind:'grow', points:Point[]} | {kind:'season', brush:Season} | {kind:'sky'|'seal'|'open'|'undo'|'restart'};

export function initial():Garden { return {brush:0, sky:0, sealed:false, branches:[]}; }
export function ground(x:number) { return Math.round(407 + 10*Math.sin((x-424)/51) + (x-490)**2/1950); }
export function inside(p:Point) { return (p.x-490)**2 + (p.y-300)**2 <= 210**2 && p.y<=468; }
export function distance(a:Point,b:Point) { return Math.hypot(a.x-b.x,a.y-b.y); }
const mix = (a:Point,b:Point,t:number) => ({x:Math.round(a.x+(b.x-a.x)*t),y:Math.round(a.y+(b.y-a.y)*t)});

function graft(g:Garden, start:Point) {
  let nearest = 22, joint:Point | undefined, parent:number | null = null;
  g.branches.forEach(({path},id)=>{
    for (let i=1;i<path.length;i++) {
      const a=path[i-1]!, b=path[i]!;
      const dx=b.x-a.x, dy=b.y-a.y;
      const t=((start.x-a.x)*dx+(start.y-a.y)*dy)/(dx*dx+dy*dy || 1);
      const p=mix(a,b,Math.max(0,Math.min(1,t)));
      const d=distance(p,start);
      if (d<nearest) {nearest=d; joint=p; parent=id;}
    }
  });
  return {joint,parent};
}

function footing(p:Point) {
  const x=Math.min(651,Math.max(329,p.x));
  return {x,y:Math.max(ground(x),Math.min(455,p.y))};
}

export function grow(g:Garden, points:Point[]):Branch {
  const first=points[0]!,last=points.at(-1)!;
  const drag=points.some(p=>distance(p,first)>6);
  const from=graft(g,first);
  const rootGap=distance(first,footing(first));
  // A stroke started on wood may deliberately hang down. Only a free end can seek a root.
  const free=drag && !from.joint && rootGap>15;
  const to=free?graft(g,last):undefined;
  const reverse=free && (!!to?.joint || distance(last,footing(last))+12<rootGap);
  const start=reverse?last:first;
  const {joint,parent}=reverse?to!:from;
  const root=joint ?? footing(start);
  const path=[root];
  if(!joint && distance(root,start)>12) {
    const bend=mix(root,start,.48);
    bend.x+=Math.round(Math.min(19, distance(root,start)*.13)*(start.x<490?1:-1));
    path.push(bend,start);
  }
  if(drag) {
    for(let i=1;i<points.length;i++) {
      const p=points[reverse?points.length-1-i:i]!;
      if(distance(path.at(-1)!,p)>2)path.push(p);
    }
  }
  if(path.length===1) {
    const sign=start.x<490?1:-1;
    const rise=root.y<157?-1:1;
    path.push({x:root.x+16*sign,y:root.y-24*rise},{x:root.x+10*sign,y:root.y-52*rise});
  }
  return {path,season:g.brush,parent};
}

export type Patch = {x:number,season:Season,tip:Point,depth:number};
// Closest crown owns each patch. A later stroke can replace the same season boundary.
export function meadow(branches:Branch[],draft?:Branch) {
  const patches:Patch[]=[];
  for(let x=298;x<=682;x+=8) {
    let best=69,owner:Branch|undefined;
    for(let i=branches.length;i>=0;i--) {
      const b=i===branches.length?draft:branches[i];
      if(!b)continue;
      const d=Math.abs(x-b.path.at(-1)!.x);
      if(d<best) {best=d;owner=b;}
    }
    if(owner)patches.push({x,season:owner.season,tip:owner.path.at(-1)!,depth:Math.min(1,(69-best)/26)});
  }
  return patches;
}

export function legal(g:Garden,action:Action) {
  if (g.sealed) return action.kind==='open';
  switch(action.kind) {
    case 'season': return [0,1,2,3].includes(action.brush);
    case 'undo': return g.branches.length>0;
    case 'restart': case 'sky': case 'seal': return true;
    case 'grow': return Array.isArray(action.points) && action.points.length>0 && action.points.every(p=>p && Number.isInteger(p.x) && Number.isInteger(p.y) && inside(p));
    default: return false;
  }
}
export function apply(g:Garden,action:Action):Garden {
  if(!legal(g,action)) throw new Error('当前无法执行此操作');
  switch(action.kind) {
    case 'grow': return {...g,branches:[...g.branches,grow(g,action.points)]};
    case 'season': return {...g,brush:action.brush};
    case 'sky': return {...g,sky:(g.sky+1)%3};
    case 'seal': return {...g,sealed:true};
    case 'open': return {...g,sealed:false};
    case 'undo': return {...g,branches:g.branches.slice(0,-1)};
    case 'restart': return initial();
  }
}

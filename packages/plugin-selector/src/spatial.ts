import { record } from './analyze';
import { SelectorDiagnostic } from './diagnostic';
import type { Scalar, SelectorDomain, SelectorView } from './model';

/** Axis-aligned boxes in map units. Origin at top left, +x east, +y south.
 * Primitives assume finite coordinates and positive extents. Contacts are exact. */
export interface SpatialBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface SpatialBoard {
  readonly width: number;
  readonly height: number;
  readonly near: number;
}

export type SpatialRow = Readonly<Record<string, Scalar>>;
export type SpatialFacing = keyof typeof directions;

/** Shortest Euclidean gap between the boxes, zero on contact or overlap. */
export function spatialGap(a: SpatialBox, b: SpatialBox): number {
  const dx = Math.max(0, a.x - (b.x + b.width), b.x - (a.x + a.width));
  const dy = Math.max(0, a.y - (b.y + b.height), b.y - (a.y + a.height));
  return Math.hypot(dx, dy);
}

/** A shared side segment of positive length excludes corners and overlapping interiors. */
export function spatialAdjacent(a: SpatialBox, b: SpatialBox): boolean {
  const x = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const y = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return (x === 0 && y > 0) || (y === 0 && x > 0);
}

export function spatialInside(a: SpatialBox, b: SpatialBox): boolean {
  return a.x >= b.x && a.y >= b.y && a.x + a.width <= b.x + b.width && a.y + a.height <= b.y + b.height;
}

/** Touching a boundary from within, including exact fits. */
export function spatialAtEdge(a: SpatialBox, b: SpatialBox): boolean {
  return spatialInside(a, b) && (a.x === b.x || a.y === b.y ||
    a.x + a.width === b.x + b.width || a.y + a.height === b.y + b.height);
}

/** The target center must lie within 45 degrees of the explicit facing, including diagonals. */
export function spatialFaces(a: SpatialBox, direction: SpatialFacing, b: SpatialBox): boolean {
  const dx = (b.x + b.width / 2) - (a.x + a.width / 2);
  const dy = (b.y + b.height / 2) - (a.y + a.height / 2);
  if (dx === 0 && dy === 0) return false;
  switch (direction) {
    case 'north': return -dy >= Math.abs(dx);
    case 'east': return dx >= Math.abs(dy);
    case 'south': return dy >= Math.abs(dx);
    case 'west': return -dx >= Math.abs(dy);
  }
}

/** 2D sight between centers, independent of facing. Endpoint objects are excluded by identity.
 * Clip the open segment to each closed opaque box. Grazing counts, endpoint-only contact does not. */
export function spatialOccluded(a: SpatialBox, b: SpatialBox,
  bodies: Iterable<SpatialBox & { readonly opaque: boolean }>, charge?: () => void): boolean {
  const x = a.x + a.width / 2, y = a.y + a.height / 2;
  const dx = b.x + b.width / 2 - x, dy = b.y + b.height / 2 - y;
  if (dx === 0 && dy === 0) return false;
  for (const body of bodies) {
    charge?.();
    if (body === a || body === b || !body.opaque) continue;
    let start = 0, end = 1;
    if (dx === 0) {
      if (x < body.x || x > body.x + body.width) continue;
    } else {
      const left = (body.x - x) / dx, right = (body.x + body.width - x) / dx;
      start = Math.max(start, Math.min(left, right));
      end = Math.min(end, Math.max(left, right));
      if (start > end) continue;
    }
    if (dy === 0) {
      if (y < body.y || y > body.y + body.height) continue;
    } else {
      const top = (body.y - y) / dy, bottom = (body.y + body.height - y) / dy;
      start = Math.max(start, Math.min(top, bottom));
      end = Math.min(end, Math.max(top, bottom));
    }
    if (start <= end && start < 1 && end > 0) return true;
  }
  return false;
}

const directions = Object.freeze({
  north: ['朝北', '屋顶朝北'], east: ['朝东', '屋顶朝东'], south: ['朝南', '屋顶朝南'], west: ['朝西', '屋顶朝西'],
});
const types = Object.freeze({
  building: ['建筑', '建筑物', '房屋'], river: ['河流', '河道', '河'], tree: ['树', '树木'], wall: ['墙', '墙壁', '围墙'],
});
const stored = {
  id: 'string', type: 'string', x: 'number', y: 'number', width: 'number', height: 'number',
  facing: 'string', opaque: 'boolean', marked: 'boolean',
} as const;
const fields = Object.keys(stored);

export const spatialDomain = 'map/v1';
export const spatialKinds: SelectorDomain = {
  object: {
    key: 'id',
    facts: { ...stored, area: 'number', edge: 'boolean' },
    relations: {
      near: 'object', adjacent: 'object', inside: 'object', atEdge: 'object', faces: 'object',
      occluded: 'object', visible: 'object',
    },
    terms: {
      names: ['对象', '地图对象', '物体'],
      facts: {
        id: { names: ['编号'] }, type: { names: ['类型'], values: types },
        x: { names: ['横坐标'] }, y: { names: ['纵坐标'] },
        width: { names: ['宽度'] }, height: { names: ['高度'] },
        facing: { names: ['朝向', '屋顶朝向'], values: directions },
        opaque: { names: ['不透明', '遮光'] }, marked: { names: ['已标记', '标记'] },
        area: { names: ['面积'], derived: '宽度 × 高度', desc: ['面积最大'], asc: ['面积最小'] },
        edge: { names: ['地图边缘', '地图边界', '边缘'], derived: '矩形接触地图边界' },
      },
      relations: {
        near: ['靠近', '临近', '邻近'], adjacent: ['相邻', '紧邻'], inside: ['内部', '位于内部'],
        atEdge: ['位于边缘', '贴边'], faces: ['面向', '正对'],
        occluded: ['遮挡', '视线受阻'], visible: ['可见', '看得见', '能看到'],
      },
    },
  },
};

type MapObject = SpatialRow & SpatialBox & { readonly id: string; readonly facing: SpatialFacing; readonly opaque: boolean };

function invalid(path: string, expected: string): never {
  throw new SelectorDiagnostic('DATA', path, expected);
}

function exactFields(value: unknown, keys: readonly string[], path: string): void {
  if (!record(value)) invalid(path, 'flat record');
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string' || !keys.includes(key)) invalid(`${path}.${String(key)}`, `one of ${keys.join(' | ')}`);
  }
  for (const key of keys) if (!Object.hasOwn(value, key)) invalid(`${path}.${key}`, 'required field');
}

function measure(value: unknown, path: string, positive = false): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || (positive ? value <= 0 : value < 0)) {
    invalid(path, positive ? 'positive finite number' : 'nonnegative finite number');
  }
  return value;
}

function snapshot(row: SpatialRow, bounds: SpatialBox, path: string): MapObject {
  exactFields(row, fields, path);
  const { id, type, facing, opaque, marked } = row;
  if (typeof id !== 'string' || !id.trim()) invalid(`${path}.id`, 'nonempty string');
  if (typeof type !== 'string' || !Object.hasOwn(types, type)) invalid(`${path}.type`, Object.keys(types).join(' | '));
  if (facing !== 'north' && facing !== 'east' && facing !== 'south' && facing !== 'west') {
    invalid(`${path}.facing`, Object.keys(directions).join(' | '));
  }
  if (typeof opaque !== 'boolean') invalid(`${path}.opaque`, 'boolean');
  if (typeof marked !== 'boolean') invalid(`${path}.marked`, 'boolean');
  const x = measure(row.x, `${path}.x`), y = measure(row.y, `${path}.y`);
  const width = measure(row.width, `${path}.width`, true), height = measure(row.height, `${path}.height`, true);
  const object: MapObject = { id, type, x, y, width, height, facing, opaque, marked };
  if (!spatialInside(object, bounds) || x + width === x || y + height === y) invalid(path, 'positive box within board');
  measure(width * height, `${path}.area`, true);
  return Object.freeze(object);
}

/** Immutable revision for editing and queries on modest maps. O(n) storage, no pair graph.
 * Each source scans candidates in input order until the query settles. Sight can additionally
 * scan all opaque bodies per candidate. Both loops share the evaluator's traversal budget. */
export function spatialView(rows: readonly SpatialRow[], board: SpatialBoard, revision: string | number): SelectorView<SpatialRow> {
  if (typeof revision === 'string' ? !revision.trim() : !Number.isFinite(revision)) invalid('revision', 'nonempty string or finite number');
  exactFields(board, ['width', 'height', 'near'], 'board');
  const bounds = { x: 0, y: 0, width: measure(board.width, 'board.width', true), height: measure(board.height, 'board.height', true) };
  const near = measure(board.near, 'board.near');
  if (!Array.isArray(rows)) invalid('rows', 'array of objects');
  const byId = new Map<string, MapObject>();
  const objects: MapObject[] = [], blockers: MapObject[] = [];
  for (let i = 0; i < rows.length; i++) {
    const object = snapshot(rows[i]!, bounds, `rows[${i}]`);
    if (byId.has(object.id)) invalid(`rows[${i}].id`, 'unique object id');
    byId.set(object.id, object);
    objects.push(object);
    if (object.opaque) blockers.push(object);
  }
  function relation(matches: (a: MapObject, b: MapObject, charge?: () => void) => boolean) {
    return function* (row: SpatialRow, _kind: string, charge?: () => void) {
      const source = typeof row.id === 'string' ? byId.get(row.id) : undefined;
      if (!source) return;
      for (const target of objects) {
        charge?.();
        if (target !== source && matches(source, target, charge)) yield target;
      }
    };
  }
  return {
    domain: spatialDomain, id: revision, rows: Object.freeze({ object: Object.freeze(objects) }),
    fact(row, name) {
      const object = typeof row.id === 'string' ? byId.get(row.id) : undefined;
      if (!object) return undefined;
      if (name === 'area') return object.width * object.height;
      if (name === 'edge') return spatialAtEdge(object, bounds);
      return Object.hasOwn(object, name) ? object[name] : undefined;
    },
    links: {
      near: relation((a, b) => spatialGap(a, b) <= near), adjacent: relation(spatialAdjacent),
      inside: relation(spatialInside), atEdge: relation(spatialAtEdge), faces: relation((a, b) => spatialFaces(a, a.facing, b)),
      occluded: relation((a, b, charge) => spatialOccluded(a, b, blockers, charge)),
      visible: relation((a, b, charge) => !spatialOccluded(a, b, blockers, charge)),
    },
  };
}

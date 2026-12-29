import { BufferAttribute, BufferGeometry, Color, Mesh, type ShaderMaterial } from 'three';
import type { PixelPaint } from './material';
import { buildPixelTerrain, type PixelTerrainGrid, type PixelTerrainSurface } from './terrain';

export interface PixelTerrainOptions extends PixelTerrainGrid {
  /** Per-vertex sRGB hex override. Return undefined to keep the moss palette. */
  readonly topColor?: (x: number, z: number, height: number) => number | undefined;
  /** Per-vertex sRGB hex override. Return undefined to keep the rock strata. */
  readonly cliffColor?: (x: number, z: number, height: number) => number | undefined;
}

export interface PixelTerrain {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  readonly heightAt: PixelTerrainSurface['heightAt'];
  /** Stage a vertex edit. The visible mesh and sampler stay in sync until rebuild. */
  setHeight(column: number, row: number, height: number): void;
  /** Apply staged edits to the same mesh, regenerating colours, normals and bounds. */
  rebuild(): void;
}

const rock = [0xd8b575, 0xa47d57, 0x545566];

function terrainGeometry(surface: PixelTerrainSurface, options: PixelTerrainOptions): BufferGeometry {
  const { positions, topVertexCount, cliffBands } = surface;
  const colors = new Float32Array(positions.length);
  const color = new Color();
  const topEnd = topVertexCount * 3;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i]!, y = positions[i + 1]!, z = positions[i + 2]!;
    const top = i < topEnd;
    const override = (top ? options.topColor : options.cliffColor)?.(x, z, y);
    if (override !== undefined) {
      color.setHex(override);
    } else {
      // World-space patches stay put as chunks are rebuilt or split.
      const patch = Math.sin(1.27 * x + 0.74 * z) * Math.cos(1.54 * z - 0.39 * x) + 0.31 * Math.sin(5.2 * x - 3.7 * z);
      if (top) {
        color.setHex(patch > 0.57 ? 0xacca56 : patch < -0.53 ? 0x649c4a : 0x8dbd4b);
      } else {
        const band = cliffBands[Math.floor((i - topEnd) / 9)]!;
        color.setHex(rock[band]!).multiplyScalar(1 + 0.16 * patch);
      }
    }
    color.toArray(colors, i);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** One draw call. Keep the mesh at the grid's world transform for world-space queries. */
export function createPixelTerrain(options: PixelTerrainOptions, paint: PixelPaint): PixelTerrain {
  const grid = { ...options, heights: Float64Array.from(options.heights) };
  let surface = buildPixelTerrain(grid);
  const mesh = new Mesh(terrainGeometry(surface, grid), paint({ vertexColors: true, grain: 0.42, ink: 0.65 }));
  mesh.castShadow = mesh.receiveShadow = true;
  return {
    mesh,
    heightAt: (x, z, hit) => surface.heightAt(x, z, hit),
    setHeight(column, row, height) {
      if (!Number.isInteger(column) || column < 0 || column >= grid.columns || !Number.isInteger(row) || row < 0 || row >= grid.rows) {
        throw new RangeError('Terrain vertex outside the grid');
      }
      if (!Number.isFinite(Math.fround(height))) throw new RangeError('Invalid terrain height');
      grid.heights[row * grid.columns + column] = height;
    },
    rebuild() {
      const next = buildPixelTerrain(grid);
      const previous = mesh.geometry;
      mesh.geometry = terrainGeometry(next, grid);
      surface = next;
      previous.dispose();
    },
  };
}

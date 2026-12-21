// Adjacent digits describe a grid address (row, column). Distances 1 and 10 are one hop.
export interface Bend {
  name: string;
  start: number;
  home: number;
  rocks: readonly number[];
  bundles: readonly number[];
  planks: readonly (readonly [number, number])[];
}

export const bends: readonly Bend[] = [
  {
    name: '第一座桥', start: 0, home: 2,
    rocks: [0, 1, 2], bundles: [1], planks: [[1, 2]],
  },
  {
    name: '绕个小弯', start: 10, home: 1,
    rocks: [1, 10, 11, 12], bundles: [11], planks: [[1, 11]],
  },
  {
    name: '顺水而下', start: 2, home: 10,
    rocks: [2, 10, 11, 12, 13, 22], bundles: [11, 12], planks: [[10, 11]],
  },
  {
    name: '回头望', start: 0, home: 12,
    rocks: [0, 1, 2, 10, 11, 12], bundles: [1, 11], planks: [[1, 11]],
  },
  {
    name: '水上十字', start: 23, home: 1,
    rocks: [1, 2, 3, 10, 11, 12, 13, 14, 21, 22, 23],
    bundles: [2, 11, 12, 13, 22], planks: [[11, 12]],
  },
  {
    name: '双溪汇', start: 1, home: 32,
    rocks: [1, 2, 10, 11, 12, 13, 20, 21, 22, 23, 31, 32],
    bundles: [11, 12, 21, 22], planks: [[10, 20], [13, 23], [21, 22]],
  },
  {
    name: '芦花深处', start: 0, home: 33,
    rocks: [0, 1, 2, 3, 10, 11, 13, 14, 20, 21, 22, 23, 24, 31, 33],
    bundles: [1, 2, 10, 11, 21, 22, 23], planks: [[2, 3], [23, 33]],
  },
  {
    name: '灯火在望', start: 10, home: 31,
    rocks: [1, 3, 10, 11, 12, 13, 14, 20, 21, 23, 24, 31, 32, 33],
    bundles: [11, 12, 13, 21, 23, 32], planks: [[11, 12], [31, 32]],
  },
];

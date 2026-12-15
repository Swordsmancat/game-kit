export type LayerSpace = 'pixel' | 'native';

export interface StageLayerSpec<TName extends string = string> {
  readonly name: TName;
  /** `'pixel'` layers scale by `layout.scale`; `'native'` layers render at 1:1 screen pixels for smooth lighting/FX. */
  readonly space: LayerSpace;
  readonly sortable?: boolean;
}

export const DEFAULT_HD_PIXEL_LAYERS = [
  { name: 'backdrop', space: 'pixel' },
  { name: 'floor', space: 'pixel' },
  { name: 'reflection', space: 'native' },
  { name: 'groundMark', space: 'pixel' },
  { name: 'units', space: 'pixel', sortable: true },
  { name: 'fx', space: 'native' },
  { name: 'lighting', space: 'native' },
  { name: 'weather', space: 'native' },
] as const satisfies readonly StageLayerSpec[];

export type DefaultStageLayerName = (typeof DEFAULT_HD_PIXEL_LAYERS)[number]['name'];

export function isPixelLayerSpec(spec: StageLayerSpec): boolean {
  return spec.space === 'pixel';
}

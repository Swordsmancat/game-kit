export {
  DEFAULT_HD_PIXEL_VIEWPORT,
  artToSim,
  computeStageLayout,
  resolveViewportConfig,
  screenToSim,
  simToArt,
  simToNativeLayer,
  simToScreen,
  type Point2D,
  type StageLayout,
  type StageMode,
  type StageRect,
  type StageViewportConfig,
} from './viewport';

export {
  DEFAULT_HD_PIXEL_LAYERS,
  isPixelLayerSpec,
  type DefaultStageLayerName,
  type LayerSpace,
  type StageLayerSpec,
} from './layers';

export type {
  PixelEnvironmentScene, PixelEnvironmentLook, PixelEnvironmentMode, PixelRipple, Sky as PixelEnvironmentSky,
} from './environment/model';
export { validatePixelEnvironmentLook, validatePixelEnvironmentScene } from './environment/validate';

export { cyclePixelPose, samplePixelPose, pixelAnchor, pixelJoint, pixelDebris, type PixelPoint } from './pose';

export { FloatingTextLayout, type FloatingTextLayoutOptions } from './layout/floatingTextLayout';

export {
  createBannerStagger,
  createHighlightTracker,
  type BannerStaggerSolver,
  type HighlightTracker,
  type StaggerAnchor,
  type StaggerLayoutOptions,
  type StaggerSlot,
} from './layout/staggerLayout';

export {
  computeContactShadow,
  createParticlePoolModel,
  createSpriteJuiceModel,
  type ActiveParticle,
  type ContactShadowOptions,
  type ContactShadowTransform,
  type ParticleMode,
  type ParticlePoolModel,
  type SpriteJuiceModel,
  type SpriteJuiceOptions,
  type SpriteJuiceState,
} from './juiceModel';

export {
  DEFAULT_PALETTE_LUT_SIZE,
  DITHER_CHROMA_WEIGHT,
  DITHER_DEAD_ZONE,
  MAX_DITHER_DIST,
  SPREAD_LEVELS,
  buildPalette,
  buildPaletteLUT,
  extractVisualBibleColors,
  gradeColor,
  hexToLinear,
  hexToOklab,
  litRamp,
  mixRamps,
  nearestPaletteColor,
  oklabToHex,
  parseColorHex,
  rampFrom,
  spreadThreshold,
  type BuildPaletteSpec,
  type ColorGradeOptions,
  type LinearRgb,
  type LitRampOptions,
  type OklabColor,
  type PackedPaletteLut,
  type PaletteLutOptions,
} from './paletteLut';

import { VISUAL_THEME_TOKENS } from './themeTokens';

export interface MagStormTheme {
  readonly preset: string;
  readonly pageBg: string;
  readonly canvasBg: string;
  readonly spaceMid: string;
  readonly spaceLight: string;
  readonly surface: string;
  readonly surfaceAlt: string;
  readonly surfaceHi: string;
  readonly border: string;
  readonly borderDark: string;
  readonly ink: string;
  readonly inkMuted: string;
  readonly cyanMain: string;
  readonly cyanHi: string;
  readonly cyanDark: string;
  readonly goldMain: string;
  readonly goldHi: string;
  readonly goldDark: string;
  readonly droneMain: string;
  readonly droneHi: string;
  readonly bossMain: string;
  readonly bossHi: string;
  readonly bossDark: string;
  readonly vignetteAlpha: number;
  readonly shadowAlpha: number;
}

export const DEEP_MINE_THEME: MagStormTheme = {
  preset: VISUAL_THEME_TOKENS.preset,
  pageBg: '#0a0d12',
  canvasBg: VISUAL_THEME_TOKENS.paletteHex.bg_space[0],
  spaceMid: VISUAL_THEME_TOKENS.paletteHex.bg_space[1],
  spaceLight: VISUAL_THEME_TOKENS.paletteHex.bg_space[2],
  surface: VISUAL_THEME_TOKENS.paletteHex.surface_hull[0],
  surfaceAlt: VISUAL_THEME_TOKENS.paletteHex.surface_hull[1],
  surfaceHi: VISUAL_THEME_TOKENS.paletteHex.surface_hull[2],
  border: VISUAL_THEME_TOKENS.paletteHex.border_rivet[0],
  borderDark: VISUAL_THEME_TOKENS.paletteHex.border_rivet[1],
  ink: VISUAL_THEME_TOKENS.paletteHex.ink_steel[0],
  inkMuted: VISUAL_THEME_TOKENS.paletteHex.ink_steel[1],
  cyanMain: VISUAL_THEME_TOKENS.paletteHex.actor_cyan_ore[0],
  cyanHi: VISUAL_THEME_TOKENS.paletteHex.actor_cyan_ore[1],
  cyanDark: VISUAL_THEME_TOKENS.paletteHex.actor_cyan_ore[2],
  goldMain: VISUAL_THEME_TOKENS.paletteHex.accent_gold_ore[0],
  goldHi: VISUAL_THEME_TOKENS.paletteHex.accent_gold_ore[1],
  goldDark: VISUAL_THEME_TOKENS.paletteHex.accent_gold_ore[2],
  droneMain: VISUAL_THEME_TOKENS.paletteHex.actor_drone[0],
  droneHi: VISUAL_THEME_TOKENS.paletteHex.actor_drone[1],
  bossMain: VISUAL_THEME_TOKENS.paletteHex.alert_reactor[0],
  bossHi: VISUAL_THEME_TOKENS.paletteHex.alert_reactor[1],
  bossDark: VISUAL_THEME_TOKENS.paletteHex.alert_reactor[2],
  vignetteAlpha: VISUAL_THEME_TOKENS.atmosphere.vignetteAlpha,
  shadowAlpha: VISUAL_THEME_TOKENS.atmosphere.contactShadowAlpha,
};

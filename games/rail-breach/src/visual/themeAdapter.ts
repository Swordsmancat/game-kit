import themeCss from './theme.tokens.css?raw';
import { VISUAL_THEME_TOKENS } from './themeTokens';

export interface BoardVisualTheme {
  readonly id: 'brass-sandtable';
  readonly chromeStyle: 'paper-card';
  readonly cssText: string;
  readonly lightDirectionDeg: number;
  readonly bgOuter: string;
  readonly tileEven: string;
  readonly tileOdd: string;
  readonly tileBorder: string;
  readonly tileRail: string;
  readonly walnut: string;
  readonly walnutHi: string;
  readonly ink: string;
  readonly inkDark: string;
  readonly muted: string;
  readonly ally: string;
  readonly allyHi: string;
  readonly foe: string;
  readonly foeHi: string;
  readonly shieldBody: string;
  readonly accent: string;
  readonly accentHi: string;
  readonly alert: string;
  readonly alertHi: string;
  readonly shadowRgba: string;
  readonly vignetteRgba: string;
  readonly grainAlpha: number;
}

function intToRgba(rgbInt: number, alpha: number): string {
  const r = (rgbInt >> 16) & 255;
  const g = (rgbInt >> 8) & 255;
  const b = rgbInt & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

export const BRASS_THEME: BoardVisualTheme = {
  id: 'brass-sandtable',
  chromeStyle: VISUAL_THEME_TOKENS.uiChrome.style,
  cssText: themeCss,
  lightDirectionDeg: VISUAL_THEME_TOKENS.lightDirectionDeg,
  bgOuter: VISUAL_THEME_TOKENS.paletteHex.bg_felt[0],
  tileEven: VISUAL_THEME_TOKENS.paletteHex.bg_felt[1],
  tileOdd: VISUAL_THEME_TOKENS.paletteHex.bg_felt[2],
  tileBorder: VISUAL_THEME_TOKENS.paletteHex.border_brass[0],
  tileRail: VISUAL_THEME_TOKENS.paletteHex.border_brass[1],
  walnut: VISUAL_THEME_TOKENS.paletteHex.surface_walnut[0],
  walnutHi: VISUAL_THEME_TOKENS.paletteHex.surface_walnut[1],
  ink: VISUAL_THEME_TOKENS.paletteHex.surface_parchment[0],
  inkDark: VISUAL_THEME_TOKENS.paletteHex.ink_charcoal[0],
  muted: VISUAL_THEME_TOKENS.paletteHex.surface_parchment[1],
  ally: VISUAL_THEME_TOKENS.paletteHex.actor_enamel[0],
  allyHi: VISUAL_THEME_TOKENS.paletteHex.actor_enamel[1],
  foe: VISUAL_THEME_TOKENS.paletteHex.alert_vermilion[0],
  foeHi: VISUAL_THEME_TOKENS.paletteHex.alert_vermilion[1],
  shieldBody: VISUAL_THEME_TOKENS.paletteHex.surface_parchment[1],
  accent: VISUAL_THEME_TOKENS.paletteHex.accent_brass[0],
  accentHi: VISUAL_THEME_TOKENS.paletteHex.accent_brass[1],
  alert: VISUAL_THEME_TOKENS.paletteHex.alert_vermilion[0],
  alertHi: VISUAL_THEME_TOKENS.paletteHex.alert_vermilion[1],
  shadowRgba: intToRgba(
    VISUAL_THEME_TOKENS.atmosphere.contactShadowColor,
    VISUAL_THEME_TOKENS.atmosphere.contactShadowAlpha,
  ),
  vignetteRgba: intToRgba(
    VISUAL_THEME_TOKENS.atmosphere.vignetteColor,
    VISUAL_THEME_TOKENS.atmosphere.vignetteAlpha,
  ),
  grainAlpha: VISUAL_THEME_TOKENS.atmosphere.grainAlpha,
};

export function applyLockedThemeCss(): void {
  if (typeof document === 'undefined') return;
  const id = 'gk-rail-breach-theme-tokens';
  let style = document.getElementById(id) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement('style');
    style.id = id;
    document.head.appendChild(style);
  }
  style.textContent = BRASS_THEME.cssText;
  document.documentElement.dataset.theme = BRASS_THEME.id;
}

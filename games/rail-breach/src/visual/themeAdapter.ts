import brassSandtableCss from './themes/brassSandtable.tokens.css?raw';
import { BRASS_SANDTABLE_TOKENS } from './themes/brassSandtableTokens';
import railFoundryCss from './themes/railFoundry.tokens.css?raw';
import { RAIL_FOUNDRY_TOKENS } from './themes/railFoundryTokens';

export type RailThemeId = 'rail-foundry' | 'brass-sandtable';

export interface BoardVisualTheme {
  readonly id: RailThemeId;
  readonly label: string;
  readonly chromeStyle: 'bevel-cut' | 'paper-card';
  readonly cssText: string;
  readonly lightDirectionDeg: number;
  readonly bgOuter: string;
  readonly tileEven: string;
  readonly tileOdd: string;
  readonly tileBorder: string;
  readonly tileRail: string;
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
  readonly surfaceBg: string;
}

function intToRgba(rgbInt: number, alpha: number): string {
  const r = (rgbInt >> 16) & 255;
  const g = (rgbInt >> 8) & 255;
  const b = rgbInt & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

export const RAIL_THEMES: Readonly<Record<RailThemeId, BoardVisualTheme>> = {
  'rail-foundry': {
    id: 'rail-foundry',
    label: 'A · 工业轨图',
    chromeStyle: RAIL_FOUNDRY_TOKENS.uiChrome.style,
    cssText: railFoundryCss,
    lightDirectionDeg: RAIL_FOUNDRY_TOKENS.lightDirectionDeg,
    bgOuter: RAIL_FOUNDRY_TOKENS.paletteHex.bg_railbed[0],
    tileEven: RAIL_FOUNDRY_TOKENS.paletteHex.bg_railbed[1],
    tileOdd: RAIL_FOUNDRY_TOKENS.paletteHex.bg_railbed[2],
    tileBorder: RAIL_FOUNDRY_TOKENS.paletteHex.border_rail[0],
    tileRail: RAIL_FOUNDRY_TOKENS.paletteHex.border_rail[1],
    ink: RAIL_FOUNDRY_TOKENS.paletteHex.ink_chalk[0],
    inkDark: RAIL_FOUNDRY_TOKENS.paletteHex.bg_railbed[0],
    muted: RAIL_FOUNDRY_TOKENS.paletteHex.ink_chalk[1],
    ally: RAIL_FOUNDRY_TOKENS.paletteHex.actor_rammer[0],
    allyHi: RAIL_FOUNDRY_TOKENS.paletteHex.actor_rammer[1],
    foe: RAIL_FOUNDRY_TOKENS.paletteHex.actor_foe[0],
    foeHi: RAIL_FOUNDRY_TOKENS.paletteHex.actor_foe[1],
    shieldBody: RAIL_FOUNDRY_TOKENS.paletteHex.border_rail[1],
    accent: RAIL_FOUNDRY_TOKENS.paletteHex.accent_signal[0],
    accentHi: RAIL_FOUNDRY_TOKENS.paletteHex.accent_signal[1],
    alert: RAIL_FOUNDRY_TOKENS.paletteHex.alert_laser[0],
    alertHi: RAIL_FOUNDRY_TOKENS.paletteHex.alert_laser[1],
    shadowRgba: intToRgba(
      RAIL_FOUNDRY_TOKENS.atmosphere.contactShadowColor,
      RAIL_FOUNDRY_TOKENS.atmosphere.contactShadowAlpha,
    ),
    vignetteRgba: intToRgba(
      RAIL_FOUNDRY_TOKENS.atmosphere.vignetteColor,
      RAIL_FOUNDRY_TOKENS.atmosphere.vignetteAlpha,
    ),
    grainAlpha: RAIL_FOUNDRY_TOKENS.atmosphere.grainAlpha,
    surfaceBg: RAIL_FOUNDRY_TOKENS.paletteHex.surface_plate[0],
  },
  'brass-sandtable': {
    id: 'brass-sandtable',
    label: 'B · 黄铜沙盘',
    chromeStyle: BRASS_SANDTABLE_TOKENS.uiChrome.style,
    cssText: brassSandtableCss,
    lightDirectionDeg: BRASS_SANDTABLE_TOKENS.lightDirectionDeg,
    bgOuter: BRASS_SANDTABLE_TOKENS.paletteHex.bg_felt[0],
    tileEven: BRASS_SANDTABLE_TOKENS.paletteHex.bg_felt[1],
    tileOdd: BRASS_SANDTABLE_TOKENS.paletteHex.bg_felt[2],
    tileBorder: BRASS_SANDTABLE_TOKENS.paletteHex.border_brass[0],
    tileRail: BRASS_SANDTABLE_TOKENS.paletteHex.border_brass[1],
    ink: BRASS_SANDTABLE_TOKENS.paletteHex.surface_parchment[0],
    inkDark: BRASS_SANDTABLE_TOKENS.paletteHex.ink_charcoal[0],
    muted: BRASS_SANDTABLE_TOKENS.paletteHex.surface_parchment[1],
    ally: BRASS_SANDTABLE_TOKENS.paletteHex.actor_enamel[0],
    allyHi: BRASS_SANDTABLE_TOKENS.paletteHex.actor_enamel[1],
    foe: BRASS_SANDTABLE_TOKENS.paletteHex.alert_vermilion[0],
    foeHi: BRASS_SANDTABLE_TOKENS.paletteHex.alert_vermilion[1],
    shieldBody: BRASS_SANDTABLE_TOKENS.paletteHex.surface_parchment[1],
    accent: BRASS_SANDTABLE_TOKENS.paletteHex.accent_brass[0],
    accentHi: BRASS_SANDTABLE_TOKENS.paletteHex.accent_brass[1],
    alert: BRASS_SANDTABLE_TOKENS.paletteHex.alert_vermilion[0],
    alertHi: BRASS_SANDTABLE_TOKENS.paletteHex.alert_vermilion[1],
    shadowRgba: intToRgba(
      BRASS_SANDTABLE_TOKENS.atmosphere.contactShadowColor,
      BRASS_SANDTABLE_TOKENS.atmosphere.contactShadowAlpha,
    ),
    vignetteRgba: intToRgba(
      BRASS_SANDTABLE_TOKENS.atmosphere.vignetteColor,
      BRASS_SANDTABLE_TOKENS.atmosphere.vignetteAlpha,
    ),
    grainAlpha: BRASS_SANDTABLE_TOKENS.atmosphere.grainAlpha,
    surfaceBg: BRASS_SANDTABLE_TOKENS.paletteHex.surface_walnut[0],
  },
};

export function resolveInitialThemeId(search: string): RailThemeId {
  const raw = new URLSearchParams(search).get('theme');
  return raw === 'brass-sandtable' ? 'brass-sandtable' : 'rail-foundry';
}

export function applyThemeCss(theme: BoardVisualTheme): void {
  if (typeof document === 'undefined') return;
  const id = 'gk-rail-breach-theme-tokens';
  let style = document.getElementById(id) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement('style');
    style.id = id;
    document.head.appendChild(style);
  }
  style.textContent = theme.cssText;
  document.documentElement.dataset.theme = theme.id;
}

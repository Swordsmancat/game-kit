import { createServiceToken, type GamePlugin } from '@game-kit/core';
import { UI_CORE_SERVICE } from '@game-kit/plugin-ui-core';
import {
  bindHoldRepeat,
  createArtifactButton,
  createArtifactPanel,
  createDeltaTooltip,
  createIconNodeButton,
  createIntentBadge,
  createLagMeter,
  createPreviewOverlay,
} from './components';
import type { UiChromeStyle, UiKitOptions } from './pure';
import { injectUiKitStyles } from './styles';

export const UI_KIT_PLUGIN_ID = 'ui-kit';

export interface UiKitService {
  readonly enabled: boolean;
  readonly chromeStyle: UiChromeStyle;
  readonly panel: typeof createArtifactPanel;
  readonly button: typeof createArtifactButton;
  readonly lagMeter: typeof createLagMeter;
  readonly deltaTooltip: typeof createDeltaTooltip;
  readonly previewOverlay: typeof createPreviewOverlay;
  readonly intentBadge: typeof createIntentBadge;
  readonly iconNode: typeof createIconNodeButton;
  readonly bindHoldRepeat: typeof bindHoldRepeat;
}

export const UI_KIT_SERVICE = createServiceToken<UiKitService>('ui-kit');

export function createUiKitPlugin(options: UiKitOptions = {}): GamePlugin {
  return {
    id: UI_KIT_PLUGIN_ID,
    requires: [UI_CORE_SERVICE],
    setup(ctx) {
      const enabled = options.enabled !== false;
      const chromeStyle: UiChromeStyle = options.chromeStyle ?? 'bevel-cut';
      if (enabled && options.injectStyles !== false && typeof document !== 'undefined') {
        const removeStyles = injectUiKitStyles(document);
        ctx.onDispose(removeStyles);
      }
      ctx.provide(UI_KIT_SERVICE, {
        enabled,
        chromeStyle,
        panel(panelOptions, ...children) {
          return createArtifactPanel({ ...panelOptions, chrome: panelOptions?.chrome ?? chromeStyle }, ...children);
        },
        button(buttonOptions, label) {
          return createArtifactButton({ ...buttonOptions, chrome: buttonOptions.chrome ?? chromeStyle }, label);
        },
        lagMeter: createLagMeter,
        deltaTooltip: createDeltaTooltip,
        previewOverlay: createPreviewOverlay,
        intentBadge: createIntentBadge,
        iconNode: createIconNodeButton,
        bindHoldRepeat,
      });
    },
  };
}

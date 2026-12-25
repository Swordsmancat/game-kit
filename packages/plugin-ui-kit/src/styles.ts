/**
 * Game-grade UI artifact base stylesheet driven purely by `compile_visual_bible.py` CSS tokens.
 * Eliminates SaaS/web-dashboard aesthetics (1px generic borders, system fonts, linear hover fades).
 */

const STYLE_ATTR = 'data-gk-ui-kit';

export const UI_KIT_BASE_STYLES = `
@layer gk-ui-kit {
.gk-panel {
  position: relative;
  background: var(--gk-ui-surface, #1f2533);
  color: var(--gk-ui-ink, #eae4d3);
  border: var(--gk-ui-border-width, 2px) solid var(--gk-ui-border, #5c677d);
  border-radius: var(--gk-ui-corner, 4px);
  font-family: var(--gk-font-body, sans-serif);
  box-shadow: 0 4px 0 rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.12);
  padding: 12px 14px;
}

.gk-panel[data-chrome="pixel-9slice"] {
  font-size: var(--gk-text-md, var(--gk-font-grid, inherit));
  box-shadow: none;
}

.gk-panel[data-chrome="paper-card"] {
  box-shadow:
    0 6px 14px rgba(0, 0, 0, 0.32),
    0 2px 0 rgba(0, 0, 0, 0.25),
    inset 0 0 0 1px rgba(255, 255, 255, 0.28);
}

.gk-panel[data-chrome="bevel-cut"] {
  clip-path: polygon(
    var(--gk-ui-corner, 4px) 0,
    calc(100% - var(--gk-ui-corner, 4px)) 0,
    100% var(--gk-ui-corner, 4px),
    100% calc(100% - var(--gk-ui-corner, 4px)),
    calc(100% - var(--gk-ui-corner, 4px)) 100%,
    var(--gk-ui-corner, 4px) 100%,
    0 calc(100% - var(--gk-ui-corner, 4px)),
    0 var(--gk-ui-corner, 4px)
  );
}

.gk-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 36px;
  padding: 6px 14px;
  cursor: pointer;
  user-select: none;
  font-family: var(--gk-font-display, var(--gk-font-body, sans-serif));
  font-weight: 700;
  letter-spacing: 0.03em;
  color: var(--gk-ui-ink, #eae4d3);
  background: var(--gk-ui-surface, #1f2533);
  border: var(--gk-ui-border-width, 2px) solid var(--gk-ui-border, #5c677d);
  border-radius: var(--gk-ui-corner, 4px);
  box-shadow: 0 var(--gk-ui-press-offset, 2px) 0 rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.16);
  transition: transform 70ms ease-out, box-shadow 70ms ease-out, border-color 90ms ease-out;
}

/* The same four insets reserve layout space and size the unstretched corners.
   Without a texture the ordinary solid border and surface remain visible. */
.gk-panel[data-chrome="pixel-9slice"],
.gk-btn[data-chrome="pixel-9slice"],
.gk-hud-badge[data-chrome="pixel-9slice"],
.gk-intent-badge[data-chrome="pixel-9slice"],
.gk-preview-badge[data-chrome="pixel-9slice"],
.gk-icon-node[data-chrome="pixel-9slice"] {
  border-radius: 0;
  border-width: var(--gk-ui-frame-width, var(--gk-ui-border-width, 2px));
  border-image-source: var(--gk-ui-frame-image, none);
  border-image-slice: var(--gk-ui-frame-slice, 100%) fill;
  border-image-repeat: stretch;
  background-clip: padding-box;
  box-shadow: none;
  image-rendering: pixelated;
  font-synthesis: none;
}

.gk-meter[data-chrome="pixel-9slice"] {
  border-radius: 0;
  image-rendering: pixelated;
  font-synthesis: none;
}

.gk-hud-badge {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 10px;
  color: var(--gk-ui-ink, #eae4d3);
  background: var(--gk-ui-surface, #1f2533);
  border: var(--gk-ui-border-width, 2px) solid var(--gk-ui-border, #5c677d);
  border-radius: var(--gk-ui-corner, 4px);
  font-family: var(--gk-font-mono, monospace);
  font-size: var(--gk-text-sm, var(--gk-font-grid, 14px));
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
  white-space: nowrap;
}

.gk-hud-badge[data-chrome="bevel-cut"] {
  clip-path: polygon(
    var(--gk-ui-corner, 4px) 0,
    calc(100% - var(--gk-ui-corner, 4px)) 0,
    100% var(--gk-ui-corner, 4px),
    100% calc(100% - var(--gk-ui-corner, 4px)),
    calc(100% - var(--gk-ui-corner, 4px)) 100%,
    var(--gk-ui-corner, 4px) 100%,
    0 calc(100% - var(--gk-ui-corner, 4px)),
    0 var(--gk-ui-corner, 4px)
  );
}

.gk-hud-badge[data-tone="accent"] .gk-hud-badge-val { color: var(--gk-ui-accent, #f4b942); }
.gk-hud-badge[data-tone="alert"] .gk-hud-badge-val { color: var(--gk-ui-alert, #e65353); }

.gk-hud-badge-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  image-rendering: pixelated;
}

.gk-hud-badge-val {
  font-weight: 700;
}

.gk-hud-badge-delta {
  font-size: var(--gk-text-xs, var(--gk-font-grid, 12px));
  opacity: 0.85;
}

.gk-btn[data-chrome="pixel-9slice"] {
  font-size: var(--gk-text-md, var(--gk-font-grid, inherit));
  font-weight: 400;
  line-height: 1.5;
  letter-spacing: normal;
  transition: none;
  white-space: normal;
  overflow-wrap: anywhere;
}

.gk-btn[data-chrome="pixel-9slice"][data-variant="accent"] { color: var(--gk-ui-accent, #f4b942); }
.gk-btn[data-chrome="pixel-9slice"][data-variant="alert"] { color: var(--gk-ui-alert, #e65353); }

.gk-btn[data-variant="accent"] {
  border-color: var(--gk-ui-accent, #f4b942);
  box-shadow: 0 var(--gk-ui-press-offset, 2px) 0 rgba(0, 0, 0, 0.52), inset 0 1px 0 rgba(255, 232, 160, 0.25);
}

.gk-btn[data-variant="alert"] {
  border-color: var(--gk-ui-alert, #e65353);
}

.gk-btn:not(:disabled):hover,
.gk-btn:not(:disabled):focus-visible {
  outline: none;
  border-color: var(--gk-ui-accent, #f4b942);
  transform: translateY(-1px);
}

.gk-btn:not(:disabled):active {
  transform: translateY(var(--gk-ui-press-offset, 2px));
  box-shadow: 0 0 0 rgba(0, 0, 0, 0.45);
}

.gk-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
  box-shadow: none;
}

/* A border image covers border-color, so show interaction on the whole frame. */
.gk-btn[data-chrome="pixel-9slice"]:enabled:hover { filter: brightness(1.2); }
.gk-btn[data-chrome="pixel-9slice"]:enabled:focus-visible {
  outline: 2px solid var(--gk-ui-accent, #f4b942);
  outline-offset: 2px;
}
.gk-btn[data-chrome="pixel-9slice"]:enabled:is(:active, [aria-pressed="true"]) {
  filter: brightness(0.8);
  transform: translateY(var(--gk-ui-press-offset, 2px));
  box-shadow: none;
}

.gk-meter {
  position: relative;
  height: max(16px, var(--gk-font-grid, 16px));
  min-width: 96px;
  background: var(--gk-ui-surface-alt, #111520);
  border: var(--gk-ui-border-width, 2px) solid var(--gk-ui-border, #5c677d);
  border-radius: var(--gk-ui-corner, 4px);
  overflow: hidden;
  font-family: var(--gk-font-mono, monospace);
  font-variant-numeric: tabular-nums;
}

.gk-meter-lag,
.gk-meter-fill {
  position: absolute;
  inset: 0 auto 0 0;
  height: 100%;
}

.gk-meter-lag {
  background: var(--gk-ui-accent, #f4b942);
  opacity: 0.8;
}

.gk-meter-fill {
  background: var(--gk-ui-alert, #e65353);
}

.gk-meter[data-danger="true"] {
  border-color: var(--gk-ui-alert, #e65353);
}

.gk-meter-label {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  font-size: var(--gk-font-grid, 11px);
  line-height: var(--gk-font-grid, inherit);
  font-weight: 700;
  color: var(--gk-ui-ink, #eae4d3);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.85);
}

.gk-delta-tooltip {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 140px;
  font-size: var(--gk-text-sm, 14px);
}

.gk-delta-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-variant-numeric: tabular-nums;
}

.gk-delta-val[data-sentiment="positive"] { color: var(--gk-ui-accent, #f4b942); font-weight: 700; }
.gk-delta-val[data-sentiment="negative"],
.gk-delta-val[data-sentiment="risk"] { color: var(--gk-ui-alert, #e65353); font-weight: 700; }

.gk-preview-strip {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
}

.gk-preview-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: var(--gk-ui-corner, 4px);
  border: 1px solid var(--gk-ui-border, #5c677d);
  background: var(--gk-ui-surface-alt, #111520);
  color: var(--gk-ui-ink, #eae4d3);
  font-family: var(--gk-font-mono, monospace);
  font-size: var(--gk-font-grid, 12px);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.gk-preview-badge[data-tone="lethal"],
.gk-preview-badge[data-tone="negative"],
.gk-preview-badge[data-tone="risk"] {
  border-color: var(--gk-ui-alert, #e65353);
  color: var(--gk-ui-alert, #e65353);
}

.gk-preview-badge[data-tone="synergy"],
.gk-preview-badge[data-tone="positive"] {
  border-color: var(--gk-ui-accent, #f4b942);
  color: var(--gk-ui-accent, #f4b942);
}

.gk-intent-badge {
  font-size: var(--gk-font-grid, inherit);
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border: var(--gk-ui-border-width, 2px) solid var(--gk-ui-border, #5c677d);
  border-radius: var(--gk-ui-corner, 4px);
  background: var(--gk-ui-surface-alt, #111520);
  color: var(--gk-ui-ink, #eae4d3);
  font-family: var(--gk-font-mono, monospace);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.gk-intent-badge[data-tone="attack"],
.gk-intent-badge[data-tone="hazard"] {
  border-color: var(--gk-ui-alert, #e65353);
}

.gk-intent-badge[data-tone="buff"] {
  border-color: var(--gk-ui-accent, #f4b942);
}

.gk-icon-node {
  font-family: var(--gk-font-mono, revert);
  font-size: var(--gk-font-grid, revert);
  line-height: var(--gk-font-grid, revert);
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  padding: 0;
  cursor: pointer;
  color: var(--gk-ui-ink, #eae4d3);
  background: var(--gk-ui-surface, #1f2533);
  border: var(--gk-ui-border-width, 2px) solid var(--gk-ui-border, #5c677d);
  border-radius: var(--gk-ui-corner, 4px);
  box-shadow: 0 3px 0 rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.14);
}

.gk-icon-node.is-hidden {
  display: none;
}

.gk-icon-node.gk-tier-keystone,
.gk-icon-node.gk-tier-boss {
  width: 68px;
  height: 68px;
  border: 0;
  clip-path: polygon(16px 0, calc(100% - 16px) 0, 100% 16px, 100% calc(100% - 16px), calc(100% - 16px) 100%, 16px 100%, 0 calc(100% - 16px), 0 16px);
  box-shadow: inset 0 0 0 2.5px var(--gk-node-accent, var(--gk-ui-accent, #f4b942));
}

.gk-icon-node.is-affordable {
  border-color: var(--gk-node-accent, var(--gk-ui-accent, #f4b942));
}

.gk-icon-node.is-sealed {
  opacity: 0.58;
  border-style: dashed;
}

.gk-icon-node-badge {
  position: absolute;
  left: 50%;
  bottom: 3px;
  transform: translateX(-50%);
  padding: 0 4px;
  font-family: var(--gk-font-mono, monospace);
  font-size: var(--gk-font-grid, 9px);
  font-weight: 800;
  line-height: max(13px, var(--gk-font-grid, 13px));
  background: var(--gk-ui-surface-alt, #111520);
  border: 1px solid var(--gk-ui-border, #5c677d);
  pointer-events: none;
}

.gk-icon-node-prog {
  position: absolute;
  left: 8px;
  right: 8px;
  top: 4px;
  height: 3px;
  background: var(--gk-ui-surface-alt, #111520);
  overflow: hidden;
  pointer-events: none;
}

.gk-icon-node-prog-fill {
  display: block;
  height: 100%;
  background: var(--gk-node-accent, var(--gk-ui-accent, #f4b942));
}

@media (prefers-reduced-motion: reduce) {
  .gk-btn {
    transition: none;
  }
  .gk-btn:not(:disabled):hover,
  .gk-btn:not(:disabled):focus-visible,
  .gk-btn:not(:disabled):active,
  .gk-btn[data-chrome="pixel-9slice"]:enabled:is(:active, [aria-pressed="true"]) {
    transform: none;
  }
}
}
`;

export function injectUiKitStyles(doc: Document = document): () => void {
  const existing = doc.head.querySelector(`style[${STYLE_ATTR}]`);
  if (existing) return () => {};
  const style = doc.createElement('style');
  style.setAttribute(STYLE_ATTR, '1');
  style.textContent = UI_KIT_BASE_STYLES;
  doc.head.appendChild(style);
  return () => {
    style.remove();
  };
}

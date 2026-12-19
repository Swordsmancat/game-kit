import { buildBlindTestExportFilename, type BlindTestRecorder } from './pure';

export interface BlindTestExportWidgetOptions {
  readonly container?: HTMLElement;
  readonly position?: 'bottom-right' | 'bottom-left' | 'top-right';
  readonly getExitState?: () => Readonly<Record<string, unknown>>;
  readonly copyLabel?: string;
  readonly downloadLabel?: string;
}

export interface BlindTestExportWidgetHandle {
  readonly element: HTMLElement | null;
  refresh(): void;
  dispose(): void;
}

function formatSummary(recorder: BlindTestRecorder): string {
  const snap = recorder.snapshot();
  const secs = Math.round(snap.durationMs / 1000);
  return `盲测 ${secs}s · ${snap.eventCount}步 · 卡点${snap.idleGaps.length}`;
}

async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to textarea fallback
    }
  }
  if (typeof document === 'undefined' || !document.body) return false;
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', 'true');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = typeof document.execCommand === 'function' && document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

function triggerDownload(filename: string, jsonText: string): boolean {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return false;
  }
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return true;
}

/**
 * Mounts a minimal floating JSON export bar for blind-test playtest builds.
 * Returns a zero-DOM no-op handle when `recorder.enabled` is false or `document` is unavailable.
 */
export function mountBlindTestExportWidget(
  recorder: BlindTestRecorder,
  options: BlindTestExportWidgetOptions = {},
): BlindTestExportWidgetHandle {
  if (!recorder.enabled || typeof document === 'undefined') {
    return { element: null, refresh() {}, dispose() {} };
  }

  const host = options.container ?? document.body;
  if (!host) {
    return { element: null, refresh() {}, dispose() {} };
  }

  const root = document.createElement('div');
  root.dataset.gkTelemetryWidget = '1';
  const pos = options.position ?? 'bottom-right';
  const posCss =
    pos === 'bottom-left'
      ? 'left:12px;bottom:12px;'
      : pos === 'top-right'
        ? 'right:12px;top:12px;'
        : 'right:12px;bottom:12px;';
  root.style.cssText = [
    'position:fixed',
    posCss,
    'z-index:99999',
    'display:flex',
    'align-items:center',
    'gap:6px',
    'padding:5px 8px',
    'border-radius:6px',
    'border:1px solid rgba(255,193,77,0.45)',
    'background:rgba(15,19,26,0.92)',
    'color:#e8eef7',
    'font:600 11px/1.2 system-ui,-apple-system,sans-serif',
    'box-shadow:0 4px 14px rgba(0,0,0,0.45)',
  ].join(';');

  const badge = document.createElement('span');
  badge.dataset.gkTelemetryStatus = '1';
  badge.style.cssText = 'color:#cbd5e1;white-space:nowrap;';
  badge.textContent = formatSummary(recorder);

  const btnStyle =
    'cursor:pointer;padding:3px 7px;border-radius:4px;border:1px solid rgba(255,255,255,0.2);background:#1e293b;color:#f8fafc;font:600 11px/1.2 inherit;';

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.dataset.gkTelemetryCopy = '1';
  copyBtn.style.cssText = btnStyle;
  const copyLabel = options.copyLabel ?? '复制盲测JSON';
  copyBtn.textContent = copyLabel;

  const dlBtn = document.createElement('button');
  dlBtn.type = 'button';
  dlBtn.dataset.gkTelemetryDownload = '1';
  dlBtn.style.cssText = btnStyle;
  const downloadLabel = options.downloadLabel ?? '下载JSON';
  dlBtn.textContent = downloadLabel;

  const refresh = (): void => {
    badge.textContent = formatSummary(recorder);
  };

  const prepareExport = (): string => {
    if (options.getExitState) {
      recorder.markExit(options.getExitState());
    }
    refresh();
    return recorder.exportJson();
  };

  let resetTimer: ReturnType<typeof setTimeout> | null = null;
  const flashLabel = (btn: HTMLButtonElement, tempText: string, baseText: string): void => {
    btn.textContent = tempText;
    if (resetTimer !== null) clearTimeout(resetTimer);
    resetTimer = setTimeout(() => {
      btn.textContent = baseText;
      resetTimer = null;
    }, 1500);
  };

  const onCopy = (): void => {
    const json = prepareExport();
    void copyText(json).then((ok) => {
      flashLabel(copyBtn, ok ? '已复制' : '复制失败', copyLabel);
    });
  };

  const onDownload = (): void => {
    const json = prepareExport();
    const snap = recorder.snapshot();
    const ok = triggerDownload(buildBlindTestExportFilename(snap.gameId, snap.startedAtMs), json);
    flashLabel(dlBtn, ok ? '已下载' : '下载失败', downloadLabel);
  };

  copyBtn.addEventListener('click', onCopy);
  dlBtn.addEventListener('click', onDownload);
  root.addEventListener('pointerenter', refresh);

  root.appendChild(badge);
  root.appendChild(copyBtn);
  root.appendChild(dlBtn);
  host.appendChild(root);

  return {
    element: root,
    refresh,
    dispose() {
      if (resetTimer !== null) clearTimeout(resetTimer);
      copyBtn.removeEventListener('click', onCopy);
      dlBtn.removeEventListener('click', onDownload);
      root.removeEventListener('pointerenter', refresh);
      root.remove();
    },
  };
}

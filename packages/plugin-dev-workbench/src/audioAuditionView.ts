import type { WorkbenchSurface } from './router';

export interface AudioManifestRow {
  readonly role: string;
  readonly file: string;
  readonly shipped: boolean;
  readonly sourceMember: string;
  readonly sourcePage: string;
  readonly fileUrl: string;
  readonly author: string;
  readonly license: string;
  readonly downloaded: string;
  readonly loopFixed: boolean;
  readonly durationS: number;
  readonly sampleRate: number;
  readonly peak: number;
  readonly rmsDb: number;
  readonly seam: number;
}

export interface AudioCandidateManifest {
  readonly events: Readonly<Record<string, readonly AudioManifestRow[]>>;
}

export interface AudioAuditionSurfaceOptions {
  readonly id?: string;
  readonly title?: string;
  /** URL of the `manifest.json` written by `tools/asset-pipelines/import_cc0_audio.py`. */
  readonly manifestUrl: string;
  /** Base URL folder holding candidate `.aud` files (e.g. `'/scripts/audio/candidates/audio/'`). */
  readonly candidateBaseUrl: string;
  /** Map of `eventKey -> shipped asset URL` imported via Vite. */
  readonly shippedUrls: Readonly<Record<string, string>>;
  readonly eventLabels?: Readonly<Record<string, string>>;
  readonly loopEvents?: readonly string[];
}

/**
 * Built-in dev-only audio blind-audition workbench surface (`?sheet=audio`).
 * Displays shipped vs candidate samples with play/stop toggle, DSP metrics, and CC0 license provenance.
 */
export function createAudioAuditionSurface(options: AudioAuditionSurfaceOptions): WorkbenchSurface {
  const loopSet = new Set(options.loopEvents ?? []);

  return {
    group: 'sheet',
    id: options.id ?? 'audio',
    title: options.title ?? 'Audio Audition Sheet',
    description: 'Compare shipped vs CC0 candidate samples, DSP loudness metrics, and license provenance.',

    mount(root) {
      let player: HTMLAudioElement | null = null;
      let playingBtn: HTMLButtonElement | null = null;
      let disposed = false;

      const stop = (): void => {
        if (player) {
          player.pause();
          player = null;
        }
        if (playingBtn) {
          playingBtn.textContent = 'Play';
          playingBtn = null;
        }
      };

      const play = (url: string, loop: boolean, btn: HTMLButtonElement): void => {
        stop();
        player = new Audio(url);
        player.loop = loop;
        void player.play().catch(() => {});
        btn.textContent = 'Stop';
        playingBtn = btn;
      };

      const container = document.createElement('div');
      container.style.cssText = 'padding:16px;font-family:monospace;max-width:1100px;color:#e6ecf5;';
      const heading = document.createElement('h2');
      heading.textContent = options.title ?? 'Audio Audition Sheet';
      const status = document.createElement('p');
      status.textContent = `Loading ${options.manifestUrl}...`;
      container.append(heading, status);
      root.replaceChildren(container);

      void fetch(options.manifestUrl)
        .then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return (await res.json()) as AudioCandidateManifest;
        })
        .then((manifest) => {
          if (disposed) return;
          status.remove();
          for (const [eventKey, rows] of Object.entries(manifest.events)) {
            const section = document.createElement('section');
            section.style.cssText = 'margin:14px 0;padding:12px;border:1px solid #2a3950;border-radius:8px;';
            const title = document.createElement('h3');
            title.style.margin = '0 0 10px 0';
            title.textContent = options.eventLabels?.[eventKey]
              ? `${options.eventLabels[eventKey]} (${eventKey})`
              : eventKey;
            section.append(title);

            const isLoop = loopSet.has(eventKey);
            for (const row of rows) {
              const url = row.shipped
                ? (options.shippedUrls[eventKey] ?? `${options.candidateBaseUrl}${row.file}`)
                : `${options.candidateBaseUrl}${row.file}`;

              const rowEl = document.createElement('div');
              rowEl.style.cssText = `margin-bottom:10px;padding-left:${row.shipped ? '8px;border-left:3px solid #c9a44a;' : '11px;'}`;

              const btn = document.createElement('button');
              btn.type = 'button';
              btn.textContent = 'Play';
              btn.addEventListener('click', () => {
                if (playingBtn === btn) stop();
                else play(url, isLoop, btn);
              });

              const label = document.createElement('strong');
              label.style.margin = '0 8px';
              label.textContent = row.shipped ? `[SHIPPED] ${row.role}` : row.role;

              const metrics = document.createElement('span');
              metrics.style.opacity = '0.8';
              metrics.textContent =
                `${row.file} · ${row.durationS}s · ${row.sampleRate}Hz · peak ${row.peak} · RMS ${row.rmsDb}dB · seam ${row.seam}` +
                (row.loopFixed ? ' · crossfaded' : '');

              const prov = document.createElement('div');
              prov.style.cssText = 'font-size:12px;opacity:0.65;margin-top:3px;';
              prov.textContent = `${row.author} | ${row.license} | ${row.downloaded} | ${row.sourcePage}`;

              rowEl.append(btn, label, metrics, prov);
              section.append(rowEl);
            }
            container.append(section);
          }
        })
        .catch((err: unknown) => {
          if (disposed) return;
          status.textContent = `Failed to load audio manifest: ${err instanceof Error ? err.message : String(err)}`;
        });

      return () => {
        disposed = true;
        stop();
      };
    },
  };
}

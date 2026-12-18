/**
 * Dev-only human console & live parameter tuning workbench surface (`?console=<id>`).
 * Shares the exact same `GameAdapter`, `SessionManager`, and `TuningSession` as CLI and MCP.
 */
import {
  createSessionManager,
  type GameAdapter,
} from '@game-kit/plugin-dev-console/pure';
import type { ParameterValue } from '@game-kit/plugin-tuning/pure';
import type { WorkbenchSurface } from './router';

export interface ConsoleTuningSurfaceOptions {
  readonly id: string;
  readonly title: string;
  readonly description?: string;
  readonly adapter: GameAdapter;
}

export function createConsoleTuningSurface(options: ConsoleTuningSurfaceOptions): WorkbenchSurface {
  return {
    group: 'console',
    id: options.id,
    title: options.title,
    description: options.description,
    mount(root) {
      const manager = createSessionManager();
      manager.registerAdapter(options.adapter);
      const started = manager.startSession({
        game: options.adapter.id,
        session: `${options.adapter.id}-workbench`,
        mode: 'headless',
      });
      const sessionId = started.session ?? `${options.adapter.id}-workbench`;

      const wrap = document.createElement('div');
      wrap.dataset.testid = 'dev-console-surface';
      wrap.style.cssText = 'padding:16px;font-family:monospace;color:#e5eefc;background:#0f172a;min-height:100vh;';

      const heading = document.createElement('h2');
      heading.textContent = `${options.title} (${options.adapter.id} v${options.adapter.gameVersion})`;
      wrap.appendChild(heading);

      const statusEl = document.createElement('pre');
      statusEl.dataset.testid = 'console-status';
      const stateEl = document.createElement('pre');
      stateEl.dataset.testid = 'console-state';
      const diffEl = document.createElement('pre');
      diffEl.dataset.testid = 'console-tuning-diff';
      const reproEl = document.createElement('pre');
      reproEl.dataset.testid = 'console-repro';

      const refresh = (lastMsg = 'Ready'): void => {
        statusEl.textContent = lastMsg;
        const st = manager.queryState({ session: sessionId });
        stateEl.textContent = JSON.stringify(st.data, null, 2);
        const diff = manager.tune({ session: sessionId, op: 'diff' });
        diffEl.textContent = JSON.stringify(diff.data, null, 2);
        const rec = manager.recordRepro(sessionId);
        reproEl.textContent = JSON.stringify(rec.data, null, 2);
      };

      // Parameter tuning controls
      const tuneSection = document.createElement('section');
      const tuneTitle = document.createElement('h3');
      tuneTitle.textContent = 'Parameters';
      tuneSection.appendChild(tuneTitle);

      for (const param of options.adapter.parameters.parameters) {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;gap:8px;align-items:center;margin:6px 0;';
        const label = document.createElement('label');
        label.textContent = `${param.id} (${param.boundary}, default=${String(param.defaultValue)}): `;
        const input = document.createElement('input');
        input.dataset.testid = `tune-input-${param.id}`;
        input.value = String(param.defaultValue);
        const btn = document.createElement('button');
        btn.dataset.testid = `tune-apply-${param.id}`;
        btn.textContent = 'Apply';
        btn.addEventListener('click', () => {
          const parsed: ParameterValue =
            param.type === 'bool'
              ? input.value === 'true'
              : param.type === 'enum'
                ? input.value
                : Number(input.value);
          const res = manager.tune({
            session: sessionId,
            op: 'set',
            overrides: { [param.id]: parsed },
          });
          refresh(res.ok ? `Registered ${param.id}=${String(parsed)} (${param.boundary})` : `Error: ${res.error?.message ?? 'invalid'}`);
        });
        row.append(label, input, btn);
        tuneSection.appendChild(row);
      }

      const resetBtn = document.createElement('button');
      resetBtn.dataset.testid = 'console-reset-session';
      resetBtn.textContent = 'Reset Session';
      resetBtn.addEventListener('click', () => {
        manager.resetSession({ session: sessionId });
        refresh('Session reset (nextRun boundary applied)');
      });
      const resetTuneBtn = document.createElement('button');
      resetTuneBtn.dataset.testid = 'console-reset-tuning';
      resetTuneBtn.textContent = 'Reset Overrides';
      resetTuneBtn.addEventListener('click', () => {
        manager.tune({ session: sessionId, op: 'reset' });
        refresh('Defaults registered at each parameter boundary');
      });

      // Quick action dispatch controls
      const actionSection = document.createElement('section');
      const actionTitle = document.createElement('h3');
      actionTitle.textContent = 'Registered Actions';
      actionSection.appendChild(actionTitle);
      for (const act of options.adapter.actions) {
        const btn = document.createElement('button');
        btn.dataset.testid = `console-action-${act.kind}`;
        btn.textContent = `${act.kind} (${JSON.stringify(act.example)})`;
        btn.style.margin = '4px';
        btn.addEventListener('click', () => {
          const res = manager.executeInSession({
            session: sessionId,
            plan: { steps: [{ action: act.example }] },
          });
          refresh(res.ok ? `Executed ${act.kind} (rev=${res.revision})` : `Error: ${res.error?.message ?? 'failed'}`);
        });
        actionSection.appendChild(btn);
      }

      wrap.append(resetBtn, resetTuneBtn, statusEl, tuneSection, actionSection, stateEl, diffEl, reproEl);
      root.replaceChildren(wrap);
      refresh();

      return () => {
        manager.stopSession(sessionId);
      };
    },
  };
}

import type { TutorialStepView } from './model';

export interface TutorialOverlayOptions {
  /** Root container where highlighted `[data-testid]` elements are queried. Default: `document`. */
  readonly searchRoot?: ParentNode;
  /** Container where the coachmark card mounts. Default: `document.body`. */
  readonly mountHost?: HTMLElement;
  /** CSS class toggled on the highlighted target element. Default: `'gk-tutorial-highlight'`. */
  readonly highlightClass?: string;
  /** Optional custom card renderer; when omitted, renders a clean accessible `<aside>`. */
  readonly renderCard?: (
    step: TutorialStepView,
    actions: { readonly onAck: () => void; readonly onSkip: () => void },
  ) => HTMLElement;
  readonly ackLabel?: string;
  readonly skipLabel?: string;
  readonly onAck?: (stepId: string) => void;
  readonly onSkip?: () => void;
}

export interface TutorialOverlay {
  sync(step: TutorialStepView | null): void;
  clear(): void;
  destroy(): void;
}

function findTarget(root: ParentNode, step: TutorialStepView): HTMLElement | null {
  const tryFind = (testId: string | null | undefined): HTMLElement | null => {
    if (!testId) return null;
    return root.querySelector<HTMLElement>(`[data-testid="${CSS.escape(testId)}"]`);
  };
  return tryFind(step.highlightTestId) ?? tryFind(step.alternateHighlightTestId);
}

/**
 * Lightweight DOM highlight & coachmark presenter driven by `TutorialStepView`.
 */
export function createTutorialOverlay(options: TutorialOverlayOptions = {}): TutorialOverlay {
  const highlightClass = options.highlightClass ?? 'gk-tutorial-highlight';
  let highlightedEl: HTMLElement | null = null;
  let cardEl: HTMLElement | null = null;

  const clearHighlight = (): void => {
    if (!highlightedEl) return;
    highlightedEl.classList.remove(highlightClass);
    highlightedEl.removeAttribute('data-tutorial-target');
    highlightedEl = null;
  };

  const clear = (): void => {
    clearHighlight();
    cardEl?.remove();
    cardEl = null;
  };

  const defaultCard = (
    step: TutorialStepView,
    actions: { readonly onAck: () => void; readonly onSkip: () => void },
  ): HTMLElement => {
    const aside = document.createElement('aside');
    aside.className = 'gk-tutorial-card';
    aside.setAttribute('role', 'status');
    aside.dataset.testid = 'tutorial-card';
    aside.dataset.stepId = step.id;

    const head = document.createElement('div');
    head.className = 'gk-tutorial-head';
    const progress = document.createElement('span');
    progress.className = 'gk-tutorial-progress';
    progress.textContent = `${step.stepIndex}/${step.totalSteps}`;
    const title = document.createElement('strong');
    title.textContent = step.title;
    head.append(progress, title);

    const body = document.createElement('p');
    body.textContent = step.body;

    const footer = document.createElement('div');
    footer.className = 'gk-tutorial-actions';

    if (step.requiresAck) {
      const ackBtn = document.createElement('button');
      ackBtn.type = 'button';
      ackBtn.dataset.testid = 'tutorial-ack';
      ackBtn.textContent = options.ackLabel ?? '知道了';
      ackBtn.addEventListener('click', actions.onAck);
      footer.append(ackBtn);
    }

    const skipBtn = document.createElement('button');
    skipBtn.type = 'button';
    skipBtn.dataset.testid = 'tutorial-skip';
    skipBtn.textContent = options.skipLabel ?? '跳过引导';
    skipBtn.addEventListener('click', actions.onSkip);
    footer.append(skipBtn);

    aside.append(head, body, footer);
    return aside;
  };

  return {
    sync(step) {
      if (typeof document === 'undefined') return;
      if (!step) {
        clear();
        return;
      }

      const searchRoot = options.searchRoot ?? document;
      const nextTarget = findTarget(searchRoot, step);
      if (nextTarget !== highlightedEl) {
        clearHighlight();
        if (nextTarget) {
          nextTarget.classList.add(highlightClass);
          nextTarget.setAttribute('data-tutorial-target', step.id);
          highlightedEl = nextTarget;
        }
      }

      const mountHost = options.mountHost ?? document.body;
      const actions = {
        onAck: () => options.onAck?.(step.id),
        onSkip: () => options.onSkip?.(),
      };
      const nextCard = options.renderCard ? options.renderCard(step, actions) : defaultCard(step, actions);
      if (cardEl) cardEl.replaceWith(nextCard);
      else mountHost.appendChild(nextCard);
      cardEl = nextCard;
    },

    clear,
    destroy: clear,
  };
}

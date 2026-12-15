import { describe, expect, it, vi } from 'vitest';
import { createGameHost } from '@game-kit/core';
import { createTutorialPlugin, TUTORIAL_SERVICE, type TutorialService } from '@game-kit/plugin-tutorial';
import { createTutorialEngine, type TutorialRule } from '@game-kit/plugin-tutorial/pure';

interface DemoState {
  readonly active: boolean;
  readonly shopOpen: boolean;
  readonly boughtItem: boolean;
  readonly round: number;
}

const DEMO_RULES: readonly TutorialRule<DemoState, 'open-shop' | 'buy-item' | 'round2-info'>[] = [
  {
    id: 'open-shop',
    stepIndex: 1,
    when: (s) => s.round === 1 && !s.boughtItem && !s.shopOpen,
    highlightTestId: 'btn-open-shop',
    copy: () => ({ title: 'Open Shop', body: 'Click to open the shop.' }),
  },
  {
    id: 'buy-item',
    stepIndex: 2,
    when: (s) => s.round === 1 && !s.boughtItem && s.shopOpen,
    highlightTestId: 'shop-slot-0',
    copy: () => ({ title: 'Buy Herb', body: 'Purchase the first item.' }),
  },
  {
    id: 'round2-info',
    stepIndex: 3,
    requiresAck: true,
    when: (s) => s.round === 2,
    highlightTestId: 'candle-bar',
    copy: () => ({ title: 'Candles', body: 'Each loss snuffs one candle.' }),
  },
];

describe('@game-kit/plugin-tutorial', () => {
  it('derives steps from live state, backtracks cleanly, and handles requiresAck + completion', () => {
    const onComplete = vi.fn();
    const engine = createTutorialEngine({
      rules: DEMO_RULES,
      isActive: (s) => s.active,
      onComplete,
    });

    // Inactive run produces null
    expect(engine.resolve({ active: false, shopOpen: false, boughtItem: false, round: 1 })).toBeNull();

    // Advances from step 1 -> step 2 when shop opens
    const s1 = engine.resolve({ active: true, shopOpen: false, boughtItem: false, round: 1 });
    expect(s1).toMatchObject({ id: 'open-shop', stepIndex: 1, totalSteps: 3, highlightTestId: 'btn-open-shop' });

    const s2 = engine.resolve({ active: true, shopOpen: true, boughtItem: false, round: 1 });
    expect(s2).toMatchObject({ id: 'buy-item', stepIndex: 2, highlightTestId: 'shop-slot-0' });

    // Closing the shop without buying backtracks automatically to step 1!
    const back = engine.resolve({ active: true, shopOpen: false, boughtItem: false, round: 1 });
    expect(back?.id).toBe('open-shop');

    // Info step with requiresAck clears once acknowledged
    const info = engine.resolve({ active: true, shopOpen: false, boughtItem: true, round: 2 });
    expect(info).toMatchObject({ id: 'round2-info', requiresAck: true });
    engine.acknowledge('round2-info');
    expect(engine.isAcknowledged('round2-info')).toBe(true);
    expect(engine.resolve({ active: true, shopOpen: false, boughtItem: true, round: 2 })).toBeNull();

    engine.complete();
    engine.complete();
    expect(engine.isCompleted()).toBe(true);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(engine.resolve({ active: true, shopOpen: false, boughtItem: false, round: 1 })).toBeNull();
  });

  it('mounts on GameHost via createTutorialPlugin without DOM', async () => {
    const host = createGameHost({ appId: 'tut-host', hostBridge: null, storage: null }).use(
      createTutorialPlugin({ rules: DEMO_RULES, overlay: false }),
    );
    await host.start();
    const tut = host.require(TUTORIAL_SERVICE) as unknown as TutorialService<DemoState>;
    expect(tut.sync({ active: true, shopOpen: false, boughtItem: false, round: 1 })?.id).toBe('open-shop');
    await host.dispose();
  });
});

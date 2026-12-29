import { compareValueForecast, mountValuePicker, type ValueForecast } from '@game-kit/plugin-dev-workbench';
import { OUTPOST_EVENTS, OUTPOST_ITEMS, SHOP_ROWS } from '../core/contentCatalog';
import { acceptedEventHull, canPurchaseOffer, type OutpostDomainEvent, type OutpostState } from '../core/outpostState';
import { shopContent } from './shopContent';

type Origin = 'new-run' | 'save' | 'session';
type Change = ValueForecast & { field: 'gold' | 'hull' };

function describe(state: OutpostState, key: string, text: string, shop: Origin, card: Origin, generation: number, step: number) {
  const origins = { save: '存档', 'new-run': '本局生成', session: '开发会话' };
  const frame = { run: state.runId, generation, step, turn: state.turn, text };
  const event = state.activeEvent;
  if (event && key === 'event-preview') {
    const defaults = OUTPOST_EVENTS.find(row => row.id === event.id);
    const shown = /\+([0-9]+) (?:金币|gold)[，,] *(?:船体|hull) (-?\d+)$/u.exec(text);
    const changes: Change[] = [
      { field: 'gold', before: state.gold, shown: shown ? Number(shown[1]) : null, expected: state.gold + event.rewardGold },
      { field: 'hull', before: state.hull, shown: shown ? Number(shown[2]) : null, expected: acceptedEventHull(state.hull, event) },
    ];
    const source = `src/core/contentCatalog.ts#${event.id}`;
    const summary = `${text}  ·  ${origins[card]}\n船体：默认 ${defaults?.hullDelta ?? '?'}，事件卡 ${event.hullDelta}，最低留 1，本次 ${state.hull} → ${acceptedEventHull(state.hull, event)}\n${source}`;
    return { id: event.id, summary, value: { ...frame, source,
      rule: 'src/core/outpostState.ts#resolve_event', origin: card, boundary: 'event_triggered',
      defaults: { gold: defaults?.rewardGold, hull: defaults?.hullDelta },
      active: { gold: event.rewardGold, hull: event.hullDelta }, minimumHull: 1,
      tuning: 'event.convoy.hullDamage', changes, forecast: changes.map(compareValueForecast) } };
  }
  if (!key.startsWith('btn-buy-')) return;
  const id = key.slice('btn-buy-'.length);
  const offer = state.shop.find(item => item.id === id);
  if (!offer) return;
  const definition = OUTPOST_ITEMS.find(item => item.id === id);
  const source = SHOP_ROWS.some(row => row.id === id) ? `${shopContent.source}#items/${id}/cost`
    : definition ? `src/core/contentCatalog.ts#${id}` : 'unknown';
  const shown = /\((\d+)g\)(?: \[SOLD\])?$/u.exec(text.trim());
  const changes: Change[] = [{ field: 'gold', before: state.gold, shown: shown ? -Number(shown[1]) : null, expected: state.gold - offer.cost }];
  const summary = `${text.trim()}  ·  ${origins[shop]}报价 ${offer.cost}，新局默认 ${definition?.cost ?? '?'}\n${source}`;
  return { id, summary, value: { ...frame, source, rule: 'src/core/outpostState.ts#buy_item', origin: shop, boundary: 'nextRun',
    defaultCost: definition?.cost, quote: offer.cost, sold: offer.sold,
    available: canPurchaseOffer(state, offer), changes, forecast: changes.map(compareValueForecast) } };
}

/** The stored quote/card, not today's catalog, is authoritative. Session restores need not be saves. */
export function inspectOutpost(root: HTMLElement, current: () => OutpostState, loaded: boolean) {
  let generation = 0, step = 0;
  let shop: Origin = loaded ? 'save' : 'new-run';
  let card: Origin = shop;
  interface Details { readonly run: string; readonly changes: readonly Change[] }
  const picker = mountValuePicker<Details>(root, element => {
    if (root.querySelector('[data-testid="exclusive-modal"]')) return;
    const key = element.getAttribute('data-testid');
    if (key) return describe(current(), key, element.textContent ?? '', shop, card, generation, step);
  });
  return {
    transition(next: OutpostState, events: readonly OutpostDomainEvent[], restored?: 'session' | 'save') {
      const restart = events.some(event => event.kind === 'run_restarted');
      picker.settle(({ id, value, summary }) => {
        const event = events[0];
        if (restored || events.length !== 1 || !event || next.runId !== value.run) return { result: 'unknown', summary: `${id}：无法关联这一帧` };
        if (!(event.kind === 'event_resolved' && event.eventId === id) &&
            !(event.kind === 'item_bagged' && event.itemId === id)) return { result: 'unrelated', summary: `${id}：下一步未执行所选操作` };
        const declined = event.kind === 'event_resolved' && !event.accepted;
        const changes = value.changes.map(change => {
          const actual = { ...change, after: next[change.field] };
          const status = declined ? (actual.before === actual.after ? 'unchanged' : 'settlement-mismatch') : compareValueForecast(actual);
          return { field: change.field, before: change.before, after: actual.after, status };
        });
        const result = { action: declined ? 'declined' : event.kind, changes };
        const ledger = changes.map(change => `${change.field} ${change.before} → ${change.after} (${change.status})`).join(' · ');
        return { result, summary: `${summary}\n${declined ? '已拒绝' : '实际结算'}：${ledger}` };
      });
      if (restored || restart) {
        generation++;
        step = 0;
        shop = card = restored ?? 'new-run';
      } else {
        step++;
        if (events.some(event => event.kind === 'event_triggered')) card = shop === 'session' ? 'session' : 'new-run';
      }
    },
  };
}

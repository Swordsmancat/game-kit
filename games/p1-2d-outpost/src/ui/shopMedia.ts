import { OUTPOST_ITEMS } from '../core/contentCatalog';

// Browser artwork and sound cues are local, keyed by the same catalog IDs used by the asset audit.
function glyph(shapes: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">${shapes}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
const relic = glyph(`<circle cx="12" cy="12" r="10" fill="#162134" stroke="#f8d985" stroke-width="2"/>
  <path fill="#ff9875" d="m17 4-2 11-6-6Z"/><path fill="#aae9ed" d="m7 20 2-11 6 6Z"/>
  <circle cx="12" cy="12" r="2" fill="#fff4cf"/>`);
const armor = glyph(`<path d="M12 1 22 5v5q0 8-10 13Q2 18 2 10V5Z" fill="#73b4d5" stroke="#cdf6ff"/>
  <path fill="#356297" d="m12 4 7 3v3q0 6-7 10Z"/><path fill="#ffe397" d="m12 5 2 5 4 1-4 1-2 5-2-5-4-1 4-1Z"/>`);

export const shopMedia = new Map(OUTPOST_ITEMS.map(item => [item.id, {
  icon: item.icon === 'sprites/outpost-hull.png' ? armor : relic,
  sound: item.sfx === 'audio/trade-coin.aud' ? 'coin' : 'buy',
}]));

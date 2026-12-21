import { bit, boat, illuminated, posts, type State } from './core/game';

function pennant(post: number, gold: boolean) {
  return `<g transform="translate(${100 * post} 287)">
    <path d="M-21-15V65" stroke="#20182d" stroke-width="7"/><path d="M-22-15V65" stroke="#ffce87" stroke-width="2.5"/>
    <path class="jly-flag" fill="${gold ? '#ffc037' : '#ff542f'}" stroke="#391631" stroke-width="6" stroke-linejoin="round" paint-order="stroke" d="M-22-12C-4-21 8-1 27-11L17 4 27 20C6 29-4 9-22 18Z"/>
    <path fill="none" stroke="#ffe1a7" stroke-width="2" d="M-22-12C-4-21 8-1 27-11L17 4 27 20C6 29-4 9-22 18Z"/>
    <path fill="#fff3c1" d="M0-6Q2 3 10 5 2 6 0 14-2 6-10 4-2 2 0-6"/>
    <path d="M-21-26l5 8-5 7-5-7z" fill="#ffda75" stroke="#351f3a" stroke-width="2"/>
  </g>`;
}

export const lantern = `<g id="jly-lantern">
  <path d="M-8-19h16v7H-8zM-8 13H8v6H-8zM0 19v10" fill="#673033" stroke="#ffce65" stroke-width="2"/>
  <rect x="-16" y="-14" width="32" height="28" rx="12" stroke="currentColor" fill="url(#jly-paper)" stroke-width="2"/>
  <path d="M-5-14q-10 14 0 28M5-14q10 14 0 28M0-14v28" fill="none" stroke="currentColor" stroke-width="1.4"/>
  <path d="M0 21l-3 8h6z" fill="currentColor"/>
</g>`;

export function vessel(state: State) {
  const slot = boat(state);
  const target = state.route[slot]!;
  const preview = state.route[slot + 1] ?? 0;
  const lit = illuminated(state);
  const left = (32 - Math.clz32(target & -target)) * 100;
  const right = (32 - Math.clz32(target)) * 100;
  const x = (left + right) / 2;
  const half = x - left + 70;
  const panels = Array.from({ length: half / 10 - 4 }, (_, i) => `<path transform="translate(${i * 20 - half + 50} 365)" d="M-7 0l7-5 7 5-7 5z"/>`).join('');
  const previewFlags = posts.map(post => !(preview & bit(post)) ? '' : `<g transform="translate(${post * 100} 233)" stroke-linecap="round">
    <path d="M-13 15v-26l26 9-26 9" fill="#191d42" stroke="#191d42" stroke-width="7"/>
    <path d="M-13 15v-26l26 9-26 9" fill="none" stroke="#94cdff" stroke-linejoin="round" stroke-width="3"/>
  </g>`).join('');
  return `${previewFlags}<g${slot && state.step % 5 === 0 ? ' class="jly-arrive"' : ''}>
    ${pennant(left / 100, lit)}${pennant(right / 100, lit)}
    <g transform="translate(${x} 0)">
      <ellipse cy="379" rx="${half - 6}" ry="9" fill="#130f2b" opacity=".72"/>
      <path d="M-${half} 380h${half * 2}m-${half * 1.65} 5h${half * 1.1}m-53 5h90" stroke="#91c0ff" opacity=".69" stroke-width="2"/>
      <path d="M-53 353v-43h106v43" fill="#35203e" stroke="#170f2d" stroke-width="5"/>
      <path d="M-47 348v-35h25v35zm69 0v-35h25v35z" fill="${lit ? 'url(#jly-window)' : '#55527b'}"/>
      <path d="M-40 313v35m10 0v-35m60 0v35m10 0v-35m-88 11h96m-96 16h96" fill="none" stroke="#34213b" stroke-width="3"/>
      <path d="M-72 288Q-53 307-26 287L0 281 26 287Q53 307 72 288Q64 307 51 309H-51Q-64 307-72 288Z" fill="#1b193b" stroke="#ffb769" stroke-width="2"/>
      <path d="M-61 299Q-30 305-14 291H14Q30 305 61 299L45 306H-45Z" fill="#81404b"/>
      <path d="M-20 307H20V353H-20Z" fill="#130e2c"/>
      <path d="M-${half} 332Q-${half - 30} 353-${half - 83} 350H${half - 83}Q${half - 30} 353 ${half} 332Q${half - 17} 368 ${half - 48} 378H-${half - 48}Q-${half - 17} 368-${half} 332Z" fill="#7b333f" stroke="#171127" stroke-linejoin="round" stroke-width="6"/>
      <path d="M-${half - 23} 353Q-${half - 9} 374-${half - 62} 378H${half - 62}Q${half - 9} 374 ${half - 23} 353L${half - 70} 357H-${half - 70}Z" fill="#251730"/>
      <path d="M-${half} 332Q-${half - 30} 353-${half - 83} 350H${half - 83}Q${half - 30} 353 ${half} 332" fill="none" stroke="#ffbb67" stroke-width="4"/>
      <path d="M-${half - 44} 372H${half - 44}" stroke="#d06750" stroke-width="3"/>
      <g fill="#ae5949">${panels}</g>
      <g transform="translate(0 328)" color="${lit ? '#ffe289' : '#9eb6ee'}">
        ${lit ? '<circle r="78" fill="url(#jly-glow)"/>' : ''}
        <use href="#jly-lantern"/>
        ${lit ? '<circle r="10" fill="#fff0a1" opacity=".78"/>' : ''}
      </g>
    </g>
  </g>`;
}

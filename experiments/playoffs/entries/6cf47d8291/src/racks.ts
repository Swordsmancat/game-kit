import { bit, posts, rules, segment, type State } from './core/game';

const strands = Array.from({ length: 25 }, (_, i) => {
  const reach = (i - 12) * 7;
  const peak = 57 + (i * 23) % 62;
  const fall = 125 + (i * 37) % 85 - Math.abs(reach) * 0.54;
  const trace = `M0 0Q${reach * 1.25} -${peak} ${reach} ${fall}`;
  return `<path d="${trace}" stroke="url(#jly-silk)" stroke-width="${i % 3 ? 1.7 : 3.1}"/>
    <path d="${trace}" stroke="#fff1a7" stroke-width="2.5" stroke-dasharray="1 ${10 + i % 14} 3 38"/>
    <path d="M${reach} ${fall - 9}v9" stroke="#ffd166" stroke-width="2.3"/>`;
}).join('');

export const rackDefs = `<defs>
  <linearGradient id="jly-silk" x2="0" y2="1"><stop stop-color="#ffffdf"/><stop offset=".34" stop-color="#ffde72"/><stop offset="1" stop-color="#ff8526" stop-opacity=".36"/></linearGradient>
  <radialGradient id="jly-bud" cx=".36" cy=".35" r=".65"><stop stop-color="#ffdc60"/><stop offset=".28" stop-color="#ff7a31"/><stop offset=".66" stop-color="#ff4028"/><stop offset=".94" stop-color="#a31736"/><stop offset="1" stop-color="#ff6f38"/></radialGradient>
  <linearGradient id="jly-metal" x2="0" y2="1"><stop stop-color="#d3e6ff"/><stop offset=".3" stop-color="#6e89c5"/><stop offset=".7" stop-color="#43508c"/><stop offset="1" stop-color="#92b9f6"/></linearGradient>
  <g id="jly-rain" fill="none" stroke-linecap="round">
    <ellipse cy="65" rx="87" ry="153" fill="url(#jly-haze)"/>${strands}
  </g>
  <g id="jly-bloom">
    <circle r="52" fill="url(#jly-glow)"/>
    <circle r="23" fill="url(#jly-bud)" stroke="#ffad47" stroke-width="2"/>
    <path fill="#ffdb65" d="M-2-17C1-6-16-7-12 6Q-10 16 1 16C15 16 17 6 11-4Q10 2 7 3C8-7 5-11-2-17"/>
    <path fill="#fffacf" d="M1-5Q2 1-4 5C-12 18 13 18 6 5Z"/>
    <path fill="none" stroke="#fff3b7" stroke-width="3" stroke-linecap="round" d="M-17-8q2-6 9-8"/>
  </g>
  <g id="jly-empty">
    <circle r="22" stroke="#6581bd" fill="#141536" stroke-width="2" stroke-dasharray="3 4"/>
    <path d="M-8 0h16M0-8V8" stroke="#8cafe4" stroke-width="3" stroke-linecap="round"/>
  </g>
  <g id="jly-rack">
    <path d="M-9-53H9L6-34H-6Z" fill="#393869" stroke="#17142f" stroke-width="4"/>
    <path d="M-10-47h20m-19 5H9" stroke="currentColor" stroke-width="3"/>
    <path d="M-39-7H39V7H-39Z" fill="#18152f" stroke="currentColor" stroke-width="2"/>
    <path d="M-13-33H13L33-13V13L13 33H-13L-33 13V-13Z" stroke="#100e24" stroke-width="6" fill="#18152f"/>
    <path d="M-13-33H13L33-13V13L13 33H-13L-33 13V-13Z" stroke="currentColor" stroke-width="3" fill="none"/>
    <circle r="27" fill="#261932" stroke="currentColor" stroke-width="1.5"/>
    <path d="M0-37l6 5-6 5-6-5zM0 37l6-5-6-5-6 5z" fill="currentColor"/>
  </g>
  <g id="jly-pointer">
    <path d="M-16-83H16L0-60Z" fill="#ffcd54" stroke="#fff1b4" stroke-width="2" stroke-linejoin="round"/>
    <path d="M-13-81H13L0-76Z" fill="#fff9d0"/>
    <circle r="41" stroke="#ffde79" stroke-width="3" fill="none"/>
    <circle r="45" stroke="#fff9db" stroke-width="5" fill="none" stroke-dasharray="12 58.69" stroke-dashoffset="6"/>
  </g>
</defs>`;

export function sparks(s: State) {
  if (!s.last) return '';
  const x = s.last * 100;
  const flight = `M400 417Q${x} 303 ${x} 150`;
  const flash = `<g transform="translate(${x} 150)"><path class="jly-flash" d="M0-62L10-12 44-44 15-6 63 0 12 7 39 43 8 13 0 64-8 13-39 43-12 7-63 0-15-6-44-44-10-12Z" fill="#fffde8"/></g>`;
  if (!s.burst) return `<path class="jly-flight" d="${flight}" pathLength="1" stroke="#ffb342" stroke-linecap="round" stroke-width="9" fill="none"/>${flash}`;
  const fans = posts.map(post => !(s.burst & bit(post)) ? '' : `<g transform="translate(${post * 100} 150)"><use class="jly-fan" href="#jly-rain" style="animation-delay:${Math.abs(s.last - post) * 40}ms"/></g>`).join('');
  return fans + flash;
}

export function racks(s: State) {
  const moves = rules.moves(s);
  const active = moves.length > 0;
  let css = '';
  let rail = '<path d="M24 97Q46 87 100 97H700Q754 87 776 97" fill="none" stroke="#110e2b" stroke-width="6"/><path d="M24 96Q46 86 100 96H700Q754 86 776 96" fill="none" stroke="#7877ab" stroke-width="2"/>';
  let arcs = '';
  let cells = '';
  for (const post of posts) {
    const x = post * 100;
    const mask = bit(post);
    const run = segment(s.buds, mask);
    const move = moves[post - 1];
    const label = run ? '引爆红苞' : '挂红苞';
    const lit = run ? `jly-run${run}` : '';
    if (active) {
      const now = `.jly:has(.jly-post${post}[data-now])`;
      css += `${now} .jly-arc${post}{opacity:.86}`;
      if (run) css += `${now} .${lit}{opacity:1}`;
      arcs += `<path class="jly-arc jly-arc${post}" d="M400 410Q${x} 303 ${x} 150"/>`;
    }
    if (post < 7) {
      const joined = run & (mask << 1);
      const wire = `M${x + 32} 150q18 8 36 0`;
      rail += `<path d="${wire}" fill="none" stroke="#17132e" stroke-width="9"/><path d="${wire}" fill="none" stroke="${joined ? '#ff7641' : '#8274a2'}" stroke-width="${joined ? 4 : 2}"/>`;
      if (joined) rail += `<path class="jly-live ${lit}" d="${wire}" fill="none" stroke="#fff6ad" stroke-width="6"/>`;
    }
    cells += `<g transform="translate(${x} 150)" class="jly-post${post} jly-post" color="${run ? '#ee9754' : '#83a3dd'}" ${move ? `data-beat data-play="${move}" role="button" tabindex="0" aria-label="第${post}架，${label}"` : ''}>
      <rect x="-49" y="-89" width="98" height="156" rx="14" fill="transparent"/>
      <use href="#jly-rack"/>
      <g${s.last === post && !s.burst ? ' class="jly-hang"' : ''}><use href="${run ? '#jly-bloom' : '#jly-empty'}"/></g>
      ${run ? `<circle class="jly-live ${lit}" r="28" stroke="#ffe585" stroke-width="3" fill="none"/>` : ''}
      <path d="M-13 41Q0 37 13 41V60Q0 64-13 60Z" fill="#13132f"/>
      <text y="58" text-anchor="middle" fill="#fff4da" font-size="20" font-weight="700">${post}</text>
      ${active ? '<use class="jly-pointer" href="#jly-pointer"/>' : ''}
    </g>`;
  }
  return {
    css, arcs,
    clock: `<svg class="jly-rail" width="800" height="160" viewBox="0 60 800 160" ${active ? 'data-clock="2000" data-once' : ''}>${rail}${cells}</svg>`,
  };
}

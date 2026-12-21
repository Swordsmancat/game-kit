import { delivered, result, title, type State } from './core/game';
import { channel, gate, lanes, stops } from './core/river';
import { floating, moorings, shadows } from './art/lights';
import { motion } from './art/motion';
import { bridge, objects } from './art/objects';
import { centers, water } from './art/water';

function heading(s: State): string {
  const reason = result(s);
  const color = reason === 'win' ? '#ffcf6c' : reason ? '#ff7162' : '#fff6dc';
  return `<path d="M0 0H800V56H0Z" fill="#0d2840"/>
    <path d="M0 55H800" stroke="#61d5cd" stroke-width="2" opacity=".5"/>
    <g transform="translate(36 27) scale(.8)"><use href="#wh-petals" fill="#ff7162" stroke="#ffcf6c" stroke-width="2"/>
      <path d="M0-22Q-9-9 0-8Q9-9 0-22" fill="#ffcf6c"/></g>
    <text x="122" y="37" fill="#fff6dc" font-size="28" letter-spacing="2">水巷花灯</text>
    <text x="407" y="36" fill="${color}" font-size="22">${title(s)}</text>
    <path d="M621 30Q628 23 635 30T649 30M621 37Q628 30 635 37T649 37" stroke="#61d5cd" stroke-width="3" fill="none" stroke-linecap="round"/>
    <text x="719" y="36" fill="#fff6dc" font-size="23">余 <tspan fill="#ffcf6c" font-size="34">${s.beats}</tspan> 拍</text>`;
}

const names = ['左', '中', '右'];

export function render(s: State): string {
  const outcome = result(s);
  const rings = delivered(s) ? ` data-rings="${s.chain}"` : '';
  let controls = '';
  let rafts = '';
  for (const lane of lanes) {
    const x = centers[lane];
    const active = channel(s.water, lane) !== 0;
    const held = stops[lane] === s.last;
    const retracting = !active && !!(s.incoming & gate(lane));
    rafts += `<g transform="translate(${x} 85)">
      <path d="M-58 0H58" stroke="#0d2840" stroke-width="10" stroke-linecap="round"/>
      <path d="M-58 0H58" stroke="#61d5cd" stroke-opacity=".48" stroke-width="3" stroke-linecap="round"/>`;
    if (active || retracting) {
      const effect = retracting ? ' wh-leaving' : held ? ' wh-was-held' : '';
      rafts += `<g class="wh-raft wh-raft-${lane}${effect}">
        <ellipse cy="17" rx="56" ry="12" fill="#0d2840" opacity=".74"/>
        <use href="#wh-stop"/>
      </g>`;
      if (held) rafts += `<path d="M-45 28H-26M26 28H45" stroke="#ffcf6c" stroke-width="3" stroke-linecap="round"/>`;
    }
    rafts += '</g>';
    if (!outcome && active) {
      controls += `<button type="button" class="wh-${stops[lane]}" data-play="${stops[lane]}" aria-label="停${names[lane]}巷一拍" style="left:${x - 62}px;top:60px;width:124px;height:50px"></button>`;
    }
  }
  if (!outcome) controls += '<button type="button" class="wh-flow" data-play="flow" aria-label="点桥齐流，所有花灯前进一标" style="left:180px;top:392px;width:440px;height:69px"></button>';
  return `<div class="wh-board" tabindex="-1"${rings}${s.last ? ' data-flight="500"' : ''}${outcome === 'win' ? ' data-chime' : ''}>
    ${motion}<svg viewBox="0 0 800 560" width="800" height="560" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="水巷花灯，${title(s)}，余${s.beats}拍">
      ${water}${objects}${rafts}${bridge}${shadows(s)}${floating(s)}${moorings(s)}${heading(s)}
    </svg>${controls}
  </div>`;
}

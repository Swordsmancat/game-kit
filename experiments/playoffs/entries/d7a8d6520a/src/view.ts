import { rules } from './core/game';
import { budget, closed, missing, need, previousMask, type State } from './core/loom';
import { motion, pressStyle } from './motion';
import { ice, light, night, points, rose, sky, sun } from './sky';
import { hook, lines, needle, preview, stars } from './threads';
import { wings } from './wings';

const names = ['金环','头星','尾星','右身星','左根星','右根星','左上内星','左上外星','左下内星','左下外星','右上内星','右上外星','右下内星','右下外星'];

function title(s: State) {
  const counts = [['余针',s.left,s.left < need(s) ? rose : sun],['未缝',missing(s),ice],['最少需',need(s),s.retreats ? rose : light]] as const;
  return `<rect y="59" width="800" height="1.5" fill="url(#mbBorder)"/>
    <g transform="translate(44 29)">
      <circle r="29" fill="url(#mbSun)" opacity=".48"/>
      <path d="M7-17A18 18 0 1 0 17 6A16 16 0 0 1 7-17" fill="${sun}"/>
      <use href="#mbStar" transform="translate(9 -6) scale(.46)" fill="${light}"/>
    </g>
    <text x="76" y="40" fill="${light}" font-size="29" style="letter-spacing:5px">月下蝶</text>
    ${counts.map(([label, value, color], i) => `<g transform="translate(${412+i*158} 0)">
      <text x="-10" y="37" text-anchor="end" fill="${light}" font-size="19">${label}</text>
      <text y="40" fill="${color}" font-size="27">${value}</text>
    </g>`).join('')}`;
}

function guidance(s: State, won: boolean, lost: boolean) {
  let message = '缝完所有虚线，回到金环';
  let detail = '';
  if (won) {
    message = '月下蝶展翅';
    detail = `共用 ${budget - s.left} 针`;
  } else if (lost || s.retreats) {
    message = lost ? `还差 ${need(s) - s.left} 针` : `星线断开，至少退 ${s.retreats} 针`;
    detail = `未缝 ${missing(s)} 段，拆回再缝另需 ${2*s.retreats} 针`;
    if (!s.retreats) detail += '　拆去一段，还要重新缝上';
  }
  const color = lost || s.retreats ? rose : sun;
  return `<rect y="488" width="800" height="1.5" fill="url(#mbBorder)"/>
    <text x="400" y="516" font-size="23" fill="${color}" text-anchor="middle">${message}</text>
    <g font-size="18" fill="${light}">
      ${detail ? `<text x="400" y="546" text-anchor="middle">${detail}</text>` : `
        <circle cx="238" cy="540" r="10" fill="none" stroke="${light}" stroke-width="2.3" stroke-dasharray="4 3"/>
        <text x="258" y="546">点邻星缝一针</text>
        <g transform="translate(430 540)">${hook()}</g><text x="450" y="546">点前星拆一针</text>`}
    </g>`;
}

export function render(s: State): string {
  const ending = rules.end(s), won = ending?.won === true, lost = ending?.won === false;
  const here = s.trail[s.trail.length - 1]!;
  const before = previousMask(s);
  const bloom = [0,1,2,3].some(w => closed(s.mask,w) && !closed(before,w));
  const sound = s.removed === null && s.trail.length > 1 && !lost
    ? ` data-rings="${bloom ? 3 : 1}"${bloom || won ? ' data-chime=""' : ''}` : '';
  let buttons = '', previews = '', style = motion;
  for (const move of rules.moves(s)) {
    const undo = move.startsWith('undo-'), to = Number(move.slice(4 + Number(undo)));
    const [x,y] = points[to]!;
    buttons += `<button type="button" aria-label="${undo ? '拆回' : '缝到'}${names[to]}" class="mb-tap mb-pick${to}" style="left:${x-29}px;top:${y-29}px" data-play="${move}"></button>`;
    style += pressStyle(to);
    previews += preview(here,to,undo);
  }
  return `<div class="mb-sky${ending ? ' mb-over' : ''}" tabindex="-1" style="--bg:${night};--main:${ice};--hot:${rose};--alt:${sun};--ink:${light}"${sound}>
    <style>${style}</style>
    <svg width="800" height="560" viewBox="0 0 800 560" aria-label="月下蝶星图" xmlns="http://www.w3.org/2000/svg">
      ${sky}${wings(s,before,won)}${lines(s,won,lost)}${previews}${stars(s)}${needle(s)}
      ${title(s)}${guidance(s,won,lost)}
    </svg>${buttons}</div>`;
}

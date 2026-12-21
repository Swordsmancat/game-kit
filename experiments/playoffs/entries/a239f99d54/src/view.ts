import { directions, landing, rules, slope, type Direction, type State, type Trace } from './core/game';
import { columns, cream, creatures, gold, ink, lava, scene } from './art';
import { arrow, bird, burst, guides, preview, shadows, stolen, track } from './flight';
import { style } from './style';

const names = { left: '左斜喷', up: '直喷', right: '右斜喷' };
function button(col: number, d: Direction, index: number) {
  const next = landing(col,d);
  return `<button type="button" data-play="${d}" style="left:${126+index*190}px"><svg width="168" height="68" viewBox="0 0 168 68">
  <path fill="${lava}" d="M1 19L14 6 147 3 165 15 167 52 152 67 18 67 1 56Z"/>
  <path fill="${gold}" d="M1 16L16 1 146 0 165 11 166 48 151 62 17 62 1 50Z"/>
  <path fill="${ink}" d="M6 18L18 5 144 4 161 14 162 46 149 58 20 58 6 48Z"/>
  <path fill="${cream}" opacity=".13" d="M6 18L18 5 144 4 161 14 161 25 6 36Z"/>
  <path fill="${lava}" d="M6 29L20 25 13 33 24 36 6 36ZM161 31L150 37 154 28 145 24 161 24Z"/>
  ${arrow(d,42,21,1.06,lava)}<text x="99" y="29" font-size="22" fill="${cream}">${names[d]}</text>
  <use href="#dr-print" x="38" y="47" fill="${gold}"/><text x="96" y="52" font-size="16" fill="${gold}">${col === next ? '留在' : '滑到'}第 ${next} 列</text>
  </svg></button>`;
}
function dragon(col: number, last: Trace | undefined, won: boolean) {
  const dx = last ? (last.from - col)*100 : 0;
  const aim = last ? slope[last.aim] : 0;
  return `<g transform="translate(${col*100} 424)"><g class="recoil" style="--dx:${dx}px;--bounce:${-aim*5}px;--turn:${aim*6}px">
  <ellipse cy="1" rx="31" ry="5" fill="${ink}" opacity=".55"/>
  <g class="${won ? 'rest' : 'breath'}"><use href="#dr-body"/><g class="head"><g ${last ? 'class="tap"' : ''}><use href="#dr-head"/></g></g></g></g></g>`;
}

export function render(s: State): string {
  const end = rules.end(s), last = s.traces[s.traces.length-1];
  const showCause = end && s.crows.some(c => !c.height && c.col === s.dragon);
  return `<div tabindex="-1" class="drake${last ? ' fired' : ''}"${last ? ' data-flight="500"' : ''}${s.hits.length ? ` data-rings="${s.hits.length}"` : ''}${end?.won ? ' data-chime="1"' : ''}>${style}
  <svg width="800" height="560" viewBox="0 0 800 560" stroke-linejoin="round" stroke-linecap="round">
  ${scene}${creatures}
  <g fill="${cream}"><text x="105" y="32" fill="${gold}" font-size="27" letter-spacing="3">幼龙守巢</text><text x="400" y="30" font-size="20">点箭喷火，斜喷反向滑一格</text><use href="#dr-feather" x="626" y="23" fill="${ink}" stroke="${gold}" stroke-width="1.8"/><text x="706" y="30" font-size="21">还剩 ${s.crows.length} 只</text></g>
  <path d="M0 118L31 109 43 122 40 198 24 210 0 200Z" fill="${ink}"/>
  ${Array.from(s.name).map((letter,i) => `<text x="20" y="${140+23*i}" fill="${gold}" font-size="18">${letter}</text>`).join('')}
  ${columns.map(c => `<g transform="translate(${c*100} 449)"><g class="${end?.won ? 'saved' : end && s.crows.some(b => b.col === c && !b.height) ? 'taken' : ''}" style="--delay:${500+65*c}ms"><use href="#dr-egg"/></g></g>`).join('')}
  ${end ? '' : `<g class="fresh">${guides(s)}${shadows(s)}</g>`}
  ${s.crows.map(c => c.height ? bird(c,s,!end) : '').join('')}
  ${last ? burst(last,s.hits,!!end && !end.won) : ''}
  ${dragon(s.dragon,last,!!end?.won)}
  <g class="fresh">${s.traces.map((t,i) => track(t,i<s.traces.length-1)).join('')}</g>
  ${end ? s.crows.map(c => c.height ? '' : stolen(c.col*100)).join('') : preview(s)}
  ${end ? `<g class="fresh"><text x="400" y="${showCause ? 510 : 525}" font-size="27" fill="${gold}">${end.title}</text>${showCause ? `<text x="400" y="540" fill="${cream}" font-size="19">${end.detail}</text>` : ''}</g>` : ''}
  </svg>${end ? '' : directions.map((d,i) => button(s.dragon,d,i)).join('')}</div>`;
}

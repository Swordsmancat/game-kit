import { beacon, cols, count, directions, fly, gates, head, ready, rules, totals } from './core/game';
import type { Direction, State } from './core/game';
import { coast, lighthouse } from './coast';
import { inks, paper, rotor } from './paper';

const label = { left: '左', up: '上', down: '下', right: '右' };
const angle = { left: -90, up: 0, down: 180, right: 90 };
const offset = { left: -1, up: -cols, down: cols, right: 1 };
const x = (p: number) => 100 + (p % cols) * 50;
const y = (p: number) => 74 + Math.floor(p / cols) * 50;
const xy = (p: number) => `${x(p)},${y(p)}`;
const names = ['红', '黄', '蓝'];

const styles = `<style>
.kp-field{position:absolute;inset:0;width:800px;height:560px;overflow:hidden;isolation:isolate;background:#14304b;color:#fff6df;font-family:system-ui,sans-serif;user-select:none}
.kp-field *{box-sizing:border-box}
.kp-scene{display:block;width:800px;height:560px;font-weight:750;font-size:16px;fill:#fff6df}
.kp-field .kp-key{position:absolute;top:507px;width:55px;height:43px;background:linear-gradient(#387895,#245875);color:#fff8e1;border:2px solid #76cbd1;border-radius:14px;padding:0;box-shadow:0 4px #0d2037,inset 0 -3px #1b4460;display:grid;place-items:center;overflow:visible;cursor:pointer;outline-offset:3px;appearance:none;touch-action:manipulation}
.kp-field .kp-key:is(:hover,:focus-visible,:active){background:linear-gradient(#fff5ae,#ffc142);color:#14304b;border-color:#fff7c8;box-shadow:0 4px #8c4527,inset 0 -3px #ed9836}
.kp-field .kp-key:disabled{opacity:.33;cursor:default}
.kp-wheel{position:absolute;display:grid;place-items:center;width:46px;height:46px;background:transparent;border-radius:50%;filter:drop-shadow(0 2px 2px #11405e78);transition:scale .15s}
.kp-key:is(:hover,:focus-visible,:active) .kp-wheel{scale:1.15}
.kp-spin{animation:kp-rotate 7s linear infinite;transform-origin:0 0}
.kp-key:is(:hover,:focus-visible,:active) .kp-spin{animation-duration:1.4s}
.kp-flag{filter:drop-shadow(0 2px 1px #11335455);animation:kp-breeze 2s ease-in-out infinite alternate;transform-origin:-12px 12px}
.kp-shadow{filter:drop-shadow(1px 4px 2px #102c4f65)}
.kp-wingbeat{animation:kp-wingbeat 1.8s ease-in-out infinite alternate}
.kp-flight{animation:kp-flight .23s cubic-bezier(.24,.7,.31,1.18) both}
.kp-trick{animation:kp-tight .74s ease-out forwards;transform-box:fill-box;transform-origin:center}
.kp-prize{animation:kp-flight .68s cubic-bezier(.4,-.25,.2,1) both}
.kp-dash{animation:kp-dash 1.3s linear infinite}
.kp-win{animation:kp-win 1.4s alternate ease-in-out infinite}
.kp-preview{display:none;pointer-events:none}
${directions.map(d => `.playfield[data-aim="${d}"] .kp-preview-${d},.playfield:not([data-aim]) .kp-field:has(.kp-${d}:is(:active,:hover,:focus-visible)) .kp-preview-${d}{display:inline}`).join('\n')}
@keyframes kp-rotate{to{transform:rotate(360deg)}}
@keyframes kp-breeze{from{transform:skewY(-4deg)}to{transform:skewY(6deg)}}
@keyframes kp-wingbeat{from{transform:rotate(-4deg) translateY(1px)}to{transform:rotate(5deg) translateY(-2px)}}
@keyframes kp-flight{from{transform:translate(var(--kp-dx),var(--kp-dy))}to{transform:translate(0,0)}}
@keyframes kp-tight{0%,20%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(.4)}}
@keyframes kp-dash{to{stroke-dashoffset:-36}}
@keyframes kp-win{from{opacity:.48}to{opacity:1}}
@media(prefers-reduced-motion:reduce){.kp-field *{animation:none!important;transition:none!important}.kp-trick{display:none}}
</style>`;

function windMap() {
  let points = '';
  for (let p = 0; p < cols * 9; p++) {
    if (p === beacon) continue;
    const mark = gates.includes(p) ? '<use href="#kp-door" class="kp-shadow"/>' : '<circle r="4.2" fill="#1a6075" stroke="#fffce6" stroke-width="1.8"/>';
    points += `<g transform="translate(${xy(p)})">${mark}</g>`;
  }
  return points;
}
const setting = `${paper}${coast}${lighthouse}${windMap()}`;

function tutorial(s: State) {
  if (s.seed !== 0 || s.collected || s.steps < 23) return '';
  return `<path d="M150 274H250V174H150Z" fill="#fffae0" fill-opacity=".12" stroke="#12455d" stroke-width="4.5" opacity=".52" stroke-linejoin="round"/>
  <path class="kp-dash" d="M150 274H250V174H150Z" fill="none" stroke="#fff8c4" stroke-dasharray="8 10" stroke-width="3.6"/>
  <path d="M244 235l6-8 6 8m-45-67-8 6 8 6m-67 36 6 8 6-8" fill="none" stroke="#164765" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function trail(s: State, ended: boolean) {
  const path = ended ? s.route : [...s.tail, head(s)];
  if (path.length === 1) return '';
  const points = path.map(xy).join(' ');
  const knots = path.slice(0, -1).map((p, i) => {
    const next = path[i + 1]!;
    return `<g transform="translate(${xy(p)}) rotate(${x(p) === x(next) ? 0 : 90})">
      <use href="#kp-bow" fill="${inks[i % 3]}"/><circle r="2.7" fill="#ffed94"/></g>`;
  }).join('');
  return `<g stroke-linejoin="round" stroke-linecap="round">
    <polyline fill="none" points="${points}" stroke="#193546" stroke-width="8" opacity=".8"/>
    <polyline fill="none" points="${points}" stroke="#ff853e" stroke-width="5"/>
    <polyline fill="none" points="${points}" stroke="#ffef95" stroke-width="2.6"/>
  </g>${knots}`;
}

function flags(s: State) {
  return s.flags.map((p, i) => {
    if (s.collected & (1 << i)) return '';
    return `<g transform="translate(${x(p) + 25} ${y(p) + 25})"><use href="#kp-flag${Math.floor(i / 3)}" class="kp-flag" style="animation-delay:${i * -.38}s"/></g>`;
  }).join('');
}

function lastMove(s: State) {
  let flash = '';
  for (const loop of s.loops) {
    flash += `<polygon class="kp-trick" points="${loop.map(xy).join(' ')}" stroke="#fff69c" stroke-width="6" stroke-linejoin="round" fill="#ffdd4d" fill-opacity=".35"/>`;
  }
  const p = head(s);
  const from = s.route[s.route.length - (s.glide ? 3 : 2)] ?? p;
  const turn = directions.find(d => offset[d] === p - from) ?? 'right';
  const tilted = turn === 'left' ? -65 : turn === 'right' ? 65 : angle[turn];
  const scale = p < cols || p >= cols * 8 ? .63 : 1;
  if (s.glide) {
    flash += `<g class="kp-trick" stroke="#fff2a1" stroke-width="4" stroke-linecap="round"><path d="M${x(from)} ${y(from) - 12}h92m-72 24h54m-27-7h43"/></g>`;
  }
  let bows = '';
  let n = 0;
  for (let i = 0; i < s.flags.length; i++) {
    if (!(s.collected & (1 << i))) continue;
    const destX = n % 2 ? 10 : -10, destY = 11 + Math.floor(n / 2) * 3;
    const source = s.flags[i]!;
    const dx = x(source) + 25 - x(p), dy = y(source) + 25 - y(p);
    const fresh = Boolean(s.caught & (1 << i));
    if (fresh) {
      flash += `<g transform="translate(${x(source) + 25} ${y(source) + 25})"><g class="kp-trick"><use href="#kp-star"/><use href="#kp-star" transform="translate(12 -11) scale(.6)"/></g></g>`;
    }
    bows += `<g ${fresh ? `class="kp-prize" style="--kp-dx:${dx}px;--kp-dy:${dy}px"` : ''}><use href="#kp-bow" transform="scale(${scale}) rotate(${tilted}) translate(${destX} ${destY}) scale(.6)" fill="${inks[Math.floor(i / 3)]}"/></g>`;
    n++;
  }
  return `${flash}<g data-rings="${count(s.caught)}" transform="translate(${xy(p)})">
    <g class="kp-flight" style="--kp-dx:${x(from) - x(p)}px;--kp-dy:${y(from) - y(p)}px">
      <g transform="scale(${scale}) rotate(${tilted})" class="kp-shadow"><g class="kp-wingbeat"><use href="#kp-kite"/></g></g>
    </g>${bows}</g>`;
}

function controls(s: State, ended: boolean) {
  const valid = rules.moves(s);
  let buttons = '', previews = '';
  if (!ended) directions.forEach((d, index) => {
    const left = 540 + index * 64;
    const allowed = valid.includes(d);
    let wheel = '', action = 'disabled';
    if (allowed) {
      const next = fly(s, d);
      const adjacent = head(s) + offset[d];
      const dest = head(next);
      const gate = gates.includes(adjacent);
      wheel = `<span class="kp-wheel" style="left:${x(adjacent) - left - 25}px;top:${y(adjacent) - 532}px">${gate ? '<svg viewBox="-23 -23 46 46" width="46" height="46" aria-hidden="true"><circle r="21" fill="none" stroke="#fff5ae" stroke-width="2.5" stroke-dasharray="9 7.49" class="kp-spin"/></svg>' : rotor}</span>`;
      action = `data-play="${d}" data-swipe="${d}"`;
      const claimed = s.flags.map((cell, i) => next.caught & (1 << i)
        ? `<circle cx="${x(cell) + 25}" cy="${y(cell) + 25}" r="20" fill="#fff398" fill-opacity=".3" stroke="#fff9b6" stroke-width="4"/>` : '').join('');
      const ring = next.loops.map(loop => `<polyline points="${loop.map(xy).join(' ')}" fill="#fff175" fill-opacity=".23" stroke="#fff9bf" stroke-width="4"/>`).join('');
      previews += `<g class="kp-preview kp-preview-${d}">${ring}${claimed}
        <path d="M${xy(head(s))}L${xy(dest)}" stroke="#fff7a0" stroke-width="6"/>
        <circle cx="${x(dest)}" cy="${y(dest)}" r="22" stroke="#8e452b" stroke-width="6" fill="#ffdf4c" fill-opacity=".5"/>
        <circle cx="${x(dest)}" cy="${y(dest)}" r="22" stroke="#fff59c" stroke-width="4" fill="none"/>
      </g>`;
    }
    buttons += `<button type="button" class="kp-key kp-${d}" style="left:${left}px" ${action} aria-label="向${label[d]}飞${d === 'right' && gates.includes(head(s) + 1) ? '，借风前进两格' : ''}">
      <svg width="32" height="32" viewBox="-16 -16 32 32" aria-hidden="true"><path d="M0 10V-10M-10 0L0-10L10 0" transform="rotate(${angle[d]})" stroke="currentColor" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" fill="none"/></svg>${wheel}</button>`;
  });
  return { buttons, previews };
}

function instruments(s: State, ended: boolean) {
  const tally = totals(s.collected);
  const enough = ready(s.collected);
  const caught = count(s.caught);
  const counters = tally.map((n, i) => `<g transform="translate(${220 + i * 111} 24)">
    <use href="#kp-flag${i}" transform="scale(.85)"/><text x="20" y="6" fill="${n >= 2 ? '#9bf8dc' : '#fff6df'}">${names[i]} ${n}<tspan font-size="14" opacity=".83">/3</tspan></text>
    ${n >= 2 ? '<path d="M71 0l4 4 7-9" fill="none" stroke="#80f8cc" stroke-width="3" stroke-linecap="round"/>' : ''}</g>`).join('');
  const message = ended ? '本局航迹' : caught ? `一圈收下 ${caught} 面彩旗！` : enough ? '三色已齐，飞向灯塔！' : head(s) === beacon ? '还缺彩旗，回头再兜一圈' : s.loops.length ? '尾线收回，再画一个圈' : s.glide ? '借风多飞一格！转弯圈住彩旗' : s.seed === 0 && !s.collected && s.steps >= 23 ? '沿虚线绕回尾巴，圈住三面红旗' : '飞回尾巴上的风点，收走圈内彩旗';
  const guide = ended ? `共收 ${count(s.collected)} 面，剩余 ${s.steps} 步` : enough ? '收 6 面一星　7 至 8 面二星　9 面三星' : '划动或点风轮飞行　向右穿金色风门多飞一格';
  const gauge = Array.from({ length: 10 }, (_, i) => `<rect x="${27 + i * 13.5}" y="539" width="10" height="7" rx="3" fill="${i < s.tail.length ? '#ffce58' : '#45677d'}"/>`).join('');
  return `<path fill="#14304b" d="M0 0H800V47H0ZM0 500H800V560H0Z"/>
    <path d="M0 47H800M0 500H800" stroke="#78d9d4" stroke-width="2"/>
    <path d="M186 10V37M547 10V37M180 513V547" stroke="#3e637c" stroke-width="2"/>
    <g transform="translate(30 24)" stroke="#5ed5dc" stroke-width="3" stroke-linecap="round" fill="none"><path d="M-13-5H4a5 5 0 1 0-5-5M-8 1h21M-14 7H0a4 4 0 1 1-4 4"/></g>
    <text x="57" y="30">剩余</text><text x="114" y="33" text-anchor="middle" font-size="27" fill="${s.steps <= 5 ? '#ff875d' : '#ffd766'}">${s.steps}</text><text x="142" y="30">步</text>
    ${counters}<text x="675" y="30" text-anchor="middle" font-size="17" fill="#ffe592">${enough ? '三色齐备　飞到灯塔' : '每色至少 2 面　飞到灯塔'}</text>
    <text x="27" y="528" font-size="15">尾线</text><text x="158" y="528" text-anchor="end" fill="#ffde74">${s.tail.length} / 10 格</text>${gauge}
    <text x="202" y="525" font-size="18" fill="#ffe18a">${message}</text>
    <text x="202" y="547" font-size="14" fill="#daf7f1" font-weight="550">${guide}</text>`;
}

export function render(state: State): string {
  const ended = rules.end(state) !== null;
  const { buttons, previews } = controls(state, ended);
  const goal = ready(state.collected) ? '<g class="kp-win"><circle cx="700" cy="274" r="25" fill="none" stroke="#fff385" stroke-width="5"/><use href="#kp-star" x="675" y="250"/><use href="#kp-star" x="725" y="298"/></g>' : '';
  return `${styles}<div class="kp-field"><svg class="kp-scene" viewBox="0 0 800 560" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="海滨风筝巡游，剩余 ${state.steps} 步，已收 ${count(state.collected)} 面旗">${setting}${goal}${tutorial(state)}${trail(state, ended)}${flags(state)}${previews}${lastMove(state)}${instruments(state, ended)}</svg>${buttons}</div>`;
}

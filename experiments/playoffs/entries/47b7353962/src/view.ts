import { rules, ember, type State } from './core/game';

const repeat = (n: number, draw: (i: number) => string) => Array.from({length:n}, (_, i) => draw(i)).join('');
const gold = '#ffd166';
const cream = '#fff4da';
const defs = `<defs>
<linearGradient id="thSky" x2="0" y2="1"><stop stop-color="#0d102b"/><stop offset=".52" stop-color="#353665"/><stop offset=".7" stop-color="#c05c54"/><stop offset=".71" stop-color="#393366"/><stop offset="1" stop-color="#101126"/></linearGradient>
<radialGradient id="thGlow"><stop stop-color="#fff5a5"/><stop offset=".19" stop-color="#ffae29" stop-opacity=".92"/><stop offset="1" stop-color="#ff4915" stop-opacity="0"/></radialGradient>
<linearGradient id="thMetal" x2="0" y2="1"><stop stop-color="#fff2a9"/><stop offset=".52" stop-color="#efa046"/><stop offset="1" stop-color="#9e4232"/></linearGradient>
<radialGradient id="thHide"><stop stop-color="#6c2336"/><stop offset=".82" stop-color="#42182b"/><stop offset="1" stop-color="#a83c32"/></radialGradient>
<linearGradient id="thTrail" x2="0" y2="1"><stop stop-color="#fffac1"/><stop offset=".5" stop-color="#ffb435"/><stop offset="1" stop-color="#ff6420" stop-opacity=".05"/></linearGradient>
<path id="thStar" d="M0 -9 Q1 -1 6 0 Q1 1 0 9 Q-1 1 -6 0 Q-1 -1 0 -9" fill="#fff4ab"/>
<g id="thRoof"><path fill="#211631" d="M-27 0H27V24H-27z"/><path fill="#ffac48" d="M-23 4h46v12h-46z"/><path stroke="#602033" stroke-width="3" d="M-19 4v13m8 0V4m7 0v13m8 0V4m7 0v13m8 0V4"/><path d="M-46 -12Q-28 -5 -3 -26L0 -35 3 -26Q28 -5 46 -12Q40 -2 27 2H-27Q-40 -2 -46 -12" fill="#19152f" stroke="#f09251"/><path d="M-40 -8Q0 -1 40 -8" fill="none" stroke="#9b493f" stroke-width="3"/><path stroke="#ffaf42" d="M-38 -4v11M38 -4v11"/><path stroke="#ff6540" stroke-linecap="round" stroke-width="5" d="M-38 5v4M38 5v4"/></g>
<g id="thBoat"><path d="M-48 0Q0 6 48 -4L34 9H-34Z" fill="#14122c"/><path d="M-26 1v-14h46V1" fill="#ffb555"/><path d="M-34 -12q30 -19 62 0z" fill="#381933"/><path stroke="#472039" stroke-width="3" d="M-22 -13V1m10 0v-14m10 0V1m10 0v-14m10 0V1"/><path stroke="#fd8142" d="M-32 12h59m-46 4h28m-33 5h42"/></g>
</defs>`;

function river(flood: boolean) {
  return `<path fill="url(#thSky)" d="M0 0H800V560H0z"/>
  ${repeat(78,i=>`<circle cx="${i*127%800}" cy="${i*i*53%295}" r="${i%3*.46+.5}" fill="#c2d7ff" opacity=".66"/>`)}
  <circle cx="72" cy="146" r="32" fill="#ffdfad"/><path fill="#9b8298" opacity=".7" d="M0 143h87l-42 4 100 3-145 4zm36 24h111l-52 5H36z"/>
  <path fill="#39305a" d="M0 260l63 34 64-46 91 49 39-15 131-95 59 56 117 45 99-55 137 47v95H0Z"/>
  <path fill="#261f43" d="M0 306l58-25 81 40 119-30 20 10 86-52 93 41 126 38 217-64v121H0Z"/>
  ${repeat(12,i=>`<use href="#thRoof" transform="translate(${i*70},359) scale(.85)"/>`)}
  ${[55,379].map((x,i)=>`<g transform="translate(${x},355) scale(${i?.72:1})">${repeat(4,j=>`<use href="#thRoof" transform="translate(0,${-j*30}) scale(${1.26-j*.18})"/>`)}</g>`).join('')}
  <path fill="#13132e" d="M0 375H800v18H0z"/>
  ${repeat(112,i=>`<path stroke="${flood || i%4===0 ? '#ffae48':'#9788c3'}" stroke-width="${i%3+1}" opacity="${flood?.86:.45}" d="M${i*137%800} ${395+i*31%154}h${6+i*13%58}"/>`)}
  <use href="#thBoat" transform="translate(46 416) scale(.85)"/><use href="#thBoat" transform="translate(376 413) scale(.66)"/>
  <path fill="#100e23" stroke="#925047" stroke-width="3" d="M-10 469L313 446 478 560H0Z"/><path stroke="#412137" stroke-width="4" d="M0 490l336-24M0 520l380-32M0 554l400-36"/>
  ${flood?`<ellipse cx="360" cy="430" rx="540" ry="78" fill="url(#thGlow)"/>`:''}`;
}

function sparks(s:State, flood:boolean) {
  const opening = !s.turn;
  const full = opening || s.hit===4 || s.caught;
  const count = flood ? 66 : full ? 39 : s.hit ? 20 : 7;
  const height = full ? 250 : s.hit ? 168 : 60;
  return `<g class="th-rain"><ellipse cx="230" cy="330" rx="${height}" ry="${height}" fill="url(#thGlow)" opacity=".48"/>${repeat(count,i=>{
    const t = i/(count-1);
    const span = full ? (t-.5)*(flood ? 580 : 432) : s.hit ? 35+t*151 : (t-.5)*117;
    const x = 230+span;
    const y = 346-height*(1-.35*Math.abs(t-.5)-((i*37+s.turn*11)%23)/95);
    const color = s.caught && i%2 ? '#ff5026' : 'url(#thTrail)';
    return `<path fill="none" stroke="${color}" stroke-width="${1+i%3*.5}" stroke-dasharray="${i%3 ? '3 4 1 6':'21 2 3 3'}" d="M230 347C${230+span*.21} ${y+39} ${x} ${y-76} ${x} ${y+44}q0 51 ${span*.07} ${flood?280:height*.46}"/>
    <use href="#thStar" transform="translate(${x} ${y+12+i*31%63}) scale(${.38+i%4*.21})"/>`;
  })}<circle cx="230" cy="346" r="59" fill="url(#thGlow)"/>${repeat(count*3,i=>`<circle cx="${230+Math.sin(i*13)*height*.8}" cy="${353-(i*73%height)}" r="${i%3+.55}" fill="${i%3?gold:'#ff7845'}"/>`)}</g>`;
}

const master = `<g stroke-linejoin="round" stroke-linecap="round">
<ellipse cx="147" cy="485" rx="90" ry="12" fill="#09091e"/>
<path fill="#241a35" stroke="#af5750" stroke-width="2" d="M117 398L93 430 88 476 74 486H111L124 448 145 438 174 455 192 482H222L204 470 188 432 153 402Z"/>
<path stroke="#584061" stroke-width="8" fill="none" d="M97 461l11-27 23-11m29 1 21 18 10 18"/>
<path fill="#e34927" d="M139 356Q92 337 68 370L32 360Q57 398 92 377L144 372"/>
<path fill="#313052" stroke="#f78c45" stroke-width="2" d="M128 354Q109 361 108 388L84 430 129 420 152 430 169 422 157 385 149 360Z"/>
<path fill="#17172f" d="M126 361l18 43-38 5 10-31z"/><path stroke="#dd432a" stroke-width="9" d="M111 404l48-7"/>
<path fill="#ffae61" d="M131 357l-7-31 29-5 9 19-5 1-2 10-11 1-2 11z"/><path fill="#1a142c" d="M119 327q7-24 30-10l6 10-16 8-1 11-11 3z"/>
<path fill="#c88338" stroke="#ffe194" stroke-width="2" d="M97 346Q114 315 126 306Q145 308 174 322Z"/><path d="M110 338l16-32 3 25m-3-25 23 19" stroke="#87412b" fill="none"/>
<path d="M135 366L166 376 194 359M119 375L152 389 182 365" fill="none" stroke="#201931" stroke-width="19"/><path d="M119 369L150 384 184 361" fill="none" stroke="#57537a" stroke-width="9"/>
<g class="th-hammer"><path stroke="#73332a" stroke-width="12" d="M150 376L245 338"/><path stroke="#ffbd58" stroke-width="4" d="M150 372L245 334"/><path stroke="#ffdf92" stroke-width="13" d="M177 365l7-3m10-4 5-2"/></g>
</g>`;

const crown = (outline:boolean) => `<path fill="${outline?'#30203b':gold}" stroke="${outline?gold:'#fff4af'}" stroke-width="2" d="M-17 -8L-8 -2 0 -14 8 -2 17 -8 13 8H-13ZM-12 12H12"/>`;
const flame = `<path fill="#ff4026" stroke="#ffd685" stroke-width="2" d="M-2 -19Q3 -9 -7 -5L-10 -10C-24 14 3 23 12 9Q18 1 7 -10L6 -2Q7 -13 -2 -19"/><path fill="#fff096" d="M0 0Q-10 10 0 13Q9 11 0 0"/>`;

function drum(s: State, moves: readonly string[]) {
  const fire = s.last===null ? null : ember(s.last);
  const angle = (i:number)=>i*Math.PI/4;
  const at = (i:number,r:number)=>`${Math.sin(angle(i))*r} ${-Math.cos(angle(i))*r}`;
  const charge = s.streak%3;
  return `<g transform="translate(604 278)" text-anchor="middle">
  <circle cy="10" r="183" fill="#0d0c22"/><circle r="180" fill="url(#thMetal)"/><circle r="175" fill="url(#thHide)" stroke="#2a1325" stroke-width="4"/>
  ${repeat(48,i=>`<circle transform="rotate(${i*7.5})" cy="-168" r="3.1" fill="url(#thMetal)"/>`)}
  <circle r="159" stroke="#ed9c4c" fill="none"/><circle r="119" stroke="#d87842" stroke-width="3" fill="none"/>
  <circle r="74" fill="#24152e" stroke="#cf6940" stroke-width="3"/>
  ${repeat(3,i=>`<path transform="translate(0 5) rotate(${(i-1)*55})" stroke="${i<charge?cream:'#b96048'}" stroke-width="2" fill="${i<charge?gold:'#532239'}" d="M0 0Q-28 -19 0 -50Q28 -19 0 0Z"/>`)}
  <text y="30" font-size="17" fill="${cream}">接火 ${charge} / 3</text><text y="52" font-size="14" fill="${gold}">三连 +6</text>
  ${s.last!==null && moves.length?`<path d="M${at(s.last,79)} A79 79 0 0 0 ${at(fire!,79)}" fill="none" stroke="#ffab66" stroke-width="3" stroke-dasharray="4 4" class="th-wind"/><path transform="translate(${at(fire!,79)}) rotate(${fire!*45})" fill="#ffc070" d="M-7 0L6 -6V6Z"/>`:''}
  </g>`;
}

function clock(s:State, moves:readonly string[]) {
  if(!moves.length) return '';
  return `<svg class="th-clock" data-clock="2400" data-cooldown-beats="4" width="388" height="388" viewBox="-194 -194 388 388">${moves.map((id,i)=>{
    const a=i*Math.PI/4;
    const target=s.crowns[s.turn]===i, next=s.crowns[s.turn+1]===i;
    const fire=s.last!==null && ember(s.last)===i;
    const pos=(r:number)=>`translate(${Math.sin(a)*r} ${-Math.cos(a)*r})`;
    return `<g data-beat data-play="${id}" tabindex="0" role="button" aria-label="${i+1}号${target?'金冠':next?'预告':''}${fire?'火苗':''}，击打当前亮格">
    <g transform="${pos(119)}"><circle class="th-nail" r="29" fill="#251934" stroke="${target?gold:'#a46559'}" stroke-width="${target?5:3}"/>
    <text y="10" text-anchor="middle" fill="${cream}" font-size="29" font-weight="800">${i+1}</text></g>
    ${target||next?`<g transform="${pos(164)}">${crown(next)}</g>`:''}
    ${fire?`<g transform="${pos(85)}">${flame}</g>`:''}</g>`;
  }).join('')}</svg>`;
}

const style=`<style>
.th-stage,.th-stage *{box-sizing:border-box}.th-stage{width:800px;height:560px;overflow:hidden;position:relative;color:#fff4da;font:600 18px/1.35 system-ui;background:#18152f}
.th-stage svg{display:block}.th-clock{position:absolute;left:410px;top:84px;border-radius:50%;cursor:pointer}.th-clock [data-now] .th-nail{fill:#fff5a0;stroke:#fff;stroke-width:5;filter:drop-shadow(0 0 9px #ffbf21)}.th-clock [data-now] text{fill:#421331}.th-clock [data-beat]:focus-visible .th-nail{stroke:#94b7fc;stroke-width:6}
.th-pot{position:absolute;left:218px;top:383px;width:145px;height:111px;border:none;background:transparent;padding:0;cursor:pointer;color:#fff4da;font:bold 24px system-ui;filter:drop-shadow(0 6px 5px #090718)}.th-pot:hover{filter:brightness(1.22)}.th-pot:active{transform:translateY(3px)}.th-pot span{position:absolute;top:45px;left:0;width:100%;text-shadow:0 2px #401524}
.th-clock[data-rest] + .th-pot span{opacity:.35}.th-rain{animation:th-open .52s ease-out;transform-origin:230px 347px}.th-hammer{transform-origin:178px 361px;animation:th-swing .35s ease-out}.th-wind{animation:th-drift 1s linear infinite}
@keyframes th-drift{to{stroke-dashoffset:-32}}@keyframes th-open{from{transform:scale(.12);opacity:.4}}@keyframes th-swing{from{transform:rotate(48deg)}50%{transform:rotate(-18deg)}}
</style>`;

export function render(s: State): string {
  const moves=rules.moves(s);
  const flood=s.streak>0 && s.streak%3===0;
  const gain=s.hit+(s.caught?3:0)+(flood?6:0);
  const feedback=!s.turn?'亮到金冠就打':`${s.last!+1}号 · ${s.hit===4?'正中':s.hit?'擦边':s.caught?'':'落空'}${flood?' 三连接火':s.caught?' 接火':''} +${gain}`;
  return `${style}<div class="th-stage"${flood ? ' data-chime' : ''}><svg width="800" height="560" viewBox="0 0 800 560">${defs}${river(flood)}${sparks(s,flood)}${master}${drum(s,moves)}
  <path fill="#14102c" opacity=".94" d="M0 0H800V75H0ZM0 499H800V560H0Z"/><path stroke="#ae6647" d="M0 75H800M0 499H800"/>
  <g fill="${cream}" font-size="18"><text x="24" y="46">花雨 <tspan font-size="34" fill="${gold}">${s.score}</tspan> / 112</text><text x="238" y="46">铁水 <tspan font-size="29" fill="${gold}">${32-s.turn}</tspan> 勺</text><text x="604" y="47" font-size="24" text-anchor="middle" fill="${gold}">${feedback}</text>
  <text x="604" y="487" text-anchor="middle" font-size="17">${!s.turn?'点铁水锅或按空格击打':s.turn===1?'打中红火苗再加3分':'余烬逆走两格 · 空格击打'}</text>
  <g transform="translate(36 531)">${crown(false)}</g><text x="63" y="537">正中 +4　擦边 +2</text><g transform="translate(280 531)">${crown(true)}</g><text x="308" y="537">下一锤</text><g transform="translate(443 531)">${flame}</g><text x="468" y="537">接火 +3</text><text x="599" y="537" fill="#94b7fc">每三次连中火苗 +6</text></g></svg>
  ${clock(s,moves)}${moves.length?`<button type="button" class="th-pot" data-strike><svg width="145" height="111" viewBox="0 0 145 111"><path fill="#27172c" stroke="#ed9758" stroke-width="3" d="M9 33L26 86Q72 111 119 86L136 33Z"/><path fill="#a23030" stroke="#ff9a37" stroke-width="2" d="M15 44Q72 63 130 44L120 78Q72 99 25 78Z"/><ellipse cx="72" cy="31" rx="65" ry="17" fill="#ff7027" stroke="#ffca59" stroke-width="4"/><ellipse cx="72" cy="31" rx="56" ry="11" fill="#fff098"/><path fill="#fff098" d="M34 30l-5-17 16 13 9-21 7 22 23-14-1 13 23-22-6 24z"/></svg><span>击打</span></button>`:''}</div>`;
}

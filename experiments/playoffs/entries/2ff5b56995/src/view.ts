import { arrange, moods, rules, type Beds, type Guest, type State } from './core/game';
import { definitions, forest } from './art';
import { style } from './style';

const wishes: Record<Guest, [string, string, string]> = {
  鸮: ['望月鸮','睡在两端窗边','要睡在第 1 或第 4 张床'],
  熊: ['呼噜熊','左右都要有人','左右两边都要有住客才暖和'],
  兔: ['枕头兔','邻床要有熊','上下左右要有熊打呼噜'],
  鼠: ['浅眠鼠','邻床不要熊','上下左右不能有熊打呼噜'],
};
const levels = ['三楼','二楼','一楼'];

function portrait(kind: Guest, mood: string, x: number, y: number, scale: number) {
  return `<g transform="translate(${x} ${y}) scale(${scale})"><use href="#th-${kind}"/><use href="#th-${mood}"/></g>`;
}

function residents(s: State, beds: Beds, prior: Beds | null, preview: boolean) {
  const happy = moods(s.guests, beds);
  const previous = prior ? moods(s.guests, prior) : [];
  const figures: string[] = [], signals: string[] = [];
  beds.forEach((row, y) => row.forEach((id, x) => {
    const kind = s.guests[id]!;
    const before = prior?.[y]?.indexOf(id) ?? -1;
    const dx = before < 0 ? (preview ? 0 : s.last[0] === 'l' ? -76 : 76) : (before-x)*88;
    const changed = happy[id] !== previous[id];
    const shift = `translate(${137+x*88} ${128+y*147})`;
    const slide = !preview && dx ? `class="th-slide" style="--th-dx:${dx}px"` : '';
    figures.push(`<g transform="${shift}"><g ${slide} opacity="${preview && before !== x ? .72 : 1}">
      ${portrait(kind, happy[id] ? 'sleep' : 'sad', 0, -2, .94)}<use href="#th-quilt-top" y="4"/>
      <path d="M-21 16q0 8 7 8t7 -8m14 0q0 8 7 8t7 -8" stroke="#4f3530" stroke-width="2" fill="${kind === '熊' ? '#e39948' : kind === '鸮' ? '#bf92c5' : kind === '兔' ? '#fff6da' : '#b7d7d7'}"/>
      </g></g>`);
    signals.push(`<g transform="${shift}">${kind==='熊' ? `<g fill="none" stroke="#ffe3a2" stroke-width="2.5" stroke-linecap="round" class="th-snore"><path d="M-33 -7q-5 9 0 18M33 -7q5 9 0 18M-9 -32q9 -4 18 0${y<2?'M-9 57q9 4 18 0':''}"/></g>` : ''}
      <g transform="translate(29 -36)"><g class="${changed ? 'th-pop' : ''}"><use href="#th-${happy[id] ? 'heart' : 'break'}"/></g></g></g>`);
  }));
  return figures.join('') + signals.join('');
}

function guidance(s: State, happy: boolean[]) {
  if (s.firstTrouble) {
    const id = happy.indexOf(false);
    const floor = s.beds.findIndex(row => row.includes(id));
    const [name,,wish] = wishes[s.guests[id]!];
    return `${levels[floor]}的${name}醒了！${wish}`;
  }
  if (!s.waiting.length) return s.dawn ? '清晨的阳光照进了旅店' : '拖动整层到箭头，边上的旅客会绕到另一头';
  if (!s.last) return '拖旅客进门，或点旅客再点门';
  const before = moods(s.guests, s.previous!);
  const woke = happy.filter((v,i)=>!v && before[i]).length;
  const slept = happy.filter((v,i)=>v && before[i] === false).length;
  if (woke || slept) return `${levels[Number(s.last[1])]}挪了床　${slept ? `${slept} 位睡着了　` : ''}${woke ? `${woke} 位被惊醒了` : ''}`;
  return '点住客看愿望　·　左门挤床，右门排尾';
}

function lobby(s: State) {
  if (!s.waiting.length) {
    return `<div class="th-lobby"><strong>天亮之前</strong><div class="th-late">
      <svg width="170" height="68" viewBox="0 0 170 68">${[0,1].map(i=>`<use href="#th-cone" transform="translate(${57+56*i} 35) rotate(${i ? 15 : -15}) scale(1.35)" opacity="${i<s.cones?1:.18}"/>`).join('')}</svg>
      <b>还可挪床 ${s.cones} 次</b><p>选一整层，再点箭头<br>每颗松果循环挪一格</p>
      ${Object.entries(wishes).map(([kind,[,wish]])=>`<div><svg width="45" height="43" viewBox="-40 -47 80 80">${portrait(kind as Guest,'awake',0,0,.93)}</svg>${wish}</div>`).join('')}
      ${s.dawn ? '' : '<button type="button" data-play="bell">拉铃天亮</button>'}</div></div>`;
  }
  return `<div class="th-lobby"><strong>提灯候客处</strong>
    ${s.waiting.slice(0,2).map((id,i)=>{
      const kind = s.guests[id]!;
      const [name,wish] = wishes[kind];
      return `<button type="button" data-drag="g${i}" aria-label="${name}，${wish}" style="top:${77+117*i}px">
        <svg width="91" height="96" viewBox="0 0 91 96"><ellipse cx="46" cy="79" rx="34" ry="7" fill="#9a5e3b" opacity=".35"/>
        <path d="M19 77Q44 22 73 77Q46 84 19 77" fill="#d87149" stroke="#572e25" stroke-width="3"/><g class="th-breathe">${portrait(kind,'awake',45,49,1.06)}</g>
        <path d="M22 63q23 10 46 0l-3 9q-20 8 -40 0Z" fill="#dd6747" stroke="#823831" stroke-width="2"/></svg>
        <span><b>${name}</b>${wish}</span></button>`;
    }).join('')}
    ${s.waiting.length === 1 ? '<div class="th-last">最后一位旅客<br>住满后可用松果挪床</div>' : ''}
    <div class="th-next">${s.waiting.length>2 ? '接下来' : '客人都到齐啦'}<div>${s.waiting.slice(2).map(id=>`<svg width="43" height="48" viewBox="-40 -46 80 80" aria-label="${wishes[s.guests[id]!][0]}">${portrait(s.guests[id]!,'awake',0,0,1)}</svg>`).join('')}</div></div>
    <div class="th-tips">邻床只算上下左右<br>熊醒着也会打呼噜</div></div>`;
}

export function render(s: State): string {
  const happy = moods(s.guests, s.beds);
  const count = happy.filter(Boolean).length;
  const legal = rules.moves(s);
  const controls: string[] = [], previews: string[] = [], css: string[] = [], hints: string[] = [];
  const waiting = !!s.waiting.length;
  const root = '.th-inn';
  function inspect(kind: Guest, selector: string, y?: number, x?: number) {
    const id = hints.length;
    const [name,,want] = wishes[kind];
    const marks: string[] = [];
    s.beds.forEach((row, floor)=> {
      for(let col=0; col<4; col++) {
        const near = y !== undefined && x !== undefined && Math.abs(y-floor)+Math.abs(x-col)===1;
        const target = kind === '鸮' ? col===0 || col===3 : kind === '熊' ? y===undefined ? col===1||col===2 : near && y===floor : y===undefined ? s.guests[row[col] ?? -1] === '熊' : near;
        if (target) marks.push(`<rect x="${96+88*col}" y="${79+147*floor}" width="82" height="94" rx="15" stroke="${kind==='鼠'?'#ff998e':'#ffec92'}" stroke-width="3" stroke-dasharray="7 3" fill="none"/>`);
      }
    });
    hints.push(`<g class="th-hint th-i${id}">${marks.join('')}<rect x="31" y="503" width="478" height="47" rx="23" fill="#243d35"/><text x="270" y="534" text-anchor="middle" fill="#fff2d5" font-size="18" font-weight="700">${name} · ${want}</text></g>`);
    css.push(`${root}:has(${selector}) .th-i${id}{display:block}`);
  }
  if (waiting) s.waiting.slice(0,2).forEach((id,i)=>inspect(s.guests[id]!,`[data-drag="g${i}"][data-chosen]`));
  s.beds.forEach((row,y)=>{
    const top = 75+147*y;
    if (waiting) row.forEach((id,x)=>{
      const kind = s.guests[id]!;
      inspect(kind,`.th-see${id}:focus`,y,x);
      controls.push(`<button type="button" class="th-see th-see${id}" style="left:${97+x*88}px;top:${top}px" aria-label="${levels[y]}第${x+1}床，${wishes[kind][0]}，${happy[id]?'开心':'没睡好'}，查看愿望"></button>`);
    });
    else if (!s.dawn) controls.push(`<button type="button" data-drag="f${y}" aria-label="移动${levels[y]}床铺" class="th-row" style="top:${top}px"></button>`);
    for (const side of ['l','r']) {
      const left = side === 'l';
      const target = side+y;
      const moves = legal.filter(m=>m.startsWith(target));
      if (!moves.length && !waiting) continue;
      const inner = moves.map(move=>{
        const slot = Number(move[2] ?? 0);
        const source = waiting ? `g${slot}` : `f${y}`;
        const beds = arrange(s,y,left,slot);
        const delta = moods(s.guests,beds).filter(Boolean).length-count;
        const chosen = `${root}:has([data-drag="${source}"][data-chosen])`;
        const hover = `${chosen}:has([data-drop="${target}"]:is(:hover,:focus-visible,[data-over]))`;
        css.push(`${chosen} .th-d${move},${hover} .th-p${move}{display:block}${hover} :is(.th-residents,.th-hint rect[stroke]){display:none}`);
        previews.push(`<g class="th-preview th-p${move}">${residents(s,beds,s.beds,true)}</g>`);
        return `<span class="th-delta th-d${move}">${delta>0?'+':''}${delta}</span><span data-play="${move}" data-from="${source}" hidden></span>`;
      }).join('');
      const label = waiting ? left ? '左门' : '右门' : left ? '向左' : '向右';
      controls.push(`<button type="button" class="th-door" style="left:${left ? 30 : 451}px;top:${top+14}px" ${moves.length ? `data-drop="${target}"` : 'disabled'} aria-label="${levels[y]}${label}">${inner}
        ${moves.length ? `<svg width="37" height="28" viewBox="-20 -15 40 30"><path d="M-17 -6H0V-13L17 0L0 13V6H-17Z" fill="#ffe892" stroke="#55311f" stroke-width="2" transform="scale(${waiting===left ? 1 : -1} 1)"/></svg>${waiting ? left ? '挤入' : '排尾' : label}` : '满'}</button>`);
    }
  });
  return `<div class="th-inn"><style>${style}${css.join('')}</style>
  <svg width="800" height="560" viewBox="0 0 800 560" aria-hidden="true">${definitions}${forest}
    <rect x="35" y="6" width="468" height="45" rx="22" fill="#233a30" stroke="#d09a54" stroke-width="2"/>
    <use href="#th-heart" x="59" y="29"/><text x="78" y="36" fill="#fff4cf" font-size="19" font-weight="800">${count} 开心</text>
    <text x="155" y="35" fill="#ffcc74" font-size="15">11 过关 · 12 金叶</text>
    <path stroke="#849775" stroke-width="3" d="M299 29H453"/>
    ${Array.from({length:12},(_,i)=>`<circle cx="${299+i*14}" cy="29" r="5" fill="${i<12-s.waiting.length?'#ffda76':'#112b27'}" stroke="#8e9c78"/>`).join('')}
    <g transform="translate(479 29)" stroke="#ffd672" stroke-width="2"><circle r="7" fill="#ffbd58"/><path d="M0 -14v4M0 10v4M10 0h4M-14 0h4M-10 -10l3 3M7 7l3 3M-10 10l3 -3M7 -7l3 -3"/></g>
    <g class="th-residents" data-rings="${s.previous ? count - moods(s.guests,s.previous).filter(Boolean).length : 0}">${residents(s,s.beds,s.previous,false)}</g>${previews.join('')}
    <rect x="31" y="503" width="478" height="47" rx="23" fill="#243d35"/>
    ${!s.last ? `<g transform="translate(60 526)"><g class="th-insert">${portrait('鸮','awake',0,0,.43)}</g><g class="th-demo">${portrait('鼠','awake',0,0,.43)}${portrait('熊','awake',32,0,.43)}</g><path d="M86 -6l8 6 -8 6" fill="none" stroke="#ffcc74" stroke-width="3"/></g>` : ''}
    <text x="${s.last ? 270 : 319}" y="534" text-anchor="middle" font-size="18" font-weight="700" fill="#fff2d5">${guidance(s,happy)}</text>
    ${hints.join('')}</svg>${controls.join('')}${lobby(s)}</div>`;
}

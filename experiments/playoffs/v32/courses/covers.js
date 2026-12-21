const sky = (id, top, bottom) => `<defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs><rect width="500" height="300" fill="url(#${id})"/>`;
const repeat = (n, fn) => Array.from({length:n}, (_, i) => fn(i)).join('');
const stars = color => repeat(36, i => `<path transform="translate(${i * 137 % 500},${i * 73 % 234})scale(${.4 + i % 4 / 5})" fill="${color}" d="M0 -6Q0 0 5 0Q0 0 0 6Q0 0 -5 0Q0 0 0 -6"/>`);
const kite = `${sky('wind','#358ec0','#b4f2e6')}
<circle cx="415" cy="86" r="57" fill="#fff4cf"/><g fill="#fffbdf" opacity=".85"><path d="M0 81Q36 37 69 71Q121 38 151 88H0M335 129Q367 100 395 117Q432 76 475 114L500 111V132Z"/></g>
<path fill="#5496a0" d="M0 197L59 173L130 182L230 165L278 190L378 173L405 195L500 159V260H0"/>
<path fill="#238da5" d="M0 201H500V300H0"/><path fill="#ffdb8c" d="M0 260Q125 229 320 310H0"/>
<g stroke="#ddffef" stroke-width="3" stroke-linecap="round">${repeat(25,i=>`<path d="M${i*77%500} ${211+i*17%83}h${8+i%5*9}"/>`)}</g>
<g stroke="#274661" stroke-width="4" stroke-linejoin="round"><path fill="#435d68" d="M344 248L434 210L500 221V267H364Z"/>
<path fill="#fff4cf" d="M395 226L409 121H439L452 226Z"/><path fill="#f46543" d="M404 156H443L447 181H401Z"/>
<path fill="#ffe37d" d="M404 93H443V123H404Z"/><path fill="#ed5942" d="M394 94L424 71L453 94ZM396 123H452V131H396Z"/>
<path d="M15 300Q181 246 193 108" fill="none" stroke="#fff8d4" stroke-width="2"/>
<path d="M220 121C278 191 151 265 112 210S44 192 25 223" fill="none" stroke="#eb5337" stroke-width="8"/>
${repeat(5,i=>`<path transform="translate(${216-36*i},${160+[0,47,67,40,28][i]})rotate(${26+18*i})" fill="#ffe279" d="M-15 -12L14 12L14 -12L-15 12Z"/>`)}
<g transform="translate(200 105)rotate(17)"><path d="M-113 -5L0 -76L113 -5L0 63Z" fill="#ff6846"/><path d="M-113 -5L0 1L0 63Z M113 -5L0 1L0 -76Z" fill="#fff6db"/><path d="M-94 -7L0 -32L92 -7L0 27Z" fill="#193f5c"/><circle r="17" fill="#ffce50"/><path d="M0 -16L15 0L0 16L-15 0Z" fill="#ed6540"/></g></g>`;

const inn = `${sky('wood','#102e37','#497961')}${stars('#ffec97')}<circle cx="390" cy="65" r="40" fill="#ffe59e"/><circle cx="405" cy="49" r="38" fill="#1f4344"/>
<g fill="#183e3e">${repeat(9,i=>`<path d="M${60*i-86} 270l72 -${120+i%3*45} 72 ${120+i%3*45}Z"/>`)}</g>
<g stroke="#332d33" stroke-width="6" stroke-linejoin="round"><path fill="#86482f" d="M61 0Q137 117 17 280H347Q284 127 362 0Z"/>
<path d="M42 261Q100 150 93 32M315 259Q289 131 328 24M132 5L142 53" fill="none" stroke="#bf7444" stroke-width="9"/>
<ellipse cx="203" cy="169" rx="108" ry="118" fill="#ecad58"/><ellipse cx="203" cy="166" rx="94" ry="101" fill="#432b2c"/>
<path fill="#e67842" d="M226 209Q343 94 394 160Q450 226 323 250L223 250Z"/><path fill="#ffe6bc" d="M392 154Q459 172 390 228L355 232L375 204L350 200L381 183L363 166Z"/>
<path fill="#ee8142" d="M128 159L131 76L176 111Q201 101 234 112L277 76L278 161Q300 234 204 240Q103 232 128 159Z"/>
<path fill="#ffefd3" stroke="none" d="M126 171Q167 158 204 193Q240 159 282 171Q284 235 204 236Q126 234 126 171"/>
<path d="M150 164Q163 180 176 164M229 164Q243 180 255 164M187 201Q202 210 216 201" stroke-linecap="round" fill="none"/>
<path fill="#332d33" d="M195 186Q202 182 212 186Q203 201 195 186"/>
<path d="M-10 241Q143 208 273 243Q417 220 511 241V310H-10Z" fill="#407956"/>
${repeat(14,i=>`<ellipse fill="${i%2?'#a8d78a':'#6fb572'}" cx="${i*40}" cy="${258+i%3*17}" rx="29" ry="12" transform="rotate(${i%2?25:-25} ${i*40} 260)"/>`)}</g>`;

function flower(x,y,size,color) {
  return `<g transform="translate(${x} ${y})scale(${size})" stroke="#412b52" stroke-width="4">${repeat(7,i=>`<ellipse cy="-36" rx="23" ry="35" fill="${color}" transform="rotate(${360*i/7})"/>`)}<circle fill="#ffc04e" r="31"/><circle fill="#ffe9a2" stroke="none" cx="-9" cy="-10" r="8"/></g>`;
}
const bloom = `${sky('night','#221e46','#71529b')}${stars('#fff2ab')}
<path d="M-15 146C126 -12 170 209 73 200S127 13 262 102" stroke="#ffe696" stroke-width="4" stroke-dasharray="7 9" fill="none"/>
<g transform="translate(263 120)rotate(-19)" stroke="#30223d" stroke-width="6"><ellipse cx="-14" cy="-57" rx="25" ry="45" fill="#c9faff" transform="rotate(-28)"/><ellipse cx="22" cy="-55" rx="26" ry="42" fill="#f5f3ff" transform="rotate(20)"/>
<ellipse rx="76" ry="54" fill="#ffcf45"/><path d="M-30 -50Q-57 0 -30 50M4 -52Q-19 0 4 52" fill="none" stroke-width="17"/>
<path d="M33 -43Q39 -77 73 -70" fill="none"/><circle cx="75" cy="-69" r="6" fill="#ffce3c"/><circle cx="38" cy="-4" r="7" fill="#30223d"/><path d="M48 11Q57 24 66 11" stroke-linecap="round" fill="none"/><ellipse cx="27" cy="17" rx="11" ry="7" fill="#ff8e70" stroke="none"/></g>
<path fill="#439480" d="M0 300V222Q112 210 209 288Q207 197 316 195L293 288Q401 210 500 197V300Z"/>
${flower(60,298,1.35,'#ff8b9e')}${flower(176,287,.77,'#efafee')}${flower(323,309,.96,'#ff957d')}${flower(448,218,1.55,'#ff8eb5')}`;

export function cover(id) {
  return `<svg viewBox="0 0 500 300" aria-hidden="true">${{kite,inn,bloom}[id]}</svg>`;
}

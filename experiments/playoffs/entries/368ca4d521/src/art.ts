export const ink = '#311b36', cream = '#fff2d7', honey = '#ffc868', red = '#fa7972', mint = '#91d9cc';
export const names = ['', '', '小月酥', '餐包', '辫子包', '厚吐司'];

export function text(x: number, y: number, label: string | number, size = 16, fill = cream, anchor = 'middle') {
  return `<text x="${x}" y="${y}" fill="${fill}" font-size="${size}" text-anchor="${anchor}" stroke="none">${label}</text>`;
}

export function svg(w: number, h: number, art: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" stroke="${ink}" stroke-linejoin="round" stroke-linecap="round" stroke-width="3" aria-hidden="true">${art}</svg>`;
}

export function tag(x: number, y: number, id: number) {
  return `<g transform="translate(${x} ${y})"><path fill="${honey}" d="M-13-9Q0-17 13-9V7L0 16-13 7Z" stroke-width="2.5"/>${text(0, 7, id + 1, 18, ink)}</g>`;
}

export function glint(x: number, y: number, size: number, color = cream) {
  return `<path fill="${color}" stroke="none" transform="translate(${x} ${y}) scale(${size})" d="M0-1Q.13-.1.82 0Q.12.17 0 1Q-.14.13-.82 0Q-.13-.14 0-1"/>`;
}

// Each loaf is centred on its peel. Browning deepens first around the folded edges.
export function bread(goal: number, heat: number, x: number, y: number, scale = 1) {
  const stage = heat > goal ? 4 : Math.ceil(heat / goal * 3);
  const crust = ['#eebc90', '#e7a46c', '#d87c47', '#bb5037', '#4f2836'][stage];
  const top = [cream, '#ffe3a7', '#ffd37f', honey, '#995041'][stage];
  const slash = stage === 4 ? '#502b35' : stage ? '#d78249' : '#dbab89';
  let shape: string;
  if (goal === 2) {
    shape = `<path fill="${crust}" d="M-45-20Q-40-30-34-19C-22 2 15 9 34-19Q43-32 45-15C44 39-37 49-45-20Z"/>
      <path fill="${top}" stroke="none" d="M-43-19Q-40-26-35-17C-16 8 18 8 35-17Q40-24 43-18C33 22-25 39-43-19"/>
      <path stroke="${slash}" d="M-29-9Q-30 1-23 11M-13-1Q-16 10-9 19M10-1Q6 10 11 18M28-10L26 2"/>
      <path stroke="${cream}" stroke-width="5" d="M-23 0L-20 6M-5 5L-4 10M17 2L17 5"/>`;
  } else if (goal === 3) {
    shape = `<path fill="${crust}" d="M-41 6C-40-40 36-46 42 3C47 37-43 40-41 6Z"/>
      <path fill="${top}" stroke="none" d="M-39 4C-33-35 28-42 39 0C42 20-37 27-39 4Z"/>
      <path stroke="${slash}" stroke-width="6" d="M-26 0L-15-15M-9 2L4-20M10 1L22-14"/>
      <path stroke="${cream}" d="M-30-3L-22-14M-13-1L-3-18M6-2L14-15"/>`;
  } else if (goal === 4) {
    shape = `<g transform="rotate(-10)"><path fill="${crust}" d="M-48 5Q-51-12-34-14Q-24-28-6-19Q6-28 19-19Q42-23 46-8Q56 11 37 17Q22 29 9 19Q-8 28-21 19Q-43 24-48 5Z"/>
      <g fill="${top}" stroke="${slash}" stroke-width="2.5">
      <path d="M-45 8Q-49-7-34-12L-16 9Q-31 22-45 8M-33-12Q-25-23-11-16L7 8Q5 21-14 18Z"/>
      <path d="M-21 6Q-5-26 9-20Q20-18 22-10Q3-13-8 14Q-14 24-21 6Z"/>
      <path d="M-1-3Q12-23 22 0L30 14Q19 24 10 14ZM17-10Q28-23 40-12Q23-10 22 10Q17 18 11 10Z"/>
      <path d="M31-5Q45-18 46 0Q45 14 27 14Z"/></g><path stroke="${cream}" stroke-width="4" d="M-38-5L-34-6M-24-13L-19-14M-5-8L0-13M10-4L14 0M31-11L35-13M37-2L40-3"/></g>`;
  } else {
    shape = `<path fill="${crust}" d="M-36 27L-39 1C-54-29-18-42-3-27C17-42 53-25 39 1L36 24Q3 37-36 27Z"/>
      <path fill="${top}" stroke="${slash}" d="M-32 21L-34-1C-47-24-17-38-5-18C5-36 37-25 27 0L26 20Q-5 26-32 21Z"/>
      <path stroke="${cream}" stroke-width="5" d="M-29-10Q-27-20-19-20M5-13Q10-21 17-17"/>
      <path stroke="${slash}" d="M-5-18L-5-9M31 2L38 0"/>`;
  }
  return `<g transform="translate(${x} ${y}) scale(${scale})" stroke-width="4">${shape}
    ${stage === 4 ? `<path fill="${ink}" d="M-34 4L-21 14L-13 8L-4 17L6 9L15 16L28 6L25 18Q-11 38-34 4"/>` : ''}</g>`;
}

export function rabbit(id: number, target: number, lean: number, happy: boolean) {
  const fur = [cream, '#fcd2b2', '#e1ceec', cream, '#ffdcca', '#ffdfa0', cream, '#efd3dc'][id];
  const ear = (dir: number) => `<g transform="translate(${dir * 11} -18) rotate(${happy ? dir * 9 : dir * (12 + id % 3 * 7) + lean * 21})">
    <ellipse cy="-9" rx="7.5" ry="18" fill="${fur}"/><ellipse cy="-11" rx="3.5" ry="12" fill="#fa998b" stroke="none"/></g>`;
  const eyes = happy ? 'M-13 0Q-9-8-5 0M6 0Q10-8 14 0' : id % 3 === 2 ? 'M-13-3L-7-1L-13 1M13-3L8-1L13 1' : 'M-10-3V0M10-3V0';
  return `<g transform="translate(${lean ? 42 : 38} ${lean ? 50 : 55})" fill="${fur}">
    ${ear(-1)}${ear(1)}<path d="M-27 5C-33-32 28-35 27 4C27 28-29 27-27 5Z"/>
    ${id % 3 === 1 ? '<path fill="#c68267" stroke="none" d="M-18-15Q-7-24 3-21Q-1-10-18-15"/>' : ''}
    <path d="${eyes}" fill="none" stroke-width="3.6"/><path d="M-5 6Q-3 9 0 5Q3 9 5 6M-1 3H1" fill="none" stroke-width="2"/>
    <g fill="${red}" opacity=".74" stroke="none"><ellipse cx="-17" cy="5" rx="5" ry="3"/><ellipse cx="16" cy="5" rx="5" ry="3"/></g>
    ${id % 2 === 0 ? `<path transform="translate(-15 -18) rotate(-20)" fill="${id % 4 ? mint : red}" stroke-width="2" d="M0 0Q-15-13-10 5Q-8 10 0 2Q15 11 10-5Q8-10 0 0Z"/>` : ''}
    <ellipse cx="-13" cy="21" rx="8" ry="6"/>
    ${bread(target, happy ? target : 0, 26, 10, .53)}
    <ellipse cx="15" cy="21" rx="8" ry="6" transform="rotate(24 15 21)"/>
    ${happy ? glint(41, -10, 7, honey) + glint(-26, -12, 5) : ''}
  </g>`;
}

export function flame(x: number, y: number, size: number) {
  return `<g transform="translate(${x} ${y}) scale(${size})" stroke="none"><path fill="${red}" d="M-13-1Q-8 1-9-10Q0-6-1-23Q11-15 9-3L14-8C23 21-20 22-13-1Z"/><path fill="${honey}" d="M-6 4L-3 6L2-5Q12 11 2 12Q-7 13-6 4Z"/></g>`;
}

export function logs(x: number, y: number) {
  const log = (dx: number, dy: number, angle: number) => `<g transform="translate(${dx} ${dy}) rotate(${angle})"><rect x="-41" y="-11" width="79" height="23" rx="9" fill="#bd6245"/><path stroke="#ffad63" d="M-35-5H13M5 3H22M-26 5H-8"/><ellipse cx="34" rx="10" ry="12" fill="#ffda85"/><ellipse cx="34" rx="4" ry="6" stroke="#ad5948"/></g>`;
  return `<g transform="translate(${x} ${y})">${log(-5,-12,-17)}${log(4,3,-11)}${log(-6,14,-15)}<path d="M-15-24L-2 30Q5 32 12 27L0-28Z" fill="${honey}"/><path d="M-11-20L0 23M-6-20L4 21" stroke="#cc764d"/></g>`;
}

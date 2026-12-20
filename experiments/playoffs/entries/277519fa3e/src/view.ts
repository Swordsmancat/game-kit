import type { State } from './core/game'
import { command, manifest, rules } from './core/game'
import { aligned } from './core/orbit'
import { atlas, colors, cosmos } from './art'
import { chartArt, seals } from './flight'
import { style } from './style'

const trim = `<g stroke-linejoin="round">
  <path d="M0 0H800V65H606L590 71H210L194 65H0Z" fill="#10172e"/>
  <path d="M0 65H194L210 71H590L606 65H800M0 465H177L192 459H608L623 465H800" fill="none" stroke="#51608a" stroke-width="3"/>
  <path d="M0 467H177L192 461H608L623 467H800V560H0Z" fill="#141c38"/>
  <path d="M8 68H134M666 68H792M0 469H102M697 469H800" stroke="#8fa3d0" stroke-width="3"/>
  <g stroke="#5a698f" stroke-width="4"><path d="M140 65l9-8m0 8 9-8m0 8 9-8M638 57l9 8m0-8 9 8m0-8 9 8"/></g>
  <path d="M392 479L386 540" stroke="#3e4b70" stroke-width="3" stroke-linecap="round"/>
  <g fill="#788aad"><circle cx="14" cy="480" r="2.5"/><circle cx="14" cy="545" r="2.5"/><circle cx="786" cy="480" r="2.5"/><circle cx="786" cy="545" r="2.5"/></g>
</g>`

const envelope = `<svg aria-hidden="true" width="39" height="36" viewBox="0 0 39 36">
  <g fill="none" stroke="#d1b3ff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
    <path d="M11 7H36L32 29H7ZM10 9L21 20 35 9M7 13H3M4 19H1M3 25H1"/>
    <path d="M9 27 17 18M31 27 25 18" stroke-width="2"/>
  </g></svg>`
const bolt = `<svg width="22" height="28" viewBox="0 0 22 28" aria-hidden="true">
  <path d="M9 1H21L14 11H21L5 27 8 16H1Z" fill="var(--hot)" stroke-linejoin="round" stroke="var(--hot)"/>
</svg>`
const plane = `<svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
  <path d="M2 14 32 3 22 32 14 21Z" fill="#20203c" stroke="#20203c" stroke-width="2.7" stroke-linejoin="round"/>
  <path d="M8 30 11 22 22 13 15 23Z" fill="var(--ink)"/><path d="M2 25 6 21M7 32 12 27" stroke="#20203c" stroke-width="2.5" stroke-linecap="round"/>
</svg>`

function feedback(s: State): string {
  const ready = aligned(s.sky)
  const leg = s.sky.chart.stage
  let line = '点 <em>＋</em> 移动紫星，靠得越近引力越强'
  if (leg === 1) line = '点 <em>＋</em> 移星，借第二颗星修正方向'
  if (leg === 2) line = '点 <em>＋</em> 移星，两条航线可以交叉'
  if (s.event.kind === 'return') line = '两件已退回，点 <em>＋</em> 调整航线'
  else if (ready) line = '两港都已对准，发射就能签收！'
  const readings = ([0, 1] as const).map(i => {
    const path = s.sky.paths[i]
    const text = path.hit === 'rock' ? '撞星' : path.hit === 'edge' ? '越界' : path.hit === 'port' ? '对准' : path.tip.y < s.sky.chart.ports[i] ? '偏高' : '偏低'
    const tone = path.hit === 'port' ? 'cd-fit' : path.hit === 'miss' ? '' : 'cd-danger'
    return `<div class="cd-label" style="color:${colors[i]}">
      <svg aria-hidden="true" width="20" height="20" viewBox="-10 -10 20 20" fill="currentColor">${seals[i]}</svg>
      ${i === 0 ? '橙件' : '蓝件'}<b class="${tone}">${text}</b>
    </div>`
  }).join('')
  return `<div class="cd-explain"><b>${line}</b><p>移星、发射各用 1 步，两件须同时送达</p></div>
    <div class="cd-readout" aria-live="polite">${readings}</div>`
}

function controls(s: State): string {
  const single = s.sky.chart.rails.length === 1
  const slots = s.sky.chart.rails.map((rail, i) => rail.slots.map((y, j) => {
    if (y === s.sky.stars[i]) return ''
    const railName = single ? '' : i === 0 ? '左侧' : '右侧'
    const label = `将${railName}紫星移到从上往下第${j + 1}个轨位，用一步`
    return `<button type="button" class="cd-slot${single ? ' cd-wide' : ''}" style="left:${rail.x}px;top:${y}px" data-play="${command(i, y)}" aria-label="${label}">
      <span><svg aria-hidden="true" width="26" height="26"><path d="M6 13H20M13 6V20" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg></span>
    </button>`
  }).join('')).join('')
  return `${slots}<button class="cd-go${aligned(s.sky) ? ' cd-ready' : ''}" type="button" data-play="send" aria-label="双件发射，用一步，未同时送达则双件退回">${plane}双件发射</button>`
}

export function render(s: State): string {
  const stage = s.sky.chart.stage
  const finished = !!rules.end(s)
  const received = s.event.kind === 'received'
  const transit = received && !finished
  const title = transit ? `已签收 ${s.delivered} 件，再送 ${manifest - s.delivered} 件` : stage === 2 ? '最后两件，交叉飞入同色港' : '送完六件，每件飞入同色港'
  const prior = s.event.kind === 'received' && transit
    ? `<g class="cd-last">${cosmos(stage - 1)}${chartArt(s.event.flight, s.event)}</g>` : ''
  return `${style}<div class="cd-world">
    <svg class="cd-canvas" viewBox="0 0 800 560" width="800" height="560" aria-hidden="true">
      ${atlas}${cosmos(stage)}
      <g class="${transit ? 'cd-then' : ''}">${chartArt(s.sky, transit ? null : s.event)}</g>
      ${prior}${trim}
    </svg>
    <div class="cd-heading">
      <div class="cd-leg">${envelope}<span>第 <strong>${stage + 1}</strong> <small>/ 3</small> 站</span></div>
      <div class="cd-headline">${title}</div>
      <div class="cd-steps${s.left <= 6 ? ' cd-low' : ''}">${bolt}剩 <b>${s.left}</b> 步</div>
    </div>
    ${feedback(s)}
    ${finished ? '' : `<div class="${transit ? 'cd-then' : ''}">${controls(s)}</div>`}
  </div>`
}

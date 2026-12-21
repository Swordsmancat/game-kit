import { Action } from '../../v33/core/types';
import { names } from '../../v33/swarm/core/game';
import { view as swarm } from '../../v33/swarm/view';
import { label, palette as p, type View } from '../../v33/view';
import type { State, Variant } from './core/games';
import { capacity } from './core/herd';
import { full, trigger } from './core/surge';
import { baseline } from './core/swarm';
import { power, storm, type Canvas } from './effects';
import { train } from './train';

function loadout(s: State) {
  let text = '';
  for (const key of ['split', 'pulse', 'rapid', 'arc'] as const) {
    if (s.skills[key]) text += `${names[key]}${s.skills[key]} `;
  }
  return text || '靠近金晶升级';
}

// Keep the original health, loot, wave, clock, cards and arena. Share the middle
// of the HUD between the current ability and the four equipped upgrades.
function draw(c: Canvas, s: State) {
  swarm.draw(c, baseline(s));
  if (s.choice) return;
  c.save();
  c.beginPath(); c.rect(0, 54, 800, 396); c.clip();
  let title: string, color: string, detail = loadout(s), active = false;
  if (s.mode === 'lure') {
    const inside = storm(c, s);
    color = s.storm ? p.hot : p.gold;
    title = s.storm ? `圈内 ${inside} 只   ${(s.storm.delay / 60).toFixed(1)} 秒落雷`
      : s.impact ? `引雷 ${s.special} 次   雷击 ${s.metrics.lightningKills} 只` : '把追兵引进雷圈';
    if (s.storm) detail = s.armed ? '聚怪中，远离红圈！' : s.storm.delay < 24 ? '远离红圈！' : '穿过红圈聚怪';
  } else if (s.mode === 'herd') {
    const danger = train(c, s);
    color = danger ? p.hot : p.violet;
    title = s.souls ? `灵魂 ${s.souls}/${capacity}   扫击 ${s.special} 只` : '击破敌人，收编灵魂';
    if (danger) detail = '队尾遇险，折返护尾！';
    else if (s.protectedFor) detail = `断尾 −${s.bite!.lost}    队尾暂时安全`;
  } else {
    const inside = power(c, s);
    active = s.charge === full;
    color = s.weak ? p.sky : p.gold;
    title = s.weak ? `虚弱 ${(s.weak / 60).toFixed(1)} 秒   射速下降`
      : active ? `满能！点此引爆 ${inside} 只` : `射击充能 ${s.charge}/${full}`;
    if (active) detail = '空格引爆，保留则高速强攻';
    else if (!s.upgrades.length && !s.weak) detail = '满能后可引爆';
  }
  c.restore();
  c.save();
  const { x, y, w, h } = trigger;
  c.fillStyle = active ? color : p.bg; c.fillRect(x, y, w, h);
  label(c, title, x + w / 2, 14, 20, active ? p.bg : color);
  label(c, detail, x + w / 2, 38, 17, active ? p.bg : p.ink);
  c.restore();
}

const controls = '按住画面拖动或用方向键走位。升级点卡片或重新按左右。';
export const views: Record<Variant, View<State>> = {
  lure: { draw, buttons: swarm.buttons, goal: '撑过 32 秒。穿过红圈吸引附近的敌人，落雷前冲出去，再折回收晶。', controls },
  herd: { draw, buttons: swarm.buttons, goal: '撑过 32 秒。带灵魂转弯扫敌，看到红线就折返，别让追兵咬掉队尾。', controls },
  surge: { draw, buttons: [...swarm.buttons, { mask: Action, label: '引爆' }],
    goal: '捡晶升级，撑过 32 秒。满能时射得快、打得重。引爆清场后虚弱 2 秒。',
    controls: `${controls}满能按空格、引爆键或点上方金条。` },
};

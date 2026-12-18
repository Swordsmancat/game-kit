import {
  getArmorDamageFactor,
  getBeamDps,
  getBitMultiplier,
  getMagnetRadius,
  getMaxBeams,
  getOverdriveDuration,
  getRingRadius,
  getRunDuration,
  getShieldDamageMult,
  STORM_SKILL_SPECS,
} from '../core/skillTree';
import type { MagStormState, SkillBranch, SkillNodeTier, StormNodeId } from '../core/types';

export interface SkillDeltaRow {
  readonly label: string;
  readonly current: string;
  readonly next?: string;
}

export const BRANCH_META: Readonly<Record<SkillBranch, { readonly label: string; readonly short: string; readonly color: string }>> = {
  beam: { label: '激光电弧', short: '↖ 激光电弧', color: '#22b8cf' },
  storm: { label: '磁暴过载', short: '磁暴过载 ↗', color: '#f5b82e' },
  fleet: { label: '舰队采掘', short: '↙ 舰队采掘', color: '#34d399' },
  sector: { label: '矿区契约', short: '矿区契约 ↘', color: '#ff4d6d' },
};

export const TIER_LABELS: Readonly<Record<SkillNodeTier, string>> = {
  core: '基础模块',
  keystone: '质变模块',
  boss: '矿区契约',
};

function pct(v: number): string {
  return `${Math.round(v * 100)}%`;
}

function withSkill(state: MagStormState, id: StormNodeId, lv: number): Record<StormNodeId, number> {
  return { ...state.skills, [id]: lv };
}

/**
 * Returns concise, delta-only rows (Current -> Next) for the right-hand inspector.
 * When maxed, omits `next` so only the active stat is shown.
 */
export function getSkillDeltaRows(state: MagStormState, id: StormNodeId): readonly SkillDeltaRow[] {
  const spec = STORM_SKILL_SPECS[id];
  const lv = state.skills[id];
  const nextLv = lv < spec.maxLevel ? lv + 1 : null;
  const sec = state.unlockedSector;

  const row = (label: string, fmt: (l: number) => string): SkillDeltaRow => ({
    label,
    current: fmt(lv),
    next: nextLv !== null ? fmt(nextLv) : undefined,
  });

  switch (id) {
    case 'beam_dmg':
      return [row('主激光 DPS', (l) => `${Math.round(getBeamDps(withSkill(state, id, l), sec))}`)];
    case 'multi_beam':
      return [row('同时锁定矿簇', (l) => `${getMaxBeams(withSkill(state, id, l))} 座`)];
    case 'armor_pierce':
      return [
        row('对 60% 重甲伤害', (l) => pct(getArmorDamageFactor(withSkill(state, id, l), 0.6))),
      ];
    case 'chain_arc':
      return [
        row('电弧弹射目标', (l) => (l === 0 ? '未启用' : `${l + 1} 个`)),
        row('传导伤害倍率', (l) => (l === 0 ? '—' : pct(0.55 + l * 0.2))),
      ];
    case 'arc_bounce':
      return [
        row('二次跳弹目标', (l) => (l === 0 ? '未启用' : `+${l} 次`)),
        row('电弧增伤', (l) => `+${l * 40}%`),
      ];
    case 'crit_nova':
      return [
        row('震荡波范围', (l) => (l === 0 ? '未启用' : `${66 + l * 16} px`)),
        row('破甲震荡伤害', (l) => (l === 0 ? '—' : pct(0.45 + l * 0.25))),
      ];
    case 'thermal_burn':
      return [
        row('残焰灼烧半径', (l) => (l === 0 ? '未启用' : `${54 + l * 14} px`)),
        row('持续灼烧 DPS', (l) => (l === 0 ? '—' : pct(0.35 + l * 0.22))),
      ];
    case 'arc_time':
      return [
        row('每 4 连杀延长时间', (l) => (l === 0 ? '未启用' : `+${(l * 0.25).toFixed(2)}s`)),
        row('单局延长时间上限', (l) => (l === 0 ? '—' : `${(l * 2.5).toFixed(1)}s`)),
      ];

    case 'ring_size':
      return [row('激光采集环半径', (l) => `${getRingRadius(withSkill(state, id, l))} px`)];
    case 'magnet_pull':
      return [row('超导磁吸半径', (l) => `${getMagnetRadius(withSkill(state, id, l))} px`)];
    case 'overdrive_core':
      return [
        row('过载持续时长', (l) => (l === 0 ? '未启用' : `${getOverdriveDuration(withSkill(state, id, l)).toFixed(1)}s`)),
        row('过载射速 / 扩环', (l) => (l === 0 ? '—' : '2.0× / 1.35×')),
      ];
    case 'gold_nodes':
      return [row('黄金矿脉出现率', (l) => (l === 0 ? '基础' : `+${l * 35}%`))];
    case 'combo_amp':
      return [row('满连击收益上限', (l) => `×${(1 + l * 0.3).toFixed(1)}`)];
    case 'bit_value':
      return [row('全局晶矿倍率', (l) => `×${getBitMultiplier(withSkill(state, id, l), sec).toFixed(2)}`)];
    case 'fusion_resonance':
      return [row('雷晶/聚变核回充', (l) => (l === 0 ? '未启用' : `+${l * 45}% 过载`))];
    case 'vacuum_well':
      return [row('过载结束全屏瞬吸加成', (l) => (l === 0 ? '未启用' : `+${l * 25}%`))];

    case 'run_time':
      return [row('单局作业时长', (l) => `${getRunDuration(withSkill(state, id, l)).toFixed(1)}s`)];
    case 'spawn_rate':
      return [row('矿簇刷新与密度', (l) => `+${l * 35}%`)];
    case 'auto_drone':
      return [row('巡航无人机数量', (l) => `${l} 架`)];
    case 'drone_focus':
      return [row('无人机集火增伤', (l) => (l === 0 ? '常规巡逻' : `+${l * 45}%`))];
    case 'ram_drone':
      return [row('自爆冲锋矿机', (l) => (l === 0 ? '未启用' : `每 ${(6.5 - l * 1.1).toFixed(1)}s 出击`))];
    case 'auto_overdrive':
      return [row('过载自动触发', (l) => (l === 0 ? '手动触发' : '满槽自动'))];
    case 'shield_breaker':
      return [row('对能量护盾倍率', (l) => `×${getShieldDamageMult(withSkill(state, id, l)).toFixed(2)}`)];
    case 'fleet_overclock':
      return [row('过载期间无人机倍率', (l) => (l === 0 ? '未启用' : `×${(1.5 + l * 0.5).toFixed(1)} + 电弧`))];

    case 'boss_s1':
      return [row('I 区 Boss 召唤', (l) => (l === 0 ? '未签署' : '已激活 · 钻探母岩'))];
    case 'boss_s2':
      return [row('II 区 Boss 召唤', (l) => (l === 0 ? '未签署' : '已激活 · 磁暴发生器'))];
    case 'twin_cannon':
      return [row('重型副炮锁敌火力', (l) => (l === 0 ? '未启用' : `${l} 门 · ${pct(0.55 + l * 0.35)}`))];
    case 'boss_s3':
      return [row('III 区 Boss 召唤', (l) => (l === 0 ? '未签署' : '已激活 · 双子反应炉'))];
    case 'sector_dividend':
      return [row(`已解锁 ${sec} 区复利`, (l) => `+${l * 20 * sec}%`)];
    case 'boss_s4':
      return [row('IV 区终极 Boss', (l) => (l === 0 ? '未签署' : '已激活 · 母核反应堆'))];
  }
}

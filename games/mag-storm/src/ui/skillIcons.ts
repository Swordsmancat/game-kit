import type { StormNodeId } from '../core/types';

const ICON_PATHS: Readonly<Record<StormNodeId | 'hub', string>> = {
  hub:
    '<circle cx="16" cy="16" r="9" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="16" cy="16" r="3.5" fill="currentColor"/><path d="M16 3v4M16 25v4M3 16h4M25 16h4" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"/>',

  // NW: Laser & Arc
  beam_dmg:
    '<path d="M5 27L25 7M16 7h9v9" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square"/><path d="M8 15l9 9" stroke="currentColor" stroke-width="2" opacity="0.65"/>',
  multi_beam:
    '<path d="M6 26L16 14M16 14L9 6M16 14l10-6M16 14l10 4" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="square"/><circle cx="16" cy="14" r="2.8" fill="currentColor"/>',
  armor_pierce:
    '<path d="M7 8h18v7c0 6-9 11-9 11s-9-5-9-11V8z" fill="none" stroke="currentColor" stroke-width="2" opacity="0.6"/><path d="M4 26L28 6M22 6h6v6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="square"/>',
  chain_arc:
    '<path d="M18 4L8 17h7l-2 11 11-14h-7l1-10z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="miter"/>',
  arc_bounce:
    '<path d="M5 22l7-11 6 9 9-13" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="square"/><circle cx="12" cy="11" r="2.2" fill="currentColor"/><circle cx="18" cy="20" r="2.2" fill="currentColor"/><circle cx="27" cy="7" r="2.4" fill="currentColor"/>',
  crit_nova:
    '<path d="M16 4l2.8 7.6L26.5 9l-5.2 6.4L27 21l-8.2-.4L16 28l-2.8-7.4L5 21l5.7-5.6L5.5 9l7.7 2.6z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="miter"/>',
  thermal_burn:
    '<path d="M16 5c4 5 8 8 8 14a8 8 0 1 1-16 0c0-4 2.5-7.5 4.5-9.5.5 3 2.5 3.5 3.5-4.5z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="16" cy="20" r="2.6" fill="currentColor"/>',
  arc_time:
    '<circle cx="15" cy="17" r="9" fill="none" stroke="currentColor" stroke-width="2.1"/><path d="M15 11v6l4 2M12 5h6" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"/><path d="M24 6l-3 5h4l-2 5" fill="none" stroke="currentColor" stroke-width="2"/>',

  // NE: MagStorm & Overdrive
  ring_size:
    '<circle cx="16" cy="16" r="10.5" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="4 3"/><circle cx="16" cy="16" r="5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M16 2v4M16 26v4M2 16h4M26 16h4" stroke="currentColor" stroke-width="2"/>',
  magnet_pull:
    '<path d="M8 7v10a8 8 0 0 0 16 0V7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="square"/><path d="M6 11h5M21 11h5" stroke="currentColor" stroke-width="2.4"/>',
  overdrive_core:
    '<polygon points="16,3 27,10 27,22 16,29 5,22 5,10" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M17 9l-5 8h5l-2 6 6-8h-5l1-6z" fill="currentColor"/>',
  gold_nodes:
    '<polygon points="16,5 25,13 16,27 7,13" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M7 13h18M16 5l-3 8 3 14 3-14-3-8" fill="none" stroke="currentColor" stroke-width="1.6" opacity="0.8"/>',
  combo_amp:
    '<path d="M6 24h4v-7H6v7zm8 0h4V12h-4v12zm8 0h4V6h-4v18z" fill="none" stroke="currentColor" stroke-width="2.1"/>',
  bit_value:
    '<polygon points="16,4 23,11 16,18 9,11" fill="none" stroke="currentColor" stroke-width="2.1"/><polygon points="10,16 15,21 10,27 5,21" fill="none" stroke="currentColor" stroke-width="1.8"/><polygon points="22,16 27,21 22,27 17,21" fill="none" stroke="currentColor" stroke-width="1.8"/>',
  fusion_resonance:
    '<circle cx="16" cy="16" r="3.2" fill="currentColor"/><ellipse cx="16" cy="16" rx="11.5" ry="5" fill="none" stroke="currentColor" stroke-width="1.9" transform="rotate(35 16 16)"/><ellipse cx="16" cy="16" rx="11.5" ry="5" fill="none" stroke="currentColor" stroke-width="1.9" transform="rotate(-35 16 16)"/>',
  vacuum_well:
    '<circle cx="16" cy="16" r="4" fill="currentColor"/><path d="M16 5a11 11 0 0 1 11 11M27 16a11 11 0 0 1-11 11M16 27A11 11 0 0 1 5 16M5 16A11 11 0 0 1 16 5" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="6 4"/><path d="M9 9l4 4M23 9l-4 4M9 23l4-4M23 23l-4-4" stroke="currentColor" stroke-width="2"/>',

  // SW: Fleet & Harvest
  run_time:
    '<rect x="6" y="9" width="17" height="14" rx="1" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M23 13h3v6h-3" fill="currentColor"/><path d="M10 13v6M14 13v6M18 13v6" stroke="currentColor" stroke-width="2.4"/>',
  spawn_rate:
    '<polygon points="10,7 16,11 13,17 7,14" fill="none" stroke="currentColor" stroke-width="2"/><polygon points="21,6 26,10 24,16 18,13" fill="none" stroke="currentColor" stroke-width="2"/><polygon points="15,17 22,20 20,27 13,25" fill="none" stroke="currentColor" stroke-width="2"/>',
  auto_drone:
    '<polygon points="16,6 26,22 16,18 6,22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="miter"/><circle cx="16" cy="14" r="2.2" fill="currentColor"/>',
  drone_focus:
    '<circle cx="16" cy="16" r="8.5" fill="none" stroke="currentColor" stroke-width="2.1"/><circle cx="16" cy="16" r="2.4" fill="currentColor"/><path d="M16 4v5M16 23v5M4 16h5M23 16h5" stroke="currentColor" stroke-width="2.2"/>',
  ram_drone:
    '<path d="M6 25l6-10-4-4 18-5-5 18-4-4-10 6z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="miter"/>',
  auto_overdrive:
    '<path d="M7 16a9 9 0 0 1 15.5-6.2M25 16a9 9 0 0 1-15.5 6.2" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M20 6h4v4M12 26H8v-4" fill="none" stroke="currentColor" stroke-width="2.1"/><circle cx="16" cy="16" r="2.6" fill="currentColor"/>',
  shield_breaker:
    '<path d="M7 7h18v8c0 6-9 11-9 11s-9-5-9-11V7z" fill="none" stroke="currentColor" stroke-width="2.1"/><path d="M16 7l-3 6 4 3-3 7" fill="none" stroke="currentColor" stroke-width="2.2"/>',
  fleet_overclock:
    '<polygon points="16,5 21,14 16,12 11,14" fill="currentColor"/><polygon points="8,16 13,25 8,23 3,25" fill="none" stroke="currentColor" stroke-width="2"/><polygon points="24,16 29,25 24,23 19,25" fill="none" stroke="currentColor" stroke-width="2"/>',

  // SE: Sector Contracts & Milestones
  boss_s1:
    '<polygon points="16,4 27,16 16,28 5,16" fill="none" stroke="currentColor" stroke-width="2.3"/><path d="M16 10v12M11 17l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2.2"/>',
  boss_s2:
    '<polygon points="16,4 27,11 27,21 16,28 5,21 5,11" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M10 16h12M16 10v12" stroke="currentColor" stroke-width="2.2"/><circle cx="16" cy="16" r="4" fill="none" stroke="currentColor" stroke-width="2"/>',
  twin_cannon:
    '<path d="M7 24l9-16M16 24l9-16M6 25h20" stroke="currentColor" stroke-width="2.5" stroke-linecap="square"/><circle cx="16" cy="8" r="2" fill="currentColor"/><circle cx="25" cy="8" r="2" fill="currentColor"/>',
  boss_s3:
    '<circle cx="11" cy="16" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="21" cy="16" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="16" cy="16" r="2.5" fill="currentColor"/>',
  sector_dividend:
    '<rect x="5" y="19" width="22" height="6" fill="none" stroke="currentColor" stroke-width="2"/><rect x="8" y="12" width="16" height="5" fill="none" stroke="currentColor" stroke-width="2"/><rect x="11" y="6" width="10" height="4" fill="currentColor"/>',
  boss_s4:
    '<polygon points="16,3 27,9 29,16 27,23 16,29 5,23 3,16 5,9" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="16" cy="16" r="5.5" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="16" cy="16" r="2.4" fill="currentColor"/>',
};

export function renderSkillIconSvg(id: StormNodeId | 'hub', size = 28): string {
  const inner = ICON_PATHS[id];
  return `<svg class="rig-node-svg" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true">${inner}</svg>`;
}

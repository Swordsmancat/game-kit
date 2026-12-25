/**
 * 15 Genre & Channel Audience Expectation Matrices + Deterministic Panel Roster Selector.
 * Every genre mix sums to 1.00 across core (55-70%), crossover (15-30%), and baseline-control (8-20%).
 * ZERO DOM / ZERO Node I/O.
 */
import { getPersonaProfile } from './catalog';
import type {
  AudienceTier,
  GenreAudienceMix,
  GenreAudienceSlot,
  GenreMixId,
  PanelRosterPreset,
  PersonaId,
  SelectedPersonaRoster,
  SelectedRosterEntry,
} from './types';

export const GENRE_AUDIENCE_MIXES: readonly GenreAudienceMix[] = [
  {
    id: 'roguelike-deckbuilder',
    name: 'Roguelike Deckbuilder',
    zhName: '肉鸽构筑/卡牌',
    alignedAuditProfiles: ['deckbuilding'],
    defaultNotApplicableDomains: [],
    lowPriorityDomains: [],
    slots: [
      { personaId: 'roguelike-synergy-hunter', tier: 'core', weight: 0.28 },
      { personaId: 'architect-optimizer', tier: 'core', weight: 0.22 },
      { personaId: 'sandbox-tinkerer', tier: 'core', weight: 0.10 },
      { personaId: 'streamer-chaos-creator', tier: 'crossover', weight: 0.12 },
      { personaId: 'aesthetic-collector', tier: 'crossover', weight: 0.08 },
      { personaId: 'storyteller-immersionist', tier: 'crossover', weight: 0.05 },
      { personaId: 'first-time-novice', tier: 'baseline-control', weight: 0.05 },
      { personaId: 'lazy-efficiency-seeker', tier: 'baseline-control', weight: 0.05 },
      { personaId: 'bargain-critic-redteam', tier: 'baseline-control', weight: 0.05 },
    ],
  },
  {
    id: 'auto-battler-tactics',
    name: 'Auto-Battler & Tactical Grid',
    zhName: '自走棋/战术战棋',
    alignedAuditProfiles: ['auto-battler', 'deckbuilding'],
    defaultNotApplicableDomains: [],
    lowPriorityDomains: [],
    slots: [
      { personaId: 'architect-optimizer', tier: 'core', weight: 0.25 },
      { personaId: 'roguelike-synergy-hunter', tier: 'core', weight: 0.22 },
      { personaId: 'strategist-low-apm', tier: 'core', weight: 0.13 },
      { personaId: 'streamer-chaos-creator', tier: 'crossover', weight: 0.12 },
      { personaId: 'aesthetic-collector', tier: 'crossover', weight: 0.08 },
      { personaId: 'sandbox-tinkerer', tier: 'crossover', weight: 0.05 },
      { personaId: 'first-time-novice', tier: 'baseline-control', weight: 0.05 },
      { personaId: 'lazy-efficiency-seeker', tier: 'baseline-control', weight: 0.05 },
      { personaId: 'bargain-critic-redteam', tier: 'baseline-control', weight: 0.05 },
    ],
  },
  {
    id: 'tower-defense-strategy',
    name: 'Tower Defense & Strategy',
    zhName: '塔防/即时策略',
    alignedAuditProfiles: ['management', 'deckbuilding'],
    defaultNotApplicableDomains: [],
    lowPriorityDomains: [],
    slots: [
      { personaId: 'architect-optimizer', tier: 'core', weight: 0.28 },
      { personaId: 'sandbox-tinkerer', tier: 'core', weight: 0.17 },
      { personaId: 'strategist-low-apm', tier: 'core', weight: 0.15 },
      { personaId: 'roguelike-synergy-hunter', tier: 'crossover', weight: 0.12 },
      { personaId: 'streamer-chaos-creator', tier: 'crossover', weight: 0.08 },
      { personaId: 'aesthetic-collector', tier: 'crossover', weight: 0.05 },
      { personaId: 'lazy-efficiency-seeker', tier: 'baseline-control', weight: 0.07 },
      { personaId: 'first-time-novice', tier: 'baseline-control', weight: 0.04 },
      { personaId: 'bargain-critic-redteam', tier: 'baseline-control', weight: 0.04 },
    ],
  },
  {
    id: 'survivor-bullet-heaven',
    name: 'Survivor / Bullet Heaven',
    zhName: '幸存者/割草刷宝',
    alignedAuditProfiles: ['action', 'deckbuilding'],
    defaultNotApplicableDomains: [],
    lowPriorityDomains: ['theme-narrative'],
    slots: [
      { personaId: 'roguelike-synergy-hunter', tier: 'core', weight: 0.26 },
      { personaId: 'time-filler-casual', tier: 'core', weight: 0.20 },
      { personaId: 'streamer-chaos-creator', tier: 'core', weight: 0.16 },
      { personaId: 'acrobat-executionist', tier: 'crossover', weight: 0.10 },
      { personaId: 'aesthetic-collector', tier: 'crossover', weight: 0.08 },
      { personaId: 'architect-optimizer', tier: 'crossover', weight: 0.05 },
      { personaId: 'lazy-efficiency-seeker', tier: 'baseline-control', weight: 0.06 },
      { personaId: 'first-time-novice', tier: 'baseline-control', weight: 0.05 },
      { personaId: 'bargain-critic-redteam', tier: 'baseline-control', weight: 0.04 },
    ],
  },
  {
    id: 'action-metroidvania',
    name: 'Action / Platformer / Metroidvania',
    zhName: '动作/平台/类银河城',
    alignedAuditProfiles: ['action', 'physics'],
    defaultNotApplicableDomains: [],
    lowPriorityDomains: [],
    slots: [
      { personaId: 'acrobat-executionist', tier: 'core', weight: 0.32 },
      { personaId: 'storyteller-immersionist', tier: 'core', weight: 0.14 },
      { personaId: 'roguelike-synergy-hunter', tier: 'core', weight: 0.14 },
      { personaId: 'streamer-chaos-creator', tier: 'crossover', weight: 0.12 },
      { personaId: 'aesthetic-collector', tier: 'crossover', weight: 0.08 },
      { personaId: 'gardener-cozy-wanderer', tier: 'crossover', weight: 0.05 },
      { personaId: 'strategist-low-apm', tier: 'baseline-control', weight: 0.05 },
      { personaId: 'first-time-novice', tier: 'baseline-control', weight: 0.05 },
      { personaId: 'bargain-critic-redteam', tier: 'baseline-control', weight: 0.05 },
    ],
  },
  {
    id: 'rhythm-arcade',
    name: 'Rhythm & Single-Button Arcade',
    zhName: '音游/街机反应',
    alignedAuditProfiles: ['rhythm', 'single-button'],
    defaultNotApplicableDomains: [],
    lowPriorityDomains: ['theme-narrative'],
    slots: [
      { personaId: 'acrobat-executionist', tier: 'core', weight: 0.35 },
      { personaId: 'time-filler-casual', tier: 'core', weight: 0.18 },
      { personaId: 'aesthetic-collector', tier: 'core', weight: 0.12 },
      { personaId: 'streamer-chaos-creator', tier: 'crossover', weight: 0.12 },
      { personaId: 'gardener-cozy-wanderer', tier: 'crossover', weight: 0.08 },
      { personaId: 'strategist-low-apm', tier: 'baseline-control', weight: 0.06 },
      { personaId: 'first-time-novice', tier: 'baseline-control', weight: 0.05 },
      { personaId: 'bargain-critic-redteam', tier: 'baseline-control', weight: 0.04 },
    ],
  },
  {
    id: 'management-tycoon',
    name: 'Management & Tycoon',
    zhName: '模拟经营/商店工坊',
    alignedAuditProfiles: ['management'],
    defaultNotApplicableDomains: [],
    lowPriorityDomains: [],
    slots: [
      { personaId: 'architect-optimizer', tier: 'core', weight: 0.26 },
      { personaId: 'gardener-cozy-wanderer', tier: 'core', weight: 0.20 },
      { personaId: 'sandbox-tinkerer', tier: 'core', weight: 0.16 },
      { personaId: 'storyteller-immersionist', tier: 'crossover', weight: 0.10 },
      { personaId: 'aesthetic-collector', tier: 'crossover', weight: 0.08 },
      { personaId: 'streamer-chaos-creator', tier: 'crossover', weight: 0.05 },
      { personaId: 'first-time-novice', tier: 'baseline-control', weight: 0.05 },
      { personaId: 'lazy-efficiency-seeker', tier: 'baseline-control', weight: 0.05 },
      { personaId: 'bargain-critic-redteam', tier: 'baseline-control', weight: 0.05 },
    ],
  },
  {
    id: 'automation-factory',
    name: 'Automation & Factory Builder',
    zhName: '自动化/工厂基建',
    alignedAuditProfiles: ['management', 'sandbox'],
    defaultNotApplicableDomains: [],
    lowPriorityDomains: ['theme-narrative'],
    slots: [
      { personaId: 'architect-optimizer', tier: 'core', weight: 0.34 },
      { personaId: 'sandbox-tinkerer', tier: 'core', weight: 0.26 },
      { personaId: 'puzzle-purist', tier: 'core', weight: 0.10 },
      { personaId: 'gardener-cozy-wanderer', tier: 'crossover', weight: 0.08 },
      { personaId: 'streamer-chaos-creator', tier: 'crossover', weight: 0.07 },
      { personaId: 'first-time-novice', tier: 'baseline-control', weight: 0.07 },
      { personaId: 'bargain-critic-redteam', tier: 'baseline-control', weight: 0.08 },
    ],
  },
  {
    id: 'puzzle-deduction',
    name: 'Puzzle & Logical Deduction',
    zhName: '解谜/逻辑推理',
    alignedAuditProfiles: ['puzzle'],
    defaultNotApplicableDomains: [],
    lowPriorityDomains: ['balance-economy'],
    slots: [
      { personaId: 'puzzle-purist', tier: 'core', weight: 0.34 },
      { personaId: 'architect-optimizer', tier: 'core', weight: 0.18 },
      { personaId: 'storyteller-immersionist', tier: 'core', weight: 0.12 },
      { personaId: 'sandbox-tinkerer', tier: 'crossover', weight: 0.10 },
      { personaId: 'gardener-cozy-wanderer', tier: 'crossover', weight: 0.08 },
      { personaId: 'streamer-chaos-creator', tier: 'crossover', weight: 0.05 },
      { personaId: 'first-time-novice', tier: 'baseline-control', weight: 0.08 },
      { personaId: 'bargain-critic-redteam', tier: 'baseline-control', weight: 0.05 },
    ],
  },
  {
    id: 'narrative-rpg',
    name: 'Narrative Adventure / Story RPG / VN',
    zhName: '叙事冒险/剧情RPG/视觉小说',
    alignedAuditProfiles: ['narrative'],
    defaultNotApplicableDomains: [],
    lowPriorityDomains: ['balance-economy'],
    slots: [
      { personaId: 'storyteller-immersionist', tier: 'core', weight: 0.36 },
      { personaId: 'aesthetic-collector', tier: 'core', weight: 0.16 },
      { personaId: 'gardener-cozy-wanderer', tier: 'core', weight: 0.14 },
      { personaId: 'puzzle-purist', tier: 'crossover', weight: 0.10 },
      { personaId: 'streamer-chaos-creator', tier: 'crossover', weight: 0.09 },
      { personaId: 'time-filler-casual', tier: 'baseline-control', weight: 0.07 },
      { personaId: 'bargain-critic-redteam', tier: 'baseline-control', weight: 0.08 },
    ],
  },
  {
    id: 'cozy-companion',
    name: 'Cozy Life & Desktop Companion',
    zhName: '治愈慢生活/桌面陪伴',
    alignedAuditProfiles: ['sandbox', 'narrative', 'management'],
    defaultNotApplicableDomains: [],
    lowPriorityDomains: ['balance-economy'],
    slots: [
      { personaId: 'gardener-cozy-wanderer', tier: 'core', weight: 0.30 },
      { personaId: 'aesthetic-collector', tier: 'core', weight: 0.22 },
      { personaId: 'architect-optimizer', tier: 'core', weight: 0.14 },
      { personaId: 'sandbox-tinkerer', tier: 'crossover', weight: 0.12 },
      { personaId: 'storyteller-immersionist', tier: 'crossover', weight: 0.10 },
      { personaId: 'first-time-novice', tier: 'baseline-control', weight: 0.06 },
      { personaId: 'bargain-critic-redteam', tier: 'baseline-control', weight: 0.06 },
    ],
  },
  {
    id: 'incremental-idle',
    name: 'Incremental & Idle',
    zhName: '增量/放置挂机',
    alignedAuditProfiles: ['management'],
    defaultNotApplicableDomains: [],
    lowPriorityDomains: ['theme-narrative'],
    slots: [
      { personaId: 'architect-optimizer', tier: 'core', weight: 0.26 },
      { personaId: 'time-filler-casual', tier: 'core', weight: 0.24 },
      { personaId: 'roguelike-synergy-hunter', tier: 'core', weight: 0.15 },
      { personaId: 'gardener-cozy-wanderer', tier: 'crossover', weight: 0.10 },
      { personaId: 'aesthetic-collector', tier: 'crossover', weight: 0.10 },
      { personaId: 'lazy-efficiency-seeker', tier: 'baseline-control', weight: 0.07 },
      { personaId: 'bargain-critic-redteam', tier: 'baseline-control', weight: 0.08 },
    ],
  },
  {
    id: 'anime-collector-rpg',
    name: 'Anime Character Collector RPG',
    zhName: '二次元角色养成/收集',
    alignedAuditProfiles: ['deckbuilding', 'narrative'],
    defaultNotApplicableDomains: [],
    lowPriorityDomains: [],
    slots: [
      { personaId: 'aesthetic-collector', tier: 'core', weight: 0.34 },
      { personaId: 'storyteller-immersionist', tier: 'core', weight: 0.20 },
      { personaId: 'roguelike-synergy-hunter', tier: 'core', weight: 0.14 },
      { personaId: 'architect-optimizer', tier: 'crossover', weight: 0.10 },
      { personaId: 'streamer-chaos-creator', tier: 'crossover', weight: 0.07 },
      { personaId: 'first-time-novice', tier: 'baseline-control', weight: 0.05 },
      { personaId: 'lazy-efficiency-seeker', tier: 'baseline-control', weight: 0.05 },
      { personaId: 'bargain-critic-redteam', tier: 'baseline-control', weight: 0.05 },
    ],
  },
  {
    id: 'horror-survival',
    name: 'Horror & Survival Suspense',
    zhName: '恐怖/生存悬疑',
    alignedAuditProfiles: ['narrative', 'action'],
    defaultNotApplicableDomains: [],
    lowPriorityDomains: [],
    slots: [
      { personaId: 'storyteller-immersionist', tier: 'core', weight: 0.26 },
      { personaId: 'streamer-chaos-creator', tier: 'core', weight: 0.24 },
      { personaId: 'acrobat-executionist', tier: 'core', weight: 0.15 },
      { personaId: 'puzzle-purist', tier: 'crossover', weight: 0.12 },
      { personaId: 'sandbox-tinkerer', tier: 'crossover', weight: 0.08 },
      { personaId: 'first-time-novice', tier: 'baseline-control', weight: 0.07 },
      { personaId: 'bargain-critic-redteam', tier: 'baseline-control', weight: 0.08 },
    ],
  },
  {
    id: 'douyin-minigame',
    name: 'Douyin / WeChat Mini-Game Channel',
    zhName: '抖音小游戏/微信轻量端',
    alignedAuditProfiles: ['single-button', 'action'],
    defaultNotApplicableDomains: [],
    lowPriorityDomains: ['theme-narrative'],
    slots: [
      { personaId: 'time-filler-casual', tier: 'core', weight: 0.38 },
      { personaId: 'first-time-novice', tier: 'core', weight: 0.16 },
      { personaId: 'streamer-chaos-creator', tier: 'core', weight: 0.12 },
      { personaId: 'roguelike-synergy-hunter', tier: 'crossover', weight: 0.10 },
      { personaId: 'aesthetic-collector', tier: 'crossover', weight: 0.10 },
      { personaId: 'acrobat-executionist', tier: 'crossover', weight: 0.06 },
      { personaId: 'lazy-efficiency-seeker', tier: 'baseline-control', weight: 0.04 },
      { personaId: 'bargain-critic-redteam', tier: 'baseline-control', weight: 0.04 },
    ],
  },
] as const;

const GENRE_BY_ID: ReadonlyMap<GenreMixId, GenreAudienceMix> = new Map(
  GENRE_AUDIENCE_MIXES.map((mix) => [mix.id, mix]),
);

export function getGenreAudienceMix(id: GenreMixId): GenreAudienceMix {
  const found = GENRE_BY_ID.get(id);
  if (!found) {
    throw new RangeError(`Unknown genre audience mix "${String(id)}"`);
  }
  return found;
}

export function listGenreAudienceMixes(): readonly GenreAudienceMix[] {
  return GENRE_AUDIENCE_MIXES;
}

function pickByTierQuotas(
  slots: readonly GenreAudienceSlot[],
  quotas: Readonly<Record<AudienceTier, number>>,
  targetCount: number,
): readonly GenreAudienceSlot[] {
  const picked: GenreAudienceSlot[] = [];
  const pickedIds = new Set<PersonaId>();
  const byTier: Record<AudienceTier, GenreAudienceSlot[]> = {
    core: [],
    crossover: [],
    'baseline-control': [],
  };

  for (const slot of slots) {
    byTier[slot.tier].push(slot);
  }
  for (const tier of ['core', 'crossover', 'baseline-control'] as const) {
    byTier[tier].sort((a, b) => b.weight - a.weight);
    const take = Math.min(quotas[tier], byTier[tier].length);
    for (let i = 0; i < take; i += 1) {
      const slot = byTier[tier][i]!;
      if (!pickedIds.has(slot.personaId)) {
        picked.push(slot);
        pickedIds.add(slot.personaId);
      }
    }
  }

  if (picked.length < targetCount) {
    const remaining = [...slots]
      .filter((s) => !pickedIds.has(s.personaId))
      .sort((a, b) => b.weight - a.weight);
    for (const slot of remaining) {
      if (picked.length >= targetCount) break;
      picked.push(slot);
      pickedIds.add(slot.personaId);
    }
  }

  return picked;
}

export interface SelectRosterOptions {
  readonly preset?: PanelRosterPreset;
  readonly count?: number;
  readonly includePersonas?: readonly PersonaId[];
}

/**
 * Selects a balanced, stratified subset of personas for a given genre mix,
 * preserving tier representation (core + crossover + baseline-control) and
 * re-normalizing audience weights to sum to 1.0.
 */
export function selectPersonaPanelRoster(
  genreId: GenreMixId,
  options: SelectRosterOptions = {},
): SelectedPersonaRoster {
  const genre = getGenreAudienceMix(genreId);
  const preset: PanelRosterPreset | 'custom' =
    options.count !== undefined ? 'custom' : (options.preset ?? 'standard');

  let chosenSlots: GenreAudienceSlot[];
  if (preset === 'full') {
    chosenSlots = [...genre.slots];
  } else if (preset === 'fast') {
    chosenSlots = [...pickByTierQuotas(genre.slots, { core: 2, crossover: 1, 'baseline-control': 1 }, 4)];
  } else if (preset === 'standard') {
    chosenSlots = [...pickByTierQuotas(genre.slots, { core: 3, crossover: 1, 'baseline-control': 2 }, 6)];
  } else {
    const count = Math.max(1, Math.min(genre.slots.length, Math.floor(options.count!)));
    const coreQuota = Math.max(1, Math.ceil(count * 0.5));
    const controlQuota = count >= 3 ? Math.max(1, Math.floor(count * 0.25)) : 0;
    const crossoverQuota = Math.max(0, count - coreQuota - controlQuota);
    chosenSlots = [
      ...pickByTierQuotas(
        genre.slots,
        { core: coreQuota, crossover: crossoverQuota, 'baseline-control': controlQuota },
        count,
      ),
    ];
  }

  if (options.includePersonas && options.includePersonas.length > 0) {
    const existingIds = new Set(chosenSlots.map((s) => s.personaId));
    for (const personaId of options.includePersonas) {
      if (existingIds.has(personaId)) continue;
      // Validate persona exists even if not in genre mix.
      getPersonaProfile(personaId);
      const fromGenre = genre.slots.find((s) => s.personaId === personaId);
      chosenSlots.push(fromGenre ?? { personaId, tier: 'crossover', weight: 0.05 });
      existingIds.add(personaId);
    }
  }

  const totalWeight = chosenSlots.reduce((sum, s) => sum + s.weight, 0);
  const entries: SelectedRosterEntry[] = chosenSlots.map((slot) => ({
    persona: getPersonaProfile(slot.personaId),
    tier: slot.tier,
    originalWeight: slot.weight,
    normalizedWeight: totalWeight > 0 ? slot.weight / totalWeight : 1 / chosenSlots.length,
  }));

  return { genre, preset, entries };
}

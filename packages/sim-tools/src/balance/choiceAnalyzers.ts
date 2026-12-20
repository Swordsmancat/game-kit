/**
 * Pure "is one option always right?" analyzer, calibrated against hit-game mini cores and their
 * deliberately broken variants (`packages/fun-calibration`).
 *
 * Actions are keyed `kind:detail` (see `actionChoiceKey`); a decision family is one `kind` whose
 * detail varies (which card, which hand type, which column). For the judged policy, an option is
 * "always right" when it is on offer in most of the family's real decisions (≥2 options offered)
 * and gets picked almost every time it is. Without an option lister every option counts as
 * offered at every decision of its family, which reduces to the option's share of picks.
 * ZERO DOM / ZERO Node I/O.
 */
import { runEpisode } from './episode';
import { actionChoiceKey } from './telemetryAnalyzers';
import type { BalanceRunOptions } from './types';

export interface ChoiceFamilySummary {
  readonly family: string;
  /** Distinct options any policy picked in this family. */
  readonly observedOptions: number;
  /** Judged decisions: the policy picked from this family with ≥2 options offered. */
  readonly decisions: number;
  /** Option with the highest pick rate among those offered in ≥ half of the decisions. */
  readonly topOption: string | null;
  /** Share of decisions where `topOption` was offered. */
  readonly availability: number | null;
  /** Share of those offers where it was picked. */
  readonly pickRate: number | null;
}

export interface ChoiceConcentrationReport {
  readonly status: 'pass' | 'warn' | 'uncovered';
  readonly policy: string;
  readonly availabilityKnown: boolean;
  readonly families: readonly ChoiceFamilySummary[];
  readonly collapsedFamilies: readonly string[];
  readonly maxPickRate: number;
  readonly summary: string;
}

function splitKey(key: string | null): readonly [family: string, option: string] | null {
  const at = key === null ? -1 : key.indexOf(':');
  return at > 0 && at < key!.length - 1 ? [key!.slice(0, at), key!.slice(at + 1)] : null;
}

interface FamilyTally {
  decisions: number;
  readonly offered: Map<string, number>;
  readonly picked: Map<string, number>;
}

export function analyzeChoiceConcentration<TState, TAction>(
  options: BalanceRunOptions<TState, TAction> & {
    /** Policy whose choices are judged, normally the best-performing one. */
    readonly policy: string;
    /** Legal actions at a state, keyed like the picks; enables availability-aware judging. */
    readonly listOptions?: (state: TState) => readonly unknown[];
    readonly optionKey?: (action: unknown) => string | null;
    /**
     * An option is always right when picked on more than this share of its offers. Default 0.75 sits
     * between faithful originals (≤ 0.64) and dominant-option variants (≥ 0.86) in calibration.
     */
    readonly maxPickRate?: number;
    /** Minimum judged decisions before a family is judged. */
    readonly minDecisions?: number;
  },
): ChoiceConcentrationReport {
  const maxPickRate = options.maxPickRate ?? 0.75;
  const minDecisions = options.minDecisions ?? 8;
  const keyOf = options.optionKey ?? actionChoiceKey;
  const availabilityKnown = options.listOptions !== undefined;

  const observed = new Map<string, Set<string>>();
  const tallies = new Map<string, FamilyTally>();
  for (const policy of options.policies) {
    const judged = policy.id === options.policy;
    for (const seed of options.seeds) {
      const episode = runEpisode(options, policy, seed);
      if (episode.outcome === 'invalid') continue;
      for (let i = 0; i < episode.inputs.length; i += 1) {
        const parts = splitKey(keyOf(episode.inputs[i]));
        if (!parts) continue;
        const [family, option] = parts;
        let seen = observed.get(family);
        if (!seen) observed.set(family, (seen = new Set()));
        seen.add(option);
        if (!judged) continue;

        let offered: ReadonlySet<string> | null = null;
        if (options.listOptions) {
          const inFamily = new Set<string>();
          for (const legal of options.listOptions(episode.history[i]!)) {
            const p = splitKey(keyOf(legal));
            if (p && p[0] === family) inFamily.add(p[1]);
          }
          inFamily.add(option);
          if (inFamily.size < 2) continue;
          offered = inFamily;
        }
        let tally = tallies.get(family);
        if (!tally) tallies.set(family, (tally = { decisions: 0, offered: new Map(), picked: new Map() }));
        tally.decisions += 1;
        for (const o of offered ?? []) tally.offered.set(o, (tally.offered.get(o) ?? 0) + 1);
        tally.picked.set(option, (tally.picked.get(option) ?? 0) + 1);
      }
    }
  }

  const families: ChoiceFamilySummary[] = [];
  for (const [family, seen] of [...observed].sort(([a], [b]) => a.localeCompare(b))) {
    const tally = tallies.get(family);
    let topOption: string | null = null;
    let availability: number | null = null;
    let pickRate: number | null = null;
    if (tally) {
      for (const option of availabilityKnown ? tally.offered.keys() : tally.picked.keys()) {
        const offers = availabilityKnown ? tally.offered.get(option)! : tally.decisions;
        const share = offers / tally.decisions;
        const rate = (tally.picked.get(option) ?? 0) / offers;
        if (share >= 0.5 && (pickRate === null || rate > pickRate)) {
          topOption = option;
          availability = share;
          pickRate = rate;
        }
      }
    }
    families.push({ family, observedOptions: seen.size, decisions: tally?.decisions ?? 0, topOption, availability, pickRate });
  }

  const judged = families.filter((f) => f.observedOptions >= 2 && f.decisions >= minDecisions);
  const collapsed = judged.filter((f) => f.pickRate !== null && f.pickRate > maxPickRate);
  const base = { policy: options.policy, availabilityKnown, families, collapsedFamilies: collapsed.map((f) => f.family), maxPickRate };
  if (judged.length === 0) {
    return {
      ...base,
      status: 'uncovered',
      summary: `"${options.policy}" made no judged choices (families need ≥2 options and ≥${minDecisions} decisions).`,
    };
  }
  return {
    ...base,
    status: collapsed.length > 0 ? 'warn' : 'pass',
    summary:
      collapsed.length > 0
        ? `"${options.policy}" almost always picks the same option: ${collapsed
            .map((f) => `${f.family} → ${f.topOption} (picked ${(f.pickRate! * 100).toFixed(0)}% of offers, offered in ${(f.availability! * 100).toFixed(0)}% of ${f.decisions} decisions)`)
            .join('; ')}. One option is always right.`
        : `"${options.policy}" varies its picks across ${judged.length} decision famil${judged.length === 1 ? 'y' : 'ies'}.`,
  };
}

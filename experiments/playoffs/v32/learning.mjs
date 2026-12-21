import { isDeepStrictEqual } from 'node:util';

/** Only the opening can vary. Report every seed, but distinguish returns to the first board. */
export function compareOpenings(rules, lesson, seeds, measure) {
  const opening = measure(rules, lesson, [0]);
  const variants = measure(rules, lesson, seeds);
  const initial = rules.start(0), repeatsOpening = [], groups = [];
  for (const [index, seed] of seeds.entries()) {
    const board = rules.start(seed);
    if (isDeepStrictEqual(board, initial)) {
      repeatsOpening.push(seed);
      continue;
    }
    const existing = groups.find(group => isDeepStrictEqual(group.board, board));
    if (existing) existing.seeds.push(seed);
    else groups.push({ board, seeds: [seed], index });
  }
  const newLayouts = groups.map(({ seeds, index }) => ({ seeds,
    basic: variants.basic.runs[index].won, local: variants.local.runs[index].won, plan: variants.plan.runs[index].won,
    basicToLocal: variants.basicToLocal.changes[index], localToPlan: variants.localToPlan.changes[index],
  }));
  return { opening, variants, repeatsOpening, newLayouts };
}

export function learningSource(keys) {
  const imports = keys.map((key, i) => `import { lesson as l${i} } from './entries/${key}/src/core/lesson';`);
  return `${imports.join('\n')}
    export const lessons = {${keys.map((key, i) => `'${key}':l${i}`).join(',')}};
    export { evidence, measure, describeAttempt } from './v32/core/learning';`;
}

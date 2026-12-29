import { isDeepStrictEqual as equal } from 'node:util';

// First position is one-based for both recorded sessions and live input batches.
export function difference(a, b, project = item => item) {
  let common = 0;
  while (common < a.length && common < b.length && equal(project(a[common]), project(b[common]))) common++;
  const same = common === a.length && common === b.length;
  return { common, same, first: same ? null : common + 1, lengths: [a.length, b.length] };
}

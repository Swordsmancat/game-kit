const hasValue = value => typeof value === 'number' && Number.isFinite(value);

function actionMap(actions) {
  const result = new Map();
  for (const action of actions) {
    if (typeof action.actionId !== 'string' || !action.actionId || result.has(action.actionId) || typeof action.available !== 'boolean') return null;
    if (action.value !== undefined && action.value !== null && !Number.isFinite(action.value)) return null;
    result.set(action.actionId, action);
  }
  return result;
}

function makeFinding(category, pair, actionId, beforeValue, afterValue, delta) {
  return {
    category,
    actionId,
    seed: pair.seed,
    controlId: pair.controlId,
    message: `${actionId} ${category.replaceAll('_', ' ')}`,
    evidence: { seed: String(pair.seed), controlId: pair.controlId, actionId, beforeValue, afterValue, delta },
  };
}

export function analyzeBuildTransformation(options) {
  const actions = [];
  const newActions = [];
  const findings = [];
  let comparablePairs = 0;
  let uncoveredPairs = 0;

  const pairs = [...options.pairs].sort((a, b) => {
    const seed = String(a.seed).localeCompare(String(b.seed));
    return seed || a.controlId.localeCompare(b.controlId);
  });

  for (const pair of pairs) {
    if (!Array.isArray(pair.before) || !Array.isArray(pair.after)) {
      uncoveredPairs += 1;
      continue;
    }
    const before = actionMap(pair.before);
    const after = actionMap(pair.after);
    if (!before || !after) {
      uncoveredPairs += 1;
      continue;
    }
    const first = findings.length;
    const ids = [...new Set([...before.keys(), ...after.keys()])].sort();
    let partial = false;
    for (const actionId of ids) {
      const oldAction = before.get(actionId);
      const newAction = after.get(actionId);
      const beforeValue = oldAction?.available && hasValue(oldAction.value) ? oldAction.value : null;
      const afterValue = newAction?.available && hasValue(newAction.value) ? newAction.value : null;
      const delta = beforeValue !== null && afterValue !== null ? afterValue - beforeValue : null;
      const categories = [];

      if (!oldAction && newAction) {
        if (newAction.available) {
          categories.push('new_action_appeared');
          newActions.push({ seed: pair.seed, controlId: pair.controlId, actionId, categories, beforeAvailable: null,
            afterAvailable: newAction.available, beforeValue: null, afterValue, delta: null });
          findings.push(makeFinding('new_action_appeared', pair, actionId, null, afterValue, null));
        }
        continue;
      }
      if (!newAction) { partial = true; continue; }

      if (oldAction.available !== newAction.available) {
        categories.push(newAction.available ? 'action_became_available' : 'action_became_unavailable');
      }
      if (delta !== null) {
        if (delta > 0) categories.push('old_action_value_increased');
        if (delta < 0) categories.push('old_action_value_decreased');
        if (beforeValue !== 0 && afterValue !== 0 && Math.sign(beforeValue) !== Math.sign(afterValue)) {
          categories.push('old_action_value_reversed');
        }
      }
      if (delta === 0) categories.push('unchanged_action');
      if (!categories.length) partial = true;

      const summary = {
        seed: pair.seed, controlId: pair.controlId, actionId, categories,
        beforeAvailable: oldAction.available, afterAvailable: newAction.available,
        beforeValue, afterValue, delta,
      };
      actions.push(summary);
      for (const category of categories) findings.push(makeFinding(category, pair, actionId, beforeValue, afterValue, delta));
    }
    if (findings.length === first || partial) uncoveredPairs++;
    else comparablePairs++;
  }

  const status = !findings.length ? 'uncovered' : uncoveredPairs > 0 ? 'warn' : 'pass';
  return { status, findings, pairs: pairs.length, comparablePairs, uncoveredPairs, actions, newActions };
}

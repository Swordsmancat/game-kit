import { begin as start, accept as update, present, groupChoice } from '../v33/session.mjs';

export { present };
export function begin(context, build, source) {
  const session = start(context, build, source);
  for (const group of session.groups) group.idea = null;
  return session;
}

export function accept(session, command, context) {
  if (command.type !== 'idea') return update(session, command, context);
  if (command.build !== session.build || command.revision !== session.revision) return false;
  const group = session.groups.find(g => g.id === command.id);
  if (!group || !groupChoice(group, command.value) || !group.order.every(id => session.games[id].runs.length)) return false;
  group.idea = command.value;
  session.revision++;
  return true;
}

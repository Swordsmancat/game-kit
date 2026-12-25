// Example adapter for 灵境饲兽. Only load trusted local projects. Bundle the game's
// own SDK, catalog and GameAdapter in memory, without updating its files or saves.
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
import { discoverExternalAdapterManifest } from '../workspaceAdapters.mjs';

export async function createForkAdapter({ projectDir, scenario }) {
  const [manifest] = discoverExternalAdapterManifest(projectDir);
  if (!manifest) throw new Error('Missing external GameAdapter');
  const { outputFiles } = await build({
    absWorkingDir: projectDir,
    stdin: {
      resolveDir: projectDir,
      contents: `export { createGameDevAdapter } from ${JSON.stringify(manifest.devAdapterEntry)};
        export { TECH_NODES, FURNACE_UPGRADE_CATALOG, getFurnaceUpgradeCost, getTechCost,
          canBuyTechNode, getStarNodeVisibility } from './src/core/state.ts';`,
    },
    bundle: true, platform: 'node', format: 'esm', target: 'node22', write: false,
  });
  const source = outputFiles[0].contents;
  const bytes = Buffer.from(source.buffer, source.byteOffset, source.byteLength);
  const rules = await import(`data:text/javascript;base64,${bytes.toString('base64')}`);
  const game = rules.createGameDevAdapter();
  const opening = game.scenarios.find((item) => item.id === scenario);
  if (game.id !== 'myupgame' || opening?.origin !== 'gameplay') {
    throw new Error('Expected a myupgame gameplay scenario (opening_realm)');
  }
  const root = rules.TECH_NODES.find((node) => node.id === 'qi_sense');
  if (!root) throw new Error('Missing qi_sense tech node');
  const children = rules.TECH_NODES.filter((node) => node.requires.includes(root.id));
  const fire = rules.FURNACE_UPGRADE_CATALOG.fire;
  const step = { kind: 'step', dtSec: 0.05 };
  return {
    adapterId: game.id,
    origin: opening.origin,
    gameVersion: game.gameVersion,
    contentVersion: game.contentVersion,
    rulesSha256: createHash('sha256').update(source).digest('hex'),
    choices: [fire.id, root.id],
    resource: 'stones',
    stepMs: 50,
    initial: opening.createInitialState,
    advance: (state) => game.applyAction(state, step).state,
    clockMs: (state) => Math.round(state.elapsedSec * 1000),
    seed: (state) => state.seed,
    balance: (state) => state.stones,
    quote(state, choice) {
      if (choice === fire.id) {
        const level = state.furnace.fireLevel;
        const price = rules.getFurnaceUpgradeCost(fire.id, level);
        return { level, price, available: level < fire.maxLevel && state.stones >= price };
      }
      const level = state.techLevels[root.id] ?? 0;
      const cost = rules.getTechCost(root, level);
      if (cost.essence || cost.daoMarks) throw new Error('This comparison requires stones-only prices');
      return { level, price: cost.coins, available: rules.canBuyTechNode(state, root).ok };
    },
    purchase(state, choice) {
      const furnace = choice === fire.id;
      const result = game.applyAction(state, furnace
        ? { kind: 'upgrade_furnace', upgrade: choice }
        : { kind: 'buy_tech', nodeId: choice });
      const confirmed = result.events.some((event) => furnace
        ? event.kind === 'furnace_upgraded' && event.upgrade === choice
        : event.kind === 'tech_bought' && event.nodeId === choice);
      return { state: result.state, confirmed };
    },
    // Availability in the tree is distinct from the ability to pay for the node.
    unlocks(state) {
      return children.filter((node) => rules.getStarNodeVisibility(state, node) === 'available')
        .map((node) => `tech:${node.id}`);
    },
  };
}

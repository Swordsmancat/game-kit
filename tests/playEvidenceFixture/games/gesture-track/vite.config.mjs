import { resolve } from 'node:path';
import { discoverWorkspaceAliases } from '../../../../scripts/workspaceAliases.mjs';

export default { resolve: { alias: discoverWorkspaceAliases(resolve(import.meta.dirname, '../../../..')) } };

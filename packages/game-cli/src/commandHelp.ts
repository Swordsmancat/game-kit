import { BUILTIN_COMMANDS, CONSOLE_PROTOCOL_VERSION, type ConsoleResponse } from '@game-kit/plugin-dev-console/pure';
import type { GameCliDispatcher } from './dispatcher';

const usage = 'node scripts/game-kit.mjs';
const name = (id: string) => id.replace(/^query\./, '').replaceAll('.', ' ');

export function contentSteps(game?: string, group = 'TABLE') {
  const scope = game ? `--game ${game}` : '--game GAME';
  return {
    inspect: `content guide ${group} [ID] ${scope}`,
    scope: '外部项目全程沿用 --project DIR，输出到新文件。',
    preview: `content preview ${scope} --edit edit.json --view focus --output preview.json`,
    review: '检查 changes、issues、impact，获批后再提交。',
    commit: `content apply preview.json ${scope} --view focus --output receipt.json`,
    restore: `content undo receipt.json ${scope}`,
  };
}

export function commandHelp(topic: string, game: string | undefined, host: () => GameCliDispatcher): ConsoleResponse {
  const envelope = { protocolVersion: CONSOLE_PROTOCOL_VERSION, requestId: 'cli-help' } as const;
  const command = topic.replace(/^content (find|guide|preview|apply|undo|snapshot|verify)$/, 'content');
  const entries = BUILTIN_COMMANDS.filter(({ id }) => !command || name(id) === command || name(id).startsWith(command + ' '));
  if (!entries.length) return { ...envelope, ok: false, error: { code: 'INVALID_PLAN', message: `Unknown command ${topic}. Use --help.` } };
  if (!command || entries.length > 1) {
    return { ...envelope, ok: true, data: { usage: `${usage} COMMAND --help [--human]`,
      commands: entries.map(({ id }) => name(id)), examples: ['inspect', 'content verify --help', 'content --help'] } };
  }
  const { id, description, inputSchema, example, mcp } = entries[0]!;
  const options = Object.keys(inputSchema.properties).map(key => '--' + key.replace(/[A-Z]/gu, c => '-' + c.toLowerCase()));
  const info = { usage: `${usage} ${name(id)}`, description, options, mcp: mcp.tool };
  if (id !== 'content') return { ...envelope, ok: true, data: { ...info, example, inputSchema } };
  const scope = game ? `--game ${game}` : '--game GAME';
  const guide = `content guide [TABLE [ID]] ${scope}`;
  const direct = {
    verify: `content verify [--previous BEFORE.json] [--view summary] [--evidence-dir NEW_DIR] ${scope}`,
    evidence: '仅本地单项目复验可指定新目录，保存 report.json、检查样本及实机证据。--output 仍单独保存命令响应。',
    baseline: '默认对照 Git HEAD。无原稿时改前留快照；--previous 也可传原内容 JSON（仅内容）。',
    snapshot: `content snapshot --output BEFORE.json ${scope}`,
    scope: '单项目加 --group TABLE [--id ID] [--fields A,B] 检查改动范围，不代表已操作每个目标。',
    workspace: '仓外保留 --project DIR；无项目参数则检查工作区已接入的项目。使用框架源码，不是锁包或成品验收。',
  };
  if (topic === 'content verify' || topic === 'content snapshot') {
    return { ...envelope, ok: true, data: { usage: `${usage} ${topic}`, direct, guide } };
  }
  const summary = game ? host().dispatch({ command: 'content', game, view: 'summary' }) : undefined;
  if (summary && !summary.ok) return summary;
  const { next: _next, operations: _operations, ...project } = (summary?.data ?? {}) as {
    next?: unknown; operations?: unknown; tables?: Record<string, { key: string; writable: string[] }>;
  };
  const group = Object.keys(project.tables ?? {})[0];
  const table = group && project.tables?.[group];
  return { ...envelope, ok: true, data: { ...info, ...(summary && { project }), direct,
    find: `content find TEXT [--group TABLE] ${scope}`, guide,
    steps: { ...contentSteps(game, group),
      verify: 'apply 加 --verify 可在提交后复验。失败时查 data.applied 并保留回执。' },
    inputs: '任选 --edit（JSON、文件或 -）、--intent（已声明短语）、--program（JSON 或文件，可加 --args）。',
    ...((!summary || (table && table.writable.length)) && { edit: { operation: 'update', target: group ?? 'TABLE',
      where: { [table ? table.key : 'id']: 'ID' }, changes: { [table ? table.writable[0]! : 'FIELD']: 'VALUE' } } }),
    views: { guide: '当前值、权限、约束、引用与编辑模板', summary: '数量与权限', focus: '行、约束与引用', detail: '完整定义（默认）', trace: '详情与耗时' },
  } };
}

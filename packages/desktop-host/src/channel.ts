export interface ResolveChannelOptions {
  /** Compile-time macro value injected by esbuild (`define`). */
  readonly injectedChannel?: string;
  /** Runtime environment variable override (e.g. `process.env.GAME_CHANNEL`). */
  readonly envChannel?: string;
  /** CLI arguments (supports `--channel <name>` and `--standalone`). */
  readonly argv?: readonly string[];
  /** Default channel when nothing else is specified. Default: `'standalone'`. */
  readonly defaultChannel?: string;
}

export function resolveBuildChannel(options: ResolveChannelOptions = {}): string {
  const argv = options.argv ?? [];
  const flagIdx = argv.indexOf('--channel');
  if (flagIdx !== -1 && argv[flagIdx + 1]?.trim()) {
    return argv[flagIdx + 1]!.trim();
  }
  if (argv.includes('--standalone')) return 'standalone';

  const injected = options.injectedChannel?.trim();
  if (injected) return injected;

  const env = options.envChannel?.trim();
  if (env) return env;

  return options.defaultChannel ?? 'standalone';
}

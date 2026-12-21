export interface ScaffoldNewGameOptions {
  readonly repoRoot: string;
  readonly slug: string;
  readonly title?: string;
  readonly appId?: string;
  readonly packageName?: string;
  readonly targetDir?: string;
  readonly devTools?: boolean;
}

export interface ScaffoldNewGameResult {
  readonly slug: string;
  readonly title: string;
  readonly appId: string;
  readonly packageName: string;
  readonly settingsKey: string;
  readonly saveKey: string;
  readonly devPort: number;
  readonly targetDir: string;
}

export function scaffoldNewGame(options: ScaffoldNewGameOptions): ScaffoldNewGameResult;

declare module 'virtual:game-kit-adapters' {
  export const registry: readonly {
    readonly id: string;
    readonly exports: Readonly<Record<string, unknown>>;
  }[];
}

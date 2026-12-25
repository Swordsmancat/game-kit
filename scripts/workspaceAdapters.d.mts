export interface DiscoveredAdapterManifest {
  readonly id: string;
  readonly packageDir: string;
  readonly devAdapterEntry: string;
}

export function discoverWorkspaceAdapterManifests(repoRoot: string): readonly DiscoveredAdapterManifest[];
export function discoverExternalAdapterManifest(projectDir: string, gameKit?: { id?: string; devAdapter?: string }): readonly DiscoveredAdapterManifest[];
export const adapterRegistryId: 'virtual:game-kit-adapters';
export function renderAdapterRegistry(manifests: readonly DiscoveredAdapterManifest[]): string;

/**
 * Pure asset provenance manifest & 2D/3D quality-gate validator (ZERO DOM, ZERO Node I/O).
 * Preserves source, license, rawFile, importParams, and outputPath relationships.
 * Validates:
 * - 2D assets: alphaEdgeClean, normalized anchor [0..1], frame/clip counts
 * - 3D assets: scale range, materials, textures, skeleton, clip names, collider proxy
 * - Build selection: ensures packaged bundle only contains selected assets
 */

export type AssetKind = '2d-sprite' | '3d-model' | 'audio';

export interface Asset2DMetadata {
  readonly alphaEdgeClean: boolean;
  readonly anchor: readonly [number, number];
  readonly frameCount: number;
  readonly clips: readonly string[];
}

export interface Asset3DMetadata {
  readonly scale: number;
  readonly materials: readonly string[];
  readonly textures: readonly string[];
  readonly skeleton: string | null;
  readonly clips: readonly string[];
  readonly colliderProxy: 'box' | 'capsule' | 'sphere' | 'mesh' | null;
}

export interface AssetProvenanceEntry {
  readonly id: string;
  readonly kind: AssetKind;
  readonly source: string;
  readonly license: string;
  readonly rawFile: string;
  readonly importParams: Readonly<Record<string, unknown>>;
  readonly outputPath: string;
  readonly selectedInBuild: boolean;
  readonly meta2d?: Asset2DMetadata;
  readonly meta3d?: Asset3DMetadata;
}

export interface AssetProvenanceManifest {
  readonly formatVersion: number;
  readonly gameName: string;
  readonly assets: readonly AssetProvenanceEntry[];
}

export interface AssetManifestIssue {
  readonly assetId: string;
  readonly field: string;
  readonly message: string;
}

export interface AssetManifestReport {
  readonly ok: boolean;
  readonly totalAssets: number;
  readonly selectedCount: number;
  readonly issues: readonly AssetManifestIssue[];
}

export interface ValidateAssetManifestOptions {
  readonly expectedFormatVersion?: number;
  /** Optional list of actual packaged asset paths to verify build only ships selected assets. */
  readonly packagedPaths?: readonly string[];
}

export function validateAssetManifest(
  manifest: AssetProvenanceManifest,
  options: ValidateAssetManifestOptions = {},
): AssetManifestReport {
  const issues: AssetManifestIssue[] = [];
  const expectedVersion = options.expectedFormatVersion ?? 1;

  if (manifest.formatVersion !== expectedVersion) {
    issues.push({
      assetId: '__manifest__',
      field: 'formatVersion',
      message: `Manifest formatVersion ${manifest.formatVersion} !== expected ${expectedVersion}`,
    });
  }

  const seenIds = new Set<string>();
  const selectedOutputs = new Set<string>();
  const unselectedOutputs = new Set<string>();

  for (const entry of manifest.assets) {
    if (!entry.id || seenIds.has(entry.id)) {
      issues.push({ assetId: entry.id || '?', field: 'id', message: `Missing or duplicate asset id '${entry.id}'` });
    } else {
      seenIds.add(entry.id);
    }

    if (!entry.source.trim()) issues.push({ assetId: entry.id, field: 'source', message: 'Missing asset source' });
    if (!entry.license.trim()) issues.push({ assetId: entry.id, field: 'license', message: 'Missing asset license' });
    if (!entry.rawFile.trim()) issues.push({ assetId: entry.id, field: 'rawFile', message: 'Missing rawFile path' });
    if (!entry.outputPath.trim()) {
      issues.push({ assetId: entry.id, field: 'outputPath', message: 'Missing outputPath' });
    } else if (entry.selectedInBuild) {
      selectedOutputs.add(entry.outputPath);
    } else {
      unselectedOutputs.add(entry.outputPath);
    }

    if (entry.kind === '2d-sprite') {
      const m = entry.meta2d;
      if (!m) {
        issues.push({ assetId: entry.id, field: 'meta2d', message: '2D sprite missing meta2d block' });
      } else {
        if (!m.alphaEdgeClean) {
          issues.push({ assetId: entry.id, field: 'meta2d.alphaEdgeClean', message: '2D sprite failed alpha-edge check' });
        }
        const [ax, ay] = m.anchor;
        if (ax < 0 || ax > 1 || ay < 0 || ay > 1) {
          issues.push({ assetId: entry.id, field: 'meta2d.anchor', message: `Invalid normalized anchor [${ax}, ${ay}]` });
        }
        if (!Number.isInteger(m.frameCount) || m.frameCount < 1) {
          issues.push({ assetId: entry.id, field: 'meta2d.frameCount', message: '2D sprite frameCount must be >= 1' });
        }
        if (m.clips.length === 0) {
          issues.push({ assetId: entry.id, field: 'meta2d.clips', message: '2D sprite must declare at least one clip' });
        }
      }
    }

    if (entry.kind === '3d-model') {
      const m = entry.meta3d;
      if (!m) {
        issues.push({ assetId: entry.id, field: 'meta3d', message: '3D model missing meta3d block' });
      } else {
        if (!(m.scale > 0 && m.scale <= 100)) {
          issues.push({ assetId: entry.id, field: 'meta3d.scale', message: `3D model scale ${m.scale} out of range` });
        }
        if (m.materials.length === 0) {
          issues.push({ assetId: entry.id, field: 'meta3d.materials', message: '3D model missing materials' });
        }
        if (m.textures.length === 0) {
          issues.push({ assetId: entry.id, field: 'meta3d.textures', message: '3D model missing textures' });
        }
        if (m.skeleton !== null && !m.skeleton.trim()) {
          issues.push({ assetId: entry.id, field: 'meta3d.skeleton', message: '3D model skeleton name is blank' });
        }
        if (m.skeleton && m.clips.length === 0) {
          issues.push({ assetId: entry.id, field: 'meta3d.clips', message: 'Skinned 3D model must declare animation clips' });
        }
        if (!m.colliderProxy) {
          issues.push({ assetId: entry.id, field: 'meta3d.colliderProxy', message: '3D model missing colliderProxy' });
        }
      }
    }
  }

  if (options.packagedPaths) {
    const packagedSet = new Set(options.packagedPaths);
    for (const p of options.packagedPaths) {
      if (unselectedOutputs.has(p)) {
        issues.push({
          assetId: '__package__',
          field: 'packagedPaths',
          message: `Unselected asset '${p}' leaked into packaged build`,
        });
      } else if (!selectedOutputs.has(p)) {
        issues.push({
          assetId: '__package__',
          field: 'packagedPaths',
          message: `Undeclared asset '${p}' found in packaged build`,
        });
      }
    }
    for (const selectedPath of selectedOutputs) {
      if (!packagedSet.has(selectedPath)) {
        issues.push({
          assetId: '__package__',
          field: 'packagedPaths',
          message: `Selected asset '${selectedPath}' missing from packaged build`,
        });
      }
    }
  }

  return {
    ok: issues.length === 0,
    totalAssets: manifest.assets.length,
    selectedCount: selectedOutputs.size,
    issues,
  };
}

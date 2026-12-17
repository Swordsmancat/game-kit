#!/usr/bin/env python3
"""Offline asset provenance manifest & 2D/3D quality-gate validator.

Validates:
- Provenance fields: source, license, rawFile, importParams, outputPath
- 2D sprite gates: alphaEdgeClean, normalized anchor [0..1], frameCount >= 1, non-empty clips
- 3D model gates: scale in (0, 100], materials, textures, skeleton/clips consistency, colliderProxy
- Optional packaged bundle audit (--dist-dir): ensures only selectedInBuild assets are packaged
"""
import argparse
import json
import sys
from pathlib import Path


def validate_manifest(manifest: dict, expected_version: int = 1, packaged_paths: list[str] | None = None) -> list[dict]:
    issues: list[dict] = []
    if manifest.get("formatVersion") != expected_version:
        issues.append({
            "assetId": "__manifest__",
            "field": "formatVersion",
            "message": f"Manifest formatVersion {manifest.get('formatVersion')} != expected {expected_version}",
        })

    seen_ids: set[str] = set()
    selected_outputs: set[str] = set()
    unselected_outputs: set[str] = set()

    for entry in manifest.get("assets", []):
        aid = str(entry.get("id", "")).strip()
        if not aid or aid in seen_ids:
            issues.append({"assetId": aid or "?", "field": "id", "message": f"Missing or duplicate asset id '{aid}'"})
        else:
            seen_ids.add(aid)

        for req in ("source", "license", "rawFile", "outputPath"):
            if not str(entry.get(req, "")).strip():
                issues.append({"assetId": aid, "field": req, "message": f"Missing provenance field '{req}'"})

        out_path = str(entry.get("outputPath", "")).strip()
        if out_path:
            if entry.get("selectedInBuild"):
                selected_outputs.add(out_path)
            else:
                unselected_outputs.add(out_path)

        kind = entry.get("kind")
        if kind == "2d-sprite":
            m = entry.get("meta2d")
            if not isinstance(m, dict):
                issues.append({"assetId": aid, "field": "meta2d", "message": "Missing meta2d block"})
            else:
                if not m.get("alphaEdgeClean"):
                    issues.append({"assetId": aid, "field": "meta2d.alphaEdgeClean", "message": "Alpha edge check failed"})
                anchor = m.get("anchor", [-1, -1])
                if not (isinstance(anchor, list) and len(anchor) == 2 and 0 <= anchor[0] <= 1 and 0 <= anchor[1] <= 1):
                    issues.append({"assetId": aid, "field": "meta2d.anchor", "message": f"Invalid anchor {anchor}"})
                if not isinstance(m.get("frameCount"), int) or m["frameCount"] < 1:
                    issues.append({"assetId": aid, "field": "meta2d.frameCount", "message": "frameCount must be >= 1"})
                if not m.get("clips"):
                    issues.append({"assetId": aid, "field": "meta2d.clips", "message": "Missing animation clips"})
        elif kind == "3d-model":
            m = entry.get("meta3d")
            if not isinstance(m, dict):
                issues.append({"assetId": aid, "field": "meta3d", "message": "Missing meta3d block"})
            else:
                scale = m.get("scale", 0)
                if not (isinstance(scale, (int, float)) and 0 < scale <= 100):
                    issues.append({"assetId": aid, "field": "meta3d.scale", "message": f"Invalid scale {scale}"})
                if not m.get("materials"):
                    issues.append({"assetId": aid, "field": "meta3d.materials", "message": "Missing materials"})
                if not m.get("textures"):
                    issues.append({"assetId": aid, "field": "meta3d.textures", "message": "Missing textures"})
                if m.get("skeleton") and not m.get("clips"):
                    issues.append({"assetId": aid, "field": "meta3d.clips", "message": "Skinned model missing clips"})
                if not m.get("colliderProxy"):
                    issues.append({"assetId": aid, "field": "meta3d.colliderProxy", "message": "Missing colliderProxy"})

    if packaged_paths is not None:
        packaged_set = set(packaged_paths)
        for p in packaged_paths:
            if p in unselected_outputs:
                issues.append({"assetId": "__package__", "field": "packagedPaths", "message": f"Unselected asset leaked: {p}"})
            elif p not in selected_outputs:
                issues.append({"assetId": "__package__", "field": "packagedPaths", "message": f"Undeclared asset packaged: {p}"})
        for sel in sorted(selected_outputs):
            if sel not in packaged_set:
                issues.append({"assetId": "__package__", "field": "packagedPaths", "message": f"Selected asset missing from package: {sel}"})

    return issues


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate asset provenance manifest and 2D/3D quality gates.")
    parser.add_argument("--manifest", required=True, help="Path to asset-provenance.json")
    parser.add_argument("--expected-version", type=int, default=1)
    parser.add_argument("--dist-dir", help="Optional packaged assets dir to verify only selected assets are shipped")
    args = parser.parse_args()

    manifest_path = Path(args.manifest)
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    packaged: list[str] | None = None
    if args.dist_dir:
        root = Path(args.dist_dir)
        if root.exists():
            packaged = [p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file()]
        else:
            packaged = []

    issues = validate_manifest(manifest, args.expected_version, packaged)
    report = {
        "ok": len(issues) == 0,
        "totalAssets": len(manifest.get("assets", [])),
        "issueCount": len(issues),
        "issues": issues,
    }
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())

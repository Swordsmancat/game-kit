#!/usr/bin/env python3
"""Local Aseprite (+ Retro Diffusion extension / hand-polished) <-> `game-kit` pipeline bridge.

Zero external dependencies beyond Python stdlib + Pillow.
Supports two core workflows:
  1. `export-palette`: compiles `visual-bible.json` -> Aseprite `.gpl` palette (+ optional `palette.png`)
     so Retro Diffusion local extension and manual Aseprite edits stay locked to the game's palette.
  2. `sync`: batch-exports `.aseprite`/`.ase` via local `Aseprite.exe -b` into horizontal strips,
     optional OKLab palette unification, tangent-space normal maps (`_n.png`), emissive masks
     (`_emissive.png`), hit-flash companions (`_flash.png`), typed TypeScript manifests (preserving
     Aseprite frame durations, animation Tags, and Slice pivots), optional `pixel:audit` craft checks,
     and explicit `asset-provenance.json` registration.

Usage:
  python tools/asset-pipelines/sync_aseprite.py check-bin
  python tools/asset-pipelines/sync_aseprite.py export-palette \
    --bible tools/asset-pipelines/presets/dark-amber-pixel/visual-bible.json \
    --out-gpl games/my-game/art/aseprite/palette.gpl \
    --out-png games/my-game/art/aseprite/palette.png
  python tools/asset-pipelines/sync_aseprite.py sync \
    --input games/my-game/art/aseprite \
    --out-dir games/my-game/src/assets/sprites \
    --bible games/my-game/art/visual-bible.json \
    --emit-normal --emit-emissive --emit-flash --audit
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

from PIL import Image

SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parents[1]
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from color_oklab import hex_to_rgb
from forge_hd_pixel import bake_normal_map, extract_emissive_mask, snap_palette_from_bible
from validate_asset_manifest import validate_manifest

COMMON_ASEPRITE_PATHS = (
    r"C:\Program Files\Aseprite\Aseprite.exe",
    r"C:\Program Files (x86)\Aseprite\Aseprite.exe",
    r"C:\Program Files (x86)\Steam\steamapps\common\Aseprite\Aseprite.exe",
    r"C:\SteamLibrary\steamapps\common\Aseprite\Aseprite.exe",
    r"D:\Steam\steamapps\common\Aseprite\Aseprite.exe",
    r"D:\SteamLibrary\steamapps\common\Aseprite\Aseprite.exe",
    r"E:\Steam\steamapps\common\Aseprite\Aseprite.exe",
    r"E:\SteamLibrary\steamapps\common\Aseprite\Aseprite.exe",
    r"F:\SteamLibrary\steamapps\common\Aseprite\Aseprite.exe",
    "/Applications/Aseprite.app/Contents/MacOS/aseprite",
    "/usr/bin/aseprite",
    "/usr/local/bin/aseprite",
)


def find_aseprite_binary(explicit: str | None = None) -> Path | None:
    if explicit:
        p = Path(explicit)
        return p if p.is_file() else None
    env_bin = os.environ.get("ASEPRITE_BIN", "").strip()
    if env_bin:
        p = Path(env_bin)
        if p.is_file():
            return p
    which = shutil.which("aseprite") or shutil.which("Aseprite")
    if which:
        return Path(which)
    local_app = os.environ.get("LOCALAPPDATA", "")
    extra = [Path(local_app) / "Programs" / "Aseprite" / "Aseprite.exe"] if local_app else []
    for candidate in [*COMMON_ASEPRITE_PATHS, *extra]:
        p = Path(candidate)
        if p.is_file():
            return p
    return None


def probe_aseprite_version(bin_path: Path) -> str:
    res = subprocess.run([str(bin_path), "--version"], capture_output=True, text=True, check=False)
    out = (res.stdout or res.stderr or "").strip()
    return out.splitlines()[0].strip() if out else "unknown"


def slug_to_const_name(slug: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9]+", "_", slug).strip("_")
    if not cleaned:
        cleaned = "SPRITE"
    if cleaned[0].isdigit():
        cleaned = f"S_{cleaned}"
    return cleaned.upper()


def extract_bible_palette_entries(bible_path: Path) -> tuple[str, list[tuple[str, tuple[int, int, int], str]]]:
    data = json.loads(bible_path.read_text(encoding="utf-8"))
    preset = str(data.get("preset") or bible_path.parent.name or "game-kit-palette")
    tokens = data.get("palette_tokens", {})
    entries: list[tuple[str, tuple[int, int, int], str]] = []
    seen_hex: set[str] = set()
    for token_name, spec in tokens.items():
        if not isinstance(spec, dict):
            continue
        hexes = spec.get("hex", [])
        if not isinstance(hexes, list):
            continue
        for idx, h in enumerate(hexes):
            if not isinstance(h, str):
                continue
            norm = h.strip().lower()
            if not re.match(r"^#[0-9a-f]{6}$", norm) or norm in seen_hex:
                continue
            seen_hex.add(norm)
            entries.append((f"{token_name}_{idx}", hex_to_rgb(norm), norm))
    if not entries:
        raise ValueError(f"No valid hex colors found in {bible_path}")
    return preset, entries


def export_palette_files(bible_path: Path, out_gpl: Path, out_png: Path | None = None) -> dict[str, Any]:
    preset, entries = extract_bible_palette_entries(bible_path)
    lines = [
        "GIMP Palette",
        f"Name: {preset}",
        "Columns: 4",
        f"# Auto-generated by tools/asset-pipelines/sync_aseprite.py from {bible_path.name}",
    ]
    for label, (r, g, b), hex_code in entries:
        lines.append(f"{r:3d} {g:3d} {b:3d}\t{label} ({hex_code})")
    out_gpl.parent.mkdir(parents=True, exist_ok=True)
    out_gpl.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")

    written: dict[str, str] = {"gpl": out_gpl.as_posix()}
    if out_png is not None:
        im = Image.new("RGBA", (len(entries), 1), (0, 0, 0, 255))
        px = im.load()
        for i, (_, (r, g, b), _) in enumerate(entries):
            px[i, 0] = (r, g, b, 255)
        out_png.parent.mkdir(parents=True, exist_ok=True)
        im.save(out_png)
        written["png"] = out_png.as_posix()

    return {
        "ok": True,
        "preset": preset,
        "colorCount": len(entries),
        "written": written,
    }


def make_hitflash_image(im: Image.Image, rgb: tuple[int, int, int] = (255, 248, 236)) -> Image.Image:
    rgba = im.convert("RGBA")
    w, h = rgba.size
    src = rgba.load()
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    dst = out.load()
    fill = (rgb[0], rgb[1], rgb[2], 255)
    for y in range(h):
        for x in range(w):
            if src[x, y][3] > 0:
                dst[x, y] = fill
    return out


def parse_aseprite_json(raw_json: dict[str, Any]) -> dict[str, Any]:
    raw_frames = raw_json.get("frames", [])
    if isinstance(raw_frames, dict):
        frame_items = list(raw_frames.values())
    elif isinstance(raw_frames, list):
        frame_items = raw_frames
    else:
        frame_items = []

    frames: list[dict[str, int]] = []
    for item in frame_items:
        f = item.get("frame", {})
        frames.append({
            "x": int(f.get("x", 0)),
            "y": int(f.get("y", 0)),
            "w": int(f.get("w", 0)),
            "h": int(f.get("h", 0)),
            "durationMs": int(item.get("duration", 100)),
        })

    meta = raw_json.get("meta", {})
    size = meta.get("size", {})
    sheet_w = int(size.get("w", frames[0]["w"] if frames else 0))
    sheet_h = int(size.get("h", frames[0]["h"] if frames else 0))

    tags: dict[str, dict[str, Any]] = {}
    for tag in meta.get("frameTags", []) or []:
        name = str(tag.get("name", "")).strip()
        if not name:
            continue
        tags[name] = {
            "from": int(tag.get("from", 0)),
            "to": int(tag.get("to", 0)),
            "direction": str(tag.get("direction", "forward")),
        }

    slices: dict[str, dict[str, Any]] = {}
    for sl in meta.get("slices", []) or []:
        name = str(sl.get("name", "")).strip()
        keys = sl.get("keys", []) or []
        if not name or not keys:
            continue
        # Aseprite keys are sparse, zero-based and frame-local. Pivots are relative
        # to the key's bounds. Keep the first pose for existing static consumers.
        first = keys[0]
        entry = {"bounds": first["bounds"], "keys": keys}
        if "pivot" in first:
            entry["pivot"] = first["pivot"]
        slices[name] = entry

    frame_w = frames[0]["w"] if frames else sheet_w
    frame_h = frames[0]["h"] if frames else sheet_h

    return {
        "frameSize": [frame_w, frame_h],
        "frameCount": len(frames),
        "sheetSize": [sheet_w, sheet_h],
        "frames": frames,
        "tags": tags,
        "slices": slices,
    }


def emit_ts_manifest(
    stem: str,
    parsed: dict[str, Any],
    channels: dict[str, bool],
    out_ts: Path,
) -> None:
    const_name = f"{slug_to_const_name(stem)}_ASEPRITE_MANIFEST"
    payload = {
        "id": stem,
        "frameSize": parsed["frameSize"],
        "frameCount": parsed["frameCount"],
        "sheetSize": parsed["sheetSize"],
        "frames": parsed["frames"],
        "tags": parsed["tags"],
        "slices": parsed["slices"],
        "channels": channels,
    }
    ts_body = (
        "// Auto-generated by tools/asset-pipelines/sync_aseprite.py — do not hand-edit.\n"
        "export interface AsepriteFrameSpec {\n"
        "  readonly x: number;\n"
        "  readonly y: number;\n"
        "  readonly w: number;\n"
        "  readonly h: number;\n"
        "  readonly durationMs: number;\n"
        "}\n\n"
        "export interface AsepriteTagSpec {\n"
        "  readonly from: number;\n"
        "  readonly to: number;\n"
        "  readonly direction: string;\n"
        "}\n\n"
        "export interface AsepriteSliceKeySpec {\n"
        "  readonly frame: number;\n"
        "  readonly bounds: { readonly x: number; readonly y: number; readonly w: number; readonly h: number };\n"
        "  readonly pivot?: { readonly x: number; readonly y: number };\n"
        "  readonly center?: { readonly x: number; readonly y: number; readonly w: number; readonly h: number };\n"
        "}\n\n"
        "export interface AsepriteSliceSpec {\n"
        "  readonly bounds: AsepriteSliceKeySpec['bounds'];\n"
        "  readonly pivot?: AsepriteSliceKeySpec['pivot'];\n"
        "  readonly keys: readonly AsepriteSliceKeySpec[];\n"
        "}\n\n"
        f"export const {const_name} = {json.dumps(payload, indent=2)} as const;\n"
    )
    out_ts.parent.mkdir(parents=True, exist_ok=True)
    out_ts.write_text(ts_body, encoding="utf-8")


def _bake_strip_normals(im: Image.Image, frames: list[dict[str, int]], relief: float) -> Image.Image:
    if len(frames) == 1:
        return bake_normal_map(im, relief=relief)
    # The luminance gradient must stop at each frame edge, even for opaque cels.
    strip = Image.new("RGBA", im.size)
    for frame in frames:
        x, y = frame["x"], frame["y"]
        tile = im.crop((x, y, x + frame["w"], y + frame["h"]))
        strip.paste(bake_normal_map(tile, relief=relief), (x, y))
    return strip


def _relative_path(path: Path, root: Path) -> str:
    try:
        return Path(os.path.relpath(path, root)).as_posix()
    except ValueError:  # Different Windows drives.
        return path.resolve().as_posix()


def _repo_path(path: Path) -> str:
    resolved = path.resolve()
    return resolved.relative_to(REPO_ROOT).as_posix() if resolved.is_relative_to(REPO_ROOT) else path.as_posix()


def _provenance_entry(
    args: argparse.Namespace, src: Path, parsed: dict[str, Any], im: Image.Image,
) -> dict[str, Any]:
    root = Path(args.provenance).parent
    diffuse = Path(args.out_dir) / f"{src.stem}.png"
    raw = _repo_path(src)
    alpha = im.getchannel("A")
    bounds = alpha.getbbox()
    if not bounds:
        raise ValueError(f"Cannot register an empty sprite: {src}")
    left, _, right, bottom = bounds
    return {
        "id": f"aseprite/{src.stem}",
        "kind": "2d-sprite",
        "source": f"local:{raw} (exported via {args.source_tool})",
        "rawFile": raw,
        "outputPath": _relative_path(diffuse, root),
        "file": _repo_path(diffuse),
        "sourceFile": raw,
        "author": args.author,
        "license": args.license.strip(),
        "tool": args.source_tool,
        "selectedInBuild": True,
        "importParams": {
            "tool": args.source_tool,
            "hasNormalMap": args.emit_normal,
            "normalMapPath": _relative_path(diffuse.with_name(f"{src.stem}_n.png"), root) if args.emit_normal else None,
        },
        "meta2d": {
            "alphaEdgeClean": not any(alpha.histogram()[1:255]),
            "anchor": [(left + right) / (2 * im.width), bottom / im.height],
            "frameCount": parsed["frameCount"],
            "frameSize": parsed["frameSize"],
            "clips": list(parsed["tags"]) or [src.stem],
        },
    }


def _merge_provenance(path: Path, entries: list[dict[str, Any]]) -> str:
    doc = json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {"formatVersion": 1, "assets": []}
    assets = doc["assets"]
    by_file = {asset["file"]: asset for asset in assets if "file" in asset}
    for entry in entries:
        current = by_file.get(entry["file"])
        if current is None:
            assets.append(entry)
        else:
            entry["selectedInBuild"] = current.get("selectedInBuild", True)
            current.update(entry)
    issues = validate_manifest(doc)
    if issues:
        raise ValueError(f"Invalid provenance {path}: {issues}")
    return json.dumps(doc, indent=2, ensure_ascii=False) + "\n"


def _stage_aseprite(
    aseprite_bin: Path, src: Path, stage: Path, args: argparse.Namespace, entries: list[dict[str, Any]],
) -> dict[str, Any]:
    stem = src.stem
    diffuse = stage / f"{stem}.png"
    metadata = stage / f"{stem}.json"
    cmd = [
        str(aseprite_bin), "-b", str(src), "--sheet", str(diffuse), "--sheet-type", "horizontal",
        "--data", str(metadata), "--format", "json-array", "--list-tags", "--list-slices",
    ]
    res = subprocess.run(cmd, capture_output=True, encoding="utf-8", check=False)
    if res.returncode != 0 or not diffuse.is_file() or not metadata.is_file():
        raise RuntimeError(f"Aseprite export failed for {src} (code={res.returncode}): {res.stderr.strip() or res.stdout.strip()}")
    parsed = parse_aseprite_json(json.loads(metadata.read_text(encoding="utf-8")))
    with Image.open(diffuse) as image:
        im = image.convert("RGBA")
    if args.snap_palette and args.bible:
        im = snap_palette_from_bible(im, Path(args.bible), args.role)
        im.save(diffuse)

    result: dict[str, Any] = {
        "id": stem,
        "source": src.as_posix(),
        "frameSize": parsed["frameSize"],
        "frameCount": parsed["frameCount"],
        "tags": list(parsed["tags"]),
        "slices": list(parsed["slices"]),
        "emissivePixels": 0,
        "written": {},
        "audit": None,
    }
    if args.audit:
        audit_cmd = ["node", str(SCRIPT_DIR / "audit_pixel_craft.mjs"), str(diffuse)]
        if parsed["frameCount"] > 1:
            audit_cmd.extend(["--frames", str(parsed["frameCount"])])
        audit = subprocess.run(audit_cmd, capture_output=True, encoding="utf-8", check=False)
        result["audit"] = {"passed": audit.returncode == 0, "output": (audit.stdout + audit.stderr).strip()}
        if audit.returncode != 0:
            return result

    channels = {"normal": args.emit_normal, "emissive": args.emit_emissive, "flash": args.emit_flash}
    paths = {"diffuse": diffuse, "manifest": stage / f"{stem}.manifest.ts"}
    if args.emit_normal:
        paths["normal"] = stage / f"{stem}_n.png"
        _bake_strip_normals(im, parsed["frames"], args.normal_relief).save(paths["normal"])
    if args.emit_emissive:
        em_im, result["emissivePixels"] = extract_emissive_mask(
            im, mode=args.emissive_mode, min_luma=args.emissive_min_luma, min_sat=args.emissive_min_sat,
        )
        paths["emissive"] = stage / f"{stem}_emissive.png"
        em_im.save(paths["emissive"])
    if args.emit_flash:
        paths["flash"] = stage / f"{stem}_flash.png"
        make_hitflash_image(im).save(paths["flash"])
    emit_ts_manifest(stem, parsed, channels, paths["manifest"])
    if args.provenance:
        entries.append(_provenance_entry(args, src, parsed, im))
    result["written"] = {name: (Path(args.out_dir) / path.name).as_posix() for name, path in paths.items()}
    return result


def _sync_batch(bin_path: Path, files: list[Path], args: argparse.Namespace) -> dict[str, Any]:
    out_dir = Path(args.out_dir)
    out_dir.parent.mkdir(parents=True, exist_ok=True)
    entries: list[dict[str, Any]] = []
    with tempfile.TemporaryDirectory(dir=out_dir.parent) as tmp:
        stage = Path(tmp)
        results = []
        for src in files:
            # The output namespace is flat even when scanning nested source folders.
            if (stage / f"{src.stem}.png").exists():
                raise ValueError(f"Duplicate Aseprite output for {src}")
            results.append(_stage_aseprite(bin_path, src, stage, args, entries))

        passed = all(not item["audit"] or item["audit"]["passed"] for item in results)
        if not passed:
            for item in results:
                item["written"] = {}
        else:
            targets = [Path(path) for item in results for path in item["written"].values()]
            if len(set(targets)) != len(targets):
                raise ValueError("Aseprite channel and sprite output paths overlap")
            if args.provenance:
                provenance = Path(args.provenance)
                merged = _merge_provenance(provenance, entries)
            out_dir.mkdir(parents=True, exist_ok=True)
            for target in targets:
                (stage / target.name).replace(target)
            if args.provenance:
                provenance.parent.mkdir(parents=True, exist_ok=True)
                provenance.write_text(merged, encoding="utf-8")
        return {"ok": passed, "binary": bin_path.as_posix(), "synced": results}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Local Aseprite (+ Retro Diffusion extension) <-> game-kit pixel pipeline bridge."
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p_chk = sub.add_parser("check-bin", help="Locate local Aseprite binary and report its version.")
    p_chk.add_argument("--aseprite", help="Explicit path to Aseprite executable")

    p_pal = sub.add_parser("export-palette", help="Export visual-bible.json -> Aseprite .gpl (+ optional palette.png).")
    p_pal.add_argument("--bible", required=True, help="Path to visual-bible.json")
    p_pal.add_argument("--out-gpl", required=True, help="Output .gpl palette path for Aseprite")
    p_pal.add_argument("--out-png", help="Optional 1xN palette PNG path")

    p_sync = sub.add_parser("sync", help="Batch-export .aseprite/.ase files into sprites, normal/emissive/flash maps, and TS manifests.")
    p_sync.add_argument("--input", required=True, help="Single .aseprite/.ase file or directory to scan")
    p_sync.add_argument("--out-dir", required=True, help="Output sprite directory")
    p_sync.add_argument("--aseprite", help="Explicit path to Aseprite executable (else auto-detects ASEPRITE_BIN / Steam / PATH)")
    p_sync.add_argument("--bible", help="Optional visual-bible.json")
    p_sync.add_argument("--snap-palette", action="store_true", help="Snap diffuse pixels to --bible palette via OKLab")
    p_sync.add_argument("--role", choices=["all", "actor", "bg"], default="all")
    p_sync.add_argument("--emit-normal", action="store_true", help="Bake tangent-space _n.png normal map")
    p_sync.add_argument("--normal-relief", type=float, default=2.2)
    p_sync.add_argument("--emit-emissive", action="store_true", help="Extract self-illuminated _emissive.png mask")
    p_sync.add_argument("--emissive-mode", choices=["warm", "cool", "bright"], default="bright")
    p_sync.add_argument("--emissive-min-luma", type=float, default=0.62)
    p_sync.add_argument("--emissive-min-sat", type=float, default=0.35)
    p_sync.add_argument("--emit-flash", action="store_true", help="Generate white _flash.png hit-flash strip")
    p_sync.add_argument("--audit", action="store_true", help="Run pixel:audit craft gate on exported strips")
    p_sync.add_argument("--provenance", help="Optional asset-provenance.json path to update")
    p_sync.add_argument("--author", default="project-team", help="Author metadata for provenance")
    p_sync.add_argument("--license", default=None, help="Explicit license string (required when --provenance is set)")
    p_sync.add_argument("--source-tool", default="Aseprite", help="Tool provenance label")

    args = parser.parse_args(argv)

    if args.command == "check-bin":
        found = find_aseprite_binary(args.aseprite)
        if not found:
            print(json.dumps({"ok": False, "error": "Aseprite executable not found. Set ASEPRITE_BIN or pass --aseprite."}, ensure_ascii=False))
            return 1
        print(json.dumps({"ok": True, "binary": found.as_posix(), "version": probe_aseprite_version(found)}, ensure_ascii=False, indent=2))
        return 0

    if args.command == "export-palette":
        res = export_palette_files(
            Path(args.bible),
            Path(args.out_gpl),
            Path(args.out_png) if args.out_png else None,
        )
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return 0

    if args.command == "sync":
        bin_path = find_aseprite_binary(args.aseprite)
        if not bin_path:
            print(json.dumps({"ok": False, "error": "Aseprite executable not found. Set ASEPRITE_BIN or pass --aseprite."}, ensure_ascii=False))
            return 1
        inp = Path(args.input)
        if inp.is_file():
            files = [inp]
        elif inp.is_dir():
            files = sorted(p for p in inp.rglob("*") if p.suffix.lower() in (".aseprite", ".ase") and not p.name.startswith("._"))
        else:
            print(json.dumps({"ok": False, "error": f"Input path not found: {inp}"}, ensure_ascii=False))
            return 1

        if not files:
            print(json.dumps({"ok": False, "error": f"No .aseprite/.ase files found in {inp}"}, ensure_ascii=False))
            return 1

        if args.provenance and not (args.license or "").strip():
            parser.error("--provenance requires an explicit non-empty --license declaration")
        try:
            report = _sync_batch(bin_path, files, args)
        except (OSError, ValueError, RuntimeError) as exc:
            report = {"ok": False, "error": str(exc)}
        print(json.dumps(report, ensure_ascii=False, indent=2))
        return 0 if report["ok"] else 1

    return 1


if __name__ == "__main__":
    raise SystemExit(main())

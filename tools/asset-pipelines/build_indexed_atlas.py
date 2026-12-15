"""Generic indexed-palette pixel sprite atlas builder for @game-kit/plugin-pixel-stage.

Snaps raw RGBA animation frames to semantic palette indices, optionally stabilizes horizontal
center-of-mass drift on walk cycles, crops to each entity's tight shared bounding box, packs
an indexed PNG sprite sheet, and writes a TypeScript manifest ready for `loadIndexedSpriteAtlas`.

Usage:
    python tools/asset-pipelines/build_indexed_atlas.py \
        --spec sprites/atlas.spec.json \
        --raw-dir art/raw \
        --out-png src/sprites/units-px.png \
        --out-manifest src/sprites/unitsPxManifest.ts

Requires: Pillow (`pip install pillow`).
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path


def hex_to_rgb(hex_str: str) -> tuple[int, int, int]:
    h = hex_str.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def to_indices(im, snap_rgb: list[tuple[int, int, int]], alpha_threshold: int = 128) -> list[list[int]]:
    rgba = im.convert("RGBA")
    px = rgba.load()
    rows: list[list[int]] = []
    for y in range(rgba.height):
        row: list[int] = []
        for x in range(rgba.width):
            r, g, b, a = px[x, y]
            if a < alpha_threshold:
                row.append(-1)
            else:
                nearest = min(
                    range(len(snap_rgb)),
                    key=lambda i: (snap_rgb[i][0] - r) ** 2 + (snap_rgb[i][1] - g) ** 2 + (snap_rgb[i][2] - b) ** 2,
                )
                row.append(nearest)
        rows.append(row)
    return rows


def stabilize_horizontal(frames: list[list[list[int]]]) -> list[list[list[int]]]:
    """Shifts each frame horizontally so its opaque mass aligns with frame 0."""
    def center_x(rows: list[list[int]]) -> float:
        xs = [x for row in rows for x, c in enumerate(row) if c >= 0]
        return (sum(xs) / len(xs)) if xs else 0.0

    target = center_x(frames[0])
    out: list[list[list[int]]] = []
    for rows in frames:
        shift = round(target - center_x(rows))
        w = len(rows[0])
        out.append([[row[x - shift] if 0 <= x - shift < w else -1 for x in range(w)] for row in rows])
    return out


def main(argv: list[str] | None = None) -> int:
    from PIL import Image

    parser = argparse.ArgumentParser(description="Build a palette-snapped pixel sprite atlas and TS manifest.")
    parser.add_argument("--spec", required=True, help="Path to JSON atlas spec")
    parser.add_argument("--raw-dir", required=True, help="Directory holding <entityDir>/<anim>/fN.png")
    parser.add_argument("--out-png", required=True, help="Output PNG atlas path")
    parser.add_argument("--out-manifest", required=True, help="Output TypeScript manifest path")
    parser.add_argument("--export-name", default="ATLAS_MANIFEST", help="Exported const name in TS manifest")
    args = parser.parse_args(argv)

    spec = json.loads(Path(args.spec).read_text(encoding="utf8"))
    raw_dir = Path(args.raw_dir)
    snap_palettes = {k: [hex_to_rgb(c) for c in v] for k, v in spec["snapPalettes"].items()}
    out_palettes = {k: [hex_to_rgb(c) for c in v] for k, v in spec["outputPalettes"].items()}

    strips = []
    manifest_entries = []
    atlas_w = 0
    atlas_h = 0

    for entity in spec["entities"]:
        pal_name = entity["palette"]
        snap_rgb = snap_palettes[pal_name]
        out_rgb = out_palettes[pal_name]
        steady_anims = set(entity.get("steadyAnims", []))
        anims_spec: dict[str, dict] = entity["anims"]

        all_frames: list[list[list[int]]] = []
        anim_slices: dict[str, tuple[int, int, int]] = {}
        for anim_name, anim_cfg in anims_spec.items():
            count = int(anim_cfg["frames"])
            fps = int(anim_cfg.get("fps", 8))
            loaded = [
                to_indices(Image.open(raw_dir / entity["dir"] / anim_name / f"f{i}.png"), snap_rgb)
                for i in range(count)
            ]
            if anim_name in steady_anims and len(loaded) > 1:
                loaded = stabilize_horizontal(loaded)
            start_col = len(all_frames)
            all_frames.extend(loaded)
            anim_slices[anim_name] = (start_col, count, fps)

        h, w = len(all_frames[0]), len(all_frames[0][0])
        xs = [x for f in all_frames for y in range(h) for x in range(w) if f[y][x] >= 0]
        ys = [y for f in all_frames for y in range(h) for x in range(w) if f[y][x] >= 0]
        x0, x1 = (min(xs), max(xs) + 1) if xs else (0, w)
        y0, y1 = (min(ys), max(ys) + 1) if ys else (0, h)
        cw, ch = x1 - x0, y1 - y0

        strip = Image.new("RGBA", (cw * len(all_frames), ch), (0, 0, 0, 0))
        sp = strip.load()
        for col, frame in enumerate(all_frames):
            ox = col * cw
            for y in range(ch):
                src_row = frame[y0 + y]
                for x in range(cw):
                    idx = src_row[x0 + x]
                    if idx >= 0:
                        r, g, b = out_rgb[idx]
                        sp[ox + x, y] = (r, g, b, 255)

        idle_xs = [x - x0 for y in range(y0, y1) for x in range(x0, x1) if all_frames[0][y][x] >= 0]
        foot_x = round(sum(idle_xs) / len(idle_xs)) if idle_xs else cw // 2
        clips = {
            name: {"cols": list(range(start, start + count)), "fps": fps}
            for name, (start, count, fps) in anim_slices.items()
        }
        manifest_entries.append({
            "id": entity["id"],
            "palette": pal_name,
            "y": atlas_h,
            "cellW": cw,
            "cellH": ch,
            "footX": foot_x,
            "bodyH": ch,
            "sourcePalette": spec["outputPalettes"][pal_name],
            "anims": clips,
        })
        strips.append((atlas_h, strip))
        atlas_w = max(atlas_w, strip.width)
        atlas_h += ch

    atlas = Image.new("RGBA", (max(1, atlas_w), max(1, atlas_h)), (0, 0, 0, 0))
    for y_off, strip in strips:
        atlas.paste(strip, (0, y_off))

    out_png = Path(args.out_png)
    out_png.parent.mkdir(parents=True, exist_ok=True)
    atlas.save(out_png)

    out_manifest = Path(args.out_manifest)
    out_manifest.parent.mkdir(parents=True, exist_ok=True)
    payload = {"palettes": spec["outputPalettes"], "entries": manifest_entries}
    out_manifest.write_text(
        f"// Auto-generated by build_indexed_atlas.py — do not edit by hand.\n"
        f"export const {args.export_name} = {json.dumps(payload, indent=2)} as const;\n",
        encoding="utf8",
    )
    print(f"Wrote atlas {out_png} ({atlas.width}x{atlas.height}) and {out_manifest}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

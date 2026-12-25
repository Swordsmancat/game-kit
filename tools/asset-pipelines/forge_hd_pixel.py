#!/usr/bin/env python3
"""AI Mother Plate / High-Res Reference -> HD-Pixel Multi-Channel Asset Forger (Pillow only).

Bridges high-craft hand-painted or AI-generated mother plates (Eastward / Dave the Diver /
HD-2D parallax layers, trees, lanterns, characters) cleanly into `game-kit` pixel stages:
  1. Warm-safe chroma extraction (`#FF00FF` magenta or `#00FF00` green) with halo despill
  2. Aspect-true LANCZOS (or NEAREST) downsampling to target logical pixel grid + crisp binary alpha
  3. Optional edge feathering for seamless multi-layer transparent skies / cloud seams
  4. Optional Visual Bible OKLab palette snapping (`color_oklab.py`)
  5. Automatic tangent-space normal map baking (`_n.png`, flat `#8080FF`, green UP)
  6. Automatic warm/cool/bright emissive glow mask extraction (`_emissive.png`)

Usage:
  python tools/asset-pipelines/forge_hd_pixel.py \
    --input raw/peach_tree_magenta.jpg \
    --out public/sprites/landmark_fruit_tree.png \
    --chroma-key magenta \
    --target-height 72 \
    --emit-normal public/sprites/landmark_fruit_tree_n.png \
    --emit-emissive public/sprites/landmark_fruit_tree_emissive.png \
    --preview-out .local/previews/landmark_fruit_tree_3x.png --preview-scale 3
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path
from typing import Any

from PIL import Image

from color_oklab import PaletteMatcher, Rgb, hex_to_rgb


def iter_pixels(im: Image.Image):
    if hasattr(im, "get_flattened_data"):
        return im.get_flattened_data()
    return im.getdata()


def chroma_extract(im: Image.Image, mode: str, strict_halo: bool = True) -> Image.Image:
    """Remove solid chroma backdrop while preserving warm lantern/gold/coral tones."""
    rgba = im.convert("RGBA")
    if mode == "none":
        return rgba

    w, h = rgba.size
    data = list(iter_pixels(rgba))
    out: list[tuple[int, int, int, int]] = []

    if mode == "magenta":
        for r, g, b, a in data:
            if a == 0:
                out.append((0, 0, 0, 0))
                continue
            is_mag = r > 150 and b > 140 and g < 120 and (r - g) > 55 and (b - g) > 48
            if strict_halo and not is_mag:
                is_mag = r > 205 and b > 168 and (b - g) > 32 and (r - g) > 45
            if is_mag:
                out.append((0, 0, 0, 0))
            else:
                if (r - g) > 14 and (b - g) > 20:
                    r = max(0, min(255, int(r - (r - g) * 0.42)))
                    b = max(0, min(255, int(b - (b - g) * 0.68)))
                out.append((r, g, b, 255))
    elif mode == "green":
        for r, g, b, a in data:
            if a == 0:
                out.append((0, 0, 0, 0))
                continue
            is_grn = g > 145 and (g - r) > 52 and (g - b) > 52
            if strict_halo and not is_grn:
                is_grn = g > 190 and (g - r) > 34 and (g - b) > 34
            if is_grn:
                out.append((0, 0, 0, 0))
            else:
                if (g - r) > 18 and (g - b) > 18:
                    g = max(0, min(255, int(g - (g - max(r, b)) * 0.55)))
                out.append((r, g, b, 255))
    else:
        raise ValueError(f"Unsupported chroma-key mode: {mode!r}")

    res = Image.new("RGBA", (w, h))
    res.putdata(out)
    return res


def trim_transparent(im: Image.Image) -> Image.Image:
    bbox = im.getbbox()
    return im.crop(bbox) if bbox else im


def resize_pixel_crisp(
    im: Image.Image,
    target_w: int | None,
    target_h: int | None,
    resample: str,
    alpha_threshold: int,
    chroma_mode: str,
    pad_align: str,
) -> Image.Image:
    w, h = im.size
    if target_w and target_h:
        if pad_align != "none":
            scale = min(target_w / max(1, w), target_h / max(1, h))
            nw = max(1, int(round(w * scale)))
            nh = max(1, int(round(h * scale)))
        else:
            nw, nh = target_w, target_h
    elif target_w:
        nw = target_w
        nh = max(1, int(round(h * (target_w / max(1, w)))))
    elif target_h:
        nh = target_h
        nw = max(1, int(round(w * (target_h / max(1, h)))))
    else:
        nw, nh = w, h

    filter_kind = Image.Resampling.NEAREST if resample == "nearest" else Image.Resampling.LANCZOS
    small = im.resize((nw, nh), filter_kind)

    cleaned: list[tuple[int, int, int, int]] = []
    for r, g, b, a in iter_pixels(small):
        if a < alpha_threshold:
            cleaned.append((0, 0, 0, 0))
            continue
        if chroma_mode == "magenta" and r > 165 and b > 145 and (b - g) > 28:
            cleaned.append((0, 0, 0, 0))
            continue
        if chroma_mode == "green" and g > 165 and (g - r) > 40 and (g - b) > 40:
            cleaned.append((0, 0, 0, 0))
            continue
        cleaned.append((r, g, b, 255))

    crisp = Image.new("RGBA", (nw, nh))
    crisp.putdata(cleaned)

    if target_w and target_h and pad_align != "none" and (nw != target_w or nh != target_h):
        canvas = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
        ox = (target_w - nw) // 2
        oy = target_h - nh if pad_align == "bottom-center" else (target_h - nh) // 2
        canvas.paste(crisp, (ox, oy))
        return canvas
    return crisp


def feather_edges(im: Image.Image, left: int, right: int, top: int) -> Image.Image:
    if left <= 0 and right <= 0 and top <= 0:
        return im
    w, h = im.size
    out = im.copy()
    px = out.load()
    for y in range(h):
        top_k = (y / float(top)) if top > 0 and y < top else 1.0
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            k = top_k
            if left > 0 and x < left:
                k *= x / float(left)
            if right > 0 and x >= w - right:
                k *= (w - 1 - x) / float(right)
            if k < 1.0:
                px[x, y] = (r, g, b, max(0, min(255, int(round(a * k)))))
    return out


def snap_palette_from_bible(im: Image.Image, bible_path: Path, role: str) -> Image.Image:
    bible = json.loads(bible_path.read_text(encoding="utf-8"))
    tokens: dict[str, Any] = bible.get("palette_tokens", {})
    layers: dict[str, Any] = bible.get("layers_60_30_10", {})
    bg_names = set(layers.get("background_60", []))
    fg_names = set(layers.get("foreground_30", [])) | set(layers.get("accent_alert_10", []))

    chosen: list[Rgb] = []
    all_colors: list[Rgb] = []
    for name, spec in tokens.items():
        if not isinstance(spec, dict):
            continue
        hexes = [hex_to_rgb(h) for h in spec.get("hex", []) if isinstance(h, str)]
        all_colors.extend(hexes)
        t_role = spec.get("role")
        if role == "bg":
            if name in bg_names or t_role in ("bg", "surface"):
                chosen.extend(hexes)
        elif role == "actor":
            if name in fg_names or t_role in ("actor", "accent", "alert", "ink", "fx"):
                chosen.extend(hexes)
        else:
            chosen.extend(hexes)

    palette = chosen or all_colors
    if not palette:
        return im

    matcher = PaletteMatcher(palette, color_space="oklab")
    out = im.copy()
    px = out.load()
    w, h = out.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            nr, ng, nb = palette[matcher.nearest_index((r, g, b), x, y)]
            px[x, y] = (nr, ng, nb, a)
    return out


def bake_normal_map(im: Image.Image, relief: float = 2.0) -> Image.Image:
    """Bake a tangent-space normal map (flat #8080FF, green UP) from luminance gradients."""
    w, h = im.size
    px = im.load()
    luma = [[0.0] * w for _ in range(h)]
    for y in range(h):
        row = luma[y]
        for x in range(w):
            r, g, b, a = px[x, y]
            if a > 0:
                row[x] = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0

    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    opx = out.load()
    for y in range(h):
        for x in range(w):
            a = px[x, y][3]
            if a == 0:
                continue
            lx = luma[y][x - 1] if x > 0 and px[x - 1, y][3] > 0 else luma[y][x]
            rx = luma[y][x + 1] if x + 1 < w and px[x + 1, y][3] > 0 else luma[y][x]
            uy = luma[y - 1][x] if y > 0 and px[x, y - 1][3] > 0 else luma[y][x]
            dy = luma[y + 1][x] if y + 1 < h and px[x, y + 1][3] > 0 else luma[y][x]
            nx = -(rx - lx) * 0.5 * relief
            ny = (dy - uy) * 0.5 * relief
            nz = 1.0
            inv = 1.0 / math.sqrt(nx * nx + ny * ny + nz * nz)
            opx[x, y] = (
                max(0, min(255, int(round((nx * inv * 0.5 + 0.5) * 255.0)))),
                max(0, min(255, int(round((ny * inv * 0.5 + 0.5) * 255.0)))),
                max(0, min(255, int(round((nz * inv * 0.5 + 0.5) * 255.0)))),
                a,
            )
    return out


def extract_emissive_mask(
    im: Image.Image,
    mode: str = "warm",
    min_luma: float = 0.62,
    min_sat: float = 0.35,
) -> tuple[Image.Image, int]:
    """Extract self-illuminated pixel mask (lanterns, glowing runes, embers) for additive overlays."""
    w, h = im.size
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ipx = im.load()
    opx = out.load()
    count = 0

    for y in range(h):
        for x in range(w):
            r, g, b, a = ipx[x, y]
            if a == 0:
                continue
            mx = max(r, g, b)
            mn = min(r, g, b)
            luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
            sat = 0.0 if mx == 0 else (mx - mn) / float(mx)
            if luma < min_luma or sat < min_sat:
                continue
            match = False
            if mode == "warm":
                match = r >= g and r > b + 30
            elif mode == "cool":
                match = (b >= r + 20 or g >= r + 20)
            elif mode == "bright":
                match = True
            if match:
                opx[x, y] = (r, g, b, a)
                count += 1
    return out, count


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Forge HD-Pixel multi-channel sprites from high-res / AI mother plates.")
    parser.add_argument("--input", required=True, help="Source PNG/JPG mother plate")
    parser.add_argument("--out", required=True, help="Output diffuse PNG path")
    parser.add_argument("--chroma-key", choices=["magenta", "green", "none"], default="magenta")
    parser.add_argument("--no-strict-halo", action="store_true", help="Disable extra halo cleanup pass")
    parser.add_argument("--trim", action="store_true", help="Tight-crop transparent margins before resizing")
    parser.add_argument("--target-width", type=int, default=None)
    parser.add_argument("--target-height", type=int, default=None)
    parser.add_argument("--pad-align", choices=["none", "center", "bottom-center"], default="none")
    parser.add_argument("--resample", choices=["lanczos", "nearest"], default="lanczos")
    parser.add_argument("--alpha-threshold", type=int, default=128)
    parser.add_argument("--feather-left", type=int, default=0)
    parser.add_argument("--feather-right", type=int, default=0)
    parser.add_argument("--feather-top", type=int, default=0)
    parser.add_argument("--bible", help="Optional visual-bible.json for OKLab palette unification")
    parser.add_argument("--role", choices=["all", "actor", "bg"], default="all")
    parser.add_argument("--emit-normal", help="Optional tangent-space normal map output path (_n.png)")
    parser.add_argument("--normal-relief", type=float, default=2.0)
    parser.add_argument("--emit-emissive", help="Optional self-illuminated emissive mask output path")
    parser.add_argument("--emissive-mode", choices=["warm", "cool", "bright"], default="warm")
    parser.add_argument("--emissive-min-luma", type=float, default=0.62)
    parser.add_argument("--emissive-min-sat", type=float, default=0.35)
    parser.add_argument("--preview-out", help="Optional upscaled NEAREST preview PNG path")
    parser.add_argument("--preview-scale", type=int, default=3)
    args = parser.parse_args(argv)

    src_path = Path(args.input)
    if not src_path.is_file():
        print(json.dumps({"ok": False, "error": f"Input image not found: {src_path}"}, ensure_ascii=False))
        return 1

    im = Image.open(src_path)
    im = chroma_extract(im, args.chroma_key, strict_halo=not args.no_strict_halo)
    if args.trim:
        im = trim_transparent(im)
    im = resize_pixel_crisp(
        im,
        target_w=args.target_width,
        target_h=args.target_height,
        resample=args.resample,
        alpha_threshold=args.alpha_threshold,
        chroma_mode=args.chroma_key,
        pad_align=args.pad_align,
    )
    if args.bible:
        im = snap_palette_from_bible(im, Path(args.bible), args.role)
    im = feather_edges(im, args.feather_left, args.feather_right, args.feather_top)

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    im.save(out_path)

    opaque_px = sum(1 for _, _, _, a in iter_pixels(im) if a > 0)
    emissive_px = 0
    written: dict[str, str] = {"diffuse": out_path.as_posix()}

    if args.emit_normal:
        norm = bake_normal_map(im, relief=args.normal_relief)
        norm_path = Path(args.emit_normal)
        norm_path.parent.mkdir(parents=True, exist_ok=True)
        norm.save(norm_path)
        written["normal"] = norm_path.as_posix()

    if args.emit_emissive:
        emis, emissive_px = extract_emissive_mask(
            im,
            mode=args.emissive_mode,
            min_luma=args.emissive_min_luma,
            min_sat=args.emissive_min_sat,
        )
        emis_path = Path(args.emit_emissive)
        emis_path.parent.mkdir(parents=True, exist_ok=True)
        emis.save(emis_path)
        written["emissive"] = emis_path.as_posix()

    if args.preview_out:
        sc = max(1, int(args.preview_scale))
        prev = im.resize((im.width * sc, im.height * sc), Image.Resampling.NEAREST)
        prev_path = Path(args.preview_out)
        prev_path.parent.mkdir(parents=True, exist_ok=True)
        prev.save(prev_path)
        written["preview"] = prev_path.as_posix()

    print(
        json.dumps(
            {
                "ok": True,
                "size": [im.width, im.height],
                "opaquePixels": opaque_px,
                "emissivePixels": emissive_px,
                "written": written,
            },
            ensure_ascii=False,
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

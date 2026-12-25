#!/usr/bin/env python3
"""Prepare PNGs according to the sprite medium in visual-bible.json (Pillow only).

Smooth art keeps its full registration canvas, colors and opacity. Pixel art uses
hard alpha, tight crop, nearest sizing, palette mapping and an optional outline.

Usage (single image):
  python tools/asset-pipelines/unify_2d_assets.py \
    --bible tools/asset-pipelines/presets/dark-amber-pixel/visual-bible.json \
    --input art/raw/hero.png \
    --out src/assets/sprites/hero.png \
    --role actor \
    --target-size 32 \
    --outline-color "#0e1118" \
    --emit-hitflash src/assets/sprites/hero_flash.png
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw

from color_oklab import PaletteMatcher, Rgb, clamp_hsv, hex_to_rgb
from sprite_mode import SPRITE_MODES, sprite_mode


def collect_role_palette(bible: dict[str, Any], role: str) -> list[Rgb]:
    if "allColors" in bible:
        group = "bgColors" if role in ("bg", "tile") else "fgColors"
        colors = bible.get(group, []) + ([] if group == "bgColors" else bible.get("accentColors", []))
        return [hex_to_rgb(h) for h in (colors or bible["allColors"])]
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
        if role in ("bg", "tile"):
            if name in bg_names or t_role in ("bg", "surface"):
                chosen.extend(hexes)
        else:
            if name in fg_names or t_role in ("actor", "accent", "alert", "ink", "fx"):
                chosen.extend(hexes)
    return chosen or all_colors


def clean_and_crop(im: Image.Image, alpha_threshold: int) -> Image.Image:
    rgba = im.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    min_x, min_y, max_x, max_y = w, h, -1, -1
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a < alpha_threshold:
                px[x, y] = (0, 0, 0, 0)
            else:
                px[x, y] = (r, g, b, 255)
                if x < min_x:
                    min_x = x
                if y < min_y:
                    min_y = y
                if x > max_x:
                    max_x = x
                if y > max_y:
                    max_y = y
    if max_x < min_x or max_y < min_y:
        return rgba
    return rgba.crop((min_x, min_y, max_x + 1, max_y + 1))


def frame_sprite(im: Image.Image, target_size: int | None, anchor: str, pixel: bool, pad_px: int) -> Image.Image:
    if not target_size or target_size <= 0:
        if pad_px <= 0:
            return im
        out = Image.new("RGBA", (im.width + pad_px * 2, im.height + pad_px * 2), (0, 0, 0, 0))
        out.paste(im, (pad_px, pad_px))
        return out

    inner = max(1, target_size - pad_px * 2)
    scale = min(inner / max(1, im.width), inner / max(1, im.height))
    if pixel and scale >= 1.0:
        # Lock integer magnification when upscaling to prevent mixels.
        int_scale = max(1, int(scale))
        nw, nh = im.width * int_scale, im.height * int_scale
    else:
        nw = max(1, int(round(im.width * scale)))
        nh = max(1, int(round(im.height * scale)))

    # Pillow resamples RGBA using premultiplied alpha, avoiding transparent-edge halos.
    method = Image.Resampling.NEAREST if pixel else Image.Resampling.LANCZOS
    resized = im if (nw, nh) == im.size else im.resize((nw, nh), method)
    if (nw, nh) == (target_size, target_size):
        return resized
    canvas = Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    ox = (target_size - nw) // 2
    if anchor == "bottom-center":
        oy = max(0, target_size - nh - pad_px)
    else:
        oy = (target_size - nh) // 2
    canvas.paste(resized, (ox, oy))
    return canvas


def remap_image_colors(
    im: Image.Image,
    bible: dict[str, Any],
    role: str,
    color_space: str,
    dither: str,
) -> Image.Image:
    palette = collect_role_palette(bible, role)
    gates = bible.get("readability_gates", bible.get("readabilityGates", {}))
    max_bg_sat = float(gates.get("max_bg_saturation", 0.35))

    out = im.copy()
    px = out.load()
    w, h = out.size
    matcher = PaletteMatcher(palette, color_space=color_space) if palette else None

    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            rgb: Rgb = (r, g, b)
            if role in ("bg", "tile"):
                rgb = clamp_hsv(rgb, max_saturation=max_bg_sat * 0.9, max_luminance=0.45)
            if matcher is not None:
                idx = matcher.nearest_index(rgb, x=x, y=y, dither=dither)
                nr, ng, nb = matcher.palette_rgb[idx]
                px[x, y] = (nr, ng, nb, 255)
            else:
                px[x, y] = (rgb[0], rgb[1], rgb[2], 255)
    return out


def add_1px_outline(im: Image.Image, outline_rgb: Rgb) -> Image.Image:
    w, h = im.size
    src = im.load()
    out = im.copy()
    dst = out.load()
    for y in range(h):
        for x in range(w):
            if src[x, y][3] > 0:
                continue
            has_opaque_neighbor = (
                (y > 0 and src[x, y - 1][3] > 0)
                or (y + 1 < h and src[x, y + 1][3] > 0)
                or (x > 0 and src[x - 1, y][3] > 0)
                or (x + 1 < w and src[x + 1, y][3] > 0)
            )
            if has_opaque_neighbor:
                dst[x, y] = (outline_rgb[0], outline_rgb[1], outline_rgb[2], 255)
    return out


def build_hitflash_silhouette(im: Image.Image, flash_rgb: Rgb = (255, 255, 255)) -> Image.Image:
    out = Image.new("RGBA", im.size, flash_rgb)
    out.putalpha(im.getchannel("A"))
    return out


def build_contact_shadow(width: int, height: int, shadow_rgb: Rgb, alpha: float) -> Image.Image:
    out = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(out)
    sw = max(4, int(round(width * 0.62)))
    sh = max(2, int(round(height * 0.20)))
    x0 = (width - sw) // 2
    y0 = max(0, height - sh - 1)
    a = max(1, min(255, int(round(alpha * 255))))
    draw.ellipse((x0, y0, x0 + sw, y0 + sh), fill=(shadow_rgb[0], shadow_rgb[1], shadow_rgb[2], a))
    return out


def process_single(
    input_path: Path,
    out_path: Path,
    bible: dict[str, Any],
    role: str,
    target_size: int | None,
    anchor: str,
    alpha_threshold: int,
    color_space: str,
    dither: str,
    outline_color: str | None,
    emit_hitflash: Path | None,
    emit_shadow: Path | None,
    mode: str,
) -> dict[str, Any]:
    pixel = mode == "pixel"
    if not pixel and (outline_color or dither != "none"):
        raise ValueError("Outline and dithering require pixel sprite mode")
    with Image.open(input_path) as raw:
        cleaned = clean_and_crop(raw, alpha_threshold) if pixel else raw.convert("RGBA")
    framed = frame_sprite(cleaned, target_size, anchor, pixel, 1 if outline_color else 0)
    remapped = remap_image_colors(framed, bible, role, color_space, dither) if pixel else framed
    if outline_color:
        remapped = add_1px_outline(remapped, hex_to_rgb(outline_color))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    remapped.save(out_path)

    derived: dict[str, str] = {}
    if emit_hitflash:
        emit_hitflash.parent.mkdir(parents=True, exist_ok=True)
        build_hitflash_silhouette(remapped).save(emit_hitflash)
        derived["hitflash"] = str(emit_hitflash).replace("\\", "/")
    if emit_shadow:
        atmo = bible.get("atmosphere", {})
        sh_rgb = hex_to_rgb(atmo.get("contact_shadow_hex", "#05080f"))
        sh_alpha = float(atmo.get("contact_shadow_alpha", 0.38))
        emit_shadow.parent.mkdir(parents=True, exist_ok=True)
        build_contact_shadow(remapped.width, remapped.height, sh_rgb, sh_alpha).save(emit_shadow)
        derived["shadow"] = str(emit_shadow).replace("\\", "/")

    return {
        "input": str(input_path).replace("\\", "/"),
        "output": str(out_path).replace("\\", "/"),
        "role": role,
        "spriteMode": mode,
        "size": {"width": remapped.width, "height": remapped.height},
        "anchor": anchor,
        "derived": derived,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Prepare registered smooth sprites or palette-locked pixel sprites.")
    parser.add_argument("--sprite-mode", choices=SPRITE_MODES, help="Override the Visual Bible for this asset")
    parser.add_argument("--bible", required=True, help="Path to visual-bible.json")
    parser.add_argument("--input", help="Single raw input PNG path")
    parser.add_argument("--out", help="Single unified output PNG path")
    parser.add_argument("--batch", help="Optional JSON batch spec path (list of jobs)")
    parser.add_argument("--role", choices=["bg", "tile", "actor", "item", "icon"], default="actor")
    parser.add_argument("--target-size", type=int, default=0, help="Square target size (0 = keep smooth canvas or tight pixel crop)")
    parser.add_argument("--anchor", choices=["bottom-center", "center"], default="bottom-center")
    parser.add_argument("--alpha-threshold", type=int, default=160, help="Alpha cutoff to remove semi-transparent fringe")
    parser.add_argument("--color-space", choices=["oklab", "rgb"], default="oklab")
    parser.add_argument("--dither", choices=["none", "bayer2"], default="none")
    parser.add_argument("--outline-color", help="Optional #RRGGBB 1px silhouette outline")
    parser.add_argument("--emit-hitflash", help="Optional output PNG for white hit-flash silhouette")
    parser.add_argument("--emit-shadow", help="Optional output PNG for matching ground contact shadow")
    args = parser.parse_args(argv)

    bible = json.loads(Path(args.bible).read_text(encoding="utf-8"))
    if args.batch:
        jobs = json.loads(Path(args.batch).read_text(encoding="utf-8"))
    else:
        if not args.input or not args.out:
            parser.error("Specify either --batch or both --input and --out")
        jobs = [{"input": args.input, "out": args.out, "emitHitflash": args.emit_hitflash, "emitShadow": args.emit_shadow}]

    results: list[dict[str, Any]] = []
    for job in jobs:
        try:
            results.append(process_single(
                input_path=Path(job["input"]), out_path=Path(job["out"]), bible=bible,
                role=job.get("role", args.role), target_size=int(job.get("targetSize", args.target_size)) or None,
                anchor=job.get("anchor", args.anchor), alpha_threshold=int(job.get("alphaThreshold", args.alpha_threshold)),
                color_space=job.get("colorSpace", args.color_space), dither=job.get("dither", args.dither),
                outline_color=job.get("outlineColor", args.outline_color),
                emit_hitflash=Path(job["emitHitflash"]) if job.get("emitHitflash") else None,
                emit_shadow=Path(job["emitShadow"]) if job.get("emitShadow") else None,
                mode=sprite_mode(bible, job.get("spriteMode", args.sprite_mode)),
            ))
        except ValueError as exc:
            parser.error(f"{job['input']}: {exc}")

    print(json.dumps({"ok": True, "count": len(results), "colorSpace": args.color_space, "items": results}, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

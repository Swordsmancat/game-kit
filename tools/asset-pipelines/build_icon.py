"""Multi-resolution Windows .ico icon builder from any RGBA source PNG.

Auto-crops transparent borders, centres the emblem on a solid backdrop with configurable padding,
and packs 256/128/64/48/32/16 icons into one `.ico` file for Electron Builder.

Usage:
    python tools/asset-pipelines/build_icon.py --src art/emblem.png --out build/icon.ico --bg "#050609"

Requires: Pillow (`pip install pillow`).
"""
from __future__ import annotations

import argparse
from pathlib import Path


def parse_hex_rgba(hex_color: str) -> tuple[int, int, int, int]:
    h = hex_color.lstrip("#")
    if len(h) == 6:
        return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)
    if len(h) == 8:
        return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), int(h[6:8], 16))
    raise ValueError(f"Expected 6- or 8-digit hex color, got {hex_color!r}")


def main(argv: list[str] | None = None) -> int:
    from PIL import Image

    parser = argparse.ArgumentParser(description="Build a multi-resolution .ico file from a source PNG.")
    parser.add_argument("--src", required=True, help="Input PNG path")
    parser.add_argument("--out", required=True, help="Output .ico path")
    parser.add_argument("--bg", default="#050609", help="Backdrop hex colour (default: #050609)")
    parser.add_argument("--padding", type=int, default=16, help="Outer padding in px on a 256x256 canvas (default: 16)")
    parser.add_argument(
        "--resample",
        choices=["nearest", "lanczos"],
        default="nearest",
        help="Resampling filter: 'nearest' for pixel art, 'lanczos' for painted art",
    )
    args = parser.parse_args(argv)

    src = Path(args.src)
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)

    emblem = Image.open(src).convert("RGBA")
    bbox = emblem.getbbox()
    if bbox:
        emblem = emblem.crop(bbox)

    canvas = Image.new("RGBA", (256, 256), parse_hex_rgba(args.bg))
    max_inner = max(16, 256 - args.padding * 2)
    scale = min(max_inner / emblem.width, max_inner / emblem.height)
    new_w = max(1, round(emblem.width * scale))
    new_h = max(1, round(emblem.height * scale))
    filt = Image.Resampling.NEAREST if args.resample == "nearest" else Image.Resampling.LANCZOS
    resized = emblem.resize((new_w, new_h), filt)
    canvas.paste(resized, ((256 - new_w) // 2, (256 - new_h) // 2), resized)

    canvas.save(
        out,
        format="ICO",
        sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)],
    )
    print(f"Wrote {out} ({out.stat().st_size} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

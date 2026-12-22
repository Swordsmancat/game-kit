#!/usr/bin/env python3
"""Reusable HD-Pixel Indexed-Ramp & Skeletal Rig Sprite Atlas Engine (`pixel_forge.py`).

Game-agnostic Pillow library under `tools/asset-pipelines/` for building crisp,
zero-mixel, hue-shifted indexed pixel-art sprites, multi-frame rigged animations,
hit-flash silhouettes, and typed TypeScript atlas manifests.

Core craft invariants:
  1. Single master hue-shifted indexed palette (index 0 = transparent, index 1 = deep ink outline)
  2. 2D local bone/axis transforms (`axis`, `segment`, `blend`) for grounded multi-frame motion
  3. Automatic crisp 1px dark-ink silhouette expansion (`MaxFilter(3)`) + optional dither texture
  4. Automatic companion white hit-flash atlas + tight shelf-packing + TS manifest generation
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from math import atan2, cos, hypot, pi, sin, tau
from pathlib import Path
from typing import Callable, Iterable, Mapping, Sequence

from PIL import Image, ImageDraw, ImageFilter

Point = tuple[float, float]


def add(p: Point, dx: float, dy: float) -> Point:
    return (p[0] + dx, p[1] + dy)


def mix(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def blend(a: Point, b: Point, t: float) -> Point:
    return (mix(a[0], b[0], t), mix(a[1], b[1], t))


def aim(a: Point, b: Point) -> float:
    return atan2(b[1] - a[1], b[0] - a[0])


def axis(origin: Point, angle: float = 0.0, sx: float = 1.0, sy: float = 1.0) -> Callable[[float, float], Point]:
    c, s = cos(angle), sin(angle)
    return lambda x, y: (
        origin[0] + c * x * sx - s * y * sy,
        origin[1] + s * x * sx + c * y * sy,
    )


def segment(a: Point, b: Point) -> Callable[[float, float], Point]:
    """Bone transform where local +Y runs from a (0.0) to b (1.0) and X is pixels perpendicular."""
    return axis(a, aim(a, b) - pi / 2.0, 1.0, hypot(b[0] - a[0], b[1] - a[1]))


class PixelPalette:
    """Hue-shifted indexed palette mapping single-character material keys to indices 1..N."""

    def __init__(self, ramps: Mapping[str, str], ink_key: str = '#') -> None:
        self.ink: dict[str, int] = {}
        hex_chunks: list[str] = ['000000']
        idx = 1
        for keys, colors_str in ramps.items():
            cols = colors_str.split()
            if len(keys) != len(cols):
                raise ValueError(f"Ramp key/color mismatch: {keys!r} vs {len(cols)} colors")
            for k, hex_col in zip(keys, cols):
                if k in self.ink:
                    raise ValueError(f"Duplicate palette key: {k!r}")
                self.ink[k] = idx
                hex_chunks.append(hex_col.lstrip('#'))
                idx += 1
        if ink_key not in self.ink:
            raise ValueError(f"Missing ink key {ink_key!r} in palette ramps")
        self.ink_key = ink_key
        self.rgb_bytes = bytes.fromhex(''.join(hex_chunks))
        self.rgba_lut: list[tuple[int, int, int, int]] = [(0, 0, 0, 0)]
        for i in range(1, idx):
            r = self.rgb_bytes[i * 3]
            g = self.rgb_bytes[i * 3 + 1]
            b = self.rgb_bytes[i * 3 + 2]
            self.rgba_lut.append((r, g, b, 255))

    def to_rgba(self, indexed: Image.Image) -> Image.Image:
        w, h = indexed.size
        src = indexed.load()
        out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        dst = out.load()
        lut = self.rgba_lut
        for y in range(h):
            for x in range(w):
                idx = src[x, y]
                if idx:
                    dst[x, y] = lut[idx]
        return out

    def to_hitflash_rgba(self, indexed: Image.Image, color: tuple[int, int, int] = (255, 250, 236)) -> Image.Image:
        w, h = indexed.size
        src = indexed.load()
        out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        dst = out.load()
        col = (color[0], color[1], color[2], 255)
        for y in range(h):
            for x in range(w):
                if src[x, y]:
                    dst[x, y] = col
        return out


class PixelCanvas:
    """Native-pixel indexed drawing canvas with origin-centered coordinates & 1px auto-ink."""

    def __init__(self, palette: PixelPalette, half_size: int = 64) -> None:
        self.palette = palette
        self.origin = half_size
        self.size = half_size * 2
        self.img = Image.new('L', (self.size, self.size), 0)
        self.draw = ImageDraw.Draw(self.img)

    def px(self, p: Point) -> tuple[int, int]:
        return (self.origin + round(p[0]), self.origin + round(p[1]))

    def code(self, k: str) -> int:
        return self.palette.ink[k]

    def dot(self, k: str, p: Point, r: float = 0) -> None:
        if r <= 0:
            self.draw.point(self.px(p), fill=self.code(k))
        else:
            self.oval(k, p, r, r)

    def oval(self, k: str, p: Point, rx: float, ry: float) -> None:
        x, y = self.px(p)
        ix, iy = round(rx), round(ry)
        self.draw.ellipse((x - ix, y - iy, x + ix, y + iy), fill=self.code(k))

    def ring(self, k: str, p: Point, rx: float, ry: float, w: int = 1) -> None:
        x, y = self.px(p)
        ix, iy = round(rx), round(ry)
        self.draw.ellipse((x - ix, y - iy, x + ix, y + iy), outline=self.code(k), width=w)

    def line(self, k: str, *pts: Point, w: int = 1) -> None:
        if len(pts) < 2:
            return
        self.draw.line([self.px(p) for p in pts], fill=self.code(k), width=w, joint='curve')

    def poly(self, k: str, *pts: Point) -> None:
        if len(pts) < 3:
            return
        self.draw.polygon([self.px(p) for p in pts], fill=self.code(k))

    def outlined_poly(self, k: str, *pts: Point, ink: str | None = None, outline_w: int = 3) -> None:
        ik = ink or self.palette.ink_key
        self.line(ik, *pts, pts[0], w=outline_w)
        self.poly(k, *pts)

    def rect(self, k: str, x0: float, y0: float, x1: float, y1: float) -> None:
        a = self.px((x0, y0))
        b = self.px((x1, y1))
        self.draw.rectangle((min(a[0], b[0]), min(a[1], b[1]), max(a[0], b[0]), max(a[1], b[1])), fill=self.code(k))

    def rivet(self, p: Point, dark: str, mid: str, hi: str) -> None:
        self.dot(dark, p, 1.5)
        self.dot(mid, p, 1)
        self.dot(hi, add(p, -0.5, -0.5), 0)

    def stamp_ascii(self, top_left: Point, rows: Sequence[str]) -> None:
        ox, oy = self.px(top_left)
        for dy, row in enumerate(rows):
            for dx, ch in enumerate(row):
                if ch != ' ' and ch != '.':
                    self.draw.point((ox + dx, oy + dy), fill=self.code(ch))

    def finish(self, outline: bool = True, pad: int = 1) -> tuple[Image.Image, tuple[int, int]]:
        """Optionally wrap with crisp 1px dark ink, crop tight, and return (indexed_img, (anchor_x, anchor_y))."""
        if outline:
            mask = self.img.point(lambda v: 255 if v else 0)
            inked = Image.new('L', self.img.size, 0)
            inked.paste(self.code(self.palette.ink_key), mask=mask.filter(ImageFilter.MaxFilter(3)))
            inked.paste(self.img, mask=mask)
        else:
            inked = self.img.copy()

        box = inked.getbbox()
        if not box:
            empty = Image.new('L', (4, 4), 0)
            return empty, (2, 2)
        x0 = max(0, box[0] - pad)
        y0 = max(0, box[1] - pad)
        x1 = min(inked.width, box[2] + pad)
        y1 = min(inked.height, box[3] + pad)
        cropped = inked.crop((x0, y0, x1, y1))
        return cropped, (self.origin - x0, self.origin - y0)


@dataclass
class PackedFrame:
    name: str
    x: int
    y: int
    w: int
    h: int
    ax: int
    ay: int
    attachments: dict[str, tuple[int, int]] | None = None


def pack_indexed_atlas(
    frames: Sequence[tuple[str, Image.Image, tuple[int, int]]],
    palette: PixelPalette,
    out_png: Path,
    out_manifest_ts: Path,
    *,
    out_flash_png: Path | None = None,
    max_width: int = 768,
    gap: int = 2,
    export_name: str = 'ATLAS_MANIFEST',
    attachments: Mapping[str, Mapping[str, Point]] | None = None,
) -> list[PackedFrame]:
    """Pack frames and convert named points from canvas-local to cropped frame coordinates."""
    names = {name for name, _, _ in frames}
    if len(names) != len(frames):
        raise ValueError('Duplicate atlas frame name')
    if attachments and (unknown := attachments.keys() - names):
        raise ValueError(f'Attachments reference unknown frames: {sorted(unknown)}')
    # Sort rows by descending height for compact packing while keeping deterministic order
    ordered = sorted(frames, key=lambda item: (-item[1].height, item[0]))
    placed: list[tuple[str, Image.Image, int, int, int, int]] = []
    cx, cy, row_h, atlas_w = gap, gap, 0, 0

    for name, im, (ax, ay) in ordered:
        if cx + im.width + gap > max_width and cx > gap:
            cx = gap
            cy += row_h + gap
            row_h = 0
        placed.append((name, im, cx, cy, ax, ay))
        cx += im.width + gap
        atlas_w = max(atlas_w, cx)
        row_h = max(row_h, im.height)

    atlas_h = cy + row_h + gap
    sheet_idx = Image.new('L', (max(16, atlas_w), max(16, atlas_h)), 0)
    packed: list[PackedFrame] = []
    for name, im, x, y, ax, ay in placed:
        sheet_idx.paste(im, (x, y))
        points = attachments.get(name) if attachments else None
        # Match PixelCanvas.px rounding before translation, even at half pixels.
        local = {key: (ax + round(dx), ay + round(dy)) for key, (dx, dy) in points.items()} if points else None
        packed.append(PackedFrame(name, x, y, im.width, im.height, ax, ay, local))

    out_png.parent.mkdir(parents=True, exist_ok=True)
    palette.to_rgba(sheet_idx).save(out_png)
    if out_flash_png is not None:
        out_flash_png.parent.mkdir(parents=True, exist_ok=True)
        palette.to_hitflash_rgba(sheet_idx).save(out_flash_png)

    # Emit clean typed TS manifest
    manifest_map = {
        f.name: {'x': f.x, 'y': f.y, 'w': f.w, 'h': f.h, 'ax': f.ax, 'ay': f.ay,
                 **({'attachments': f.attachments} if f.attachments else {})}
        for f in sorted(packed, key=lambda p: p.name)
    }
    out_manifest_ts.parent.mkdir(parents=True, exist_ok=True)
    ts_body = (
        "// Auto-generated by tools/asset-pipelines/pixel_forge.py — do not hand-edit.\n"
        "export interface PixelFrameRect {\n"
        "  readonly x: number;\n"
        "  readonly y: number;\n"
        "  readonly w: number;\n"
        "  readonly h: number;\n"
        "  readonly ax: number;\n"
        "  readonly ay: number;\n"
        "  readonly attachments?: Readonly<Record<string, readonly [number, number]>>;\n"
        "}\n\n"
        f"export const {export_name}_SIZE = {{ width: {sheet_idx.width}, height: {sheet_idx.height} }} as const;\n"
        f"export const {export_name} = {json.dumps(manifest_map, indent=2)} as const satisfies Record<string, PixelFrameRect>;\n"
        f"export type {export_name}Key = keyof typeof {export_name};\n"
    )
    out_manifest_ts.write_text(ts_body, encoding='utf-8')
    return packed

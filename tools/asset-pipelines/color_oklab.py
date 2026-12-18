"""Pure-Python OKLab perceptual color space conversions and nearest-palette matching.

Zero external dependencies beyond Python's standard `math` module.
Reference: Bjorn Ottosson's OKLab color space (2020).
"""
from __future__ import annotations

import colorsys
import math

Rgb = tuple[int, int, int]
Oklab = tuple[float, float, float]

# Subtle 2x2 Bayer matrix normalized to [-0.5, +0.5]
BAYER_2X2: tuple[tuple[float, float], tuple[float, float]] = (
    (-0.375, 0.125),
    (0.375, -0.125),
)


def hex_to_rgb(hex_str: str) -> Rgb:
    h = hex_str.strip().lstrip("#")
    if len(h) != 6:
        raise ValueError(f"Expected 6-digit hex color, got {hex_str!r}")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def rgb_to_hex(rgb: Rgb) -> str:
    return f"#{rgb[0]:02x}{rgb[1]:02x}{rgb[2]:02x}"


def _srgb_to_linear(channel_255: int) -> float:
    c = max(0.0, min(1.0, channel_255 / 255.0))
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def rgb_to_oklab(rgb: Rgb) -> Oklab:
    r = _srgb_to_linear(rgb[0])
    g = _srgb_to_linear(rgb[1])
    b = _srgb_to_linear(rgb[2])

    l_ = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
    m_ = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
    s_ = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b

    l_c = math.cbrt(max(0.0, l_))
    m_c = math.cbrt(max(0.0, m_))
    s_c = math.cbrt(max(0.0, s_))

    L = 0.2104542553 * l_c + 0.7936177850 * m_c - 0.0040720468 * s_c
    a = 1.9779984951 * l_c - 2.4285922050 * m_c + 0.4505937099 * s_c
    b_val = 0.0259040371 * l_c + 0.7827717662 * m_c - 0.8086757660 * s_c
    return (L, a, b_val)


def oklab_dist_sq(c1: Oklab, c2: Oklab) -> float:
    dl = c1[0] - c2[0]
    da = c1[1] - c2[1]
    db = c1[2] - c2[2]
    return dl * dl + da * da + db * db


def rgb_dist_sq(c1: Rgb, c2: Rgb) -> int:
    dr = c1[0] - c2[0]
    dg = c1[1] - c2[1]
    db = c1[2] - c2[2]
    return dr * dr + dg * dg + db * db


def clamp_hsv(
    rgb: Rgb,
    max_saturation: float | None = None,
    min_luminance: float | None = None,
    max_luminance: float | None = None,
) -> Rgb:
    """Clamps HSV saturation and luminance gently for 60-30-10 background restraint."""
    h, s, v = colorsys.rgb_to_hsv(rgb[0] / 255.0, rgb[1] / 255.0, rgb[2] / 255.0)
    if max_saturation is not None and s > max_saturation:
        s = max(0.0, max_saturation)
    if min_luminance is not None and v < min_luminance:
        v = min(1.0, min_luminance)
    if max_luminance is not None and v > max_luminance:
        v = max(0.0, max_luminance)
    r, g, b = colorsys.hsv_to_rgb(h, s, v)
    return (int(round(r * 255)), int(round(g * 255)), int(round(b * 255)))


class PaletteMatcher:
    """Fast nearest-palette lookup supporting OKLab (default) or legacy RGB distance."""

    def __init__(self, palette_rgb: list[Rgb], color_space: str = "oklab") -> None:
        if not palette_rgb:
            raise ValueError("Palette must contain at least one color")
        if color_space not in ("oklab", "rgb"):
            raise ValueError(f"Unsupported color_space {color_space!r}; expected 'oklab' or 'rgb'")
        self.palette_rgb = palette_rgb
        self.color_space = color_space
        self.palette_oklab = [rgb_to_oklab(c) for c in palette_rgb]
        self._cache: dict[Rgb, int] = {}

    def nearest_index(self, rgb: Rgb, x: int = 0, y: int = 0, dither: str = "none") -> int:
        if dither == "bayer2":
            bias = BAYER_2X2[y & 1][x & 1] * 14.0
            rgb = (
                max(0, min(255, int(round(rgb[0] + bias)))),
                max(0, min(255, int(round(rgb[1] + bias)))),
                max(0, min(255, int(round(rgb[2] + bias)))),
            )
        cached = self._cache.get(rgb)
        if cached is not None:
            return cached
        if self.color_space == "oklab":
            target = rgb_to_oklab(rgb)
            best = min(range(len(self.palette_oklab)), key=lambda i: oklab_dist_sq(self.palette_oklab[i], target))
        else:
            best = min(range(len(self.palette_rgb)), key=lambda i: rgb_dist_sq(self.palette_rgb[i], rgb))
        self._cache[rgb] = best
        return best

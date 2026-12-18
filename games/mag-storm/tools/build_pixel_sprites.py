"""Generates the 32-bit deep-space industrial mining pixel-art sprite atlas for MagStorm.

Produces:
  - games/mag-storm/src/sprites/magstorm-atlas.png
  - games/mag-storm/src/sprites/magstormAtlas.ts

All sprites obey Direction 1 (Dome Keeper x Into the Breach):
  - Unified top-left 315-deg directional lighting
  - Crisp 1px #090c12 dark silhouette outlines
  - Faceted crystal shading, dithered rock craters, riveted gunmetal armor, hazard chevrons
"""
from __future__ import annotations

import math
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT_PNG = ROOT / "src" / "sprites" / "magstorm-atlas.png"
OUT_TS = ROOT / "src" / "sprites" / "magstormAtlas.ts"

OUTLINE = (9, 12, 18, 255)
TRANSPARENT = (0, 0, 0, 0)


def add_outline(im: Image.Image, color: tuple[int, int, int, int] = OUTLINE) -> Image.Image:
    w, h = im.size
    src = im.load()
    out = im.copy()
    dst = out.load()
    for y in range(h):
        for x in range(w):
            if src[x, y][3] > 0:
                continue
            for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h and src[nx, ny][3] > 0:
                    dst[x, y] = color
                    break
    return out


def draw_asteroid_body(
    size: int,
    seed: int,
    radius_frac: float,
    ramp: list[tuple[int, int, int, int]],
    crater_color: tuple[int, int, int, int],
) -> Image.Image:
    """Sculpt an irregular faceted asteroid chunk with top-left shading and subtle Bayer dithering."""
    im = Image.new("RGBA", (size, size), TRANSPARENT)
    px = im.load()
    cx = (size - 1) / 2.0
    cy = (size - 1) / 2.0
    base_r = size * radius_frac

    # Precompute angular harmonics for rocky silhouette
    def rad_at(ang: float) -> float:
        return base_r * (
            1.0
            + 0.13 * math.sin(ang * 3.0 + seed * 1.7)
            + 0.09 * math.cos(ang * 5.0 - seed * 2.3)
            + 0.05 * math.sin(ang * 7.0 + seed * 0.9)
        )

    craters = [
        (cx - base_r * 0.28, cy + base_r * 0.18, max(1.6, base_r * 0.22)),
        (cx + base_r * 0.30, cy - base_r * 0.20, max(1.4, base_r * 0.18)),
        (cx + base_r * 0.08, cy + base_r * 0.36, max(1.3, base_r * 0.16)),
    ]

    bayer2 = ((0, 2), (3, 1))
    for y in range(1, size - 1):
        for x in range(1, size - 1):
            dx = x - cx
            dy = y - cy
            dist = math.hypot(dx, dy)
            ang = math.atan2(dy, dx)
            edge = rad_at(ang)
            if dist > edge:
                continue
            # Directional light from top-left (-0.707, -0.707)
            nx = dx / max(1.0, edge)
            ny = dy / max(1.0, edge)
            nz = math.sqrt(max(0.05, 1.0 - min(0.95, nx * nx + ny * ny)))
            ndotl = (-0.65 * nx - 0.65 * ny + 0.52 * nz)
            # Add rocky facet noise
            facet = 0.10 * math.sin((x * 0.9 + y * 0.6) + seed) + 0.06 * math.cos((x * 0.5 - y * 1.1) + seed * 2)
            shade = max(0.0, min(0.99, (ndotl + 0.55) * 0.58 + facet))
            # Subtle 2x2 Bayer dither between ramp stops
            scaled = shade * (len(ramp) - 1)
            idx = int(scaled)
            frac = scaled - idx
            thresh = (bayer2[y & 1][x & 1] + 0.5) / 4.0
            if frac > thresh and idx + 1 < len(ramp):
                idx += 1
            col = ramp[idx]
            # Rim dark bevel near edge
            if dist > edge - 1.15:
                col = ramp[max(0, idx - 1)]
            px[x, y] = col

    # Stamp craters with dark inner rim and lit lower-right edge
    for crx, cry, crr in craters:
        for y in range(1, size - 1):
            for x in range(1, size - 1):
                if px[x, y][3] == 0:
                    continue
                d = math.hypot(x - crx, y - cry)
                if d < crr:
                    px[x, y] = crater_color
                elif d < crr + 0.95 and (x - crx) + (y - cry) > 0.3:
                    px[x, y] = ramp[min(len(ramp) - 1, 2)]

    return im


def draw_crystal_spire(
    im: Image.Image,
    bx: float,
    by: float,
    angle: float,
    length: float,
    half_w: float,
    dark: tuple[int, int, int, int],
    mid: tuple[int, int, int, int],
    lit: tuple[int, int, int, int],
    spec: tuple[int, int, int, int],
) -> None:
    """Paint a sharp faceted crystal spire with left lit facet and right shadow facet."""
    w, h = im.size
    px = im.load()
    ca, sa = math.cos(angle), math.sin(angle)
    pa, pb = -sa, ca
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            rx = x - bx
            ry = y - by
            along = rx * ca + ry * sa
            across = rx * pa + ry * pb
            if along < -1.0 or along > length:
                continue
            # Taper into a sharp diamond tip
            if along < length * 0.65:
                max_w = half_w * (0.78 + 0.22 * (along / (length * 0.65)))
            else:
                t = (along - length * 0.65) / max(0.5, length * 0.35)
                max_w = half_w * max(0.0, 1.0 - t)
            if abs(across) > max_w:
                continue
            if along > length * 0.80:
                px[x, y] = spec
            elif across < -0.15:
                px[x, y] = lit if along > length * 0.35 else mid
            elif across < 0.55:
                px[x, y] = mid
            else:
                px[x, y] = dark


def make_ore_cyan(variant: int) -> Image.Image:
    rock_ramp = [
        (32, 39, 50, 255),
        (50, 60, 76, 255),
        (76, 90, 112, 255),
        (110, 128, 152, 255),
    ]
    im = draw_asteroid_body(28, seed=11 + variant * 7, radius_frac=0.33, ramp=rock_ramp, crater_color=(16, 21, 30, 255))
    dark = (14, 116, 144, 255)
    mid = (34, 184, 207, 255)
    lit = (124, 236, 248, 255)
    spec = (232, 253, 255, 255)
    if variant == 0:
        draw_crystal_spire(im, 13, 12, -2.15, 11.5, 3.2, dark, mid, lit, spec)
        draw_crystal_spire(im, 15, 13, -0.75, 10.0, 2.8, dark, mid, lit, spec)
        draw_crystal_spire(im, 12, 16, 2.55, 8.5, 2.4, dark, mid, lit, spec)
        draw_crystal_spire(im, 17, 17, 0.55, 7.5, 2.2, dark, mid, lit, spec)
    else:
        draw_crystal_spire(im, 14, 11, -1.45, 11.5, 3.3, dark, mid, lit, spec)
        draw_crystal_spire(im, 11, 15, -2.75, 9.5, 2.6, dark, mid, lit, spec)
        draw_crystal_spire(im, 16, 16, 0.15, 9.0, 2.5, dark, mid, lit, spec)
        draw_crystal_spire(im, 14, 17, 1.85, 7.5, 2.1, dark, mid, lit, spec)
    return add_outline(im)


def make_ore_gold(variant: int) -> Image.Image:
    rock_ramp = [
        (46, 38, 30, 255),
        (70, 58, 46, 255),
        (102, 85, 68, 255),
        (138, 116, 92, 255),
    ]
    im = draw_asteroid_body(32, seed=31 + variant * 9, radius_frac=0.35, ramp=rock_ramp, crater_color=(28, 22, 18, 255))
    dark = (196, 102, 16, 255)
    mid = (248, 178, 36, 255)
    lit = (255, 228, 112, 255)
    spec = (255, 253, 236, 255)
    if variant == 0:
        draw_crystal_spire(im, 15, 14, -1.95, 13.0, 3.6, dark, mid, lit, spec)
        draw_crystal_spire(im, 17, 15, -0.55, 11.5, 3.2, dark, mid, lit, spec)
        draw_crystal_spire(im, 14, 18, 2.25, 10.0, 2.8, dark, mid, lit, spec)
        draw_crystal_spire(im, 18, 19, 0.75, 9.5, 2.6, dark, mid, lit, spec)
        draw_crystal_spire(im, 11, 14, -2.95, 8.5, 2.3, dark, mid, lit, spec)
    else:
        draw_crystal_spire(im, 16, 13, -1.25, 13.0, 3.6, dark, mid, lit, spec)
        draw_crystal_spire(im, 13, 16, -2.55, 11.0, 3.0, dark, mid, lit, spec)
        draw_crystal_spire(im, 19, 17, 0.25, 10.5, 2.9, dark, mid, lit, spec)
        draw_crystal_spire(im, 15, 19, 1.55, 9.5, 2.5, dark, mid, lit, spec)
    return add_outline(im)


def make_ore_mini() -> Image.Image:
    rock_ramp = [(30, 26, 24, 255), (52, 45, 40, 255), (78, 68, 58, 255)]
    im = draw_asteroid_body(18, seed=55, radius_frac=0.30, ramp=rock_ramp, crater_color=(18, 15, 14, 255))
    draw_crystal_spire(
        im, 9, 8, -1.3, 7.2, 2.5,
        (166, 78, 12, 255), (245, 184, 46, 255), (255, 240, 179, 255), (255, 255, 240, 255)
    )
    draw_crystal_spire(
        im, 9, 10, 0.6, 5.5, 2.0,
        (14, 116, 144, 255), (34, 184, 207, 255), (124, 236, 248, 255), (232, 253, 255, 255)
    )
    return add_outline(im)


def make_boss_reactor() -> Image.Image:
    """Massive 56x56 octagonal armored Core Reactor Boss with hazard clamps, crimson vents, and pulsing core."""
    size = 56
    im = Image.new("RGBA", (size, size), TRANSPARENT)
    px = im.load()
    cx = (size - 1) / 2.0
    cy = (size - 1) / 2.0

    steel_dark = (52, 60, 72, 255)
    steel_mid = (84, 96, 114, 255)
    steel_hi = (134, 150, 172, 255)
    steel_spec = (198, 212, 230, 255)
    seam = (22, 26, 34, 255)
    haz_y = (252, 198, 56, 255)
    haz_b = (28, 32, 40, 255)
    vent_dark = (158, 24, 62, 255)
    vent_mid = (244, 52, 92, 255)
    vent_hot = (255, 148, 168, 255)
    core_white = (255, 248, 250, 255)

    for y in range(2, size - 2):
        for x in range(2, size - 2):
            dx = x - cx
            dy = y - cy
            ax, ay = abs(dx), abs(dy)
            # Octagonal industrial armor silhouette
            oct_d = max(ax, ay, (ax + ay) * 0.72)
            if oct_d > 24.5:
                continue
            r = math.hypot(dx, dy)

            # Beveled top-left directional steel shading
            light = (-dx - dy) / 36.0
            if oct_d > 22.8:
                col = steel_spec if light > 0.12 else steel_dark
            elif oct_d > 19.5:
                col = steel_hi if light > 0.0 else steel_mid
            else:
                col = steel_mid if light > -0.1 else steel_dark

            # Panel seam grooves
            if abs(oct_d - 19.2) < 0.6 or abs(r - 13.5) < 0.6:
                col = seam
            if (ax < 1.0 or ay < 1.0) and 13.5 < r < 23.0:
                col = seam

            # 4 diagonal hazard-stripe armor clamps
            if abs(ax - ay) < 4.2 and 14.5 < r < 23.0:
                stripe = int((x + y) // 2) % 2
                col = haz_y if stripe == 0 else haz_b

            # 4 cardinal crimson cooling vents
            if ((ax < 3.4 and 14.0 < ay < 20.8) or (ay < 3.4 and 14.0 < ax < 20.8)):
                slat = (y if ay > ax else x) % 2 == 0
                col = vent_hot if slat else vent_dark

            # Inner containment ring
            if 10.5 <= r < 13.5:
                col = steel_spec if light > 0.2 else (steel_hi if light > -0.15 else steel_dark)

            # Glowing crimson central plasma core
            if r < 10.5:
                if r < 3.8:
                    col = core_white
                elif r < 6.8:
                    col = vent_hot
                elif r < 9.2:
                    col = vent_mid
                else:
                    col = vent_dark
                # Specular glint top-left of core
                if -4.5 < dx < -1.5 and -4.5 < dy < -1.5:
                    col = (255, 255, 255, 255)

            px[x, y] = col

    # 8 corner rivets on outer armor plates
    for ang_deg in range(22, 360, 45):
        a = math.radians(ang_deg)
        rx = int(round(cx + math.cos(a) * 20.8))
        ry = int(round(cy + math.sin(a) * 20.8))
        px[rx, ry] = steel_spec
        if rx + 1 < size and ry + 1 < size:
            px[rx + 1, ry + 1] = seam

    return add_outline(im)


def make_drone_salvage() -> Image.Image:
    """18x18 industrial salvage drone with riveted steel hull, emerald scanner eye, and dual thrusters."""
    size = 18
    im = Image.new("RGBA", (size, size), TRANSPARENT)
    px = im.load()
    cx = (size - 1) / 2.0
    cy = (size - 1) / 2.0

    hull_dark = (52, 65, 85, 255)
    hull_mid = (112, 130, 154, 255)
    hull_hi = (196, 210, 226, 255)
    accent = (245, 184, 46, 255)
    eye_mid = (16, 185, 129, 255)
    eye_hi = (167, 243, 208, 255)

    # Twin side wing pods + central octagonal chassis
    for y in range(2, size - 2):
        for x in range(2, size - 2):
            dx = x - cx
            dy = y - cy
            ax, ay = abs(dx), abs(dy)
            in_body = (ax <= 5.5 and ay <= 4.5 and (ax + ay) <= 8.2)
            in_pods = (4.2 <= ax <= 6.8 and ay <= 3.2)
            if not (in_body or in_pods):
                continue
            light = (-dx - dy) / 9.0
            col = hull_hi if light > 0.25 else (hull_mid if light > -0.25 else hull_dark)
            if in_pods and abs(dy) < 1.2:
                col = accent
            px[x, y] = col

    # Glowing emerald scanner visor in center
    for y in range(7, 11):
        for x in range(7, 11):
            px[x, y] = eye_mid
    px[8, 8] = eye_hi
    px[9, 8] = eye_hi
    return add_outline(im)


def make_collector_buoy() -> Image.Image:
    """20x20 magnetic salvage buoy emitter (player cursor core)."""
    size = 20
    im = Image.new("RGBA", (size, size), TRANSPARENT)
    px = im.load()
    cx = (size - 1) / 2.0
    cy = (size - 1) / 2.0

    steel_hi = (196, 210, 226, 255)
    steel_mid = (96, 114, 138, 255)
    steel_dark = (40, 50, 66, 255)
    haz = (245, 184, 46, 255)
    cyan_mid = (34, 184, 207, 255)
    cyan_hi = (224, 252, 255, 255)

    for y in range(1, size - 1):
        for x in range(1, size - 1):
            dx = x - cx
            dy = y - cy
            r = math.hypot(dx, dy)
            ax, ay = abs(dx), abs(dy)
            # 4 diagonal emitter prongs + central ring
            in_prong = abs(ax - ay) <= 1.6 and 4.5 <= r <= 8.6
            in_ring = 3.6 <= r <= 6.2
            in_core = r < 3.6
            if in_core:
                px[x, y] = cyan_hi if r < 1.9 else cyan_mid
            elif in_ring:
                light = (-dx - dy) / 8.0
                px[x, y] = steel_hi if light > 0.25 else (steel_mid if light > -0.2 else steel_dark)
            elif in_prong:
                px[x, y] = haz if r > 6.6 else steel_mid
    return add_outline(im)


def make_shard(is_gold: bool) -> Image.Image:
    im = Image.new("RGBA", (9, 9), TRANSPARENT)
    px = im.load()
    if is_gold:
        dark, mid, lit, spec = (180, 83, 9, 255), (245, 184, 46, 255), (255, 240, 179, 255), (255, 255, 255, 255)
    else:
        dark, mid, lit, spec = (14, 116, 144, 255), (34, 184, 207, 255), (124, 236, 248, 255), (255, 255, 255, 255)
    for y in range(1, 8):
        for x in range(1, 8):
            d = abs(x - 4) + abs(y - 4)
            if d <= 2:
                if x <= 4 and y <= 4:
                    px[x, y] = spec if (x == 4 and y == 3) else lit
                elif x <= 4:
                    px[x, y] = mid
                else:
                    px[x, y] = dark
    return add_outline(im)


def make_ore_armor() -> Image.Image:
    """30x30 heavy tungsten armored ore with riveted steel plates and hazard clamps."""
    size = 30
    im = Image.new("RGBA", (size, size), TRANSPARENT)
    px = im.load()
    cx = (size - 1) / 2.0
    cy = (size - 1) / 2.0
    dark = (46, 54, 66, 255)
    mid = (84, 96, 114, 255)
    hi = (138, 152, 174, 255)
    spec = (200, 214, 232, 255)
    seam = (20, 25, 34, 255)
    haz = (245, 184, 46, 255)
    for y in range(2, size - 2):
        for x in range(2, size - 2):
            dx, dy = x - cx, y - cy
            ax, ay = abs(dx), abs(dy)
            oct_d = max(ax, ay, (ax + ay) * 0.72)
            if oct_d > 11.8:
                continue
            light = (-dx - dy) / 18.0
            if oct_d > 10.2:
                col = spec if light > 0.1 else dark
            elif abs(ax - ay) < 2.2 and oct_d > 5.5:
                col = haz if ((x + y) // 2) % 2 == 0 else seam
            elif ax < 1.0 or ay < 1.0:
                col = seam
            else:
                col = hi if light > 0.15 else (mid if light > -0.25 else dark)
            px[x, y] = col
    # Center glowing tungsten core bolt
    for y in range(13, 17):
        for x in range(13, 17):
            px[x, y] = (124, 236, 248, 255) if (x < 15 and y < 15) else (34, 184, 207, 255)
    return add_outline(im)


def make_ore_volt() -> Image.Image:
    """28x28 high-voltage lightning crystal with electric-blue arcs."""
    rock_ramp = [(28, 34, 48, 255), (44, 54, 74, 255), (68, 84, 112, 255), (98, 120, 156, 255)]
    im = draw_asteroid_body(28, seed=63, radius_frac=0.31, ramp=rock_ramp, crater_color=(16, 20, 30, 255))
    dark = (37, 99, 235, 255)
    mid = (96, 165, 250, 255)
    lit = (186, 230, 253, 255)
    spec = (255, 255, 255, 255)
    for ang in (-2.3, -0.8, 0.7, 2.2, -1.55):
        draw_crystal_spire(im, 14, 14, ang, 11.5, 2.6, dark, mid, lit, spec)
    return add_outline(im)


def make_ore_brood() -> Image.Image:
    """34x34 emerald brood mother-rock with glowing crystal pods."""
    rock_ramp = [(24, 34, 32, 255), (38, 56, 52, 255), (58, 84, 76, 255), (86, 118, 108, 255)]
    im = draw_asteroid_body(34, seed=79, radius_frac=0.36, ramp=rock_ramp, crater_color=(14, 22, 20, 255))
    dark = (5, 150, 105, 255)
    mid = (52, 211, 153, 255)
    lit = (167, 243, 208, 255)
    spec = (240, 255, 248, 255)
    for bx, by, ang in ((12, 13, -2.1), (20, 13, -0.9), (16, 20, 1.5), (11, 21, 2.5), (22, 20, 0.4)):
        draw_crystal_spire(im, bx, by, ang, 8.5, 2.8, dark, mid, lit, spec)
    return add_outline(im)


def make_ore_fusion() -> Image.Image:
    """30x30 unstable amber-orange fusion core with steel containment rings."""
    size = 30
    im = Image.new("RGBA", (size, size), TRANSPARENT)
    px = im.load()
    cx = (size - 1) / 2.0
    cy = (size - 1) / 2.0
    for y in range(2, size - 2):
        for x in range(2, size - 2):
            dx, dy = x - cx, y - cy
            r = math.hypot(dx, dy)
            if r > 12.2:
                continue
            if r < 4.5:
                px[x, y] = (255, 252, 232, 255)
            elif r < 7.8:
                px[x, y] = (251, 191, 36, 255)
            elif r < 9.8:
                px[x, y] = (234, 88, 12, 255)
            else:
                # Outer containment frame
                if abs(dx) < 2.2 or abs(dy) < 2.2:
                    px[x, y] = (245, 184, 46, 255)
                else:
                    light = (-dx - dy) / 16.0
                    px[x, y] = (138, 152, 174, 255) if light > 0.1 else (62, 74, 92, 255)
    return add_outline(im)


def make_ore_shield() -> Image.Image:
    """32x32 violet-cyan shielded crystal cluster inside emitter frame."""
    rock_ramp = [(54, 48, 74, 255), (84, 74, 114, 255), (122, 110, 160, 255), (164, 150, 204, 255)]
    im = draw_asteroid_body(32, seed=88, radius_frac=0.33, ramp=rock_ramp, crater_color=(34, 28, 48, 255))
    dark = (147, 51, 234, 255)
    mid = (192, 132, 252, 255)
    lit = (233, 213, 255, 255)
    spec = (255, 255, 255, 255)
    for ang in (-2.0, -0.6, 0.8, 2.3):
        draw_crystal_spire(im, 16, 15, ang, 11.5, 3.2, dark, mid, lit, spec)
    return add_outline(im)


def make_drone_ram() -> Image.Image:
    """18x18 orange hazard-striped ramming interceptor drone."""
    size = 18
    im = Image.new("RGBA", (size, size), TRANSPARENT)
    px = im.load()
    cx = (size - 1) / 2.0
    cy = (size - 1) / 2.0
    for y in range(2, size - 2):
        for x in range(2, size - 2):
            dx, dy = x - cx, y - cy
            if abs(dx) + abs(dy) * 1.15 <= 6.8:
                if abs(dx) < 2.0 and dy < 0:
                    px[x, y] = (255, 240, 179, 255)
                elif ((x + y) // 2) % 2 == 0 and abs(dx) > 2.6:
                    px[x, y] = (245, 184, 46, 255)
                else:
                    px[x, y] = (234, 88, 12, 255) if (-dx - dy) > -1 else (154, 52, 18, 255)
    return add_outline(im)


def make_boss_drill() -> Image.Image:
    """54x54 Sector 1 Drill Mother-Rock: massive asteroid boulder with amber drill clamps & cyan crystal veins."""
    rock_ramp = [(42, 48, 58, 255), (66, 76, 92, 255), (96, 110, 132, 255), (138, 154, 178, 255)]
    im = draw_asteroid_body(54, seed=117, radius_frac=0.40, ramp=rock_ramp, crater_color=(24, 28, 36, 255))
    # Large crystal spires bursting out
    dark, mid, lit, spec = (14, 116, 144, 255), (34, 184, 207, 255), (124, 236, 248, 255), (240, 253, 255, 255)
    for ang in (-2.2, -0.7, 0.85, 2.35):
        draw_crystal_spire(im, 27, 27, ang, 21.0, 4.8, dark, mid, lit, spec)
    # Heavy amber-and-steel drill collar in center
    px = im.load()
    cx = cy = 26.5
    for y in range(14, 40):
        for x in range(14, 40):
            r = math.hypot(x - cx, y - cy)
            if 6.0 <= r <= 11.2:
                stripe = ((x + y) // 3) % 2
                px[x, y] = (245, 184, 46, 255) if stripe == 0 else (30, 36, 46, 255)
            elif r < 6.0:
                px[x, y] = (255, 248, 230, 255) if r < 2.6 else (255, 115, 142, 255)
    return add_outline(im)


def make_boss_storm() -> Image.Image:
    """54x54 Sector 2 MagStorm Generator: copper-and-steel magnetic coil ring with electric Tesla core."""
    size = 54
    im = Image.new("RGBA", (size, size), TRANSPARENT)
    px = im.load()
    cx = cy = (size - 1) / 2.0
    for y in range(2, size - 2):
        for x in range(2, size - 2):
            dx, dy = x - cx, y - cy
            r = math.hypot(dx, dy)
            ax, ay = abs(dx), abs(dy)
            if r > 23.5:
                continue
            light = (-dx - dy) / 34.0
            if r < 8.5:
                px[x, y] = (240, 252, 255, 255) if r < 3.8 else (124, 236, 248, 255) if r < 6.4 else (34, 184, 207, 255)
            elif r < 14.5:
                if ax < 2.6 or ay < 2.6:
                    px[x, y] = (180, 196, 218, 255) if light > 0 else (84, 96, 114, 255)
                else:
                    px[x, y] = (24, 30, 40, 255)
            elif r < 21.0:
                # Copper magnetic coil windings
                coil = int(math.atan2(dy, dx) * 10) % 2 == 0
                if ax < 3.5 or ay < 3.5:
                    px[x, y] = (252, 198, 56, 255) if light > -0.2 else (180, 83, 9, 255)
                else:
                    px[x, y] = (234, 128, 42, 255) if coil else (154, 68, 24, 255)
            else:
                px[x, y] = (188, 202, 222, 255) if light > 0.1 else (66, 78, 96, 255)
    return add_outline(im)


def make_boss_twin() -> Image.Image:
    """42x42 Sector 3 Twin Reactor unit: armored dual-vent emerald-and-crimson reactor."""
    size = 42
    im = Image.new("RGBA", (size, size), TRANSPARENT)
    px = im.load()
    cx = cy = (size - 1) / 2.0
    for y in range(2, size - 2):
        for x in range(2, size - 2):
            dx, dy = x - cx, y - cy
            ax, ay = abs(dx), abs(dy)
            oct_d = max(ax, ay, (ax + ay) * 0.72)
            if oct_d > 18.0:
                continue
            r = math.hypot(dx, dy)
            light = (-dx - dy) / 26.0
            if r < 6.8:
                px[x, y] = (255, 248, 250, 255) if r < 2.8 else (255, 115, 142, 255) if r < 5.0 else (225, 29, 72, 255)
            elif (ax < 2.6 and 9.5 < ay < 15.5) or (ay < 2.6 and 9.5 < ax < 15.5):
                px[x, y] = (167, 243, 208, 255) if (x + y) % 2 == 0 else (16, 185, 129, 255)
            elif abs(ax - ay) < 3.0 and 10.0 < r < 16.5:
                px[x, y] = (252, 198, 56, 255) if ((x + y) // 2) % 2 == 0 else (24, 28, 36, 255)
            elif oct_d > 15.8:
                px[x, y] = (196, 210, 228, 255) if light > 0.1 else (54, 64, 78, 255)
            else:
                px[x, y] = (130, 146, 168, 255) if light > 0.05 else (76, 88, 106, 255)
    return add_outline(im)


def make_bg_rock(size: int, seed: int) -> Image.Image:
    """Low-contrast desaturated distant background asteroid silhouette."""
    ramp = [
        (22, 24, 28, 255),
        (29, 32, 37, 255),
        (37, 41, 47, 255),
    ]
    return draw_asteroid_body(size, seed=seed, radius_frac=0.38, ramp=ramp, crater_color=(17, 19, 22, 255))


def make_hud_icon_crystal() -> Image.Image:
    im = Image.new("RGBA", (12, 12), TRANSPARENT)
    px = im.load()
    for y in range(1, 11):
        for x in range(1, 11):
            d = abs(x - 5.5) * 1.25 + abs(y - 5.5) * 0.85
            if d <= 4.3:
                if x < 6 and y < 6:
                    px[x, y] = (232, 253, 255, 255) if d < 2.2 else (124, 236, 248, 255)
                elif x < 6:
                    px[x, y] = (34, 184, 207, 255)
                else:
                    px[x, y] = (14, 116, 144, 255)
    return add_outline(im)


def make_hud_icon_clock() -> Image.Image:
    im = Image.new("RGBA", (12, 12), TRANSPARENT)
    d = ImageDraw.Draw(im)
    d.ellipse((2, 2, 9, 9), fill=(48, 59, 77, 255), outline=(154, 168, 189, 255))
    d.line((6, 6, 6, 3), fill=(245, 184, 46, 255))
    d.line((6, 6, 8, 6), fill=(255, 240, 179, 255))
    return add_outline(im)


def main() -> None:
    sprites: list[tuple[str, Image.Image]] = [
        ("ore_cyan_0", make_ore_cyan(0)),
        ("ore_cyan_1", make_ore_cyan(1)),
        ("ore_gold_0", make_ore_gold(0)),
        ("ore_gold_1", make_ore_gold(1)),
        ("ore_mini", make_ore_mini()),
        ("ore_armor", make_ore_armor()),
        ("ore_volt", make_ore_volt()),
        ("ore_brood", make_ore_brood()),
        ("ore_fusion", make_ore_fusion()),
        ("ore_shield", make_ore_shield()),
        ("boss_drill", make_boss_drill()),
        ("boss_storm", make_boss_storm()),
        ("boss_twin", make_boss_twin()),
        ("boss_reactor", make_boss_reactor()),
        ("drone_salvage", make_drone_salvage()),
        ("drone_ram", make_drone_ram()),
        ("collector_buoy", make_collector_buoy()),
        ("shard_cyan", make_shard(False)),
        ("shard_gold", make_shard(True)),
        ("bg_rock_lg", make_bg_rock(36, 71)),
        ("bg_rock_md", make_bg_rock(26, 83)),
        ("bg_rock_sm", make_bg_rock(18, 97)),
        ("icon_crystal", make_hud_icon_crystal()),
        ("icon_clock", make_hud_icon_clock()),
    ]

    pad = 2
    total_w = sum(im.width + pad for _, im in sprites) + pad
    max_h = max(im.height for _, im in sprites) + pad * 2
    atlas = Image.new("RGBA", (total_w, max_h), TRANSPARENT)

    rects: dict[str, tuple[int, int, int, int]] = {}
    cursor_x = pad
    for name, im in sprites:
        atlas.paste(im, (cursor_x, pad))
        rects[name] = (cursor_x, pad, im.width, im.height)
        cursor_x += im.width + pad

    OUT_PNG.parent.mkdir(parents=True, exist_ok=True)
    atlas.save(OUT_PNG)

    lines = [
        "// Auto-generated by games/mag-storm/tools/build_pixel_sprites.py",
        "import atlasUrl from './magstorm-atlas.png';",
        "",
        "export type MagStormSpriteId =",
        *[f"  | '{name}'" for name, _ in sprites],
        ";",
        "",
        "export interface SpriteRect {",
        "  readonly x: number;",
        "  readonly y: number;",
        "  readonly w: number;",
        "  readonly h: number;",
        "}",
        "",
        "export const MAGSTORM_ATLAS_URL: string = atlasUrl;",
        "",
        "export const MAGSTORM_SPRITES: Readonly<Record<MagStormSpriteId, SpriteRect>> = {",
    ]
    for name, (x, y, w, h) in rects.items():
        lines.append(f"  {name}: {{ x: {x}, y: {y}, w: {w}, h: {h} }},")
    lines.append("};")
    lines.append("")
    OUT_TS.write_text("\n".join(lines), encoding="utf8")
    print(f"Built {OUT_PNG} ({total_w}x{max_h}) with {len(sprites)} sprites.")


if __name__ == "__main__":
    main()

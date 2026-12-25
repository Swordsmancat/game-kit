#!/usr/bin/env python3
"""Pixel-level visual readability & dynamic contact-sheet auditor (Pillow only).

Modes:
  1. sprite        -- Real pixel inspection of 2D sprite PNGs (semi-transparent alpha fringe,
                      palette drift vs visual-bible.json, non-transparent bbox & semantic hitbox ratio).
  2. frame         -- Live frame audit consuming `frame.png` + `frame-meta.json` (Local Halo Contrast
                      per entity ROI, background saturation ceiling, solid/blank frame check, HUD occlusion).
  3. pixel-frame   -- Pixel grid, RGB budget and palette checks on a pure pixel frame or an HD pixel
                      base. Use frame with --pixel-base for the corresponding full composite.
  4. contact-sheet -- Stitches 2-5 event frames into a horizontal timestamped Contact Sheet PNG and
                      computes adjacent-frame ROI delta rates (catches static/no-anticipation or white flash).

Exit codes:
  0 = pass
  1 = one or more readability defects detected
"""
from __future__ import annotations

import argparse
import colorsys
import json
import math
import re
import sys
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw

from sprite_mode import SPRITE_MODES, sprite_mode

DEFAULT_HITBOX_RATIOS: dict[str, tuple[float, float]] = {
    "player_hurtbox": (0.40, 0.65),
    "player_attack_hitbox": (1.00, 1.25),
    "enemy_hurtbox": (0.90, 1.15),
    "solid_collider": (0.80, 1.00),
}


def hex_to_rgb(hex_str: str) -> tuple[int, int, int]:
    h = hex_str.strip().lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def rgb_luminance(r: int, g: int, b: int) -> float:
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255.0


def rgb_saturation(r: int, g: int, b: int) -> float:
    _, s, _ = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
    return s


def load_visual_bible(path: str | Path | None) -> dict[str, Any] | None:
    if not path:
        return None
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    return data if isinstance(data, dict) else {}


def _gates(bible: dict[str, Any]) -> dict[str, Any]:
    return bible.get("readability_gates", bible.get("readabilityGates", {}))


def extract_bible_palette(bible: dict[str, Any]) -> list[tuple[int, int, int]]:
    if "allColors" in bible:
        ramps = [bible["allColors"]]
    else:
        tokens = bible.get("palette_tokens")
        if not isinstance(tokens, dict):
            return []
        ramps = [token.get("hex") if isinstance(token, dict) else None for token in tokens.values()]
    colors = set()
    for ramp in ramps:
        if not isinstance(ramp, list) or not ramp:
            return []
        for color in ramp:
            if not isinstance(color, str) or not re.fullmatch(r"#[0-9a-fA-F]{6}", color):
                return []
            colors.add(hex_to_rgb(color))
    return sorted(colors)


def _off_palette(rgb: tuple[int, int, int], palette: list[tuple[int, int, int]]) -> bool:
    r, g, b = rgb
    return not any((r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2 <= 48 ** 2 for pr, pg, pb in palette)


def _missing_palette() -> dict[str, str]:
    return {"code": "INVALID_PALETTE", "message": "Expected nonempty palette_tokens or allColors with #RRGGBB entries"}


def clamp_bbox(bbox: dict[str, Any], width: int, height: int,
               sx: float = 1, sy: float = 1) -> tuple[int, int, int, int] | None:
    x, y = float(bbox.get("x", 0)), float(bbox.get("y", 0))
    x0, y0 = max(0, round(x * sx)), max(0, round(y * sy))
    x1 = min(width, round((x + float(bbox.get("width", 0))) * sx))
    y1 = min(height, round((y + float(bbox.get("height", 0))) * sy))
    if x1 <= x0 or y1 <= y0:
        return None
    return (x0, y0, x1, y1)


def boxes_intersect(a: tuple[int, int, int, int], b: tuple[int, int, int, int]) -> tuple[int, int, int, int] | None:
    ix0 = max(a[0], b[0])
    iy0 = max(a[1], b[1])
    ix1 = min(a[2], b[2])
    iy1 = min(a[3], b[3])
    if ix1 <= ix0 or iy1 <= iy0:
        return None
    return (ix0, iy0, ix1, iy1)


def audit_sprite(
    image_path: str | Path,
    bible: dict[str, Any] | None = None,
    anchor: list[float] | None = None,
    hitbox_role: str | None = None,
    hitbox_area_ratio: float | None = None,
    mode: str | None = None,
) -> dict[str, Any]:
    try:
        # Without a Bible, preserve the original standalone alpha-edge check.
        mode = "pixel" if bible is None and mode is None else sprite_mode(bible or {}, mode)
    except ValueError as exc:
        return {"ok": False, "mode": "sprite", "image": str(image_path),
                "issues": [{"code": "INVALID_SPRITE_MODE", "message": str(exc)}]}
    palette = extract_bible_palette(bible) if bible is not None else []
    if bible is not None and not palette:
        return {"ok": False, "mode": "sprite", "image": str(image_path), "issues": [_missing_palette()]}
    if mode == "smooth":
        palette = []  # Theme tokens are not a whitelist for painted pixels.
    bible = bible or {}
    gates = _gates(bible)
    max_fringe = float(gates.get("max_alpha_fringe_ratio", 0.08))
    max_drift = float(gates.get("max_palette_drift_ratio", 0.15))
    drift_by_color: dict[tuple[int, int, int], bool] = {}

    im = Image.open(image_path).convert("RGBA")
    w, h = im.size
    alpha = im.getchannel("A")
    bounds = alpha.getbbox()
    issues: list[dict[str, Any]] = []
    if bounds is None:
        issues.append({"code": "EMPTY_SPRITE", "message": "Sprite contains zero visible pixels"})
        return {"ok": False, "mode": "sprite", "image": str(image_path), "issues": issues}
    min_x, min_y, right, bottom = bounds
    histogram = alpha.histogram()
    visible = w * h - histogram[0]
    fringe_ratio = sum(histogram[1:250]) / visible
    drift = 0
    if palette:
        px = im.load()
        for y in range(min_y, bottom):
            for x in range(min_x, right):
                r, g, b, a = px[x, y]
                if a >= 128:
                    rgb = (r, g, b)
                    if rgb not in drift_by_color:
                        drift_by_color[rgb] = _off_palette(rgb, palette)
                    drift += drift_by_color[rgb]
    if mode == "pixel" and fringe_ratio > max_fringe:
        issues.append({
            "code": "ALPHA_FRINGE",
            "message": f"Semi-transparent fringe ratio {fringe_ratio:.3f} > max {max_fringe:.3f}",
            "actual": round(fringe_ratio, 4),
            "threshold": max_fringe,
        })

    drift_ratio = (drift / visible) if palette else 0.0
    if palette and drift_ratio > max_drift:
        issues.append({
            "code": "PALETTE_DRIFT",
            "message": f"Palette drift ratio {drift_ratio:.3f} > max {max_drift:.3f}",
            "actual": round(drift_ratio, 4),
            "threshold": max_drift,
        })

    bbox = {"x": min_x, "y": min_y, "width": right - min_x, "height": bottom - min_y}
    if anchor is not None and len(anchor) == 2:
        ax = anchor[0] * w
        ay = anchor[1] * h
        if not (min_x <= ax <= right and min_y <= ay <= bottom):
            issues.append({
                "code": "ANCHOR_OUTSIDE_CONTENT",
                "message": f"Normalized anchor {anchor} falls outside non-transparent bbox {bbox}",
            })

    if hitbox_role and hitbox_area_ratio is not None:
        ratios = bible.get("hitbox_ratios", bible.get("hitboxRatios", {}))
        bounds = ratios.get(hitbox_role, DEFAULT_HITBOX_RATIOS.get(hitbox_role))
        if bounds and len(bounds) == 2:
            lo, hi = float(bounds[0]), float(bounds[1])
            if not (lo <= hitbox_area_ratio <= hi):
                issues.append({
                    "code": "HITBOX_RATIO_OUT_OF_RANGE",
                    "message": f"Role '{hitbox_role}' ratio {hitbox_area_ratio:.3f} outside [{lo:.2f}, {hi:.2f}]",
                    "actual": hitbox_area_ratio,
                    "range": [lo, hi],
                })

    return {
        "ok": len(issues) == 0,
        "mode": "sprite",
        "image": str(image_path),
        "size": {"width": w, "height": h},
        "spriteMode": mode,
        "visiblePixels": visible,
        "alphaFringeRatio": round(fringe_ratio, 4) if mode == "pixel" else None,
        "paletteDriftRatio": round(drift_ratio, 4) if palette else None,
        "contentBBox": bbox,
        "issues": issues,
    }


def _pixel_bounds(viewport: list[int], w: int, h: int, issues: list[dict[str, Any]]) -> tuple[int, int, int, int] | None:
    x, y, width, height = viewport
    if min(x, y) < 0 or min(width, height) <= 0 or x + width > w or y + height > h:
        issues.append({"code": "INVALID_PIXEL_VIEWPORT", "message": "Pixel viewport must fit inside the screenshot"})
        return None
    return x, y, x + width, y + height


def audit_frame(
    image_path: str | Path,
    meta_path: str | Path,
    bible: dict[str, Any] | None = None,
    *,
    require_hud: bool = False,
    pixel_viewport: list[int] | None = None,
) -> dict[str, Any]:
    gates = _gates(bible or {})
    min_halo_contrast = float(gates.get("min_halo_contrast", 0.15))
    max_bg_saturation = float(gates.get("max_bg_saturation", 0.35))
    halo_pad = int(gates.get("halo_padding_px", 12))

    im = Image.open(image_path).convert("RGB")
    w, h = im.size
    px = im.load()
    meta = json.loads(Path(meta_path).read_text(encoding="utf-8"))
    issues: list[dict[str, Any]] = []
    # Metadata describes the whole page. The active rectangle is already in screenshot pixels.
    region = pixel_viewport or [0, 0, w, h]
    bounds = _pixel_bounds(region, w, h, issues)
    viewport = meta.get("viewport", {})
    vw, vh = viewport.get("width", 0), viewport.get("height", 0)
    if vw <= 0 or vh <= 0 or abs(w * vh - h * vw) > max(vw, vh):
        issues.append({"code": "FRAME_VIEWPORT_MISMATCH",
                       "message": f"Cannot map metadata viewport {vw}x{vh} onto screenshot {w}x{h}"})
    if bounds is None or issues:
        return {"ok": False, "mode": "frame", "image": str(image_path), "entities": [],
                "size": {"width": w, "height": h}, "issues": issues}
    sx, sy = w / vw, h / vh
    left, top, right, bottom = bounds

    # 1. Anchor both sampling grids to the content, independent of letterboxing.
    sample_x = range(left, right, max(1, (right - left) // 64))
    sample_y = range(top, bottom, max(1, (bottom - top) // 64))
    lums: list[float] = []
    for y in sample_y:
        for x in sample_x:
            r, g, b = px[x, y]
            lums.append(rgb_luminance(r, g, b))
    mean_lum = sum(lums) / max(1, len(lums))
    lum_var = sum((v - mean_lum) ** 2 for v in lums) / max(1, len(lums))
    lum_std = math.sqrt(lum_var)
    if lum_std < 0.01:
        issues.append({
            "code": "SOLID_OR_BLANK_FRAME",
            "message": f"Frame appears blank or solid-color (luminance std={lum_std:.4f})",
            "luminanceStd": round(lum_std, 4),
        })

    # Collect clamped HUD and foreground entity boxes
    hud_boxes: list[tuple[str, tuple[int, int, int, int]]] = []
    hud = meta.get("hud")
    for item in hud or []:
        box = clamp_bbox(item.get("bbox", {}), w, h, sx, sy)
        if box:
            hud_boxes.append((str(item.get("id", "hud")), box))
    if hud is None or (require_hud and not hud_boxes) or len(hud_boxes) != len(hud):
        issues.append({"code": "MISSING_HUD_ROI", "message": "Missing or invalid HUD boxes for this scene"})

    fg_roles = {"player", "enemy", "projectile", "pickup"}
    entity_results: list[dict[str, Any]] = []
    entity_boxes: list[tuple[str, str, tuple[int, int, int, int]]] = []
    for ent in meta.get("entities") or []:
        role = str(ent.get("role", "unknown"))
        if role not in fg_roles:
            continue
        box = clamp_bbox(ent.get("bbox", {}), w, h, sx, sy)
        eid = str(ent.get("id", role))
        if not box:
            issues.append({"code": "INVALID_ENTITY_ROI", "entityId": eid, "message": f"No visible bbox for {eid}"})
            continue
        box = boxes_intersect(box, bounds)
        if box is None:
            issues.append({"code": "ENTITY_OUTSIDE_PIXEL_VIEWPORT", "entityId": eid,
                           "message": f"Entity {eid} is outside the audited pixel viewport"})
            continue
        entity_boxes.append((eid, role, box))

        x0, y0, x1, y1 = box
        fg_lums: list[float] = []
        for y in range(y0, y1):
            for x in range(x0, x1):
                r, g, b = px[x, y]
                fg_lums.append(rgb_luminance(r, g, b))

        # Outer ring (halo_pad px around bbox, excluding inner bbox)
        hx0 = max(left, x0 - halo_pad)
        hy0 = max(top, y0 - halo_pad)
        hx1 = min(right, x1 + halo_pad)
        hy1 = min(bottom, y1 + halo_pad)
        ring_lums: list[float] = []
        ring_sats: list[float] = []
        for y in range(hy0, hy1):
            for x in range(hx0, hx1):
                if x0 <= x < x1 and y0 <= y < y1:
                    continue
                r, g, b = px[x, y]
                ring_lums.append(rgb_luminance(r, g, b))
                ring_sats.append(rgb_saturation(r, g, b))

        fg_mean = sum(fg_lums) / max(1, len(fg_lums))
        bg_mean = sum(ring_lums) / max(1, len(ring_lums)) if ring_lums else fg_mean
        contrast = abs(fg_mean - bg_mean)
        ring_sat = sum(ring_sats) / max(1, len(ring_sats)) if ring_sats else 0.0
        entity_results.append({
            "id": eid,
            "role": role,
            "bbox": {"x": x0, "y": y0, "width": x1 - x0, "height": y1 - y0},
            "fgLuminance": round(fg_mean, 4),
            "haloBgLuminance": round(bg_mean, 4),
            "localHaloContrast": round(contrast, 4),
            "haloBgSaturation": round(ring_sat, 4),
        })
        if contrast < min_halo_contrast:
            issues.append({
                "code": "LOW_HALO_CONTRAST",
                "entityId": eid,
                "role": role,
                "message": f"Entity '{eid}' ({role}) local halo contrast {contrast:.3f} < min {min_halo_contrast:.3f}",
                "actual": round(contrast, 4),
                "threshold": min_halo_contrast,
            })

    if not entity_boxes:
        issues.append({"code": "MISSING_ENTITY_ROI", "message": "No foreground entity boxes for contrast and occlusion checks"})

    # 2. Background saturation ceiling (sampled outside entity & HUD boxes)
    bg_sats: list[float] = []
    excluded = [b for _, b in hud_boxes] + [b for _, _, b in entity_boxes]
    for y in sample_y:
        for x in sample_x:
            if any(b[0] <= x < b[2] and b[1] <= y < b[3] for b in excluded):
                continue
            r, g, b = px[x, y]
            bg_sats.append(rgb_saturation(r, g, b))
    bg_mean_sat = sum(bg_sats) / len(bg_sats) if bg_sats else None
    if bg_mean_sat is None:
        issues.append({"code": "MISSING_BACKGROUND", "message": "No background samples outside foreground and HUD"})
    elif bg_mean_sat > max_bg_saturation:
        issues.append({
            "code": "HIGH_BG_SATURATION",
            "message": f"Background mean saturation {bg_mean_sat:.3f} > max {max_bg_saturation:.3f}",
            "actual": round(bg_mean_sat, 4),
            "threshold": max_bg_saturation,
        })

    # 3. Deterministic HUD-to-entity geometric occlusion check
    occlusions: list[dict[str, Any]] = []
    for hid, hbox in hud_boxes:
        for eid, role, ebox in entity_boxes:
            inter = boxes_intersect(hbox, ebox)
            if inter:
                inter_area = (inter[2] - inter[0]) * (inter[3] - inter[1])
                ent_area = max(1, (ebox[2] - ebox[0]) * (ebox[3] - ebox[1]))
                ratio = inter_area / ent_area
                if ratio >= 0.15:
                    occ = {"hudId": hid, "entityId": eid, "role": role, "occludedRatio": round(ratio, 4)}
                    occlusions.append(occ)
                    issues.append({
                        "code": "HUD_OCCLUSION",
                        "hudId": hid,
                        "entityId": eid,
                        "message": f"HUD '{hid}' occludes {ratio * 100:.1f}% of entity '{eid}' ({role})",
                        "occludedRatio": round(ratio, 4),
                    })

    return {
        "ok": len(issues) == 0,
        "mode": "frame",
        "image": str(image_path),
        "meta": str(meta_path),
        "size": {"width": w, "height": h},
        "pixelViewport": region,
        "luminanceStd": round(lum_std, 4),
        "bgMeanSaturation": round(bg_mean_sat, 4) if bg_mean_sat is not None else None,
        "hudBoxesChecked": len(hud_boxes),
        "entitiesChecked": len(entity_results),
        "entities": entity_results,
        "occlusions": occlusions,
        "issues": issues,
    }


def build_contact_sheet(
    frame_paths: list[str | Path],
    out_path: str | Path,
    labels: list[str] | None = None,
    roi: dict[str, Any] | None = None,
    min_change_threshold: float = 0.01,
    max_flash_threshold: float = 0.80,
) -> dict[str, Any]:
    if len(frame_paths) < 2:
        raise ValueError("Contact sheet requires at least 2 frames")
    imgs = [Image.open(p).convert("RGB") for p in frame_paths]
    w, h = imgs[0].size
    header_h = 24
    pad = 4
    sheet_w = len(imgs) * w + (len(imgs) - 1) * pad
    sheet_h = h + header_h
    sheet = Image.new("RGB", (sheet_w, sheet_h), (18, 20, 26))
    draw = ImageDraw.Draw(sheet)

    default_labels = [f"frame-{i}" for i in range(len(imgs))]
    use_labels = labels if labels and len(labels) == len(imgs) else default_labels

    for idx, im in enumerate(imgs):
        if im.size != (w, h):
            im = im.resize((w, h), Image.Resampling.NEAREST)
            imgs[idx] = im
        ox = idx * (w + pad)
        draw.text((ox + 6, 6), use_labels[idx], fill=(235, 240, 245))
        sheet.paste(im, (ox, header_h))

    out_file = Path(out_path)
    out_file.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_file)

    box = clamp_bbox(roi, w, h) if roi else (0, 0, w, h)
    assert box is not None
    x0, y0, x1, y1 = box
    transitions: list[dict[str, Any]] = []
    issues: list[dict[str, Any]] = []
    max_delta_seen = 0.0

    for i in range(len(imgs) - 1):
        p1 = imgs[i].load()
        p2 = imgs[i + 1].load()
        changed = 0
        total = 0
        lum_jump_pixels = 0
        for y in range(y0, y1):
            for x in range(x0, x1):
                r1, g1, b1 = p1[x, y]
                r2, g2, b2 = p2[x, y]
                total += 1
                diff = (abs(r1 - r2) + abs(g1 - g2) + abs(b1 - b2)) / (3.0 * 255.0)
                if diff >= 0.06:
                    changed += 1
                if rgb_luminance(r2, g2, b2) - rgb_luminance(r1, g1, b1) >= 0.55:
                    lum_jump_pixels += 1
        change_ratio = changed / max(1, total)
        flash_ratio = lum_jump_pixels / max(1, total)
        max_delta_seen = max(max_delta_seen, change_ratio)
        transitions.append({
            "from": use_labels[i],
            "to": use_labels[i + 1],
            "roiChangeRatio": round(change_ratio, 4),
            "brightFlashRatio": round(flash_ratio, 4),
        })
        if flash_ratio >= max_flash_threshold:
            issues.append({
                "code": "FULLSCREEN_FLASH",
                "from": use_labels[i],
                "to": use_labels[i + 1],
                "message": f"Blinding bright flash between {use_labels[i]} and {use_labels[i + 1]} ({flash_ratio * 100:.1f}% pixels)",
                "actual": round(flash_ratio, 4),
            })

    if max_delta_seen < min_change_threshold:
        issues.append({
            "code": "STATIC_SEQUENCE",
            "message": f"No visible anticipation/motion across sequence (max ROI delta={max_delta_seen:.4f} < {min_change_threshold:.4f})",
            "actual": round(max_delta_seen, 4),
        })

    return {
        "ok": len(issues) == 0,
        "mode": "contact-sheet",
        "output": str(out_file).replace("\\", "/"),
        "frameCount": len(imgs),
        "transitions": transitions,
        "issues": issues,
    }


def _grid_counts(im: Image.Image, scale: int) -> tuple[int, int]:
    """Count every grid cell at the declared origin, including sparse defects near the edges."""
    w, h = im.size
    px = im.load()
    active = split = 0
    for y in range(0, h, scale):
        for x in range(0, w, scale):
            color = px[x, y]
            if any(px[x + dx, y + dy] != color for dy in range(scale) for dx in range(1 if dy == 0 else 0, scale)):
                split += 1
                active += 1
            elif (x + scale < w and px[x + scale, y] != color) or (y + scale < h and px[x, y + scale] != color):
                active += 1
    return active, split


def audit_pixel_frame(
    image_path: str | Path,
    bible: dict[str, Any] | None = None,
    *,
    pixel_scale: int,
    pixel_viewport: list[int] | None = None,
    max_mixel_ratio: float = 0.0,
    max_unique_colors: int | None = None,
    max_palette_drift: float | None = None,
    frame: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Check only the declared pixel surface. Entity boxes use full screenshot coordinates."""
    palette = extract_bible_palette(bible) if bible is not None else []
    if max_unique_colors is None:
        max_unique_colors = max(256, len(palette))
    if max_palette_drift is None:
        max_palette_drift = float(_gates(bible or {}).get("max_palette_drift_ratio", 0.15))
    issues: list[dict[str, Any]] = []
    report: dict[str, Any] = {
        "ok": False, "mode": "pixel-frame", "image": str(image_path), "issues": issues,
        "pixelScale": pixel_scale, "gridChecked": False, "mixelEdgeRatio": None,
        "paletteDriftRatio": None, "entityPaletteDrift": [],
    }
    if bible is not None and not palette:
        issues.append(_missing_palette())
    if not Path(image_path).is_file():
        issues.append({"code": "MISSING_PIXEL_IMAGE", "message": f"Missing pixel surface: {image_path}"})
        return report
    im = Image.open(image_path).convert("RGB")
    w, h = im.size
    report["size"] = {"width": w, "height": h}
    if frame is not None and report["size"] != frame["size"]:
        issues.append({"code": "PIXEL_BASE_SIZE_MISMATCH", "message": "Pixel base and composite must have identical dimensions"})
        return report
    region = pixel_viewport or [0, 0, w, h]
    report["pixelViewport"] = region
    bounds = _pixel_bounds(region, w, h, issues)
    if bounds is None:
        return report
    _, _, width, height = region
    if pixel_scale < 1 or width % pixel_scale or height % pixel_scale:
        issues.append({"code": "INVALID_PIXEL_SCALE", "message": "Pixel viewport must contain whole cells at the declared scale"})
        return report
    surface = im.crop(bounds) if pixel_viewport else im
    cap = max(4096, max_unique_colors + 1)
    histogram = surface.getcolors(maxcolors=cap)
    unique = len(histogram) if histogram is not None else cap
    report.update(uniqueColors=unique, uniqueColorsCapped=histogram is None)
    if unique == 1:
        issues.append({"code": "SOLID_OR_BLANK_FRAME", "message": "Pixel surface has only one RGB color"})
    if unique > max_unique_colors:
        issues.append({"code": "FRAME_COLOR_LIMIT", "message": f"Pixel surface exceeds the RGB color budget of {max_unique_colors}",
                       "actual": unique, "capped": histogram is None, "threshold": max_unique_colors})

    if pixel_scale > 1 and unique > 1:
        active, split = _grid_counts(surface, pixel_scale)
        ratio = split / active
        report.update(gridChecked=True, activeEdgeBlocks=active, splitEdgeBlocks=split, mixelEdgeRatio=round(ratio, 6))
        if ratio > max_mixel_ratio:
            issues.append({"code": "MIXEL_GRID_VIOLATION", "message": f"{split} of {active} active grid cells contain different colors",
                           "actual": ratio, "threshold": max_mixel_ratio})

    if palette:
        # A small projectile can be entirely off-palette while the frame average barely changes.
        cache: dict[tuple[int, int, int], bool] = {}

        def drift(region: Image.Image, colors: list | None) -> float:
            if colors is None:
                # RGB budget already exceeded. Bound the number of distance calculations on photos.
                region = region.resize((min(128, region.width), min(96, region.height)), Image.Resampling.NEAREST)
                colors = region.getcolors(maxcolors=region.width * region.height)
            count = 0
            for n, rgb in colors:
                if rgb not in cache:
                    cache[rgb] = _off_palette(rgb, palette)
                if cache[rgb]:
                    count += n
            return count / (region.width * region.height)

        ratio = drift(surface, histogram)
        report.update(paletteDriftRatio=round(ratio, 6), paletteSampled=histogram is None)
        if ratio > max_palette_drift:
            issues.append({"code": "FRAME_PALETTE_DRIFT", "message": f"Pixel surface palette drift {ratio:.1%} exceeds {max_palette_drift:.1%}",
                           "actual": ratio, "threshold": max_palette_drift})
        if frame is not None:
            for ent in frame["entities"]:
                box = clamp_bbox(ent["bbox"], w, h)
                if boxes_intersect(box, bounds) != box:
                    issues.append({"code": "ENTITY_OUTSIDE_PIXEL_VIEWPORT", "entityId": ent["id"],
                                   "message": f"Entity {ent['id']} is outside the audited pixel viewport"})
                    continue
                region = im.crop(box)
                ratio = drift(region, region.getcolors(maxcolors=cap))
                report["entityPaletteDrift"].append({"id": ent["id"], "ratio": round(ratio, 6)})
                if ratio > max_palette_drift:
                    issues.append({"code": "ENTITY_PALETTE_DRIFT", "entityId": ent["id"],
                                   "message": f"Entity {ent['id']} palette drift {ratio:.1%} exceeds {max_palette_drift:.1%}",
                                   "actual": ratio, "threshold": max_palette_drift})
    report["ok"] = not issues
    return report


def main() -> int:
    parser = argparse.ArgumentParser(description="Pixel-level visual readability and contact-sheet auditor.")
    parser.add_argument("--mode", required=True, choices=["sprite", "frame", "pixel-frame", "contact-sheet"])
    parser.add_argument("--sprite-mode", choices=SPRITE_MODES, help="Override sprite processing for mixed-media assets")
    parser.add_argument("--image", help="Sprite or frame PNG path")
    parser.add_argument("--meta", help="frame-meta.json path for --mode frame")
    parser.add_argument("--bible", help="Source visual-bible.json or compiled.palette.json")
    parser.add_argument("--require-hud", action="store_true", help="Require visible HUD boxes in frame metadata")
    parser.add_argument("--pixel-base", help="Same-size pixel base PNG for HD-Pixel --mode frame")
    parser.add_argument("--pixel-scale", type=int, help="Actual screenshot pixels per logical pixel (1 = native, no grid test)")
    parser.add_argument("--pixel-viewport", type=int, nargs=4, metavar=("X", "Y", "W", "H"), help="Active frame rectangle in screenshot pixels, excluding letterboxing")
    parser.add_argument("--max-mixel-ratio", type=float, default=0, help="Maximum split-cell ratio among active edges")
    parser.add_argument("--max-unique-colors", type=int, help="RGB budget (default: larger of 256 or palette size)")
    parser.add_argument("--max-palette-drift", type=float, help="Override the palette drift ratio on pixel surfaces")
    parser.add_argument("--anchor", help="Optional comma-separated normalized anchor e.g. 0.5,0.9")
    parser.add_argument("--hitbox-role", help="Optional semantic hitbox role for sprite check")
    parser.add_argument("--hitbox-ratio", type=float, help="Optional hitbox/visual area ratio")
    parser.add_argument("--frames", nargs="+", help="2-5 frame PNG paths for --mode contact-sheet")
    parser.add_argument("--labels", help="Optional comma-separated labels e.g. t-300ms,t-150ms,t0,t+100ms,t+250ms")
    parser.add_argument("--roi", help="Optional x,y,w,h ROI for contact-sheet delta analysis")
    parser.add_argument("--out", help="Output PNG path for --mode contact-sheet")
    args = parser.parse_args()

    if args.sprite_mode and args.mode != "sprite":
        parser.error("--sprite-mode requires --mode sprite")
    if (args.pixel_base or args.require_hud) and args.mode != "frame":
        parser.error("--pixel-base and --require-hud require --mode frame")
    if (args.mode == "pixel-frame" or args.pixel_base) and args.pixel_scale is None:
        parser.error("Specify --pixel-scale using actual screenshot pixels per logical pixel")
    if (args.pixel_scale is not None or args.pixel_viewport) and args.mode not in ("frame", "pixel-frame"):
        parser.error("--pixel-scale and --pixel-viewport require --mode frame or pixel-frame")
    bible = load_visual_bible(args.bible)
    if args.mode == "sprite":
        if not args.image:
            parser.error("--mode sprite requires --image")
        anchor = [float(x) for x in args.anchor.split(",")] if args.anchor else None
        report = audit_sprite(args.image, bible, anchor, args.hitbox_role, args.hitbox_ratio, args.sprite_mode)
    elif args.mode in ("frame", "pixel-frame"):
        if not args.image or (args.mode == "frame" and not args.meta):
            parser.error("Frame audits need --image and --mode frame also needs --meta")
        frame = None
        if args.mode == "frame":
            frame = audit_frame(args.image, args.meta, bible, require_hud=args.require_hud, pixel_viewport=args.pixel_viewport)
        if args.pixel_scale is not None and (frame is None or "pixelViewport" in frame):
            pixels = audit_pixel_frame(
                args.pixel_base or args.image, bible, frame=frame,
                pixel_scale=args.pixel_scale, pixel_viewport=args.pixel_viewport,
                max_mixel_ratio=args.max_mixel_ratio, max_unique_colors=args.max_unique_colors,
                max_palette_drift=args.max_palette_drift,
            )
            if frame is not None:
                frame["pixelFrame"] = pixels
                frame["issues"].extend(pixels["issues"])
                frame["ok"] = not frame["issues"]
            report = frame or pixels
        else:
            report = frame
    else:
        if not args.frames or not args.out:
            parser.error("--mode contact-sheet requires --frames and --out")
        labels = [s.strip() for s in args.labels.split(",")] if args.labels else None
        roi = None
        if args.roi:
            rx, ry, rw, rh = [int(v.strip()) for v in args.roi.split(",")]
            roi = {"x": rx, "y": ry, "width": rw, "height": rh}
        report = build_contact_sheet(args.frames, args.out, labels, roi)

    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""Pixel-level visual readability & dynamic contact-sheet auditor (Pillow only).

Modes:
  1. sprite        -- Real pixel inspection of 2D sprite PNGs (semi-transparent alpha fringe,
                      palette drift vs visual-bible.json, non-transparent bbox & semantic hitbox ratio).
  2. frame         -- Live frame audit consuming `frame.png` + `frame-meta.json` (Local Halo Contrast
                      per entity ROI, background saturation ceiling, solid/blank frame check, HUD occlusion).
  3. pixel-frame   -- Live composite pixel-art purity audit (enforces single integer pixel grid / zero
                      mixels, detects smooth vector/system-font anti-aliasing leaks, and enforces single
                      master `visual-bible.json` palette lock across the entire composed screen).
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
import sys
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw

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


def load_visual_bible(path: str | Path | None) -> dict[str, Any]:
    if not path:
        return {}
    return json.loads(Path(path).read_text(encoding="utf-8"))


def extract_bible_palette(bible: dict[str, Any]) -> list[tuple[int, int, int]]:
    colors: list[tuple[int, int, int]] = []
    for token in bible.get("palette_tokens", {}).values():
        if isinstance(token, dict):
            for h in token.get("hex", []):
                if isinstance(h, str) and len(h.lstrip("#")) == 6:
                    colors.append(hex_to_rgb(h))
    return colors


def clamp_bbox(bbox: dict[str, Any], width: int, height: int) -> tuple[int, int, int, int] | None:
    x0 = max(0, int(round(float(bbox.get("x", 0)))))
    y0 = max(0, int(round(float(bbox.get("y", 0)))))
    w = int(round(float(bbox.get("width", 0))))
    h = int(round(float(bbox.get("height", 0))))
    x1 = min(width, x0 + max(0, w))
    y1 = min(height, y0 + max(0, h))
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
) -> dict[str, Any]:
    bible = bible or {}
    gates = bible.get("readability_gates", {})
    max_fringe = float(gates.get("max_alpha_fringe_ratio", 0.08))
    max_drift = float(gates.get("max_palette_drift_ratio", 0.15))
    palette = extract_bible_palette(bible)

    im = Image.open(image_path).convert("RGBA")
    w, h = im.size
    px = im.load()

    opaque = 0
    semi = 0
    drift = 0
    min_x, min_y, max_x, max_y = w, h, -1, -1
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if 0 < a < 250:
                semi += 1
            else:
                opaque += 1
            if x < min_x:
                min_x = x
            if y < min_y:
                min_y = y
            if x > max_x:
                max_x = x
            if y > max_y:
                max_y = y
            if palette and a >= 128:
                min_dist = min((r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2 for pr, pg, pb in palette)
                if math.sqrt(min_dist) > 48.0:
                    drift += 1

    visible = opaque + semi
    issues: list[dict[str, Any]] = []
    if visible == 0:
        issues.append({"code": "EMPTY_SPRITE", "message": "Sprite contains zero visible pixels"})
        return {"ok": False, "mode": "sprite", "image": str(image_path), "issues": issues}

    fringe_ratio = semi / visible
    if fringe_ratio > max_fringe:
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

    bbox = {"x": min_x, "y": min_y, "width": max_x - min_x + 1, "height": max_y - min_y + 1}
    if anchor is not None and len(anchor) == 2:
        ax = anchor[0] * w
        ay = anchor[1] * h
        if not (min_x <= ax <= max_x + 1 and min_y <= ay <= max_y + 1):
            issues.append({
                "code": "ANCHOR_OUTSIDE_CONTENT",
                "message": f"Normalized anchor {anchor} falls outside non-transparent bbox {bbox}",
            })

    if hitbox_role and hitbox_area_ratio is not None:
        ratios = bible.get("hitbox_ratios", {})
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
        "visiblePixels": visible,
        "alphaFringeRatio": round(fringe_ratio, 4),
        "paletteDriftRatio": round(drift_ratio, 4) if palette else None,
        "contentBBox": bbox,
        "issues": issues,
    }


def audit_frame(
    image_path: str | Path,
    meta_path: str | Path,
    bible: dict[str, Any] | None = None,
) -> dict[str, Any]:
    bible = bible or {}
    gates = bible.get("readability_gates", {})
    min_halo_contrast = float(gates.get("min_halo_contrast", 0.15))
    max_bg_saturation = float(gates.get("max_bg_saturation", 0.35))
    halo_pad = int(gates.get("halo_padding_px", 12))

    im = Image.open(image_path).convert("RGB")
    w, h = im.size
    px = im.load()
    meta = json.loads(Path(meta_path).read_text(encoding="utf-8"))

    issues: list[dict[str, Any]] = []

    # 1. Blank / solid-screen detection via strided sampling
    stride_x = max(1, w // 64)
    stride_y = max(1, h // 64)
    lums: list[float] = []
    sats: list[float] = []
    for y in range(0, h, stride_y):
        for x in range(0, w, stride_x):
            r, g, b = px[x, y]
            lums.append(rgb_luminance(r, g, b))
            sats.append(rgb_saturation(r, g, b))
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
    for item in meta.get("hud", []):
        box = clamp_bbox(item.get("bbox", {}), w, h)
        if box:
            hud_boxes.append((str(item.get("id", "hud")), box))

    fg_roles = {"player", "enemy", "projectile", "pickup"}
    entity_results: list[dict[str, Any]] = []
    entity_boxes: list[tuple[str, str, tuple[int, int, int, int]]] = []
    for ent in meta.get("entities", []):
        role = str(ent.get("role", "unknown"))
        if role not in fg_roles:
            continue
        box = clamp_bbox(ent.get("bbox", {}), w, h)
        if not box:
            continue
        eid = str(ent.get("id", role))
        entity_boxes.append((eid, role, box))

        x0, y0, x1, y1 = box
        fg_lums: list[float] = []
        for y in range(y0, y1):
            for x in range(x0, x1):
                r, g, b = px[x, y]
                fg_lums.append(rgb_luminance(r, g, b))

        # Outer ring (halo_pad px around bbox, excluding inner bbox)
        hx0 = max(0, x0 - halo_pad)
        hy0 = max(0, y0 - halo_pad)
        hx1 = min(w, x1 + halo_pad)
        hy1 = min(h, y1 + halo_pad)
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

    # 2. Background saturation ceiling (sampled outside entity & HUD boxes)
    bg_sats: list[float] = []
    excluded = [b for _, b in hud_boxes] + [b for _, _, b in entity_boxes]
    for y in range(0, h, stride_y):
        for x in range(0, w, stride_x):
            if any(b[0] <= x < b[2] and b[1] <= y < b[3] for b in excluded):
                continue
            r, g, b = px[x, y]
            bg_sats.append(rgb_saturation(r, g, b))
    bg_mean_sat = sum(bg_sats) / len(bg_sats) if bg_sats else (sum(sats) / max(1, len(sats)))
    if bg_mean_sat > max_bg_saturation:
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
        "luminanceStd": round(lum_std, 4),
        "bgMeanSaturation": round(bg_mean_sat, 4),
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


def audit_pixel_frame(
    image_path: str | Path,
    bible: dict[str, Any] | None = None,
    pixel_scale: int = 2,
    max_mixel_ratio: float = 0.04,
    max_unique_colors: int = 256,
    max_palette_drift: float | None = None,
) -> dict[str, Any]:
    """Composite pixel-art purity gate for live rendered frames (catches mixels, smooth fonts/vectors, palette split)."""
    bible = bible or {}
    gates = bible.get("readability_gates", {})
    drift_limit = float(max_palette_drift if max_palette_drift is not None else gates.get("max_palette_drift_ratio", 0.15))
    palette = extract_bible_palette(bible)

    im = Image.open(image_path).convert("RGB")
    w, h = im.size
    px = im.load()
    issues: list[dict[str, Any]] = []

    # 1. Unique exact RGB count (catches smooth browser fonts, smooth Canvas radial gradients, and unquantized JPEGs)
    color_cap = max(4096, max_unique_colors + 64)
    color_hist = im.getcolors(maxcolors=color_cap)
    unique_colors = len(color_hist) if color_hist is not None else color_cap
    color_overflow = color_hist is None or unique_colors > max_unique_colors
    if color_overflow:
        issues.append({
            "code": "SMOOTH_GRADIENT_OR_FONT_LEAK",
            "message": (
                f"Composite pixel frame has {unique_colors}{'+' if color_hist is None else ''} unique RGB colors "
                f"(limit {max_unique_colors}) — indicates smooth anti-aliased system fonts, smooth vector gradients, "
                f"or unquantized per-sprite palettes."
            ),
            "actual": unique_colors,
            "capped": color_hist is None,
            "threshold": max_unique_colors,
        })

    # 2. Integer Pixel Grid / Mixel Density Check (finds best phase offset ox, oy in [0..scale-1] to support letterboxing)
    mixel_edge_ratio = 0.0
    best_offset = [0, 0]
    active_blocks = 0
    split_blocks = 0
    if pixel_scale >= 2 and w >= pixel_scale * 4 and h >= pixel_scale * 4:
        s = pixel_scale
        best_ratio = 2.0
        for oy in range(s):
            for ox in range(s):
                cols = (w - ox) // s
                rows = (h - oy) // s
                step_c = max(1, cols // 180)
                step_r = max(1, rows // 120)
                cur_active = 0
                cur_split = 0
                for br in range(0, rows, step_r):
                    y0 = oy + br * s
                    for bc in range(0, cols, step_c):
                        x0 = ox + bc * s
                        c0 = px[x0, y0]
                        is_split = False
                        for dy in range(s):
                            for dx in range(s):
                                if dx == 0 and dy == 0:
                                    continue
                                if px[x0 + dx, y0 + dy] != c0:
                                    is_split = True
                                    break
                            if is_split:
                                break
                        # Count block as active if it splits internally OR differs from right/bottom macro-pixel neighbor
                        has_neighbor_edge = is_split
                        if not has_neighbor_edge and bc + 1 < cols and px[x0 + s, y0] != c0:
                            has_neighbor_edge = True
                        if not has_neighbor_edge and br + 1 < rows and px[x0, y0 + s] != c0:
                            has_neighbor_edge = True
                        if has_neighbor_edge:
                            cur_active += 1
                            if is_split:
                                cur_split += 1
                ratio = (cur_split / cur_active) if cur_active > 0 else 0.0
                if ratio < best_ratio:
                    best_ratio = ratio
                    best_offset = [ox, oy]
                    active_blocks = cur_active
                    split_blocks = cur_split
        mixel_edge_ratio = best_ratio if active_blocks > 0 else 0.0
        if active_blocks > 0 and mixel_edge_ratio > max_mixel_ratio:
            issues.append({
                "code": "MIXEL_GRID_VIOLATION",
                "message": (
                    f"{mixel_edge_ratio * 100:.1f}% of edge-active {s}x{s} macro-pixels split internally "
                    f"(limit {max_mixel_ratio * 100:.1f}%) — mixed pixel densities (mixels), non-integer scaling, "
                    f"or 1x smooth UI/vectors drawn over a {s}x pixel canvas."
                ),
                "pixelScale": s,
                "bestGridOffset": best_offset,
                "activeBlocks": active_blocks,
                "splitBlocks": split_blocks,
                "actual": round(mixel_edge_ratio, 4),
                "threshold": max_mixel_ratio,
            })

    # 3. Master Palette Lock across the full composite frame (catches per-sprite MEDIANCUT & style-clashing stitched assets)
    drift_ratio: float | None = None
    if palette:
        stride_x = max(1, w // 128)
        stride_y = max(1, h // 96)
        sampled = 0
        drifted = 0
        for y in range(0, h, stride_y):
            for x in range(0, w, stride_x):
                r, g, b = px[x, y]
                sampled += 1
                min_dist = min((r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2 for pr, pg, pb in palette)
                if math.sqrt(min_dist) > 48.0:
                    drifted += 1
        drift_ratio = drifted / max(1, sampled)
        if drift_ratio > drift_limit:
            issues.append({
                "code": "FRAME_PALETTE_DRIFT",
                "message": (
                    f"Composite frame palette drift {drift_ratio * 100:.1f}% > max {drift_limit * 100:.1f}% vs "
                    f"visual-bible.json — sprites/backgrounds were not locked to the single master palette."
                ),
                "actual": round(drift_ratio, 4),
                "threshold": drift_limit,
            })

    return {
        "ok": len(issues) == 0,
        "mode": "pixel-frame",
        "image": str(image_path),
        "size": {"width": w, "height": h},
        "pixelScale": pixel_scale,
        "bestGridOffset": best_offset,
        "uniqueColors": unique_colors,
        "uniqueColorsCapped": color_hist is None,
        "mixelEdgeRatio": round(mixel_edge_ratio, 4),
        "activeEdgeBlocks": active_blocks,
        "splitEdgeBlocks": split_blocks,
        "paletteDriftRatio": round(drift_ratio, 4) if drift_ratio is not None else None,
        "issues": issues,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Pixel-level visual readability and contact-sheet auditor.")
    parser.add_argument("--mode", required=True, choices=["sprite", "frame", "pixel-frame", "contact-sheet"])
    parser.add_argument("--image", help="Sprite or frame PNG path")
    parser.add_argument("--meta", help="frame-meta.json path for --mode frame")
    parser.add_argument("--bible", help="Optional visual-bible.json path")
    parser.add_argument("--pixel-scale", type=int, default=2, help="Expected integer pixel scale for --mode pixel-frame (default 2)")
    parser.add_argument("--max-mixel-ratio", type=float, default=0.04, help="Max allowed split-block edge ratio for --mode pixel-frame")
    parser.add_argument("--max-unique-colors", type=int, default=256, help="Max allowed unique RGB colors for --mode pixel-frame")
    parser.add_argument("--max-palette-drift", type=float, default=None, help="Override max palette drift ratio for --mode pixel-frame")
    parser.add_argument("--anchor", help="Optional comma-separated normalized anchor e.g. 0.5,0.9")
    parser.add_argument("--hitbox-role", help="Optional semantic hitbox role for sprite check")
    parser.add_argument("--hitbox-ratio", type=float, help="Optional hitbox/visual area ratio")
    parser.add_argument("--frames", nargs="+", help="2-5 frame PNG paths for --mode contact-sheet")
    parser.add_argument("--labels", help="Optional comma-separated labels e.g. t-300ms,t-150ms,t0,t+100ms,t+250ms")
    parser.add_argument("--roi", help="Optional x,y,w,h ROI for contact-sheet delta analysis")
    parser.add_argument("--out", help="Output PNG path for --mode contact-sheet")
    args = parser.parse_args()

    bible = load_visual_bible(args.bible)
    if args.mode == "sprite":
        if not args.image:
            parser.error("--mode sprite requires --image")
        anchor = [float(x) for x in args.anchor.split(",")] if args.anchor else None
        report = audit_sprite(args.image, bible, anchor, args.hitbox_role, args.hitbox_ratio)
    elif args.mode == "frame":
        if not args.image or not args.meta:
            parser.error("--mode frame requires --image and --meta")
        report = audit_frame(args.image, args.meta, bible)
    elif args.mode == "pixel-frame":
        if not args.image:
            parser.error("--mode pixel-frame requires --image")
        report = audit_pixel_frame(
            args.image,
            bible,
            pixel_scale=args.pixel_scale,
            max_mixel_ratio=args.max_mixel_ratio,
            max_unique_colors=args.max_unique_colors,
            max_palette_drift=args.max_palette_drift,
        )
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

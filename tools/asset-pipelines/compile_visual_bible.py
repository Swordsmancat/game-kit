#!/usr/bin/env python3
"""Visual Bible Single-Source-of-Truth compiler (v1 & v2 compatible).

Compiles one `visual-bible.json` into:
  1. CSS Custom Properties (`theme.tokens.css`) for DOM / `@game-kit/plugin-ui-kit`
  2. TypeScript constants (`themeTokens.ts`) for PixiJS / Canvas / particles / lighting
  3. Compiled palette JSON (`compiled.palette.json`) for `build_indexed_atlas.py` & `unify_2d_assets.py`

Usage:
  python tools/asset-pipelines/compile_visual_bible.py \
    --bible tools/asset-pipelines/presets/tabletop-print-card/visual-bible.json \
    --out-css src/ui/theme.tokens.css \
    --out-ts src/visual/themeTokens.ts \
    --out-palette art/compiled.palette.json
"""
from __future__ import annotations

import argparse
import base64
import json
import re
from io import BytesIO
from pathlib import Path
from typing import Any

from sprite_mode import sprite_mode

HEX_RE = re.compile(r"^#[0-9A-Fa-f]{6}$")
CSS_SIDES = ("top", "right", "bottom", "left")


def sanitize_css_token(name: str) -> str:
    return re.sub(r"[^a-zA-Z0-9_-]+", "-", name).strip("-").lower() or "token"


def hex_to_int(hex_str: str) -> int:
    if not HEX_RE.match(hex_str):
        raise ValueError(f"Invalid hex color: {hex_str!r}")
    return int(hex_str[1:], 16)


def validate_bible(bible: dict[str, Any]) -> list[str]:
    issues: list[str] = []
    try:
        sprite_mode(bible)
    except ValueError as exc:
        issues.append(str(exc))
    ver = bible.get("formatVersion")
    if ver not in (1, 2):
        issues.append(f"formatVersion must be 1 or 2, got {ver!r}")
    tokens = bible.get("palette_tokens")
    if not isinstance(tokens, dict) or len(tokens) == 0:
        issues.append("palette_tokens must be a non-empty object")
        return issues

    for name, spec in tokens.items():
        if not isinstance(spec, dict):
            issues.append(f"palette_tokens.{name} must be an object")
            continue
        hexes = spec.get("hex", [])
        if not isinstance(hexes, list) or len(hexes) == 0:
            issues.append(f"palette_tokens.{name}.hex must be a non-empty list")
            continue
        for h in hexes:
            if not isinstance(h, str) or not HEX_RE.match(h):
                issues.append(f"palette_tokens.{name} has invalid hex {h!r}")

    chrome = bible.get("ui_chrome", {})
    if not isinstance(chrome, dict):
        issues.append("ui_chrome must be an object")
    else:
        for ref_key in (
            "surface_token",
            "surface_alt_token",
            "border_token",
            "ink_token",
            "accent_token",
            "alert_token",
        ):
            ref = chrome.get(ref_key)
            if ref is not None and ref not in tokens:
                issues.append(f"ui_chrome.{ref_key} references unknown palette token {ref!r}")
        if "frame_scale" in chrome:
            scale = chrome["frame_scale"]
            if type(scale) is not int or scale < 1 or scale > 8:
                issues.append("ui_chrome.frame_scale must be an integer between 1 and 8")
            elif chrome.get("style") != "pixel-9slice":
                issues.append("ui_chrome.frame_scale requires ui_chrome.style == 'pixel-9slice'")

    typo = bible.get("typography", {})
    if not isinstance(typo, dict) or not isinstance(typo.get("scale", {}), dict):
        issues.append("typography and typography.scale must be objects")
    else:
        if "font_grid_px" in typo:
            grid = typo["font_grid_px"]
            if type(grid) is not int or grid <= 0:
                issues.append("typography.font_grid_px must be a positive integer")
            else:
                for name, size in typo.get("scale", {}).items():
                    if type(size) is not int or size <= 0 or size % grid:
                        issues.append(f"typography.scale.{name} must be a positive multiple of {grid}px")
        if "font_faces" in typo:
            faces = typo["font_faces"]
            if not isinstance(faces, list):
                issues.append("typography.font_faces must be an array")
            else:
                for idx, face in enumerate(faces):
                    if not isinstance(face, dict):
                        issues.append(f"typography.font_faces[{idx}] must be an object")
                        continue
                    fam = face.get("family")
                    src = face.get("src")
                    if not isinstance(fam, str) or not fam.strip():
                        issues.append(f"typography.font_faces[{idx}].family must be a non-empty string")
                    if (
                        not isinstance(src, str)
                        or not src.strip()
                        or ":" in src
                        or "\\" in src
                        or ".." in Path(src).parts
                    ):
                        issues.append(f"typography.font_faces[{idx}].src must be a safe relative or root-relative URL")

    layers = bible.get("layers_60_30_10")
    if isinstance(layers, dict):
        for group_key in ("background_60", "foreground_30", "accent_alert_10"):
            refs = layers.get(group_key, [])
            if isinstance(refs, list):
                for ref in refs:
                    if ref not in tokens:
                        issues.append(f"layers_60_30_10.{group_key} references unknown palette token {ref!r}")

    atmo = bible.get("atmosphere")
    if isinstance(atmo, dict):
        for hex_key in ("ambient_hex", "tint_hex", "vignette_hex", "contact_shadow_hex"):
            val = atmo.get(hex_key)
            if val is not None and (not isinstance(val, str) or not HEX_RE.match(val)):
                issues.append(f"atmosphere.{hex_key} has invalid hex {val!r}")

    return issues


def load_frame(chrome: dict[str, Any], base: Path) -> str | None:
    if "slice_px" not in chrome:
        return None
    if chrome.get("style") != "pixel-9slice":
        raise ValueError("ui_chrome.slice_px requires pixel-9slice")
    sides = chrome["slice_px"]
    if (not isinstance(sides, dict) or set(sides) != set(CSS_SIDES)
            or any(type(v) is not int or v <= 0 for v in sides.values())):
        raise ValueError("ui_chrome.slice_px needs positive integer top, right, bottom and left")
    uri = chrome.get("texture_uri")
    if not isinstance(uri, str) or not uri or Path(uri).anchor or ":" in uri or "\\" in uri:
        raise ValueError("ui_chrome.texture_uri must be a relative PNG path")
    path = (base / uri).resolve()
    if not path.is_relative_to(base.resolve()) or not path.is_file():
        raise ValueError("ui_chrome.texture_uri must resolve to a file inside the bible directory")

    from PIL import Image
    try:
        data = path.read_bytes()
        with Image.open(BytesIO(data), formats=["PNG"]) as image:
            image.load()
            if (sides["left"] + sides["right"] >= image.width
                    or sides["top"] + sides["bottom"] >= image.height):
                raise ValueError(f"ui_chrome.slice_px leaves no center in {image.width}x{image.height} PNG")
    except (OSError, Image.DecompressionBombError) as exc:
        raise ValueError(f"ui_chrome.texture_uri is not a readable PNG: {uri}") from exc
    return "data:image/png;base64," + base64.b64encode(data).decode("ascii")


def first_hex(tokens: dict[str, Any], token_name: str | None, fallback: str) -> str:
    if token_name and token_name in tokens:
        hexes = tokens[token_name].get("hex", [])
        if hexes:
            return str(hexes[0])
    return fallback


def infer_font_format(src: str) -> str | None:
    lower = src.lower().split("?", 1)[0]
    if lower.endswith(".woff2"):
        return "woff2"
    if lower.endswith(".woff"):
        return "woff"
    if lower.endswith(".ttf"):
        return "truetype"
    if lower.endswith(".otf"):
        return "opentype"
    return None


def build_css(bible: dict[str, Any], frame: str | None = None) -> str:
    tokens: dict[str, Any] = bible["palette_tokens"]
    typo: dict[str, Any] = bible.get("typography", {})
    chrome: dict[str, Any] = bible.get("ui_chrome", {})
    atmo: dict[str, Any] = bible.get("atmosphere", {})

    lines: list[str] = [
        "/* Auto-generated by compile_visual_bible.py — do not edit by hand. */",
    ]
    for face in typo.get("font_faces", []) or []:
        fam = json.dumps(face["family"].strip())
        src = face["src"].strip()
        fmt = infer_font_format(src)
        src_expr = f'url({json.dumps(src)}) format("{fmt}")' if fmt else f"url({json.dumps(src)})"
        weight = str(face.get("weight", "400"))
        style = str(face.get("style", "normal"))
        display = str(face.get("display", "swap"))
        lines.extend([
            "@font-face {",
            f"  font-family: {fam};",
            f"  src: {src_expr};",
            f"  font-weight: {weight};",
            f"  font-style: {style};",
            f"  font-display: {display};",
            "}",
        ])

    lines.extend([
        ":root {",
        f"  --gk-preset: {json.dumps(bible.get('preset', 'custom'))};",
        f"  --gk-chrome-style: {json.dumps(chrome.get('style', 'bevel-cut'))};",
    ])

    for name in sorted(tokens.keys()):
        css_name = sanitize_css_token(name)
        hexes = tokens[name].get("hex", [])
        if hexes:
            lines.append(f"  --gk-token-{css_name}: {hexes[0]};")
        for idx, h in enumerate(hexes):
            lines.append(f"  --gk-token-{css_name}-{idx}: {h};")

    # Semantic UI chrome aliases
    surface = first_hex(tokens, chrome.get("surface_token"), "#1f2430")
    surface_alt = first_hex(tokens, chrome.get("surface_alt_token"), surface)
    border = first_hex(tokens, chrome.get("border_token"), "#5c677d")
    ink = first_hex(tokens, chrome.get("ink_token"), "#eef2f6")
    accent = first_hex(tokens, chrome.get("accent_token"), "#f2b84b")
    alert = first_hex(tokens, chrome.get("alert_token"), "#e05252")

    lines.extend([
        f"  --gk-ui-surface: {surface};",
        f"  --gk-ui-surface-alt: {surface_alt};",
        f"  --gk-ui-border: {border};",
        f"  --gk-ui-ink: {ink};",
        f"  --gk-ui-accent: {accent};",
        f"  --gk-ui-alert: {alert};",
        f"  --gk-ui-corner: {int(chrome.get('corner_px', 4))}px;",
        f"  --gk-ui-border-width: {int(chrome.get('border_px', 2))}px;",
        f"  --gk-ui-press-offset: {int(chrome.get('press_offset_px', 2))}px;",
        f"  --gk-font-display: {typo.get('display_font', '\"Cinzel\", \"Noto Serif SC\", Georgia, serif')};",
        f"  --gk-font-body: {typo.get('body_font', '\"Noto Sans SC\", \"Segoe UI\", sans-serif')};",
        f"  --gk-font-mono: {typo.get('mono_font', '\"JetBrains Mono\", \"Cascadia Mono\", monospace')};",
        f"  --gk-shadow-color: {atmo.get('contact_shadow_hex', '#05080f')};",
        f"  --gk-shadow-alpha: {float(atmo.get('contact_shadow_alpha', 0.38)):.3f};",
        f"  --gk-grain-alpha: {float(atmo.get('grain_alpha', 0.04)):.3f};",
    ])

    if frame:
        frame_scale = int(chrome.get("frame_scale", 1))
        sides = [int(chrome["slice_px"][name]) for name in CSS_SIDES]
        lines.extend([
            f'  --gk-ui-frame-image: url("{frame}");',
            f"  --gk-ui-frame-slice: {' '.join(str(v) for v in sides)};",
            f"  --gk-ui-frame-width: {' '.join(f'{v * frame_scale}px' for v in sides)};",
        ])
        if frame_scale > 1:
            lines.append(f"  --gk-ui-frame-scale: {frame_scale};")
    grid = typo.get("font_grid_px")
    if grid:
        lines.append(f"  --gk-font-grid: {grid}px;")
    scale = typo.get("scale")
    if scale is None:
        scale = ({"xs": grid, "sm": grid, "md": grid * 2, "lg": grid * 3, "xl": grid * 4}
                 if grid else {"xs": 12, "sm": 14, "md": 16, "lg": 22, "xl": 30})
    if isinstance(scale, dict):
        for k, v in scale.items():
            lines.append(f"  --gk-text-{sanitize_css_token(k)}: {int(v)}px;")

    lines.append("}")
    return "\n".join(lines) + "\n"


def build_ts(bible: dict[str, Any], export_name: str, frame: str | None = None) -> str:
    tokens: dict[str, Any] = bible["palette_tokens"]
    chrome: dict[str, Any] = bible.get("ui_chrome", {})
    atmo: dict[str, Any] = bible.get("atmosphere", {})
    style_anchor: dict[str, Any] = bible.get("style_anchor", {})

    palette_hex = {k: list(v.get("hex", [])) for k, v in sorted(tokens.items())}
    palette_num = {k: [hex_to_int(h) for h in v.get("hex", [])] for k, v in sorted(tokens.items())}

    payload = {
        "formatVersion": bible["formatVersion"],
        "preset": bible.get("preset", "custom"),
        "ppu": int(style_anchor.get("ppu", 32)),
        "lightDirectionDeg": float(style_anchor.get("light_direction_deg", 315)),
        "paletteHex": palette_hex,
        "paletteNum": palette_num,
        "layers603010": bible.get("layers_60_30_10", {}),
        "uiChrome": {
            "style": chrome.get("style", "bevel-cut"),
            "cornerPx": int(chrome.get("corner_px", 4)),
            "borderPx": int(chrome.get("border_px", 2)),
            "pressOffsetPx": int(chrome.get("press_offset_px", 2)),
            "surfaceHex": first_hex(tokens, chrome.get("surface_token"), "#1f2430"),
            "surfaceAltHex": first_hex(tokens, chrome.get("surface_alt_token"), "#272e3d"),
            "borderHex": first_hex(tokens, chrome.get("border_token"), "#5c677d"),
            "inkHex": first_hex(tokens, chrome.get("ink_token"), "#eef2f6"),
            "accentHex": first_hex(tokens, chrome.get("accent_token"), "#f2b84b"),
            "alertHex": first_hex(tokens, chrome.get("alert_token"), "#e05252"),
        },
        "atmosphere": {
            "ambient": hex_to_int(atmo.get("ambient_hex", "#1a2030")),
            "tintColor": hex_to_int(atmo.get("tint_hex", "#000000")),
            "tintAlpha": float(atmo.get("tint_alpha", 0.0)),
            "vignetteColor": hex_to_int(atmo.get("vignette_hex", "#05080f")),
            "vignetteAlpha": float(atmo.get("vignette_alpha", 0.25)),
            "contactShadowColor": hex_to_int(atmo.get("contact_shadow_hex", "#05080f")),
            "contactShadowAlpha": float(atmo.get("contact_shadow_alpha", 0.38)),
            "grainAlpha": float(atmo.get("grain_alpha", 0.04)),
        },
    }
    if frame:
        frame_scale = int(chrome.get("frame_scale", 1))
        payload["uiChrome"].update(textureUri=frame, slicePx=chrome["slice_px"])
        if frame_scale > 1:
            payload["uiChrome"]["frameScale"] = frame_scale
    if "sprite_mode" in style_anchor:
        payload["spriteMode"] = style_anchor["sprite_mode"]
    if "font_grid_px" in bible.get("typography", {}):
        payload["fontGridPx"] = bible["typography"]["font_grid_px"]
    return (
        "// Auto-generated by compile_visual_bible.py — do not edit by hand.\n"
        f"export const {export_name} = {json.dumps(payload, ensure_ascii=False, indent=2)} as const;\n"
        f"export type VisualThemeTokens = typeof {export_name};\n"
    )


def build_compiled_palette(bible: dict[str, Any]) -> dict[str, Any]:
    tokens: dict[str, Any] = bible["palette_tokens"]
    all_colors: list[str] = []
    bg_colors: list[str] = []
    fg_colors: list[str] = []
    accent_colors: list[str] = []

    layers = bible.get("layers_60_30_10", {})
    bg_set = set(layers.get("background_60", []))
    fg_set = set(layers.get("foreground_30", []))
    acc_set = set(layers.get("accent_alert_10", []))

    for name, spec in sorted(tokens.items()):
        hexes = [str(h) for h in spec.get("hex", [])]
        role = spec.get("role")
        for h in hexes:
            if h not in all_colors:
                all_colors.append(h)
        if name in bg_set or role in ("bg", "surface"):
            bg_colors.extend(h for h in hexes if h not in bg_colors)
        if name in fg_set or role in ("actor", "ink"):
            fg_colors.extend(h for h in hexes if h not in fg_colors)
        if name in acc_set or role in ("accent", "alert", "fx"):
            accent_colors.extend(h for h in hexes if h not in accent_colors)

    return {
        "formatVersion": 1,
        "preset": bible.get("preset", "custom"),
        "ppu": int(bible.get("style_anchor", {}).get("ppu", 32)),
        **({"spriteMode": sprite_mode(bible)} if "sprite_mode" in bible.get("style_anchor", {}) else {}),
        "allColors": all_colors,
        "bgColors": bg_colors or all_colors,
        "fgColors": fg_colors or all_colors,
        "accentColors": accent_colors or all_colors,
        "readabilityGates": bible.get("readability_gates", {}),
        "hitboxRatios": bible.get("hitbox_ratios", {}),
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Compile visual-bible.json into CSS tokens, TS constants, and palette JSON.")
    parser.add_argument("--bible", required=True, help="Path to visual-bible.json")
    parser.add_argument("--out-css", help="Optional output path for theme.tokens.css")
    parser.add_argument("--out-ts", help="Optional output path for themeTokens.ts")
    parser.add_argument("--out-palette", help="Optional output path for compiled.palette.json")
    parser.add_argument("--export-name", default="VISUAL_THEME_TOKENS", help="Exported TS const name")
    parser.add_argument("--check", action="store_true", help="Check requested outputs against current inputs without writing")
    args = parser.parse_args(argv)

    bible_path = Path(args.bible)
    bible = json.loads(bible_path.read_text(encoding="utf-8"))
    issues = validate_bible(bible)
    if args.check and not (args.out_css or args.out_ts or args.out_palette):
        issues.append("--check requires at least one output path")
    frame = None
    # A standalone palette extraction has no UI asset dependency.
    if not issues and (args.out_css or args.out_ts or not args.out_palette):
        try:
            frame = load_frame(bible.get("ui_chrome", {}), bible_path.parent)
        except (ValueError, OSError) as exc:
            issues.append(str(exc))
    if issues:
        print(json.dumps({"ok": False, "bible": str(bible_path), "issues": issues}, ensure_ascii=False, indent=2))
        return 1

    outputs: dict[str, tuple[Path, str]] = {}
    if args.out_css:
        outputs["css"] = Path(args.out_css), build_css(bible, frame)
    if args.out_ts:
        outputs["ts"] = Path(args.out_ts), build_ts(bible, args.export_name, frame)
    if args.out_palette:
        outputs["palette"] = Path(args.out_palette), json.dumps(build_compiled_palette(bible), ensure_ascii=False, indent=2) + "\n"

    for key, (path, text) in outputs.items():
        if args.check:
            try:
                if path.read_text(encoding="utf-8") != text:
                    issues.append(f"{key} outdated: {path.as_posix()}")
            except (OSError, UnicodeError):
                issues.append(f"{key} missing or unreadable: {path.as_posix()}")
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text, encoding="utf-8")

    report = {
        "ok": not issues,
        "bible": str(bible_path).replace("\\", "/"),
        "formatVersion": bible["formatVersion"],
        "preset": bible.get("preset", "custom"),
        "tokenCount": len(bible["palette_tokens"]),
        "checked" if args.check else "written": {key: path.as_posix() for key, (path, _) in outputs.items()},
    }
    if issues:
        report["issues"] = issues
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 1 if issues else 0


if __name__ == "__main__":
    raise SystemExit(main())

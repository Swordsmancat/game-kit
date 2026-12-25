"""Resolve sprite processing independently of UI chrome, camera and renderer."""

SPRITE_MODES = ("smooth", "pixel")


def sprite_mode(bible: dict, override: str | None = None) -> str:
    anchor = bible.get("style_anchor", {})
    if not isinstance(anchor, dict):
        raise ValueError("style_anchor must be an object")
    if "sprite_mode" in anchor:
        mode = anchor["sprite_mode"]
    elif "spriteMode" in bible:
        mode = bible["spriteMode"]  # compiled.palette.json
    else:
        # Older pixel projects set edge/palette budgets before modes existed.
        gates = bible.get("readability_gates", bible.get("readabilityGates", {}))
        if not isinstance(gates, dict):
            raise ValueError("readability_gates must be an object")
        mode = "pixel" if "max_alpha_fringe_ratio" in gates or "max_palette_drift_ratio" in gates else "smooth"
    if mode not in SPRITE_MODES:
        raise ValueError("style_anchor.sprite_mode must be smooth or pixel")
    if override is None:
        return mode
    if override not in SPRITE_MODES:
        raise ValueError("spriteMode must be smooth or pixel")
    return override

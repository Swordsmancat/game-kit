#!/usr/bin/env python3
"""Structured VLM visual inspection packager & response rubric validator.

Packages live screenshots, 5-frame event contact sheets, and the single active art-spec
anchor into a fixed 4-dimension inspection packet for human / Play & Polish review.
Never triggers an automated redraw loop.

Modes:
  pack     -- Builds a structured VLM rubric packet JSON from screenshots + contact sheets.
  validate -- Validates a VLM JSON review against the fixed rubric and pass thresholds.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

RUBRIC_DIMENSIONS = [
    {
        "id": "style_consistency",
        "label": "Style Consistency (1-5)",
        "type": "score_1_5",
        "min_pass_score": 4,
        "question": "Are all sprites, props, and tiles cohesive with the key art anchor without outlier assets?",
    },
    {
        "id": "readability_0_5s",
        "label": "0.5s Combat Readability (1-5)",
        "type": "score_1_5",
        "min_pass_score": 4,
        "question": "Within 0.5 seconds, can a player distinguish player, enemies, dangerous projectiles, and floor?",
    },
    {
        "id": "perspective_scale",
        "label": "Perspective & Scale Consistency (1-5)",
        "type": "score_1_5",
        "min_pass_score": 4,
        "question": "Do ground planes, props, and characters share a consistent camera angle and relative scale?",
    },
    {
        "id": "ui_occlusion_truncation",
        "label": "UI Occlusion & Text Truncation (pass/fail)",
        "type": "pass_fail",
        "question": "Is all UI text unclipped and free from occluding core gameplay entities or prompts?",
    },
]


def build_pack(
    game: str,
    frames: list[str],
    contact_sheets: list[str],
    anchor: str | None,
    bible_path: str | None,
) -> dict[str, Any]:
    missing = [p for p in [*frames, *contact_sheets, *([anchor] if anchor else [])] if not Path(p).exists()]
    return {
        "formatVersion": 1,
        "game": game,
        "mode": "advisory_review_only",
        "autoRedrawAllowed": False,
        "anchorImage": anchor,
        "visualBible": bible_path,
        "frames": frames,
        "contactSheets": contact_sheets,
        "missingFiles": missing,
        "rubric": RUBRIC_DIMENSIONS,
        "expectedResponseSchema": {
            "scores": {
                "style_consistency": "integer 1..5",
                "readability_0_5s": "integer 1..5",
                "perspective_scale": "integer 1..5",
                "ui_occlusion_truncation": "'pass' | 'fail'",
            },
            "defects": [
                {
                    "dimension": "one of rubric ids",
                    "assetId": "specific asset or HUD id",
                    "severity": "'blocker' | 'major' | 'minor'",
                    "fixInstruction": "concrete actionable fix for Play & Polish",
                }
            ],
        },
        "ok": len(missing) == 0 and (len(frames) > 0 or len(contact_sheets) > 0),
    }


def validate_review(review: dict[str, Any], min_score: int = 4) -> dict[str, Any]:
    issues: list[dict[str, Any]] = []
    scores = review.get("scores")
    defects = review.get("defects", [])
    if not isinstance(scores, dict):
        return {"ok": False, "issues": [{"field": "scores", "message": "Missing scores object"}]}
    if not isinstance(defects, list):
        issues.append({"field": "defects", "message": "defects must be a list"})
        defects = []

    failed_dims: set[str] = set()
    for dim in RUBRIC_DIMENSIONS:
        did = dim["id"]
        val = scores.get(did)
        if dim["type"] == "score_1_5":
            if not isinstance(val, int) or not (1 <= val <= 5):
                issues.append({"field": f"scores.{did}", "message": f"Expected integer 1..5, got {val!r}"})
            elif val < min_score:
                failed_dims.add(did)
                issues.append({"field": f"scores.{did}", "message": f"Score {val} < minimum pass {min_score}"})
        else:
            if val not in ("pass", "fail"):
                issues.append({"field": f"scores.{did}", "message": f"Expected 'pass' or 'fail', got {val!r}"})
            elif val == "fail":
                failed_dims.add(did)
                issues.append({"field": f"scores.{did}", "message": "UI occlusion or text truncation failed"})

    covered_failed: set[str] = set()
    for idx, d in enumerate(defects):
        if not isinstance(d, dict):
            issues.append({"field": f"defects[{idx}]", "message": "Defect must be an object"})
            continue
        for req in ("dimension", "assetId", "fixInstruction"):
            if not str(d.get(req, "")).strip():
                issues.append({"field": f"defects[{idx}].{req}", "message": f"Missing required field '{req}'"})
        if d.get("dimension") in failed_dims:
            covered_failed.add(str(d["dimension"]))

    for dim_id in sorted(failed_dims - covered_failed):
        issues.append({
            "field": "defects",
            "message": f"Failed dimension '{dim_id}' requires at least one defect entry with assetId and fixInstruction",
        })

    return {
        "ok": len(issues) == 0,
        "failedDimensions": sorted(failed_dims),
        "defectCount": len(defects),
        "issues": issues,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Structured VLM visual inspection packager & rubric validator.")
    parser.add_argument("--mode", required=True, choices=["pack", "validate"])
    parser.add_argument("--game", default="unknown")
    parser.add_argument("--frames", nargs="*", default=[])
    parser.add_argument("--contact-sheets", nargs="*", default=[])
    parser.add_argument("--anchor", help="Single active art spec anchor image")
    parser.add_argument("--bible", help="Optional visual-bible.json path")
    parser.add_argument("--out", help="Output JSON path for --mode pack")
    parser.add_argument("--review", help="VLM review JSON path for --mode validate")
    parser.add_argument("--min-score", type=int, default=4)
    args = parser.parse_args()

    if args.mode == "pack":
        packet = build_pack(args.game, args.frames, args.contact_sheets, args.anchor, args.bible)
        if args.out:
            out_path = Path(args.out)
            out_path.parent.mkdir(parents=True, exist_ok=True)
            out_path.write_text(json.dumps(packet, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(json.dumps(packet, ensure_ascii=False, indent=2))
        return 0 if packet["ok"] else 1
    else:
        if not args.review:
            parser.error("--mode validate requires --review")
        review = json.loads(Path(args.review).read_text(encoding="utf-8"))
        result = validate_review(review, args.min_score)
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0 if result["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())

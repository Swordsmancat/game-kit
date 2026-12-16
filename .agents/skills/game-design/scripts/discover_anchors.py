#!/usr/bin/env python3
"""Lightweight project-anchor discoverer for Game Design skill.

Pure Python 3 standard library (no third-party dependencies).
Discovers project rules, glossary, ADRs, art bibles, style anchors,
and ignored legacy directories without imposing proposal-gate workflows.
"""

from __future__ import annotations

import argparse
from datetime import datetime
import json
import re
import subprocess
import sys
from pathlib import Path
from typing import Any

# Ensure clean UTF-8 output on Windows terminals
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")


DEPRECATION_MARKERS = (
    "不再是规则依据",
    "不再是现行",
    "历史参考",
    "历史归档",
    "非现行",
    "已废弃",
    "已取代",
    "historical only",
    "pipeline raw only",
    "deprecated",
    "no longer authoritative",
    "superseded",
    "archived",
)

IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}
LIVE_SCREENSHOT_DIRS = ("test-results", "screenshots", "playwright-report")
RUNTIME_VISUAL_ASSET_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".svg"}
SKIP_SCAN_DIRS = {".git", "node_modules", "dist", "dist-electron", "release", "__pycache__"}
ART_BIBLE_KEYWORDS = (
    "art_direction",
    "art-direction",
    "artdirection",
    "art_bible",
    "art-bible",
    "artbible",
    "visual_guide",
    "visual-guide",
    "style_guide",
    "style-guide",
    "美术总纲",
    "视觉规范",
)


def read_text(path: Path) -> str:
    return path.read_text(encoding="utf-8", errors="replace")


def is_deprecated_markdown(md_path: Path, head_lines: int = 30) -> bool:
    """Return True when a markdown file's top section explicitly marks it as deprecated/superseded."""
    if not md_path.is_file():
        return False
    lines = read_text(md_path).splitlines()[:head_lines]
    head = "\n".join(lines).lower()
    return any(marker in head for marker in DEPRECATION_MARKERS)


def extract_date_key(name: str) -> int:
    """Extract YYYYMMDD integer date from filename if present, else 0."""
    m = re.search(r"(20\d{2})[-_]?(\d{2})[-_]?(\d{2})", name)
    if not m:
        return 0
    return int(f"{m.group(1)}{m.group(2)}{m.group(3)}")


def git_dirty_paths(root: Path) -> set[str]:
    """Return POSIX relative paths with working-tree edits/untracked status."""
    try:
        res = subprocess.run(
            ["git", "-C", str(root), "status", "--porcelain"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=5,
        )
        if res.returncode != 0:
            return set()
    except (OSError, subprocess.SubprocessError):
        return set()
    dirty: set[str] = set()
    for line in res.stdout.splitlines():
        if len(line) < 4:
            continue
        raw = line[3:].strip()
        if " -> " in raw:
            raw = raw.split(" -> ", 1)[1].strip()
        dirty.add(raw.strip('"').replace("\\", "/"))
    return dirty


def git_last_commit_info(root: Path, rel_posix: str) -> tuple[int, str] | None:
    """Return (unix_timestamp, short_sha) for the last git commit touching rel_posix."""
    try:
        res = subprocess.run(
            ["git", "-C", str(root), "log", "-1", "--format=%ct|%h", "--", rel_posix],
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=5,
        )
        if res.returncode != 0 or not res.stdout.strip():
            return None
        ts_str, sha = res.stdout.strip().split("|", 1)
        return int(ts_str), sha
    except (OSError, ValueError, subprocess.SubprocessError):
        return None


def find_live_screenshots(root: Path, limit: int = 15) -> tuple[int, list[dict[str, Any]], float]:
    """Scan common runtime screenshot directories (including gitignored test-results/)."""
    found: list[tuple[float, str]] = []
    for rel_dir in LIVE_SCREENSHOT_DIRS:
        base = root / rel_dir
        if not base.is_dir():
            continue
        for p in base.rglob("*"):
            if not p.is_file() or p.suffix.lower() not in IMAGE_EXTENSIONS:
                continue
            if any(part in SKIP_SCAN_DIRS for part in p.parts):
                continue
            try:
                mtime = p.stat().st_mtime
                rel = str(p.relative_to(root)).replace("\\", "/")
            except (OSError, ValueError):
                continue
            found.append((mtime, rel))
    found.sort(key=lambda item: item[0], reverse=True)
    newest_ts = found[0][0] if found else 0.0
    entries = [
        {
            "path": rel,
            "mtime": datetime.fromtimestamp(mtime).strftime("%Y-%m-%d %H:%M:%S"),
        }
        for mtime, rel in found[:limit]
    ]
    return len(found), entries, newest_ts


def find_newest_runtime_visual_asset(root: Path, dirty: set[str]) -> tuple[float, str | None, str | None]:
    """Find the newest runtime sprite/stage/asset image timestamp and commit sha."""
    candidates: list[Path] = []
    for rel_dir in ("src", "assets", "public"):
        base = root / rel_dir
        if not base.is_dir():
            continue
        for p in base.rglob("*"):
            if not p.is_file() or p.suffix.lower() not in RUNTIME_VISUAL_ASSET_EXTS:
                continue
            if any(part in SKIP_SCAN_DIRS for part in p.parts):
                continue
            candidates.append(p)
    if not candidates:
        return 0.0, None, None

    # Use git log over visual dirs first for speed; check dirty files by mtime.
    newest_ts = 0.0
    newest_path: str | None = None
    newest_sha: str | None = None
    try:
        asset_pathspecs = [
            f":(glob){d}/**/*{ext}"
            for d in ("src", "assets", "public")
            for ext in sorted(RUNTIME_VISUAL_ASSET_EXTS)
        ]
        res = subprocess.run(
            [
                "git",
                "-C",
                str(root),
                "log",
                "-1",
                "--format=%ct|%h",
                "--",
                *asset_pathspecs,
            ],
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=5,
        )
        if res.returncode == 0 and res.stdout.strip():
            ts_str, sha = res.stdout.strip().split("|", 1)
            newest_ts = float(int(ts_str))
            newest_sha = sha
            newest_path = "runtime visual assets"
    except (OSError, ValueError, subprocess.SubprocessError):
        pass

    for p in candidates:
        try:
            rel = str(p.relative_to(root)).replace("\\", "/")
            if rel in dirty or newest_ts == 0.0:
                mtime = p.stat().st_mtime
                if mtime > newest_ts:
                    newest_ts = mtime
                    newest_path = rel
                    newest_sha = "working-tree"
        except (OSError, ValueError):
            continue
    return newest_ts, newest_path, newest_sha


def parse_glossary_avoid_terms(glossary_path: Path) -> list[str]:
    """Extract banned/avoid terms from GLOSSARY.md `Avoid:` / `Do not use:` lines."""
    if not glossary_path.is_file():
        return []
    text = read_text(glossary_path)
    terms: list[str] = []
    seen: set[str] = set()
    pattern = re.compile(
        r"^\s*(?:[-*]\s*)?(?:_|\*\*)?(?:Avoid|Do not use|禁忌词|禁用词)(?:_|\*\*)?\s*[:：]\s*(.+)$",
        re.IGNORECASE,
    )
    for line in text.splitlines():
        m = pattern.match(line)
        if not m:
            continue
        raw = m.group(1)
        raw = re.split(r"[。！!]|(?:\.\s)", raw, maxsplit=1)[0]
        raw = re.sub(r"[（(][^）)]*[）)]", "", raw)
        for piece in re.split(r"[、,，/;；]", raw):
            term = piece.strip().strip("`*\"'“”‘’。.")
            is_ascii = term.isascii()
            max_len = 28 if is_ascii else 10
            if (
                len(term) < 2
                or len(term) > max_len
                or any(
                    ch in term
                    for ch in ("\"", "'", "“", "”", "**", "，", "。", "：", "《", "》")
                )
                or (not is_ascii and " " in term)
                or (is_ascii and len(term.split()) > 3)
                or any(
                    verb in term
                    for verb in ("指", "称呼", "用来", "不是", "用来描述", "单独使用", "不拿来")
                )
            ):
                continue
            if term not in seen:
                seen.add(term)
                terms.append(term)
    return terms


def parse_glossary_canonical_compounds(glossary_path: Path) -> dict[str, list[str]]:
    """Map avoid-term -> canonical compounds it may legally appear inside.

    Two carve-out sources, both derivable from a standard GLOSSARY.md:
    1. Explicit annotations inside the `_Avoid_:` line parenthetical, e.g.
       `_Avoid_: 法术（只保留在**禁断法术**一词里）` -> 法术: [禁断法术].
    2. Canonical entry headings (`**X**:` at line start) that are strict
       superstrings of an avoid-term — a banned bare morpheme is legal when
       used inside the canonical compound it belongs to (火球 inside 连珠火球).
    Multi-morpheme avoid-terms are never auto-carved (they are already
    specific), and heading self-matches are excluded.
    """
    if not glossary_path.is_file():
        return {}
    text = read_text(glossary_path)
    avoid_terms = parse_glossary_avoid_terms(glossary_path)
    exceptions: dict[str, set[str]] = {t: set() for t in avoid_terms}

    avoid_line = re.compile(
        r"^\s*(?:[-*]\s*)?(?:_|\*\*)?Avoid(?:_|\*\*)?\s*[:：]\s*(.+)$",
        re.IGNORECASE,
    )
    bolded = re.compile(r"\*\*([^*]{2,20})\*\*")
    for line in text.splitlines():
        m = avoid_line.match(line)
        if not m:
            continue
        parens = re.findall(r"[（(]([^）)]*)[）)]", m.group(1))
        for par in parens:
            for compound in bolded.findall(par):
                compound = compound.strip()
                for term in avoid_terms:
                    if term in compound and compound != term:
                        exceptions[term].add(compound)

    heading = re.compile(r"^\*\*([^*:：\n]{2,20})\*\*\s*[:：]", re.MULTILINE)
    inline_bold = re.compile(r"\*\*([^*\n]{3,12})\*\*")
    candidates: set[str] = {c.strip() for c in heading.findall(text)}
    candidates.update(c.strip() for c in inline_bold.findall(text))
    for canonical in sorted(candidates):
        for term in avoid_terms:
            if len(term) <= 2 and term in canonical and canonical != term:
                exceptions[term].add(canonical)
    return {t: sorted(v) for t, v in exceptions.items() if v}


def extract_style_anchors_from_markdown(md_path: Path, root: Path) -> list[str]:
    """Resolve local image links embedded in an Art Bible markdown file."""
    anchors: list[str] = []
    seen: set[str] = set()
    if not md_path.is_file():
        return anchors
    text = read_text(md_path)
    for match in re.finditer(r"!\[[^\]]*\]\(([^)]+)\)", text):
        raw_target = match.group(1).strip().strip("<>").split()[0]
        if raw_target.startswith(("http://", "https://", "data:")):
            continue
        candidate = (md_path.parent / raw_target).resolve()
        try:
            rel = str(candidate.relative_to(root)).replace("\\", "/")
        except ValueError:
            continue
        if candidate.is_file() and candidate.suffix.lower() in IMAGE_EXTENSIONS:
            if rel not in seen:
                seen.add(rel)
                anchors.append(rel)
    return anchors


def discover_anchors(root: Path | None) -> dict[str, Any]:
    result: dict[str, Any] = {
        "root": str(root.resolve()) if root and root.exists() else None,
        "config_file": None,
        "ssot_rules": [],
        "glossary": None,
        "glossary_avoid_terms": [],
        "adr_dir": None,
        "adrs": [],
        "art_bibles": [],
        "style_anchors": [],
        "live_screenshot_count": 0,
        "live_screenshots": [],
        "stale_anchor_warnings": [],
        "deprecated_docs": [],
        "ignore_as_authority": [],
        "visual_ground_truth_note": (
            "Committed images in style_anchors are doc references, not guaranteed current "
            "live renders. Verify against live_screenshots (e.g. gitignored test-results/) "
            "or capture the running build before citing or compositing."
        ),
    }
    if not root or not root.exists():
        return result

    root = root.resolve()

    config_data: dict[str, Any] = {}
    for candidate in (
        root / "game-studio.config.json",
        root / ".agents" / "game-studio.config.json",
        root / ".agent" / "game-studio.config.json",
    ):
        if candidate.is_file():
            config_data = json.loads(read_text(candidate))
            result["config_file"] = str(candidate.relative_to(root)).replace("\\", "/")
            break

    ignored_dirs: list[str] = []
    if "ignore_as_authority" in config_data:
        ignored_dirs = list(config_data["ignore_as_authority"])
    else:
        for scan_parent in (root / "docs", root / "docs" / "art"):
            if not scan_parent.is_dir():
                continue
            for child in sorted(scan_parent.iterdir()):
                if not child.is_dir():
                    continue
                readme = child / "README.md"
                if readme.is_file():
                    lower = read_text(readme).lower()
                    if any(marker in lower for marker in DEPRECATION_MARKERS):
                        rel_dir = str(child.relative_to(root)).replace("\\", "/")
                        if rel_dir not in ignored_dirs:
                            ignored_dirs.append(rel_dir)
    result["ignore_as_authority"] = ignored_dirs

    def is_under_ignored(rel_posix: str) -> bool:
        for ig in ignored_dirs:
            ig_clean = ig.rstrip("/")
            if rel_posix == ig_clean or rel_posix.startswith(ig_clean + "/"):
                return True
        return False

    glossary_path: Path | None = None
    if "glossary" in config_data and config_data["glossary"]:
        p = root / config_data["glossary"]
        if p.is_file():
            glossary_path = p
    else:
        for rel in ("GLOSSARY.md", "docs/GLOSSARY.md", "glossary.md"):
            p = root / rel
            if p.is_file():
                glossary_path = p
                break
    if glossary_path:
        result["glossary"] = str(glossary_path.relative_to(root)).replace("\\", "/")
        result["glossary_avoid_terms"] = parse_glossary_avoid_terms(glossary_path)
        result["glossary_canonical_compounds"] = parse_glossary_canonical_compounds(glossary_path)

    extra_avoid = config_data.get("extra_avoid_terms", [])
    if isinstance(extra_avoid, list):
        for term in extra_avoid:
            if (
                isinstance(term, str)
                and term.strip()
                and term not in result["glossary_avoid_terms"]
            ):
                result["glossary_avoid_terms"].append(term.strip())

    adr_dir: Path | None = None
    if "adr_dir" in config_data and config_data["adr_dir"]:
        p = root / config_data["adr_dir"]
        if p.is_dir():
            adr_dir = p
    else:
        for rel in ("docs/adr", "docs/adrs", "adr"):
            p = root / rel
            if p.is_dir():
                adr_dir = p
                break
    if adr_dir:
        result["adr_dir"] = str(adr_dir.relative_to(root)).replace("\\", "/")
        for md in sorted(adr_dir.glob("*.md")):
            if md.name.lower() == "readme.md":
                continue
            title = md.stem
            for line in read_text(md).splitlines():
                if line.startswith("# "):
                    title = line[2:].strip()
                    break
            result["adrs"].append(
                {
                    "file": str(md.relative_to(root)).replace("\\", "/"),
                    "title": title,
                }
            )

    if "ssot_rules" in config_data and isinstance(config_data["ssot_rules"], list):
        result["ssot_rules"] = config_data["ssot_rules"]
    else:
        rule_candidates: list[Path] = []
        docs_dir = root / "docs"
        if docs_dir.is_dir():
            for md in sorted(docs_dir.glob("*.md")):
                lname = md.name.lower()
                if any(
                    skip in lname
                    for skip in ("roadmap", "audit", "proposal", "changelog")
                ):
                    continue
                if "rule" in lname or "gdd" in lname or "overview" in lname:
                    rule_candidates.append(md)
        for top in ("GDD.md", "DESIGN.md"):
            p = root / top
            if p.is_file():
                rule_candidates.append(p)
        for p in rule_candidates:
            rel = str(p.relative_to(root)).replace("\\", "/")
            if is_under_ignored(rel):
                continue
            if is_deprecated_markdown(p):
                if rel not in result["deprecated_docs"]:
                    result["deprecated_docs"].append(rel)
                continue
            result["ssot_rules"].append(rel)

    discovered_art_paths: list[Path] = []
    if "art_bibles" in config_data and isinstance(config_data["art_bibles"], list):
        for rel in config_data["art_bibles"]:
            p = root / rel
            if p.is_file():
                discovered_art_paths.append(p)
                result["art_bibles"].append(rel.replace("\\", "/"))
    else:
        search_dirs = [root / "docs" / "art", root / "docs", root]
        seen_art: set[str] = set()
        # Sort active art bibles by: has_date desc, date_key desc, locked/final priority asc, path asc.
        scored_art: list[tuple[int, int, int, str, Path]] = []
        for sdir in search_dirs:
            if not sdir.is_dir():
                continue
            for md in sorted(sdir.glob("*.md")):
                rel = str(md.relative_to(root)).replace("\\", "/")
                if rel in seen_art or is_under_ignored(rel):
                    continue
                lname = md.name.lower()
                if any(kw in lname for kw in ART_BIBLE_KEYWORDS):
                    seen_art.add(rel)
                    if is_deprecated_markdown(md):
                        if rel not in result["deprecated_docs"]:
                            result["deprecated_docs"].append(rel)
                        continue
                    date_key = extract_date_key(md.name)
                    has_date_rank = 0 if date_key > 0 else 1
                    kw_priority = 0 if any(
                        pkw in lname for pkw in ("locked", "final", "bible")
                    ) else 1
                    scored_art.append((has_date_rank, -date_key, kw_priority, rel, md))
        scored_art.sort(key=lambda item: (item[0], item[1], item[2], item[3]))
        for _, _, _, rel, md in scored_art:
            result["art_bibles"].append(rel)
            discovered_art_paths.append(md)

    if "style_anchors" in config_data and isinstance(config_data["style_anchors"], list):
        result["style_anchors"] = [
            str(x).replace("\\", "/") for x in config_data["style_anchors"]
        ]
    else:
        seen_anchors: set[str] = set()
        for art_md in discovered_art_paths:
            for anchor in extract_style_anchors_from_markdown(art_md, root):
                if anchor not in seen_anchors:
                    seen_anchors.add(anchor)
                    result["style_anchors"].append(anchor)

    dirty = git_dirty_paths(root)
    live_count, live_entries, newest_live_ts = find_live_screenshots(root)
    result["live_screenshot_count"] = live_count
    result["live_screenshots"] = live_entries

    newest_asset_ts, newest_asset_label, newest_asset_sha = find_newest_runtime_visual_asset(root, dirty)
    warnings: list[str] = []
    for anchor in result["style_anchors"]:
        anchor_path = root / anchor
        if not anchor_path.is_file():
            warnings.append(f"{anchor}: file missing on disk")
            continue
        is_dirty = anchor in dirty
        commit_info = None if is_dirty else git_last_commit_info(root, anchor)
        anchor_ts = anchor_path.stat().st_mtime if is_dirty or not commit_info else float(commit_info[0])
        anchor_sha = "working-tree" if is_dirty else (commit_info[1] if commit_info else None)

        reasons: list[str] = []
        if newest_asset_ts > 0:
            if anchor_ts + 60 < newest_asset_ts:
                reasons.append(f"older than {newest_asset_label} ({newest_asset_sha})")
            elif anchor_sha and newest_asset_sha and anchor_sha == newest_asset_sha and anchor_sha != "working-tree":
                reasons.append(
                    f"committed in same commit ({anchor_sha}) as runtime visual asset edits — verify it was captured AFTER final asset tweaks"
                )
        if newest_live_ts > 0 and anchor_ts + 60 < newest_live_ts:
            reasons.append("older than newest live_screenshots capture")
        if reasons:
            warnings.append(f"{anchor}: {'; '.join(reasons)}")
    result["stale_anchor_warnings"] = warnings

    return result


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Discover project rules, glossary, ADRs, art bibles, style anchors, and ignored dirs"
    )
    parser.add_argument(
        "--root", type=str, default=".", help="Workspace root directory"
    )
    args = parser.parse_args()
    info = discover_anchors(Path(args.root))
    print(json.dumps(info, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())

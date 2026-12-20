"""Load the whole design library, run cross-file checks and build `index.json`.

Standard library only. Per-file rules live in `library_docs.py` (teardowns, patterns, profiles)
and `library_principles.py` (principles).
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from library_docs import (
    KIND_BY_DIR,
    MAX_LINES,
    Doc,
    Report,
    by_kind,
    check_membership,
    check_pattern_numbers,
    check_refs,
    cited_principles,
    lead,
    parse_markdown,
    validate_pattern,
    validate_profile,
    validate_teardown,
)
from library_principles import check_principle_links, principle_entries, validate_principle

MARKDOWN_VALIDATORS = {"teardown": validate_teardown, "pattern": validate_pattern, "principle": validate_principle}
LAYOUT = (("teardowns", "*.md"), ("patterns", "*.md"), ("principles", "*.md"), ("profiles", "*.json"))


def load_doc(path: Path, root: Path, report: Report) -> Doc | None:
    """Parse and validate one library file on its own (no cross-references)."""
    where = path.relative_to(root).as_posix() if path.is_relative_to(root) else path.as_posix()
    kind = KIND_BY_DIR.get(path.parent.name)
    if kind is None:
        report.error(where, "只能校验 " + "、".join(f"{sub}/" for sub in KIND_BY_DIR) + " 下的文件")
        return None
    text = path.read_text(encoding="utf-8")
    if kind == "profile":
        try:
            meta = json.loads(text)
        except json.JSONDecodeError as exc:
            report.error(where, f"JSON 无法解析：{exc.msg}", exc.lineno)
            return None
        if not isinstance(meta, dict):
            report.error(where, "档案必须是 JSON 对象")
            return None
        doc = Doc(kind, path, where, meta)
        validate_profile(doc, report)
        return doc
    doc = parse_markdown(kind, path, where, text, report)
    if doc is None:
        return None
    MARKDOWN_VALIDATORS[kind](doc, report)
    count, limit = len(text.splitlines()), MAX_LINES[kind]
    if count > limit:
        report.error(where, f"共 {count} 行，上限 {limit} 行")
    return doc


def load_library(root: Path, report: Report) -> list[Doc]:
    docs: list[Doc] = []
    for sub, glob in LAYOUT:
        for path in sorted((root / sub).glob(glob)):
            doc = load_doc(path, root, report)
            if doc is not None:
                docs.append(doc)
    return docs


def check_doc_refs(doc: Doc, grouped: dict[str, dict[str, Doc]], report: Report) -> None:
    for _, no, line in doc.rows():
        check_refs(line, no, doc.where, grouped, report)


def build_index(docs: list[Doc]) -> dict[str, Any]:
    def entries(kind: str, keys: tuple[str, ...], extra) -> list[dict[str, Any]]:
        picked = sorted((d for d in docs if d.kind == kind), key=lambda d: d.id)
        return [
            {"id": d.id, **{k: d.meta.get(k) for k in keys}, **extra(d), "path": f"{d.path.parent.name}/{d.path.name}"}
            for d in picked
        ]

    return {
        "formatVersion": 1,
        "teardowns": entries(
            "teardown",
            ("title", "originalTitle", "year", "scale", "profiles", "laws", "patterns", "tags"),
            lambda d: {"principles": cited_principles(d), "coreToy": lead(d, "核心玩具")},
        ),
        "patterns": entries(
            "pattern",
            ("title", "laws", "teardowns"),
            lambda d: {"principles": cited_principles(d), "problem": lead(d, "解决的问题")},
        ),
        "principles": principle_entries(docs),
        "profiles": entries("profile", ("title", "timeModel", "teardowns"), lambda d: {}),
    }


def validate_library(root: Path, report: Report) -> list[Doc]:
    docs = load_library(root, report)
    grouped = by_kind(docs)
    check_membership(grouped["teardown"], grouped["profile"], "profiles", "档案", report)
    check_membership(grouped["teardown"], grouped["pattern"], "patterns", "模式", report)
    check_principle_links(grouped, report)
    for pattern in grouped["pattern"].values():
        check_pattern_numbers(pattern, grouped["teardown"], report)
    for doc in docs:
        check_doc_refs(doc, grouped, report)
    index_path = root / "index.json"
    if not index_path.is_file():
        report.error("index.json", "缺少索引，运行 library.py index")
    else:
        try:
            current = json.loads(index_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            current = None
        if current != build_index(docs):
            report.error("index.json", "索引已过期，运行 library.py index")
    return docs


def write_index(root: Path, docs: list[Doc]) -> Path:
    path = root / "index.json"
    path.write_text(json.dumps(build_index(docs), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return path

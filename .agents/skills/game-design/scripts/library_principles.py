"""Principles layer of the design library: the psychology and design theory behind fun, engagement and compulsion.

Validates `principles/<id>.md` on its own, plus the cross-file rules that tie teardowns and patterns to principles.
Standard library only; format in `../library/README.md`, synthesis in `../references/player-psychology.md`.
"""

from __future__ import annotations

import re
from typing import Any

from library_docs import (
    SOURCE_REF_RE,
    TEARDOWN_REF_RE,
    Doc,
    Report,
    check_common_meta,
    check_facts,
    check_sections,
    check_source_usage,
    check_sources,
    cited_principles,
    ids,
    lead,
)

PRINCIPLE_SECTIONS = ("定义", "机制", "证据", "在游戏里", "设计杠杆", "过量与误用", "观测信号", "常见误读")
LAYERS = {
    "need": "需求：人为什么愿意开始玩",
    "experience": "体验：玩的那一刻在发生什么",
    "craft": "判据：怎样让体验被看懂、记住、越玩越深",
    "reinforce": "强化：为什么回来、为什么停不下",
    "boundary": "边界：投入与成瘾的分界和监管红线",
}
EVIDENCE = {
    "strong": "多项独立重复研究或元分析支持",
    "moderate": "有实证，但效应大小、边界条件或向游戏的迁移有限",
    "contested": "有重要的失败重复或公开争论",
    "practitioner": "设计实践者的框架，缺系统实证",
}
# A teardown's 心理机制 must explain both why a moment is fun and why players come back.
PLAY_LAYERS = frozenset({"need", "experience", "craft"})
RETURN_LAYERS = frozenset({"reinforce"})
MIN_GAME_EXAMPLES = 2


def validate_principle(doc: Doc, report: Report) -> None:
    meta = doc.meta
    check_common_meta(doc, report)
    if not isinstance(meta.get("originalTitle"), str) or not meta["originalTitle"].strip():
        report.error(doc.where, "originalTitle 必须是非空字符串（理论的通行原名）")
    if meta.get("layer") not in LAYERS:
        report.error(doc.where, f"layer 必须是 {' | '.join(LAYERS)}")
    if meta.get("evidence") not in EVIDENCE:
        report.error(doc.where, f"evidence 必须是 {' | '.join(EVIDENCE)}")
    for key in ("symptoms", "aliases"):
        phrases = meta.get(key, [])
        if not isinstance(phrases, list) or not all(isinstance(p, str) and p.strip() for p in phrases):
            report.error(doc.where, f"{key} 必须是非空字符串组成的数组")
    related = meta.get("related")
    if not (isinstance(related, list) and all(isinstance(x, str) for x in related) and len(set(related)) == len(related)):
        report.error(doc.where, "related 必须是不重复的原理标识数组（可为空）")
    elif doc.id in related:
        report.error(doc.where, "related 不能包含自己")
    source_ids = check_sources(doc, report)
    check_sections(doc, PRINCIPLE_SECTIONS, report)
    check_facts(doc, report, SOURCE_REF_RE, strict=("证据",))
    check_source_usage(doc, source_ids, report)
    if "在游戏里" in doc.sections:
        shown = {tid for _, line in doc.sections["在游戏里"] for tid, _ in TEARDOWN_REF_RE.findall(line)}
        if len(shown) < MIN_GAME_EXAMPLES:
            report.error(doc.where, f"「在游戏里」至少引用 {MIN_GAME_EXAMPLES} 份不同的拆解，现有 {len(shown)} 份")


def check_principle_links(grouped: dict[str, dict[str, Doc]], report: Report) -> None:
    principles = grouped["principle"]
    for doc in principles.values():
        for pid in ids(doc.meta.get("related")):
            if pid not in principles:
                report.error(doc.where, f"related 里的 {pid} 没有对应的原理文件")
    for doc in grouped["teardown"].values():
        cited = cited_principles(doc)
        if not cited or any(pid not in principles for pid in cited):
            continue  # missing or dangling refs are reported elsewhere
        layers = {principles[pid].meta.get("layer") for pid in cited}
        if not layers & PLAY_LAYERS:
            report.error(doc.where, "「心理机制」至少要有一条讲玩的时候为什么好玩（need、experience 或 craft 层的原理）")
        if not layers & RETURN_LAYERS:
            report.error(doc.where, "「心理机制」至少要有一条讲玩家为什么回来（reinforce 层的原理）")


def principle_teardown_refs(doc: Doc) -> list[dict[str, Any]]:
    """Keep opposite uses of a case separate, even when both occur on one line."""
    found: dict[tuple[str, bool], dict[str, Any]] = {}
    for no, line in doc.sections.get("在游戏里", []):
        labelled = bool(re.match(r"^\s*(?:[-*]\s+)?(?:\*\*)?反例(?:\*\*|[：:。\s])", line))
        for tid, section in TEARDOWN_REF_RE.findall(line):
            target = f"{tid}#{section}" if section else tid
            counterexample = section == "反例" or labelled
            key = (target, counterexample)
            if key not in found:
                found[key] = {
                    "id": tid, "section": section, "target": target,
                    "relation": "counterexample" if counterexample else "example",
                    "counterexample": counterexample, "source": f"{doc.where}#在游戏里",
                    "line": no, "context": line.strip(),
                }
            elif no != found[key]["line"]:
                lines = found[key].setdefault("additionalLines", [])
                if not lines or lines[-1] != no:
                    lines.append(no)
    return list(found.values())


def principle_entries(docs: list[Doc]) -> list[dict[str, Any]]:
    citers: dict[str, dict[str, list[str]]] = {}
    for doc in sorted(docs, key=lambda d: d.id):
        if doc.kind in ("teardown", "pattern"):
            for pid in cited_principles(doc):
                citers.setdefault(pid, {"teardown": [], "pattern": []})[doc.kind].append(doc.id)
    return [
        {
            "id": d.id,
            **{k: d.meta.get(k) for k in ("title", "originalTitle", "layer", "evidence", "related")},
            **{k: d.meta[k] for k in ("symptoms", "aliases") if k in d.meta},
            "definition": lead(d, "定义"),
            "teardowns": citers.get(d.id, {}).get("teardown", []),
            "teardownRefs": principle_teardown_refs(d),
            "patterns": citers.get(d.id, {}).get("pattern", []),
            "path": f"{d.path.parent.name}/{d.path.name}",
        }
        for d in sorted((d for d in docs if d.kind == "principle"), key=lambda d: d.id)
    ]

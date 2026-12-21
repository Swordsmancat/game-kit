"""Structural prescreen for visual-first design cards (`../references/design-generation.md`).

Standard library only. Checks structure, text budgets, library references and the SVG gameplay diagram;
it never judges whether a design is fun.
"""

from __future__ import annotations

import json
import re
import unicodedata
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

from library_docs import (
    ANY_MARKER_RE,
    PATTERN_REF_RE,
    PRINCIPLE_REF_RE,
    PROFILE_REF_RE,
    SHAPE_METRICS,
    TEARDOWN_REF_RE,
    Doc,
    Report,
    check_refs,
)

CARD_MAX_LINES = 32
CARD_MAX_CHARS = 700
INLINE_LIMITS = {
    "主乐趣": 20,
    "核心操作": 20,
    "欲望": 40,
    "操作手感": 40,
    "兑现": 40,
    "难度拆分": 80,
    "掌握后": 50,
}
DISTINCT_FIELDS = ("主乐趣", "核心操作", "核心张力")
LESSON_FIELDS = ("misread", "signal", "adjust", "transfer", "remove")
DIFFICULTY_PREFIXES = ("理解", "决策", "执行")
# Label -> character limit for its inline text and for each of its sub-items, in card order.
FIELD_LIMITS = {
    "一句话": 30,
    **INLINE_LIMITS,
    "三步": 25,
    "核心张力": 40,
    "为什么好玩": 60,
    "借用": 60,
    "改动": 60,
    "新选择": 60,
    "规则交互": 40,
    "游戏形状": 40,
    "对照": 80,
    "反例": 60,
    "砍掉": 40,
}
STEP_PREFIXES = ("看到", "操作", "结果")
NO_PROFILE = "无档案"
DIAGRAM_RE = re.compile(r"^!\[[^\]]*\]\(([^)\s]+\.svg)\)$")
ITEM_RE = re.compile(r"^- \*\*([^*]+)\*\*\s*[:：]?\s*(.*)$")
SUBITEM_RE = re.compile(r"^\s+(?:[-*]|\d+\.)\s+(.+)$")
SHAPE_DECL_RE = re.compile(r"^([A-Za-z]+)\s*[:：]\s*(\d+(?:\.\d+)?)")
SVG_SHAPES = {"rect", "circle", "ellipse", "path", "polygon", "polyline", "line"}
SVG_MIN_SHAPES = 15
SVG_MIN_TEXTS = 3
SVG_MAX_TEXT_CHARS = 80


def _parse(lines: list[str], where: str, report: Report) -> dict[str, dict[str, Any]]:
    fields: dict[str, dict[str, Any]] = {}
    current: str | None = None
    for no, line in enumerate(lines, 1):
        item = ITEM_RE.match(line)
        if item:
            current = item.group(1).strip()
            if current in fields:
                report.error(where, f"「{current}」重复填写，首次在第 {fields[current]['line']} 行", no)
            fields[current] = {"line": no, "text": item.group(2).strip(), "items": []}
        elif current in INLINE_LIMITS and line.strip():
            report.error(where, f"「{current}」必须写在字段同一行", no)
        elif current and (sub := SUBITEM_RE.match(line)):
            fields[current]["items"].append((no, sub.group(1).strip()))
    return fields


def _texts(field: dict[str, Any]) -> list[tuple[int, str]]:
    return [(field["line"], field["text"]), *field["items"]]


def _phrase(text: str) -> str:
    # Preserve meaningful symbols such as + and →. Semantic similarity belongs to the reviewer.
    folded = unicodedata.normalize("NFKC", text).casefold()
    return "".join(c for c in folded if not c.isspace() and unicodedata.category(c)[0] not in ("P", "C"))


def _difficulty_ok(text: str) -> bool:
    parts = text.split("／")
    return len(parts) == len(DIFFICULTY_PREFIXES) and all(
        part.startswith(prefix) and _phrase(part[len(prefix):])
        for prefix, part in zip(DIFFICULTY_PREFIXES, map(str.strip, parts))
    )


def _check_diagram(card: Path, rel: str, no: int, where: str, report: Report) -> None:
    path = card.parent / rel
    if not path.is_file():
        report.error(where, f"玩法示意图 {rel} 不存在", no)
        return
    try:
        root = ET.parse(path).getroot()
    except ET.ParseError as exc:
        report.error(where, f"玩法示意图不是合法的 SVG：{exc}", no)
        return

    def tag(element: ET.Element) -> str:
        return element.tag.rsplit("}", 1)[-1]

    if tag(root) != "svg" or not root.get("viewBox"):
        report.error(where, "玩法示意图的根节点必须是带 viewBox 的 <svg>", no)
    shapes = sum(1 for el in root.iter() if tag(el) in SVG_SHAPES)
    labels = [text for el in root.iter() if tag(el) == "text" and (text := "".join(el.itertext()).strip())]
    chars = sum(len(text) for text in labels)
    if shapes < SVG_MIN_SHAPES:
        report.error(where, f"玩法示意图只有 {shapes} 个图形，要画出具体物件（至少 {SVG_MIN_SHAPES} 个）", no)
    if len(labels) < SVG_MIN_TEXTS:
        report.error(where, f"玩法示意图至少要有 {SVG_MIN_TEXTS} 处标注（看到、操作、结果）", no)
    if chars > SVG_MAX_TEXT_CHARS:
        report.error(where, f"玩法示意图里共 {chars} 字，上限 {SVG_MAX_TEXT_CHARS} 字：用画面表达，不写段落", no)


def _check_shape(field: dict[str, Any], profiles: dict[str, Doc], where: str, report: Report) -> list[dict[str, Any]]:
    named = PROFILE_REF_RE.findall(field["text"])
    if len(named) > 1 or (not named and NO_PROFILE not in field["text"]):
        report.error(where, f"「游戏形状」要写明一个品类档案 [档案:<id>]，库里没有对应品类就写「{NO_PROFILE}」", field["line"])
        return []
    if named and named[0] not in profiles:
        return []
    reference = profiles[named[0]].meta["shapeReference"] if named else {}
    declared: dict[str, float] = {}
    for no, item in field["items"]:
        decl = SHAPE_DECL_RE.match(item)
        if not decl:
            report.error(where, "形状条目要写成「指标: 数值」", no)
        elif decl.group(1) not in SHAPE_METRICS:
            report.error(where, f"未登记的指标 {decl.group(1)}（可用：{', '.join(SHAPE_METRICS)}）", no)
        else:
            declared[decl.group(1)] = float(decl.group(2))
    for metric in reference or SHAPE_METRICS:
        if metric not in declared:
            report.error(where, f"缺少指标 {metric}（{SHAPE_METRICS[metric]}）", field["line"])
    rows = []
    for metric, value in declared.items():
        bounds = reference.get(metric, {}).get("range")
        rows.append({
            "metric": metric,
            "declared": value,
            "reference": bounds,
            "inRange": bounds[0] <= value <= bounds[1] if bounds else None,
        })
    return rows


def check_card(card: Path, docs: dict[str, dict[str, Doc]], report: Report) -> tuple[list[dict[str, Any]], dict[str, tuple[int, str]]]:
    """Return shape comparisons and the line and normalized phrase for each deck comparison."""
    where = card.as_posix()
    try:
        lines = card.read_text(encoding="utf-8").splitlines()
    except (OSError, UnicodeError) as exc:
        report.error(where, f"无法读取设计卡：{exc}")
        return [], {}
    if len(lines) > CARD_MAX_LINES:
        report.error(where, f"共 {len(lines)} 行，上限 {CARD_MAX_LINES} 行")
    for no, line in enumerate(lines, 1):
        check_refs(line, no, where, docs, report)
    diagrams = [(no, m.group(1)) for no, line in enumerate(lines, 1) if (m := DIAGRAM_RE.match(line.strip()))]
    if not diagrams:
        report.error(where, "缺少玩法示意图：标题下一行写 ![玩法示意](<卡名>.svg)")
    for no, rel in diagrams:
        _check_diagram(card, rel, no, where, report)

    fields = _parse(lines, where, report)
    phrases: dict[str, tuple[int, str]] = {}
    total = 0
    for label, limit in FIELD_LIMITS.items():
        field = fields.get(label)
        if field is None:
            report.error(where, f"缺少「{label}」")
            continue
        texts = [(no, ANY_MARKER_RE.sub("", text).strip()) for no, text in _texts(field)]
        if label in INLINE_LIMITS or label in DISTINCT_FIELDS:
            phrase = _phrase("".join(text for _, text in texts))
            if not phrase:
                report.error(where, f"「{label}」为空", field["line"])
                continue
            if label in DISTINCT_FIELDS:
                phrases[label] = (field["line"], phrase)
            if label == "难度拆分" and not _difficulty_ok(texts[0][1]):
                report.error(where, "「难度拆分」须按「理解…／决策…／执行…」依次写全三项", field["line"])
        elif label != "游戏形状" and not any(text for _, text in texts):
            report.error(where, f"「{label}」为空", field["line"])
            continue
        for no, text in texts:
            size = len(text)
            total += size
            if size > limit:
                report.error(where, f"「{label}」这一条 {size} 字，上限 {limit} 字", no)
    if total > CARD_MAX_CHARS:
        report.error(where, f"全卡文字 {total} 字，上限 {CARD_MAX_CHARS} 字：让示意图替你说话")

    steps = fields.get("三步")
    if steps and [text[:2] for _, text in steps["items"]] != list(STEP_PREFIXES):
        report.error(where, "「三步」要正好三条，依次以 看到、操作、结果 开头", steps["line"])
    interactions = fields.get("规则交互")
    if interactions:
        count = sum(1 for _, text in interactions["items"] if "→" in text)
        if count < 3:
            report.error(where, f"「规则交互」至少要 3 条「A × B → 结果」，现有 {count} 条", interactions["line"])
    why = fields.get("为什么好玩")
    if why and not any(PRINCIPLE_REF_RE.search(text) for _, text in _texts(why)):
        report.error(where, "「为什么好玩」要引用至少一条原理，如 [原理:flow]", why["line"])
    shape = fields.get("游戏形状")
    contrast = fields.get("对照")
    if shape and contrast and PROFILE_REF_RE.search(shape["text"]) and not any(
        TEARDOWN_REF_RE.search(text) or PATTERN_REF_RE.search(text) for _, text in _texts(contrast)
    ):
        report.error(where, "「对照」要引用库里的反例或模式，如 [拆解:balatro#反例]、[模式:near-miss-retry]", contrast["line"])
    rows = _check_shape(shape, docs["profile"], where, report) if shape else []
    return rows, phrases


def check_distinct(cards: list[Path], phrases: list[dict[str, tuple[int, str]]], report: Report) -> None:
    seen: dict[tuple[str, str], int] = {}
    for number, (card, fields) in enumerate(zip(cards, phrases), 1):
        for label, (line, phrase) in fields.items():
            first = seen.setdefault((label, phrase), number)
            if first != number:
                report.error(card.as_posix(), f"第 {number} 张卡的「{label}」与第 {first} 张卡重复，需重设计", line)


def _lesson_object(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    # The default JSON decoder silently overwrites duplicate keys.
    obj = {}
    for key, value in pairs:
        if key in obj:
            raise ValueError(f"学习记录的「{key}」键重复")
        obj[key] = value
    return obj


def check_lessons(path: Path, report: Report) -> None:
    where = path.as_posix()
    try:
        lessons = json.loads(path.read_text(encoding="utf-8-sig"), object_pairs_hook=_lesson_object)
    except (OSError, ValueError) as exc:
        report.error(where, f"无法读取学习记录 JSON：{exc}")
        return
    if not isinstance(lessons, list):
        report.error(where, "学习记录须为 JSON 数组，每张卡一个对象")
        return

    numbers: set[int] = set()
    seen: dict[tuple[str, ...], int] = {}
    for index, lesson in enumerate(lessons, 1):
        if not isinstance(lesson, dict):
            report.error(where, f"第 {index} 条学习记录须为对象")
            continue
        number = lesson.get("card")
        if type(number) is not int or number not in (1, 2, 3):
            report.error(where, f"第 {index} 条学习记录须有「card」，值为整数 1、2 或 3")
            continue
        label = f"第 {number} 张卡的学习记录"
        if number in numbers:
            report.error(where, f"{label}重复，检查第 {index} 条的「card」")
            continue
        numbers.add(number)
        for key in lesson:
            if key != "card" and key not in LESSON_FIELDS:
                report.error(where, f"{label}有多余字段「{key}」")
        phrases = []
        for key in LESSON_FIELDS:
            if key not in lesson:
                report.error(where, f"{label}缺少「{key}」")
                continue
            text = lesson[key]
            phrase = _phrase(ANY_MARKER_RE.sub("", text)) if isinstance(text, str) else ""
            if not any(c.isalnum() for c in phrase):
                report.error(where, f"{label}的「{key}」须为非空的具体短句")
                continue
            phrases.append(phrase)
        if len(phrases) == len(LESSON_FIELDS):
            first = seen.setdefault(tuple(phrases), number)
            if first != number:
                report.error(where, f"{label}与第 {first} 张卡五项全部重复，请按本卡的实际规则重写")
    for number in (1, 2, 3):
        if number not in numbers:
            report.error(where, f"缺少第 {number} 张卡的学习记录")

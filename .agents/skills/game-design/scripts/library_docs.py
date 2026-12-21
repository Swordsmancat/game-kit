"""Parse the design distillation library (`../library/`) and validate teardowns, patterns and profiles one file at a time.

Standard library only. Findings go into `Report`; nothing here prints or exits.
Principles live in `library_principles.py`; loading, cross-file checks and the index live in `library_store.py`.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

TEARDOWN_SECTIONS = (
    "入选依据", "核心玩具", "循环", "招牌时刻", "决策结构", "规则交互", "心理机制",
    "节奏与数值骨架", "前 60 秒", "反馈与美术签名", "可借的结构", "不可搬的外皮", "反例",
)
# Section that explains, per file kind, why the structure works; it must cite principles.
WHY_SECTION = {"teardown": "心理机制", "pattern": "机制"}
PATTERN_SECTIONS = ("解决的问题", "机制", "成立前提", "数值特征", "常见失败", "实例")
LOOP_LABELS = ("30 秒", "5 分钟", "一局", "局外")
SHAPE_METRICS = {
    "sessionMinutes": "一局的真实分钟数",
    "firstSpikeMinute": "一局内第一次质变出现在第几分钟",
    "contentPool": "一局可能遇到的可选内容条目数",
    "decisionsPerMinute": "每分钟有真实取舍的决策数",
}
MAX_LINES = {"teardown": 150, "pattern": 60, "principle": 90}
INTERACTION_RANGE = (3, 6)
MECHANISM_RANGE = (3, 6)
SCALES = ("minigame", "indie", "mid")
SOURCE_KINDS = (
    "postmortem", "talk", "interview", "wiki", "store", "review", "data", "news",
    "paper", "book", "essay", "standard", "regulation",
)
TIME_MODELS = ("action", "fixed-step")
COVERAGE_LEVELS = ("full", "partial", "none")
FEEL_MODES = ("auto", "human")
CONFIDENCE = ("sourced", "inferred")
LAWS = range(1, 8)
KIND_BY_DIR = {"teardowns": "teardown", "patterns": "pattern", "principles": "principle", "profiles": "profile"}
KINDS = tuple(KIND_BY_DIR.values())

INFER = "[推断]"
ID_RE = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
SOURCE_REF_RE = re.compile(r"\[S\d+(?:\s*[,，]\s*S\d+)*\]")
TEARDOWN_REF_RE = re.compile(r"\[拆解:([a-z0-9-]+)(?:#([^\]]+))?\]")
PATTERN_REF_RE = re.compile(r"\[模式:([a-z0-9-]+)\]")
PROFILE_REF_RE = re.compile(r"\[档案:([a-z0-9-]+)\]")
PRINCIPLE_REF_RE = re.compile(r"\[原理:([a-z0-9-]+)\]")
ANY_MARKER_RE = re.compile(r"\[(?:S\d+(?:\s*[,，]\s*S\d+)*|推断|(?:拆解|模式|档案|原理):[^\]]+)\]")
LABEL_RE = re.compile(r"^\s*(?:(?:[-*]|\d+\.)\s+)?(?:\*\*[^*]+\*\*\s*[:：]?)?")
BOLD_RE = re.compile(r"\*\*([^*]+)\*\*")
BOOK_TITLE_RE = re.compile(r"《[^》]*》")
DIGIT_RE = re.compile(r"[0-9０-９]")
NUMBER_RE = re.compile(r"(?<![A-Za-z\d.])\d+(?:\.\d+)?")
DIMENSION_RE = re.compile(r"(?<![\d.])[23]D(?![A-Za-z])")
DATE_RE = re.compile(r"\d{4}-\d{2}-\d{2}")
SPACE_BEFORE_PUNCT_RE = re.compile(r"\s+(?=[。；，、：）」])")


@dataclass
class Report:
    problems: list[dict[str, Any]] = field(default_factory=list)
    warnings: list[dict[str, Any]] = field(default_factory=list)

    def error(self, where: str, message: str, line: int | None = None) -> None:
        self.problems.append(_finding(where, message, line))

    def warn(self, where: str, message: str) -> None:
        self.warnings.append(_finding(where, message, None))

    @property
    def ok(self) -> bool:
        return not self.problems


@dataclass
class Doc:
    kind: str
    path: Path
    where: str
    meta: dict[str, Any]
    order: list[str] = field(default_factory=list)
    sections: dict[str, list[tuple[int, str]]] = field(default_factory=dict)

    @property
    def id(self) -> str:
        return self.path.stem

    def rows(self):
        for section, rows in self.sections.items():
            for no, line in rows:
                yield section, no, line


def _finding(where: str, message: str, line: int | None) -> dict[str, Any]:
    return {"file": where, "line": line, "message": message} if line else {"file": where, "message": message}


def _is_text(value: Any) -> bool:
    return isinstance(value, str) and bool(value.strip())


def _is_text_list(value: Any) -> bool:
    return isinstance(value, list) and bool(value) and all(_is_text(x) for x in value)


def _is_id_list(value: Any, allow_empty: bool = False) -> bool:
    return (
        isinstance(value, list)
        and (allow_empty or bool(value))
        and all(isinstance(x, str) and ID_RE.fullmatch(x) for x in value)
        and len(set(value)) == len(value)
    )


def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _is_laws(value: Any) -> bool:
    return isinstance(value, list) and bool(value) and all(_is_int(x) and x in LAWS for x in value) and len(set(value)) == len(value)


def ids(value: Any) -> list[str]:
    return [x for x in value if isinstance(x, str)] if isinstance(value, list) else []


def cited_principles(doc: Doc) -> list[str]:
    """Principles cited in the section that explains why this teardown or pattern works."""
    section = WHY_SECTION.get(doc.kind)
    return sorted({pid for _, line in doc.sections.get(section, []) for pid in PRINCIPLE_REF_RE.findall(line)})


def parse_markdown(kind: str, path: Path, where: str, text: str, report: Report) -> Doc | None:
    lines = text.splitlines()
    if not lines or lines[0].strip() != "---":
        report.error(where, "第一行必须是 ---，后接 JSON 头", 1)
        return None
    end = next((i for i in range(1, len(lines)) if lines[i].strip() == "---"), None)
    if end is None:
        report.error(where, "JSON 头缺少结尾的 ---")
        return None
    try:
        meta = json.loads("\n".join(lines[1:end]))
    except json.JSONDecodeError as exc:
        report.error(where, f"JSON 头无法解析：{exc.msg}", exc.lineno + 1)
        return None
    if not isinstance(meta, dict):
        report.error(where, "JSON 头必须是对象", 2)
        return None
    doc = Doc(kind, path, where, meta)
    current: str | None = None
    for no, line in enumerate(lines[end + 1:], start=end + 2):
        if line.startswith("## "):
            current = line[3:].strip()
            doc.order.append(current)
            doc.sections.setdefault(current, [])
        elif not line.strip() or line.startswith("# "):
            continue
        elif current is None:
            report.error(where, "正文必须写在 ## 章节下", no)
        else:
            doc.sections[current].append((no, line))
    return doc


def check_common_meta(doc: Doc, report: Report) -> None:
    meta = doc.meta
    if meta.get("formatVersion") != 1:
        report.error(doc.where, "formatVersion 必须是 1")
    if meta.get("id") != doc.id or not ID_RE.fullmatch(doc.id):
        report.error(doc.where, "id 必须等于文件名，且只用小写字母、数字和短横线")
    if not _is_text(meta.get("title")):
        report.error(doc.where, "title 必须是非空字符串")


def check_sections(doc: Doc, expected: tuple[str, ...], report: Report) -> None:
    dupes = sorted({s for s in doc.order if doc.order.count(s) > 1})
    missing = [s for s in expected if s not in doc.sections]
    extra = [s for s in doc.order if s not in expected]
    for section in dupes:
        report.error(doc.where, f"章节「{section}」重复")
    if missing:
        report.error(doc.where, "缺少章节：" + "、".join(missing))
    if extra:
        report.error(doc.where, "多余章节：" + "、".join(extra))
    if not (dupes or missing or extra) and doc.order != list(expected):
        report.error(doc.where, "章节顺序应为：" + " / ".join(expected))
    for section in expected:
        if section in doc.sections and not doc.sections[section]:
            report.error(doc.where, f"章节「{section}」为空")


def check_facts(doc: Doc, report: Report, ref_re: re.Pattern[str], strict: tuple[str, ...] = ()) -> None:
    """Lines with digits need a reference or [推断]; lines in `strict` sections need a reference."""
    for section, no, line in doc.rows():
        if ref_re.search(line):
            continue
        if section in strict:
            report.error(doc.where, f"「{section}」的每一行都要带 [S#] 来源", no)
        elif INFER not in line and DIGIT_RE.search(BOOK_TITLE_RE.sub("", LABEL_RE.sub("", line, count=1))):
            report.error(doc.where, "含数字的行必须带来源标记或 [推断]", no)


def check_sources(doc: Doc, report: Report) -> list[str]:
    sources = doc.meta.get("sources")
    if not isinstance(sources, list) or not sources:
        report.error(doc.where, "sources 不能为空")
        return []
    ids: list[str] = []
    for i, source in enumerate(sources):
        label = f"sources[{i}]"
        if not isinstance(source, dict):
            report.error(doc.where, f"{label} 必须是对象")
            continue
        sid = source.get("id")
        if not (isinstance(sid, str) and re.fullmatch(r"S\d+", sid)) or sid in ids:
            report.error(doc.where, f"{label}.id 必须是不重复的 S<数字>")
        else:
            ids.append(sid)
        if source.get("kind") not in SOURCE_KINDS:
            report.error(doc.where, f"{label}.kind 必须是 {' | '.join(SOURCE_KINDS)}")
        if not _is_text(source.get("title")):
            report.error(doc.where, f"{label}.title 必须是非空字符串")
        if not str(source.get("url", "")).startswith(("http://", "https://")):
            report.error(doc.where, f"{label}.url 必须是 http(s) 链接")
        if not DATE_RE.fullmatch(str(source.get("accessed", ""))):
            report.error(doc.where, f"{label}.accessed 必须是 YYYY-MM-DD 访问日期")
    return ids


def check_source_usage(doc: Doc, source_ids: list[str], report: Report) -> None:
    """Every [S#] in the body must exist, and every source must be cited."""
    cited: set[str] = set()
    for _, no, line in doc.rows():
        for ref in SOURCE_REF_RE.findall(line):
            for sid in re.findall(r"S\d+", ref):
                cited.add(sid)
                if sid not in source_ids:
                    report.error(doc.where, f"引用了不存在的来源 {sid}", no)
    unused = [sid for sid in source_ids if sid not in cited]
    if unused:
        report.error(doc.where, "来源未被正文引用：" + "、".join(unused))


def validate_teardown(doc: Doc, report: Report) -> None:
    meta = doc.meta
    check_common_meta(doc, report)
    if not _is_text(meta.get("originalTitle")):
        report.error(doc.where, "originalTitle 必须是非空字符串")
    if not (_is_int(meta.get("year")) and 1970 <= meta["year"] <= 2100):
        report.error(doc.where, "year 必须是年份整数")
    if not _is_text_list(meta.get("platforms")):
        report.error(doc.where, "platforms 必须是非空字符串数组")
    if meta.get("scale") not in SCALES:
        report.error(doc.where, f"scale 必须是 {' | '.join(SCALES)}")
    if not _is_id_list(meta.get("profiles")):
        report.error(doc.where, "profiles 必须是非空且不重复的档案标识数组")
    if not _is_laws(meta.get("laws")):
        report.error(doc.where, "laws 必须是 1–7 之间不重复的整数数组")
    if not _is_id_list(meta.get("patterns"), allow_empty=True):
        report.error(doc.where, "patterns 必须是不重复的模式标识数组")
    if not _is_text_list(meta.get("tags")):
        report.error(doc.where, "tags 必须是非空字符串数组")
    source_ids = check_sources(doc, report)
    check_sections(doc, TEARDOWN_SECTIONS, report)
    check_facts(doc, report, SOURCE_REF_RE, strict=("入选依据",))
    check_source_usage(doc, source_ids, report)

    if "循环" in doc.sections:
        labels = {label.strip() for _, line in doc.sections["循环"] for label in BOLD_RE.findall(line)}
        missing = [label for label in LOOP_LABELS if label not in labels]
        if missing:
            report.error(doc.where, "「循环」缺少尺度：" + "、".join(missing))
    if "规则交互" in doc.sections:
        count = sum(1 for _, line in doc.sections["规则交互"] if line.startswith("- "))
        low, high = INTERACTION_RANGE
        if not low <= count <= high:
            report.error(doc.where, f"「规则交互」需要 {low}–{high} 条，现有 {count} 条")
    if "心理机制" in doc.sections:
        bullets = [(no, line) for no, line in doc.sections["心理机制"] if line.startswith("- ")]
        low, high = MECHANISM_RANGE
        if not low <= len(bullets) <= high:
            report.error(doc.where, f"「心理机制」需要 {low}–{high} 条，现有 {len(bullets)} 条")
        for no, line in bullets:
            if not PRINCIPLE_REF_RE.search(line):
                report.error(doc.where, "「心理机制」每一条都要引用原理 [原理:<id>]", no)


def validate_pattern(doc: Doc, report: Report) -> None:
    check_common_meta(doc, report)
    if not _is_laws(doc.meta.get("laws")):
        report.error(doc.where, "laws 必须是 1–7 之间不重复的整数数组")
    teardowns = doc.meta.get("teardowns")
    if not (_is_id_list(teardowns) and len(teardowns) >= 2):
        report.error(doc.where, "teardowns 至少要有 2 份不重复的拆解")
    check_sections(doc, PATTERN_SECTIONS, report)
    check_facts(doc, report, TEARDOWN_REF_RE)
    if "实例" in doc.sections:
        shown = {tid for _, line in doc.sections["实例"] for tid, _ in TEARDOWN_REF_RE.findall(line)}
        missing = [tid for tid in ids(teardowns) if tid not in shown]
        if missing:
            report.error(doc.where, "「实例」没有引用：" + "、".join(missing))
    if doc.sections.get("机制") and not cited_principles(doc):
        report.error(doc.where, "「机制」要引用至少一条原理 [原理:<id>]，说明这个结构为什么成立")


def validate_profile(doc: Doc, report: Report) -> None:
    meta = doc.meta
    check_common_meta(doc, report)
    if meta.get("timeModel") not in TIME_MODELS:
        report.error(doc.where, f"timeModel 必须是 {' | '.join(TIME_MODELS)}")
    teardowns = meta.get("teardowns")
    if not _is_id_list(teardowns):
        report.error(doc.where, "teardowns 必须是非空且不重复的拆解标识数组")
        teardowns = []
    elif len(teardowns) < 2:
        report.warn(doc.where, "只有 1 份拆解支撑，参考区间可信度低。若取舍依赖该区间，请另找样本核对。")
    shape = meta.get("shapeReference")
    if not isinstance(shape, dict) or not shape:
        report.error(doc.where, "shapeReference 必须是非空对象")
        shape = {}
    for metric, ref in shape.items():
        label = f"shapeReference.{metric}"
        if metric not in SHAPE_METRICS:
            report.error(doc.where, f"{label} 不是已登记的指标（{', '.join(SHAPE_METRICS)}）")
            continue
        if not isinstance(ref, dict):
            report.error(doc.where, f"{label} 必须是对象")
            continue
        bounds = ref.get("range")
        if not (
            isinstance(bounds, list) and len(bounds) == 2
            and all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in bounds)
            and 0 <= bounds[0] <= bounds[1]
        ):
            report.error(doc.where, f"{label}.range 必须是 [下界, 上界]，且 0 ≤ 下界 ≤ 上界")
        basis = ref.get("basis")
        if not _is_text_list(basis):
            report.error(doc.where, f"{label}.basis 必须是非空数组")
        else:
            for item in basis:
                tid, _, section = item.partition("#")
                if tid not in teardowns or section not in TEARDOWN_SECTIONS:
                    report.error(doc.where, f"{label}.basis「{item}」必须是本档案登记的拆解加章节，如 <拆解>#节奏与数值骨架")
        if ref.get("confidence") not in CONFIDENCE:
            report.error(doc.where, f"{label}.confidence 必须是 {' | '.join(CONFIDENCE)}")
    coverage = meta.get("coverage")
    if not isinstance(coverage, dict):
        report.error(doc.where, "coverage 必须是对象")
        return
    for key in ("sim", "agentPlaytest"):
        if coverage.get(key) not in COVERAGE_LEVELS:
            report.error(doc.where, f"coverage.{key} 必须是 {' | '.join(COVERAGE_LEVELS)}")
    if coverage.get("feel") not in FEEL_MODES:
        report.error(doc.where, f"coverage.feel 必须是 {' | '.join(FEEL_MODES)}")
    if not _is_text(coverage.get("notes")):
        report.error(doc.where, "coverage.notes 必须写明哪些判断自动化做不了")


def check_membership(teardowns: dict[str, Doc], others: dict[str, Doc], t_key: str, noun: str, report: Report) -> None:
    """`teardown.meta[t_key]` and `other.meta['teardowns']` must list each other."""
    for tid, doc in teardowns.items():
        for oid in ids(doc.meta.get(t_key)):
            if oid not in others:
                report.error(doc.where, f"{t_key} 里的 {oid} 没有对应的{noun}文件")
            elif tid not in ids(others[oid].meta.get("teardowns")):
                report.error(doc.where, f"声明了{noun} {oid}，但该{noun}的 teardowns 没有登记本拆解")
    for oid, doc in others.items():
        for tid in ids(doc.meta.get("teardowns")):
            if tid not in teardowns:
                report.error(doc.where, f"teardowns 里的 {tid} 没有对应的拆解文件")
            elif oid not in ids(teardowns[tid].meta.get(t_key)):
                report.error(doc.where, f"登记了拆解 {tid}，但该拆解的 {t_key} 没有声明本{noun}")


ATTRIBUTION_RE = re.compile(rf"{SOURCE_REF_RE.pattern}|{re.escape(INFER)}")


def _attributed_segments(row: str) -> list[tuple[str, bool]]:
    """Split a teardown row into (text, sourced) clauses; a clause belongs to the [S#] or [推断] that closes it."""
    segments: list[tuple[str, bool]] = []
    start = 0
    for marker in ATTRIBUTION_RE.finditer(row):
        segments.append((row[start:marker.start()], marker.group() != INFER))
        start = marker.end()
    tail = row[start:]
    if tail.strip():
        segments.append((tail, segments[-1][1] if segments else False))
    return [(ANY_MARKER_RE.sub("", text), sourced) for text, sourced in segments]


def check_pattern_numbers(pattern: Doc, teardowns: dict[str, Doc], report: Report) -> None:
    """A number in a pattern must appear in the cited teardown section and keep its [推断] status there."""
    for _, no, line in pattern.rows():
        refs = TEARDOWN_REF_RE.findall(line)
        if INFER in line or not refs:
            continue
        text = DIMENSION_RE.sub("", BOOK_TITLE_RE.sub("", ANY_MARKER_RE.sub("", LABEL_RE.sub("", line, count=1))))
        numbers = set(NUMBER_RE.findall(text))
        clauses = [
            clause
            for tid, section in refs
            if tid in teardowns
            for name, _, row in teardowns[tid].rows()
            if not section or name == section
            for clause in _attributed_segments(row)
        ]
        for number in sorted(numbers):
            token = re.compile(rf"(?<![\d.]){re.escape(number)}(?![\d.])")
            hits = [sourced for text, sourced in clauses if token.search(text)]
            if not hits:
                report.error(pattern.where, f"数字 {number} 不在所引拆解章节里；自己推算的数要标 [推断]", no)
            elif not any(hits):
                report.error(pattern.where, f"数字 {number} 在所引拆解里是 [推断]，这里也要标 [推断]", no)


def check_refs(line: str, no: int, where: str, docs: dict[str, dict[str, Doc]], report: Report) -> None:
    for tid, section in TEARDOWN_REF_RE.findall(line):
        if tid not in docs["teardown"]:
            report.error(where, f"引用了不存在的拆解 {tid}", no)
        elif section and section not in TEARDOWN_SECTIONS:
            report.error(where, f"拆解章节「{section}」不存在", no)
    for pid in PATTERN_REF_RE.findall(line):
        if pid not in docs["pattern"]:
            report.error(where, f"引用了不存在的模式 {pid}", no)
    for fid in PROFILE_REF_RE.findall(line):
        if fid not in docs["profile"]:
            report.error(where, f"引用了不存在的档案 {fid}", no)
    for pid in PRINCIPLE_REF_RE.findall(line):
        if pid not in docs["principle"]:
            report.error(where, f"引用了不存在的原理 {pid}", no)


def by_kind(docs: list[Doc]) -> dict[str, dict[str, Doc]]:
    return {kind: {d.id: d for d in docs if d.kind == kind} for kind in KINDS}


def lead(doc: Doc, section: str) -> str:
    """First row of a section without its label and markers, for the index."""
    rows = doc.sections.get(section) or []
    if not rows:
        return ""
    text = ANY_MARKER_RE.sub("", LABEL_RE.sub("", rows[0][1], count=1))
    return SPACE_BEFORE_PUNCT_RE.sub("", text).strip()

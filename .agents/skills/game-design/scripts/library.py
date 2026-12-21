#!/usr/bin/env python3
"""Design distillation library CLI: validate, index, search, principles, check-draft, check-card, check-deck.

Standard library only. The library lives in `../library/` (override with --library).
Format and workflow: `../library/README.md`; design card protocol: `../references/design-generation.md`.
"""

from __future__ import annotations

import argparse
import json
import re
import socket
import sys
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

from design_card import check_card, check_distinct, check_lessons
from library_docs import Doc, Report, by_kind, check_pattern_numbers, check_refs
from library_principles import principle_teardown_refs
from library_store import build_index, check_doc_refs, load_doc, load_library, validate_library, write_index

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

DEFAULT_LIBRARY = Path(__file__).resolve().parent.parent / "library"
MAX_TEARDOWN_HITS = 3
MAX_PATTERN_HITS = 5
MAX_PRINCIPLE_HITS = 4
PRINCIPLE_STOPWORDS = frozenset({
    "玩家", "游戏", "原理", "设计", "体验", "机制", "过程", "时候", "如何", "为什么", "一个", "一种", "没有",
})
LINK_TIMEOUT_S = 20
DEAD_HTTP_CODES = {404, 410}
USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"


def emit(payload: dict[str, Any], ok: bool) -> int:
    print(json.dumps(payload, ensure_ascii=False, indent=2))
    return 0 if ok else 1


def _probe(url: str) -> tuple[str, str]:
    """Return (verdict, detail). `dead`: the page or domain does not exist; `unverified`: blocked or unreachable."""
    request = urllib.request.Request(
        urllib.parse.quote(url, safe=":/?#[]@!$&'()*+,;=%~"),
        headers={"User-Agent": USER_AGENT, "Accept": "text/html,*/*", "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8"},
    )
    try:
        with urllib.request.urlopen(request, timeout=LINK_TIMEOUT_S) as response:
            return "ok", str(response.status)
    except urllib.error.HTTPError as exc:
        return ("dead" if exc.code in DEAD_HTTP_CODES else "unverified"), str(exc.code)
    except urllib.error.URLError as exc:
        return ("dead" if isinstance(exc.reason, socket.gaierror) else "unverified"), f"{type(exc.reason).__name__}: {exc.reason}"
    except ValueError as exc:
        return "dead", f"{type(exc).__name__}: {exc}"
    except OSError as exc:
        return "unverified", f"{type(exc).__name__}: {exc}"


def check_links(docs: list[Doc], report: Report) -> None:
    targets = [
        (doc.where, source["id"], source["url"])
        for doc in docs
        if doc.kind in ("teardown", "principle")
        for source in doc.meta.get("sources") or []
        if isinstance(source, dict) and isinstance(source.get("url"), str)
    ]
    urls = sorted({url for _, _, url in targets})
    with ThreadPoolExecutor(max_workers=8) as pool:
        status = dict(zip(urls, pool.map(_probe, urls)))
    for where, sid, url in targets:
        verdict, detail = status[url]
        if verdict == "dead":
            report.error(where, f"来源 {sid} 不存在（{detail}）：{url}")
        elif verdict == "unverified":
            report.warn(where, f"来源 {sid} 拒绝程序访问或网络不通（{detail}），需用阅读器人工确认：{url}")


def cmd_validate(args: argparse.Namespace) -> int:
    report = Report()
    if args.file:
        doc = load_doc(Path(args.file).resolve(), args.library, report)
        docs = [doc] if doc else []
        if doc:
            grouped = by_kind(load_library(args.library, Report()))
            check_doc_refs(doc, grouped, report)
            if doc.kind == "pattern":
                check_pattern_numbers(doc, grouped["teardown"], report)
    else:
        docs = validate_library(args.library, report)
        chassis_dir = args.library / "chassis"
        if chassis_dir.is_dir():
            for path in sorted(chassis_dir.glob("*.md")):
                _parse_chassis(path, report)
    if args.check_links:
        check_links(docs, report)
    return emit({"ok": report.ok, "files": len(docs), "problems": report.problems, "warnings": report.warnings}, report.ok)


def cmd_index(args: argparse.Namespace) -> int:
    report = Report()
    docs = load_library(args.library, report)
    path = write_index(args.library, docs)
    counts = {kind: len(items) for kind, items in by_kind(docs).items()}
    return emit({"ok": report.ok, "index": path.as_posix(), "counts": counts, "problems": report.problems}, report.ok)


def _load_valid(args: argparse.Namespace) -> tuple[list[Doc], Report]:
    report = Report()
    return load_library(args.library, report), report



def cmd_search(args: argparse.Namespace) -> int:
    docs, report = _load_valid(args)
    if not report.ok:
        return emit({"ok": False, "message": "库本身有错误，先运行 validate", "problems": report.problems}, False)
    index = build_index(docs)
    text = (args.text or "").lower()
    terms = [t for t in re.split(r"[\s,，、;；]+", text) if t]
    tags, laws = set(args.tags or []), set(args.laws or [])
    tokens = dict.fromkeys(t for t in re.findall(r"[a-z0-9]+(?:-[a-z0-9]+)*|[\u4e00-\u9fff]{2,}", text)
                           if len(t) >= 2 and t not in PRINCIPLE_STOPWORDS)
    # Spoken Mandarin often inserts 了 after a verb. Keep the original string for exact and full-text matches.
    spoken = re.sub(r"(?<=[换没去画改做拿加用按松等])了", "", text)

    def text_score(names: list[str], fields: list[str]) -> int:
        blob = " ".join(fields).lower()
        return sum(1 for n in names if n.lower() in text) + sum(1 for t in terms if t in blob)

    def top(entries: list[dict[str, Any]], score, limit: int, summary: str, keys: tuple[str, ...] = ()) -> list[dict[str, Any]]:
        scored = sorted(((score(e), e) for e in entries), key=lambda pair: (-pair[0], pair[1]["id"]))
        results: list[dict[str, Any]] = []
        for s, e in scored:
            if s <= 0 or len(results) >= limit:
                continue
            result = {
                "id": e["id"], "title": e["title"], "score": s, **{k: e[k] for k in keys},
                summary: e[summary], "path": (args.library / e["path"]).as_posix(),
            }
            results.append(result)
        return results

    teardowns = top(
        index["teardowns"],
        lambda t: 3 * (args.profile in t["profiles"]) + 2 * len(tags & set(t["tags"])) + len(laws & set(t["laws"]))
        + text_score([t["title"], t["originalTitle"], *t["tags"]], [t["title"], t["originalTitle"], t["coreToy"], *t["tags"]]),
        MAX_TEARDOWN_HITS,
        "coreToy",
    )
    picked = {t["id"] for t in teardowns}
    patterns = top(
        index["patterns"],
        lambda p: 2 * len(picked & set(p["teardowns"])) + len(laws & set(p["laws"])) + text_score([p["title"]], [p["title"], p["problem"]]),
        MAX_PATTERN_HITS,
        "problem",
    )
    picked_patterns = {p["id"] for p in patterns}
    principle_docs = by_kind(docs)["principle"]

    def principle_score(entry: dict[str, Any]) -> int:
        pid = entry["id"]
        basis: list[str] = []
        entry["matchBasis"] = basis
        if not args.text:
            # Score a work only once, even if the author and analyst cite one another.
            cited = picked.intersection(entry["teardowns"])
            examples = picked.intersection(ref["id"] for ref in entry["teardownRefs"])
            patterns = picked_patterns.intersection(entry["patterns"])
            basis.extend(f"拆解引用：{i}" for i in sorted(cited))
            basis.extend(f"原理举例：{i}" for i in sorted(examples))
            basis.extend(f"模式引用：{i}" for i in sorted(patterns))
            return 2 * (len(cited | examples) + len(patterns))
        if pid in tokens or pid in terms:
            basis.append(f"精确 ID：{pid}")
            return 100
        score = 0
        for key, label in (("symptoms", "玩家表达"), ("aliases", "同义词")):
            matches = [p for p in entry.get(key, []) if p.lower() in text or p.lower() in spoken]
            if matches:
                basis.append(f"{label}：{'、'.join(matches)}")
                score += 20
        doc = principle_docs[pid]
        title = f'{entry["title"]} {entry["originalTitle"]}'.lower()
        if any(t in title for t in tokens):
            basis.append(f'标题：{entry["title"]}')
            score += 10
        for section, rows in doc.sections.items():
            body = "\n".join(line for _, line in rows).lower()
            hit = next((t for t in tokens if t in body and "-" not in t), None)
            if hit:
                basis.append(f"原理全文：{section} / {hit}")
                score += 2
                break
        return score

    principles = top(index["principles"], principle_score, MAX_PRINCIPLE_HITS, "definition", ("layer", "evidence", "matchBasis"))
    payload: dict[str, Any] = {"ok": True, "teardowns": teardowns, "patterns": patterns, "principles": principles}
    if args.profile:
        profile = by_kind(docs)["profile"].get(args.profile)
        if profile is None:
            return emit({"ok": False, "message": f"档案 {args.profile} 不存在"}, False)
        payload["profile"] = {"id": profile.id, "shapeReference": profile.meta["shapeReference"], "coverage": profile.meta["coverage"]}
    return emit(payload, True)


CHASSIS_SECTIONS = ("最小动力学结构", "高上限扭转方向（Twist 例子）", "5 分钟后玩家会自发提出的 3 个实验", "退化预警与一票否决反例")


def _parse_chassis(path: Path, report: Report) -> dict[str, Any] | None:
    where = f"chassis/{path.name}"
    text = path.read_text(encoding="utf-8-sig")
    lines = text.splitlines()
    if len(lines) < 3 or lines[0].strip() != "---":
        report.error(where, "底盘文件缺少 JSON 头")
        return None
    try:
        end = lines.index("---", 1)
        meta = json.loads("\n".join(lines[1:end]))
    except (ValueError, json.JSONDecodeError) as exc:
        report.error(where, f"底盘 JSON 头无效：{exc}")
        return None
    for key in ("id", "title", "coreFantasy"):
        if not isinstance(meta.get(key), str) or not meta[key].strip():
            report.error(where, f"底盘缺少字段 {key}")
    if meta.get("id") != path.stem:
        report.error(where, f"底盘 id {meta.get('id')} 与文件名 {path.stem} 不一致")
    sections: dict[str, list[str]] = {}
    current: str | None = None
    for line in lines[end + 1 :]:
        if line.startswith("## "):
            current = line[3:].strip()
            sections[current] = []
        elif current is not None:
            sections[current].append(line)
    for sec in CHASSIS_SECTIONS:
        if not sections.get(sec) or not "\n".join(sections[sec]).strip():
            report.error(where, f"底盘缺少非空章节「{sec}」")
    return {
        "id": meta.get("id", path.stem),
        "title": meta.get("title", ""),
        "coreFantasy": meta.get("coreFantasy", ""),
        "referenceAnchors": meta.get("referenceAnchors", []),
        "tags": meta.get("tags", []),
        "path": path.as_posix(),
        "sections": {k: "\n".join(v).strip() for k, v in sections.items()},
    }


def _chassis(args: argparse.Namespace) -> int:
    report = Report()
    chassis_dir = args.library / "chassis"
    paths = {p.stem: p for p in sorted(chassis_dir.glob("*.md")) if p.is_file()} if chassis_dir.is_dir() else {}
    if not paths:
        report.error("chassis", "未找到玩法底盘文件")
        return emit({"ok": False, "problems": report.problems}, False)
    requested = dict.fromkeys(args.ids) if args.ids else sorted(paths)
    items: list[dict[str, Any]] = []
    for cid in requested:
        if cid not in paths:
            report.error("chassis", f"不存在的玩法底盘 {cid}")
            continue
        parsed = _parse_chassis(paths[cid], report)
        if parsed:
            items.append(parsed)
    if not report.ok:
        return emit({"ok": False, "problems": report.problems}, False)
    if not args.ids:
        catalog = {
            item["id"]: {
                "title": item["title"],
                "coreFantasy": item["coreFantasy"],
                "tags": item["tags"],
                "referenceAnchors": item["referenceAnchors"],
            }
            for item in items
        }
        return emit({"ok": True, "catalog": catalog}, True)
    return emit({"ok": True, "chassis": items}, True)


def _principles(args: argparse.Namespace) -> int:
    report = Report()
    paths = {p.stem: p for p in (args.library / "principles").glob("*.md") if p.is_file()}
    if not paths:
        report.error("principles", "未找到原理文件")
    docs: list[Doc] = []
    if not args.ids and (args.include or args.related):
        report.error("principles", "追加资料须先指定原理 ID")
    for name in args.include:
        if name not in ("证据", "在游戏里", "常见误读", "来源"):
            report.error("principles", f"不支持的追加资料 {name}")
    requested = dict.fromkeys(args.ids) if args.ids else sorted(paths)
    for pid in requested:
        if pid not in paths:
            report.error("principles", f"不存在的原理 {pid}")
            continue
        doc = load_doc(paths[pid], args.library, report)
        if doc:
            docs.append(doc)
    if not report.ok:
        return emit({"ok": False, "problems": report.problems}, False)
    if not args.ids:
        return emit({"ok": True, "catalog": {d.id: d.meta["title"] for d in docs}}, True)
    sections = ["定义", "机制", "设计杠杆", "过量与误用", "观测信号"]
    sections.extend(name for name in dict.fromkeys(args.include) if name != "来源")
    readings = [
        {
            "id": d.id, "title": d.meta["title"], "evidence": d.meta["evidence"], "path": d.path.as_posix(),
            "sections": {name: "\n".join(line for _, line in d.sections[name]) for name in sections},
            **({"sources": d.meta["sources"]} if "来源" in args.include else {}),
            **({"related": d.meta["related"]} if args.related else {}),
            **({"teardownRefs": principle_teardown_refs(d)} if "在游戏里" in args.include else {}),
        }
        for d in docs
    ]
    return emit({"ok": True, "principles": readings}, True)


def _check_draft(args: argparse.Namespace) -> int:
    docs, report = _load_valid(args)
    if not report.ok:
        return emit({"ok": False, "message": "库本身有错误，先运行 validate", "problems": report.problems}, False)
    grouped = by_kind(docs)
    for draft in args.drafts:
        where = draft.as_posix()
        try:
            text = draft.read_text(encoding="utf-8-sig")
        except (OSError, UnicodeError) as exc:
            report.error(where, f"无法读取草稿：{exc}")
            continue
        if not text.strip():
            report.error(where, "草稿为空")
        for no, line in enumerate(text.splitlines(), 1):
            check_refs(line, no, where, grouped, report)
    return emit({"ok": report.ok, "scope": "draft-references", "problems": report.problems}, report.ok)


def cmd_check_card(args: argparse.Namespace) -> int:
    docs, library_report = _load_valid(args)
    if not library_report.ok:
        return emit({"ok": False, "message": "库本身有错误，先运行 validate", "problems": library_report.problems}, False)
    report = Report()
    grouped = by_kind(docs)
    results = [check_card(card, grouped, report) for card in args.cards]
    if args.command == "check-card":
        return emit({"ok": report.ok, "problems": report.problems, "shape": results[0][0]}, report.ok)
    check_distinct(args.cards, [phrases for _, phrases in results], report)
    if args.lessons is not None:
        check_lessons(args.lessons, report)
    cards = [{"file": card.as_posix(), "shape": shape} for card, (shape, _) in zip(args.cards, results)]
    return emit({"ok": report.ok, "problems": report.problems, "cards": cards}, report.ok)


def _csv(value: str) -> list[str]:
    return [x.strip() for x in re.split(r"[,，]", value) if x.strip()]


def _law_list(value: str) -> list[int]:
    try:
        return [int(x) for x in _csv(value)]
    except ValueError:
        raise argparse.ArgumentTypeError("法则编号必须是整数，如 3,5") from None


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--library", type=Path, default=DEFAULT_LIBRARY, help="蒸馏库目录（默认：本 Skill 的 library/）")
    sub = parser.add_subparsers(dest="command", required=True)
    validate = sub.add_parser("validate", help="校验格式、来源标记、交叉引用和索引")
    validate.add_argument("--file", help="只校验单个文件，跳过交叉引用和索引")
    validate.add_argument("--check-links", action="store_true", help="联网检查来源链接是否可访问")
    sub.add_parser("index", help="重建 index.json")
    search = sub.add_parser(
        "search", help=f"检索最多 {MAX_TEARDOWN_HITS} 份拆解、{MAX_PATTERN_HITS} 个模式和 {MAX_PRINCIPLE_HITS} 条原理"
    )
    search.add_argument("--profile", help="品类档案标识")
    search.add_argument("--tags", type=_csv, help="逗号分隔的标签")
    search.add_argument("--laws", type=_law_list, help="逗号分隔的法则编号（design-core.md 七条法则）")
    search.add_argument("--text", help="题目原文或原理 ID")
    chassis = sub.add_parser("chassis", help="列出高上限玩法底盘目录，或按 ID 读取底盘动力学与一票否决反例")
    chassis.add_argument("ids", nargs="*", metavar="id", help="底盘 ID，多个用空格分隔")
    principles = sub.add_parser("principles", help="列出原理目录，或按 ID 读取机制、设计杠杆、误用和观测信号")
    principles.add_argument("ids", nargs="*", metavar="id", help="原理 ID，多个用空格分隔")
    principles.add_argument("--include", type=_csv, default=[], help="追加资料：证据,在游戏里,常见误读,来源")
    principles.add_argument("--related", action="store_true", help="显示关联原理 ID")
    draft = sub.add_parser("check-draft", help="检查非空草稿与库引用，不限定格式或数量")
    draft.add_argument("drafts", nargs="+", type=Path, metavar="draft")
    card = sub.add_parser("check-card", help="严格设计卡结构预筛（含玩法示意图）")
    deck = sub.add_parser("check-deck", help="逐卡预筛，查三张卡的主乐趣、核心操作和核心张力是否显性重复")
    deck.add_argument("--lessons", type=Path, help="一并检查挑战型三卡的学习记录 JSON 数组")
    for command, count in ((card, 1), (deck, 3)):
        command.add_argument("cards", nargs=count, type=Path, metavar="card", help="设计卡 Markdown 路径，示意图 SVG 放在旁边")
    args = parser.parse_args(argv)
    args.library = args.library.resolve()
    if args.command == "search" and not (args.profile or args.tags or args.laws or args.text):
        search.error("至少给出 --profile、--tags、--laws、--text 之一")
    commands = {
        "validate": cmd_validate, "index": cmd_index, "search": cmd_search, "chassis": _chassis, "principles": _principles,
        "check-draft": _check_draft, "check-card": cmd_check_card, "check-deck": cmd_check_card,
    }
    return commands[args.command](args)


if __name__ == "__main__":
    sys.exit(main())

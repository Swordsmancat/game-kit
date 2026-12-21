#!/usr/bin/env python3
"""Design distillation library CLI: validate, index, search, check-card, check-deck.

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
from library_docs import Doc, Report, by_kind, check_pattern_numbers
from library_store import build_index, check_doc_refs, load_doc, load_library, validate_library, write_index

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

DEFAULT_LIBRARY = Path(__file__).resolve().parent.parent / "library"
MAX_TEARDOWN_HITS = 3
MAX_PATTERN_HITS = 5
MAX_PRINCIPLE_HITS = 4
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

    def text_score(names: list[str], fields: list[str]) -> int:
        blob = " ".join(fields).lower()
        return sum(1 for n in names if n.lower() in text) + sum(1 for t in terms if t in blob)

    def top(entries: list[dict[str, Any]], score, limit: int, summary: str, keys: tuple[str, ...] = ()) -> list[dict[str, Any]]:
        scored = sorted(((score(e), e) for e in entries), key=lambda pair: (-pair[0], pair[1]["id"]))
        return [
            {
                "id": e["id"], "title": e["title"], "score": s, **{k: e[k] for k in keys},
                summary: e[summary], "path": (args.library / e["path"]).as_posix(),
            }
            for s, e in scored[:limit]
            if s > 0
        ]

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
    # An explicit principle ID should outrank even a principle cited by every selected work and pattern.
    id_bonus = 2 * (len(picked) + len(picked_patterns)) + 1
    principles = top(
        index["principles"],
        lambda r: id_bonus * (r["id"] in terms)
        + 2 * (len(picked & set(r["teardowns"])) + len(picked_patterns & set(r["patterns"])))
        + text_score([r["title"], r["originalTitle"]], [r["id"], r["title"], r["originalTitle"], r["definition"]]),
        MAX_PRINCIPLE_HITS,
        "definition",
        ("layer", "evidence"),
    )
    payload: dict[str, Any] = {"ok": True, "teardowns": teardowns, "patterns": patterns, "principles": principles}
    if args.profile:
        profile = by_kind(docs)["profile"].get(args.profile)
        if profile is None:
            return emit({"ok": False, "message": f"档案 {args.profile} 不存在"}, False)
        payload["profile"] = {"id": profile.id, "shapeReference": profile.meta["shapeReference"], "coverage": profile.meta["coverage"]}
    return emit(payload, True)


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
    card = sub.add_parser("check-card", help="设计卡结构预筛（含玩法示意图）")
    deck = sub.add_parser("check-deck", help="逐卡预筛，查三张卡的主乐趣、核心操作和核心张力是否显性重复")
    deck.add_argument("--lessons", type=Path, help="一并检查挑战型三卡的学习记录 JSON 数组")
    for command, count in ((card, 1), (deck, 3)):
        command.add_argument("cards", nargs=count, type=Path, metavar="card", help="设计卡 Markdown 路径，示意图 SVG 放在旁边")
    args = parser.parse_args(argv)
    args.library = args.library.resolve()
    if args.command == "search" and not (args.profile or args.tags or args.laws or args.text):
        search.error("至少给出 --profile、--tags、--laws、--text 之一")
    commands = {
        "validate": cmd_validate, "index": cmd_index, "search": cmd_search,
        "check-card": cmd_check_card, "check-deck": cmd_check_card,
    }
    return commands[args.command](args)


if __name__ == "__main__":
    sys.exit(main())

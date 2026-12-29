"""Keep swappable seam previews reviewable even after a set is repicked."""
import json
from pathlib import Path
from shutil import copyfile


def page(out, moves, report):
    clips, files = {}, {}
    for name, move in moves.items():
        if move.path not in files:
            sheet = f'move-{len(files):02}.png'
            copyfile(move.path, out / sheet)
            files[move.path] = sheet
        clips[name] = dict(sheet=files[move.path], credit=move.credit, rects=[f['rect'] for f in move.frames],
                           points=move.points, tails={}, heads={}, **move.summary())
    for edge in report['edges']:
        a, b = edge['before'], edge['after']
        tails, heads = clips[a]['tails'], clips[b]['heads']
        for pair in edge['pairs']:
            tick, entry = pair['switchTick'], pair['entry']
            if tick not in tails:
                tails[tick] = moves[a].span(switch=tick)
            if entry not in heads:
                heads[entry] = moves[b].span(entry=entry)
    data = json.dumps(dict(report, moves=clips), separators=(',', ':'), ensure_ascii=False, allow_nan=False)
    html = Path(__file__).with_suffix('.html').read_text(encoding='utf8')
    (out / 'index.html').write_text(html.replace('/* REVIEW */', data.replace('<', '\\u003c')), encoding='utf8')

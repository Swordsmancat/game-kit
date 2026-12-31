"""Portable inputs and file:// review pages for offline scene work."""
import json
from pathlib import Path

from art_compare import _input
from art_cut_io import _png, _write


def image(root, name, size=None):
    if not isinstance(name, str) or not name.strip():
        raise ValueError('Expected a relative PNG path')
    return _png(_input(root, name), size)


def mask(root, name, size):
    rgba = image(root, name, size)
    alpha = rgba.getchannel('A')
    return rgba.convert('L') if alpha.getextrema() == (255, 255) else alpha


def publish(out, page, plan, report, **summary):
    _write(out / 'plan.json', plan)
    _write(out / 'report.json', report)
    data = json.dumps(report, separators=(',', ':'), ensure_ascii=False, allow_nan=False)
    html = Path(__file__).with_suffix('.html').read_text(encoding='utf-8')
    body = Path(page).with_suffix('.html').read_text(encoding='utf-8')
    html = html.replace('<!-- PANEL -->', body).replace('/* REVIEW */', data.replace('<', '\\u003c'))
    (out / 'index.html').write_text(html, encoding='utf-8')
    return dict(kind='offline', reviewOnly=True, out=str(out), preview=str(out / 'index.html'),
                plan=str(out / 'plan.json'), report=str(out / 'report.json'), **summary)

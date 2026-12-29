"""Use the production review and ticket APIs, unchanged, with isolated output directories."""
from copy import deepcopy
from dataclasses import dataclass
import json
from pathlib import Path

from pixel_selection import EDITS
from render import load_inputs
from revisions import bind_look, fingerprint, revise
from selection_query import Diagnostic, load, require
from selection_ticket import check_ticket, ticket


PIPE = Path('tools/asset-pipelines/pixel-b')
PRODUCTION = Path('test-results/pixel-production')


def write(path, value):
    with path.open('x', encoding='utf8') as file:
        json.dump(value, file, ensure_ascii=False, indent=2, allow_nan=False)


def lit(model):
    return PRODUCTION / model.stem / 'review/lit'


@dataclass
class Source:
    model: Path
    recipe: Path
    source: str
    surface: object
    finish: object
    parts: object

    @classmethod
    def open(cls, model, family):
        recipe = PIPE / f'{family}.json'
        source = fingerprint(model, recipe)
        return cls(model, recipe, source, *load_inputs(model, recipe, source))

    def execute(self, base, request, dest, *, preview):
        # Validate both the base and the serialized preview just as the CLI does.
        base = load(base)
        source = fingerprint(self.model, self.recipe)
        require(self.source == source, 'inputs', 'unchanged model and recipe', 'STALE')
        approval = None if preview else request
        edits = request if preview else check_ticket(approval, base, source)
        bind_look(base, self.parts.ids, source)
        return revise(self.surface, self.finish, self.parts, base, edits, dest, self.model, self.recipe,
                      source, preview=preview, approved=approval)


def plans(base, styles, protected):
    presets = {s['id']: s for s in base['selections']}

    def patch(key, variant=None, title=None):
        style = styles[key]
        receiver = presets[style['receiver']]
        require(not receiver['style'], receiver['id'], 'unmodified selected night look')
        return dict(id=variant or key, title=title or style['title'], protect=protected,
                    selections=[dict(receiver, style=style['style'])])

    return dict(single=dict(kind=EDITS, variants=[patch('glass'), patch('entry')]),
                follow=dict(kind=EDITS, variants=[patch('entry', 'warm', '玻璃稿上增强入口暖光')]),
                window=dict(kind=EDITS, variants=[patch('side')]))


def reject(source, base, request, dest, label, code, checks, *, preview=False):
    require(not dest.exists(), label, 'empty destination')
    try:
        source.execute(base, request, dest, preview=preview)
    except Diagnostic as error:
        if error.code != code:
            raise
        require(not dest.exists(), label, 'no partial result after rejection')
        checks.append(dict(name=label, code=code, detail=f'{error.path} · {error.expected}', published=False))
    else:
        raise ValueError(f'{label}: invalid operation accepted')


def bad_inputs(source, folder, accepted, checks):
    base = lit(source.model) / 'look.json'
    rejected = folder / 'rejected'
    reject(source, folder/'single/glass/look.json', accepted, rejected, '起稿已换成玻璃稿', 'STALE', checks)
    swapped = deepcopy(accepted)
    swapped['recipe']['variants'][0]['selections'][0]['style']['night']['amount'] = .2
    reject(source, base, swapped, rejected, '预览后改变试色', 'STALE', checks)
    views = deepcopy(accepted['views'])
    views['night-16']['variants']['entry']['after'] = views['night-16']['before']
    revised = ticket(load(base), source.source, accepted['recipe'], views)
    reject(source, base, revised, rejected, '回执内容与重算的夜景不符', 'STALE', checks)
    conflict = deepcopy(accepted['recipe'])
    conflict['variants'][1]['protect'].append('steps')
    reject(source, base, conflict, rejected, '第二候选与台阶保护冲突', 'PROTECTED', checks, preview=True)
    # This edit deliberately changes global lighting while declaring only glazing.
    broad = dict(kind=EDITS, variants=[dict(id='leak', scope=dict(part='windows', period='night'),
                                          lighting=dict(lamps=0))])
    reject(source, base, broad, rejected, '全局关灯冒充局部改稿', 'SCOPE', checks, preview=True)


def apply(source, folder, name, base, recipe):
    proposal = folder / (name+'-preview')
    destination = folder / name
    path = folder / (name+'-edits.json')
    write(path, recipe)
    source.execute(base, load(path), proposal, preview=True)
    approval = load(proposal / 'selection.json')
    source.execute(base, approval, destination, preview=False)
    require(load(destination/'selection.json') == approval, name, 'committed preview receipt')
    require(load(destination/'base/look.json') == load(base), name, 'same starting look')
    return approval


def rounds(source, out, key, family, styles, checks):
    folder = out / key
    folder.mkdir()
    base = lit(source.model) / 'look.json'
    protected = load(PIPE / f'{family}-night.json')['variants'][0]['protect']
    edits = plans(load(base), styles, protected)
    if key == 'wide':
        # Only the instructions travel across models. No look, selected pixels or
        # preview token can be reused. Read the actual files from the first hall.
        for name, patch in edits.items():
            prior = load(out/'normal'/(name+'-edits.json'))
            require(patch == prior, name, 'same instructions after changing the aperture')
            edits[name] = prior
        old = load(out/'normal/window-preview/selection.json')
        reject(source, base, old, folder/'rejected', '换为宽窗后提交原窗预览', 'STALE', checks)
        reject(source, out/'normal/follow/warm/look.json', edits['window'], folder/'rejected',
               '换为宽窗后导入原窗旧稿', 'STALE', checks, preview=True)
    tickets = {'single': apply(source, folder, 'single', base, edits['single'])}
    tickets['follow'] = apply(source, folder, 'follow', folder/'single/glass/look.json', edits['follow'])
    if key != 'book':
        if key == 'wide':
            # The base is now also the corresponding wide-window continuation.
            reject(source, folder/'follow/warm/look.json', old, folder/'rejected',
                   '宽窗续稿使用原窗续改回执', 'STALE', checks)
        tickets['window'] = apply(source, folder, 'window', folder/'follow/warm/look.json', edits['window'])
    if key == 'book':
        bad_inputs(source, folder, tickets['single'], checks)
    return tickets

"""Extract sparse, order-independent RGBA replacements for gk:art damage."""
from __future__ import annotations

from dataclasses import dataclass
from itertools import combinations
import json
from pathlib import Path
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    import numpy as np


def register(commands):
    p = commands.add_parser('damage', help='combine independently painted damage drafts and audit overlap',
        epilog='Use aligned single-frame PNGs. Plan: base (path), parts (name to path), optional states '
               '(arrays of names), priority (all names, low to high) and joints (parts + image). '
               'Conflicting replacements need priority or a joint draft. Paths are relative to the plan.')
    source = p.add_mutually_exclusive_group(required=True)
    source.add_argument('--example', choices=('cart',), help='make an editable eight-state post cart')
    source.add_argument('--plan', type=Path, help='damage plan.json with intact and individually damaged artwork')
    p.add_argument('--out', type=Path, required=True, help='new output directory')
    p.set_defaults(art_handler=_damage)


def _unique(items):
    result = {}
    for key, value in items:
        if key in result:
            raise ValueError(f'Duplicate damage plan key: {key}')
        result[key] = value
    return result


def _inputs(path):
    from art_cut_io import _png

    try:
        plan = json.loads(path.read_text(encoding='utf-8-sig'), object_pairs_hook=_unique)
    except OSError as exc:
        raise ValueError(f'Cannot read damage plan {path}: {exc}') from exc
    if not isinstance(plan, dict) or not isinstance(plan.get('parts'), dict) or not plan['parts']:
        raise ValueError('Expected a non-empty parts object mapping names to PNG paths')
    if any(not name.strip() for name in plan['parts']):
        raise ValueError('Expected non-empty part names')

    def load(source, size=None):
        if not isinstance(source, str) or not source:
            raise ValueError('Expected a PNG path for base, each part and each joint image')
        try:
            return _png(path.parent / source, size)
        except OSError as exc:
            raise ValueError(f'Cannot read damage PNG {source}: {exc}') from exc

    base = load(plan.get('base'))
    return base, plan, lambda source: load(source, base.size)


def _groups(plan):
    parts = plan['parts']

    def names(items, key, minimum=0):
        if (not isinstance(items, list) or len(items) < minimum or
                any(not isinstance(x, str) or x not in parts for x in items) or len(set(items)) != len(items)):
            raise ValueError(f'Expected {key} to contain at least {minimum} distinct names from {list(parts)}')
        return tuple(items)

    priority = names(plan.get('priority', list(parts)), 'priority', len(parts))
    positions = {name: i for i, name in enumerate(priority)}
    drafts = {(name,): source for name, source in parts.items()}
    joints = plan.get('joints', [])
    if not isinstance(joints, list):
        raise ValueError('Expected an array of joint drafts')
    for joint in joints:
        if not isinstance(joint, dict) or 'image' not in joint:
            raise ValueError('Expected a joint with parts and image')
        group = tuple(sorted(names(joint.get('parts'), 'joint parts', 2), key=positions.get))
        if group in drafts:
            raise ValueError(f'Duplicate joint: {group}')
        drafts[group] = joint['image']

    # Lexicographic, most important member first. A joint always outranks
    # its subsets; an unrelated higher priority part can still win over it.
    ranked = sorted(drafts, key=lambda group: tuple(positions[k] for k in reversed(group)))
    states = {frozenset(group): group for group in [(), *drafts]}
    requested = plan.get('states', [list(parts)])
    if not isinstance(requested, list):
        raise ValueError('Expected states to be an array of part lists')
    for items in requested:
        group = names(items, 'state')
        states[frozenset(group)] = group
    return drafts, ranked, list(states.values())


@dataclass
class _Patch:
    parts: tuple[str, ...]
    box: tuple[int, int, int, int]
    rgba: np.ndarray
    mask: np.ndarray

    @property
    def region(self):
        x, y, right, bottom = self.box
        return slice(y, bottom), slice(x, right)


def _extract(group, base, draft, earlier):
    import numpy as np
    from PIL import Image

    changed = np.any(draft != base, axis=2)
    if len(group) > 1:
        # A joint is a full reference, not just a paint-over. It may restore
        # base pixels, including transparency. Store only extra corrections,
        # not identical inherited edits that would steal another part's rank.
        corrections = np.zeros_like(changed)
        for patch in earlier:
            if not set(patch.parts).issubset(group):
                continue
            region = patch.region
            changed[region] &= ~patch.mask
            corrections[region] |= patch.mask & np.any(draft[region] != patch.rgba, axis=2)
        changed |= corrections
    box = Image.fromarray(changed).getbbox()
    if not box:
        raise ValueError(f'Draft adds no changes for {group}')
    x, y, right, bottom = box
    mask = changed[y:bottom, x:right].copy()
    rgba = draft[y:bottom, x:right].copy()
    rgba[~mask] = 0
    return _Patch(group, box, rgba, mask)


def _overlaps(patches, priority):
    import numpy as np

    groups = {frozenset(p.parts): p.parts for p in patches}
    results, unresolved = [], []
    for a, b in combinations(patches, 2):
        x, y = max(a.box[0], b.box[0]), max(a.box[1], b.box[1])
        end_x, end_y = min(a.box[2], b.box[2]), min(a.box[3], b.box[3])
        if x >= end_x or y >= end_y:
            continue

        def local(p):
            u, v = p.box[:2]
            return slice(y-v, end_y-v), slice(x-u, end_x-u)

        i, j = local(a), local(b)
        both = a.mask[i] & b.mask[j]
        overlap = int(both.sum())
        if not overlap:
            continue
        conflict = both & np.any(a.rgba[i] != b.rgba[j], axis=2)
        count = int(conflict.sum())
        row = dict(first=a.parts, second=b.parts, overlapPixels=overlap, conflictPixels=count)
        if count:
            iy, ix = divmod(int(conflict.argmax()), end_x-x)
            row['firstConflict'] = [x+ix, y+iy]
            joint = groups.get(frozenset(a.parts).union(b.parts))
            if joint:
                row.update(resolution='joint', winner=joint)
            elif priority:
                row.update(resolution='priority', winner=b.parts)
            else:
                unresolved.append(f'{a.parts} vs {b.parts}: {count} px starting at {row["firstConflict"]}')
        else:
            row.update(resolution='identical')
        results.append(row)
    if unresolved:
        raise ValueError('Conflicting damage; specify priority (low to high) or joint drafts: ' + '; '.join(unresolved))
    return results


def _compose(base, patches, order):
    import numpy as np

    # Evaluate in actual arrival order: a joint becomes eligible with its
    # final member. Per-pixel ownership prevents late low-ranked writes.
    arrivals = {name: i for i, name in enumerate(order)}
    active = [(max(arrivals[name] for name in p.parts), rank, p)
              for rank, p in enumerate(patches, 1) if arrivals.keys() >= set(p.parts)]
    frame = base.copy()
    if len(active) == 1:
        patch = active[0][2]
        np.copyto(frame[patch.region], patch.rgba, where=patch.mask[..., None])
        return frame
    owners = np.zeros(base.shape[:2], dtype=np.min_scalar_type(len(patches)))
    for _, rank, patch in sorted(active):
        local = owners[patch.region]
        write = patch.mask & (rank > local)
        np.copyto(frame[patch.region], patch.rgba, where=write[..., None])
        local[write] = rank
    return frame


def _export_patch(out, number, patch, base):
    from PIL import Image

    prefix = f'patches/{number:03}'
    x, y, right, bottom = patch.box
    image, mask = prefix + '.png', prefix + '-mask.png'
    Image.fromarray(patch.rgba).save(out / image)
    Image.fromarray(patch.mask.astype('uint8') * 255).save(out / mask)
    erased = patch.mask & (base[patch.region][..., 3] > 0) & (patch.rgba[..., 3] == 0)
    return dict(parts=patch.parts, xywh=[x, y, right-x, bottom-y], image=image, mask=mask,
                pixels=int(patch.mask.sum()), erasedPixels=int(erased.sum()))


def _render(out, base, patches, states):
    import numpy as np
    from PIL import Image
    from art_cut_review import _panel

    height, width = base.shape[:2]
    scale = 288 / max(width, height)
    if scale > 1:
        scale = min(8, int(scale))
    size = max(1, round(width*scale)), max(1, round(height*scale))
    board_size = max(200, size[0]), max(60, size[1])
    records, previews, tiles = [], [], []
    for i, group in enumerate(states):
        pixels = _compose(base, patches, group) if group else base
        different = 0
        if len(group) > 1:
            reverse = _compose(base, patches, group[::-1])
            different = int(np.count_nonzero(np.any(pixels != reverse, axis=2)))
            del reverse
            if different:
                raise ValueError(f'Damage order changed {different} pixels for {group}')
        image = Image.fromarray(pixels)
        path = f'states/{i:03}.png'
        image.save(out / path)
        records.append(dict(parts=group, image=path, reverseDiffPixels=different))
        tile = Image.new('RGBA', board_size)
        tile.paste(image.resize(size, Image.Resampling.NEAREST),
                   ((board_size[0]-size[0])//2, (board_size[1]-size[1])//2))
        title = ' + '.join(group) if group else 'intact'
        if not title.isascii() or not title.isprintable() or len(title) > board_size[0]//7-6:
            title = f'{len(group)} damaged (see report)'
        tiles.append((f'{i:03}  {title}', tile))
        if len(tiles) == 16 or i+1 == len(states):
            page = f'preview-{len(previews)+1:03}.png' if previews else 'preview.png'
            _panel(tiles, min(4, len(tiles)), board_size).save(out / page)
            previews.append(page)
            tiles.clear()
    return records, previews


def _damage(args):
    import numpy as np
    from art_cut_io import new_target, _write

    out = args.out
    new_target(out)
    if args.example:
        from art_damage_cart import cart_drafts
        intact, plan, load = cart_drafts()
    else:
        intact, plan, load = _inputs(args.plan)
    drafts, ranked, states = _groups(plan)
    base = np.asarray(intact)
    layers = []
    for group in ranked:
        layers.append(_extract(group, base, np.asarray(load(drafts[group])), layers))
    overlaps = _overlaps(layers, 'priority' in plan)

    out.mkdir(parents=True)
    (out / 'states').mkdir()
    (out / 'patches').mkdir()
    exported = [_export_patch(out, i, p, base) for i, p in enumerate(layers, 1)]
    records, previews = _render(out, base, layers, states)
    # The intact and draft states are themselves full-resolution editable
    # inputs. Reopening the exported plan never needs the original paths.
    paths = {frozenset(row['parts']): row['image'] for row in records}
    editable = dict(base=records[0]['image'], parts={k: paths[frozenset([k])] for k in plan['parts']},
                    joints=[dict(parts=g, image=paths[frozenset(g)]) for g in drafts if len(g) > 1],
                    states=[group for group in states if len(group) > 1])
    if 'priority' in plan:
        editable['priority'] = plan['priority']
    _write(out / 'plan.json', editable)
    _write(out / 'report.json', dict(base=editable['base'], size=intact.size,
           apply='For each patch in list order whose parts are all active, replace RGBA at white mask pixels.',
           patches=exported, overlaps=overlaps, states=records, previews=previews))
    return dict(out=str(out), plan=str(out / 'plan.json'), report=str(out / 'report.json'),
                previews=[str(out / path) for path in previews], states=len(records), patches=len(layers),
                overlappingPairs=len(overlaps), conflictingPairs=sum(r['conflictPixels'] > 0 for r in overlaps))

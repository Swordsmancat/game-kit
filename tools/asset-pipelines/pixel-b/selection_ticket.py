"""Evidence for one controlled revision. No persisted mask or path is trusted at apply time."""
from contextlib import contextmanager
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from PIL import Image

from circuits import CircuitRule
from pixel_selection import EDITS, TICKET
from raster import OX, OY, VIEW
from selection_query import CONTRACT, Diagnostic, require


def compact(data):
    return json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(',', ':'), sort_keys=True).encode()


def signature(data):
    return sha256(compact(data)).hexdigest()


def ticket(base, source, edits, views):
    data = {'kind': TICKET, 'version': CONTRACT['version'], 'contract': signature(CONTRACT),
            'source': source, 'base': signature(base), 'recipe': edits, 'views': views}
    return {**data, 'digest': signature(data)}


def check_ticket(data, base, source):
    require(type(data) is dict and data.get('kind') == TICKET, 'edits',
            f'{TICKET} from --select, or legacy variants', 'VERSION')
    require('recipe' in data and type(data['recipe']) is dict and data['recipe'].get('kind') == EDITS
            and type(data.get('views')) is dict, 'selection', 'recipe and preview views')
    expected = ticket(base, source, data['recipe'], data['views'])
    require(compact(data) == compact(expected), 'selection',
            'unchanged source, base, contract, recipe and ticket; rerun --select', 'STALE')
    return data['recipe']


def part_counts(owners, mask, ids):
    counts = np.bincount(owners[mask], minlength=len(ids))
    return {part: int(counts[i]) for i, part in enumerate(ids) if counts[i]}


def mask_info(mask, owners, ids):
    return {'kind': 'pixel', 'status': 'complete', 'unknown': 0, 'count': int(np.count_nonzero(mask)),
            'digest': sha256(mask).hexdigest(), 'parts': part_counts(owners, mask, ids)}


def snapshot(grid, period, original, owners, ids, masks, source):
    density = grid.ppm
    anchor = [.5 - float(axis[0, 0]) * density for axis in grid.centers]
    require(anchor == [OX * density, OY * density], 'grid', 'unchanged anchor', 'SCOPE')
    height, width = owners.shape
    view = {'density': density, 'period': period, 'width': width, 'height': height, 'anchor': anchor,
            'before': sha256(original).hexdigest(), 'owners': sha256(owners).hexdigest(),
            'selections': {k: mask_info(v, owners, ids) for k, v in masks.items()}}
    view['fingerprint'] = signature([source, VIEW.tolist(), view])
    view['variants'] = {}
    return view


def impact(view, patch, masks, owners, ids, original, after, changed, changes, *, base_rules=None, rules=None):
    if 'scope' in patch:
        scope = patch['scope']
        key = scope['part']
        active = scope.get('period', view['period']) == view['period']
        allowed = owners == ids.index(key) if active else np.zeros(owners.shape, bool)
        require(not active or allowed.any(), f"{patch['id']}/{key}", 'visible part', 'EMPTY')
        targets = {key: allowed}
    else:
        targets = {s['id']: masks[s['id']] for s in patch['selections']}
        # A bulk open/close may include switches already in their requested state.
        # They grant no extra scope. All effective targets still have to change.
        if rules:
            for key in targets:
                rule = rules[key]
                if isinstance(rule, CircuitRule) and rule.power is not None:
                    was_on = base_rules[key].power if key in base_rules else True
                    if was_on == rule.power:
                        targets[key] = np.zeros_like(targets[key])
        regions = iter(targets.values())
        allowed = next(regions)
        if len(targets) > 1:
            allowed = allowed.copy()
            for region in regions:
                allowed |= region
    outside = changed & ~allowed
    view['variants'][patch['id']] = {
        'targets': {key: {**mask_info(mask, owners, ids), 'changed': int(np.count_nonzero(changed & mask))}
                    for key, mask in targets.items()},
        'after': sha256(after).hexdigest(), 'changes': changes,
        'alpha': int(np.count_nonzero(original[..., 3] != after[..., 3])),
        'outside': int(np.count_nonzero(outside)), 'outsideParts': part_counts(owners, outside, ids),
        'protected': {part: changes[part] for part in patch.get('protect', ()) if part in changes},
    }
    return allowed


def gate(views):
    failures = {'SCOPE': [], 'PROTECTED': []}
    required = set()
    touched = set()
    for frame, view in views.items():
        for key, row in view['variants'].items():
            if row['outside'] or row['alpha']:
                failures['SCOPE'].append(f"{key}/{frame} outside={row['outside']} parts={row['outsideParts']} alpha={row['alpha']}")
            if row['protected']:
                failures['PROTECTED'].append(f"{key}/{frame} parts={row['protected']}")
            for name, target in row['targets'].items():
                identity = (key, name, view['density'])
                if target['count']:
                    required.add(identity)
                if target['changed']:
                    touched.add(identity)
    for code, problems in failures.items():
        if problems:
            raise Diagnostic(code, ', '.join(problems), 'RGB changes within the allowed unprotected region')
    require(required == touched, 'targets', f'visible changes for {sorted(required - touched)}', 'EMPTY')


def overlay(original, allowed):
    result = original.copy()
    result[..., :3] //= 3
    result[allowed, :3] = (255, 189, 51)
    return Image.fromarray(result)


@contextmanager
def publish(folder):
    """Validate and write in a sibling staging area, then expose the directory in one rename."""
    require(not folder.exists(), '--out', f'a new directory, got {folder}')
    folder.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=folder.parent) as temporary:
        stage = Path(temporary) / 'result'
        stage.mkdir()
        yield stage
        stage.rename(folder)

"""Track local candidates by content. Export only the selected action/direction pairs."""
from __future__ import annotations

from hashlib import file_digest, sha256
import json
import math
from pathlib import Path
from tempfile import NamedTemporaryFile, TemporaryDirectory

FORMAT = 'game-kit/art-set/1'


def register(commands):
    p = commands.add_parser('set', help='track candidates and export a revision of one character')
    p.add_argument('catalog', type=Path, help='local character catalog .json, created on first use')
    p.add_argument('--master', type=Path, help='master.json, grid.json or original PNG. Changing it clears current picks')
    p.add_argument('--add', type=Path, action='append', default=[], help='register an alternate atlas or directory')
    p.add_argument('--pick', type=Path, action='append', default=[], help='select this atlas by action and direction')
    p.add_argument('--out', type=Path, help='export selected sheets, timeline and interactive viewer to a new directory')
    p.add_argument('--revision', help='require the reported selection revision, mandatory for evidence')
    p.add_argument('--record', choices=['agent', 'user', 'runtime'], help='record evidence against this exact revision')
    p.add_argument('--note', help='decision, scope and evidence source. No automatic approval')
    p.set_defaults(art_handler=_run)


def _digest(path: Path) -> str:
    with path.open('rb') as f:
        return file_digest(f, 'sha256').hexdigest()


def _json(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=False, allow_nan=False)


def _master(path):
    from art_compare import _input
    from PIL import Image
    path = path.resolve(strict=True)
    info = {'path': str(path), 'sha256': _digest(path)}
    if path.suffix.lower() == '.json':
        grid = json.loads(path.read_text(encoding='utf8'))
        if grid.get('format') == 'game-kit/art-master/1':
            from art_master import read_master
            _, master = read_master(path)
            return dict(info, size=master['canvas'], masterSha256=master['spriteSha256'], palette=master['colors'])
        if grid.get('format') != 'art-grid/v1' or not grid.get('master'):
            raise ValueError('A verified master.json, resolved grid.json or original PNG is required')
        image = _input(path.parent, grid['master'])
        if _digest(image) != grid['masterSha256']:
            raise ValueError('Stale grid master. Rebuild the grid before selecting it.')
        info.update({k: grid[k] for k in ('stance', 'palette', 'size', 'masterSha256')})
    else:
        with Image.open(path, formats=['PNG']) as image:
            if image.n_frames != 1:
                raise ValueError('Use a single master image')
            image.verify()
            info.update(size=list(image.size), masterSha256=info['sha256'])
    return info


def _candidate(path):
    from art_atlas import read_atlas
    from art_compare import _input
    path = (path / 'atlas.json' if path.is_dir() else path).resolve(strict=True)
    meta, frames = read_atlas(path)
    digest = sha256(path.read_bytes())
    for frame in frames:
        for key in ('rgba', 'baseRgba'):
            if key in frame:
                digest.update(bytes.fromhex(_digest(_input(path.parent, frame[key]))))
    if not isinstance(meta.get('action'), str) or not meta['action'].strip() or type(meta.get('loop')) is not bool:
        raise ValueError('Expected an action name and loop flag')
    for event in meta.get('events', []):
        slot = event['index']
        if type(slot) is not int or not 0 <= slot < len(frames) or event['timeMs'] != frames[slot]['startMs']:
            raise ValueError(f'Event does not match playback time in {path}')
    key = _json([meta['action'], meta.get('direction')])
    source = {k: meta[k] for k in ('reference', 'sourceSha256', 'repairs', 'events', 'anchors') if k in meta}
    return key, dict(path=str(path), sha256=digest.hexdigest(), action=meta['action'], direction=meta.get('direction'),
                     frames=len(frames), durationMs=sum(f['durationMs'] for f in frames), source=source)


def _revision(data):
    selection = [data['master']['sha256'], data['picks']]
    return sha256(_json(selection).encode()).hexdigest()


def _export(target, data, revision):
    from PIL import Image
    from art_atlas import read_atlas, read_frame
    if target.exists() or target.is_symlink():
        raise ValueError(f'Output already exists: {target}')
    target.parent.mkdir(parents=True, exist_ok=True)
    master = {k: v for k, v in data['master'].items() if k != 'path'}
    moves = []
    with TemporaryDirectory(dir=target.parent) as temporary:
        stage = Path(temporary) / 'export'
        stage.mkdir()
        for i, digest in enumerate(data['picks'].values()):
            path = Path(data['candidates'][digest]['path'])
            meta, frames = read_atlas(path)
            w, h = meta['cell_width'], meta['cell_height']
            cols = math.ceil(math.sqrt(len(frames)))
            sheet = Image.new('RGBA', (cols * w, math.ceil(len(frames) / cols) * h))
            rows = []
            for j, frame in enumerate(frames):
                x, y = j % cols * w, j // cols * h
                sheet.paste(read_frame(path.parent, frame['rgba'], (w, h)), (x, y))
                rows.append({key: frame[key] for key in ('source_frame', 'startMs', 'durationMs', 'points', 'hold') if key in frame}
                            | {'rect': [x, y, w, h]})
            name = f'move-{i:02}.png'
            sheet.save(stage / name)
            if _candidate(path)[1]['sha256'] != digest:
                raise ValueError(f'Changed during export: {path}')
            keys = ('action', 'direction', 'loop', 'events', 'anchors', 'credit', 'license', 'plugin', 'plugin_license')
            move = {k: meta[k] for k in keys if k in meta}
            moves.append(dict(move, sheet=name, sha256=digest, frames=rows, stridePx=(meta.get('gait') or {}).get('stridePx'),
                              durationMs=rows[-1]['startMs'] + rows[-1]['durationMs']))
        payload = _json(dict(revision=revision, master=master, moves=moves))
        (stage / 'moves.json').write_text(payload + '\n', encoding='utf8')
        template = Path(__file__).with_name('art_view.html').read_text(encoding='utf8')
        playback = Path(__file__).with_name('art_playback.mjs').read_text(encoding='utf8')
        html = template.replace('/* PLAYBACK */', playback).replace('/* MOVES */', payload.replace('<', '\\u003c'))
        (stage / 'index.html').write_text(html, encoding='utf8')
        (stage / 'art_playback.mjs').write_text(playback, encoding='utf8')
        files = {f.name: _digest(f) for f in stage.iterdir()}
        stage.rename(target)
    return dict(directory=str(target.resolve()), revision=revision, files=files)


def _run(args):
    path = args.catalog.absolute()
    if path.suffix.lower() != '.json' or path.is_symlink():
        raise ValueError('Use a dedicated catalog .json file')
    if path.exists():
        data = json.loads(path.read_text(encoding='utf8'))
        if data.get('format') != FORMAT:
            raise ValueError('Expected a character catalog. Existing file left intact.')
    else:
        if not args.master:
            raise ValueError('Start this character with --master')
        data = dict(format=FORMAT, master=None, picks={}, candidates={}, packages=[], evidence=[], history=[])
    if args.master:
        master = _master(args.master)
        if data['master'] and data['master']['sha256'] != master['sha256']:
            data['picks'].clear()
        data['master'] = master
    inspected = set()
    for selected, paths in [(False, args.add), (True, args.pick)]:
        for atlas in paths:
            key, entry = _candidate(atlas)
            data['candidates'][entry['sha256']] = entry
            inspected.add(entry['sha256'])
            if selected:
                ref = entry['source'].get('reference')
                if isinstance(ref, dict) and ref.get('master') and ref['sha256'] != data['master']['masterSha256']:
                    raise ValueError(f'Action belongs to a different master: {atlas}')
                data['picks'][key] = entry['sha256']
    revision = _revision(data)
    if args.revision and revision != args.revision:
        raise ValueError('Stale selection. Check the current revision.')
    if bool(args.record) != bool(args.note and args.note.strip()) or (args.record and not args.revision):
        raise ValueError('Evidence requires --record, --revision and a nonempty --note')
    selected = [data['candidates'][v] for v in data['picks'].values()]
    stale = []
    for entry in [data['master'], *(c for c in selected if c['sha256'] not in inspected)]:
        try:
            source = Path(entry['path'])
            actual = _master(source) if entry is data['master'] else _candidate(source)[1]
            if actual['sha256'] != entry['sha256']:
                stale.append(str(source))
        except (ValueError, OSError, KeyError):
            stale.append(entry['path'])
    if args.out or args.record:
        if stale or not selected:
            raise ValueError('Stale or empty selection. Pick current sources before export or review.')
        if args.out:
            data['packages'].append(_export(args.out, data, revision))
        if args.record:
            data['evidence'].append(dict(revision=revision, kind=args.record, note=args.note.strip()))
    if args.master or args.pick or args.add or args.out or args.record:
        if not data['history'] or data['history'][-1]['revision'] != revision:
            data['history'].append(dict(revision=revision, master=data['master'], picks=data['picks']))
        path.parent.mkdir(parents=True, exist_ok=True)
        with NamedTemporaryFile('w', encoding='utf8', dir=path.parent, delete_on_close=False) as file:
            json.dump(data, file, ensure_ascii=False, indent=2)
            file.close()
            Path(file.name).replace(path)
    packages = data['packages']
    current = None
    if not stale and packages and packages[-1]['revision'] == revision:
        latest = packages[-1]
        root = Path(latest['directory'])
        if args.out or all((root / k).is_file() and _digest(root / k) == v for k, v in latest['files'].items()):
            current = latest['directory']
    return dict(revision=revision, selected=selected, stale=stale, currentPackage=current,
                candidates=[v['path'] for v in data['candidates'].values()],
                previousPackages=[p['directory'] for p in packages if p['directory'] != current],
                evidence=[e for e in data['evidence'] if e['revision'] == revision and not stale])

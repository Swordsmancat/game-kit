"""Count edges, narrow runs and counterfactuals on the same rendered lattice."""
import json
import sys
from pathlib import Path
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[2] / 'test-results/pixel-environment/twenty-second'
sys.path.insert(0, str(HERE.parent))
from nineteenth.measure import count, narrow, signed_steps
sys.path.pop(0)
KINDS = ('plane', 'fold', 'self_gap', 'contact', 'object_gap', 'background')
SWITCHES = ('noink', 'nocontact', 'unshadowed', 'nolamps')


def image(prefix, name, mode='L'):
    with Image.open(OUT / f'{prefix}-{name}.png') as im:
        assert im.size == (1440, 810)
        return np.asarray(im.convert(mode), dtype=np.int16)


def events(y, vertical, threshold):
    edges = signed_steps(np.diff(y.T if vertical else y, axis=1), threshold)
    yield 'edge', edges
    for width in range(1, 4):
        yield 'strip', narrow(edges, width) * edges[:, :-width]


def analyse(prefix, names, threshold):
    src = image(prefix, 'links', 'RGB')
    assert np.isin(src[:, :, :2], np.arange(6)*42).all() and np.isin(src[:, :, 2], [0, 255]).all()
    frames = {name: image(prefix, name) for name in ['previous', 'paint', *names]}
    totals = {}
    for vertical in (False, True):
        links = (src[:, :, 1].T if vertical else src[:, :, 0])[:, :-1] // 42
        emission = (src[:, :, 2].T if vertical else src[:, :, 2]) > 0
        hot = emission[:, :-1] | emission[:, 1:]
        priority = links
        sources = {name: events(y, vertical, threshold) for name, y in frames.items()}
        for width, (kind, base) in enumerate(sources['previous']):
            if width:
                priority = np.maximum(priority[:, :-1], links[:, width:])
                hot = hot[:, :-1] | emission[:, width+1:]
            record = totals.setdefault(kind, {})
            values = {name: next(sources[name])[1] for name in frames if name != 'previous'}
            at = base != 0
            for k, category in enumerate((*KINDS, 'all', 'emissive_overlap')):
                scope = priority == k if k < len(KINDS) else hot if category == 'emissive_overlap' else np.ones_like(at)
                hit = scope & at
                row = record.setdefault(category, {'count': 0, 'paint_match': 0, 'any_switch_loss': 0})
                row['count'] += count(hit)
                row['paint_match'] += count(hit & (base == values['paint']))
                removed = np.zeros_like(at)
                for name in names:
                    v = values[name]
                    r = row.setdefault(name, dict(lost=0, new=0, flipped=0))
                    loss = hit & (base != v)
                    r['lost'] += count(loss)
                    r['new'] += count(scope & (v != 0) & (v != base))
                    r['flipped'] += count(loss & (v != 0))
                    if name in SWITCHES:
                        removed |= loss
                row['any_switch_loss'] += count(removed)
    for record in totals.values():
        assert record['all']['count'] == sum(record[k]['count'] for k in KINDS)
    return totals


if __name__ == '__main__':
    names = SWITCHES if '--baseline' in sys.argv else (*SWITCHES, 'light', 'bridge', 'final')
    report = {'method': [
        '上一批 F72 原图。edge 为右、下相邻格灰差超过阈值，strip 为宽 1–3 格两侧反向越阈且内部无越阈。',
        'links 红为右、绿为下，除以 42 得到类别。每条按所有邻接中最大类别唯一归组，顺序由低到高为同连续面、同实例近折面、同实例深度断差、异实例近接、异实例深度断差、含背景。断差阈值为视深 2.85 格。实例不一定是逻辑对象，断差不证明真的遮挡。',
        'emissive_overlap 是与强发光格相交的附加子集，不加入总数。paint_match 要求底色同位置、同长度、同方向及极性。',
        '各对照独立对比 previous。lost 为旧事件在相同位置、长度、极性未出现，new 为新出现，极性反转同时算两者并单列 flipped。边界位移可同时增加 lost 和 new。',
        'any_switch_loss 只对四个着色开关的 lost 求并集，不能把四项相加。光照变化可能通过分组间接起效。'], 'cases': {}}
    for scene in ('pond', 'mill'):
        for sky in ('sun', 'night'):
            key = f'{scene}-{sky}'
            r = report['cases'][key] = {str(t): analyse(key, names, t) for t in (12, 24)}
            print(key, [(k, r['24']['strip'][k]['count']) for k in KINDS], r['24']['strip']['all'])
    (OUT/'survey.json').write_text(json.dumps(report, ensure_ascii=False, indent=2)+'\n', encoding='utf8')

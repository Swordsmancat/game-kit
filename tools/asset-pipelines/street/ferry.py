"""An original sample. The cart moves across the only bridge. The plane tree grows around its fixed root."""


def example():
    rows, bodies, terrain = [], {}, []

    def add(name, kind, x, y, w, h, art=None, footprint=None):
        rows.append(dict(id=name, type=kind, x=x, y=y, width=w, height=h, facing='south',
                         marked=False, opaque=kind != 'river'))
        if art or footprint:
            bodies[name] = {}
            if art:
                bodies[name]['art'] = art
            if footprint:
                bodies[name]['footprint'] = footprint

    def patch(surface, *boxes):
        terrain.extend(dict(surface=surface, box=list(box)) for box in boxes)

    patch('sand', (0, 7.5, 32, 4), (4, 0, 3.5, 18), (25, 3, 3, 15))
    patch('cobbles', (0, 8, 32, 3), (4.5, 4, 2.5, 14), (25.5, 6, 2, 12), (9, 5.5, 6, 3), (2, 6, 6, 2), (23, 6, 7, 2))
    patch('flowers', (0, 5, 2, 2.5), (8, 2, 1, 5), (8, 12, 5, 3), (21, 12, 3, 5), (28.5, 13, 3.5, 5))
    patch('planks', (16, 8, 6, 3))
    add('north-stream', 'river', 17, 0, 4, 8)
    add('south-stream', 'river', 17, 11, 4, 7)
    add('bakery', 'building', 2, 2, 6, 4.5, 'bakery')
    add('belfry', 'building', 23, 2, 6.5, 4.5, 'bell')
    add('cart', 'building', 10.5, 4, 3, 2.5, 'stall')
    add('west-bank', 'wall', 16, 0, .75, 8)
    add('east-bank', 'wall', 21.25, 11, .75, 7)
    add('garden', 'wall', 8, 14.5, 5.5, .75)
    add('hedge', 'wall', 0, 12, 3.75, .75)
    add('terrace', 'wall', 28.5, 12.5, 3.5, .75)
    for i, (x, y) in enumerate(((15, 7.5), (22, 7.5), (31, 8), (4, 11.5), (24, 13))):
        add(f'light-{i}', 'wall', x, y, .5, .5, 'lantern')
    grove = [(15.5, 13.5, 2.5), (2, 5.5, 4), (9, 2.5, 4), (14, 3.5, 4.5),
             (22.5, 4, 3), (30.5, 4.5, 3), (2, 16, 4), (9, 18, 5),
             (14, 17, 4), (30, 17.5, 4), (22.5, 18, 4)]
    for i, (x, y, width) in enumerate(grove):
        height = min(y, width * 1.25)
        art = 'orange' if i in (1, 3, 7, 9) else 'poplar' if i in (4, 5, 6, 10) else None
        add('plane' if not i else f'tree-{i}', 'tree', x - width / 2, y - height, width, height,
            art=art, footprint=[-.375, -.75, .75, .75])
    goals = [dict(id='bread', label='炉边面包铺', kind='door', entity='bakery', reach=.85),
             dict(id='fruit', label='青柑摊', kind='interact', entity='cart', reach=1.25),
             dict(id='bell', label='风铃邮局', kind='door', entity='belfry', reach=.85),
             dict(id='east', label='东岸渡口', kind='exit', at=[31.5, 9.5], reach=.25)]
    plan = dict(title='风铃渡', spawn=[10, 9.5], radius=.4, step=.25, terrain=terrain, bodies=bodies, goals=goals)
    before = dict(board=dict(width=32, height=18, near=2), revision=1,
                  protectedIds=['north-stream', 'south-stream'], rows=rows)

    def candidate(key, **edit):
        return dict(before, revision=2, rows=[dict(row, **edit) if row['id'] == key else row for row in rows])

    blocked = candidate('cart', x=17.5, y=8)
    grown = candidate('plane', x=12.5, y=6.5, width=6, height=7)
    return before, [blocked, grown], plan

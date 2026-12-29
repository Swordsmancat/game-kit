"""Original 1× art for the editable Breakwater duel. No external assets or fonts."""
from PIL import Image, ImageDraw


INK, TEAL, SEA, FOAM = '#211e39', '#28536a', '#359795', '#aef5da'
WINE, RUST, CORAL, GOLD, SUN = '#712841', '#b9493d', '#f47843', '#ffbb5b', '#fff4bc'


def _sky():
    image = Image.new('RGBA', (352, 208), '#475289')
    d = ImageDraw.Draw(image)
    for y, color in [(24, '#6f70a2'), (48, '#ad80a1'), (67, '#f58d77'), (80, '#ffb16f'), (94, '#ffce83')]:
        d.rectangle((0, y, 351, 207), color)
    d.ellipse((154, 49, 197, 92), '#ffd186')
    d.ellipse((158, 53, 193, 88), SUN)
    for x, y, w in [(61, 44, 70), (122, 58, 37), (190, 62, 65), (267, 42, 74), (9, 73, 57)]:
        d.polygon([(x, y), (x + 8, y - 2), (x + w // 3, y - 2), (x + w // 2, y - 6),
                   (x + w * 3 // 4, y - 6), (x + w - 5, y - 2), (x + w, y)], '#e88e86')
        d.line((x + 6, y + 1, x + w + 9, y + 1), '#ffcd98')
    for x, y in [(134, 48), (144, 43), (150, 46), (228, 54)]:
        d.line([(x - 3, y), (x, y + 2), (x + 2, y)], '#70405d')
    d.rectangle((0, 98, 351, 207), '#7381a1')
    for y in range(98, 146, 3):
        w = 18 + y % 13
        d.line((175 - w, y, 176 + w, y), '#ffb975')
        d.line((162 + y % 7, y + 1, 180 + y % 11, y + 1), SUN)
    return image


def _coast():
    image = Image.new('RGBA', (224, 144))
    d = ImageDraw.Draw(image)
    d.polygon([(0, 69), (23, 61), (31, 60), (46, 54), (55, 54), (92, 72), (122, 77),
               (149, 69), (166, 68), (179, 62), (196, 59), (223, 69), (223, 77), (0, 77)], '#ac7082')
    for x, y, w in [(8, 62, 28), (34, 59, 12), (51, 66, 15), (163, 65, 15), (184, 63, 33)]:
        d.rectangle((x, y, x + w, 77), '#665377')
        d.polygon([(x - 2, y), (x + 3, y - 5), (x + w - 3, y - 5), (x + w + 1, y)], '#644462')
        for a in range(x + 3, x + w - 1, 5):
            d.rectangle((a, y + 2, a + 1, y + 4), '#efa37b')
    d.polygon([(33, 70), (37, 32), (44, 32), (48, 70)], '#c07972')
    d.polygon([(40, 32), (44, 32), (48, 70), (42, 70)], '#ffcb8d')
    for y in (44, 56):
        d.rectangle((36, y, 45, y + 4), '#903f58')
    d.rectangle((35, 23, 46, 32), '#5a415f')
    d.rectangle((37, 25, 44, 29), SUN)
    d.line((40, 25, 40, 29), RUST)
    d.line((32, 31, 49, 31), '#5a415f', 2)
    d.polygon([(33, 23), (40, 16), (48, 23)], '#8b425c')
    d.line((40, 10, 40, 16), '#5a415f')
    d.polygon([(41, 10), (50, 12), (41, 14)], CORAL)
    for x, y, w in [(36, 79, 28), (18, 82, 24), (138, 80, 44), (116, 83, 8), (187, 82, 27)]:
        d.line((x, y, x + w, y), '#dda5a0')
    return image


def _pier():
    image = Image.new('RGBA', (352, 108))
    d = ImageDraw.Draw(image)
    for x in (38, 91, 248, 310):
        d.rectangle((x, 4, x + 10, 33), '#4f334d')
        d.rectangle((x + 2, 4, x + 4, 33), '#a8544c')
        d.rectangle((x, 3, x + 10, 5), '#e88e57')
        for y in (11, 14, 17):
            d.line((x - 1, y, x + 11, y - 2), '#fda65c', 2)
    for x, end in [(47, 93), (258, 311)]:
        d.arc((x, 1, end, 24), 0, 180, '#55324b', 2)
    d.rectangle((0, 24, 351, 107), INK)
    for i, tint in enumerate(['#bf6351', '#db7d55', '#d57e56', '#a75b50', '#743d49']):
        y = 24 + i * 8
        d.rectangle((0, y, 351, y + 6), tint)
        d.line((0, y, 351, y), '#ffb561' if i < 3 else '#dd7e51')
        for x in range(10 + 31 * (i % 2), 352, 66):
            d.line((x - 1, y, x + 1, y + 6), WINE)
            d.point((x + 4, y + 3), INK)
            d.line((x + 9, y + 4, x + 23, y + 4), '#96474b')
            d.line((x + 33, y + 2, x + 54, y + 2), '#eb9360')
    for x in range(1, 352, 23):
        d.rectangle((x, 66, x + 21, 107), '#4b2f46')
        d.rectangle((x + 2, 69, x + 4, 107), '#62374a')
        d.rectangle((x + 10, 71, x + 12, 73), INK)
    d.rectangle((164, 31, 187, 37), INK)
    for x in range(165, 186, 5):
        d.line((x, 32, x + 2, 36), '#84505b', 2)
    return image


def _fisher():
    image = Image.new('RGBA', (38, 38))
    d = ImageDraw.Draw(image)
    d.ellipse((3, 34, 30, 37), '#633447')
    d.polygon([(11, 22), (23, 22), (26, 34), (29, 35), (29, 37), (22, 37), (17, 29),
               (13, 35), (15, 37), (6, 37), (6, 34)], INK)
    d.line((12, 27, 9, 33), TEAL, 3)
    d.line((23, 29, 25, 34), SEA, 2)
    d.polygon([(9, 13), (17, 11), (23, 16), (25, 22), (20, 27), (4, 29)], INK)
    d.polygon([(10, 14), (17, 14), (20, 23), (7, 26)], TEAL)
    d.polygon([(8, 18), (14, 15), (10, 22), (7, 24)], SEA)
    d.line((22, 31, 34, 6), INK, 3)
    d.line((23, 31, 35, 6), GOLD)
    d.polygon([(29, 8), (37, 0), (36, 10), (33, 14)], INK)
    d.polygon([(31, 8), (36, 3), (35, 9), (33, 12)], FOAM)
    d.polygon([(13, 4), (21, 4), (23, 10), (20, 15), (11, 14)], INK)
    d.rectangle((17, 8, 21, 12), GOLD)
    d.line((20, 8, 20, 10), INK)
    d.polygon([(12, 14), (15, 14), (23, 13), (21, 17), (9, 17), (5, 15), (0, 15), (4, 11)], WINE)
    d.line([(1, 13), (6, 13), (11, 15), (20, 15)], CORAL, 2)
    d.polygon([(4, 9), (9, 4), (16, 1), (25, 5), (29, 8)], INK)
    d.polygon([(6, 8), (16, 2), (27, 7)], GOLD)
    d.line((15, 3, 23, 6), SUN)
    d.line((15, 19, 22, 23, 27, 20), INK, 6)
    d.line((15, 18, 22, 22, 27, 19), SEA, 3)
    d.rectangle((26, 18, 28, 21), GOLD)
    return image


def _crab():
    image = Image.new('RGBA', (50, 56))
    d = ImageDraw.Draw(image)
    d.ellipse((1, 49, 48, 55), '#633447')
    for x, end in [(18, 2), (21, 13), (30, 31), (35, 46)]:
        leg = [(x, 39), (end + 1, 43), (end, 54)]
        d.line(leg, INK, 6)
        d.line(leg, RUST, 3)
        d.line((end, 46, end + 1, 51), GOLD)
    d.polygon([(11, 38), (11, 25), (17, 16), (28, 12), (41, 17), (45, 30), (48, 34),
               (44, 42), (28, 48), (17, 45)], INK)
    d.polygon([(13, 32), (15, 23), (21, 18), (29, 15), (39, 19), (43, 32)], RUST)
    d.polygon([(15, 24), (22, 17), (29, 15), (37, 18), (32, 21), (31, 28), (16, 30)], CORAL)
    d.line([(16, 23), (21, 18), (28, 16)], GOLD, 2)
    d.rectangle((13, 28, 43, 32), WINE)
    d.rectangle((10, 30, 45, 31), GOLD)
    d.rectangle((14, 33, 29, 39), TEAL)
    d.rectangle((15, 33, 28, 37), INK)
    for x in (16, 23):
        d.rectangle((x, 34, x + 2, 36), SUN)
    d.line((16, 41, 31, 41), CORAL, 2)
    d.arc((22, 3, 35, 18), 0, 360, INK, 5)
    d.arc((22, 3, 35, 18), 0, 360, GOLD, 2)
    d.rectangle((24, 12, 33, 16), INK)
    d.line((24, 14, 32, 14), GOLD, 2)
    for x, y in [(0, 20), (31, 24)]:
        d.polygon([(x, y + 4), (x + 4, y), (x + 14, y + 3), (x + 18, y + 13), (x + 14, y + 21),
                   (x + 4, y + 22), (x, y + 15), (x + 8, y + 13)], INK)
        d.polygon([(x + 2, y + 5), (x + 5, y + 2), (x + 12, y + 5), (x + 16, y + 13), (x + 11, y + 19),
                   (x + 5, y + 19), (x + 3, y + 16), (x + 11, y + 13)], RUST)
        d.line([(x + 3, y + 4), (x + 6, y + 3), (x + 12, y + 6), (x + 13, y + 10)], GOLD, 2)
        d.line((x + 6, y + 17, x + 12, y + 16), CORAL, 2)
    return image


def _hud():
    health = Image.new('RGBA', (78, 16))
    d = ImageDraw.Draw(health)
    d.polygon([(2, 4), (77, 4), (71, 12), (2, 12)], INK)
    for i in range(6):
        x = 14 + i * 10
        d.rectangle((x, 6, x + 7, 10), CORAL if i < 5 else WINE)
        d.line((x, 6, x + 7, 6), GOLD if i < 5 else RUST)
    d.polygon([(0, 8), (8, 0), (16, 8), (8, 15)], INK)
    d.polygon([(3, 8), (8, 2), (13, 8), (8, 13)], SEA)
    d.line([(5, 8), (8, 4), (11, 8)], FOAM, 2)
    action = Image.new('RGBA', (32, 32))
    d = ImageDraw.Draw(action)
    d.ellipse((0, 0, 31, 31), INK)
    d.ellipse((2, 2, 29, 29), TEAL, GOLD, 2)
    d.line((10, 23, 21, 10), INK, 5)
    d.line((10, 22, 21, 9), GOLD, 2)
    d.polygon([(15, 10), (24, 6), (22, 16)], FOAM)
    d.line([(7, 13), (8, 8), (13, 7)], SEA, 2)
    return health, action


def draw_example(out):
    health, action = _hud()
    for key, image in [('sky', _sky()), ('coast', _coast()), ('pier', _pier()), ('fisher', _fisher()),
                       ('bell-crab', _crab()), ('health', health), ('harpoon', action)]:
        image.save(out / f'{key}.png')
    return dict(
        camera=dict(x=[-8, 8], y=[-4, 4], zoom=[1, 1.5]),
        views=[dict(id=name, size=[w, 360], scale=2, hud=[
            dict(id='health', box=[12, 12, 156, 32], image='health.png'),
            dict(id='harpoon', box=[w - 84, 256, 64, 64], image='harpoon.png')])
               for name, w in [('wide', 640), ('compact', 480)]],
        layers=[dict(id='sky', image='sky.png', origin=[-176, -104], parallax=[0, 0]),
                dict(id='coast', image='coast.png', origin=[-112, -84], parallax=[.5, .5], repeat='x', cover='x'),
                dict(id='pier', image='pier.png', origin=[-176, -10], parallax=[1, 1], cover='x')],
        ground=[-116, 22, 232, 28], forbidden=[[-12, 22, 24, 6]],
        actors=[dict(id='fisher', at=[-40, 35], box=[-18, -38, 38, 38], footprint=[-11, -3, 22, 6], image='fisher.png'),
                dict(id='bell-crab', at=[38, 35], box=[-25, -56, 50, 56], footprint=[-24, -3, 48, 6], image='bell-crab.png')])

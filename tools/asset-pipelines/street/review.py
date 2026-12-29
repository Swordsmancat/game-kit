"""Review exports. Embed only precomputed navigation edges, sprite pixels and survey results."""
import base64
import io
import json

import numpy as np
from PIL import Image, ImageDraw



def _png(image):
    data = io.BytesIO()
    image.save(data, 'PNG')
    return 'data:image/png;base64,' + base64.b64encode(data.getvalue()).decode('ascii')


def _overlay(size, grid, state, baseline):
    # Render at the sample centres even if the grid doesn't start half a step from the edge.
    cells = np.zeros((*state.free.shape, 4), dtype=np.uint8)
    cells[~state.free] = (112, 25, 61, 133)
    cells[state.free & ~state.reached] = (249, 122, 37, 137)
    cells[state.reached & state.hidden] = (93, 51, 181, 133)
    cells[state.reached & baseline.reached & state.hidden & ~baseline.hidden] = (229, 55, 203, 173)
    unit = grid.step * grid.scale
    image = Image.fromarray(cells).transform(size, Image.Transform.AFFINE,
        (1 / unit, 0, .5 - grid.x[0] / grid.step, 0, 1 / unit, .5 - grid.y[0] / grid.step))
    draw = ImageDraw.Draw(image)
    for box in state.report['footprints'].values():
        draw.rectangle(tuple(round(p * grid.scale) for p in box), outline='#ffbeb0')
    for goal in state.report['goals']:
        if len(goal['path']) > 1:
            draw.line([(round(x * grid.scale), round(y * grid.scale)) for x, y in goal['path']], '#11565e', 3)
            draw.line([(round(x * grid.scale), round(y * grid.scale)) for x, y in goal['path']], '#88ffcf')
    return image


def save_image(out, stem, terrain, layers, grid, state, baseline, atlas):
    terrain.save(out / f'{stem}-terrain.png')
    overlay = _overlay(terrain.size, grid, state, baseline)
    scene = terrain.copy()
    x, y = grid.plan['spawn']
    face = atlas.crop((0, 84, 24, 112))
    split = next((i for i, l in enumerate(layers) if l.opaque and l.depth > y), len(layers))
    for layer in layers[:split]:
        scene.alpha_composite(layer.image, (layer.x, layer.y))
    scene.alpha_composite(face, (int(x * grid.scale + .5) - 12, int(y * grid.scale + .5) - 26))
    for layer in layers[split:]:
        scene.alpha_composite(layer.image, (layer.x, layer.y))
    scene.save(out / f'{stem}.png')
    scene.alpha_composite(overlay)
    scene.save(out / f'{stem}-debug.png')
    return dict(terrain=_png(terrain), overlay=_png(overlay), stops=state.stops,
                links=base64.b64encode(state.links).decode('ascii'),
                layers=[dict(x=l.x, y=l.y, depth=l.depth, opaque=l.opaque, id=l.name, image=_png(l.image)) for l in layers])


def page(out, template, views, report, atlas, grid):
    payload = dict(views=views, atlas=_png(atlas), scale=grid.scale, start=grid.start, **report)
    data = json.dumps(payload, ensure_ascii=False, separators=(',', ':'), allow_nan=False).replace('<', '\\u003c')
    html = template.read_text(encoding='utf-8').replace('<!--SURVEY_DATA-->', data)
    (out / 'index.html').write_text(html, encoding='utf-8')

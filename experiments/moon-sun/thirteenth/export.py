"""One original quay fixture on the bridge renderer's wet paving, without other emitters."""
from base64 import b64encode
from io import BytesIO
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / 'tools/asset-pipelines/pixel-b'))
import raster
from clock_street import avenue
from environment import bridge, bridge_scene, layout
from environment.garden import Foliage


def leaves():
    # Bake only the seven local shade indices, without any exposure or colour.
    # Fold each stroke group into the tile in brush order to keep it seamless.
    side = 96
    tile = np.full((side, side), 2, 'u1')
    brush = Foliage(24, (side*3, side*3), 5104)
    for y in range(0, 64, 16):
        for x in range(0, 64, 32):
            brush.image.paste(255, (0, 0, side*3, side*3))
            brush.clump(64+x+(y%32), 64+y, 21, 'pine')
            for row in np.vsplit(np.asarray(brush.image), 3):
                for part in np.hsplit(row, 3):
                    np.copyto(tile, part % 7, where=part != 255)
    return dict(side=side, indices=b64encode(tile.tobytes()).decode('ascii'))


def encode(image):
    data = BytesIO()
    Image.fromarray(image).save(data, format='PNG')
    return 'data:image/png;base64,' + b64encode(data.getvalue()).decode('ascii')


def export():
    # Use the original recessed west lamp. Extend the dry bank past its reflected
    # footprint, keeping the original plan origin, sun and world-space brick rows.
    data = layout.template('hidden')
    data['objects'] = [obj for obj in data['objects'] if obj['id'] == 'west']
    data.update(width=288, height=624, terrain=dict(kind='canal', shore=[[0, 345], [192, 345]],
                                                    landing=[[0, 396], [192, 396]]))
    layout.validate(data)
    plan = layout.Layout(data, raster.HOME, None)
    model, lights = plan.geometry()
    canal = bridge_scene.Canal(plan)
    canal.illuminate(['night'])
    left, top, width, height = 44, 240, 144, 175
    crop = np.s_[top:top+height, left:left+width]
    assert (canal.structure | canal.bank)[crop].all()
    assert canal.structure.sum() == canal.structure[crop].sum()
    # Test evidence only. This mask never enters either real-time renderer.
    mask = np.where(canal.structure, canal.mat+1, 0).astype('u1')
    Image.fromarray(mask[crop]).save(Path(sys.argv[1]) / 'owners.png')
    images = {}
    for name, off in [('on', 0), ('off', 1)]:
        canal.switch(off)
        images[name] = encode(canal.render('night')[crop])
    pieces = [dict(name=name, id=i, material=mat, vertices=points.ravel().tolist(), faces=faces.ravel().tolist())
              for i, (name, (mat, points, faces)) in enumerate(model.pieces.items(), 1)]
    def ramps(period):
        return {key: row.tolist() for key, row in zip(avenue.COLORS, avenue.palettes(period))}
    return dict(width=width, height=height, ppm=plan.ppm, crop=[left, top],
                origin=(bridge.ROOT*plan.ppm).tolist(), sun=raster.SUN[2].tolist(),
                camera=raster.VIEW[2].tolist(), lamp=lights[0].tolist(), pieces=pieces,
                hues=bridge_scene.HUES, day=ramps('day'), night=ramps('night'),
                leaves=leaves(), water=bridge_scene.WATER, **images)


if __name__ == '__main__':
    json.dump(export(), sys.stdout, separators=(',', ':'), allow_nan=False)

"""Editor-only evidence from the same rays and paving used to draw the scene."""
from .export import SKIES


DARK = dict(visiblePixels=0, waterSamples=0, blockedByBank=0, blockedByGeometry=0,
            wetPixels=0, wetBounds=None, reason='unpowered')


def measure(scene, path, *, field=None, max_rise=None):
    if path is None:
        return dict(DARK,reason='unknown')
    points,water,bank,mesh = path
    if max_rise is not None and field is None:
        y,x,h,color = points
        points = y,x,h.clip(max=max_rise),color
    wet,rect = scene.echo.coverage(points,scene.wet,scene.stone.aperture,field)
    reason = 'clear' if water else 'bank' if bank and bank>=mesh else 'geometry' if mesh else 'noReceiver'
    return dict(visiblePixels=len(points[0]),waterSamples=water,blockedByBank=bank,
                blockedByGeometry=mesh,wetPixels=wet,wetBounds=rect,reason=reason)


def lamp(index, powered, off):
    # An off export still has a genuine on exposure for Studio's independent switches.
    disabled = bool(off & (1 << index))
    item = dict.fromkeys(SKIES[1:], DARK if disabled else powered)
    item.update(sun=DARK,lampIndex=index)
    if disabled:
        item['whenPowered'] = powered
    return item

"""Moonleaf only. Replace the slate layup in the index pass before palette lookup."""
import numpy as np
from scipy.ndimage import maximum_filter, minimum_filter
from paint import pattern
from raster import VIEW


# Same positions on the blue-green ramp as the stock slate shader.
RAMP = np.array([16, 32, 33, 34, 35, 36, 37, 38, 39, 46], 'u1')


def main_slope(grid):
    # Only the southern slate and its overlapping flashings face this camera.
    # The lead ribs and eaves share Slope_, but have separate meshes. Reject
    # their sides as well as the narrow vertical returns on the flashing.
    pitch = grid.finish.roof
    nodes = np.array([name.startswith((pitch.group + 'sslate', pitch.group + 'sflashing'))
                      for name in grid.names])
    up = np.array([0, pitch.run, pitch.rise]) / np.hypot(pitch.rise, pitch.run)
    outside, holes, _ = grid.edge
    return (nodes[grid.node] & grid.material('roof', 'rooflit', 'roofdark')
            & (grid.normal @ up > .999) & ~outside & ~holes)


def courses(grid, mask):
    pitch = grid.finish.roof
    small = grid.ppm == 16
    # Intersect pixel centres with their selected planes. A different winning
    # subpixel at a flashing must not introduce a kink in the painted curve.
    u, v = (a[mask] for a in grid.centers)
    points = grid.world[mask]
    normal = grid.normal[mask]
    xy = u[:, None] * VIEW[0] + v[:, None] * VIEW[1]
    depth = ((points - xy) * normal).sum(axis=1) / (normal @ VIEW[2])
    x, y, z = (xy + depth[:, None] * VIEW[2]).T
    slope = ((y - pitch.height) * pitch.rise + (pitch.run - z) * pitch.run) / np.hypot(pitch.rise, pitch.run)

    # Two slates per lead bay. Lay nine courses at 16, twelve at 24. The
    # staggered preceding course shows through the corners of each round toe.
    lap = pitch.lap * (2 if small else 1.5)
    height = (slope - .055) / lap
    row = np.floor(height)

    def profile(r):
        q = x / .745 + .5 * (r % 2)
        side = (q % 1) * 2 - 1
        curve = .76 * (1 - np.sqrt(1 - side * side))
        return np.floor(q), side, (height - r - curve) * (lap * grid.ppm)

    _, _, under = profile(row)
    row -= (under < 0)
    column, side, toe = profile(row)
    _, _, next_toe = profile(row + 1)
    glaze = pattern(column + 11, row)
    shine = pattern(column, row + 23)
    sun = grid.sun[mask]
    ao = grid.ao[mask]
    diffuse = 2.91 + 2.72 * sun - 1.9 * ao + np.clip((slope - 2.8) * .25, -.62, .66)
    # Shape the body in broad facets, with a short reflection on the sunward
    # part of the lip. Keep the overlap shadow on the tile underneath.
    body = diffuse + .20 + .77 * (glaze > .69) - .67 * (glaze < .26)
    body -= .56 * (side > .5)
    body += .36 * ((side < -.18) & (side > -.67))
    seam = (next_toe > -1.35) | (side > (.83 if small else .88))
    lip = (toe < 1.55) & (side > -.83) & (side < .36)
    relief = body - 1.75 * seam + lip * np.where(shine > .69, 1.81, .82)

    # There is no visible field of north-facing slates here. Group the lower,
    # darker courses and cast shade, leaving the upper sunlit drawing intact.
    bay = np.floor(x / 1.49)
    reach = pattern(bay + 14, np.zeros_like(bay))
    limit = np.floor((2 if small else 3) + 3 * reach)
    shade = (row < limit) | (sun < .62)
    cluster = pattern(np.floor(column / 2), np.floor(row / 2))
    quiet = diffuse - .29 + .57 * (cluster > .61)
    quiet -= .86 * (seam & (shine < .46))
    quiet += .41 * (glaze > .64)
    glint = lip & (shine > (.69 if small else .65)) & (sun > .78)
    quiet += glint * (1.86 if small else 2.12)
    return {'B1': relief, 'B2': np.where(shade, quiet, relief)}, shade


def paint(indices, mask, values, period, grouped=None):
    result = indices.copy()
    step = np.rint(values - (1.77 if period == 'night' else 0)).astype(int)
    result[mask] = RAMP[step.clip(0, len(RAMP) - 1)]
    if grouped is not None:
        # Short lips can collapse to a dot after quantizing the dark courses.
        # Join only enclosed dots to their own flat tile, never soften a line.
        ring = np.ones((3, 3), bool)
        ring[1, 1] = False
        low = minimum_filter(result, footprint=ring)
        flat = grouped & (low == maximum_filter(result, footprint=ring))
        result[flat] = low[flat]
    return result

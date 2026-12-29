"""Moonleaf B3. Draw on the native visible surface with the stock 64 inks."""
import numpy as np
from scipy.ndimage import maximum_filter, minimum_filter

from paint import pattern
from scallops import RAMP


def _ink(ramp, value):
    return np.take(ramp, np.rint(value).astype(int), mode='clip')


def _slate(grid, mask, night):
    # Keep B0's straight laps and stagger. The bands of sky reflection break
    # at whole tiles, not at the boundary of a screen-space gradient.
    pitch = grid.finish.roof
    x, y, z = grid.world[mask].T
    slope = ((y - pitch.height) * pitch.rise + (pitch.run - z) * pitch.run) / np.hypot(pitch.rise, pitch.run)
    t = slope / pitch.lap
    row = np.floor(t)
    q = (x - pitch.stagger * (row % 2)) / pitch.width
    tile = np.floor(q)
    v = pattern(tile + 11, row)
    fleck = pattern(tile, row + 23)
    # One large light shape on the upper western run, a smaller broken one
    # beyond the dormer, and a shared deep blue foot below both.
    sweep = row - .58 * tile + .8 * (v > .74) - .8 * (v < .22)
    sky = (sweep >= 11) | ((tile >= 4) & (sweep >= 7))
    crest = ((sweep >= 14) & (sweep < 18)) | ((tile >= 5) & (sweep >= 8) & (sweep < 10))
    sun = grid.sun[mask]
    if night:
        body = 1.3 + 1.28 * (sweep >= 5) + 2.24 * sky + .93 * crest
    else:
        body = 2.42 + 1.13 * (sweep >= 5) + 3.95 * sky + .94 * crest
    body += .47 * (v > .72) - .39 * (v < .21)
    body -= 2.7 * (1 - sun) + 2.1 * grid.ao[mask]
    # Let the lap disappear into its neighbour at the eave. Use short, wider
    # glints at 16 rather than shrinking the thin detail from the 24 grid.
    lap = (t % 1 < min(.38, 3.8 / grid.ppm)) | grid.role('_sflashing')[mask]
    joint = (q % 1 < 1.1 / grid.ppm) & (fleck < .54)
    body -= np.where(sky, .96, .43) * (lap | joint)
    lip = (t % 1 > (.64 if grid.ppm == 16 else .75)) & (q % 1 < .72)
    glint = lip & sky & (sun > .8) & (fleck < .29)
    return _ink(RAMP, np.minimum(body, 8) + 1.32 * glint)


def _glass(grid, mask, night):
    # Rejoin the thin horizontal canes across the coloured panes. The actual
    # projecting crossbars, garnets, ribs and central mullion win in front.
    _, y, z = grid.world[mask].T
    pane = abs(z) - 2.91
    bar = np.abs((y - 1.91 + .188) % .376 - .188) < .54 / grid.ppm
    bar &= (y > 1.82) & (y < 3.14)
    gem = grid.role('_garnet')[mask]
    diamond = grid.role('_lozenge')[mask]
    if night:
        # A row of books interrupts the transmitted light along the sill.
        book = pattern(np.floor(z / .15), np.zeros_like(z))
        foot = y < 1.57 + .36 * book
        light = 5.38 - abs(y - 2.44) * 1.68 - 3.7 * abs(abs(pane) - .32)
        light += diamond * .9 - foot * 2.45
        color = _ink([49, 51, 52, 60, 61, 62, 63], light)
    else:
        # Reflect a strip of sky across each pair; let the darker inside and
        # the lozenges show through below it rather than painting opaque blue.
        sky = y + .63 * z
        sky -= np.sign(z) * 1.83
        light = 1.8 + 1.65 * (sky > 2.14) + 1.84 * (sky > 2.77)
        light += 2.64 * ((sky > 2.36) & (sky < 2.67)) + .64 * diamond
        light -= (y > 3.25) * 1.55 + 2.3 * grid.ao[mask]
        color = _ink([54, 31, 43, 44, 45, 46, 47], light)
    color[bar | grid.role('_crossbar')[mask]] = 57 if night else 33
    color[gem] = 53 if night else 61
    return color


def _stone(grid, mask, night):
    x, y, z = grid.world[mask].T
    nx, ny, nz = grid.normal[mask].T
    ao = grid.ao[mask]
    material = grid.index[mask]

    def role(*tags):
        return grid.role(*tags)[mask]

    portal = role('East_Portal_')
    lancet = role('Lancet_')
    wall = role('_masonry')
    # Trace the gable rake and the lower, horizontal arcade eave separately.
    pitch = grid.finish.roof
    rake = pitch.height + pitch.rise * (1 - abs(z) / pitch.run)
    clearance = np.where(role('Arcade_', 'Corner'), pitch.height, rake) - y
    shade = (clearance < 1.17) * 2.4 + (clearance < .68) * 1.5
    shade += (y > 4.45) * 2.26
    # Keep only occasional pairs of bed joints in the light, no stipple in
    # the dark. Contact remains tied to the original occlusion field.
    bed = (y - .86) / .565
    u = np.where(nx > .68, -z, x)
    seam = (bed % 1 < .12) & (pattern(np.floor(u / 1.74), np.floor(bed)) < .24)
    light = 8.35 + 4 * grid.sun[mask] + 1.25 * nz + 1.55 * ny - 6.2 * ao
    light += 1.7 * (material == grid.labels['ivory']) - 1.7 * (material == grid.labels['shade'])
    light -= 2.3 * (material == grid.labels['ash'])
    light += 1.9 * portal + .9 * (y < 2.15) - .94 * (seam & wall & (shade == 0))
    light -= shade + 1.2 * (x < 6.09) * lancet
    if night:
        lamp = grid.finish.lamp_light((x, y, z), (nx, ny, nz), ao)
        # Only the stone returns and sill can catch light from the glass.
        window = lancet * np.clip(1.25 - abs(abs(z) - 2.91) - .68 * np.maximum(0, y - 3), 0, 1)
        door = portal * np.clip(1.22 - abs(z) * .46 - .5 * (y - .85), 0, 1)
        reflected = np.maximum(lamp * 1.72, np.maximum(window, door))
        cold = _ink([16, 17, 18, 19, 20, 21, 22], .51 * light - 1.08)
        warm = _ink([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], .54 * light + 5.1 * reflected - 1.9)
        color = np.where(reflected > .22, warm, cold)
    else:
        # Carry the shadow through the recessed gable, behind the much
        # brighter arch. Only the projected stonework picks up warm bounce.
        light -= 2.1 * (wall & (y > 3.72)) + 1.1 * (lancet & (y > 2.4))
        light += 1.02 * (portal & (x > 6.18))
        color = _ink([16, 17, 18, 19, 20, 21, 22, 7, 8, 9, 10, 11, 12, 13, 14, 15], light)
    lead = role('_mullion', '_rib')
    color[lead] = _ink([0, 48, 56, 58] if night else [16, 32, 34, 36], 1.55 + nz[lead] - 3 * ao[lead])
    return color


def _spill(grid, mask, door_x, window_z):
    # Local area-light approximation in metres. The door is solid: the thin
    # opening under the boards fans out across the landing. The two lancets
    # cast weaker light along the wings with a break under each mullion.
    x, _, z = grid.world[mask].T
    dx = x - door_x
    half = grid.finish.door_origin
    door = np.clip((half + .26 * dx - abs(z)) / (.24 + .17 * dx), 0, 1)
    door *= np.clip(1.14 - .31 * dx, 0, 1)
    dz = abs(z) - window_z
    window = np.clip(1.12 - abs(dz) / (1.02 + .39 * dx), 0, 1)
    window *= (.78 - .17 * dx) * np.where(abs(dz) < .09, .48, 1)
    strength = np.maximum(door, window) * (1 - .45 * grid.ao[mask])
    # The low bead between the door and the landing is much brighter than
    # the stone. Break the light where each raised nosing turns vertical.
    light = 1.7 + 7.1 * strength + 1.7 * grid.normal[mask, 1]
    light += 1.25 * grid.role('East_Portal_edge')[mask] + 1.6 * grid.role('Paving_floor')[mask]
    return _ink([17, 18, 19, 20, 4, 5, 58, 59, 60, 61, 62, 63], light)


def paint(grid, parts, owners, slope, indices, night):
    """Return the indexed study and disjoint eligible regions for the diff."""
    role, mat = grid.role, grid.material
    x, y, z = grid.world.transpose(2, 0, 1)
    nx, ny, nz = grid.normal.transpose(2, 0, 1)
    outside, filled, _ = grid.edge
    visible = ~outside & ~filled

    def part(key):
        return visible & (owners == parts.ids.index(key))

    result = indices.copy()
    regions = {}

    def put(key, mask, color):
        regions[key] = mask
        result[mask] = color

    put('slate', slope, _slate(grid, slope, night))
    lead = part('roof') & role('_slead', '_seave')
    put('lead', lead, _ink(RAMP, 2.4 + 2.9 * grid.sun[lead] + .96 * (y[lead] > 7.6) - 1.58 * night))
    gilt = part('metal') & role('Crest_gilt', 'Gable_Lcoping', 'Slope_sgilt')
    # Keep the tiny ornaments. Lose the continuous white stripe competing
    # with the door; reserve the brighter gold for short edges at the joints.
    glint = (abs(x[gilt]) % 1.49 < .15) | (abs(z[gilt]) > 4.17)
    put('gilt', gilt, _ink([48, 56, 57, 58, 59, 60, 61, 62],
                           1.45 + 2.54 * grid.sun[gilt] + glint * 1.95 - 1.6 * night))

    floor = role('Paving_floor') | (role('East_Portal_arch') & (y < .94) & (ny > .6))
    stone = part('stone') & role('Arcade_', 'Corner', 'Entry_masonry', 'Lancet_',
                                 'East_Portal_arch', 'East_Portal_outer', 'East_Portal_inner')
    stone &= ~role('_oculus') & ~floor
    put('stone', stone, _stone(grid, stone, night))
    panes = (part('windows') & role('_light', '_quarry', '_lozenge', '_garnet')) | (part('metal') & role('_crossbar'))
    put('panes', panes, _glass(grid, panes, night))

    # Dark bearing timbers, then a return of light from the pavement. Leave
    # straps, pulls and bolts exactly as drawn in the original door.
    leaf = part('door') & role('_plank')
    timber = part('trim') & mat('wood', 'oak')
    shelves = part('shelves') & role('Stacks_', 'Stand_', 'Ladder_')
    frame = timber | (shelves & mat('wood', 'oak') & role('_post', '_shelf', '_rail', '_table', '_leg'))
    warmth = grid.finish.lamp_light((x, y, z), (nx, ny, nz), grid.ao) if night else 0
    bounce = np.clip(2.7 - y, 0, 1.25)
    tone = 2.8 + 3.4 * grid.sun + 1.7 * nz + 1.3 * ny - 4.9 * grid.ao + bounce
    tone += 3.1 * warmth - 1.08 * night
    put('timbers', frame, _ink([0, 1, 48, 49, 50, 51, 52, 59, 60], tone[frame] - 1.8 * timber[frame]))
    door = tone[leaf] + 2.25 - 1.58 * mat('oak')[leaf] - 1.75 * (y[leaf] > 3.08)
    if night:
        door += 3.65 * (y[leaf] < 1.12)
    else:
        # Honey-coloured reflected light below the middle hinge, with a
        # cooler rebate at the frame and a narrow contact under the ironwork.
        door += 1.26 * (y[leaf] < 2.45) - 1.7 * (abs(z[leaf]) > .84)
        door -= 1.4 * ((y[leaf] > 2.31) & (y[leaf] < 2.45))
    put('door', leaf, _ink([0, 48, 49, 50, 51, 58, 52, 59, 60, 61, 62], door))

    # Concentrate colour on grouped spines and leaves, against the much
    # darker supporting uprights. Keep both open books and the sign intact.
    stacks = (shelves | part('books')) & role('Stacks_')
    face = stacks & ~frame
    lit = 3.42 + 2.55 * grid.sun[face] + 1.34 * nz[face] - 3.2 * grid.ao[face]
    lit += .64 * (y[face] < 2.24) - 1.67 * night
    if night:
        lit += np.minimum(2.8 * warmth[face], 2)
    ramps = dict(grid.finish.pigments, oak=[0, 48, 49, 50, 51, 52, 59, 60],
                 gold=[48, 56, 57, 58, 59, 60, 61, 62])
    tags, slot = np.unique(grid.index[face], return_inverse=True)
    labels = {i: name for name, i in grid.labels.items()}
    bank = np.array([ramps[labels[tag]] for tag in tags], 'u1')
    put('books', face, bank[slot, np.rint(lit).astype(int).clip(0, 7)])

    if night:
        door_x = np.median(x[leaf])
        window_z = np.mean(abs(z[panes]))
        threshold = visible & floor
        landing = part('steps') & role('Paving_east', 'Paving_base4') & (x > 6) & (abs(z) < 3.86) & (ny > .6)
        # Leave the vertical risers, side faces and all lower treads at B0.
        treads = visible & (ny > .6)
        for label, area in [('threshold', threshold), ('landing', landing),
                            ('step0', treads & role('East_Portal_step0', 'East_Portal_edge0')),
                            ('step1', treads & role('East_Portal_step1', 'East_Portal_edge1'))]:
            put(label, area, _spill(grid, area, door_x, window_z))

    # Join only fully enclosed single slate flecks to their native tile.
    ring = np.ones((3, 3), bool)
    ring[1, 1] = False
    low = minimum_filter(result, footprint=ring)
    flat = slope & (low == maximum_filter(result, footprint=ring))
    result[flat] = low[flat]
    return result, regions

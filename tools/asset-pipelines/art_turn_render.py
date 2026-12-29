"""Pixel-centre orthographic ray intersections. Local X is the actor's left,
Y forward and Z up. View space is right, up, towards the camera (green up).
"""
from __future__ import annotations

from dataclasses import dataclass
from math import cos, radians, sin
import re

import numpy as np


def _vector(v):
    a = np.asarray(v)
    if a.shape != (3,) or a.dtype.kind not in 'fiu' or not np.isfinite(a).all():
        raise ValueError(f'Expected three finite coordinates, got {v!r}')
    return a.astype(float)


def _basis(axis):
    z = _vector(axis)
    length = np.linalg.norm(z)
    if length < 1e-8:
        raise ValueError('Degenerate bone or shape axis')
    z /= length
    # Keep the transverse axis fixed for limbs swinging in the sagittal plane.
    y = np.cross(z, (1, 0, 0) if abs(z[0]) < .999 else (0, 1, 0))
    y /= np.linalg.norm(y)
    return np.column_stack((np.cross(y, z), y, z))


def camera(yaw, elevation):
    a, b = radians(yaw), radians(elevation)
    s, c, t, h = sin(a), cos(a), sin(b), cos(b)
    return np.round([[c, s, 0], [s*t, -c*t, h], [-s*h, c*h, t]], 14)


@dataclass
class Solid:
    center: np.ndarray
    axes: np.ndarray
    half: np.ndarray
    shape: str
    hole: float
    material: int


def pose(parts, points, palette):
    result = {}
    for name, shapes in parts.items():
        if not isinstance(name, str) or not re.fullmatch(r'[A-Za-z0-9_-]+', name):
            raise ValueError(f'Invalid part name: {name!r}')
        if not isinstance(shapes, list) or not shapes:
            raise ValueError(f'Expected solids in part {name}')
        result[name] = []
        for shape in shapes:
            if not isinstance(shape, dict) or len(shape.keys() & {'box', 'ellipsoid', 'cylinder'}) != 1:
                raise ValueError(f'Expected one box, ellipsoid or cylinder in {name}')
            kind = next(k for k in shape if k in ('box', 'ellipsoid', 'cylinder'))
            half = _vector(shape[kind])
            hole = shape.get('hole', 0)
            if half.min() <= 0 or not 0 <= hole < 1 or (hole and kind != 'cylinder'):
                raise ValueError(f'Invalid half extents or bore in {name}')
            center = _vector(shape['center'])
            axes = _basis(shape['axis']) if 'axis' in shape else np.eye(3)
            if 'to' in shape:
                joint = points[shape['joint']]
                basis = _basis(points[shape['to']] - joint)
                center = basis @ center
                axes = basis @ axes
            if 'joint' in shape:
                center += points[shape['joint']]
            result[name].append(Solid(center, axes, half, kind, hole, palette.index(shape['material'])))
    return result


def _box(origin, ray):
    parallel = abs(ray) < 1e-10
    inv = 1 / np.where(parallel, 1, ray)
    near = np.where(parallel, np.inf, (np.sign(ray) - origin) * inv)
    far = np.where(parallel, -np.inf, (-np.sign(ray) - origin) * inv)
    t = near.min(axis=-1)
    valid = (t >= far.max(axis=-1) - 1e-9) & ~np.any(parallel & (abs(origin) > 1 + 1e-9), axis=-1)
    return np.where(valid, t, -np.inf), np.eye(3)[near.argmin(axis=-1)] * np.sign(ray)


def _round(origin, ray, cylinder, hole):
    # The nearest root of an infinite tube can be above its end. A hollow
    # tube can then present either its cap or the *inside* of its far wall.
    p, v = (origin[..., :2], ray[:2]) if cylinder else (origin, ray)
    a, b, c = v @ v, p @ v, np.sum(p * p, axis=-1)
    depth = np.full(b.shape, -np.inf)
    normal = np.zeros_like(origin)
    if a > 1e-18:
        for radius in ((1, -hole) if hole else (1,)):
            d = b*b - a*(c - radius*radius)
            sign = 1 if radius > 0 else -1
            t = (-b + sign*np.sqrt(np.maximum(0, d))) / a
            hit = (d >= -1e-10*a) & (t > depth)
            if cylinder:
                hit &= abs(origin[..., 2] + t*ray[2]) <= 1 + 1e-9
            depth[hit] = t[hit]
            normal[hit, :len(v)] = sign * (p[hit] + t[hit, None] * v)
    if cylinder and abs(ray[2]) > 1e-10:
        sign = np.sign(ray[2])
        t = (sign - origin[..., 2]) / ray[2]
        r2 = np.sum((p + t[..., None]*v)**2, axis=-1)
        hit = (t >= depth) & (r2 <= 1 + 1e-9) & (r2 >= hole*hole - 1e-9)
        depth[hit] = t[hit]
        normal[hit] = (0, 0, sign)
    return depth, normal


class Surface:
    def __init__(self, width, height):
        self.depth = np.full((height, width), -np.inf)
        self.material = np.zeros((height, width), dtype=np.uint8)
        self.normal = np.zeros((height, width, 3))
        self.owner = np.zeros((height, width), dtype=np.uint8)
        self.priority = np.zeros((height, width), dtype=np.uint8)

    def draw(self, solid, view, pivot, priority):
        basis = view @ solid.axes
        cx, cy, cz = view @ solid.center
        cx, cy = pivot[0] + cx, pivot[1] - cy
        w, h, _ = abs(basis) @ solid.half
        height, width = self.depth.shape
        x0, x1 = max(0, int(cx-w)), min(width, int(cx+w)+1)
        y0, y1 = max(0, int(cy-h)), min(height, int(cy+h)+1)
        if x1 <= x0 or y1 <= y0:
            raise ValueError('Solid outside frame, enlarge cell or move pivot')
        inv = basis / solid.half
        x = np.arange(x0, x1) + .5 - cx
        y = cy - np.arange(y0, y1) - .5
        origin = x[None, :, None]*inv[0] + y[:, None, None]*inv[1]
        if solid.shape == 'box':
            t, normal = _box(origin, inv[2])
        else:
            t, normal = _round(origin, inv[2], solid.shape == 'cylinder', solid.hole)
        t += cz
        region = np.s_[y0:y1, x0:x1]
        hit = t > self.depth[region]
        self.depth[region][hit] = t[hit]
        self.material[region][hit] = solid.material
        self.priority[region][hit] = priority
        n = normal[hit] @ inv.T
        self.normal[region][hit] = n / np.linalg.norm(n, axis=1, keepdims=True)

    def merge(self, other, owner):
        # An exact tie belongs to the first authored part. Changing only
        # the detach selection must not change the intact sprite.
        hit = ((other.depth > self.depth) |
               ((other.depth == self.depth) & (other.priority < self.priority)))
        self.depth[hit] = other.depth[hit]
        self.priority[hit] = other.priority[hit]
        self.material[hit] = other.material[hit]
        self.normal[hit] = other.normal[hit]
        self.owner[hit] = owner

    def layers(self, ramps, glow, ink):
        mat = self.material
        if mat[[0, -1]].any() or mat[:, [0, -1]].any():
            raise ValueError('Solid clipped, enlarge cell or move pivot')
        # Only empty neighbours get ink. Assign each edge pixel to a real
        # adjacent piece so the owner mask also reassembles the outline.
        filled = mat != 0
        edge = np.zeros_like(filled)
        for axis in (0, 1):
            for offset in (-1, 1):
                neighbour = np.roll(filled, offset, axis) & ~filled
                edge |= neighbour
                self.owner[neighbour] = np.roll(self.owner, offset, axis)[neighbour]
        self.normal[edge] = (0, 0, 1)
        mask = filled | edge
        encoded = np.zeros_like(self.normal, dtype=np.uint8)
        encoded[mask] = np.rint((self.normal[mask] + 1) * 127.5)
        # Only the display layer uses a key light. The diffuse layer is
        # always the authored midtone, independent of yaw or camera pitch.
        light = self.normal @ (-.55, .72, .42)
        level = np.searchsorted((-.25, .08, .5, .85), light)
        base = ramps[mat, 2]
        lit = ramps[mat, level]
        base[edge] = lit[edge] = ink
        layers = {'': base, '_n': encoded, '_lit': lit}
        if glow.any():
            layers['_emissive'] = glow[mat]
        return {key: np.dstack((rgb, 255*(mask if key != '_emissive' else rgb.any(axis=2)).astype('uint8')))
                for key, rgb in layers.items()}

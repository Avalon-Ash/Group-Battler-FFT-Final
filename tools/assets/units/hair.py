"""Hair: one continuous mass cut into pointed locks, plus a few big locks that make the silhouette.

On FFT battle sprites the hair is the largest shape of the head and the first thing that tells two people apart
(docs/plans/unit-remodel.md), so every unit gets its own cut. Design space of fit.py: brow about 1.86, eyes 1.70.
u runs round the head: 0 back, 0.25 the character's left, 0.5 front, 0.75 right.
"""
import math
import zlib

import numpy as np

from paint import HAIR, made_of
from kit import TAU, finish, lay, mix, noise, rgb, rigid, sheet, smooth, tube

COLOURS = {'chestnut': ('#a3592a', '#4d2410', '#eda45c'), 'gold': ('#e3a13c', '#8c4e18', '#ffe596'), 'black': ('#3b3346', '#17131d', '#9088b4'),
           'ginger': ('#cf5a26', '#6a210f', '#ffac62'), 'silver': ('#c9c6d2', '#716a84', '#ffffff'), 'umber': ('#6e4530', '#301a12', '#b98458'),
           'wine': ('#93243f', '#430b1c', '#ea6c80'), 'ash': ('#8d8791', '#46404c', '#d8d2da')}

# outer surface of the hair over the skull: z -> half width, half depth, centre y
_Z = [0.80, 1.20, 1.45, 1.60, 1.76, 1.90, 2.00, 2.09, 2.15, 2.19]
_X = [0.30, 0.33, 0.345, 0.350, 0.352, 0.340, 0.300, 0.225, 0.130, 0.0]
_Y = [0.24, 0.29, 0.325, 0.345, 0.352, 0.345, 0.305, 0.230, 0.135, 0.0]


def surface(u, z, out=0.0):
    """Point on the outside of the hair, `out` further away from the skull."""
    a = np.asarray(u) * TAU
    return np.stack([(np.interp(z, _Z, _X) + out) * np.sin(a), (np.interp(z, _Z, _Y) + out) * np.cos(a) + 0.012, np.asarray(z) + 0.6 * np.maximum(0, out) * smooth(1.95, 2.15, z)], -1)


def ink(name, locks):
    """Three flat tones that follow the locks: dark in the partings and under the tips, a broken sheen ring on top."""
    base, dark, light = (rgb(h) for h in COLOURS[name])

    def paint(c):
        f = (c.u * locks) % 1
        edge = np.minimum(f, 1 - f) * 2
        n = noise(np.stack([c.u * locks * 1.7, c.v * 2, c.u * 0], -1), 1.0, 3)
        col = mix(dark, base, smooth(0.02, 0.34, edge + 0.25 * (n - 0.5))[..., None])
        fine = np.sin((c.u * locks * 3 + n) * TAU)
        col = lay(col, dark, smooth(0.55, 0.95, fine) * 0.35)
        ring = smooth(0.42, 0.56, c.v + 0.10 * (edge - 0.5)) * smooth(0.90, 0.74, c.v)
        col = lay(col, light, ring * smooth(0.30, 0.75, edge) * 0.60)
        col = lay(col, dark, smooth(0.97, 1.0, c.v) * 0.7)
        return finish(c, col, depth=0.55, top=0.22, brush=0.04)
    return made_of(HAIR, paint)


def mass(name, hem, locks=13, tips=0.10, seed=0, puff=1.0, swirl=0.0, flare=0.0, part=0.0, bones=None):
    """hem: {u: z} control points of the hair line; tips: how far the lock points hang below it; part: x of the parting."""
    rng = np.random.default_rng(seed)
    keys = sorted(hem)
    us = np.array([keys[-1] - 1] + keys + [keys[0] + 1])
    zs = np.array([hem[keys[-1]]] + [hem[k] for k in keys] + [hem[keys[0]]])
    drop = rng.uniform(0.5, 1.0, locks) * tips
    fat = rng.uniform(0.7, 1.25, locks)

    def fn(u, v):
        k = np.clip(u, 0, 0.99999) * locks
        i, f = k.astype(int), k % 1
        ridge = 1 - np.abs(f * 2 - 1)
        low = np.interp(u, us, zs) - drop[i] * ridge
        z = low + (_Z[-1] - low) * np.sin(v * math.pi / 2) ** 1.05
        ang = (u + swirl * (1 - v) * np.sin(u * TAU)) * TAU
        r = puff * (1 + 0.075 * fat[i] * np.sin(ridge * math.pi / 2) * smooth(1.0, 0.7, v) - 0.025) + flare * (1 - v) ** 2
        zr = np.maximum(z, 0.8)
        # the locks leave a parting that runs front to back, not one point on the crown
        seam = smooth(0.45, 1.0, v)
        x, y = np.interp(zr, _Z, _X) * r * np.sin(ang), np.interp(zr, _Z, _Y) * r * np.cos(ang)
        return x * (1 - 0.12 * seam) + part * seam, y + 0.15 * seam * np.cos(ang) + 0.012, z - 0.045 * seam * np.abs(np.cos(ang)) ** 3 - 0.018 * smooth(0.93, 1.0, v)
    p = sheet('hair', fn, ink(name, locks), bones or rigid('head'), 9, locks * 4, flip=False, two_sided=True, texel=1.25)
    out = p.src - np.array([0, 0.012, 1.75])
    if float((p.n * out).sum()) < 0:
        p.flip = True
        p.n = p._normals()
    return p


def lock(name, path, width, thick=None, bones=None, up=(0, -1, 0)):
    """One big pointed lock along a path (a spike, a tail, a strand by the ear)."""
    path = np.asarray(path, float)
    t, tt = np.linspace(0, 1, len(path)), np.linspace(0, 1, 9)
    fine = np.stack([np.interp(tt, t, path[:, k]) for k in range(3)], -1)
    for _ in range(2):
        fine[1:-1] = (fine[:-2] + 2 * fine[1:-1] + fine[2:]) / 4
    shape = np.interp(tt, [0, 0.12, 0.38, 0.75, 1], [0.05, 0.75, 1.0, 0.66, 0.02])
    return tube(f'lock{zlib.crc32(fine.tobytes())}', fine, [(width * s, (thick or width * 0.55) * s) for s in shape], ink(name, 3), bones or rigid('head'), cols=8, up=up, texel=0.9)


def strand(name, path, width, thick=None, bones=None):
    """A lock that lies on the head. path: (u, z, how far off the hair) from root to tip."""
    path = np.asarray(path, float)
    tt = np.linspace(0, 1, 7)
    path = np.stack([np.interp(tt, np.linspace(0, 1, len(path)), path[:, k]) for k in range(3)], -1)
    mid = path[3]
    normal = surface(mid[0], mid[1], 0.1) - surface(mid[0], mid[1])
    return lock(name, surface(path[:, 0], path[:, 1], path[:, 2]), width, thick or width * 0.42, bones, up=normal)

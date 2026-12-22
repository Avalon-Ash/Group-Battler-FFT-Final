"""Compare unit silhouettes with Final Fantasy Tactics battle sprites, row by row, in the game's camera (offline, Blender).

  blender -b -P tools/assets/units/proportion.py -- <characters_dir> blue_tank_male ...

FFT is the median row width of 26 generic and named battle sprites (35 rows, counted 2026-12-22 from the pages listed in
docs/plans/unit-remodel.md; only these numbers are kept). Weapons and capes are left out, as in the sprites.
"""
import math
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rig as rigging  # noqa: E402
import wardrobe  # noqa: E402
from fit import fit  # noqa: E402

FFT = [5, 7, 9, 10, 11, 11, 11, 11, 11, 12, 13, 14, 14, 15, 16, 16, 17, 18, 18, 17, 16, 16, 16, 15, 14, 13, 13, 13, 14, 14, 14, 7, 5, 5, 3]
ELEVATION = math.radians(30)          # R3D_SPACE.ELEVATION_RAD
SKIP = ('blade', 'guard', 'grip', 'pommel', 'shield', 'rim', 'cape', 'scabbard', 'chape')


def silhouette(rig, patches, yaw):
    """Screen points (x, y) of the posed unit: patch grids resampled, skinned by hand."""
    out = []
    pose = {b.name: b.matrix @ b.bone.matrix_local.inverted() for b in rig.pose.bones}
    for p in patches:
        if p.name.split('.')[0].startswith(SKIP):
            continue
        world = np.zeros(p.p.shape)
        total = 0
        for bone, w in p.weights(p.src).items():
            m = np.array(pose[bone])
            world += (p.p @ m[:3, :3].T + m[:3, 3]) * np.asarray(w)[..., None]
            total = total + np.asarray(w)
        world /= np.maximum(total, 1e-6)[..., None]
        for axis in (0, 1, 0, 1):                       # denser grid: no gaps between points
            mid = (np.take(world, range(1, world.shape[axis]), axis) + np.take(world, range(world.shape[axis] - 1), axis)) / 2
            world = np.concatenate([world, mid], axis)
            order = np.argsort(np.r_[np.arange(world.shape[axis] - mid.shape[axis]), np.arange(mid.shape[axis]) + 0.5])
            world = np.take(world, order, axis)
        out.append(world.reshape(-1, 3))
    q = np.concatenate(out)
    c, s = math.cos(yaw), math.sin(yaw)
    x, y = q[:, 0] * c - q[:, 1] * s, q[:, 0] * s + q[:, 1] * c
    return x, q[:, 2] * math.cos(ELEVATION) + y * math.sin(ELEVATION)


def profile(rig, patches):
    rows = []
    for yaw in (math.radians(45), math.radians(-45)):
        x, y = silhouette(rig, patches, yaw)
        top, low = y.max(), y.min()
        k = np.minimum(((top - y) / (top - low) * len(FFT)).astype(int), len(FFT) - 1)
        rows.append([(np.ptp(x[k == r]) / (top - low) * len(FFT)) if (k == r).any() else 0 for r in range(len(FFT))])
    return np.mean(rows, axis=0)


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    rig = rigging.load(args[0], ['Idle'])
    rigging.pose(rig, 'Idle', 0.0)
    bpy.context.view_layer.update()
    print('row  ' + ' '.join(f'{r:3d}' for r in range(len(FFT))))
    print('FFT  ' + ' '.join(f'{v:3d}' for v in FFT))
    for name in args[1:]:
        team, role, body = name.upper().split('_')
        got = profile(rig, fit(wardrobe.dress(team, role, body)))
        print('ours ' + ' '.join(f'{round(v):3d}' for v in got), name, 'mean error', round(float(np.abs(got - FFT).mean()), 2), flush=True)

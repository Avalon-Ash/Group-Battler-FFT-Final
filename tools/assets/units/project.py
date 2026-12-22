"""Painted eight-way sheet -> texture atlas (offline, Blender's Python). See turnaround.py for the cameras.

Every texel knows its place on the posed model, so it reads the views that face it and are not blocked, nearly always
from the single best one (blending views blurs the paint). Texels no view sees are filled from their island.
"""
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import kit
import turnaround as T

EDGE = 2            # texels dropped next to an occlusion edge: the painting is off by a pixel or two there
SHARP = 10          # power of the facing term
MIN_FACING = 0.22


def load(path):
    img = bpy.data.images.load(path)
    img.colorspace_settings.name = 'Non-Color'          # stored values, not linearised
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape(h, w, 4)[::-1, :, :3].astype(float)


def box(a, r):
    """Box blur of radius r pixels."""
    for axis in (0, 1):
        a = np.moveaxis(a, axis, 0)
        c = np.cumsum(np.concatenate([a[:1]] * (r + 1) + [a] + [a[-1:]] * r), axis=0)
        a = np.moveaxis((c[2 * r + 1:] - c[:-2 * r - 1]) / (2 * r + 1), 0, axis)
    return a


def shrink(mask, r):
    m = np.pad(mask, r, mode='edge')
    out = np.ones_like(mask)
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            out &= m[r + dy:r + dy + mask.shape[0], r + dx:r + dx + mask.shape[1]]
    return out


def fill(col, w):
    """Push-pull: spreads known colours (weight w) into the unknown ones."""
    h, k = w.shape
    if min(h, k) < 4:
        return np.broadcast_to((col * w[..., None]).sum((0, 1)) / max(w.sum(), 1e-9), col.shape)
    a, b = h // 2 * 2, k // 2 * 2
    cell = lambda q: q[:a, :b].reshape(a // 2, 2, b // 2, 2, *q.shape[2:]).sum((1, 3))
    sw, sc = cell(w), cell(col * w[..., None])
    small = fill(sc / np.maximum(sw, 1e-9)[..., None], np.minimum(sw, 1))
    y, x = np.minimum(np.arange(h) // 2, a // 2 - 1), np.minimum(np.arange(k) // 2, b // 2 - 1)
    return col * w[..., None] + box(small[y][:, x], 1) * (1 - w[..., None])


class Projection:
    def __init__(self, rig, patches, path):
        self.pose = T.a_pose(rig)
        self.grids = {}
        verts, faces = [], []
        for p in patches:
            if T.held(p):
                continue
            q = kit.Patch(p.name, T.skin(p, self.pose), None, None, p.closed, p.flip)
            self.grids[p.name] = q
            rows, cols = q.p.shape[:2]
            base = len(verts)
            verts += [Vector(v) for v in q.p.reshape(-1, 3)]
            faces += [[base + r * cols + c, base + r * cols + c + 1, base + (r + 1) * cols + c + 1, base + (r + 1) * cols + c] for r in range(rows - 1) for c in range(cols - 1)]
        self.bvh = BVHTree.FromPolygons(verts, faces)
        img = load(path)
        self.k = img.shape[1] / (T.CELL_W * T.COLS)      # the image model may return the same picture larger
        self.img = box(img, max(1, round(self.k)))

    def views(self, p, c):
        """Per view: weight of every texel and its place in the sheet."""
        h, w = c.u.shape
        t = kit.Ctx(self.grids[p.name], w, h, None)
        out = []
        for k, yaw in enumerate(T.YAWS):
            toward = -T.view_basis(yaw)[2]
            d = Vector(toward)
            facing = t.n @ toward
            lift = t.n * 0.006
            if p.two_sided:
                lift, facing = lift * np.sign(facing)[..., None], np.abs(facing)
            seen = facing > MIN_FACING
            for j, i in zip(*np.nonzero(seen)):
                if self.bvh.ray_cast(Vector(t.at[j, i] + lift[j, i]), d)[0] is not None:
                    seen[j, i] = False
            keep = shrink(seen, EDGE)
            if keep.sum() < 0.25 * seen.sum():
                keep = seen
            col, row, _ = T.to_sheet(t.at, k)
            out.append((np.where(keep, facing ** SHARP, 0), col, row))
        return out

    def sample(self, col, row):
        h, w = self.img.shape[:2]
        x, y = np.clip(col * self.k - 0.5, 0, w - 1.001), np.clip(row * self.k - 0.5, 0, h - 1.001)
        i, j = x.astype(int), y.astype(int)
        fx, fy = (x - i)[..., None], (y - j)[..., None]
        g = self.img
        return (g[j, i] * (1 - fx) + g[j, i + 1] * fx) * (1 - fy) + (g[j + 1, i] * (1 - fx) + g[j + 1, i + 1] * fx) * fy

    def over(self, p, c, col):
        if p.name not in self.grids:
            return col
        total, acc = 1e-12, 0
        for w, x, y in self.views(p, c):
            acc = acc + self.sample(x, y) * w[..., None]
            total = total + w
        known = total > 1e-9
        if known.mean() < 0.04:
            return col
        return fill(acc / total[..., None], known.astype(float))

"""The four paintings of a figure and what they say about a point on its surface. Offline, Blender 4.5."""
import os

import bpy
import numpy as np

from marks import BASE

VIEWS = {               # name: (screen right, towards the camera)
    'front': ((1, 0, 0), (0, -1, 0)),
    'left': ((0, 1, 0), (1, 0, 0)),
    'back': ((-1, 0, 0), (0, 1, 0)),
    'right': ((0, -1, 0), (-1, 0, 0)),
}


def read_image(path):
    img = bpy.data.images.load(path)
    img.colorspace_settings.name = 'Non-Color'
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape(h, w, 4)[::-1].astype(np.float64)


# what a surface is made of, by its flat colour in the painted material map: (r, g, b), soft highlight, fuzz (see UnitMaterial)
MATERIALS = {
    'metal': ((0, 1, 1), 0, 0), 'hair': ((1, 1, 0), 0.85, 0), 'skin': ((1, 0, 0), 0.12, 0.25),
    'hide': ((0, 1, 0), 0.60, 0), 'cloth': ((0, 0, 1), 0, 0.75), 'glow': ((1, 0, 1), 0, 0),
}


HEAD = 'hair', 'skin'
SHADE, SPOT = 0.012, 0.02       # share of the head: a shadow bigger than this is not a nose, a patch smaller than this is an eye or a brow
BROW, INK = 0.005, 0.011        # half the height of a brow, width of the line around a face; in image heights


def read_view(src, name, view, neck):
    """The painting with one more channel per material: 1 where the material map says so. The head is the top `neck` of the figure."""
    image = read_image(os.path.join(src, f'{name}_{view}.png'))[..., :3]
    flat_ = read_image(os.path.join(src, f'{name}_mat_{view}.png'))[..., :3]
    if flat_.shape != image.shape:
        raise ValueError(f'{name} {view}: material map is {flat_.shape}, painting is {image.shape}')
    far = np.stack([np.abs(flat_ - np.array(c)).sum(-1) for c, _, _ in MATERIALS.values()] + [np.abs(flat_ - 1).sum(-1)], -1)
    best, names, top = far.argmin(-1), list(MATERIALS), image.max(-1)
    warm = (image[..., 0] - image[..., 2]) / np.maximum(top, 1e-6)
    best[(best == names.index('metal')) & (top > 0.7) & (warm > 0.14) & (warm < 0.42)] = names.index('cloth')      # cream trim, too pale for gold
    hair, skin = names.index('hair'), names.index('skin')
    rows = np.flatnonzero((image.min(-1) < 0.93).any(1))
    y, x = np.indices(best.shape)
    head = y < rows[0] + neck * (rows[-1] - rows[0])
    brow, ink = (round(r * image.shape[0]) for r in (BROW, INK))
    paper = spread(border(best.shape), best == len(MATERIALS))         # an eye has white in it too, but that is not the sheet
    if (head & (best == skin)).any():
        ear = np.percentile(x[head & (best == skin)], (1, 99))
        inner = head & (y < rows[0] + (neck - 0.055) * (rows[-1] - rows[0])) & (np.abs(x - ear.mean()) < 0.34 * (ear[1] - ear[0]))
        drawn = head & (best != skin) & ~paper                         # brows are mapped as hair, eyes as anything
        small = drawn & ~wide(drawn, SPOT * head.sum()) & inner
        lock = spread(deep(best == hair, 3 * brow), (best == hair) & head)
        thin = inner & (best == hair) & ~lock                          # a brow that touches the fringe
        thin |= inner & (best == hair) & ~deep(best == hair, brow) & deep(box((best == skin)[..., None].astype(float), brow)[..., 0] > 1e-6, brow)
        best[small | thin] = skin
    face = best == skin
    if face.any():
        tone = np.median(image[face], axis=0)
        inside, off = deep(face, ink), np.abs(image - tone).sum(-1)
        line = face & (off > 0.2)
        if view == 'front':
            inside |= spread(line & inside & head, line & head, ink)   # brows and lashes may touch the fringe
        image[face & (off > 0.1) & ~inside] = tone                                   # the ink line around jaw, ears and locks
        level = (image @ tone) / (tone @ tone)                         # a hat's shadow: near the skin's own hue, only darker, and wide
        shade = face & head & (level < 0.96) & (level > 0.55) & (np.abs(image - level[..., None] * tone).sum(-1) < 0.34)
        image[wide(shade, SHADE * head.sum())] = tone
        head &= face
        if head.any() and view in ('left', 'right'):                   # the profile's eye belongs to the front painting
            nose, nape = np.percentile(x[head], (1, 99) if view == 'left' else (99, 1))
            brow, jaw = np.percentile(y[head], (1, 99))
            ear = ((x - nose) / (nape - nose) > 0.68) & ((y - brow) / (jaw - brow) < 0.72)
            image[head & (off > 0.12) & ~ear] = tone
    kind = np.eye(len(MATERIALS) + 1)[best][..., :-1]
    return np.concatenate([image, kind], -1)


def spread(seed, mask, steps=10000):
    """Everything in `mask` that hangs together with `seed`, at most `steps` pixels away."""
    y, x = np.flatnonzero(mask.any(1)), np.flatnonzero(mask.any(0))
    out = np.zeros_like(mask)
    if not len(y):
        return out
    part = slice(y[0], y[-1] + 1), slice(x[0], x[-1] + 1)
    m = mask[part]
    got, size = seed[part] & m, -1
    while steps > 0 and got.sum() != size:
        size, steps = got.sum(), steps - 8
        for _ in range(8):
            for axis in (0, 1):
                got = got | np.roll(got, 1, axis) | np.roll(got, -1, axis)
            got &= m
    out[part] = got
    return out


def border(shape):
    edge = np.zeros(shape, bool)
    edge[[0, -1]] = edge[:, [0, -1]] = True
    return edge


def wide(mask, least):
    """The patches of a mask with more than `least` pixels."""
    out, left = np.zeros_like(mask), mask.copy()
    while left.sum() > least:
        seed = np.zeros_like(mask)
        seed.flat[np.flatnonzero(left)[0]] = True
        patch = spread(seed, left)
        left &= ~patch
        if patch.sum() > least:
            out |= patch
    return out


def deep(mask, r):
    """The part of a mask at least r pixels from its edge."""
    return box(mask[..., None].astype(float), r)[..., 0] > 1 - 1e-6


def box(a, r):
    """Box blur of radius r pixels."""
    for axis in (0, 1):
        a = np.moveaxis(a, axis, 0)
        c = np.cumsum(np.concatenate([a[:1]] * (r + 1) + [a] + [a[-1:]] * r), axis=0)
        a = np.moveaxis((c[2 * r + 1:] - c[:-2 * r - 1]) / (2 * r + 1), 0, axis)
    return a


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


class Camera:
    """Where a painting sees a model point. Fitted, because the generator's framing is close to ours but not exact."""

    def __init__(self, name, image, points, height):
        self.right, self.toward = (np.array(a, dtype=float) for a in VIEWS[name])
        self.image, self.height = image, height
        self.h, self.w = image.shape[:2]
        ink = image[..., :3].min(-1) < 0.93
        ys, xs = np.nonzero(ink)
        self.k = (ys.max() - ys.min() + 1) / height
        self.cx, self.cy, self.persp = (xs.min() + xs.max() + 1) / 2, ys.max() + 1.0, 0.0
        self.fit(ink, points)
        self.depth_map(points)

    def project(self, p):
        """Pixel column, pixel row, depth (larger = nearer)."""
        x, z, d = p @ self.right, p[..., 2], p @ self.toward
        k = self.k / (1 - d * self.persp)
        return self.cx + x * k, self.cy - self.height / 2 * self.k - (z - self.height / 2) * k, d

    def fit(self, ink, points):
        cell = max(1, round(self.h / 270))
        hh, ww = self.h // cell, self.w // cell
        goal = ink[:hh * cell, :ww * cell].reshape(hh, cell, ww, cell).mean((1, 3)) > 0.5
        some = points[:: max(1, len(points) // 120000)]

        def score():
            x, y, _ = self.project(some)
            i, j = (x / cell).astype(int), (y / cell).astype(int)
            ok = (i >= 0) & (i < ww) & (j >= 0) & (j < hh)
            m = np.zeros((hh, ww), bool)
            m[j[ok], i[ok]] = True
            return (m & goal).sum() / (m | goal).sum()

        best = score()
        step = {'k': self.k * 0.03, 'cx': self.h * 0.012, 'cy': self.h * 0.012, 'persp': 0.04}
        for _ in range(6):
            for _ in range(4):
                moved = False
                for name in step:
                    for sign in (1, -1):
                        old = getattr(self, name)
                        setattr(self, name, old + sign * step[name])
                        s = score()
                        if s > best + 1e-5:
                            best, moved = s, True
                            break
                        setattr(self, name, old)
                if not moved:
                    break
            step = {n: s / 2 for n, s in step.items()}
        self.iou = best

    def depth_map(self, points):
        self.cell = c = self.h / 420
        x, y, d = self.project(points)
        hh, ww = int(self.h / c) + 2, int(self.w / c) + 2
        z = np.full((hh, ww), -9.0)
        i, j = np.clip((x / c).astype(int), 0, ww - 1), np.clip((y / c).astype(int), 0, hh - 1)
        np.maximum.at(z, (j, i), d)
        self.z = z

    def sample(self, p, n):
        """Colour, materials, hair and skin colour (see prepare) and trust (0..1) for points p with normals n."""
        x, y, d = self.project(p)
        c = self.cell
        hh, ww = self.z.shape
        i, j = np.clip((x / c).astype(int), 1, ww - 2), np.clip((y / c).astype(int), 1, hh - 2)
        front = np.max([self.z[j + a, i + b] for a in (-1, 0, 1) for b in (-1, 0, 1)], axis=0)
        facing = n @ self.toward
        x, y = np.clip(x - 0.5, 0, self.w - 1.001), np.clip(y - 0.5, 0, self.h - 1.001)
        i, j = x.astype(int), y.astype(int)
        fx, fy = (x - i)[:, None], (y - j)[:, None]
        g = self.soft
        col = (g[j, i] * (1 - fx) + g[j, i + 1] * fx) * (1 - fy) + (g[j + 1, i] * (1 - fx) + g[j + 1, i + 1] * fx) * fy
        open_ = np.where(d > front - 0.05, 1, 0.1 * (d > front - 0.2) * col[:, 3 + list(MATERIALS).index('skin')])     # the painter's fringe left this skin bare
        return col[:, :-1], np.where(facing > 0.15, np.clip(facing, 0, 1) ** 6, 0) * open_ * (col[:, -1] > 0.9)

    def pick(self, mask, p):
        """What a picture-sized mask says at points p."""
        x, y, _ = self.project(p)
        return mask[np.clip(y.astype(int), 0, self.h - 1), np.clip(x.astype(int), 0, self.w - 1)]

    def features(self):
        """Where the face has eyes, brows and a mouth, with a margin: dark marks well inside the skin."""
        skin = self.image[..., 3 + list(MATERIALS).index('skin')] > 0.5
        skin &= np.arange(self.h)[:, None] < self.cy - (BASE['chin'] - 0.02) * self.k
        tone = np.median(self.image[skin][:, :3], axis=0)
        mark = deep(skin, round(INK * self.h / 2)) & (np.abs(self.image[..., :3] - tone).sum(-1) > 0.3)
        return box(mark[..., None].astype(float), round(0.006 * self.h))[..., 0] > 1e-6

    def prepare(self, texel):
        """Soften to the atlas' density. After the materials come the hair and the skin alone, each spread over the rest,
        and last how much of the neighbourhood is figure, not paper."""
        ink = (self.image[..., :3].min(-1) < 0.93).astype(float)
        alone = []
        for m in HEAD:
            own = (box(self.image[..., 3 + list(MATERIALS).index(m), None], 3)[..., 0] > 0.99).astype(float)
            alone.append(fill(self.image[..., :3], own))
        self.soft = box(np.concatenate([self.image, *alone, ink[..., None]], -1), max(1, round(self.k / texel / 2.5)))

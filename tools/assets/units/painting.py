"""The four paintings of a figure and what they say about a point on its surface. Offline, Blender 4.5."""
import copy
import os

import bpy
import numpy as np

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
SHADE = 0.05                    # share of the skin on a head: a shadow bigger than this is a hat's
THROAT = 0.055                  # how far below the chin a head reaches
SHEET = 1300                    # rows of a painting: the outlines in marks.py are pixels of it
ALIGN = 430                     # rows of the picture a painting is bent on
PATCH, LEVEL, GUIDE = 3, 8.0, 2.0    # see repaint: half a patch, in pixels of each size; how much a patch minds being moved up or down, and what it is a part of
SHADOW = 0.02                   # how far the line around an arm and the shade it throws reach, in image heights
BAND, INK = 0.008, 0.011        # how far off the borders of a material map may be; width of the line around a face; in image heights


def read_view(src, name, view, chin, eyes=()):
    """The painting with one more channel per material, 1 where it is made of that, and where its eyes and brows are.
    `chin`: how far down the figure its chin is (share of its height; -1, above it all: no head); `eyes` are outlines in pixels (see marks.py)."""
    image = read_image(os.path.join(src, f'{name}_{view}.png'))[..., :3]
    if len(image) != SHEET:
        raise ValueError(f'{name} {view}: the painting is {len(image)} rows, not {SHEET}')
    flat_ = read_image(os.path.join(src, f'{name}_mat_{view}.png'))[..., :3]
    if flat_.shape != image.shape:
        raise ValueError(f'{name} {view}: material map is {flat_.shape}, painting is {image.shape}')
    far = np.stack([np.abs(flat_ - np.array(c)).sum(-1) for c, _, _ in MATERIALS.values()] + [np.abs(flat_ - 1).sum(-1)], -1)
    best, names, top = far.argmin(-1), list(MATERIALS), image.max(-1)
    warm = (image[..., 0] - image[..., 2]) / np.maximum(top, 1e-6)
    best[(best == names.index('metal')) & (top > 0.7) & (warm > 0.14) & (warm < 0.42)] = names.index('cloth')      # cream trim, too pale for gold
    hair, skin = names.index('hair'), names.index('skin')
    best = borders(image, best, round(BAND * image.shape[0]))
    rows = np.flatnonzero((image.min(-1) < 0.93).any(1))
    y, x = np.indices(best.shape)
    top_, tall = rows[0], rows[-1] - rows[0]
    head = y < top_ + (chin + THROAT) * tall
    drawn = np.zeros(best.shape, bool)
    for outline in eyes:
        drawn |= within(outline, x + 0.5, y + 0.5)
    best[drawn] = skin
    ink = round(INK * image.shape[0])
    if (head & (best == skin)).any():
        for patch in patches(head & (best != skin) & (best != len(MATERIALS)), 12):           # closed in by skin: a profile's eye, a mouth
            ring = grow(patch, 3) & ~patch
            if (best[ring] == skin).mean() > 0.9:
                best[patch] = skin
    face = best == skin
    if face.any():
        tone = np.median(image[face & ~drawn], axis=0)
        off = np.abs(image - tone).sum(-1)
        wrong = face & (off > 0.1) & ~deep(face, ink)                  # the ink line around jaw, ears and locks
        level = (image @ tone) / (tone @ tone)                         # a hat's shadow: near the skin's own hue, only darker, and wide
        shade = face & head & (level < 0.92) & (level > 0.55) & (np.abs(image - level[..., None] * tone).sum(-1) < 0.34)
        wrong |= wide(shade, SHADE * (head & face).sum())
        jaw = min([top_ + (chin - 0.003) * tall] + [max(q[1] for q in o) for o in eyes[2:]])
        wrong |= face & (off > 0.12) & (y > jaw) & (y < top_ + (chin + 0.085) * tall)      # the line of the jaw and the hatching on the throat
        head &= face
        if head.any() and view in ('left', 'right'):                   # the profile's eye belongs to the front painting
            nose, nape = np.percentile(x[head], (1, 99) if view == 'left' else (99, 1))
            brow, jaw = np.percentile(y[head], (1, 99))
            ear = ((x - nose) / (nape - nose) > 0.68) & ((y - brow) / (jaw - brow) < 0.72)
            wrong |= head & (off > 0.12) & ~ear
        wrong &= ~drawn
        rows, cols = np.flatnonzero(face.any(1)), np.flatnonzero(face.any(0))
        part = slice(rows[0], rows[-1] + 1), slice(cols[0], cols[-1] + 1)                 # the skin around a hole closes it, so no patch has an edge
        good = (face & deep(~wrong & ~drawn, 2) & (off < 0.3))[part].astype(float)
        image[wrong] = fill(image[part], good)[wrong[part]]
        lip = min(q[1] for q in eyes[2]) if len(eyes) > 2 else top_ + (chin - 0.035) * tall
        marks = deep(face, ink) & (off > 0.3) & ~wrong & (y < lip)     # the nose, not the line of the jaw
        drawn |= grow(marks, round(0.004 * image.shape[0]))
    kind = np.eye(len(MATERIALS) + 1)[best][..., :-1]
    return np.concatenate([image, kind], -1), drawn


def borders(image, best, r):
    """The material map is a second drawing: its borders miss the painting's by a few pixels. There the colours decide."""
    kinds = np.unique(best)
    sure = np.stack([deep(best == k, r) for k in kinds], -1)
    q = (image * 15.99).astype(int) @ [256, 16, 1]
    like = []
    for k in range(len(kinds)):
        hist = np.bincount(q[sure[..., k]], minlength=4096).reshape(16, 16, 16).astype(float)
        for axis in range(3):
            hist = hist + 0.5 * (np.roll(hist, 1, axis) + np.roll(hist, -1, axis))
        like.append((hist.ravel() + 0.5) / (hist.sum() + 2048))
    like = np.stack(like, -1)[q]
    near = box((best[..., None] == kinds).astype(float), r)
    vote = box(np.log(like), 1) + 0.6 * np.log(np.maximum(near, 1e-9))
    return np.where(sure.any(-1), best, kinds[vote.argmax(-1)])


def within(outline, x, y):
    """Points inside a polygon."""
    out = np.zeros(x.shape, bool)
    for (x0, y0), (x1, y1) in zip(outline, (*outline[1:], outline[0])):
        out ^= ((y0 > y) != (y1 > y)) & (x < x0 + (y - y0) * (x1 - x0) / (y1 - y0 if y1 != y0 else 1))
    return out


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


def patches(mask, least):
    """The connected patches of a mask with more than `least` pixels, one mask each."""
    left = mask.copy()
    while left.sum() > least:
        seed = np.zeros_like(mask)
        seed.flat[np.flatnonzero(left)[0]] = True
        patch = spread(seed, left)
        left &= ~patch
        if patch.sum() > least:
            yield patch


def wide(mask, least):
    out = np.zeros_like(mask)
    for patch in patches(mask, least):
        out |= patch
    return out


def deep(mask, r):
    """The part of a mask at least r pixels from its edge."""
    return box(mask[..., None].astype(float), r)[..., 0] > 1 - 1e-6


def hue(c):
    """Colour with little weight on light and dark."""
    return np.stack([0.35 * c.mean(-1), c[..., 0] - c[..., 1], c[..., 1] - c[..., 2]], -1)


def grow(mask, r):
    return box(mask[..., None].astype(float), r)[..., 0] > 1e-6


def box(a, r):
    """Box blur of radius r pixels."""
    for axis in (0, 1):
        a = np.moveaxis(a, axis, 0)
        c = np.cumsum(np.concatenate([a[:1]] * (r + 1) + [a] + [a[-1:]] * r), axis=0)
        a = np.moveaxis((c[2 * r + 1:] - c[:-2 * r - 1]) / (2 * r + 1), 0, axis)
    return a


def stuff(c):
    """What a thing is, whatever light falls on it, from its colour and materials."""
    kinds = [3 + list(MATERIALS).index(m) for m in ('metal', 'cloth')]
    return np.concatenate([c[..., :2] / (c[..., :3].sum(-1, keepdims=True) + 0.02), c[..., kinds] / 4], -1)


def repaint(picture, hole, good, guide):
    """Paint over `hole` (the picture's first three channels are its colours): every pixel of it becomes a copy of the one in `good`
    whose surroundings fit best, coarse to fine, so that folds, trim and quilting run on (PatchMatch). `guide`: what
    belongs there, see stuff."""
    (h, w), r, field, rng = hole.shape, PATCH, None, np.random.default_rng(1)
    guide = GUIDE * np.where(hole[..., None], guide, stuff(picture))
    pad = lambda q: np.lib.stride_tricks.sliding_window_view(np.pad(q, ((r, r), (r, r), (0, 0))), (2 * r + 1, 2 * r + 1), (0, 1))
    for c, rounds in (16, 12), (8, 6), (4, 4):
        hh, ww = h // c, w // c
        cell = lambda q: q[:hh * c, :ww * c].reshape(hh, c, ww, c, -1).mean((1, 3))
        gap, clean, look = cell(hole)[..., 0] > 0, cell(good)[..., 0] == 1, cell(picture[..., :3])
        lends = deep(clean, r)
        lends[:r], lends[-r:], lends[:, :r], lends[:, -r:] = False, False, False, False
        of, to = np.argwhere(lends), np.argwhere(gap | grow(gap, r) & clean)
        if not len(of):
            continue
        ty, tx = to.T
        y, x = np.indices((hh, ww))
        if field is None:
            field = of[rng.integers(len(of), size=(hh, ww))] - np.stack([y, x], -1)
            look = np.where(gap[..., None], fill(look, clean.astype(float)), look)
        else:
            field = 2 * field[np.minimum(y // 2, len(field) - 1), np.minimum(x // 2, field.shape[1] - 1)]
            look = np.where(gap[..., None], look[np.clip(y + field[..., 0], 0, hh - 1), np.clip(x + field[..., 1], 0, ww - 1)], look)
        look = np.concatenate([look, cell(guide), np.broadcast_to(LEVEL * np.arange(hh)[:, None, None] / hh, (hh, ww, 1))], -1).astype(np.float32)
        weight = pad(np.where(gap, 0.3, clean)[..., None].astype(np.float32))[ty, tx]
        for _ in range(rounds):
            tiles, best = pad(look), np.full(len(to), np.inf)
            want = tiles[ty, tx]

            def offer(step):
                qy, qx = np.clip(to + step, 0, (hh - 1, ww - 1)).T
                miss = np.where(lends[qy, qx], ((tiles[qy, qx] - want) ** 2 * weight).sum((1, 2, 3)), np.inf)
                m = miss < best
                best[m] = miss[m]
                field[ty[m], tx[m]] = np.stack([qy, qx], -1)[m] - to[m]

            offer(field[ty, tx])
            for _ in range(3):
                for dy, dx in (0, 1), (1, 0), (0, -1), (-1, 0):        # what fits a neighbour, moved along
                    offer(field[np.clip(ty + dy, 0, hh - 1), np.clip(tx + dx, 0, ww - 1)])
                offer(of[rng.integers(len(of), size=len(to))] - to)
                for reach in 16, 8, 4, 2, 1:
                    offer(field[ty, tx] + rng.integers(-reach, reach + 1, to.shape))
            total = np.zeros((hh + 2 * r, ww + 2 * r, 4))
            step = field[ty, tx]
            for a in range(-r, r + 1):
                for b in range(-r, r + 1):
                    near = np.exp(-(a * a + b * b) / r ** 2)
                    total[ty + a + r, tx + b + r] += near * np.c_[look[ty + step[:, 0] + a, tx + step[:, 1] + b, :3], np.ones(len(to))]
            total = total[r:-r, r:-r][gap]
            look[gap, :3] = total[:, :3] / total[:, 3:]
    y, x = np.nonzero(hole)
    step = c * field[np.minimum(y // c, hh - 1), np.minimum(x // c, ww - 1)]
    out = picture.copy()
    out[y, x] = picture[np.clip(y + step[:, 0], 0, h - 1), np.clip(x + step[:, 1], 0, w - 1)]
    return out


def bend(a, u, y=None, x=None, points=False):
    """Picture a read at every pixel moved by u (rows, columns), at the given rows and columns, or at points (y, x)."""
    h, w = a.shape[:2]
    if u is not None:
        y, x = np.indices((h, w), dtype=float)
        y, x = y + u[..., 0], x + u[..., 1]
    y, x = np.clip(y, 0, h - 1.001), np.clip(x, 0, w - 1.001)
    if u is None and not points:
        y, x = np.meshgrid(y, x, indexing='ij')
    j, i = y.astype(int), x.astype(int)
    fy, fx = (y - j)[..., None], (x - i)[..., None]
    return (a[j, i] * (1 - fx) + a[j, i + 1] * fx) * (1 - fy) + (a[j + 1, i] * (1 - fx) + a[j + 1, i + 1] * fx) * fy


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

    def __init__(self, name, read, points, height):
        self.right, self.toward = (np.array(a, dtype=float) for a in VIEWS[name])
        (self.image, self.drawn), self.height = read, height
        image = self.image
        self.h, self.w = image.shape[:2]
        ink = image[..., :3].min(-1) < 0.93
        ys, xs = np.nonzero(ink)
        self.k = (ys.max() - ys.min() + 1) / height
        self.cx, self.cy, self.persp = (xs.min() + xs.max() + 1) / 2, ys.max() + 1.0, 0.0
        self.ahead = 0.0                                   # the box is what a painting was framed by: points come in as far back as the body was moved in it (marks.AHEAD)
        self.fit(ink, points)
        self.depth_map(points)

    def project(self, p):
        """Pixel column, pixel row, depth (larger = nearer)."""
        x, z, d = p @ self.right - self.ahead * self.right[1], p[..., 2], p @ self.toward - self.ahead * self.toward[1]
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

    def align(self, v, t, paint, care):
        """Bend the painting onto the model. The generator puts a hairline or a hat band a few dozen pixels from where it was drawn, but
        its own colours sit exactly on its shape: `paint` is what they stand for at every vertex, `care` 0 where that is not to be believed."""
        c = max(1, round(self.h / ALIGN))
        hh, ww = self.h // c // 4 * 4, self.w // c // 4 * 4
        cloth = (self.image[..., 3:].sum(-1, keepdims=True) > 0.5).astype(float)
        have = np.concatenate([hue(self.image[..., :3] * cloth + 1 - cloth), 1.5 * cloth], -1)[:hh * c, :ww * c].reshape(hh, c, ww, c, 4).mean((1, 3))
        mix = np.array([(a, b, 1 - a - b) for a, b in ((1, 0), (0, 1), (0, 0), (.5, .5), (0, .5), (.5, 0), (.34, .33), (.6, .2), (.2, .6), (.2, .2))])
        x, y, d = (np.concatenate([q[t] @ m for m in mix]) for q in self.project(v))
        i, j = np.clip((x / c).astype(int), 0, ww - 1), np.clip((y / c).astype(int), 0, hh - 1)
        near = np.argsort(d)
        goal, sure = np.zeros((hh, ww, 4)), np.ones((hh, ww))
        goal[..., :3] = hue(np.ones(3))
        paint = hue(paint)
        goal[j[near], i[near]] = np.concatenate([np.c_[paint[t].transpose(0, 2, 1) @ m, np.full(len(t), 1.5)] for m in mix])[near]
        sure[j[near], i[near]] = np.tile(care[t].min(1), len(mix))[near]
        u = np.zeros((hh // 4, ww // 4, 2))
        for level, rounds in ((4, 90), (2, 40), (1, 20)):              # coarse to fine
            cell = lambda q: q.reshape(hh // level, level, ww // level, level, -1).mean((1, 3)).astype(np.float32)
            a, b, w = box(box(cell(goal), 2), 2), box(box(cell(have), 2), 2), cell(sure)
            if u.shape[0] != a.shape[0]:
                u = 2 * bend(u, None, np.arange(a.shape[0]) / 2 - 0.25, np.arange(a.shape[1]) / 2 - 0.25)
            for _ in range(rounds):
                now = bend(b, u)
                gy, gx = np.gradient(now, axis=(0, 1))
                off = a - now
                off = np.sign(off) * np.maximum(np.abs(off) - 0.05, 0)       # light and shade inside one thing are not its border
                push = np.stack([(off * gy).sum(-1), (off * gx).sum(-1)], -1) / ((gy ** 2 + gx ** 2).sum(-1) + (off ** 2).sum(-1) * 0.1 + 1e-4)[..., None]
                push *= np.minimum(1, 1.5 / np.maximum(np.linalg.norm(push, axis=-1), 1e-9))[..., None] * w
                u = box(box(u + push, 3 if level == 4 else 2), 2)
        yy, xx = ((np.arange(q) + 0.5) / c - 0.5 for q in (self.h, self.w))
        miss = lambda q: round(float(np.abs(box(q, 1) - box(goal, 1))[..., :3].sum(-1)[(goal[..., 3] > 1) & (sure > 0)].mean()), 3)
        self.agree = miss(have), miss(bend(have, u))
        full = bend(u, None, np.clip(yy, 0, hh - 1), np.clip(xx, 0, ww - 1)) * c
        self.bent = full
        self.image, self.drawn = bend(self.image, full), bend(self.drawn[..., None].astype(float), full)[..., 0] > 0.5

    def splat(self, points):
        """The pixels these points fall on."""
        x, y, _ = self.project(points)
        m = np.zeros((self.h, self.w), bool)
        m[np.clip(y.astype(int), 0, self.h - 1), np.clip(x.astype(int), 0, self.w - 1)] = True
        return m

    def shade(self, arms):
        """The part of the painting that shows an arm, the line around it or the shade it throws."""
        m, r = self.splat(arms), round(SHADOW * self.h)
        line, dim = grow(m, round(BAND * self.h)), grow(m, r)
        line[r:] |= dim[:-r]                                           # light comes from above
        line[2 * r:] |= dim[:-2 * r] & (self.image[2 * r:, :, 3 + list(MATERIALS).index('cloth')] > 0.5)      # and cloth is dim for longer
        return line

    def show(self, points, colours):
        """A rough picture of these points."""
        x, y, d = self.project(points)
        c, near = 8, np.argsort(d)
        j, i = np.clip((y[near] / c).astype(int), 0, self.h // c), np.clip((x[near] / c).astype(int), 0, self.w // c)
        out, known = np.zeros((self.h // c + 1, self.w // c + 1, colours.shape[-1])), np.zeros((self.h // c + 1, self.w // c + 1))
        out[j, i], known[j, i] = colours[near], 1
        return fill(out, known).repeat(c, 0).repeat(c, 1)[:self.h, :self.w]

    def without(self, fore, rest, others, guide):
        """The same painting with the forearms taken off, and what was behind them painted in from around them and from the other
        paintings, all of which know by now where they show arms (`limb`). `rest`: points on all else; `guide`: see repaint."""
        cam, sheet = copy.copy(self), [self, *others]
        cam.gone = self.shade(fore)
        head = [3 + list(MATERIALS).index(m) for m in HEAD]
        gold = lambda c: (c[..., 3 + list(MATERIALS).index('metal')] > 0.5) & (np.ptp(c[..., :3], -1) > 0.4 * c[..., :3].max(-1))       # there is only one buckle
        good = [~q.limb & ~gold(q.image) & (q.image[..., head].sum(-1) < 0.5) & (q.image[..., 3:].sum(-1) > 0.5) for q in sheet]
        hole = [cam.gone & deep(grow(self.splat(rest), 40), 34)] + [np.zeros((q.h, q.w), bool) for q in others]
        guide = [guide] + [np.zeros((q.h, q.w, guide.shape[-1])) for q in others]
        cam.image = repaint(*(np.concatenate(a, 1) for a in ([q.image for q in sheet], hole, good, guide)))[:, :self.w]
        cam.depth_map(rest)
        return cam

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

    def sees(self, p, slack=0.05):
        """Nothing stands more than `slack` in front of these points."""
        x, y, d = self.project(p)
        hh, ww = self.z.shape
        i, j = np.clip((x / self.cell).astype(int), 1, ww - 2), np.clip((y / self.cell).astype(int), 1, hh - 2)
        return d > np.max([self.z[j + a, i + b] for a in (-1, 0, 1) for b in (-1, 0, 1)], axis=0) - slack

    def pick(self, mask, p):
        """What a picture-sized mask says at points p."""
        x, y, _ = self.project(p)
        return mask[np.clip(y.astype(int), 0, self.h - 1), np.clip(x.astype(int), 0, self.w - 1)]

    def prepare(self, texel):
        """Soften to the atlas' density. After the materials come the hair and the skin alone, each spread over the rest,
        and last how much of the neighbourhood is figure, not paper."""
        ink = (self.image[..., :3].min(-1) < 0.93).astype(float)
        alone = []
        for m in HEAD:
            own = (box(self.image[..., 3 + list(MATERIALS).index(m), None], 3)[..., 0] > 0.99).astype(float)
            alone.append(fill(self.image[..., :3], own))
        self.soft = box(np.concatenate([self.image, *alone, ink[..., None]], -1), max(1, round(self.k / texel / 2.5)))

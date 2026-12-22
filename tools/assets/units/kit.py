"""Grid-patch modelling and painting kit for the 3D units (offline, Blender's Python).

A character is a list of Patch objects. A Patch is one rectangular grid of points (rows = v, columns = u), so its
texture island is a plain rectangle: every texel's position, normal and (u, v) come from resampling the grid, and the
paint functions work on whole numpy arrays. No node materials, no UV unwrapping.

Axes are Blender's: +X = the character's left, -Y = front, +Z = up. Rest pose is a T pose.
Texture alpha is a material code read by UnitMaterial.ts: 1 = matte, 0.5 = full metal, 0 = full glow.
"""
import math

import numpy as np

TAU = math.tau


def smooth(a, b, x):
    t = np.clip((np.asarray(x, dtype=float) - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t


def rgb(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])


# ── value noise ─────────────────────────────────────────────────────
def _hash(i, j, k):
    n = (i * 374761393 + j * 668265263 + k * 1440662683) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0


def noise(p, scale, seed=0):
    """Smooth value noise in 0..1; p is (..., 3)."""
    q = np.asarray(p) * scale + 101.7 + seed * 17.3
    i = np.floor(q).astype(np.int64)
    f = q - i
    f = f * f * (3 - 2 * f)
    out = 0.0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1]) * (f[..., 2] if dz else 1 - f[..., 2])
                out = out + w * _hash(i[..., 0] + dx, i[..., 1] + dy, i[..., 2] + dz)
    return out


# ── patches ─────────────────────────────────────────────────────────
class Patch:
    def __init__(self, name, points, paint, weights, closed=False, flip=False, texel=1.0, share=None, two_sided=False):
        self.name = name
        self.p = np.asarray(points, dtype=float)      # (rows, cols, 3)
        self.paint = paint
        self.weights = weights                         # fn(points) -> {bone: weight array}
        self.closed = closed
        self.texel = texel                             # relative texture density
        self.share = share                             # island owner (mirrored limbs)
        self.two_sided = two_sided
        self.flip = flip
        self.src = self.p                              # design-space points; fit.py replaces p, never src
        self.n = self._normals()

    def _normals(self):
        p = self.p
        du = p[:, 1:] - p[:, :-1]
        dv = p[1:] - p[:-1]
        fn = np.cross(du[:-1], dv[:, :-1]) + np.cross(du[1:], dv[:, 1:])
        if self.flip:
            fn = -fn
        acc = np.zeros_like(p)
        acc[:-1, :-1] += fn
        acc[1:, :-1] += fn
        acc[:-1, 1:] += fn
        acc[1:, 1:] += fn
        if self.closed:                                # first and last column are the same line
            s = acc[:, 0] + acc[:, -1]
            acc[:, 0] = acc[:, -1] = s
        for r in (0, -1):                              # a row collapsed to a point shares one normal
            if np.ptp(p[r], axis=0).max() < 1e-6:
                acc[r] = acc[r].sum(axis=0)
        length = np.linalg.norm(acc, axis=-1, keepdims=True)
        return acc / np.maximum(length, 1e-12)

    def size(self):
        """Mean real width (u) and height (v)."""
        p = self.p
        w = np.linalg.norm(p[:, 1:] - p[:, :-1], axis=-1).sum(axis=1)
        h = np.linalg.norm(p[1:] - p[:-1], axis=-1).sum(axis=0)
        return max(float(np.percentile(w, 75)), 1e-3), max(float(h.mean()), 1e-3)

    def mirrored(self, rename):
        """Mirror across x = 0 (the right limb): shares the texture island."""
        p = self.p.copy()
        p[..., 0] *= -1
        src = self.weights

        def weights(q):
            m = q.copy()
            m[..., 0] *= -1
            return {rename(b): w for b, w in src(m).items()}
        return Patch(self.name + '.R', p, self.paint, weights, self.closed, not self.flip, self.texel, self.share or self.name, self.two_sided)

    def moved(self, matrix):
        """Rigid transform (4x4 numpy)."""
        m = np.asarray(matrix, dtype=float)
        p = self.p @ m[:3, :3].T + m[:3, 3]
        flip = self.flip if np.linalg.det(m[:3, :3]) > 0 else not self.flip
        return Patch(self.name, p, self.paint, self.weights, self.closed, flip, self.texel, self.share, self.two_sided)


def ellipse(u, a, b, n=2.0):
    """Superellipse; u = 0 back (+Y), 0.25 left (+X), 0.5 front (-Y)."""
    s, c = np.sin(u * TAU), np.cos(u * TAU)
    e = 2.0 / n
    return a * np.sign(s) * np.abs(s) ** e, b * np.sign(c) * np.abs(c) ** e


def outward(patch_points, centers):
    """True when the default winding points inwards."""
    q = Patch('t', patch_points, None, None, closed=True)
    d = patch_points - centers[:, None, :]
    return float((q.n * d).sum()) < 0


def lathe(name, rows, paint, weights, cols=16, n=2.0, mod=None, u0=0.0, u1=1.0, **kw):
    """Upright loft. rows: (z, half width x, half depth y[, centre y[, centre x]]). mod(u, v) scales the radius."""
    u = np.linspace(u0, u1, cols + 1)
    rows = [tuple(r) + (0.0,) * (5 - len(r)) for r in rows]
    pts, ctr = [], []
    for k, (z, a, b, cy, cx) in enumerate(rows):
        x, y = ellipse(u, a, b, n)
        m = mod(u, k / max(1, len(rows) - 1)) if mod else 1.0
        pts.append(np.stack([cx + x * m, cy + y * m, np.full_like(u, z)], axis=-1))
        ctr.append((cx, cy, z))
    pts = np.array(pts)
    return Patch(name, pts, paint, weights, closed=(u1 - u0) > 0.999, flip=outward(pts, np.array(ctr)), **kw)


def tube(name, path, radii, paint, weights, cols=10, n=2.0, up=(0, 0, 1), mod=None, **kw):
    """Loft along a path. radii: scalar or (side, up) per point. Frames keep `up` as the second axis."""
    path = np.asarray(path, dtype=float)
    t = np.gradient(path, axis=0)
    t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9)
    u = np.linspace(0, 1, cols + 1)
    ref = np.asarray(up, dtype=float)
    pts = []
    for k, c in enumerate(path):
        side = np.cross(t[k], ref)
        if np.linalg.norm(side) < 1e-4:
            side = np.cross(t[k], [0.0, 1.0, 0.0])
        side /= np.linalg.norm(side)
        top = np.cross(side, t[k])
        r = radii[k]
        a, b = r if np.ndim(r) else (r, r)
        x, y = ellipse(u, a, b, n)
        m = mod(u, k / (len(path) - 1)) if mod else 1.0
        pts.append(c + np.outer(x * m, side) + np.outer(y * m, top))
        ref = top                                       # parallel-ish transport: no sudden twists
    pts = np.array(pts)
    return Patch(name, pts, paint, weights, closed=True, flip=outward(pts, path), **kw)


def sheet(name, fn, paint, weights, rows, cols, flip=False, two_sided=True, **kw):
    """fn(u, v) -> (x, y, z) arrays."""
    u, v = np.meshgrid(np.linspace(0, 1, cols + 1), np.linspace(0, 1, rows + 1))
    return Patch(name, np.stack(fn(u, v), axis=-1), paint, weights, flip=flip, two_sided=two_sided, **kw)


def blade(name, outline, thick, paint, weights, axis_rows, **kw):
    """Diamond-section blade. outline: rows of (t along, left x, right x); lies along -Y, flat in the XZ plane."""
    pts = []
    for (t, l, r), th in zip(outline, thick):
        m = (l + r) / 2
        # columns doubled at every edge: hard creases
        ring = [(l, 0), (m, th), (m, th), (r, 0), (r, 0), (m, -th), (m, -th), (l, 0)]
        pts.append([(x, -t, z) for x, z in ring])
    pts = np.array(pts, dtype=float)
    ctr = np.array([((l + r) / 2, -t, 0) for t, l, r in outline], dtype=float)
    p = Patch(name, pts, paint, weights, closed=False, flip=outward(pts, ctr), **kw)
    return p


def rigid(bone):
    return lambda p: {bone: np.ones(p.shape[:-1])}


def blend(bones):
    """Fixed mix for the whole part: {bone: weight}."""
    return lambda p: {b: np.full(p.shape[:-1], w) for b, w in bones.items()}


# ── painting ────────────────────────────────────────────────────────
class Ctx:
    """Per-texel arrays of one island. du, dv = real distance to the nearest u / v border."""

    def __init__(self, patch, w, h, ao):
        rows, cols = patch.p.shape[:2]
        self.u, self.v = np.meshgrid((np.arange(w) + 0.5) / w, (np.arange(h) + 0.5) / h)
        x, y = self.u * (cols - 1), self.v * (rows - 1)
        i, j = np.minimum(x.astype(int), cols - 2), np.minimum(y.astype(int), rows - 2)
        fx, fy = (x - i)[..., None], (y - j)[..., None]

        def lerp(a):
            return (a[j, i] * (1 - fx) + a[j, i + 1] * fx) * (1 - fy) + (a[j + 1, i] * (1 - fx) + a[j + 1, i + 1] * fx) * fy
        self.at = lerp(patch.p)                                       # real place, for occlusion
        self.p = lerp(patch.src)                                      # design space, for painting
        n = lerp(patch.n)
        self.n = n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
        self.w, self.h = patch.size()
        self.du = np.minimum(self.u, 1 - self.u) * self.w
        self.dv = np.minimum(self.v, 1 - self.v) * self.h
        self.d0, self.d1 = self.v * self.h, (1 - self.v) * self.h     # distance from the first / last row
        self.ao = ao
        self.px = self.h / h                                          # texel size
        self.alpha = np.ones_like(self.u)

    def line(self, d, at, half):
        """Antialiased band |d - at| < half."""
        return 1 - smooth(half - self.px * 0.5, half + self.px * 0.9, np.abs(d - at))

    def under(self, d, at):
        return 1 - smooth(at - self.px * 0.6, at + self.px * 0.6, d)

    def flat(self, colour):
        return np.broadcast_to(np.asarray(colour, dtype=float), self.p.shape).copy()

    def metal(self, mask):
        self.alpha = np.minimum(self.alpha, 1 - 0.5 * np.clip(mask, 0, 1))

    def glow(self, mask):
        self.alpha = np.minimum(self.alpha, 1 - np.clip(mask, 0, 1))


def lay(base, colour, mask):
    return base + (np.asarray(colour) - base) * np.asarray(mask)[..., None]


SHADOW_TINT = np.array([0.80, 0.84, 1.06])


def finish(c, col, depth=0.62, top=0.16, brush=0.07, seed=0):
    """The hand-painted pass every material ends with: cool deep crevices, light from above, brush variation."""
    shade = 1 - depth * (1 - c.ao) ** 0.9
    tint = mix(SHADOW_TINT, np.ones(3), np.clip(shade, 0, 1)[..., None])
    light = 1 - top * 0.55 + top * c.n[..., 2]
    b = noise(c.p * [1, 1, 0.45], 9, seed) * 0.65 + noise(c.p, 26, seed + 5) * 0.35
    b = 1 + brush * (np.round(b * 5) / 5 * 0.6 + b * 0.4 - 0.5) * 2
    return np.clip(col * shade[..., None] * tint * light[..., None] * b[..., None], 0, 1)

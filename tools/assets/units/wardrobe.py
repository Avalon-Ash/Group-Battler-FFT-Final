"""What each unit wears. dress(team, role, body) returns the list of kit.Patch objects of one unit.

Judged against Final Fantasy Tactics battle sprites (docs/plans/unit-remodel.md); the costumes themselves are our own.
Everything is drawn on the design mannequin (fit.py): feet 0, chin 1.455, crown 2.165. fit() applies the real proportions.
Four or five big colour blocks per unit, neighbours far apart in value; nothing smaller than 0.05 (one pixel on a phone).
"""
import math

import numpy as np

import paint as P
from kit import TAU, blade, blend, lathe, lay, mix, noise, rgb, rigid, sheet, smooth, tube, Patch
from fit import ANKLE_Z, ARM, HIP_JOINT_Z, HIP_X, LEG, SHOULDER_Z

KNEE_Z = ANKLE_Z + 0.147 * LEG
SHOULDER_X, ELBOW_X, WRIST_X = 0.212 * ARM, 0.454 * ARM, 0.713 * ARM
GRIP = np.array([0.883 * ARM, 0.0, SHOULDER_Z + (1.049 - 1.107) * ARM])


def other_side(bone):
    return bone[:-1] + 'r' if bone.endswith('.l') else bone


def both(patches):
    return patches + [p.mirrored(other_side) for p in patches]


# ── weights ─────────────────────────────────────────────────────────
def torso_w(p):
    z = p[..., 2]
    s, c = smooth(0.72, 0.92, z), smooth(1.00, 1.20, z)
    return {'hips': 1 - s, 'spine': s * (1 - c), 'chest': s * c}


def leg_w(p):
    k = smooth(KNEE_Z - 0.05, KNEE_Z + 0.05, p[..., 2])
    f = smooth(ANKLE_Z - 0.04, ANKLE_Z + 0.02, p[..., 2])
    return {'upperleg.l': k, 'lowerleg.l': (1 - k) * f, 'foot.l': (1 - k) * (1 - f)}


def foot_w(p):
    t = smooth(-0.08, -0.13, p[..., 1])
    return {'foot.l': 1 - t, 'toes.l': t}


def arm_w(p):
    x = p[..., 0]
    e, w = smooth(ELBOW_X - 0.06, ELBOW_X + 0.06, x), smooth(WRIST_X - 0.04, WRIST_X + 0.05, x)
    return {'upperarm.l': 1 - e, 'lowerarm.l': e * (1 - w), 'hand.l': e * w}


def skirt_w(grip=0.55):
    """Hanging cloth: hips at the belt, more and more of the nearer thigh towards the hem."""
    def f(p):
        x, z = p[..., 0], p[..., 2]
        k = grip * smooth(HIP_JOINT_Z + 0.06, HIP_JOINT_Z - 0.35, z)
        left = smooth(-0.13, 0.13, x)
        return {'hips': 1 - k, 'upperleg.l': k * left, 'upperleg.r': k * (1 - left)}
    return f


def cape_w(p):
    z = p[..., 2]
    c, s = smooth(0.95, 1.2, z), smooth(0.55, 0.9, z)
    return {'chest': c, 'spine': (1 - c) * s, 'hips': (1 - c) * (1 - s)}


# ── body pieces ─────────────────────────────────────────────────────
def torso(paint, f):
    s = 0.90 if f else 1.0
    waist = 0.165 if f else 0.205
    bust = 0.02 if f else 0.0
    rows = [(0.66, 0.225, 0.165), (0.78, 0.235 * (0.98 if f else 1), 0.170), (0.90, waist, 0.140 if f else 0.160), (1.02, 0.225 * s, 0.165),
            (1.14, 0.265 * s, 0.185, -bust), (1.24, 0.268 * s, 0.180, -bust), (1.32, 0.20 * s, 0.150), (1.40, 0.10, 0.10), (1.47, 0.09, 0.09)]
    return lathe('torso', rows, paint, torso_w, cols=20, n=2.3)


def plate_legs(leg, knee, boot, thick=1.0):
    x = HIP_X
    thigh = lathe('thigh', [(KNEE_Z - 0.02, 0.080, 0.085, 0, x), (KNEE_Z + 0.10, 0.100, 0.105, 0, x), (KNEE_Z + 0.24, 0.118, 0.122, 0, x), (HIP_JOINT_Z + 0.05, 0.118, 0.125, 0, x)], leg, leg_w, cols=12)
    cop = lathe('knee', [(KNEE_Z - 0.085, 0.070, 0.075, 0, x), (KNEE_Z - 0.05, 0.108, 0.122, -0.012, x), (KNEE_Z + 0.01, 0.118, 0.142, -0.018, x), (KNEE_Z + 0.06, 0.110, 0.120, -0.012, x), (KNEE_Z + 0.085, 0.085, 0.090, 0, x)],
                knee, blend({'lowerleg.l': 0.6, 'upperleg.l': 0.4}), cols=12, texel=0.9)
    greave = lathe('greave', [(0.085, 0.092, 0.100, 0.0, x), (0.14, 0.078, 0.088, 0.0, x), (0.22, 0.098, 0.108, 0.012, x), (KNEE_Z - 0.06, 0.108, 0.115, 0.006, x), (KNEE_Z - 0.03, 0.118, 0.128, 0.0, x)], boot, leg_w, cols=12)
    legs = [thigh, cop, greave, shoe(boot)]
    for p in legs:
        p.p[..., 0] = x + (p.p[..., 0] - x) * thick
        p.p[..., 1] *= thick
        p.n = p._normals()
    return legs


def shoe(paint, long=0.0):
    x = HIP_X
    path = [(x, 0.135, 0.050), (x, 0.115, 0.060), (x, 0.03, 0.085), (x, -0.07, 0.070), (x + 0.004, -0.16, 0.050), (x + 0.004, -0.225 - long, 0.034), (x + 0.004, -0.245 - long, 0.030)]
    radii = [(0.002, 0.002), (0.066, 0.055), (0.084, 0.085), (0.086, 0.070), (0.078, 0.052), (0.045, 0.034), (0.002, 0.002)]
    s = tube('shoe', path, radii, paint, foot_w, cols=10, n=2.4)
    s.p[..., 2] = np.maximum(s.p[..., 2], 0.004)
    return s


def plate_arm(plate, elbow, vambrace, glove, slim=1.0):
    z = SHOULDER_Z
    upper = tube('upperarm', [(SHOULDER_X - 0.02, 0, z), (SHOULDER_X + 0.12, 0, z), (ELBOW_X, 0, z)], [0.088 * slim, 0.090 * slim, 0.076 * slim], plate, arm_w, cols=10)
    cop = tube('elbow', [(ELBOW_X - 0.075, 0, z), (ELBOW_X - 0.045, 0, z), (ELBOW_X, 0.012, z), (ELBOW_X + 0.045, 0, z), (ELBOW_X + 0.07, 0, z)],
               [0.070 * slim, 0.100 * slim, 0.112 * slim, 0.100 * slim, 0.070 * slim], elbow, blend({'upperarm.l': 0.5, 'lowerarm.l': 0.5}), cols=10, texel=0.8)
    fore = tube('forearm', [(ELBOW_X + 0.03, 0, z), (ELBOW_X + 0.13, 0, z), (WRIST_X - 0.05, 0, z), (WRIST_X, 0, z)],
                [0.074 * slim, 0.092 * slim, 0.086 * slim, 0.108 * slim], vambrace, arm_w, cols=10)
    return [upper, cop, fore] + hand(glove, slim)


def hand(paint, slim=1.0):
    z = SHOULDER_Z
    fist = tube('hand', [(WRIST_X - 0.02, 0, z), (WRIST_X + 0.05, 0, z - 0.004), (WRIST_X + 0.13, 0, z - 0.020), (WRIST_X + 0.205, 0, z - 0.050), (WRIST_X + 0.235, 0, z - 0.075)],
                [(0.060, 0.052), (0.076, 0.064), (0.092, 0.076), (0.080, 0.066), (0.004, 0.004)], paint, rigid('hand.l'), cols=8, texel=0.8)
    thumb = tube('thumb', [(WRIST_X + 0.05, -0.045, z - 0.01), (WRIST_X + 0.11, -0.092, z - 0.045), (WRIST_X + 0.165, -0.075, z - 0.085)], [0.030, 0.032, 0.006], paint, rigid('hand.l'), cols=6, texel=0.7)
    return [fist, thumb]


def pauldron(paint, r=0.205, lame=None, drop=0.0):
    z = SHOULDER_Z + 0.015
    w = blend({'upperarm.l': 0.62, 'chest': 0.38})
    x0 = SHOULDER_X
    bell = tube('pauldron', [(x0 - 0.135, 0, z + 0.06), (x0 - 0.125, 0, z + 0.055), (x0 - 0.07, 0, z + 0.035), (x0 + 0.02, 0, z + 0.015), (x0 + 0.11, 0, z), (x0 + 0.155, 0, z - drop), (x0 + 0.165, 0, z - drop)],
                [0.004, r * 0.45, r * 0.80, r * 0.98, r, r * 1.05, r * 0.98], paint, w, cols=16)
    out = [bell]
    if lame is not None:
        for k in range(2):
            a = x0 + 0.145 + k * 0.05
            out.append(tube(f'lame{k}', [(a, 0, z), (a + 0.055, 0, z), (a + 0.065, 0, z)], [r * (0.86 - 0.10 * k), r * (0.84 - 0.10 * k), r * (0.74 - 0.10 * k)], lame, blend({'upperarm.l': 0.8, 'chest': 0.2}), cols=12, texel=0.7))
    return out


def belt(paint, f=False, z=0.875):
    a, b = (0.195, 0.165) if f else (0.232, 0.185)
    return lathe('belt', [(z - 0.032, a, b), (z - 0.026, a + 0.018, b + 0.018), (z + 0.026, a + 0.014, b + 0.014), (z + 0.032, a - 0.006, b - 0.006)], paint, torso_w, cols=18, n=2.2)


def panel(name, front, top, bottom, w0, w1, y0, y1, paint, wave=0.018, rows=8, cols=6, curve=0.05, grip=0.55, jag=None, folds=2.0, x0=0.0):
    """Hanging cloth panel; v = 0 at the hem. jag(u) lifts the hem (0..1 of the length)."""
    sgn = -1 if front else 1

    def fn(u, v):
        s = u * 2 - 1
        lift = jag(u) if jag else 0.0
        t = (1 - v) * (1 - lift)                       # 0 at the belt, 1 at the hem
        half = w0 + (w1 - w0) * t
        x = x0 + half * s
        y = sgn * (y0 + (y1 - y0) * t ** 0.8 - curve * s * s * (1 - 0.4 * t) + wave * np.sin(s * folds * math.pi + (0.6 if front else 2.0)) * t)
        return x, y, top + (bottom - top) * t
    return sheet(name, fn, paint, skirt_w(grip), rows, cols, flip=front)


def skirt(name, top, bottom, a0, b0, a1, b1, paint, cols=28, rows=6, folds=7, wave=0.03, jag=None, u0=0.0, u1=1.0, grip=0.6, flip=False):
    """Full or partial robe skirt with real folds."""
    def fn(u, v):
        t = 1 - v
        lift = jag(u) if jag else 0.0
        t = t * (1 - lift)
        ang = (u0 + (u1 - u0) * u) * TAU
        r = 1 + wave * np.sin(folds * ang) * t / 0.25
        return np.sin(ang) * (a0 + (a1 - a0) * t) * r, np.cos(ang) * (b0 + (b1 - b0) * t) * r, top + (bottom - top) * t
    p = sheet(name, fn, paint, skirt_w(grip), rows, cols, flip=True)
    p.closed = (u1 - u0) > 0.999
    p.n = p._normals()
    return p


# ── heads ───────────────────────────────────────────────────────────
HEAD_ROWS = [(1.455, 0.02, 0.02, -0.05), (1.462, 0.10, 0.09, -0.06), (1.50, 0.175, 0.17, -0.05), (1.57, 0.245, 0.245, -0.03), (1.66, 0.285, 0.285, -0.01), (1.76, 0.300, 0.300, 0), (1.87, 0.300, 0.300, 0.01),
             (1.98, 0.270, 0.275, 0.015), (2.07, 0.205, 0.215, 0.02), (2.13, 0.10, 0.11, 0.02), (2.145, 0.004, 0.004, 0.02)]


def head(paint):
    return lathe('head', HEAD_ROWS, paint, rigid('head'), cols=20, n=2.15, texel=1.15)


def braid(path, r, paint, bones, tie=None):
    """Plaited tail: a tube whose section swells left and right in turn."""
    path = np.asarray(path, float)
    t = np.linspace(0, 1, len(path))
    tt = np.linspace(0, 1, 26)
    fine = np.stack([np.interp(tt, t, path[:, k]) for k in range(3)], -1)
    n = 6.0
    fine[:, 0] += 0.018 * np.sin(tt * n * TAU)
    radii = [r * (1 - 0.45 * s) * (0.80 + 0.28 * abs(math.sin(s * n * math.pi))) * (0.05 if s in (0.0, 1.0) else 1) for s in tt]
    return tube('braid', fine, radii, paint, bones, cols=8, up=(0, 1, 0), texel=0.9)


# ── weapons (built around the right or left grip, T pose) ───────────
def at_grip(patches, side, about_x=0.0, about_y=0.0, about_z=0.0, offset=(0, 0, 0)):
    """side +1 = left hand, -1 = right hand."""
    cx, sx, cy, sy, cz, sz = (f(math.radians(a)) for a in (about_x, about_y, about_z) for f in (math.cos, math.sin))
    rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    m = np.eye(4)
    m[:3, :3] = rz @ ry @ rx
    m[:3, 3] = GRIP * [side, 1, 1] + np.asarray(offset)
    return [p.moved(m) for p in patches]


def sword(length, width, metal, guard, grip_len=0.20, guard_w=0.15, jagged=False, thick=0.016):
    w = rigid('handslot.r')
    ts = np.linspace(0.09, length, 12 if jagged else 7)
    out = []
    for k, t in enumerate(ts):
        s = (t - ts[0]) / (ts[-1] - ts[0])
        half = width * (1 - 0.22 * s)
        l, r = -half, half
        if jagged:
            r *= 1.25 if k % 3 == 1 else 0.82
            l *= 1.1 if k % 4 == 2 else 0.92
        if k == len(ts) - 2:
            l, r = l * 0.9, r * 0.9
        if k == len(ts) - 1:
            l, r = -0.002, 0.002
        out.append((t, l, r))
    out.insert(-1, (length - width * 1.5, out[-2][1] * 0.95, out[-2][2] * 0.95))
    out.sort(key=lambda q: q[0])
    b = blade('blade', out, [thick] * (len(out) - 1) + [0.002], metal, w, None, texel=0.9)
    g = tube('guard', [(-guard_w - 0.012, -0.085, 0), (-guard_w, -0.085, 0), (-0.03, -0.078, 0), (0.03, -0.078, 0), (guard_w, -0.085, 0), (guard_w + 0.012, -0.085, 0)], [0.003, 0.026, 0.024, 0.024, 0.026, 0.003], guard, w, cols=6, texel=0.7)
    h = tube('grip', [(0, -0.08, 0), (0, grip_len * 0.5, 0), (0, grip_len, 0)], [0.022, 0.024, 0.021], P.leather(straps=(0.25, 0.5, 0.75)), w, cols=6, texel=0.6)
    k = tube('pommel', [(0, grip_len - 0.01, 0), (0, grip_len + 0.015, 0), (0, grip_len + 0.045, 0), (0, grip_len + 0.062, 0)], [0.012, 0.036, 0.034, 0.003], guard, w, cols=8, texel=0.7)
    return [b, g, h, k]


def shield(profile, height, front, back, rim, bulge=0.07, rows=12, cols=8):
    """Face +Z, up = -X (it hangs upright once the arm is down). profile(v) = half width; v = 0 tip, 1 top."""
    w = rigid('handslot.l')

    def face(off, inset):
        def fn(u, v):
            s = u * 2 - 1
            half = profile(v) * inset
            b = (v - 0.5) * height * inset
            crest = 0.0
            return -(b + crest), s * half, off + bulge * (1 - s * s) + 0.03 * np.sin(v * math.pi)
        return fn
    f = sheet('shield', face(0.0, 1.0), front, w, rows, cols, two_sided=False, texel=1.15)
    k = sheet('shieldback', face(-0.030, 0.985), back, w, rows // 2, cols // 2, flip=True, two_sided=False, texel=0.5)
    vs = np.linspace(0, 1, 11)
    base = face(-0.012, 1.0)
    loop = [base(np.array(1.0), np.array(v)) for v in vs] + [base(np.array(u), np.array(1.0)) for u in (0.75, 0.5, 0.25)] + [base(np.array(0.0), np.array(v)) for v in vs[::-1]]
    loop = np.array([[float(q) for q in p] for p in loop])
    keep = np.r_[True, np.linalg.norm(np.diff(loop, axis=0), axis=1) > 1e-3]
    r = tube('rim', loop[keep], [0.024] * int(keep.sum()), rim, w, cols=6, texel=0.45)
    return [f, k, r]


def cape(paint, top=1.37, bottom=0.34, w0=0.21, w1=0.40, y0=0.205, y1=0.44, jag=None):
    """Hangs from the shoulders, clear of the legs. The team colour seen from behind."""
    def fn(u, v):
        s, t = u * 2 - 1, (1 - v) * (1 - (jag(u) if jag else 0.0))
        half = w0 + (w1 - w0) * smooth(0, 0.8, t)
        y = y0 + (y1 - y0) * t ** 1.3 + 0.05 * smooth(0, 0.15, t) - 0.11 * s * s + 0.030 * np.sin(s * 3 * math.pi) * t
        return half * s, y, top + (bottom - top) * t
    return sheet('cape', fn, paint, cape_w, 9, 12, flip=False, texel=0.8)


# ── TANK ────────────────────────────────────────────────────────────
def shield_kite(v):
    """Half width of the Lionheart kite shield."""
    return 0.012 + 0.318 * np.minimum(1, np.sin(np.clip(v / 0.72, 0, 1) * math.pi / 2) ** 0.72) * (1 - 0.05 * smooth(0.72, 1, v))


# ── palettes ────────────────────────────────────────────────────────
# One silhouette per job, both teams; the palette says whose it is (the way FFT's generic jobs work).
class Team:
    def __init__(self, blue):
        self.blue = blue
        self.main, self.main_dark = (P.ROYAL, P.ROYAL_DARK) if blue else (P.CRIMSON, P.CRIMSON_DARK)
        self.deep, self.deep_dark = (rgb('#2b3d78'), rgb('#18234a')) if blue else (rgb('#6b1a26'), rgb('#360b13'))
        self.pale, self.pale_dark = (rgb('#f2ead6'), rgb('#a99f92')) if blue else (rgb('#efdcc0'), rgb('#a08672'))
        self.steel, self.steel_dark = (rgb('#c3cedb'), rgb('#70809a')) if blue else (rgb('#8f8790'), rgb('#474049'))
        self.gold, self.gold_dark = P.GOLD, P.GOLD_DARK
        self.tan, self.tan_dark = rgb('#b8763a'), rgb('#69391a')

    def cloth(self, **k):
        return P.cloth(self.main, self.main_dark, **k)

    def light(self, **k):
        return P.cloth(self.pale, self.pale_dark, **k)

    def dim(self, **k):
        return P.cloth(self.deep, self.deep_dark, **k)

    def plate(self, **k):
        return P.metal(self.steel, self.steel_dark, **k)

    def gilt(self):
        return P.metal(self.gold, self.gold_dark)

    def hide(self, **k):
        return P.leather(self.tan, self.tan_dark, edge=False, **k)


HAIR = {'brown': ('#a05a2c', '#4e2510', '#e39a58'), 'blond': ('#e0a043', '#8a4d17', '#ffe08c'), 'black': ('#40384a', '#1b1722', '#8d86a8'),
        'red': ('#b8432a', '#5c170f', '#f08a5a'), 'silver': ('#cfcbd2', '#7b7488', '#ffffff')}


def hair_of(name):
    return tuple(rgb(h) for h in HAIR[name])


# ── TANK ────────────────────────────────────────────────────────────
def shield_field(t):
    """Team field, one bold pale cross, steel rim: reads at eight pixels."""
    def paint(c):
        half_w = shield_kite(c.v)
        x, z = (c.u - 0.5) * 2 * half_w, (c.v - 0.5) * c.h
        edge = np.minimum((1 - np.abs(c.u - 0.5) * 2) * half_w, c.d1)
        col = mix(t.main_dark, t.main, (0.45 + 0.55 * smooth(-0.45, 0.4, z))[..., None])
        d = np.minimum(np.abs(x), np.abs(z - 0.10))
        col = lay(col, t.main_dark * 0.5, c.under(d, 0.076))
        col = lay(col, mix(t.pale_dark, t.pale, smooth(-0.5, 0.3, z)[..., None]), c.under(d, 0.058))
        col = lay(col, t.main_dark * 0.45, c.under(edge, 0.078))
        return P.finish(c, col, depth=0.4, top=0.05, brush=0.06)
    return paint


HELM_ROWS = [(1.52, 0.305, 0.325, 0.03), (1.60, 0.322, 0.340, 0.02), (1.74, 0.334, 0.352, 0.01), (1.86, 0.330, 0.348, 0.01), (1.96, 0.305, 0.325, 0.012), (2.05, 0.240, 0.260, 0.015), (2.11, 0.150, 0.165, 0.02), (2.145, 0.003, 0.003, 0.02)]


def open_helm(shell, band):
    """Close-fitting steel cap: the whole face is free, a thick band frames it."""
    back = 0.290

    def drop(u, v):
        return 1 + 0.10 * smooth(0.25, 0.0, v) * np.exp(-((u - 0.0) / 0.16) ** 2)
    return [lathe('helm', HELM_ROWS, shell, rigid('head'), cols=20, u0=-back, u1=back, mod=drop),
            lathe('helmtop', [(1.93, 0.315, 0.334, 0.01), (1.96, 0.306, 0.326, 0.012), (2.05, 0.241, 0.261, 0.015), (2.11, 0.151, 0.166, 0.02), (2.146, 0.003, 0.003, 0.02)], shell, rigid('head'), cols=10, u0=back - 0.01, u1=1.01 - back),
            tube('helmband', [(math.sin(a) * 0.342, math.cos(a) * 0.362 + 0.01, 1.945 + 0.030 * math.cos((a - math.pi) * 1.3)) for a in np.linspace(TAU * (back - 0.02), TAU * (1.02 - back), 11)], [(0.022, 0.030)] * 11, band, rigid('head'), cols=6, texel=0.6)]


def fringe(paint, z=1.93, seed=0, locks=6, long=0.13):
    """Pointed locks over the brow."""
    rng = np.random.default_rng(seed)
    drops = rng.uniform(0.55, 1.0, locks) * long

    def fn(u, v):
        k = np.clip(u, 0, 0.9999) * locks
        i, f = k.astype(int), k % 1
        tip = drops[i] * (1 - np.abs(f * 2 - 1)) + 0.02
        a = (0.29 + 0.42 * u) * TAU
        r = 1.045 - 0.02 * v
        return 0.308 * np.sin(a) * r, 0.318 * np.cos(a) * r, z + 0.03 - (1 - v) * tip
    return sheet('fringe', fn, paint, rigid('head'), 2, locks * 6, flip=True, texel=1.0)


def plume(ink, socket):
    """One fat feather swept back, short enough to stay part of the head."""
    flute = lambda u, v: 1 + 0.10 * np.sin(u * 6 * TAU + v * 5)
    path = np.array([(0, 0.02, 2.13), (0, 0.02, 2.22), (0, 0.08, 2.34), (0, 0.19, 2.41), (0, 0.32, 2.39), (0, 0.43, 2.28), (0, 0.49, 2.12), (0, 0.50, 1.95), (0, 0.47, 1.82)])
    t, tt = np.linspace(0, 1, len(path)), np.linspace(0, 1, 15)
    r = [0.03, 0.05, 0.088, 0.112, 0.122, 0.115, 0.094, 0.060, 0.003]
    fine = np.stack([np.interp(tt, t, path[:, k]) for k in range(3)], -1)
    return [tube('plume', fine, list(np.interp(tt, t, r)), ink, rigid('head'), cols=14, up=(0, -1, 0), mod=flute),
            lathe('socket', [(2.10, 0.065, 0.065, 0.02), (2.16, 0.070, 0.070, 0.02), (2.20, 0.045, 0.045, 0.02), (2.205, 0.02, 0.02, 0.02)], socket, rigid('head'), cols=8, texel=0.6)]


def ears_and_sidelocks(ink, long=0.30):
    """A lock in front of each ear: frames the face and shows the hair colour under a hat."""
    return both([tube('sidelock', [(0.285, -0.14, 1.86), (0.312, -0.15, 1.78), (0.318, -0.15, 1.68), (0.300, -0.16, 1.86 - long), (0.285, -0.17, 1.82 - long)], [(0.014, 0.04), (0.036, 0.075), (0.040, 0.075), (0.022, 0.04), (0.002, 0.002)], ink, rigid('head'), cols=6, texel=0.7)])


def tank(t, f):
    hair = hair_of('blond' if f else 'brown') if t.blue else hair_of('red' if f else 'black')
    ink = P.strands(*hair, count=5)
    k = 0.92 if f else 1.08
    rim = dict(trim=t.gold, trim_w=0.036)
    legs = plate_legs(t.dim(), t.plate(), t.plate(trim_bottom=False, **rim), 0.98 if f else 1.12)
    arms = plate_arm(t.dim(), t.plate(), t.plate(trim_bottom=False, **rim), t.hide(), 0.95 if f else 1.1)
    out = both([p for p in legs if p.name != 'knee'] + [p for p in arms if p.name != 'elbow'] + pauldron(t.plate(trim_bottom=False, **rim), 0.215 if f else 0.255))
    out += [torso(t.plate(trim_top=False, trim_bottom=False), f), belt(t.hide(buckle=t.gold), f)]
    chest = [(0.89, 0.190 if f else 0.225, 0.172), (1.02, 0.235 * k, 0.182), (1.14, 0.280 * k, 0.210, -0.02 if f else 0), (1.24, 0.282 * k, 0.204, -0.02 if f else 0), (1.335, 0.200 * k, 0.165)]
    side = dict(trim=t.pale, trim_w=0.036, sides=True)
    out += [lathe('tabard', chest, t.cloth(folds=2, fold=0.2, **side), torso_w, cols=12, n=2.3, u0=0.37, u1=0.63),
            skirt('coat', 0.87, 0.42, 0.215, 0.175, 0.390, 0.335, t.cloth(folds=8, fold=0.7, trim=t.pale, trim_w=0.036), folds=8, wave=0.014),
            cape(t.cloth(folds=4, fold=0.6, **side), top=1.36, bottom=0.32, w0=0.20, w1=0.42, y1=0.50)]
    out += [head(P.face(hair=hair[0], female=f)), fringe(ink, seed=3 if f else 1)] + ears_and_sidelocks(ink, 0.36 if f else 0.24)
    out += open_helm(t.plate(trim_top=False, **rim), t.gilt()) + plume(P.strands(t.main * 1.1, t.main_dark, mix(t.main, np.ones(3), 0.5), count=6, seed=3), t.gilt())
    if f:
        out += [braid([(0, 0.34, 1.60), (0, 0.42, 1.50), (0, 0.45, 1.30), (0, 0.47, 1.10), (0, 0.50, 0.90)], 0.105, ink, lambda p: {'head': np.full(p.shape[:-1], 0.49), 'chest': np.full(p.shape[:-1], 0.51)})]
    out += at_grip(shield(shield_kite, 0.98, shield_field(t), P.wood(planks=5), t.plate()), 1, about_x=38, offset=(0.02, -0.02, 0.07))
    out += at_grip(sword(0.86, 0.074, P.steel_blade(), t.gilt(), guard_w=0.18, thick=0.026), -1, about_z=78)
    return out


DRESS = {'TANK': tank}


def dress(team, role, body):
    return DRESS[role](Team(team == 'BLUE'), body == 'FEMALE')

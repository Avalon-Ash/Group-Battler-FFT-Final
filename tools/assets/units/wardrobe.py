"""What each unit wears. dress(team, role, body) returns the list of kit.Patch objects of one unit.

Judged against Final Fantasy Tactics battle sprites (docs/plans/unit-remodel.md); the costumes themselves are our own.
Everything is drawn on the design mannequin (fit.py): feet 0, chin 1.455, crown 2.165. fit() applies the real proportions.
Big colour blocks first, neighbours far apart in value; then belts, buckles, pouches, plates and cuffs as real shapes, because
the image model that paints the final texture (turnaround.py) stays inside our silhouettes.
"""
import math

import numpy as np

import hair as H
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


def plate_legs(leg, knee, boot, thick=1.0, cuff=None, sole=None):
    x = HIP_X
    thigh = lathe('thigh', [(KNEE_Z - 0.02, 0.080, 0.085, 0, x), (KNEE_Z + 0.10, 0.100, 0.105, 0, x), (KNEE_Z + 0.24, 0.100, 0.105, 0, x), (HIP_JOINT_Z + 0.02, 0.060, 0.070, 0, x * 0.8)], leg, leg_w, cols=12)
    cop = lathe('knee', [(KNEE_Z - 0.085, 0.070, 0.075, 0, x), (KNEE_Z - 0.05, 0.108, 0.122, -0.012, x), (KNEE_Z + 0.01, 0.118, 0.142, -0.018, x), (KNEE_Z + 0.06, 0.110, 0.120, -0.012, x), (KNEE_Z + 0.085, 0.085, 0.090, 0, x)],
                knee, blend({'lowerleg.l': 0.6, 'upperleg.l': 0.4}), cols=12, texel=0.9)
    greave = lathe('greave', [(0.075, 0.112, 0.120, 0.0, x), (0.110, 0.106, 0.114, 0.0, x), (0.112, 0.084, 0.092, 0.0, x), (0.20, 0.100, 0.112, 0.008, x), (KNEE_Z - 0.09, 0.112, 0.122, 0.004, x), (KNEE_Z - 0.03, 0.146, 0.160, -0.008, x), (KNEE_Z - 0.028, 0.110, 0.120, 0.0, x)],
                   cuff or boot, leg_w, cols=14)
    legs = [thigh, cop, greave] + shoe(boot, sole)
    for p in legs:
        p.p[..., 0] = x + (p.p[..., 0] - x) * thick
        p.p[..., 1] *= thick
        p.n = p._normals()
    return legs


def shoe(paint, sole=None):
    """Plated boot: three overlapping lames over the instep, a round toe cap and a dark welt."""
    x = HIP_X
    #        y      side   height of the crown
    body = [(0.098, 0.030, 0.0), (0.092, 0.050, 0.075), (0.080, 0.080, 0.130), (0.010, 0.092, 0.170), (-0.050, 0.096, 0.158), (-0.052, 0.090, 0.140), (-0.105, 0.094, 0.126), (-0.107, 0.088, 0.110),
            (-0.160, 0.086, 0.092), (-0.200, 0.062, 0.066), (-0.216, 0.036, 0.034), (-0.219, 0.030, 0.0)]
    u = np.linspace(0, 1, 11)
    a = (u - 0.5) * math.pi * 1.06
    pts = np.array([np.stack([x + w * np.sign(np.sin(a)) * np.abs(np.sin(a)) ** 0.75, np.full_like(a, y), np.maximum(h * np.clip(np.cos(a), 0, 1) ** 0.62, 0.0) + 0.012], -1) for y, w, h in body])
    top = Patch('shoe', pts, paint, foot_w)
    top.flip = float(top.n[4, 5, 2]) < 0
    top.n = top._normals()
    welt = lathe('sole', [(0.002, 0.098, 0.150, -0.060, x), (0.034, 0.106, 0.160, -0.060, x), (0.036, 0.080, 0.130, -0.060, x)], sole or paint, foot_w, cols=14, n=2.6, texel=0.5)
    return [top, welt]


def plate_arm(plate, elbow, vambrace, glove, slim=1.0):
    z = SHOULDER_Z
    upper = tube('upperarm', [(SHOULDER_X - 0.02, 0, z), (SHOULDER_X + 0.12, 0, z), (ELBOW_X, 0, z)], [0.088 * slim, 0.090 * slim, 0.076 * slim], plate, arm_w, cols=10)
    cop = tube('elbow', [(ELBOW_X - 0.075, 0, z), (ELBOW_X - 0.045, 0, z), (ELBOW_X, 0.012, z), (ELBOW_X + 0.045, 0, z), (ELBOW_X + 0.07, 0, z)],
               [0.070 * slim, 0.100 * slim, 0.112 * slim, 0.100 * slim, 0.070 * slim], elbow, blend({'upperarm.l': 0.5, 'lowerarm.l': 0.5}), cols=10, texel=0.8)
    fore = tube('forearm', [(ELBOW_X + 0.03, 0, z), (ELBOW_X + 0.13, 0, z), (WRIST_X - 0.05, 0, z), (WRIST_X, 0, z)],
                [0.074 * slim, 0.092 * slim, 0.086 * slim, 0.108 * slim], vambrace, arm_w, cols=10)
    return [upper, cop, fore] + [cuff(glove, slim)] + hand(glove, slim)


def cuff(paint, slim=1.0):
    """Wide gauntlet cuff, open towards the elbow."""
    z = SHOULDER_Z
    return tube('cuff', [(WRIST_X - 0.075, 0, z), (WRIST_X - 0.080, 0, z), (WRIST_X - 0.030, 0, z), (WRIST_X + 0.015, 0, z)], [0.080 * slim, 0.122 * slim, 0.104 * slim, 0.078 * slim], paint, arm_w, cols=12)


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


def buckle(paint, sides, r=0.075, z=0.875, y=0.205):
    """Domed plate on the belt: a hexagon for Lionheart, a downward triangle for Ashen."""
    turn = 0.5 / sides if sides == 6 else 0.5
    ang = (np.linspace(0, 1, sides + 1) + turn) * TAU
    ring = lambda k, d: np.stack([np.sin(ang) * r * k, np.full_like(ang, -y - d), z + np.cos(ang) * r * k], -1)
    p = Patch('buckle', np.array([ring(1.0, -0.02), ring(1.0, 0.012), ring(0.80, 0.030), ring(0.55, 0.018), ring(0.02, 0.034)]), paint, rigid('hips'), closed=True)
    p.flip = float(p.n[2, :, 1].mean()) > 0
    p.n = p._normals()
    return p


def pouch(paint, name, u, r=(0.252, 0.205), z=0.80, size=(0.068, 0.075, 0.044)):
    """Belt bag with a flap that overhangs its body."""
    ang = u * TAU
    c, out = np.array([math.sin(ang) * r[0], math.cos(ang) * r[1]]), np.array([math.sin(ang), math.cos(ang)])
    w, h, d = size
    p = lathe(name, [(-h, w * 0.80, d * 0.8), (-h * 0.8, w * 0.96, d), (0.0, w * 0.92, d * 0.95), (0.004, w * 1.10, d * 1.22), (h * 0.62, w * 1.06, d * 1.05), (h * 0.8, w * 0.8, d * 0.5)], paint, rigid('hips'), cols=12, n=3.6, texel=0.9)
    q = p.p.copy()
    p.p[..., 0] = c[0] + q[..., 0] * out[1] + q[..., 1] * out[0]
    p.p[..., 1] = c[1] - q[..., 0] * out[0] + q[..., 1] * out[1]
    p.p[..., 2] = z + q[..., 2]
    p.flip = float((p.n * (p.p - p.p.mean((0, 1)))).sum()) < 0
    p.n = p._normals()
    if float((p.n * (p.p - p.p.mean((0, 1)))).sum()) < 0:
        p.flip = not p.flip
        p.n = p._normals()
    return p


def scabbard(leather_, tip):
    """Hangs from the left hip, slanting back past the skirt."""
    w = skirt_w(0.25)
    a, b = np.array([0.315, -0.10, 0.90]), np.array([0.470, 0.36, 0.40])
    at = lambda t: tuple(a + (b - a) * t)
    body = tube('scabbard', [at(t) for t in (0.0, 0.002, 0.12, 0.122, 0.8)], [(0.030, 0.050), (0.040, 0.062), (0.040, 0.062), (0.030, 0.050), (0.026, 0.042)], leather_, w, cols=8, texel=0.8)
    end = tube('chape', [at(t) for t in (0.76, 0.762, 0.95, 1.0)], [(0.026, 0.040), (0.036, 0.054), (0.026, 0.038), (0.002, 0.002)], tip, w, cols=8, texel=0.8)
    return [body, end]


def tasset(paint, x=0.235, name='tasset'):
    """Hip plate over the skirt: three lames, the lowest one pointed."""
    def fn(u, v):
        s, t = u * 2 - 1, 1 - v
        step = np.floor(np.clip(t * 3, 0, 2.999))
        ang = 0.25 * TAU + s * 0.115 * TAU * (1 + 0.10 * t)
        r = 0.262 + 0.115 * t + 0.012 * (t * 3 - step)
        return np.sin(ang) * r, np.cos(ang) * r * 0.86 - 0.05, 0.885 - 0.30 * t - 0.055 * (1 - np.abs(s)) * t
    return sheet(name, fn, paint, skirt_w(0.5), 9, 8, flip=True, texel=0.9)


def baldric(paint, r=(0.312, 0.262)):
    """Strap from the right shoulder to the left hip and round the back."""
    u = np.linspace(0, 1, 25)
    ang = u * TAU
    x, y = np.sin(ang) * r[0], np.cos(ang) * r[1]
    z = 1.10 - 0.17 * np.sin(ang)
    lift = np.array([0.036, -0.036])[:, None]
    k = np.interp(z, [0.9, 1.0, 1.15, 1.27], [0.84, 0.92, 1.0, 0.98])
    pts = np.stack([np.broadcast_to(x * k, (2, 25)), np.broadcast_to(y * k, (2, 25)), z + lift], -1)
    p = Patch('baldric', pts, paint, torso_w, closed=True, two_sided=True)
    p.flip = float((p.n[..., :2] * p.p[..., :2]).sum()) < 0
    p.n = p._normals()
    return p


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
HEAD_ROWS = [(1.455, 0.02, 0.02, -0.05), (1.462, 0.10, 0.09, -0.06), (1.50, 0.175, 0.17, -0.05), (1.57, 0.245, 0.245, -0.03), (1.66, 0.285, 0.285, -0.01), (1.76, 0.300, 0.300, 0), (1.87, 0.292, 0.292, 0.01),
             (1.95, 0.250, 0.255, 0.015), (2.01, 0.185, 0.195, 0.02), (2.05, 0.09, 0.10, 0.02), (2.06, 0.004, 0.004, 0.02)]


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
    """Face +Z, up = -X (it hangs upright once the arm is down). profile(v) = (left, right) half widths; v = 0 tip, 1 top."""
    w = rigid('handslot.l')

    def face(off, inset):
        def fn(u, v):
            s = u * 2 - 1
            a, b_ = profile(v)
            y = (-a + (a + b_) * u) * inset
            b = (v - 0.5) * height * inset
            crest = 0.0
            return -(b + crest), y, off + bulge * (1 - s * s) + 0.03 * np.sin(v * math.pi)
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


# ── palettes ────────────────────────────────────────────────────────
class Team:
    def __init__(self, blue):
        self.blue = blue
        self.main, self.main_dark = (P.ROYAL, P.ROYAL_DARK) if blue else (P.CRIMSON, P.CRIMSON_DARK)
        self.deep, self.deep_dark = (rgb('#2b3d78'), rgb('#18234a')) if blue else (rgb('#6b1a26'), rgb('#360b13'))
        self.pale, self.pale_dark = (rgb('#f2ead6'), rgb('#a99f92')) if blue else (rgb('#efdcc0'), rgb('#a08672'))
        self.steel, self.steel_dark = (rgb('#c3cedb'), rgb('#70809a')) if blue else (rgb('#6f6671'), rgb('#332c36'))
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

    def dark(self):
        return P.leather(P.LEATHER, P.LEATHER_DARK, edge=False)

    def hide(self, **k):
        return P.leather(self.tan, self.tan_dark, edge=False, **k)


# ── TANK ────────────────────────────────────────────────────────────
# docs/ART_SPEC.md section 4: Lionheart is the whole, symmetric hexagon; Ashen the broken one.
def shield_hex(v):
    w = 0.34 * np.clip(np.minimum(v / 0.27, (1 - v) / 0.27), 0.03, 1)
    return w, w


def shield_broken(v):
    """The same hexagon with a corner torn off and a bite out of the side."""
    w = shield_hex(v)[0]
    bite = 0.13 * np.clip(1 - np.abs(v - 0.40) / 0.07, 0, 1)
    torn_ = np.interp(v, [0, 0.66, 0.74, 0.80, 0.88, 1.0], [1, 1, 0.62, 0.70, 0.18, 0.05])
    return w - bite, np.minimum(w, 0.34 * torn_)


def _hexagon(x, z):
    """Distance to the centre measured in pointy-top hexagons."""
    return np.maximum(np.abs(x), np.abs(x) * 0.5 + np.abs(z) * 0.866)


def shield_field(t, profile):
    def paint(c):
        a, b = profile(c.v)
        x, z = -a + (a + b) * c.u, (c.v - 0.5) * c.h
        edge = np.minimum(np.minimum(c.u * (a + b), (1 - c.u) * (a + b)), c.dv * 0.9)
        col = mix(t.main_dark, t.main, (0.45 + 0.55 * smooth(-0.45, 0.4, z))[..., None])
        if t.blue:                                     # six-rayed sun
            ang = (np.arctan2(x, z) / (TAU / 6) + 0.5) % 1 - 0.5
            r = np.hypot(x, z)
            ray = np.abs(ang) * r * TAU / 6 - np.clip(0.055 * (1 - r / 0.30), 0, 1)
            d = np.minimum(_hexagon(x, z) - 0.105, np.where(r < 0.30, ray, 1))
            col = lay(col, t.main_dark * 0.5, c.under(d, 0.020))
            col = lay(col, mix(t.gold_dark, t.gold * 1.1, smooth(-0.35, 0.25, z)[..., None]), c.under(d, 0.0))
            col = lay(col, t.pale, c.under(_hexagon(x, z), 0.062))
        else:                                          # broken hexagon ring over ember cracks
            n = noise(c.p, 7, 5) - 0.5
            crack = np.minimum(np.abs(x * 0.9 + z * 0.55 + 0.10 * n + 0.02), np.abs(x * 0.5 - z * 0.8 + 0.12 * n - 0.05) + 0.012 * (z > 0.1))
            ring = np.abs(_hexagon(x, z) - 0.175)
            gap = (np.abs(x * 0.9 + z * 0.55 + 0.02) < 0.045)
            col = lay(col, t.main_dark * 0.45, c.under(ring, 0.050) * ~gap)
            col = lay(col, mix(t.pale_dark, t.pale, smooth(-0.3, 0.25, z)[..., None]), c.under(ring, 0.034) * ~gap)
            hot = c.under(crack, 0.017)
            col = lay(col, rgb('#2a0a08'), c.under(crack, 0.034) * 0.9)
            col = lay(col, P.EMBER, hot)
            c.glow(hot * 0.75)
        col = lay(col, t.main_dark * 0.4, c.under(edge, 0.05))
        return P.finish(c, col, depth=0.4, top=0.05, brush=0.06)
    return paint


def mane(t):
    """Lionheart's one big thing: a pale lion's-mane collar over the blue cape."""
    n = 15

    def tuft(u, v):
        return 1 + 0.14 * np.abs(np.sin(u * n * math.pi)) * np.sin(np.clip(v, 0, 1) * math.pi) ** 0.5
    rows = [(1.090, 0.360, 0.265, 0.02), (1.115, 0.420, 0.310, 0.02), (1.210, 0.455, 0.345, 0.02), (1.310, 0.430, 0.325, 0.02), (1.385, 0.330, 0.255, 0.02), (1.410, 0.180, 0.150, 0.02)]

    def fur(c):
        f = np.abs(np.sin(c.u * n * math.pi))
        col = mix(t.pale_dark, t.pale, smooth(0.05, 0.5, f)[..., None])
        return P.finish(c, col, depth=0.5, top=0.2, brush=0.05)
    return lathe('mane', rows, P.made_of(P.FUR, fur), rigid('chest'), cols=45, mod=tuft)


def torn(seed, depth=0.3, teeth=7):
    """Ragged hem: jag(u) for skirt() and cape()."""
    rng = np.random.default_rng(seed)
    high, low = rng.uniform(0.45, 1.0, teeth + 1) * depth, rng.uniform(0, 0.25, teeth + 1) * depth

    def jag(u):
        k = np.clip(u, 0, 1) * teeth
        i, f = np.minimum(k.astype(int), teeth - 1), k - np.minimum(k.astype(int), teeth - 1)
        return np.where(f < 0.5, low[i] + (high[i] - low[i]) * f * 2, high[i] + (low[i + 1] - high[i]) * (f * 2 - 1))
    return jag


def broken_pauldron(t):
    """Ashen's one big thing: three snapped plates climbing off the left shoulder, bone edges, embers between them."""
    out, w = [], blend({'upperarm.l': 0.55, 'chest': 0.45})
    for k, (r, lift, lean, x) in enumerate([(0.320, -0.02, 0.10, 0.10), (0.290, 0.115, 0.03, 0.035), (0.235, 0.245, -0.04, -0.03)]):
        def snap(u, v, k=k):
            f = (u * 5 + 0.35 * k) % 1
            return 1 + smooth(0.40, 1.0, v) * (0.52 * f - 0.12)
        x0, z = SHOULDER_X + x, SHOULDER_Z + 0.04 + lift
        out.append(tube(f'snap{k}', [(x0 - 0.17, 0, z + 0.07), (x0 - 0.15, 0, z + 0.07), (x0 - 0.06, 0, z + 0.05), (x0 + 0.05, 0, z + 0.015), (x0 + 0.14, 0, z - lean * 0.5)],
                        [0.004, r * 0.55, r * 0.92, r, r * 0.98], t.plate(trim=t.pale, trim_w=0.040, trim_bottom=False), w, cols=30))
    return out


def tank_hair(t, f):
    if t.blue and not f:        # neat side parting, combed back over the ears
        c = 'chestnut'
        return c, [H.mass(c, {0: 1.62, 0.20: 1.68, 0.28: 1.74, 0.325: 1.88, 0.42: 1.96, 0.58: 1.97, 0.675: 1.90, 0.72: 1.74, 0.80: 1.68}, locks=10, tips=0.15, seed=2, part=-0.10),
                   H.strand(c, [(0.60, 2.10, 0.02), (0.53, 2.04, 0.05), (0.45, 1.98, 0.05), (0.365, 1.90, 0.04), (0.310, 1.78, 0.02)], 0.105),
                   H.strand(c, [(0.61, 2.09, 0.02), (0.645, 1.98, 0.04), (0.685, 1.88, 0.02), (0.710, 1.76, 0.0)], 0.090)]
    if t.blue:                  # long gold hair, centre parting, thick braid down the back
        c = 'gold'
        half = lambda p: {'head': np.full(p.shape[:-1], 0.49), 'chest': np.full(p.shape[:-1], 0.51)}
        return c, [H.mass(c, {0: 1.46, 0.22: 1.50, 0.29: 1.56, 0.335: 1.88, 0.5: 2.00, 0.665: 1.88, 0.71: 1.56, 0.78: 1.50}, locks=12, tips=0.10, seed=4)] + \
            both([H.strand(c, [(0.49, 2.10, 0.02), (0.425, 2.02, 0.045), (0.350, 1.90, 0.045), (0.315, 1.70, 0.04), (0.310, 1.48, 0.03), (0.335, 1.32, 0.02)], 0.090)]) + \
            [braid([(0, 0.36, 1.60), (0, 0.47, 1.48), (0, 0.50, 1.28), (0, 0.51, 1.06), (0, 0.53, 0.84)], 0.125, P.strands(*(rgb(h) for h in H.COLOURS[c]), count=4), half)]
    if not f:                   # black, hacked short on one side, blown up into spikes on the other
        c = 'black'
        return c, [H.mass(c, {0: 1.60, 0.20: 1.62, 0.31: 1.72, 0.36: 1.86, 0.5: 1.94, 0.62: 1.92, 0.70: 1.80, 0.80: 1.72}, locks=10, tips=0.13, seed=8, part=-0.12),
                   H.strand(c, [(0.60, 2.10, 0.02), (0.52, 2.05, 0.07), (0.44, 1.95, 0.07), (0.41, 1.80, 0.05), (0.42, 1.66, 0.03)], 0.115),
                   H.strand(c, [(0.62, 2.10, 0.02), (0.60, 2.00, 0.06), (0.585, 1.84, 0.05)], 0.080),
                   H.lock(c, [(-0.04, -0.06, 1.94), (0.07, -0.14, 2.20), (0.25, -0.14, 2.38)], 0.140),
                   H.lock(c, [(0.06, 0.02, 1.90), (0.25, 0.05, 2.14), (0.48, 0.10, 2.24)], 0.145),
                   H.lock(c, [(-0.08, 0.06, 1.94), (-0.05, 0.20, 2.20), (0.05, 0.40, 2.36)], 0.140),
                   H.lock(c, [(0.10, 0.08, 1.82), (0.32, 0.24, 1.94), (0.50, 0.38, 1.95)], 0.135),
                   H.lock(c, [(-0.10, 0.08, 1.88), (-0.17, 0.34, 2.02), (-0.24, 0.56, 2.04)], 0.135),
                   H.lock(c, [(-0.08, -0.02, 1.90), (-0.24, 0.06, 2.10), (-0.40, 0.16, 2.18)], 0.125)]
    c = 'silver'                # long and loose, one side falls over the eye
    return c, [H.mass(c, {0: 1.20, 0.18: 1.24, 0.27: 1.44, 0.315: 1.86, 0.42: 1.95, 0.58: 1.99, 0.675: 1.88, 0.72: 1.46, 0.82: 1.24}, locks=11, tips=0.22, seed=6, flare=0.12, part=-0.10),
               H.strand(c, [(0.60, 2.11, 0.02), (0.53, 2.04, 0.06), (0.43, 1.97, 0.07), (0.355, 1.86, 0.06), (0.310, 1.68, 0.05), (0.305, 1.48, 0.04), (0.33, 1.30, 0.03)], 0.110),
               H.strand(c, [(0.61, 2.10, 0.02), (0.65, 1.98, 0.045), (0.695, 1.82, 0.03), (0.690, 1.58, 0.02), (0.675, 1.34, 0.02)], 0.085),
               H.strand(c, [(0.59, 2.10, 0.03), (0.52, 2.03, 0.075), (0.465, 1.92, 0.07), (0.450, 1.78, 0.05)], 0.080)]


def tank(t, f):
    colour, hair = tank_hair(t, f)
    k = 0.92 if f else 1.08
    rim = dict(trim=t.gold if t.blue else t.pale, trim_w=0.036)
    legs = plate_legs(t.dim(), t.plate(), t.plate(), 0.98 if f else 1.10, cuff=t.plate(trim_bottom=False, **rim), sole=t.dark())
    arms = plate_arm(t.dim(), t.plate(), t.plate(trim_bottom=False, **rim), t.hide(), 0.95 if f else 1.1)
    out = both([p for p in legs if p.name != 'knee'] + [p for p in arms if p.name != 'elbow'])
    out += [torso(t.plate(trim_top=False, trim_bottom=False), f), belt(t.hide(), f), buckle(t.gilt() if t.blue else P.metal(t.pale, t.pale_dark), 6 if t.blue else 3),
            pouch(t.dark(), 'pouch', 0.665), pouch(t.dark(), 'pouchback', 0.90)] + both([tasset(t.plate(trim_top=False, **rim))]) + scabbard(t.dark(), t.gilt() if t.blue else t.plate())
    chest = [(0.89, 0.190 if f else 0.225, 0.172), (1.02, 0.235 * k, 0.182), (1.14, 0.280 * k, 0.210, -0.02 if f else 0), (1.24, 0.282 * k, 0.204, -0.02 if f else 0), (1.335, 0.200 * k, 0.165)]
    out += [head(P.face(hair=rgb(H.COLOURS[colour][0]), female=f, eye=rgb('#2c4f9c') if t.blue else rgb('#8a1f1a'), tone=rgb('#f3c8a2') if t.blue else rgb('#e8bfa4')))] + hair
    if t.blue:
        side = dict(trim=t.pale, trim_w=0.036, sides=True)
        out += both(pauldron(t.plate(trim_bottom=False, **rim), 0.215 if f else 0.240, lame=t.plate(trim_bottom=False, **rim)))
        out += [lathe('tabard', chest, t.cloth(folds=2, fold=0.2, **side), torso_w, cols=12, n=2.3, u0=0.37, u1=0.63), mane(t),
                skirt('coat', 0.87, 0.42, 0.215, 0.175, 0.390, 0.335, t.cloth(folds=8, fold=0.7, trim=t.pale, trim_w=0.036), folds=8, wave=0.014),
                cape(t.cloth(folds=4, fold=0.6, **side), top=1.34, bottom=0.32, w0=0.22, w1=0.42, y1=0.50)]
        held, edge_ = sword(0.86, 0.074, P.steel_blade(), t.gilt(), guard_w=0.18, thick=0.026), t.gilt()
    else:
        small = [p.mirrored(other_side) for p in pauldron(t.plate(trim_bottom=False, **rim), 0.190)]
        for p in small:
            p.share = None                             # its left twin is not worn
        out += small + broken_pauldron(t)
        out += [lathe('tabard', chest, t.cloth(folds=2, fold=0.2), torso_w, cols=12, n=2.3, u0=0.36, u1=0.64),
                baldric(t.hide()),
                lathe('scarf', [(1.27, 0.24, 0.19, -0.01), (1.30, 0.275, 0.225, -0.01), (1.37, 0.27, 0.22, -0.01), (1.42, 0.20, 0.17, 0)], t.cloth(folds=5, fold=0.7), rigid('chest'), cols=16),
                skirt('coat', 0.87, 0.36, 0.215, 0.175, 0.400, 0.345, t.cloth(folds=8, fold=0.7, hem=rgb('#3a0d12')), cols=32, folds=8, wave=0.014, jag=torn(5, 0.42, 9)),
                cape(t.cloth(folds=4, fold=0.6, hem=rgb('#3a0d12')), top=1.36, bottom=0.24, w0=0.20, w1=0.42, y1=0.50, jag=torn(11, 0.40, 5))]
        held, edge_ = sword(0.90, 0.090, P.steel_blade(rgb('#b9b3b6'), rgb('#625a60'), rgb('#f4eee6')), P.metal(t.pale, t.pale_dark), jagged=True, guard_w=0.18, thick=0.026), t.plate()
    profile = shield_hex if t.blue else shield_broken
    out += at_grip(shield(profile, 0.98, shield_field(t, profile), P.wood(planks=5), edge_, rows=18), 1, about_x=38, offset=(0.02, -0.02, 0.07))
    return out + at_grip(held, -1, about_z=40)


DRESS = {'TANK': tank}


def dress(team, role, body):
    return DRESS[role](Team(team == 'BLUE'), body == 'FEMALE')

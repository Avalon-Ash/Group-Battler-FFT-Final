"""What each unit wears. dress(team, role, body) returns the list of kit.Patch objects of one unit.

Shapes follow the faction sheets the user supplied (docs/ART_STYLE_BIBLE.md section 2); finish is judged against FFT.
Heights are in model units: feet 0, chin about 1.46, crown 2.2 (R3D_UNIT.MODEL_HEAD_TOP). Only plumes, horns and hats go above.
"""
import math

import numpy as np

import paint as P
from kit import TAU, blade, blend, lathe, lay, mix, noise, rgb, rigid, sheet, smooth, tube, Patch
from rig import ANKLE_Z, ARM, HIP_JOINT_Z, LEG, SHOULDER_Z

HIP_X = 0.171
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


def torn(seed, depth=0.32, teeth=9):
    """Ragged hem profile."""
    rng = np.random.default_rng(seed)
    xs = np.linspace(0, 1, teeth * 2 + 1)
    ys = np.where(np.arange(len(xs)) % 2 == 0, rng.uniform(0.35, 1.0, len(xs)), rng.uniform(0.0, 0.25, len(xs))) * depth
    ys[-1] = ys[0]
    return lambda u: np.interp(u, xs, ys)


def spike(name, base, tip, r, weights, paint):
    base, tip = np.array(base, float), np.array(tip, float)
    return tube(name, [base, base + (tip - base) * 0.5, tip], [r, r * 0.55, 0.002], paint, weights, cols=6, texel=0.6)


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


def bulk(patches, sx, sy, names):
    """Widen the parts called `names` about the spine."""
    for p in patches:
        if p.name.split('.R')[0] in names:
            p.p[..., 0] *= sx
            p.p[..., 1] *= sy
            p.n = p._normals()
    return patches


TRUNK = ('torso', 'belt', 'tabard', 'tabardback', 'chestplate', 'gorget', 'mail', 'tasset', 'rags', 'under', 'front', 'back')


# ── TANK ────────────────────────────────────────────────────────────
def lion_field(gold=P.GOLD, half=0.27, field=P.ROYAL, dark=P.ROYAL_DARK, b0=0.05):
    def paint(c):
        a, b = (c.u - 0.5) * 2, (c.v - 0.5) * c.h
        half_w = shield_kite(c.v)
        x = a * half_w
        edge = np.minimum((1 - np.abs(a)) * half_w, c.d1)
        col = mix(dark, field, (0.35 + 0.65 * smooth(-0.5, 0.45, b) + 0.25 * (noise(c.p, 7, 3) - 0.5))[..., None])
        col = lay(col, rgb('#6f93ee'), smooth(0.55, 0.0, np.hypot(x + 0.10, b - 0.18) / 0.32) * 0.45)
        m = P.stamp(c, x, b - b0, 'lionheart-warrior/lion-emblem-v02.png', half)[..., 3]
        sh = P.stamp(c, x - 0.010, b - b0 + 0.012, 'lionheart-warrior/lion-emblem-v02.png', half)[..., 3]
        col = lay(col, dark * 0.45, sh * 0.8)
        col = lay(col, mix(P.GOLD_DARK, gold * 1.12, smooth(-0.35, 0.3, b)[..., None]), m)
        rim = c.under(edge, 0.052)
        col = lay(col, dark * 0.4, c.under(edge, 0.064) * 0.9)
        col = lay(col, gold, rim)
        col = lay(col, np.minimum(gold * 1.3, 1), c.line(edge, 0.030, 0.007))
        c.metal(np.maximum(rim, m * 0.8))
        c.metal(np.full_like(c.u, 0.35))
        return P.finish(c, col, depth=0.4, top=0.05, brush=0.06)
    return paint


def shield_kite(v):
    """Half width of the Lionheart kite shield."""
    return 0.012 + 0.318 * np.minimum(1, np.sin(np.clip(v / 0.72, 0, 1) * math.pi / 2) ** 0.72) * (1 - 0.05 * smooth(0.72, 1, v))


def shield_ashen(v):
    return 0.03 + 0.29 * np.minimum(1, (np.clip(v / 0.45, 0, 1)) ** 0.7) * (1 - 0.10 * smooth(0.75, 1, v))


def skull_field(c):
    a, b = (c.u - 0.5) * 2, (c.v - 0.5) * c.h
    half_w = shield_ashen(c.v)
    x = a * half_w
    ax = np.abs(x)
    edge = np.minimum((1 - np.abs(a)) * half_w, np.minimum(c.d1, c.d0 * 1.2))
    col = mix(P.IRON_DARK * 0.8, P.CHARCOAL * 1.1, (0.3 + 0.7 * noise(c.p, 6, 2))[..., None])
    # flames behind the skull
    tongue = 0.23 + 0.085 * np.abs(np.sin(np.arctan2(x, b + 0.05) * 3.5)) + 0.05 * smooth(0, 0.3, b)
    d = np.hypot(x * 1.12, b + 0.01)
    flame = 1 - smooth(tongue - 0.02, tongue + 0.005, d)
    col = lay(col, rgb('#d8371c'), flame)
    col = lay(col, P.EMBER, 1 - smooth(tongue - 0.075, tongue - 0.045, d))
    c.glow((1 - smooth(tongue - 0.075, tongue - 0.03, d)) * 0.55)

    def blob(cx, cz, rx, rz, e=0.10):
        return 1 - smooth(1 - e, 1 + e, np.hypot((ax - cx) / rx, (b - cz) / rz))
    horn_c = np.hypot((ax - 0.105) / 1.0, (b - 0.165) / 1.0)
    horn = c.line(horn_c, 0.085, 0.030) * ((ax > 0.09) | (b < 0.12)) * (b > 0.10)
    cranium, jaw = blob(0, 0.055, 0.145, 0.125), blob(0, -0.085, 0.082, 0.085)
    bone = np.maximum(np.maximum(cranium, jaw), horn)
    col = lay(col, rgb('#1c1214'), np.maximum(blob(0, 0.055, 0.165, 0.145), np.maximum(blob(0, -0.085, 0.102, 0.105), c.line(horn_c, 0.085, 0.046) * ((ax > 0.075)) * (b > 0.085))))
    col = lay(col, mix(rgb('#a98f6c'), rgb('#f2e6c8'), smooth(-0.14, 0.14, b)[..., None]), bone)
    col = lay(col, rgb('#1a1012'), np.maximum(blob(0.062, 0.030, 0.046, 0.040), blob(0, -0.035, 0.020, 0.028)))
    teeth = (np.abs(((ax * 2) / 0.036) % 1 - 0.5) > 0.36) * (np.abs(b + 0.115) < 0.035) * (ax < 0.07)
    col = lay(col, rgb('#1a1012'), teeth)
    out = 1 - np.clip(bone, 0, 1)
    c.alpha = 1 - (1 - c.alpha) * out
    rim = c.under(edge, 0.046)
    col = lay(col, P.IRON_DARK * 0.5, c.under(edge, 0.058) * 0.9)
    col = lay(col, mix(rgb('#8d7f6c'), P.BONE, noise(c.p, 9, 7)[..., None]), rim)
    return P.finish(c, col, depth=0.4, top=0.05, brush=0.06)


def chest_emblem(name, half, colour, z0, x_gain=1.0):
    def f(c, col):
        m = P.stamp(c, c.p[..., 0] * x_gain, c.p[..., 2] - z0, name, half)[..., 3]
        c.metal(m * 0.6)
        return lay(col, colour, m)
    return f


def visor_paint(base, dark, trim, slit_z, glow=None, breaths=True):
    plain = P.metal(base, dark, trim=trim, trim_w=0.020)

    def paint(c):
        col = plain(c)
        x, z = c.p[..., 0], c.p[..., 2]
        ax = np.abs(x)
        line = slit_z + 0.10 * ax
        s = c.line(z, line, 0.022) * (1 - smooth(0.235, 0.255, ax))
        col = lay(col, trim, c.line(z, line, 0.038) * (1 - smooth(0.25, 0.27, ax)))
        col = lay(col, rgb('#0c0a10'), s)
        c.alpha = np.where(s > 0.5, 1, c.alpha)
        if glow is not None:
            e = s * np.exp(-((ax - 0.105) / 0.045) ** 2)
            col = lay(col, glow, e)
            c.glow(e)
        if breaths:
            f = ax / 0.042
            b = (np.abs(f - np.round(f)) * 0.042 < 0.0085) * (np.round(f) > 0) * (np.round(f) < 5) * (np.abs(z - (slit_z - 0.155)) < 0.062 - 0.10 * ax)
            col = lay(col, rgb('#14121a'), b)
            c.alpha = np.where(b, 1, c.alpha)
        return col
    return paint


HELM_ROWS = [(1.41, 0.265, 0.275, 0.01), (1.47, 0.235, 0.245, 0.01), (1.55, 0.272, 0.287, 0.01), (1.68, 0.312, 0.330, 0.01), (1.82, 0.328, 0.347, 0.01), (1.94, 0.318, 0.338, 0.01), (2.04, 0.278, 0.298, 0.012), (2.11, 0.205, 0.222, 0.015), (2.15, 0.110, 0.120, 0.018), (2.162, 0.003, 0.003, 0.02)]


def plume(base, dark, light):
    ink = P.strands(base, dark, light, count=7, seed=3, tip=light)
    flute = lambda u, v: 1 + 0.13 * np.sin(u * 7 * TAU + v * 5)
    main = tube('plume', [(0, 0.04, 2.13), (0, 0.03, 2.23), (0, 0.08, 2.36), (0, 0.20, 2.45), (0, 0.35, 2.43), (0, 0.47, 2.30), (0, 0.53, 2.12), (0, 0.53, 1.94), (0, 0.48, 1.78)],
                [0.028, 0.045, 0.085, 0.112, 0.122, 0.112, 0.090, 0.055, 0.003], ink, rigid('head'), cols=14, up=(0, -1, 0), mod=flute)
    curl = tube('plume2', [(0.02, 0.20, 2.44), (0.07, 0.36, 2.44), (0.11, 0.52, 2.30), (0.10, 0.62, 2.12), (0.05, 0.66, 1.99)], [0.03, 0.075, 0.075, 0.048, 0.003], ink, rigid('head'), cols=8, up=(0, -1, 0), texel=0.7)
    socket = lathe('socket', [(2.11, 0.055, 0.055, 0.035), (2.15, 0.060, 0.060, 0.035), (2.195, 0.040, 0.040, 0.035), (2.20, 0.02, 0.02, 0.035)], P.metal(P.GOLD, P.GOLD_DARK), rigid('head'), cols=8, texel=0.6)
    return [main, curl, socket]


def comb(paint, front_z=1.90, h=0.030):
    a = np.linspace(-0.98, 1.05, 11)
    path = [(0, 0.012 + 0.352 * math.sin(t * 1.35), 1.80 + 0.366 * math.cos(t * 1.35)) for t in a]
    return tube('comb', path, [(0.020, h)] * len(path), paint, rigid('head'), cols=6, up=(0, 0, 1), texel=0.6)


def tank(team, f):
    if team == 'BLUE':
        plate = lambda **k: P.metal(P.STEEL, P.STEEL_DARK, trim=P.GOLD, **k)
        bare = lambda **k: P.metal(P.STEEL, P.STEEL_DARK, **k)
        gold = P.metal(P.GOLD, P.GOLD_DARK)
        out = both(plate_legs(bare(), plate(trim_top=False), plate(trim_bottom=False), 1.0 if f else 1.16) +
                   plate_arm(bare(lames=3), plate(), plate(trim_bottom=False), P.leather(rgb('#6b5548'), rgb('#33251f')), 0.96 if f else 1.16) +
                   pauldron(plate(trim_bottom=False), 0.215 if f else 0.265, bare()))
        out += [torso(plate(trim_top=False, trim_bottom=False), f), belt(P.leather(buckle=P.GOLD, straps=(0.5,)), f)]
        k = 0.9 if f else 1.0
        chest = [(0.89, 0.215 * (0.86 if f else 1), 0.170 * (0.94 if f else 1)), (1.02, 0.238 * k, 0.180), (1.14, 0.280 * k, 0.204, -0.02 if f else 0), (1.24, 0.282 * k, 0.198, -0.02 if f else 0), (1.325, 0.215 * k, 0.168)]
        blue = lambda **q: P.cloth(P.ROYAL, P.ROYAL_DARK, trim=P.GOLD, sides=True, **q)
        out += [lathe('tabard', chest, blue(folds=2, fold=0.2, top_trim=True, pattern=chest_emblem('lionheart-warrior/lion-emblem-v02.png', 0.125, P.GOLD, 1.115)), torso_w, cols=10, n=2.3, u0=0.375, u1=0.625, texel=1.1),
                lathe('tabardback', chest, blue(folds=2, fold=0.2, top_trim=True), torso_w, cols=10, n=2.3, u0=-0.125, u1=0.125, texel=0.8),
                panel('front', True, 0.86, 0.24, 0.135, 0.165, 0.195, 0.285, blue(folds=2.5)),
                panel('back', False, 0.86, 0.24, 0.150, 0.185, 0.195, 0.290, blue(folds=2.5))]
        out += both([lathe('tasset', [(0.56, 0.330, 0.270), (0.65, 0.318, 0.258), (0.655, 0.300, 0.242), (0.75, 0.290, 0.232), (0.755, 0.272, 0.216), (0.86, 0.245, 0.195)], plate(lames=3, trim_top=False, rivets=5), skirt_w(0.45), cols=8, n=2.2, u0=0.10, u1=0.40)])
        out += [lathe('mail', [(0.50, 0.268, 0.215), (0.66, 0.255, 0.205), (0.82, 0.235, 0.180)], P.mail(), skirt_w(0.5), cols=18, texel=0.6)]
        out += [lathe('gorget', [(1.30, 0.235 * k, 0.185), (1.36, 0.185, 0.165), (1.44, 0.165, 0.160), (1.475, 0.185, 0.180)], plate(), blend({'chest': 1.0}), cols=16)]
        out += [tube('scabbard', [(0.235, -0.06, 0.88), (0.255, 0.02, 0.80), (0.315, 0.23, 0.56), (0.345, 0.34, 0.44), (0.348, 0.35, 0.43)], [0.030, 0.036, 0.032, 0.026, 0.004], P.leather(straps=(0.12, 0.9)), blend({'hips': 1.0}), cols=8, texel=0.6)]
        if f:
            hair, hair_d, hair_l = rgb('#8a5a34'), rgb('#4b2c18'), rgb('#d29a5f')
            out += [head(P.face(hair=hair, eye=rgb('#5a3a22'), female=True))]
            # open helm: the shell stops at the cheeks, the raised visor sits on the brow
            out += [lathe('helm', [r for r in HELM_ROWS if r[0] > 1.5], plate(trim_top=False), rigid('head'), cols=20, u0=-0.335, u1=0.335),
                    lathe('brow', [(1.905, 0.342, 0.364, 0.005), (1.96, 0.334, 0.360, 0.0), (2.05, 0.285, 0.308, 0.005), (2.125, 0.205, 0.222, 0.015), (2.17, 0.10, 0.11, 0.018), (2.182, 0.003, 0.003, 0.02)], plate(trim_top=False), rigid('head'), cols=16, u0=0.22, u1=0.78, mod=lambda u, v: 1 + 0.07 * np.exp(-((u - 0.5) / 0.035) ** 2))]
            out += [lathe('nape', [(1.46, 0.375, 0.42, 0.03), (1.53, 0.340, 0.365, 0.015), (1.60, 0.312, 0.328, 0.01)], plate(trim_top=False), rigid('head'), cols=10, u0=-0.24, u1=0.24)]
            out += [braid([(0, 0.30, 1.58), (0, 0.37, 1.44), (0, 0.33, 1.26), (0, 0.28, 1.08), (0, 0.27, 0.95)], 0.062, P.strands(hair, hair_d, hair_l, count=4), cape_w)]
        else:
            out += [lathe('helm', HELM_ROWS, plate(trim_top=False), rigid('head'), cols=22),
                    lathe('visor', [(1.485, 0.255, 0.275, -0.01), (1.56, 0.300, 0.320, -0.005), (1.68, 0.338, 0.358, 0.0), (1.80, 0.350, 0.370, 0.005), (1.895, 0.342, 0.362, 0.008)],
                          visor_paint(P.STEEL, P.STEEL_DARK, P.GOLD, 1.80), rigid('head'), cols=18, u0=0.27, u1=0.73, texel=1.2,
                          mod=lambda u, v: 1 + (0.20 - 0.10 * v) * np.exp(-((u - 0.5) / 0.055) ** 2)),
                    lathe('nape', [(1.45, 0.385, 0.43, 0.03), (1.52, 0.350, 0.375, 0.015), (1.60, 0.318, 0.335, 0.01)], plate(trim_top=False), rigid('head'), cols=10, u0=-0.24, u1=0.24)]
        out += [cape(blue(folds=4, fold=0.55))]
        out += [comb(gold)] + plume(P.ROYAL * 1.05, P.ROYAL_DARK, rgb('#8fb0ff'))
        bulk(out, 1.04 if f else 1.17, 1.02 if f else 1.10, TRUNK)
        out += at_grip(shield(shield_kite, 0.94, lion_field(), P.wood(planks=6), gold), 1, about_x=38, offset=(0.02, -0.02, 0.07))
        out += at_grip(sword(0.92, 0.048, P.steel_blade(), gold), -1, about_z=38)
        return out

    plate = lambda trim=P.BRONZE, **k: P.metal(P.IRON, P.IRON_DARK, trim=trim, scratches=0.4, **k)
    bare = lambda **k: P.metal(P.IRON, P.IRON_DARK, scratches=0.4, **k)
    trim = P.BONE if f else P.BRONZE
    bone = P.horn()
    red = lambda **q: P.cloth(P.CRIMSON, P.CRIMSON_DARK, hem=rgb('#4a1016'), **q)
    out = both(plate_legs(bare(), plate(trim, trim_top=False), plate(trim, trim_bottom=False), 1.0 if f else 1.16) +
               plate_arm(bare(lames=3), plate(trim), plate(trim, trim_bottom=False), bare(), 0.96 if f else 1.16) +
               pauldron(plate(trim, trim_bottom=False), 0.220 if f else 0.270, P.metal(P.CRIMSON * 0.95, P.CRIMSON_DARK, trim=trim, trim_top=False)))
    w = blend({'upperarm.l': 0.62, 'chest': 0.38})
    s = SHOULDER_X
    out += both([spike('spike0', (s - 0.03, -0.02, 1.49), (s - 0.06, -0.05, 1.67), 0.045, w, bone),
                 spike('spike1', (s + 0.07, -0.05, 1.49), (s + 0.12, -0.12, 1.69), 0.050, w, bone),
                 spike('spike2', (s + 0.06, 0.10, 1.46), (s + 0.11, 0.20, 1.62), 0.045, w, bone),
                 spike('spike3', (s + 0.13, -0.13, 1.40), (s + 0.21, -0.27, 1.50), 0.045, w, bone)])
    k = 0.9 if f else 1.0
    out += [torso(plate(trim, trim_top=False, trim_bottom=False, lames=4), f), belt(P.leather(buckle=P.BRONZE, straps=(0.5,)), f),
            lathe('chestplate', [(1.02, 0.222 * k, 0.176), (1.10, 0.268 * k, 0.212, -0.012), (1.20, 0.284 * k, 0.214, -0.012), (1.32, 0.222 * k, 0.170)], plate(trim), torso_w, cols=18, n=2.3,
                  mod=lambda u, v: 1 + 0.06 * np.exp(-((u - 0.5) / 0.04) ** 2) * (1 - v)),
            lathe('gorget', [(1.29, 0.245 * k, 0.200), (1.36, 0.195, 0.175), (1.45, 0.175, 0.168), (1.485, 0.200, 0.192)], plate(trim), blend({'chest': 1.0}), cols=16)]
    out += [skirt('rags', 0.86, 0.30, 0.225, 0.180, 0.345, 0.300, red(folds=8, fold=0.6), jag=torn(5, 0.42, 11), folds=8, wave=0.012),
            skirt('under', 0.80, 0.24, 0.200, 0.160, 0.290, 0.255, P.cloth(P.CHARCOAL * 1.15, P.IRON_DARK * 0.8, folds=7), jag=torn(8, 0.35, 9), folds=7, wave=0.012, cols=22, rows=4),
            panel('front', True, 0.85, 0.20, 0.115, 0.125, 0.215, 0.330, red(folds=2, fold=0.6), jag=torn(2, 0.30, 3), cols=8)]
    out += both([lathe('tasset', [(0.56, 0.350, 0.285), (0.65, 0.338, 0.275), (0.655, 0.315, 0.255), (0.75, 0.302, 0.245), (0.755, 0.280, 0.225), (0.86, 0.250, 0.200)], plate(trim, lames=3, trim_top=False), skirt_w(0.45), cols=8, n=2.2, u0=0.13, u1=0.37)])
    ember = rgb('#ff5a1e')
    ridge = lambda u, v: 1 + (0.13 - 0.05 * v) * np.exp(-((u - 0.5) / 0.05) ** 2)
    if f:
        hair, hair_d, hair_l = rgb('#8c1f35'), rgb('#3d0d1b'), rgb('#d9566a')
        out += [head(P.face(tone=rgb('#efd0bb'), eye=rgb('#7a1d1d'), hair=hair, female=True)),
                lathe('helm', [r for r in HELM_ROWS if r[0] > 1.5], plate(trim, trim_top=False), rigid('head'), cols=20, u0=-0.33, u1=0.33),
                lathe('visor', [(1.66, 0.325, 0.345, 0.0), (1.74, 0.345, 0.368, 0.0), (1.84, 0.350, 0.372, 0.002), (1.95, 0.330, 0.352, 0.005), (2.06, 0.272, 0.294, 0.012), (2.125, 0.205, 0.222, 0.016), (2.17, 0.100, 0.11, 0.018), (2.182, 0.003, 0.003, 0.02)],
                      visor_paint(P.IRON, P.IRON_DARK, trim, 1.79, glow=ember, breaths=False), rigid('head'), cols=18, u0=0.23, u1=0.77, mod=ridge),
                braid([(0, 0.24, 2.12), (0, 0.42, 2.10), (0.02, 0.50, 1.86), (0.03, 0.46, 1.55), (0.02, 0.38, 1.28), (0.02, 0.35, 1.10)], 0.072, P.strands(hair, hair_d, hair_l, count=4), lambda p: {'head': smooth(1.3, 1.6, p[..., 2]), 'chest': 1 - smooth(1.3, 1.6, p[..., 2])})]
    else:
        out += [lathe('helm', HELM_ROWS, plate(trim, trim_top=False), rigid('head'), cols=22),
                lathe('visor', [(1.475, 0.262, 0.285, -0.015), (1.56, 0.305, 0.328, -0.005), (1.68, 0.340, 0.362, 0.0), (1.80, 0.350, 0.372, 0.004), (1.90, 0.342, 0.364, 0.008), (1.96, 0.325, 0.345, 0.01)],
                      visor_paint(P.IRON, P.IRON_DARK, trim, 1.79, glow=ember), rigid('head'), cols=18, u0=0.27, u1=0.73, texel=1.2, mod=ridge)]
    out += [lathe('nape', [(1.45, 0.385, 0.43, 0.03), (1.52, 0.350, 0.375, 0.015), (1.60, 0.318, 0.335, 0.01)], plate(trim, trim_top=False), rigid('head'), cols=10, u0=-0.24, u1=0.24),
            comb(P.metal(trim, trim * 0.5)), spike('crown', (0, -0.05, 2.17), (0, -0.09, 2.40), 0.045, rigid('head'), bone)]
    out += both([tube('horn', [(0.27, -0.02, 1.96), (0.36, -0.03, 1.985), (0.455, -0.05, 2.04), (0.505, -0.06, 2.15), (0.495, -0.05, 2.29), (0.445, -0.04, 2.41), (0.43, -0.06, 2.52)],
                      [0.078, 0.080, 0.074, 0.062, 0.046, 0.026, 0.002], bone, rigid('head'), cols=10, up=(0, -1, 0))])
    out += [cape(red(folds=4, fold=0.6), jag=torn(11, 0.30, 6))]
    if not f:
        mane = P.strands(P.CRIMSON, P.CRIMSON_DARK, rgb('#ff6a5a'), count=6, seed=4)
        out += [tube('mane', [(0, -0.02, 2.15), (0, 0.05, 2.24), (0, 0.20, 2.27), (0, 0.38, 2.17), (0, 0.50, 1.97), (0, 0.55, 1.74), (0, 0.56, 1.52), (0, 0.60, 1.34)],
                     [(0.01, 0.01), (0.050, 0.060), (0.075, 0.095), (0.085, 0.110), (0.090, 0.105), (0.085, 0.085), (0.065, 0.060), (0.003, 0.003)], mane, lambda p: {'head': smooth(1.35, 1.75, p[..., 2]), 'chest': 1 - smooth(1.35, 1.75, p[..., 2])},
                     cols=12, up=(0, -1, 0), mod=lambda u, v: 1 + 0.12 * np.sin(u * 6 * TAU + v * 14))]
    bulk(out, 1.04 if f else 1.17, 1.02 if f else 1.10, TRUNK)
    out += at_grip(shield(shield_ashen, 0.90, skull_field, P.wood(rgb('#5a3c2c'), rgb('#2a1a14'), planks=6), P.metal(rgb('#a8977c'), rgb('#4d4238'))), 1, about_x=38, offset=(0.02, -0.02, 0.07))
    out += at_grip(sword(0.96, 0.062, P.steel_blade(rgb('#a9a5a6'), rgb('#554e52'), rgb('#e9e2da')), P.metal(P.BRONZE, P.BRONZE * 0.45), jagged=True), -1, about_z=38)
    return out


DRESS = {'TANK': tank}


def dress(team, role, body):
    return DRESS[role](team, body == 'FEMALE')

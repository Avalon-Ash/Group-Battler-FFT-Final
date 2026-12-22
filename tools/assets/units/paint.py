"""Surface looks shared by every costume. Each function returns paint(ctx) -> rgb; see kit.Ctx."""
import os

import numpy as np

from kit import TAU, finish, lay, mix, noise, rgb, smooth

HERE = os.path.dirname(os.path.abspath(__file__))
_images = {}

STEEL = rgb('#c9d3dd')
STEEL_DARK = rgb('#7c8a9e')
GOLD = rgb('#e2ad43')
GOLD_DARK = rgb('#8a5a1c')
IRON = rgb('#6f6872')
IRON_DARK = rgb('#322c36')
BRONZE = rgb('#b5673a')
BONE = rgb('#e6d6b4')
LEATHER = rgb('#7a4a2b')
LEATHER_DARK = rgb('#452717')
ROYAL = rgb('#2f55c8')
ROYAL_DARK = rgb('#1d3488')
IVORY = rgb('#eee6d2')
CRIMSON = rgb('#cc2230')
CRIMSON_DARK = rgb('#74121f')
CHARCOAL = rgb('#3d363c')
EMBER = rgb('#ff8a2a')


# how a surface answers light: (soft highlight, fuzz that catches light at grazing angles). Metal is marked per texel.
CLOTH, FUR, HIDE, HAIR, WOOD, SKIN = (0, 0.75), (0, 1), (0.60, 0), (0.85, 0), (0.35, 0), (0.12, 0.25)


def made_of(kind, paint):
    paint.kind = kind
    return paint


def emblem_mask(name):
    """(H, W) mask, row 0 = bottom."""
    if name not in _images:
        import bpy
        img = bpy.data.images.load(os.path.join(HERE, '..', '..', '..', 'art-source', name))
        w, h = img.size
        px = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
        _images[name] = px.reshape(h, w, 4)
        bpy.data.images.remove(img)
    return _images[name]


def stamp(c, a, b, name, half):
    """Sample an emblem centred at (a, b) = 0 with half size `half`; a, b are real distances. Returns rgba, area filtered."""
    img = emblem_mask(name)
    h, w = img.shape[:2]
    out = 0
    for oa in (-0.33, 0, 0.33):
        for ob in (-0.33, 0, 0.33):
            s, t = ((a + oa * c.px) / half + 1) / 2, ((b + ob * c.px) / half + 1) / 2
            ok = (s >= 0) & (s < 1) & (t >= 0) & (t < 1)
            got = img[np.clip((t * h).astype(int), 0, h - 1), np.clip((s * w).astype(int), 0, w - 1)]
            out = out + got * ok[..., None]
    return out / 9


def metal(base=STEEL, dark=STEEL_DARK, trim=None, lames=0, trim_top=True, trim_bottom=True, trim_w=0.022, rivets=0, scratches=0.0, seed=0, shine=0.4):
    """Plate: broad brushed reflections, dark seams between lames, bright rolled edges, optional trim bands."""
    def paint(c):
        s = noise(np.stack([c.u * 7, c.v * 1.2, c.u * 0], -1), 1.0, seed + 3)
        col = mix(dark, base, (0.62 + 0.55 * (s - 0.35))[..., None])
        # sky on what faces up, a dark horizon under it: reads as metal even before the runtime reflection
        up = c.n[..., 2]
        col = lay(col, base * 1.16, smooth(0.25, 0.95, up) * 0.8)
        col = lay(col, dark * 0.72, smooth(-0.05, -0.75, up) * 0.55)
        if lames:
            f = c.v * lames
            d = np.abs(f - np.round(f)) / lames * c.h
            inner = (np.round(f) > 0) & (np.round(f) < lames)
            below = (f - np.round(f)) < 0
            col = lay(col, dark * 0.35, (1 - smooth(0.004, 0.014, d)) * inner * below)
            col = lay(col, np.minimum(base * 1.35, 1), (1 - smooth(0.004, 0.016, d)) * inner * ~below)
        if scratches:
            n = noise(c.p, 14, seed + 9)
            col = lay(col, dark * 0.8, smooth(0.62, 0.8, n) * scratches)
        m = np.ones_like(c.u) * shine
        if trim is not None:
            for on, d in ((trim_top, c.d1), (trim_bottom, c.d0)):
                if on:
                    col = lay(col, dark * 0.3, c.under(d, trim_w + 0.012) * 0.85)
                    col = lay(col, trim * (0.86 + 0.3 * smooth(-0.2, 0.9, up))[..., None], c.under(d, trim_w))
        else:
            for on, d in ((trim_top, c.d1), (trim_bottom, c.d0)):
                if on:
                    col = lay(col, np.minimum(base * 1.35, 1), c.under(d, 0.012))
        if rivets:
            f = c.u * rivets
            du = (f - np.floor(f) - 0.5) / rivets * c.w
            r = np.hypot(du, c.d0 - trim_w - 0.035)
            col = lay(col, dark * 0.4, 1 - smooth(0.012, 0.02, r))
            col = lay(col, np.minimum(base * 1.4, 1), 1 - smooth(0.006, 0.012, r))
        c.metal(m)
        return finish(c, col, depth=0.72, top=0.10, brush=0.05, seed=seed)
    return paint


def cloth(base, dark, folds=7, fold=0.5, trim=None, trim_w=0.024, sides=False, top_trim=False, pattern=None, seed=0, hem=None):
    """Fabric: painted folds that open towards the hem (v = 0), optional trim on the hem and side borders."""
    def paint(c):
        w = noise(np.stack([c.u * 5, c.v * 1.3, c.u * 0], -1), 1.0, seed) - 0.5
        f = np.sin((c.u * folds + w * 0.9) * TAU)
        open_ = smooth(1.05, 0.25, c.v)
        k = f * fold * open_
        col = mix(base, dark, np.clip(0.18 + 0.62 * np.clip(-k, 0, 1) - 0.18 * np.clip(k, 0, 1), 0, 1)[..., None])
        col = lay(col, np.minimum(base * 1.28 + 0.04, 1), smooth(0.25, 0.6, k) * 0.7)
        if hem is not None:
            col = lay(col, hem, smooth(0.42, 0.0, c.v + 0.12 * (noise(c.p, 11, seed + 2) - 0.5)) * 0.75)
        if pattern:
            col = pattern(c, col)
        if trim is not None:
            borders = [c.d0] + ([c.d1] if top_trim else []) + ([c.du] if sides else [])
            d = np.minimum.reduce(borders)
            col = lay(col, dark * 0.5, c.under(d, trim_w + 0.012) * 0.8)
            col = lay(col, trim, c.under(d, trim_w))
            c.metal(c.under(d, trim_w) * 0.7)
        return finish(c, col, depth=0.62, top=0.22, brush=0.07, seed=seed)
    return made_of(CLOTH, paint)


def leather(base=LEATHER, dark=LEATHER_DARK, straps=(), buckle=None, seed=0, edge=True):
    """straps: v positions of darker straps with a buckle on the front."""
    def paint(c):
        n = noise(c.p, 13, seed)
        col = mix(dark, base, (0.55 + 0.6 * n)[..., None])
        if edge:
            col = lay(col, np.minimum(base * 1.35, 1), c.under(c.d1, 0.012) * 0.8)
            col = lay(col, dark * 0.7, c.under(c.d0, 0.012) * 0.8)
        for s in straps:
            d = np.abs(c.v - s) * c.h
            col = lay(col, dark * 0.55, 1 - smooth(0.018, 0.028, d))
            col = lay(col, base * 0.75, 1 - smooth(0.012, 0.018, d))
            if buckle is not None:
                b = np.maximum(np.abs(c.u - 0.5) * c.w, d)
                on = c.line(b, 0.020, 0.007)
                col = lay(col, buckle, on)
                c.metal(on)
        return finish(c, col, depth=0.62, top=0.18, brush=0.08, seed=seed)
    return made_of(HIDE, paint)


def mail(base=rgb('#7d8590'), dark=rgb('#2f343d')):
    def paint(c):
        a, b = c.u * c.w / 0.030, c.v * c.h / 0.026
        r = np.hypot((a + 0.5 * (np.floor(b) % 2)) % 1 - 0.5, b % 1 - 0.5)
        col = mix(dark, base, (c.line(r, 0.32, 0.16))[..., None])
        c.metal(np.full_like(c.u, 0.6))
        return finish(c, col, depth=0.7, top=0.15, brush=0.05)
    return paint


def strands(base, dark, light, count=9, seed=0, wave=0.6, tip=None):
    """Hair, plumes, fur: streaks along v with a soft sheen band."""
    def paint(c):
        w = noise(np.stack([c.u * 3, c.v * 2.2, c.u * 0], -1), 1.0, seed) - 0.5
        a = np.sin((c.u * count + w * wave) * TAU)
        b = np.sin((c.u * count * 2.3 + w * wave * 2 + 0.3) * TAU)
        k = 0.65 * a + 0.35 * b
        col = mix(base, dark, (np.clip(-k, 0, 1) * 0.75)[..., None])
        col = lay(col, light, smooth(0.35, 0.95, k) * (0.35 + 0.65 * smooth(0.1, 0.9, c.n[..., 2])) * 0.85)
        if tip is not None:
            col = lay(col, tip, smooth(0.62, 1.0, c.v) * 0.8)
        return finish(c, col, depth=0.6, top=0.24, brush=0.05, seed=seed)
    return made_of(HAIR, paint)


def horn(base=BONE, dark=rgb('#4a382c'), rings=9):
    """Dark at the root, pale at the tip, with growth rings."""
    def paint(c):
        ring = np.sin((c.v ** 0.8) * rings * TAU)
        col = mix(dark, base, smooth(0.05, 0.75, c.v)[..., None])
        col = lay(col, dark, smooth(0.35, 0.95, ring) * 0.45 * (1 - 0.6 * c.v))
        return finish(c, col, depth=0.6, top=0.24, brush=0.08)
    return paint


def wood(base=rgb('#8a5a34'), dark=rgb('#45291a'), planks=0):
    def paint(c):
        g = noise(c.p * np.array([1, 1, 1]), 8, 4) + 0.35 * np.sin((c.u * 11 + noise(c.p, 4, 2) * 2) * TAU) * 0.4
        col = mix(dark, base, np.clip(0.35 + 0.65 * g, 0, 1)[..., None])
        if planks:
            f = c.u * planks
            d = np.abs(f - np.round(f)) / planks * c.w
            col = lay(col, dark * 0.5, 1 - smooth(0.004, 0.012, d))
        return finish(c, col, depth=0.6, top=0.15, brush=0.06)
    return made_of(WOOD, paint)


def steel_blade(base=rgb('#cfd8e2'), dark=rgb('#76828f'), edge=rgb('#f4f8fc')):
    """Columns come from kit.blade: four faces, bright cutting edges, darker fuller."""
    def paint(c):
        face = c.u * 7
        k = np.abs((face % 2) - 0.5) * 2
        col = mix(base, dark, (0.55 * (1 - smooth(0.0, 0.5, np.abs(face % 2 - 0.5))))[..., None])
        col = lay(col, edge, smooth(0.55, 1.0, k) * 0.8)
        n = noise(c.p, 12, 8)
        col = lay(col, dark, smooth(0.6, 0.8, n) * 0.25)
        c.metal(np.ones_like(c.u))
        return finish(c, col, depth=0.5, top=0.08, brush=0.04)
    return paint


def skin(base=rgb('#f1c39c'), dark=rgb('#b9734f')):
    def paint(c):
        return finish(c, c.flat(base), depth=0.5, top=0.12, brush=0.03)
    return made_of(SKIN, paint)


def face(tone=rgb('#f3c8a2'), eye=rgb('#2c4f9c'), hair=rgb('#6a3d22'), female=False, eye_z=1.700, eye_x=0.118):
    """Front of the head: tall dark eyes, light whites, brows in the hair colour, warm cheeks."""
    def paint(c):
        x, z, front = c.p[..., 0], c.p[..., 2], smooth(0.0, 0.12, -c.p[..., 1])
        col = c.flat(tone)
        ax = np.abs(x)
        cheek = np.exp(-(((ax - 0.165) / 0.06) ** 2 + ((z - eye_z + 0.115) / 0.045) ** 2))
        col = lay(col, rgb('#e58a68'), cheek * 0.55 * front)
        # eye white, iris, pupil, glint, upper lash
        def disc(cx, cz, rx, rz, e=0.18):
            return (1 - smooth(1 - e, 1 + e, np.hypot((ax - cx) / rx, (z - cz) / rz))) * front
        col = lay(col, rgb('#fbf6ee'), disc(eye_x + 0.010, eye_z, 0.052, 0.088))
        col = lay(col, eye, disc(eye_x - 0.008, eye_z - 0.004, 0.036, 0.086))
        col = lay(col, rgb('#1a1420'), disc(eye_x - 0.008, eye_z + 0.014, 0.028, 0.060))
        col = lay(col, rgb('#ffffff'), (1 - smooth(0.7, 1.3, np.hypot((x - np.sign(x) * eye_x - 0.012) / 0.012, (z - eye_z - 0.030) / 0.014))) * front)
        lash = (1 - smooth(0.010, 0.020, np.abs(z - (eye_z + 0.088 - 0.9 * (ax - eye_x) ** 2 / 0.06)))) * (1 - smooth(0.048, 0.062, np.abs(ax - eye_x - (0.008 if female else 0))))
        col = lay(col, rgb('#2a1a1a'), lash * front)
        brow = (1 - smooth(0.009, 0.018, np.abs(z - (eye_z + 0.130 - (0.10 if not female else 0.02) * (0.17 - ax))))) * smooth(0.05, 0.07, ax) * (1 - smooth(0.17, 0.19, ax))
        col = lay(col, hair * 0.7, brow * front * (0.95 if not female else 0.75))
        nose = np.exp(-((x / 0.018) ** 2 + ((z - eye_z + 0.085) / 0.014) ** 2))
        col = lay(col, rgb('#c97f5b'), nose * 0.7 * front)
        mouth = (1 - smooth(0.006, 0.013, np.abs(z - (eye_z - 0.150 + 3 * x * x)))) * (1 - smooth(0.030, 0.045, ax))
        col = lay(col, rgb('#a3493f') if not female else rgb('#b8433f'), mouth * front * 0.9)
        return finish(c, col, depth=0.5, top=0.10, brush=0.02)
    return made_of(SKIN, paint)

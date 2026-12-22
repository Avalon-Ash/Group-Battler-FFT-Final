"""
產生 3D 場景的石、冰晶、玄武岩、虛空石，以及把相鄰障礙物接成一整片的連接件（樹與樹籬在 bake_trees.mjs）。
  python tools/assets/scenery/make_scenery.py [名稱,…]   不寫＝全部
輸出 public/assets/obstacles3d/sc_*.glb：POSITION、COLOR_0（線性）、_GLOW（0～1 自發光）。
尺寸：y 往上、底在 0；引擎會把高度正規化成 1（R3D_OBSTACLE.MODELS 的 heightPx 決定畫多高）。
連接件：沿 x 軸，長度 1＝相鄰兩格中心的距離，中心在原點。
只需要 numpy；同一個種子產出同一個檔。
"""
import json, struct, sys
from pathlib import Path
import numpy as np

OUT = Path(__file__).resolve().parents[3] / 'public/assets/obstacles3d'
UP = np.array([0.0, 1.0, 0.0])


def srgb(h):
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def mix(a, b, t):
    t = np.asarray(t)[..., None] if np.ndim(t) else t
    return a + (b - a) * t


def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def norm(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def noise(p, seed=0):
    """三維值雜訊，0～1"""
    p = np.asarray(p, float); i = np.floor(p).astype(np.int64); f = p - i; f = f * f * (3 - 2 * f)
    def h(o):
        q = i + o; n = (q[..., 0] * 73856093 ^ q[..., 1] * 19349663 ^ q[..., 2] * 83492791 ^ (seed * 2654435761)) & 0xFFFFFFFF
        n = (n ^ (n >> 13)) * 1274126177 & 0xFFFFFFFF
        return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0
    out = 0
    for x in (0, 1):
        for y in (0, 1):
            for z in (0, 1):
                w = (f[..., 0] if x else 1 - f[..., 0]) * (f[..., 1] if y else 1 - f[..., 1]) * (f[..., 2] if z else 1 - f[..., 2])
                out = out + w * h(np.array([x, y, z]))
    return out


class Mesh:
    """一堆三角形：每個面自己的顏色與發光（平面著色）"""
    def __init__(self):
        self.p, self.c, self.g = [], [], []

    def add(self, tri, color, glow=0.0):
        tri = np.asarray(tri, float).reshape(-1, 3, 3)
        self.p.append(tri)
        color = np.asarray(color, float)
        self.c.append(np.broadcast_to(color.reshape(-1, 1, 3) if color.ndim == 2 else color, tri.shape).copy() if color.ndim != 3 else color.copy())
        self.g.append(np.broadcast_to(np.asarray(glow, float).reshape(-1, 1) if np.ndim(glow) else glow, tri.shape[:2]).copy())
        return self

    def merge(self, other, move=(0, 0, 0), scale=1.0, turn=0.0):
        c, s = np.cos(turn), np.sin(turn); r = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
        for p, col, g in zip(other.p, other.c, other.g):
            self.p.append((p * scale) @ r.T + np.asarray(move)); self.c.append(col.copy()); self.g.append(g.copy())
        return self

    def arrays(self):
        return np.concatenate(self.p), np.concatenate(self.c), np.concatenate(self.g)

    def ground_shade(self, depth=0.18, dark=0.55):
        """貼地的地方暗一點"""
        top = max(p[..., 1].max() for p in self.p)
        for k, p in enumerate(self.p):
            self.c[k] *= (dark + (1 - dark) * smooth(0, depth * top, p[..., 1]))[..., None]
        return self

    def save(self, name):
        p, c, g = self.arrays()
        area = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1)
        keep = area > 1e-9; p, c, g = p[keep], np.clip(c[keep], 0, 1), np.clip(g[keep], 0, 1)
        p = p - np.array([0, p[..., 1].min(), 0])
        pos = p.reshape(-1, 3).astype('<f4'); col = np.concatenate([(c.reshape(-1, 3) * 65535).round().astype('<u2'), np.full((len(pos), 1), 65535, '<u2')], 1)
        glow = g.reshape(-1).astype('<f4')
        blobs = [pos.tobytes(), col.tobytes(), glow.tobytes()]; views, off = [], 0
        for b in blobs:
            views.append({'buffer': 0, 'byteOffset': off, 'byteLength': len(b), 'target': 34962}); off += len(b)
        doc = {'asset': {'version': '2.0', 'generator': 'make_scenery.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0}],
               'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'COLOR_0': 1, '_GLOW': 2}, 'material': 0}]}],
               'materials': [{'name': 'vertexColor', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 1}}],
               'accessors': [{'bufferView': 0, 'componentType': 5126, 'count': len(pos), 'type': 'VEC3', 'min': pos.min(0).tolist(), 'max': pos.max(0).tolist()},
                             {'bufferView': 1, 'componentType': 5123, 'normalized': True, 'count': len(pos), 'type': 'VEC4'},
                             {'bufferView': 2, 'componentType': 5126, 'count': len(pos), 'type': 'SCALAR'}],
               'bufferViews': views, 'buffers': [{'byteLength': off}]}
        j = json.dumps(doc, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); body = b''.join(blobs)
        (OUT / f'sc_{name}.glb').write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(body)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(body), b'BIN\0') + body)
        print(f'sc_{name}.glb', len(pos) // 3, 'tri', f'{(28 + len(j) + len(body)) / 1024:.0f} kB', 'h', round(float(pos[:, 1].max()), 2), 'w', np.round(np.ptp(pos, axis=0), 2).tolist())


def icosphere(n):
    t = (1 + 5 ** 0.5) / 2
    v = norm(np.array([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]], float))
    f = np.array([[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]])
    tri = v[f]
    for _ in range(n):
        a, b, c = tri[:, 0], tri[:, 1], tri[:, 2]; ab, bc, ca = norm(a + b), norm(b + c), norm(c + a)
        tri = np.concatenate([np.stack([a, ab, ca], 1), np.stack([ab, b, bc], 1), np.stack([ca, bc, c], 1), np.stack([ab, bc, ca], 1)])
    return tri


def chisel(rng, sub, size, cuts=16, rough=0.07):
    """鑿出來的石頭：球被一堆平面切過，留下有稜角的大面"""
    tri = icosphere(sub); shape = tri.shape; v = tri.reshape(-1, 3).copy()
    for n, d in zip(norm(rng.normal(size=(cuts, 3)) + np.array([0, 0.15, 0])), rng.uniform(0.52, 0.86, cuts)):
        v -= np.maximum(0, v @ n - d)[:, None] * n
    v += norm(v) * ((noise(v * 3.1 + rng.uniform(0, 9), 11) - 0.5) * rough)[:, None]
    return (v * np.asarray(size)).reshape(shape)


def face_n(tri):
    return norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]))


def rock(rng, size, stone, top, at=(0, 0, 0), top_from=0.55, sub=2, strata=0.0, cuts=16):
    tri = chisel(rng, sub, size, cuts); tri[..., 1] = np.maximum(tri[..., 1], -size[1] * 0.45); tri = tri + np.asarray(at) + UP * size[1] * 0.42
    n, mid = face_n(tri), tri.mean(1); lo, hi = srgb(stone[0]), srgb(stone[1])
    t = noise(mid * 4.3, 21) * 0.6 + 0.2 + 0.25 * n[:, 1]
    if strata: t = t + strata * (np.sin(mid[:, 1] * 26 + noise(mid * 2, 4) * 3) * 0.5)
    col = mix(np.broadcast_to(lo, mid.shape), hi, np.clip(t, 0, 1))
    if top: col = mix(col, srgb(top) * (0.8 + 0.4 * noise(mid * 9, 8))[:, None], smooth(top_from, top_from + 0.2, n[:, 1] + (noise(mid * 5, 6) - 0.5) * 0.5))
    return Mesh().add(tri, col)


def boulders(seed, stone, top, big=(0.62, 0.72, 0.56), small=4, **kw):
    rng = np.random.default_rng(seed); m = rock(rng, big, stone, top, **kw)
    for i in range(small):
        a = i * 2.4 + rng.uniform(0, 1); s = rng.uniform(0.17, 0.34); d = big[0] * rng.uniform(0.75, 1.05)
        m.merge(rock(rng, (s * 1.15, s, s), stone, top, (np.cos(a) * d, 0, np.sin(a) * d), sub=1, **kw))
    return m.ground_shade()


def hoodoo(seed, bands, height=2.2, base=0.44, cap=0.3, lean=0.1):
    """風蝕岩柱：軟硬相間的岩層，硬的凸、軟的凹，頂上一塊帽岩"""
    rng = np.random.default_rng(seed); cols = [srgb(b) for b in bands]; rows, seg = 22, 14; m = Mesh(); a = np.arange(seg) / seg * 6.283; prev = None; off = rng.uniform(0, 9)
    for i in range(rows + 1):
        t = i / rows; hard = np.sin(t * 21 + off) * 0.5 + np.sin(t * 9.3 + off * 2) * 0.5
        r = (base * (1 - 0.46 * t ** 0.8) + 0.06 * hard) * (1 if t < 0.8 else 1 + (cap / base * 0.9) * smooth(0.8, 0.88, t) * (1 - 0.7 * smooth(0.93, 1.0, t)))
        ring = np.stack([np.cos(a) * r + lean * t, np.full(seg, t * height), np.sin(a) * r], 1); ring += (noise(ring * 3.4 + off, 9)[:, None] - 0.5) * np.array([0.3, 0.05, 0.3])
        if prev is not None:
            band = cols[int((np.sin(t * 13 + off) * 0.5 + 0.5) * (len(cols) - 0.01))] * (0.86 + 0.2 * float(hard > 0))
            for k in range(seg):
                q = (k + 1) % seg; m.add([[prev[k], ring[q], prev[q]], [prev[k], ring[k], ring[q]]], band * rng.uniform(0.92, 1.08))
        prev = ring
    c = prev.mean(0) + UP * 0.03
    for k in range(seg): m.add([[prev[k], c, prev[(k + 1) % seg]]], cols[-1] * 1.12)
    for i in range(4):
        an = i * 1.9 + off; s = rng.uniform(0.13, 0.24); m.merge(rock(rng, (s * 1.2, s * 0.8, s), (bands[0], bands[1]), None, (np.cos(an) * base * 1.15, 0, np.sin(an) * base * 1.15), sub=1))
    return m.ground_shade(0.12)


def prism(rng, r, h, sides, tip, col_lo, col_hi, at, tilt, glow_lo=0.0, glow_hi=0.0, facet=0.14):
    """一根晶柱（或玄武岩柱，tip=0 是平頂）；顏色由底到頂漸變，每個面深淺不同"""
    m = Mesh(); a = np.arange(sides) / sides * 6.283 + rng.uniform(0, 1); jag = rng.uniform(0.85, 1.12, sides); axis = norm(np.array([tilt[0], 1.0, tilt[1]])); x = norm(np.cross(axis, [0.3, 0, 1.0])); z = np.cross(x, axis); at = np.asarray(at, float)
    ring = lambda t, s: at + axis * h * t + (np.cos(a) * jag * r * s)[:, None] * x + (np.sin(a) * jag * r * s)[:, None] * z
    levels = [(-0.1, 0.94), (0.3, 1.0), (1 - tip, 0.9 if tip else 1.0)]; rings = [ring(t, s) for t, s in levels]; tone = rng.uniform(1 - facet, 1 + facet, sides)
    shade = lambda t: mix(col_lo, col_hi, np.clip(t, 0, 1)); gl = lambda t: glow_lo + (glow_hi - glow_lo) * np.clip(t, 0, 1)
    for i in range(2):
        t0, t1 = levels[i][0], levels[i + 1][0]
        for k in range(sides):
            q = (k + 1) % sides; p = [rings[i][k], rings[i][q], rings[i + 1][q], rings[i + 1][k]]; c0, c1 = shade(t0) * tone[k], shade(t1) * tone[k]
            m.p.append(np.array([[p[0], p[2], p[1]], [p[0], p[3], p[2]]])); m.c.append(np.array([[c0, c1, c0], [c0, c1, c1]])); m.g.append(np.array([[gl(t0), gl(t1), gl(t0)], [gl(t0), gl(t1), gl(t1)]]))
    apex = at + axis * h + (x * r * rng.uniform(-0.3, 0.3) if tip else 0)
    for k in range(sides):
        q = (k + 1) % sides; ct = shade(1.0) * (1.25 if tip else 1.18) * (tone[k] if tip else 1); m.p.append(np.array([[rings[2][k], apex, rings[2][q]]])); m.c.append(np.array([[shade(levels[2][0]) * tone[k] if tip else ct, ct, shade(levels[2][0]) * tone[k] if tip else ct]])); m.g.append(np.full((1, 3), gl(1.0)))
    return m


def crystals(seed, lo, hi, snow, n=9, height=2.0):
    rng = np.random.default_rng(seed); m = Mesh(); lo, hi = srgb(lo), srgb(hi)
    for i in range(n):
        a = i * 2.4; k = (i / n) ** 0.7; d = 0.08 + 0.52 * k; h = height * (1 - 0.72 * k) * rng.uniform(0.85, 1.12); out = 0.12 + 0.55 * k
        m.merge(prism(rng, 0.2 * (1 - 0.5 * k), h, 6, 0.3, lo, hi, (np.cos(a) * d, 0, np.sin(a) * d), (np.cos(a) * out, np.sin(a) * out), 0.05, 0.5, 0.2))
    for i in range(5):
        a = i * 1.31 + 0.4; s = rng.uniform(0.2, 0.36); m.merge(rock(rng, (s * 1.3, s * 0.5, s), (snow[0], snow[1]), snow[1], (np.cos(a) * 0.55, 0, np.sin(a) * 0.55), sub=1, top_from=0.2))
    return m


def basalt(seed, stone, cap, lava, n=13, height=1.9, spread=0.62):
    """玄武岩柱群：六角柱緊挨著、高低錯落，縫底透出岩漿"""
    rng = np.random.default_rng(seed); m = Mesh(); r = 0.17; lo, hi, hot = srgb(stone[0]), srgb(stone[1]), srgb(lava); cells = [(q, s) for q in range(-3, 4) for s in range(-3, 4)]
    cells = sorted(cells, key=lambda c: (c[0] + c[1] / 2) ** 2 + (c[1] * 0.866) ** 2 + rng.uniform(0, 0.9))[:n]; peak = rng.uniform(-0.25, 0.25, 2)
    for q, s in cells:
        x, z = (q + s / 2) * r * 1.78, s * 0.866 * r * 1.78; d = np.hypot(x - peak[0], z - peak[1]); h = max(0.16, height * np.exp(-(d / spread) ** 2 * 1.5) * rng.uniform(0.72, 1.08))
        col = prism(rng, r, h, 6, 0.0, lo, hi, (x, 0, z), (x * 0.1, z * 0.1), 0, 0, 0.17)
        col.c = [mix(c, hot, np.clip(1 - p[..., 1] / 0.17, 0, 1) * 0.9) for c, p in zip(col.c, col.p)]; col.g = [np.clip(1 - p[..., 1] / 0.2, 0, 1) * 0.9 for p in col.p]
        top = np.concatenate([p[..., 1].mean(1) for p in col.p]).max(); col.c = [np.where((face_n(p)[:, 1] > 0.8)[:, None, None] & (p[..., 1].mean(1) > top * 0.9)[:, None, None], srgb(cap), c) for c, p in zip(col.c, col.p)]
        m.merge(col)
    return m


def monolith(seed, stone, rune, height=2.3, parts=3):
    """虛空方尖碑：斷成幾節浮著，斷口透出光，四面有刻痕"""
    rng = np.random.default_rng(seed); m = Mesh(); lo, hi, g = srgb(stone[0]), srgb(stone[1]), srgb(rune); y, w = 0.0, 0.3
    for i in range(parts):
        h = height / parts * rng.uniform(0.8, 1.15); w1 = w * 0.8; turn = rng.uniform(-0.25, 0.25) * i; tilt = rng.uniform(-0.05, 0.05, 2) * i; c0, s0 = np.cos(turn), np.sin(turn)
        def ring(t, ww, jag=0.0):
            q = np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]]) * ww; q = np.stack([q[:, 0] * c0 - q[:, 1] * s0, q[:, 0] * s0 + q[:, 1] * c0], 1)
            return np.stack([q[:, 0] + tilt[0] * t * h, y + t * h + rng.uniform(-jag, jag, 4), q[:, 1] + tilt[1] * t * h], 1)
        last = i == parts - 1; r0, r1 = ring(0, w, 0.05 if i else 0), ring(1, w1, 0.0 if last else 0.07)
        for k in range(4):
            q = (k + 1) % 4; tone = rng.uniform(0.85, 1.12); m.add([[r0[k], r1[q], r0[q]], [r0[k], r1[k], r1[q]]], mix(lo, hi, 0.25 + 0.3 * i) * tone)
            # 刻痕：往外浮一點的發光條
            n = norm(np.cross(r1[q] - r0[k], r1[k] - r0[q])); c, up, sd = (r0[k] + r0[q] + r1[k] + r1[q]) / 4, norm((r1[k] + r1[q]) - (r0[k] + r0[q])), norm(r0[q] - r0[k]); n = n if n @ (c - np.array([0, c[1], 0])) > 0 else -n
            for dy, lx, ly in ((h * 0.2, w * 0.2, h * 0.11), (-h * 0.02, w * 0.12, h * 0.07), (-h * 0.2, w * 0.2, h * 0.09)):
                # 菱形紋：一面三顆，中間小
                o = c + up * dy + n * 0.012; quad = [o - up * ly, o + sd * lx, o + up * ly, o - sd * lx]; t = np.array([[quad[0], quad[1], quad[2]], [quad[0], quad[2], quad[3]]]); fn = face_n(t[:1])[0]
                m.add(t if fn @ n > 0 else t[:, ::-1], g, 1.0)
        for ringp, sign in ((r0, -1), (r1, 1)):
            cc = ringp.mean(0) + UP * sign * (0.34 * w if last and sign > 0 else 0.03); edge = not (i == 0 and sign < 0) and not (last and sign > 0)
            for k in range(4):
                t = [ringp[k], cc, ringp[(k + 1) % 4]]; m.add([t if sign > 0 else t[::-1]], g * 0.8 if edge else hi * 1.1, 0.75 if edge else 0.0)
        y += h + (0.09 if not last else 0); w = w1
    for i in range(7):
        a = i * 2.4; s = rng.uniform(0.05, 0.12); m.merge(rock(rng, (s, s * 1.4, s), stone, None, (np.cos(a) * 0.5, rng.uniform(0.2, height * 0.8), np.sin(a) * 0.5), sub=0))
    for i in range(5):
        a = i * 1.3; s = rng.uniform(0.14, 0.26); m.merge(rock(rng, (s * 1.3, s * 0.7, s), stone, None, (np.cos(a) * 0.45, 0, np.sin(a) * 0.45), sub=1))
    return m


# ───────────── 連接件（沿 x 軸，長度 1） ─────────────
def link_wall(seed, stone, top, courses=4, thick=0.13, block=0.21, ruin=0.75, glow=None):
    """殘牆：一塊塊砌，頂上缺角"""
    rng = np.random.default_rng(seed); m = Mesh(); h = 0.125
    for r in range(courses):
        x = -0.55 + (block / 2 if r % 2 else 0)
        while x < 0.55:
            w = block * rng.uniform(0.8, 1.15); height_here = courses * (0.45 + ruin * float(noise(np.array([x * 2.7 + seed, 0.3, 0.7]), 2)))
            if r < height_here:
                tri = np.array(BOX, float) * np.array([w / 2 - 0.008, h / 2 - 0.005, thick / 2]); v = tri + (noise(tri * 7 + rng.uniform(0, 9), 3)[..., None] - 0.5) * 0.03 + np.array([x + w / 2, h * (r + 0.5), rng.uniform(-0.012, 0.012)])
                n = face_n(v); col = mix(srgb(stone[0]), srgb(stone[1]), rng.uniform(0.2, 0.9)) * np.where(n[:, 1:2] > 0.6, 1.2, 1.0); lit = n[:, 1] > 0.6
                if top is not None: col = np.where(lit[:, None] & (r + 1 >= height_here), srgb(top), col)
                m.add(v, col)
            x += w
    if glow is not None: m.add([[(-0.5, 0.14, thick * 0.52), (0.5, 0.14, thick * 0.52), (0.5, 0.155, thick * 0.52)], [(-0.5, 0.14, thick * 0.52), (0.5, 0.155, thick * 0.52), (-0.5, 0.155, thick * 0.52)]], srgb(glow), 1.0)
    for i in range(6):
        s = rng.uniform(0.04, 0.09); m.merge(rock(rng, (s * 1.3, s, s), stone, top, (rng.uniform(-0.45, 0.45), 0, rng.choice([-1, 1]) * rng.uniform(0.12, 0.22)), sub=1))
    return m.ground_shade(0.25, 0.6)


def link_shards(seed, lo, hi, snow):
    rng = np.random.default_rng(seed); m = Mesh()
    for x in np.linspace(-0.46, 0.46, 10):
        m.merge(prism(rng, rng.uniform(0.05, 0.085), rng.uniform(0.22, 0.62), 6, 0.35, srgb(lo), srgb(hi), (x, 0, rng.uniform(-0.09, 0.09)), (rng.uniform(-0.3, 0.3), rng.uniform(-0.45, 0.45)), 0.05, 0.45, 0.2))
    for x in np.linspace(-0.45, 0.45, 5): m.merge(rock(rng, (0.17, 0.08, 0.14), snow, snow[1], (x, 0, rng.uniform(-0.08, 0.08)), sub=1, top_from=0.2))
    return m


def link_basalt(seed, stone, cap, lava):
    rng = np.random.default_rng(seed); m = Mesh(); hot = srgb(lava)
    for x in np.linspace(-0.5, 0.5, 8):
        for z in (-0.075, 0.075):
            col = prism(rng, 0.085, rng.uniform(0.18, 0.5), 6, 0.0, srgb(stone[0]), srgb(stone[1]), (x + (0.06 if z > 0 else 0), 0, z), (0, 0), 0, 0, 0.17)
            col.c = [mix(c, hot, np.clip(1 - p[..., 1] / 0.08, 0, 1) * 0.9) for c, p in zip(col.c, col.p)]; col.g = [np.clip(1 - p[..., 1] / 0.09, 0, 1) * 0.9 for p in col.p]; m.merge(col)
    return m


BOX = [[(-1, -1, 1), (1, -1, 1), (1, 1, 1)], [(-1, -1, 1), (1, 1, 1), (-1, 1, 1)], [(1, -1, -1), (-1, -1, -1), (-1, 1, -1)], [(1, -1, -1), (-1, 1, -1), (1, 1, -1)], [(-1, 1, 1), (1, 1, 1), (1, 1, -1)], [(-1, 1, 1), (1, 1, -1), (-1, 1, -1)],
       [(1, -1, 1), (1, -1, -1), (1, 1, -1)], [(1, -1, 1), (1, 1, -1), (1, 1, 1)], [(-1, -1, -1), (-1, -1, 1), (-1, 1, 1)], [(-1, -1, -1), (-1, 1, 1), (-1, 1, -1)]]

MOSSY, SAND, BLACK, VOIDS = ('#5a5e5c', '#9a9a8c'), ('#9c6a46', '#d8a878'), ('#2b2226', '#54444a'), ('#2c2648', '#6a5c98')
BANDS = ('#a4734f', '#cf9f70', '#b98659', '#dfb88a')
MAKE = {
    'boulder': lambda: boulders(3, MOSSY, '#6f9a44'),
    'hoodoo': lambda: hoodoo(4, BANDS), 'hoodoo2': lambda: hoodoo(9, BANDS, 1.7, 0.52, 0.34, -0.14), 'mesa': lambda: boulders(14, SAND, '#ecc48e', (0.7, 0.8, 0.55), 5, strata=0.5, cuts=20),
    'crystal': lambda: crystals(2, '#2f6ea8', '#d8f4ff', ('#a8c4dc', '#eef6fc')), 'crystal2': lambda: crystals(7, '#3a5fae', '#c4e8ff', ('#a8c4dc', '#eef6fc'), 11, 1.6), 'iceberg': lambda: boulders(6, ('#5b92c0', '#bfe2f4'), '#f4faff', (0.6, 0.85, 0.5), 4, top_from=0.35, cuts=22),
    'basalt': lambda: basalt(1, BLACK, '#7a666a', '#ff7a1c'), 'basalt2': lambda: basalt(5, BLACK, '#7a666a', '#ff7a1c', 17, 1.45, 0.8), 'basalt3': lambda: basalt(12, BLACK, '#7a666a', '#ff7a1c', 9, 2.3, 0.45),
    'monolith': lambda: monolith(3, VOIDS, '#c58bff'), 'monolith2': lambda: monolith(8, VOIDS, '#8fd0ff', 2.0, 4), 'voidrock': lambda: boulders(21, VOIDS, None, (0.55, 0.8, 0.5), 5, cuts=22),
    'link_wall': lambda: link_wall(4, SAND, '#ecc48e'), 'link_shards': lambda: link_shards(6, '#2f6ea8', '#d8f4ff', ('#a8c4dc', '#eef6fc')),
    'link_basalt': lambda: link_basalt(3, BLACK, '#7a666a', '#ff7a1c'), 'link_rune': lambda: link_wall(9, VOIDS, None, 5, 0.12, 0.24, 0.6, '#c58bff'),
}

if __name__ == '__main__':
    for name in sys.argv[1].split(',') if len(sys.argv) > 1 else MAKE:
        MAKE[name]().save(name)

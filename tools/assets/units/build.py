"""Painted turnaround + the mesh an image-to-3D model made from it -> one game unit (offline, Blender 4.5).

  blender -b --python-exit-code 1 -P tools/assets/units/build.py -- <characters_dir> <src_dir> <out_dir> blue_tank_male ...

<src_dir>/<name>.glb                              the generated mesh, any density, arms lowered, facing -Y once imported
<src_dir>/<name>_{front,left,back,right}.png      the four paintings it was made from, on white
Output: <out_dir>/skin_<name>.glb, one mesh, one 512 atlas, the KayKit skeleton and the role's clips. pack.mjs shrinks it.

The generator is only trusted for the shape. Colour is read straight from the paintings: each island of the atlas is a
patch of one painting, so lines and faces stay as drawn. See docs/adr/0065.
"""
import json
import os
import sys
import time

import bpy
import numpy as np
from mathutils.kdtree import KDTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '..', 'blender')]
import rig as rigging  # noqa: E402
from marks import BASE, marks_of  # noqa: E402
from mesh import cap, components, decimate, face_normals, import_mesh, islands_of, mesh_object, neighbours, outside, vertex_normals  # noqa: E402
from painting import MATERIALS, VIEWS, Camera, fill, read_view  # noqa: E402
from props import props_of  # noqa: E402
from role_cfg import ROLE_CFG  # noqa: E402
from skin import BONES, fit_hands, four, heat_weights, lower_arms, off_arm, tidy, to_hand  # noqa: E402

TRIANGLES = 16000
ATLAS, OVER = 512, 3    # baked OVER times larger, then averaged down
HEAD_TEXEL = 1.45       # the face gets more of the atlas than the boots
GUTTER = 2
VIVID, BRIGHT = 1.18, 1.12     # see grade()
TEAM_VIVID, TEAM_DARK, CONTRAST = 1.4, 0.85, 0.4
TEAM_BLUE = 0.25        # how far green stands above red in the blue of one team: hue 225 at most
HEAD_TILT = 9           # degrees the face looks up: the battle camera sits high above
FLESH = [3 + list(MATERIALS).index(m) for m in ('hair', 'skin')]
LINE_TEXEL = 300        # texels per unit when the hairline is decided
TOUCH = 0.05            # skirt this close to a sleeve or a hand
FAINT = 0.03            # how much the generator's own colour counts against a painting that looks straight at a spot (1)
FAR = 0.75              # a painted colour this far (r + g + b) from what the generator's stands for hit the wrong part
FRAY = 2                # rings of faces trimmed off a tear before it is closed
JAW = -0.5              # skin that looks down this much is under the chin
HEAD_GROW = 1.2         # FFT's proportion once seen from above; hair may rise over HEIGHT, as it did on the KayKit heads


# ---------------------------------------------------------------- atlas

def charts(v, t, part):
    """One label per triangle: which painting (or top / bottom) it is cut from, times the body part it belongs to."""
    n, area = face_normals(v, t)
    dirs = np.array([VIEWS[k][1] for k in VIEWS] + [(0, 0, 1), (0, 0, -1)], dtype=float)
    cost = 1 - n @ dirs.T
    cost[:, 4:] += 0.35                    # no painting shows the top and the soles: only where nothing else faces them
    pair = neighbours(t)
    lab = cost.argmin(1)
    for _ in range(30):                    # smooth borders: a triangle agrees with its neighbours unless it faces away
        votes = np.zeros_like(cost)
        np.add.at(votes, (pair[:, 0], lab[pair[:, 1]]), 1)
        np.add.at(votes, (pair[:, 1], lab[pair[:, 0]]), 1)
        new = (cost - 0.33 * votes + (cost > 0.93) * 9).argmin(1)
        if (new == lab).all():
            break
        lab = new
    lab = lab + part * 10
    for _ in range(8):                     # crumbs join the neighbour they touch most
        same = lab[pair[:, 0]] == lab[pair[:, 1]]
        root = islands_of(pair[same], len(t))
        size = np.bincount(root, minlength=len(t))[root]
        small = size < 14
        if not small.any():
            break
        votes = {}
        for a, b in pair[~same]:
            for s, o in ((a, b), (b, a)):
                if small[s] and size[o] >= size[s]:
                    votes.setdefault(root[s], []).append(lab[o])
        if not votes:
            break
        for r, options in votes.items():
            lab[root == r] = max(set(options), key=options.count)
    lab = split_layers(v, t, lab, root)
    return lab, islands_of(pair[lab[pair[:, 0]] == lab[pair[:, 1]]], len(t))


def split_layers(v, t, lab, island):
    """A sheet folded behind itself (skirt lining, cape over a back) would share texels with its front: give it its own island."""
    lab = lab.copy()
    for r in np.unique(island):
        m = np.nonzero(island == r)[0]
        view = lab[m[0]] % 10
        toward = np.array(VIEWS[list(VIEWS)[view]][1] if view < 4 else (0, 0, 1 if view == 4 else -1), dtype=float)
        q = flat(v[t[m]], view)
        lo = q.min((0, 1))
        k = 160.0
        near, cover = {}, []
        depth = v[t[m]] @ toward
        for f, (tri, d) in enumerate(zip((q - lo) * k, depth)):
            a, b, c = tri
            x0, y0 = np.floor(tri.min(0)).astype(int)
            x1, y1 = np.ceil(tri.max(0)).astype(int)
            det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
            cells = []
            if abs(det) > 1e-9:
                y, x = np.mgrid[y0:y1 + 1, x0:x1 + 1]
                w1 = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / det
                w2 = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / det
                hit = (w1 >= 0) & (w2 >= 0) & (w1 + w2 <= 1)
                z = d[0] + w1 * (d[1] - d[0]) + w2 * (d[2] - d[0])
                for cx, cy, cz in zip(x[hit], y[hit], z[hit]):
                    cells.append((cx, cy, cz))
                    if cz > near.get((cx, cy), -9):
                        near[cx, cy] = cz
            cover.append(cells)
        behind = [f for f, cells in enumerate(cover) if cells and np.mean([near[x, y] - z > 0.012 for x, y, z in cells]) > 0.4]
        lab[m[behind]] += 100
    return lab


def flat(p, view):
    """Model points seen straight on from a view (0..3 paintings, 4 top, 5 bottom)."""
    if view < 4:
        return np.stack([p @ np.array(VIEWS[list(VIEWS)[view]][0], dtype=float), p[..., 2]], -1)
    return np.stack([p[..., 0], p[..., 1] * (1 if view == 4 else -1)], -1)


def unwrap(v, t, lab, island, scale):
    """UVs per corner: every island is its painting seen straight on; Blender packs them."""
    uv = np.zeros((len(t), 3, 2))
    for view in range(6):
        m = lab % 10 == view
        uv[m] = flat(v[t[m]], view)
    uv *= scale[:, None, None]
    names = np.unique(island)
    for k, r in enumerate(names):          # apart, so the packer sees separate islands
        uv[island == r] += [k * 10.0, 0]
    m = bpy.data.meshes.new('Pack')
    corner, shared = np.unique((island[:, None] * len(v) + t).ravel(), return_inverse=True)      # vertices are shared inside an island only
    m.from_pydata(v[corner % len(v)].tolist(), [], shared.reshape(-1, 3).tolist())
    o = bpy.data.objects.new('Pack', m)
    bpy.context.scene.collection.objects.link(o)
    m.uv_layers.new(name='UVMap').data.foreach_set('uv', uv.ravel())
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, rotate_method='CARDINAL', scale=True, margin_method='ADD', margin=1.2 * GUTTER / ATLAS, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    out = np.empty(len(t) * 6)
    m.uv_layers[0].data.foreach_get('uv', out)
    bpy.data.objects.remove(o, do_unlink=True)
    return out.reshape(-1, 3, 2)


def rasterise(uv, size):
    """Triangle id and barycentrics of every covered texel. Row 0 is v = 0."""
    tri = np.full((size, size), -1)
    bary = np.zeros((size, size, 3))
    q = uv * size - 0.5
    for k, (a, b, c) in enumerate(q):
        x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int)
        x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int)
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, size - 1), min(y1, size - 1)
        det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(det) < 1e-9 or x1 < x0 or y1 < y0:
            continue
        y, x = np.mgrid[y0:y1 + 1, x0:x1 + 1]
        w1 = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / det
        w2 = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / det
        w0 = 1 - w1 - w2
        hit = (w0 > -0.02) & (w1 > -0.02) & (w2 > -0.02)
        tri[y0:y1 + 1, x0:x1 + 1][hit] = k
        bary[y0:y1 + 1, x0:x1 + 1][hit] = np.stack([w0, w1, w2], -1)[hit]
    return tri, bary


# ---------------------------------------------------------------- build

class Piece:
    """The body or one held prop: its low mesh, where its texels look for colour, and its place in the rest pose."""

    def __init__(self, src, name, height, brim=9.0):
        self.high_v, self.high_t, self.high_c = import_mesh(os.path.join(src, name + '.glb'), height)
        self.high_n = vertex_normals(self.high_v, self.high_t)
        self.broad = self.flow()
        self.brim = brim
        self.cams = {k: Camera(k, read_view(src, name, k, 1.055 - BASE['chin'] / height), self.high_v, height) for k in VIEWS}
        self.tree = tree_of(self.high_v)
        for cam in self.cams.values():
            cam.prepare(LINE_TEXEL)
        self.flesh = self.by_colour(FLESH)
        self.ought = self.painted_as()
        self.drawn = np.zeros(len(self.high_v), bool)                             # eyes, brows, mouth
        self.line = self.skin_line() if height > BASE['chin'] else np.zeros(len(self.high_v))
        self.high_v = self.calm_face()
        self.high_n = vertex_normals(self.high_v, self.high_t)
        self.broad = self.flow()
        self.shell = decimate(self.high_v, self.high_t, 60000)                     # still closed: bone heat needs an inside

    def thin_out(self, t, triangles, w=None):
        """The mesh that ships: `triangles` faces out of the shell's t. Weights follow it down."""
        self.v, self.t, *w = decimate(self.shell[0], t, triangles, w)
        at = self.nearest(self.v)
        own = vertex_normals(self.v, self.t)
        own = np.where(np.linalg.norm(own, axis=1, keepdims=True) > 0.5, own, self.high_n[at])
        self.own, self.touch = own, np.zeros(len(self.v))  # touch: 1 where an arm leaned on it, -1 on the arm
        skin = self.line[at, None] > 0.5                   # light must not find facets on a face
        n = np.where(skin, self.broad[at], self.high_n[at] * 0.75 + own * 0.25)
        n = np.where(((n * own).sum(1) > np.where(skin[:, 0], 0, 0.3))[:, None], n, own)       # the closest point of a sheet may be its lining
        self.n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        self.is_head = np.zeros(len(self.t), dtype=int)
        return w[0] if w else None

    def flow(self):
        """Normals of the large shape: the head without brows and lids."""
        n = np.stack([self.smooth(c, 60) for c in self.high_n.T], -1)
        return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)

    def smooth(self, x, rounds=30):
        """Average a value over the generated surface (along edges, so a lock never mixes with the forehead behind it)."""
        a, b = np.concatenate([self.high_t[:, [0, 1]], self.high_t[:, [1, 2]], self.high_t[:, [2, 0]]]).T
        count = np.bincount(a, minlength=len(x)) + np.bincount(b, minlength=len(x)) + 1
        for _ in range(rounds):
            x = (x + np.bincount(a, x[b], len(x)) + np.bincount(b, x[a], len(x))) / count
        return x

    def nearest(self, p):
        return np.array([self.tree.find(q)[1] for q in p], dtype=int)

    def cut(self, texel):
        self.lab, self.island = charts(self.v, self.t, self.is_head)
        self.scale = texel * np.where(self.is_head == 1, HEAD_TEXEL, 1.0)

    def by_colour(self, columns):
        """Per generated vertex: how sure its own colour is of these materials (0..1), learnt from where the paintings are clear."""
        q = (self.high_c * 23.99).astype(int) @ [576, 24, 1]
        counts = []
        for yes in (True, False):
            hist = np.zeros(24 ** 3)
            for c, tr in self.look(self.high_v, self.high_n):
                here = (tr > 0.3) & ((c[:, columns].sum(1) > 0.95) if yes else (c[:, columns].sum(1) < 0.05))
                hist += np.bincount(q[here], minlength=24 ** 3)
            hist = hist.reshape(24, 24, 24)
            for axis in range(3):
                hist = hist + np.roll(hist, 1, axis) + np.roll(hist, -1, axis)
            counts.append(hist.ravel() + 1)
        return self.smooth((counts[0] / (counts[0] + counts[1]))[q], 20)

    def inside(self, p):
        """Not the brim of a hat."""
        return (p[:, 2] < BASE['chin']) | (np.hypot(p[:, 0], p[:, 1]) < self.brim)

    def look(self, p, n, flesh=None):
        """What each painting shows at p; not trusted where it shows a face and the generator is sure of a hat, or the reverse."""
        inside = self.inside(p)
        views = [(c, tr * inside) for c, tr in (cam.sample(p, n) for cam in self.cams.values())]
        return views if flesh is None else [(c, tr * (np.abs(c[:, FLESH].sum(1) - flesh) < 0.65)) for c, tr in views]

    def painted_as(self):
        """Per generated vertex: the paint and the material its own colour stands for. A painting misses the model by a few pixels; the generator's colours do not."""
        q = (self.high_c * 23.99).astype(int) @ [576, 24, 1]
        width = 3 + len(MATERIALS)
        total, count = np.zeros((24 ** 3, width)), np.zeros(24 ** 3)
        for c, tr in self.look(self.high_v, self.high_n):
            clear = (tr > 0.3) & (c[:, 3:3 + len(MATERIALS)].max(1) > 0.95)
            count += np.bincount(q[clear], tr[clear], 24 ** 3)
            for ch in range(width):
                total[:, ch] += np.bincount(q[clear], tr[clear] * c[clear, ch], 24 ** 3)
        grid = np.concatenate([total, count[:, None]], 1).reshape(24, 24, 24, -1)
        for _ in range(40):                                # colours no painting ever showed learn from the closest that one did
            for axis in range(3):
                pad = np.pad(grid, [(1, 1) if a == axis else (0, 0) for a in range(4)])
                cut = lambda k: pad.take(range(k, k + 24), axis)
                grid = grid + 0.02 * (cut(0) + cut(2))
        grid = grid.reshape(-1, width + 1)
        return grid[q, :-1] / np.maximum(grid[q, -1:], 1e-30)

    def skin_line(self):
        """Per generated vertex: 1 on skin, 0 on hair. The generator knows where its own locks end, except around the eyes:
        there it paints anything, and the front painting decides."""
        hair, skin = FLESH
        views = self.look(self.high_v, self.high_n, self.flesh)
        mean = []
        for m in (hair, skin):
            hit = np.concatenate([self.high_c[(tr > 0.3) & (c[:, m] > 0.95)] for c, tr in views])
            mean.append(np.median(hit, axis=0) if len(hit) > 200 else None)
        num, den = np.zeros(len(self.high_v)), np.full(len(self.high_v), 1e-6)
        front = self.cams['front']
        self.drawn = front.pick(front.features(), self.high_v) & (self.high_n @ front.toward > 0.1)
        if mean[0] is not None and mean[1] is not None:
            axis, w = mean[1] - mean[0], np.where(self.drawn, 0, 6.0)
            num += w * np.clip((self.high_c - mean[0]) @ axis / max(axis @ axis, 1e-6), 0, 1)
            den += w
        for name, (c, tr) in zip(self.cams, views):
            both = np.maximum(c[:, hair] + c[:, skin], 1e-6)
            w = tr ** 0.33 * (both > 0.5) * (3 if name == 'front' else 1)
            num, den = num + w * c[:, skin] / both, den + w
        line = self.smooth(num, 20) / self.smooth(den, 20)
        for kind, least in ((line > 0.5, 150), (line <= 0.5, 900)):          # a patch of one inside the other: a bald spot, or an eye printed on the temple
            inside = kind[self.high_t].all(1)
            label = components(self.high_t[inside], len(line))
            size = np.bincount(label, minlength=len(line))[label]
            stray = kind & (size < least) & (self.flesh > 0.5)
            line = np.where(stray, 1 - np.round(line), line)
        return self.smooth(line, 12)

    def calm_face(self):
        """The generator carves lids and brows; thinned out they turn into splinters. The face keeps its large shape, the paint does the rest."""
        v = self.high_v
        face = (self.line > 0.6) & (self.flesh > 0.5) & (v[:, 2] > BASE['chin'] - 0.05) & (np.abs(v[:, 0]) < 0.24) & (self.broad[:, 1] < 0.2)
        e = np.concatenate([self.high_t[:, [0, 1]], self.high_t[:, [1, 2]], self.high_t[:, [2, 0]]])
        e = np.concatenate([e, e[:, ::-1]])
        e = e[face[e].all(1)]
        count = np.maximum(np.bincount(e[:, 0], minlength=len(v)), 1)
        mix = self.smooth(face.astype(float), 6)[:, None] * face[:, None]
        for k in range(120):                               # Taubin: a push back after every pull, so nose and cheeks do not shrink
            mean = np.stack([np.bincount(e[:, 0], v[e[:, 1], a], len(v)) for a in range(3)], -1) / count[:, None]
            v = v + (mean - v) * mix * (0.5 if k % 2 == 0 else -0.51) * (np.bincount(e[:, 0], minlength=len(v)) > 2)[:, None]
        return v

    def colour(self, p, n, texel, touch):
        """Paint and material at points p. Everything starts as what the generator's colour stands for; the straighter a painting
        looks at a spot, the more of it is that painting, unless it shows the wrong part there."""
        at, end = self.nearest(p), 3 + len(MATERIALS)
        hair, skin = FLESH
        for cam in self.cams.values():
            cam.prepare(texel)
        line, flesh, drawn = np.clip((self.line[at] - 0.4) / 0.2, 0, 1), self.flesh[at] > 0.5, self.drawn[at]
        n = np.where(line[:, None] > 0.5, self.broad[at], n)          # an eye runs on under the brow
        views = self.look(p, n, self.flesh[at])
        bare = np.concatenate([c[(tr > 0.3) & (c[:, skin] > 0.95), :3] for c, tr in views])
        tone = np.median(bare, axis=0) if len(bare) else np.zeros(3)

        def head_of(kinds, part, skinny):
            kinds[part] = 0
            kinds[part, hair - 3], kinds[part, skin - 3] = 1 - skinny[part], skinny[part]

        base = self.ought[at].copy()
        head_of(base[:, 3:], flesh, line)
        base[flesh, :3] += (tone - base[flesh, :3]) * line[flesh, None]
        acc, total, front = base * FAINT, np.full(len(p), FAINT), 0
        for k, (cam, (c, tr)) in enumerate(zip(self.cams.values(), views)):
            both = np.maximum(c[:, hair] + c[:, skin], 1e-6)
            head = both > 0.5                                  # hair is only read from hair, skin from skin
            of_hair, of_skin = c[:, end:end + 3], c[:, end + 3:end + 6]
            edge = (n @ cam.toward < 0.55) & ((k > 0) | (p[:, 2] < BASE['chin'] + 0.06))      # not the corner of an eye
            ink = (np.abs(of_skin - tone).sum(1) > 0.2) & (edge | (n[:, 2] < JAW))          # the line under the jaw
            of_skin = np.where(ink[:, None], tone, of_skin)
            paint = np.where(head[:, None], of_hair + (of_skin - of_hair) * line[:, None], c[:, :3])
            off = np.abs(paint - self.ought[at, :3]).sum(1)
            tr = tr * np.where(line > 0.5, 1, np.clip((FAR - off) / (0.4 * FAR), 0, 1))
            tr = tr * np.where(head, np.maximum(1 - np.abs(line - c[:, skin] / both), 0.02), 1)
            skinny = line
            if k == 0:                                         # eyes, brows and the mouth are the front painting's own, line and all
                own = drawn & head & flesh
                paint, skinny = np.where(own[:, None], c[:, :3], paint), np.where(own, c[:, skin] / both, line)
                tr = np.where(own, views[0][1], tr)
                front = np.clip((tr - 0.04) / 0.1, 0, 1) * skinny
            else:
                tr = tr * (1 - front)                          # the profiles have no eyes
            kinds = c[:, 3:end].copy()
            head_of(kinds, head, skinny)
            tr = tr * (touch < 0.5)
            acc, total = acc + np.c_[paint, kinds] * tr[:, None], total + tr
        out = acc / total[:, None]
        # what a hand rested on carries the hand's paint: it borrows from the cloth around it
        leaned, lender = touch >= 0.5, np.flatnonzero((touch < 0.5) & (touch > -0.5) & ~flesh)
        if leaned.any() and len(lender):
            lender = lender[::8] if len(lender) > 1000 else lender
            tree = tree_of(p[lender])
            for i in np.flatnonzero(leaned):
                out[i] = np.median(out[lender[[q[1] for q in tree.find_n(p[i], 16)]]], 0)
        out[:, 3:] /= np.maximum(out[:, 3:].sum(1, keepdims=True), 1e-6)
        return out, total > 2 * FAINT


def locks(hair, t, z):
    """Of everything coloured like hair (arrows have feathers too), what grows on the head."""
    label = components(t[hair[t].all(1)], len(z))
    top = np.full(len(z), -9.0)
    np.maximum.at(top, label, z)
    return hair & (top[label] > BASE['chin'] + 0.25)


def tree_of(points):
    tree = KDTree(len(points))
    for i, q in enumerate(points):
        tree.insert(q, i)
    tree.balance()
    return tree


def grade(c, share):
    """The paintings are made for white paper; on the battlefield a 60 px figure has to stand out."""
    grey = (c @ [0.299, 0.587, 0.114])[:, None]
    top = c.max(1)
    steel = share['metal'] * ((top - c.min(1)) < 0.28 * top)           # gold keeps its colour, steel loses stray tints
    r, g, b = c.T
    c = np.c_[r, g + share['cloth'] * (b > r) * np.maximum(r + TEAM_BLUE * (b - r) - g, 0), b]      # some robes were painted nearly violet
    c = grey + (c - grey) * (1 + (VIVID - 1) * (share['cloth'] + share['hide']) - 0.55 * steel)[:, None]
    c = np.clip(c * np.minimum(BRIGHT, 1 / np.maximum(c.max(1), 1e-6))[:, None], 0, 1)
    # the team's blue and red go deep, and every shadow deeper: over lava and ice a pale figure is lost
    r, g, b = c.T
    top = np.maximum(c.max(1), 1e-6)
    vivid = 1 - c.min(1) / top
    team = share['cloth'] * np.where(b == top, np.clip((vivid - 0.2) / 0.15, 0, 1),
                                     (r == top) * (np.abs(g - b) < 0.18 * top) * np.clip((vivid - 0.5) / 0.1, 0, 1))
    grey = c @ [0.299, 0.587, 0.114]
    c = grey[:, None] + (c - grey[:, None]) * (1 + (TEAM_VIVID - 1) * team)[:, None]
    gain = (1 - (1 - TEAM_DARK) * team) * (1 - CONTRAST / 2 + CONTRAST * grey)
    return np.clip(c * np.minimum(gain, 1 / np.maximum(c.max(1), 1e-6))[:, None], 0, 1)      # clipping red alone turns skin yellow-green


def build(characters_dir, src, out_dir, name):
    began = time.time()
    _, role, _ = name.upper().split('_')
    mk = marks_of(name)
    body = Piece(src, name, mk['height'], mk['brim'])
    v, t = body.shell
    made_of = lambda *m: body.by_colour([3 + list(MATERIALS).index(k) for k in m])[body.nearest(v)] > 0.6
    cloth = made_of('cloth')
    mk = fit_hands(v, cloth, mk)
    off, past = off_arm(v, mk)
    if made_of('skin')[(off < 0.05) & (past > 0.03)].mean() > 0.5:          # a bare hand resting on a bag
        cloth |= made_of('hide')
    rig = rigging.load(characters_dir, sorted(set(ROLE_CFG[role]['anims'].values())), mk)
    pose, joints = lower_arms(rig, mk)

    def raised(v, w):
        """Back to the rest pose the clips expect, arms out; and the matrices that did it."""
        inv = np.linalg.inv(np.einsum('vb,bij->vij', w, np.array([pose[b] for b in BONES])))
        return np.einsum('vij,vj->vi', inv[:, :3, :3], v) + inv[:, :3, 3], inv

    w = tidy(heat_weights(v, body.shell, joints, mk), v, mk, cloth, t)
    hair = locks(made_of('hair'), t, v[:, 2])
    w[hair] = 0                                            # a ponytail on a pauldron still belongs to the head
    w[hair, BONES.index('head')] = np.clip((v[hair, 2] - mk['chin']) / 0.5 + 1, 0.35, 1)
    w[hair, BONES.index('chest')] = 1 - w[hair, BONES.index('head')]
    # the generator fuses what touches (a glove on a skirt); once the arm lifts those faces would span the gap
    held = lambda q: q[:, [BONES.index(f'{b}.{s}') for b in ('lowerarm', 'hand') for s in 'lr']].sum(1) > 0.5
    edge = lambda q: np.linalg.norm(q[t] - q[np.roll(t, 1, axis=1)], axis=2)
    off, past = off_arm(v, mk)
    for last in (False, True):
        up, _ = raised(v, w)
        arm = held(w)[t].sum(1)
        fused = (hair[t].sum(1) % 3 > 0) & (w[t][:, :, BONES.index('head')].min(1) < 0.3)              # hair stuck to a shoulder
        whole = ((edge(up) < 2.2 * edge(v)) | (edge(up) < 0.03)).all(1) | (((arm == 0) | (arm == 3)) & ~fused)       # a cape may stretch
        label = components(t[whole], len(v))
        group = label[t[whole][:, 0]]
        names, count = np.unique(group, return_counts=True)
        if last:
            whole[np.nonzero(whole)[0][~np.isin(group, names[count >= 200])]] = False
            for _ in range(FRAY):
                torn = np.zeros(len(v), bool)
                torn[t[~whole]] = True
                whole &= ~torn[t].any(1)
        else:
            for k in names[count < count.max()]:           # a finger that came off with the skirt
                some = np.flatnonzero(label == k)
                if np.median(off[some]) < 0.2 and np.median(past[some]) > 0:
                    to_hand(w, v, some)
    t = np.concatenate([t[whole], cap(up, t[whole])])
    sleeves = tree_of(v[held(w)])
    w = four(body.thin_out(t[outside(up, t)], TRIANGLES, w))
    # what a hand rested on carries the hand's paint
    body.touch = np.array([-1 if mine else sleeves.find(p)[2] < TOUCH for p, mine in zip(body.v, held(w))], dtype=float)
    body.n = np.where(body.touch[:, None] > 0.5, body.own, body.n)
    body.is_head = (w[body.t][:, :, BONES.index('head')].mean(1) > 0.5).astype(int)
    body.rest, inv = raised(body.v, w)
    n = np.einsum('vji,vj->vi', np.linalg.inv(inv)[:, :3, :3], body.n)
    body.rest_n = n / np.linalg.norm(n, axis=1, keepdims=True)
    look = np.radians(HEAD_TILT) * w[:, BONES.index('head')]
    neck = np.array([0, mk['head'][1], mk['chin']])
    turn = lambda q: np.stack([q[:, 0], q[:, 1] * np.cos(look) + q[:, 2] * np.sin(look), q[:, 2] * np.cos(look) - q[:, 1] * np.sin(look)], -1)
    body.rest, body.rest_n = turn(body.rest - neck) * (1 + (HEAD_GROW - 1) * w[:, [BONES.index('head')]]) + neck, turn(body.rest_n)
    body.w = {b: w[:, k] for k, b in enumerate(BONES)}
    body.cut(1.0)
    pieces = [body]
    for spec in props_of(name):
        q = Piece(src, spec['name'], spec['height'])
        q.thin_out(q.shell[1][outside(*q.shell)], spec['triangles'])
        q.cut(spec['texel'])
        slot = f"handslot.{spec['hand']}"
        a, b = np.radians(spec.get('tilt', 0)), np.radians(spec.get('spin', 0))
        r = np.array([[np.cos(b), -np.sin(b), 0], [np.sin(b), np.cos(b), 0], [0, 0, 1]]) @ np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]]) @ np.array(spec['turn'], dtype=float).T
        q.rest = (q.v - [0, 0, spec['grip'] * spec['height']]) @ r.T + np.array(rig.data.bones[slot].head_local) + spec['at']
        q.rest_n = q.n @ r.T
        q.w = {slot: np.ones(len(q.v))}
        pieces.append(q)

    base = np.cumsum([0] + [len(q.v) for q in pieces])
    owner = np.concatenate([np.full(len(q.t), k) for k, q in enumerate(pieces)])
    v, normal = np.concatenate([q.v for q in pieces]), np.concatenate([q.n for q in pieces])
    t = np.concatenate([q.t + b for q, b in zip(pieces, base)])
    lab = np.concatenate([q.lab for q in pieces])
    starts = np.cumsum([0] + [len(q.t) for q in pieces])
    island = np.concatenate([q.island + b for q, b in zip(pieces, starts)])
    uv = unwrap(v, t, lab, island, np.concatenate([q.scale for q in pieces]))
    size = ATLAS * OVER
    tri, bary = rasterise(uv, size)
    j, i = np.nonzero(tri >= 0)
    f = tri[j, i]
    b = bary[j, i][..., None]
    p, n = (v[t[f]] * b).sum(1), (normal[t[f]] * b).sum(1)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    texel = size * np.sqrt((np.abs(np.cross(uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0])).sum()) / (2 * face_normals(v, t)[1].sum()))
    touch = (np.concatenate([q.touch for q in pieces])[t[f]] * b[..., 0]).sum(1)
    colour, seen = np.zeros((len(p), 3 + len(MATERIALS))), np.zeros(len(p), bool)
    for k, q in enumerate(pieces):
        m = owner[f] == k
        colour[m], seen[m] = q.colour(p[m], n[m], texel, touch[m])
    share = dict(zip(MATERIALS, colour[:, 3:].T))
    colour[:, :3] = grade(colour[:, :3], share)
    paint, known = np.zeros((size, size, 4)), np.zeros((size, size))
    paint[j, i], known[j, i] = np.c_[colour[:, :3], 1 - 0.5 * share['metal'] - share['glow']], 1
    atlas = np.clip(fill(paint, known).reshape(ATLAS, OVER, ATLAS, OVER, 4).mean((1, 3)), 0, 1)
    # highlight and fuzz are smooth enough to live on the vertices
    kind, weight = np.zeros((len(v), 4)), np.full(len(v), 1e-9)
    soft = sum(share[m][:, None] * np.array([[0, gloss, fuzz, 0]]) for m, (_, gloss, fuzz) in MATERIALS.items())
    for corner in range(3):
        np.add.at(kind, t[f, corner], soft * b[:, corner])
        np.add.at(weight, t[f, corner], b[:, corner, 0])
    kind = 1 - kind / weight[:, None]

    weights = {}
    for q, start in zip(pieces, base):
        for bone, value in q.w.items():
            weights.setdefault(bone, np.zeros(len(v)))[start:start + len(q.v)] = value
    obj = export(rig, out_dir, name, np.concatenate([q.rest for q in pieces]), t, uv, np.concatenate([q.rest_n for q in pieces]), weights, atlas, kind)
    print('UNIT', name, json.dumps({'hand_y': round(mk['wrist'][1], 2),
        'triangles': len(t), 'islands': len(np.unique(island)), 'texels_per_unit': round(texel / OVER), 'painted': round(float(seen.mean()), 3),
        'fit': [[round(float(c.iou), 2) for c in q.cams.values()] for q in pieces]}), f'{time.time() - began:.0f}s', flush=True)
    return rig, obj


def export(rig, out_dir, name, v, t, uv, n, w, atlas, kind):
    stem = 'skin_' + name
    image = bpy.data.images.new('UnitAtlas', ATLAS, ATLAS, alpha=True)
    image.alpha_mode = 'CHANNEL_PACKED'
    image.pixels.foreach_set(atlas.astype(np.float32).ravel())
    image.filepath_raw, image.file_format = os.path.join(out_dir, stem + '_atlas.png'), 'PNG'
    image.save()
    image = bpy.data.images.load(image.filepath_raw)
    image.alpha_mode = 'CHANNEL_PACKED'
    obj = mesh_object('Unit', v, t)
    mesh = obj.data
    mesh.uv_layers.new(name='UVMap').data.foreach_set('uv', uv.ravel())
    mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', kind.astype(np.float32).ravel())
    mesh.shade_smooth()
    mesh.normals_split_custom_set_from_vertices(n.tolist())
    mat = bpy.data.materials.new('UnitAtlas')
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes['Principled BSDF']
    tex = mat.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image = image
    mat.node_tree.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    mat.node_tree.links.new(tex.outputs['Alpha'], bsdf.inputs['Alpha'])
    mat.use_backface_culling = False
    mesh.materials.append(mat)
    for b, value in w.items():
        group = obj.vertex_groups.new(name=b)
        for i in np.nonzero(value)[0]:
            group.add([int(i)], float(value[i]), 'REPLACE')
    obj.parent = rig
    obj.modifiers.new('Armature', 'ARMATURE').object = rig
    bpy.ops.export_scene.gltf(filepath=os.path.join(out_dir, stem + '.glb'), export_format='GLB', export_yup=True,
                              export_skins=True, export_animations=True, export_animation_mode='ACTIONS',
                              export_materials='EXPORT', export_vertex_color='ACTIVE', export_image_format='AUTO')
    return obj


if __name__ == '__main__':
    chars, src_dir, out, *names = sys.argv[sys.argv.index('--') + 1:]
    out = os.path.abspath(out)
    os.makedirs(out, exist_ok=True)
    for unit in names:
        rig_, obj_ = build(chars, os.path.abspath(src_dir), out, unit)
        import preview
        role_ = unit.upper().split('_')[1]
        preview.render(rig_, obj_, ROLE_CFG[role_]['anims'], os.path.join(out, unit + '.png'), False)

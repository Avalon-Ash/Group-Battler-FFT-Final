"""Painted turnaround + the mesh an image-to-3D model made from it -> one game unit (offline, Blender 4.5).

  blender -b --python-exit-code 1 -P tools/assets/units/build.py -- <characters_dir> <src_dir> <out_dir> blue_tank_male ...

<src_dir>/<name>.glb                              the generated mesh, any density, arms lowered, facing -Y once imported
<src_dir>/<name>_{front,left,back,right}.png      the four paintings it was made from, on white, 1300 px high (marks.py counts in them)
<src_dir>/<name>_mat_{front,left,back,right}.png  the same four in flat colours, one per material (painting.MATERIALS)
The same nine files for every held prop of the unit (props.py).
Output: <out_dir>/skin_<name>.glb, one mesh, one 512 atlas, the KayKit skeleton and the role's clips. pack.mjs shrinks it.

The generator is only trusted for the shape and for what is where. The paintings are bent onto that shape and blended by
how squarely each one faces a spot; where none of them looks, its colour is the paint the generator's own colour stands
for. See docs/adr/0065.
"""
import json
import os
import sys
import time

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree
from mathutils.geometry import delaunay_2d_cdt
from mathutils.kdtree import KDTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '..', 'blender')]
import rig as rigging  # noqa: E402
from grip import close  # noqa: E402
from marks import ARROWS, BASE, BRAIDS, EYES, FEATHERS, NECKS, SLOPES, marks_of  # noqa: E402
from mesh import cap, components, decimate, face_normals, import_mesh, islands_of, mesh_object, neighbours, outside, vertex_normals  # noqa: E402
from painting import MATERIALS, VIEWS, Camera, bend, box, fill, grow, hue, stuff, read_image, read_view, within  # noqa: E402
from props import FISTS, held_as, props_of  # noqa: E402
from role_cfg import ROLE_CFG  # noqa: E402
from skin import BACK, BONES, CLOAK, PIT, down_the_back, fit_hands, four, heat_weights, lower_arms, off_arm, off_cloak, on_back, smooth_step, tidy, to_hand, under_arm  # noqa: E402
from stance import ARROW, STRING, stand  # noqa: E402

TRIANGLES = 16000
ATLAS, OVER = 512, 3    # baked OVER times larger, then averaged down
HEAD_TEXEL = 1.45       # the face gets more of the atlas than the boots
GUTTER = 2
FOLD = 0.15             # a face with this much of it behind another of its island needs its own texels
VIVID, BRIGHT = 1.18, 1.12     # see grade()
TEAM_VIVID, TEAM_DARK, CONTRAST = 1.4, 0.85, 0.4
TEAM_BLUE = 0.25        # how far green stands above red in the blue of one team: hue 225 at most
HEAD_TILT = 9           # degrees the face looks up: the battle camera sits high above
FLESH = [3 + list(MATERIALS).index(m) for m in ('hair', 'skin')]
LINE_TEXEL = 300        # texels per unit when the hairline is decided
TOUCH = 0.05            # skirt this close to a sleeve or a hand
FAINT = 0.012           # how much the generator's own colour counts against a painting that looks straight at a spot (1)
FAR = 0.6               # a painted colour this far (see hue) from what the generator's stands for hit the wrong part
ALIKE = 0.12            # cloth this close in hue (see stuff) is the same cloth in more or less light
PALE = 0.34             # white cloth, in the light or not; on a coloured one the shade does not look like dirt
DARK = 0.4              # darker than this is dark cloth (what a tank wears under the plates), not white cloth in the shade
PATCHY, SHADY = 0.07, 0.86      # a patch is this wide, and in the shade when it has less than this share of the light
STRAY = 0.15            # paint borrowed for what an arm covers may differ this much in hue (see stuff) from what the generator has there
LENT = 0.05             # how much paint made up for what an arm covers counts against paint that is there
GLARE = 1.4             # nor is it this many times as light, unless it is the same cloth out of the shade
SPECK = 0.2             # and where so much of the neighbourhood does, none of it is borrowed
TRIM = 0.2              # paint this far from a coat's own is something else on it
CHEST = 0.18            # the front of the coat, which no arm covers, is this wide to either side
SLIT = 0.6              # around a hole that a cut under the arm may leave
HIDDEN = 10             # so much that a face with one such corner is mostly hidden
ARM = 0.2               # what follows an arm this much is not what the arm covers
ELBOW = 0.1             # nor is anything out there down to this far below an elbow, whatever it follows
LOOSE = 200             # faces, before thinning out: a piece smaller than this that comes off is dropped
FRAY = 2                # rings of faces trimmed off a tear before it is closed
RELAX, FACE_GRID = 400, 128
PINHOLE = 0.6           # a hole in a face or a neck at most this long around is a mistake
CRUMB = 40              # so few faces on their own between the knees and the collar are what is left of a hand cut off the clothes
NECK, NECK_ROUND = 0.3, 1.3     # from the chin down to the collar; around the stump that is left of a neck in its collar
LASH, SOCKET = 0.04, 0.08     # how far a painted-over lash stands off a face (a lock of hair stands further), how deep an eye is carved
SWELL, TUCK = 0.004, 0.015     # how far a cheek may grow, and a brow go back under a lock
FUSED, WIRE = 0.6, 0.9        # how much hair is around a lash carved on skin, around one strung across the eye
SCRAP = 25              # so few points without skin on their own in a face are what is left of a brow
BARE = 0.45             # a strip of hair carved on what is painted bare for this much of it is a brow, not the edge of a fringe
CONTACT = 0.35          # how dark the line between skin and hair is
JAW = -0.5              # skin that looks down this much is under the chin
SKULL = 0.22            # from the eyes back to the middle of a head
QUILL = 0.021           # how much of a feather is stuck in the hat
SPREAD, LEAN = 0.65, 0.8     # how far out it bends for its length, as wide as the front paintings have it; how far it leans in for its height, like the side of the hat
CAMBER = 0.05           # and how far its middle stands out from its edges: a flat sheet is a line to whoever faces its edge
CLEAR = 0.012           # and how far off the hat it stays: thinning the hat out moves its surface that much
FEATHER_INK = 7         # pixels of ink around a painted feather
HEAD_GROW = 1.2         # FFT's proportion once seen from above; hair may rise over HEIGHT, as it did on the KayKit heads


# ---------------------------------------------------------------- atlas

DIRS = np.array([VIEWS[k][1] for k in VIEWS] + [(0, 0, 1), (0, 0, -1)], dtype=float)


def charts(v, t, part):
    """One label per triangle: which painting (or top / bottom) it is cut from, times the body part it belongs to."""
    n, area = face_normals(v, t)
    cost = 1 - n @ DIRS.T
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
        small = (size < 14) & (np.bincount(root, area, len(t))[root] < 0.01 * area.sum())      # the cover of a book is a few large ones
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
        least = FOLD if lab[m[0]] // 10 else 0.05   # a cut across a face shows; elsewhere the edge of a gauntlet must not print on the skirt behind it
        behind = [f for f, cells in enumerate(cover) if cells and np.mean([near[x, y] - z > 0.012 for x, y, z in cells]) > least]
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


def rasterise(uv, size, depth):
    """Triangle id and barycentrics of every covered texel. Row 0 is v = 0. Where an island folds over itself (a lock over the brow it
    grows from) the nearer layer, by the depth of the corners, has the texel. Every triangle runs over its edge by a texel of the
    atlas where nothing else is: a sliver without a texel of its own would show what is packed beside it."""
    tri, near, reach = np.full((size, size), -1), np.full((size, size), -np.inf), np.full((size, size), float(OVER))
    bary = np.zeros((size, size, 3))
    q = uv * size - 0.5
    for k, (a, b, c) in enumerate(q):
        x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int) - OVER
        x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + OVER
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, size - 1), min(y1, size - 1)
        det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(det) < 1e-9 or x1 < x0 or y1 < y0:
            continue
        y, x = np.mgrid[y0:y1 + 1, x0:x1 + 1]
        w1 = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / det
        w2 = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / det
        w0 = 1 - w1 - w2
        z = w0 * depth[k, 0] + w1 * depth[k, 1] + w2 * depth[k, 2]
        off = np.max([-w * abs(det) / np.linalg.norm(e) for w, e in ((w0, c - b), (w1, a - c), (w2, b - a))], 0)
        here = slice(y0, y1 + 1), slice(x0, x1 + 1)
        in_ = (w0 > -0.02) & (w1 > -0.02) & (w2 > -0.02)
        hit = np.where(in_, z > near[here], (near[here] == -np.inf) & (off < reach[here]))
        near[here][hit & in_], reach[here][hit & ~in_], tri[here][hit] = z[hit & in_], off[hit & ~in_], k
        w = np.clip(np.stack([w0, w1, w2], -1), 0, 1)
        bary[here][hit] = (w / w.sum(-1, keepdims=True))[hit]
    return tri, bary


# ---------------------------------------------------------------- build

class Piece:
    """The body or one held prop: its low mesh, where its texels look for colour, and its place in the rest pose."""

    def __init__(self, src, name, height, brim=9.0, body=False, ahead=0.0):
        self.high_v, self.high_t, self.high_c = import_mesh(os.path.join(src, name + '.glb'), height)
        if body and name in SLOPES:
            x, y, z = self.high_v.T
            self.high_v[:, 2] -= np.interp(x, *zip(*SLOPES[name])) * smooth_step(z, 1.28, 1.42) * (z < BASE['chin']) * smooth_step(-y, -0.02, 0)         # not the hair behind it
        self.high_n = vertex_normals(self.high_v, self.high_t)
        self.broad = self.flow()
        self.brim = brim
        self.cams = {k: Camera(k, read_view(src, name, k, 1 - BASE['chin'] / height if body else -1, EYES.get(name, ()) if k == 'front' else ()), self.high_v, height) for k in VIEWS}
        self.high_v[:, 1] += ahead                                   # over its bones, once the paintings are fitted to the box
        for cam in self.cams.values():
            cam.ahead = ahead
        self.tree = tree_of(self.high_v)
        self.read()
        self.align()
        self.read()
        self.bare = {}
        self.plume = self.pluck(src, name, *FEATHERS[name]) if name in FEATHERS else None
        self.line = np.zeros(len(self.high_v))
        if body:
            front = self.cams['front']
            eyes = front.pick(front.drawn, self.high_v) & front.sees(self.high_v, 0.05) & (self.high_n @ front.toward > 0.5)
            self.middle = np.array([0, np.median(self.high_v[eyes, 1]) + SKULL, np.median(self.high_v[eyes, 2])])       # a ponytail moves the box, not the head
            self.line = self.skin_line()
            if name in NECKS:
                neck = front.pick(within(NECKS[name], *np.meshgrid(np.arange(front.w) + 0.5, np.arange(front.h) + 0.5)), self.high_v) & front.sees(self.high_v, 0.05) & (self.high_v[:, 2] < BASE['chin'] + 0.03)
                self.flesh[neck] = self.line[neck] = 1
            self.calm_face()
        self.rim = self.smooth(self.line, 3)
        kinds = self.ought[:, 3:].argmax(1)                          # speckles of ink in the generator's shadows
        for k in np.unique(kinds):
            mine = kinds == k
            weight = np.maximum(self.smooth(mine.astype(float), 8), 1e-6)
            for ch in range(3):
                self.ought[mine, ch] = (self.smooth(self.ought[:, ch] * mine, 8) / weight)[mine]
        self.shell = decimate(self.high_v, self.high_t, 60000)                     # still closed: bone heat needs an inside

    def read(self):
        """What the generator's own colours stand for, learnt from the paintings."""
        for cam in self.cams.values():
            cam.prepare(LINE_TEXEL)
        self.flesh = self.by_colour(FLESH)
        self.ought = self.painted_as()

    def align(self):
        """Bend every painting onto the model; the generator's eyes and lashes are no guide."""
        front = self.cams['front']
        eyes = front.pick(grow(front.drawn, round(0.008 * front.h)), self.high_v) & (self.high_n @ front.toward > 0)
        for cam in self.cams.values():
            cam.align(self.high_v, self.high_t, self.ought[:, :3], np.where(eyes, 0.0, 1.0))

    def pluck(self, src, name, outline, crossing):
        """Take the generator's feather off the hat, all that is not the hat's blue around where the painting has it, and cut a new one."""
        cam, at = self.cams['left'], np.array(outline, dtype=float)
        mask = within(outline, *np.meshgrid(np.arange(cam.w) + 0.5, np.arange(cam.h) + 0.5))
        x, y, _ = cam.project(self.high_v)
        paint = self.ought[:, :3]
        tuft = cam.pick(grow(mask, 50), self.high_v) & (y < at[:, 1].max() - 4) & (paint[:, 0] > paint[:, 2] - 0.03)
        gone = tuft[self.high_t].any(1)
        torn, t = np.isin(np.arange(len(tuft)), self.high_t[gone]), self.high_t[~gone]
        label = components(t, len(tuft))
        size = np.bincount(label[t[:, 0]], minlength=len(tuft))
        t = t[size[label[t[:, 0]]] > 600]                            # and its crumbs
        t = np.concatenate([t, cap(self.high_v, t, lambda rim: torn[rim].any())])
        sheet = Plume(cam, outline, mask, read_image(os.path.join(src, f'{name}_left.png'))[..., :3], self.high_v, t)
        used, index = np.unique(t), np.full(len(tuft), -1)
        index[used] = np.arange(len(used))
        self.high_t = index[t]
        for k in ('high_v', 'high_n', 'high_c', 'broad', 'flesh', 'ought'):
            setattr(self, k, getattr(self, k)[used])
        self.tree = tree_of(self.high_v)
        # the paintings show the hat with the feather and its ink on it: the blue runs on underneath
        front = self.cams['front']
        for cam, over in (cam, grow(mask, FEATHER_INK)), (front, within(crossing, *np.meshgrid(np.arange(front.w) + 0.5, np.arange(front.h) + 0.5))):
            over = bend(over[..., None].astype(float), cam.bent)[..., 0] > 0.5
            blue = cam.image[..., 2] > cam.image[..., 0] + 0.1
            cam.image[over] = fill(cam.image, (blue & ~over).astype(float))[over]
        return sheet

    def thin_out(self, t, triangles, w=None, mend=lambda p: False):
        """The mesh that ships: `triangles` faces out of the shell's t. Weights follow it down. `mend`: which small holes to close, by their middle."""
        line = self.line[self.nearest(self.shell[0])][:, None]
        self.v, self.t, w = decimate(self.shell[0], t, triangles, np.hstack([line, 1 - line] + ([] if w is None else [w])))
        self.part, w = w[:, 0] / w[:, :2].sum(1), w[:, 2:] / np.maximum(w[:, 2:].sum(1, keepdims=True), 1e-6)      # 1 on skin, 0 off it, like the line
        at = self.nearest(self.v)
        if self.line.any():
            label, z = components(self.t, len(self.v))[self.t[:, 0]], self.v[self.t[:, 0], 2]
            self.t = self.t[(np.bincount(label)[label] >= CRUMB) | (z > BASE['chin'] - NECK) | (z < BASE['knee'][2])]
        # outside() may take a face tucked under a lock for lining, and thinned out the lock no longer hides the hole: the hood behind shows through
        def pinhole(rim):
            x, y, z = self.v[rim].mean(0)
            around = np.linalg.norm(self.v[rim] - np.roll(self.v[rim], 1, axis=0), axis=1).sum()
            if mend((x, y, z)):
                return around < SLIT
            return (self.line[at[rim]] > 0.5).any() and z > BASE['chin'] - NECK and around < (NECK_ROUND if z < BASE['chin'] and np.hypot(x, y) < 0.1 else PINHOLE)
        self.t = np.concatenate([self.t, cap(self.v, self.t, pinhole)])
        own = vertex_normals(self.v, self.t)
        own = np.where(np.linalg.norm(own, axis=1, keepdims=True) > 0.5, own, self.high_n[at])
        self.own, self.touch = own, np.zeros(len(self.v))  # touch: HIDDEN where an arm covers it in every painting, 1 where one leaned on it, -1 on the arm
        skin = self.line[at, None] > 0.5                   # light must not find facets on a face
        n = np.where(skin, self.broad[at], self.high_n[at] * 0.75 + own * 0.25)
        n = np.where(((n * own).sum(1) > np.where(skin[:, 0], 0, 0.3))[:, None], n, own)       # the closest point of a sheet may be its lining
        self.n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        self.is_head = np.zeros(len(self.t), dtype=int)
        return w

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
        self.scale = texel * np.where(self.is_head > 0, HEAD_TEXEL, 1.0)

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

    def lift_arms(self, arm, fore):
        """The paintings once more without the arms, for what the arms cover. `arm`, `fore`: which vertices are an arm, and a forearm or a hand."""
        at = tree_of(self.v)
        at = np.array([at.find(q)[1] for q in self.high_v])
        arm, fore = arm[at], self.high_v[fore[at]]
        near = tree_of(fore)
        clean = ~arm & np.array([near.find(q)[2] > TOUCH for q in self.high_v])       # the generator printed the hand on what it rested on
        close, near = np.flatnonzero(~clean & ~arm), tree_of(self.high_v, np.flatnonzero(clean))
        self.under = self.ought.copy()
        self.under[close] = self.ought[[near.find(q)[1] for q in self.high_v[close]]]
        for cam in self.cams.values():
            cam.limb = cam.shade(self.high_v[arm])
        self.bare = {k: cam.without(fore, self.high_v[~arm], [q for q in self.cams.values() if q is not cam], cam.show(self.high_v[clean], stuff(self.ought[clean])))
                     for k, cam in self.cams.items()}

    def look(self, p, n, flesh=None, cams=None):
        """What each painting shows at p; not trusted where it shows a face and the generator is sure of a hat, or the reverse."""
        inside = self.inside(p)
        views = [(c, tr * inside) for c, tr in (cam.sample(p, n) for cam in (cams or self.cams).values())]
        return views if flesh is None else [(c, tr * np.clip(1 - np.abs(c[:, FLESH].sum(1) - flesh), 0, 1) ** 2) for c, tr in views]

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
        """Per generated vertex: 1 on skin, 0 on hair. The generator knows where its own locks end; its eyes come later (see calm_face)."""
        hair, skin = self.ought[:, FLESH[0]].copy(), self.ought[:, FLESH[1]].copy()
        for c, tr in self.look(self.high_v, self.high_n, self.flesh):        # a highlight on red hair is as pale as a cheek: the paintings vote too
            hair += 0.7 * tr * c[:, FLESH[0]]
            skin += 0.7 * tr * c[:, FLESH[1]]
        line = self.smooth(skin, 6) / np.maximum(self.smooth(hair + skin, 6), 1e-6)
        for kind, least in ((line > 0.5, 100), (line <= 0.5, 900)):          # a patch of one inside the other: a bald spot (an ear between locks has more), or an eye printed on the temple
            inside = kind[self.high_t].all(1)
            label = components(self.high_t[inside], len(line))
            size = np.bincount(label, minlength=len(line))[label]
            line = np.where(kind & (size < least) & (self.flesh > 0.5), 1 - np.round(line), line)
        tail = (self.high_v[:, 2] > BASE['chin'] - 0.25) & (np.hypot(self.high_v[:, 0], self.high_v[:, 1] - self.middle[1]) > SKULL + 0.12)
        line[tail & (self.flesh > 0.5)] = 0                          # no skin out there
        return self.smooth(np.round(line), 4)

    def calm_face(self):
        """The generator carves lids, lashes and folds; thinned out they turn into splinters. The face becomes one smooth surface, seen
        from the middle of the head: a distance per direction. The paint does the rest."""
        v, front = self.high_v, self.cams['front']
        open_ = np.any([cam.sees(v, 0.03) for k, cam in self.cams.items() if k != 'back'], axis=0)      # generated heads have a second skull inside
        dark, hair = self.high_c.max(1), self.ought[:, FLESH[0]]
        pale = np.median(dark[hair > 0.8]) > 0.4 if (hair > 0.8).any() else True
        ink = (dark < 0.25) & ((hair < 0.5) | pale)
        ring, drawn = (front.pick(m, v) for m in (grow(front.drawn, round(0.02 * front.h)), front.drawn))
        loose = self.smooth((self.line < 0.5).astype(float), 20)
        ink &= drawn | pale & (loose < FUSED)                        # the dark between two strands of a temple is no lash
        region = (v[:, 2] > BASE['chin']) & (np.abs(v[:, 0]) < 0.24) & ((self.broad[:, 1] < 0.2) & (self.broad[:, 2] > -0.85) | ring & ink & (v[:, 1] < self.middle[1]))
        lids = region & ring
        skin = (self.line > 0.6) & (self.flesh > 0.5)
        if not (skin & region & open_).any():
            return
        middle = self.middle

        def seen(q):
            d = q - middle
            r = np.linalg.norm(d, axis=1)
            return d / r[:, None], r, (np.arctan2(d[:, 0], -d[:, 1]) / 3.4 + 0.5) * FACE_GRID, (np.arcsin(d[:, 2] / r) / 3.4 + 0.5) * FACE_GRID

        def field(face, faint=None):
            """A distance for every direction, from the vertices that are surely face; `faint` ones only where nothing else is near."""
            _, r, i, j = seen(v[face])
            cell = np.clip(j.astype(int), 0, FACE_GRID - 1) * FACE_GRID + np.clip(i.astype(int), 0, FACE_GRID - 1)
            deep = self.smooth(face.astype(float), 10)[face]
            w = np.maximum(deep - min(0.8, deep.max() - 0.2), 0.001) ** 2        # the side of a lock is no guide to the brow behind it; without its eyes little of a face is deep
            w *= 1 if faint is None else np.where(faint[face], 0.1, 1)
            grid = np.stack([np.bincount(cell, w * r, FACE_GRID ** 2), np.bincount(cell, w, FACE_GRID ** 2)], -1).reshape(FACE_GRID, FACE_GRID, 2)
            near, far_ = (box(box(grid, k), k) for k in (4, 12))
            r = np.where(near[..., 1] > 1e-6, (near[..., 0] + 0.02 * far_[..., 0]) / np.maximum(near[..., 1] + 0.02 * far_[..., 1], 1e-12), 0)
            r = fill(r[..., None], (r > 0).astype(float))

            def at(q):
                d, own, i, j = seen(q)
                return d, own, bend(r, None, j - 0.5, i - 0.5, True)[..., 0]
            return at

        d, own, r = field(skin & region & open_ & ~lids)(v)
        out, facing = own - r, (self.high_n * d).sum(1) > 0
        most = lambda part, of, share=0.5: (np.bincount(label, part & of, len(v)) > share * np.bincount(label, of, len(v)))[label]
        over = drawn & (self.line < 0.5)
        label = components(self.high_t[over[self.high_t].all(1)], len(v))
        ink &= (self.line > 0.5) | most(ink, over)                   # the dark flank of a lock, or its tip, is no lash
        lids &= front.sees(v, 0.1) & (out > -SOCKET)
        brow, tree = lids & (self.line < 0.5) & (loose < WIRE) & (np.abs(out) < LASH), BVHTree.FromPolygons(v.tolist(), self.high_t.tolist())
        for i in np.flatnonzero(brow):                               # behind a lock there is air, behind a brow the head
            brow[i] = tree.ray_cast(v[i] - d[i] * 0.001, -d[i], max(out[i], 0) + 0.01)[0] is None
        lids &= (ink | drawn) & (out < np.where(ink, SOCKET, np.where((hair > 0.5) & (dark > 0.35) | pale & (loose > FUSED), LASH / 2, LASH)))      # what stands off further is a lock over the eye
        lids &= pale | ~over | most(lids & (out < LASH / 2), over)   # half a brow painted and half of it carved is worse than either
        label = components(self.high_t[brow[self.high_t].all(1)], len(v))
        low, high = np.full_like(v, 9), np.full_like(v, -9)
        np.minimum.at(low, label[brow], v[brow])
        np.maximum.at(high, label[brow], v[brow])
        wide, _, tall = (high - low)[label].T                        # a brow lies across, a lock hangs
        lids |= brow & (wide > tall) & most(drawn | front.pick(front.image[..., FLESH[1]] > 0.5, v), brow, BARE) & (np.bincount(label, brow & drawn, len(v)) > 0)[label]      # carved beside the painted one, on what is bare there
        rest = ~skin & ~lids
        label = components(self.high_t[rest[self.high_t].all(1)], len(v))
        lids |= rest & region & ring & (np.abs(out) < SOCKET) & (np.bincount(label, rest, len(v)) < SCRAP)[label]      # and what is left of one: no hair grows there
        region &= open_ | facing & (out < LASH) & (out > -SOCKET) | ring & (hair < 0.5) & (out > 0) & (out < SOCKET)      # and the back of a lash
        self.high_t = self.high_t[~(lids & (loose > WIRE))[self.high_t].any(1)]                  # a lash strung across an eye like a wire: off; the paint has it
        self.flesh[lids], self.line[lids] = 1, 1
        self.line = np.maximum(self.line, self.smooth(lids.astype(float), 2))
        skin = (self.line > 0.6) & (self.flesh > 0.5)
        face = skin & region
        e = np.concatenate([self.high_t[:, [0, 1]], self.high_t[:, [1, 2]], self.high_t[:, [2, 0]]])
        e = np.concatenate([e, e[:, ::-1]])
        rim = np.zeros(len(v), bool)
        rim[e[face[e[:, 0]] & ~face[e[:, 1]], 0]] = True
        # folds slide apart: every point moves to the middle of its neighbours, the rim stays
        e = e[face[e].all(1)]
        free = np.flatnonzero(face & ~rim & (np.bincount(e[:, 0], minlength=len(v)) > 2))
        index = np.full(len(v), -1)
        index[free] = np.arange(len(free))
        e = e[index[e[:, 0]] >= 0]
        to, count = index[e[:, 0]], np.bincount(index[e[:, 0]], minlength=len(free))[:, None]
        flat_ = v.copy()
        for _ in range(RELAX):
            flat_[free] = np.stack([np.bincount(to, flat_[e[:, 1], a], len(free)) for a in range(3)], -1) / count
        d, _, r = field(face & open_, lids)(flat_[face])
        tree, rise = BVHTree.FromPolygons(v.tolist(), self.high_t.tolist()), np.where(lids, SOCKET, SWELL)
        for i in np.flatnonzero(face & ~lids):
            _, _, f, _ = tree.ray_cast(v[i] + (v[i] - middle) * 0.01, v[i] - middle, SOCKET)
            if f is not None and self.line[self.high_t[f]].max() < 0.5:
                rise[i] = -TUCK
        r = np.minimum(r, own[face] + self.smooth(rise, 5)[face])      # sockets fill up, cheeks keep their outline, and a lock covers its brow once both are coarse
        hold = np.clip(2.5 * self.smooth((skin & ~face).astype(float), 20), 0, 1)[face, None]  # into the ears and the neck without a step
        out = v.copy()
        out[face] = (middle + d * r[:, None]) * (1 - hold) + flat_[face] * hold
        n, _ = face_normals(out, self.high_t)
        self.high_t = self.high_t[~(face[self.high_t].all(1) & ((n * (out[self.high_t].mean(1) - middle)).sum(1) < 0))]      # still folded under
        self.high_v, self.high_n = out, vertex_normals(out, self.high_t)
        d, own = seen(out)[:2]
        inner = (out[:, 2] > BASE['chin']) & (own < SKULL + 0.12) & (self.line > 0.5) & ((self.high_n * d).sum(1) < 0) & ~face
        self.tree = tree_of(out, np.setdiff1d(self.high_t, np.flatnonzero(inner)))        # nobody asks the second skull, nor a point that lost its faces: it looks nowhere
        self.broad = self.flow()

    @staticmethod
    def unshade(p, c, pale):
        """What to multiply a pale sleeve's colours by. Hanging down, its inside lies in the shade of cape and body, in the paintings too; lifted,
        that is a grey patch. Patches (not folds) darker than the rest of the same cloth come up to it."""
        some = np.random.default_rng(1).permutation(len(p))[:3000]
        q, rgb, what = p[some], c[some, :3], stuff(c[some])[:, :2]
        same = np.abs(what[:, None] - what[None]).sum(-1) < ALIKE
        near = same & pale[some] & (np.linalg.norm(q[:, None] - q[None], axis=-1) < PATCHY)
        near |= np.eye(len(q), dtype=bool)
        here = near @ rgb / near.sum(1, keepdims=True)
        lit = here.sum(1)
        fair = np.array([np.median(here[m & (lit >= np.quantile(lit[m], 0.6))], axis=0) for m in same & (pale[some] | np.eye(len(q), dtype=bool))])
        up = np.where((pale[some] & (lit < SHADY * fair.sum(1)))[:, None], fair / np.maximum(here, 0.02), 1)
        tree = tree_of(q, np.flatnonzero(pale[some]))
        return np.array([up[[k[1] for k in tree.find_n(x, 6)]].mean(0) for x in p])

    def colour(self, p, n, texel, touch, part):
        """Paint and material at points p. Everything starts as what the generator's colour stands for; the straighter a painting
        looks at a spot, the more of it is that painting, unless it shows the wrong part there."""
        end, (hair, skin) = 3 + len(MATERIALS), FLESH
        locks = tree_of(self.high_v, np.flatnonzero(self.line < 0.5))
        trees = [locks if q < 0.05 else self.tree for q in part]     # thinned out, the edge of a lock may lie nearer to the brow behind it than to its own paint
        at = np.array([tree.find(q)[1] for tree, q in zip(trees, p)], dtype=int)
        for cam in (*self.cams.values(), *self.bare.values()):
            cam.prepare(texel)
        sure, line, rim, front = self.flesh[at], self.line[at], self.rim[at], self.cams['front']
        for i in np.flatnonzero(sure > 0.1):                         # between the vertices, or the hairline and the edge of a hood are saws
            near = trees[i].find_n(p[i], 4)
            w = np.array([1 / (q[2] + 1e-5) for q in near])
            some = [q[1] for q in near]
            sure[i], line[i], rim[i] = [w @ x[some] / w.sum() for x in (self.flesh, self.line, self.rim)]
        leaned = touch >= 0.5
        sure[leaned] = line[leaned] = rim[leaned] = 0                # that skin is the hand's
        flesh = sure > 0.5
        line = np.clip((line - 0.4) / 0.2, 0, 1)
        n = np.where(line[:, None] > 0.5, self.broad[at], n)          # an eye runs on under the brow
        drawn = front.pick(front.drawn, p) & (n @ front.toward > 0.1) & (line > 0.5)
        views, stained = self.look(p, n, sure), leaned.copy()
        beside = (touch > -0.5) & ~flesh
        for cam in self.bare.values():
            under = beside & cam.pick(cam.gone, p) & cam.sees(p, 0.08)
            stained |= under
            n = np.where((under & (n @ cam.toward < 0))[:, None], -n, n)        # where a hand was fused to a skirt its lining shows
        if self.bare:
            views = [(np.where(beside[:, None], b, a), np.where(beside, tb, ta)) for (a, ta), (b, tb) in zip(views, self.look(p, n, sure, self.bare))]
        views = [(c, tr * (touch < 1.5)) for c, tr in views]
        bare = np.concatenate([c[(tr > 0.3) & (c[:, skin] > 0.95), :3] for c, tr in views])
        tone = np.median(bare, axis=0) if len(bare) else np.zeros(3)

        def head_of(kinds, part, skinny):
            kinds[part] = 0
            kinds[part, hair - 3], kinds[part, skin - 3] = 1 - skinny[part], skinny[part]

        base = self.ought[at].copy()
        head_of(base[:, 3:], flesh, line)
        under, strayed, hide = self.under[at] if self.bare else base, np.zeros(len(p), bool), 3 + list(MATERIALS).index('hide')
        around = lambda q: (self.smooth(np.bincount(at, q * stained, len(self.high_v)), 12) / np.maximum(self.smooth(np.bincount(at, stained, len(self.high_v)), 12), 1e-6))[at]
        base = np.where(stained[:, None], under, base)
        base[flesh, :3] += (tone - base[flesh, :3]) * line[flesh, None]
        neck = (np.abs(p[:, 0]) < 0.25) & (np.abs(p[:, 2] - BASE['chin'] + NECK / 2) < NECK / 2)
        total, faced = np.where(stained, 1e-6, FAINT), 0          # nor is the shade of an arm the cloth's own colour
        acc = base * total[:, None]
        for k, (cam, (c, tr)) in enumerate(zip(self.cams.values(), views)):
            both = np.maximum(c[:, hair] + c[:, skin], 1e-6)
            head = both > 0.5                                  # hair is only read from hair, skin from skin
            of_hair, of_skin = c[:, end:end + 3], c[:, end + 3:end + 6]
            edge = (n @ cam.toward < 0.55) & ((k > 0) | (p[:, 2] < BASE['chin'] + 0.06))      # not the corner of an eye
            ink = (np.abs(of_skin - tone).sum(1) > 0.2) & (edge | (n[:, 2] < JAW) | neck)   # the line under the jaw, the shade it throws
            of_skin = np.where(ink[:, None], tone, of_skin)
            paint = np.where(head[:, None], of_hair + (of_skin - of_hair) * line[:, None], c[:, :3])
            off = np.abs(hue(paint) - hue(self.ought[at, :3])).sum(1)
            tr = tr * np.where((line > 0.5) | stained, 1, np.clip((FAR - off) / (0.4 * FAR), 0, 1))
            tint = np.abs(stuff(c)[:, :2] - stuff(under)[:, :2]).sum(1)
            light, was = c[:, :3].max(1), under[:, :3].max(1)
            stray = (tint > STRAY) | ((tint > STRAY / 3) & (light > GLARE * was)) | (np.abs(c[:, hide] - under[:, hide]) > 0.5)      # a bag hangs there, not the coat
            bare = list(self.bare.values())[k] if self.bare else None
            lent = stained & bare.pick(bare.gone, p) if bare else np.zeros(len(p), bool)      # painted in here; what another painting shows outright comes first
            tr = np.where(lent, LENT * tr, tr)
            stray = lent & ((around(stray) > SPECK) | (light < 0.6 * was))      # nor does the seam of a coat run down a leg
            strayed |= stray & (tr > 0.05 * LENT)
            tr = tr * ~stray
            tr = tr * np.where(head, np.maximum(1 - np.abs(line - c[:, skin] / both), 0.02), 1)
            skinny = line
            if k == 0:                                         # eyes, brows and the mouth are the front painting's own, line and all
                own = drawn & head & flesh
                paint, skinny = np.where(own[:, None], c[:, :3], paint), np.where(own, c[:, skin] / both, line)
                tr = np.where(own, np.clip(n @ cam.toward, 0, 1) ** 6, tr)       # under the tip of a lock too
                faced = np.clip((tr - 0.04) / 0.1, 0, 1) * skinny
            else:
                tr = tr * (1 - faced)                          # the profiles have no eyes
            kinds = c[:, 3:end].copy()
            head_of(kinds, head, skinny)
            acc, total = acc + np.c_[paint, kinds] * tr[:, None], total + tr
        out = acc / total[:, None]
        # where no painting looks there either, the cloth around it runs on
        leaned = stained & (total < 1e-4) & ~strayed
        behind = leaned & (touch > 1.5)
        if behind.any():                                       # behind an upper arm: more of the same coat, not of its trim or the scarf over it
            low, high = p[behind].min(0), p[behind].max(0)
            coat = np.flatnonzero((np.abs(touch) < 0.5) & ~flesh & (np.abs(p[:, 0]) < CHEST) & (p[:, 1] < high[1]) & (p[:, 2] > low[2]) & (p[:, 2] < high[2]))[::4]
            coat = coat[np.abs(out[coat, :3] - np.median(out[coat, :3], axis=0)).sum(1) < TRIM]
            tree = tree_of(p[coat])
            for i in np.flatnonzero(behind):
                near = tree.find_n(p[i], 48)
                w = np.array([1 / (q[2] + 0.02) for q in near])
                out[i] = w @ out[coat[[q[1] for q in near]]] / w.sum()
        leaned &= ~behind
        lender = np.flatnonzero(~leaned & (touch > -0.5) & ~flesh)
        if leaned.any() and len(lender):
            lender = lender[::8] if len(lender) > 1000 else lender
            tree = tree_of(p[lender])
            for i in np.flatnonzero(leaned):
                near = tree.find_n(p[i], 48)
                some, w = lender[[q[1] for q in near]], np.array([1 / (q[2] + 0.01) ** 2 for q in near])
                w = w * (out[some, :3].sum(1) >= np.median(out[some, :3].sum(1)))              # not the shade and the line around the hand
                out[i] = w @ out[some] / w.sum()
        light = out[:, :3].max(1)
        pale = (light - out[:, :3].min(1) < PALE * light) & (light > DARK) & (out[:, 2] < 1.08 * out[:, 0])      # bluer is the gloss on a blue cape
        # the brim of a wide hat counts as arm, it reaches past the shoulder
        sleeve = np.flatnonzero((touch < -0.5) & ~flesh & (p[:, 2] < BASE['chin']) & (out[:, 3 + list(MATERIALS).index('cloth')] > 0.5 * out[:, 3:].sum(1)))
        if len(sleeve) > 1000:
            out[sleeve, :3] *= np.where(pale[sleeve, None], self.unshade(p[sleeve], out[sleeve], pale[sleeve]), 1)
        out[:, 3:] /= np.maximum(out[:, 3:].sum(1, keepdims=True), 1e-6)
        out[:, :3] *= 1 - CONTACT * (4 * rim * (1 - rim) * flesh * ~drawn)[:, None]      # drawn in every painting
        return out, total > 2 * FAINT


class Plume:
    """A feather: one sheet with the outline it has in the left painting, stuck in the hat at the quill, leaning on its side and bending out and back, painted by that painting alone."""

    def __init__(self, cam, outline, mask, painting, v, t):
        self.cam, self.painting = cam, fill(painting, mask.astype(float))
        corners = np.array(outline, dtype=float)
        inner = np.stack(np.meshgrid(np.arange(cam.w // 9) * 9.0, np.arange(cam.h // 9) * 9.0), -1).reshape(-1, 2)
        inner = inner[within(outline, *inner.T)]
        points, _, faces, *_ = delaunay_2d_cdt([tuple(q) for q in np.concatenate([corners, inner])], [], [list(range(len(corners)))], 1, 1e-4)
        q = np.array([tuple(p) for p in points])
        # what the painting sees of the hat behind every point: the surface to lie on
        hat, sight = BVHTree.FromPolygons(v.tolist(), t.tolist()), lambda d: np.stack([np.full(len(q), d), (q[:, 0] - cam.cx) * (1 - d * cam.persp) / cam.k + cam.ahead,
            cam.height / 2 - (q[:, 1] - cam.cy + cam.height / 2 * cam.k) * (1 - d * cam.persp) / cam.k], -1)
        hits = [hat.ray_cast(a, b - a)[0] for a, b in zip(sight(1.0), sight(0.0))]
        under = np.array([-9.0 if h is None else h[0] for h in hits])
        end = corners[[0, -1]].mean(0)                     # of the quill: every outline starts and ends there
        root, back = np.linalg.norm(q - end, axis=1) / cam.k < QUILL, np.maximum(q[:, 0] - end[0], 0) / cam.k
        # first it leans on the hat, then all of it opens outward: what hangs parallel to the side of the head is a needle from the front
        depth = under[root].max() - LEAN * (end[1] - q[:, 1]) / cam.k
        need = under + np.where(root, -CLEAR, CLEAR) - depth
        a, b = np.unique(np.sort([(f[i], f[i - 1]) for f in faces for i in range(3)], axis=1), axis=0).T
        a, b = np.r_[a, b], np.r_[b, a]
        around = lambda x: np.bincount(a, x[b], len(q)) / np.bincount(a, minlength=len(q))
        lift, sail = np.where(root, need, np.maximum(need, 0)), np.zeros(len(q))
        for _ in range(60):                                # where the hat bulges the feather rides over it, without a dent; and its own middle is blown out like a sail
            lift, sail = np.where(root, need, np.maximum(around(lift), need)), np.where(np.arange(len(q)) < len(corners), 0, around(sail) + 1)
        depth += lift + SPREAD * back * (back / back.max()) ** 0.3 + CAMBER * sail / sail.max()
        k = cam.k / (1 - depth * cam.persp)
        self.v = np.stack([depth, (q[:, 0] - cam.cx) / k + cam.ahead, cam.height / 2 - (q[:, 1] - cam.cy + cam.height / 2 * cam.k) / k], -1)
        self.t = np.array([f for f in faces if len(f) == 3])
        n, _ = face_normals(self.v, self.t)
        self.t[n[:, 0] < 0] = self.t[n[:, 0] < 0][:, ::-1]
        self.n = vertex_normals(self.v, self.t)
        self.lab, self.island = np.full(len(self.t), 1), np.zeros(len(self.t), int)
        self.scale, self.touch, self.part, self.w, self.cams = np.full(len(self.t), 1.0), np.zeros(len(self.v)), np.zeros(len(self.v)), {'head': np.ones(len(self.v))}, {'left': cam}

    def colour(self, p, n, texel, touch, part):
        x, y, _ = self.cam.project(p)
        soft = box(self.painting, max(1, round(self.cam.k / texel / 2.5)))
        out = np.zeros((len(p), 3 + len(MATERIALS)))
        out[:, :3], out[:, 3 + list(MATERIALS).index('cloth')] = bend(soft, None, y - 0.5, x - 0.5, True), 1
        return out, np.ones(len(p), bool)


class Rod:
    """A three-sided stick: stations (how far along, half its width, colour, material) between two points. No painting has it."""

    def __init__(self, start, end, stations):
        start, end = np.array(start, dtype=float), np.array(end, dtype=float)
        self.start, along = start, end - start
        self.length = np.linalg.norm(along)
        self.along = along / self.length
        side = np.cross(self.along, [0, 0, 1] if abs(self.along[2]) < 0.9 else [1, 0, 0])
        side /= np.linalg.norm(side)
        over = np.cross(self.along, side)
        self.stations = stations
        ring = np.array([np.cos(a) * side + np.sin(a) * over for a in np.radians((90, 210, 330))])
        self.v = np.concatenate([start + self.along * x * self.length + ring * half for x, half, *_ in stations])
        k = 3 * np.arange(len(stations) - 1)[:, None, None]
        self.t = np.concatenate([(np.array([[a, b, b + 3], [a, b + 3, a + 3]]) + k).reshape(-1, 3) for a, b in ((0, 1), (1, 2), (2, 0))])
        self.n = np.tile(ring, (len(stations), 1))
        n, _ = face_normals(self.v, self.t)
        if (n * self.n[self.t[:, 0]]).sum() < 0:
            self.t, n = self.t[:, ::-1], -n
        self.island = np.repeat(np.arange(3), 2 * (len(stations) - 1))
        toward = np.array([VIEWS[k][1] for k in VIEWS] + [(0, 0, 1), (0, 0, -1)], dtype=float)
        whole = np.array([n[self.island == i].sum(0) for i in range(3)])
        self.lab = (whole @ toward.T).argmax(1)[self.island]
        self.scale, self.touch, self.part, self.cams = np.full(len(self.t), 0.5), np.zeros(len(self.v)), np.zeros(len(self.v)), {}

    def colour(self, p, n, texel, touch, part):
        x = (p - self.start) @ self.along / self.length
        k = np.clip(np.searchsorted([q[0] for q in self.stations], x) - 1, 0, len(self.stations) - 2)
        out = np.zeros((len(p), 3 + len(MATERIALS)))
        out[:, :3] = np.array([q[2] for q in self.stations])[k]
        out[np.arange(len(p)), 3 + np.array([list(MATERIALS).index(q[3]) for q in self.stations])[k]] = 1
        return out, np.ones(len(p), bool)


LINEN, WOOD, STEEL, DOWN = (0.86, 0.79, 0.62), (0.60, 0.40, 0.22), (0.74, 0.76, 0.80), (0.95, 0.91, 0.82)


def archery(bow, spec):
    """The generated string is stiff: off with it. In its place one that bends in the middle, and an arrow, both in the bow's own space."""
    high, back = spec['height'], spec['string']
    wood = ~((bow.v[bow.t][:, :, 1] > 0.104) & (np.abs(bow.v[bow.t][:, :, 2] / high - 0.5) < 0.4)).any(1)
    bow.t, bow.is_head = bow.t[wood], bow.is_head[wood]
    middle = np.array([0, back, spec['grip'] * high])
    ends = [np.array([0, back, z * high]) for z in (0.07, 0.93)]
    line = (0, 0.006, LINEN, 'hide'), (1, 0.006, LINEN, 'hide')
    arrow = Rod(middle, middle - [0, 0.86, 0], ((0, 0.007, WOOD, 'hide'), (0.03, 0.03, DOWN, 'cloth'), (0.13, 0.026, WOOD, 'hide'), (0.14, 0.009, WOOD, 'hide'), (0.90, 0.009, STEEL, 'metal'), (0.905, 0.026, STEEL, 'metal'), (1, 0.001, STEEL, 'metal')))
    arrow.bones = [ARROW] * len(arrow.v)
    return middle, [arrow] + [bones(Rod(e, middle, line), ('handslot.l', STRING)) for e in ends]


def bones(rod, names):
    """Each end of it hangs on its own bone."""
    rod.bones = [names[0]] * 3 + [names[1]] * 3
    return rod


def locks(hair, t, z):
    """Of everything coloured like hair (arrows have feathers too), what grows on the head."""
    label = components(t[hair[t].all(1)], len(z))
    top = np.full(len(z), -9.0)
    np.maximum.at(top, label, z)
    return hair & (top[label] > BASE['chin'] + 0.25)


def tree_of(points, some=None):
    some = range(len(points)) if some is None else some
    tree = KDTree(len(some))
    for i in some:
        tree.insert(points[i], int(i))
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
    body = Piece(src, name, mk['height'], mk['brim'], body=True, ahead=mk['ahead'])
    v, t = body.shell
    made_of = lambda *m: body.by_colour([3 + list(MATERIALS).index(k) for k in m])[body.nearest(v)] > 0.6
    cloth = made_of('cloth')
    mk = fit_hands(v, cloth, mk)
    off, past = off_arm(v, mk)
    bag = made_of('hide') & (made_of('skin')[(off < 0.05) & (past > 0.03)].mean() > 0.5)          # a bare hand resting on a bag
    cloth |= bag
    rig = rigging.load(characters_dir, sorted(set(ROLE_CFG[role]['anims'].values())), mk)
    pose, joints = lower_arms(rig, mk)

    def raised(v, w):
        """Back to the rest pose the clips expect, arms out; and the matrices that did it."""
        inv = np.linalg.inv(np.einsum('vb,bij->vij', w, np.array([pose[b] for b in BONES])))
        return np.einsum('vij,vj->vi', inv[:, :3, :3], v) + inv[:, :3, 3], inv

    wide = role == 'RANGER'                                # nobody else lifts an arm out to the side
    # which cloth goes with an archer's arm was tuned while the body stood `ahead` of the bones: it is sorted there, and turned about the joints where they are
    shift = np.array([0, mk['ahead'] if wide else 0, 0])
    q = v - shift
    mq = fit_hands(q, cloth, mk)
    w = tidy(heat_weights(q, (q, t), lower_arms(rig, mq)[1], mq, cloth), q, mq, cloth, t, wide)
    hair = locks(made_of('hair'), t, v[:, 2])
    w[hair] = 0                                            # a ponytail on a pauldron still belongs to the head
    w[hair, BONES.index('head')] = np.clip((v[hair, 2] - mk['chin']) / 0.5 + 1, 0.35, 1)
    w[hair, BONES.index('chest')] = 1 - w[hair, BONES.index('head')]
    fore = [BONES.index(f'{b}.{s}') for b in ('lowerarm', 'hand') for s in 'lr']
    w[bag, BONES.index('hips')] += w[np.ix_(bag, fore)].sum(1)                      # and the bag does not come off with it
    w[np.ix_(bag, fore)] = 0
    cloak = np.zeros(len(v), bool)
    if wide:
        cloak[off_cloak(w, q, mq, cloth, hue(body.ought[body.nearest(v), :3]))] = True
    load = on_back(q, t, mq, hair | made_of('hair'))
    back = body.cams['back']
    outlined = lambda line: back.pick(within(line, *np.meshgrid(np.arange(back.w) + 0.5, np.arange(back.h) + 0.5)), v)
    behind = q[:, 1] > mk['shoulder'][1]
    if name in ARROWS:
        load |= outlined(ARROWS[name]) & (q[:, 1] > mk['shoulder'][1] + BACK)
    if name in BRAIDS:
        down_the_back(w, v, np.flatnonzero(outlined(BRAIDS[name]) & behind & ~cloth), np.flatnonzero(cloth & behind & (np.abs(v[:, 0]) < CHEST)), mk['chin'])
    w[load, BONES.index('chest')] += w[load, BONES.index('head')]
    w[load, BONES.index('head')] = 0
    # the generator fuses what touches (a glove on a skirt); once the arm lifts those faces would span the gap
    held = lambda q: q[:, [BONES.index(f'{b}.{s}') for b in ('lowerarm', 'hand') for s in 'lr']].sum(1) > 0.5
    limb = lambda q: q[:, [BONES.index(f'{b}.{s}') for b in ('upperarm', 'lowerarm', 'hand') for s in 'lr']].sum(1) > 0.5
    edge = lambda q: np.linalg.norm(q[t] - q[np.roll(t, 1, axis=1)], axis=2)
    off, past = off_arm(v, mk)
    for last in (False, True):
        up, _ = raised(v, w)
        arm = held(w)[t].sum(1)
        fused = (hair[t].sum(1) % 3 > 0) & (w[t][:, :, BONES.index('head')].min(1) < 0.3)              # hair stuck to a shoulder
        fused |= cloak[t].sum(1) % 3 > 0                               # or a cloak to the sleeve it hangs beside
        if wide:                                           # or that sleeve to the coat, from the armpit down
            fused |= (limb(w)[t].sum(1) % 3 > 0) & (under_arm(q, mq)[t].max(1) > 0)
        whole = ((edge(up) < 2.2 * edge(v)) | (edge(up) < 0.03)).all(1) | (((arm == 0) | (arm == 3)) & ~fused)       # a cape may stretch
        if name in ARROWS:                                 # out of the pigtail: the head turns, they do not
            whole &= (load[t].sum(1) % 3 == 0) | (w[t][:, :, BONES.index('head')].max(1) < 0.5)
        label = components(t[whole], len(v))
        group = label[t[whole][:, 0]]
        names, count = np.unique(group, return_counts=True)
        if last:
            whole[np.nonzero(whole)[0][~np.isin(group, names[count >= LOOSE])]] = False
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
    t = t[outside(up, t)]
    piece = components(t, len(v))[t[:, 0]]
    beside = lambda p: wide and CHEST / 2 < abs(p[0]) < mk['shoulder'][0] + 0.05 and abs(p[1] - shift[1] - mk['shoulder'][1]) < 2 * BACK and mk['elbow'][2] - 0.05 < p[2] < mk['shoulder'][2]
    w = four(body.thin_out(t[np.bincount(piece)[piece] >= LOOSE], TRIANGLES, w, beside))         # what hid a shred between cloak and sleeve is gone
    # what a hand rested on carries the hand's paint
    body.touch = np.array([-1 if mine else sleeves.find(p)[2] < TOUCH for p, mine in zip(body.v, held(w))], dtype=float)
    body.n = np.where(body.touch[:, None] > 0.5, body.own, body.n)
    arm = w[:, [BONES.index(f'{b}.{s}') for b in ('upperarm', 'lowerarm', 'hand') for s in 'lr']].sum(1) > ARM
    arm |= (np.abs(body.v[:, 0]) > mk['shoulder'][0]) & (body.v[:, 2] > mk['elbow'][2] - ELBOW)
    body.touch[arm] = -1
    if wide:                                               # the side of the coat behind the upper arm is in no painting
        x, y, z = (body.v - shift).T
        chest, paint = (z > mk['elbow'][2]) & (z < mk['shoulder'][2] - PIT + 0.05) & (y < mk['shoulder'][1] + BACK) & ~limb(w), body.ought[body.nearest(body.v), :3]
        coat = np.median(hue(paint[chest & (np.abs(x) < CHEST)]), axis=0)
        side = np.flatnonzero(chest & (body.own[:, 0] * np.sign(x) > 0) & (np.abs(x) > CHEST) & (np.abs(hue(paint) - coat).sum(1) < CLOAK))
        faces, on_arm = BVHTree.FromPolygons(body.v.tolist(), body.t.tolist()), limb(w)[body.t].all(1)
        met = [faces.ray_cast(body.v[i] + [np.sign(x[i]) * 0.01, 0, 0], (np.sign(x[i]), 0, 0))[2] for i in side]
        body.touch[side[[f is not None and on_arm[f] for f in met]]] = HIDDEN
    body.lift_arms(arm, held(w))
    body.is_head = (w[body.t][:, :, BONES.index('head')].mean(1) > 0.5) * (1 + (body.part[body.t].mean(1) > 0.5))      # 2 on its skin: a brow next to a lock in one island bleeds into its edge
    body.rest, inv = raised(body.v, w)
    n = np.einsum('vji,vj->vi', np.linalg.inv(inv)[:, :3, :3], body.n)
    size = np.linalg.norm(n, axis=1, keepdims=True)
    body.rest_n = np.where(size > 1e-6, n / np.maximum(size, 1e-6), [0, 0, 1])      # a corner without area
    look = np.radians(HEAD_TILT) * w[:, BONES.index('head')]
    neck = np.array([0, mk['head'][1], mk['chin']])
    turn = lambda q, look: np.stack([q[:, 0], q[:, 1] * np.cos(look) + q[:, 2] * np.sin(look), q[:, 2] * np.cos(look) - q[:, 1] * np.sin(look)], -1)
    body.rest, body.rest_n = turn(body.rest - neck, look) * (1 + (HEAD_GROW - 1) * w[:, [BONES.index('head')]]) + neck, turn(body.rest_n, look)
    body.w = {b: w[:, k] for k, b in enumerate(BONES)}
    palms, things, string = {}, {}, None
    for spec in [*props_of(name), *({'hand': s, 'thick': 0.016, 'across': True} for s in FISTS.get(role, ''))]:
        s = spec['hand']
        if 'thick' in spec:                                       # `across` the fingers whatever way the thing itself hangs
            axis = (0, -1, 0) if 'across' in spec else held_as(spec)[:, 2]
            palms[s] = close(body.rest, body.rest_n, body.t, w[:, BONES.index(f'hand.{s}')] > 0.5, np.array(rig.data.bones[f'wrist.{s}'].head_local), 1 if s == 'l' else -1, spec['thick'], axis)
    body.cut(1.0)
    pieces = [body]
    if body.plume:
        q = body.plume
        q.rest, q.rest_n = turn(q.v - neck, np.radians(HEAD_TILT)) * HEAD_GROW + neck, turn(q.n, np.radians(HEAD_TILT))
        pieces.append(q)
    for spec in props_of(name):
        q = Piece(src, spec['name'], spec['height'])
        q.flat = 'flat' in spec
        q.thin_out(q.shell[1][outside(*q.shell)], spec['triangles'])
        parts = []
        if 'string' in spec:
            string, parts = archery(q, spec)
        q.cut(spec['texel'])
        s = spec['hand']
        slot = f'handslot.{s}'
        r = held_as(spec)
        grip = palms[s] if 'thick' in spec else np.array(rig.data.bones[slot].head_local) + spec['at']
        lay = lambda p: (p - [*spec.get('centre', (0, 0)), spec['grip'] * spec['height']]) @ r.T + grip
        for part in (q, *parts):
            part.rest, part.rest_n = lay(part.v), part.n @ r.T
            names = getattr(part, 'bones', [slot] * len(part.v))
            part.w = {b: np.array([k == b for k in names], dtype=float) for b in set(names)}
            pieces.append(part)
        things[s] = q.rest
        string = lay(string) if parts else string
    stand(rig, name, {k: bpy.data.actions[clip] for k, clip in ROLE_CFG[role]['anims'].items()}, palms, things, string)

    base = np.cumsum([0] + [len(q.v) for q in pieces])
    owner = np.concatenate([np.full(len(q.t), k) for k, q in enumerate(pieces)])
    v, normal = np.concatenate([q.v for q in pieces]), np.concatenate([q.n for q in pieces])
    t = np.concatenate([q.t + b for q, b in zip(pieces, base)])
    lab = np.concatenate([q.lab for q in pieces])
    starts = np.cumsum([0] + [len(q.t) for q in pieces])
    island = np.concatenate([q.island + b for q, b in zip(pieces, starts)])
    uv = unwrap(v, t, lab, island, np.concatenate([q.scale for q in pieces]))
    size = ATLAS * OVER
    tri, bary = rasterise(uv, size, np.einsum('fcx,fx->fc', v[t], DIRS[lab % 10]))
    j, i = np.nonzero(tri >= 0)
    f = tri[j, i]
    b = bary[j, i][..., None]
    p, n = (v[t[f]] * b).sum(1), (normal[t[f]] * b).sum(1)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    texel = size * np.sqrt((np.abs(np.cross(uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0])).sum()) / (2 * face_normals(v, t)[1].sum()))
    touch, part = ((np.concatenate(q)[t[f]] * b[..., 0]).sum(1) for q in ([q.touch for q in pieces], [q.part for q in pieces]))
    colour, seen = np.zeros((len(p), 3 + len(MATERIALS))), np.zeros(len(p), bool)
    for k, q in enumerate(pieces):
        m = owner[f] == k
        if getattr(q, 'flat', False):                             # the corners of a box look nowhere
            n[m] = face_normals(v, t)[0][f[m]]
        colour[m], seen[m] = q.colour(p[m], n[m], texel, touch[m], part[m])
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
        'fit': [[round(float(c.iou), 2) for c in q.cams.values()] for q in pieces],
        'bent': [[c.agree for c in q.cams.values()] for q in pieces]}), f'{time.time() - began:.0f}s', flush=True)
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
        preview.render(rig_, obj_, ROLE_CFG[role_]['anims'], os.path.join(out, unit + '.png'))

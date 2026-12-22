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
from marks import HEIGHT, marks_of  # noqa: E402
from mesh import compact, components, decimate, face_normals, import_mesh, islands_of, mesh_object, neighbours, outside, vertex_normals  # noqa: E402
from painting import MATERIALS, VIEWS, Camera, fill, read_view  # noqa: E402
from props import props_of  # noqa: E402
from role_cfg import ROLE_CFG  # noqa: E402
from skin import BONES, heat_weights, lower_arms, tidy  # noqa: E402

TRIANGLES = 7500
ATLAS, OVER = 512, 3    # baked OVER times larger, then averaged down
HEAD_TEXEL = 1.45       # the face gets more of the atlas than the boots
GUTTER = 2
VIVID, BRIGHT = 1.18, 1.12     # see grade()
HEAD_TILT = 9           # degrees the face looks up: the battle camera sits high above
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

    def __init__(self, src, name, height, triangles):
        self.high_v, self.high_t, self.high_c = import_mesh(os.path.join(src, name + '.glb'), height)
        self.high_n = vertex_normals(self.high_v, self.high_t)
        broad = np.stack([self.smooth(c, 60) for c in self.high_n.T], -1)          # the head without brows and lids
        self.broad = broad / np.maximum(np.linalg.norm(broad, axis=1, keepdims=True), 1e-9)
        self.shell = v, t = decimate(self.high_v, self.high_t, 60000)              # still closed: bone heat needs an inside
        self.v, self.t = decimate(*compact(v, t[outside(v, t)]), triangles)
        self.cams = {k: Camera(k, read_view(src, name, k), self.high_v, height) for k in VIEWS}
        self.tree = KDTree(len(self.high_v))
        for i, p in enumerate(self.high_v):
            self.tree.insert(p, i)
        self.tree.balance()
        n = self.high_n[self.nearest(self.v)] * 0.6 + vertex_normals(self.v, self.t) * 0.4
        self.n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        self.is_head = np.zeros(len(self.t), dtype=int)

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

    def skin_line(self, hair, skin):
        """Per generated vertex: 1 on skin, 0 on hair. The paintings and the generator each miss a lock by a few pixels, so
        all of them vote and the votes are averaged along the surface: one clean line, wherever it is looked at from."""
        views = [cam.sample(self.high_v, self.high_n) for cam in self.cams.values()]
        num, den, mean = np.zeros(len(self.high_v)), np.full(len(self.high_v), 1e-6), []
        for m in (hair, skin):
            hit = np.concatenate([self.high_c[(tr > 0.3) & (c[:, m] > 0.95)] for c, tr in views])
            mean.append(np.median(hit, axis=0) if len(hit) > 200 else None)
        if mean[0] is not None and mean[1] is not None:
            axis = mean[1] - mean[0]
            num += np.clip((self.high_c - mean[0]) @ axis / max(axis @ axis, 1e-6), 0, 1)
            den += 1
        for name, (c, tr) in zip(self.cams, views):
            w = tr ** 0.33 * (c[:, hair] + c[:, skin] > 0.5) * (6 if name == 'front' else 2)       # wider than for colour
            num, den = num + w * c[:, skin] / np.maximum(c[:, hair] + c[:, skin], 1e-6), den + w
        return self.smooth(num, 60) / self.smooth(den, 60)

    def colour(self, p, n, own, texel):
        acc, total = 0, 1e-9
        at = self.nearest(p)
        made = self.high_c[at]                              # the generator's own colour
        names = list(MATERIALS)
        hair, skin = 3 + names.index('hair'), 3 + names.index('skin')
        for cam in self.cams.values():
            cam.prepare(texel)
        line = np.clip((self.skin_line(hair, skin)[at] - 0.4) / 0.2, 0, 1)
        n = np.where(line[:, None] > 0.5, self.broad[at], n)          # an eye runs on under the brow
        views = [cam.sample(p, n) for cam in self.cams.values()]
        c, tr = views[0]
        both = c[:, hair] + c[:, skin]
        straight = np.clip((tr - 0.2) / 0.2, 0, 1) * (both > 0.5)     # the front painting looks right at it: its own line, mouth in a beard and all
        line = line + (c[:, skin] / np.maximum(both, 1e-6) - line) * straight
        bare = np.concatenate([c[(tr > 0.3) & (c[:, skin] > 0.95), :3] for c, tr in views])
        tone = np.median(bare, axis=0) if len(bare) else np.zeros(3)
        for k, cam in enumerate(self.cams.values()):
            c, tr = views[k]
            end = 3 + len(names)
            head = c[:, hair] + c[:, skin] > 0.5            # hair is only read from hair, skin from skin
            of_hair, of_skin = c[:, end:end + 3], c[:, end + 3:end + 6]
            ink = (np.abs(of_skin - tone).sum(1) > 0.2) & (n @ cam.toward < 0.55)          # the line under the jaw
            of_skin = np.where(ink[:, None], tone, of_skin)
            agree = 1 - np.abs(line - c[:, skin] / np.maximum(c[:, hair] + c[:, skin], 1e-6))
            tr = tr * np.where(head, np.maximum(agree, 0.02), 1)
            apart = of_hair + (of_skin - of_hair) * line[:, None]
            c = c[:, :end].copy()
            c[head, :3] = (apart + (c[:, :3] - apart) * (straight * (k == 0))[:, None])[head]
            c[head, 3:] = 0
            c[head, hair], c[head, skin] = 1 - line[head], line[head]
            views[k] = c, tr
        for k, (col, trust) in enumerate(views):
            trust = trust * np.where(own == k, 8, 1)
            acc, total = acc + col * trust[:, None], total + trust
        seen = total > 1e-6
        out = np.where(seen[:, None], acc / total[:, None], 0)
        near = KDTree(int(seen.sum()))                      # and the material of the closest painted spot
        kinds = out[seen, 3:]
        for i, q in enumerate(p[seen]):
            near.insert(q, i)
        near.balance()
        closest = np.array([near.find(q)[1] for q in p[~seen]], dtype=int)
        out[~seen, 3:] = kinds[closest]
        head = ~seen & (out[:, hair] + out[:, skin] > 0.5)
        out[head, 3:] = 0
        out[head, hair], out[head, skin] = 1 - line[head], line[head]
        # its colour: the generator's, pulled by rank to what the paintings show on the same material
        kind, steps = out[:, 3:].argmax(1), np.linspace(0, 100, 33)
        for m in range(len(MATERIALS)):
            known, blank = seen & (kind == m), ~seen & (kind == m)
            known = known if known.sum() > 500 else seen
            for ch in range(3):
                out[blank, ch] = np.interp(made[blank, ch], np.percentile(made[known, ch], steps), np.percentile(out[known, ch], steps))
        out[head & (line > 0.5), :3] = tone                 # the generator prints a second pair of eyes
        out[:, 3:] /= np.maximum(out[:, 3:].sum(1, keepdims=True), 1e-6)
        return out, seen


def grade(c, share):
    """The paintings are made for white paper; on the battlefield a 60 px figure has to stand out."""
    grey = (c @ [0.299, 0.587, 0.114])[:, None]
    top = c.max(1)
    steel = share['metal'] * ((top - c.min(1)) < 0.28 * top)           # gold keeps its colour, steel loses stray tints
    c = grey + (c - grey) * (1 + (VIVID - 1) * (share['cloth'] + share['hide']) - 0.55 * steel)[:, None]
    return np.clip(c * np.minimum(BRIGHT, 1 / np.maximum(c.max(1), 1e-6))[:, None], 0, 1)


def build(characters_dir, src, out_dir, name):
    began = time.time()
    _, role, _ = name.upper().split('_')
    mk = marks_of(name)
    rig = rigging.load(characters_dir, sorted(set(ROLE_CFG[role]['anims'].values())), mk)
    pose, joints = lower_arms(rig, mk)

    body = Piece(src, name, HEIGHT, TRIANGLES)
    w = tidy(heat_weights(body.v, body.shell, joints, mk), body.v, mk)
    body.is_head = (w[body.t][:, :, BONES.index('head')].mean(1) > 0.5).astype(int)
    # back to the rest pose the clips expect
    blend = np.einsum('vb,bij->vij', w, np.array([pose[b] for b in BONES]))
    inv = np.linalg.inv(blend)
    body.rest = np.einsum('vij,vj->vi', inv[:, :3, :3], body.v) + inv[:, :3, 3]
    n = np.einsum('vji,vj->vi', blend[:, :3, :3], body.n)
    body.rest_n = n / np.linalg.norm(n, axis=1, keepdims=True)
    look = np.radians(HEAD_TILT) * w[:, BONES.index('head')]
    neck = np.array([0, mk['head'][1], mk['chin']])
    turn = lambda q: np.stack([q[:, 0], q[:, 1] * np.cos(look) + q[:, 2] * np.sin(look), q[:, 2] * np.cos(look) - q[:, 1] * np.sin(look)], -1)
    body.rest, body.rest_n = turn(body.rest - neck) * (1 + (HEAD_GROW - 1) * w[:, [BONES.index('head')]]) + neck, turn(body.rest_n)
    body.w = {b: w[:, k] for k, b in enumerate(BONES)}
    # the generator fuses what touches (a glove on a skirt); once the arm lifts those faces would span the gap
    edge = lambda q: np.linalg.norm(q[body.t] - q[np.roll(body.t, 1, axis=1)], axis=2)
    whole = ((edge(body.rest) < 2.2 * edge(body.v)) | (edge(body.rest) < 0.05)).all(1)
    group = components(body.t[whole], len(body.v))[body.t[whole][:, 0]]
    names, count = np.unique(group, return_counts=True)
    whole[np.nonzero(whole)[0][~np.isin(group, names[count >= 24])]] = False
    body.t, body.is_head = body.t[whole], body.is_head[whole]
    body.cut(1.0)
    pieces = [body]
    for spec in props_of(name):
        q = Piece(src, spec['name'], spec['height'], spec['triangles'])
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
    colour, seen = np.zeros((len(p), 3 + len(MATERIALS))), np.zeros(len(p), bool)
    for k, q in enumerate(pieces):
        m = owner[f] == k
        colour[m], seen[m] = q.colour(p[m], n[m], lab[f[m]] % 10, texel)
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
    print('UNIT', name, json.dumps({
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

"""Plain triangle meshes as numpy arrays: vertices (n, 3) and triangles (m, 3). Offline, Blender 4.5."""
import math

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree


def import_mesh(path, height):
    """Vertices (scaled to `height`, feet on 0, centred), triangles, vertex colours of the generated mesh."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    verts, tris, cols, base = [], [], [], 0
    for o in new:
        if o.type != 'MESH':
            continue
        m = o.data
        m.calc_loop_triangles()
        v = np.empty(len(m.vertices) * 3)
        m.vertices.foreach_get('co', v)
        mw = np.array(o.matrix_world)
        verts.append(v.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3])
        t = np.empty(len(m.loop_triangles) * 3, dtype=np.int64)
        m.loop_triangles.foreach_get('vertices', t)
        tris.append(t.reshape(-1, 3) + base)
        base += len(m.vertices)
        c = np.full((len(m.vertices), 3), 0.5)
        if m.color_attributes:
            a = m.color_attributes[0]
            raw = np.empty(len(a.data) * 4)
            a.data.foreach_get('color_srgb', raw)
            raw = raw.reshape(-1, 4)[:, :3]
            if a.domain == 'CORNER':
                loops = np.empty(len(m.loops), dtype=np.int64)
                m.loops.foreach_get('vertex_index', loops)
                c[loops] = raw
            else:
                c = raw
        cols.append(c)
    for o in new:
        bpy.data.objects.remove(o, do_unlink=True)
    v, t, c = np.concatenate(verts), np.concatenate(tris), np.concatenate(cols)
    lo, hi = v.min(0), v.max(0)
    v = (v - [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]]) * height / (hi[2] - lo[2])
    return v, t, c


def mesh_object(name, v, t):
    m = bpy.data.meshes.new(name)
    m.from_pydata(v.tolist(), [], t.tolist())
    o = bpy.data.objects.new(name, m)
    bpy.context.scene.collection.objects.link(o)
    return o


def arrays(o):
    m = o.data
    m.calc_loop_triangles()
    v = np.empty(len(m.vertices) * 3)
    m.vertices.foreach_get('co', v)
    t = np.empty(len(m.loop_triangles) * 3, dtype=np.int64)
    m.loop_triangles.foreach_get('vertices', t)
    return v.reshape(-1, 3), t.reshape(-1, 3)


def apply(o, kind, **settings):
    mod = o.modifiers.new('M', kind)
    for k, value in settings.items():
        setattr(mod, k, value)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=mod.name)


def components(t, n):
    """Connected-component label of every vertex."""
    root = np.arange(n)
    while True:
        low = root[t].min(1)
        new = root.copy()
        for k in range(3):
            np.minimum.at(new, t[:, k], low)
        new = new[new]
        if (new == root).all():
            return root
        root = new


HEM = 4                 # triangles of the 60000-triangle shell
PAPER, OPEN = 0.004, 0.1       # a feather: both sides see about as much of the sky, so neither is an inside; the upper one stays


def outside(v, t):
    """Faces somebody could ever see. Generated clothes are thick shells with a whole inner skin; it would eat half the texture."""
    tree = BVHTree.FromPolygons(v.tolist(), t.tolist())
    n, _ = face_normals(v, t)
    rays = [np.array([math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)])
            for e, turns in ((0.6, 12), (0.0, 12), (-0.6, 8), (1.2, 6)) for a in np.arange(turns) * math.tau / turns]
    centre = v[t].mean(1)
    seen = np.zeros(len(t), bool)
    for d in rays:
        for f in np.nonzero(~seen & (n @ d > 0.05))[0]:
            seen[f] = tree.ray_cast(centre[f] + n[f] * 0.002, d)[0] is None
    # and a hem around them: a raised arm or a turned head shows a little of what was tucked in
    pair = neighbours(t)
    for _ in range(HEM):
        seen = np.bincount(np.r_[pair[seen[pair[:, 1]], 0], pair[seen[pair[:, 0]], 1], np.flatnonzero(seen)], minlength=len(t)) > 0
    # both skins of a sheet would cross once they are coarse. The one that sees much less of the sky goes, if the other stays; materials are double sided
    sky = {}

    def open_to(f):
        if f not in sky:
            sky[f] = sum(tree.ray_cast(centre[f] + n[f] * 0.002, d)[0] is None for d in rays if n[f] @ d > 0.05)
        return sky[f]

    lining = np.zeros(len(t))
    for f in np.flatnonzero(seen):
        _, _, g, thick = tree.ray_cast(centre[f] - n[f] * 0.0002, -n[f], PAPER)
        if g is not None and seen[g] and n[g] @ n[f] < -0.5:
            more = (open_to(f) - open_to(g)) / len(rays)
            lining[f] = 1 if more + 2 * n[f, 2] * (abs(more) < OPEN) < 0 else -1
    for _ in range(8):
        lining = (lining + np.bincount(pair[:, 0], lining[pair[:, 1]], len(t)) + np.bincount(pair[:, 1], lining[pair[:, 0]], len(t))) / 4
    return seen & (lining < 0.2)


def compact(v, t):
    used = np.unique(t)
    index = np.full(len(v), -1)
    index[used] = np.arange(len(used))
    return v[used], index[t]




def decimate(v, t, count, w=None):
    """Fewer triangles, without the crumbs. With weights (n, bones) it gives those of the new vertices too."""
    v, t, *w = compact(v, t) + (() if w is None else (w[np.unique(t)],))
    o = mesh_object('Low', v, t)
    for k in range(w[0].shape[1] if w else 0):
        group = o.vertex_groups.new(name=str(k))
        for i in np.nonzero(w[0][:, k])[0]:
            group.add([int(i)], float(w[0][i, k]), 'REPLACE')
    apply(o, 'DECIMATE', ratio=min(1.0, count / len(t)), use_collapse_triangulate=True)
    v, t = arrays(o)
    if w:
        w = [np.zeros((len(v), w[0].shape[1]))]
        for i, vert in enumerate(o.data.vertices):
            for g in vert.groups:
                w[0][i, g.group] = g.weight
        w[0] /= np.maximum(w[0].sum(1, keepdims=True), 1e-6)
    bpy.data.objects.remove(o, do_unlink=True)
    lab = components(t, len(v))
    names, n = np.unique(lab[t[:, 0]], return_counts=True)
    keep = np.isin(lab[t[:, 0]], names[n >= 24])           # crumbs the generator left floating
    t = t[keep]
    return compact(v, t) + tuple(x[np.unique(t)] for x in w)


def cap(v, t, wanted=lambda rim: True):
    """Triangles that close the holes in t whose rim (vertex numbers, in order) is `wanted`: each gets the skin of least area."""
    a, b = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]).T
    key, back = a * len(v) + b, b * len(v) + a
    after = {}
    for i, j in zip(*(q[~np.isin(key, back)].tolist() for q in (b, a))):       # the new face runs the other way
        after.setdefault(i, []).append(j)
    out = []
    while after:
        path = [next(iter(after))]
        while path[-1] in after:
            i = path[-1]
            j = after[i].pop()
            if not after[i]:
                del after[i]
            if j in path:                                  # closed a loop; rims that touch in a point come apart here
                k = path.index(j)
                rim = path[k:]
                out += [[rim[q] for q in f] for f in span(v[rim])] if wanted(rim) else []
                del path[k + 1:]
            else:
                path.append(j)
    return np.array(out, dtype=np.int64).reshape(-1, 3)


def span(p):
    """Triangulation of a closed loop with the least total area."""
    n = len(p)
    best, via = np.zeros((n, n)), np.zeros((n, n), dtype=int)
    for gap in range(2, n):
        for i in range(n - gap):
            j, k = i + gap, np.arange(i + 1, i + gap)
            cost = best[i, k] + best[k, j] + np.linalg.norm(np.cross(p[k] - p[i], p[j] - p[i]), axis=1)
            at = int(cost.argmin())
            best[i, j], via[i, j] = cost[at], k[at]
    out, todo = [], [(0, n - 1)]
    while todo:
        i, j = todo.pop()
        if j - i > 1:
            k = int(via[i, j])
            out.append((i, k, j))
            todo += [(i, k), (k, j)]
    return out


def face_normals(v, t):
    n = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    area = np.linalg.norm(n, axis=1)
    return n / np.maximum(area, 1e-12)[:, None], area / 2


def vertex_normals(v, t):
    n, area = face_normals(v, t)
    out = np.zeros_like(v)
    for k in range(3):
        np.add.at(out, t[:, k], n * area[:, None])
    return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)


def neighbours(t):
    """Pairs of triangles that share an edge."""
    e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), axis=1)
    f = np.tile(np.arange(len(t)), 3)
    key = e[:, 0] * (e.max() + 1) + e[:, 1]
    order = np.argsort(key)
    same = key[order][1:] == key[order][:-1]
    return np.stack([f[order][:-1][same], f[order][1:][same]], axis=1)


def islands_of(pair, n):
    root = np.arange(n)
    while True:
        low = np.minimum(root[pair[:, 0]], root[pair[:, 1]])
        new = root.copy()
        np.minimum.at(new, pair[:, 0], low)
        np.minimum.at(new, pair[:, 1], low)
        new = new[new]
        if (new == root).all():
            return root
        root = new

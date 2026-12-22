"""Build the 3D unit models from code (offline, Blender 4.5).

Usage: blender -b --python-exit-code 1 -P build.py -- <characters_dir> <out_dir> [--only blue_tank_male,red_tank_male] [--preview | --motion]
Output: <out_dir>/skin_<team>_<role>_<body>.glb with one mesh, one 512 atlas and the role's clips. pack.mjs then shrinks it.
See docs/adr/0065-units-modelled-from-code.md.
"""
import argparse
import json
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '..', 'blender')]
import kit  # noqa: E402
import rig as rigging  # noqa: E402
import wardrobe  # noqa: E402
from fit import fit  # noqa: E402
from role_cfg import ROLE_CFG  # noqa: E402

ATLAS = 512            # one texture per unit; total memory stays what it was
SHEETS = os.environ.get('UNIT_SHEETS') or os.path.join(HERE, '..', '..', '..', 'art-source', 'units')     # painted by project.py's rules
GUTTER = 2             # texels repeated around each island
AO_STEP = 2            # one occlusion probe per 2 x 2 texels
AO_RAYS = 40
AO_REACH = 0.30        # occluder distance (model units; the unit is 2.2 tall)
AO_LIFT = 0.006        # start rays this far off the surface


def pack(sizes, size):
    """Skyline packing of (w, h) rectangles, tallest first. None when they do not fit."""
    sky = np.zeros(size, dtype=int)
    out = {}
    for name, (w, h) in sorted(sizes.items(), key=lambda kv: (-max(kv[1]), -min(kv[1]))):
        w, h = w + 2 * GUTTER, h + 2 * GUTTER
        if w > size:
            return None
        tops = np.lib.stride_tricks.sliding_window_view(sky, w).max(axis=1)
        x = int(np.argmin(tops))
        y = int(tops[x])
        if y + h > size:
            return None
        sky[x:x + w] = y + h
        out[name] = (x + GUTTER, y + GUTTER, w - 2 * GUTTER, h - 2 * GUTTER)
    return out


def layout(patches):
    """Largest common texel density that fits."""
    owners = [p for p in patches if p.share is None]
    lo, hi = 10.0, 400.0
    best = None
    for _ in range(18):
        mid = (lo + hi) / 2
        sizes = {p.name: tuple(min(ATLAS - 2 * GUTTER, max(4, round(s * mid * p.texel))) for s in p.size()) for p in owners}
        got = pack(sizes, ATLAS)
        if got:
            best, lo = got, mid
        else:
            hi = mid
    return best, lo


def ray_dirs(n):
    """Cosine-weighted fan around +Z (fixed set, no randomness between builds)."""
    i = np.arange(n) + 0.5
    r, a = np.sqrt(i / n), i * np.pi * (3 - np.sqrt(5))
    return np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], axis=-1)


def occlusion(bvh, pos, nrm, two_sided):
    dirs = ray_dirs(AO_RAYS)
    h, w = pos.shape[:2]
    out = np.ones((h, w))
    ref = np.where(np.abs(nrm[..., 2:]) < 0.9, [0.0, 0.0, 1.0], [1.0, 0.0, 0.0])
    t = np.cross(ref, nrm)
    t /= np.maximum(np.linalg.norm(t, axis=-1, keepdims=True), 1e-9)
    b = np.cross(nrm, t)
    cast = bvh.ray_cast
    for j in range(h):
        for i in range(w):
            n = nrm[j, i]
            world = dirs[:, :1] * t[j, i] + dirs[:, 1:2] * b[j, i] + dirs[:, 2:] * n
            o = Vector(pos[j, i] + n * AO_LIFT)
            hit = 0.0
            for d in world:
                dist = cast(o, Vector(d), AO_REACH)[3]
                if dist is not None:
                    hit += 1 - dist / AO_REACH
            out[j, i] = 1 - hit / AO_RAYS
    return out


def resize(a, w, h):
    y = np.clip((np.arange(h) + 0.5) * a.shape[0] / h - 0.5, 0, a.shape[0] - 1)
    x = np.clip((np.arange(w) + 0.5) * a.shape[1] / w - 0.5, 0, a.shape[1] - 1)
    j, i = np.floor(y).astype(int), np.floor(x).astype(int)
    j1, i1 = np.minimum(j + 1, a.shape[0] - 1), np.minimum(i + 1, a.shape[1] - 1)
    fy, fx = (y - j)[:, None], (x - i)[None, :]
    return (a[j][:, i] * (1 - fx) + a[j][:, i1] * fx) * (1 - fy) + (a[j1][:, i] * (1 - fx) + a[j1][:, i1] * fx) * fy


def triangles_of(patch, start):
    rows, cols = patch.p.shape[:2]
    p = patch.p
    faces = []
    for r in range(rows - 1):
        for c in range(cols - 1):
            q = [(r, c), (r, c + 1), (r + 1, c + 1), (r + 1, c)]
            if patch.flip:
                q.reverse()
            for tri in ((q[0], q[1], q[2]), (q[0], q[2], q[3])):
                a, b, d = (p[t] for t in tri)
                if np.linalg.norm(np.cross(b - a, d - a)) > 1e-7:      # skip collapsed ones
                    faces.append([start + t[0] * cols + t[1] for t in tri])
    return faces


def assemble(patches, stem, out_dir, painted=None):
    islands, density = layout(patches)
    verts, faces = [], []
    starts = {}
    for p in patches:
        starts[p.name] = len(verts)
        faces += triangles_of(p, len(verts))
        verts += [Vector(v) for v in p.p.reshape(-1, 3)]
    # occlusion sees the T pose; weapons and shields sit far from the body there, so they only occlude themselves
    bvh = BVHTree.FromPolygons(verts, faces)

    atlas = np.zeros((ATLAS, ATLAS, 4))
    atlas[..., 3] = 1
    for p in patches:
        if p.share is not None:
            continue
        x, y, w, h = islands[p.name]
        lw, lh = max(2, w // AO_STEP), max(2, h // AO_STEP)
        probe = kit.Ctx(p, lw, lh, None)
        ao = occlusion(bvh, probe.at, probe.n, p.two_sided)
        c = kit.Ctx(p, w, h, np.clip(resize(ao, w, h), 0, 1))
        col = p.paint(c)
        if painted:
            col = painted.over(p, c, col)
        tile = np.concatenate([np.clip(col, 0, 1), np.clip(c.alpha, 0, 1)[..., None]], axis=-1)
        padded = np.pad(tile, ((GUTTER, GUTTER), (GUTTER, GUTTER), (0, 0)), mode='edge')
        atlas[y - GUTTER:y + h + GUTTER, x - GUTTER:x + w + GUTTER] = padded

    image = bpy.data.images.new('UnitAtlas', ATLAS, ATLAS, alpha=True)
    image.colorspace_settings.name = 'sRGB'
    image.alpha_mode = 'CHANNEL_PACKED'
    image.pixels.foreach_set(atlas.astype(np.float32).ravel())     # row 0 = bottom, same as v
    image.filepath_raw = os.path.join(out_dir, stem + '_atlas.png')
    image.file_format = 'PNG'
    image.save()
    image = bpy.data.images.load(image.filepath_raw)
    image.alpha_mode = 'CHANNEL_PACKED'

    mesh = bpy.data.meshes.new('Unit')
    mesh.from_pydata(verts, [], faces)
    uv = np.concatenate([_uv(p, islands) for p in patches])
    nrm = np.concatenate([p.n.reshape(-1, 3) for p in patches])
    loops = np.empty(len(mesh.loops), dtype=np.int32)
    mesh.loops.foreach_get('vertex_index', loops)
    mesh.uv_layers.new(name='UVMap').data.foreach_set('uv', uv[loops].ravel())
    kind = np.concatenate([np.tile([1, *(1 - np.array(getattr(p.paint, 'kind', (0, 0)))), 1], (p.p[..., 0].size, 1)) for p in patches])
    mesh.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', kind.astype(np.float32).ravel())
    mesh.shade_smooth()
    mesh.normals_split_custom_set_from_vertices(nrm.tolist())

    mat = bpy.data.materials.new('UnitAtlas')
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes['Principled BSDF']
    tex = mat.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image = image
    mat.node_tree.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    mat.node_tree.links.new(tex.outputs['Alpha'], bsdf.inputs['Alpha'])      # keeps the material code in the exported PNG
    mat.use_backface_culling = False
    mesh.materials.append(mat)

    obj = bpy.data.objects.new('Unit', mesh)
    bpy.context.scene.collection.objects.link(obj)
    for p in patches:
        base = starts[p.name]
        for bone, w in p.weights(p.src).items():
            group = obj.vertex_groups.get(bone) or obj.vertex_groups.new(name=bone)
            for k, value in enumerate(np.asarray(w).ravel()):
                if value > 0.004:
                    group.add([base + k], float(value), 'REPLACE')
    return obj, {'triangles': len(faces), 'vertices': len(verts), 'texels_per_unit': round(density)}


def _uv(p, islands):
    x, y, w, h = islands[p.share or p.name]
    rows, cols = p.p.shape[:2]
    u, v = np.meshgrid(np.linspace(0, 1, cols), np.linspace(0, 1, rows))
    return np.stack([(x + u * w) / ATLAS, (y + v * h) / ATLAS], axis=-1).reshape(-1, 2)


def build(characters_dir, out_dir, team, role, body):
    t = time.time()
    clips = sorted(set(ROLE_CFG[role]['anims'].values()))
    rig = rigging.load(characters_dir, clips)
    stem = f'skin_{team}_{role}_{body}'.lower()
    patches = fit(wardrobe.dress(team, role, body))
    names = [p.name for p in patches]
    if len(set(names)) != len(names):
        raise ValueError(f'duplicate patch names: {sorted({n for n in names if names.count(n) > 1})}')
    sheet = os.path.join(SHEETS, stem[5:] + '.png')
    painted = None
    if os.path.exists(sheet):
        import project
        painted = project.Projection(rig, patches, sheet)
    obj, stats = assemble(patches, stem, out_dir, painted)
    obj.parent = rig
    obj.modifiers.new('Armature', 'ARMATURE').object = rig
    bpy.ops.export_scene.gltf(filepath=os.path.join(out_dir, stem + '.glb'), export_format='GLB', export_yup=True,
                              export_skins=True, export_animations=True, export_animation_mode='ACTIONS',
                              export_materials='EXPORT', export_vertex_color='ACTIVE', export_image_format='AUTO')
    print('UNIT', stem, json.dumps(stats), f'{time.time() - t:.1f}s', flush=True)
    return rig, obj


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('characters_dir')
    parser.add_argument('out_dir')
    parser.add_argument('--only', default='')
    parser.add_argument('--preview', action='store_true')
    parser.add_argument('--motion', action='store_true')
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    out = os.path.abspath(args.out_dir)
    os.makedirs(out, exist_ok=True)
    only = set(filter(None, args.only.split(',')))
    for team in ('BLUE', 'RED'):
        for role in ROLE_CFG:
            for body in ('MALE', 'FEMALE'):
                if only and f'{team}_{role}_{body}'.lower() not in only:
                    continue
                rig, obj = build(args.characters_dir, out, team, role, body)
                if args.preview or args.motion:
                    import preview
                    preview.render(rig, obj, ROLE_CFG[role]['anims'], os.path.join(out, f'{team}_{role}_{body}'.lower() + ('_motion' if args.motion else '') + '.png'), args.motion)

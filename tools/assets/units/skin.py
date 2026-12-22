"""Bones into a body: the A pose it was made in, and which bone moves which vertex. Offline, Blender 4.5."""
import bpy
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree

from marks import HEIGHT
from mesh import apply, arrays, compact, components, mesh_object

ARM_REACH = 0.17        # cloth farther than this from the arm's line never follows the hand
ZOOM = 20               # bone heat finds no solution on a figure only two units tall
BONES = ['hips', 'spine', 'chest', 'head'] + [f'{b}.{s}' for s in 'lr' for b in ('upperarm', 'lowerarm', 'hand', 'upperleg', 'lowerleg', 'foot', 'toes')]


def turn(a, b):
    """Rotation that takes direction a to direction b."""
    return np.array(Vector(a).rotation_difference(Vector(b)).to_matrix())


def lower_arms(rig, mk):
    """{bone: 4x4} from the rest pose (arms out, legs straight) to the pose in the paintings, and its joint positions."""
    drop = np.array([0, 0, mk['hip'][2]]) - np.array(rig.data.bones['upperleg.l'].head_local) * [0, 0, 1]
    pose, joints = {}, {}

    def put(bone, r, at):
        head = np.array(rig.data.bones[bone].head_local)
        m = np.eye(4)
        m[:3, :3], m[:3, 3] = r, at - r @ head
        pose[bone], joints[bone] = m, at

    for b in ('root', 'hips', 'spine', 'chest', 'head'):
        put(b, np.eye(3), np.array(rig.data.bones[b].head_local) + (drop if b != 'root' else 0))
    for s, sign in (('l', 1), ('r', -1)):
        flip = np.array([sign, 1, 1])
        a, b, c = (np.array(mk[k]) * flip for k in ('shoulder', 'elbow', 'wrist'))
        upper, lower = turn((sign, 0, 0), b - a), turn((sign, 0, 0), c - b)
        put(f'upperarm.{s}', upper, a)
        put(f'lowerarm.{s}', lower, b)
        for bone in ('wrist', 'hand', 'handslot'):
            head = np.array(rig.data.bones[f'{bone}.{s}'].head_local) - np.array(rig.data.bones[f'wrist.{s}'].head_local)
            put(f'{bone}.{s}', lower, c + lower @ head)
        a, b, c = (np.array(mk[k]) * flip for k in ('hip', 'knee', 'ankle'))
        put(f'upperleg.{s}', turn((0, 0, -1), b - a), a)
        put(f'lowerleg.{s}', turn((0, 0, -1), c - b), b)
        out = turn((0, -1, 0), np.array([sign * np.sin(mk['splay']), -np.cos(mk['splay']), 0]))
        put(f'foot.{s}', out, c)
        toe = np.array(rig.data.bones[f'toes.{s}'].head_local) - np.array(rig.data.bones[f'foot.{s}'].head_local)
        put(f'toes.{s}', out, c + out @ toe)
    return pose, joints


def heat_weights(v, shell, joints, mk):
    """Blender's bone heat on a watertight stand-in for the closed shell, read back at v. Returns (len(v), len(BONES))."""
    arm = bpy.data.armatures.new('Heat')
    rig = bpy.data.objects.new('Heat', arm)
    bpy.context.scene.collection.objects.link(rig)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    ends = {'hips': 'spine', 'spine': 'chest', 'chest': 'head'}
    for b in BONES:
        base, _, s = b.partition('.')
        sign = -1 if s == 'r' else 1
        head = joints[b if base != 'hand' else f'wrist.{s}']
        nxt = {'upperarm': 'lowerarm', 'lowerarm': 'wrist', 'upperleg': 'lowerleg', 'lowerleg': 'foot', 'foot': 'toes'}.get(base)
        if b in ends:
            tail = joints[ends[b]]
        elif b == 'head':
            tail = np.array([0, 0, HEIGHT - 0.12])
        elif nxt:
            tail = joints[f'{nxt}.{s}']
        elif base == 'hand':
            tail = np.array(mk['fingertip']) * [sign, 1, 1]
        else:
            tail = head + (head - joints[f'foot.{s}']) * [1, 1, 0] * 0.9
        e = arm.edit_bones.new(b)
        e.head, e.tail = Vector(head) * ZOOM, Vector(tail) * ZOOM
    bpy.ops.object.mode_set(mode='OBJECT')
    for voxel in (0.022, 0.026, 0.019, 0.031):              # the solver now and then gives up on one tessellation
        o = mesh_object('Stand-in', *shell)
        apply(o, 'REMESH', mode='VOXEL', voxel_size=voxel)
        pv, pt = arrays(o)
        bpy.data.objects.remove(o, do_unlink=True)
        lab = components(pt, len(pv))
        pv, pt = compact(pv, pt[lab[pt[:, 0]] == np.bincount(lab).argmax()])         # the outer skin alone: loose pieces have no bone inside
        o = mesh_object('Stand-in', pv * ZOOM, pt)
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        rig.select_set(True)
        bpy.context.view_layer.objects.active = rig
        bpy.ops.object.parent_set(type='ARMATURE_AUTO')
        w = np.zeros((len(pv), len(BONES)))
        column = {g.index: BONES.index(g.name) for g in o.vertex_groups if g.name in BONES}
        for vert in o.data.vertices:
            for g in vert.groups:
                if g.group in column:
                    w[vert.index, column[g.group]] = g.weight
        bpy.data.objects.remove(o, do_unlink=True)
        empty = w.sum(1) < 1e-4
        if empty.mean() < 0.02:
            break
    else:
        raise ValueError(f'bone heat failed on {empty.mean():.0%} of the stand-in')
    bpy.data.objects.remove(rig, do_unlink=True)
    keep = np.nonzero(~empty)[0]
    tree = KDTree(len(keep))
    for k, i in enumerate(keep):
        tree.insert(pv[i], k)
    tree.balance()
    out = np.zeros((len(v), len(BONES)))
    for i, p in enumerate(v):
        for _, k, d in tree.find_n(p, 4):
            out[i] += w[keep[k]] / (d + 1e-3)
    return out / out.sum(1, keepdims=True)


def smooth_step(x, a, b):
    s = np.clip((x - a) / (b - a), 0, 1)
    return s * s * (3 - 2 * s)


def off_arm(v, mk):
    """Distance of each vertex from the nearer arm (shoulder, elbow, wrist, fingertips)."""
    q = v * [1, 1, 1]
    q[:, 0] = np.abs(q[:, 0])
    line = [np.array(mk[k], dtype=float) for k in ('shoulder', 'elbow', 'wrist', 'fingertip')]
    best = np.full(len(v), 9.0)
    for a, b in zip(line, line[1:]):
        s = np.clip((q - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
        best = np.minimum(best, np.linalg.norm(q - a - s[:, None] * (b - a), axis=1))
    return best


def tidy(w, v, mk):
    """What heat cannot know: the head is one solid piece down to the chin, an arm never pulls the skirt or the collar."""
    c = {b: i for i, b in enumerate(BONES)}
    head = smooth_step(w[:, c['head']], 0.35, 0.65)
    head = np.maximum(head, smooth_step(v[:, 2], mk['chin'] - 0.02, mk['chin'] + 0.05) * (np.abs(v[:, 0]) < mk['head_half']))
    rest = w.copy()
    rest[:, c['head']] = 0
    rest /= np.maximum(rest.sum(1, keepdims=True), 1e-6)
    out = rest * (1 - head)[:, None]
    out[:, c['head']] = head
    reach = [c[f'{b}.{s}'] for b in ('lowerarm', 'hand') for s in 'lr']
    lower = [c[b] for b in ('hips', 'spine')] + [c[f'{b}.{s}'] for b in ('upperleg', 'lowerleg') for s in 'lr']
    arm = (out[:, reach].sum(1) > out[:, lower].sum(1)) & (off_arm(v, mk) < ARM_REACH)
    out[np.ix_(~arm, reach)] = 0
    out[np.ix_(arm, lower)] = 0
    pull = smooth_step(np.abs(v[:, 0]), 0.5 * mk['shoulder'][0], 0.95 * mk['shoulder'][0])       # a lifted arm leaves the collar alone
    for b in (c['upperarm.l'], c['upperarm.r']):
        out[:, c['chest']] += out[:, b] * (1 - pull)
        out[:, b] *= pull
    order = np.argsort(out, axis=1)
    np.put_along_axis(out, order[:, :-4], 0, axis=1)       # glTF carries four bones per vertex
    out[out < 0.01] = 0
    out[out.sum(1) == 0, c['hips']] = 1
    return out / out.sum(1, keepdims=True)

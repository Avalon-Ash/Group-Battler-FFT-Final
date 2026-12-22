"""KayKit skeleton with new proportions (offline). Same 41 bones and clips; only the rest joints move.

The joints go where marks.py measured them in the painting. Leg chains stretch as one and the hips' location keys scale
with them, so feet land where the clips put them.
"""
import math
import os

import bpy
from mathutils import Vector

ANKLE_Z = 0.145         # of the KayKit body


def fitted(name, old, mk):
    """New rest position of a joint for a body measured in marks.py: arms straight out, legs straight down."""
    side = 1 if name.endswith('.l') else -1
    base = name.split('.')[0]
    old = Vector(old)
    sx, sy, sz = mk['shoulder']
    hx, hy, _ = mk['hip']
    upper, lower = math.dist(mk['shoulder'], mk['elbow']), math.dist(mk['elbow'], mk['wrist'])
    thigh, shin, ankle = math.dist(mk['hip'], mk['knee']), math.dist(mk['knee'], mk['ankle']), mk['ankle'][2]
    if base in ('upperarm', 'lowerarm', 'wrist', 'hand', 'handslot', 'elbowIK', 'handIK'):
        x = {'upperarm': 0, 'lowerarm': upper, 'elbowIK': upper}.get(base, upper + lower)
        if base in ('hand', 'handslot'):
            x += abs(old.x) - 0.713
        return Vector((side * (sx + x), sy + (old.y if base == 'elbowIK' else 0), sz + (old.z - 1.107)))
    if base in ('upperleg', 'lowerleg', 'kneeIK'):
        return Vector((side * hx, hy + (old.y if base == 'kneeIK' else 0), ankle + shin + (thigh if base == 'upperleg' else 0)))
    if base == 'hips':
        return Vector((0, hy, ankle + shin + thigh - 0.113))
    if base in ('spine', 'chest'):
        return Vector((0, hy, mk[base]))
    if base == 'head':
        return Vector(mk['head'])
    if side * old.x > 0:                             # feet and their controls keep their shape
        return Vector((old.x + side * (hx - 0.171), old.y + hy, old.z + (ankle - ANKLE_Z if old.z > 0.1 else 0)))
    return old


def load(characters_dir, clips, marks):
    """Import the skeleton, drop the KayKit meshes, move the joints, keep only `clips`. Returns the armature object."""
    leg = (math.dist(marks['hip'], marks['knee']) + math.dist(marks['knee'], marks['ankle'])) / (0.519 - ANKLE_Z)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(characters_dir, 'Knight.glb'))
    rig = bpy.data.objects['Rig']
    for o in [o for o in bpy.data.objects if o.type != 'ARMATURE']:
        bpy.data.objects.remove(o, do_unlink=True)
    for a in [a for a in bpy.data.actions if a.name not in clips]:
        bpy.data.actions.remove(a)
    missing = set(clips) - {a.name for a in bpy.data.actions}
    if missing:
        raise ValueError(f'clips not in the rig file: {sorted(missing)}')

    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    bones = rig.data.edit_bones
    old = {b.name: (b.head.copy(), b.tail.copy(), b.roll) for b in bones}
    for b in bones:
        b.use_connect = False
    for b in bones:
        head, tail, roll = old[b.name]
        b.head = fitted(b.name, head, marks)
        b.tail = b.head + (tail - head)              # direction and roll unchanged: the clips' rotations still mean the same
        b.roll = roll
    bpy.ops.object.mode_set(mode='OBJECT')

    for a in bpy.data.actions:
        for f in a.fcurves:
            if f.data_path == 'pose.bones["hips"].location':
                for k in f.keyframe_points:
                    k.co.y *= leg
                    k.handle_left.y *= leg
                    k.handle_right.y *= leg
    return rig


def pose(rig, clip, t):
    """Show `clip` at fraction t."""
    a = bpy.data.actions[clip]
    rig.animation_data.action = a
    if a.slots:
        rig.animation_data.action_slot = a.slots[0]
    lo, hi = a.frame_range
    f = lo + (hi - lo) * t
    bpy.context.scene.frame_set(int(f), subframe=f - int(f))
    bpy.context.view_layer.update()

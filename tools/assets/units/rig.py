"""KayKit skeleton with new proportions (offline). Same 41 bones and clips; only the rest joints move.

Proportions are measured from Final Fantasy Tactics battle sprites and compared in OUR camera (proportion.py): the head
with its hair is 38 % of the height and 31 % wide, the widest row (shoulders and hands) 51 %, the legs 40 %.
Leg chains scale by one factor and the hips' location keys scale with them, so feet land where the clips put them.
"""
import os

import bpy
from mathutils import Vector

SHOULDER_Z = 1.235
ARM = 1.12          # arm chain and shoulder width
LEG = 1.56          # hip-to-ankle chain and the clips' hip travel
ANKLE_Z = 0.145
CHEST_Z, SPINE_Z, HEAD_Z = 1.115, 0.83, 1.365

LEG_Z = 0.519 - ANKLE_Z
HIP_JOINT_Z = ANKLE_Z + LEG_Z * LEG


def joint(name, old):
    """New rest position of a joint (Blender axes)."""
    side = 1 if name.endswith('.l') else -1
    x, y, z = old
    base = name.split('.')[0]
    if base in ('upperarm', 'lowerarm', 'wrist', 'hand', 'handslot', 'elbowIK', 'handIK'):
        return Vector((x * ARM, y * ARM, SHOULDER_Z + (z - 1.107) * ARM))
    if base in ('upperleg', 'lowerleg', 'kneeIK'):
        return Vector((x, y * LEG, ANKLE_Z + (z - ANKLE_Z) * LEG))
    if base == 'hips':
        return Vector((x, y, HIP_JOINT_Z - 0.113))
    if base == 'spine':
        return Vector((x, y, SPINE_Z))
    if base == 'chest':
        return Vector((x, y, CHEST_Z))
    if base == 'head':
        return Vector((x, y, HEAD_Z))
    return Vector(old)


def load(characters_dir, clips):
    """Import the skeleton, drop the KayKit meshes, move the joints, keep only `clips`. Returns the armature object."""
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
        b.head = joint(b.name, head)
        b.tail = b.head + (tail - head)              # direction and roll unchanged: the clips' rotations still mean the same
        b.roll = roll
    bpy.ops.object.mode_set(mode='OBJECT')

    for a in bpy.data.actions:
        for f in a.fcurves:
            if f.data_path == 'pose.bones["hips"].location':
                for k in f.keyframe_points:
                    k.co.y *= LEG
                    k.handle_left.y *= LEG
                    k.handle_right.y *= LEG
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

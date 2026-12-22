"""Eight-way sheets for the image model, and the way back from its pictures to our texture atlas (offline, Blender).

  blender -b -P tools/assets/units/turnaround.py -- <characters_dir> <out_dir> blue_tank_male ...

The shape, the UVs and the cameras are ours, so nothing has to be guessed from the pictures: the model is posed with its
arms lowered, drawn from eight known directions into one sheet, painted over in place, and every texel then reads the
views that see it best (project.py). Generated viewpoints never line up; painted-over ones do.
"""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

COLS, ROWS = 4, 2
CELL_W, CELL_H = 632, 848                 # 2528 x 1696, the image model's 3:2 at 2K
SCALE = 318.0                             # pixels per model unit
MID = 1.10                                # screen height of the cell centre
ELEVATION = math.radians(18)              # shoulders and crowns matter more than chins: the game looks down
YAWS = [math.radians(a) for a in (0, 45, 90, 135, 180, 225, 270, 315)]
GREY = 0.5
ARM_DOWN = math.radians(52)


def held(patch):
    return any(b.startswith('handslot') for b in patch.weights(patch.src))


def a_pose(rig, keep=False):
    """Rest pose with the arms lowered. Returns {bone: 4x4 skinning matrix}; the rig stays posed only if `keep`."""
    anim = rig.animation_data
    action, nla = (anim.action, anim.use_nla) if anim else (None, False)
    if anim:
        anim.action, anim.use_nla = None, False
    for b in rig.pose.bones:
        b.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()
    for side, sign in (('l', 1), ('r', -1)):
        b = rig.pose.bones[f'upperarm.{side}']
        head = b.head.copy()
        b.matrix = Matrix.Translation(head) @ Matrix.Rotation(sign * ARM_DOWN, 4, 'Y') @ Matrix.Translation(-head) @ b.matrix
        bpy.context.view_layer.update()
    pose = {b.name: np.array(b.matrix @ b.bone.matrix_local.inverted()) for b in rig.pose.bones}
    if not keep:
        for b in rig.pose.bones:
            b.matrix_basis = Matrix.Identity(4)
        if anim:
            anim.action, anim.use_nla = action, nla
        bpy.context.view_layer.update()
    return pose


def skin(patch, pose):
    """Posed copy of a patch's grid."""
    out, total = np.zeros(patch.p.shape), 0
    for bone, w in patch.weights(patch.src).items():
        m = pose[bone]
        out += (patch.p @ m[:3, :3].T + m[:3, 3]) * np.asarray(w)[..., None]
        total = total + np.asarray(w)
    return out / np.maximum(total, 1e-6)[..., None]


def view_basis(yaw):
    """Rows: screen right, screen up, away from the camera."""
    c, s, ce, se = math.cos(yaw), math.sin(yaw), math.cos(ELEVATION), math.sin(ELEVATION)
    return np.array([[c, -s, 0], [s * se, c * se, ce], [s * ce, c * ce, -se]])


def to_sheet(points, k):
    """Model points -> (column, row from the top) in the sheet, and depth."""
    q = points @ view_basis(YAWS[k]).T
    col = (k % COLS + 0.5) * CELL_W + q[..., 0] * SCALE
    row = (k // COLS + 0.5) * CELL_H - (q[..., 1] - MID) * SCALE
    return col, row, q[..., 2]


def render(rig, obj, path):
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE_NEXT'
    scene.render.resolution_x, scene.render.resolution_y = CELL_W, CELL_H
    scene.view_settings.view_transform = 'Standard'
    scene.world = bpy.data.worlds.new('W')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
    scene.world.node_tree.nodes['Background'].inputs[1].default_value = 0.85
    scene.render.film_transparent = True
    sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))
    sun.data.energy, sun.rotation_euler = 0.9, (math.radians(35), 0, 0)
    sun.data.use_shadow = False
    cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))
    cam.data.type, cam.data.ortho_scale = 'ORTHO', CELL_H / SCALE
    ce, se = math.cos(ELEVATION), math.sin(ELEVATION)
    cam.location = (0, -10 * ce + MID * se, 10 * se + MID * ce)
    cam.rotation_euler = (math.pi / 2 - ELEVATION, 0, 0)
    for o in (sun, cam):
        scene.collection.objects.link(o)
    scene.camera = cam
    bsdf = obj.data.materials[0].node_tree.nodes['Principled BSDF']
    for link in list(bsdf.inputs['Alpha'].links):
        obj.data.materials[0].node_tree.links.remove(link)
    bsdf.inputs['Alpha'].default_value = 1
    bsdf.inputs['Roughness'].default_value = 1
    bsdf.inputs['Specular IOR Level'].default_value = 0
    sheet = np.full((CELL_H * ROWS, CELL_W * COLS, 4), GREY, dtype=np.float32)
    sheet[..., 3] = 1
    rig.rotation_mode = 'XYZ'
    for k, yaw in enumerate(YAWS):
        rig.rotation_euler = (0, 0, yaw)
        scene.render.filepath = path[:-4] + '_cell.png'
        bpy.ops.render.render(write_still=True)
        img = bpy.data.images.load(scene.render.filepath)
        px = np.empty(CELL_W * CELL_H * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
        bpy.data.images.remove(img)
        px = px.reshape(CELL_H, CELL_W, 4)
        r, c = ROWS - 1 - k // COLS, k % COLS
        a = px[..., 3:]
        sheet[r * CELL_H:(r + 1) * CELL_H, c * CELL_W:(c + 1) * CELL_W, :3] = px[..., :3] * a + GREY * (1 - a)
    os.remove(path[:-4] + '_cell.png')
    out = bpy.data.images.new('Sheet', CELL_W * COLS, CELL_H * ROWS)
    out.pixels.foreach_set(sheet.ravel())
    out.filepath_raw, out.file_format = path, 'PNG'
    out.save()


if __name__ == '__main__':
    import build
    import rig as rigging
    import wardrobe
    from fit import fit
    chars, out_dir, *names = sys.argv[sys.argv.index('--') + 1:]
    for name in names:
        team, role, body = name.upper().split('_')
        rig = rigging.load(chars, ['Idle'])
        patches = [p for p in fit(wardrobe.dress(team, role, body)) if not held(p)]
        obj, _ = build.assemble(patches, 'turn_' + name, os.path.abspath(out_dir))
        obj.parent = rig
        obj.modifiers.new('Armature', 'ARMATURE').object = rig
        a_pose(rig, keep=True)
        render(rig, obj, os.path.join(os.path.abspath(out_dir), name + '_base.png'))
        print('SHEET', name, flush=True)

"""Quick look at a built unit: idle from four sides plus attack and walk, large (offline, EEVEE)."""
import math
import os

import bpy

import rig as rigging

SHOTS = [('idle', 0.0, 45), ('idle', 0.0, -45), ('idle', 0.0, 135), ('idle', 0.0, -135), ('attack', 0.45, 45), ('walk', 0.25, -45)]
MOTION = [('walk', 0.0, 60), ('walk', 0.25, 60), ('walk', 0.5, 60), ('walk', 0.75, 60), ('walk', 0.0, 150), ('walk', 0.25, 150), ('walk', 0.5, 150), ('walk', 0.75, 150),
          ('attack', 0.15, 45), ('attack', 0.35, 45), ('attack', 0.5, 45), ('attack', 0.7, 45), ('cast', 0.5, 45), ('hit', 0.4, 45), ('death', 0.45, 45), ('death', 0.99, 45)]
CELL = 520


def render(rig, obj, anims, path, motion=False):
    shots, cols = (MOTION, 4) if motion else (SHOTS, 3)
    rows = -(-len(shots) // cols)
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE_NEXT'
    scene.render.resolution_x = scene.render.resolution_y = CELL
    scene.view_settings.view_transform = 'Standard'
    scene.world = bpy.data.worlds.new('W')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (0.35, 0.40, 0.36, 1)
    scene.world.node_tree.nodes['Background'].inputs[1].default_value = 0.8
    sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))
    sun.data.energy = 3.0
    sun.rotation_euler = (math.radians(40), math.radians(-28), 0)
    cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 2.75
    elev = math.radians(35)
    cam.location = (0, -10 * math.cos(elev), 1.15 + 10 * math.sin(elev))
    cam.rotation_euler = (math.pi / 2 - elev, 0, 0)
    for o in (sun, cam):
        scene.collection.objects.link(o)
    scene.camera = cam
    mat = obj.data.materials[0]
    bsdf = mat.node_tree.nodes['Principled BSDF']
    for link in list(bsdf.inputs['Alpha'].links):
        mat.node_tree.links.remove(link)
    bsdf.inputs['Alpha'].default_value = 1
    bsdf.inputs['Roughness'].default_value = 0.55
    files = []
    for k, (anim, t, yaw) in enumerate(shots):
        rigging.pose(rig, anims.get(anim, anims['idle']), t)
        rig.rotation_mode = 'XYZ'
        rig.rotation_euler = (0, 0, math.radians(yaw))
        f = path[:-4] + f'_{k}.png'
        scene.render.filepath = f
        bpy.ops.render.render(write_still=True)
        files.append(f)
    import numpy as np
    out = np.zeros((CELL * rows, CELL * cols, 4), dtype=np.float32)
    for k, f in enumerate(files):
        img = bpy.data.images.load(f)
        px = np.empty(CELL * CELL * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
        r, c = rows - 1 - k // cols, k % cols
        out[r * CELL:(r + 1) * CELL, c * CELL:(c + 1) * CELL] = px.reshape(CELL, CELL, 4)
        os.remove(f)
    sheet = bpy.data.images.new('Sheet', CELL * cols, CELL * rows)
    sheet.pixels.foreach_set(out.ravel())
    sheet.filepath_raw = path
    sheet.file_format = 'PNG'
    sheet.save()

"""Polymorph sheep for the 3D renderer: a small rigged glb (idle nod, walk).
Run: blender -b -t 4 -P tools/assets/blender/export_sheep_glb.py -- public/assets/units3d/sheep.glb
The output is the runtime file: it does not go through build-units.mjs (that one is for roles).

Same proportions as the approved short-legged sheep of render_status_art.py (sheep(), --short-legs).
Model space: 1 unit = HEX_SIZE, feet at the origin, facing -Y (glTF +Z), so the runtime scale is 1
(data/units/appearance/unitModels.ts). One mesh, one colour atlas of flat swatches, COLOR_0 red = occlusion.
"""
import bpy, math, os, sys, tempfile
import bmesh
import numpy as np
from mathutils import Vector

OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1])
bpy.ops.wm.read_factory_settings(use_empty=True)

LEG_SCALE = .30                       # short legs: length of the original legs kept
DROP = (.50 - .025) * (1 - LEG_SCALE)  # how far the body comes down because of it
COLORS = {'wool': 'fff1d5', 'dark': '76645b', 'hoof': '433b39', 'ear': 'e7adad', 'eye': 'fffdf1'}
NAMES = list(COLORS)
SWATCH = 16                           # pixels per flat colour
ATLAS = 128                           # square atlas (goes into the glb as is)
FPS = 24
AO_FLOOR, AO_FADE = .55, .45          # occlusion at the ground, height where it is gone
UNDERSIDE = .35                       # extra occlusion on faces looking down
WOOL_LUMPS = 46                       # puffs that break up the fleece outline
LUMP_RADIUS = .12

bm = bmesh.new()
uv_layer = bm.loops.layers.uv.new('UV')
deform = bm.verts.layers.deform.new()
BONES = ['root', 'body', 'head', 'leg0', 'leg1', 'leg2', 'leg3']
HIPS = [(-.22, -.23), (.22, -.23), (-.22, .30), (.22, .30)]


def paint(verts, color, bone):
    u = (NAMES.index(color) * SWATCH + SWATCH / 2) / ATLAS
    v = 1 - (SWATCH / 2) / ATLAS
    for vert in verts:
        vert[deform][BONES.index(bone)] = 1.0
    for face in {f for vert in verts for f in vert.link_faces}:
        face.smooth = True
        for loop in face.loops:
            loop[uv_layer].uv = (u, v)


def ellipsoid(pos, radii, color, bone, sub=2):
    made = bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)['verts']
    for vert in made:
        c = vert.co
        vert.co = Vector((pos[0] + c.x * radii[0], pos[1] + c.y * radii[1], pos[2] - DROP + c.z * radii[2]))
    paint(made, color, bone)


def leg(x, y, z0, z1, r0, r1, color, bone):
    made = bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=r0, radius2=r1, depth=z1 - z0)['verts']
    for vert in made:
        vert.co += Vector((x, y, (z0 + z1) / 2))
    paint(made, color, bone)


BODY_POS, BODY_R = (0, .05, .70), (.35, .46, .36)
ellipsoid(BODY_POS, BODY_R, 'wool', 'body', 3)
golden = math.pi * (3 - math.sqrt(5))
for i in range(WOOL_LUMPS):           # evenly spread puffs (Fibonacci sphere) sunk into the fleece
    z = 1 - 2 * (i + .5) / WOOL_LUMPS
    if z < -.55:
        continue
    ring = math.sqrt(1 - z * z)
    d = (ring * math.cos(golden * i), ring * math.sin(golden * i), z)
    pos = [BODY_POS[k] + d[k] * BODY_R[k] * .86 for k in range(3)]
    ellipsoid(pos, (LUMP_RADIUS,) * 3, 'wool', 'body')
ellipsoid((0, -.35, .83), (.19, .22, .25), 'wool', 'body')
ellipsoid((0, .49, .77), (.10, .14, .12), 'wool', 'body', 1)
ellipsoid((0, -.53, .79), (.16, .22, .21), 'dark', 'head')
ellipsoid((0, -.67, .73), (.135, .12, .105), 'dark', 'head')
ellipsoid((0, -.48, .96), (.165, .15, .09), 'wool', 'head')
for s in (-1, 1):
    ellipsoid((s * .23, -.45, .92), (.15, .07, .07), 'wool', 'head', 1)
    ellipsoid((s * .25, -.49, .925), (.085, .018, .033), 'ear', 'head', 1)
    ellipsoid((s * .128, -.635, .86), (.043, .030, .047), 'eye', 'head', 1)
    ellipsoid((s * .134, -.661, .864), (.023, .014, .029), 'hoof', 'head', 1)
    ellipsoid((s * .130, -.676, .877), (.009, .007, .011), 'eye', 'head', 1)
for i, (x, y) in enumerate(HIPS):
    leg(x, y, .10 * LEG_SCALE, .50 - DROP + .08, .073, .062, 'dark', f'leg{i}')
    leg(x, y, 0, .13 * LEG_SCALE + .02, .080, .073, 'hoof', f'leg{i}')

mesh = bpy.data.meshes.new('Sheep')
bm.normal_update()
bm.to_mesh(mesh)
bm.free()
ob = bpy.data.objects.new('Sheep', mesh)
bpy.context.collection.objects.link(ob)

ao = mesh.color_attributes.new('UnitAO', 'FLOAT_COLOR', 'POINT')
for vert in mesh.vertices:
    t = min(1.0, max(0.0, vert.co.z / AO_FADE))
    value = (AO_FLOOR + (1 - AO_FLOOR) * t * t * (3 - 2 * t)) * (1 - UNDERSIDE * max(0.0, -vert.normal.z))
    ao.data[vert.index].color = (value, value, value, 1)
mesh.color_attributes.active_color = ao

pixels = np.ones((ATLAS, ATLAS, 4), dtype=np.float32)
for i, name in enumerate(NAMES):
    rgb = [int(COLORS[name][k:k + 2], 16) / 255 for k in (0, 2, 4)]
    pixels[ATLAS - SWATCH:, i * SWATCH:(i + 1) * SWATCH, :3] = rgb
image = bpy.data.images.new('SheepAtlas', ATLAS, ATLAS)
image.pixels.foreach_set(pixels.ravel())
image.filepath_raw = os.path.join(tempfile.mkdtemp(), 'sheep_atlas.png')   # embedded in the glb
image.file_format = 'PNG'
image.save()
image = bpy.data.images.load(image.filepath_raw)
mat = bpy.data.materials.new('Sheep')
mat.use_nodes = True
# double sided like every other unit model: a different side compiles another shadow program in battle (r3d:load-check)
mat.use_backface_culling = False
tex = mat.node_tree.nodes.new('ShaderNodeTexImage')
tex.image = image
mat.node_tree.links.new(tex.outputs['Color'], mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
mesh.materials.append(mat)

arm = bpy.data.armatures.new('SheepRig')
rig = bpy.data.objects.new('SheepRig', arm)
bpy.context.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')


def bone(name, head, parent):
    b = arm.edit_bones.new(name)
    b.head = head
    b.tail = Vector(head) + Vector((0, 0, .2))   # every bone points up: its local X is the world X
    b.parent = arm.edit_bones[parent] if parent else None


bone('root', (0, 0, 0), None)
bone('body', (0, 0, .40), 'root')
bone('head', (0, -.36, .83 - DROP), 'body')
for i, (x, y) in enumerate(HIPS):
    bone(f'leg{i}', (x, y, .50 - DROP + .05), 'root')
bpy.ops.object.mode_set(mode='OBJECT')
for name in BONES:
    ob.vertex_groups.new(name=name)
ob.parent = rig
ob.modifiers.new('Armature', 'ARMATURE').object = rig
bpy.context.scene.render.fps = FPS
rig.animation_data_create()
for pose_bone in rig.pose.bones:
    pose_bone.rotation_mode = 'XYZ'


def action(name, frames, pose):
    """Keys every other frame of a looping pose(phase) -> {bone: (rotation x in radians, up)}."""
    act = bpy.data.actions.new(name)
    rig.animation_data.action = act
    for frame in range(0, frames + 1, 2):
        values = pose(2 * math.pi * frame / frames)
        for b in rig.pose.bones:
            rx, up = values.get(b.name, (0.0, 0.0))
            b.rotation_euler = (rx, 0, 0)
            b.location = (0, up, 0)      # the bone's own Y runs up
            b.keyframe_insert('rotation_euler', frame=frame)
            b.keyframe_insert('location', frame=frame)
    act.use_fake_user = True


def walk(p):
    out = {'body': (math.sin(2 * p) * .03, abs(math.sin(p)) * .04), 'head': (math.sin(2 * p) * .10, 0.0)}
    for i in range(4):                # diagonal pairs move together
        out[f'leg{i}'] = (math.sin(p + (0 if i in (0, 3) else math.pi)) * .55, 0.0)
    return out


action('Idle', 36, lambda p: {'head': (math.sin(p) * .10, 0.0), 'body': (0.0, math.sin(p) * .008)})
action('Walk', 16, walk)

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=False, export_skins=True,
                          export_animations=True, export_animation_mode='ACTIONS', export_materials='EXPORT',
                          export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)
print('SHEEP_DONE', len(mesh.polygons), 'triangles')

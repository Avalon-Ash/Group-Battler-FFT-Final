"""Export one skinned unit variant as a real-time glb (M0 of docs/plans/render-arch.md, section 4.7).

Usage: blender -b --python-exit-code 1 -P export_unit_glb.py -- <characters_dir> <out_dir> <TEAM> <ROLE> [--body MALE|FEMALE]
  TEAM = BLUE | RED ; ROLE = TANK | WARRIOR | RANGER | MAGE | SUPPORT
Output: <out_dir>/skin_<team>_<role>_<body>.glb (all clips; tools/assets/gltf/build-proto-units.mjs prunes them)
        plus the baked atlas PNG and export-meta JSON next to it.

What it does:
  1. Import the KayKit glb and hide the parts the role does not use (role_cfg.ROLE_CFG, same table as the bake).
  2. Apply the faction skin with the existing skin modules, unchanged. The bake passes a callback that turns
     every material into toon nodes; here the callback does nothing, so materials stay plain base colour.
  3. Bake every material into ONE atlas: each texture becomes a tile, each flat colour a swatch, and every
     polygon's UVs are moved onto its tile or swatch. All meshes then share one material and one texture,
     so the runtime can merge a unit into a single draw call. Toon ramp and outline are NOT exported:
     the real-time material does those.
  4. Delete hidden meshes, bake ambient occlusion into one vertex colour attribute per mesh (Cycles, bind pose,
     every mesh of the unit occludes every other, and a smoothstep contact gradient darkens the lower legs: Cycles has no floor in the bake), export glb with the rig and all actions.
     The vertex colour is occlusion only (white = open, dark = crevice); it carries no light direction.
[ARCH] No design values here: colours, shapes and textures come from art-source/faction-skins/*.json through
the skin modules. Atlas layout numbers are named constants below.
"""
import argparse
import json
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from role_cfg import ROLE_CFG  # noqa: E402

argv = sys.argv[sys.argv.index('--') + 1:]
parser = argparse.ArgumentParser()
parser.add_argument('characters_dir')
parser.add_argument('out_dir')
parser.add_argument('team', choices=['BLUE', 'RED'])
parser.add_argument('role', choices=sorted(ROLE_CFG))
parser.add_argument('--body', choices=['MALE', 'FEMALE'], default='MALE')
args = parser.parse_args(argv)
OUT_DIR = os.path.abspath(args.out_dir)
os.makedirs(OUT_DIR, exist_ok=True)
STEM = f'skin_{args.team}_{args.role}_{args.body}'.lower()

ATLAS_SIZE = 1024          # one texture for the whole unit (10 variants x 1024^2 RGBA with mips is about 53 MiB on the GPU;
                           # at 2048 it was about 213 MiB, over the M0 memory gate on its own)
TILE_SHRINK = 2            # source textures are stored at 1/2 size: they are flat colours, soft gradients and a few shapes
TILE_PAD = 8               # gutter around each tile, filled by repeating its edge pixels (no bleeding when filtered)
SWATCH = 32                # flat colours: one square each, sampled at its centre
ALPHA_CLIP = 0.5           # the hair clasp decal is cut out; everything else is opaque
ROUGHNESS = 0.75
MAX_PART_TRIANGLES = 1300  # a part with more than this is decimated to DECIMATED_TRIANGLES (the braids of the RED MAGE FEMALE
DECIMATED_TRIANGLES = 700  # are 5,776 each: three of them were three quarters of the whole unit)
AO_ATTRIBUTE = 'UnitAO'    # vertex colour attribute that holds the baked occlusion (exported as COLOR_0)
AO_SAMPLES = 128           # Cycles samples per vertex
AO_GROUND_FADE = 0.9       # height above the feet (model units) over which the floor contact darkening fades out
AO_GROUND_FLOOR = 0.1      # occlusion multiplier at the soles: the floor hides most of the sky there (1 = no contact darkening)
AO_DISTANCE = 0.12         # occluder search distance in model units (the model is about 2.2 tall: about a twentieth of the height)


def keep_plain(mat, override_rgb=None, tint_rgb=None):
    """Stand-in for the bake's toon_material(): leave the material as plain base colour."""
    return None


# ── 1. import and hide ──────────────────────────────────────────────
cfg = ROLE_CFG[args.role]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(args.characters_dir, cfg['glb']))
rig = bpy.data.objects['Rig']
show = set(cfg['show'])
for o in bpy.data.objects:
    if o.type == 'MESH' and o.name not in show:
        o.hide_render = True
        o.hide_viewport = True

# ── 2. skin (same entry points as render_unit.py --skin) ────────────
if args.team == 'BLUE' and args.role == 'WARRIOR':
    from lionheart_skin import apply_skin
    apply_skin(rig, args.body, keep_plain, OUT_DIR)
else:
    from lionheart_roles import ROLE_PROFILE, apply_role_skin
    profile_path = ROLE_PROFILE.with_name('ashenRolesSkin.json') if args.team == 'RED' else ROLE_PROFILE
    apply_role_skin(rig, args.role, args.body, keep_plain, OUT_DIR, profile_path=profile_path)

meshes = [o for o in bpy.data.objects if o.type == 'MESH' and not o.hide_render]

for obj in meshes:
    obj.data.calc_loop_triangles()
    count = len(obj.data.loop_triangles)
    if count <= MAX_PART_TRIANGLES:
        continue
    mod = obj.modifiers.new('UnitDecimate', 'DECIMATE')
    mod.ratio = DECIMATED_TRIANGLES / count
    with bpy.context.temp_override(object=obj, active_object=obj):
        bpy.ops.object.modifier_move_to_index(modifier=mod.name, index=0)   # before the armature
        bpy.ops.object.modifier_apply(modifier=mod.name)


# ── 3. bake all materials into one atlas ────────────────────────────
def srgb(c):
    """Scene-linear colour component -> sRGB (the atlas image is sRGB)."""
    return c * 12.92 if c <= 0.0031308 else 1.055 * (c ** (1 / 2.4)) - 0.055


def describe(mat):
    """(image or None, flat sRGB colour, uses texture alpha). Works for the Principled and Emission materials
    the skin modules build."""
    nodes = mat.node_tree.nodes if mat.use_nodes else []
    for kind, socket in (('BSDF_PRINCIPLED', 'Base Color'), ('EMISSION', 'Color')):
        for node in nodes:
            if node.type != kind:
                continue
            inp = node.inputs[socket]
            image = None
            if inp.links and inp.links[0].from_node.type == 'TEX_IMAGE':
                image = inp.links[0].from_node.image
            flat = tuple(srgb(inp.default_value[i]) for i in range(3))
            alpha = any(n.type == 'BSDF_TRANSPARENT' for n in nodes) and image is not None
            return image, flat, alpha
    return None, (0.8, 0.8, 0.8), False


used = {}                       # material name -> description
for obj in meshes:
    for index in {p.material_index for p in obj.data.polygons}:
        mat = obj.data.materials[index] if index < len(obj.data.materials) else None
        if mat is None:
            raise ValueError(f'{obj.name} has polygons without a material')
        used[mat.name] = describe(mat)

atlas = np.zeros((ATLAS_SIZE, ATLAS_SIZE, 4), dtype=np.float32)
atlas[..., 3] = 1.0
cursor_x, cursor_y, shelf_h = TILE_PAD, TILE_PAD, 0
tiles = {}                      # image name -> (x, y, w, h) in pixels
swatches = {}                   # flat colour -> (u, v) centre


def place(w, h):
    """Shelf packing: left to right, then a new row."""
    global cursor_x, cursor_y, shelf_h
    if cursor_x + w + TILE_PAD > ATLAS_SIZE:
        cursor_x, cursor_y, shelf_h = TILE_PAD, cursor_y + shelf_h + 2 * TILE_PAD, 0
    if cursor_y + h + TILE_PAD > ATLAS_SIZE:
        raise ValueError('Atlas is full: raise ATLAS_SIZE or shrink a source texture')
    x, y = cursor_x, cursor_y
    cursor_x += w + 2 * TILE_PAD
    shelf_h = max(shelf_h, h)
    return x, y


# textures first, largest first (shelf packing wastes less)
images = {}
for image, _, uses_alpha in used.values():
    if image is not None:
        images[image.name] = (image, uses_alpha or images.get(image.name, (None, False))[1])
for name, (image, uses_alpha) in sorted(images.items(), key=lambda kv: -kv[1][0].size[1]):
    w, h = image.size
    px = np.empty(w * h * 4, dtype=np.float32)
    image.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    if not uses_alpha:
        px[..., 3] = 1.0
    # box-filter down by TILE_SHRINK (sizes are powers of two)
    w, h = w // TILE_SHRINK, h // TILE_SHRINK
    px = px.reshape(h, TILE_SHRINK, w, TILE_SHRINK, 4).mean(axis=(1, 3))
    x, y = place(w, h)
    # tile plus a gutter of repeated edge pixels
    padded = np.pad(px, ((TILE_PAD, TILE_PAD), (TILE_PAD, TILE_PAD), (0, 0)), mode='edge')
    atlas[y - TILE_PAD:y + h + TILE_PAD, x - TILE_PAD:x + w + TILE_PAD] = padded
    tiles[name] = (x, y, w, h)

for _, flat, _ in used.values():
    if flat in swatches:
        continue
    x, y = place(SWATCH, SWATCH)
    atlas[y - TILE_PAD:y + SWATCH + TILE_PAD, x - TILE_PAD:x + SWATCH + TILE_PAD, :3] = flat
    swatches[flat] = ((x + SWATCH / 2) / ATLAS_SIZE, (y + SWATCH / 2) / ATLAS_SIZE)

atlas_image = bpy.data.images.new('UnitAtlas', ATLAS_SIZE, ATLAS_SIZE, alpha=True)
atlas_image.colorspace_settings.name = 'sRGB'
atlas_image.pixels.foreach_set(atlas.ravel())
atlas_image.filepath_raw = os.path.join(OUT_DIR, STEM + '_atlas.png')
atlas_image.file_format = 'PNG'
atlas_image.save()
atlas_image = bpy.data.images.load(atlas_image.filepath_raw, check_existing=False)

unit_mat = bpy.data.materials.new('UnitAtlas')
unit_mat.use_nodes = True
bsdf = unit_mat.node_tree.nodes.get('Principled BSDF')
tex = unit_mat.node_tree.nodes.new('ShaderNodeTexImage')
tex.image = atlas_image
unit_mat.node_tree.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
unit_mat.node_tree.links.new(tex.outputs['Alpha'], bsdf.inputs['Alpha'])
bsdf.inputs['Roughness'].default_value = ROUGHNESS
bsdf.inputs['Metallic'].default_value = 0.0
unit_mat.blend_method = 'CLIP'
unit_mat.alpha_threshold = ALPHA_CLIP
unit_mat.use_backface_culling = False

triangles = 0
for obj in meshes:
    mesh = obj.data
    # a slot no polygon uses is not in `used` (the skin modules give every hair mesh all three hair materials)
    slot = [used.get(m.name) if m else None for m in mesh.materials]
    source_uv = mesh.uv_layers.active
    old = None
    if source_uv is not None:
        old = np.empty(len(mesh.loops) * 2, dtype=np.float32)
        source_uv.data.foreach_get('uv', old)
        old = old.reshape(-1, 2)
    target = mesh.uv_layers.new(name='AtlasUV')
    new = np.zeros((len(mesh.loops), 2), dtype=np.float32)
    for poly in mesh.polygons:
        image, flat, _ = slot[poly.material_index]
        loops = list(poly.loop_indices)
        triangles += len(loops) - 2
        if image is not None and old is not None:
            x, y, w, h = tiles[image.name]
            uv = np.clip(old[loops], 0.0, 1.0)
            new[loops, 0] = (x + uv[:, 0] * w) / ATLAS_SIZE
            new[loops, 1] = (y + uv[:, 1] * h) / ATLAS_SIZE
        else:
            new[loops] = swatches[flat]
    target.data.foreach_set('uv', new.ravel())
    # the exporter writes the first UV layer: drop the old ones
    for layer in [l for l in mesh.uv_layers if l.name != 'AtlasUV']:
        mesh.uv_layers.remove(layer)
    mesh.materials.clear()
    mesh.materials.append(unit_mat)
    for poly in mesh.polygons:
        poly.material_index = 0
    mesh.update()

# ── 4. drop hidden meshes, export ───────────────────────────────────
for o in [o for o in bpy.data.objects if o.type == 'MESH' and o.hide_render]:
    bpy.data.objects.remove(o, do_unlink=True)

# ── 4b. bake ambient occlusion into vertex colours ──────────────────
rig.data.pose_position = 'REST'         # bind pose: no clip frame decides which crevices are open
bpy.context.view_layer.update()
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = AO_SAMPLES
scene.world = bpy.data.worlds.new('UnitAO')
scene.world.light_settings.distance = AO_DISTANCE
for obj in meshes:
    attr = obj.data.color_attributes.new(AO_ATTRIBUTE, 'FLOAT_COLOR', 'POINT')
    obj.data.color_attributes.active_color = attr
    obj.data.color_attributes.render_color_index = obj.data.color_attributes.find(AO_ATTRIBUTE)
for obj in meshes:
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
# contact darkening: multiply the baked occlusion by a smoothstep of the vertex height above the feet
depsgraph = bpy.context.evaluated_depsgraph_get()
for obj in meshes:
    evaluated = obj.evaluated_get(depsgraph)
    verts = evaluated.data.vertices
    height = np.empty(len(verts) * 3, dtype=np.float32)
    verts.foreach_get('co', height)
    height = (np.array(evaluated.matrix_world, dtype=np.float32) @ np.c_[height.reshape(-1, 3), np.ones(len(verts), dtype=np.float32)].T)[2]
    t = np.clip(height / AO_GROUND_FADE, 0.0, 1.0)
    gain = AO_GROUND_FLOOR + (1.0 - AO_GROUND_FLOOR) * t * t * (3.0 - 2.0 * t)
    attr = obj.data.color_attributes[AO_ATTRIBUTE]
    values = np.empty(len(attr.data) * 4, dtype=np.float32)
    attr.data.foreach_get('color', values)
    values = values.reshape(-1, 4)
    values[:, :3] *= gain[:, None]
    attr.data.foreach_set('color', values.ravel())
rig.data.pose_position = 'POSE'

out_path = os.path.join(OUT_DIR, STEM + '.glb')
bpy.ops.export_scene.gltf(
    filepath=out_path,
    export_format='GLB',
    export_yup=True,
    export_apply=False,
    export_skins=True,
    export_animations=True,
    export_animation_mode='ACTIONS',
    export_materials='EXPORT',
    export_image_format='AUTO',
    export_vertex_color='ACTIVE',
    export_active_vertex_color_when_no_material=True,
)

meta = {
    'file': os.path.basename(out_path),
    'team': args.team, 'role': args.role, 'body': args.body,
    'meshes': [o.name for o in meshes],
    'triangles': triangles,
    'sourceMaterials': sorted(used),
    'ao': {'attribute': AO_ATTRIBUTE, 'samples': AO_SAMPLES, 'distance': AO_DISTANCE,
           'groundFade': AO_GROUND_FADE, 'groundFloor': AO_GROUND_FLOOR},
    'atlas': {'size': ATLAS_SIZE, 'tiles': tiles, 'swatches': len(swatches)},
    'actions': len(bpy.data.actions),
}
with open(os.path.join(OUT_DIR, STEM + '_meta.json'), 'w', encoding='utf-8') as handle:
    json.dump(meta, handle, indent=2)
print('EXPORT_DONE', json.dumps({k: meta[k] for k in ('file', 'triangles', 'actions')}), 'meshes', len(meshes),
      'materials', len(used), 'tiles', len(tiles), 'swatches', len(swatches))

"""Export the scripted obstacle prisms (ice crystal / obsidian pillar / void monolith) as vertex-colour .glb
for the 3D obstacle layer (engine/render3d/scene/obstacles/ObstacleLayer.ts).

Usage: blender -b -P export_obstacle_prisms.py -- <out_dir> [TYPE ...]
  TYPE = ICE_CRYSTAL | OBSIDIAN_PILLAR | WALL (default: all three)

Same shapes as the obstacle sprites: geometry comes from render_obstacle.build_prisms with the seeds in
render_obstacle.TYPES, and the glowing parts come from render_obstacle.glow_mask (the node graph the sprite
material uses): baked per vertex with Cycles on a mesh refined to REFINE_EDGE, turned into glowing / plain
faces at GLOW_THRESHOLD, then coplanar faces of the same kind are merged again so the file stays small.
Output: <out_dir>/<kind>_<seed>.glb with COLOR_0 (linear) and _GLOW (0..1), one value per face corner. Scale is left as built; the engine
normalises each model to the height in constants/render3d.ts.
"""
import bpy, bmesh, sys, os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import render_obstacle as sprites
from bake_common import reset
from obstacle_glb import write_glb

argv = sys.argv[sys.argv.index('--') + 1:]
OUT = argv[0]
PRISM_TYPES = [t for t, cfg in sprites.TYPES.items() if not t.startswith('DECOR_') and 'prisms' in cfg['variants'][0]]
ONLY = set(argv[1:]) or set(PRISM_TYPES)

# Edges longer than this (model units, 1 = hex circumradius) are split before the bake, so the per-vertex
# mask can follow cracks that are ~0.09 wide in render_obstacle.glow_mask.
REFINE_EDGE = 0.07
REFINE_PASSES = 8
# A refined face glows when its three baked vertices average above this.
GLOW_THRESHOLD = 0.35
# Faces closer than this (radians) count as coplanar when merging back.
MERGE_ANGLE = 0.01
# Ice has no mask: the sprite adds ICE_GLOW at this strength over the whole crystal.
ICE_EMISSION = 0.18
MASK_ATTRIBUTE = 'glow'

# The sprites are drawn unlit (the toon ramp is baked in); the real-time scene lights the model again, and an
# albedo of ~0.03 comes out black. Dark bodies (the two kinds with a glow mask) are lifted by this factor.
DARK_BODY_LIFT = 3.0

# kind -> (body colour, glow colour or None); both linear, same constants as the sprite materials
LOOK = {
    'ice': (sprites.ICE_RGB, None),
    'obsidian': (sprites.OBSIDIAN_RGB, sprites.OBSIDIAN_GLOW),
    'void_monolith': (sprites.VOID_RGB, sprites.VOID_GLOW),
}
# glow_mask() only knows 'obsidian' and "anything else" (= void); keep that naming in one place
MASK_KIND = {'obsidian': 'obsidian', 'void_monolith': 'void'}


def refine(obj):
    """Triangulate, then keep splitting edges longer than REFINE_EDGE (conformal: re-triangulate each pass)."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    for _ in range(REFINE_PASSES):
        long_edges = [e for e in bm.edges if e.calc_length() > REFINE_EDGE]
        if not long_edges:
            break
        bmesh.ops.subdivide_edges(bm, edges=long_edges, cuts=1)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(obj.data)
    bm.free()


def bake_mask(obj, kind):
    """Cycles-bake glow_mask() as emission into a per-vertex colour attribute; returns one float per vertex."""
    mesh = obj.data
    mat = bpy.data.materials.new('mask')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    emit = nt.nodes.new('ShaderNodeEmission')
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(sprites.glow_mask(nt, MASK_KIND[kind]), emit.inputs['Color'])
    nt.links.new(emit.outputs['Emission'], out.inputs['Surface'])
    mesh.materials.append(mat)
    attr = mesh.color_attributes.new(MASK_ATTRIBUTE, 'FLOAT_COLOR', 'POINT')
    mesh.color_attributes.active_color = attr
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 1
    scene.render.bake.target = 'VERTEX_COLORS'
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.bake(type='EMIT')
    data = mesh.color_attributes[MASK_ATTRIBUTE].data
    mask = [data[i].color[0] for i in range(len(mesh.vertices))]
    # glowing faces get their own material slot, so the merge below can stop at the glow boundary
    mesh.materials.append(bpy.data.materials.new('glowing'))
    for p in mesh.polygons:
        p.material_index = 1 if sum(mask[i] for i in p.vertices) / len(p.vertices) > GLOW_THRESHOLD else 0
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.dissolve_limit(bm, angle_limit=MERGE_ANGLE, verts=bm.verts[:], edges=bm.edges[:], delimit={'MATERIAL'})
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()
    return [float(p.material_index) for p in mesh.polygons]


def export(kind, seed):
    reset()
    (obj,), _ = sprites.build_prisms(kind, seed)
    body, glow_rgb = LOOK[kind]
    if glow_rgb is None:
        bmesh_tris(obj)
        face_glow = [ICE_EMISSION] * len(obj.data.polygons)
    else:
        refine(obj)
        face_glow = bake_mask(obj, kind)
    mesh = obj.data
    if glow_rgb is not None:
        body = tuple(c * DARK_BODY_LIFT for c in body)
    tint = glow_rgb or body
    positions, colors, glow = [], [], []
    for p, g in zip(mesh.polygons, face_glow):
        for i in p.vertices:
            co = mesh.vertices[i].co
            positions.append((co.x, co.z, -co.y))  # Blender is Z-up, glTF is Y-up
            colors.append(tuple(body[k] + (tint[k] - body[k]) * g for k in range(3)))
            glow.append(g)
    write_glb(os.path.join(OUT, f'{kind}_{seed}.glb'), positions, colors, list(range(len(positions))), glow=glow,
              copyright='TACTICAL.OS scripted prisms (render_obstacle.build_prisms)')
    print(f'GLOW {kind}_{seed}: {sum(1 for g in face_glow if g > 0.5)}/{len(face_glow)} faces glow')


def bmesh_tris(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(obj.data)
    bm.free()


os.makedirs(OUT, exist_ok=True)
for type_id in PRISM_TYPES:
    if type_id not in ONLY:
        continue
    for v in sprites.TYPES[type_id]['variants']:
        export(v['prisms'], v['seed'])
print('PRISMS_DONE')

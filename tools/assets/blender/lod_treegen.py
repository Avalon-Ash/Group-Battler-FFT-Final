# ╔══════════════════════════════════════════════════════════╗
# ║  lod_treegen — bake_treegen 烘好的樹 → 島緣小浮島用的減面版 ║
# ║  職責：葉片卡（2 個三角形的小島，正反兩份）依位置雜湊每 N  ║
# ║        片留 1 片、留下的放大補回覆蓋；樹幹與枝（其餘的面） ║
# ║        用 Decimate 收到 BARK_RATIO。總三角形壓在 budget 內。 ║
# ║  上游：bake_treegen.py 的輸出（頂點色、沒有 UV 與法線）。   ║
# ║  下游：ObstacleLayer 同一條 paint／baked 路徑；小浮島遠、   ║
# ║        縮小，細節看不出來，換的是每幀三角形數。             ║
# ║  用法：blender -b -P lod_treegen.py -- <in.glb> <out.glb> [budget] ║
# ╚══════════════════════════════════════════════════════════╝
import hashlib
import math
import sys

import bmesh
import bpy

args = sys.argv[sys.argv.index('--') + 1:]
src, out = args[:2]
BUDGET = int(args[2]) if len(args) > 2 else 2000
# 樹幹與枝留多少（collapse 比例）
BARK_RATIO = 0.35
# 留下的葉片卡放大：sqrt(N) 是面積守恆，卡片互相疊所以再打折
GROW_DAMP = 0.85
# 葉片卡：小島最多幾個三角形
LEAF_MAX_FACES = 2

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']


def islands(bm):
    bm.faces.ensure_lookup_table()
    seen = set()
    out_islands = []
    for f in bm.faces:
        if f.index in seen:
            continue
        stack = [f]
        seen.add(f.index)
        group = []
        while stack:
            g = stack.pop()
            group.append(g)
            for v in g.verts:
                for lf in v.link_faces:
                    if lf.index not in seen:
                        seen.add(lf.index)
                        stack.append(lf)
        out_islands.append(group)
    return out_islands


def keep_card(centre, n):
    key = f'{centre.x:.3f},{centre.y:.3f},{centre.z:.3f}'.encode()
    return int(hashlib.md5(key).hexdigest()[:8], 16) % n == 0


# 先數三角形，決定 N
leaf_tris = bark_tris = 0
plans = []
for o in meshes:
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    isl = islands(bm)
    leaf = [g for g in isl if len(g) <= LEAF_MAX_FACES]
    leaf_tris += sum(len(g) for g in leaf)
    bark_tris += sum(len(g) for g in isl if len(g) > LEAF_MAX_FACES)
    bm.to_mesh(o.data)
    bm.free()
bark_after = bark_tris * BARK_RATIO
n = max(1, math.ceil(leaf_tris / max(1.0, BUDGET - bark_after))) if leaf_tris else 1
grow = math.sqrt(n) * GROW_DAMP if n > 1 else 1.0
print(f'[lod] leaf {leaf_tris} bark {bark_tris} -> keep 1/{n}, grow {grow:.2f}')

for o in meshes:
    bm = bmesh.new()
    bm.from_mesh(o.data)
    kill = []
    for g in islands(bm):
        if len(g) > LEAF_MAX_FACES:
            continue
        verts = {v for f in g for v in f.verts}
        centre = sum((v.co for v in verts), verts.__iter__().__next__().co * 0) / len(verts)
        if keep_card(centre, n):
            for v in verts:
                v.co = centre + (v.co - centre) * grow
        else:
            kill.extend(g)
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bm.to_mesh(o.data)
    bm.free()

# 樹幹：只對沒有葉片卡的物件做 collapse（葉片卡是獨立小島，collapse 會把它們捏掉）
for o in meshes:
    bm = bmesh.new()
    bm.from_mesh(o.data)
    isl = islands(bm)
    mixed = any(len(g) <= LEAF_MAX_FACES for g in isl) and any(len(g) > LEAF_MAX_FACES for g in isl)
    bm.free()
    if mixed:
        # 葉與枝在同一個物件：把非葉片的面拆成另一個物件再減
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.mode_set(mode='EDIT')
        ebm = bmesh.from_edit_mesh(o.data)
        for f in ebm.faces:
            f.select = False
        for g in islands(ebm):
            if len(g) > LEAF_MAX_FACES:
                for f in g:
                    f.select = True
        bmesh.update_edit_mesh(o.data)
        bpy.ops.mesh.separate(type='SELECTED')
        bpy.ops.object.mode_set(mode='OBJECT')
for o in [o for o in bpy.context.scene.objects if o.type == 'MESH']:
    bm = bmesh.new()
    bm.from_mesh(o.data)
    leafy = any(len(g) <= LEAF_MAX_FACES for g in islands(bm))
    bm.free()
    if not leafy and len(o.data.polygons):
        mod = o.modifiers.new('lod', 'DECIMATE')
        mod.ratio = BARK_RATIO
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=mod.name)

total = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')
print(f'[lod] total tris {total}')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_texcoords=False, export_normals=False,
                          export_vertex_color='ACTIVE', export_materials='EXPORT', export_yup=True)

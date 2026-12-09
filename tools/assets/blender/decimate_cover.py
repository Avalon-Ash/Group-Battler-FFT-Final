"""地被層素材減面（last-mile 4a 第三版）：Blender Decimate（collapse）把 Quaternius 原檔壓到目標面數，
輸出 glTF（分離檔）給 tools/assets/bake_ground_cover.py 讀。材質名、UV、COLOR_0（AO）照舊帶出。

用法：
  blender -b -P tools/assets/blender/decimate_cover.py -- <原檔 glTF 資料夾> <輸出資料夾> 名稱=目標面數 ...
"""
import os
import sys

import bpy

argv = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = argv[0], argv[1]
TARGETS = {k: int(v) for k, v in (a.split('=') for a in argv[2:])}
os.makedirs(OUT, exist_ok=True)


def tri_count(objs):
    n = 0
    for o in objs:
        for p in o.data.polygons:
            n += len(p.vertices) - 2
    return n


for name, target in TARGETS.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, name + '.gltf'))
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    before = tri_count(meshes)
    ratio = min(1.0, target / max(1, before))
    for o in meshes:
        if ratio < 1.0:
            mod = o.modifiers.new('decimate', 'DECIMATE')
            mod.decimate_type = 'COLLAPSE'
            mod.ratio = ratio
            mod.use_collapse_triangulate = True
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier=mod.name)
    after = tri_count(meshes)
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(OUT, name + '.gltf'),
        export_format='GLTF_SEPARATE',
        export_vertex_color='ACTIVE',
        export_all_vertex_colors=False,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_image_format='NONE',
    )
    print(f'[decimate] {name}: {before} -> {after} tris (target {target})')

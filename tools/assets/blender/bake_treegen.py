# ╔══════════════════════════════════════════════════════════╗
# ║  bake_treegen — TreeGen Studio 匯出的樹 → 障礙物管線用的 GLB ║
# ║  職責：拿掉貼圖與 UV，把每個材質的底色貼圖平均色（不透明   ║
# ║        像素、sRGB 轉線性）乘進頂點色；葉片卡（有 alpha 的  ║
# ║        材質）補一份反面，因為障礙物共用材質是單面。        ║
# ║  上游：TreeGen Studio（samg-coder/ProcThreeTree，MIT）的   ║
# ║        Mobile GLB；先拿掉 _ 開頭的自訂屬性（Blender 4.5     ║
# ║        匯入器遇到各 primitive 維度不一致會失敗）。         ║
# ║  下游：ObstacleLayer 只讀 position 與 COLOR_0（paint 造形）。║
# ║  用法：blender -b -P bake_treegen.py -- <in.glb> <out.glb>  ║
# ╚══════════════════════════════════════════════════════════╝
import sys

import bmesh
import bpy

args = sys.argv[sys.argv.index('--') + 1:]
src, out = args[:2]
SQUARE = 'square' in args[2:]  # 對照用：葉片卡保留方形
# 菱形葉片卡從中心往外放大多少：邊中點的菱形只有原卡一半面積，放大 1.25 約回到 0.78 倍，樹冠不會變稀
DIAMOND_GROW = 1.25
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)


def to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def mean_base_color(mat):
    """底色貼圖不透明像素的平均線性色；沒有貼圖回白。另回是否有 alpha（葉片卡）"""
    if not mat or not mat.use_nodes:
        return (1.0, 1.0, 1.0), False
    img = next((n.image for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image and 'base' in n.label.lower() + n.name.lower() + n.image.name.lower()), None)
    img = img or next((n.image for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image), None)
    if img is None:
        return (1.0, 1.0, 1.0), False
    px = list(img.pixels)
    is_float = img.is_float
    s = [0.0, 0.0, 0.0]
    n = 0
    has_alpha = False
    for i in range(0, len(px), 4 * 7):  # 每 7 個像素取一個，夠估平均
        a = px[i + 3]
        if a < 0.999:
            has_alpha = True
        if a < 0.5:
            continue
        for k in range(3):
            v = px[i + k]
            s[k] += v if is_float else to_linear(v)
        n += 1
    return (tuple(c / n for c in s) if n else (1.0, 1.0, 1.0)), has_alpha


white = bpy.data.materials.new('treegen')
white.diffuse_color = (1.0, 1.0, 1.0, 1.0)  # 不寫是 0.8 灰，paint 路徑會把材質色乘進頂點色
for o in [o for o in bpy.context.scene.objects if o.type == 'MESH']:
    me = o.data
    attr = me.color_attributes.active_color if me.color_attributes else me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
    # 每個面依它的材質乘上平均色
    mats = [mean_base_color(m) for m in me.materials]
    loop_mul = {}
    for poly in me.polygons:
        mul = mats[poly.material_index][0] if mats else (1.0, 1.0, 1.0)
        for li in poly.loop_indices:
            loop_mul[li] = (poly.vertices[list(poly.loop_indices).index(li)], mul)
    if attr.domain == 'CORNER':
        for li, (_, mul) in loop_mul.items():
            c = attr.data[li].color
            attr.data[li].color = (c[0] * mul[0], c[1] * mul[1], c[2] * mul[2], 1.0)
    else:
        done = set()
        for _, (vi, mul) in loop_mul.items():
            if vi in done:
                continue
            done.add(vi)
            c = attr.data[vi].color
            attr.data[vi].color = (c[0] * mul[0], c[1] * mul[1], c[2] * mul[2], 1.0)
    leafy = any(m[1] for m in mats)
    if leafy:
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.faces.ensure_lookup_table()
        # 方形葉片卡 → 菱形：不挖空時方角最像碎片；四個角移到四邊中點（再放大 DIAMOND_GROW 補回面積），三角形數不變
        diamonds = 0
        seen = set()
        for face in bm.faces:
            if face.index in seen:
                continue
            pair = [face] + [lf for e in face.edges for lf in e.link_faces if lf is not face]
            verts = {v for f in pair for v in f.verts}
            for f in pair:
                seen.add(f.index)
            if SQUARE or len(pair) != 2 or len(verts) != 4:
                continue
            diag = [v for v in pair[0].verts if v in pair[1].verts]
            other = [v for v in verts if v not in diag]
            a, c = diag
            b, d = other
            ring = [a, b, c, d]
            pos = [v.co.copy() for v in ring]
            centre = sum(pos, pos[0] * 0) / 4
            for i, v in enumerate(ring):
                mid = (pos[i] + pos[(i + 1) % 4]) / 2
                v.co = centre + (mid - centre) * DIAMOND_GROW
            diamonds += 1
        print(f'[bake] diamonds {diamonds}')
        dup = bmesh.ops.duplicate(bm, geom=bm.faces[:])
        faces = [g for g in dup['geom'] if isinstance(g, bmesh.types.BMFace)]
        bmesh.ops.reverse_faces(bm, faces=faces)
        bm.to_mesh(me)
        bm.free()
    for uv in list(me.uv_layers):
        me.uv_layers.remove(uv)
    me.materials.clear()
    me.materials.append(white)
    print(f'[bake] {o.name}: leafy={leafy} tris={sum(len(p.vertices) - 2 for p in me.polygons)} mul={[tuple(round(v, 3) for v in m[0]) for m in mats]}')

bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_texcoords=False, export_normals=False,
                          export_vertex_color='ACTIVE', export_materials='EXPORT', export_yup=True)

# Bake a textured glTF obstacle model into a small .glb that carries its colours as vertex colours
# (COLOR_0), so the 3D obstacle layer (engine/render3d/scene/obstacles/ObstacleLayer.ts) can draw it
# without loading a texture. Pure Python + Pillow; Blender is not needed.
#
# Usage: python tools/assets/blender/bake_obstacle_glb.py <assets3d dir> <out dir>
#   e.g. python tools/assets/blender/bake_obstacle_glb.py C:/Git/_asset_staging/assets3d public/assets/obstacles3d
#
# The model list below is the same four KayKit Forest Nature trees (CC0) that render_obstacle.py
# pre-renders into the TREE obstacle sprites, so the 3D trees are the same trees as the sprites.
import json
import os
import struct
import sys

from PIL import Image

ASSETS, OUT = sys.argv[1], sys.argv[2]
FOREST = os.path.join(ASSETS, 'kaykit_forest_nature/extracted/KayKit_Forest_Nature_Pack_1.0_FREE/Assets/gltf')
MODELS = [(FOREST, f'Tree_{n}_A_Color1') for n in (1, 2, 3, 4)]

FLOAT, USHORT, UINT = 5126, 5123, 5125
SIZES = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
FORMATS = {FLOAT: 'f', USHORT: 'H', UINT: 'I', 5121: 'B'}


def read_accessor(doc, buffers, index):
    acc = doc['accessors'][index]
    view = doc['bufferViews'][acc['bufferView']]
    n = SIZES[acc['type']]
    fmt = FORMATS[acc['componentType']]
    step = struct.calcsize(fmt) * n
    stride = view.get('byteStride', step)
    start = view.get('byteOffset', 0) + acc.get('byteOffset', 0)
    data = buffers[view['buffer']]
    return [struct.unpack_from('<' + fmt * n, data, start + i * stride) for i in range(acc['count'])]


def srgb_to_linear(c):
    c /= 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def node_matrix(node):
    # KayKit trees have a single untransformed mesh node; refuse anything else instead of baking it wrong.
    for key in ('matrix', 'rotation', 'scale', 'translation'):
        if key in node:
            raise SystemExit(f'node {node.get("name")} has a {key}; this script only handles untransformed nodes')


def bake(folder, name):
    doc = json.load(open(os.path.join(folder, name + '.gltf'), encoding='utf-8'))
    buffers = [open(os.path.join(folder, b['uri']), 'rb').read() for b in doc['buffers']]
    images = [Image.open(os.path.join(folder, i['uri'])).convert('RGB') for i in doc['images']]
    positions, colors, indices = [], [], []
    for node in doc['nodes']:
        if 'mesh' not in node:
            continue
        node_matrix(node)
        for prim in doc['meshes'][node['mesh']]['primitives']:
            material = doc['materials'][prim['material']]
            texture = doc['textures'][material['pbrMetallicRoughness']['baseColorTexture']['index']]
            image = images[texture['source']]
            base = len(positions)
            positions += read_accessor(doc, buffers, prim['attributes']['POSITION'])
            for u, v in read_accessor(doc, buffers, prim['attributes']['TEXCOORD_0']):
                x = min(image.width - 1, max(0, int((u % 1.0) * image.width)))
                y = min(image.height - 1, max(0, int((v % 1.0) * image.height)))
                colors.append(tuple(srgb_to_linear(c) for c in image.getpixel((x, y))))
            indices += [base + i[0] for i in read_accessor(doc, buffers, prim['indices'])]

    pos_bytes = b''.join(struct.pack('<3f', *p) for p in positions)
    col_bytes = b''.join(struct.pack('<3f', *c) for c in colors)
    idx_bytes = b''.join(struct.pack('<I', i) for i in indices)
    blob = pos_bytes + col_bytes + idx_bytes
    blob += b'\x00' * (-len(blob) % 4)
    lo = [min(p[k] for p in positions) for k in range(3)]
    hi = [max(p[k] for p in positions) for k in range(3)]
    out = {
        'asset': {'version': '2.0', 'generator': 'bake_obstacle_glb.py', 'copyright': 'KayKit Forest Nature Pack (CC0)'},
        'scene': 0,
        'scenes': [{'nodes': [0]}],
        'nodes': [{'mesh': 0, 'name': name}],
        'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'COLOR_0': 1}, 'indices': 2, 'material': 0}]}],
        'materials': [{'name': 'vertexColor', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 1}}],
        'buffers': [{'byteLength': len(blob)}],
        'bufferViews': [
            {'buffer': 0, 'byteOffset': 0, 'byteLength': len(pos_bytes), 'target': 34962},
            {'buffer': 0, 'byteOffset': len(pos_bytes), 'byteLength': len(col_bytes), 'target': 34962},
            {'buffer': 0, 'byteOffset': len(pos_bytes) + len(col_bytes), 'byteLength': len(idx_bytes), 'target': 34963},
        ],
        'accessors': [
            {'bufferView': 0, 'componentType': FLOAT, 'count': len(positions), 'type': 'VEC3', 'min': lo, 'max': hi},
            {'bufferView': 1, 'componentType': FLOAT, 'count': len(colors), 'type': 'VEC3'},
            {'bufferView': 2, 'componentType': UINT, 'count': len(indices), 'type': 'SCALAR'},
        ],
    }
    text = json.dumps(out, separators=(',', ':')).encode('utf-8')
    text += b' ' * (-len(text) % 4)
    total = 12 + 8 + len(text) + 8 + len(blob)
    path = os.path.join(OUT, name + '.glb')
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, total))
        f.write(struct.pack('<I4s', len(text), b'JSON') + text)
        f.write(struct.pack('<I4s', len(blob), b'BIN\x00') + blob)
    print(f'{path}: {len(positions)} vertices, {len(indices) // 3} triangles, {total} bytes')


for folder, name in MODELS:
    bake(folder, name)

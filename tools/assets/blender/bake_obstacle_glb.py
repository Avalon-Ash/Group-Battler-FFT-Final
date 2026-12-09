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

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from obstacle_glb import write_glb

FOREST_DIR = 'kaykit_forest_nature/extracted/KayKit_Forest_Nature_Pack_1.0_FREE/Assets/gltf'
TREES = [f'Tree_{n}_A_Color1' for n in (1, 2, 3, 4)]

FLOAT, USHORT, UINT = 5126, 5123, 5125  # glTF component types read from the source file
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


def bake(folder, name, out):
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

    write_glb(os.path.join(out, name + '.glb'), positions, colors, indices, copyright='KayKit Forest Nature Pack (CC0)')


if __name__ == '__main__':
    assets, out = sys.argv[1], sys.argv[2]
    for name in TREES:
        bake(os.path.join(assets, FOREST_DIR), name, out)

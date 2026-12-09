# Writer for the small .glb files the 3D obstacle layer loads
# (engine/render3d/scene/obstacles/ObstacleLayer.ts): POSITION + COLOR_0 (linear RGB) + indices, and an
# optional _GLOW scalar per vertex (0..1, how much of the vertex colour is emitted as light).
# Standard library only, so both plain Python (bake_obstacle_glb.py) and Blender's Python
# (export_obstacle_prisms.py) can import it.
import json
import os
import struct

FLOAT, UINT = 5126, 5125
ARRAY_BUFFER, ELEMENT_BUFFER = 34962, 34963
GLOW_ATTRIBUTE = '_GLOW'


def write_glb(path, positions, colors, indices, glow=None, copyright=''):
    """positions / colors: lists of 3-tuples; indices: flat list; glow: list of floats or None."""
    chunks = [
        (b''.join(struct.pack('<3f', *p) for p in positions), ARRAY_BUFFER),
        (b''.join(struct.pack('<3f', *c) for c in colors), ARRAY_BUFFER),
        (b''.join(struct.pack('<I', i) for i in indices), ELEMENT_BUFFER),
    ]
    lo = [min(p[k] for p in positions) for k in range(3)]
    hi = [max(p[k] for p in positions) for k in range(3)]
    accessors = [
        {'bufferView': 0, 'componentType': FLOAT, 'count': len(positions), 'type': 'VEC3', 'min': lo, 'max': hi},
        {'bufferView': 1, 'componentType': FLOAT, 'count': len(colors), 'type': 'VEC3'},
        {'bufferView': 2, 'componentType': UINT, 'count': len(indices), 'type': 'SCALAR'},
    ]
    attributes = {'POSITION': 0, 'COLOR_0': 1}
    if glow is not None:
        chunks.append((b''.join(struct.pack('<f', g) for g in glow), ARRAY_BUFFER))
        accessors.append({'bufferView': 3, 'componentType': FLOAT, 'count': len(glow), 'type': 'SCALAR'})
        attributes[GLOW_ATTRIBUTE] = 3
    views, blob = [], b''
    for data, target in chunks:
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data), 'target': target})
        blob += data
    blob += b'\x00' * (-len(blob) % 4)
    name = os.path.splitext(os.path.basename(path))[0]
    out = {
        'asset': {'version': '2.0', 'generator': 'obstacle_glb.py', 'copyright': copyright},
        'scene': 0,
        'scenes': [{'nodes': [0]}],
        'nodes': [{'mesh': 0, 'name': name}],
        'meshes': [{'primitives': [{'attributes': attributes, 'indices': 2, 'material': 0}]}],
        'materials': [{'name': 'vertexColor', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 1}}],
        'buffers': [{'byteLength': len(blob)}],
        'bufferViews': views,
        'accessors': accessors,
    }
    text = json.dumps(out, separators=(',', ':')).encode('utf-8')
    text += b' ' * (-len(text) % 4)
    total = 12 + 8 + len(text) + 8 + len(blob)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, total))
        f.write(struct.pack('<I4s', len(text), b'JSON') + text)
        f.write(struct.pack('<I4s', len(blob), b'BIN\x00') + blob)
    print(f'{path}: {len(positions)} vertices, {len(indices) // 3} triangles, {total} bytes')

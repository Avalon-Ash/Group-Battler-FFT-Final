"""地被層素材烘焙（last-mile 4a 第三版）：Quaternius Stylized Nature MegaKit（CC0）的草、蕨、三葉草、花、菇、卵石
→ public/assets/cover3d/cover.glb（每種一個網格，節點名＝表上的 key），圖集（512×512，葉卡與花頭帶透明度）嵌在同一個 glb 裡當材質 0 的底色貼圖。

- 葉卡（Leaves.png、Flowers.png）縮進圖集的上下兩半，UV 換算到圖集；透明處的顏色往外擴，縮圖時邊緣不會滲出洋紅。
- 不靠透明度的（Grass.png 的色條、Mushrooms.png、PathRocks）在烘焙時逐頂點取色，乘原檔的 COLOR_0（灰階 AO：根暗），
  UV 指到圖集的白色塊；地被層的一支材質因此一張貼圖畫完所有種類。
- 頂點色＝COLOR_0（沒有就 1）× 逐頂點取色（葉卡為 1）。
用法：python tools/assets/bake_ground_cover.py [素材包 extracted 資料夾]
"""
import io
import json
import os
import struct
import sys

import numpy as np
from PIL import Image, ImageFilter

SRC = sys.argv[1] if len(sys.argv) > 1 else 'C:/Git/_asset_staging/assets3d/quaternius_stylized_nature/extracted'
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'assets', 'cover3d')

# key → 原檔（glTF 資料夾內的名稱）
MODELS = {
    'grass_short': 'Grass_Common_Short',
    'grass_tall': 'Grass_Common_Tall',
    'grass_wispy': 'Grass_Wispy_Short',
    'clover_a': 'Clover_1',
    'clover_b': 'Clover_2',
    'fern': 'Fern_1',
    'flower_a': 'Flower_3_Group',
    'flower_b': 'Flower_4_Group',
    'mushroom': 'Mushroom_Common',
    'pebble_a': 'Pebble_Round_1',
    'pebble_b': 'Pebble_Round_3',
}

ATLAS = 512
GUTTER = 4
# 圖集上的區塊：(x0, y0, w, h)，像素
LEAVES_RECT = (0, 0, ATLAS, ATLAS // 2 - GUTTER)
FLOWERS_RECT = (0, ATLAS // 2 + GUTTER, ATLAS - 64 - GUTTER, ATLAS // 2 - GUTTER)
WHITE_RECT = (ATLAS - 64, ATLAS // 2 + GUTTER, 64, 64)
# 葉卡透明度的門檻（和材質的 alphaTest 同值；這裡只用來決定哪些像素要擴色）
ALPHA_EDGE = 128
DILATE_BLUR = 6
SAMPLED = {'Grass': 'Grass.png', 'Mushrooms': 'Mushrooms.png', 'PathRocks': 'PathRocks_Diffuse.png'}
CARDS = {'Leaves': LEAVES_RECT, 'Flowers': FLOWERS_RECT}
CARD_FILES = {'Leaves': 'Leaves.png', 'Flowers': 'Flowers.png'}

COMP = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def accessor(g, blob, index):
    a = g['accessors'][index]
    bv = g['bufferViews'][a['bufferView']]
    n = WIDTH[a['type']]
    dt = COMP[a['componentType']]
    stride = bv.get('byteStride')
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    if stride and stride != n * np.dtype(dt).itemsize:
        raw = np.frombuffer(blob, dtype=np.uint8, count=stride * a['count'], offset=off).reshape(-1, stride)
        arr = raw[:, : n * np.dtype(dt).itemsize].copy().view(dt).reshape(-1, n)
    else:
        arr = np.frombuffer(blob, dtype=dt, count=a['count'] * n, offset=off).reshape(-1, n).copy()
    if a.get('normalized') and dt != np.float32:
        arr = arr.astype(np.float32) / np.iinfo(dt).max
    return arr.astype(np.float32) if dt == np.float32 or a.get('normalized') else arr


def dilate(im):
    """透明處填上鄰近不透明像素的顏色（預乘後模糊再除回去），alpha 不變"""
    a = np.asarray(im.split()[3], dtype=np.float32) / 255
    rgb = np.asarray(im.convert('RGB'), dtype=np.float32)
    pre = Image.fromarray(np.uint8(np.clip(rgb * a[..., None], 0, 255)))
    am = Image.fromarray(np.uint8(a * 255))
    blur = np.asarray(pre.filter(ImageFilter.GaussianBlur(DILATE_BLUR)), dtype=np.float32)
    ab = np.asarray(am.filter(ImageFilter.GaussianBlur(DILATE_BLUR)), dtype=np.float32) / 255
    fill = blur / np.maximum(ab[..., None], 1e-3)
    out = np.where((a[..., None] * 255) < ALPHA_EDGE, fill, rgb)
    res = Image.fromarray(np.uint8(np.clip(out, 0, 255))).convert('RGBA')
    res.putalpha(im.split()[3])
    return res


def build_atlas(tex):
    atlas = Image.new('RGBA', (ATLAS, ATLAS), (0, 0, 0, 0))
    for mat, rect in CARDS.items():
        im = Image.open(os.path.join(tex, CARD_FILES[mat])).convert('RGBA')
        im = dilate(im).resize((rect[2], rect[3]), Image.LANCZOS)
        atlas.paste(im, (rect[0], rect[1]))
    atlas.paste(Image.new('RGBA', (WHITE_RECT[2], WHITE_RECT[3]), (255, 255, 255, 255)), (WHITE_RECT[0], WHITE_RECT[1]))
    return atlas


def remap(uv, rect):
    x0, y0, w, h = rect
    return np.stack([(x0 + uv[:, 0] * w) / ATLAS, (y0 + uv[:, 1] * h) / ATLAS], axis=1)


def sample(img, uv):
    arr = np.asarray(img.convert('RGB'), dtype=np.float32) / 255
    h, w = arr.shape[:2]
    x = np.clip((uv[:, 0] % 1) * w, 0, w - 1).astype(int)
    y = np.clip((uv[:, 1] % 1) * h, 0, h - 1).astype(int)
    return arr[y, x]


def srgb_to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def load_model(gltf_dir, tex, name):
    g = json.load(open(os.path.join(gltf_dir, name + '.gltf')))
    blob = open(os.path.join(gltf_dir, g['buffers'][0]['uri']), 'rb').read()
    white_uv = np.array([(WHITE_RECT[0] + WHITE_RECT[2] / 2) / ATLAS, (WHITE_RECT[1] + WHITE_RECT[3] / 2) / ATLAS], dtype=np.float32)
    parts = []
    base = 0
    for prim in g['meshes'][0]['primitives']:
        at = prim['attributes']
        pos = accessor(g, blob, at['POSITION'])
        nrm = accessor(g, blob, at['NORMAL'])
        uv = accessor(g, blob, at['TEXCOORD_0'])
        ao = accessor(g, blob, at['COLOR_0'])[:, :3] if 'COLOR_0' in at else np.ones((len(pos), 3), np.float32)
        idx = accessor(g, blob, prim['indices']).reshape(-1).astype(np.uint32) if 'indices' in prim else np.arange(len(pos), dtype=np.uint32)
        mat = g['materials'][prim['material']]['name']
        if mat in CARDS:
            col = ao
            uv2 = remap(uv, CARDS[mat])
        else:
            col = ao * srgb_to_linear(sample(Image.open(os.path.join(tex, SAMPLED[mat])), uv))
            uv2 = np.tile(white_uv, (len(pos), 1))
        parts.append((pos, nrm, uv2.astype(np.float32), col.astype(np.float32), idx + base))
        base += len(pos)
    return [np.concatenate([p[i] for p in parts]) for i in range(5)]


def write_glb(path, meshes, atlas_png):
    bin_ = bytearray()
    views, accs, gl_meshes, nodes = [], [], [], []

    def add(arr, kind, target):
        nonlocal bin_
        while len(bin_) % 4:
            bin_ += b'\0'
        data = arr.tobytes()
        views.append({'buffer': 0, 'byteOffset': len(bin_), 'byteLength': len(data), 'target': target})
        bin_ += data
        acc = {'bufferView': len(views) - 1, 'componentType': 5125 if arr.dtype == np.uint32 else 5126, 'count': len(arr), 'type': kind}
        if kind == 'VEC3' and arr.dtype == np.float32:
            acc['min'] = arr.min(0).tolist()
            acc['max'] = arr.max(0).tolist()
        accs.append(acc)
        return len(accs) - 1

    for key, (pos, nrm, uv, col, idx) in meshes.items():
        prim = {
            'attributes': {'POSITION': add(pos, 'VEC3', 34962), 'NORMAL': add(nrm, 'VEC3', 34962), 'TEXCOORD_0': add(uv, 'VEC2', 34962), 'COLOR_0': add(col, 'VEC3', 34962)},
            'indices': add(idx.reshape(-1), 'SCALAR', 34963),
            'material': 0,
        }
        gl_meshes.append({'name': key, 'primitives': [prim]})
        nodes.append({'name': key, 'mesh': len(gl_meshes) - 1})
    # 圖集嵌在 glb 裡（材質 0 的 baseColorTexture）：執行期由 GLTFLoader 建貼圖
    while len(bin_) % 4:
        bin_ += b'\0'
    views.append({'buffer': 0, 'byteOffset': len(bin_), 'byteLength': len(atlas_png)})
    bin_ += atlas_png
    while len(bin_) % 4:
        bin_ += b'\0'
    doc = {'asset': {'version': '2.0', 'generator': 'bake_ground_cover.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}],
           'nodes': nodes, 'meshes': gl_meshes, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(bin_)}],
           'images': [{'bufferView': len(views) - 1, 'mimeType': 'image/png'}], 'textures': [{'source': 0, 'sampler': 0}],
           'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
           'materials': [{'name': 'cover', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0}, 'alphaMode': 'MASK', 'doubleSided': True}]}
    js = json.dumps(doc, separators=(',', ':')).encode()
    while len(js) % 4:
        js += b' '
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(bin_)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
        f.write(struct.pack('<II', len(bin_), 0x004E4942) + bytes(bin_))


def main():
    gltf_dir = os.path.join(SRC, 'glTF')
    tex = os.path.join(SRC, 'Textures')
    os.makedirs(OUT, exist_ok=True)
    png = io.BytesIO()
    build_atlas(tex).save(png, format='PNG', optimize=True)
    meshes = {key: load_model(gltf_dir, tex, name) for key, name in MODELS.items()}
    write_glb(os.path.join(OUT, 'cover.glb'), meshes, png.getvalue())
    for key, m in meshes.items():
        print(key, len(m[0]), 'verts', len(m[4]) // 3, 'tris')
    print('glb', os.path.getsize(os.path.join(OUT, 'cover.glb')), 'atlas png', len(png.getvalue()))


if __name__ == '__main__':
    main()

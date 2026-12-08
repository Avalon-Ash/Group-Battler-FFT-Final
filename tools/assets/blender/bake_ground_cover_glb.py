# Prepare the ground-cover props (last-mile 4a: grass tufts, small bushes, flowers, pebbles) for
# engine/render3d/scene/terrain/GroundCover.ts, into public/assets/ground3d.
#   - KayKit Forest Nature (CC0, textured): baked into vertex-coloured .glb by the same baker as the 3D trees
#     (bake_obstacle_glb.bake), so they keep the palette the tree obstacles already use.
#   - Kenney Nature Kit (CC0, flat material colours): copied as-is; GroundCover turns the material colour into
#     vertex colour when it loads them.
#
# Usage: python tools/assets/blender/bake_ground_cover_glb.py <assets3d dir> <out dir>
#   e.g. python tools/assets/blender/bake_ground_cover_glb.py C:/Git/_asset_staging/assets3d public/assets/ground3d
#
# The lists must match the files R3D_GROUND_COVER (constants/render3d.ts) asks for; every model is 16..76 triangles.
import os
import shutil
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bake_obstacle_glb import FOREST_DIR, bake

KENNEY_DIR = 'kenney_nature_kit/extracted/Models/GLTF format'
KAYKIT = ['Grass_1_A_Color1', 'Grass_2_A_Color1']
KENNEY = [
    'grass_leafs', 'plant_bushSmall', 'plant_flatTall', 'plant_bushLarge', 'flower_purpleA', 'stone_smallC',
    'stone_smallB', 'rock_smallFlatA',
]

if __name__ == '__main__':
    assets, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    for name in KAYKIT:
        bake(os.path.join(assets, FOREST_DIR), name, out)
    for name in KENNEY:
        shutil.copyfile(os.path.join(assets, KENNEY_DIR, name + '.glb'), os.path.join(out, name + '.glb'))

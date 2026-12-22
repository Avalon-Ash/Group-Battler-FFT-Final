"""What each unit holds: a generated prop, its size, and how it sits in the hand.

A prop is painted and generated standing up, facing -Y. `turn` maps its (right, back, up) axes into the rest pose (arms straight
out, palms down), `tilt` then rolls it about the arm, `spin` about the vertical, `at` is the offset of the prop's `grip` (its own space, 0..1 of its height)
from the hand slot.
"""
SHIELD = {'hand': 'l', 'turn': ((0, 1, 0), (0, 0, -1), (-1, 0, 0)), 'tilt': 38, 'at': (0.02, -0.02, 0.07), 'grip': 0.52, 'triangles': 700, 'texel': 0.95}
# held out in the rest pose the blade runs forward (-Y), its edge towards the knuckles
SWORD = {'hand': 'r', 'turn': ((1, 0, 0), (0, 0, 1), (0, -1, 0)), 'spin': 40, 'at': (0, 0, 0), 'grip': 0.17, 'triangles': 420, 'texel': 0.7}
PROPS = {
    'BLUE_TANK': [{**SHIELD, 'name': 'shield_blue', 'height': 1.02}, {**SWORD, 'name': 'sword_blue', 'height': 1.12}],
    'RED_TANK': [{**SHIELD, 'name': 'shield_red', 'height': 1.02}, {**SWORD, 'name': 'sword_red', 'height': 1.12}],
}


def props_of(name):
    return PROPS.get('_'.join(name.upper().split('_')[:2]), [])

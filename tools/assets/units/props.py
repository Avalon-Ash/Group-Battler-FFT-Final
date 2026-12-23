"""What each unit holds: a generated prop, its size, and how it sits in the hand.

A prop is painted and generated standing up, facing -Y. `turn` maps its (right, back, up) axes into the rest pose (arms straight
out, palms down), `tilt` then rolls it about the arm, `spin` about the vertical, `at` is the offset of the prop's `grip` (its own space, 0..1 of its height)
from the hand slot.
"""
import numpy as np

SHIELD = {'hand': 'l', 'turn': ((0, 1, 0), (0, 0, -1), (-1, 0, 0)), 'tilt': 38, 'at': (0.02, -0.02, 0.07), 'grip': 0.52, 'triangles': 700, 'texel': 0.95}
# held out in the rest pose the blade runs forward (-Y), its edge towards the knuckles
SWORD = {'hand': 'r', 'turn': ((1, 0, 0), (0, 0, 1), (0, -1, 0)), 'spin': 40, 'at': (0, 0, 0), 'grip': 0.17, 'triangles': 420, 'texel': 0.7}
# the wooden back of the bow looks along the arm, its upper end is on the thumb's side
BOW = {'hand': 'l', 'turn': ((0, 0, 1), (-1, 0, 0), (0, -1, 0)), 'at': (-0.04, 0, 0), 'grip': 0.5, 'triangles': 500, 'texel': 0.7}
# `spin` 90 lays a thing along the forearm: a hanging hand then holds it upright
STAFF = {**SWORD, 'spin': 62, 'grip': 0.47, 'triangles': 800}
# lies in the palm, its top on the thumb's side: an arm across the chest hugs it
BOOK = {'hand': 'l', 'turn': ((-1, 0, 0), (0, 0, -1), (0, -1, 0)), 'at': (-0.02, 0, -0.07), 'grip': 0.45, 'triangles': 200, 'texel': 0.7}
PROPS = {
    'BLUE_TANK': [{**SHIELD, 'name': 'shield_blue', 'height': 1.02}, {**SWORD, 'name': 'sword_blue', 'height': 1.12}],
    'RED_TANK': [{**SHIELD, 'name': 'shield_red', 'height': 1.02}, {**SWORD, 'name': 'sword_red', 'height': 1.12}],
    'BLUE_WARRIOR': [{**SWORD, 'name': 'sword_warrior', 'height': 1.4, 'spin': 0}],
    'RED_WARRIOR': [{**SWORD, 'name': 'axe', 'height': 1.2, 'spin': 0, 'grip': 0.25, 'triangles': 600}],
    'BLUE_RANGER': [{**BOW, 'name': 'bow', 'height': 1.45}],
    'RED_RANGER': [{**BOW, 'name': 'bow', 'height': 1.45}],
    'BLUE_MAGE': [{**STAFF, 'name': 'staff_moon', 'height': 1.8}],
    'RED_MAGE': [{**STAFF, 'name': 'staff_wood', 'height': 1.85}],
    'BLUE_SUPPORT': [{**BOOK, 'name': 'book', 'height': 0.5}, {**SWORD, 'name': 'bell', 'height': 0.5, 'spin': 90, 'grip': 0.8}],
    'RED_SUPPORT': [{**SWORD, 'name': 'flask', 'height': 0.46, 'spin': 60, 'grip': 0.75, 'texel': 0.9}],
}


def props_of(name):
    return PROPS.get('_'.join(name.upper().split('_')[:2]), [])


def held_as(spec):
    """3x3: the prop's own (right, back, up) axes into the rest pose."""
    a, b = np.radians(spec.get('tilt', 0)), np.radians(spec.get('spin', 0))
    spin = np.array([[np.cos(b), -np.sin(b), 0], [np.sin(b), np.cos(b), 0], [0, 0, 1]])
    tilt = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
    return spin @ tilt @ np.array(spec['turn'], dtype=float).T

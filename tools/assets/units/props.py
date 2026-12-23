"""What each unit holds: a generated prop, its size, and how it sits in the hand.

A prop is painted and generated standing up, facing -Y. `turn` maps its (right, back, up) axes into the rest pose (arms straight
out, palms down), `tilt` then rolls it about the arm, `spin` about the vertical. Its `grip` (its own height, 0..1, `centre` off its
middle there) goes into the fist, which closes around `thick`, half its width there (grip.py); without `thick` it is fixed to the
hand bone, off by `at`.
"""
import numpy as np

SHIELD = {'hand': 'l', 'turn': ((0, 1, 0), (0, 0, -1), (-1, 0, 0)), 'tilt': 38, 'at': (0.02, -0.02, 0.07), 'grip': 0.52, 'triangles': 700, 'texel': 0.95}
# held out in the rest pose the blade runs forward (-Y), its edge towards the knuckles
SWORD = {'hand': 'r', 'turn': ((1, 0, 0), (0, 0, 1), (0, -1, 0)), 'spin': 40, 'thick': 0.03, 'grip': 0.17, 'triangles': 420, 'texel': 0.7}
# the wooden back of the bow looks along the arm, its upper end is on the thumb's side; `string` is how far behind its middle that runs
BOW = {'hand': 'l', 'turn': ((0, 0, 1), (-1, 0, 0), (0, -1, 0)), 'thick': 0.042, 'centre': (0, -0.072), 'string': 0.122, 'grip': 0.5, 'triangles': 500, 'texel': 0.7}
STAFF = {**SWORD, 'spin': 22, 'thick': 0.04, 'grip': 0.55, 'triangles': 800}
# lies in the palm, its top on the thumb's side: an arm across the chest hugs it
BOOK = {'hand': 'l', 'turn': ((-1, 0, 0), (0, 0, -1), (0, -1, 0)), 'at': (-0.02, 0, -0.07), 'grip': 0.45, 'triangles': 200, 'texel': 0.7, 'flat': True}
PROPS = {
    'BLUE_TANK': [{**SHIELD, 'name': 'shield_blue', 'height': 1.02}, {**SWORD, 'name': 'sword_blue', 'height': 1.12}],
    'RED_TANK': [{**SHIELD, 'name': 'shield_red', 'height': 1.02}, {**SWORD, 'name': 'sword_red', 'height': 1.12}],
    'BLUE_WARRIOR': [{**SWORD, 'name': 'sword_warrior', 'height': 1.4, 'spin': 0, 'thick': 0.04}],
    'RED_WARRIOR': [{**SWORD, 'name': 'axe', 'height': 1.2, 'spin': 0, 'thick': 0.048, 'grip': 0.25, 'triangles': 600}],
    'BLUE_RANGER': [{**BOW, 'name': 'bow', 'height': 1.45}],
    'RED_RANGER': [{**BOW, 'name': 'bow', 'height': 1.45}],
    'BLUE_MAGE': [{**STAFF, 'name': 'staff_moon', 'height': 1.8}],
    'RED_MAGE': [{**STAFF, 'name': 'staff_wood', 'height': 1.85}],
    # a bell hangs from the fist: it runs along the arm, the fingers go round its ring
    'BLUE_SUPPORT': [{**BOOK, 'name': 'book', 'height': 0.5}, {**SWORD, 'name': 'bell', 'height': 0.5, 'spin': 90, 'across': True, 'thick': 0.02, 'grip': 0.92}],
    'RED_SUPPORT': [{**SWORD, 'name': 'flask', 'height': 0.46, 'spin': 14, 'thick': 0.05, 'grip': 0.84, 'texel': 0.9}],
}
FISTS = {'RANGER': 'r', 'WARRIOR': 'l'}         # hands that hold nothing and close all the same: one draws, one takes the hilt as well


def props_of(name):
    return PROPS.get('_'.join(name.upper().split('_')[:2]), [])


def held_as(spec):
    """3x3: the prop's own (right, back, up) axes into the rest pose."""
    a, b = np.radians(spec.get('tilt', 0)), np.radians(spec.get('spin', 0))
    spin = np.array([[np.cos(b), -np.sin(b), 0], [np.sin(b), np.cos(b), 0], [0, 0, 1]])
    tilt = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
    return spin @ tilt @ np.array(spec['turn'], dtype=float).T

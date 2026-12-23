"""How each role stands and carries its things, and the KayKit clips moved onto that stance (offline, Blender 4.5).

Those clips are made for a barrel of a body: arms held well clear of it, knees bent. The stances follow the approved
paintings (art-source/units/concept/cast20.jpg). The idle is ours; the walk keeps its legs; a blow taken and the swing of a
blade are the clip's own motion played from our stance; shots and spells are posed here (ACTS), key by key. The game lets go
of a blow at the very end of its clip, so that is where it lands. Angles are degrees, lengths model units, the figure faces
-Y, its left is +X.
"""
import math

import bpy
import numpy as np
from mathutils import Quaternion, Vector

from props import held_as, props_of

PERIOD = 2.6            # seconds of one breath
SIDES = (('l', 1), ('r', -1))
HELD = 0.5              # how much of the clip's motion the other arm takes part in
SPRAWL = {'WARRIOR': 18}       # who falls on the face: that clip leaves chest and head in the air by so many degrees
STAFF, SWING = 1.5, 26   # a thing this long swings out so many degrees while its bearer falls
SHRUG = (0.045, 0.03)   # a raised arm lifts the shoulder and brings it forward: a third of the way is the shoulder blade's
REST_ARM = {'upper': (14, 4), 'fore': (10, 16)}

# upper, fore: which way that half of the arm points, (out to the side, forward); hanging straight down is (0, 0)
# aim: where the long side of the held thing points (x, y, z); face: where its front looks
# stride: what of that is different on the move, so nothing drags or cuts a knee
# feet: ankle (sideways from the middle, forward) and how far the toes turn out; swing: how much the arm takes part in the walk
STANCES = {
    'TANK': {
        'hips': (0.0, 0.0, 0.012), 'turn': -6, 'lean': 1, 'look': 4,
        'feet': {'l': (0.21, 0.07, 14), 'r': (0.20, -0.06, 24)},
        'l': {'upper': (18, 16), 'fore': (4, 58), 'aim': (0.10, 0.12, 1), 'face': (0.55, -0.8, 0), 'swing': 0.15},
        'r': {'upper': (24, -2), 'fore': (20, 16), 'aim': (-0.45, -0.72, -0.50), 'swing': 0.4},
    },
    'WARRIOR': {
        'hips': (-0.025, 0.0, 0.016), 'turn': 10, 'lean': 2, 'look': -6,
        'feet': {'l': (0.23, 0.09, 18), 'r': (0.21, -0.07, 28)},
        'l': {**REST_ARM, 'swing': 0.8},
        'r': {'upper': (20, 4), 'fore': (6, 40), 'aim': (0.48, -0.54, -0.52), 'swing': 0.35,
              'stride': {'upper': (22, 2), 'fore': (12, 44), 'aim': (0.22, -0.82, -0.36)}},
    },
    'RANGER': {
        'hips': (0.015, 0.0, 0.01), 'turn': -10, 'lean': 1, 'look': 8,
        'feet': {'l': (0.18, 0.07, 14), 'r': (0.20, -0.06, 26)},
        'l': {'upper': (18, 8), 'fore': (18, 62), 'aim': (0.06, 0.05, 1), 'swing': 0.15},
        'r': {**REST_ARM, 'swing': 0.8},
    },
    'MAGE': {
        'hips': (-0.01, 0.0, 0.006), 'turn': 6, 'lean': 1, 'look': -4,
        'feet': {'l': (0.17, 0.03, 16), 'r': (0.17, -0.03, 20)},
        'l': {'upper': (20, 2), 'fore': (18, 14), 'swing': 0.5},
        'r': {'upper': (26, 6), 'fore': (34, 66), 'aim': (-0.04, 0.02, 1), 'swing': 0.12, 'stride': {'fore': (34, 76)}},
    },
    'BLUE_SUPPORT': {
        'hips': (0.0, 0.0, 0.006), 'turn': 0, 'lean': 1, 'look': 0,
        'feet': {'l': (0.16, 0.02, 14), 'r': (0.16, -0.02, 18)},
        'l': {'upper': (20, 48), 'fore': (-46, 84), 'aim': (0.14, 0.16, 1), 'face': (0.1, -1, 0), 'swing': 0.1},
        'r': {'upper': (24, 2), 'fore': (18, 20), 'aim': (0.06, 0, 1), 'swing': 0.25, 'stride': {'upper': (28, 2), 'fore': (22, 16)}},
    },
    'RED_SUPPORT': {
        'hips': (0.01, 0.0, 0.008), 'turn': 4, 'lean': 2, 'look': -4,
        'feet': {'l': (0.17, 0.05, 14), 'r': (0.18, -0.04, 22)},
        'l': {'upper': (16, 4), 'fore': (12, 24), 'swing': 0.5},
        'r': {'upper': (16, 22), 'fore': (2, 104), 'aim': (0, 0, 1), 'swing': 0.12},
    },
}

# [(when, what differs from the stance, how it gets there)]. reach: where the grip of that hand goes; pole: which way its elbow points
RAISED = {'upper': (24, 40), 'fore': (6, 60)}
AIMED = {'turn': -62, 'lean': 0, 'look': -4, 'hips': (0.02, 0.0, 0.03), 'feet': {'l': (0.11, 0.19, 6), 'r': (0.17, -0.17, 68)}}
THRUST = {'reach': (-0.36, -0.64, 1.20), 'pole': (-1, 0.2, -0.8), 'aim': (0.34, -0.78, 0.52)}       # the foot of the staff goes past the hip
PASSING = (0.80, {'turn': 0, 'lean': 1, 'look': 0, 'hips': (-0.01, -0.02, 0.022), 'r': {'reach': (-0.58, -0.46, 1.20), 'pole': (-1, 0.4, -0.8), 'aim': (-0.12, -0.26, 1)}, 'l': {'upper': (28, 6), 'fore': (12, 26)}}, 'smooth')
ACTS = {
    'RANGER': {'attack': [                                                 # the arrow goes on in front of the belly; then the body turns away under it
        (0.32, {'turn': -10, 'lean': 4, 'look': 0, 'hips': (0.01, 0.0, 0.02), 'feet': {'l': (0.15, 0.13, 10), 'r': (0.18, -0.11, 46)},
                'l': {'reach': (0.03, -0.60, 1.10), 'pole': (1, 0.2, -0.8), 'aim': (-0.30, 0, 1), 'face': (0, -1, 0)},
                'r': {'reach': 'string', 'pole': (-1, 0.3, -0.7)}}, 'out'),
        (0.82, {**AIMED, 'l': {'reach': (-0.03, -0.90, 1.38), 'pole': (1, 0, -0.6), 'aim': (-0.16, 0, 1), 'face': (0, -1, 0)},
                'r': {'reach': (-0.17, -0.20, 1.40), 'pole': (-1, 0.7, 0.15)}}, 'smooth'),
        (1.00, {**AIMED, 'lean': -2, 'l': {'reach': (-0.03, -0.91, 1.385), 'pole': (1, 0, -0.6), 'aim': (-0.16, 0, 1), 'face': (0, -1, 0)},
                'r': {'reach': (-0.18, -0.175, 1.405), 'pole': (-1, 0.7, 0.2)}}, 'smooth'),
    ]},
    'TANK': {'attack': [                                                   # over the shoulder and down, clear of the body and of the shield
        (0.22, {'turn': 10, 'lean': -2, 'look': 0, 'hips': (0.0, 0.01, 0.012), 'r': {'reach': (-0.60, -0.28, 1.22), 'pole': (-0.9, 0.5, -0.8), 'aim': (-0.60, -0.40, 0.70)}}, 'smooth'),
        (0.50, {'turn': 24, 'lean': -6, 'look': 0, 'hips': (-0.01, 0.03, 0.015), 'r': {'reach': (-0.58, -0.02, 1.52), 'pole': (-0.8, 0.6, -0.7), 'aim': (-0.20, 0.72, 0.66)}}, 'out'),
        (0.78, {'turn': 4, 'lean': 2, 'look': 0, 'hips': (0.0, -0.02, 0.02), 'r': {'reach': (-0.46, -0.40, 1.54), 'pole': (-1, 0.3, -0.7), 'aim': (-0.10, -0.16, 1)}}, 'smooth'),
        (1.00, {'turn': -24, 'lean': 13, 'look': 0, 'hips': (0.0, -0.08, 0.05), 'feet': {'l': (0.20, 0.15, 14), 'r': (0.20, -0.10, 30)},
                'r': {'reach': (-0.34, -0.50, 0.80), 'pole': (-1, 0.5, 0.3), 'aim': (0.06, -0.92, -0.34)}}, 'in'),
    ]},
    'WARRIOR': {'attack': [
        (0.24, {'turn': 16, 'lean': -3, 'look': 0, 'hips': (-0.02, 0.01, 0.016), 'l': {'upper': (24, 24), 'fore': (10, 44)},
                'r': {'reach': (-0.60, -0.28, 1.20), 'pole': (-0.9, 0.5, -0.8), 'aim': (-0.60, -0.40, 0.70)}}, 'smooth'),
        (0.52, {'turn': 32, 'lean': -8, 'look': 0, 'hips': (-0.02, 0.04, 0.02), 'l': {'upper': (30, 34), 'fore': (10, 50)},
                'r': {'reach': (-0.56, 0.06, 1.50), 'pole': (-0.7, 0.7, -0.7), 'aim': (-0.24, 0.76, 0.58)}}, 'out'),
        (0.80, {'turn': 4, 'lean': 4, 'look': 0, 'hips': (0.0, -0.03, 0.04), 'l': {'upper': (36, 6), 'fore': (24, 30)},
                'r': {'reach': (-0.42, -0.42, 1.56), 'pole': (-1, 0.3, -0.7), 'aim': (-0.06, -0.20, 1)}}, 'smooth'),
        (1.00, {'turn': -30, 'lean': 18, 'look': 0, 'hips': (0.0, -0.12, 0.08), 'feet': {'l': (0.22, 0.22, 16), 'r': (0.21, -0.14, 36)}, 'l': {'upper': (40, -20), 'fore': (30, 6)},
                'r': {'reach': (-0.18, -0.72, 0.98), 'pole': (-1, 0.2, -0.7), 'aim': (0.08, -0.92, -0.34)}}, 'in'),
    ]},
    'MAGE': {
        'attack': [
            (0.50, {'turn': 26, 'lean': -7, 'look': 2, 'hips': (-0.02, 0.03, 0.02),
                    'r': {'reach': (-0.58, -0.10, 1.34), 'pole': (-0.6, 1, -0.6), 'aim': (-0.10, 0.30, 1)}, 'l': RAISED}, 'out'),
            PASSING,
            (1.00, {'turn': -20, 'lean': 9, 'look': 0, 'hips': (0.0, -0.05, 0.03), 'feet': {'l': (0.17, 0.02, 16), 'r': (0.17, -0.03, 30)},
                    'r': THRUST, 'l': {'upper': (30, -28), 'fore': (18, -4)}}, 'in'),
        ],
        'cast': [
            (0.28, {'turn': 8, 'lean': -6, 'look': 0, 'hips': (0.0, 0.02, 0.0),
                    'r': {'reach': (-0.44, -0.24, 1.46), 'pole': (-1, 0.4, -0.7), 'aim': (-0.06, 0.04, 1)}, 'l': {'reach': (0.36, -0.48, 1.30), 'pole': (1, 0.4, -0.8)}}, 'smooth'),
            (0.58, {'turn': 4, 'lean': -7, 'look': 0, 'hips': (0.0, 0.02, 0.012),
                    'r': {'reach': (-0.45, -0.25, 1.49), 'pole': (-1, 0.4, -0.7), 'aim': (0.05, -0.06, 1)}, 'l': {'reach': (0.40, -0.50, 1.36), 'pole': (1, 0.4, -0.8)}}, 'smooth'),
            (0.86, {'turn': 12, 'lean': -8, 'look': 0, 'hips': (0.0, 0.03, 0.0),
                    'r': {'reach': (-0.46, -0.16, 1.52), 'pole': (-1, 0.4, -0.7), 'aim': (-0.08, 0.16, 1)}, 'l': {'reach': (0.36, -0.44, 1.34), 'pole': (1, 0.4, -0.8)}}, 'smooth'),
            (1.00, {'turn': -12, 'lean': 7, 'look': 0, 'hips': (0.0, -0.04, 0.03),
                    'r': {**THRUST, 'reach': (-0.38, -0.60, 1.28)}, 'l': {'reach': (0.24, -0.66, 1.30), 'pole': (1, 0.2, -0.8)}}, 'in'),
        ],
    },
    'BLUE_MAGE': {                                                         # out where the brim of the hat ends
        'attack': [
            (0.50, {'turn': 26, 'lean': -7, 'look': 2, 'hips': (-0.02, 0.03, 0.02),
                    'r': {'reach': (-0.74, -0.14, 1.20), 'pole': (-0.6, 1, -0.6), 'aim': (-0.42, 0.18, 1)}, 'l': RAISED}, 'out'),
            PASSING,
            (1.00, {'turn': -20, 'lean': 9, 'look': 0, 'hips': (0.0, -0.05, 0.03), 'feet': {'l': (0.17, 0.02, 16), 'r': (0.17, -0.03, 30)},
                    'r': THRUST, 'l': {'upper': (30, -28), 'fore': (18, -4)}}, 'in'),
        ],
        'cast': [
            (0.28, {'turn': 8, 'lean': -4, 'look': 0, 'hips': (0.0, 0.02, 0.0),
                    'r': {'reach': (-0.64, -0.48, 1.14), 'pole': (-1, 0.4, -0.7), 'aim': (-0.20, -0.26, 1)}, 'l': {'reach': (0.36, -0.48, 1.30), 'pole': (1, 0.4, -0.8)}}, 'smooth'),
            (0.58, {'turn': 4, 'lean': -5, 'look': 0, 'hips': (0.0, 0.02, 0.012),
                    'r': {'reach': (-0.62, -0.50, 1.20), 'pole': (-1, 0.4, -0.7), 'aim': (-0.12, -0.32, 1)}, 'l': {'reach': (0.40, -0.50, 1.36), 'pole': (1, 0.4, -0.8)}}, 'smooth'),
            (0.86, {'turn': 12, 'lean': -5, 'look': 0, 'hips': (0.0, 0.03, 0.0),
                    'r': {'reach': (-0.70, -0.38, 1.18), 'pole': (-1, 0.4, -0.7), 'aim': (-0.28, -0.20, 1)}, 'l': {'reach': (0.36, -0.44, 1.34), 'pole': (1, 0.4, -0.8)}}, 'smooth'),
            (1.00, {'turn': -12, 'lean': 7, 'look': 0, 'hips': (0.0, -0.04, 0.03),
                    'r': {**THRUST, 'reach': (-0.38, -0.60, 1.24)}, 'l': {'reach': (0.24, -0.66, 1.30), 'pole': (1, 0.2, -0.8)}}, 'in'),
        ],
    },
    'BLUE_SUPPORT': {                                                      # rings the bell: its mouth points on from the arm
        'attack': [
            (0.45, {'turn': 20, 'lean': -5, 'look': 0, 'hips': (-0.01, 0.02, 0.012), 'r': {'reach': (-0.70, -0.12, 1.26), 'pole': (-0.6, 0.6, -1), 'aim': (0.80, -0.10, 0.45)}}, 'out'),
            (1.00, {'turn': -10, 'lean': 8, 'look': 0, 'hips': (0.0, -0.05, 0.025), 'r': {'reach': (-0.50, -0.62, 1.14), 'pole': (-1, 0.2, -0.8), 'aim': (0.05, 0.80, 0.55)}}, 'in'),
        ],
        'cast': [
            (0.32, {'turn': 6, 'lean': -4, 'look': 0, 'hips': (0.0, 0.01, 0.0), 'r': {'reach': (-0.70, -0.04, 1.62), 'pole': (-1, 0.2, -0.7), 'aim': (0.85, 0.10, -0.45)}}, 'smooth'),
            (0.54, {'turn': 3, 'lean': -5, 'look': 0, 'hips': (0.0, 0.01, 0.010), 'r': {'reach': (-0.62, -0.06, 1.70), 'pole': (-1, 0.2, -0.7), 'aim': (-0.05, 0.10, -1)}}, 'smooth'),
            (0.76, {'turn': 2, 'lean': -5, 'look': 0, 'hips': (0.0, 0.01, 0.0), 'r': {'reach': (-0.70, -0.04, 1.64), 'pole': (-1, 0.2, -0.7), 'aim': (0.85, 0.10, -0.45)}}, 'smooth'),
            (1.00, {'turn': -4, 'lean': -6, 'look': 0, 'hips': (0.0, 0.0, 0.0), 'r': {'reach': (-0.60, -0.12, 1.74), 'pole': (-1, 0.2, -0.6), 'aim': (-0.05, 0.25, -1)}}, 'smooth'),
        ],
    },
    'RED_SUPPORT': {
        'attack': [
            (0.45, {'turn': 18, 'lean': -5, 'look': 0, 'hips': (-0.01, 0.02, 0.012), 'r': {'reach': (-0.46, -0.02, 1.30), 'pole': (-0.8, 1, -0.6), 'aim': (-0.2, 0.1, 1)}}, 'out'),
            (1.00, {'turn': -20, 'lean': 8, 'look': 0, 'hips': (0.0, -0.05, 0.025), 'r': {'reach': (-0.30, -0.66, 1.28), 'pole': (-1, 0.2, -0.8), 'aim': (0, -0.40, 0.92)}}, 'in'),
        ],
        'cast': [
            (0.30, {'turn': 6, 'lean': -5, 'look': 0, 'hips': (0.0, 0.01, 0.0), 'r': {'reach': (-0.58, -0.24, 1.60), 'pole': (-1, 0.3, -0.6), 'aim': (0.12, 0, 1)}}, 'smooth'),
            (0.60, {'turn': 2, 'lean': -6, 'look': 0, 'hips': (0.0, 0.01, 0.012), 'r': {'reach': (-0.58, -0.24, 1.66), 'pole': (-1, 0.3, -0.6), 'aim': (-0.14, 0, 1)}}, 'smooth'),
            (1.00, {'turn': -4, 'lean': -7, 'look': 0, 'hips': (0.0, 0.0, 0.0), 'r': {'reach': (-0.58, -0.26, 1.76), 'pole': (-1, 0.3, -0.5), 'aim': (0.05, -0.12, 1)}}, 'smooth'),
        ],
    },
}
WRIST = 60                              # degrees
FLICK = 75                              # degrees a joint may turn from one frame of a posed clip to the next: more is an arm that jumped
EASE = {'smooth': lambda x: x * x * (3 - 2 * x), 'in': lambda x: x * x, 'out': lambda x: 1 - (1 - x) ** 2}


def stance_of(name):
    team, role, _ = name.upper().split('_')
    return STANCES.get(f'{team}_{role}') or STANCES[role]


TORSO = ('hips', 'spine', 'chest', 'head')
STEPS = 24              # frames of a clip made here
STRING, ARROW = 'handIK.l', 'handIK.r'      # controls of the KayKit rig that no skin hangs on


def arm_of(s):
    return [f'{b}.{s}' for b in ('upperarm', 'lowerarm', 'wrist', 'hand', 'handslot')]


def about(axis, degrees):
    return Quaternion(axis, math.radians(degrees))


def towards(sign, out, forward):
    o, f = math.radians(out), math.radians(forward)
    return Vector((sign * math.sin(o), -math.sin(f) * math.cos(o), -math.cos(f) * math.cos(o)))


def flat(v, axis):
    """v without its part along the axis."""
    return (v - axis * v.dot(axis)).normalized()


class Body:
    """The rest skeleton, and turns in armature space made into keys."""

    def __init__(self, rig, palms):
        self.rig = rig
        self.at = {b.name: b.head_local.copy() for b in rig.data.bones}
        self.rest = {None: Quaternion()} | {b.name: b.matrix_local.to_quaternion() for b in rig.data.bones}
        self.parent = {b.name: b.parent.name if b.parent else None for b in rig.data.bones}
        self.palm = {s: Vector(palms.get(s, self.at[f'handslot.{s}'])) for s, _ in SIDES}
        self.twist = {s: 0.0 for s, _ in SIDES}                    # of the hand about the forearm, the last time an arm was posed

    def key(self, curves, frame, turned, moved=None, known=None):
        """`turned` {bone: how far it is turned from rest, armature space}; other parents are in `known` or at rest."""
        around = {**(known or {}), **turned}
        for bone, q in turned.items():
            up = self.parent[bone]
            local = self.rest[up].inverted() @ self.rest[bone]
            pose = (around.get(up, Quaternion()) @ self.rest[up]).inverted() @ q @ self.rest[bone]
            curves.add(bone, 'rotation_quaternion', frame, local.inverted() @ pose)
            curves.add(bone, 'location', frame, self.rest[bone].inverted() @ (moved or {}).get(bone, Vector()))      # zeros too: the old clip had some

    def shoulder(self, s, chest, moved, upper):
        """Where the arm starts, and how far the shoulder came along."""
        raised = max(0.0, min(1.0, (math.degrees((chest.inverted() @ upper).angle(Vector((0, 0, -1)))) - 35) / 75))
        shrug = Vector((0, -SHRUG[1] * raised, SHRUG[0] * raised))
        at = self.at['hips'] + moved
        for b, up in (('spine', 'hips'), ('chest', 'spine'), (f'upperarm.{s}', 'chest')):
            at = at + self.around[up] @ (self.at[b] - self.at[up] + (shrug if up == 'chest' else Vector()))
        return at, shrug

    def arm(self, s, sign, pose, torso, props, swing=0.0, moved=Vector()):
        """({bone: turn}, {upper arm: shift}), shoulder to hand. `swing` turns the whole arm forward."""
        self.around, chest = torso, torso['chest']
        ahead = about((1, 0, 0), -swing)
        straight, down = Vector((sign, 0, 0)), Vector((0, 0, -1))
        if 'reach' not in pose:
            upper, fore = (chest @ ahead @ towards(sign, *pose[k]) for k in ('upper', 'fore'))
            a = straight.rotation_difference(upper)
            b = upper.rotation_difference(fore) @ a
            a, b, hand = self.hold(s, a, b, upper, fore, pose, props, ahead)
            shift = self.shoulder(s, chest, moved, upper)[1]
        else:
            long = [(self.at[f'{x}.{s}'] - self.at[f'{y}.{s}']).length for x, y in (('lowerarm', 'upperarm'), ('wrist', 'lowerarm'))]
            palm, goal, upper, hand = self.palm[s] - self.at[f'wrist.{s}'], Vector(pose['reach']), chest @ down, Quaternion()
            hand = pose.get('was', pose.get('hand', hand))
            for _ in range(40):                                   # the shoulder comes along, and the hand turns with the arm unless it is given
                start, shift = self.shoulder(s, chest, moved, upper)
                line = goal - hand @ palm - start
                far = min(line.length, sum(long) * 0.998)
                bend = math.acos(max(-1, min(1, (long[0] ** 2 + far ** 2 - long[1] ** 2) / (2 * long[0] * far))))
                line = line.normalized()
                upper = Quaternion(line.cross(Vector(pose['pole'])).normalized(), bend) @ line
                fore = (line * far - upper * long[0]).normalized()
                a = down.rotation_difference(upper) @ straight.rotation_difference(down)
                b = upper.rotation_difference(fore) @ a
                near = self.twist[s]
                want = pose['hand'] if 'hand' in pose else self.hold(s, a, b, upper, fore, pose, props, ahead)[2]
                hand = hand.slerp(self.spare(want, want @ straight, fore), 0.5)      # half way: all the way it swings to and fro
            a, b, hand = self.share(s, a, b, upper, fore, hand, near if 'hand' in pose else 0)
        return dict(zip(arm_of(s), (a, b, b, hand, hand))), {f'upperarm.{s}': shift}

    def hold(self, s, a, b, upper, fore, pose, props, ahead):
        """Turns the hand so that the thing in it points where it should."""
        if 'aim' not in pose:
            return a, b, b
        up, front = props[s]
        aim = ahead @ Vector(pose['aim']).normalized()
        hand = (b @ up).rotation_difference(aim) @ b
        if 'reach' in pose and 'face' not in pose:                 # the roll that bends the wrist least
            was, want = flat(hand @ (self.at[f'wrist.{s}'] - self.at[f'lowerarm.{s}']), aim), flat(fore, aim)
            hand = Quaternion(aim, math.copysign(was.angle(want), was.cross(want).dot(aim))) @ hand
        if 'face' in pose:
            was, want = (flat(v, aim) for v in (hand @ front, ahead @ Vector(pose['face'])))
            hand = Quaternion(aim, math.copysign(was.angle(want), was.cross(want).dot(aim))) @ hand
        return self.share(s, a, b, upper, fore, hand)

    def spare(self, hand, along, fore):
        """A wrist bends only so far; past that what the hand holds tips over."""
        much = along.angle(fore) - math.radians(WRIST)
        return Quaternion(along.cross(fore).normalized(), much) @ hand if much > 0 else hand

    def share(self, s, a, b, upper, fore, hand, near=0.0):
        """The wrist only bends: what the hand is turned about the forearm the whole arm shares. The turn is the one closest to `near`."""
        t = hand @ b.inverted()
        twist = 2 * math.atan2(Vector((t.x, t.y, t.z)).dot(fore), t.w)
        twist = self.twist[s] = near + (twist - near + math.pi) % (2 * math.pi) - math.pi
        return Quaternion(upper, 0.6 * twist) @ a, Quaternion(fore, 0.9 * twist) @ b, hand

    def tilt(self, s, a, b, u, props):
        """Between two turns of a hand: the thing in it goes the short way from one direction to the other, whatever it rolls."""
        up, front = props[s]

        def rolled(aim):
            was, want = (flat((q @ up).rotation_difference(aim) @ q @ front, aim) for q in (a, b))
            return math.copysign(was.angle(want), was.cross(want).dot(aim))

        aim, whole = (a @ up).lerp(b @ up, u).normalized(), rolled(b @ up)
        now = whole + (rolled(aim) - whole + math.pi) % (2 * math.pi) - math.pi      # half a turn is either way round: the same way all along
        return Quaternion(aim, u * now) @ (a @ up).rotation_difference(aim) @ a

    def carried(self, s, pose, point):
        """Where a rest-pose point of the thing in that hand is in this pose."""
        turned, shifts, _ = pose
        spot = self.at['hips'] + shifts['hips']
        chain, joints = ['hips', 'spine', 'chest', f'upperarm.{s}', f'lowerarm.{s}', f'wrist.{s}', f'hand.{s}', f'handslot.{s}'], []
        for up, b in zip(chain, chain[1:]):
            spot = spot + turned[up] @ (self.at[b] - self.at[up] + shifts.get(b, Vector()))
            joints.append(spot)
        return spot + turned[chain[-1]] @ (point - self.at[chain[-1]]), joints

    def reached(self, s, pose):
        """The same arm, said by where its palm is and which way its elbow points."""
        palm, (_, _, shoulder, elbow, wrist, *_) = self.carried(s, pose, self.palm[s])
        return {'reach': palm, 'pole': flat(elbow - shoulder, (wrist - shoulder).normalized())}

    def lift(self, s, turned, shifts, points):
        """Raises the hand's turn until what is in it is out of the ground."""
        slot = f'handslot.{s}'
        at = self.carried(s, (turned, shifts, None), self.at[slot])[0]
        points = points - np.array(self.at[slot])
        for _ in range(30):
            now = points @ np.array(turned[slot].to_matrix()).T
            if now[:, 2].min() + at.z > 0.01:
                break
            up = Vector(now[now[:, 2].argmin()]).cross(Vector((0, 0, 1))).normalized()
            for b in (f'hand.{s}', slot):
                turned[b] = Quaternion(up, math.radians(2)) @ turned[b]

    def ankle(self, s, sign, foot):
        """Where a planted foot goes, and how it is turned."""
        x, forward, out = foot
        return Vector((sign * x, self.at[f'foot.{s}'].y - forward, self.at[f'foot.{s}'].z)), about((0, 0, 1), sign * out)

    def reach(self, s, hips, moved):
        return self.at['hips'] + moved + hips @ (self.at[f'upperleg.{s}'] - self.at['hips'])

    def length(self, s):
        hip, knee, foot = (self.at[f'{b}.{s}'] for b in ('upperleg', 'lowerleg', 'foot'))
        return (knee - hip).length + (foot - knee).length

    def leg(self, s, ankle, foot, hips, moved):
        """Hip to ankle; the knee goes where it has to, the way the foot points."""
        hip = self.reach(s, hips, moved)
        long = self.at[f'lowerleg.{s}'] - self.at[f'upperleg.{s}'], self.at[f'foot.{s}'] - self.at[f'lowerleg.{s}']
        thigh, shin = (bone.length for bone in long)
        reach = ankle - hip
        far = min(reach.length, (thigh + shin) * 0.9995)
        bend = math.acos(max(-1, min(1, (thigh ** 2 + far ** 2 - shin ** 2) / (2 * thigh * far))))
        ahead = foot @ Vector((0, -1, 0))
        out = math.atan2(ahead.x, -ahead.y)
        side = reach.cross(Vector((ahead.x, ahead.y, 0))).normalized()
        upper = Quaternion(side, bend) @ reach.normalized()
        lower = (reach.normalized() * far - upper * thigh).normalized()
        turned = {f'foot.{s}': foot, f'toes.{s}': foot}
        for bone, was, now, share in (('upperleg', long[0], upper, 0.5), ('lowerleg', long[1], lower, 1)):
            turned[f'{bone}.{s}'] = Quaternion(now, -out * share) @ was.rotation_difference(now)
        return turned


def play(body, action):
    """[(frame, {bone: turn from rest}, {bone: position})] of the whole clip, armature space."""
    rig, scene = body.rig, bpy.context.scene
    for b in rig.pose.bones:
        b.matrix_basis.identity()
    rig.animation_data.action = action
    if action.slots:
        rig.animation_data.action_slot = action.slots[0]
    lo, hi = (round(k) for k in action.frame_range)
    seen = []
    for f in range(lo, hi + 1):
        scene.frame_set(f)
        bpy.context.view_layer.update()
        seen.append((f, {b.name: b.matrix.to_quaternion() @ body.rest[b.name].inverted() for b in rig.pose.bones},
                     {b.name: b.head.copy() for b in rig.pose.bones}))
    return seen


class Curves:
    """Collects keys of one action."""

    def __init__(self):
        self.keys = {}

    def add(self, bone, path, frame, value):
        track = self.keys.setdefault((bone, path), [])
        if path == 'rotation_quaternion' and track and track[-1][1].dot(value) < 0:
            value = -value
        track.append((frame, value))

    def write(self, action):
        for (bone, path), track in self.keys.items():
            data_path = f'pose.bones["{bone}"].{path}'
            for c in [c for c in action.fcurves if c.data_path == data_path]:
                action.fcurves.remove(c)
            for i in range(len(track[0][1])):
                c = action.fcurves.new(data_path, index=i, action_group=bone)
                c.keyframe_points.add(len(track))
                c.keyframe_points.foreach_set('co', [x for f, v in track for x in (f, v[i])])
                for k in c.keyframe_points:
                    k.interpolation = 'LINEAR'
                c.update()


def stand(rig, name, actions, palms={}, things={}, string=None):
    """Rewrite the clips in place; `actions` {game animation: action}. Rest pose, per hand: `palms` where a thing sits in it,
    `things` its points. `string` is the middle of a bow's string."""
    body, stance = Body(rig, palms), stance_of(name)
    team, role, _ = name.upper().split('_')
    props = {p['hand']: (Vector(held_as(p)[:, 2]), -Vector(held_as(p)[:, 1])) for p in props_of(name)}
    seen = {k: play(body, a) for k, a in actions.items()}
    stood = posed(body, stance, props)
    breathe(body, stance, props, actions['idle'])
    walk(body, stance, props, seen['walk'], actions['walk'])
    onto(body, stance, stood, seen['hit'], things, actions['hit'])
    acts = ACTS.get(f'{team}_{role}') or ACTS[role]
    for k in ('attack', 'cast'):
        if k in actions:
            act(body, stance, props, stood, acts[k], actions[k], Vector(string) if string is not None else None)
    if role in SPRAWL:
        sprawl(body, seen['death'], SPRAWL[role], actions['death'])
        seen['death'] = play(body, actions['death'])
    drop(body, seen['death'], things, actions['death'])
    if string is not None:
        draw(body, actions, Vector(string), acts['attack'][0][0])


def posed(body, stance, props, breath=0.0, late=0.0):
    """(turns, shifts, {foot: (ankle, turn)}) of one held pose."""
    x, y, low = stance['hips']
    moved = Vector((x, y, -low - 0.010 * (1 - breath)))
    hips = about((0, 0, 1), stance['turn'] * 0.4)
    spine = hips @ about((0, 0, 1), stance['turn'] * 0.3) @ about((1, 0, 0), stance['lean'] * 0.5)
    chest = spine @ about((0, 0, 1), stance['turn'] * 0.3) @ about((1, 0, 0), stance['lean'] * 0.5 - 2.4 * breath)
    turned = {'root': Quaternion(), 'hips': hips, 'spine': spine, 'chest': chest, 'head': about((0, 0, 1), stance['look']) @ about((1, 0, 0), 1.2 * late)}
    shifts = {'hips': moved}
    for s, sign in SIDES:
        pose = stance[s] if 'reach' in stance[s] else {**stance[s], 'upper': (stance[s]['upper'][0] + 2.0 * late, stance[s]['upper'][1])}
        arm, shift = body.arm(s, sign, pose, turned, props, moved=moved)
        turned |= arm
        shifts |= shift
    feet = {s: body.ankle(s, sign, stance['feet'][s]) for s, sign in SIDES}
    return turned, shifts, feet


def legs(body, turned, shifts, feet):
    """Both legs to their feet; a long step lowers the body."""
    hips = shifts['hips']
    for s, _ in SIDES:
        gap = body.reach(s, turned['hips'], hips) - feet[s][0]
        hips.z -= max(0, gap.z - math.sqrt(max(0, (0.998 * body.length(s)) ** 2 - gap.x ** 2 - gap.y ** 2)))
    for s, _ in SIDES:
        turned |= body.leg(s, *feet[s], turned['hips'], hips)
    return turned


def breathe(body, stance, props, action):
    curves, steps = Curves(), round(PERIOD * bpy.context.scene.render.fps)
    for f in range(steps + 1):
        phase = 2 * math.pi * f / steps
        turned, shifts, feet = posed(body, stance, props, math.sin(phase), math.sin(phase - 0.7))       # arms and head follow the chest
        body.key(curves, f, legs(body, turned, shifts, feet), shifts)
    action.fcurves.clear()
    curves.write(action)


def act(body, stance, props, stood, keys, action, string):
    """From the stance through posed keys. In between every joint turns on its own; feet that move are lifted."""
    poses, asked = [(0, *posed(body, stance, props), 'smooth')], [stance]
    twists = [dict(body.twist)]
    for s, _ in SIDES:
        if 'aim' in stance[s]:                                            # what it holds is carried to the first pose too
            asked[0] = {**asked[0], s: {**stance[s], **body.reached(s, stood)}}
    off, lately, before = {}, {}, None
    for when, change, ease in keys:
        pose = {**stance, **change}
        if change.get('r', {}).get('reach') == 'string':                  # the fingers find the string where the bow holds it
            free = posed(body, {**pose, 'r': stance['r']}, props)
            pose['r'] = {**pose['r'], 'reach': body.carried('l', free, string)[0]}
        poses.append((when, *posed(body, pose, props), ease))
        asked.append(pose)
        twists.append(dict(body.twist))
    curves = Curves()
    chain = [b for b in TORSO] + [b for s, _ in SIDES for b in arm_of(s)]
    for f in range(STEPS + 1):
        x = f / STEPS
        k = next(i for i in range(1, len(poses)) if x <= poses[i][0] + 1e-6)
        (t0, q0, m0, f0, _), (t1, q1, m1, f1, ease) = poses[k - 1], poses[k]
        u = EASE[ease]((x - t0) / (t1 - t0))
        turned = {'root': Quaternion()}
        for b in chain:
            up = body.parent[b]
            turned[b] = turned[up] @ (q0[up].inverted() @ q0[b]).slerp(q1[up].inverted() @ q1[b], u)
        shifts = {b: m0[b].lerp(m1[b], u) for b in m0}
        for s, sign in SIDES:                                             # from one place to the next a hand goes straight
            a, b = asked[k - 1][s], asked[k][s]
            if 'reach' in a and 'reach' in b and ('aim' in a) == ('aim' in b):
                between = {q: Vector(a[q]).lerp(Vector(b[q]), u) for q in ('reach', 'pole')}
                if 'aim' in b:
                    between['hand'] = body.tilt(s, q0[f'hand.{s}'], q1[f'hand.{s}'], u, props)
                    if s in lately:                                       # an arm folded tight has two ways to get there: stay with the last frame's
                        between['was'] = lately[s]
                if s not in off:
                    body.twist[s], off[s] = twists[k - 1][s], None
                arm, shift = body.arm(s, sign, between, turned, props, moved=shifts['hips'])
                lately[s] = arm[f'hand.{s}']
                if off[s] is None:                                        # an arm said by its palm may be turned a little otherwise
                    off[s] = k, {q: q0[q] @ turn.inverted() for q, turn in arm.items()}
                if off[s][0] == k:
                    arm = {q: off[s][1][q].slerp(Quaternion(), u) @ turn for q, turn in arm.items()}
                turned |= arm
                shifts |= shift
        feet = {}
        for s, _ in SIDES:
            (p, a), (q, b) = f0[s], f1[s]
            lift = min(0.07, 0.4 * (q - p).length) * math.sin(math.pi * u)
            feet[s] = p.lerp(q, u) + Vector((0, 0, lift)), a.slerp(b, u)
        before = steady(action, f, before, turned)
        body.key(curves, f, legs(body, turned, shifts, feet), shifts)
    action.fcurves.clear()
    curves.write(action)


def steady(action, f, before, turned):
    fast = max((2 * math.degrees(math.acos(min(1, abs(turned[b].normalized().dot(q.normalized()))))), b) for b, q in (before or turned).items())
    if fast[0] > FLICK:
        raise ValueError(f'{action.name} frame {f}: {fast[1]} turns {fast[0]:.0f} degrees at once')
    return dict(turned)


def sprawl(body, seen, degrees, action):
    """Lays the upper body down once it has fallen."""
    curves = Curves()
    for k, (f, turn, _) in enumerate(seen):
        u = EASE['smooth'](max(0.0, min(1.0, (k / (len(seen) - 1) - 0.5) / 0.2)))
        body.key(curves, f, {'spine': about((1, 0, 0), degrees * u) @ turn['spine']}, known=turn)
    curves.write(action)


def drop(body, seen, things, action):
    """What falls from a dying hand comes to lie flat on the ground; the clip lets it hang in the air."""
    curves, last = Curves(), len(seen) - 1
    for s, points in things.items():
        slot, points = f'handslot.{s}', np.asarray(points) - np.array(body.at[f'handslot.{s}'])
        thin = Vector(np.linalg.svd(points - points.mean(0), full_matrices=False)[2][2])
        end = seen[last][1][slot]
        up = end @ thin
        flat_ = up.rotation_difference(Vector((0, 0, math.copysign(1, up.z))))
        for k, (f, turn, place) in enumerate(seen):
            u = EASE['smooth'](max(0.0, min(1.0, (k / last - 0.25) / 0.4)))
            q = Quaternion().slerp(flat_, u) @ turn[slot]
            if np.ptp(points, axis=0).max() > STAFF:       # its foot swings clear of the robe that tips over it
                out = (place[slot] - place['hips']) * Vector((1, 1, 0))
                q = about(Vector((0, 0, -1)).cross(out), SWING * math.sin(math.pi * min(1.0, k / last / 0.6))) @ q
            low = (points @ np.array(q.to_matrix()).T)[:, 2].min() + place[slot].z - 0.006
            where = place[slot] - Vector((0, 0, low if low < 0 else low * u))
            hand = turn[f'hand.{s}']
            shift = hand.inverted() @ (where - place[f'hand.{s}']) - (body.at[slot] - body.at[f'hand.{s}'])
            body.key(curves, f, {slot: q}, {slot: shift}, known=turn)
    curves.write(action)


def draw(body, actions, string, nocked):
    """The string and the arrow hang on two bones the skeleton has to spare: they go with the bow, but while it is drawn with the other hand."""
    lies = (body.palm['l'] - string).normalized()                  # which way the arrow points at rest
    for k, action in actions.items():
        curves = Curves()
        seen = play(body, action)
        for i, (f, turn, place) in enumerate(seen):
            q = turn['handslot.l']
            with_bow = lambda p: place['handslot.l'] + q @ (p - body.at['handslot.l'])
            hand = place['hand.r'] + turn['hand.r'] @ (body.palm['r'] - body.at['hand.r'])
            shot, soon = (k == 'attack' and (i + early) / (len(seen) - 1) >= nocked - 0.02 for early in (0, 1))
            line = (with_bow(body.palm['l']) - hand).normalized()                # the arrow waits there a frame early: between two places it would fly about
            for bone, turned, pulled in ((STRING, q, hand if shot else with_bow(string)), (ARROW, (q @ lies).rotation_difference(line) @ q if soon else q, hand if soon else with_bow(string))):
                where = pulled + turned @ (body.at[bone] - string) * (bone == STRING or shot)       # unseen it waits on the string, or it would grow out of thin air
                back = turn['root'].inverted()
                body.key(curves, f, {bone: turned}, {bone: back @ (where - place['root']) - (body.at[bone] - body.at['root'])}, known=turn)
            curves.add(ARROW, 'scale', f, Vector((1, 1, 1)) * (1.0 if shot else 0.001))        # at 0 the exporter loses which way it points
        curves.write(action)


def walk(body, stance, props, seen, action):
    """Its legs, our arms: they swing as far as the things in them allow."""
    ahead = []
    for f, turn, _ in seen:
        d = {s: turn['chest'].inverted() @ (turn[f'upperarm.{s}'] @ Vector((sign, 0, 0))) for s, sign in SIDES}
        ahead.append({s: math.degrees(math.atan2(-v.y, -v.z)) for s, v in d.items()})
    middle = {s: sum(a[s] for a in ahead) / len(ahead) for s, _ in SIDES}
    curves = Curves()
    for (f, turn, _), now in zip(seen, ahead):
        turned = {}
        for s, sign in SIDES:
            turned |= body.arm(s, sign, {**stance[s], **stance[s].get('stride', {})}, turn, props, (now[s] - middle[s]) * stance[s]['swing'])[0]
        body.key(curves, f, turned, known=turn)
    curves.write(action)


def onto(body, stance, stood, seen, things, action):
    """The clip's motion away from where it starts, played from our stance."""
    _, was, lay = seen[0]
    stood, shifts, _ = stood
    curves = Curves()
    for f, (_, turn, place) in enumerate(seen):
        turned = {b: turn[b] @ was[b].inverted() @ stood[b] for b in TORSO}
        in_chest = lambda q, b: q['chest'].inverted() @ q[b]
        for s, _ in SIDES:
            for b in arm_of(s):
                turned[b] = turned['chest'] @ Quaternion().slerp(in_chest(turn, b) @ in_chest(was, b).inverted(), HELD) @ in_chest(stood, b)
        turned['root'] = Quaternion()                                   # some clips turn it as well
        moved = {**shifts, 'hips': shifts['hips'] + place['hips'] - lay['hips']}
        for s, points in things.items():
            body.lift(s, turned, moved, np.asarray(points))
        feet = {}
        for s, sign in SIDES:
            ankle, foot = body.ankle(s, sign, stance['feet'][s])
            feet[s] = ankle + place[f'foot.{s}'] - lay[f'foot.{s}'], turn[f'foot.{s}'] @ was[f'foot.{s}'].inverted() @ foot
        body.key(curves, f, legs(body, turned, moved, feet), moved)
    action.fcurves.clear()
    curves.write(action)

"""How each role stands and carries its things, and the KayKit clips moved onto that stance (offline, Blender 4.5).

Those clips are made for a barrel of a body: arms held well clear of it, knees bent. The stances follow the approved
paintings (art-source/units/concept/cast20.jpg). The idle is ours; the walk keeps its legs; a blow taken is the clip's own
motion played from our stance; blows, shots and spells are posed here (ACTS). How they are paced follows the KayKit swings: up
fast, nearly still, down in three frames, nearly still again, back slowly. Angles are degrees, lengths model units, the figure
faces -Y, its left is +X.
"""
import json
import math
import os

import bpy
import numpy as np
from mathutils import Quaternion, Vector

from props import held_as, props_of
from role_cfg import CONTROL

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
# hugged: held against the chest, turns with it when a blow turns the body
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
        'r': {'upper': (23, 4), 'fore': (8, 40), 'aim': (0.48, -0.54, -0.52), 'swing': 0.35,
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
        'l': {'upper': (20, 48), 'fore': (-46, 84), 'aim': (0.14, 0.16, 1), 'face': (0.1, -1, 0), 'swing': 0.1, 'hugged': True},
        'r': {'upper': (24, 2), 'fore': (18, 20), 'aim': (0.06, 0, 1), 'swing': 0.25, 'stride': {'upper': (28, 2), 'fore': (22, 16)}},
    },
    'RED_SUPPORT': {
        'hips': (0.01, 0.0, 0.008), 'turn': 4, 'lean': 2, 'look': -4,
        'feet': {'l': (0.17, 0.05, 14), 'r': (0.18, -0.04, 22)},
        'l': {'upper': (16, 4), 'fore': (12, 24), 'swing': 0.5},
        'r': {'upper': (16, 22), 'fore': (2, 104), 'aim': (0, 0, 1), 'swing': 0.12},
    },
}

# One blow is five phases (data/units/appearance/swingPhases.json: how many frames each has here, how long it lasts in the game).
# Each phase is the poses it goes through, the last one is where it ends; `recover` ends in the stance. What is not said is the stance's.
# The game holds `hold` for as long as the windup needs, plays `strike` in a tenth of a second, and lets go at its end.
# at: how far through its phase a pose is passed (evenly, if not said)
# reach: where the grip of that hand goes; pole: which way its elbow points
GUARD = {'upper': (36, 42), 'fore': (12, 62)}          # the free arm: out in front while the body winds up, thrown back by the blow
FLUNG = {'upper': (46, -34), 'fore': (34, 0)}
SWEPT = {'upper': (52, -46), 'fore': (40, -10)}
AIMED = {'turn': -62, 'lean': 0, 'look': -4, 'hips': (0.02, 0.0, 0.03), 'feet': {'l': (0.11, 0.19, 6), 'r': (0.17, -0.17, 68)}}
BOW = {'pole': (1, 0, -0.6), 'aim': (-0.16, 0, 1), 'face': (0, -1, 0)}


# The sword arm as the blow lands, past it, and coming home. A little across, or the camera looks along the blade
SWUNG = ({'reach': (-0.20, -0.74, 1.04), 'pole': (-1, 0.2, -0.6), 'aim': (0.26, -0.94, -0.18)},
         {'reach': (0.16, -0.60, 0.70), 'pole': (-0.8, 0.0, -0.8), 'aim': (0.74, -0.46, -0.48)},
         {'reach': (-0.06, -0.62, 0.74), 'pole': (-0.9, 0.2, -0.7), 'aim': (0.52, -0.66, -0.52)})
# A tank's sword lies slanted in the fist (props.py, spin): with the elbow low no wrist could point it at anybody
CHOPPED = ({'reach': (-0.20, -0.66, 0.98), 'pole': (-1, -0.4, 0.4), 'aim': (-0.10, -0.95, -0.22)},
           {'reach': (0.06, -0.52, 0.80), 'pole': (-1, -0.4, 0.4), 'aim': (0.50, -0.75, -0.42)},
           {'reach': (-0.14, -0.54, 0.80), 'pole': (-1, -0.2, 0.0), 'aim': (0.30, -0.80, -0.46)})


def swing(back, step, low, deep, arm=SWUNG):
    """A blade over the shoulder and down across the body. back: how far the body turns away; step: of the front foot; low: how far
    it sinks; deep: how far the blow bows it. A turn below 0 takes the sword arm back, above 0 brings it through."""
    plant = {'r': (0.22, -0.17, 40)}
    return {
        'raise': [
            {'at': 0.6, 'turn': -0.4 * back, 'lean': -2, 'look': 0, 'hips': (-0.02, 0.06, 0.02), 'r': {'reach': (-0.64, -0.26, 1.18), 'pole': (-0.9, 0.5, -0.8), 'aim': (-0.62, -0.30, 0.74)}, 'l': GUARD},
            {'turn': -0.8 * back, 'lean': -6, 'look': 0, 'hips': (-0.03, 0.12, 0.02), 'feet': {'l': (0.20, 0.0, 14), **plant},
             'r': {'reach': (-0.63, 0.03, 1.42), 'pole': (-0.8, 0.7, -0.6), 'aim': (-0.38, 0.54, 0.76)}, 'l': GUARD}],
        'hold': [
            {'turn': -1.08 * back, 'lean': -13, 'look': 0, 'hips': (-0.03, 0.22, 0.075), 'feet': {'l': (0.20, 0.0, 14), **plant},
             'r': {'reach': (-0.58, 0.17, 1.49), 'pole': (-0.8, 0.7, -0.6), 'aim': (-0.22, 0.90, 0.42)}, 'l': GUARD}],
        'strike': [
            {'turn': -0.2 * back, 'lean': 1, 'look': 0, 'hips': (-0.01, -0.03, 0.05), 'feet': {'l': (0.21, 0.24, 14), **plant},
             'r': {'reach': (-0.54, -0.34, 1.52), 'pole': (-1, 0.3, -0.6), 'aim': (-0.34, -0.22, 0.92)}, 'l': {'upper': (40, 6), 'fore': (22, 30)}},
            {'turn': 0.5 * back, 'lean': 0.7 * deep, 'look': 0, 'hips': (0.0, -0.19, 0.6 * low), 'feet': {'l': (0.22, step, 16), **plant},
             'r': arm[0], 'l': FLUNG}],
        'follow': [
            {'turn': back, 'lean': deep, 'look': -6, 'hips': (0.02, -0.24, low), 'feet': {'l': (0.22, step, 16), **plant},
             'r': arm[1], 'l': SWEPT}],
        'recover': [
            {'turn': 0.7 * back, 'lean': 0.7 * deep, 'look': -4, 'hips': (0.01, -0.18, 0.7 * low), 'feet': {'l': (0.22, step, 16), **plant},
             'r': arm[2], 'l': FLUNG}],
    }


def thrust(back, wide):
    """A staff drawn back over the shoulder and brought down, head first: the forearm slopes down to the hand, or the wrist could not. wide: how far off the head it is raised (a hat takes room)."""
    plant = {'r': (0.18, -0.13, 32)}
    ahead = {'pole': (-1, 0.1, 0.7)}
    return {
        'raise': [
            {'turn': -back, 'lean': -8, 'look': 2, 'hips': (-0.02, 0.10, 0.02), 'feet': {'l': (0.17, 0.02, 14), **plant},
             'r': {'reach': (-0.56 - wide, 0.04, 1.26), 'pole': (-0.6, 1, -0.6), 'aim': (-0.10 - wide, 0.34, 1)}, 'l': GUARD}],
        'hold': [
            {'turn': -1.35 * back, 'lean': -14, 'look': 2, 'hips': (-0.02, 0.18, 0.055), 'feet': {'l': (0.17, 0.02, 14), **plant},
             'r': {'reach': (-0.56 - wide, 0.10, 1.28), 'pole': (-0.6, 1, -0.6), 'aim': (-0.10 - wide, 0.50, 1)}, 'l': GUARD}],
        'strike': [
            {'turn': 0, 'lean': 0, 'look': 0, 'hips': (-0.01, -0.03, 0.03), 'feet': {'l': (0.18, 0.18, 14), **plant},
             'r': {'reach': (-0.56 - 0.5 * wide, -0.42, 1.26), 'pole': (-1, 0.4, -0.2), 'aim': (-0.10, -0.24, 1)}, 'l': {'upper': (36, 6), 'fore': (14, 26)}},
            {'turn': 0.8 * back, 'lean': 11, 'look': 0, 'hips': (0.0, -0.15, 0.05), 'feet': {'l': (0.18, 0.26, 16), **plant},
             'r': {'reach': (-0.38, -0.66, 1.06), **ahead, 'aim': (0.06, -0.80, 0.60)}, 'l': FLUNG}],
        'follow': [
            {'turn': 1.4 * back, 'lean': 17, 'look': -4, 'hips': (0.01, -0.21, 0.08), 'feet': {'l': (0.18, 0.26, 16), **plant},
             'r': {'reach': (-0.32, -0.66, 0.90), **ahead, 'aim': (0.10, -0.96, 0.26)}, 'l': SWEPT}],
        'recover': [
            {'turn': 0.8 * back, 'lean': 10, 'look': -2, 'hips': (0.0, -0.13, 0.05), 'feet': {'l': (0.18, 0.26, 16), **plant},
             'r': {'reach': (-0.40, -0.60, 0.98), 'pole': (-1, 0.3, 0.1), 'aim': (0.02, -0.55, 0.84)}, 'l': FLUNG}],
    }


def conjure(wide):
    """A staff lifted with both arms and brought down at the enemy."""
    plant = {'r': (0.18, -0.10, 28)}
    open_, given = {'reach': (0.44, -0.40, 1.34), 'pole': (1, 0.4, -0.8)}, {'reach': (0.26, -0.72, 1.24), 'pole': (1, 0.2, -0.8)}
    return {
        'raise': [
            {'turn': -14, 'lean': -8, 'look': 0, 'hips': (0.0, 0.08, 0.0), 'feet': {'l': (0.17, 0.02, 14), **plant},
             'r': {'reach': (-0.46 - wide, -0.20, 1.46 - 0.9 * wide), 'pole': (-1, 0.4, -0.7), 'aim': (-0.10 - wide, 0.10, 1)}, 'l': open_}],
        'hold': [
            {'turn': -26, 'lean': -15, 'look': 0, 'hips': (0.0, 0.17, 0.04), 'feet': {'l': (0.17, 0.02, 14), **plant},
             'r': {'reach': (-0.48 - wide, -0.10, 1.50 - 0.9 * wide), 'pole': (-1, 0.4, -0.7), 'aim': (-0.12 - wide, 0.30, 1)}, 'l': {**open_, 'reach': (0.50, -0.30, 1.38)}}],
        'strike': [
            {'turn': 18, 'lean': 12, 'look': 0, 'hips': (0.0, -0.13, 0.05), 'feet': {'l': (0.18, 0.22, 16), **plant},
             'r': {'reach': (-0.38, -0.64, 1.08), 'pole': (-1, 0.1, 0.7), 'aim': (0.06, -0.80, 0.60)}, 'l': given}],
        'follow': [
            {'turn': 28, 'lean': 19, 'look': -2, 'hips': (0.0, -0.19, 0.08), 'feet': {'l': (0.18, 0.22, 16), **plant},
             'r': {'reach': (-0.32, -0.66, 0.92), 'pole': (-1, 0.1, 0.7), 'aim': (0.10, -0.96, 0.26)}, 'l': {**given, 'reach': (0.34, -0.72, 1.10)}}],
        'recover': [
            {'turn': 14, 'lean': 10, 'look': 0, 'hips': (0.0, -0.11, 0.05), 'feet': {'l': (0.18, 0.22, 16), **plant},
             'r': {'reach': (-0.40, -0.58, 0.98), 'pole': (-1, 0.3, 0.1), 'aim': (0.02, -0.52, 0.86)}, 'l': {**given, 'reach': (0.36, -0.60, 1.08)}}],
    }


ACTS = {
    'TANK': {'attack': swing(36, 0.30, 0.10, 18, CHOPPED)},
    'WARRIOR': {'attack': swing(48, 0.32, 0.12, 21)},
    'RANGER': {'attack': {                                                 # the arrow goes on in front of the belly; then the body turns away under it
        'raise': [
            {'turn': -10, 'lean': 4, 'look': 0, 'hips': (0.01, 0.0, 0.02), 'feet': {'l': (0.15, 0.13, 10), 'r': (0.18, -0.11, 46)},
             'l': {'reach': (0.03, -0.60, 1.10), 'pole': (1, 0.2, -0.8), 'aim': (-0.30, 0, 1), 'face': (0, -1, 0)}, 'r': {'reach': 'string', 'pole': (-1, 0.3, -0.7)}},
            {**AIMED, 'l': {**BOW, 'reach': (-0.03, -0.90, 1.38)}, 'r': {'reach': (-0.17, -0.22, 1.40), 'pole': (-1, 0.7, 0.15)}}],
        'hold': [{**AIMED, 'turn': -66, 'lean': -4, 'hips': (0.03, 0.03, 0.045), 'l': {**BOW, 'reach': (-0.03, -0.91, 1.385)}, 'r': {'reach': (-0.18, -0.185, 1.405), 'pole': (-1, 0.7, 0.2)}}],
        'strike': [{**AIMED, 'turn': -67, 'lean': -6, 'hips': (0.03, 0.04, 0.05), 'l': {**BOW, 'reach': (-0.03, -0.91, 1.39)}, 'r': {'reach': (-0.19, -0.165, 1.41), 'pole': (-1, 0.7, 0.2)}}],
        'follow': [{**AIMED, 'turn': -74, 'lean': -15, 'hips': (0.05, 0.13, 0.04), 'l': {**BOW, 'reach': (-0.05, -0.93, 1.34), 'aim': (-0.10, -0.34, 1)},
                    'r': {'reach': (-0.42, 0.16, 1.40), 'pole': (-1, 0.4, -0.2)}}],
        'recover': [{**AIMED, 'turn': -52, 'lean': -6, 'hips': (0.03, 0.06, 0.03), 'l': {**BOW, 'reach': (0.02, -0.80, 1.24), 'aim': (-0.12, -0.16, 1)}, 'r': {'reach': (-0.52, 0.06, 1.12), 'pole': (-0.8, 0.8, -0.4)}}],
    }},
    'MAGE': {'attack': thrust(24, 0.0), 'cast': conjure(0.0)},
    'BLUE_MAGE': {'attack': thrust(24, 0.16), 'cast': conjure(0.18)},      # out where the brim of the hat ends
    'BLUE_SUPPORT': {                                                      # rings the bell: its mouth points on from the arm
        'attack': {
            'raise': [{'turn': -28, 'lean': -7, 'look': 0, 'hips': (-0.02, 0.10, 0.01), 'r': {'reach': (-0.70, 0.04, 1.22), 'pole': (-0.6, 0.8, -0.9), 'aim': (0.45, -0.10, 0.85)}}],
            'hold': [{'turn': -42, 'lean': -13, 'look': 0, 'hips': (-0.02, 0.16, 0.05), 'r': {'reach': (-0.64, 0.18, 1.28), 'pole': (-0.6, 0.8, -0.9), 'aim': (0.36, -0.30, 0.88)}}],
            'strike': [{'turn': 18, 'lean': 10, 'look': 0, 'hips': (0.0, -0.12, 0.03), 'feet': {'l': (0.17, 0.18, 14), 'r': (0.17, -0.08, 22)}, 'r': {'reach': (-0.44, -0.70, 1.16), 'pole': (-1, 0.2, -0.8), 'aim': (0.05, 0.72, 0.62)}}],
            'follow': [{'turn': 30, 'lean': 16, 'look': -4, 'hips': (0.0, -0.17, 0.05), 'feet': {'l': (0.17, 0.18, 14), 'r': (0.17, -0.08, 22)}, 'r': {'reach': (-0.28, -0.72, 0.98), 'pole': (-1, 0.2, -0.8), 'aim': (0.05, 0.95, 0.25)}}],
            'recover': [{'turn': 14, 'lean': 8, 'look': 0, 'hips': (0.0, -0.09, 0.03), 'feet': {'l': (0.17, 0.18, 14), 'r': (0.17, -0.08, 22)}, 'r': {'reach': (-0.44, -0.56, 0.96), 'pole': (-1, 0.2, -0.8), 'aim': (0.05, 0.50, 0.80)}}],
        },
        'cast': {
            'raise': [{'turn': -10, 'lean': 6, 'look': 0, 'hips': (0.0, -0.04, 0.05), 'r': {'reach': (-0.60, -0.38, 0.96), 'pole': (-1, 0.4, -0.7), 'aim': (0.04, 0.26, 0.96)}}],
            'hold': [{'turn': -18, 'lean': 12, 'look': 0, 'hips': (0.0, -0.05, 0.12), 'r': {'reach': (-0.62, -0.24, 0.86), 'pole': (-1, 0.4, -0.7), 'aim': (0.04, 0.36, 0.93)}}],
            'strike': [{'turn': 6, 'lean': -6, 'look': 0, 'hips': (0.0, 0.02, -0.01), 'r': {'reach': (-0.62, -0.46, 1.52), 'pole': (-1, 0.2, -0.7), 'aim': (0.30, -0.45, 0.84)}}],
            'follow': [{'turn': 12, 'lean': -11, 'look': 0, 'hips': (0.0, 0.05, -0.015), 'r': {'reach': (-0.60, -0.40, 1.60), 'pole': (-1, 0.2, -0.7), 'aim': (0.55, -0.62, 0.55)}}],
            'recover': [{'turn': 6, 'lean': -5, 'look': 0, 'hips': (0.0, 0.02, 0.0), 'r': {'reach': (-0.62, -0.44, 1.32), 'pole': (-1, 0.2, -0.7), 'aim': (0.30, -0.36, 0.88)}}],
        },
    },
    'RED_SUPPORT': {
        'attack': {
            'raise': [{'turn': -28, 'lean': -7, 'look': 0, 'hips': (-0.02, 0.10, 0.01), 'l': GUARD, 'r': {'reach': (-0.62, 0.04, 1.28), 'pole': (-0.8, 1, -0.6), 'aim': (-0.2, 0.1, 1)}}],
            'hold': [{'turn': -42, 'lean': -13, 'look': 0, 'hips': (-0.02, 0.16, 0.05), 'l': GUARD, 'r': {'reach': (-0.60, 0.18, 1.34), 'pole': (-0.8, 1, -0.6), 'aim': (-0.2, 0.34, 1)}}],
            'strike': [{'turn': 20, 'lean': 11, 'look': 0, 'hips': (0.0, -0.12, 0.03), 'feet': {'l': (0.18, 0.20, 14), 'r': (0.18, -0.08, 24)}, 'l': FLUNG, 'r': {'reach': (-0.28, -0.72, 1.26), 'pole': (-1, 0.2, -0.8), 'aim': (0, -0.50, 0.86)}}],
            'follow': [{'turn': 32, 'lean': 17, 'look': -4, 'hips': (0.0, -0.17, 0.05), 'feet': {'l': (0.18, 0.20, 14), 'r': (0.18, -0.08, 24)}, 'l': SWEPT, 'r': {'reach': (-0.16, -0.76, 1.12), 'pole': (-1, 0.2, -0.8), 'aim': (0, -0.80, 0.60)}}],
            'recover': [{'turn': 16, 'lean': 9, 'look': 0, 'hips': (0.0, -0.09, 0.03), 'feet': {'l': (0.18, 0.20, 14), 'r': (0.18, -0.08, 24)}, 'l': FLUNG, 'r': {'reach': (-0.30, -0.62, 1.06), 'pole': (-1, 0.2, -0.8), 'aim': (0, -0.30, 0.95)}}],
        },
        'cast': {
            'raise': [{'turn': -12, 'lean': 7, 'look': 0, 'hips': (0.0, -0.04, 0.06), 'r': {'reach': (-0.44, -0.44, 0.98), 'pole': (-1, 0.4, -0.7), 'aim': (0, 0.1, 1)}, 'l': {'upper': (30, 26), 'fore': (0, 70)}}],
            'hold': [{'turn': -20, 'lean': 13, 'look': 0, 'hips': (0.0, -0.05, 0.13), 'r': {'reach': (-0.46, -0.32, 0.90), 'pole': (-1, 0.4, -0.7), 'aim': (0, 0.16, 1)}, 'l': {'upper': (30, 30), 'fore': (-6, 78)}}],
            'strike': [{'turn': 6, 'lean': -6, 'look': 0, 'hips': (0.0, 0.02, -0.01), 'r': {'reach': (-0.50, -0.46, 1.52), 'pole': (-1, 0.2, -0.7), 'aim': (0.05, -0.20, 1)}, 'l': {'upper': (44, -6), 'fore': (40, 20)}}],
            'follow': [{'turn': 12, 'lean': -11, 'look': 0, 'hips': (0.0, 0.05, -0.015), 'r': {'reach': (-0.50, -0.42, 1.60), 'pole': (-1, 0.2, -0.7), 'aim': (0.10, -0.30, 1)}, 'l': {'upper': (52, -16), 'fore': (52, 6)}}],
            'recover': [{'turn': 6, 'lean': -5, 'look': 0, 'hips': (0.0, 0.02, 0.0), 'r': {'reach': (-0.46, -0.48, 1.36), 'pole': (-1, 0.2, -0.7), 'aim': (0, -0.10, 1)}, 'l': {'upper': (32, -4), 'fore': (30, 16)}}],
        },
    },
}
WRIST = 60                              # degrees
FLICK = 75                              # degrees a joint may turn from one frame of a posed clip to the next: more is an arm that jumped
SMOOTH = lambda x: x * x * (3 - 2 * x)
EASE = {'raise': lambda x: SMOOTH(x ** 0.75), 'hold': lambda x: x, 'strike': lambda x: x ** 2.8, 'follow': lambda x: 1 - (1 - x) ** 2.6, 'recover': SMOOTH}
with open(os.path.join(os.path.dirname(__file__), '../../../data/units/appearance/swingPhases.json'), encoding='utf-8') as _f:
    FRAMES = {k: v['frames'] for k, v in json.load(_f).items()}
LET_GO = sum(FRAMES[k] for k in ('raise', 'hold', 'strike'))       # the frame a blow lands on
# frames ahead of the arm (a blow starts in the hips), and behind it
LEAD = {'root': 0, 'hips': 2.5, 'spine': 2.0, 'chest': 1.4, 'head': 0.5, 'feet': 2.5, 'aim': -0.4}
# Sleeve and side are one skin and no bone takes up a twist: what the hand turns about the forearm goes mostly into forearm and wrist
TWIST = {'upper': 0.2, 'fore': 0.72, 'most': 30}


# Under somebody else's control. Seen from far off these have to differ in outline from the stance and from each other, and to be
# read within a few frames: most stuns last half a second, a push a third of one.
# nod, loll: the head tips forward, and over to the side
LIMP = {'upper': (14, 6), 'fore': (6, 10)}
FLAILED = {'upper': (52, 62), 'fore': (34, 78)}         # the arms stay where the body was
DRAGGED = {'upper': (50, -58), 'fore': (36, -40)}
COVER = {'upper': (30, 96), 'fore': (-34, 168)}         # a hand over the head
STUNNED_S, ROOTED_S, SHOVED_S, HASTE = 1.5, 1.4, 0.5, 1.45


def loose(stance, s, arm, much, droop=0.0, clear=0):
    """That arm on its way to `arm`; one that holds something goes only part of it, `clear` of the body by so many degrees, and the thing sinks."""
    own = stance[s]
    if 'hugged' in own:
        return own
    staff = own.get('aim', (0, 0, 0))[2] >= 0.9 and 'face' not in own      # a hand that sinks would lay it on the ground
    k = much * (0.12 if staff and droop else 0.45 if 'aim' in own else 1)
    out = {**own, **{q: tuple(a + (b - a) * k for a, b in zip(own[q], arm[q])) for q in ('upper', 'fore')}}
    if 'aim' in own:
        out['upper'] = (out['upper'][0] + clear, out['upper'][1])
    if staff and clear and not droop:                                    # out from under the brim of a hat
        out['aim'] = (own['aim'][0] - 0.55, own['aim'][1] - 0.15, 1)
    if staff and droop:                                                  # the body sinks, the grip does not
        out['upper'], out['fore'] = (out['upper'][0], out['upper'][1] + 26), (out['fore'][0], out['fore'][1] + 24)
    if 'aim' in own and droop:
        x, y, z = own['aim']
        out['aim'] = (x - 0.2 * droop, y - 0.4 * droop, z) if staff else (x, y - droop, z - 0.35 * droop)
    return out


def stunned(stance, u):
    """Out on its feet: the knees give, arms hang, the head rolls round."""
    a = 2 * math.pi * u
    lean = 21 + 7 * math.sin(a)
    hang = {'upper': (LIMP['upper'][0], lean + 6 * math.sin(a - 0.9)), 'fore': (LIMP['fore'][0], lean + 10 * math.sin(a - 1.4))}
    return {'turn': 0.4 * stance['turn'] + 10 * math.sin(a + 0.6), 'lean': lean, 'look': 12 * math.sin(a - 0.4), 'nod': 13 + 11 * math.sin(a), 'loll': 24 * math.cos(a),
            'hips': (0.075 * math.cos(a), 0.03 + 0.02 * math.sin(a), 0.115 + 0.02 * math.sin(2 * a)),
            'feet': {s: (x + 0.03, f, out + 6) for s, (x, f, out) in stance['feet'].items()}, **{s: loose(stance, s, hang, 1, 0.3, 14) for s, _ in SIDES}}


def rooted(stance, u):
    """The feet will not come: it pulls to one side, then to the other."""
    side = math.sin(2 * math.pi * u)
    pull = abs(side) ** 0.7
    brace = {'upper': (46, 18), 'fore': (30, 34)}
    return {'turn': 30 * side, 'lean': 26 - 22 * pull, 'look': -18 * side, 'nod': 28 - 14 * pull, 'loll': 8 * side,
            'hips': (0.10 * side, -0.02, 0.13 - 0.12 * pull), 'feet': stance['feet'], **{s: loose(stance, s, brace, 1) for s, _ in SIDES}}


def shoved(first, then):
    """Off its balance, then sliding to a stop on spread feet, then home."""
    def pose(stance, u):
        ways = [{'nod': 0, 'loll': 0, **{k: stance[k] for k in ('turn', 'lean', 'look', 'hips', 'feet', 'l', 'r')}}]
        for change in (first, then):
            arm = change['arms']
            ways.append({**ways[0], **{k: v for k, v in change.items() if k != 'arms'}, **{s: loose(stance, s, arm, 1) for s, _ in SIDES}})
        home, off, slide = ways
        if u < 0.2:
            return off
        return mixed(off, slide, SMOOTH((u - 0.2) / 0.3)) if u < 0.5 else mixed(slide, home, SMOOTH((u - 0.5) / 0.5))
    return pose


def mixed(a, b, u):
    if isinstance(a, dict):
        return {k: mixed(a[k], b[k], u) for k in a}
    return tuple(mixed(p, q, u) for p, q in zip(a, b)) if isinstance(a, tuple) else a if isinstance(a, bool) else a + (b - a) * u


SPREAD = {'l': (0.27, 0.17, 20), 'r': (0.27, -0.17, 44)}
HELPLESS = {
    'stun': (STUNNED_S, stunned),
    'root': (ROOTED_S, rooted),
    # the hips go first, arms and legs come after
    'pushed': (SHOVED_S, shoved({'turn': 0, 'lean': 46, 'look': 0, 'nod': -4, 'hips': (0, 0.20, 0.09), 'feet': {'l': (0.20, 0.24, 14), 'r': (0.20, 0.10, 22)}, 'arms': FLAILED},
                                {'turn': -18, 'lean': 34, 'look': 8, 'nod': -18, 'hips': (0, 0.08, 0.17), 'feet': SPREAD, 'arms': {'upper': (62, 26), 'fore': (46, 40)}})),
    # hooked by the chest
    'pulled': (SHOVED_S, shoved({'turn': 0, 'lean': -20, 'look': 0, 'nod': -24, 'hips': (0, -0.19, 0.06), 'feet': {'l': (0.18, -0.08, 12), 'r': (0.18, -0.24, 24)}, 'arms': DRAGGED},
                                {'turn': 14, 'lean': 40, 'look': -6, 'nod': -8, 'hips': (0, -0.12, 0.16), 'feet': {'l': (0.24, 0.22, 16), 'r': (0.24, -0.16, 40)}, 'arms': {'upper': (60, 44), 'fore': (44, 50)}})),
}


def stance_of(name):
    team, role, _ = name.upper().split('_')
    return STANCES.get(f'{team}_{role}') or STANCES[role]


TORSO = ('hips', 'spine', 'chest', 'head')
NOCKED = 0.4             # of the raise: the string is in the fingers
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

    def around_shoulder(self, s, turned, moved, pose):
        """(direction, distance) of the hand from its shoulder in a posed key."""
        line = Vector(pose['reach']) - self.shoulder(s, turned['chest'], moved, turned[f'upperarm.{s}'] @ Vector((dict(SIDES)[s], 0, 0)), turned)[0]
        return line.normalized(), line.length

    def shoulder(self, s, chest, moved, upper, torso=None):
        """Where the arm starts, and how far the shoulder came along."""
        self.around = torso or self.around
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
        most = math.radians(TWIST['most'])
        return Quaternion(upper, max(-most, min(most, TWIST['upper'] * twist))) @ a, Quaternion(fore, TWIST['fore'] * twist) @ b, hand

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
    carry = {**stance, **{s: {**stance[s], **stance[s].get('stride', {})} for s, _ in SIDES}}
    onto(body, stance, stood, posed(body, carry, props)[0], seen['hit'], things, actions['hit'])
    acts = ACTS.get(f'{team}_{role}') or ACTS[role]
    for k in ('attack', 'cast'):
        if k in actions:
            act(body, stance, props, stood, acts[k], actions[k], Vector(string) if string is not None else None)
    for k, clip in CONTROL.items():                                       # not in the KayKit file: made here
        if k not in actions:
            actions[k] = actions['idle'].copy()
            actions[k].name = clip
    for k, (seconds, pose) in HELPLESS.items():
        helpless(body, stance, props, things, seconds, pose, actions[k])
    walk(body, {**stance, **{s: loose(stance, s, COVER, 1, clear=12) for s, _ in SIDES}}, props, seen['walk'], actions['flee'], HASTE)
    if role in SPRAWL:
        sprawl(body, seen['death'], SPRAWL[role], actions['death'])
        seen['death'] = play(body, actions['death'])
    drop(body, seen['death'], things, actions['death'])
    if string is not None:
        draw(body, actions, Vector(string))


def posed(body, stance, props, breath=0.0, late=0.0):
    """(turns, shifts, {foot: (ankle, turn)}) of one held pose."""
    x, y, low = stance['hips']
    moved = Vector((x, y, -low - 0.010 * (1 - breath)))
    hips = about((0, 0, 1), stance['turn'] * 0.4)
    spine = hips @ about((0, 0, 1), stance['turn'] * 0.3) @ about((1, 0, 0), stance['lean'] * 0.5)
    chest = spine @ about((0, 0, 1), stance['turn'] * 0.3) @ about((1, 0, 0), stance['lean'] * 0.5 - 2.4 * breath)
    turned = {'root': Quaternion(), 'hips': hips, 'spine': spine, 'chest': chest, 'head': about((0, 0, 1), stance['look']) @ about((0, 1, 0), stance.get('loll', 0)) @ about((1, 0, 0), stance.get('nod', 0) + 1.2 * late)}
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


def helpless(body, stance, props, things, seconds, pose, action):
    curves, steps = Curves(), round(seconds * bpy.context.scene.render.fps)
    upright = posed(body, stance, props)[0]['chest'].inverted()
    for f in sorted({*range(0, steps + 1, 3 if seconds > 1 else 1), steps}):      # the slow ones need no key in every frame
        now = {**stance, **pose(stance, f / steps)}
        for s, _ in SIDES:
            if 'hugged' in stance[s]:
                turn = posed(body, now, props)[0]['chest'] @ upright
                now[s] = {**now[s], **{q: tuple(turn @ Vector(stance[s][q])) for q in ('aim', 'face')}}
        turned, shifts, feet = posed(body, now, props)
        for s, points in things.items():
            body.lift(s, turned, shifts, np.asarray(points))
        body.key(curves, f, legs(body, turned, shifts, feet), shifts)
    action.fcurves.clear()
    curves.write(action)


def act(body, stance, props, stood, phases, action, string):
    """From the stance through posed keys and back. Every joint turns on its own time (LEAD); hands swing about their shoulders;
    feet that move are lifted."""
    poses, asked, when = [posed(body, stance, props)], [stance], [0.0]
    twists = [dict(body.twist)]
    for s, _ in SIDES:
        if 'aim' in stance[s]:                                            # what it holds is carried to the first pose too
            asked[0] = {**asked[0], s: {**stance[s], **body.reached(s, stood)}}
    begins, at = {}, 0
    for name, count in FRAMES.items():
        begins[name] = at, len(poses) - 1
        through = [*phases[name], None] if name == 'recover' else phases[name]
        for change in through:
            if change is None:
                poses.append(poses[0]), asked.append(asked[0]), twists.append(twists[0])
                continue
            pose = {**stance, **change}
            for s, _ in SIDES:
                if 'hugged' in stance[s] and s not in change:
                    turn = posed(body, pose, props)[0]['chest'] @ poses[0][0]['chest'].inverted()
                    pose[s] = {**stance[s], **{q: turn @ Vector(stance[s][q]) for q in ('aim', 'face')}}
            if change.get('r', {}).get('reach') == 'string':              # the fingers find the string where the bow holds it
                free = posed(body, {**pose, 'r': stance['r']}, props)
                pose['r'] = {**pose['r'], 'reach': body.carried('l', free, string)[0]}
            poses.append(posed(body, pose, props))
            asked.append(pose)
            twists.append(dict(body.twist))
        at += count
    names, total = list(FRAMES), at
    marks = {n: [0.0, *(c.get('at', (i + 1) / (len(phases[n]) + (n == 'recover'))) for i, c in enumerate(phases[n])), *([1.0] if n == 'recover' else [])] for n in names}

    def spot(f):
        """Between which two keys frame f is, and how far."""
        f = max(0.0, min(total, f))
        name = next(n for n in reversed(names) if f >= begins[n][0])
        first, key = begins[name]
        u, stops = EASE[name](min(1.0, (f - first) / FRAMES[name])), marks[name]
        k = next(i for i in range(len(stops) - 1) if u <= stops[i + 1] + 1e-9)
        return key + k, (u - stops[k]) / (stops[k + 1] - stops[k])

    starts = [{s: body.around_shoulder(s, q, m['hips'], a[s]) if 'reach' in a[s] else None for s, _ in SIDES} for (q, m, _), a in zip(poses, asked)]
    curves, before, lately, off = Curves(), None, {}, {}
    for f in range(total + 1):
        # while a bow is drawn nothing runs ahead: the fingers have to be on the string in the frame it goes with them
        ahead = 0 if string is not None and f < begins['strike'][0] else min(1.0, f / 5, (total - f) / 5)
        own = lambda part: spot(f + LEAD[part] * ahead)
        turned, shifts = {'root': Quaternion()}, {}
        for b in TORSO:
            k, u = own(b)
            (q0, m0, _), (q1, m1, _), up = poses[k], poses[k + 1], body.parent[b]
            turned[b] = turned[up] @ (q0[up].inverted() @ q0[b]).slerp(q1[up].inverted() @ q1[b], u)
            if b == 'hips':
                shifts['hips'] = m0['hips'].lerp(m1['hips'], u)
        k, u = own('root')
        (q0, m0, _), (q1, m1, _) = poses[k], poses[k + 1]
        for s, sign in SIDES:
            a, b = asked[k][s], asked[k + 1][s]
            if 'reach' in a and 'reach' in b and ('aim' in a) == ('aim' in b):
                (d0, r0), (d1, r1) = starts[k][s], starts[k + 1][s]
                way = Quaternion().slerp(d0.rotation_difference(d1), u) @ d0
                start = body.shoulder(s, turned['chest'], shifts['hips'], way, turned)[0]
                between = {'reach': start + way * (r0 + (r1 - r0) * u), 'pole': Vector(a['pole']).lerp(Vector(b['pole']), u)}
                if 'aim' in b:
                    i, v = own('aim')
                    if 'aim' in asked[i][s] and 'aim' in asked[i + 1][s]:
                        between['hand'] = body.tilt(s, poses[i][0][f'hand.{s}'], poses[i + 1][0][f'hand.{s}'], v, props)
                if s in lately:                                           # an arm folded tight has two ways to get there: stay with the last frame's
                    between['was'] = lately[s]
                else:
                    body.twist[s] = twists[k][s]
                arm, shift = body.arm(s, sign, between, turned, props, moved=shifts['hips'])
                if f == 0:                                                # an arm said by its palm is turned a little otherwise than the stance has it
                    off[s] = {q: q0[q] @ turn.inverted() for q, turn in arm.items()}
                near = 1 - u if k == 0 else u if k + 2 == len(poses) else 0
                if near and s in off:
                    arm = {q: Quaternion().slerp(off[s][q], near) @ turn for q, turn in arm.items()}
            else:                                                         # every joint on its own
                arm = {}
                for b in arm_of(s):
                    up = body.parent[b]
                    arm[b] = {**turned, **arm}[up] @ (q0[up].inverted() @ q0[b]).slerp(q1[up].inverted() @ q1[b], u)
                shift = {f'upperarm.{s}': m0[f'upperarm.{s}'].lerp(m1[f'upperarm.{s}'], u)}
            lately[s] = arm[f'hand.{s}']
            turned |= arm
            shifts |= shift
        k, u = own('feet')
        feet = {}
        for s, _ in SIDES:
            (p, a), (q, b) = poses[k][2][s], poses[k + 1][2][s]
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
        u = SMOOTH(max(0.0, min(1.0, (k / (len(seen) - 1) - 0.5) / 0.2)))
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
            u = SMOOTH(max(0.0, min(1.0, (k / last - 0.25) / 0.4)))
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


def draw(body, actions, string):
    """The string and the arrow hang on two bones the skeleton has to spare: they go with the bow, but while it is drawn with the other hand."""
    lies = (body.palm['l'] - string).normalized()                  # which way the arrow points at rest
    for k, action in actions.items():
        curves = Curves()
        seen = play(body, action)
        for i, (f, turn, place) in enumerate(seen):
            q = turn['handslot.l']
            with_bow = lambda p: place['handslot.l'] + q @ (p - body.at['handslot.l'])
            hand = place['hand.r'] + turn['hand.r'] @ (body.palm['r'] - body.at['hand.r'])
            shot, soon = (k == 'attack' and FRAMES['raise'] * NOCKED <= i + early and i <= LET_GO for early in (0, 1))
            line = (with_bow(body.palm['l']) - hand).normalized()                # the arrow waits there a frame early: between two places it would fly about
            for bone, turned, pulled in ((STRING, q, hand if shot else with_bow(string)), (ARROW, (q @ lies).rotation_difference(line) @ q if soon else q, hand if soon else with_bow(string))):
                where = pulled + turned @ (body.at[bone] - string) * (bone == STRING or shot)       # unseen it waits on the string, or it would grow out of thin air
                back = turn['root'].inverted()
                body.key(curves, f, {bone: turned}, {bone: back @ (where - place['root']) - (body.at[bone] - body.at['root'])}, known=turn)
            curves.add(ARROW, 'scale', f, Vector((1, 1, 1)) * (1.0 if shot else 0.001))        # at 0 the exporter loses which way it points
        curves.write(action)


def walk(body, stance, props, seen, action, haste=None):
    """Its legs, our arms: they swing as far as the things in them allow. In `haste` (how much faster) it runs bent, head down."""
    if haste:
        steps, bow = round((len(seen) - 1) / haste), {'spine': 10, 'chest': 22, 'head': 26}
        seen = [seen[round(i * (len(seen) - 1) / steps)] for i in range(steps + 1)]
        seen = [(i, {**turn, **{b: about((1, 0, 0), much) @ turn[b] for b, much in bow.items()}}, place) for i, (_, turn, place) in enumerate(seen)]
    ahead = []
    for f, turn, _ in seen:
        d = {s: turn['chest'].inverted() @ (turn[f'upperarm.{s}'] @ Vector((sign, 0, 0))) for s, sign in SIDES}
        ahead.append({s: math.degrees(math.atan2(-v.y, -v.z)) for s, v in d.items()})
    middle = {s: sum(a[s] for a in ahead) / len(ahead) for s, _ in SIDES}
    curves = Curves()
    for (f, turn, place), now in zip(seen, ahead):
        turned = {}
        for s, sign in SIDES:
            own = {**stance[s], **(stance[s].get('stride', {}) if not haste else {})}
            if haste and 'hugged' in own:
                own |= {q: turn['chest'] @ Vector(own[q]) for q in ('aim', 'face')}
            turned |= body.arm(s, sign, own, turn, props, (now[s] - middle[s]) * stance[s]['swing'])[0]
        body.key(curves, f, {**turn, **turned} if haste else turned, {'hips': place['hips'] - body.at['hips']} if haste else None, known=turn)
    if haste:
        action.fcurves.clear()
    curves.write(action)


def onto(body, stance, stood, carried, seen, things, action):
    """The clip's motion away from where it starts, played from our stance; `carried`: how the arms are held meanwhile."""
    _, was, lay = seen[0]
    stood, shifts, _ = stood
    curves = Curves()
    for f, (_, turn, place) in enumerate(seen):
        turned = {b: turn[b] @ was[b].inverted() @ stood[b] for b in TORSO}
        in_chest, last = lambda q, b: q['chest'].inverted() @ q[b], len(seen) - 1
        away = SMOOTH(min(1.0, 5 * f / last, 2.5 * (last - f) / last))
        for s, _ in SIDES:
            for b in arm_of(s):
                turned[b] = turned['chest'] @ Quaternion().slerp(in_chest(turn, b) @ in_chest(was, b).inverted(), HELD) @ in_chest(stood, b).slerp(in_chest(carried, b), away)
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

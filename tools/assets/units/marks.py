"""Where the joints sit in each painting: model units (the figure is 2.2 tall, feet on 0), read off the front and side views.

x is the character's left, y its back. The skeleton is fitted to these, so a new design needs marks, not new clips.
"""
HEIGHT = 2.2            # every unit is this tall: health bars and hit points hang on it
BASE = {
    'chin': 1.53, 'head': (0, 0.02, 1.50), 'head_half': 0.30,
    'chest': 1.18, 'spine': 0.92,
    'shoulder': (0.27, 0.04, 1.37), 'elbow': (0.43, 0.05, 1.11), 'wrist': (0.515, 0.03, 0.87), 'fingertip': (0.525, 0.0, 0.68),
    'hip': (0.17, 0.0, 0.66), 'knee': (0.20, 0.0, 0.42), 'ankle': (0.23, 0.03, 0.15), 'splay': 0.15,
}
UNITS = {}


def marks_of(name):
    return {**BASE, **UNITS.get(name, {})}

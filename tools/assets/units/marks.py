"""Where the joints sit in each painting: model units (feet on 0, chin on 1.53), read off the front and side views.

x is the character's left, y its back. The skeleton is fitted to these, so a new design needs marks, not new clips.
"""
HEIGHT = 2.2            # a bare head ends here: health bars and hit points hang on it
BASE = {
    'height': HEIGHT, 'brim': 9.0,
    'chin': 1.53, 'head': (0, 0.02, 1.50), 'head_half': 0.30,
    'chest': 1.18, 'spine': 0.92,
    'shoulder': (0.27, 0.04, 1.37), 'elbow': (0.43, 0.05, 1.11), 'wrist': (0.515, 0.03, 0.87), 'fingertip': (0.525, 0.0, 0.68),
    'hip': (0.17, 0.0, 0.66), 'knee': (0.20, 0.0, 0.42), 'ankle': (0.23, 0.03, 0.15), 'splay': 0.15,
}


def arm(height, *joints):
    """Total height with hat and hair (the chin always lands on BASE's), then shoulder, elbow, wrist and fingertip as (x, z)."""
    return {'height': height, **{k: (x, BASE[k][1], z) for k, (x, z) in zip(('shoulder', 'elbow', 'wrist', 'fingertip'), joints)}}


UNITS = {
    'blue_warrior_male': arm(2.10, (0.25, 1.36), (0.37, 1.09), (0.42, 0.88), (0.42, 0.72)),
    'blue_warrior_female': arm(2.30, (0.26, 1.375), (0.38, 1.13), (0.45, 0.88), (0.49, 0.715)),
    'red_warrior_male': arm(2.17, (0.275, 1.36), (0.39, 1.09), (0.45, 0.875), (0.485, 0.68)),
    'red_warrior_female': arm(2.22, (0.26, 1.36), (0.385, 1.1), (0.47, 0.88), (0.51, 0.7)),
    'blue_ranger_male': arm(2.19, (0.26, 1.355), (0.38, 1.1), (0.47, 0.87), (0.55, 0.73)),
    'blue_ranger_female': arm(2.20, (0.27, 1.35), (0.385, 1.11), (0.465, 0.87), (0.545, 0.725)),
    'red_ranger_male': arm(2.17, (0.27, 1.36), (0.39, 1.11), (0.455, 0.875), (0.5, 0.7)),
    'red_ranger_female': arm(2.17, (0.255, 1.36), (0.38, 1.11), (0.445, 0.875), (0.49, 0.7)),
    # a brim hangs differently in every painting: this far from the axis of the head it keeps the generator's own colour
    'blue_mage_male': {'brim': 0.3} | arm(2.34, (0.27, 1.37), (0.38, 1.115), (0.475, 0.86), (0.55, 0.71)),
    'blue_mage_female': {'brim': 0.3} | arm(2.47, (0.27, 1.37), (0.405, 1.105), (0.52, 0.885), (0.625, 0.73)),
    'red_mage_male': arm(2.27, (0.265, 1.355), (0.385, 1.11), (0.465, 0.9), (0.51, 0.71)),
    'red_mage_female': arm(2.23, (0.26, 1.345), (0.39, 1.105), (0.49, 0.88), (0.565, 0.73)),
    'blue_support_male': arm(2.08, (0.265, 1.35), (0.385, 1.11), (0.45, 0.87), (0.49, 0.705)),
    'blue_support_female': arm(2.08, (0.265, 1.35), (0.38, 1.095), (0.495, 0.87), (0.585, 0.735)),
    'red_support_male': arm(2.05, (0.24, 1.33), (0.33, 1.09), (0.405, 0.87), (0.47, 0.72)),
    'red_support_female': arm(2.11, (0.255, 1.35), (0.385, 1.11), (0.46, 0.895), (0.515, 0.73)),
}


def marks_of(name):
    return {**BASE, **UNITS.get(name, {})}

"""From design space to the rig's proportions.

wardrobe.py draws every costume on one straight mannequin (the constants below). fit() moves the finished patches onto
the real joints and applies the exaggeration: big hands, boots and weapons, narrow trunk, tall narrow head. Paint and weights keep
reading design space (Patch.src), so a change of proportion never touches a costume.
"""
import numpy as np

import rig

SHOULDER_Z, ARM, LEG, ANKLE_Z = 1.285, 1.12, 1.60, 0.145
HIP_JOINT_Z = ANKLE_Z + 0.374 * LEG
HIP_X = 0.171
WRIST_X = 0.713 * ARM

CHIN, CROWN = 1.455, 2.165        # design heights of the head
HEAD_BOTTOM, HEAD_TOP = 1.40, 2.2
HEAD_WIDE, HEAD_DEEP = 0.95, 0.92
TRUNK_WIDE, HAND, BOOT, WEAPON = 0.95, 1.38, 1.24, 1.16

# design height -> rig height, for everything that hangs on hips, spine and chest
Z_FROM = [0, ANKLE_Z, HIP_JOINT_Z, 0.86, 1.16, SHOULDER_Z, 1.42, 3.0]
Z_TO = [0, rig.ANKLE_Z, rig.HIP_JOINT_Z, rig.SPINE_Z, rig.CHEST_Z, rig.SHOULDER_Z, rig.HEAD_Z, 2.89]


def _about(p, centre, k):
    return centre + (p - centre) * k


def fit(patches):
    drop = rig.SHOULDER_Z - SHOULDER_Z
    for q in patches:
        q.src = q.p.copy()
        p = q.p
        bones = {b.split('.')[0]: float(np.mean(w)) for b, w in q.weights(q.src).items()}
        side = 1 if p[..., 0].mean() > 0 else -1
        if bones.get('head', 0) > 0.5:
            p[..., 0] *= HEAD_WIDE
            p[..., 1] *= HEAD_DEEP
            p[..., 2] = HEAD_BOTTOM + (p[..., 2] - CHIN) * (HEAD_TOP - HEAD_BOTTOM) / (CROWN - CHIN)
        elif 'handslot' in bones:
            grip = np.array([side * 0.883 * ARM, 0, SHOULDER_Z - 0.058 * ARM])
            p[:] = _about(p, grip, WEAPON) + [0, 0, drop]
        elif bones.get('hand', 0) > 0.9:
            p[:] = _about(p, np.array([side * WRIST_X, 0, SHOULDER_Z]), HAND) + [0, 0, drop]
        elif bones.get('upperarm', 0) + bones.get('lowerarm', 0) + bones.get('hand', 0) > 0.5:
            p[..., 2] += drop
        elif bones.get('foot', 0) + bones.get('toes', 0) > 0.5:
            p[:] = _about(p, np.array([side * HIP_X, 0.02, 0]), BOOT)
        else:
            if bones.get('upperleg', 0) + bones.get('lowerleg', 0) < 0.7:
                p[..., 0] *= TRUNK_WIDE
            p[..., 2] = np.interp(p[..., 2], Z_FROM, Z_TO)
        q.n = q._normals()
    return patches

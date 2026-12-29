"""Bones into a body: the A pose it was made in, and which bone moves which vertex. Offline, Blender 4.5."""
import bpy
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree

from marks import HEIGHT
from mesh import apply, arrays, compact, components, mesh_object, vertex_normals

ARM_REACH = 0.17        # cloth farther than this from the arm's line never follows the hand
HAND_REACH = 0.13
CLOAK = 0.25            # difference in hue within one
PALM = 0.07             # this close to its axis it is hand, whatever the colour says
CREASE = 60
PIT = 0.1               # the armpit lies this far below the shoulder joint
BACK = 0.1              # and what lies this far behind it, and is no cloth, is strapped to the back
NAPE = (-0.03, 0.10)    # from the chin: below this a braid lies on the back, above it the head holds it
BRAID_EVEN = 0.05       # the back is averaged over this much height, so that the braid does not take on its creases
ZOOM = 20               # bone heat finds no solution on a figure only two units tall
BONES = ['hips', 'spine', 'chest', 'head'] + [f'{b}.{s}' for s in 'lr' for b in ('upperarm', 'lowerarm', 'hand', 'upperleg', 'lowerleg', 'foot', 'toes')]


def turn(a, b):
    """Rotation that takes direction a to direction b."""
    return np.array(Vector(a).rotation_difference(Vector(b)).to_matrix())


def lower_arms(rig, mk):
    """{bone: 4x4} from the rest pose (arms out, legs straight) to the pose in the paintings, and its joint positions."""
    drop = np.array([0, 0, mk['hip'][2]]) - np.array(rig.data.bones['upperleg.l'].head_local) * [0, 0, 1]
    pose, joints = {}, {}

    def put(bone, r, at):
        head = np.array(rig.data.bones[bone].head_local)
        m = np.eye(4)
        m[:3, :3], m[:3, 3] = r, at - r @ head
        pose[bone], joints[bone] = m, at

    for b in ('root', 'hips', 'spine', 'chest', 'head'):
        put(b, np.eye(3), np.array(rig.data.bones[b].head_local) + (drop if b != 'root' else 0))
    for s, sign in (('l', 1), ('r', -1)):
        flip = np.array([sign, 1, 1])
        a, b, c = (np.array(mk[k]) * flip for k in ('shoulder', 'elbow', 'wrist'))
        upper, lower = turn((sign, 0, 0), b - a), turn((sign, 0, 0), c - b)
        put(f'upperarm.{s}', upper, a)
        put(f'lowerarm.{s}', lower, b)
        for bone in ('wrist', 'hand', 'handslot'):
            head = np.array(rig.data.bones[f'{bone}.{s}'].head_local) - np.array(rig.data.bones[f'wrist.{s}'].head_local)
            put(f'{bone}.{s}', lower, c + lower @ head)
        a, b, c = (np.array(mk[k]) * flip for k in ('hip', 'knee', 'ankle'))
        put(f'upperleg.{s}', turn((0, 0, -1), b - a), a)
        put(f'lowerleg.{s}', turn((0, 0, -1), c - b), b)
        out = turn((0, -1, 0), np.array([sign * np.sin(mk['splay']), -np.cos(mk['splay']), 0]))
        put(f'foot.{s}', out, c)
        toe = np.array(rig.data.bones[f'toes.{s}'].head_local) - np.array(rig.data.bones[f'foot.{s}'].head_local)
        put(f'toes.{s}', out, c + out @ toe)
    return pose, joints


def leg_weights(v, t, cloth, joints):
    """Below the waist by position alone: a shoe belongs to its foot, the skirt swings with both thighs like a bell.

    Never more than four bones at once, or `four` cuts the skirt in two down the middle.
    """
    hip, knee, ankle = (joints[f'{b}.l'][2] for b in ('upperleg', 'lowerleg', 'foot'))
    x, z = v[:, 0], v[:, 2]
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
    e = np.concatenate([e, e[:, ::-1]])
    shoe = (~cloth & (z < ankle + 0.14)).astype(float)
    for _ in range(10):                                    # the hem has specks of shoe in it, and the shoe of hem
        shoe = (shoe + np.bincount(e[:, 0], shoe[e[:, 1]], len(v))) / (1 + np.bincount(e[:, 0], minlength=len(v)))
    shoe = shoe > 0.5
    leg = np.where(shoe, 1, 0.5 * smooth_step(-z, -hip, -knee))
    left = np.where(shoe, x > 0, smooth_step(x, -0.3, 0.3))
    foot = np.where(shoe, smooth_step(-z, -ankle - 0.05, -ankle + 0.03), 0)
    w = np.zeros((len(v), len(BONES)))
    w[:, BONES.index('hips')] = 1 - leg
    for s, side in (('l', left), ('r', 1 - left)):
        for b, share in (('upperleg', ~shoe), ('lowerleg', shoe * (1 - foot)), ('foot', foot)):
            w[:, BONES.index(f'{b}.{s}')] = leg * side * share
    return w


def heat_weights(v, shell, joints, mk, cloth):
    """Blender's bone heat on a watertight stand-in for the closed shell, read back at v. Returns (len(v), len(BONES))."""
    arm = bpy.data.armatures.new('Heat')
    rig = bpy.data.objects.new('Heat', arm)
    bpy.context.scene.collection.objects.link(rig)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    ends = {'hips': 'spine', 'spine': 'chest', 'chest': 'head'}
    for b in BONES:
        base, _, s = b.partition('.')
        sign = -1 if s == 'r' else 1
        head = joints[b if base != 'hand' else f'wrist.{s}']
        nxt = {'upperarm': 'lowerarm', 'lowerarm': 'wrist', 'upperleg': 'lowerleg', 'lowerleg': 'foot', 'foot': 'toes'}.get(base)
        if b in ends:
            tail = joints[ends[b]]
        elif b == 'head':
            tail = np.array([0, 0, HEIGHT - 0.12])
        elif nxt:
            tail = joints[f'{nxt}.{s}']
        elif base == 'hand':
            tail = np.array(mk['fingertip']) * [sign, 1, 1]
        else:
            tail = head + (head - joints[f'foot.{s}']) * [1, 1, 0] * 0.9
        e = arm.edit_bones.new(b)
        e.head, e.tail = Vector(head) * ZOOM, Vector(tail) * ZOOM
    bpy.ops.object.mode_set(mode='OBJECT')
    for voxel in (0.022, 0.026, 0.019, 0.031):              # the solver now and then gives up on one tessellation
        o = mesh_object('Stand-in', *shell)
        apply(o, 'REMESH', mode='VOXEL', voxel_size=voxel)
        pv, pt = arrays(o)
        bpy.data.objects.remove(o, do_unlink=True)
        lab = components(pt, len(pv))
        pv, pt = compact(pv, pt[lab[pt[:, 0]] == np.bincount(lab).argmax()])         # the outer skin alone: loose pieces have no bone inside
        o = mesh_object('Stand-in', pv * ZOOM, pt)
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        rig.select_set(True)
        bpy.context.view_layer.objects.active = rig
        bpy.ops.object.parent_set(type='ARMATURE_AUTO')
        w = np.zeros((len(pv), len(BONES)))
        column = {g.index: BONES.index(g.name) for g in o.vertex_groups if g.name in BONES}
        for vert in o.data.vertices:
            for g in vert.groups:
                if g.group in column:
                    w[vert.index, column[g.group]] = g.weight
        bpy.data.objects.remove(o, do_unlink=True)
        empty = w.sum(1) < 1e-4
        if empty.mean() < 0.02:
            break
    else:
        raise ValueError(f'bone heat failed on {empty.mean():.0%} of the stand-in')
    bpy.data.objects.remove(rig, do_unlink=True)
    keep = np.nonzero(~empty)[0]
    tree = KDTree(len(keep))
    for k, i in enumerate(keep):
        tree.insert(pv[i], k)
    tree.balance()
    out = np.zeros((len(v), len(BONES)))
    for i, p in enumerate(v):
        for _, k, d in tree.find_n(p, 4):
            out[i] += w[keep[k]] / (d + 1e-3)
    out /= out.sum(1, keepdims=True)
    legs = [b for b in BONES if b == 'hips' or 'leg' in b or b[:4] in ('foot', 'toes')]
    if max(w[:, BONES.index(b)].max() for b in legs) < 0.5:             # a robe open below is hollow: its legs hang outside the solid and warm nothing
        low = smooth_step(-v[:, 2], -joints['spine'][2], -joints['upperleg.l'][2])[:, None]
        out = out * (1 - low) + leg_weights(v, shell[1], cloth, joints) * low
    return out


def four(w):
    """glTF carries four bones per vertex."""
    w = w.copy()
    np.put_along_axis(w, np.argsort(w, axis=1)[:, :-4], 0, axis=1)
    w[w < 0.01] = 0
    w[w.sum(1) == 0, BONES.index('hips')] = 1
    return w / w.sum(1, keepdims=True)


def smooth_step(x, a, b):
    s = np.clip((x - a) / (b - a), 0, 1)
    return s * s * (3 - 2 * s)


def off_arm(v, mk):
    """Distance of each vertex from the nearer arm (shoulder, elbow, wrist, fingertips), and how far it is below the wrist."""
    q = v * [1, 1, 1]
    q[:, 0] = np.abs(q[:, 0])
    line = [np.array(mk[k], dtype=float) for k in ('shoulder', 'elbow', 'wrist', 'fingertip')]
    best = np.full(len(v), 9.0)
    for a, b in zip(line, line[1:]):
        s = np.clip((q - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
        best = np.minimum(best, np.linalg.norm(q - a - s[:, None] * (b - a), axis=1))
    return best, (q - a) @ (b - a) / np.linalg.norm(b - a)


def fit_hands(v, cloth, mk):
    """The front painting does not tell how far forward the hands hang: read it off the figure."""
    flat = {**mk, **{k: (mk[k][0], 0, mk[k][2]) for k in ('shoulder', 'elbow', 'wrist', 'fingertip')}}
    off, past = off_arm(v * [1, 0, 1], flat)
    y = v[(off < 0.05) & (past > 0.03) & ~cloth, 1]
    y = float(np.percentile(y, (5, 95)).mean()) if len(y) > 50 else mk['wrist'][1]
    return {**mk, 'wrist': (mk['wrist'][0], y, mk['wrist'][2]), 'fingertip': (mk['fingertip'][0], y, mk['fingertip'][2])}


def to_hand(w, v, some):
    """Those vertices belong to the hand on their side, all of them alike."""
    w[some] = 0
    w[some, np.where(v[some, 0] > 0, BONES.index('hand.l'), BONES.index('hand.r'))] = 1


def effort(v, t, e):
    """What it takes to walk each edge: its length, but where two things are fused lies a crease, and creases are walls."""
    step = v[e[:, 1]] - v[e[:, 0]]
    length = np.linalg.norm(step, axis=1)
    rise = (vertex_normals(v, t)[e[:, 0]] * step).sum(1) / np.maximum(length, 1e-9)
    crease = np.maximum(np.bincount(e[:, 0], rise, len(v)) / np.maximum(np.bincount(e[:, 0], minlength=len(v)), 1), 0)
    return length * (1 + CREASE * (crease[e[:, 0]] + crease[e[:, 1]]))


def walk(e, length, seeds):
    """Distance along the surface from the seeds."""
    far = np.where(seeds, 0.0, 99.0)
    for _ in range(400):
        before = far.copy()
        np.minimum.at(far, e[:, 0], before[e[:, 1]] + length)
        if np.array_equal(far, before):
            break
    return far


def on_back(v, t, mk, hair):
    """What reaches up beside the head but hangs on the body: arrows in a quiver, whose feathers may look like hair."""
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
    e = np.concatenate([e, e[:, ::-1]])
    length = np.linalg.norm(v[e[:, 1]] - v[e[:, 0]], axis=1)
    beside = (v[:, 2] > mk['chin'] - 0.2) & (np.hypot(v[:, 0], v[:, 1] - 0.02) > 0.28)
    up, down = walk(e, length, v[:, 2] > mk['chin'] + 0.3), walk(e, length, (v[:, 2] < mk['chin'] - 0.3) & ~hair)
    return beside & (up > 0.8) & (up > 2 * down)


def off_cloak(w, v, mk, cloth, paint):
    """A cloak hangs from the shoulders: the arm in front of it does not spread it. Returns what hangs free. It is all the cloth of the colour the back has (`paint`: hue), or nearer to that than to the sleeves'."""
    back = cloth & (v[:, 1] > np.percentile(v[cloth, 1], 90)) & (v[:, 2] < mk['shoulder'][2])
    far = lambda some: np.abs(paint - np.median(paint[some], axis=0)).sum(1)
    sleeve = (w[:, [BONES.index(f'{b}.{s}') for b in ('lowerarm', 'hand') for s in 'lr']].sum(1) > 0.9) & (far(back) > CLOAK)
    cloak = np.flatnonzero(cloth & (far(back) < far(sleeve)))
    behind = smooth_step(v[cloak, 1], mk['shoulder'][1] - 0.04, mk['shoulder'][1] + 0.08)        # in front it lies on the shoulder and goes with it
    low = behind * smooth_step(-v[cloak, 2], -mk['shoulder'][2], -mk['elbow'][2])
    for b in (BONES.index(f'{b}.{s}') for b in ('upperarm', 'lowerarm', 'hand') for s in 'lr'):
        stays = w[cloak, b] * (low if 'upper' in BONES[b] else behind)
        w[cloak, b] -= stays
        w[cloak, BONES.index('chest')] += stays
    return cloak[low > 0.3]


def down_the_back(w, v, braid, back, chin):
    """Below the nape a braid goes with the back it lies on, not with the head: leaning forward with the head held up would press it into the clothes."""
    trunk = [BONES.index(b) for b in ('hips', 'spine', 'chest')]
    near = np.exp(-((v[braid, 2][:, None] - v[back, 2]) / BRAID_EVEN) ** 2)
    lies = near @ w[np.ix_(back, trunk)]
    head = smooth_step(v[braid, 2] - chin, *NAPE)
    w[braid] = 0
    w[np.ix_(braid, trunk)] = lies / lies.sum(1, keepdims=True) * (1 - head)[:, None]
    w[braid, BONES.index('head')] = head


def under_arm(v, mk):
    """From the armpit down, between the arm and the body. Farther out and back a cape lies over the sleeve and goes with the shoulder."""
    x, y, z = mk['shoulder']
    return smooth_step(-v[:, 2], PIT - z, PIT + 0.05 - z) * smooth_step(-v[:, 1], -y - BACK, -y - BACK / 2) * smooth_step(-np.abs(v[:, 0]), -0.95 * x, -0.8 * x)


def tidy(w, v, mk, cloth, t, wide=False):
    """What heat cannot know: the head is one solid piece down to the chin, an arm never pulls the skirt or the collar.

    `wide`: these arms are lifted out to the side. Below the armpit the whole sleeve goes with the arm, its inner side too, and nothing of the coat does; nor does the quiver behind it.
    """
    c = {b: i for i, b in enumerate(BONES)}
    head = smooth_step(w[:, c['head']], 0.35, 0.65)
    head = np.maximum(head, smooth_step(v[:, 2], mk['chin'] - 0.02, mk['chin'] + 0.05) * (np.abs(v[:, 0]) < mk['head_half']))
    rest = w.copy()
    rest[:, c['head']] = 0
    rest /= np.maximum(rest.sum(1, keepdims=True), 1e-6)
    out = rest * (1 - head)[:, None]
    out[:, c['head']] = head
    reach = [c[f'{b}.{s}'] for b in ('lowerarm', 'hand') for s in 'lr']
    lower = [c[b] for b in ('hips', 'spine')] + [c[f'{b}.{s}'] for b in ('upperleg', 'lowerleg') for s in 'lr']
    off, past = off_arm(v, mk)
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
    e = np.concatenate([e, e[:, ::-1]])
    warm = out[:, reach].sum(1) > out[:, lower].sum(1)
    hand = (past > 0.03) & (off < np.where(cloth, PALM, HAND_REACH))
    # a hanging sleeve and the skirt beside it are equally far from the bones; along the surface they are not
    # outwards of the arm's line there is only arm: without those seeds a puffed sleeve was cut in two at the elbow, its upper half taken for the coat
    outer = np.abs(v[:, 0]) > np.interp(-v[:, 2], *zip(*((-mk[k][2], mk[k][0]) for k in ('shoulder', 'elbow', 'wrist'))))
    sleeve = hand | (warm & (past < 0) & ((off < ARM_REACH / 2) | (outer & (off < ARM_REACH))))
    skirt = ~sleeve & ((off > 2 * ARM_REACH) | (~warm & (np.abs(v[:, 0]) < 0.8 * mk['shoulder'][0])))
    length = effort(v, t, e)
    arm = walk(e, length, sleeve) < walk(e, length, skirt)
    vote = arm.astype(float)
    for _ in range(10):                                    # no lone patches, no ragged edge
        vote = (arm + np.bincount(e[:, 0], vote[e[:, 1]], len(v))) / (1 + np.bincount(e[:, 0], minlength=len(v)))
    arm = vote > 0.5
    to_hand(out, v, np.flatnonzero(hand & arm))
    out[np.ix_(~arm, reach)] = 0
    out[np.ix_(arm, lower)] = 0
    pull = smooth_step(np.abs(v[:, 0]), 0.5 * mk['shoulder'][0], 0.95 * mk['shoulder'][0])       # a lifted arm leaves the collar alone
    pull *= np.where(arm, 1, smooth_step(v[:, 2], mk['elbow'][2] - 0.05, mk['elbow'][2] + 0.15))    # and the skirt beside the elbow
    if wide:
        low = under_arm(v, mk)
        strapped = smooth_step(v[:, 1], mk['shoulder'][1] + BACK / 2, mk['shoulder'][1] + BACK) * ~cloth
        pull = np.where(arm, np.maximum(pull, low), pull * (1 - low) * (1 - strapped))
        mine = np.where(v[:, 0] > 0, c['upperarm.l'], c['upperarm.r'])
        some = np.flatnonzero(arm)
        out[some, mine[some]] += out[some, c['chest']] * low[some]
        out[some, c['chest']] *= 1 - low[some]
    for b in (c['upperarm.l'], c['upperarm.r']):
        out[:, c['chest']] += out[:, b] * (1 - pull)
        out[:, b] *= pull
    for s in 'lr':                                         # a cuff and a bracer go with the forearm or with the hand: with half of each a bent wrist pulls them flat
        fore, palm = c[f'lowerarm.{s}'], c[f'hand.{s}']
        both = out[:, fore] + out[:, palm]
        out[:, palm] = both * smooth_step(out[:, palm] / np.maximum(both, 1e-6), 0.35, 0.65)
        out[:, fore] = both - out[:, palm]
    return four(out)

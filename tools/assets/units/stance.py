"""How each role stands and carries its things, and the KayKit clips moved onto that stance (offline, Blender 4.5).

Those clips are made for a barrel of a body: arms held well clear of it, knees bent. The stances follow the approved
paintings (art-source/units/concept/cast20.jpg). The idle is ours; the walk keeps its legs; a blow taken, an attack and a
spell are the clip's own motion played from our stance instead of theirs. Angles are degrees, lengths model units, the
figure faces -Y, its left is +X.
"""
import math

import bpy
from mathutils import Quaternion, Vector

from props import held_as, props_of

PERIOD = 2.6            # seconds of one breath
SIDES = (('l', 1), ('r', -1))
BUSY = 30              # turned this far from the KayKit stance a limb is in the act, and does what the clip says
HELD = 0.5              # how much of the clip's motion the other arm takes part in
ACTING = {              # arms that act; everything else stays with the stance
    'TANK': {'attack': 'r'}, 'WARRIOR': {'attack': 'lr'}, 'RANGER': {'attack': 'lr'},
    'MAGE': {'attack': 'r', 'cast': 'l'}, 'SUPPORT': {'attack': 'r', 'cast': 'r'},
}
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
        'r': {'upper': (15, -4), 'fore': (12, 14), 'aim': (-0.28, -0.78, -0.55), 'swing': 0.5},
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
        'r': {'upper': (26, 6), 'fore': (34, 50), 'aim': (-0.04, 0.02, 1), 'swing': 0.12, 'stride': {'fore': (34, 62)}},
    },
    'BLUE_SUPPORT': {
        'hips': (0.0, 0.0, 0.006), 'turn': 0, 'lean': 1, 'look': 0,
        'feet': {'l': (0.16, 0.02, 14), 'r': (0.16, -0.02, 18)},
        'l': {'upper': (20, 48), 'fore': (-46, 84), 'aim': (0.14, 0.16, 1), 'face': (0.1, -1, 0), 'swing': 0.1},
        'r': {'upper': (16, 2), 'fore': (12, 22), 'aim': (0, 0, 1), 'swing': 0.4},
    },
    'RED_SUPPORT': {
        'hips': (0.01, 0.0, 0.008), 'turn': 4, 'lean': 2, 'look': -4,
        'feet': {'l': (0.17, 0.05, 14), 'r': (0.18, -0.04, 22)},
        'l': {'upper': (16, 4), 'fore': (12, 24), 'swing': 0.5},
        'r': {'upper': (16, 26), 'fore': (2, 116), 'aim': (0, 0, 1), 'swing': 0.12},
    },
}


def stance_of(name):
    team, role, _ = name.upper().split('_')
    return STANCES.get(f'{team}_{role}') or STANCES[role]


TORSO = ('hips', 'spine', 'chest', 'head')


def busy(angle):
    x = min(1, math.degrees(angle) / BUSY)
    return x * x * (3 - 2 * x)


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

    def __init__(self, rig):
        self.rig = rig
        self.at = {b.name: b.head_local.copy() for b in rig.data.bones}
        self.rest = {None: Quaternion()} | {b.name: b.matrix_local.to_quaternion() for b in rig.data.bones}
        self.parent = {b.name: b.parent.name if b.parent else None for b in rig.data.bones}

    def key(self, curves, frame, turned, moved=None, known=None):
        """`turned` {bone: how far it is turned from rest, armature space}; other parents are in `known` or at rest."""
        around = {**(known or {}), **turned}
        for bone, q in turned.items():
            up = self.parent[bone]
            local = self.rest[up].inverted() @ self.rest[bone]
            pose = (around.get(up, Quaternion()) @ self.rest[up]).inverted() @ q @ self.rest[bone]
            curves.add(bone, 'rotation_quaternion', frame, local.inverted() @ pose)
            curves.add(bone, 'location', frame, self.rest[bone].inverted() @ (moved or {}).get(bone, Vector()))      # zeros too: the old clip had some

    def arm(self, s, sign, pose, chest, props, swing=0.0):
        """Shoulder to hand. `swing` turns the whole arm forward."""
        ahead = about((1, 0, 0), -swing)
        upper, fore = (chest @ ahead @ towards(sign, *pose[k]) for k in ('upper', 'fore'))
        a = Vector((sign, 0, 0)).rotation_difference(upper)
        b = upper.rotation_difference(fore) @ a
        hand = b
        if 'aim' in pose:
            up, front = props[s]
            aim = ahead @ Vector(pose['aim']).normalized()
            hand = (b @ up).rotation_difference(aim) @ b
            if 'face' in pose:
                was, want = (flat(v, aim) for v in (hand @ front, ahead @ Vector(pose['face'])))
                hand = Quaternion(aim, math.copysign(was.angle(want), was.cross(want).dot(aim))) @ hand
            # the wrist only bends: what the hand is turned about the forearm the whole arm shares
            t = hand @ b.inverted()
            twist = 2 * math.atan2(Vector((t.x, t.y, t.z)).dot(fore), t.w)
            twist = (twist + math.pi) % (2 * math.pi) - math.pi
            a, b = Quaternion(upper, 0.6 * twist) @ a, Quaternion(fore, 0.9 * twist) @ b
        return dict(zip(arm_of(s), (a, b, b, hand, hand)))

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


def stand(rig, name, actions):
    """Rewrite the clips in place; `actions` {game animation: action}."""
    body, stance, role = Body(rig), stance_of(name), name.upper().split('_')[1]
    props = {p['hand']: (Vector(held_as(p)[:, 2]), -Vector(held_as(p)[:, 1])) for p in props_of(name)}
    seen = {k: play(body, a) for k, a in actions.items() if k != 'death'}
    stood, moved = breathe(body, stance, props, actions['idle'])
    walk(body, stance, props, seen['walk'], actions['walk'])
    for k in ('hit', 'attack', 'cast'):
        if k in actions:
            start = seen['hit' if k == 'hit' else 'idle'][0]          # every blow starts from the plain idle, also a two-handed fighter's
            onto(body, stance, stood, moved, start, seen[k], ACTING[role].get(k, ''), actions[k])


def breathe(body, stance, props, action):
    """The idle. Returns its last frame, the same pose as its first."""
    curves, steps = Curves(), round(PERIOD * bpy.context.scene.render.fps)
    for f in range(steps + 1):
        breath = math.sin(2 * math.pi * f / steps)
        late = math.sin(2 * math.pi * f / steps - 0.7)              # arms and head follow the chest
        x, y, drop = stance['hips']
        moved = Vector((x, y, -drop - 0.010 * (1 - breath)))
        hips = about((0, 0, 1), stance['turn'] * 0.4)
        spine = hips @ about((0, 0, 1), stance['turn'] * 0.3) @ about((1, 0, 0), stance['lean'] * 0.5)
        chest = spine @ about((0, 0, 1), stance['turn'] * 0.3) @ about((1, 0, 0), stance['lean'] * 0.5 - 2.4 * breath)
        turned = {'root': Quaternion(), 'hips': hips, 'spine': spine, 'chest': chest, 'head': about((0, 0, 1), stance['look']) @ about((1, 0, 0), 1.2 * late)}
        for s, sign in SIDES:
            lift = {**stance[s], 'upper': (stance[s]['upper'][0] + 2.0 * late, stance[s]['upper'][1])}
            turned |= body.arm(s, sign, lift, chest, props) | body.leg(s, *body.ankle(s, sign, stance['feet'][s]), hips, moved)
        body.key(curves, f, turned, {'hips': moved})
    action.fcurves.clear()
    curves.write(action)
    return turned, moved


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
            turned |= body.arm(s, sign, {**stance[s], **stance[s].get('stride', {})}, turn['chest'], props, (now[s] - middle[s]) * stance[s]['swing'])
        body.key(curves, f, turned, known={'chest': turn['chest']})
    curves.write(action)


def onto(body, stance, stood, moved, start, seen, acting, action):
    """The clip's motion away from `start`, played from our stance."""
    _, was, lay = start
    curves = Curves()
    for f, turn, at in seen:
        turned = {b: turn[b] @ was[b].inverted() @ stood[b] for b in TORSO}
        if acting:                                                      # into a blow the whole body goes, and there it is the clip's
            into = busy(max(was[b].rotation_difference(turn[b]).angle for b in TORSO[:3]))
            turned = {b: stood[b].slerp(turn[b], into) for b in TORSO}
        in_chest = lambda q, b: q['chest'].inverted() @ q[b]
        for s, _ in SIDES:
            off = in_chest(was, f'upperarm.{s}').rotation_difference(in_chest(turn, f'upperarm.{s}')).angle
            off = max(off, in_chest(was, f'lowerarm.{s}').rotation_difference(in_chest(turn, f'lowerarm.{s}')).angle)
            taken = busy(off) if s in acting else 0
            for b in arm_of(s):
                along = Quaternion().slerp(in_chest(turn, b) @ in_chest(was, b).inverted(), HELD) @ in_chest(stood, b)
                turned[b] = turned['chest'] @ along.slerp(in_chest(turn, b), taken)
        turned['root'] = Quaternion()                                   # some clips turn it as well
        hips = moved + at['hips'] - lay['hips']
        feet = {}
        for s, sign in SIDES:
            ankle, foot = body.ankle(s, sign, stance['feet'][s])
            feet[s] = ankle + at[f'foot.{s}'] - lay[f'foot.{s}'], turn[f'foot.{s}'] @ was[f'foot.{s}'].inverted() @ foot
            gap = body.reach(s, turned['hips'], hips) - feet[s][0]
            hips.z -= max(0, gap.z - math.sqrt(max(0, (0.998 * body.length(s)) ** 2 - gap.x ** 2 - gap.y ** 2)))       # a long step lowers the body
        for s, _ in SIDES:
            turned |= body.leg(s, *feet[s], turned['hips'], hips)
        body.key(curves, f, turned, {'hips': hips})
    curves.write(action)

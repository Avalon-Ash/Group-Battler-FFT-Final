"""Hands closed around what they hold (offline). The generator makes them half open, and a thing laid at the hand bone floats under the fingers.

Rest pose: arms straight out, palms down, the fingers along Y side by side, the thumb below them. The thing goes into the hollow of
the palm; the fingers turn down at the knuckles and half way along until they touch it, the thumb comes up from below. Each piece turns as
a whole, so that it keeps the shape it was made with.
"""
import numpy as np

from mesh import components

FINGERS_FROM = 0.12     # of the way out from the wrist
SLAB = 0.02             # the middle fingers, without the thumb beside them
STEP = 0.008
THUMB = 0.045           # where it leaves the palm
SKIN = 0.004


def samples(v, t):
    a = np.array([(i, j) for i in np.arange(0.05, 1, 0.15) for j in np.arange(0.05, 1, 0.15) if i + j < 1])
    e, f = v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]
    n = np.cross(e, f)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    return (v[t[:, 0], None] + a[None, :, :1] * e[:, None] + a[None, :, 1:] * f[:, None]).reshape(-1, 3), np.repeat(n, len(a), axis=0)


def underside(q, n):
    """{distance from the wrist: height} of the face of the fingers that looks at the palm; the thumb below has one too, lower. q is (out, side, up)."""
    q = q[n @ [-0.5, 0, -0.87] > 0.35]
    cell = np.floor(q[:, 0] / STEP)
    return {(k + 0.5) * STEP: np.percentile(q[cell == k, 2], 95) for k in np.unique(cell)}


def apart(x, t, knuckles):
    """Which vertices are the thumb: as the skin hangs together it is the piece in front (-Y) that ends short."""
    n, tip = len(x), x[:, 0].argmax()
    for cut in np.arange(THUMB - 0.02, knuckles + 0.06, 0.005):
        label = components(t[(x[t, 0] > cut).all(1)], n)
        far = np.flatnonzero((x[:, 0] > cut + 0.015) & (label != label[tip]))
        far = far[np.bincount(label)[label[far]] > 6]
        if len(far):
            first = label[far[x[far, 1].argmin()]]
            if x[label == first, 1].mean() < x[label == label[tip], 1].mean():
                return label == first
    return np.zeros(n, bool)


def walked(x, t, seeds):
    """How far each vertex is from the seeds, along the edges."""
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
    e = np.concatenate([e, e[:, ::-1]])
    far, long = np.where(seeds, 0.0, 9.0), np.linalg.norm(x[e[:, 0]] - x[e[:, 1]], axis=1)
    for _ in range(60):
        np.minimum.at(far, e[:, 0], far[e[:, 1]] + long)
    return far


def fold(q, share, inside, least, most):
    """Fingers, seen along the grip (across, up), turned down about a joint until they touch what is held; open further if they are in it."""
    free, joint = share == 1, q[(share > 0) & (share < 0.6)]
    if free.sum() < 4 or not len(joint):
        return q, np.zeros(len(q))
    root, best = joint.mean(0), None
    for down in np.radians(np.arange(least, most, 4)):
        c, d = np.cos(down * share), np.sin(down * share)
        e, z = (q - root).T
        turned = np.c_[root[0] + e * c + z * d, root[1] - e * d + z * c]
        if best is not None and np.sort(np.hypot(*turned[free].T))[:max(3, free.sum() // 12)].mean() < inside:
            break
        best = turned, down * share
    return best


def rest_on(q, out, inside):
    """The thumb, seen along the grip: moved off it where they meet, as thick as it was, then swung up until its tip touches."""
    share = np.clip((out - out.min()) / 0.035, 0, 1)
    r, a = np.hypot(*q.T), np.arctan2(q[:, 0], q[:, 1])
    near = np.exp(-0.5 * (((a[:, None] - a + np.pi) % (2 * np.pi) - np.pi) / 0.3) ** 2)
    room = share * (near @ np.maximum(inside - np.where(near > 0.6, r, np.inf).min(1), 0)) / near.sum(1)
    q = q + room[:, None] * np.c_[np.sin(a), np.cos(a)]
    root, tip = q[share < 0.6].mean(0) if (share < 0.6).any() else q[out.argmin()], share == 1
    best, bent = q, np.zeros(len(q))
    for up in np.radians(np.arange(4, 62, 4)) if tip.sum() > 3 else ():
        c, d = np.cos(up * share), np.sin(up * share)
        e, z = (q - root).T
        turned = np.c_[root[0] + e * c - z * d, root[1] + e * d + z * c]
        if np.sort(np.hypot(*turned[tip].T))[:3].mean() < inside - SKIN / 2:
            break
        best, bent = turned, -up * share
    return best, bent


def close(v, n, t, mine, wrist, sign, thick, axis):
    """Moves the vertices `mine` (one hand, rest pose) in place. Returns the middle of the grip. `axis` is where the thing points."""
    frame = np.array([[sign, 0, 0], [0, 1, 0], [0, 0, 1]], dtype=float)
    p = (v - wrist) @ frame.T
    faces = t[mine[t].all(1)]
    q, up = samples(p, faces)
    up = up * sign                                           # the mirrored hand has its faces inside out
    far = q[q[:, 0] > FINGERS_FROM]
    side = float(np.median(far[:, 1]))
    some = (np.abs(q[:, 1] - side) < SLAB) & (q[:, 0] > 0.06) & (q[:, 0] < 0.26)
    low = underside(q[some], up[some])
    out = np.array(sorted(low))
    height = np.array([low[k] for k in out])
    palm = (out > 0.08) & (out < 0.145)
    k = np.flatnonzero(palm)[np.argmax(height[palm])]
    middle = np.array([out[k] + 0.4 * thick, side, height[k] - thick - SKIN])

    along = frame @ np.asarray(axis, dtype=float)
    along = np.array([along[0], along[1], 0]) / np.hypot(along[0], along[1])
    ahead = np.array([along[1], -along[0], 0])
    ahead *= np.sign(ahead[0]) or 1

    id_ = np.flatnonzero(mine)
    x, index = p[id_], np.full(len(p), -1)
    index[id_] = np.arange(len(id_))
    faces = index[faces]
    flat = lambda x: np.c_[(x - middle) @ ahead, x[:, 2] - middle[2]]      # across the grip and up; along it nothing moves
    moved, bent = flat(x), np.zeros(len(x))
    thumb = apart(x, faces, out[k] - 0.01)
    fingers = ~thumb & (x[:, 0] > out[k] - 0.01)
    past = walked(x, faces, ~thumb & ~fingers)[fingers]
    for hinge, wide, least, most, press in (0, 0.035, -40, 76, 0.002), (0.05, 0.03, -20, 90, 0.018):          # at the knuckles, and half way along
        moved[fingers], turn = fold(moved[fingers], np.clip((past - hinge) / wide, 0, 1), thick + SKIN - press, least, most)
        bent[fingers] += turn
    if thumb.sum() > 6:
        moved[thumb], bent[thumb] = rest_on(moved[thumb], x[thumb, 0], thick + SKIN)
    moved = x + np.outer(moved[:, 0] - (x - middle) @ ahead, ahead) + np.outer(moved[:, 1] - x[:, 2] + middle[2], [0, 0, 1])

    v[id_] = moved @ frame + wrist
    m = n[id_] @ frame.T
    c, d = np.cos(bent), np.sin(bent)
    f, u = m @ ahead, m[:, 2]
    m = m - np.outer(f, ahead) - np.outer(u, [0, 0, 1]) + np.outer(f * c + u * d, ahead) + np.outer(u * c - f * d, [0, 0, 1])
    n[id_] = m @ frame
    return middle @ frame + wrist

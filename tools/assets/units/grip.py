"""Hands closed around what they hold (offline). The generator makes them half open, and a thing laid at the hand bone floats under the fingers.

Rest pose: arms straight out, palms down, the fingers along Y side by side, the thumb below them. The thing goes into the hollow of
the palm; the fingers keep their length and thickness and go round it, the thumb comes up from below until it touches.
"""
import numpy as np

FINGERS_FROM = 0.12     # of the way out from the wrist
SLAB = 0.02             # the middle fingers, without the thumb beside them
STEP = 0.008
THUMB = 0.045           # where it leaves the palm
MOST = 4.0              # radians a finger goes round at most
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
    polar = lambda x: (np.hypot((x - middle) @ ahead, x[:, 2] - middle[2]), np.arctan2((x - middle) @ ahead, x[:, 2] - middle[2]))
    # the inner face of the fingers seen from the middle of the grip
    r, a = polar(np.c_[out[k:], np.full(len(out) - k, side), height[k:]])
    order = np.argsort(a)
    turn = np.linspace(0, max(a.max(), 0.1), 40)
    inner = np.maximum(np.interp(turn, a[order], r[order]), thick)
    slope = np.gradient(inner, turn)
    walked = np.concatenate([[0], np.cumsum(np.hypot(inner, slope)[1:] * np.diff(turn))])

    id_ = np.flatnonzero(mine)
    x = p[id_]
    r, a = polar(x)
    line = np.interp(x[:, 0], out, height)
    finger = (a > 0) & (a < 2.6) & (x[:, 2] > line - 0.012) & (x[:, 0] > out[k] - 0.01)
    s = np.interp(a[finger], turn, walked) + np.maximum(a[finger] - turn[-1], 0) * inner[-1]
    lift = (r[finger] - np.interp(a[finger], turn, inner)) * np.interp(a[finger], turn, inner / np.hypot(inner, slope))
    new_a, new_r = np.minimum(s / (thick + SKIN), MOST), thick + SKIN + np.maximum(lift, 0)
    new_a = np.maximum(new_a, a[finger])
    base = x[finger] - np.outer((x[finger] - middle) @ ahead, ahead) - np.outer(x[finger][:, 2] - middle[2], [0, 0, 1])
    moved, bent = x.copy(), np.zeros(len(x))
    moved[finger] = base + np.outer(new_r * np.sin(new_a), ahead) + np.outer(new_r * np.cos(new_a), [0, 0, 1])
    bent[finger] = new_a - a[finger]

    thumb = ~finger & (x[:, 0] > THUMB) & (x[:, 2] < line - 0.012)
    if thumb.sum() > 6:
        share = np.clip((x[thumb, 0] - THUMB) / 0.035, 0, 1)
        y, tip = x[thumb], share == 1
        # its root is where the thing goes: the whole of it makes room, as thick as it was
        r, a = polar(y)
        near = np.exp(-0.5 * (((a[:, None] - a + np.pi) % (2 * np.pi) - np.pi) / 0.3) ** 2)
        inner = np.where(near > 0.6, r, np.inf).min(1)
        room = share * (near @ np.maximum(thick + SKIN - inner, 0)) / near.sum(1)
        y = y + np.outer(room * np.sin(a), ahead) + np.outer(room * np.cos(a), [0, 0, 1])
        moved[thumb] = y
        base = x[thumb, 0] < THUMB + 0.03
        root = np.array([THUMB, side, np.median(y[base, 2]) if base.any() else middle[2]])
        for up in np.radians(np.arange(0, 62, 4)) if tip.sum() > 3 else ():
            e, z = y[:, 0] - root[0], y[:, 2] - root[2]
            c, d = np.cos(up * share), np.sin(up * share)
            turned = np.c_[root[0] + e * c - z * d, y[:, 1], root[2] + e * d + z * c]
            if np.sort(polar(turned)[0])[:3].mean() < thick + SKIN / 2 and up:
                break
            moved[thumb], bent[thumb] = turned, -up * share

    v[id_] = moved @ frame + wrist
    m = n[id_] @ frame.T
    c, d = np.cos(bent), np.sin(bent)
    f, u = m @ ahead, m[:, 2]
    m = m - np.outer(f, ahead) - np.outer(u, [0, 0, 1]) + np.outer(f * c + u * d, ahead) + np.outer(u * c - f * d, [0, 0, 1])
    n[id_] = m @ frame
    return middle @ frame + wrist

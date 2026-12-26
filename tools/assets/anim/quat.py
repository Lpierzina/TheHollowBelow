"""Vectorised quaternion helpers, order (x, y, z, w) as in three.js. All functions broadcast over leading axes."""
import numpy as np

ID = np.array([0., 0, 0, 1])


def norm(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def mul(a, b):
    a, b = np.broadcast_arrays(a, b)
    ax, ay, az, aw = np.moveaxis(a, -1, 0); bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
                     aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)


def mm(*qs):
    r = qs[0]
    for q in qs[1:]: r = mul(r, q)
    return r


def inv(q): return q * np.array([-1., -1, -1, 1])


def rot(q, v):
    q, v = np.asarray(q, float), np.asarray(v, float); u = q[..., :3]; w = q[..., 3:]
    t = 2 * np.cross(u, v); return v + w * t + np.cross(u, t)


def aa(axis, ang):
    axis = norm(np.asarray(axis, float)); ang = np.asarray(ang, float)[..., None] / 2
    return np.concatenate([np.broadcast_to(axis, ang.shape[:-1] + (3,)) * np.sin(ang), np.cos(ang)], -1)


def rx(a): return aa([1., 0, 0], a)
def ry(a): return aa([0., 1, 0], a)
def rz(a): return aa([0., 0, 1], a)


def between(a, b):
    """Shortest rotation taking direction a to direction b."""
    a, b = norm(np.asarray(a, float)), norm(np.asarray(b, float)); a, b = np.broadcast_arrays(a, b)
    w = 1 + np.sum(a * b, -1, keepdims=True); c = np.cross(a, b)
    bad = w[..., 0] < 1e-6
    if np.any(bad):
        alt = np.cross(a, np.where(np.abs(a[..., :1]) < .9, np.array([1., 0, 0]), np.array([0., 1, 0])))
        c = np.where(bad[..., None], alt, c); w = np.where(bad[..., None], 0, w)
    return norm(np.concatenate([c, w], -1))


def from_m(m):
    """Rotation matrix (columns = axes) to quaternion."""
    from scipy.spatial.transform import Rotation as R
    m = np.asarray(m); return R.from_matrix(m.reshape(-1, 3, 3)).as_quat().reshape(m.shape[:-2] + (4,))


def frame(y, z):
    """Quaternion whose local +Y is y and local +Z as close as possible to z."""
    y = norm(np.asarray(y, float)); z = np.asarray(z, float); x = norm(np.cross(y, z)); z = np.cross(x, y)
    return from_m(np.stack([x, y, z], -1))


def log(q):
    """Rotation vector (angle * axis) of the short way round."""
    q = np.where(q[..., 3:] < 0, -q, q); s = np.linalg.norm(q[..., :3], axis=-1, keepdims=True)
    a = 2 * np.arctan2(s, q[..., 3:]); return q[..., :3] * np.where(s > 1e-9, a / np.maximum(s, 1e-9), 2.)


def exp(v):
    a = np.linalg.norm(v, axis=-1, keepdims=True); k = np.where(a > 1e-9, np.sin(a / 2) / np.maximum(a, 1e-9), .5)
    return np.concatenate([v * k, np.cos(a / 2)], -1)


def slerp(a, b, t):
    t = np.asarray(t, float); t = t[..., None] if t.ndim else t
    return mul(exp(log(mul(b, inv(a))) * t), a)


def unroll(q):
    """Flip signs along axis 0 so consecutive samples stay in the same hemisphere."""
    q = q.copy()
    for i in range(1, len(q)):
        f = np.sum(q[i] * q[i - 1], -1) < 0; q[i][f] *= -1 if q.ndim > 2 else 1
        if q.ndim == 2 and f: q[i] = -q[i]
    return q


def mean(q, w=None):
    """Average along axis 0 (inputs must be reasonably close together)."""
    q = np.where(np.sum(q * q[:1], -1, keepdims=True) < 0, -q, q)
    return norm(np.average(q, axis=0, weights=w))


def twist(q, axis):
    """Component of q that rotates about `axis`."""
    axis = np.asarray(axis, float); p = np.sum(q[..., :3] * axis, -1, keepdims=True) * axis
    return norm(np.concatenate([p, q[..., 3:]], -1))

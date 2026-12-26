"""Shared creature parts: paws, ears, eyelids, tufts."""
import numpy as np
from sculpt import *


def paw(s, bone, wrist, x, z, toe_r=0.0165, spread=0.021, fwd=0.052, y=0.036, fur=0.10, pad=1.0, toe_len=(0.80, 1.0, 1.0, 0.80), splay=0.12,
        arch=1.0, k=0.010):
    """Digitigrade paw centred on x, joint at z. Returns claw roots [(pos, dir)]."""
    claws = []
    s.add(Ellipsoid((x, y * 0.88, z + 0.004), (spread * 1.55, y * 0.80, fwd * 0.62)), 0.02, bone, fur, (0, -0.3, 1))
    for i, o in enumerate((-1.5, -0.5, 0.5, 1.5)):
        L = fwd * toe_len[i]
        ox = o * spread * 0.92
        a = np.array([x + ox * 0.80, y * 0.98, z + 0.006])
        m = np.array([x + ox * 1.0 + o * splay * L * 0.25, y * 0.92 * arch, z + 0.006 + L * 0.58])
        t = np.array([x + ox * 1.05 + o * splay * L * 0.45, toe_r * 0.92, z + 0.006 + L])
        s.add(Limb(a, m, [(0, toe_r, toe_r), (1, toe_r * 1.02, toe_r * 1.05)]), 0.006, bone, fur, (0, -0.2, 1))
        s.add(Limb(m, t, [(0, toe_r * 1.02, toe_r * 1.05), (1, toe_r * 0.86, toe_r * 0.86)]), 0.006, bone, fur, (0, -0.5, 1))
        s.add(Ellipsoid((t[0], toe_r * 0.42, t[2] - toe_r * 0.35), (toe_r * 0.72, toe_r * 0.46, toe_r * 0.95)), 0.003, bone, 0.0, None, 'pad')
        claws.append((t + np.array([0, toe_r * 0.22, toe_r * 0.55]), unit([o * splay * 0.6, -0.42, 1])))
    s.add(Ellipsoid((x, 0.010, z + 0.002), (spread * 1.15, 0.0105 * pad, fwd * 0.34)), 0.006, bone, 0.0, None, 'pad')
    return claws


def _ear_w(width, pw):
    t = np.linspace(0, 1, 24)
    return table([(q, width * max((1 - q ** pw), 0) ** 0.85 * (0.94 + 0.06 * min(q * 6, 1)) + 1e-4) for q in t])


def ear_field(length, width, thick, cup, lean=0.0, pw=1.8):
    """Ear in its own frame: +Y along the ear, +Z the open side, X across."""
    T = _ear_w(width, pw)

    def f(x, y, z):
        t = np.clip(y / F(length), 0, 1)
        W = T(0, t)
        c = F(cup) * (1 - 0.35 * t)
        w = z - c * np.square(x) / F(width) + F(lean) * t * t * F(length)
        th = F(thick) * (1.15 - 0.75 * t)
        a = (np.abs(x) - W) * F(0.85)
        b = (np.abs(w) - th) * F(0.8)
        d = smax(a, b, thick * 1.2)
        e = np.maximum(-y - F(length * 0.15), y - F(length))
        return np.maximum(d, e)
    m = width * 1.1
    return Func(f, (-m, -length * 0.15, -thick * 2 - length * abs(lean) * 1.1), (m, length, cup * width * 1.2 + thick * 2 + length * abs(lean) * 1.1))


def ear_inner(length, width, thick, cup, lean=0.0, depth=0.6, pw=1.8):
    """Volume carved from the open side to make a real concha."""
    T = _ear_w(width * 0.80, pw)

    def f(x, y, z):
        t = np.clip(y / F(length * 0.93), 0, 1)
        W = T(0, t)
        c = F(cup) * (1 - 0.35 * t)
        w = z - c * np.square(x) / F(width) + F(lean) * t * t * F(length)
        th = F(thick) * (1.15 - 0.75 * t)
        # deepest in the middle, feathering out to the rim
        q = np.clip(np.abs(x) / np.maximum(W, F(1e-4)), 0, 1.5)
        floor = th * F(1.0) - th * F(2 * depth) * (1 - q * q)
        d = np.maximum((np.abs(x) - W) * F(0.8), (floor - w) * F(0.8))
        return np.maximum(d, np.maximum(-y + F(length * 0.03), y - F(length * 0.93)))
    m = width * 1.1
    return Func(f, (-m, 0, -thick * 2 - length * abs(lean) * 1.1), (m, length, cup * width * 1.2 + thick * 4 + length * abs(lean)))


def eye(s, center, gaze_yaw, gaze_pitch, R, tilt=12, open_up=0.62, open_dn=0.50, width=1.08, lid=0.0030, k=0.010, bone='head', fur=0.03, aim=None,
        inner_drop=0.0):
    """Almond eyelids around an eyeball: a lid sphere with an opening cut along the gaze axis.
    Returns the gaze frame (+Z = gaze, X = towards the outer corner)."""
    fr = Frame(center, pitch=-gaze_pitch, yaw=gaze_yaw, roll=tilt)
    g = Frame(R=s._f.R @ fr.R, t=s._f.to_world(fr.t)) if s._f else fr
    q = s.at(g)
    q.add(Ellipsoid((0, 0, 0), (R + lid, R + lid, R + lid)), k, bone, fur)
    A = F(R * width)

    def opening(x, y, z):
        u = np.clip(x / A, -1, 1)
        p = 1 - np.abs(u) ** F(2.2)
        up = F(R * open_up) * p * (1 - F(0.18) * u) + F(R * 0.10) * u
        dn = F(-R * open_dn) * p * (1 + F(0.10) * u) + F(R * 0.10) * u - F(inner_drop * R) * np.clip(-u, 0, 1) ** 3
        d = np.maximum(y - up, dn - y)
        d = np.maximum(d, np.abs(x) - A)
        return np.maximum(d * F(0.8), F(R * 0.25) - z)
    m = R * 1.6
    q.cut(Func(opening, (-m, -m, 0), (m, m, m * 1.4)), 0.0012, 'lid')
    q.cut(Ellipsoid((0, 0, 0), (R * 1.015,) * 3), 0.0004, 'eye')
    return g


def tuft(s, p, d, length, r, bone, k=0.012, fur=0.6, droop=0.25, flat=0.6, frame_up=(0, 1, 0)):
    """Pointed fur lock leaving p along d, sagging slightly."""
    d = unit(d)
    m = np.asarray(p) + d * length * 0.5
    e = np.asarray(p) + d * length + np.array([0, -droop * length, 0])
    side = np.cross(d, frame_up)
    if np.linalg.norm(side) < 0.1:
        side = np.array([1.0, 0, 0])
    c = Curve([np.asarray(p) - d * r * 0.5, m, e], [(0, r, r * flat), (0.35, r * 0.92, r * flat * 0.9), (0.75, r * 0.45, r * flat * 0.5), (1, 0.0012, 0.0012)], side=unit(side), n=5)
    s.add(c, k, bone, fur)
    return c

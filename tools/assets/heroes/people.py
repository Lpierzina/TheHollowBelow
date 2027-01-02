"""Who everybody is: body and face morph recipes over the CC0 MakeHuman targets (values are weights of named targets)."""
import mh, rig
import numpy as np


def _f(**k):
    """face shorthand: eyes_scale_incr=.3 -> 'eyes/*-eye-scale-incr'."""
    return k


SYM = ('eyes', 'cheek', 'ears')


def rec(d):
    out = {}
    for k, w in d.items():
        a, b = k.split('/')
        if a in SYM: b = {'eyes': '*-eye-', 'cheek': '*-cheek-', 'ears': '*-ear-'}[a] + b
        elif a == 'armslegs' and not b.startswith(('upperlegs', 'lowerlegs')): b = '*-' + b
        out[f'{a}/{b}'] = w
    return out


P = {
    'kael': dict(macro=dict(gender=1, age=.22, muscle=.68, weight=.42, height=.56, ideal=.9), sole=.028, scale=dict(head=1.045, hand=1.07), face={
        'head/head-rectangular': .45, 'head/head-diamond': .35, 'head/head-fat-decr': .55, 'cheek/bones-incr': .75, 'cheek/volume-decr': .55, 'chin/chin-width-incr': .30, 'chin/chin-prominent-incr': .35, 'chin/chin-bones-incr': .45,
        'chin/chin-height-incr': .10, 'eyebrows/eyebrows-trans-forward': .15, 'eyebrows/eyebrows-trans-down': .22, 'eyebrows/eyebrows-angle-down': .25, 'nose/nose-hump-incr': .35, 'nose/nose-scale-vert-incr': .15, 'nose/nose-width2-decr': .25, 'nose/nose-point-width-decr': .15, 'nose/nose-scale-depth-incr': .15,
        'eyes/height2-decr': .12, 'eyes/scale-incr': .40, 'eyes/bag-incr': .15, 'mouth/mouth-scale-horiz-incr': .15, 'mouth/mouth-upperlip-volume-decr': .2, 'mouth/mouth-laugh-lines-in': .35, 'forehead/forehead-temple-decr': .2, 'ears/scale-decr': .3, 'neck/neck-scale-horiz-incr': .25, 'neck/neck-scale-depth-incr': .2},
        body={'torso/torso-vshape-incr': .15, 'armslegs/hand-fingers-distance-decr': .5, 'armslegs/hand-fingers-diameter-incr': .3, 'torso/torso-scale-horiz-incr': .15, 'stomach/stomach-tone-incr': .3}),
    'nyra': dict(macro=dict(gender=0, age=.05, muscle=.72, weight=.40, height=.60, ideal=.95), sole=.026, scale=dict(head=1.05, hand=1.05), face={
        'head/head-invertedtriangular': .45, 'head/head-oval': .25, 'cheek/bones-incr': .7, 'cheek/volume-decr': .25, 'chin/chin-width-decr': .25, 'chin/chin-prominent-incr': .15, 'chin/chin-triangle': .25, 'eyes/scale-incr': .85, 'eyes/corner2-up': .6, 'eyes/height2-decr': .10, 'eyebrows/eyebrows-angle-up': .3,
        'nose/nose-scale-horiz-decr': .35, 'nose/nose-point-up': .15, 'nose/nose-width1-decr': .3, 'nose/nose-volume-decr': .3, 'mouth/mouth-upperlip-volume-incr': .35, 'mouth/mouth-lowerlip-volume-incr': .45, 'mouth/mouth-scale-horiz-decr': .05, 'mouth/mouth-cupidsbow-incr': .3, 'ears/scale-decr': .4, 'neck/neck-scale-horiz-decr': .15},
        body={'armslegs/hand-fingers-distance-decr': .5, 'hip/hip-scale-horiz-incr': .1}),
    'bram': dict(macro=dict(gender=1, age=.42, muscle=.92, weight=.72, height=.50, ideal=.6), sole=.032, scale=dict(head=1.09, hand=1.13), face={
        'head/head-square': .6, 'head/head-scale-horiz-incr': .3, 'cheek/bones-incr': .35, 'cheek/volume-incr': .25, 'chin/chin-width-incr': .6, 'chin/chin-bones-incr': .4, 'eyebrows/eyebrows-trans-forward': .42, 'eyebrows/eyebrows-trans-down': .25, 'nose/nose-scale-horiz-incr': .55, 'nose/nose-volume-incr': .35, 'nose/nose-width2-incr': .4, 'nose/nose-hump-incr': .25,
        'nose/nose-point-width-incr': .4, 'eyes/scale-incr': .38, 'eyes/bag-incr': .35, 'eyes/height2-decr': .05, 'forehead/forehead-trans-forward': .1, 'ears/scale-incr': .15, 'neck/neck-scale-horiz-incr': .8, 'neck/neck-scale-depth-incr': .6},
        body={'torso/torso-scale-horiz-incr': .55, 'torso/torso-scale-depth-incr': .35, 'armslegs/hand-fingers-distance-decr': .5, 'armslegs/hand-fingers-diameter-incr': .7, 'armslegs/lowerarm-scale-horiz-incr': .3}),
    'elara': dict(macro=dict(gender=0, age=.10, muscle=.52, weight=.44, height=.53, ideal=.95), sole=.026, scale=dict(head=1.055, hand=1.05), face={
        'head/head-oval': .6, 'head/head-invertedtriangular': .2, 'cheek/bones-incr': .45, 'cheek/volume-incr': .10, 'chin/chin-width-decr': .3, 'chin/chin-height-decr': .1, 'eyes/scale-incr': .95, 'eyes/height2-incr': .18, 'eyes/corner2-up': .2, 'nose/nose-scale-horiz-decr': .4, 'nose/nose-scale-vert-decr': .1, 'nose/nose-width1-decr': .3, 'nose/nose-point-up': .25, 'nose/nose-volume-decr': .35,
        'mouth/mouth-upperlip-volume-incr': .25, 'mouth/mouth-lowerlip-volume-incr': .35, 'mouth/mouth-scale-horiz-decr': .15, 'mouth/mouth-cupidsbow-incr': .35, 'ears/scale-decr': .4, 'eyebrows/eyebrows-trans-up': .2},
        body={'armslegs/hand-fingers-distance-decr': .5}),
    'elder': dict(macro=dict(gender=0, age=1.0, muscle=.35, weight=.42, height=.32, ideal=.3), sole=.02, scale=dict(head=1.09, hand=1.08), face={
        'head/head-oval': .4, 'head/head-age-incr': .55, 'cheek/bones-incr': .7, 'cheek/volume-decr': .4, 'chin/chin-prominent-incr': .4, 'nose/nose-scale-vert-incr': .3, 'nose/nose-hump-incr': .5, 'nose/nose-point-down': .3, 'eyes/scale-incr': .2, 'eyes/bag-incr': .6, 'eyes/height2-decr': .15, 'mouth/mouth-laugh-lines-in': .8, 'mouth/mouth-angles-up': .35, 'ears/scale-incr': .3},
        body={'armslegs/hand-fingers-distance-decr': .4}),
    'smith': dict(macro=dict(gender=0, age=.32, muscle=.98, weight=.74, height=.62, ideal=.5), sole=.028, scale=dict(head=1.06, hand=1.12), face={
        'head/head-square': .4, 'head/head-round': .25, 'cheek/bones-incr': .45, 'cheek/volume-incr': .25, 'chin/chin-width-incr': .3, 'eyes/scale-incr': .3, 'nose/nose-scale-horiz-incr': .25, 'nose/nose-hump-incr': .2, 'mouth/mouth-lowerlip-volume-incr': .3, 'mouth/mouth-angles-up': .25, 'eyebrows/eyebrows-trans-forward': .25, 'neck/neck-scale-horiz-incr': .4},
        body={'torso/torso-scale-horiz-incr': .35, 'armslegs/upperarm-muscle-incr': .5, 'armslegs/lowerarm-muscle-incr': .5, 'armslegs/hand-fingers-distance-decr': .5, 'armslegs/hand-fingers-diameter-incr': .5}),
    'merchant': dict(macro=dict(gender=1, age=.38, muscle=.42, weight=.80, height=.42, ideal=.3), sole=.026, scale=dict(head=1.09, hand=1.08), face={
        'head/head-round': .7, 'cheek/volume-incr': .55, 'cheek/bones-incr': .4, 'chin/chin-width-incr': .1, 'eyes/scale-incr': .35, 'eyes/height2-decr': .10, 'nose/nose-scale-horiz-incr': .45, 'nose/nose-volume-incr': .5, 'nose/nose-point-width-incr': .4, 'nose/nose-point-up': .3, 'mouth/mouth-angles-up': .7, 'mouth/mouth-scale-horiz-incr': .3, 'mouth/mouth-laugh-lines-in': .5, 'ears/scale-incr': .3},
        body={'armslegs/hand-fingers-distance-decr': .5, 'stomach/stomach-pregnant-incr': .25}),
    'miner': dict(macro=dict(gender=1, age=.30, muscle=.60, weight=.50, height=.46, ideal=.5), sole=.028, scale=dict(head=1.06, hand=1.10), face={
        'head/head-rectangular': .3, 'head/head-triangular': .25, 'cheek/bones-incr': .5, 'cheek/volume-decr': .3, 'chin/chin-width-incr': .2, 'eyes/scale-incr': .3, 'eyes/bag-incr': .5, 'nose/nose-scale-horiz-incr': .2, 'nose/nose-hump-incr': .5, 'nose/nose-point-down': .2, 'eyebrows/eyebrows-angle-up': .4, 'eyebrows/eyebrows-trans-forward': .3, 'mouth/mouth-angles-down': .15},
        body={'armslegs/hand-fingers-distance-decr': .5, 'torso/torso-scale-horiz-incr': .15}),
    # --- the women of the deep warbands (warband.py): all of them grown, each with a build of her own
    'thornshot': dict(macro=dict(gender=0, age=.08, muscle=.66, weight=.36, height=.52, ideal=1.), sole=.026, scale=dict(head=1.07, hand=1.06), face={
        'head/head-invertedtriangular': .6, 'head/head-diamond': .25, 'cheek/bones-incr': .9, 'cheek/volume-decr': .35, 'chin/chin-width-decr': .35, 'chin/chin-prominent-incr': .25, 'chin/chin-triangle': .45, 'eyes/scale-incr': 1.15, 'eyes/corner2-up': 1., 'eyes/height2-decr': .12, 'eyebrows/eyebrows-angle-up': .6,
        'nose/nose-scale-horiz-decr': .25, 'nose/nose-scale-depth-incr': .35, 'nose/nose-point-down': .15, 'nose/nose-hump-incr': .2, 'mouth/mouth-upperlip-volume-incr': .4, 'mouth/mouth-lowerlip-volume-incr': .5, 'mouth/mouth-cupidsbow-incr': .4, 'ears/scale-decr': 1., 'neck/neck-scale-horiz-decr': .2, 'neck/neck-scale-vert-incr': .25},
        body={'armslegs/hand-fingers-distance-decr': .5, 'armslegs/hand-fingers-length-incr': .35, 'armslegs/upperlegs-height-incr': .55, 'armslegs/lowerlegs-height-incr': .55, 'hip/hip-scale-horiz-incr': .25, 'buttocks/buttocks-volume-incr': .25, 'torso/torso-vshape-incr': .1, 'breast/female-young-averagemuscle-averageweight-averagecup-maxfirmness': .7, 'stomach/stomach-tone-incr': .4}),
    'pothelm': dict(macro=dict(gender=0, age=.30, muscle=.74, weight=.68, height=.24, ideal=.35), sole=.028, scale=dict(head=1.22, hand=1.20), face={
        'head/head-round': .45, 'head/head-square': .25, 'cheek/volume-incr': .35, 'cheek/bones-incr': .75, 'chin/chin-width-incr': .35, 'chin/chin-prominent-incr': .35, 'eyes/scale-incr': .75, 'eyes/height2-decr': .10, 'eyes/bag-incr': .25, 'eyebrows/eyebrows-angle-up': .35, 'nose/nose-scale-horiz-incr': .35, 'nose/nose-scale-depth-incr': .45, 'nose/nose-point-up': .35, 'nose/nose-volume-incr': .25,
        'mouth/mouth-scale-horiz-incr': .55, 'mouth/mouth-angles-up': .65, 'mouth/mouth-laugh-lines-in': .6, 'mouth/mouth-lowerlip-volume-incr': .3, 'ears/scale-decr': 1., 'neck/neck-scale-horiz-incr': .3},
        body={'armslegs/hand-fingers-distance-decr': .5, 'armslegs/hand-fingers-diameter-incr': .4, 'armslegs/upperlegs-height-decr': .9, 'armslegs/lowerlegs-height-decr': .9, 'hip/hip-scale-horiz-incr': .55, 'torso/torso-scale-horiz-incr': .35, 'buttocks/buttocks-volume-incr': .35, 'breast/female-young-averagemuscle-averageweight-averagecup-maxfirmness': .9, 'armslegs/upperleg-muscle-incr': .4}),
    'warbraid': dict(macro=dict(gender=0, age=.16, muscle=.94, weight=.56, height=.70, ideal=.95), sole=.032, scale=dict(head=1.05, hand=1.10), face={
        'head/head-square': .3, 'head/head-diamond': .35, 'cheek/bones-incr': .9, 'cheek/volume-decr': .15, 'chin/chin-width-incr': .35, 'chin/chin-prominent-incr': .4, 'chin/chin-bones-incr': .5, 'eyes/scale-incr': .65, 'eyes/corner2-up': .45, 'eyes/height2-decr': .10, 'eyebrows/eyebrows-trans-forward': .3, 'eyebrows/eyebrows-angle-up': .25,
        'nose/nose-scale-horiz-incr': .25, 'nose/nose-width2-incr': .2, 'nose/nose-volume-decr': .1, 'mouth/mouth-scale-horiz-incr': .3, 'mouth/mouth-lowerlip-volume-incr': .55, 'mouth/mouth-upperlip-volume-incr': .3, 'ears/scale-decr': 1., 'neck/neck-scale-horiz-incr': .35, 'neck/neck-scale-vert-incr': .2},
        body={'armslegs/hand-fingers-distance-decr': .5, 'armslegs/hand-fingers-diameter-incr': .35, 'torso/torso-vshape-incr': .25, 'torso/torso-scale-horiz-incr': .25, 'hip/hip-scale-horiz-incr': .35, 'armslegs/upperarm-shoulder-muscle-incr': .5, 'armslegs/upperarm-muscle-incr': .35, 'armslegs/upperleg-muscle-incr': .4, 'breast/female-young-maxmuscle-averageweight-maxcup-maxfirmness': 1.}),
    'skullmother': dict(macro=dict(gender=0, age=.12, muscle=.86, weight=.46, height=.62, ideal=1.), sole=.026, scale=dict(head=1.05, hand=1.07), face={
        'head/head-oval': .35, 'head/head-diamond': .45, 'cheek/bones-incr': 1., 'cheek/volume-decr': .4, 'chin/chin-width-incr': .1, 'chin/chin-prominent-incr': .3, 'chin/chin-bones-incr': .3, 'eyes/scale-incr': .85, 'eyes/corner2-up': .75, 'eyes/height2-decr': .15, 'eyebrows/eyebrows-angle-up': .5, 'eyebrows/eyebrows-trans-forward': .15,
        'nose/nose-width1-decr': .1, 'nose/nose-scale-horiz-incr': .1, 'nose/nose-hump-incr': .15, 'mouth/mouth-lowerlip-volume-incr': .55, 'mouth/mouth-upperlip-volume-incr': .4, 'mouth/mouth-scale-horiz-incr': .15, 'ears/scale-decr': 1.},
        body={'armslegs/hand-fingers-distance-decr': .5, 'armslegs/upperleg-muscle-incr': .75, 'armslegs/upperleg-scale-horiz-incr': .2, 'armslegs/lowerleg-muscle-incr': .5, 'armslegs/upperlegs-height-incr': .3, 'hip/hip-scale-horiz-incr': .4, 'buttocks/buttocks-volume-incr': .35, 'stomach/stomach-tone-incr': .7, 'breast/female-young-maxmuscle-averageweight-averagecup-maxfirmness': .9}),
    'champion': dict(macro=dict(gender=0, age=.24, muscle=1., weight=.66, height=.42, ideal=.6), sole=.032, scale=dict(head=1.08, hand=1.16), face={
        'head/head-square': .28, 'head/head-oval': .25, 'cheek/bones-incr': .9, 'cheek/volume-decr': .1, 'chin/chin-width-incr': .25, 'chin/chin-prominent-incr': .3, 'chin/chin-bones-incr': .35, 'eyes/scale-incr': .8, 'eyes/corner2-up': .5, 'eyes/height2-decr': .15, 'eyes/bag-incr': .15, 'eyebrows/eyebrows-trans-forward': .2, 'eyebrows/eyebrows-angle-up': .35,
        'nose/nose-scale-horiz-incr': .25, 'nose/nose-width2-incr': .2, 'nose/nose-hump-incr': .3, 'mouth/mouth-scale-horiz-incr': .3, 'mouth/mouth-lowerlip-volume-incr': .55, 'mouth/mouth-upperlip-volume-incr': .35, 'ears/scale-decr': 1., 'neck/neck-scale-horiz-incr': .7, 'neck/neck-scale-depth-incr': .5},
        body={'torso/torso-scale-horiz-incr': .55, 'torso/torso-vshape-incr': .35, 'torso/torso-muscle-dorsi-incr': .5, 'armslegs/upperarm-muscle-incr': 1.15, 'armslegs/upperarm-shoulder-muscle-incr': 1.1, 'armslegs/upperarm-scale-horiz-incr': .55, 'armslegs/upperarm-scale-depth-incr': .55, 'armslegs/lowerarm-muscle-incr': 1.1, 'armslegs/lowerarm-scale-horiz-incr': .3, 'armslegs/lowerarm-scale-depth-incr': .3, 'armslegs/upperleg-muscle-incr': .7, 'armslegs/lowerleg-muscle-incr': .6, 'armslegs/hand-fingers-distance-decr': .5, 'armslegs/hand-fingers-diameter-incr': .6, 'stomach/stomach-tone-incr': .9, 'hip/hip-scale-horiz-incr': .2, 'breast/female-young-maxmuscle-averageweight-averagecup-maxfirmness': .6}),
    # --- and a man of the same clan, all length and sinew
    'longbow': dict(macro=dict(gender=1, age=.30, muscle=.98, weight=.52, height=.72, ideal=.7), sole=.032, scale=dict(head=1.04, hand=1.18), face={
        'head/head-square': .55, 'head/head-rectangular': .35, 'cheek/bones-incr': 1., 'cheek/volume-decr': .45, 'chin/chin-width-incr': .85, 'chin/chin-prominent-incr': .95, 'chin/chin-bones-incr': .8, 'chin/chin-height-incr': .25, 'eyebrows/eyebrows-trans-forward': .95, 'eyebrows/eyebrows-trans-down': .55, 'eyebrows/eyebrows-angle-down': .15,
        'nose/nose-scale-horiz-incr': .75, 'nose/nose-width2-incr': .55, 'nose/nose-hump-incr': .55, 'nose/nose-point-down': .25, 'nose/nose-volume-incr': .2, 'eyes/scale-incr': .30, 'eyes/height2-decr': .15, 'eyes/bag-incr': .45, 'mouth/mouth-scale-horiz-incr': .65, 'mouth/mouth-lowerlip-volume-incr': .35, 'mouth/mouth-angles-down': .35, 'mouth/mouth-laugh-lines-in': .6, 'forehead/forehead-trans-forward': .15, 'ears/scale-decr': 1., 'neck/neck-scale-horiz-incr': .85, 'neck/neck-scale-depth-incr': .6},
        body={'torso/torso-vshape-incr': .65, 'torso/torso-scale-horiz-incr': .50, 'torso/torso-scale-depth-incr': .2, 'torso/torso-muscle-dorsi-incr': .6, 'armslegs/upperarm-muscle-incr': .7, 'armslegs/upperarm-shoulder-muscle-incr': .9, 'armslegs/lowerarm-muscle-incr': .9, 'armslegs/lowerarm-scale-horiz-incr': .25, 'armslegs/hand-fingers-distance-decr': .5, 'armslegs/hand-fingers-diameter-incr': .7, 'stomach/stomach-tone-incr': .5}),
}


def make(name):
    p = P[name]; w = mh.macro(**p['macro']); w.update(rec(p['face'])); w.update(rec(p.get('body', {})))
    h = rig.human(w, sole=p['sole'], scale=p['scale']); h['name'] = name; h['age'] = p['macro']['age']; h['gender'] = p['macro']['gender']; return h

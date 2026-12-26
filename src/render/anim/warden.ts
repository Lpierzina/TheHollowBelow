import type { Object3D } from 'three';
import type { Animator } from './types';
export function createWardenAnimator(root: Object3D): Animator { return { root, update(): void {} }; }

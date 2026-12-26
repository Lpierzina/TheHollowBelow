import type { Object3D } from 'three';
import type { Animator } from './types';
export function createCrawlerAnimator(root: Object3D): Animator { return { root, update(): void {} }; }

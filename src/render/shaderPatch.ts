import type { Material, WebGLProgramParametersWithUniforms, WebGLRenderer } from 'three';

type Patch = (shader: WebGLProgramParametersWithUniforms, renderer: WebGLRenderer) => void;

/**
 * Composable onBeforeCompile. Several systems (light volume, fur shells, wetness, dissolve) need to
 * edit the same built-in shader, and three only offers a single callback, so patches are chained by key.
 */
export function addPatch(mat: Material, key: string, fn: Patch): void {
  const list: [string, Patch][] = (mat.userData.__patches ??= []);
  if (list.some((p) => p[0] === key)) return;
  list.push([key, fn]);
  mat.onBeforeCompile = (shader, renderer) => {
    for (const [, p] of list) p(shader, renderer);
  };
  const cacheKey = list.map((p) => p[0]).join('|');
  mat.customProgramCacheKey = () => cacheKey;
  mat.needsUpdate = true;
}

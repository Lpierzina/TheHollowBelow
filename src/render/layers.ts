import type { BufferGeometry, Material } from 'three';
import { addPatch } from './shaderPatch.ts';

/** Metres by which every covering layer pushes what lies under it back in depth, and the units of the `_layer` attribute. */
export const LAYER = 0.032, LAYER_UNITS = 60;

/**
 * Keeps clothing in order. Characters carry, per vertex, how many layers cover it in the modelled pose (tools/assets/heroes/tuck.py). Covered points
 * are drawn at the same place on the screen but slightly deeper, so a shirt never comes through the coat over it, however both of them bend.
 */
export function layered(mat: Material, geo: BufferGeometry): void {
  if (!geo.attributes._layer) return;
  addPatch(mat, 'layers', (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float _layer;').replace('#include <project_vertex>', `#include <project_vertex>
      gl_Position = projectionMatrix * vec4(mvPosition.xyz * (1.0 + _layer * ${(LAYER / LAYER_UNITS).toFixed(7)} / max(0.3, -mvPosition.z)), 1.0);`);
  });
}

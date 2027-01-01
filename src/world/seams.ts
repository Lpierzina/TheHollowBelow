import type { V3 } from './layout.ts';

/** Where crystal runs through the rock of the second level and gives off light: middle on the wall, reach, colour, and the point before the wall its light comes from. */
export interface Seam { p: V3; r: number; c: V3; from: V3; i: number }
const ICE: V3 = [0.16, 0.95, 1.15], VIOLET: V3 = [0.58, 0.20, 1], ROSE: V3 = [1, 0.30, 0.52];
const seam = (p: V3, r: number, c: V3, from: V3, i: number): Seam => ({ p, r, c, from, i });
export const SEAMS: readonly Seam[] = [
  // the grotto
  seam([40, -14.8, -110], 5.6, VIOLET, [40, -14.6, -107.4], 26), seam([68.4, -13.6, -99.5], 5, ROSE, [65.6, -13.4, -99.5], 20), seam([26.6, -14.2, -96.5], 5, ICE, [29.2, -14.4, -96.5], 20), seam([51.5, -12.6, -110.2], 4.4, ICE, [51.5, -12.6, -107.6], 18),
  seam([48.5, -12.6, -82.2], 4.6, VIOLET, [48.5, -12.8, -84.8], 22), seam([35, -12.4, -81.6], 4.2, ROSE, [35, -12.8, -84.2], 16), seam([67.2, -10.6, -85.8], 4.6, VIOLET, [64, -11, -89], 20), seam([45, -1.2, -96], 8, ICE, [45, -4.4, -96], 30),
  // the way down to it, the den, and the way on
  seam([41.3, -11.2, -61.6], 2.8, VIOLET, [42.6, -11.2, -61.6], 5), seam([45.5, -15, -74], 2.8, ICE, [44.2, -15, -74], 5), seam([33.2, -14.2, -75], 2.6, ROSE, [31.6, -14.4, -75], 5), seam([23.9, -14.4, -78.6], 2.4, ICE, [25.2, -14.6, -77.6], 4), seam([19, -18.4, -104.9], 2.6, VIOLET, [19, -18.6, -103.6], 5),
  // behind the fallen masonry of the Waterworks
  seam([8.9, -19.6, -88.8], 3, VIOLET, [8.9, -19.6, -92.4], 14), seam([-21.1, -16.2, -113.9], 3, ICE, [-17.6, -16.6, -113.6], 14), seam([13.4, -12.8, -98.6], 3.4, ROSE, [9.2, -13.6, -98.6], 14),
];

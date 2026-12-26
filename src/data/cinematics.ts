import type { V3 } from '../world/layout.ts';
/** Camera shots played in sequence. Positions ease from a to b while looking from la to lb. */
export interface Shot { t: number; a: V3; b: V3; la: V3; lb: V3; fov?: number }
export interface Cinematic { shots: Shot[]; title?: string; sub?: string }
export const CINEMATICS: Record<string, Cinematic> = {
  intro: { title: 'Stonehaven', sub: 'The third evening without word', shots: [
    { t: 5.2, a: [30, 17, 92], b: [17, 10, 84], la: [0, 9, 34], lb: [-1, 6, 44], fov: 46 },
    { t: 4, a: [3.6, 2.3, 84.5], b: [0.4, 2.0, 83.4], la: [-3, 1.3, 79], lb: [-2.6, 1.5, 76], fov: 42 },
  ] },
  water_flow: { shots: [
    { t: 2.6, a: [-4.4, -24, -106.5], b: [-6, -24.2, -107.4], la: [-9, -26, -116.6], lb: [-9, -25.6, -116.6], fov: 50 },
    { t: 2.6, a: [-3.2, -22.6, -96], b: [-4, -23.4, -95], la: [-9, -25.6, -104], lb: [-9, -24.8, -103], fov: 50 },
  ] },
  gears: { shots: [
    { t: 3, a: [-3.8, -23.4, -99], b: [-4.4, -22.2, -98], la: [-10, -24, -104], lb: [-11, -23.4, -104], fov: 48 },
    { t: 2.6, a: [-31.5, -25.6, -68], b: [-32, -25, -67], la: [-37.6, -26, -62], lb: [-38, -24, -62], fov: 50 },
  ] },
  chasm: { title: 'The Deep Chasm', shots: [
    { t: 4.4, a: [-50.5, -26.6, -99.5], b: [-52, -25.4, -103.5], la: [-60, -29, -126], lb: [-74, -28, -128], fov: 58 },
    { t: 6, a: [-56, -24.5, -112], b: [-66, -22.5, -117], la: [-110, -33, -126], lb: [-136, -36, -128], fov: 44 },
  ] },
  bridge: { shots: [{ t: 4.6, a: [-46.5, -26.6, -111], b: [-46, -26.2, -113], la: [-52, -30, -116], lb: [-52, -29.4, -117], fov: 52 }] },
  origin: { shots: [
    { t: 3.4, a: [1.4, -30.8, -152.6], b: [0.6, -30.2, -153], la: [-4, -31.4, -158], lb: [-4, -30.6, -158], fov: 46 },
    { t: 6, a: [-9.6, -28.4, -151.4], b: [-7.6, -27.6, -150.4], la: [-4, -30.4, -158], lb: [-4, -29.6, -158], fov: 46 },
  ] },
  warden_wake: { title: 'The Stone Warden', sub: 'Keeper of the First Seal', shots: [
    { t: 2.6, a: [-48.6, -30.6, -197.6], b: [-49.4, -30, -198.6], la: [-52, -29.6, -206.6], lb: [-52, -28.8, -206.6], fov: 48 },
    { t: 3, a: [-54.8, -30.9, -199.2], b: [-54, -30.8, -197.4], la: [-52, -28.4, -206.6], lb: [-52, -27.4, -206.6], fov: 50 },
  ] },
  warden_fall: { shots: [
    { t: 4.4, a: [-45, -28.6, -191], b: [-46.4, -28.2, -190], la: [-52, -30, -200], lb: [-52, -30.6, -200], fov: 50 },
    { t: 3.4, a: [-52, -29.8, -202], b: [-52, -29.4, -205], la: [-52, -28.6, -214], lb: [-52, -28.4, -216], fov: 50 },
  ] },
  seal: { title: 'The Fungal Kingdom', sub: 'awaits', shots: [
    { t: 5, a: [-52, -30.8, -233], b: [-52, -30.4, -236], la: [-52, -29.4, -246], lb: [-52, -29, -248], fov: 52 },
    { t: 5, a: [-47.6, -31.2, -239], b: [-49.6, -30.6, -241], la: [-52, -29.6, -248], lb: [-52, -29.2, -250], fov: 46 },
    { t: 5.4, a: [-52, -30.2, -242], b: [-52, -29.6, -245.5], la: [-52, -29.4, -252], lb: [-52, -29.4, -256], fov: 56 },
  ] },
};
export const cineTime = (id: string): number => CINEMATICS[id]?.shots.reduce((s, q) => s + q.t, 0) ?? 3;

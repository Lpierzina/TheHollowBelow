// Simple stand-in weapons for the animation viewer, named like the nodes in public/assets/chars/gear.glb (grip at origin, handle along +Y,
// cutting edge / shield face as documented in tools/assets/heroes/rig.py).
import * as THREE from 'three';

const M = (c: number, metal = 0.8, rough = 0.35, em = 0) => new THREE.MeshStandardMaterial({ color: c, metalness: metal, roughness: rough, emissive: em });
const steel = M(0xc3ccd4), dark = M(0x3a2f2a, 0.1, 0.8), gold = M(0xc08a3a), wood = M(0x6b4a2f, 0, 0.8), glow = M(0x1d5f5a, 0, 0.4, 0x2ad6c0), amber = M(0xffb050, 0, 0.5, 0xff8a20);
const box = (x: number, y: number, z: number, m: THREE.Material, px = 0, py = 0, pz = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(x, y, z), m); o.position.set(px, py, pz); return o; };
const cyl = (r0: number, r1: number, h: number, m: THREE.Material, py = 0) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, 10), m); o.position.y = py; return o; };
const named = (n: string, ...c: THREE.Object3D[]) => { const g = new THREE.Group(); g.name = n; g.add(...c); return g; };
function blade(n: string, len: number, w: number, grip: number): THREE.Object3D {
  const tip = new THREE.Mesh(new THREE.ConeGeometry(w / 2, w * 2, 4), steel); tip.scale.x = 0.25; tip.position.y = grip / 2 + len + w; tip.rotation.y = 0;
  return named(n, cyl(0.014, 0.014, grip, dark), box(0.03, 0.025, w * 3.2, gold, 0, grip / 2), box(0.012, len, w, steel, 0, grip / 2 + len / 2), cyl(0.022, 0.022, 0.03, gold, -grip / 2), tip);
}
export function standInGear(): THREE.Group {
  const g = new THREE.Group();
  g.add(blade('kael_sword', 0.78, 0.05, 0.2), blade('nyra_blade', 0.46, 0.045, 0.13), blade('nyra_knife', 0.16, 0.025, 0.09));
  const limb = (s: number) => { const c = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.3 * s, 0.03), new THREE.Vector3(0, 0.58 * s, -0.08), new THREE.Vector3(0, 0.68 * s, -0.17)]); return new THREE.Mesh(new THREE.TubeGeometry(c, 12, 0.012, 6), wood); };
  g.add(named('kael_bow', limb(1), limb(-1), cyl(0.016, 0.016, 0.14, dark)));
  g.add(named('kael_arrow', (() => { const o = cyl(0.005, 0.005, 0.75, wood, 0.36); return o; })(), (() => { const o = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.05, 6), steel); o.position.y = 0.76; return o; })()));
  g.add(named('bram_hammer', cyl(0.018, 0.018, 0.95, wood, 0.28), box(0.13, 0.13, 0.3, M(0x6d747a, 0.7, 0.5), 0, 0.72, 0), box(0.14, 0.05, 0.2, gold, 0, 0.72, 0)));
  const sh = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 10, 0, Math.PI * 2, 0, 0.62), M(0x57483b, 0.4, 0.6)); sh.rotation.z = -Math.PI / 2; sh.position.x = -0.42; const boss = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), gold); boss.position.x = 0.2;
  g.add(named('bram_shield', sh, boss));
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 1), glow); orb.position.y = 0.86;
  g.add(named('elara_staff', cyl(0.014, 0.018, 1.75, wood, -0.05), orb));
  const lan = named('lantern', cyl(0.05, 0.05, 0.13, amber, -0.17), cyl(0.06, 0.06, 0.02, dark, -0.245), cyl(0.06, 0.03, 0.04, dark, -0.09), (() => { const o = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.006, 6, 14), dark); o.position.y = -0.045; return o; })());
  g.add(lan); const lc = lan.clone(); lc.name = 'lantern_compact'; lc.scale.setScalar(0.8); g.add(lc);
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  return g;
}

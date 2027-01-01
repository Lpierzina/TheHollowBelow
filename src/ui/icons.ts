import type { CompanionId, HeroId } from '../world/entities.ts';

/**
 * Every drawing the interface uses, as original vector art. Marks take the current text colour; `--cut` is the ground
 * they are carved out of, so the same emblem works on dark glass and on parchment.
 */
const CUT = 'var(--cut,#14100c)';
const flip = (p: string, w: number): string => `${p}<g transform="matrix(-1 0 0 1 ${w} 0)">${p}</g>`;
const both = (p: string): string => flip(p, 64);
const cut = (d: string, w = 2): string => `<path d="${d}" fill="none" stroke="${CUT}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const hole = (d: string): string => `<path d="${d}" fill="${CUT}"/>`;
const solid = (d: string): string => `<path d="${d}" fill="currentColor"/>`;
const line = (d: string, w = 2): string => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

// ---- emblems, 64 units ---------------------------------------------------------------------------------------------
const EMBLEMS: Record<HeroId | CompanionId, string> = {
  // a drawn bow, the arrow a thorn branch
  kael: line('M20 10C42 14 50 24 50 32S42 50 20 54', 3.4) + line('M20 10L13 32L20 54', 1.3) + line('M9 32H50', 2.6) + solid('M61 32L49 26.4L52 32L49 37.6Z') + solid('M9 32L4 27H11L15 32L11 37H4Z') + solid('M25 31Q24 23 31 20Q32 28 28 31.4ZM35 33Q34 41 41 44Q42 36 38 32.6Z') + solid('M17 8.4L25 9L20 13ZM17 55.6L25 55L20 51Z'),
  // two curved fangs under a thin moon
  nyra: solid('M32 4A13 13 0 1 0 43.6 23A10.6 10.6 0 1 1 32 4Z') + both(solid('M12 20Q15 38 33 50L30 53.4Q11 42 12 20Z') + line('M27.4 49.4L34.4 42.6', 2.6) + line('M33.6 52L40 58.6', 3.4)),
  // a warhammer standing in front of a tower shield
  bram: `<path d="M32 13Q42 13 50 10Q53 40 32 59Q11 40 14 10Q22 13 32 13Z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>` + solid('M29.6 24H34.4V61H29.6Z') + cut('M27.4 27V60M36.6 27V60', 1.6) + solid('M17 7H40L47 11V20L40 24H17L20 15.5Z') + cut('M24.4 8V23M39.4 8.4V22.8', 1.6),
  // a crescent staff holding a flame
  elara: solid('M30.4 34H33.6V62H30.4Z') + `<path d="M20.4 5A16.6 16.6 0 1 0 43.6 5A14 14.4 0 1 1 20.4 5Z" fill="currentColor"/>` + solid('M32 3.4Q38.4 12 36.6 17.6A4.8 4.8 0 0 1 27.4 17.6Q26 12 32 3.4Z') + line('M27 42H37M28.6 46.4H35.4', 1.8) + line('M12 26L8 28M52 26L56 28M11 15H7M53 15H57', 1.6),
  // wolf, head on: long muzzle, ruff
  fen: both(solid('M32 14L27 15L13 3Q9.4 14 13 23L6.4 31.6L11.6 33L6 41L13 41.6L11.6 49L20 47.4L26 58L32 61Z')) + hole('M15.4 10.6L22.4 17L16.4 21.6Q14.6 16 15.4 10.6ZM48.6 10.6L41.6 17L47.6 21.6Q49.4 16 48.6 10.6Z') + both(hole('M18 29.4L27.6 33.6Q24 37 19.6 34.6Z')) + solid('M22.4 31.6L25 32.8L22.8 34.2ZM41.6 31.6L39 32.8L41.2 34.2Z') + cut('M32 17V27M28 21.5L29.4 27.6M36 21.5L34.6 27.6', 1.5) + cut('M27.4 38L28.6 47.6M36.6 38L35.4 47.6', 1.5) + hole('M27.6 48.4H36.4L33.4 52.4H30.6Z') + cut('M32 52.4V55M26.4 54Q32 57.6 37.6 54', 1.5) + cut('M12.6 38.4L18.4 40M51.4 38.4L45.6 40M17 45.4L21.4 44.6M47 45.4L42.6 44.6', 1.4),
  // panther, head on: low ears, heavy brow and muzzle
  onyx: both(solid('M32 15.6Q26 13.4 21.4 14.8Q17.4 8.4 11 11.2Q8 16.6 11 23Q8.4 29.6 10.4 36.4L8.6 41.6L13.6 43.4Q16 52 22.6 55.6Q26.6 60.4 32 60.4Z')) + both(hole('M13.6 14.6Q16.8 13.6 18.6 17Q15.6 18.6 14 21Q12.6 17.6 13.6 14.6Z')) + both(hole('M14.6 28.4L28.2 35.4Q21.6 39.4 16.4 34.6Z')) + both(`<path d="M20.4 32.4Q23 32.4 24.8 35.4Q21.6 36.4 19.4 34.6Z" fill="currentColor"/>`) + hole('M25.6 43H38.4L35 48.4H29Z') + cut('M32 48.4V52M32 52Q28 56.6 21.4 52.4M32 52Q36 56.6 42.6 52.4', 1.8) + both(cut('M27 37.6L25 43', 1.5)) + cut('M32 20V29M27 21.4L28.6 28M37 21.4L35.4 28', 1.5),
  // badger, head on: three pale stripes
  bristle: both(solid('M32 9Q24 9 19.6 14.4Q16 11 11.4 13.4Q8.6 18.4 12.6 23Q7 32 10.6 41.4L15.4 42.4L14.6 47.4L20.8 47Q25 56.6 32 59.6Z')) + both(hole('M22.6 13.6Q27.6 10.8 28.2 17L27.4 44.4Q26 49.6 23.6 46.4Q15.8 32 22.6 13.6Z')) + both(solid('M22.4 30.6Q24.6 28.6 26 31.4Q24.6 34 22.4 33Z')) + hole('M27 47.6Q32 45 37 47.6Q36 52.6 32 53Q28 52.6 27 47.6Z') + solid('M29.6 48.4H34.4L33 50.4H31Z') + cut('M32 53V56', 1.5) + both(cut('M13.4 17Q15.4 15.8 17 17.6', 1.5)),
  // raven, in profile: heavy bill, shaggy throat
  rune: solid('M62.6 30.8Q57 21.4 45.4 18.4Q40 9.6 29 9.4Q15.4 9.6 10.8 22.6Q8 32 2.4 41L11.6 39.2L6.6 49.4L16.4 46L13.4 57.6L23.4 50.6L25 61.4L31.6 51.4L37 57.4L38.4 47.4L44 49.6L42.6 41.4Q46 38.4 46.4 34.6Q55.6 35 62.6 30.8Z') + `<circle cx="37.4" cy="22" r="3.5" fill="${CUT}"/><circle cx="38.2" cy="21.4" r="1.3" fill="currentColor"/>` + cut('M42.6 28.4Q52 30.6 61.6 30.4', 1.6) + cut('M46.6 20.6L51 23.6M44.4 19.4Q41 27 45.4 34', 1.5) + cut('M15.6 27Q19.4 32 16 38M22 28.4Q26.4 34.4 22.4 42.4M29.6 31Q33.6 37 29.6 45M36.6 35Q38.6 39 36.4 43', 1.8),
};

// ---- item and interface icons, 32 units ----------------------------------------------------------------------------
const I: Record<string, string> = {
  draught: line('M12.6 4.6H19.4M13.6 4.6V11Q7 14.6 7 20.6A9 8 0 0 0 25 20.6Q25 14.6 18.4 11V4.6', 1.8) + solid('M8.8 19.4Q12 17.6 16 19.4T23.2 19.4A7.2 7 0 0 1 8.8 19.4Z') + line('M16 13.6V15.4', 1.4),
  ore: line('M6 21L9.4 11.6L17 7L25 11.4L27 20.4L20 26.4L10 25.6Z', 1.7) + line('M9.4 11.6L15 15.4L17 7M15 15.4L25 11.4M15 15.4L13.6 20.4L20 26.4M13.6 20.4L6 21M27 20.4L20.4 18.4L15 15.4', 1.1),
  crystal: line('M16 3.6L20.6 10.6L18.8 27H13.2L11.4 10.6Z', 1.7) + line('M11.4 10.6H20.6M16 3.6V27', 1) + line('M10.8 15.6L6.4 19.4L9.4 27H13.2M21 15L25.4 17.6L23.4 27H18.8', 1.5),
  gear: `<circle cx="16" cy="16" r="7.2" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="16" cy="16" r="2.6" fill="none" stroke="currentColor" stroke-width="1.5"/>` + line('M16 5V8.4M16 23.6V27M5 16H8.4M23.6 16H27M8.2 8.2L10.7 10.7M21.3 21.3L23.8 23.8M23.8 8.2L21.3 10.7M10.7 21.3L8.2 23.8', 3),
  wood: line('M9 8.4Q7 16 9.6 24.4M23 8.4Q25.4 16 22.4 24.4', 1.7) + `<ellipse cx="16" cy="8.4" rx="7" ry="3.4" fill="none" stroke="currentColor" stroke-width="1.7"/><ellipse cx="16" cy="8.4" rx="3" ry="1.3" fill="none" stroke="currentColor" stroke-width="1.1"/>` + line('M9.6 24.4Q16 28.6 22.4 24.4', 1.7) + line('M13.4 14Q12.4 18 13.8 23.6M18.6 15.4Q19.6 19 18.2 24', 1.1),
  tag: line('M10 11L16 5.4L22 11V26.4H10Z', 1.7) + `<circle cx="16" cy="11.4" r="1.7" fill="none" stroke="currentColor" stroke-width="1.4"/>` + line('M13 16.4H19M13 19.4H19M13 22.4H16.6', 1.2) + line('M16 9.6Q18 2.6 24.6 4.4', 1.2),
  moon: `<circle cx="16" cy="16" r="11.4" fill="none" stroke="currentColor" stroke-width="1.4"/>` + solid('M18.4 8A8.2 8.2 0 1 0 23.4 19.4A7 7 0 0 1 18.4 8Z'),
  sun: `<circle cx="16" cy="16" r="11.4" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="16" cy="16" r="3.8" fill="currentColor"/>` + line('M16 7.4V9.6M16 22.4V24.6M7.4 16H9.6M22.4 16H24.6M9.9 9.9L11.5 11.5M20.5 20.5L22.1 22.1M22.1 9.9L20.5 11.5M11.5 20.5L9.9 22.1', 1.7),
  star: `<circle cx="16" cy="16" r="11.4" fill="none" stroke="currentColor" stroke-width="1.4"/>` + solid('M16 6.6L17.9 14.1L25.4 16L17.9 17.9L16 25.4L14.1 17.9L6.6 16L14.1 14.1Z'),
  paw: solid('M16 15.4Q21.4 16 22.8 21.4Q22.8 26 18.8 25.4Q16 24.4 13.2 25.4Q9.2 26 9.2 21.4Q10.6 16 16 15.4Z') + `<ellipse cx="8.2" cy="14.6" rx="2.1" ry="3" transform="rotate(-24 8.2 14.6)" fill="currentColor"/><ellipse cx="13" cy="9.6" rx="2.1" ry="3.2" transform="rotate(-8 13 9.6)" fill="currentColor"/><ellipse cx="19" cy="9.6" rx="2.1" ry="3.2" transform="rotate(8 19 9.6)" fill="currentColor"/><ellipse cx="23.8" cy="14.6" rx="2.1" ry="3" transform="rotate(24 23.8 14.6)" fill="currentColor"/>`,
  heart: line('M16 5L25 11.4V20.6L16 27L7 20.6V11.4Z', 1.7) + line('M16 5V10M25 11.4L20.8 13.4M25 20.6L20.8 18.6M16 27V22M7 20.6L11.2 18.6M7 11.4L11.2 13.4', 1.2) + solid('M16 11L20.4 16L16 21L11.6 16Z'),
  key: `<circle cx="10.6" cy="10.6" r="4.9" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="10.6" cy="10.6" r="1.4" fill="currentColor"/>` + line('M14.2 14.2L26 26M20.6 20.6L24 17.2M23.8 23.8L26.8 20.8', 1.9),
  belt: line('M3.6 13.4Q16 18.6 28.4 13.4V20.6Q16 25.8 3.6 20.6Z', 1.7) + solid('M16 11.6L21.6 14.8V22.2L16 25.6L10.4 22.2V14.8Z') + line('M6.6 16.4V19.4M25.4 16.4V19.4', 1.6),
  mantle: line('M12 5.6Q16 9 20 5.6L26.4 10Q24.6 18 26.8 26.4Q16 29.4 5.2 26.4Q7.4 18 5.6 10Z', 1.7) + line('M16 8V27.6M11 14Q10 20 11 26.6M21 14Q22 20 21 26.6', 1.1) + `<circle cx="16" cy="9.6" r="2" fill="currentColor"/>`,
  weapon: line('M25.6 5L13 18.4M27 6.4L14.6 19.4', 1.6) + line('M25.6 5L27.6 4.4L27 6.4', 1.6) + line('M9.4 16.4L16.4 23.2', 2.2) + line('M12 20L6 26', 2.6) + `<circle cx="5.4" cy="26.6" r="1.8" fill="currentColor"/>`,
  knives: line('M9 5L20.4 18.6M10.8 4.6L21.8 17.4M23 5L11.6 18.6M21.2 4.6L10.2 17.4', 1.5) + line('M17.6 21.6L24 16.4M14.4 21.6L8 16.4', 2) + line('M21.6 20L25 25.4M10.4 20L7 25.4', 2.5),
  maul: line('M8.4 5.6H20.6L25.4 8V14L20.6 16.4H8.4V5.6ZM12 5.6V16.4M20.6 5.6V16.4', 1.7) + line('M16.2 17V27.4', 2.8),
  staff: line('M11.6 5A7 7 0 1 0 20.4 5A5.8 6 0 1 1 11.6 5Z', 1.5) + solid('M16 4.4Q18.8 8 18 10.4A2.1 2.1 0 0 1 14 10.4Q13.2 8 16 4.4Z') + line('M16 17.4V28.4', 2.4) + line('M13.4 21H18.6', 1.4),
  feather: line('M7 26L12 20.4Q9.6 11 17.4 6.6Q22 4.4 26 4.6Q26.6 13 21 18Q16.8 21.6 12 20.4ZM12 20.4L22 9.4', 1.7) + line('M15.4 16.6L21.4 16M13.6 14.4L14.4 9.6', 1.2),
  claw: line('M9.4 5.6Q8.4 15 12 25.4M16 4.6Q15.6 15 18 26.6M22.6 5.6Q23.6 14 24.4 24.4', 2.2),
  moves: line('M6.4 25.6L17.6 14.4M17.6 14.4L25.6 6.4L23 13.4L19.6 16.4M9 17.6L14.4 23M7 23.4L8.6 25', 1.7) + line('M13.4 5A12.4 12.4 0 0 0 5.6 12.6M27 18.6A12.4 12.4 0 0 1 19.6 26.4', 1.5),
  pilgrim: line('M9.4 26.6L10.4 10.6Q11 5 16 5T21.6 10.6L22.6 26.6ZM5.6 26.6H26.4', 1.7) + `<circle cx="16" cy="12" r="2.6" fill="none" stroke="currentColor" stroke-width="1.5"/>` + line('M16 16.6V22.6M13 19.4H19', 1.5),
  level: line('M16 5L19 12.4L27 13L21 18.2L23 26L16 21.8L9 26L11 18.2L5 13L13 12.4Z', 1.7),
  waylight: line('M11.4 27H20.6M13 27L14 17.4H18L19 27M10.4 17.4H21.6', 1.7) + solid('M16 4.4Q21 10 19.6 13.6A3.8 3.8 0 0 1 12.4 13.6Q11 10 16 4.4Z'),
  stay: line('M16 6V16M16 16L8 24M16 16L24 24M8 24H24', 1.7) + `<circle cx="16" cy="6" r="2.2" fill="currentColor"/>`,
  follow: line('M5 23Q12 21.4 14 15T25.4 8', 1.7) + line('M20 6.4L26 8L22.6 13', 1.7) + `<circle cx="5.6" cy="23" r="2.2" fill="currentColor"/>`,
  lantern: line('M11 11.4H21L22.4 25H9.6ZM12 11.4Q12 6.6 16 6.6T20 11.4M16 6.6V3.6M9 27.6H23', 1.7) + solid('M16 14Q18.8 17.6 18 20A2.2 2.2 0 0 1 14 20Q13.2 17.6 16 14Z'),
  lantern_off: line('M11 11.4H21L22.4 25H9.6ZM12 11.4Q12 6.6 16 6.6T20 11.4M16 6.6V3.6M9 27.6H23M13.4 14V22.6M16 14V22.6M18.6 14V22.6', 1.7),
  call: line('M7 13V19M7 13L15 8.6V23.4L7 19M19 12.6Q21 16 19 19.4M22.4 9.6Q26 16 22.4 22.4', 1.8),
  eye: line('M4.6 16Q16 5.4 27.4 16Q16 26.6 4.6 16Z', 1.7) + `<circle cx="16" cy="16" r="3.6" fill="currentColor"/>`,
  focus: solid('M16 5L22 16L16 27L10 16Z'),
  save: line('M16 27V15M16 15Q10 14 9.6 8Q15 8.4 16 13Q17 8.4 22.4 8Q22 14 16 15', 1.7) + line('M8 27H24', 1.7),
  book: line('M16 8.6Q11 5.4 5 6.6V24Q11 22.8 16 26Q21 22.8 27 24V6.6Q21 5.4 16 8.6ZM16 8.6V26', 1.7) + line('M8.4 11Q11 10.8 13 11.8M8.4 15Q11 14.8 13 15.8M19 11.8Q21 10.8 23.6 11M19 15.8Q21 14.8 23.6 15', 1.1),
  scroll: line('M9 6H22.4Q20.4 8 21 11V24Q21 27 24 27H11Q8.4 26.6 9 23Z', 1.7) + line('M12 11.4H18M12 15.4H18M12 19.4H16.4', 1.2) + line('M9 6Q5.6 6.6 6 10H9', 1.5),
  pack: line('M9.4 13Q9.4 6.6 16 6.6T22.6 13L24.4 26H7.6ZM12.6 6.8Q12.6 3.8 16 3.8T19.4 6.8', 1.7) + line('M11.4 17.6H20.6V26M11.4 17.6V26M14.4 20.4H17.6', 1.4),
  anvil: line('M4.6 9.6H25.4Q25 14 19.6 15.4L20.4 20.4H24V25H8.6V20.4H12L12.6 15.4Q6.4 15 4.6 9.6Z', 1.7),
  kettle: line('M8 13H24L22.6 24.4Q16 27.6 9.4 24.4ZM11 13Q11 5 16 5T21 13M24 15L28 12.4', 1.7) + line('M12.6 17.6Q14.6 19.4 16.4 17.6T20 17.6', 1.3),
  tick: line('M7 17L13.4 23.4L25.4 8.8', 2.4), cross: line('M9 9L23 23M23 9L9 23', 2.2), trash: line('M8.4 10H23.6L22.4 26.4H9.6ZM6.4 10H25.6M13 10V6.4H19V10M13.6 14.4V22M18.4 14.4V22', 1.6), plus: line('M16 7V25M7 16H25', 2), minus: line('M7 16H25', 2),
  door: line('M8.6 27V12Q8.6 5 16 5T23.4 12V27M5.6 27H26.4', 1.7) + line('M12.6 27V14M16 27V13M19.4 27V14M8.6 18H23.4', 1.3), lift: line('M8 10H24V25H8ZM16 4V10M11 25V28M21 25V28', 1.7) + line('M13 15.4L16 12.6L19 15.4M13 19.6L16 22.4L19 19.6', 1.5),
  skull: line('M8 15.4Q8 6 16 6T24 15.4Q24 19.4 21 20.6V25.4H11V20.6Q8 19.4 8 15.4Z', 1.7) + `<circle cx="12.8" cy="15.4" r="2.1" fill="currentColor"/><circle cx="19.2" cy="15.4" r="2.1" fill="currentColor"/>`,
  person: `<circle cx="16" cy="9.4" r="4" fill="none" stroke="currentColor" stroke-width="1.7"/>` + line('M8 27Q8 16.6 16 16.6T24 27', 1.7), hammer: line('M6.4 8H19L23.6 10.4V14H6.4ZM13 14V27', 1.8), clock: `<circle cx="16" cy="16" r="10.4" fill="none" stroke="currentColor" stroke-width="1.7"/>` + line('M16 9.4V16L20.6 18.8', 1.7), flag: line('M9 28V5M9 6Q15 3.4 19 6.4T26 6V16Q22 18.4 18 16T9 16.4', 1.7),
  pin: line('M16 28Q7 18.6 7 12.6A9 9 0 0 1 25 12.6Q25 18.6 16 28Z', 1.7) + `<circle cx="16" cy="12.6" r="3" fill="currentColor"/>`, search: `<circle cx="14" cy="14" r="7.4" fill="none" stroke="currentColor" stroke-width="1.8"/>` + line('M19.6 19.6L26 26', 2.4), fall: line('M16 5V22M9.6 16L16 22.6L22.4 16M7 27H25', 1.8), secret: line('M16 4.6L19 13L27.4 16L19 19L16 27.4L13 19L4.6 16L13 13Z', 1.7),
};
export type IconId = keyof typeof I | string;
const svg = (body: string, box: number, cls: string): string => `<svg class="${cls}" viewBox="0 0 ${box} ${box}" aria-hidden="true" focusable="false">${body}</svg>`;
export const icon = (id: IconId, cls = 'ic'): string => svg(I[id] ?? I.focus, 32, cls);
/** Each adventurer's weapon has its own drawing. */
export const weaponIcon = (h: HeroId): string => ({ kael: 'weapon', nyra: 'knives', bram: 'maul', elara: 'staff' })[h];
export const hasIcon = (id: string): boolean => id in I;
export const emblem = (id: HeroId | CompanionId, cls = 'em'): string => svg(EMBLEMS[id], 64, cls);
export const ICON_IDS = Object.keys(I), EMBLEM_IDS = Object.keys(EMBLEMS) as (HeroId | CompanionId)[];

/** The seal: two hands of stone petals that only close around a light together. Also the game's mark. */
export function sealMark(cls = 'seal'): string {
  const petals: string[] = []; for (let i = 0; i < 16; i++) { const a = i * 22.5; petals.push(`<path class="${i < 8 ? 'pa' : 'pb'}" transform="rotate(${a + 11.25} 60 60)" d="M60 8.6Q66.6 15 65.4 26.4L60 31.4L54.6 26.4Q53.4 15 60 8.6Z" fill="none" stroke="currentColor" stroke-width="1.5"/>`); }
  return `<svg class="${cls}" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="55.4" fill="none" stroke="currentColor" stroke-width="1"/><circle cx="60" cy="60" r="52.6" fill="none" stroke="currentColor" stroke-width=".5"/>${petals.join('')}<circle cx="60" cy="60" r="25.6" fill="none" stroke="currentColor" stroke-width="1"/><path d="M54 45A15.6 15.6 0 1 0 54 75A19 19 0 0 1 54 45Z" fill="currentColor"/><path d="M66 45A15.6 15.6 0 1 1 66 75A19 19 0 0 0 66 45Z" fill="currentColor"/><path class="fl" d="M60 47.6Q66.6 56.4 65 62.6A5.2 5.2 0 0 1 55 62.6Q53.4 56.4 60 47.6Z" fill="currentColor"/></svg>`;
}
/** Long rule with a lozenge, used under headings. */
export const rule = (cls = 'rule'): string => `<svg class="${cls}" viewBox="0 0 400 12" preserveAspectRatio="none" aria-hidden="true"><path d="M0 6H400" stroke="currentColor" stroke-width="1" vector-effect="non-scaling-stroke"/></svg>`;

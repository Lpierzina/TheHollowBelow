/** Hear and measure the engine by itself: `npx vite --port 5191`, then /tools/audio/audition.html. browser.cjs drives the same page. */
import { AudioEngine, type AudioFrame } from '../../src/audio/engine.ts';
import { Bank } from '../../src/audio/bank.ts';
import { MOODS } from '../../src/audio/tables.ts';

const BASE = '/assets/audio/', from = (base: string) => async (n: string): Promise<ArrayBuffer> => { const r = await fetch(base + n); if (!r.ok) throw new Error(`${n}: ${r.status}`); return r.arrayBuffer(); }, read = from(BASE), q = <T extends HTMLElement>(s: string): T => document.querySelector<T>(s)!;
const TAP = `registerProcessor('tap',class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(4096);this.n=0}process(i){const a=i[0]?.[0],c=i[0]?.[1]??a;for(let k=0;k<128;k++){this.b[this.n++]=a?a[k]:0;this.b[this.n++]=c?c[k]:0}if(this.n>=4096){this.port.postMessage(this.b);this.b=new Float32Array(4096);this.n=0}return true}})`;
interface Seen { rms: number; peak: number; nan: number; n: number; step: number }
/** Everything that reaches the speakers, interleaved, since the last take. */
let blocks: Float32Array[] = []; const connect = AudioNode.prototype.connect as (this: AudioNode, ...a: unknown[]) => unknown; let taps = 0;
AudioNode.prototype.connect = function (this: AudioNode, ...a: unknown[]): never {
  if (a[0] instanceof AudioDestinationNode && this.context instanceof AudioContext && !(this instanceof AudioWorkletNode)) { const c = this.context, url = URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' })); void c.audioWorklet.addModule(url).then(() => { const t = new AudioWorkletNode(c, 'tap', { outputChannelCount: [2] }); t.port.onmessage = (e: MessageEvent<Float32Array>) => { blocks.push(e.data); if (blocks.length > 3000) blocks.shift(); }; connect.call(this, t); connect.call(t, c.destination); taps++; }).catch(() => undefined); } // a context closed at once never gets its tap
  return connect.apply(this, a) as never;
} as typeof AudioNode.prototype.connect;
function take(): Seen { let s = 0, p = 0, nan = 0, n = 0, step = 0, l = 0; for (const b of blocks) for (let i = 0; i < b.length; i++) { const v = b[i]; if (!Number.isFinite(v)) nan++; else { s += v * v; p = Math.max(p, Math.abs(v)); if (!(i & 1)) { if (n) step = Math.max(step, Math.abs(v - l)); l = v; } } n++; } blocks = []; return { rms: n ? 10 * Math.log10(s / n + 1e-12) : -120, peak: p, nan, n: n / 2, step }; }

const frame: AudioFrame = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: -1, region: '', scene: 'play', combat: 0, boss: 0, cine: '', sensing: false, lowHp: 0, flying: 0, loops: [] };
let e = new AudioEngine(read), prev = performance.now(), max = 0; const voices = (): number => { const s = e.stats(); return s.shots + s.loops + s.beds; };
const run = (t: number): void => { e.update(Math.min(0.1, (t - prev) / 1000), frame); prev = t; max = Math.max(max, voices()); const s = e.stats(); q('#s').textContent = `${s.state}  voices ${s.shots}+${s.loops}+${s.beds} (most ${max})  music ${s.music.join(', ') || 'none'}  companion ${s.companion || 'unknown'}`; requestAnimationFrame(run); };

/** Renders every loop across its seam exactly as the engine sets it up, and checks every cut of every one-shot, in this browser's own decoder. */
async function seams(): Promise<{ shift: Record<string, number>; loops: Record<string, [number, number]>; edges: Record<string, number>; frames: number }> {
  const b = new Bank(read); await b.open(); const m = b.man!; await b.fetch(Object.keys(m.files).filter((k) => m.files[k].kind !== 'music' && m.files[k].kind !== 'sting'), true); const loops: Record<string, [number, number]> = {}, edges: Record<string, number> = {}, shift: Record<string, number> = {}; let frames = 0;
  const tracks = Object.entries(m.music).filter(([, t]) => t.loop); for (const [id, d] of [...Object.entries(m.loops), ...Object.entries(m.beds), ...tracks]) {
    if (tracks.some(([k]) => k === id)) { await b.fetch([d.f], true); } const buf = b.get(d.f); if (!buf) { loops[id] = [9, 0]; continue; } const s = d.s + b.shift(d.f), len = d.e - d.s, c = new OfflineAudioContext(1, Math.round(48000 * 0.4), 48000), n = c.createBufferSource(); n.buffer = buf; n.loop = true; n.loopStart = s; n.loopEnd = s + len; n.connect(c.destination); n.start(0, s + len - 0.2);
    const y = (await c.startRendering()).getChannelData(0), at = Math.round(0.2 * 48000); let seam = 0, near = 0; for (let i = 1; i < y.length; i++) { const j = Math.abs(y[i] - y[i - 1]); if (Math.abs(i - at) < 4) seam = Math.max(seam, j); else near = Math.max(near, j); } loops[id] = [seam, near];
  }
  for (const [id, d] of Object.entries(m.sfx)) { const buf = b.get(d.f); if (!buf) { edges[id] = 9; continue; } shift[d.f] = b.shift(d.f); const y = buf.getChannelData(0), r = buf.sampleRate; let w = 0; for (const [s, t] of d.v) { const a = Math.round((s + shift[d.f]) * r), z = Math.round((s + shift[d.f] + t) * r); frames += z - a; for (let i = 0; i < 8; i++) w = Math.max(w, Math.abs(y[a + i]), Math.abs(y[z - 1 - i])); } edges[id] = w; }
  b.dispose(); return { shift, loops, edges, frames };
}

const api = { frame, take, seams, voices, most: () => { const m = max; max = 0; return m; }, engine: () => e, stats: () => e.stats(), taps: () => taps, blocks: () => blocks, manifest: async () => (await fetch(BASE + 'manifest.json')).json(), fresh: async (base: string) => { e.dispose(); e = new AudioEngine(from(base)); await e.load(); await e.unlock(); }, Engine: AudioEngine };
export type Api = typeof api; (window as unknown as { audition: Api }).audition = api;

await e.load((f) => { q('#s').textContent = `loading ${(f * 100).toFixed(0)}%`; }); addEventListener('pointerdown', () => { void e.unlock(); }, { capture: true }); q('#s').textContent = 'ready: click anything'; requestAnimationFrame(run);
const man = await api.manifest() as { sfx: Record<string, { f: string }>; stingers: Record<string, unknown>; loops: Record<string, unknown> }, ui = q('#ui');
const row = (title: string): HTMLElement => { const h = document.createElement('h2'); h.textContent = title; const d = document.createElement('div'); ui.append(h, d); return d; }, button = (d: HTMLElement, t: string, fn: (b: HTMLButtonElement) => void): void => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => fn(b); d.append(b); };
const R = row('Place'); for (const r of ['', ...Object.keys(MOODS)]) button(R, r || 'nowhere', (b) => { frame.region = r; R.querySelectorAll('.on').forEach((x) => x.classList.remove('on')); b.classList.add('on'); });
const S = row('State'); for (const s of ['menu', 'select', 'play', 'pause', 'ending'] as const) button(S, s, () => { frame.scene = s; }); for (const [t, fn] of [['combat', () => { frame.combat = frame.combat ? 0 : 1; }], ['boss phase', () => { frame.boss = (frame.boss + 1) % 4; }], ['sensing', () => { frame.sensing = !frame.sensing; }], ['low health', () => { frame.lowHp = frame.lowHp ? 0 : 0.8; }], ['flying', () => { frame.flying = frame.flying ? 0 : 1; }]] as const) button(S, t, (b) => { fn(); b.classList.toggle('on'); });
for (const c of ['intro', 'chasm', 'origin', 'warden_wake', 'warden_fall', 'seal']) button(S, 'cinematic ' + c, () => { frame.cine = c; setTimeout(() => { frame.cine = ''; }, 3000); });
const L = row('Loops, 4 m to the right'); for (const id of Object.keys(man.loops)) button(L, id, (b) => { const i = frame.loops.findIndex((l) => l.id === id); if (i >= 0) frame.loops.splice(i, 1); else frame.loops.push({ id, x: 4, y: 0, z: -3, vol: 1 }); b.classList.toggle('on'); });
const T = row('Stingers'); for (const id of Object.keys(man.stingers)) button(T, id, () => e.stinger(id as 'quest'));
for (const f of [...new Set(Object.values(man.sfx).map((v) => v.f))]) { const d = row(f); for (const id of Object.keys(man.sfx).filter((k) => man.sfx[k].f === f)) button(d, id, () => { if (id.startsWith('ui_')) e.ui(id.slice(3) as 'move'); else e.sfx(id, { x: 0, y: 0, z: -4 }); }); }

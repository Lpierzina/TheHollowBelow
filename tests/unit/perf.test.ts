import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { limit, summary } from '../../src/app/perf.ts';
import { cardName, GpuTimer } from '../../src/render/gpu_timer.ts';
const { createGpuMonitor, parseSmi, readAmd } = createRequire(import.meta.url)('../../electron/gpu.cjs');

describe('the numbers behind F3', () => {
  it('sum up frame times', () => { const a = new Float32Array(200).fill(10); a[7] = 50; a[8] = 30; const s = summary(a); expect(s.avg).toBeCloseTo(10.3); expect(s.low).toBeCloseTo(40); expect(s.worst).toBe(50); expect(summary([])).toEqual({ avg: 0, low: 0, worst: 0 }); });
  it('name what holds the frame rate back', () => {
    expect(limit(25, 6, 24, 0)).toBe('the graphics card'); expect(limit(25, 23, 9, 0)).toBe('the processor'); expect(limit(16.7, 4, 6, 0)).toBe('the screen'); expect(limit(33.3, 4, 6, 30)).toContain('30 fps'); expect(limit(30, 4, null, 0)).toBe('probably the graphics card');
  });
  it('call the card what it is called', () => {
    expect(cardName('ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 (0x00002484) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('GeForce RTX 3070'); expect(cardName('ANGLE (AMD, AMD Radeon RX 6700 XT (0x000073DF) Direct3D11 vs_5_0 ps_5_0, D3D11)')).toBe('Radeon RX 6700 XT');
    expect(cardName('ANGLE (Intel, Mesa Intel(R) UHD Graphics 620 (KBL GT2), OpenGL 4.6)')).toContain('UHD Graphics 620'); expect(cardName('ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)')).toBe('Apple M2'); expect(cardName('')).toBe('unknown');
  });
});
it('the time the card needs comes in late, one question per frame, and is dropped after a change of clock', () => {
  const done = new Map<object, number>(); let live: object | null = null, spoilt = false, made = 0; const gl = { QUERY_RESULT_AVAILABLE: 1, QUERY_RESULT: 2, getExtension: () => ({ TIME_ELAPSED_EXT: 3, GPU_DISJOINT_EXT: 4 }), createQuery: () => ({ id: made++ }), beginQuery: (_t: number, q: object) => { expect(live).toBeNull(); live = q; done.delete(q); }, endQuery: () => { live = null; }, getParameter: () => spoilt, getQueryParameter: (q: object, w: number) => (w === 1 ? done.has(q) : done.get(q)) };
  const t = new GpuTimer(gl as unknown as WebGL2RenderingContext), asked: object[] = []; expect(t.available).toBe(true); for (let i = 0; i < 9; i++) { t.begin(); if (live) asked.push(live); t.end(); } expect(asked.length).toBe(5); expect(t.read()).toBeNull();
  done.set(asked[0], 6e6); done.set(asked[1], 7.5e6); expect(t.read()).toBe(7.5); expect(t.read()).toBeNull(); spoilt = true; done.set(asked[2], 9e6); expect(t.read()).toBeNull(); spoilt = false; t.begin(); expect(live).not.toBeNull(); t.end(); expect(made).toBe(5);
  const none = new GpuTimer({ getExtension: () => null } as unknown as WebGL2RenderingContext); none.begin(); none.end(); expect(none.available).toBe(false); expect(none.read()).toBeNull();
});
describe('the card\'s own sensors', () => {
  const LINE = 'NVIDIA GeForce RTX 3070, 99, 73, 214.52, 1905, 3120, 8192\n';
  it('are read from nvidia-smi', () => { expect(parseSmi(LINE)).toEqual({ name: 'GeForce RTX 3070', load: 99, temp: 73, power: 214.52, clock: 1905, memUsed: 3120, memTotal: 8192 }); expect(parseSmi('NVIDIA T500, 5, 40, [N/A], 300, 10, 4096')).toEqual({ name: 'T500', load: 5, temp: 40, clock: 300, memUsed: 10, memTotal: 4096 }); for (const t of ['', 'No devices were found', 'a,b']) expect(parseSmi(t)).toBeNull(); });
  it('are asked for once at a time, and a missing tool is given up on', async () => {
    let n = 0; const ok = createGpuMonitor({ platform: 'win32', env: {}, run: (_f: string, _a: string[], _o: object, cb: (e: unknown, out: string) => void) => { n++; setTimeout(() => cb(null, LINE), 5); } }), [a, b] = await Promise.all([ok(), ok()]); expect(a.temp).toBe(73); expect(b).toEqual(a); expect(n).toBe(1); await ok(); expect(n).toBe(2);
    let m = 0; const no = createGpuMonitor({ platform: 'win32', env: {}, run: (_f: string, _a: string[], _o: object, cb: (e: unknown) => void) => { m++; cb(Object.assign(new Error('no'), { code: 'ENOENT' })); } }); expect(await no()).toBeNull(); expect(await no()).toBeNull(); expect(m).toBe(2);
  });
  it('are read from files for AMD on Linux', () => {
    const d = mkdtempSync(path.join(os.tmpdir(), 'hb-')), c = path.join(d, 'card0', 'device'), h = path.join(c, 'hwmon', 'hwmon3'); mkdirSync(h, { recursive: true }); mkdirSync(path.join(d, 'card0-DP-1')); for (const [f, v] of [[path.join(c, 'gpu_busy_percent'), '87'], [path.join(c, 'mem_info_vram_used'), String(512 * 1048576)], [path.join(h, 'temp1_input'), '65000'], [path.join(h, 'power1_average'), '14000000'], [path.join(h, 'freq1_input'), '1600000000']]) writeFileSync(f, v + '\n');
    expect(readAmd(d)).toEqual({ load: 87, temp: 65, power: 14, clock: 1600, memUsed: 512 }); expect(readAmd(path.join(d, 'nowhere'))).toBeNull(); rmSync(d, { recursive: true });
  });
});

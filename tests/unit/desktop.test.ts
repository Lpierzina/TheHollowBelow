/** The desktop shell's own parts, tried without Electron: files for saves, the window's place, the game's address and Steam. */
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
const load = createRequire(import.meta.url), { createFiles, readWindow } = load('../../electron/files.cjs'), { serve } = load('../../electron/serve.cjs'), { createSteam, appIdFrom, libFile } = load('../../electron/steam.cjs');
let dir = ''; beforeEach(() => { dir = mkdtempSync(path.join(os.tmpdir(), 'hb-')); }); afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

describe('saves on disk', () => {
  it('come back as written, one file each, and leave nothing half-written behind', async () => {
    const f = createFiles(path.join(dir, 'saves')); expect(await f.read('slot1')).toBeNull(); await Promise.all(Array.from({ length: 20 }, (_, i) => f.write('slot1', `{"n":${i}}`))); await f.write('slot1.bak', 'é✓'); await f.write('settings', '{}');
    expect(await f.read('slot1')).toBe('{"n":19}'); expect(await f.read('slot1.bak')).toBe('é✓'); expect(readdirSync(path.join(dir, 'saves')).sort()).toEqual(['settings.json', 'slot1.bak.json', 'slot1.json']); await f.remove('slot1'); await f.remove('slot1'); expect(await f.read('slot1')).toBeNull();
  });
  it('cannot be used to reach other files', () => { const f = createFiles(dir); for (const k of ['../x', 'a/b', 'a\\b', '', '.', '..', 'slot1.json', 'x'.repeat(60), null, 5]) { expect(() => f.read(k)).toThrow(); expect(() => f.write(k, 'x')).toThrow(); expect(() => f.remove(k)).toThrow(); } expect(() => f.write('slot1', { a: 1 })).toThrow(); });
});
describe('the window', () => {
  const S = [{ x: 0, y: 0, width: 1920, height: 1040 }], put = (d: unknown) => { const p = path.join(dir, 'w.json'); writeFileSync(p, typeof d === 'string' ? d : JSON.stringify(d)); return p; };
  it('fills the screen the first time, and afterwards opens where it was', () => {
    expect(readWindow(path.join(dir, 'none.json'), S)).toEqual({ bounds: {}, maximized: false, fullscreen: true }); expect(readWindow(put('{broken'), S).fullscreen).toBe(true);
    expect(readWindow(put({ bounds: { x: 50, y: 40, width: 1300, height: 800 }, maximized: false, fullscreen: false }), S)).toEqual({ bounds: { x: 50, y: 40, width: 1300, height: 800 }, maximized: false, fullscreen: false });
  });
  it('does not open on a screen that is no longer there', () => { expect(readWindow(put({ bounds: { x: 2500, y: 40, width: 1300, height: 800 } }), S).bounds).toEqual({}); expect(readWindow(put({ bounds: { x: 'a' } }), S).bounds).toEqual({}); });
});
describe('the game\'s own address', () => {
  it('hands out the build and nothing else', async () => {
    writeFileSync(path.join(dir, 'secret.txt'), 'no'); const root = path.join(dir, 'dist'); load('node:fs').mkdirSync(path.join(root, 'assets'), { recursive: true }); writeFileSync(path.join(root, 'index.html'), '<p>'); writeFileSync(path.join(root, 'assets/a.js'), '1'); const get = (u: string): Promise<Response> => serve(root)({ url: `app://hollowbound${u}` });
    const r = await get('/'); expect(r.status).toBe(200); expect(r.headers.get('content-type')).toContain('text/html'); expect(r.headers.get('content-security-policy')).toContain("default-src 'self'"); expect((await get('/assets/a.js')).headers.get('content-type')).toContain('javascript');
    for (const u of ['/nothing', '/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/assets/..%2f..%2fsecret.txt', '/%00', '/%']) expect((await get(u)).status, u).toBeGreaterThanOrEqual(400);
  });
});
describe('Steam', () => {
  const fake = (over = {}) => { const did: string[] = [], s = { setSdkPath() {}, init: () => true, runCallbacks() {}, shutdown: () => did.push('off'), restartAppIfNecessary: () => false, achievements: { unlockAchievement: async (id: string) => did.push(id) }, overlay: { onGameOverlayActivated: (f: (e: { active: boolean }) => void) => f({ active: true }) }, ...over }; return { did, lib: { default: { getInstance: () => s } } }; };
  const make = (o: object) => createSteam({ appId: 480, sdkDirs: ['/sdk'], release: false, log() {}, exists: () => true, env: {}, ...o });
  it('is not needed', () => { for (const o of [{ appId: 0 }, { exists: () => false }, { load: () => { throw new Error('no native part'); } }, { load: () => fake({ init: () => false }).lib }]) { const s = make(o); expect(s.start()).toBe(false); expect(s.available()).toBe(false); s.unlockAchievement('ACH_X'); s.onOverlay(() => {}); s.shutdown(); } });
  it('gets the achievements when it is there', async () => { const f = fake(), s = make({ load: () => f.lib, env: { SteamDeck: '1' } }); expect(s.start()).toBe(true); expect(s.info()).toEqual({ steam: true, deck: true }); s.unlockAchievement('ACH_FIRST_SEAL'); s.unlockAchievement('bad id'); let open = false; s.onOverlay((x: boolean) => { open = x; }); expect(open).toBe(true); s.shutdown(); expect(f.did).toEqual(['ACH_FIRST_SEAL', 'off']); });
  it('starts a released game again through Steam', () => { expect(make({ appId: 1234, release: true, load: () => fake({ restartAppIfNecessary: () => true }).lib }).start()).toBe('restart'); });
  it('finds the App ID', () => { expect(appIdFrom({}, 0)).toBe(0); expect(appIdFrom({ STEAM_APP_ID: '480' }, 7)).toBe(480); expect(appIdFrom({ SteamAppId: '9', STEAM_APP_ID: '480' }, 7)).toBe(9); expect(appIdFrom({ STEAM_APP_ID: 'x' }, 7)).toBe(7); expect(libFile('win32')).toContain('steam_api64.dll'); });
});
it('the shell and the game agree on what crosses the bridge', () => { const pre = readFileSync(new URL('../../electron/preload.cjs', import.meta.url), 'utf8'), ids = readFileSync(new URL('../../src/platform/platform.ts', import.meta.url), 'utf8'); for (const k of ['storage', 'achievements', 'quit', 'setFullscreen', 'isFullscreen', 'onPause', 'version']) { expect(pre).toMatch(new RegExp(`\\b${k}:`)); expect(ids).toMatch(new RegExp(`\\b${k}\\?`)); } });

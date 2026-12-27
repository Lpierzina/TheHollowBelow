/**
 * Everything the game asks of the machine it runs on. The browser version lives here; a desktop shell supplies its own by
 * exposing `window.hollowboundHost` before the game starts (electron/preload.cjs, docs/DESKTOP.md). Gameplay code never touches either.
 */
export interface SaveStorage { read(key: string): Promise<string | null>; write(key: string, text: string): Promise<void>; remove(key: string): Promise<void> }
export interface Achievements { unlock(id: string): void; unlocked(): string[] }
export interface CloudSaves { readonly available: boolean; sync(): Promise<void> }
export interface Display { readonly fullscreen: boolean; setFullscreen(on: boolean): Promise<void>; readonly canQuit: boolean; quit(): void }
/** What the graphics card says about itself: load in percent, degrees Celsius, watts, megahertz, megabytes. Cards leave out what they do not measure. */
export interface GpuReading { name?: string; load?: number; temp?: number; power?: number; clock?: number; memUsed?: number; memTotal?: number }
export interface Platform { readonly name: 'browser' | 'desktop'; readonly storage: SaveStorage; readonly achievements: Achievements; readonly cloud: CloudSaves; readonly display: Display; /** False when saves will not outlive the page. */ persistent: boolean; /** Shown in a corner of the title, so a report can name the build. */ readonly version: string; /** The machine asks for a pause: another window came to the front, or it is about to sleep. */ onPause(f: () => void): void; /** Sensors of the graphics card; a browser has none. */ readonly gpu: (() => Promise<GpuReading | null>) | null }

/** What a desktop shell may provide. Every part is optional; missing parts fall back to the browser. */
export interface DesktopHost { storage?: SaveStorage; achievements?: { unlock(id: string): void }; cloud?: CloudSaves; quit?(): void; setFullscreen?(on: boolean): void; isFullscreen?(): boolean; gpu?(): Promise<GpuReading | null>; onPause?(f: () => void): void; version?: string }
declare global { interface Window { hollowboundHost?: DesktopHost } }

const PREFIX = 'hollowbound/';
class LocalStore implements SaveStorage {
  private readonly mem = new Map<string, string>(); readonly ok: boolean;
  constructor() { let ok = false; try { const k = PREFIX + 'probe'; localStorage.setItem(k, '1'); ok = localStorage.getItem(k) === '1'; localStorage.removeItem(k); } catch { /* blocked storage: play on without it */ } this.ok = ok; }
  async read(k: string): Promise<string | null> { if (!this.ok) return this.mem.get(k) ?? null; try { return localStorage.getItem(PREFIX + k); } catch { return null; } }
  async write(k: string, t: string): Promise<void> { if (!this.ok) { this.mem.set(k, t); return; } localStorage.setItem(PREFIX + k, t); }
  async remove(k: string): Promise<void> { if (!this.ok) { this.mem.delete(k); return; } localStorage.removeItem(PREFIX + k); }
}
export function createPlatform(): Platform {
  const host = window.hollowboundHost, local = new LocalStore(), storage = host?.storage ?? local; let got: string[] = []; void storage.read('achievements').then((t) => { try { const v: unknown = JSON.parse(t ?? '[]'); if (Array.isArray(v)) got = v.filter((s): s is string => typeof s === 'string'); } catch { got = []; } });
  return {
    name: host ? 'desktop' : 'browser', storage, persistent: !!host?.storage || local.ok,
    achievements: { unlock(id) { if (got.includes(id)) return; got.push(id); void storage.write('achievements', JSON.stringify(got)).catch(() => {}); host?.achievements?.unlock(id); }, unlocked: () => [...got] },
    cloud: host?.cloud ?? { available: false, sync: async () => {} },
    version: host?.version ?? '', onPause: (f) => host?.onPause?.(f), gpu: host?.gpu ? () => host.gpu!() : null,
    display: { get fullscreen() { return host?.isFullscreen ? host.isFullscreen() : !!document.fullscreenElement; }, async setFullscreen(on) { if (host?.setFullscreen) { host.setFullscreen(on); return; } try { if (on && !document.fullscreenElement) await document.documentElement.requestFullscreen(); else if (!on && document.fullscreenElement) await document.exitFullscreen(); } catch { /* denied by the page that embeds us */ } }, canQuit: !!host?.quit, quit: () => host?.quit?.() },
  };
}

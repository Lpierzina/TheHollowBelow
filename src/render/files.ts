/**
 * Everything the game loads lives under ./assets, relative to the page, so the build runs from any folder or a desktop shell.
 * The production build packs the files into about a dozen bundles (tools/bundleAssets.mjs): hosts limit how many requests one
 * visitor may make, and a visit would otherwise need more than 150. During development the files are fetched one by one.
 */
const BASE = new URL('./assets/', document.baseURI).href, PACKED = import.meta.env.PROD;
export const asset = (path: string): string => BASE + path;

interface PackInfo { file: string; size: number; boot: boolean; files: Record<string, [from: number, bytes: number]> }
class Pack {
  got = 0; private data: Promise<Blob> | null = null; private readonly left: Set<string>;
  constructor(readonly info: PackInfo) { this.left = new Set(Object.keys(info.files)); }
  load(tell?: () => void): Promise<Blob> { return (this.data ??= download(asset(this.info.file), (n) => { this.got = n; tell?.(); }).catch((e: unknown) => { this.data = null; throw e; })); }
  async take(path: string): Promise<Blob> {
    const [from, bytes] = this.info.files[path], b = (await this.load()).slice(from, from + bytes, path.endsWith('.webp') ? 'image/webp' : '');
    this.left.delete(path); if (!this.left.size) this.data = null; // every file is out: let the memory go
    return b;
  }
}
let index: Promise<Pack[]> | null = null;
const packs = (): Promise<Pack[]> => (index ??= download(asset('index.json'), undefined, 'no-cache').then(async (b) => (JSON.parse(await b.text()) as PackInfo[]).map((p) => new Pack(p))).catch((e: unknown) => { index = null; throw e; }));

const WAIT = [1.5, 3, 6, 10, 10, 10];
/** Fetches a whole file, reporting the bytes so far. Lost connections, busy servers and "too many requests" are tried again. */
async function download(url: string, tell?: (bytes: number) => void, cache?: RequestCache): Promise<Blob> {
  for (let n = 0; ; n++) {
    let why: unknown;
    try {
      const r = await fetch(url, { cache }); if (r.ok) { if (!r.body || !tell) return await r.blob(); const parts: Uint8Array<ArrayBuffer>[] = [], from = r.body.getReader(); let got = 0; for (;;) { const { done, value } = await from.read(); if (done) return new Blob(parts); parts.push(value); tell(got += value.length); } }
      why = new Error(`${url}: ${r.status}`); if (r.status < 500 && r.status !== 429 && r.status !== 408) n = WAIT.length;
    } catch (e) { why = e; }
    if (n >= WAIT.length) throw why; await new Promise((ok) => setTimeout(ok, WAIT[n] * 1000));
  }
}
/** Brings in what the title screen needs, with the share of bytes that have arrived. */
export async function preload(tell: (share: number) => void): Promise<void> {
  if (!PACKED) return; const boot = (await packs()).filter((p) => p.info.boot), all = boot.reduce((t, p) => t + p.info.size, 0);
  await Promise.all(boot.map((p) => p.load(() => tell(boot.reduce((t, q) => t + q.got, 0) / all))));
}
export async function file(path: string): Promise<Blob> {
  if (!PACKED) return download(asset(path)); const p = (await packs()).find((q) => path in q.info.files); if (!p) throw new Error(`${path} is not part of the build`); return p.take(path);
}
export const buffer = async (path: string): Promise<ArrayBuffer> => (await file(path)).arrayBuffer();
export async function hbz(path: string): Promise<Uint8Array> {
  const b = new Uint8Array(await buffer(path));
  // some hosts label the file as gzip and the browser already unpacked it
  if (b[0] !== 0x1f || b[1] !== 0x8b) return b;
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
export async function json<T>(path: string): Promise<T> { return JSON.parse(await (await file(path)).text()) as T; }

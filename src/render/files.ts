/** Everything the game loads lives under ./assets, relative to the page, so the build runs from any folder or a desktop shell. */
const BASE = new URL('./assets/', document.baseURI).href;
export const asset = (path: string): string => BASE + path;
export async function hbz(path: string): Promise<Uint8Array> {
  const r = await fetch(asset(path)); if (!r.ok || !r.body) throw new Error(`${path}: ${r.status}`);
  const b = new Uint8Array(await r.arrayBuffer());
  // some hosts label the file as gzip and the browser already unpacked it
  if (b[0] !== 0x1f || b[1] !== 0x8b) return b;
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
export async function json<T>(path: string): Promise<T> { const r = await fetch(asset(path)); if (!r.ok) throw new Error(`${path}: ${r.status}`); return (await r.json()) as T; }

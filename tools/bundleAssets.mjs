/**
 * Packs the asset files of a finished build into a few bundles named after their contents, and writes assets/index.json, which
 * says where each file sits. Runs from vite.config.ts on the output folder; sources in public/ stay untouched.
 */
import { createHash } from 'node:crypto'; import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'; import path from 'node:path';

const LIMIT = 8e6, FOLDERS = ['world', 'anim', 'tex', 'props', 'chars', 'audio'];
/** The title screen waits for "boot"; the other groups follow while the player is in the menus. */
const group = (f) => (/^chars\/(?!kael|fen|gear)/.test(f) ? 'cast' : /^audio\/(?!manifest|sfx|sting|mus_menu)/.test(f) ? 'music' : f.startsWith('audio/') ? 'sound' : 'boot');

export function bundleAssets(out) {
  const root = path.join(out, 'assets'), sets = { boot: [], cast: [], sound: [], music: [] }, index = [];
  const walk = (d) => readdirSync(path.join(root, d)).sort().flatMap((f) => { const p = `${d}/${f}`; return statSync(path.join(root, p)).isDirectory() ? walk(p) : [p]; });
  for (const f of FOLDERS.flatMap(walk)) sets[group(f)].push(f);
  for (const [name, files] of Object.entries(sets)) {
    let parts = [], where = {}, at = 0, n = 0;
    const close = () => { if (!parts.length) return; const b = Buffer.concat(parts), hash = createHash('sha256').update(b).digest('hex').slice(0, 16), file = `${name}-${++n}.${hash}.pack`; writeFileSync(path.join(root, file), b); index.push({ file, size: b.length, boot: name === 'boot', files: where }); parts = []; where = {}; at = 0; };
    for (const f of files) { const b = readFileSync(path.join(root, f)); if (at && at + b.length > LIMIT) close(); where[f] = [at, b.length]; parts.push(b); at += b.length; } close();
  }
  writeFileSync(path.join(root, 'index.json'), JSON.stringify(index)); for (const d of FOLDERS) rmSync(path.join(root, d), { recursive: true });
  return { files: index.reduce((t, p) => t + Object.keys(p.files).length, 0), packs: index.length, boot: index.filter((p) => p.boot).reduce((t, p) => t + p.size, 0), all: index.reduce((t, p) => t + p.size, 0) };
}

// Saves and settings as plain files, one per key. A write goes to a temporary file first and is then renamed, so a crash
// or a power cut leaves either the old save or the new one, never half of one.
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');

const KEY = /^[a-z0-9_-]{1,40}(\.bak)?$/i, MAX = 8_000_000;

function createFiles(dir) {
  const at = (k) => { if (typeof k !== 'string' || !KEY.test(k)) throw new Error('bad key'); return path.join(dir, `${k}.json`); };
  let line = Promise.resolve(); const queue = (f) => { const p = line.then(f); line = p.catch(() => {}); return p; }; // one at a time, in order
  return {
    read: (k) => { const f = at(k); return queue(() => fsp.readFile(f, 'utf8').catch((e) => { if (e.code === 'ENOENT') return null; throw e; })); },
    write: (k, text) => { const f = at(k); if (typeof text !== 'string' || text.length > MAX) throw new Error('bad text'); return queue(async () => { await fsp.mkdir(dir, { recursive: true }); const tmp = `${f}.tmp`, h = await fsp.open(tmp, 'w'); try { await h.writeFile(text, 'utf8'); await h.sync(); } finally { await h.close(); } await fsp.rename(tmp, f); }); },
    remove: (k) => { const f = at(k); return queue(() => fsp.rm(f, { force: true })); },
  };
}

/** Where the window was last time, if that place is still on a screen. The first time it fills the screen. */
function readWindow(file, screens) {
  let d; try { d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return { bounds: {}, maximized: false, fullscreen: true }; }
  const b = d?.bounds, ok = b && ['x', 'y', 'width', 'height'].every((k) => Number.isInteger(b[k])) && b.width >= 640 && b.height >= 400 && screens.some((s) => b.x < s.x + s.width - 100 && b.x + b.width > s.x + 100 && b.y >= s.y - 40 && b.y < s.y + s.height - 100);
  return { bounds: ok ? { x: b.x, y: b.y, width: b.width, height: b.height } : {}, maximized: d?.maximized === true, fullscreen: d?.fullscreen === true };
}
module.exports = { createFiles, readWindow };

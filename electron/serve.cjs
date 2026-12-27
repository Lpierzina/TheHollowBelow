// Answers app://hollowbound/… from the build folder, and from nowhere else.
const fsp = require('node:fs/promises');
const path = require('node:path');

const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png', woff2: 'font/woff2', wasm: 'application/wasm', txt: 'text/plain; charset=utf-8' };
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob:; media-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'; frame-src 'none'";

const serve = (root) => async (req) => {
  let name; try { name = decodeURIComponent(new URL(req.url).pathname); } catch { return new Response('', { status: 400 }); }
  const full = path.join(root, path.normalize(name === '/' ? '/index.html' : name)); if (!full.startsWith(root + path.sep) || name.includes('\0')) return new Response('', { status: 403 });
  try { const body = await fsp.readFile(full), ext = path.extname(full).slice(1); return new Response(body, { headers: { 'Content-Type': TYPES[ext] ?? 'application/octet-stream', 'Content-Length': String(body.length), 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' } }); }
  catch { return new Response('', { status: 404 }); }
};
module.exports = { serve, TYPES };

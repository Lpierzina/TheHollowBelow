// node tools/viewer/ui_shot.mjs OUTDIR [--w 1920 --h 1080] [--port 5188] [--q "pad=xbox&ts=1.2"] scene ...   Scenes are listed in ui_scenes.mjs; "all" runs every one.
import { createRequire } from 'node:module'; import { SCENES } from './ui_scenes.mjs';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
const [out, ...rest] = process.argv.slice(2), a = {}, want = []; for (let i = 0; i < rest.length; i++) if (rest[i].startsWith('--')) a[rest[i].slice(2)] = rest[++i]; else want.push(rest[i]);
const b = await pw.chromium.launch(), p = await b.newPage({ viewport: { width: +(a.w ?? 1920), height: +(a.h ?? 1080) } }); const seen = new Set(); p.on('pageerror', (e) => { if (!seen.has(e.message)) { seen.add(e.message); console.log('ERR', e.message, (e.stack ?? '').split('\n')[1]); } }); p.on('console', (m) => { if (m.type() === 'error') console.log('console', m.text().slice(0, 300)); });
await p.routeWebSocket(/./, () => {}); await p.goto(`http://localhost:${a.port ?? 5188}/tools/viewer/ui.html?${a.q ?? ''}`); await p.waitForFunction('window.READY===true', null, { timeout: 60000 });
for (const n of want[0] === 'all' ? Object.keys(SCENES) : want) { const s = SCENES[n]; if (!s) { console.log('no scene', n); continue; } await p.evaluate(`(async()=>{${s[0]}})()`); await p.waitForTimeout(s[1] ?? 420); await p.screenshot({ path: `${out}/${n}.png` }); console.log(n); }
await b.close();

// Film strips and motion audit for the enemy animators.
//   node tools/viewer/enemies.mjs <kind> <out.png> <strip> [--shots 12 --cols 6 --w 260 --h 220 --az 70 --el 8 --dist 3 --light studio]
//   node tools/viewer/enemies.mjs <kind> - audit
// <strip> is an action name, `walk`, `run`, `turn`, or a JSON array of segments {a,from,to,t,speed,turn,extra,set,hop}.
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import path from 'node:path';
const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
const [kind, out, ...jobs] = process.argv.slice(2), a = {}, strips = []; for (let i = 0; i < jobs.length; i++) if (jobs[i].startsWith('--')) a[jobs[i].slice(2)] = jobs[++i]; else strips.push(jobs[i]);
const root = path.resolve(import.meta.dirname, '../..'), num = (k, d) => (a[k] === undefined ? d : Number(a[k]));
const PRE = { skitterer: 1.6, stalker: 2.0, crawler: 2.4, goblin: 1.9, raider: 1.5, orc: 3.4, warden: 3.6 }[kind], RUN = { skitterer: 5, stalker: 6.5, crawler: 1.4, goblin: 5, raider: 4.8, orc: 2.5, warden: 1.9 }[kind], WALK = { skitterer: 1.6, stalker: 1.0, crawler: .7, goblin: 1.2, raider: 1.3, orc: 1.1, warden: 1.3 }[kind];
const attack = /^(attack[1-9]|hook|shove|special|slam|sweep|stomp|charge|beam|summon)$/;
export function strip(s) {
  if (s[0] === '[') return JSON.parse(s); if (s === 'walk') return [{ t: num('t', 1.2), speed: num('speed', WALK) }]; if (s === 'run') return [{ t: num('t', .6), speed: num('speed', RUN) }]; if (s === 'turn') return [{ t: 1.2, turn: 2, speed: .3 }]; if (s === 'idle') return [{ t: num('t', 2) }];
  if (attack.test(s)) return [{ a: s, from: 0, to: 1, t: PRE * .42 }, { a: s, from: 1, to: 2, t: PRE * .2 }, { a: s, from: 2, to: 3, t: PRE * .38 }];
  return [{ a: s, t: num('t', { hit: .5, death: 1.8, taunt: 1.5, emerge: 1.8, hop: .42, block: .85, slip: .46, parry: .62, feint: .5, tuck: 1.7, tumble: .55, duck: .5, veil: 1, brace: .7, flip: .6, catch: .7, sway: .6, rise: 4, roar: 2.4 }[s] ?? 2), to: num('to', kind === 'warden' && s === 'stagger' ? 3 : 1) }];
}
const server = await createServer({ root, configFile: false, logLevel: 'error', server: { port: 0, hmr: false, watch: null }, optimizeDeps: { include: ['three'] }, cacheDir: path.join(root, 'node_modules/.vite-enemies') }); await server.listen();
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), shots = num('shots', 12), cols = num('cols', 6), w = num('w', 260), h = num('h', 220), rows = Math.ceil(shots / cols);
const page = await browser.newPage({ viewport: { width: cols * w, height: rows * h * Math.max(1, strips.length) } }); page.on('console', (m) => { if (m.type() === 'error') console.error(m.text()); }); page.on('pageerror', (e) => console.error(String(e)));
await page.goto(`${server.resolvedUrls.local[0]}tools/viewer/enemies.html?kind=${kind}&film=1&light=${a.light ?? 'cave'}${a.trace ? `&trace=${a.trace}` : ''}${a.low ? '&low=1' : ''}`); await page.waitForFunction('window.READY===true', null, { timeout: 25000 });
if (strips[0] === 'audit') {
  const feet = { skitterer: ['leg_f3_l:0.115,-0.455,0.200', 'leg_m3_l:0.168,-0.480,0.005', 'leg_h3_l:0.130,-0.500,-0.230', 'leg_f3_r:-0.115,-0.455,0.200', 'leg_m3_r:-0.168,-0.480,0.005', 'leg_h3_r:-0.130,-0.500,-0.230'], stalker: ['toe_l', 'toe_r', 'hand_l', 'hand_r'], crawler: ['leg_f3_l', 'leg_f3_r', 'leg_h3_l', 'leg_h3_r'], goblin: ['toe_l', 'toe_r'], raider: ['toe_l', 'toe_r'], orc: ['toe_l', 'toe_r'], warden: ['foot_l', 'foot_r'] }[kind];
  const acts = kind === 'warden' ? ['slam', 'sweep', 'hook', 'shove', 'stomp', 'charge', 'beam', 'summon', 'roar', 'hit', 'stagger', 'guard', 'rise'] : ['attack1', 'attack2', ...(/goblin|raider/.test(kind) ? [] : ['special']), 'taunt', 'hit', 'stagger', ...(kind === 'orc' ? [] : ['emerge']), ...{ skitterer: ['attack3', 'attack4', 'attack5', 'attack6', 'attack7', 'hop', 'block', 'parry'], stalker: ['attack3', 'attack4', 'attack5', 'attack6', 'feint', 'slip', 'parry', 'veil', 'duck'], crawler: ['attack3', 'attack4', 'attack5', 'tuck', 'brace'], goblin: ['attack3', 'attack4', 'attack5', 'attack6', 'attack7', 'tumble', 'duck', 'flip'], raider: ['attack3', 'attack4', 'attack5', 'attack6', 'tumble', 'parry'], orc: ['attack3', 'attack4', 'attack5', 'attack6', 'attack7', 'catch', 'sway'] }[kind]];
  for (const fps of a.trace ? [60] : [30, 60, 144]) {
    const rnd = ((s) => () => ((s = (s * 16807) % 2147483647) / 2147483647))(11), segs = [{ t: .6 }, { t: 1.4, speed: WALK }, { t: 1, speed: RUN }, { t: 1, speed: WALK, turn: 1.5 }, { t: .5 }];
    for (let i = 0; i < 40; i++) { const x = acts[Math.floor(rnd() * acts.length)], at = attack.test(x), cut = .25 + rnd() * .75; segs.push({ a: x, from: 0, to: (at ? 3 : 1) * cut, t: (at ? PRE : { hit: .45, taunt: 1.4, stagger: 2.4, emerge: 1.6, roar: 2, rise: 4, guard: 1, hop: .42, block: .85, slip: .46, parry: .62, feint: .5, tuck: 1.7, tumble: .55, duck: .5, veil: 1, brace: .7, flip: .6, catch: .7, sway: .6 }[x] ?? 1) * cut }); if (rnd() < .6) segs.push({ t: .15 + rnd() * .5, speed: rnd() * RUN }); }
    const r = await page.evaluate(([s, f, p]) => window.audit(s, f, p), [segs, feet, fps]); if (a.trace) { const big = num('over', .3); r.tr.forEach((t, i) => { if (t[1] > big) console.log(r.tr.slice(Math.max(0, i - 2), i + 2).map((x) => x.join(' | ')).join('\n') + '\n'); }); } else console.log(fps, 'fps', r.worst.join('\n   '), '\n   slide', Object.entries(r.slide).map(([n, d]) => `${n.split(':')[0]} ${d.toFixed(2)} [${r.at[n]}]`).join(', '), 'planted frames sliding over .4 m/s', r.bad, 'nan', r.nan);
  }
} else {
  const imgs = []; for (const s of strips) {
    await page.evaluate((o) => window.film(o), { segs: strip(s), shots, cols, w, h, az: num('az', 65), el: num('el', 8), dist: a.dist ? Number(a.dist) : undefined, ty: a.ty ? Number(a.ty) : undefined, fps: num('fps', 60), fix: !!a.fix, pre: a.pre ? JSON.parse(a.pre) : undefined });
    imgs.push((await page.screenshot({ clip: { x: 0, y: 0, width: cols * w, height: rows * h } })).toString('base64'));
  }
  await page.setContent(`<body style="margin:0">${imgs.map((i) => `<img style="display:block" src="data:image/png;base64,${i}">`).join('')}</body>`); await page.screenshot({ path: out }); console.log('wrote', out);
}
await browser.close(); await server.close();

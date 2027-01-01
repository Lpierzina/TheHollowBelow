/** Lists set dressing that the rock has swallowed: how much of the front and the top of every piece one could see. `npx tsx tools/check/buried.ts [share]` */
import { readFileSync } from 'node:fs';
import { buried } from './free.ts';
const at = (f: string): never => JSON.parse(readFileSync(new URL(`../../public/assets/world/${f}`, import.meta.url), 'utf8')) as never;
const bad = buried(at('placed.json'), at('colliders.json'), Number(process.argv[2] ?? 0.2));
for (const b of bad) console.log(`${String(Math.round(b.free * 100)).padStart(3)}% to be seen  ${b.prop} at ${b.p.map((v) => v.toFixed(1)).join(' ')}  [${b.region}]`);
console.log(bad.length, 'swallowed by the rock');

// Bundles the in-page pilot. The bot is written as plain blocking code; here its methods become async so the page can breathe.
import { build } from 'vite'; import { readFileSync } from 'node:fs'; import path from 'node:path';
const names = 'tick|wait|scene|settle|as|move|fight|clear|loot|go|route|use|goUse|recall|reload|chapter|grab|den|secure|lift|boss';
export const asyncBot = (src) => src.replace(new RegExp(`^(  )(private )?(${names})\\(`, 'gm'), '$1$2async $3(').replace(/^(  (?:private )?async .*?\)): void \{/gm, '$1 {').replace(new RegExp(`this\\.(${names})\\(`, 'g'), 'await this.$1(').replace(/R = \(t: string\) =>/, 'R = async (t: string) =>').replace(/(?<![\w.])R\(/g, 'await R(');
export async function bundlePilot(root) {
  const r = await build({ root, configFile: false, logLevel: 'error', publicDir: false, build: { write: false, minify: false, target: 'es2022', lib: { entry: path.join(root, 'tests/browser/pilot.ts'), formats: ['iife'], name: 'P' } },
    plugins: [{ name: 'async-bot', enforce: 'pre', load(id) { if (id.replace(/\\/g, '/').endsWith('tests/bot.ts')) return { code: asyncBot(readFileSync(id, 'utf8')), moduleType: 'ts' }; } }] });
  return (Array.isArray(r) ? r[0] : r).output[0].code;
}
if (process.argv[1]?.endsWith('bundle.mjs')) { const c = await bundlePilot(path.resolve(import.meta.dirname, '../..')); console.log(c.length, 'bytes'); if (process.argv[2]) { const { writeFileSync } = await import('node:fs'); writeFileSync(process.argv[2], c); } }

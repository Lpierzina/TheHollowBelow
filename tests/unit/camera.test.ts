import { describe, expect, it } from 'vitest';
import { Bot } from '../bot.ts';
import { watch } from '../camera.ts';
import { loadWorld } from '../world.ts';

describe('camera', () => {
  it.each(['nyra', 'elara'] as const)('keeps %s and her companion in sight through the upper mine', async (hero) => {
    const b = new Bot(await loadWorld(), hero), o = watch(b); b.chapter({ until: 'camp_secured' }); const all = Object.values(o.regions).reduce((t, r) => ({ n: t.n + r.n, blocked: t.blocked + r.blocked, rock: t.rock + r.rock }), { n: 0, blocked: 0, rock: 0 });
    expect(all.n).toBeGreaterThan(2000); expect(all.blocked / all.n).toBeLessThan(0.01); expect(all.rock / all.n).toBeLessThan(0.005);
  }, 60000);
});

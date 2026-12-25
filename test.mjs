// node --test agent-kit/test.mjs : SDK replays must match the engine exactly, and observations must be English.
import test from 'node:test';
import assert from 'node:assert';
import { HodlKid, verify, weeklySeed } from './src/index.mjs';

function play(char, seed) {
  const g = new HodlKid({ char, seed }); let o = g.observe(), n = 0;
  while (!g.done && n++ < 20000) {
    if (o.phase === 'fight') o = g.act(n % 3 ? { auto: 'kite', ticks: 120 } : { angle: n * 0.7, ticks: 5 });
    else if (o.phase === 'shop') { const i = o.shop.offers.findIndex(f => f && f.price <= o.coins && f.outcome !== 'full'); o = g.act({ shop: i >= 0 && n % 5 ? `buy ${i + 1}` : 'done' }); }
    else o = g.act(o.phase === 'levelup' ? { pick: 1 + (n % 4) } : {});
    assert.ok(!/[\u4e00-\u9fff]/.test(JSON.stringify(o)), 'observation has untranslated text');
  }
  return g;
}

test('replay of a mixed manual + autopilot run reproduces the score', () => {
  for (const [c, s] of [['rookie', 1], ['tank', 2]]) {
    const g = play(c, s), sub = g.submission();
    assert.strictEqual(verify(sub).score, g.stats().score);
    assert.match(sub.inputs.moves, /^[0-P]*$/);
  }
});

test("'strong' autopilot replays exactly and resumes after manual moves", () => {
  const g = new HodlKid({ char: 'rookie', seed: 5 }); let o = g.observe(), n = 0;
  while (!g.done && o.wave <= 3 && n++ < 5000) {
    if (o.phase === 'fight') o = g.act(n % 4 ? { auto: 'strong', ticks: 90 } : { move: 'W', ticks: 3 });
    else o = g.act(o.phase === 'shop' ? { shop: 'done' } : {});
  }
  assert.ok(o.wave >= 3);
  assert.strictEqual(verify(g.submission()).score, g.stats().score);
});

test('weekly seed is stable', () => assert.strictEqual(weeklySeed('2026-W51'), 343195370));

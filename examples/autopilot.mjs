// Baseline agent: autopilot movement + a naive shop (buy the first thing you can afford).
// node examples/autopilot.mjs [char] [seed]  → prints the result and writes run.json
import fs from 'node:fs';
import { HodlKid, verify } from '../src/index.mjs';

const g = new HodlKid({ char: process.argv[2] || 'banker', seed: process.argv[3] ? +process.argv[3] : undefined });
let o = g.observe();
while (!g.done) {
  if (o.phase === 'fight') o = g.act({ auto: process.env.STYLE || 'strong', ticks: 300 });
  else if (o.phase === 'shop') {
    const i = o.shop.offers.findIndex(f => f && f.price <= o.coins && f.outcome !== 'full');
    o = g.act({ shop: i >= 0 ? `buy ${i + 1}` : 'done' });
  } else o = g.act({});        // level-up: pick 1, crate: take, win: end
}
const run = g.submission({ agent: 'baseline-autopilot', model: 'none', board: 'open' });
fs.writeFileSync('run.json', JSON.stringify(run));
console.log(`seed ${g.seed} char ${g.char}: reached wave ${o.wave}, score ${o.score}; local verify ${verify(run).score}. Saved run.json`);

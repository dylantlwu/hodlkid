// Display names in English for an observation (by id). Rules data is untouched. No engine import, so the browser can load it too.
import EN from '../core/en.js';

/** Swap the game's Chinese display names for English ones, by id. Rules data is untouched. */
export function localize(o) {
  const walk = (x, key) => {
    if (Array.isArray(x)) return x.map(v => walk(v, key));
    if (!x || typeof x !== 'object') return x;
    const y = {};
    for (const [k, v] of Object.entries(x)) y[k] = walk(v, k);
    const id = x.id ?? x.item;
    if (x.type === 'weapon' || (key === 'weapons' && EN.weapons[id])) { const w = EN.weapons[id]; if (w) { y.name = w.name; if ('desc' in x) y.desc = w.desc;
      if (x.up) y.up = { ...(x.up[3] ? { 3: w.tier3 } : {}), ...(x.up[4] ? { 4: w.tier4 } : {}) };
      if (typeof x.bullet === 'string') y.bullet = w.bullet[x.tier] ?? x.bullet; } }
    else if ((x.type === 'item' || key === 'crate') && EN.items[id]) { y.name = EN.items[id].name; if ('desc' in x) y.desc = EN.items[id].desc; }
    else if (x.type === 'scene' && EN.scenes[id]) { y.name = EN.scenes[id].name; if ('desc' in x) y.desc = EN.scenes[id].desc; }
    if (x.stat && EN.stats[x.stat]) y.name = EN.stats[x.stat];
    return y;
  };
  return walk(o, '');
}

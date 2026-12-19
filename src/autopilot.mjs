// Built-in movement autopilot: a simple force field (run from enemies, side-step bullets and danger zones,
// keep off walls, grab money when it is safe). Weapons fire on their own, so movement is the only fight
// input. LLM agents can steer the fight at a high level by choosing a style and how long to hold it, and
// spend their thinking on the shop, level-ups and builds. Its moves are recorded like any other input.

export const STYLES = {
  safe:   { greed: 0.4, fear: 1.6, reach: 170 },   // stay far away, only pick up money that is very close
  kite:   { greed: 1.0, fear: 1.0, reach: 140 },   // default balance
  greedy: { greed: 2.5, fear: 0.7, reach: 115 },   // chase coins, crates and hearts harder
};

const BIG = new Set(['brute', 'charger', 'boss']);

/** Returns a direction [dx, dy] (not normalised) for one observation. */
export function steer(o, style = 'kite') {
  const S = STYLES[style] || STYLES.kite, p = o.player, A = o.arena;
  let fx = 0, fy = 0, danger = 0;
  const push = (dx, dy, w) => { const d = Math.hypot(dx, dy) || 1; fx += dx / d * w; fy += dy / d * w; };
  for (const e of o.enemies) {
    const dx = -e.rel[0], dy = -e.rel[1], d = Math.max(1, Math.hypot(dx, dy) - (e.r || 10) - 10);
    const reach = S.reach * (e.elite || BIG.has(e.kind) ? 1.4 : 1);
    if (d < reach) { const w = S.fear * (e.elite || BIG.has(e.kind) ? 2 : 1) / (d * d); push(dx, dy, w); danger += w; }
    if (e.dash_dir) {                                       // charger winding up / dashing: leave its line
      const [ux, uy] = e.dash_dir, along = dx * ux + dy * uy;
      if (along > 0 && along < 260) {
        const px = dx - along * ux, py = dy - along * uy, pd = Math.hypot(px, py) || 1;
        if (pd < 45) { const w = 4 * S.fear / Math.max(along, 15) ** 2; push(px || -uy, py || ux, w); danger += w; }
      }
    }
  }
  for (const s of o.enemy_shots) {                          // bullets: step sideways
    const dx = -s.rel[0], dy = -s.rel[1], d = Math.hypot(dx, dy) || 1, sp = Math.hypot(s.vel[0], s.vel[1]) || 1;
    const vx = s.vel[0] / sp, vy = s.vel[1] / sp, along = dx * vx + dy * vy;
    if (d < 140 && along > 0) {
      const px = dx - along * vx, py = dy - along * vy, pd = Math.hypot(px, py);
      if (pd < 28) { const w = 1.5 * S.fear / Math.max(d, 8) ** 2; push(pd > 0.5 ? px : -vy, pd > 0.5 ? py : vx, w); danger += w; }
    }
  }
  for (const z of [...(o.orders || []), ...(o.bombs0 || []), ...(o.puddles || [])]) {   // marked zones about to hit
    if (!z.rel) continue;
    const dx = -z.rel[0], dy = -z.rel[1], d = Math.hypot(dx, dy), r = (z.r || 30) + 14;
    if (d < r + 20) { const w = 2 / Math.max(d - r, 4) ** 2 + 2e-3; push(dx || 1, dy, w); danger += w; }
  }
  for (const w of o.warnings || []) {                       // spawn markers
    const dx = -w.rel[0], dy = -w.rel[1], d = Math.hypot(dx, dy);
    if (d < 60) push(dx || 1, dy, 0.5 / Math.max(d, 6) ** 2);
  }
  for (const [dist, ux, uy] of [[p.x - A.AX0, 1, 0], [A.AX1 - p.x, -1, 0], [p.y - A.AY0, 0, 1], [A.AY1 - p.y, 0, -1]])
    if (dist < 90) { const w = 0.8 / Math.max(dist, 5) ** 2; fx += ux * w; fy += uy * w; }
  const loot = [...o.coins_on_floor, ...(o.crates_on_floor || []), ...(p.hp < p.maxhp * 0.7 ? o.hearts || [] : [])];
  if (loot.length && danger < 6e-4 * S.greed) {
    const g = loot.reduce((a, b) => a.rel[0] ** 2 + a.rel[1] ** 2 < b.rel[0] ** 2 + b.rel[1] ** 2 ? a : b);
    push(g.rel[0], g.rel[1], 2.5e-4 * S.greed);
  }
  const cx = (A.AX0 + A.AX1) / 2 - p.x, cy = (A.AY0 + A.AY1) / 2 - p.y;
  push(cx, cy, 2e-5);
  if (Math.hypot(fx, fy) < 1e-6) return [0, 0];
  return [fx, fy];
}

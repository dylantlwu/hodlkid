// Short plain-text view of an observation, sized for an LLM's context window.
import EN from '../core/en.js';
const iname = id => (EN.items[id] && EN.items[id].name) || id, idesc = id => (EN.items[id] && EN.items[id].desc) || '';
const r1 = x => Math.round(x * 10) / 10;
const roman = t => ['', 'I', 'II', 'III', 'IV'][t] || t;

export function summarize(o, { full = false } = {}) {
  const p = o.player, L = [];
  L.push(`Wave ${o.wave}/${o.final_wave} · phase: ${o.phase}${o.done ? (o.won ? ' · WON' : ' · GAME OVER') : ''}`);
  L.push(`HP ${r1(p.hp)}/${p.maxhp} · level ${p.level} (xp ${p.xp}/${p.xp_next}) · coins ${o.coins}${o.coin_pool ? ` (+${o.coin_pool} unclaimed pool)` : ''} · kills ${o.kills} · score ${o.score}`);
  const st = Object.entries(p.stats).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join(', ');
  L.push(`Stats: ${st || 'all base'}`);
  L.push(`Weapons (${o.weapons.length}/${p.weapon_slots}): ` + o.weapons.map(w => `${w.slot}. ${w.name} ${roman(w.tier)} [${w.tags.join('/')}] dmg ${r1(w.damage)} cd ${r1(w.cooldown)}s range ${w.range}`).join('; '));
  if (o.items && o.items.length) L.push(`Items: ${o.items.map(iname).join(', ')}`);
  if (o.set_bonus && Object.keys(o.set_bonus).length) L.push(`Set bonus: ${JSON.stringify(o.set_bonus)}`);
  if (o.phase === 'fight') {
    L.push(`Time left in wave: ${r1(o.wave_time_left)}s · enemies near: ${o.enemies.length} · bullets: ${o.enemy_shots.length} · coins on floor: ${o.coins_on_floor.length} · crates: ${(o.crates_on_floor || []).length}`);
    if (full) {
      L.push(`Position (${r1(p.x)}, ${r1(p.y)}) in arena x ${o.arena.AX0}..${o.arena.AX1}, y ${o.arena.AY0}..${o.arena.AY1} (y points down)`);
      for (const e of o.enemies.slice(0, 15)) L.push(`  ${e.elite ? 'ELITE ' : ''}${e.kind} at rel (${r1(e.rel[0])}, ${r1(e.rel[1])}) hp ${r1(e.hp)} ${e.state || ''}${e.dash_dir ? ' DASHING' : ''}`);
    }
  }
  if (o.phase === 'levelup' && o.levelup) {
    L.push(`LEVEL UP (${o.levelup.pending} pending, reroll ${o.levelup.reroll_cost} coins). Choose with pick N:`);
    for (const c of o.levelup.choices) L.push(`  ${c.pick}. ${c.name} +${c.amount} (rarity ${c.tier})`);
  }
  if (o.phase === 'crate' && o.crate) {
    L.push(`CRATE (${o.crate.remaining} left): ${o.crate.name} (tier ${o.crate.tier}). Commands: take, or recycle for ${o.crate.recycle_value} coins`);
    const it = idesc(o.crate.item); if (it) L.push(`  ${it}`);
  }
  if (o.phase === 'shop' && o.shop) {
    const s = o.shop;
    L.push(`SHOP · reroll ${s.reroll_cost} · inflation x${r1(s.inflation)} · weapon sell values: ${(s.sell_values || []).join(', ')}`);
    for (const f of s.offers) {
      if (!f) { L.push('  (empty slot)'); continue; }
      const what = f.type === 'weapon' ? `weapon ${f.name} ${roman(f.tier)} [${(f.tags || []).join('/')}] → ${f.outcome}` :
                   f.type === 'item' ? `item ${f.name} (tier ${f.tier}) ${Object.entries(f.mods || {}).map(([k, v]) => `${k} ${v > 0 ? '+' : ''}${v}`).join(' ')}` : `${f.type} ${f.name}`;
      L.push(`  ${f.slot}. ${what} · ${f.price} coins${f.locked ? ' · LOCKED' : ''}${full ? ` · ${f.type === 'item' ? idesc(f.id) : f.desc || ''}` : ''}`);
    }
    if (s.next_wave) L.push(`Next: wave ${s.next_wave.wave}, ${s.next_wave.seconds}s, ~${s.next_wave.count} enemies${s.next_wave.boss ? ', BOSS' : ''}${s.next_wave.elite ? `, ${s.next_wave.elite} elite` : ''}`);
    L.push('Commands: buy N, reroll, sell K, merge K, lock N, done');
  }
  if (o.phase === 'win') L.push('You cleared the final wave. Commands: end (finish, +500), or endless (keep going).');
  const ev = (o.events || []).filter(e => e.t === 'shop' || e.t === 'levelup' || e.t === 'boss' || e.t === 'wave' || e.t === 'die');
  if (ev.length) L.push('Events: ' + ev.slice(-6).map(e => e.msg ? `${e.cmd}: ${e.msg}` : e.t).join(' | '));
  return L.join('\n');
}

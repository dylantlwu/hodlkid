// HODL Kid agent SDK: run the real game locally, deterministically, and produce a replay the
// leaderboard server re-simulates to verify the score. Same rules code the website runs.
import * as V3 from '../core/core3.js';
import { RULES_ID } from '../core/version.js';
import { steer, STYLES as BASE_STYLES } from './autopilot.mjs';
import { makeStrong, STRONG_EVERY, STRONG_TRAINED_RULES } from './strong/index.mjs';
/** Autopilot styles for act({auto}). 'strong' is a learned movement model (see README). */
export const STYLES = { ...BASE_STYLES, strong: { learned: true } };
export { steer, makeStrong, STRONG_TRAINED_RULES };

import EN from '../core/en.js';
import { localize } from './localize.mjs';
export { RULES_ID, EN, localize };

export const TICK_HZ = 30;                       // one tick = 1/30 s of game time
export const MAX_TICKS = 30 * 60 * 40;           // 40 minutes of game time per run
export const MAX_CMDS_BETWEEN_WAVES = 80;        // safety cap, same as the server
export const KEYS = { '': [0, 0], W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0], WA: [-1, -1], AW: [-1, -1], WD: [1, -1], DW: [1, -1],
                      SA: [-1, 1], AS: [-1, 1], SD: [1, 1], DS: [1, 1] };
export const CHARS = Object.keys(V3.CHARS);

const DEFAULT_CMD = { levelup: 'pick 1', crate: 'take', win: 'end', shop: 'done' };

/** Weekly challenge seed: everyone plays the same map from Monday 00:00 UTC to the next Monday. */
export function weekId(date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = (d.getUTCDay() + 6) % 7;            // Monday = 0
  d.setUTCDate(d.getUTCDate() - day + 3);         // ISO week: the Thursday of this week decides the year
  const y = d.getUTCFullYear(), jan4 = new Date(Date.UTC(y, 0, 4));
  const w = 1 + Math.round(((d - jan4) / 864e5 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
  return `${y}-W${String(w).padStart(2, '0')}`;
}
export function weeklySeed(week = weekId()) {
  let h = 2166136261;                             // FNV-1a, so every client gets the same number
  for (const c of 'hodlkid-weekly:' + week) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h & 0x7fffffff;
}

export class HodlKid {
  /**
   * @param {object} o
   * @param {number} [o.seed]   map seed; ignored when a ticket is given
   * @param {string} [o.char]   character id (see CHARS), default 'rookie'
   * @param {string} [o.start]  starting weapon, one of the character's `starts`
   * @param {object} [o.ticket] challenge ticket from POST /api/ticket (fixes seed, char and rules)
   */
  constructor(o = {}) {
    const t = o.ticket || null;
    this.lang = o.lang === 'zh' ? 'zh' : 'en';
    this.ticket = t;
    this.seed = t ? t.seed : Number.isInteger(o.seed) && o.seed >= 0 ? o.seed : Math.floor(Math.random() * 2 ** 31);
    this.char = (t && t.char) || o.char || 'rookie';
    if (!V3.CHARS[this.char]) throw new Error(`unknown char "${this.char}", pick one of: ${CHARS.join(', ')}`);
    const starts = V3.CHARS[this.char].starts || [V3.CHARS[this.char].weapon];
    this.start = o.start || (t && t.start) || undefined;
    if (this.start && !starts.includes(this.start)) throw new Error(`start must be one of: ${starts.join(', ')}`);
    if (this.start === V3.CHARS[this.char].weapon) this.start = undefined;
    if (t && t.rules_id && t.rules_id !== RULES_ID) throw new Error(`ticket is for rules ${t.rules_id}, this SDK has ${RULES_ID}: update the package`);
    this.g = new V3.Game3(this.seed, { char: this.char, start: this.start });
    this.moves = [];
    this.shop = [];
    this._cmds = 0; this._cmdWave = -1;
    this.lastEvents = [];
  }

  get done() { return !!this.g.done; }
  get phase() { return this.g.phase; }

  /** Full observation: the same JSON the HTTP API returns. Coordinates are game pixels, y points down. */
  observe() { const o = { ...this.g.observe(), rules_id: RULES_ID, seed: this.seed, ticks_used: this.moves.length, events: this.lastEvents }; return this.lang === 'zh' ? o : localize(o); }

  /**
   * One decision. In a fight: {angle} (radians, 0 = right, y down) or {move: 'WD' | [dx, dy]}, plus
   * {ticks: 1..30} (default 6 = 0.2 s). Between waves: {shop: 'buy 2' | 'reroll' | 'sell 1' | 'merge 1' |
   * 'lock 3' | 'done' | 'take' | 'recycle' | 'end' | 'endless'} or {pick: 1..5} on a level-up.
   * Returns the new observation.
   */
  act(a = {}) {
    const g = this.g;
    if (g.done) return this.observe();
    if (g.phase !== 'fight') {
      let cmd = String(a.pick ? 'pick ' + a.pick : a.shop || a.action || DEFAULT_CMD[g.phase] || 'done').slice(0, 20);
      this._cmds = this._cmdWave === g.wave ? this._cmds + 1 : 1; this._cmdWave = g.wave;
      if (this._cmds > MAX_CMDS_BETWEEN_WAVES) cmd = DEFAULT_CMD[g.phase] || 'done';
      const msg = g.shopDo(cmd); this.shop.push([this.moves.length, cmd]);
      this.lastEvents = [{ t: 'shop', cmd, msg }];
      return this.observe();
    }
    if (a.auto) {                                  // built-in autopilot for up to 30 s, re-steering every 3 ticks
      const style = STYLES[a.auto] ? a.auto : 'kite', total = Math.max(1, Math.min(900, Math.trunc(a.ticks) || 90)), w0 = g.wave;
      const evs = [];
      if (style === 'strong') {                    // learned model: one decision every 4 ticks, memory reset each wave
        const s = this._strong || (this._strong = { ai: makeStrong(info(), { waveLen: V3.waveLen, pepe: V3.MECH3 && V3.MECH3.pepe }), wave: -1, at: -1, left: 0, code: 0 });
        if (s.wave !== g.wave || s.at !== this.moves.length) { s.ai.reset(); s.wave = g.wave; s.left = 0; }   // new wave or manual moves in between
        for (let t = 0; t < total && !g.done && g.phase === 'fight' && g.wave === w0;) {
          if (s.left <= 0) { s.code = s.ai.decide(g.observe()); s.left = STRONG_EVERY; }
          const n = Math.min(s.left, total - t);
          this._tickCode(s.code, n); evs.push(...this.lastEvents);
          s.left -= n; t += n; s.at = this.moves.length;
        }
      } else for (let t = 0; t < total && !g.done && g.phase === 'fight' && g.wave === w0; t += 3) {
        const [dx, dy] = steer(g.observe(), style);
        this.act({ move: [dx, dy], ticks: Math.min(3, total - t), _raw: true });
        evs.push(...this.lastEvents);
      }
      this.lastEvents = evs.filter(e => e.t !== 'swing').slice(-50);
      return this.observe();
    }
    let code;
    if (typeof a.angle === 'number' && isFinite(a.angle)) code = V3.dirCode(Math.cos(a.angle), Math.sin(a.angle));
    else {
      let mv = a.move ?? '';
      if (typeof mv === 'string') mv = KEYS[mv.toUpperCase().replace(/[^WASD]/g, '')] || [0, 0];
      if (!Array.isArray(mv)) mv = [0, 0];
      code = V3.dirCode(+mv[0] || 0, +mv[1] || 0);
    }
    this._tickCode(code, Math.max(1, Math.min(30, Math.trunc(a.ticks) || 6)));
    return this.observe();
  }

  _tickCode(code, n) {
    const g = this.g, ch = V3.dirChar(code);
    g.events.length = 0;
    for (let i = 0; i < n && !g.done && g.phase === 'fight' && this.moves.length < MAX_TICKS; i++) { g.tickDir(code); this.moves.push(ch); }
    if (this.moves.length >= MAX_TICKS && !g.done) g.done = true;
    this.lastEvents = g.events.filter(e => e.t !== 'hit' && e.t !== 'shot').slice(0, 50); g.events.length = 0;
  }

  /** Score so far: 100 per wave cleared + 0.5 per kill + 500 for clearing wave 20. */
  stats() { return this.g.stats(); }

  /** The replay to POST to /api/submit. The server re-simulates it; only its own result counts. */
  submission(meta = {}) {
    return {
      rules: 'v3', rules_id: RULES_ID, seed: this.seed, char: this.char, start: this.start,
      ticket: this.ticket ? this.ticket.token : undefined,
      inputs: { moves: this.moves.join(''), shop: this.shop.map(s => s.slice()) },
      agent: meta.agent, model: meta.model, board: meta.board, notes: meta.notes, trace_url: meta.trace_url,
      claimed_score: this.stats().score,
    };
  }
}

/** Re-simulate a submission locally: what the server will compute. */
export function verify(sub) {
  const g = V3.replay3(sub.seed, { char: sub.char, start: sub.start }, sub.inputs);
  return g.stats();
}

/** Static game data: characters, weapons, items, enemies, level-ups. */
export function info() {
  return { rules: 'v3', rules_id: RULES_ID, chars: V3.CHARS, weapons: V3.WEAPONS, items: V3.ITEMS, tags: V3.TAGS, stats: V3.STATS,
           level_ups: V3.LEVEL_UPS, enemies: V3.ENEMY, mechanics: V3.MECH, inflation: V3.INFLATION, final_wave: V3.FINAL_WAVE,
           arena: V3.ARENA, directions: V3.NDIR };
}

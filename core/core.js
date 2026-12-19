// HODL Kid 活到牛市 的规则核心：浏览器和 Node 服务器共用这一份，不依赖任何库，不碰画面。
// 和 Python 版 research/lumine2/gamescaling/arena_env.py 的 Game(v2=..., exact=True) 逐行对应：
//   同一个种子 + 同一串操作，每一步的数完全一样（随机数是同款梅森旋转，三角函数只用加减乘除开方写成，见 dmath）。
//   所以：服务器重放操作记录就能验分数；Python 也能把网页上的人类录像重放出每一帧的状态，拿去训练。
// 改规则时两边一起改，并跑 tests/test_research_arena_web.py 对照。

// ---------- 和 Python 一样的随机数（MT19937 + random.Random 的用法） ----------
export class PyRandom {
  constructor(seed) {
    this.mt = new Uint32Array(624); this.mti = 625;
    let n = Math.abs(Math.trunc(seed));
    const key = [];
    if (n === 0) key.push(0);
    while (n > 0) { key.push(n % 4294967296); n = Math.floor(n / 4294967296); }
    this._initByArray(key);
  }
  _initGenrand(s) {
    const mt = this.mt; mt[0] = s >>> 0;
    for (let i = 1; i < 624; i++) {
      const p = mt[i - 1] ^ (mt[i - 1] >>> 30);
      mt[i] = (Math.imul(1812433253, p) + i) >>> 0;
    }
    this.mti = 624;
  }
  _initByArray(key) {
    this._initGenrand(19650218);
    const mt = this.mt; let i = 1, j = 0, k = Math.max(624, key.length);
    for (; k; k--) {
      const p = mt[i - 1] ^ (mt[i - 1] >>> 30);
      mt[i] = ((mt[i] ^ Math.imul(p, 1664525)) + key[j] + j) >>> 0;
      i++; j++;
      if (i >= 624) { mt[0] = mt[623]; i = 1; }
      if (j >= key.length) j = 0;
    }
    for (k = 623; k; k--) {
      const p = mt[i - 1] ^ (mt[i - 1] >>> 30);
      mt[i] = ((mt[i] ^ Math.imul(p, 1566083941)) - i) >>> 0;
      i++;
      if (i >= 624) { mt[0] = mt[623]; i = 1; }
    }
    mt[0] = 0x80000000;
  }
  _genrand() {
    const mt = this.mt; let y;
    if (this.mti >= 624) {
      let kk = 0;
      for (; kk < 624 - 397; kk++) { y = (mt[kk] & 0x80000000) | (mt[kk + 1] & 0x7fffffff); mt[kk] = mt[kk + 397] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0); }
      for (; kk < 623; kk++) { y = (mt[kk] & 0x80000000) | (mt[kk + 1] & 0x7fffffff); mt[kk] = mt[kk + (397 - 624)] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0); }
      y = (mt[623] & 0x80000000) | (mt[0] & 0x7fffffff); mt[623] = mt[396] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0);
      this.mti = 0;
    }
    y = mt[this.mti++];
    y ^= y >>> 11; y ^= (y << 7) & 0x9d2c5680; y ^= (y << 15) & 0xefc60000; y ^= y >>> 18;
    return y >>> 0;
  }
  random() { const a = this._genrand() >>> 5, b = this._genrand() >>> 6; return (a * 67108864 + b) * (1.0 / 9007199254740992); }
  uniform(a, b) { return a + (b - a) * this.random(); }
  _getrandbits(k) { return this._genrand() >>> (32 - k); }
  choice(seq) {
    const n = seq.length, k = n.toString(2).length;
    let r = this._getrandbits(k);
    while (r >= n) r = this._getrandbits(k);
    return seq[r];
  }
}

// ---------- 逐位一致的数学函数（和 webmath.py 一模一样的写法） ----------
const PI = 3.141592653589793, TWO_PI = 6.283185307179586, HALF_PI = 1.5707963267948966;
export const dmath = {
  hypot: (x, y) => Math.sqrt(x * x + y * y),
  sin(x) {
    const k = Math.floor(x / TWO_PI + 0.5);
    let r = x - k * TWO_PI;
    if (r > HALF_PI) r = PI - r; else if (r < -HALF_PI) r = -PI - r;
    const r2 = r * r;
    return r * (1.0 + r2 * (-1.0 / 6.0 + r2 * (1.0 / 120.0 + r2 * (-1.0 / 5040.0 + r2 * (1.0 / 362880.0 + r2 * (
      -1.0 / 39916800.0 + r2 * (1.0 / 6227020800.0 + r2 * (-1.0 / 1307674368000.0 + r2 * (1.0 / 355687428096000.0)))))))));
  },
  cos(x) { return dmath.sin(x + HALF_PI); },
  _atan(t) {
    t = t / (1.0 + Math.sqrt(1.0 + t * t));
    t = t / (1.0 + Math.sqrt(1.0 + t * t));
    t = t / (1.0 + Math.sqrt(1.0 + t * t));
    const t2 = t * t;
    const s = t * (1.0 + t2 * (-1.0 / 3.0 + t2 * (1.0 / 5.0 + t2 * (-1.0 / 7.0 + t2 * (1.0 / 9.0 + t2 * (-1.0 / 11.0 + t2 * (1.0 / 13.0 + t2 * (-1.0 / 15.0))))))));
    return 8.0 * s;
  },
  atan2(y, x) {
    if (x > 0) return dmath._atan(y / x);
    if (x < 0) return y >= 0 ? dmath._atan(y / x) + PI : dmath._atan(y / x) - PI;
    if (y > 0) return HALF_PI;
    if (y < 0) return -HALF_PI;
    return 0.0;
  },
};

// Python round()：四舍六入五成双
export function pyRound(x) {
  const f = Math.floor(x), d = x - f;
  if (d > 0.5) return f + 1;
  if (d < 0.5) return f;
  return f % 2 === 0 ? f : f + 1;
}

// ---------- 常量（和 arena_env.py 保持一致） ----------
export const ARENA = { W: 640, H: 360, AX0: 16, AY0: 40, AX1: 624, AY1: 352 };
const { AX0, AY0, AX1, AY1 } = ARENA;
export const DT = 1 / 30, SUB = 6, WAVE_SEC = 20.0, PR = 10, PROJ_R = 4, SHOP_SLOTS = 4, START_COINS = 5;

export const ENEMY = {
  chaser:  { hp: 2,   speed: 58,  r: 9,  coin: 1,  dmg: 1 },
  runner:  { hp: 1,   speed: 100, r: 6,  coin: 1,  dmg: 1 },
  brute:   { hp: 12,  speed: 34,  r: 14, coin: 4,  dmg: 2 },
  spitter: { hp: 3,   speed: 48,  r: 8,  coin: 2,  dmg: 1 },
  charger: { hp: 5,   speed: 40,  r: 10, coin: 2,  dmg: 2 },
  boss:    { hp: 70,  speed: 36,  r: 22, coin: 20, dmg: 3 },
};
export const SPIT = { range: 170, cd: 3.2, speed: 130, life: 3.0 };
export const CHARGE = { trigger: 230, wind: 0.6, dash: 0.5, speed: 330, cd: 2.2 };
export const BOSS = { every: 5, ring: 10, cd: 3.2, speed: 100, life: 4.0 };
// 新版：第 10 波以后怪的血量 ×1.12/波、刷怪速度 ×1.06/波（连乘，不用 pow）；道具有上限
export const LATE = { wave: 10, hp: 1.12, rate: 1.06 };
export const CAPS = { cool: 0.12, shots: 6, block: 0.6, luck: 3.0 };

export const ITEMS = {
  sharp:   [6,  "Sharp Rounds: damage +1"],
  spring:  [6,  "Trigger Spring: fire rate +25%"],
  twin:    [13, "Twin Barrel: +1 bullet per shot"],
  vital:   [5,  "Vitality: max HP +3, heal 3"],
  medkit:  [4,  "Medkit: heal 6 now"],
  boots:   [5,  "Light Boots: move speed +12%"],
  magnet:  [3,  "Magnet: pickup range +60%"],
  glass:   [7,  "Glass Cannon: damage +2, max HP -3"],
  plating: [6,  "Plating: 25% chance to block a hit"],
  lucky:   [6,  "Lucky Coin: enemies drop +50% coins"],
  piggy:   [4,  "Piggy Bank: interest cap +3"],
};
const ITEM_IDS = Object.keys(ITEMS).sort();   // Python sorted(ITEMS)

export const CHARS = {
  rookie:  { name: "HODL Kid",  en: "Rookie",  desc: "Balanced. No strengths, no weaknesses.", mods: {} },
  gunner:  { name: "梭哈 Kid", en: "Gunner",  desc: "Damage +2, but fires 30% slower and moves 10% slower.", mods: { dmg: 2, cool: 1.3, speed: -13 } },
  scout:   { name: "外卖 Kid", en: "Scout",   desc: "Move speed +30% and pickup range +50%, but max HP -4.", mods: { speed: 39, magnet: 22, hp: -4 } },
  banker:  { name: "HODL Kid", en: "Banker",  desc: "Starts with 20 coins and interest cap +4, but fires 15% slower.", mods: { coins: 15, icap: 4, cool: 1.15 } },
  tank:    { name: "工地 Kid", en: "Tank",    desc: "Max HP +8 and 20% block, but moves 20% slower.", mods: { hp: 8, block: 0.2, speed: -26 } },
  twin:    { name: "双开 Kid", en: "Twin",    desc: "Fires 2 bullets per shot, but items cost 15% more.", mods: { shots: 1, price: 1.15 } },
  gambler: { name: "割不完",  en: "Gambler", desc: "Enemies drop +60% coins and the first reroll in each shop is free, but max HP -3.", mods: { luck: 0.6, hp: -3, free_reroll: 1 } },
};

// 录像里每一小格的走位编码：一个字符 '0'..'8'
export const MOVES = [[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]];
export const moveCode = (dx, dy) => String(MOVES.findIndex(m => m[0] === dx && m[1] === dy));

const KINDS_V2 = ["chaser", "runner", "brute", "spitter", "charger", "boss"];

export function mixV2(w) {
  if (w < 2) return [["chaser", 1.0]];
  if (w < 3) return [["chaser", 0.58], ["runner", 0.42]];
  if (w < 4) return [["chaser", 0.58], ["runner", 0.30], ["brute", 0.12]];
  if (w < 6) return [["chaser", 0.50], ["runner", 0.30], ["brute", 0.12], ["spitter", 0.08]];
  return [["chaser", 0.42], ["runner", 0.28], ["brute", 0.12], ["spitter", 0.10], ["charger", 0.08]];
}
function mixV1(w) {
  if (w < 2) return [["chaser", 1.0]];
  if (w < 3) return [["chaser", 0.58], ["runner", 0.42]];
  return [["chaser", 0.58], ["runner", 0.30], ["brute", 0.12]];
}

export class Game {
  constructor(seed, opts = {}) {
    const v2 = opts.v2 !== undefined ? !!opts.v2 : true, char = opts.char || "rookie";
    if (!CHARS[char]) throw new Error("unknown char " + char);
    this.seed = seed; this.v2 = v2; this.char = char;
    this.M = dmath;   // 网页版一律用逐位一致的数学（对应 Python 的 exact=True）
    this.rng = new PyRandom(seed);
    this.shots_e = [];
    this.x = (AX0 + AX1) / 2; this.y = (AY0 + AY1) / 2;
    this.hp = this.maxhp = 10;
    this.speed = 130.0; this.dmg = 1; this.cool = 0.45; this.shots = 1; this.magnet = 45.0;
    this.block = 0.0; this.luck = 1.0; this.icap = 3;
    this.fire_t = 0.0; this.invuln = 0.0; this.luck_acc = 0.0;
    this.coins = START_COINS; this.earned = 0; this.spent = 0; this.interest_got = 0;
    this.wave = 1; this.wave_t = 0.0; this.t = 0.0;
    this.enemies = []; this.bullets = []; this.gems = []; this.warn = [];
    this.spawn_acc = 0.0;
    this.phase = "fight"; this.offers = []; this.rerolls = 0;
    this.inventory = []; this.shop_log = [];
    this.kills = 0; this.damage_taken = 0; this.waves_cleared = 0;
    this.done = false; this.ticks = 0;
    const m = CHARS[char].mods;
    this.hp = this.maxhp = this.maxhp + (m.hp || 0);
    this.speed += m.speed || 0; this.dmg += m.dmg || 0; this.shots += m.shots || 0;
    this.magnet += m.magnet || 0; this.block += m.block || 0.0; this.icap += m.icap || 0;
    this.coins += m.coins || 0; this.cool *= (m.cool !== undefined ? m.cool : 1.0); this.luck += m.luck || 0.0;
    this.price_mult = m.price !== undefined ? m.price : 1.0; this.free_reroll = m.free_reroll || 0;
    this.events = []; this._eid = 0;
  }

  score() { return Math.round((this.t + 0.5 * this.kills) * 100) / 100; }

  // ---------- 一小格 = 1/30 秒 ----------
  tick(dx, dy) {
    if (this.done || this.phase !== "fight") return;
    this.ticks++;
    const r = this.rng, M = this.M, ev = this.events;
    const n = M.hypot(dx, dy) || 1.0;
    this.x = Math.min(AX1 - PR, Math.max(AX0 + PR, this.x + dx / n * this.speed * DT));
    this.y = Math.min(AY1 - PR, Math.max(AY0 + PR, this.y + dy / n * this.speed * DT));
    this.t += DT; this.wave_t += DT;
    this.invuln = Math.max(0.0, this.invuln - DT);
    let rate = (0.6 + 0.45 * (this.wave - 1) + 0.02 * this.wave_t) * this.rateMult(this.wave);
    if (this.v2 && this.bossWave()) rate *= 0.5;
    this.spawn_acc += rate * DT;
    while (this.spawn_acc >= 1) {
      this.spawn_acc -= 1;
      let sx, sy;
      for (let i = 0; i < 30; i++) {
        sx = r.uniform(AX0 + 15, AX1 - 15); sy = r.uniform(AY0 + 15, AY1 - 15);
        if (M.hypot(sx - this.x, sy - this.y) > 130) break;
      }
      const u = r.random();
      let kind;
      if (this.v2) kind = this._kindV2(u);
      else kind = (this.wave >= 3 && u < 0.12) ? "brute" : (this.wave >= 2 && u < 0.42) ? "runner" : "chaser";
      this.warn.push([sx, sy, kind, 0.8]);
    }
    for (const w of this.warn) w[3] -= DT;
    for (const w of this.warn.filter(w => w[3] <= 0)) {
      const s = ENEMY[w[2]], hp = pyRound(s.hp * this.hpMult(this.wave));
      this.enemies.push({ kind: w[2], x: w[0], y: w[1], hp, maxhp: hp, st: "walk", tm: 0.0, cd: 1.0, dir: [0.0, 0.0],
                          side: this.enemies.length % 2 ? 1 : -1, id: ++this._eid });
      if (w[2] === "boss") ev.push({ t: "boss_spawn" });
    }
    this.warn = this.warn.filter(w => w[3] > 0);
    for (const e of this.enemies) {
      if (this.v2 && (e.kind === "spitter" || e.kind === "charger" || e.kind === "boss")) { this._moveSpecial(e); continue; }
      const s = ENEMY[e.kind], ex = this.x - e.x, ey = this.y - e.y, d = M.hypot(ex, ey) || 1.0;
      e.x += ex / d * s.speed * DT; e.y += ey / d * s.speed * DT;
    }
    const es = this.enemies;
    for (let i = 0; i < es.length; i++) {
      const a = es[i];
      for (let j = i + 1; j < es.length; j++) {
        const b = es[j], ra = ENEMY[a.kind].r, rb = ENEMY[b.kind].r;
        const ox = b.x - a.x, oy = b.y - a.y, d = M.hypot(ox, oy);
        if (0 < d && d < ra + rb) {
          const push = (ra + rb - d) / 2 / d; a.x -= ox * push; a.y -= oy * push; b.x += ox * push; b.y += oy * push;
        }
      }
    }
    if (this.invuln <= 0) {
      for (const e of this.enemies) {
        const s = ENEMY[e.kind];
        if (M.hypot(e.x - this.x, e.y - this.y) < s.r + PR) {
          this.invuln = 0.6;
          if (r.random() >= this.block) { this.hp -= s.dmg; this.damage_taken += s.dmg; ev.push({ t: "hurt", amount: s.dmg }); }
          else ev.push({ t: "block" });
          break;
        }
      }
    }
    if (this.v2) this._updateEnemyShots(r);
    if (this.hp <= 0) { this.hp = 0; this.done = true; ev.push({ t: "dead" }); return; }
    this.fire_t -= DT;
    if (this.fire_t <= 0 && this.enemies.length) {
      let tgt = null, best = Infinity;
      for (const e of this.enemies) { const qx = e.x - this.x, qy = e.y - this.y, q = qx * qx + qy * qy; if (q < best) { best = q; tgt = e; } }
      if (M.hypot(tgt.x - this.x, tgt.y - this.y) < 300) {
        const ang = M.atan2(tgt.y - this.y, tgt.x - this.x);
        for (let k = 0; k < this.shots; k++) {
          const a = ang + (k - (this.shots - 1) / 2) * 0.16;
          this.bullets.push([this.x, this.y, M.cos(a) * 380, M.sin(a) * 380, 1.0]);
        }
        this.fire_t = this.cool;
      }
    }
    for (const b of this.bullets) { b[0] += b[2] * DT; b[1] += b[3] * DT; b[4] -= DT; }
    const alive = [];
    for (const b of this.bullets) {
      let hit = null;
      for (const e of this.enemies) { if (M.hypot(e.x - b[0], e.y - b[1]) < ENEMY[e.kind].r + 3) { hit = e; break; } }
      if (hit) { hit.hp -= this.dmg; ev.push({ t: "hit", id: hit.id, x: hit.x, y: hit.y, dmg: this.dmg }); }
      else if (b[4] > 0 && AX0 <= b[0] && b[0] <= AX1 && AY0 <= b[1] && b[1] <= AY1) alive.push(b);
    }
    this.bullets = alive;
    for (const e of this.enemies.filter(e => e.hp <= 0)) {
      this.kills += 1;
      this.luck_acc += ENEMY[e.kind].coin * this.luck;
      const v = Math.trunc(this.luck_acc); this.luck_acc -= v;
      if (v) this.gems.push([e.x, e.y, v]);
      ev.push({ t: "kill", kind: e.kind, x: e.x, y: e.y, id: e.id });
      if (e.kind === "boss") ev.push({ t: "boss_kill" });
    }
    this.enemies = this.enemies.filter(e => e.hp > 0);
    const keep = [];
    for (const gm of this.gems) {
      const d = M.hypot(this.x - gm[0], this.y - gm[1]);
      if (d < 12) { this.coins += gm[2]; this.earned += gm[2]; ev.push({ t: "coin", amount: gm[2] }); continue; }
      if (d < this.magnet) { gm[0] += (this.x - gm[0]) / d * 260 * DT; gm[1] += (this.y - gm[1]) / d * 260 * DT; }
      keep.push(gm);
    }
    this.gems = keep;
    if (this.wave_t >= WAVE_SEC) this._endWave();
  }

  _endWave() {
    this.enemies = []; this.bullets = []; this.gems = []; this.warn = []; this.shots_e = [];
    this.waves_cleared += 1;
    const it = Math.min(this.icap, Math.floor(this.coins / 10)); this.coins += it; this.interest_got += it;
    this.phase = "shop"; this.rerolls = 0; this._deal();
    this.shop_log.push({ wave: this.wave, coins_in: this.coins, interest: it, actions: [] });
    this.events.push({ t: "wave_end", wave: this.wave, interest: it });
  }

  // ---------- 商店 ----------
  price(item) { return Math.trunc(pyRound(ITEMS[item][0] * (1 + 0.15 * (this.wave - 1)) * this.price_mult)); }
  rerollCost() {
    if (this.free_reroll && this.rerolls < this.free_reroll) return 0;
    return 1 + Math.floor(this.wave / 2) + this.rerolls - this.free_reroll;
  }
  _deal() { this.offers = []; for (let i = 0; i < SHOP_SLOTS; i++) this.offers.push(this.rng.choice(ITEM_IDS)); }

  shopDo(cmd) {
    if (this.phase !== "shop") return "not in shop";
    const log = this.shop_log[this.shop_log.length - 1].actions;
    const parts = String(cmd).trim().toLowerCase().split(/\s+/);
    let msg;
    if (parts[0] === "buy" && parts.length > 1 && /^\d+$/.test(parts[1])) {
      const i = parseInt(parts[1], 10) - 1;
      if (!(0 <= i && i < SHOP_SLOTS) || !this.offers[i]) msg = "nothing in that slot";
      else if (this.coins < this.price(this.offers[i])) msg = `not enough coins (${this.coins} < ${this.price(this.offers[i])})`;
      else {
        const it = this.offers[i], p = this.price(it); this.coins -= p; this.spent += p;
        this._apply(it); this.inventory.push(it); this.offers[i] = null; msg = `bought ${it} for ${p}`;
      }
    } else if (parts[0] === "reroll") {
      const c = this.rerollCost();
      if (this.coins < c) msg = `not enough coins to reroll (${this.coins} < ${c})`;
      else { this.coins -= c; this.spent += c; this.rerolls += 1; this._deal(); msg = `rerolled for ${c}`; }
    } else if (parts[0] === "done") { this._nextWave(); msg = "left the shop"; }
    else msg = "unknown command";
    log.push([cmd, msg]);
    return msg;
  }

  hpMult(w) {
    let m = 1 + 0.35 * (w - 1);
    if (this.v2) for (let i = 0; i < w - LATE.wave; i++) m *= LATE.hp;
    return m;
  }
  rateMult(w) {
    let m = 1.0;
    if (this.v2) for (let i = 0; i < w - LATE.wave; i++) m *= LATE.rate;
    return m;
  }
  // 这个道具已经到上限了吗（界面用来把货架变灰）
  maxed(u) {
    if (!this.v2) return false;
    return (u === "spring" && this.cool <= CAPS.cool) || (u === "twin" && this.shots >= CAPS.shots) ||
           (u === "plating" && this.block >= CAPS.block) || (u === "lucky" && this.luck >= CAPS.luck);
  }

  _apply(u) {
    if (this.v2) {
      if (u === "spring") { this.cool = Math.max(CAPS.cool, this.cool / 1.25); return; }
      if (u === "twin") { this.shots = Math.min(CAPS.shots, this.shots + 1); return; }
      if (u === "plating") { this.block = Math.min(CAPS.block, 1 - (1 - this.block) * 0.75); return; }
      if (u === "lucky") { this.luck = Math.min(CAPS.luck, this.luck + 0.5); return; }
    }
    if (u === "sharp") this.dmg += 1;
    else if (u === "spring") this.cool /= 1.25;
    else if (u === "twin") this.shots += 1;
    else if (u === "vital") { this.maxhp += 3; this.hp = Math.min(this.maxhp, this.hp + 3); }
    else if (u === "medkit") this.hp = Math.min(this.maxhp, this.hp + 6);
    else if (u === "boots") this.speed *= 1.12;
    else if (u === "magnet") this.magnet *= 1.6;
    else if (u === "glass") { this.dmg += 2; this.maxhp = Math.max(1, this.maxhp - 3); this.hp = Math.min(this.hp, this.maxhp); }
    else if (u === "plating") this.block = 1 - (1 - this.block) * 0.75;
    else if (u === "lucky") this.luck += 0.5;
    else if (u === "piggy") this.icap += 3;
  }

  _nextWave() {
    this.phase = "fight"; this.offers = []; this.wave += 1; this.wave_t = 0.0; this.spawn_acc = 0.0;
    const boss = this.v2 && this.bossWave();
    if (boss) {
      const cx = this.x > (AX0 + AX1) / 2 ? AX0 + 60 : AX1 - 60;
      const cy = this.y > (AY0 + AY1) / 2 ? AY0 + 60 : AY1 - 60;
      this.warn.push([cx, cy, "boss", 1.5]);
    }
    this.events.push({ t: "wave_start", wave: this.wave, boss });
  }

  // ---------- 新版的怪 ----------
  bossWave(w) { w = w || this.wave; return this.v2 && w % BOSS.every === 0; }

  _kindV2(u) {
    const items = mixV2(this.wave).slice().sort((a, b) => {
      const ka = a[0] === "chaser" ? -a[1] : a[1], kb = b[0] === "chaser" ? -b[1] : b[1];
      return ka - kb;
    });
    let acc = 0.0;
    for (const [k, p] of items) { acc += p; if (u < acc) return k; }
    return "chaser";
  }

  _clamp(e) {
    const r = ENEMY[e.kind].r;
    e.x = Math.min(AX1 - r, Math.max(AX0 + r, e.x)); e.y = Math.min(AY1 - r, Math.max(AY0 + r, e.y));
  }

  _fire(x, y, ang, speed, life, dmg = 1) {
    this.shots_e.push([x, y, this.M.cos(ang) * speed, this.M.sin(ang) * speed, life, dmg]);
    this.events.push({ t: "shot", x, y });
  }

  _moveSpecial(e) {
    const M = this.M, s = ENEMY[e.kind], ox = this.x - e.x, oy = this.y - e.y, d = M.hypot(ox, oy) || 1.0;
    const ux = ox / d, uy = oy / d;
    if (e.kind === "spitter") {
      let vx, vy;
      if (d > SPIT.range + 30) { vx = ux; vy = uy; }
      else if (d < SPIT.range - 30) { vx = -ux; vy = -uy; }
      else { vx = -uy * e.side; vy = ux * e.side; }
      e.x += vx * s.speed * DT; e.y += vy * s.speed * DT;
      e.cd -= DT;
      if (e.cd <= 0 && d < 320) { this._fire(e.x, e.y, M.atan2(oy, ox), SPIT.speed, SPIT.life); e.cd = SPIT.cd; }
    } else if (e.kind === "charger") {
      e.cd -= DT;
      if (e.st === "walk") {
        e.x += ux * s.speed * DT; e.y += uy * s.speed * DT;
        if (e.cd <= 0 && d < CHARGE.trigger) { e.st = "wind"; e.tm = CHARGE.wind; e.dir = [ux, uy]; }
      } else if (e.st === "wind") {
        e.tm -= DT;
        if (e.tm <= 0) { e.st = "dash"; e.tm = CHARGE.dash; }
      } else {
        e.x += e.dir[0] * CHARGE.speed * DT; e.y += e.dir[1] * CHARGE.speed * DT;
        e.tm -= DT;
        const r = s.r;
        if (e.tm <= 0 || !(AX0 + r < e.x && e.x < AX1 - r && AY0 + r < e.y && e.y < AY1 - r)) { e.st = "walk"; e.cd = CHARGE.cd; }
      }
    } else {
      e.x += ux * s.speed * DT; e.y += uy * s.speed * DT;
      e.cd -= DT;
      if (e.cd <= 0) {
        const a0 = M.atan2(oy, ox);
        for (let k = 0; k < BOSS.ring; k++) this._fire(e.x, e.y, a0 + 2 * PI * k / BOSS.ring, BOSS.speed, BOSS.life);
        e.cd = BOSS.cd;
      }
    }
    this._clamp(e);
  }

  _updateEnemyShots(r) {
    const keep = [];
    for (const p of this.shots_e) {
      p[0] += p[2] * DT; p[1] += p[3] * DT; p[4] -= DT;
      if (p[4] <= 0 || !(AX0 <= p[0] && p[0] <= AX1 && AY0 <= p[1] && p[1] <= AY1)) continue;
      if (this.M.hypot(p[0] - this.x, p[1] - this.y) < PROJ_R + PR) {
        if (this.invuln <= 0) {
          this.invuln = 0.6;
          if (r.random() >= this.block) { this.hp -= p[5]; this.damage_taken += p[5]; this.events.push({ t: "hurt", amount: p[5] }); }
          else this.events.push({ t: "block" });
        }
        continue;
      }
      keep.push(p);
    }
    this.shots_e = keep;
  }

  // ---------- 情报和数据（给界面、AI 接口用；不影响规则） ----------
  waveIntel(w) {
    w = w || this.wave + 1;
    let count = 20 * (0.6 + 0.45 * (w - 1)) + 0.01 * WAVE_SEC ** 2;
    const mix = this.v2 ? mixV2(w) : mixV1(w);
    const boss = this.v2 && this.bossWave(w);
    if (boss) count *= 0.5;
    const out = { wave: w, count: Math.round(count), mix: {}, boss: null };
    for (const [k, p] of mix) {
      const hp = pyRound(ENEMY[k].hp * this.hpMult(w));
      out.mix[k] = { share: p, hp, hits: Math.ceil(hp / this.dmg), speed: ENEMY[k].speed, dmg: ENEMY[k].dmg, coin: ENEMY[k].coin };
    }
    if (boss) { const hp = pyRound(ENEMY.boss.hp * this.hpMult(w)); out.boss = { hp, hits: Math.ceil(hp / this.dmg) }; }
    return out;
  }

  stats() {
    return { score: this.score(), time: Math.round(this.t * 100) / 100, kills: this.kills, waves_cleared: this.waves_cleared, hp: this.hp,
             maxhp: this.maxhp, damage_taken: this.damage_taken, dead: this.done, coins: this.coins, earned: this.earned,
             spent: this.spent, interest: this.interest_got, inventory: this.inventory.slice(), char: this.char, v2: this.v2 };
  }

  // 给 AI 用的完整观察：以玩家为中心的原始数字（像素、秒），和 Python 的 state_dict 类似但更全
  observe() {
    const rel = (x, y) => [Math.round((x - this.x) * 10) / 10, Math.round((y - this.y) * 10) / 10];
    const near = (arr, getXY, k) => arr.map(a => [a, (getXY(a)[0] - this.x) ** 2 + (getXY(a)[1] - this.y) ** 2])
      .sort((p, q) => p[1] - q[1]).slice(0, k).map(p => p[0]);
    return {
      phase: this.phase, done: this.done, tick: this.ticks, wave: this.wave, wave_time_left: Math.max(0, Math.round((WAVE_SEC - this.wave_t) * 100) / 100),
      player: { x: Math.round(this.x * 10) / 10, y: Math.round(this.y * 10) / 10, hp: this.hp, maxhp: this.maxhp, invuln: Math.round(this.invuln * 100) / 100,
                speed: this.speed, damage: this.dmg, bullets_per_shot: this.shots, shots_per_sec: Math.round(100 / this.cool) / 100,
                magnet: this.magnet, block: Math.round(this.block * 1000) / 1000, coin_mult: this.luck, interest_cap: this.icap, char: this.char },
      coins: this.coins, kills: this.kills, score: this.score(),
      arena: ARENA,
      enemies: near(this.enemies, e => [e.x, e.y], 40).map(e => ({ kind: e.kind, rel: rel(e.x, e.y), hp: e.hp, state: e.st, dash_dir: e.st !== "walk" ? e.dir : null })),
      enemy_shots: near(this.shots_e, p => [p[0], p[1]], 30).map(p => ({ rel: rel(p[0], p[1]), vel: [Math.round(p[2]), Math.round(p[3])] })),
      warnings: this.warn.map(w => ({ kind: w[2], rel: rel(w[0], w[1]), t: Math.round(w[3] * 100) / 100 })),
      coins_on_floor: near(this.gems, g => [g[0], g[1]], 20).map(g => ({ rel: rel(g[0], g[1]), value: g[2] })),
      shop: this.phase === "shop" ? {
        offers: this.offers.map((it, i) => it ? { slot: i + 1, item: it, desc: ITEMS[it][1], price: this.price(it), maxed: this.maxed(it) } : { slot: i + 1, item: null }),
        reroll_cost: this.rerollCost(), inventory: this.inventory.slice(), next_wave: this.waveIntel(this.wave + 1),
      } : null,
    };
  }
}

// ---------- 重放一局：服务器验分、Python 对照都用它 ----------
// inputs = { moves: "每小格一个字符 0..8", shop: [[小格序号, 指令], ...] }，商店指令在那一小格之前执行
export function replay(seed, opts, inputs, maxTicks = 30 * 60 * 30) {
  const g = new Game(seed, opts);
  const moves = inputs.moves || "", shop = (inputs.shop || []).slice();
  let si = 0, mi = 0, guard = 0;
  while (!g.done && guard++ < maxTicks + 10000) {
    if (g.phase === "shop") {
      if (si < shop.length && shop[si][0] <= mi) { g.shopDo(shop[si][1]); si++; continue; }
      if (si >= shop.length) break;      // 录像在商店里结束（玩家没走就关了）
      g.shopDo("done"); continue;        // 不合法的录像：商店指令的时间不对，按离开处理
    }
    if (mi >= moves.length || mi >= maxTicks) break;
    const m = MOVES[moves.charCodeAt(mi) - 48] || MOVES[0];
    while (si < shop.length && shop[si][0] < mi) si++;   // 战斗中不该有商店指令，跳过
    g.tick(m[0], m[1]); g.events.length = 0; mi++;
  }
  return g;
}

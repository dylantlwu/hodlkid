// HODL Kid 活到牛市 —— 第 3 版规则（v3）
//   固定 20 波、每波变长；6 个武器槽、同种同档合成升档、武器标签套装；4 档稀有度的道具（取舍、条件、触发、成长、经济、炮台）；
//   升级选属性；12 种怪（会分裂、回血、自爆、召唤、护盾、减速水坑）+ 精英；32 方向走位（第一人称视角也能顺着走）。
// 和 core.js 一样：不碰画面、浏览器和服务器共用、同一个种子 + 同一串操作结果逐位一致（随机数、三角函数都用 core.js 的确定性版本）。
// v2（core.js）留给研究实验，不受影响。
import { PyRandom, dmath, pyRound, DT, PR, PROJ_R } from './core.js';
import DEFAULT_BALANCE from './balance/v3.js';
import { validateBalance } from './balance/schema.js';

let AX0, AY0, AX1, AY1;   // 场地边界，来自 balance.arena（useBalance 时更新）
const PI = 3.141592653589793;
const PEND_PAD = 0.15;   // 预扣伤害多留几格：子弹到了还没算完、目标被挤开一点也不马上作废
export let ARENA;          // { W, H, AX0, AY0, AX1, AY1 }：W、H 是含边框的整块地图大小
export { DT };

// ---------- 走位：0 = 不动，1..32 = 32 个方向（第 k 个 = (k-1)·2π/32，0 度朝右，y 向下） ----------
export const NDIR = 32;
export const DIR_VEC = [[0, 0]];
const NOPERK = Object.freeze({});
for (let k = 0; k < NDIR; k++) { const a = k * 2 * PI / NDIR; DIR_VEC.push([dmath.cos(a), dmath.sin(a)]); }
export const dirChar = c => String.fromCharCode(48 + c);                       // 录像里一小格一个字符
export const charDir = ch => { const c = ch.charCodeAt(0) - 48; return c >= 0 && c <= NDIR ? c : 0; };
export function dirCode(dx, dy) {                                               // 任意方向 -> 最近的方向代码
  if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) return 0;
  let a = dmath.atan2(dy, dx); if (a < 0) a += 2 * PI;
  return (Math.round(a / (2 * PI / NDIR)) % NDIR) + 1;
}

// ---------- 属性 ----------
export const STATS = {
  maxhp: "最大生命", dmg: "伤害 %", atkspd: "攻速 %", crit: "暴击 %", range: "范围", armor: "护甲", dodge: "闪避 %", regen: "回血",
  lifesteal: "吸血 %", speed: "移速 %", harvest: "收获", melee: "近战伤害", ranged: "远程伤害", element: "元素伤害", eng: "工程", luck: "幸运", pickup: "拾取 %",
  summon: "召唤伤害 %", blast: "爆炸范围 %", xp: "经验 %",
};

// ---------- 数值：全部来自 balance/v3.js（唯一来源）。下面这些名字是给老代码和画面用的快捷方式 ----------
// 工具做实验可以用 applyBalance(override) 换一套数值（服务器和网页从不调用它，所以验分永远用正式数值）。
// 这些都是 live binding：applyBalance 之后，import 了它们的模块看到的也是新值。
export let BALANCE, BALANCE_ID, BALANCE_OVERRIDE = null;
export let SCHOOLS, PICK, SCENES, SCENE_IDS, FINAL_WAVE, TUNE, ENEMY, MECH, MECH3, TREASURE, TIDES, WEAPONS, TIER_PRICE, INFLATION, BASE_SLOTS, TAGS, REGEN_PER, BAL, SPEND, UPGRADE_MULT, LEVEL_UPS, ITEMS, CONSUMABLES, CHARS;
let B, P, CMB, SHOP, MECH2, TURRET, MINE, MODE_K, SUM, WEAPON_IDS, LEVEL_IDS, ITEM_IDS, ITEMS_BY_TIER;

const clone = o => JSON.parse(JSON.stringify(o));
function hashOf(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); }
// override 合并规则：对象逐层合并；数组、数字、字符串整个替换；null 表示删掉这个字段
export function mergeBalance(base, patch) {
  if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) return clone(patch);
  const out = base && typeof base === 'object' && !Array.isArray(base) ? clone(base) : {};
  for (const [k, v] of Object.entries(patch)) { if (v === null) delete out[k]; else out[k] = mergeBalance(out[k], v); }
  return out;
}
function useBalance(b) {
  const err = validateBalance(b);
  if (err.length) throw new Error('数值配置有错：\n  ' + err.join('\n  '));
  B = BALANCE = b; BALANCE_ID = hashOf(JSON.stringify(b));
  AX0 = b.arena.x0; AY0 = b.arena.y0; AX1 = b.arena.x1; AY1 = b.arena.y1;
  ARENA = { W: AX1 + AX0, H: AY1 + Math.min(AX0, AY0) / 2, AX0, AY0, AX1, AY1 };
  P = b.player; CMB = b.combat; SHOP = b.shop; MECH2 = b.mech2; TURRET = b.turret; MINE = b.mine; MODE_K = b.modes; SUM = b.summon;
  FINAL_WAVE = b.run.finalWave; TUNE = b.difficulty; ENEMY = b.enemies; MECH = b.mech; MECH3 = b.mech3 || {}; TREASURE = b.treasure || null; TIDES = b.tides || null; WEAPONS = b.weapons; TIER_PRICE = b.economy.tierPrice;
  INFLATION = b.economy.inflation; BASE_SLOTS = b.economy.slots; TAGS = b.tags; REGEN_PER = P.regenPer; BAL = b.ballistic; SPEND = b.spend; UPGRADE_MULT = b.upgradeMult;
  SCHOOLS = b.schools || {}; PICK = b.shop.pick;
  LEVEL_UPS = b.levelUps; ITEMS = b.items; CONSUMABLES = b.consumables; CHARS = b.chars; SCENES = b.scenes; SCENE_IDS = Object.keys(b.scenes).filter(k => k !== 'enabled').sort();
  WEAPON_IDS = Object.keys(WEAPONS).filter(k => !WEAPONS[k].rich).sort(); LEVEL_IDS = Object.keys(LEVEL_UPS).sort(); ITEM_IDS = Object.keys(ITEMS).sort();   // 暴富武器（有 rich 字段）不进普通武器池
  ITEMS_BY_TIER = [1, 2, 3, 4].map(t => ITEM_IDS.filter(id => ITEMS[id].tier === t));
}
// 在正式数值上套一层 override（只写要改的字段）。name 写进报告，方便知道是哪套数值跑出来的。
export function applyBalance(patch, name = 'override') { useBalance(mergeBalance(DEFAULT_BALANCE, patch || {})); BALANCE_OVERRIDE = patch ? name : null; return BALANCE_ID; }
export function resetBalance() { useBalance(clone(DEFAULT_BALANCE)); BALANCE_OVERRIDE = null; return BALANCE_ID; }
resetBalance();

// ---------- 一局的结构和难度曲线 ----------
export const waveLen = w => Math.min(B.run.waveLen.max, B.run.waveLen.base + B.run.waveLen.per * (w - 1));
export const bossWave = w => w % B.run.bossEvery === 0;
export const hpMult = w => { let m = 1 + TUNE.hpLin * (w - 1) + TUNE.hpQuad * (w - 1) * (w - 1); for (let i = 1; i < Math.min(w, FINAL_WAVE); i++) m *= TUNE.hpExp; for (let i = 0; i < w - FINAL_WAVE; i++) m *= TUNE.endlessHp; return m; };
export const dmgMult = w => { let m = 1 + TUNE.dmgLin * (w - 1) + TUNE.dmgQuad * (w - 1) * (w - 1); for (let i = 1; i < w; i++) m *= TUNE.dmgExp; return m; };
const spdMult = w => Math.min(TUNE.speed.cap, (TUNE.speed.base ?? 1) + TUNE.speed.per * (w - 1));
const rateBase = w => { let m = TUNE.rate.base + TUNE.rate.per * (w - 1); for (let i = 0; i < w - FINAL_WAVE; i++) m *= TUNE.rate.endless; return m; };
export const xpNeed = lvl => (lvl + B.xpOffset) * (lvl + B.xpOffset);
const eliteChance = w => w >= MECH.elite.from ? Math.min(B.eliteChance.cap, B.eliteChance.base + B.eliteChance.per * (w - MECH.elite.from)) : 0;
const SPECIAL = new Set(["spitter", "charger", "boss", "healer", "bomber", "summoner", "puddler", "shield"]);
// 第二批小怪里有自己走法的（其余的像阴线一样直线追人，特性在受伤 / 死亡时生效）。走法在文件末尾的 MOVE3
const SPECIAL3 = new Set(["limit", "market", "sol", "uni", "usdt", "avax", "pepe", "wallet", "fan", "kol", "maker", "miner", "block", "liq", "smash", "sniper", "reaper", "margin"]);
const RING_OK = new Set(["chaser", "runner", "brute", "bomber", "charger", "splitter", "btc", "air", "sol", "doge", "luna", "avax", "pepe", "tudog", "ponzi", "maker", "smash"]);   // 爆仓包围能用的近战怪
const step = (tab, w) => { let v = 0; for (const [f, c] of tab) if (w >= f) v = c; return v; };   // [[从第几波, 值], ...] 取最后一个 ≤ w 的
export function mixV3(w) { let m = B.spawnMix[0][1]; for (const [from, mix] of B.spawnMix) if (w >= from) m = mix; return m; }
export const coinRate = w => Math.max(B.economy.coinRate.floor, 1 - B.economy.coinRate.per * (w - 1));   // 每只怪掉钱的系数：前期照常，后期怪多、掉少
export const upgradeAmount = (stat, tier) => Math.max(LEVEL_UPS[stat], pyRound(LEVEL_UPS[stat] * UPGRADE_MULT[tier - 1]));

const ZERO = () => { const o = {}; for (const k of Object.keys(STATS)) o[k] = 0; return o; };

export class Game3 {
  constructor(seed, opts = {}) {
    const char = CHARS[opts.char] ? opts.char : "rookie";
    this.rules = "v3"; this.v2 = true; this.seed = seed; this.char = char;
    // 三条独立的随机数流：rng 管刷怪，crng 管战斗（暴击、闪避、掉落），lrng 管商店/升级/箱子（每波重新播种）。
    // 分开之后，少一次暴击不会改变后面所有波次刷什么怪，评估工具做对照实验才比得准。
    this.seed = seed; this.rng = new PyRandom(seed); this.crng = new PyRandom(seed * 7 + 1); this.lrng = new PyRandom(seed * 7 + 2); this.M = dmath;
    this.x = (AX0 + AX1) / 2; this.y = (AY0 + AY1) / 2; this.face = 0; this.moving = false;
    this.st = ZERO(); this.st.maxhp = P.maxhp; this._bonus = ZERO(); this._cond = ZERO();
    this.fx = { dropHeal: CONSUMABLES.hongbao.base, heartHeal: 0, thorns: 0, turret: 0, mine: 0, discount: 0, spawn: 0, coinBoost: 0, slots: 0, heartLife: 0, selfMine: 0, selfBoom: 0, sellCap: 0, sellMinus: 0, noTier1: 0, selfBurn: 0, pierce: 0, bounce: 0, wall: 0, splitKill: 0, multishot: 0, bulletDmg: 0, bulletSpeed: 0, bulletRange: 0, noPierce: 0, bounceNoDecay: 0, turretBallistic: 0, turretDmg: 0, noInterest: 0, priceUp: 0, rebate: null, bigBoom: null, credit: null, yolo: null, sanjin: 0, killBoom: [], interest: [], perWave: [], still: [], moving: [], emptySlot: [], perTag: [], fullHp: [], lowHp: [], byWave: [], pickCoin: [], pickHeart: [], pickCrate: [], onHeal: [], mechDmg: 0, heartHealPct: 0, piggyCap: 0, piggyMult: 0, piggyFrac: 0, piggyExtra: 0, waveFee: 0, poolToXp: 0, lvChoices: 0, noLvHp: 0, xpNeed: 0, perLevel: [], levelLead: [], xpLate: [], minionCap: 0, minionHp: 0, minionDeathCoin: 0, nonSummonDmg: 0, minionCrit: 0, minionLs: 0 };
    this.cpi = 1.0;
    this.coins = P.coins; this.coin_pool = 0; this.earned = 0; this.spent = 0; this.recent_spent = 0; this.shop_spend = 0; this.max_shop_spend = 0; this.sanjin_q = 0; this.sanjin_t = 0; this.harvest_got = 0; this.interest_got = 0;
    this.weapons = []; this.items = []; this.inventory = this.items;
    this.wave = 1; this.wave_t = 0; this.t = 0; this.ticks = 0;
    this.enemies = []; this.bullets = []; this.shots_e = []; this.gems = []; this.warn = []; this.puddles = []; this.hearts = [];
    this.orders = []; this.bombs0 = []; this.surge = 0; this._plan = null; this._plan_w = 0;   // 限价单圈、土狗的「0」字炸弹、FOMO 涌入剩余秒数、本波的怪潮和宝物怪安排
    this.turrets = []; this.mines = []; this.mine_t = 0; this.lobs = []; this.traps = []; this.minions = []; this.mid = 0; this.m_dead = []; this.dmg_summon = 0; this.dmg_all = 0; this._newE = [];
    this.spawn_acc = 0; this.invuln = 0; this.regen_acc = 0; this.ls_cd = 0; this.luck_acc = 0;
    this.xp = 0; this.level = 0; this.pending_levels = 0; this.lv_choices = []; this.lv_rerolls = 0;
    this.crate_drops = []; this.crates = 0; this.crate_item = null; this.drops_wave = { crate: 0, heart: 0 };
    this.phase = "fight"; this.offers = []; this.rerolls = 0; this.shop_log = [];
    this.kept = [];   // 商店里锁住、留到下一次进店的格子
    this.bands = []; this.tilt = null; this.rallyT = 0; this.scene = null; this.scene_next = null; this.scenes_bought = []; this.herd = null; this.herd_t = 0; this.herd_n = 0; this._herdSlow = false;   // 暴富场景
    this.sc = null; this.cheer = 0; this.bellT = 0; this.bellBossT = 0;   // 场景玩法的计时（每波重置，见 _sceneWave）
    this.rerolls_total = 0; this.rich_seen = 0; this.rich_queue = []; this.rich_bought = []; this.mute = 0;   // 暴富武器：刷新总次数、本波商店是否出现过、待播视频、买过的、不能开火的剩余秒数
    this.kills = 0; this.damage_taken = 0; this.waves_cleared = 0; this.done = false; this.won = false; this.endless = false;
    this.events = []; this._eid = 0;
    const c = CHARS[char];
    this.sp = c.special || {};   // 角色专属规则（第二批角色）：没有就是 {}，结果和以前一样
    // 机制型（docs/角色/机制型角色设计.md 第 5 节）：hb 红包倍数（M5）；dmg_mech 机制伤害合计（M7）；strikes 延迟轰炸 [x, y, 剩余秒, 伤害, 半径]；piggies 存钱罐（M3）
    this.hb = Object.assign({ rate: 1, cap: 1, life: 1, heal: 1 }, this.sp.hongbao); this.dmg_mech = 0; this.heal_accs = []; this.strikes = []; this.piggies = []; this.piggy_turn = 0; this.piggy_acc = 0; this._spillQ = []; this._mechKill = false;
    this.hearts_got = 0; this.max_luck = 0; this.zaps_n = 0; this.piggy_smash_n = 0;
    // 机制型第二批：leeks 韭菜 [x, y, 年龄秒, 掉钱倍数]；dog 小狗；reel_acc 老虎机攒的币；frozen 被冻住还剩几秒；parcels 转账包 [x, y, 剩余秒]；
    // walk_acc 走了多远（跑腿）；still_t 站了多久；_shockQ 这一格升了哪些级（冲击波在这一格最后放）；coins_picked 一局捡了多少币（解锁用）；mcoin_acc 机制掉钱的零头
    this.leeks = []; this.leek_n = 0; this.dog = null; this.dog_acc = 0; this.reel_acc = 0; this.reel_n = 0; this.frozen = 0; this.parcels = []; this.walk_acc = 0; this.still_t = 0; this._shockQ = []; this.coins_picked = 0; this.mcoin_acc = 0;
    this._mech2 = !!(this.sp.leek || this.sp.dog || this.sp.courier);
    this.heat = 0; this.heat_t = 0; this.mc_wave = 0; this.sold_n = 0; this.max_crit = 0; this.nohit_waves = 0; this._dt0 = 0;
    this.school_spent = {}; this.shops = 0; this.seen = {};   // 流派：各流派花了多少钱、进了几家店、见过哪些货（本命位核心件保底用）   // 直播热度、合约追加保证金用过的波、卖掉的武器数
    this.start = c.starts && c.starts.includes(opts.start) ? opts.start : c.weapon;   // 开局武器（三选一）：不在候选里就用默认
    for (const [k, v] of Object.entries(c.mods)) { if (k === "coins") this.coins += v; else this.st[k] += v; }
    this.free_reroll = c.free_reroll || 0;
    this._applyFx(c.fx);
    this._addWeapon(this.start, 1); if (c.extraStart) this._addWeapon(this.start, 1); for (const w of c.extra || []) this._addWeapon(w, 1);
    for (const it of [].concat(c.item || [])) this._gainItem(it);
    this._refresh(); this.hp = this.maxhp();
    this._placeTurrets(); this._piggySync(); this._dogSync();
  }

  // ---------- 属性汇总：基础 + 套装 + 条件 ----------
  statRaw(k) { return this.st[k] + this._bonus[k] + this._cond[k] + (k === "atkspd" && this.cheer > 0 ? SCENES.concert.cheer.atkspd : 0); }
  // 撒币流（docs/流派设计.md 2.14 节）：穷度 = 1 − 手里的钱 ÷ (10 + 5 × 波次)，0..1；欠钱（信用卡）算满
  poverty() { return this.coins < 0 ? 1 : Math.max(0, 1 - this.coins / (SPEND.povBase + SPEND.povWave * this.wave)); }
  richLine() { return SPEND.povBase + SPEND.povWave * this.wave; }
  // 「最近花掉的钱」：这家店开门以来在商店花的 + 这一波撒币枪大金币扣的（+ 欠款）
  recentSpent() { return this.recent_spent + Math.max(0, -this.coins); }
  stat(k) {
    const sp = this.sp;
    if (sp.critToDmg && k === "crit") return 0;   // 量化：没有暴击
    let v = this.statRaw(k);
    if (k === "dmg") {
      if (sp.critToDmg) v += Math.max(0, this.statRaw("crit")) * sp.critToDmg;          // 量化：暴击率换成伤害 %
      if (sp.hpLock) v += Math.max(0, this.statRaw("maxhp") - P.maxhp) * sp.hpLock.perHp;   // 合约：多出来的最大生命换成伤害 %
      if (sp.heat) v += this.heat * sp.heat.dmg;                                        // 直播：热度
    } else if (k === "speed" && sp.heat) v += this.heat * sp.heat.speed;
    if (k === "speed" && this.fire_slow > 0) v += this.fire_slow_v;
    if (sp.poverty && (k === "dmg" || k === "atkspd")) v += sp.poverty[k] * this.poverty();          // 散财：越穷越猛
    if (k === "dmg" && sp.splurge) v += Math.min(sp.splurge.max, this.shop_spend * sp.splurge.per);   // 散财：上一家店每花 1 块，这一波伤害 +
    if (k === "dmg" && this.fx.rebate) { const r = this.fx.rebate; v += Math.min(r.max, Math.floor(this.shop_spend / r.per) * r.pct); }   // 消费返利
    const Y = this.fx.yolo;   // 及时行乐：没钱时暴击、移速 +；钱多时伤害 -
    if (Y) { if (this.coins < Y.under && (k === "crit" || k === "speed")) v += Y[k]; if (k === "dmg" && this.coins > Y.over) v += Y.dmg; }   // 情绪喷枪：喷火时移速降低
    return v;
  }
  maxhp() { return this.sp.hpLock ? this.sp.hpLock.hp : Math.max(1, Math.round(this.stat("maxhp"))); }
  slots() { return (this.sp.slots || BASE_SLOTS) + this.fx.slots; }
  isClose(id) { const d = WEAPONS[id]; return d.tags.includes("melee") || ["swing", "thrust", "nova", "aura"].includes(d.mode); }   // 近身武器（地推只买这些）
  weaponPool() { return this.sp.shopWeapons === "close" ? WEAPON_IDS.filter(id => this.isClose(id)) : WEAPON_IDS; }
  speed() { return P.speed * Math.max(P.speedFloor, 1 + this.stat("speed") / 100); }
  pickup() { return P.pickup * Math.max(P.pickupFloor, 1 + this.stat("pickup") / 100); }
  dodge() { return Math.min(P.caps.dodge, Math.max(0, this.stat("dodge"))); }
  tagCounts() { const n = {}; for (const w of this.weapons) for (const t of WEAPONS[w.id].tags) n[t] = (n[t] || 0) + 1; return n; }
  _refresh() {   // 套装和"按武器类型"的加成：只在武器/道具变化时重算
    const b = ZERO(), n = this.tagCounts();
    this.meleeSet = 0;
    for (const [t, d] of Object.entries(TAGS)) { const k = n[t] || 0, T = this.sp.tagThresholds || B.tagThresholds, lv = k >= T[2] ? 3 : k >= T[1] ? 2 : k >= T[0] ? 1 : 0; if (lv) b[d.stat] += d.per[lv - 1]; if (t === "melee") this.meleeSet = lv; }   // meleeSet：近战套装档位（2 = 3 把的机制，3 = 4 把的）
    for (const [tag, s, a] of this.fx.perTag) b[s] += a * (n[tag] || 0);
    const empty = this.slots() - this.weapons.length;
    for (const m of this.fx.emptySlot) for (const [s, a] of Object.entries(m)) b[s] += a * empty;
    if (this.scene) for (const [s, a] of Object.entries(SCENES[this.scene.id].mods || {})) b[s] += a;   // 暴富场景的加成
    this._bonus = b;
  }
  _condTick() {  // 看状态的道具：每小格重算（站着/走着/满血/残血）
    const c = ZERO(), f = this.fx;
    if (f.still.length || f.moving.length || f.fullHp.length || f.lowHp.length || f.byWave.length || f.perLevel.length || f.levelLead.length || f.xpLate.length) {
      const base = Math.max(1, Math.round(this.st.maxhp + this._bonus.maxhp));
      const add = list => { for (const m of list) for (const [s, a] of Object.entries(m)) c[s] += a; };
      if (!this.moving) add(f.still); else add(f.moving);
      if (this.hp >= base) add(f.fullHp);
      if (this.hp < base * 0.5) add(f.lowHp);
      for (const m of f.byWave) for (const [s, a] of Object.entries(m)) c[s] += a * this.wave;   // 后期发力：加成 = 每波的量 × 当前波次
      for (const m of f.perLevel) for (const [s, a] of Object.entries(m)) c[s] += a * this.level;   // 从业年限：每级 +
      for (const m of f.levelLead) for (const [s, a] of Object.entries(m)) c[s] += a * (this.level - this.wave);   // 降维打击：等级比波次高多少（低了是负的）
      for (const m of f.xpLate) if (this.wave >= m.at) c.xp += m.xp;   // 速成班：第 at 波起经验变少
    }
    this._cond = c;
  }
  setBonus() { const o = {}; for (const [k, v] of Object.entries(this._bonus)) if (v) o[k] = v; return o; }

  _addWeapon(id, tier) { this.weapons.push({ id, tier, cd: CMB.weaponStagger * this.weapons.length }); }
  _gainItem(id) {
    const d = ITEMS[id];
    for (const [k, v] of Object.entries(d.mods || {})) this.st[k] += v;
    this._applyFx(d.fx);
    this.items.push(id);
    if (d.fx && d.fx.piggyExtra) this._piggySync();
  }
  _applyFx(fx) {   // 道具和角色共用的特殊效果
    for (const [k, v] of Object.entries(fx || {})) {
      if (k === "inflate") { this.cpi *= v; continue; }
      if (["rebate", "bigBoom", "credit", "yolo"].includes(k)) { this.fx[k] = v; continue; }   // 撒币流：对象型效果，后买的覆盖（都是唯一或不叠加）
      if (k === "heartLife" || k === "sellCap") { this.fx[k] = this.fx[k] ? Math.min(this.fx[k], v) : v; continue; }   // 取最短 / 最低，不叠加
      if (Array.isArray(this.fx[k])) { if (k === "perTag") this.fx[k].push(...v); else this.fx[k].push(v); }
      else this.fx[k] += v;
    }
  }
  itemCount(id) { let n = 0; for (const x of this.items) if (x === id) n++; return n; }
  maxedItem(id) { const I = ITEMS[id], n = this.itemCount(id); return I.unique ? n >= 1 : !!I.max && n >= I.max; }   // 唯一：拿过就不再出；限购：到数就不再出
  // 这件道具现在能不能出现在商店 / 空投箱：没拿满，唯一道具到了出场波次
  canOffer(id) { const I = ITEMS[id]; return !(I.own && I.own !== this.char) && !this.maxedItem(id) && !(I.unique && PICK.uniqueFrom[I.tier] && this.wave < PICK.uniqueFrom[I.tier]); }

  weaponDamage(w) {
    const d = WEAPONS[w.id], t = w.tier - 1;
    let base = d.dmg[t] + this.stat(d.cls) * d.scale;
    if (d.tags.includes("element")) base += this.stat("element") * CMB.elementScale;
    if (d.perCoins) base += Math.min(d.coinCap[t], Math.max(0, Math.floor(this.coins / d.perCoins[t]), d.perSpent ? Math.floor(this.recentSpent() / d.perSpent[t]) : 0));   // 撒币枪：囤币算法、撒币算法取高的
    if (d.poor) base += this.poverty() * d.poor[t];   // 空钱包：越穷越痛
    let bm = d.mode === "bullet" ? Math.max(0.2, 1 + this.fx.bulletDmg / 100) : 1;
    if (d.richPenalty && this.coins > this.richLine()) bm *= 1 - d.richPenalty;   // 空钱包的缺陷：揣着钱就挥不动   // 弹道流道具：子弹武器伤害（穿仓 -10%、多签 -25%）
    if (d.rerollPct) bm *= 1 + Math.min(d.rerollCap, d.rerollPct * this.rerolls_total) / 100;   // K 线剪刀：整局每刷新一次商店 +1%
    if (d.lowHpDmg) bm *= 1 + d.lowHpDmg * Math.max(0, 1 - this.hp / this.maxhp());          // 强平刀：越残血越痛
    if (this.fx.nonSummonDmg) bm *= Math.max(0.1, 1 + this.fx.nonSummonDmg / 100);   // 群主、粉丝经济的代价：非召唤武器伤害 -%（召唤武器不走这里）
    return Math.max(1, base * Math.max(CMB.dmgFloor, 1 + this.stat("dmg") / 100) * (this.sp.weaponMult || 1) * bm);
  }
  weaponCd(w) { return WEAPONS[w.id].cd[w.tier - 1] / Math.max(CMB.atkspdFloor, 1 + this.stat("atkspd") / 100); }
  weaponRange(w) { const d = WEAPONS[w.id], base = d.mode === "aura" ? d.radius[w.tier - 1] : d.range, r = Math.max(CMB.rangeMin, base + this.stat("range") * (d.cls === "ranged" ? 1 : CMB.meleeRange)); return d.mode === "bullet" && this.fx.bulletRange ? Math.max(CMB.rangeMin, r * (1 + this.fx.bulletRange / 100)) : r; }
  // 弹道流（docs/流派设计.md 2.15 节）：做一颗子弹。武器自带的穿透 / 弹射 / 弹墙 / 分裂 + 道具加的；fam 是这颗子弹连同分裂出来的一家子，共用命中次数上限
  _bullet(kind, x, y, ang, speed, range, dmg, slot, d, tier, extra) {
    const M = this.M, fx = this.fx, t = (tier || 1) - 1, at = v => Array.isArray(v) ? v[t] : (v || 0);
    const sp = speed * Math.max(0.3, 1 + fx.bulletSpeed / 100);
    const b = { kind, x, y, vx: M.cos(ang) * sp, vy: M.sin(ang) * sp, life: range / sp, dmg, slot, hits: [],
                pierce: fx.noPierce ? 0 : at(d.pierce) + fx.pierce, bounce: at(d.bounce) + fx.bounce, wall: at(d.wall) + fx.wall,
                split: at(d.split), splitKill: at(d.split) ? 0 : fx.splitKill, wgain: d.wallGain || 0,
                bmul: fx.bounceNoDecay ? BAL.chainMult : BAL.bounceMult, fam: { n: 0 }, child: false };
    if (extra) Object.assign(b, extra);
    b.dmg0 = b.dmg; this.bullets.push(b); return b;
  }

  blastR(r) { return r * Math.max(0.1, 1 + this.stat("blast") / 100); }   // 爆炸范围 % 作用于所有爆炸半径

  score() { return Math.round((100 * this.waves_cleared + 0.5 * this.kills + (this.won ? 500 : 0)) * 100) / 100; }

  // ---------- 一小格 ----------
  tickDir(code) { if (this.done || this.phase !== "fight") return; const v = DIR_VEC[code] || DIR_VEC[0]; this._tick(v[0], v[1], code); }
  tick(dx, dy) { this.tickDir(dirCode(dx, dy)); }

  _tick(vx, vy, code) {
    this.ticks++;
    const r = this.rng, M = this.M, ev = this.events, wave = this.wave, len = waveLen(wave);
    if (this.frozen > 0) { this.frozen = Math.max(0, this.frozen - DT); vx = 0; vy = 0; code = 0; }   // 老虎机三熊：被冻住，走不了
    this.moving = code !== 0; if (code) this.face = code;
    this._condTick();
    let sp = this.speed();
    for (const p of this.puddles) if (M.hypot(p[0] - this.x, p[1] - this.y) < MECH.puddle.radius + PR) { sp *= MECH.puddle.slow; break; }
    if (this._herdSlow) sp *= SCENES[this.scene.id].herd.slow;
    const ox = this.x, oy = this.y;
    this.x = Math.min(AX1 - PR, Math.max(AX0 + PR, this.x + vx * sp * DT));
    this.y = Math.min(AY1 - PR, Math.max(AY0 + PR, this.y + vy * sp * DT));
    if (this.sp.courier) { this.walk_acc += M.hypot(this.x - ox, this.y - oy); this.still_t = this.moving ? 0 : this.still_t + DT; }   // 跑腿：按真走了多远丢包；站着不动计时
    this.t += DT; this.wave_t += DT;
    if (this.sp.heat) { const Ht = this.sp.heat; this.heat_t += DT; if (this.heat_t >= Ht.every) { this.heat_t = 0; if (this.heat < Ht.max) { this.heat++; this.events.push({ t: "heat", n: this.heat }); } } }   // 直播：不挨打就叠热度
    this.invuln = Math.max(0, this.invuln - DT); this.ls_cd = Math.max(0, this.ls_cd - DT); this.fire_slow = Math.max(0, (this.fire_slow || 0) - DT);
    if (this.fx.selfBurn) { this.burn_t = (this.burn_t || 0) + DT; if (this.burn_t >= 1) { this.burn_t -= 1; if (this.crng.random() < Math.min(0.05, this.fx.selfBurn)) this._selfHurt(1, "burn"); } }   // 打火机的代价：每秒有几率自燃
    const mh = this.maxhp(), rg = this.stat("regen");
    if (rg > 0 && this.hp < mh && !this.sp.noRegen) { this.regen_acc += rg * REGEN_PER * DT; if (this.regen_acc >= 1) { this.regen_acc -= 1; this._heal(1); } }   // 抢红包不完：生命回复无效
    // 刷怪
    let rate = rateBase(wave) * (1 + TUNE.rampInWave * this.wave_t / len) * (1 + this.fx.spawn / 100) * (TUNE.count || 1);
    if (bossWave(wave)) rate *= TUNE.bossRate;
    if (this.surge > 0) { this.surge -= DT; rate *= TIDES.types.surge.mult; }   // 怪潮：FOMO 涌入
    this.spawn_acc += rate * DT;
    let room = TUNE.aliveCap ? TUNE.aliveCap - this.enemies.length - this.warn.length : Infinity;   // 场上太多就先攒着不刷
    if (room <= 0) this.spawn_acc = Math.min(this.spawn_acc, 1);
    while (this.spawn_acc >= 1 && room > 0) {
      this.spawn_acc -= 1;
      let sx, sy;
      if (TUNE.spawnRing) {   // 大场地：在玩家周围的圆环里出（不出场地；30 次都落在外面就贴着边放）
        const [r0, r1] = TUNE.spawnRing;
        for (let i = 0; i < 30; i++) { const a = r.random() * 2 * Math.PI, d = r.uniform(r0, r1); sx = this.x + M.cos(a) * d; sy = this.y + M.sin(a) * d; if (sx > AX0 + 15 && sx < AX1 - 15 && sy > AY0 + 15 && sy < AY1 - 15) break; }
        sx = Math.min(AX1 - 15, Math.max(AX0 + 15, sx)); sy = Math.min(AY1 - 15, Math.max(AY0 + 15, sy));
      } else for (let i = 0; i < 30; i++) { sx = r.uniform(AX0 + 15, AX1 - 15); sy = r.uniform(AY0 + 15, AY1 - 15); if (M.hypot(sx - this.x, sy - this.y) > TUNE.spawnMinDist) break; }
      const kind = this._kind(r.random()), ec = eliteChance(wave), pk = ENEMY[kind].pack || 1;
      this.warn.push([sx, sy, kind, TUNE.spawnWarn, ec > 0 && r.random() < ec]);
      for (let k = 1; k < pk; k++) { const a = 2 * PI * k / (pk - 1); this.warn.push([Math.min(AX1 - 15, Math.max(AX0 + 15, sx + M.cos(a) * 18)), Math.min(AY1 - 15, Math.max(AY0 + 15, sy + M.sin(a) * 18)), kind, TUNE.spawnWarn, false]); }   // 成群的怪：一圈围着第一只
      room -= pk;
    }
    this._planTick();
    for (const w of this.warn) w[3] -= DT;
    for (const w of this.warn) if (w[3] <= 0) this._spawn(w[2], w[0], w[1], w[4], w[5]);
    this.warn = this.warn.filter(w => w[3] > 0);
    for (const p of this.puddles) p[2] -= DT;
    this.puddles = this.puddles.filter(p => p[2] > 0);
    this._groundTick();
    // 怪移动、技能
    const water = this.scene && SCENES[this.scene.id].water;
    if (this.bellT > 0) this.bellT -= DT; if (this.bellBossT > 0) this.bellBossT -= DT;
    this._kolTick();
    for (const e of this.enemies) {
      if (e.enter > 0) { e.enter -= DT; continue; }   // 首领登场：站着亮相、不吃伤害
      if (e.frz > 0) { e.frz -= DT; continue; }       // 被冻住（雪崩）：不动、不放技能
      if (this.bellT > 0 && (e.kind !== "boss" || this.bellBossT > 0)) continue;   // 敲钟：全场定住
      if (water) { e._px = e.x; e._py = e.y; }
      if (e.burn > 0) { e.burn -= DT; e.hp -= e.burnDps * DT; }
      if (e.root > 0) { e.root -= DT; continue; }   // 被定住（貔貅合约）：不动、不放技能，灼烧照算
      if (e.elite && e.hp < e.maxhp && e.hp > 0) e.hp = Math.min(e.maxhp, e.hp + MECH.elite.regen * e.maxhp * DT);
      if (e.rush > 0) { e.rush -= DT; const v = ENEMY[e.kind].speed * e.spd * e.bs * DT; e.x += e.dir[0] * v; e.y += e.dir[1] * v; this._clamp(e); continue; }   // 怪潮踩踏：先直线冲
      if (SPECIAL.has(e.kind) || SPECIAL3.has(e.kind)) { this._moveSpecial(e); continue; }
      const T = this.minions.length ? this._aggro(e) : this, ex = T.x - e.x, ey = T.y - e.y, d = M.hypot(ex, ey) || 1;
      let v = ENEMY[e.kind].speed * e.spd * e.bs * DT;
      if (this.m_block) for (const f of this.m_block) if (M.hypot(f.x - e.x, f.y - e.y) < f.br + e.r) { v *= 1 - f.slow; break; }   // 铁粉 III「挡枪」：身边的怪变慢
      if (T !== this && d < e.r + SUM.mr) v = 0;   // 贴到小弟就停下打它
      e.x += ex / d * v; e.y += ey / d * v;
    }
    if (water) for (const e of this.enemies) {   // 游艇：外圈是水，在水里走的那段按比例缩短
      if (e._px === undefined) continue;
      const W = water.edge, inW = e.x < AX0 + W || e.x > AX1 - W || e.y < AY0 + W || e.y > AY1 - W;
      if (inW) { e.x = e._px + (e.x - e._px) * water.slow; e.y = e._py + (e.y - e._py) * water.slow; }
      e._px = undefined;
    }
    for (const e of this.enemies) if (e.st === "boom") this._explode(e);
    this.enemies = this.enemies.filter(e => e.st !== "gone");
    this._flushNew();
    const es = this.enemies;
    for (let i = 0; i < es.length; i++) {
      const a = es[i];
      for (let j = i + 1; j < es.length; j++) {
        const b = es[j], rr = a.r + b.r, ox = b.x - a.x, oy = b.y - a.y;
        if (ox >= rr || ox <= -rr || oy >= rr || oy <= -rr) continue;
        const d = M.hypot(ox, oy);
        if (0 < d && d < rr) { const p = (rr - d) / 2 / d; a.x -= ox * p; a.y -= oy * p; b.x += ox * p; b.y += oy * p; }
      }
    }
    // 碰到玩家
    if (this.invuln <= 0) {   // 被围：最疼那只全额，其余贴身的每只加 crowd.extra 倍（最多 crowd.max 只）
      let top = null, dsum = [];
      for (const e of this.enemies) {
        if (e.dmg > 0 && !(e.enter > 0) && M.hypot(e.x - this.x, e.y - this.y) < e.r + PR) { const d = e.dmg * e.bd; dsum.push(d); if (!top || d > top.d) top = { e, d }; }
      }
      if (top) {
        const C = P.crowd || { extra: 0, max: 0 }, rest = dsum.sort((a, b) => b - a).slice(1, 1 + C.max);
        this._hurt(top.d + C.extra * rest.reduce((a, b) => a + b, 0), top.e.x, top.e.y);
        if (rest.length) this.events[this.events.length - 1].crowd = rest.length + 1;
        if (this.fx.thorns > 0) this._hit(top.e, this.fx.thorns + Math.max(0, this.stat("armor")), -2);
      }
    }
    this._enemyShots();
    if (this.hp <= 0) { if (this.god) { /* 评估用：血可以变负，不结束 */ } else { this.hp = 0; this.done = true; ev.push({ t: "dead" }); return; } }   // god 只给评估工具用，玩家输入改不了
    // 自己这边的输出：武器、炮台、地雷
    if (this.mute > 0) { this.mute = Math.max(0, this.mute - DT); for (const w of this.weapons) w.cd = Math.max(0, w.cd - DT); }   // 暴富视频播放中：武器不开火（冷却照走）
    else for (let i = 0; i < this.weapons.length; i++) this._weapon(this.weapons[i], i);
    this._turretsTick(); this._minesTick(); this._sanjinTick(); this._lobsTick(); this._minionsTick(); if (this.scene) this._sceneTick(); this._hazardTick(); if (this.strikes.length || this.piggies.length || this._mech2) this._mechTick();
    this._bullets();
    for (const e of this.enemies) if (e.hp <= 0) this._kill(e);
    this.enemies = this.enemies.filter(e => e.hp > 0);
    this._flushNew();
    // 捡东西
    const keep = [], pk = this.pickup();
    for (const g of this.gems) {
      const d = M.hypot(this.x - g[0], this.y - g[1]);
      if (d < P.grab.coin) {   // 待领池：上一波没捡的钱，这一波每捡 1 块就从池里补发 bonus 块，直到池空
        const extra = this.coin_pool > 0 ? Math.min(this.coin_pool, g[2] * B.economy.floorPool.bonus) : 0;
        const pig = this.piggies.length && !g[3] ? this._piggyTake(g[2]) : this.dog ? this._dogTake(g[2]) : 0;   // 存钱罐：一部分先进小猪（砸碎撒出来的币 g[3] = 1，不再进）；养狗：一部分喂狗
        this.coins_picked += g[2];
        if (this.sp.reel && !g[3]) { this.reel_acc += g[2]; while (this.reel_acc >= this.sp.reel.every) { this.reel_acc -= this.sp.reel.every; this._spin(); } }   // 老虎机：每捡 every 个币转一次（转出来的币不算）
        this.coin_pool -= extra; this.coins += g[2] - pig + extra; this.earned += g[2] - pig + extra;
        ev.push(extra ? { t: "coin", amount: g[2] - pig + extra, bonus: extra, ...(pig ? { pig } : {}) } : pig ? { t: "coin", amount: g[2] - pig, pig } : { t: "coin", amount: g[2] });
        if (this.fx.pickCoin.length) this._onPickup("coin"); continue;
      }
      if (d < pk) { g[0] += (this.x - g[0]) / d * P.magnet.coin * DT; g[1] += (this.y - g[1]) / d * P.magnet.coin * DT; }
      keep.push(g);
    }
    this.gems = keep; if (this._spillQ.length) { for (const q of this._spillQ) this.gems.push(q); this._spillQ = []; }
    const hk = [];
    for (const h of this.hearts) {
      if (M.hypot(this.x - h[0], this.y - h[1]) < P.grab.heart) { const a = (h[2] + CONSUMABLES.hongbao.healPct * this.maxhp()) * this.heartHealMult(); if (a > 0) this._heal(a); this.hearts_got++; ev.push({ t: "heart", amount: Math.round(a * 10) / 10 }); if (this.fx.pickHeart.length) this._onPickup("heart"); continue; }
      h[3] -= DT; if (h[3] > 0) hk.push(h);
    }
    this.hearts = hk;
    if (this.crate_drops.length) {
      const ck = [];
      for (const c of this.crate_drops) {
        const d = M.hypot(this.x - c[0], this.y - c[1]);
        if (d < P.grab.crate) { this.crates++; ev.push({ t: "crate", n: this.crates }); if (this.fx.pickCrate.length) this._onPickup("crate"); continue; }
        if (d < pk) { c[0] += (this.x - c[0]) / d * P.magnet.crate * DT; c[1] += (this.y - c[1]) / d * P.magnet.crate * DT; }
        ck.push(c);
      }
      this.crate_drops = ck;
    }
    if (this._shockQ.length) { const q = this._shockQ; this._shockQ = []; for (const lv of q) this._lvShock(lv); }   // 上币不完：这一格升的级，各放一圈冲击波
    if (this._mechKill) { this._mechKill = false; for (const e of this.enemies) if (e.hp <= 0) this._kill(e); this.enemies = this.enemies.filter(e => e.hp > 0); this._flushNew(); }   // 捡东西触发的机制伤害打死的怪，这一格就结算
    if (this.wave_t >= len) this._endWave();
  }
  // 幸运对掉落（空投箱、红包）的加成：越堆越不值钱。加成 = max × L / (L + half)，L 是正的幸运；永远到不了 max
  dropLuck() { const L = Math.max(0, this.stat("luck")), D = CONSUMABLES.luckCurve; return D.max * L / (L + D.half); }
  _flushNew() { if (this._newE.length) { const n = this._newE; this._newE = []; for (const a of n) this._spawn(a[0], a[1], a[2], false, a[3]); } }

  _kind(u) {
    const items = mixV3(this.wave).slice().sort((a, b) => (a[0] === "chaser" ? -a[1] : a[1]) - (b[0] === "chaser" ? -b[1] : b[1]));
    let acc = 0; for (const [k, p] of items) { acc += p; if (u < acc) return k; }
    return "chaser";
  }
  // opt（第二批小怪和怪潮用）：tide 怪潮里的、rush [dx, dy, 秒] 先直线冲、hpf 血量再乘、rf 半径再乘、loot 掉落再乘、gen 月球币第几代
  _spawn(kind, x, y, elite, opt) {
    const s = ENEMY[kind], E = MECH.elite, o = opt || {};
    if (kind === "boss" || (TREASURE && kind === TREASURE.kind)) elite = false;
    const minion = kind !== "boss" && !(TREASURE && kind === TREASURE.kind);   // 数量翻倍的折算只算普通怪
    let hp = pyRound(s.hp * hpMult(this.wave) * (elite ? E.hp : 1) * (minion ? (TUNE.minionHp ?? 1) * (o.tide ? TIDES.hp : 1) * (o.hpf ?? 1) : 1));
    if (kind === "boss" && this.wave >= FINAL_WAVE) hp = pyRound(hp * B.run.finalBoss.hp);
    else if (kind === "boss" && B.bossAI.hp[this.wave]) hp = pyRound(hp * B.bossAI.hp[this.wave]);
    hp = Math.max(1, hp);
    const RG = MECH3.rage, rage = !!(elite && RG && this.wave >= RG.from && (((this._eid + 1) * 2654435761) >>> 0) % 1000 < RG.chance * 1000);   // 精英「爆仓」词缀（按怪的编号定，不动随机数）
    const em = (elite ? E.dmg : 1) * (rage ? RG.dmg : 1);   // 不打折的伤害倍数：高伤害怪的大招用
    const r = (elite ? s.r * E.r : s.r) * (o.rf ?? 1), dm = em * (minion ? (TUNE.minionDmg ?? 1) : 1);
    x = Math.min(AX1 - r, Math.max(AX0 + r, x)); y = Math.min(AY1 - r, Math.max(AY0 + r, y));
    this.enemies.push({ kind, look: s.look || kind, x, y, hp, maxhp: hp, st: "walk", tm: 0, cd: 1.0, dir: [0, 0], side: this.enemies.length % 2 ? 1 : -1, id: ++this._eid,
                        elite: !!elite, rage, r, r0: r, spd: spdMult(this.wave) * (elite ? E.speed : 1), dmg: s.dmg * dmgMult(this.wave) * dm, dm, em, burn: 0, burnDps: 0, made: 0,
                        loot: (minion ? (TUNE.loot ?? 1) * (o.tide ? TIDES.loot : 1) : 1) * (o.loot ?? 1), gen: o.gen || 0, peg: false, stolen: 0, tide: !!o.tide, bs: 1, bd: 1 });   // bs / bd：喊单 KOL 光环给的速度、伤害倍数
    const ne = this.enemies[this.enemies.length - 1];
    if (o.rush) { ne.dir = [o.rush[0], o.rush[1]]; ne.rush = o.rush[2]; }
    if (TREASURE && kind === TREASURE.kind) { ne.life = TREASURE.life; ne.cd = 0; }
    if (elite) this.events.push(rage ? { t: "elite", kind, x, y, rage: true } : { t: "elite", kind, x, y });
    if (kind === "boss") { this.enemies[this.enemies.length - 1].enter = TUNE.bossEntry; this.events.push({ t: "boss_spawn", id: this._eid, enter: TUNE.bossEntry }); }
  }
  // 自伤（道具和武器的代价）：直接掉血，不吃护甲闪避、不给无敌
  _selfHurt(n, why) {   // 无敌时不掉，掉了也给一次受击无敌（不然一堆小爆炸同时炸到会一下掉很多）
    if (this.invuln > 0) return;
    this.hp -= n; this.damage_taken += n; this.invuln = P.hitInvuln; this.events.push({ t: "self_hurt", amount: n, why });
  }
  _hurt(raw, fx, fy) {
    this.invuln = P.hitInvuln;
    const CO = this.sp.courier; if (CO && this.still_t > CO.still) raw *= 1 + CO.stillHurt;   // 跑腿不完：站着不动超过 still 秒，受到伤害 +stillHurt
    const dg = this.dodge();
    if (dg > 0 && this.crng.random() < dg / 100) { this.events.push({ t: "dodge" }); return; }
    const ar = this.stat("armor"), K = P.armorK;
    let taken = ar >= 0 ? raw * K / (K + ar) : raw * (1 - ar / K);   // 护甲 a 点：受到伤害 × K / (K + a)
    if (this.minions.length) { const f = this._guardFan(); if (f) { const sh = taken * WEAPONS[f.wid].guard; taken -= sh; this._mHurt(f, sh, true); this.events.push({ t: "guard", id: f.id, amount: Math.round(sh * 10) / 10 }); } }   // 铁粉 IV「护主」：替你挨一部分
    this.hp -= taken; this.damage_taken += taken;
    this.events.push({ t: "hurt", amount: Math.round(taken * 10) / 10, from: [fx - this.x, fy - this.y] });
    if (this.sp.heat) { const lose = Math.floor(this.heat / 2); this.heat_t = 0; if (lose) { this.heat -= lose; this.events.push({ t: "heat", n: this.heat, lost: lose }); } }   // 直播：挨打掉一半热度
    const mc = this.sp.marginCall;   // 合约：每波第一次致命伤花钱保命，钱不够就爆仓
    if (mc && this.hp <= 0 && this.mc_wave !== this.wave) {
      const cost = Math.max(mc.min, Math.floor(Math.max(0, this.coins) * mc.frac));
      if (this.coins >= cost) { this.coins -= cost; this.spent += cost; this.hp = mc.hp; this.mc_wave = this.wave; this.invuln = Math.max(this.invuln, P.hitInvuln * 2); this.events.push({ t: "margin_call", cost, hp: mc.hp }); }
      else this.events.push({ t: "liquidated", coins: this.coins });
    }
  }
  _kill(e) {
    const M = this.M;
    this.kills++;
    const v0 = ENEMY[e.kind].coin * (e.elite ? MECH.elite.coin : 1) * e.loot;   // loot：数量翻倍后每只掉一半；月球币分出来的为 0
    this.luck_acc += v0 * coinRate(this.wave) * (1 + this.stat("luck") / 100) * (1 + this.fx.coinBoost / 100) * (this.sp.killCoin ?? 1);   // 割韭菜不完：怪不掉钱；跑腿不完：掉一半
    if (this.sp.leek && e.loot > 0) { this.leeks.push([e.x, e.y, 0, e.loot]); if (this.leeks.length > this.sp.leek.max) this.leeks.shift(); }   // 割韭菜不完：原地留韭菜根（太多了最老的先枯）
    const v = Math.trunc(this.luck_acc); this.luck_acc -= v;
    if (v) this.gems.push([e.x, e.y, v]);
    const H = CONSUMABLES.hongbao, C = CONSUMABLES.crate, lb = this.dropLuck();
    if (this.crng.random() < this.fx.dropHeal * (1 + lb / 2) * e.loot * this.hb.rate && this.drops_wave.heart < this.heartCap()) { this.drops_wave.heart++; this.hearts.push([e.x, e.y, H.heal + this.fx.heartHeal, this.heartLife()]); }   // 抢红包不完：掉率、上限、寿命改倍数（M5）
    let nc = e.kind === "boss" ? C.boss : e.elite ? C.elite : (this.crng.random() < C.base * (1 + lb) * e.loot ? 1 : 0);
    if (nc && e.kind !== "boss") { nc = Math.min(nc, Math.max(0, C.waveMax - this.drops_wave.crate)); this.drops_wave.crate += nc; }   // 首领的箱子不占每波上限
    for (let k = 0; k < nc; k++) { this.crate_drops.push([e.x + k * 12, e.y]); this.events.push({ t: "crate_drop", x: e.x, y: e.y }); }
    if (e.carry) { this.gems.push([e.x, e.y, e.carry]); this.events.push({ t: "coin_land", x: Math.round(e.x), y: Math.round(e.y), sanjin: e.carry }); e.carry = 0; }
    for (const kb of this.fx.killBoom) {
      if (this.crng.random() < kb.chance) {
        const kr = this.blastR(kb.r);
        this.events.push({ t: "explode", x: e.x, y: e.y, r: kr, mine: true });
        const dmg = (kb.dmg + (kb.waveDmg || 0) * this.wave) * Math.max(CMB.dmgFloor, 1 + this.stat("dmg") / 100);
        for (const o of this.enemies) if (o !== e && o.hp > 0 && M.hypot(o.x - e.x, o.y - e.y) < kr + o.r) this._hit(o, dmg, -3);
        if (this.fx.selfBoom && M.hypot(this.x - e.x, this.y - e.y) < 60) this._selfHurt(this.fx.selfBoom, "boom");   // 一键清仓的代价：身边 60 内炸到自己
      }
    }
    this._kill3(e);
    if (e.kind === "splitter") {
      for (let k = 0; k < MECH.split.n; k++) { const a = 2 * PI * k / MECH.split.n; this._newE.push([MECH.split.kind, e.x + M.cos(a) * 14, e.y + M.sin(a) * 14]); }
      this.events.push({ t: "split", x: e.x, y: e.y });
    }
    this._gainXp(v0);
    if (this.scene) this._sceneKill(e);
    this.events.push({ t: "kill", kind: e.kind, elite: e.elite, x: e.x, y: e.y, id: e.id });
    if (e.kind === "boss") this.events.push(e.sb ? { t: "boss_kill", scene: e.sb } : { t: "boss_kill" });
    if (e.sb) { const SB = B.sceneBoss, n = SB.coins + SB.perWave * this.wave; for (let k = 0; k < 6; k++) { const a = k * PI / 3; this.gems.push([e.x + Math.cos(a) * 24, e.y + Math.sin(a) * 24, Math.floor(n / 6) + (k < n % 6 ? 1 : 0)]); } this.events.push({ t: "cash_rain", x: Math.round(e.x), y: Math.round(e.y), r: 30, boss: true }); }
  }
  // 对一个怪造成伤害（护盘减伤、暴击、吸血都在这里）。slot：武器槽序号；-1 炮台，-2 反伤，-3 爆炸，-4 地雷
  // 草原大迁徙：动物群从一边横穿到另一边（自己的随机数流，不影响战斗随机数）
  herdFront() { const h = this.herd, W = AX1 - AX0, d = SCENES[this.scene.id].herd.dur; return h.dir > 0 ? AX0 + W * h.t / d : AX1 - W * h.t / d; }
  _herdTick() {
    const H = SCENES[this.scene.id].herd;
    this._herdSlow = false;
    if (!this.herd) {
      this.herd_t += DT; if (this.herd_t < H.every) return;
      this.herd_t = 0; this.herd_n++;
      const rr = new PyRandom(this.seed * 7919 + this.wave * 31 + 7 + this.herd_n * 1009);
      const y = rr.uniform(AY0 + H.band / 2, AY1 - H.band / 2), dir = rr.random() < 0.5 ? 1 : -1;
      this.herd = { n: this.herd_n, y, dir, t: 0 };
      this.events.push({ t: H.ev || "herd", y: Math.round(y), dir, dur: H.dur, band: H.band });
      return;
    }
    const h = this.herd; h.t += DT;
    const fx = this.herdFront();
    for (const e of this.enemies) {
      if (e.hp <= 0 || e.herd === h.n || Math.abs(e.y - h.y) > H.band / 2 || Math.abs(e.x - fx) > 30) continue;
      e.herd = h.n; this._hit(e, e.maxhp * (e.kind === "boss" ? H.bossDmg : H.dmg), -6);
      e.x = Math.min(AX1 - 10, Math.max(AX0 + 10, e.x + h.dir * H.push * this.knockMult()));
      if (H.freeze && e.kind !== "boss") e.frz = Math.max(e.frz || 0, H.freeze);
    }
    this._herdSlow = Math.abs(this.y - h.y) < H.band / 2 + PR && Math.abs(this.x - fx) < 40;
    if (h.t >= H.dur) { this.herd = null; this._herdSlow = false; }
  }
  knockMult() { return this.scene && SCENES[this.scene.id].knock || 1; }
  // 每波开场：场景玩法的计时和这一波的安排（场景自己的随机数流，种子 +13）
  _sceneWave() {
    this.sc = null; this.cheer = 0; this.bellT = 0; this.bellBossT = 0;
    if (!this.scene) return;
    const S = SCENES[this.scene.id], rr = new PyRandom(this.seed * 7919 + this.wave * 31 + 13), len = waveLen(this.wave), at = n => { const a = []; for (let i = 0; i < n; i++) a.push(rr.uniform(0.1, 0.85) * len); return a.sort((p, q) => p - q); };
    this.sc = { rr, t: 0, rain: S.cashRain ? at(S.cashRain.n[0] + Math.floor(rr.random() * (S.cashRain.n[1] - S.cashRain.n[0] + 1))) : [], hb: S.hongbao ? at(S.hongbao.n) : [],
                champ: 0, met: 0, meteors: [], bell: S.bell ? S.bell.every : 0, kills: [] };
    if (S.bell) this._bell(S.bell);
  }
  _bell(B) { this.bellT = B.sec; this.bellBossT = B.bossSec; this.events.push({ t: "bell", sec: B.sec }); }
  _sceneTick() {
    const S = SCENES[this.scene.id], c = this.sc, M = this.M, ev = this.events;
    if (S.herd) this._herdTick();
    if (!c) return;
    const rr = c.rr; c.t += DT;
    if (this.cheer > 0) this.cheer -= DT;
    const rnd = m => [rr.uniform(AX0 + m, AX1 - m), rr.uniform(AY0 + m, AY1 - m)];
    while (c.rain.length && c.rain[0] <= c.t) {   // 别墅：宾客撒钱
      c.rain.shift(); const R = S.cashRain, [x, y] = rnd(60), total = Math.max(R.piles, Math.round(R.coins + R.perWave * this.wave));
      for (let k = 0; k < R.piles; k++) { const a = rr.random() * 2 * Math.PI, d = rr.random() * R.r, v = Math.floor(total / R.piles) + (k < total % R.piles ? 1 : 0); if (v) this.gems.push([x + M.cos(a) * d, y + M.sin(a) * d, v]); }
      ev.push({ t: "cash_rain", x: Math.round(x), y: Math.round(y), r: R.r });
    }
    while (c.hb.length && c.hb[0] <= c.t) {   // 演唱会：粉丝扔红包
      c.hb.shift(); const H = CONSUMABLES.hongbao, [x, y] = rnd(60);
      this.hearts.push([x, y, H.heal + this.fx.heartHeal, this.heartLife()]); ev.push({ t: "heart_drop", x: Math.round(x), y: Math.round(y), scene: true });
    }
    if (S.champagne) {   // 游艇：香槟把身边的怪喷开
      const C = S.champagne; c.champ += DT;
      if (c.champ >= C.every) {
        c.champ = 0; const push = C.push * this.knockMult();
        for (const e of this.enemies) { if (e.enter > 0) continue; const dx = e.x - this.x, dy = e.y - this.y, d = M.hypot(dx, dy); if (d >= C.r) continue; const ux = d > 0 ? dx / d : 1, uy = d > 0 ? dy / d : 0; e.x += ux * push; e.y += uy * push; this._clamp(e); }
        ev.push({ t: "champagne", x: Math.round(this.x), y: Math.round(this.y), r: C.r });
      }
    }
    if (S.meteor) {   // 登月：陨石砸怪最多的地方（随机挑一只怪当目标），先预警
      const Mt = S.meteor; c.met += DT;
      if (c.met >= Mt.every) {
        c.met = 0; const cand = this.enemies.filter(e => e.hp > 0 && e.kind !== "boss");
        const [x, y] = cand.length ? (e => [e.x, e.y])(cand[Math.floor(rr.random() * cand.length)]) : rnd(80);
        c.meteors.push([x, y, Mt.delay]); ev.push({ t: "meteor", x: Math.round(x), y: Math.round(y), r: Mt.r, delay: Mt.delay });
      }
      for (const m of c.meteors) {
        m[2] -= DT; if (m[2] > 0) continue;
        for (const e of this.enemies) if (e.hp > 0 && M.hypot(e.x - m[0], e.y - m[1]) < Mt.r + e.r) this._hit(e, e.maxhp * (e.kind === "boss" ? Mt.bossDmg : Mt.dmg), -7);
        ev.push({ t: "explode", x: Math.round(m[0]), y: Math.round(m[1]), r: Mt.r, meteor: true });
      }
      c.meteors = c.meteors.filter(m => m[2] > 0);
    }
    if (S.bell) { c.bell -= DT; if (c.bell <= 0) { c.bell = S.bell.every; this._bell(S.bell); } }
    const SB = B.sceneBoss;   // 场景首领（2026-12-13 Dylan：暴富场景要有特色首领）：场景期间每波（首领波除外）出一只，打死掉一大把钱
    if (SB && SB[this.scene.id] && !c.sbDone && !bossWave(this.wave) && c.t >= SB.at * waveLen(this.wave)) {
      c.sbDone = true; const a = rr.random() * 2 * Math.PI, x = Math.max(AX0 + 40, Math.min(AX1 - 40, this.x + M.cos(a) * 240)), y = Math.max(AY0 + 40, Math.min(AY1 - 40, this.y + M.sin(a) * 240));
      this._spawn("boss", x, y, false); const e = this.enemies[this.enemies.length - 1];
      e.sb = this.scene.id; e.maxhp = e.hp = Math.max(1, pyRound(e.maxhp * SB.hp));
      ev.push({ t: "scene_boss", id: e.id, scene: this.scene.id, name: SB[this.scene.id].name });
    }
  }
  // 杀怪时的场景玩法：赌场老虎机、演唱会连杀欢呼
  _sceneKill(e) {
    const S = SCENES[this.scene.id], c = this.sc; if (!c) return;
    if (S.slot) {
      const L = S.slot, u = c.rr.random();
      let res = null;
      if (u < L.jackpot) { res = "jackpot"; this.gems.push([e.x, e.y, L.jackpotCoins]); }
      else if (u < L.jackpot + L.heal) { res = "heal"; this._heal(1); }
      else if (u < L.jackpot + L.heal + L.coin) { res = "coin"; this.gems.push([e.x, e.y, 1]); }
      if (res) this.events.push({ t: "slot", x: Math.round(e.x), y: Math.round(e.y), result: res });
    }
    if (S.cheer) {
      const C = S.cheer; c.kills.push(this.t); while (c.kills.length && c.kills[0] < this.t - C.window) c.kills.shift();
      if (c.kills.length >= C.kills && this.cheer <= 0) { this.cheer = C.sec; c.kills = []; this.events.push({ t: "cheer", sec: C.sec }); }
    }
  }
  _hit(e, dmg, slot, force) {   // force：这一下必暴击（近战升阶效果）
    if (e.enter > 0) { this.events.push({ t: "immune", id: e.id, x: e.x, y: e.y }); return; }
    if (e.peg) { e.peg = false; this.events.push({ t: "peg_break", id: e.id, x: e.x, y: e.y }); return; }   // 泰达叔的担保：挡掉这一下
    for (const o of this.enemies) if (o.kind === "shield" && o !== e && o.hp > 0 && this.M.hypot(o.x - e.x, o.y - e.y) < MECH.shield.radius) { dmg *= MECH.shield.mult; break; }
    if (e.kind === "btc") { const F = MECH3.btc.floor; dmg *= F + (1 - F) * Math.max(0, e.hp / e.maxhp); }   // 大饼：血越少越硬
    if (e.st === "down") dmg *= MECH3.sol.mult;
    if (e.kind === "charger" && (e.st === "wind" || e.st === "dash")) dmg *= MECH2.charge.armor ?? 1;           // 重骑兵冲锋时披甲                                                            // 大索死机：吃双倍
    const cr = this.stat("crit");
    let crit = false;
    if (slot >= 0 && (force || (cr > 0 && this.crng.random() < cr / 100))) { dmg *= CMB.critMult; crit = true; }
    if (TREASURE && e.kind === TREASURE.kind) dmg = Math.min(dmg, TREASURE.hitCap * e.maxhp);           // 宝物怪：每一击最多掉这么多
    e.hp -= dmg; this.dmg_all += dmg; if (slot === -6) this.dmg_summon += dmg; else if (slot === -9) { this.dmg_mech += dmg; this._mechKill = true; }   // -9 = 机制伤害（M7，前端飘金字）
    const ls = Math.min(P.caps.lifesteal, this.stat("lifesteal"));
    if ((slot >= 0 || (slot === -6 && this.fx.minionLs)) && ls > 0 && this.ls_cd <= 0 && this.hp < this.maxhp() && this.crng.random() < ls / 100) { this._heal(1); this.ls_cd = P.lifestealCd; this.events.push({ t: "heal" }); }
    const mh = this.sp.meleeHeal;   // 地推：近身武器命中有几率回 1 血（不吃吸血冷却）
    if (mh && slot >= 0 && this.weapons[slot] && this.isClose(this.weapons[slot].id) && this.hp < this.maxhp() && this.crng.random() < mh) { this._heal(1); this.events.push({ t: "heal", melee: true }); }
    this.events.push({ t: "hit", id: e.id, x: e.x, y: e.y, dmg: Math.round(dmg * 10) / 10, crit, slot });
    if (this.meleeSet && slot >= 0 && this.weapons[slot] && WEAPONS[this.weapons[slot].id].tags.includes("melee")) {   // 近战套装 3 / 4 把的机制
      const S = TAGS.melee;
      if (e.hp > 0) { if (this.meleeSet >= 2 && S.set3) this._knock(e, this.x, this.y, S.set3.knock); }
      else if (!e.mk && this.meleeSet >= 3 && S.set4) { e.mk = true; if (this.hp < this.maxhp() && this.crng.random() < S.set4.killHeal) { this._heal(1); this.events.push({ t: "heal", melee: true }); } }
    }
    return crit;
  }
  // ---------- 机制伤害（docs/角色/机制型角色设计.md 第 5 节 M1–M3、M5、M7、M8） ----------
  // 机制伤害只乘 mechMult（手续费上调），不吃武器伤害 %、不吃暴击（_hit 的 slot = -9 不过暴击）；随机目标都用 crng 抽，回放对得上
  mechMult() { return Math.max(0, 1 + this.fx.mechDmg / 100) * (B.mechDmg ? Math.pow(hpMult(this.wave), B.mechDmg.waveExp) : 1); }   // 手续费上调 × 跟着怪血长
  _scaleVal(scale) { let s = 0; for (const [k, a] of Object.entries(scale || {})) s += a * (k === "maxhp" ? this.maxhp() : Math.max(0, this.stat(k))); return s; }
  mechDmgOf(d) { return (d.dmg + this._scaleVal(d.scale)) * this.mechMult(); }
  heartHealMult() { return this.hb.heal * Math.max(0, 1 + this.fx.heartHealPct / 100); }
  heartCap() { return this.hb.cap === 1 ? CONSUMABLES.hongbao.waveMax : Math.round(CONSUMABLES.hongbao.waveMax * this.hb.cap); }
  heartLife() { const L = CONSUMABLES.hongbao.life; return this.hb.life === 1 ? (this.fx.heartLife || L) : Math.min(this.fx.heartLife || Infinity, L * this.hb.life); }
  _heal(a) {   // 所有回血都走这里；枸杞保温杯按回的量（满血溢出也算）电怪（M2）
    this.hp = Math.min(this.maxhp(), this.hp + a);
    if (this.fx.onHeal.length) this.fx.onHeal.forEach((d, i) => { this.heal_accs[i] = (this.heal_accs[i] || 0) + a; while (this.heal_accs[i] >= d.per) { this.heal_accs[i] -= d.per; this._zap(this.mechDmgOf(d), "heal"); } });
  }
  _randomEnemy() { let n = 0; for (const e of this.enemies) if (e.hp > 0 && !(e.enter > 0)) n++; if (!n) return null; let k = Math.floor(this.crng.random() * n); for (const e of this.enemies) if (e.hp > 0 && !(e.enter > 0) && k-- === 0) return e; return null; }
  _zap(dmg, src) { const e = this._randomEnemy(); if (!e) return; this.zaps_n++; this.events.push({ t: "zap", x0: Math.round(this.x), y0: Math.round(this.y), x: Math.round(e.x), y: Math.round(e.y), src }); this._hit(e, dmg, -9); }
  _mechBlast(x, y, r, dmg, knock, src) {
    this.events.push({ t: "explode", x: Math.round(x), y: Math.round(y), r, mech: src });
    for (const e of this.enemies) if (e.hp > 0 && this.M.hypot(e.x - x, e.y - y) < r + e.r) { this._hit(e, dmg, -9); if (knock) this._knock(e, x, y, knock); }
  }
  _onPickup(kind) {   // M1：捡到币 / 红包 / 空投箱
    const L = kind === "coin" ? this.fx.pickCoin : kind === "heart" ? this.fx.pickHeart : this.fx.pickCrate;
    for (const d of L) {
      if (d.chance !== undefined && d.chance < 1 && this.crng.random() >= d.chance) continue;
      if (d.kind === "zap") this._zap(this.mechDmgOf(d), kind);
      else if (d.kind === "blast") this._mechBlast(this.x, this.y, this.blastR(d.r), this.mechDmgOf(d), d.knock || 0, kind);
      else if (d.kind === "strike") { const e = this._randomEnemy(), x = e ? e.x : this.x, y = e ? e.y : this.y, r = this.blastR(d.r || 60), t = d.delay ?? 1; this.strikes.push([x, y, t, this.mechDmgOf(d), r]); this.events.push({ t: "strike_warn", x: Math.round(x), y: Math.round(y), r, delay: t }); }
      else if (d.kind === "reload") for (const w of this.weapons) w.cd = 0;
    }
  }
  _mechTick() {
    if (this.strikes.length) { const keep = []; for (const s of this.strikes) { s[2] -= DT; if (s[2] > 0) keep.push(s); else this._mechBlast(s[0], s[1], s[4], s[3], 0, "strike"); } this.strikes = keep; }
    if (this._mech2) this._mech2Tick();
    const P = this.sp.goldpig; if (!P) return;
    this.piggies.forEach((p, i) => {   // 跟在身后：第一只跟你，后面的跟前一只，保持 follow 距离
      if (p.arm > 0) {   // 存满了：冲向 seek 以内离小猪最近的怪，碰到就砸；fuse 秒内没碰到就原地砸
        p.arm -= DT; let tg = null, bd = P.seek || 0;
        for (const e of this.enemies) { if (e.hp <= 0) continue; const d = this.M.hypot(e.x - p.x, e.y - p.y); if (d < bd) { bd = d; tg = e; } }
        if (tg && bd > tg.r + 12) { const st = Math.min(bd, (P.dash || 0) * DT); p.x += (tg.x - p.x) / bd * st; p.y += (tg.y - p.y) / bd * st; }
        if ((tg && bd <= tg.r + 12) || p.arm <= 0) { p.arm = 0; this._piggySmash(p); }
        return;
      }
      const t = i ? this.piggies[i - 1] : this, dx = p.x - t.x, dy = p.y - t.y, d = this.M.hypot(dx, dy);
      if (d > P.follow) { const k = Math.min(1, 8 * DT); p.x += (t.x + dx / d * P.follow - p.x) * k; p.y += (t.y + dy / d * P.follow - p.y) * k; }
      if (p.cd > 0) p.cd = Math.max(0, p.cd - DT);
    });
  }
  piggyCap() { return Math.max(5, this.sp.goldpig.cap + this.fx.piggyCap); }
  _piggySync() { const P = this.sp.goldpig; if (!P) return; while (this.piggies.length < 1 + this.fx.piggyExtra) this.piggies.push({ x: this.x, y: this.y + P.follow * (this.piggies.length + 1), coins: 0, cd: 0 }); }
  _piggyTake(v) {   // 这个币有多少进小猪（按比例累计，凑满 1 个才进）；轮流存进还没砸碎的小猪
    const P = this.sp.goldpig; this.piggy_acc += v * Math.min(1, P.frac + this.fx.piggyFrac);
    const dep = Math.min(v, Math.floor(this.piggy_acc + 1e-9)); if (dep <= 0) return 0;
    const n = this.piggies.length; let p = null;
    for (let k = 0; k < n && !p; k++) { const q = this.piggies[(this.piggy_turn + k) % n]; if (q.cd <= 0) { p = q; this.piggy_turn = (this.piggy_turn + k + 1) % n; } }
    if (!p) return 0;
    this.piggy_acc -= dep; p.coins += dep;
    if (p.coins >= this.piggyCap()) { if (this.sp.goldpig.fuse) { p.arm = this.sp.goldpig.fuse; p.cd = 1e9; this.events.push({ t: "piggy_arm", x: Math.round(p.x), y: Math.round(p.y) }); } else this._piggySmash(p); }   // 存满：冲向最近的怪再砸（fuse = 0 就原地砸）
    return dep;
  }
  _piggySmash(p) {   // 存满：按存的币炸一圈，币撒回地上（打标记，不再进小猪），过 respawn 秒重新开始存
    const P = this.sp.goldpig, n = p.coins, r = this.blastR(P.r), dmg = (n * P.perCoin + this._scaleVal(P.scale)) * (1 + this.fx.piggyMult) * this.mechMult();
    this.piggy_smash_n++; this.events.push({ t: "piggy_smash", x: Math.round(p.x), y: Math.round(p.y), r, coins: n, dmg: Math.round(dmg) });
    this._mechBlast(p.x, p.y, r, dmg, 0, "piggy");
    const k = Math.min(n, 8);
    for (let i = 0; i < k; i++) { const a = 2 * PI * i / k, v = Math.floor(n / k) + (i < n % k ? 1 : 0); this._spillQ.push([Math.min(AX1 - 8, Math.max(AX0 + 8, p.x + this.M.cos(a) * 30)), Math.min(AY1 - 8, Math.max(AY0 + 8, p.y + this.M.sin(a) * 30)), v, 1]); }
    p.coins = 0; p.cd = P.respawn;
  }
  // ---------- 机制型第二批：韭菜、小狗、老虎机、转账包、升级冲击波（伤害都走 slot -9 机制伤害） ----------
  xpNext() { let n = this.sp.xpNeed ? xpNeed(this.level) * this.sp.xpNeed : xpNeed(this.level); if (this.fx.xpNeed) n *= 1 + this.fx.xpNeed / 100; return n; }   // 上币不完：升级经验 ×xpNeed；名师指点 / 通识教育：升级经验 +%
  // 经验倍数 = (1 + 经验 %) × 角色倍数（捡币不完 ×0.7）；最低 0.1。经验流派（docs/流派设计.md 2.16 节）
  xpMult() { const v = this.stat("xp"); let m = v ? Math.max(0.1, 1 + v / 100) : 1; if (this.sp.xpMult !== undefined) m *= this.sp.xpMult; return m; }
  _gainXp(v) {
    this.xp += v * this.xpMult();
    while (this.xp >= this.xpNext()) {
      this.xp -= this.xpNext(); this.level++; this.pending_levels++;
      if (!this.fx.noLvHp) { this.st.maxhp += P.levelMaxhp; this.hp += P.levelMaxhp; }   // 从业年限：升级不再送最大生命
      this.events.push({ t: "levelup", level: this.level });
      if (this.sp.lvShock) this._shockQ.push(this.level);
    }
  }
  _dropCoin(x, y, v) { this.mcoin_acc += v; const n = Math.floor(this.mcoin_acc + 1e-9); if (n > 0) { this.mcoin_acc -= n; this.gems.push([x, y, n]); } }   // 机制掉钱：零头攒着，凑满 1 个才掉
  _mech2Tick() {
    const M = this.M, L = this.sp.leek;
    if (L && this.leeks.length) {   // 韭菜：根 grow 秒长成；长成后 life 秒内走上去就割，过了就枯
      const keep = [];
      for (const k of this.leeks) {
        k[2] += DT; if (k[2] >= L.grow + L.life) continue;
        if (k[2] >= L.grow && M.hypot(this.x - k[0], this.y - k[1]) < L.grab + PR) { this._leekCut(k); continue; }
        keep.push(k);
      }
      this.leeks = keep;
    }
    if (this.dog) this._dogTick();
    const C = this.sp.courier;
    if (C) {   // 跑腿：每走 per 丢一个包，delay 秒后炸，炸完掉币
      while (this.walk_acc >= C.per) { this.walk_acc -= C.per; this.parcels.push([this.x, this.y, C.delay]); this.events.push({ t: "parcel", x: Math.round(this.x), y: Math.round(this.y), delay: C.delay }); }
      if (this.parcels.length) {
        const keep = [];
        for (const q of this.parcels) { q[2] -= DT; if (q[2] > 0) { keep.push(q); continue; } this._mechBlast(q[0], q[1], this.blastR(C.r), C.dmg * Math.max(0, 1 + this.stat("speed") / 100) * this.mechMult(), 0, "parcel"); this._dropCoin(q[0], q[1], C.coin); }
        this.parcels = keep;
      }
    }
  }
  _leekCut(k) {   // 割韭菜：以韭菜为中心横扫一圈，掉币（每 perHarvest 收获多 1 个；数量翻倍后的小怪掉一半，同 loot）
    const L = this.sp.leek, r = this.blastR(L.r);
    this.leek_n++; this.events.push({ t: "leek_cut", x: Math.round(k[0]), y: Math.round(k[1]), r });
    this._mechBlast(k[0], k[1], r, (L.dmg + this._scaleVal(L.scale)) * this.mechMult(), 0, "leek");
    this._dropCoin(k[0], k[1], (L.coin + Math.floor(Math.max(0, this.stat("harvest")) / L.perHarvest)) * k[3]);
  }
  _dogSync() { const D = this.sp.dog; if (D && !this.dog) this.dog = { x: this.x - 26, y: this.y + 18, lv: 0, fed: 0, hp: D.hp, cd: 0, down: 0, inv: 0, bite: 0 }; }
  dogR() { const D = this.sp.dog; return D.size * (1 + D.sizeLv * this.dog.lv); }
  dogMaxHp() { const D = this.sp.dog; return D.hp + D.hpLv * this.dog.lv; }
  dogDmg() { const D = this.sp.dog; return (D.dmg + D.dmgLv * this.dog.lv) * (1 + D.harvestPct / 100 * Math.max(0, this.stat("harvest"))) * this.mechMult(); }
  dogCd() { const D = this.sp.dog; return D.cd / (1 + D.spdLv * this.dog.lv); }
  _dogTake(v) {   // 捡到的币按 feed 比例喂狗（零头攒着）；每喂 per 个升一级，满级就不再吃
    const D = this.sp.dog, d = this.dog; if (d.lv >= D.maxLv) return 0;
    this.dog_acc += v * D.feed; const n = Math.min(v, Math.floor(this.dog_acc + 1e-9)); if (n <= 0) return 0;
    this.dog_acc -= n; d.fed += n;
    while (d.fed >= D.per && d.lv < D.maxLv) { d.fed -= D.per; d.lv++; if (!d.down) d.hp += D.hpLv; this.events.push({ t: "dog_lv", lv: d.lv, x: Math.round(d.x), y: Math.round(d.y) }); }
    return n;
  }
  _dogTick() {
    const D = this.sp.dog, d = this.dog, M = this.M;
    if (d.down > 0) { d.down -= DT; if (d.down <= 0) { d.down = 0; d.hp = this.dogMaxHp(); d.x = this.x - 26; d.y = this.y + 18; this.events.push({ t: "dog_up", x: Math.round(d.x), y: Math.round(d.y) }); } return; }
    d.cd = Math.max(0, d.cd - DT); d.inv = Math.max(0, d.inv - DT); d.bite = Math.max(0, d.bite - DT);
    let tg = null, bd = Infinity;   // 追离你 leash 以内、离狗最近的怪；没有就回你身边
    for (const e of this.enemies) { if (e.hp <= 0 || e.enter > 0 || M.hypot(e.x - this.x, e.y - this.y) > D.leash) continue; const q = M.hypot(e.x - d.x, e.y - d.y); if (q < bd) { bd = q; tg = e; } }
    const R = this.dogR(), gx = tg ? tg.x : this.x - 26, gy = tg ? tg.y : this.y + 18, stop = tg ? tg.r + R : 4, dx = gx - d.x, dy = gy - d.y, dl = M.hypot(dx, dy);
    if (dl > stop) { const st = Math.min(dl - stop, D.speed * DT); d.x = Math.min(AX1 - R, Math.max(AX0 + R, d.x + dx / dl * st)); d.y = Math.min(AY1 - R, Math.max(AY0 + R, d.y + dy / dl * st)); }
    if (tg && d.cd <= 0 && M.hypot(tg.x - d.x, tg.y - d.y) <= tg.r + R + D.reach) { d.cd = this.dogCd(); d.bite = 0.15; this.events.push({ t: "dog_bite", x: Math.round(tg.x), y: Math.round(tg.y) }); this._hit(tg, this.dogDmg(), -9); }
    if (d.inv <= 0) for (const e of this.enemies) if (e.dmg > 0 && e.hp > 0 && !(e.enter > 0) && M.hypot(e.x - d.x, e.y - d.y) < e.r + R) { this._dogHurt(e.dmg * e.bd); break; }   // 被怪碰到：吃你的护甲
  }
  _dogHurt(raw) {
    const D = this.sp.dog, d = this.dog, ar = this.stat("armor"), K = P.armorK;
    d.hp -= ar >= 0 ? raw * K / (K + ar) : raw * (1 - ar / K); d.inv = D.invuln;
    if (d.hp <= 0) { d.down = D.revive; d.lv = Math.max(0, d.lv - 1); this.events.push({ t: "dog_down", lv: d.lv, x: Math.round(d.x), y: Math.round(d.y) }); }   // 被打倒：掉一级，revive 秒后在你身边复活
  }
  _spin() {   // 老虎机：三格各从 牛 / 钱 / 心 / 熊 等概率抽（crng）；三同全效，两同 pair 倍；两同有几率升三同（每 upLuck 幸运 +upPct）
    const R = this.sp.reel, SYM = ["bull", "coin", "heart", "bear"], r = [0, 1, 2].map(() => Math.floor(this.crng.random() * 4));
    let s = -1, n = 0;
    if (r[0] === r[1] && r[1] === r[2]) { s = r[0]; n = 3; } else if (r[0] === r[1] || r[0] === r[2]) { s = r[0]; n = 2; } else if (r[1] === r[2]) { s = r[1]; n = 2; }
    if (n === 2 && this.crng.random() < Math.floor(Math.max(0, this.stat("luck")) / R.upLuck) * R.upPct) { n = 3; r[0] = r[1] = r[2] = s; }
    this.reel_n++; const f = n === 3 ? 1 : n === 2 ? R.pair : 0, sym = s >= 0 ? SYM[s] : null;
    this.events.push({ t: "reel", reels: r.map(i => SYM[i]), sym, n, x: Math.round(this.x), y: Math.round(this.y) });
    if (!f) return;
    if (sym === "bull") { const dmg = (R.bull.dmg + this._scaleVal(R.bull.scale)) * this.mechMult() * f; for (const e of this.enemies) if (e.hp > 0 && !(e.enter > 0)) this._hit(e, dmg, -9); }
    else if (sym === "coin") { const k = Math.max(1, Math.round(R.coins * f)); for (let i = 0; i < k; i++) { const a = 2 * PI * i / k; this._spillQ.push([Math.min(AX1 - 8, Math.max(AX0 + 8, this.x + this.M.cos(a) * 34)), Math.min(AY1 - 8, Math.max(AY0 + 8, this.y + this.M.sin(a) * 34)), 1, 1]); } }   // 撒在脚边，打标记：不算下一次转
    else if (sym === "heart") this._heal(this.maxhp() * f);
    else if (sym === "bear") { this.frozen = Math.max(this.frozen, R.freeze * f); this.events.push({ t: "frozen", sec: R.freeze * f }); }
  }
  _lvShock(lv) {   // 上币不完：以你为中心一圈冲击波，伤害 = 等级 × perLv，推开
    const S = this.sp.lvShock, r = this.blastR(S.r);
    this.events.push({ t: "lv_shock", x: Math.round(this.x), y: Math.round(this.y), r, lv });
    this._mechBlast(this.x, this.y, r, lv * S.perLv * this.mechMult(), S.knock, "shock");
  }
  // 瞄准（武器的 aim）：nearest 最近；toughest 射程内血最多（同血按先出现）；cluster 离玩家最近的 24 只里「clusterR 内邻居最多」的那只
  // live：远程出手时跳过「已经注定会死」的怪（血 ≤ 路上还没到的伤害），免得几把枪 / 几颗子弹全砸同一只，伤害溢出
  _aimAt(d, R, minR = 0, live = false) {
    if (!d.aim || d.aim === "nearest") return this._nearestFrom(this.x, this.y, R, minR, live);
    const M = this.M, inR = [];
    for (const e of this.enemies) { if (e.hp <= 0 || e.enter > 0 || (live && this._doomed(e))) continue; const q = M.hypot(e.x - this.x, e.y - this.y); if (q < R && q >= minR) inR.push([e, q]); }
    if (!inR.length) return null;
    if (d.aim === "toughest") { const left = e => e.hp - (live ? this._pend(e) : 0); let b = inR[0][0]; for (const [e] of inR) if (left(e) > left(b)) b = e; return b; }
    const near = inR.slice().sort((a, b) => a[1] - b[1]).slice(0, MODE_K.clusterN).map(a => a[0]), cr = d.clusterR || MODE_K.clusterR;
    let best = null, bn = -1;
    for (const e of near) { let n = 0; for (const o of near) if (M.hypot(o.x - e.x, o.y - e.y) < cr) n++; if (n > bn) { bn = n; best = e; } }
    return best;
  }
  // 状态：定住（root）和击退（knock）。首领不吃击退、定身减半；精英都减半
  _root(e, sec) { if (e.kind === "boss" || e.elite) sec *= 0.5; e.root = Math.max(e.root || 0, sec); }
  _knock(e, fx, fy, dist) {
    if (e.kind === "boss" || e.enter > 0) return; if (e.elite) dist *= 0.5;
    let dx = e.x - fx, dy = e.y - fy; if (dx * dx + dy * dy < 1) { dx = e.x - this.x; dy = e.y - this.y; }   // 正好在中心：往远离玩家的方向甩
    const d = this.M.hypot(dx, dy) || 1; e.x += dx / d * dist; e.y += dy / d * dist; this._clamp(e);
  }
  // 近战扩充的共用部分：t3 / t4 是 III 档、IV 档起多出来的效果（合在一起返回）
  _perk(w) { const d = WEAPONS[w.id]; return w.tier >= 4 && d.t4 ? { ...(d.t3 || {}), ...d.t4 } : w.tier >= 3 && d.t3 ? d.t3 : NOPERK; }
  _inArc(R, ang, arc) {
    const M = this.M, out = [];
    for (const e of this.enemies) {
      if (e.hp <= 0) continue; const dx = e.x - this.x, dy = e.y - this.y, dist = M.hypot(dx, dy); if (dist > R + e.r) continue;
      let da = M.atan2(dy, dx) - ang; while (da > PI) da -= 2 * PI; while (da < -PI) da += 2 * PI;
      if (Math.abs(da) <= arc || dist < e.r + PR) out.push(e);
    }
    return out;
  }
  // 一只怪被近战打中之后：斩杀、击退、撞到别的怪（台球）、撞墙
  _meleeAfter(w, slot, d, pk, e, dmg) {
    if (pk.root && e.hp > 0) this._root(e, pk.root);
    if (e.hp > 0 && pk.execute && e.kind !== "boss" && e.hp < pk.execute * e.maxhp) { e.hp = 0; this.events.push({ t: "execute", id: e.id, x: Math.round(e.x), y: Math.round(e.y), slot }); if (pk.execReset) w.cd = 0; }
    const kn = d.knock || 0; if (!kn || e.hp <= 0 || e.kind === "boss" || e.enter > 0) return;
    const ox = e.x, oy = e.y; this._knock(e, this.x, this.y, kn);
    const want = (e.elite ? 0.5 : 1) * kn, moved = this.M.hypot(e.x - ox, e.y - oy);
    if (pk.wallHit && moved < want - 1) { this._hit(e, dmg * pk.wallHit, slot); this.events.push({ t: "wall_hit", id: e.id, x: Math.round(e.x), y: Math.round(e.y), slot }); }   // 板砖 IV：拍到墙上再挨一下
    const bil = pk.billiard || d.billiard; if (!bil) return;
    for (const o of this.enemies) {   // 台球：飞出去撞到的怪也挨伤害（每只只算一次）
      if (o === e || o.hp <= 0 || o.enter > 0 || this.M.hypot(o.x - e.x, o.y - e.y) > o.r + e.r) continue;
      this._hit(o, dmg * bil, slot); this.events.push({ t: "bump", a: e.id, b: o.id, x: Math.round(o.x), y: Math.round(o.y), slot });
      if (pk.bumpRoot) { this._root(o, pk.bumpRoot); if (e.hp > 0) this._root(e, pk.bumpRoot); }
    }
  }
  // 抛投落地、陷阱触发：落点和陷阱每格结算
  _lobsTick() {
    if (!this.lobs.length && !this.traps.length) return;
    const M = this.M;
    const keep = [];
    for (const L of this.lobs) {
      L.t -= DT; if (L.t > 0) { keep.push(L); continue; }
      this.events.push({ t: "explode", x: Math.round(L.x), y: Math.round(L.y), r: L.r, lob: true, slot: L.slot, ...(L.slam ? { slam: L.slam, ...(L.ring ? { ring: Math.round(L.r * L.ring.r) } : {}) } : {}) });
      for (const e of this.enemies) {
        if (e.hp <= 0) continue; const dd = M.hypot(e.x - L.x, e.y - L.y);
        if (dd < L.r + e.r) { this._hit(e, L.dmg, L.slot); if (L.root && e.hp > 0) this._root(e, L.root); }
        else if (L.ring && dd < L.r * L.ring.r + e.r) this._hit(e, L.dmg * L.ring.m, L.slot);   // 金库大锤 IV：外面再扩一圈半伤
      }
    }
    this.lobs = keep;
    const tk = [];
    for (const T of this.traps) {
      let fire = false;
      if (T.arm !== undefined) { T.arm -= DT; fire = T.arm <= 0; }
      else for (const e of this.enemies) if (e.hp > 0 && !(e.enter > 0) && M.hypot(e.x - T.x, e.y - T.y) < T.trigger + e.r) { fire = true; break; }
      if (!fire) { tk.push(T); continue; }
      this.events.push({ t: "trap_fire", kind: T.wid, x: Math.round(T.x), y: Math.round(T.y), r: T.r, slot: T.slot });
      for (const e of this.enemies) {
        if (e.hp <= 0 || M.hypot(e.x - T.x, e.y - T.y) >= T.r + e.r) continue;
        this._hit(e, T.dmg, T.slot);
        if (T.root) this._root(e, T.root);
        if (T.knock) this._knock(e, T.x, T.y, T.knock);
      }
    }
    this.traps = tk;
  }
  // ---------- 召唤物（docs/召唤设计.md）：小弟空降到怪最密的地方、自己巡场、跨波保留 ----------
  // 伤害记在 slot -6：不吃玩家的暴击、吸血；吃什么属性看武器的提升表 boost（3.0 节）
  _mSum(T) { if (!T) return 0; let s = 0; for (const [k, c] of Object.entries(T)) s += this.stat(k) * c; return s; }
  _mSpd(d) { const k = (d.boost && d.boost.atkspd) || 0; return Math.max(CMB.atkspdFloor, 1 + this.stat("atkspd") * k / 100); }
  minionCap(w) { const d = WEAPONS[w.id]; return d.cap[w.tier - 1] + ((this.tagCounts().summon || 0) >= 4 ? 1 : 0) + (this.fx.minionCap || 0) + (this.sp.minionCap || 0); }
  minionDmg(d, tier) {
    const base = d.dmg[tier - 1] + this._mSum(d.boost && d.boost.dmg);
    return Math.max(1, base * Math.max(CMB.dmgFloor, 1 + this.stat("summon") / 100 + this.stat("dmg") / 100 * SUM.playerDmg));
  }
  minionHp(d, tier) { const B2 = d.boost && d.boost.hp; return Math.max(1, (d.mhp[tier - 1] + (B2 ? this._mSum(B2) : Math.max(0, this.stat("eng")) * SUM.mhpEng)) * (1 + (this.fx.minionHp || 0) / 100) * (1 + (SUM.hpWave || 0) * (dmgMult(Math.max(1, this.wave)) - 1))); }   // 血量跟着怪的伤害倍数涨：挨几下死前后期差不多
  mCritK(d) { return ((d.boost && d.boost.crit) || 0) + this.fx.minionCrit; }   // 小弟吃你暴击率的几成：提升表 + 粉丝经济
  minionArmor(d) { return d.boost && d.boost.armor ? Math.max(0, this.stat("armor")) * d.boost.armor : 0; }
  _dropMinion(w, d, tier, at, child) {
    const M = this.M, r = this.crng;
    let x, y;
    if (at) { x = at.x + r.uniform(-20, 20); y = at.y + r.uniform(-20, 20); }
    else if (d.role === "tank") { const a = r.random() * 2 * PI; x = this.x + M.cos(a) * SUM.tankNear; y = this.y + M.sin(a) * SUM.tankNear; }
    else {
      const c = this._mCluster();
      if (c) { const dx = this.x - c.x, dy = this.y - c.y, dd = M.hypot(dx, dy) || 1, k = Math.min(dd, SUM.dropDist); x = c.x + dx / dd * k; y = c.y + dy / dd * k; }
      else { const a = r.random() * 2 * PI, q = r.uniform(SUM.idle[0], SUM.idle[1]); x = this.x + M.cos(a) * q; y = this.y + M.sin(a) * q; }
    }
    x = Math.min(AX1 - 15, Math.max(AX0 + 15, x)); y = Math.min(AY1 - 15, Math.max(AY0 + 15, y));
    const mhp = this.minionHp(d, tier), id = ++this.mid, m = { id, w, wid: child && child.wid || w.id, tier, role: d.role, x, y, hp: mhp, mhp, cd: 0.2, inv: 0, drop: child ? 0 : SUM.drop + (this.fx.dropInv || 0), rt: (id % 4) * SUM.retarget / 4, tgt: null, n: 0, bd: 0, bs: 0,
      temp: !!(d.temp || child), child: !!child, life: child ? child.life : 0, taunt: d.taunt * (this.fx.tauntMult || 1), sp: 0, rv: 0 };
    this.minions.push(m);
    this.events.push({ t: "minion_drop", id: m.id, kind: m.wid, tier, x: Math.round(x), y: Math.round(y), sec: m.drop, ...(child ? { child: true } : {}) });
    return m;
  }
  _mCluster() {   // 全场最密的一团（只看离玩家 clusterView 内的怪，按 _aimAt 的 cluster 算法，邻居半径 clusterR）；一格只算一次
    if (this._mc && this._mc.t === this.ticks) return this._mc.e;
    const e = this._aimAt({ aim: "cluster", clusterR: SUM.clusterR }, SUM.clusterView);
    this._mc = { t: this.ticks, e }; return e;
  }
  _guardFan() {   // 离玩家最近、IV 档、已落地的铁粉
    let best = null, bd = Infinity;
    for (const m of this.minions) { if (m.role !== "tank" || m.drop > 0 || m.hp <= 0 || !WEAPONS[m.wid].guard || m.tier < 4) continue; const q = this.M.hypot(m.x - this.x, m.y - this.y); if (q < bd) { bd = q; best = m; } }
    return best;
  }
  _aggro(e) {   // 普通怪：每 aggroEvery 秒在玩家和 aggroR 内的小弟里挑「距离 × 招怪系数」最小的；首领不理小弟，精英只被铁粉吸引；平局选玩家
    if (e.kind === "boss") return this;
    if (e.ag && e.ag.hp <= 0) e.ag = null;
    e.agT = (e.agT || 0) - DT;
    if (e.agT <= 0) {
      e.agT = SUM.aggroEvery;
      const M = this.M; let best = M.hypot(this.x - e.x, this.y - e.y), pick = null;
      for (const m of this.minions) {
        if (m.drop > 0 || m.hp <= 0 || (e.elite && m.role !== "tank")) continue;
        const q = M.hypot(m.x - e.x, m.y - e.y); if (q > SUM.aggroR) continue;
        if (q * m.taunt < best) { best = q * m.taunt; pick = m; }
      }
      e.ag = pick;
    }
    return e.ag || this;
  }
  _mHurt(m, raw, noArmor) {
    if (m.drop > 0 || m.hp <= 0 || (!noArmor && m.inv > 0) || m.st === "dash") return;   // 牛来了：冲起来刀枪不入
    const d = WEAPONS[m.wid], a = noArmor ? 0 : this.minionArmor(d), K = P.armorK;
    m.hp -= raw * K / (K + a) * (1 - (d.shield || 0)); if (!noArmor) m.inv = SUM.invuln;   // 我的刀盾：举盾少挨一截
  }
  _mHit(m, e, dmg, d) {
    const M = this.M;
    if (e.markT > this.t && e.markId !== m.id) dmg *= 1 + e.markMult;   // 水军 III「带节奏」：被别的小号带过节奏的怪多挨一点
    let crit = false;
    const ck = this.mCritK(d); if (ck && this.crng.random() < this.stat("crit") * ck / 100) { dmg *= CMB.critMult; crit = true; }
    const wasAlive = e.hp > 0;
    this._hit(e, dmg, -6); if (crit) this.events[this.events.length - 1].crit = true;
    if (d.mark && m.tier >= 3) { e.markT = this.t + d.mark.sec; e.markId = m.id; e.markMult = d.mark.mult; }
    if (d.slam && m.tier >= 4 && ++m.n % d.slam.every === 0) {   // 水军 IV「刷屏」：每第几下砸一圈
      this.events.push({ t: "minion_slam", id: m.id, x: Math.round(e.x), y: Math.round(e.y), r: d.slam.r });
      for (const o of this.enemies) if (o !== e && o.hp > 0 && M.hypot(o.x - e.x, o.y - e.y) < d.slam.r + o.r) this._hit(o, dmg, -6);
    }
    if (wasAlive && e.hp <= 0) {
      if (d.killCoin) this.gems.push([e.x + 6, e.y, d.killCoin]);   // 空投猎人：它打死的怪必掉钱
      const PD = WEAPONS[m.w.id]; if (m.child && PD.regen3 && m.ptier >= 3 && this.crng.random() < PD.regen3 + Math.max(0, this.stat("luck")) * 0.002) this._mChild(m.w, m.ptier, m, 1);   // 裂变 III：临时小号打死怪有几率再生一个
    }
  }
  _mChild(w, ptier, at, n) {   // 裂变海报产临时小号（按水军小号的数值，算临时上限）
    const P2 = WEAPONS[w.id], C = WEAPONS[P2.child], ct = P2.childTier[ptier - 1];
    for (let k = 0; k < n; k++) {
      if (this.minions.filter(x => x.temp).length >= SUM.tempCap) return;
      const c = this._dropMinion(w, C, ct, at, { life: P2.childLife[ptier - 1], wid: P2.child }); c.ptier = ptier;
    }
  }
  _minionsTick() {
    this.m_block = null;
    if (!this.minions.length) return;
    const M = this.M, ms = this.minions;
    // 群管理员的光环：取高的、不叠加；III 档回血
    for (const m of ms) { m.bd = 0; m.bs = 0; }
    for (const a of ms) {
      if (a.role !== "aura" || a.drop > 0) continue;
      const d = WEAPONS[a.wid], t = a.tier - 1, R = d.auraR * (1 + Math.max(0, this.stat("range")) * ((d.boost && d.boost.range) || 0) / 100), ad = d.auraDmg[t] + Math.min(d.engDmgCap, Math.max(0, this.stat("eng")) * d.engDmg), as = d.auraSpd[t];
      for (const m of ms) if (m !== a && m.role !== "aura" && m.drop <= 0 && M.hypot(m.x - a.x, m.y - a.y) < R) { m.bd = Math.max(m.bd, ad); m.bs = Math.max(m.bs, as); if (d.heal3 && a.tier >= 3) m.hp = Math.min(m.mhp, m.hp + d.heal3 * DT); }
      if (d.revive && a.tier >= 4) {   // IV「拉回群」：每隔一会儿把刚死的小弟拉回来
        a.rv -= DT;
        if (a.rv <= 0 && this.m_dead.length) {
          const dd = this.m_dead.shift(); a.rv = d.revive * (1 - Math.min(d.engReviveCap, Math.max(0, this.stat("eng")) / 100));
          if (this.weapons.includes(dd.w) && ms.filter(x => !x.temp).length < SUM.cap) { const r2 = this._dropMinion(dd.w, WEAPONS[dd.w.id], dd.w.tier, a); r2.drop = 0; this.events.push({ t: "minion_revive", id: r2.id, kind: r2.wid, x: Math.round(r2.x), y: Math.round(r2.y) }); }
        }
      }
    }
    for (const m of ms) {
      if (m.drop > 0) { m.drop -= DT; continue; }
      if (m.inv > 0) m.inv -= DT;
      if (m.life > 0) { m.life -= DT; if (m.life <= 0) { m.hp = 0; m.expired = true; continue; } }
      const d = WEAPONS[m.wid], t = m.tier - 1, spd = this._mSpd(d) * (1 + m.bs / 100), mv = d.mspeed * Math.max(0.3, 1 + this.stat("speed") * ((d.boost && d.boost.speed) || 0) / 100) * DT;
      const dmg = () => this.minionDmg(d, m.tier) * (1 + m.bd / 100);
      m.cd -= DT; m.rt -= DT;
      const go = (tx, ty, stop = 0) => { const dx = tx - m.x, dy = ty - m.y, q = M.hypot(dx, dy); if (q > stop + 0.5) { const k = Math.min(mv, q - stop) / q; m.x += dx * k; m.y += dy * k; } };
      if (m.tgt && m.tgt.hp <= 0) m.tgt = null;
      if (m.role === "spawner") {   // 裂变海报：立着不动，定时产临时小号
        m.sp -= DT;
        if (m.sp <= 0) { m.sp = d.every[t] * (1 - Math.min(d.engCdCap, Math.max(0, this.stat("eng")) / 100)); this._mChild(m.w, m.tier, m, d.spawnN[t]); this.events.push({ t: "minion_spawn", id: m.id, n: d.spawnN[t] }); }
        continue;
      }
      if (m.role === "aura") {   // 群管理员：跟到小弟最多的那堆后面，不打怪
        if (m.rt <= 0) { m.rt = SUM.retarget; let best = null, bn = 0; for (const o of ms) { if (o.role === "aura" || o.drop > 0) continue; let n = 0; for (const q of ms) if (q.role !== "aura" && M.hypot(q.x - o.x, q.y - o.y) < d.auraR) n++; if (n > bn) { bn = n; best = o; } } m.tgt = best; }
        if (m.tgt) go(m.tgt.x + (this.x - m.tgt.x) * 0.1, m.tgt.y + (this.y - m.tgt.y) * 0.1, 20); else go(this.x, this.y, 60);
        continue;
      }
      if (m.role === "bomber") {   // 炸群小号：直冲最密的怪堆，碰到怪就炸
        const c = this._mCluster(); if (c) go(c.x, c.y); else go(this.x, this.y, 60);
        let touch = false; for (const e of this.enemies) if (e.hp > 0 && !(e.enter > 0) && M.hypot(e.x - m.x, e.y - m.y) < e.r + d.hitR) { touch = true; break; }
        if (touch) {
          const R = this.blastR(d.radius[t]), dm = dmg();
          this.events.push({ t: "explode", x: Math.round(m.x), y: Math.round(m.y), r: R, minion: true });
          for (const e of this.enemies) if (e.hp > 0 && M.hypot(e.x - m.x, e.y - m.y) < R + e.r) { this._mHit(m, e, dm, d); if (d.stun && m.tier >= 3) this._root(e, d.stun * (1 + Math.min(d.stunElemCap, Math.max(0, this.stat("element"))) / 100)); }
          m.hp = 0; m.boomed = true;
          if (d.splitN && m.tier >= 4) for (let k = 0; k < d.splitN; k++) { if (ms.filter(x => x.temp).length >= SUM.tempCap) break; const c2 = this._dropMinion(m.w, d, 1, m, { life: d.splitLife }); }
        }
        continue;
      }
      if (m.role === "ranged") {   // 喊单机器人：挑射程内血最少的，保持距离开枪
        const R = d.hitR * (1 + Math.max(0, this.stat("range")) * ((d.boost && d.boost.range) || 0) / 100);
        if (m.rt <= 0) { m.rt = SUM.retarget; let best = null; for (const e of this.enemies) { if (e.hp <= 0 || e.enter > 0) continue; const q = M.hypot(e.x - m.x, e.y - m.y); if (q < R && (!best || e.hp < best.hp)) best = e; } m.tgt = best || this._nearestFrom(m.x, m.y, d.seek); }
        const e = m.tgt;
        if (!e) { const c = this._mCluster(); if (c) go(c.x, c.y, d.keep); else this._wander(m, mv); continue; }
        const q = M.hypot(e.x - m.x, e.y - m.y);
        if (q < d.keep - 20) { const k = mv / (q || 1); m.x -= (e.x - m.x) * k; m.y -= (e.y - m.y) * k; } else if (q > R) go(e.x, e.y, R - 5);
        if (q <= R && m.cd <= 0) {
          m.cd = d.hitCd[t] / spd; const a = M.atan2(e.y - m.y, e.x - m.x), n = d.twin && m.tier >= 4 ? 2 : 1, ck = this.mCritK(d), dm = dmg() * (ck && this.crng.random() < this.stat("crit") * ck / 100 ? CMB.critMult : 1);
          for (let k = 0; k < n; k++) { const aa = a + (n > 1 ? (k - 0.5) * 0.12 : 0); this.bullets.push({ kind: "minion", x: m.x, y: m.y, vx: M.cos(aa) * d.bspeed, vy: M.sin(aa) * d.bspeed, life: R / d.bspeed + 0.1, dmg: dm, slot: -6, hits: [], pierce: d.pierce3 && m.tier >= 3 ? d.pierce3 : 0, fam: { n: 0 } }); }
          this.events.push({ t: "fire", slot: -6, kind: m.wid, id: m.id, x: Math.round(m.x), y: Math.round(m.y), ang: a });
        }
        continue;
      }
      if (m.role === "charger") { this._mCharge(m, d, t, spd, mv, dmg); continue; }   // 牛来了
      if (m.role === "barker") { this._mBark(m, d, t, spd, mv, dmg); continue; }      // 神烦狗
      if (m.role === "spinner") { this._mSpin(m, d, t, spd, mv, dmg); continue; }     // 转圈猫
      if (d.shout) {   // 我的刀盾：隔一会儿喊一嗓子，身边的怪全来打它（III 档精英也吃）
        m.sh = (m.sh ?? d.shout.first) - DT;
        if (m.sh <= 0) { m.sh = d.shout.every[t]; let n = 0;
          for (const e of this.enemies) if (e.hp > 0 && e.kind !== "boss" && !(e.enter > 0) && (!e.elite || m.tier >= 3) && M.hypot(e.x - m.x, e.y - m.y) < d.shout.r) { e.ag = m; e.agT = d.shout.sec; n++; }
          this.events.push({ t: "minion_shout", id: m.id, x: Math.round(m.x), y: Math.round(m.y), r: d.shout.r, n }); }
      }
      // 近战（水军小号、空投猎人、我的刀盾）和坦克（铁粉）
      if (m.role === "tank") {
        if (d.block && m.tier >= 3) (this.m_block || (this.m_block = [])).push({ x: m.x, y: m.y, br: d.block.r, slow: Math.min(0.9, d.block.slow * (1 + Math.min(d.block.elemCap, Math.max(0, this.stat("element"))) / 100)) });
        if (M.hypot(m.x - this.x, m.y - this.y) > SUM.tankLeash) { m.tgt = null; go(this.x, this.y, SUM.tankNear); continue; }
        if (m.rt <= 0) { m.rt = SUM.retarget; m.tgt = this._nearestFrom(m.x, m.y, SUM.tankLeash); }
      } else if (d.grab && d.grab[t] > 0) {   // 空投猎人 II 起：先捡钱（捡钱时不打怪）
        let gi = -1, gd = d.grab[t];
        for (let i = 0; i < this.gems.length; i++) { const g = this.gems[i], q = M.hypot(g[0] - m.x, g[1] - m.y); if (q < gd) { gd = q; gi = i; } }
        let hi = -1; if (d.hearts3 && m.tier >= 3) for (let i = 0; i < this.hearts.length; i++) { const h = this.hearts[i], q = M.hypot(h[0] - m.x, h[1] - m.y); if (q < gd) { gd = q; hi = i; } }
        if (hi >= 0) { const h = this.hearts[hi]; go(h[0], h[1]); if (M.hypot(h[0] - m.x, h[1] - m.y) < 10) { const a = (h[2] + CONSUMABLES.hongbao.healPct * this.maxhp()) * this.heartHealMult(); if (a > 0) this._heal(a); this.hearts.splice(hi, 1); this.events.push({ t: "heart", amount: Math.round(a * 10) / 10, minion: m.id }); } continue; }
        if (gi >= 0) {
          const g = this.gems[gi]; go(g[0], g[1]);
          if (M.hypot(g[0] - m.x, g[1] - m.y) < 10) { const v = g[2] * (d.double4 && m.tier >= 4 && this.crng.random() < d.double4 + Math.max(0, this.stat("luck")) * 0.001 ? 2 : 1); this.coins += v; this.earned += v; this.gems.splice(gi, 1); this.events.push({ t: "coin", amount: v, minion: m.id }); }
          continue;
        }
      }
      if (m.rt <= 0 && m.role !== "tank") { m.rt = SUM.retarget; m.tgt = this._nearestFrom(m.x, m.y, d.seek); }
      const e = m.tgt;
      if (!e) { if (m.role === "tank") go(this.x, this.y, SUM.tankNear); else { const c = this._mCluster(); if (c) go(c.x, c.y, 10); else this._wander(m, mv); } continue; }
      const reach = d.hitR + e.r;
      go(e.x, e.y, reach - 2);
      if (m.cd <= 0 && M.hypot(e.x - m.x, e.y - m.y) <= reach) { m.cd = d.hitCd[t] / spd; this._mHit(m, e, dmg(), d); this.events.push({ t: "minion_hit", id: m.id, x: Math.round(m.x), y: Math.round(m.y), tx: Math.round(e.x), ty: Math.round(e.y) }); }
    }
    // 怪贴身打小弟（和打玩家一样按 e.dmg × 波次倍数）
    for (const m of ms) {
      if (m.drop > 0 || m.hp <= 0 || m.inv > 0) continue;
      let top = 0, who = null; for (const e of this.enemies) if (e.dmg > 0 && !(e.enter > 0) && e.hp > 0 && M.hypot(e.x - m.x, e.y - m.y) < e.r + SUM.mr && e.dmg * e.bd > top) { top = e.dmg * e.bd; who = e; }
      if (top) { this._mHurt(m, top); const d = WEAPONS[m.wid]; if (d.counter && m.tier >= 4 && who.hp > 0) { this._mHit(m, who, this.minionDmg(d, m.tier) * d.counter, d); this.events.push({ t: "minion_counter", id: m.id, x: Math.round(who.x), y: Math.round(who.y) }); } }   // 我的刀盾 IV「盾反」
    }
    // 互相轻轻推开（裂变海报不动）
    for (let i = 0; i < ms.length; i++) { const a = ms[i]; if (a.drop > 0 || a.role === "spawner") continue;
      for (let j = i + 1; j < ms.length; j++) { const b = ms[j]; if (b.drop > 0) continue; const ox = b.x - a.x, oy = b.y - a.y, rr = 2 * SUM.sep; if (ox >= rr || ox <= -rr || oy >= rr || oy <= -rr) continue; const q = M.hypot(ox, oy); if (q > 0 && q < rr) { const k = (rr - q) / 2 / q; a.x -= ox * k; a.y -= oy * k; if (b.role !== "spawner") { b.x += ox * k; b.y += oy * k; } } } }
    const keep = [];
    for (const m of ms) {
      m.x = Math.min(AX1 - 8, Math.max(AX0 + 8, m.x)); m.y = Math.min(AY1 - 8, Math.max(AY0 + 8, m.y));
      if (m.hp > 0) { keep.push(m); continue; }
      if (!m.boomed) this.events.push({ t: "summon_die", id: m.id, kind: m.wid, x: Math.round(m.x), y: Math.round(m.y), ...(m.expired ? { expired: true } : {}) });
      if (!m.temp && !m.expired) { this.m_dead.push({ w: m.w }); if (this.m_dead.length > 4) this.m_dead.shift(); }
      if (this.fx.minionDeathCoin && !m.temp) { const c = Math.min(Math.max(0, this.coins), this.fx.minionDeathCoin); this.coins -= c; }   // 买粉的代价
    }
    this.minions = keep;
  }
  _mCharge(m, d, t, spd, mv, dmg) {   // 牛来了：走向最密的怪堆，够近就低头直线冲过去，一路撞飞；冲完喘口气，IV 档冲完跺一脚
    const M = this.M;
    if (m.st === "dash") {
      const step = Math.min(m.dl, d.dashSpd * DT); m.x += m.dx * step; m.y += m.dy * step; m.dl -= step;
      const hitW = m.x <= AX0 + 9 || m.x >= AX1 - 9 || m.y <= AY0 + 9 || m.y >= AY1 - 9;
      for (const e of this.enemies) { if (e.hp <= 0 || e.enter > 0 || m.hs.includes(e.id) || M.hypot(e.x - m.x, e.y - m.y) > e.r + d.hitR) continue;
        m.hs.push(e.id); this._mHit(m, e, dmg(), d); if (e.hp > 0) { const sx = e.x - m.x, sy = e.y - m.y, side = sx * -m.dy + sy * m.dx >= 0 ? 1 : -1; this._knock(e, e.x - m.dx * 10 + m.dy * 10 * side, e.y - m.dy * 10 - m.dx * 10 * side, d.knock); if (d.stun3 && m.tier >= 3) this._root(e, d.stun3); } }
      if (m.dl <= 0 || hitW) {
        m.st = null; m.cd = d.hitCd[t] / spd;
        if (d.stomp && m.tier >= 4) { this.events.push({ t: "minion_slam", id: m.id, x: Math.round(m.x), y: Math.round(m.y), r: d.stomp.r }); for (const e of this.enemies) if (e.hp > 0 && !(e.enter > 0) && M.hypot(e.x - m.x, e.y - m.y) < d.stomp.r + e.r) this._mHit(m, e, dmg() * d.stomp.mult, d); }
      }
      return;
    }
    if (m.rt <= 0) { m.rt = SUM.retarget; m.tgt = this._mCluster() || this._nearestFrom(m.x, m.y, d.seek); }
    const e = m.tgt && m.tgt.hp > 0 ? m.tgt : null;
    if (!e) { this._wander(m, mv); return; }
    const dx = e.x - m.x, dy = e.y - m.y, q = M.hypot(dx, dy) || 1;
    if (m.cd <= 0 && q < d.dashLen * 0.8) { m.st = "dash"; m.dx = dx / q; m.dy = dy / q; m.dl = d.dashLen; m.hs = []; this.events.push({ t: "minion_dash", id: m.id, x: Math.round(m.x), y: Math.round(m.y), ang: Math.round(M.atan2(dy, dx) * 100) / 100, len: d.dashLen }); return; }
    if (q > d.dashLen * 0.5) { const k = Math.min(mv, q - d.dashLen * 0.5) / q; m.x += dx * k; m.y += dy * k; }
  }
  _mBark(m, d, t, spd, mv, dmg) {   // 神烦狗：站在怪堆边上朝前方一个扇形狂吠，伤害加击退；III 档吓呆一下，IV 档一圈 360° 都吠
    const M = this.M;
    if (m.rt <= 0) { m.rt = SUM.retarget; m.tgt = this._nearestFrom(m.x, m.y, d.seek); }
    const e = m.tgt;
    if (!e) { const c = this._mCluster(); if (c) { const dx = c.x - m.x, dy = c.y - m.y, q = M.hypot(dx, dy) || 1; if (q > d.keep) { const k = Math.min(mv, q - d.keep) / q; m.x += dx * k; m.y += dy * k; } } else this._wander(m, mv); return; }
    const dx = e.x - m.x, dy = e.y - m.y, q = M.hypot(dx, dy) || 1;
    if (q > d.keep + 10) { const k = Math.min(mv, q - d.keep) / q; m.x += dx * k; m.y += dy * k; } else if (q < d.keep - 25) { const k = mv * 0.6 / q; m.x -= dx * k; m.y -= dy * k; }
    if (m.cd > 0 || q > d.hitR + e.r) return;
    m.cd = d.hitCd[t] / spd;
    const a = M.atan2(dy, dx), full = d.full4 && m.tier >= 4, R = d.hitR * (1 + Math.max(0, this.stat("range")) * ((d.boost && d.boost.range) || 0) / 100), dm = dmg();
    for (const o of this.enemies) {
      if (o.hp <= 0 || o.enter > 0) continue; const ox = o.x - m.x, oy = o.y - m.y, oq = M.hypot(ox, oy); if (oq > R + o.r) continue;
      if (!full) { let da = M.atan2(oy, ox) - a; da = M.atan2(M.sin(da), M.cos(da)); if (Math.abs(da) > d.arc / 2 && oq > o.r + 8) continue; }
      this._mHit(m, o, dm, d); if (o.hp > 0) { this._knock(o, m.x, m.y, d.knock); if (d.daze && m.tier >= 3) this._root(o, d.daze); }
    }
    this.events.push({ t: "minion_bark", id: m.id, x: Math.round(m.x), y: Math.round(m.y), ang: Math.round(a * 100) / 100, r: Math.round(R), arc: full ? 6.28 : d.arc });
  }
  _mSpin(m, d, t, spd, mv, dmg) {   // 转圈猫：钻进最密的怪堆原地转圈，每一小下打身边一圈；III 档把身边的怪往里吸，IV 档转得更大
    const M = this.M, R = this.blastR(d.radius[t]);
    if (m.rt <= 0) { m.rt = SUM.retarget; m.tgt = this._mCluster() || this._nearestFrom(m.x, m.y, d.seek); }
    const e = m.tgt && m.tgt.hp > 0 ? m.tgt : null;
    if (e) { const dx = e.x - m.x, dy = e.y - m.y, q = M.hypot(dx, dy); if (q > 6) { const k = Math.min(mv, q - 4) / q; m.x += dx * k; m.y += dy * k; } } else this._wander(m, mv);
    if (d.pull3 && m.tier >= 3) for (const o of this.enemies) { if (o.hp <= 0 || o.enter > 0 || o.kind === "boss") continue; const ox = m.x - o.x, oy = m.y - o.y, q = M.hypot(ox, oy); if (q < R * 1.6 && q > o.r + 6) { const k = d.pull3 * DT / q * (o.elite ? 0.5 : 1); o.x += ox * k; o.y += oy * k; } }
    if (m.cd > 0) return;
    let any = false; const dm = dmg();
    for (const o of this.enemies) if (o.hp > 0 && !(o.enter > 0) && M.hypot(o.x - m.x, o.y - m.y) < R + o.r) { this._mHit(m, o, dm, d); any = true; }
    m.cd = d.hitCd[t] / spd;
    if (any && ++m.n % 4 === 0) this.events.push({ t: "minion_spin", id: m.id, x: Math.round(m.x), y: Math.round(m.y), r: Math.round(R) });
  }
  _wander(m, mv) {   // 全场没怪：在原地 60 内溜达
    const r = this.crng, M = this.M;
    if (!m.wx || M.hypot(m.wx - m.x, m.wy - m.y) < 4) { m.wx = m.x + r.uniform(-60, 60); m.wy = m.y + r.uniform(-60, 60); }
    const dx = m.wx - m.x, dy = m.wy - m.y, q = M.hypot(dx, dy) || 1, k = Math.min(mv * 0.5, q) / q; m.x += dx * k; m.y += dy * k;
  }
  _minionsWave() {   // 开新一波：卖掉的武器的小弟消失；升档的换新形态、回满血；临时小弟清空；常驻小弟在开场 1 秒内分批空降回玩家周围
    const r = this.crng, M = this.M, keep = [];
    this.m_dead = [];
    for (const m of this.minions) {
      if (m.temp || !this.weapons.includes(m.w)) continue;
      if (m.tier !== m.w.tier) m.tier = m.w.tier;
      const d = WEAPONS[m.wid]; m.mhp = this.minionHp(d, m.tier); m.hp = m.mhp;
      keep.push(m);
    }
    keep.forEach((m, i) => {
      const d = WEAPONS[m.wid], a = r.random() * 2 * PI, q = d.role === "tank" ? SUM.tankNear : r.uniform(SUM.idle[0], SUM.idle[1]);
      m.x = Math.min(AX1 - 15, Math.max(AX0 + 15, this.x + M.cos(a) * q)); m.y = Math.min(AY1 - 15, Math.max(AY0 + 15, this.y + M.sin(a) * q));
      m.drop = SUM.drop + Math.min(0.5, i * 0.05); m.tgt = null; m.inv = 0; m.cd = 0.2; m.sp = 0;
      this.events.push({ t: "minion_drop", id: m.id, kind: m.wid, tier: m.tier, x: Math.round(m.x), y: Math.round(m.y), sec: m.drop });
    });
    this.minions = keep;
  }
  _nearestFrom(x, y, range, minR = 0, live = false) {   // minR：最短射程（狙击的缺陷），太近的怪不选；live：跳过注定会死的
    let best = null, bd = range * range; const m2 = minR * minR;
    for (const e of this.enemies) { if (e.hp <= 0 || (live && this._doomed(e))) continue; const dx = e.x - x, dy = e.y - y, q = dx * dx + dy * dy; if (q < bd && q >= m2) { bd = q; best = e; } }
    return best;
  }

  // 预扣伤害（2026-12-18 Dylan：狙击不会换目标打，伤害溢出、雪球滚不起来）：
  // 子弹 / 抛投出手时把预计伤害记在目标身上（e.pend），到 e.pendT 为止有效；子弹打中目标时扣回去。
  // 远程武器找目标时跳过「血 ≤ 预扣伤害」的怪；全场都注定会死时照旧打最近的
  _pend(e) { return e.pend && this.t <= e.pendT ? e.pend : 0; }
  _doomed(e) { return e.hp <= this._pend(e); }
  _reserve(e, dmg, sec) {
    if (!e || !(dmg > 0)) return;
    if (!(this.t <= e.pendT)) { e.pend = 0; e.pendT = 0; }
    e.pend += dmg; e.pendT = Math.max(e.pendT, this.t + sec + PEND_PAD);
  }
  _unreserve(b, e) { if (b.pd && b.pe === e) { e.pend = Math.max(0, (e.pend || 0) - b.pd); b.pd = 0; } }

  // 武器：按 mode 找到攻击方式（MODES 表）再出手。数值都在 balance/v3.js，加一把同打法的新武器只改配置。
  _weapon(w, slot) {
    const d = WEAPONS[w.id], m = MODES[d.mode];
    w.cd -= DT;
    if (m.tick) return m.tick.call(this, w, slot, d);   // 自己管冷却的（环绕）
    const F = d.flaw || {};
    if (w.wind > 0) {   // 前摇（K 线激光笔的缺陷）：瞄好了等一下才出手，方向不变
      w.wind -= DT; if (w.wind > 0) return;
      w.wind = 0; this._fireWeapon(w, slot, d, m, F, this.weaponRange(w), w.aim); return;
    }
    if (w.cd > 0) return;
    const R = this.weaponRange(w), mR = F.minRange || 0;
    const tgt = m.melee ? this._aimAt(d, R + 14, mR) : (this._aimAt(d, R, mR, true) || this._aimAt(d, R, mR));
    if (!tgt) { w.cd = 0; return; }
    this._tgt = tgt;   // 给 _fireWeapon 记预扣伤害用
    w.cd = this.weaponCd(w);
    const ang = this.M.atan2(tgt.y - this.y, tgt.x - this.x);
    w.aim = ang; w.tgt = tgt;   // 近战新招式（砸地落点、杠杆长枪叠层）要知道瞄的是哪只
    if (F.windup) { w.wind = F.windup; this.events.push({ t: "windup", slot, kind: w.id, ang, sec: F.windup }); return; }
    this._fireWeapon(w, slot, d, m, F, R, ang);
  }
  _fireWeapon(w, slot, d, m, F, R, ang) {
    const tgt = this._tgt; this._tgt = null;
    m.fire.call(this, w, slot, d, R, ang, this.weaponDamage(w), tgt);
    if (F.ammo) { w.shots = (w.shots || 0) + 1; if (w.shots % F.ammo.every === 0 && this.coins > 0) { const c = Math.min(this.coins, F.ammo.coins); this.coins -= c; this.events.push({ t: "ammo", slot, coins: c }); } }   // 撒币枪：每几发花 1 块
    if (F.fireSlow) { this.fire_slow = F.fireSlow.sec; this.fire_slow_v = F.fireSlow.speed; }
    if (F.selfCost) { w.swings = (w.swings || 0) + 1; if (w.swings % F.selfCost.every === 0 && this.hp > 1) { this.hp = Math.max(1, this.hp - F.selfCost.hp); this.events.push({ t: "self_cost", slot, hp: F.selfCost.hp }); } }   // 强平刀：每挥几下自己掉血（不会扣死）
    if (F.pull) {   // 喊单喇叭：把附近的怪拉向你（首领不拉）
      const M = this.M;
      for (const e of this.enemies) {
        if (e.hp <= 0 || e.kind === "boss" || e.enter > 0) continue;
        const dx = this.x - e.x, dy = this.y - e.y, dist = M.hypot(dx, dy);
        if (dist > F.pull.r || dist < e.r + PR + 1) continue;
        const k = Math.min(F.pull.d, dist - e.r - PR) / dist; e.x += dx * k; e.y += dy * k;
      }
      this.events.push({ t: "pull", slot, r: F.pull.r });
    }
  }

  // 炮台：每波开始按"自动交易机器人"的数量，在全场随机点位空降（离场边 ≥ edge、彼此 ≥ gap，挑不出来就放宽间距），不跟着人走
  _placeTurrets() {
    this.turrets = [];
    const T = TURRET, r = this.crng;
    for (let i = 0; i < this.fx.turret; i++) {
      let x = 0, y = 0, best = -1;
      for (let k = 0; k < 30; k++) {
        const cx = AX0 + T.edge + r.random() * (AX1 - AX0 - 2 * T.edge), cy = AY0 + T.edge + r.random() * (AY1 - AY0 - 2 * T.edge);
        let near = Infinity; for (const t of this.turrets) near = Math.min(near, this.M.hypot(t.x - cx, t.y - cy));
        if (near > best) { best = near; x = cx; y = cy; }
        if (near >= T.gap) break;
      }
      this.turrets.push({ x, y, cd: T.drop + 0.2 * i, drop: T.drop });
      this.events.push({ t: "turret_drop", x: Math.round(x), y: Math.round(y), sec: T.drop });
    }
  }
  _turretsTick() {
    if (!this.turrets.length) return;
    const M = this.M, dmg = (TURRET.dmg + TURRET.perEng * Math.max(0, this.stat("eng"))) * Math.max(0.1, 1 + this.fx.turretDmg / 100);
    for (const t of this.turrets) {
      if (t.drop > 0) t.drop = Math.max(0, t.drop - DT);   // 空降中：不开火
      t.cd -= DT; if (t.cd > 0) continue;
      const e = this._nearestFrom(t.x, t.y, TURRET.range); if (!e) { t.cd = 0; continue; }
      const a = M.atan2(e.y - t.y, e.x - t.x); t.aim = a; t.cd = TURRET.cd;
      if (this.fx.turretBallistic) this._bullet("turret", t.x, t.y, a, TURRET.speed, TURRET.range, dmg, -1, {}, 1);   // 跨链路由：炮台子弹也吃弹道道具
      else this.bullets.push({ kind: "turret", x: t.x, y: t.y, vx: M.cos(a) * TURRET.speed, vy: M.sin(a) * TURRET.speed, life: TURRET.range / TURRET.speed, dmg, slot: -1, hits: [], pierce: 0, fam: { n: 0 } });
      this.events.push({ t: "fire", slot: -1, kind: "turret", x: t.x, y: t.y, ang: a });
    }
  }
  _minesTick() {
    const M = this.M;
    if (this.fx.mine > 0) {
      this.mine_t += DT * this.fx.mine;
      if (this.mine_t >= MINE.every) {
        this.mine_t -= MINE.every;
        if (this.mines.length < MINE.max) this.mines.push([this.crng.uniform(AX0 + 20, AX1 - 20), this.crng.uniform(AY0 + 20, AY1 - 20)]);
      }
    }
    if (!this.mines.length) return;
    const keep = [], dmg = MINE.dmg + MINE.perEng * Math.max(0, this.stat("eng")), mr = this.blastR(MINE.r);
    for (const m of this.mines) {
      let boom = false;
      for (const e of this.enemies) if (e.hp > 0 && M.hypot(e.x - m[0], e.y - m[1]) < e.r + MINE.trigger) { boom = true; break; }
      if (!boom) { keep.push(m); continue; }
      this.events.push({ t: "explode", x: m[0], y: m[1], r: mr, mine: true });
      if (this.fx.selfMine && M.hypot(this.x - m[0], this.y - m[1]) < mr + PR) this._selfHurt(this.fx.selfMine, "mine");   // 埋雷的代价：自己的雷也炸你
      for (const e of this.enemies) if (e.hp > 0 && M.hypot(e.x - m[0], e.y - m[1]) < mr + e.r) this._hit(e, dmg, -4);
    }
    this.mines = keep;
  }

  _bullets() {
    const M = this.M, keep = [];
    for (const b of this.bullets) {
      const px = b.x, py = b.y;   // 这一格出发点：按整段路线判命中，贴脸（怪就在枪口）和快子弹都不会穿过去
      if (b.ret) {
        if (b.back) {
          const dx = this.x - b.x, dy = this.y - b.y, d = M.hypot(dx, dy) || 1;
          if (d < 14) continue;
          const s = b.spd; b.vx = dx / d * s; b.vy = dy / d * s;
        }
        b.x += b.vx * DT; b.y += b.vy * DT; b.life -= DT; b.dist += b.spd * DT;
        if (!b.back && b.dist >= b.max) { b.back = true; b.hits = []; }
        if (b.life <= 0) continue;
      } else {
        b.x += b.vx * DT; b.y += b.vy * DT; b.life -= DT;
        if (b.life <= 0) { if (b.drop) this._landBig(b); continue; }
        if (!(AX0 <= b.x && b.x <= AX1 && AY0 <= b.y && b.y <= AY1)) {
          if (!(b.wall > 0)) { if (b.drop) { b.x = Math.min(AX1 - 10, Math.max(AX0 + 10, b.x)); b.y = Math.min(AY1 - 10, Math.max(AY0 + 10, b.y)); this._landBig(b); } continue; }
          // 弹墙：碰到场地边反弹，剩余射程不变；K 线反弹枪每次反弹伤害 +wgain
          if (b.x < AX0 || b.x > AX1) { b.vx = -b.vx; b.x = b.x < AX0 ? 2 * AX0 - b.x : 2 * AX1 - b.x; }
          if (b.y < AY0 || b.y > AY1) { b.vy = -b.vy; b.y = b.y < AY0 ? 2 * AY0 - b.y : 2 * AY1 - b.y; }
          b.wall--; b.dmg *= 1 + b.wgain; this.events.push({ t: "bounce_wall", x: Math.round(b.x), y: Math.round(b.y), slot: b.slot });
        }
      }
      let gone = false;
      for (const e of this.enemies) {
        if (e.hp <= 0 || b.hits.includes(e.id)) continue;
        if (segDist(e.x, e.y, px, py, b.x, b.y) < e.r + PROJ_R) {
          if (b.pd) this._unreserve(b, e);
          this._hit(e, b.dmg, b.slot); b.hits.push(e.id);
          if (b.ret) { if (b.hits.length > b.pierce) { gone = true; break; } continue; }   // 回旋：老规则
          gone = this._bulletHit(b, e, keep);
          if (gone || b.redirected) break;
        }
      }
      b.redirected = false;
      if (!gone) keep.push(b); else if (b.drop) this._landBig(b);
    }
    this.bullets = keep;
  }
  // 大金币落地：变成一枚能捡的币；带「撒钱雨」时改成炸一圈（炸过的不能捡）
  _landBig(b) {
    const M = this.M, BB = this.fx.bigBoom;
    if (BB) {
      const r = this.blastR(BB.r); this.events.push({ t: "explode", x: Math.round(b.x), y: Math.round(b.y), r, coin: true });
      for (const e of this.enemies) if (e.hp > 0 && M.hypot(e.x - b.x, e.y - b.y) < r + e.r) this._hit(e, b.dmg0 * BB.mult, b.slot);
      if (!b.sanjin) return;   // 千金散尽撒出去的是自己的钱：炸完照样落地能捡
    }
    if (b.drop > 0) { this.gems.push([b.x, b.y, b.drop]); this.events.push({ t: "coin_land", x: Math.round(b.x), y: Math.round(b.y) }); }
  }
  // 千金散尽（2026-12-13 Dylan：开场撒没怪、没收益、没情绪价值；撒一次、钱要能从怪身上打回来）：
  // 每波一次，等场上怪够多（sanjinTrigger 只）或这波过了 sanjinLate 才撒；一下子把手里的钱变成大金币，朝最近的一群怪同时射出去。
  // 每枚大金币扎进第一只打中的怪身上（怪带着钱），打死那只怪钱就掉出来；没打中的落地变成能捡的币
  _sanjinTick() {
    if (!this.sanjin_q) return;
    const S = SPEND, alive = this.enemies.filter(e => e.hp > 0 && !(e.enter > 0));
    if (alive.length < S.sanjinTrigger && this.wave_t < waveLen(this.wave) * S.sanjinLate) return;
    if (!alive.length) return;
    const n = Math.min(S.sanjinMax, Math.floor(this.coins / S.sanjinPer)); this.sanjin_q = 0; if (n <= 0) return;
    this.coins -= n * S.sanjinPer; this.spent += n * S.sanjinPer;
    const D = WEAPONS.coin, held = this.weapons.filter(w => w.id === "coin").reduce((m, w) => Math.max(m, w.tier), 1), M = this.M;
    const dmg = this.weaponDamage({ id: "coin", tier: held }) * D.fan.big.mult * S.sanjinMult;
    alive.sort((a, b) => (M.hypot(a.x - this.x, a.y - this.y) - M.hypot(b.x - this.x, b.y - this.y)) || a.id - b.id);
    this.events.push({ t: "sanjin", coins: n * S.sanjinPer, n });
    for (let k = 0; k < n; k++) {
      const e = alive[k % alive.length], ang = M.atan2(e.y - this.y, e.x - this.x) + (k >= alive.length ? (k / alive.length | 0) * 0.15 : 0);
      this._bullet("coin", this.x, this.y, ang, D.speed, 400, dmg, -5, D, held, { pierce: D.fan.big.pierce, big: true, drop: S.sanjinPer, sanjin: true });
      this.events.push({ t: "fire", slot: -5, kind: "coin", ang, big: true, sanjin: true });
    }
  }
  // 子弹打中一只怪之后：先分裂，再用穿透，再弹射；一家子最多打 maxHits 次。返回 true = 子弹没了
  _bulletHit(b, e, keep) {
    if (b.sanjin && b.drop) { e.carry = (e.carry || 0) + b.drop; b.drop = 0; }   // 千金散尽：钱扎进这只怪，打死才掉出来
    const M = this.M, fam = b.fam || (b.fam = { n: 0 });
    fam.n++;
    const total = this.bullets.length + keep.length;
    if (!b.child && fam.n < BAL.maxHits && total < BAL.maxBullets && (b.split > 0 || (b.splitKill > 0 && e.hp <= 0))) {
      const n = b.split || 2, a0 = M.atan2(b.vy, b.vx), spd = M.hypot(b.vx, b.vy);
      for (let k = 0; k < n; k++) {
        const a = n === 2 ? a0 + (k ? 1 : -1) * BAL.splitAng : a0 + (k - (n - 1) / 2) * BAL.splitAng;
        keep.push({ kind: b.kind, x: e.x, y: e.y, vx: M.cos(a) * spd, vy: M.sin(a) * spd, life: Math.max(b.life, BAL.splitLife), dmg: b.dmg * BAL.splitMult, slot: b.slot,
                    hits: b.hits.slice(), pierce: 0, bounce: 0, wall: 0, split: 0, splitKill: 0, wgain: 0, bmul: b.bmul, fam, child: true });
      }
      this.events.push({ t: "split", x: Math.round(e.x), y: Math.round(e.y), n, slot: b.slot });
    }
    if (fam.n >= BAL.maxHits) return true;
    if (b.pierce > 0) { b.pierce--; b.dmg *= BAL.pierceMult; return false; }
    if (b.bounce > 0) {   // 弹射：转向 bounceR 内最近、这颗没打过的怪（同距离按 id），不用随机
      let best = null, bd = BAL.bounceR * BAL.bounceR;
      for (const o of this.enemies) {
        if (o.hp <= 0 || b.hits.includes(o.id)) continue;
        const dx = o.x - e.x, dy = o.y - e.y, q = dx * dx + dy * dy;
        if (q < bd || (q === bd && best && o.id < best.id)) { bd = q; best = o; }
      }
      if (!best) return true;
      const spd = M.hypot(b.vx, b.vy), d = Math.sqrt(bd) || 1;
      b.x = e.x; b.y = e.y; b.vx = (best.x - e.x) / d * spd; b.vy = (best.y - e.y) / d * spd;
      b.life = Math.max(b.life, (d + best.r + 20) / spd); b.bounce--; b.dmg *= b.bmul; b.redirected = true;
      this.events.push({ t: "bounce", x: Math.round(e.x), y: Math.round(e.y), x2: Math.round(best.x), y2: Math.round(best.y), slot: b.slot });
      return false;
    }
    return true;
  }

  _enemyShots() {
    const keep = [];
    for (const p of this.shots_e) {
      p[0] += p[2] * DT; p[1] += p[3] * DT; p[4] -= DT;
      if (p[4] <= 0 || !(AX0 <= p[0] && p[0] <= AX1 && AY0 <= p[1] && p[1] <= AY1)) continue;
      if (this.minions.length) { let blk = null; for (const m of this.minions) if (m.drop <= 0 && m.hp > 0 && this.M.hypot(p[0] - m.x, p[1] - m.y) < PROJ_R + SUM.mr) { blk = m; break; } if (blk) { this._mHurt(blk, p[5]); continue; } }   // 小弟能挡子弹
      if (this.M.hypot(p[0] - this.x, p[1] - this.y) < PROJ_R + PR) { if (this.invuln <= 0) this._hurt(p[6] ? this._pierceRaw(p[5], p[6]) : p[5], p[0], p[1]); continue; }
      keep.push(p);
    }
    this.shots_e = keep;
  }
  _fire(x, y, ang, speed, life, mult = 1, pierce = 0) {   // pierce：这一发有多少比例的伤害无视护甲（保证金追缴）
    this.shots_e.push(pierce ? [x, y, this.M.cos(ang) * speed, this.M.sin(ang) * speed, life, dmgMult(this.wave) * mult, pierce] : [x, y, this.M.cos(ang) * speed, this.M.sin(ang) * speed, life, dmgMult(this.wave) * mult]);
    this.events.push({ t: "shot", x, y });
  }
  _clamp(e) { const r = e.r; e.x = Math.min(AX1 - r, Math.max(AX0 + r, e.x)); e.y = Math.min(AY1 - r, Math.max(AY0 + r, e.y)); }
  _explode(e) {
    const B = MECH.bomb, d = this.M.hypot(e.x - this.x, e.y - this.y);
    this.events.push({ t: "explode", x: e.x, y: e.y, r: B.radius });
    if (d < B.radius + PR && this.invuln <= 0) this._hurt(B.dmg * dmgMult(this.wave) * e.dm, e.x, e.y);
    for (const m of this.minions) if (m.drop <= 0 && this.M.hypot(m.x - e.x, m.y - e.y) < B.radius + SUM.mr) this._mHurt(m, B.dmg * dmgMult(this.wave) * e.dm);
    e.st = "gone"; e.hp = 0;
  }
  // 首领出招（docs/关卡与Boss设计.md 第 6 节；2026-12-13 Dylan：首领存在感太低、不恐怖）。
  // 每个首领波的招式表在 balance 的 bossAI.sets；按顺序轮流出，不用随机数（回放和商店预告都稳定）。
  // 每招都先有预警：冲锋先画红线、砸地先亮红圈、弹幕前停顿；血量低于 phases[0] / phases[1] 进二、三阶段：招间隔缩短、弹幕多一圈、砸地多两个圈。
  // 场景首领的特色招。返回 true = 这招认得（已设好 e.st / e.tm）
  _sceneMove(e, atk, ux, uy, oy, ox) {
    const SB = B.sceneBoss, M = this.M, rr = new PyRandom(this.seed * 7919 + this.wave * 31 + (e.pi || 0) * 131 + 17);
    if (atk === "spray") { const P = SB.spray; e.st = "spray"; e.tm = P.aim; e.k = P.volleys; e.ang = M.atan2(oy, ox); this.events.push({ t: "aim", id: e.id, x: e.x, y: e.y, ang: Math.round(e.ang * 1000) / 1000, in: P.aim, boss: true }); return true; }
    if (atk === "stampede" || atk === "avalanche") {   // 一群动物 / 一道雪崩横穿，正对你这一行，撞到你很疼；带子外就安全
      const P = SB.band, dir = rr.random() < 0.5 ? 1 : -1, y = Math.max(AY0 + P.band / 2, Math.min(AY1 - P.band / 2, this.y));
      this.bands.push({ y, dir, t: -P.warn, dur: P.dur, band: P.band, hit: false, dmg: P.dmg * dmgMult(this.wave) * e.em, ev: atk === "avalanche" ? "avalanche" : "herd", go: false });
      this.events.push({ t: "band_warn", y: Math.round(y), dir, band: P.band, in: P.warn, kind: atk });   // 预警：这一行要被冲，warn 秒后真的冲（那时再发 herd / avalanche 事件）
      e.st = "rest"; e.tm = P.rest; return true;
    }
    if (atk === "tilt") { const P = SB.tilt, a = rr.random() * 2 * PI; this.tilt = { t: P.sec, fx: M.cos(a) * P.force, fy: M.sin(a) * P.force }; this.events.push({ t: "tilt", ang: Math.round(a * 1000) / 1000, sec: P.sec }); e.st = "rest"; e.tm = P.rest; return true; }
    if (atk === "roulette") {   // 荷官：全场红圈，只留一块安全格
      const P = SB.roulette, sx = rr.uniform(AX0 + P.safe, AX1 - P.safe), sy = rr.uniform(AY0 + P.safe, AY1 - P.safe);
      for (let x = AX0 + P.step / 2; x < AX1; x += P.step) for (let y = AY0 + P.step / 2; y < AY1; y += P.step) if (M.hypot(x - sx, y - sy) > P.safe) this.orders.push([x, y, P.delay, P.r, P.dmg * dmgMult(this.wave) * e.em, "smash"]);
      this.events.push({ t: "roulette", x: Math.round(sx), y: Math.round(sy), r: P.safe, delay: P.delay });
      e.st = "rest"; e.tm = P.rest; return true;
    }
    if (atk === "crowd") {   // 粉丝团：在你周围围一圈往里挤，留 gap 个缺口
      const P = SB.crowd, a0 = rr.random() * 2 * PI;
      if (this.enemies.length < TUNE.enemyCap) for (let k = P.gap; k < P.n; k++) { const a = a0 + 2 * PI * k / P.n; this._newE.push([P.kind, Math.max(AX0 + 10, Math.min(AX1 - 10, this.x + M.cos(a) * P.r)), Math.max(AY0 + 10, Math.min(AY1 - 10, this.y + M.sin(a) * P.r))]); }
      this.events.push({ t: "summon", x: e.x, y: e.y, boss: true, crowd: true }); e.st = "rest"; e.tm = P.rest; return true;
    }
    if (atk === "drop") { const P = SB.drop; e.land = [this.x, this.y]; e.enter = P.up; e.st = "air"; e.tm = P.up; this.orders.push([this.x, this.y, P.up, P.r, P.dmg * dmgMult(this.wave) * e.em, "smash"]); this.events.push({ t: "boss_jump", id: e.id, x: Math.round(this.x), y: Math.round(this.y), in: P.up }); return true; }
    if (atk === "rally") { const P = SB.rally; this.rallyT = P.sec; this.events.push({ t: "rally", sec: P.sec, x: e.x, y: e.y }); e.st = "rest"; e.tm = P.rest; return true; }
    return false;
  }
  // 场景首领的横穿带子（动物群 / 雪崩）和场地倾斜
  _hazardTick() {
    if (this.tilt) { const T = this.tilt; T.t -= DT; this.x += T.fx * DT; this.y += T.fy * DT; this.x = Math.max(AX0 + PR, Math.min(AX1 - PR, this.x)); this.y = Math.max(AY0 + PR, Math.min(AY1 - PR, this.y)); for (const e of this.enemies) if (e.kind !== "boss") { e.x += T.fx * DT * 0.6; e.y += T.fy * DT * 0.6; this._clamp(e); } if (T.t <= 0) this.tilt = null; }
    if (!this.bands.length) return;
    const W = AX1 - AX0;
    for (const b of this.bands) {
      b.t += DT; if (b.t < 0) continue;
      if (!b.go) { b.go = true; this.events.push({ t: b.ev, y: Math.round(b.y), dir: b.dir, dur: b.dur, band: b.band, boss: true }); }
      const fx = b.dir > 0 ? AX0 + W * b.t / b.dur : AX1 - W * b.t / b.dur;
      if (!b.hit && Math.abs(this.y - b.y) < b.band / 2 + PR && Math.abs(this.x - fx) < 30 && this.invuln <= 0) { b.hit = true; this._hurt(b.dmg, fx, this.y); }
    }
    this.bands = this.bands.filter(b => b.t < b.dur);
  }
  _bossAI(e, ox, oy, d, ux, uy, v) {
    const A = B.bossAI, M = this.M, ph = e.hp > e.maxhp * A.phases[0] ? 0 : e.hp > e.maxhp * A.phases[1] ? 1 : 2;
    if (ph !== (e.ph || 0)) { e.ph = ph; this.events.push({ t: "boss_phase", id: e.id, phase: ph + 1, x: e.x, y: e.y }); }
    const set = e.sb ? B.sceneBoss[e.sb].moves : A.sets[Math.min(FINAL_WAVE, this.wave)] || A.sets[Object.keys(A.sets).filter(k => +k <= this.wave).pop()] || ["ring"];
    if (e.dmg0 === undefined) { e.dmg0 = e.dmg; e.st = "walk"; e.cd = A.first; e.pi = 0; }
    if (e.st === "walk") {
      e.x += ux * v * A.speed; e.y += uy * v * A.speed; e.cd -= DT;
      if (e.cd > 0) return;
      const atk = set[e.pi++ % set.length];
      if (atk === "charge") { const C = A.charge; e.st = "aim"; e.tm = C.aim; e.dir = [ux, uy]; this.events.push({ t: "aim", id: e.id, x: e.x, y: e.y, ang: Math.round(M.atan2(oy, ox) * 1000) / 1000, in: C.aim, boss: true }); }
      else if (atk === "ring") { e.st = "ring"; e.tm = A.ring.wind; e.k = A.ring.waves[ph]; }
      else if (atk === "slam") {
        const S = A.slam, n = S.n[ph], { AX0, AY0, AX1, AY1 } = ARENA;
        for (let k = 0; k < n; k++) {
          const a = k ? 2 * PI * (k - 1) / (n - 1) + e.pi : 0, r = k ? S.spread : 0;
          const x = Math.max(AX0 + 20, Math.min(AX1 - 20, this.x + M.cos(a) * r)), y = Math.max(AY0 + 20, Math.min(AY1 - 20, this.y + M.sin(a) * r));
          this.orders.push([x, y, S.delay + k * S.stagger, S.radius, S.dmg * dmgMult(this.wave) * e.em, "smash"]);
        }
        e.st = "rest"; e.tm = S.rest;
      } else if (this._sceneMove(e, atk, ux, uy, oy, ox)) {
        // 场景首领的特色招（_sceneMove 里设好状态）
      } else if (atk === "summon") {
        const S = A.summon, n = S.n[ph];
        if (this.enemies.length < TUNE.enemyCap) { for (let k = 0; k < n; k++) { const a = 2 * PI * k / n; this._newE.push([S.kind, e.x + M.cos(a) * 30, e.y + M.sin(a) * 30]); } this.events.push({ t: "summon", x: e.x, y: e.y, boss: true }); }
        e.st = "rest"; e.tm = S.rest;
      }
      return;
    }
    e.tm -= DT;
    if (e.st === "aim") { if (e.tm <= 0) { e.st = "dash"; e.tm = A.charge.dist / A.charge.speed; e.dmg = e.dmg0 * A.charge.dmg; this.events.push({ t: "boss_dash", id: e.id }); } return; }
    if (e.st === "dash") {
      e.x += e.dir[0] * A.charge.speed * DT; e.y += e.dir[1] * A.charge.speed * DT;
      const { AX0, AY0, AX1, AY1 } = ARENA, rr = e.r;
      if (e.tm <= 0 || !(AX0 + rr < e.x && e.x < AX1 - rr && AY0 + rr < e.y && e.y < AY1 - rr)) { e.st = "rest"; e.tm = A.charge.recover; e.dmg = e.dmg0; }
      return;
    }
    if (e.st === "spray") {   // 香槟：锁定方向连喷几排
      if (e.tm > 0) return;
      const P = B.sceneBoss.spray;
      for (let k = 0; k < P.n; k++) this._fire(e.x, e.y, e.ang + (k - (P.n - 1) / 2) * P.spread, P.speed, P.life);
      if (--e.k > 0) { e.tm = P.gap; return; }
      e.st = "rest"; e.tm = P.rest; return;
    }
    if (e.st === "air") {   // 外星人：飞上天（不吃伤害），落到预警圈中心
      if (e.tm > 0) return;
      e.x = e.land[0]; e.y = e.land[1]; e.st = "rest"; e.tm = B.sceneBoss.drop.rest; this.events.push({ t: "boss_land", id: e.id, x: Math.round(e.x), y: Math.round(e.y) }); return;
    }
    if (e.st === "ring") {
      if (e.tm > 0) return;
      const R = A.ring, n = this.wave >= FINAL_WAVE ? B.run.finalBoss.ring : R.n, a0 = M.atan2(oy, ox) + (e.k % 2 ? PI / n : 0);
      for (let k = 0; k < n; k++) this._fire(e.x, e.y, a0 + 2 * PI * k / n, R.speed, R.life);
      if (--e.k > 0) { e.tm = R.gap; return; }
      e.st = "rest"; e.tm = R.rest; return;
    }
    if (e.tm <= 0) { e.st = "walk"; e.cd = A.gap[ph] * (e.sb ? B.sceneBoss.gap : this.wave >= FINAL_WAVE && ph === 2 ? B.run.finalBoss.enrageCd : 1); }
  }

  _moveSpecial(e) {
    const M = this.M, s = ENEMY[e.kind], ox = this.x - e.x, oy = this.y - e.y, d = M.hypot(ox, oy) || 1, ux = ox / d, uy = oy / d, v = s.speed * e.spd * e.bs * DT;
    if (SPECIAL3.has(e.kind)) { MOVE3[e.kind].call(this, e, { ox, oy, d, ux, uy, v }); this._clamp(e); return; }
    if (e.kind === "healer") {
      const H = MECH.heal;
      if (d > H.keep + 30) { e.x += ux * v; e.y += uy * v; } else if (d < H.keep - 30) { e.x -= ux * v; e.y -= uy * v; } else { e.x += -uy * e.side * v; e.y += ux * e.side * v; }
      e.cd -= DT;
      if (e.cd <= 0) {
        e.cd = H.cd; let n = 0;
        for (const o of this.enemies) if (o !== e && o.hp > 0 && o.hp < o.maxhp && M.hypot(o.x - e.x, o.y - e.y) < H.radius) { o.hp = Math.min(o.maxhp, o.hp + H.frac * o.maxhp); n++; }
        this.events.push({ t: "enemy_heal", x: e.x, y: e.y, r: H.radius, n });
      }
    } else if (e.kind === "bomber") {
      const B = MECH.bomb;
      if (e.st === "walk") { e.x += ux * v; e.y += uy * v; if (d < B.trigger) { e.st = "wind"; e.tm = B.wind; this.events.push({ t: "bomb_wind", id: e.id, x: e.x, y: e.y, r: B.radius }); } }
      else if (e.st === "wind") { e.tm -= DT; if (e.tm <= 0) e.st = "boom"; }
    } else if (e.kind === "summoner") {
      const S = MECH.summon;
      if (d > 160) { e.x += ux * v; e.y += uy * v; } else if (d < 110) { e.x -= ux * v; e.y -= uy * v; }
      e.cd -= DT;
      if (e.cd <= 0) {
        e.cd = S.cd;
        if (this.enemies.length < TUNE.enemyCap && e.made < S.max) {
          for (let k = 0; k < S.n; k++) this._newE.push([S.kind, e.x + (k ? 16 : -16), e.y + 12]);
          e.made += S.n; this.events.push({ t: "summon", x: e.x, y: e.y });
        }
      }
    } else if (e.kind === "puddler") {
      const P = MECH.puddle;
      e.x += ux * v; e.y += uy * v; e.cd -= DT;
      if (e.cd <= 0) { e.cd = P.cd; this.puddles.push([e.x, e.y, P.life]); this.events.push({ t: "puddle", x: e.x, y: e.y }); }
    } else if (e.kind === "shield") {
      e.x += ux * v; e.y += uy * v;
    } else if (e.kind === "spitter") {
      let vx, vy;
      if (d > MECH2.spit.range + 30) { vx = ux; vy = uy; } else if (d < MECH2.spit.range - 30) { vx = -ux; vy = -uy; } else { vx = -uy * e.side; vy = ux * e.side; }
      e.x += vx * v; e.y += vy * v; e.cd -= DT;
      if (e.cd <= 0 && d < 320) { this._fire(e.x, e.y, M.atan2(oy, ox), MECH2.spit.speed, MECH2.spit.life, e.dm * e.bd); e.cd = MECH2.spit.cd; }
    } else if (e.kind === "charger") {
      e.cd -= DT;
      // 重骑兵（2026-12-13 Dylan：要冲得远、能穿过你、难杀、撞得疼）：蓄力时一直盯着你转向，最后 lock 秒才锁方向；
      // 冲的距离 = 离你多远 + over（冲过你再跑一截），至少 dash 秒；冲的时候撞人 ×dashDmg、受到的伤害 ×armor
      const C = MECH2.charge;
      if (e.st === "walk") { e.x += ux * v; e.y += uy * v; if (e.cd <= 0 && d < C.trigger) { e.st = "wind"; e.tm = C.wind; e.dir = [ux, uy]; } }
      else if (e.st === "wind") { e.tm -= DT; if (e.tm > (C.lock || 0)) { e.dir = [ux, uy]; e.go = d; } if (e.tm <= 0) { e.st = "dash"; e.tm = Math.max(C.dash, ((e.go || d) + (C.over || 0)) / C.speed); if (e.dmg0 === undefined) e.dmg0 = e.dmg; e.dmg = e.dmg0 * (C.dashDmg || 1); } }
      else {
        e.x += e.dir[0] * C.speed * DT; e.y += e.dir[1] * C.speed * DT; e.tm -= DT;
        const rr = e.r; if (e.tm <= 0 || !(AX0 + rr < e.x && e.x < AX1 - rr && AY0 + rr < e.y && e.y < AY1 - rr)) { e.st = "walk"; e.cd = C.cd; if (e.dmg0 !== undefined) e.dmg = e.dmg0; }
      }
    } else this._bossAI(e, ox, oy, d, ux, uy, v);   // 首领：轮流出招（冲锋 / 弹幕 / 砸地 / 召唤），血越少招越快
    this._clamp(e);
  }

  // ---------- 第二批小怪、宝物怪、怪潮（docs/小怪与怪潮设计.md） ----------
  // 本波的安排：有没有宝物怪、有没有怪潮、哪一种、什么时候。只看种子和波次（自己的随机数流），所以商店能提前预告，也不改变普通刷怪
  wavePlan(w) {
    const out = { tide: null, treasure: null };
    if (bossWave(w)) return out;
    const rr = new PyRandom(this.seed * 7919 + w * 31 + 13), len = waveLen(w), T = TREASURE, D = TIDES;
    const u1 = rr.random(), t1 = rr.random(), u2 = rr.random(), u3 = rr.random(), t2 = rr.random(), a = rr.random() * 2 * PI;
    if (T && w >= T.from && u1 < step(T.chance, w)) out.treasure = { at: len * (T.window[0] + (T.window[1] - T.window[0]) * t1) };
    if (D && w >= D.from && u2 < step(D.chance, w)) {
      const types = Object.keys(D.types).filter(k => !(D.types[k].from > w)).sort();
      let tot = 0; for (const k of types) tot += D.types[k].w;
      let u = u3 * tot, type = types[types.length - 1];
      for (const k of types) { if (u < D.types[k].w) { type = k; break; } u -= D.types[k].w; }
      out.tide = { type, at: len * (D.at[0] + (D.at[1] - D.at[0]) * t2), ang: a };
    }
    return out;
  }
  _planTick() {
    if (this._plan_w !== this.wave) { this._plan_w = this.wave; this._plan = this.wavePlan(this.wave); }
    const pl = this._plan, t = this.wave_t;
    if (pl.treasure && !pl.treasure.done && t >= pl.treasure.at) { pl.treasure.done = true; this._spawnTreasure(this.rng.random() * 2 * PI); }
    const td = pl.tide;
    if (td && !td.warned && t >= td.at - TIDES.warn) {
      td.warned = true;
      this.events.push({ t: "tide_warn", type: td.type, in: Math.round(Math.min(TIDES.warn, td.at - t) * 100) / 100, ang: Math.round(td.ang * 1000) / 1000 });
    }
    if (td && !td.done && t >= td.at) { td.done = true; this._tide(td); }
  }
  _spawnTreasure(a) {   // 离玩家 dist 远、尽量在场地里的地方出一只宝物怪
    const T = TREASURE, M = this.M;
    let x = this.x, y = this.y;
    for (let i = 0; i < 8; i++) {
      const b = a + i * PI / 4; x = this.x + M.cos(b) * T.dist; y = this.y + M.sin(b) * T.dist;
      if (x > AX0 + 30 && x < AX1 - 30 && y > AY0 + 30 && y < AY1 - 30) break;
    }
    x = Math.min(AX1 - 30, Math.max(AX0 + 30, x)); y = Math.min(AY1 - 30, Math.max(AY0 + 30, y));
    this.warn.push([x, y, T.kind, T.warn, false]);
    this.events.push({ t: "treasure_spawn", x: Math.round(x), y: Math.round(y), in: T.warn });
  }
  _tide(td) {
    const D = TIDES.types[td.type], w = this.wave, M = this.M, r = this.rng, warn = TUNE.spawnWarn;
    let n = 0;
    if (td.type === "ring") {   // 爆仓包围：以玩家为中心一圈，td.ang 是缺口的方向
      n = Math.round(D.n + D.per * w);
      for (let k = 0; k < n; k++) {
        const a = td.ang + D.gap / 2 + (2 * PI - D.gap) * k / Math.max(1, n - 1);
        let kind = this._kind(r.random()); if (!RING_OK.has(kind)) kind = "chaser";
        const x = Math.min(AX1 - 15, Math.max(AX0 + 15, this.x + M.cos(a) * D.radius)), y = Math.min(AY1 - 15, Math.max(AY0 + 15, this.y + M.sin(a) * D.radius));
        this.warn.push([x, y, kind, warn, false, { tide: true }]);
      }
    } else if (td.type === "stampede") {   // 恐慌踩踏：玩家一侧 dist 外一排，朝对面直线冲；那一侧放不下就换到对面
      n = Math.round(D.n + D.per * w);
      const side = Math.round(td.ang / (PI / 2)) & 3, U = [[1, 0], [0, 1], [-1, 0], [0, -1]];
      let [ux, uy] = U[side];   // 怪从玩家的 -u 方向那一侧出来，往 +u 冲
      const fits = (cx, cy) => cx > AX0 && cx < AX1 && cy > AY0 && cy < AY1;
      if (!fits(this.x - ux * D.dist, this.y - uy * D.dist)) { ux = -ux; uy = -uy; }
      const cx = this.x - ux * D.dist, cy = this.y - uy * D.dist, mix = new Set(mixV3(w).map(m => m[0]));
      const kinds = D.kinds.filter(k => k === "runner" || mix.has(k));
      for (let k = 0; k < n; k++) {
        const off = -D.width / 2 + D.width * k / Math.max(1, n - 1);
        const x = Math.min(AX1 - 15, Math.max(AX0 + 15, cx - uy * off)), y = Math.min(AY1 - 15, Math.max(AY0 + 15, cy + ux * off));
        this.warn.push([x, y, kinds[k % kinds.length], warn, false, { tide: true, rush: [ux, uy, D.rush] }]);
      }
      td.dir = [ux, uy];
    } else if (td.type === "surge") {
      this.surge = D.dur;
    } else if (td.type === "airdrop") {
      n = D.n; for (let k = 0; k < n; k++) this._spawnTreasure(td.ang + 2 * PI * k / n);
    }
    this.events.push({ t: "tide", type: td.type, n, ang: Math.round(td.ang * 1000) / 1000, dir: td.dir || null });
  }
  // 地上的限价单圈和「0」字炸弹：到时间炸，玩家在圈里就吃伤害
  _groundTick() {
    const M = this.M;
    if (this.orders.length) {
      const keep = [];
      for (const o of this.orders) {
        o[2] -= DT; if (o[2] > 0) { keep.push(o); continue; }
        this.events.push(o[5] ? { t: "order_fill", x: o[0], y: o[1], r: o[3], kind: o[5] } : { t: "order_fill", x: o[0], y: o[1], r: o[3] });
        if (M.hypot(o[0] - this.x, o[1] - this.y) < o[3] + PR && this.invuln <= 0) this._hurt(o[4], o[0], o[1]);
      }
      this.orders = keep;
    }
    if (this.bombs0.length) {
      const keep = [];
      for (const b of this.bombs0) {
        b[2] -= DT; if (b[2] > 0) { keep.push(b); continue; }
        this.events.push({ t: "explode", x: b[0], y: b[1], r: b[3], zero: true });
        if (M.hypot(b[0] - this.x, b[1] - this.y) < b[3] + PR && this.invuln <= 0) this._hurt(b[4], b[0], b[1]);
      }
      this.bombs0 = keep;
    }
  }
  // 穿甲：让 frac 比例的伤害不吃护甲。_hurt 不动，把原始伤害放大到「过完护甲正好等于想要的」
  _pierceRaw(raw, frac) {
    const ar = this.stat("armor"), K = P.armorK, f = ar >= 0 ? K / (K + ar) : 1 - ar / K;
    return raw * (1 - frac) + raw * frac / f;
  }
  _kolTick() {   // 喊单 KOL 的光环：每格重算谁在光环里（不叠加）
    const kols = [];
    if (this.rallyT > 0) this.rallyT -= DT;
    for (const e of this.enemies) { e.bs = this.rallyT > 0 && e.kind !== "boss" ? B.sceneBoss.rally.speed : 1; e.bd = 1; if (e.kind === "kol" && e.hp > 0 && !(e.enter > 0)) kols.push(e); }
    if (!kols.length) return;
    const K = MECH3.kol, M = this.M;
    for (const e of this.enemies) {
      if (e.kind === "kol" || e.kind === "block" || (TREASURE && e.kind === TREASURE.kind)) continue;
      for (const k of kols) if (M.hypot(k.x - e.x, k.y - e.y) < K.radius) { e.bs = K.speed; e.bd = K.dmg; break; }
    }
  }
  _kill3(e) {   // 第二批小怪和宝物怪死的时候
    const M = this.M;
    if (TREASURE && e.kind === TREASURE.kind) {
      const T = TREASURE, tot = Math.max(1, Math.round((T.coin + T.coinPerWave * this.wave) * Math.max(0.5, 1 + this.stat("luck") / 100)));
      for (let k = 0; k < T.piles; k++) { const v = Math.floor(tot / T.piles) + (k < tot % T.piles ? 1 : 0), a = 2 * PI * k / T.piles; if (v) this.gems.push([e.x + M.cos(a) * 14, e.y + M.sin(a) * 14, v]); }
      for (let k = 0; k < T.crate; k++) { this.crate_drops.push([e.x + k * 12, e.y + 10]); this.events.push({ t: "crate_drop", x: e.x, y: e.y }); }
      for (let k = 0; k < T.heart; k++) this.hearts.push([e.x, e.y - 12, CONSUMABLES.hongbao.heal + this.fx.heartHeal, this.heartLife()]);
      this.events.push({ t: "treasure_kill", x: e.x, y: e.y, coins: tot });
    } else if (e.kind === "uni" && e.stolen > 0) {
      this.gems.push([e.x, e.y, e.stolen]); this.events.push({ t: "steal_back", x: e.x, y: e.y, amount: e.stolen });
    } else if (e.kind === "luna" && e.gen < MECH3.luna.gens) {
      const L = MECH3.luna, g = e.gen + 1;
      for (let k = 0; k < L.n; k++) { const a = 2 * PI * k / L.n + 0.7; this._newE.push(["luna", e.x + M.cos(a) * 10, e.y + M.sin(a) * 10, { gen: g, hpf: L.hp ** g, rf: L.r ** g, loot: 0, tide: e.tide }]); }
      this.events.push({ t: "split", x: e.x, y: e.y, kind: "luna", gen: g });
    } else if (e.kind === "ponzi") {   // 资金盘爆雷：朝四面八方放慢子弹
      const Z = MECH3.ponzi;
      for (let k = 0; k < Z.n; k++) this._fire(e.x, e.y, 2 * PI * k / Z.n + 0.3, Z.speed, Z.life, Z.dmg * e.dm);
      this.events.push({ t: "ponzi_burst", x: e.x, y: e.y, n: Z.n });
    } else if (e.kind === "tudog") {
      const Z = MECH3.tudog;
      this.bombs0.push([e.x, e.y, Z.fuse, Z.radius, Z.dmg * dmgMult(this.wave) * e.dm]);
      this.events.push({ t: "zero_bomb", x: e.x, y: e.y, r: Z.radius, fuse: Z.fuse });
    }
  }

  // ---------- 波次之间 ----------
  _endWave() {
    let left = 0; for (const g of this.gems) left += g[2];   // 地上没捡的钱不直接入账，进「待领池」（不算利息），以后捡钱时翻倍补发
    if (this.fx.poolToXp && left) { this._gainXp(left * this.fx.poolToXp); this.events.push({ t: "tuition", xp: left }); left = 0; }   // 交学费：没捡的钱变成经验，不进待领池
    this.coin_pool += left;                                   // 箱子照旧自动收走
    this.crates += this.crate_drops.length; this.crate_drops = [];
    this.enemies = []; this.bullets = []; this.gems = []; this.warn = []; this.shots_e = []; this.puddles = []; this.hearts = []; this._newE = [];
    this.orders = []; this.bombs0 = []; this.surge = 0; this.bands = []; this.tilt = null; this.rallyT = 0;
    this.waves_cleared++;
    const hv = Math.max(0, Math.round(this.stat("harvest"))); this.coins += hv; this.harvest_got += hv;
    this.max_luck = Math.max(this.max_luck, Math.round(this.statRaw("luck"))); this.strikes = []; this._spillQ = [];
    this.leeks = []; this.parcels = []; this._shockQ = []; this.frozen = 0; this.still_t = 0; if (this.dog) { const d = this.dog; if (d.down) { d.down = 0; d.hp = this.dogMaxHp(); } d.x = this.x - 26; d.y = this.y + 18; d.cd = 0; d.inv = 0; }   // 第二批：韭菜、包、冻结清掉，小狗回来（倒地的直接复活）
    if (this.piggies.length) { let kept = 0, lost = 0; for (const p of this.piggies) { const k = Math.floor(p.coins * this.sp.goldpig.endKeep); kept += k; lost += p.coins - k; p.coins = 0; p.arm = 0; p.cd = 0; p.x = this.x; p.y = this.y + this.sp.goldpig.follow; } if (kept || lost) { this.coins += kept; this.earned += kept; this.events.push({ t: "piggy_end", kept, lost }); } }   // 存钱罐：波末没砸的币一半进口袋一半没了
    this.max_crit = Math.max(this.max_crit, Math.round(this.statRaw("crit")));   // 解锁用：一局里到过的最高暴击率、一整波没受伤的波数
    if (this.damage_taken === this._dt0) this.nohit_waves++; this._dt0 = this.damage_taken;
    if (this.sp.heat && this.heat) { const tip = this.heat * this.sp.heat.coin; this.coins += tip; this.events.push({ t: "tips", coins: tip }); }   // 直播：波末打赏
    let it = 0; if (!this.sp.noInterest && !this.fx.noInterest) for (const i of this.fx.interest) it += Math.min(i.cap, Math.floor(Math.max(0, this.coins) / i.per));   // 散财、消费返利：没有利息
    this.coins += it; this.interest_got += it;
    if (this.fx.waveFee && this.coins > 0) { const fee = Math.min(this.coins, this.fx.waveFee); this.coins -= fee; this.events.push({ t: "fee", coins: fee }); }   // 付费社群：会员费
    if (this.sp.moonlight && this.coins > 0) { const lost = Math.floor(this.coins * this.sp.moonlight); this.coins -= lost; if (lost) this.events.push({ t: "moonlight", lost }); }   // 散财：月光，波末钱掉一半
    for (const m of this.fx.perWave) for (const [k, v] of Object.entries(m)) this.st[k] += v;
    this.cpi *= INFLATION.perWave;
    this._refresh();
    this.shop_log.push({ wave: this.wave, coins_in: this.coins, harvest: hv, interest: it, actions: [] });
    this.events.push({ t: "wave_end", wave: this.wave, harvest: hv, interest: it, pooled: left, pool: this.coin_pool });
    if (this.scene && --this.scene.left <= 0) { this.events.push({ t: "scene_end", id: this.scene.id }); this.scene = null; this.herd = null; this._herdSlow = false; this.sc = null; this.cheer = 0; this.bellT = 0; this._refresh(); }
    if (this.wave === FINAL_WAVE && !this.endless) { this.phase = "win"; this.events.push({ t: "win" }); return; }
    this._afterWave();
  }
  _afterWave() {
    if (this.lrng_wave !== this.wave) { this.lrng_wave = this.wave; this.lrng = new PyRandom(this.seed * 7919 + this.wave * 31 + 2); }
    if (this.pending_levels > 0) { this.phase = "levelup"; this.lv_rerolls = 0; this._rollLevel(); }
    else if (this.crates > 0) { this.phase = "crate"; this._rollCrate(); }
    else { this.phase = "shop"; this.rerolls = 0; this.recent_spent = 0; this.shop_spend = 0; this._deal(); }
  }
  _rollLevel() {
    const c = [];
    const want = (CHARS[this.char]?.lvChoices || B.levelChoices) + this.fx.lvChoices;   // 多看几家研报：升级选项 +1
    const L = PICK.level, pref = CHARS[this.char].lvPref || [], main = SCHOOLS[this.mainSchool()], flat = this.wave >= L.flatFrom;
    const w0 = this.weapons[0] && WEAPONS[this.weapons[0].id], cls = w0 ? (w0.tags.includes("element") ? "element" : w0.cls) : null;
    const wf = k => 1 + (flat ? 0 : L.pref * pref.includes(k)) + L.school * ((main ? main.stats.includes(k) : false) || k === cls);
    let guard = 0;
    while (c.length < want && guard++ < 200) {
      const no = CHARS[this.char].noStats || [];
      const k = this._wpick(LEVEL_IDS.filter(x => !c.some(y => y.stat === x) && !no.includes(x)), wf, this.lrng.random()), tier = this._tierRoll(this.lrng.random());
      c.push({ stat: k, tier, amount: upgradeAmount(k, tier) });
    }
    if (!this.lv_first_done && pref.length && !c.some(x => pref.includes(x.stat))) {   // 第一次升级：保证有一个角色偏向属性
      const k = pref[0], tier = c[c.length - 1].tier; c[c.length - 1] = { stat: k, tier, amount: upgradeAmount(k, tier) };
    }
    this.lv_first_done = true;
    this.lv_choices = c;
  }
  levelRerollCost() { return Math.max(1, pyRound((SHOP.levelRerollBase + this.lv_rerolls) * this.cpi)); }
  _rollCrate() {   // 箱子里的道具比商店高一档的概率更大（幸运也加成）
    const tier = Math.min(4, this._tierRoll(this.lrng.random()) + (this.lrng.random() < SHOP.crateBump ? 1 : 0));
    const u = this.lrng.random(), a = this.lrng.random();
    this.crate_item = this._pickItem(tier, u, this._tagCounts(), this._kindRoll(a, PICK.crateMech));   // 同一张类别比例，机制 +crateMech
  }
  crateRecycleValue() { return this.crate_item ? Math.max(1, pyRound(ITEMS[this.crate_item].price * this.cpi * CONSUMABLES.crate.recycle)) : 0; }
  _tierRoll(u) {
    const w = this.wave, lk = 1 + Math.max(0, this.stat("luck")) / SHOP.luckDiv, O = SHOP.tierOdds;
    const odds = t => w >= O[t].from ? Math.min(O[t].cap, (w - O[t].from + 1) * O[t].step) * lk : 0;
    const hi = this._phase().high, p4 = odds(4) * hi, p3 = odds(3) * hi, p2 = odds(2);
    return u < p4 ? 4 : u < p4 + p3 ? 3 : u < p4 + p3 + p2 ? 2 : 1;
  }
  // ---------- 流派和按权重抽货 ----------
  _phase() { let ph = PICK.phase[0][1]; for (const [from, v] of PICK.phase) if (this.wave >= from) ph = v; return ph; }
  luckF() { return Math.min(PICK.luckMax, Math.max(PICK.luckMin, 1 + this.stat("luck") / SHOP.luckDiv)); }
  schoolOf(o) { return (o.type === "weapon" ? WEAPONS[o.id].school : o.type === "item" ? ITEMS[o.id].school : null) || []; }
  // 手里每个标签 / 流派出现几次（武器的套装标签和流派都算，道具算流派）
  _tagCounts() {
    const n = {};
    for (const w of this.weapons) for (const t of [...WEAPONS[w.id].tags, ...(WEAPONS[w.id].school || [])]) n[t] = (n[t] || 0) + 1;
    for (const id of this.items) for (const t of ITEMS[id].school || []) n[t] = (n[t] || 0) + 1;
    return n;
  }
  // 主流派：按流派花的钱最多的那个；没花过或并列时用角色的前期主流派
  mainSchool() {
    const sig = (CHARS[this.char].sig || []).filter(t => SCHOOLS[t]);
    let best = null, bv = 0; for (const k of Object.keys(SCHOOLS)) { const v = this.school_spent[k] || 0; if (v > bv) { bv = v; best = k; } }
    const sigV = Math.max(0, ...sig.map(t => this.school_spent[t] || 0));
    return best && (sig.includes(best) || bv > sigV) ? best : sig[0] || best;
  }
  // 本命位抽什么：玩家在别的流派上花得更多就跟着玩家走
  sigTags() {
    const sig = CHARS[this.char].sig || [], top = this.mainSchool();
    if (sig[0] === "top2") {
      const ks = Object.keys(SCHOOLS).filter(k => this.school_spent[k]).sort((a, b) => (this.school_spent[b] - this.school_spent[a]) || (a < b ? -1 : 1)).slice(0, 2);
      return ks.length ? [ks[this.shops % ks.length]] : Object.keys(SCHOOLS);
    }
    if (top && !sig.includes(top) && (this.school_spent[top] || 0) > Math.max(0, ...sig.map(t => this.school_spent[t] || 0))) return [top];
    return sig;
  }
  _likes(o, sig) {
    const pool = CHARS[this.char].pool || {}, tags = o.type === "weapon" ? WEAPONS[o.id].tags : [], sch = this.schoolOf(o);
    return (pool.like || []).some(t => tags.includes(t)) || sig.some(t => sch.includes(t) || tags.includes(t));
  }
  weaponWeight(id, cnt = this._tagCounts(), sig = CHARS[this.char].sig || []) {
    const W = WEAPONS[id], K = PICK, pool = CHARS[this.char].pool || {}, ph = this._phase();
    const band = this.wave <= K.waveBands[0] ? 0 : this.wave <= K.waveBands[1] ? 1 : 2;
    const disl = (pool.dislike || []).some(t => W.tags.includes(t)) ? K.dislikeMult : 1, wv = (K.wave[W.curve] || [1, 1, 1])[band];
    const like = this._likes({ type: "weapon", id }, sig) ? K.likeBonus * ph.like : 0;
    const notMax = this.weapons.filter(w => w.id === id && w.tier < 4).length;
    const same = notMax ? K.sameBonus * Math.min(K.sameCap, notMax) * (this.char === "twin" ? K.twinBonus : 1) : 0;
    let tg = 0; for (const t of [...W.tags, ...(W.school || [])]) tg += Math.min(K.tagPerCap, cnt[t] || 0);
    return disl * wv * (1 + like + this.luckF() * (same + Math.min(K.tagCap, K.tagBonus * tg) * ph.tag));
  }
  // 角色用不上的属性（角色的 noStats，比如地推只用近身武器，远程伤害没用）：纯属性道具的加成全在这些属性上就不出；升级也不出这些属性
  useless(id) {
    const no = CHARS[this.char].noStats; if (!no) return false;
    const I = ITEMS[id]; if (I.fx && Object.keys(I.fx).length) return false;
    const up = Object.entries(I.mods || {}).filter(([, v]) => v > 0).map(([k]) => k);
    return up.length > 0 && up.every(k => no.includes(k));
  }
  itemWeight(id, cnt = this._tagCounts(), sig = CHARS[this.char].sig || []) {
    const I = ITEMS[id], K = PICK, ph = this._phase(), band = this.wave <= K.waveBands[0] ? 0 : this.wave <= K.waveBands[1] ? 1 : 2;
    const wv = (K.wave[I.curve] || [1, 1, 1])[band], like = this._likes({ type: "item", id }, sig) ? K.itemLike * ph.like : 0;
    if (this.useless(id)) return 0;   // 角色用不上的纯属性道具（地推的纯远程伤害）不出
    let sc = 0; for (const t of I.school || []) sc += cnt[t] || 0;
    return wv * (1 + like + this.luckF() * Math.min(K.itemSchoolCap, K.itemSchool * sc) * ph.tag);
  }
  _wpick(ids, wf, u) {   // 按权重抽一个（ids 固定顺序，只用一个随机数）
    if (!ids.length) return null;
    const ws = ids.map(wf), tot = ws.reduce((a, b) => a + b, 0);
    if (!(tot > 0)) return ids[Math.min(ids.length - 1, Math.floor(u * ids.length))];
    let x = u * tot; for (let i = 0; i < ids.length; i++) { if (x < ws[i]) return ids[i]; x -= ws[i]; }
    return ids[ids.length - 1];
  }
  // 道具：先定类别（kind，按阶段比例，用随机数 a），再在这个稀有度、这个类别里按权重抽；没有就放宽类别，再没有就落到一星
  _kindRoll(a, mechBonus = 0, noMech = false) {
    let r = PICK.kinds[0][1]; for (const [from, v] of PICK.kinds) if (this.wave >= from) r = v;
    const m = noMech ? 0 : r[2] + mechBonus, t = r[0] + r[1] + m, x = a * t;
    return x < r[0] ? "stat" : x < r[0] + r[1] || noMech ? "hybrid" : "mech";
  }
  _pickItem(tier, u, cnt, kind) {
    const ok = id => this.canOffer(id);
    if (this.fx.noTier1 && tier === 1) tier = 2;   // 金色传说卡的代价：商店不再出一星道具
    let ids = ITEMS_BY_TIER[tier - 1].filter(id => ok(id) && (!kind || ITEMS[id].kind === kind));
    if (!ids.length) ids = ITEMS_BY_TIER[tier - 1].filter(ok);
    if (!ids.length) ids = ITEMS_BY_TIER[0].filter(ok);   // 限购满了换成普通道具
    return this._wpick(ids, id => this.itemWeight(id, cnt), u);
  }
  _deal() {   // 锁住的格子原样留下（照常抽一遍再覆盖，这样不锁时和以前完全一样）；暴富武器/场景只放进没锁的格子
    const keep = (this.offers.length ? this.offers : this.kept || []).map(o => o && o.locked ? o : null);
    this.kept = [];
    this.offers = [];
    // 武器状态：有空槽 / 槽满还能合成（只出能合成的）/ 槽满全满档（docs/武器系统设计.md 6.1）。每格固定抽 4 个随机数，保底固定再抽 2 个
    const K = PICK, cnt = this._tagCounts(), pool = this.weaponPool(), open = this.weapons.length < this.slots();
    const mergeable = [...new Set(this.weapons.filter(w => w.tier < 4 && pool.includes(w.id)).map(w => w.id))].sort();
    const pW = open ? (this.wave <= K.pWOpenUntil ? K.pWOpen[0] : K.pWOpen[1]) : mergeable.length ? K.pWMerge : K.pWMaxed;
    for (let i = 0; i < SHOP.offers; i++) {
      const isW = this.lrng.random() < pW, tier = this._tierRoll(this.lrng.random()), u = this.lrng.random(), a = this.lrng.random();
      if (isW && !open && mergeable.length) {
        const id = this._wpick(mergeable, x => this.weaponWeight(x, cnt), u);
        this.offers.push({ type: "weapon", id, tier: Math.min(...this.weapons.filter(w => w.id === id && w.tier < 4).map(w => w.tier)) });
      } else if (isW) {
        const id = this._wpick(pool, x => this.weaponWeight(x, cnt), u);
        const own = this.weapons.filter(w => w.id === id && w.tier < 4 && w.tier > tier).map(w => w.tier);   // 合成对齐：手里那把档位更高，就有几率直接出同档
        this.offers.push({ type: "weapon", id, tier: open && own.length && a < K.alignP * this.luckF() ? Math.min(...own) : tier });
      } else {
        const nMech = this.offers.filter(o => o.type === "item" && ITEMS[o.id].kind === "mech").length;
        const id = this._pickItem(tier, u, cnt, this._kindRoll(a, 0, nMech >= PICK.mechMax)); this.offers.push({ type: "item", id, tier: ITEMS[id].tier });
      }
    }
    const ua = this.lrng.random(), ub = this.lrng.random(), last = SHOP.offers - 1;   // 保底：至少 1 件道具；有空槽时至少 1 把武器；至少 1 样买得起
    if (this.offers.every(o => o.type === "weapon")) { const id = this._pickItem(1, ua, cnt, "stat"); this.offers[last] = { type: "item", id, tier: ITEMS[id].tier }; }
    else if (open && this.offers.every(o => o.type === "item")) this.offers[last] = { type: "weapon", id: this._wpick(pool, x => this.weaponWeight(x, cnt), ub), tier: 1 };
    if (this.offers.every(o => this.price(o) > this.coins)) {
      const cheap = ITEMS_BY_TIER[0].filter(id => this.canOffer(id) && this.price({ type: "item", id, tier: 1 }) <= this.coins);
      if (cheap.length) { let j = 0; this.offers.forEach((o, i) => { if (this.price(o) > this.price(this.offers[j])) j = i; }); this.offers[j] = { type: "item", id: this._wpick(cheap, id => this.itemWeight(id, cnt), ua), tier: 1 }; }
    }
    this._sigSlot(keep, cnt);
    keep.forEach((o, i) => { if (o && i < this.offers.length) this.offers[i] = o; });
    for (const o of this.offers) if (o) this.seen[o.id] = 1;
    this._free = this.offers.map((o, i) => o && o.locked ? -1 : i).filter(i => i >= 0);
    this._richRoll(); this._sceneRoll();
  }
  // 本命位（docs/流派设计.md 核心方向 C）：第 1 格只出主流派的东西，带 sig 标记；用自己的随机数流，不打乱货架
  _sigSlot(keep, cnt) {
    const S = PICK.sig, n = ++this.shops, rs = new PyRandom(this.seed * 7919 + this.wave * 31 + 17 + this.rerolls * 100003);
    const u = rs.random(), tier = this._tierRoll(rs.random());
    if (keep[0] || n > S.backupUntil) return;
    const hasSchool = this.offers.some(o => this.schoolOf(o).length);
    const main = this.mainSchool(), core = (SCHOOLS[main] && SCHOOLS[main].core || []).filter(id => ITEMS[id] && !this.seen[id] && this.canOffer(id));
    const forceCore = S.coreAt.includes(n) && core.length;
    // 第 mechBy 家店之前一定见过一件主流派的机制道具：到那家店还没见过，本命位只出它
    const mechs = n === PICK.mechBy && !Object.keys(this.seen).some(id => ITEMS[id] && ITEMS[id].kind === "mech" && (ITEMS[id].school || []).includes(main))
      ? ITEM_IDS.filter(id => ITEMS[id].kind === "mech" && (ITEMS[id].school || []).includes(main) && this.canOffer(id)) : [];
    if (!forceCore && n > S.until && hasSchool) return;
    const sig = this.sigTags(), pool = this.weaponPool(), open = this.weapons.length < this.slots();
    let cands = [];
    if (forceCore) cands = core.map(id => ({ type: "item", id, tier: ITEMS[id].tier }));
    else if (mechs.length) cands = mechs.map(id => ({ type: "item", id, tier: ITEMS[id].tier }));
    else if (sig[0] === "mix") {   // HODL Kid：缺哪门（近战 / 远程 / 元素）出哪门
      const have = new Set(this.weapons.map(w => WEAPONS[w.id].tags.includes("element") ? "element" : WEAPONS[w.id].cls));
      cands = pool.filter(id => !have.has(WEAPONS[id].tags.includes("element") ? "element" : WEAPONS[id].cls)).map(id => ({ type: "weapon", id, tier }));
    } else {
      if (sig.includes("same")) cands = [...new Set(this.weapons.filter(w => w.tier < 4).map(w => w.id))].filter(id => pool.includes(id)).sort().map(id => ({ type: "weapon", id, tier: Math.min(...this.weapons.filter(w => w.id === id && w.tier < 4).map(w => w.tier)) }));
      const hit = o => { const sch = this.schoolOf(o), tg = o.type === "weapon" ? WEAPONS[o.id].tags : []; return sig.some(t => sch.includes(t) || tg.includes(t)); };
      for (const id of pool) if (hit({ type: "weapon", id })) {   // 槽满时只出能合成的（档位等于手里那把）
        if (open) cands.push({ type: "weapon", id, tier });
        else { const t = this.weapons.filter(w => w.id === id && w.tier < 4).map(w => w.tier); if (t.length && !cands.some(c => c.id === id)) cands.push({ type: "weapon", id, tier: Math.min(...t) }); }
      }
      const items = ITEM_IDS.filter(id => ITEMS[id].tier <= tier + 1 && this.canOffer(id) && hit({ type: "item", id }));
      const mh = items.filter(id => ITEMS[id].kind !== "stat");   // 本命位优先机制 / 混合，主流派没有才出数值
      for (const id of mh.length ? mh : items) cands.push({ type: "item", id, tier: ITEMS[id].tier });
    }
    if (!cands.length) return;
    const pick = this._wpick(cands.map((_, i) => i), i => cands[i].type === "weapon" ? this.weaponWeight(cands[i].id, cnt, sig) : this.itemWeight(cands[i].id, cnt, sig), u);
    this.offers[0] = { ...cands[pick], sig: true };
  }
  _sceneRoll() {   // 暴富场景：同一套系数 × sceneBase；出现就占倒数第二格
    if (!SCENES.enabled || this._free.length < 2) return;
    const R = SHOP.rich, rr = new PyRandom(this.seed * 7919 + this.wave * 31 + 9 + this.rerolls * 100003);
    if (rr.random() >= Math.min(R.cap, this.richChance() * R.sceneBase / R.base)) return;
    const ids = SCENE_IDS.filter(k => k !== this.scene_next && !(this.scene && this.scene.id === k && this.scene.left > 1));
    if (!ids.length) return;
    this.offers[this._free[this._free.length - 2]] = { type: "scene", id: ids[Math.floor(rr.random() * ids.length)], tier: 4, rich: true };
  }
  // 暴富武器：用单独的随机数流判定（不影响普通货架），出现就换掉最后一格
  richChance() {
    const R = SHOP.rich, w = this.wave;
    const a = Math.max(0, this.coins + this.coin_pool);
    let asset = 1;
    if (a >= R.asset.from) { let d = 0, lo = R.asset.from; while (a >= lo * 10) { lo *= 10; d++; } asset = 1 + R.asset.perDecade * (d + (a / lo - 1) / 9); }
    const reroll = 1 + Math.min(R.reroll.max, R.reroll.per * this.rerolls_total);
    let mid = R.luck.mid[0][1]; for (const [from, m] of R.luck.mid) if (w >= from) mid = m;
    const s = Math.min(1, Math.max(0, (this.stat("luck") - (mid - R.luck.span)) / (2 * R.luck.span))), luck = Math.max(R.luck.floor, s * s * (3 - 2 * s));
    const wave = w >= R.wave.from ? R.wave.mult : 1;
    return Math.min(R.cap, R.base * asset * reroll * luck * wave);
  }
  _richRoll() {
    const R = SHOP.rich, w = this.wave, rr = new PyRandom(this.seed * 7919 + w * 31 + 5 + this.rerolls * 100003);
    if (this.rich_seen !== w) this.rich_seen_now = false;
    const force = w >= R.guarantee && !this.rich_seen_now;
    if (!this._free.length || (!force && rr.random() >= this.richChance())) return;
    let pick = R.pick[0][1]; for (const [from, m] of R.pick) if (w >= from) pick = m;
    const ids = Object.keys(pick).sort(); let u = rr.random() * ids.reduce((t, k) => t + pick[k], 0), id = ids[ids.length - 1];
    for (const k of ids) { if (u < pick[k]) { id = k; break; } u -= pick[k]; }
    this.offers[this._free[this._free.length - 1]] = { type: "weapon", id, tier: this.wave >= R.tierFrom[1] ? 3 : this.wave >= R.tierFrom[0] ? 2 : 1, rich: true };   // 档位跟着波次走，价格和伤害一起涨，后期不会变废铁
    this.rich_seen = w; this.rich_seen_now = true;
  }
  price(o) {
    const disc = Math.max(SHOP.discountFloor, 1 - this.fx.discount / 100);
    const pm = (this.sp.priceMult || 1) * (1 + this.fx.priceUp / 100);   // 接盘侠：买东西贵一点；剁手：+5%
    if (o.type === "weapon") return Math.max(1, pyRound(WEAPONS[o.id].price * TIER_PRICE[o.tier - 1] * this.cpi * disc * pm));
    if (o.type === "scene") return Math.max(1, pyRound(SCENES[o.id].price * this.cpi * disc * pm));
    return Math.max(1, pyRound(ITEMS[o.id].price * this.cpi * disc * pm * (this.sp.itemPrice || 1)));   // 上币不完：道具贵 20%
  }
  // 商店里能不能付这么多（信用卡：最多欠 limit；欠超过 limit 时商店锁住）
  canPay(n) { const C = this.fx.credit; return C ? this.coins - n >= -C.limit : this.coins >= n; }
  shopLocked() { const C = this.fx.credit; return !!(C && this.coins < -C.limit); }
  _spend(n) { this.coins -= n; this.spent += n; this.recent_spent += n; this.shop_spend += n; this.max_shop_spend = Math.max(this.max_shop_spend, this.shop_spend); }
  rerollCost() {
    if (this.free_reroll && this.rerolls < this.free_reroll) return 0;
    return Math.max(1, pyRound((SHOP.rerollBase + (this.rerolls - this.free_reroll)) * this.cpi));
  }
  sellFrac() { let f = this.sp.sellFrac ?? SHOP.sellFrac; if (this.fx.sellCap) f = Math.min(f, this.fx.sellCap); return Math.max(0, f - this.fx.sellMinus); }   // 优惠券、定期存款：最多只拿 20%；存钱罐：-10%
  sellValue(i) { const w = this.weapons[i]; return w ? Math.floor(this.price({ type: "weapon", id: w.id, tier: w.tier }) * this.sellFrac()) : 0; }
  _rebate() { const r = this.sp.mergeRebate; if (r) { this.coins += r; this.events.push({ t: "rebate", coins: r }); } }   // 接盘侠：合成返现
  buyOutcome(o) {
    if (o.type === "scene") return "scene";
    if (o.type !== "weapon") return this.maxedItem(o.id) ? "maxed" : "item";
    if (this.weapons.length < this.slots()) return "add";
    return o.tier < 4 && this.weapons.some(w => w.id === o.id && w.tier === o.tier) ? "merge" : "full";
  }

  shopDo(cmd) {
    const parts = String(cmd).trim().toLowerCase().split(/\s+/), k = parseInt(parts[1], 10);
    let msg;
    if (this.phase === "win") {
      if (parts[0] === "endless") { this.endless = true; this._afterWave(); msg = "endless"; }
      else if (parts[0] === "end" || parts[0] === "done") { this.done = true; this.won = true; msg = "run finished"; }
      else msg = "unknown command";
    } else if (this.phase === "levelup") {
      if (parts[0] === "pick" && k >= 1 && k <= this.lv_choices.length) {
        const c = this.lv_choices[k - 1]; this.st[c.stat] += c.amount; if (c.stat === "maxhp") this.hp += c.amount;
        this._refresh(); this.pending_levels--; msg = `picked ${c.stat} +${c.amount}`;
        if (this.pending_levels > 0) { this.lv_rerolls = 0; this._rollLevel(); } else { this.lv_choices = []; this._afterWave(); }
      } else if (parts[0] === "reroll") {
        const c = this.levelRerollCost();
        if (!this.canPay(c) || this.shopLocked()) msg = `not enough coins to reroll (${this.coins} < ${c})`;
        else { this._spend(c); this.lv_rerolls++; this._rollLevel(); msg = `rerolled for ${c}`; }
      } else msg = "unknown command";
    } else if (this.phase === "crate") {
      if (parts[0] === "take" || parts[0] === "recycle") {
        const id = this.crate_item;
        if (parts[0] === "take" && !this.maxedItem(id)) { this._gainItem(id); this._refresh(); this.hp = Math.min(this.hp, this.maxhp()); msg = `took ${id}`; }
        else { const v = this.crateRecycleValue(); this.coins += v; this.earned += v; msg = `recycled ${id} for ${v}`; }
        this.crates--; this.crate_item = null;
        if (this.crates > 0) this._rollCrate(); else this._afterWave();
      } else msg = "unknown command";
    } else if (this.phase === "shop") {
      if (parts[0] === "buy" && k >= 1 && k <= SHOP.offers) {
        const o = this.offers[k - 1];
        if (!o) msg = "nothing in that slot";
        else if (this.shopLocked()) msg = "shop locked: pay back your credit card debt first";
        else if (!this.canPay(this.price(o))) msg = `not enough coins (${this.coins} < ${this.price(o)})`;
        else {
          const out = this.buyOutcome(o), p = this.price(o);
          if (out === "full") msg = "weapon slots full";
          else if (out === "maxed") msg = "item limit reached";
          else {
            this._spend(p); this.offers[k - 1] = null; this.cpi *= INFLATION.perBuy;
            { const sch = this.schoolOf(o); for (const t of sch) this.school_spent[t] = (this.school_spent[t] || 0) + p / sch.length; }
            if (out === "scene") { this.scene_next = o.id; this.scenes_bought.push(o.id); msg = `bought scene ${o.id} for ${p}`; }
            else if (out === "item") { this._gainItem(o.id); this.hp = Math.min(this.hp, this.maxhp()); msg = `bought ${o.id} for ${p}`; }
            else if (out === "add") { this._addWeapon(o.id, o.tier); msg = `bought ${o.id} ${o.tier} for ${p}`; }
            else { const w = this.weapons.find(w => w.id === o.id && w.tier === o.tier); w.tier++; this._rebate(); msg = `merged ${o.id} to ${w.tier} for ${p}`; }
            if (o.type === "weapon" && WEAPONS[o.id].rich) {   // 暴富：下一波开场放视频；seq 让同一把武器的几段视频轮着放
              const n = this.rich_bought.filter(x => x === o.id).length;
              this.rich_bought.push(o.id); this.rich_queue.push({ id: o.id, seq: (this.seed + n) % 997, sec: WEAPONS[o.id].rich.mute });
            }
            this._refresh();
          }
        }
      } else if (parts[0] === "reroll") {
        const c = this.rerollCost();
        if (!this.canPay(c) || this.shopLocked()) msg = `not enough coins to reroll (${this.coins} < ${c})`;
        else { this._spend(c); this.rerolls++; this.rerolls_total++; this._deal(); msg = `rerolled for ${c}`; }
      } else if ((parts[0] === "lock" || parts[0] === "unlock") && k >= 1 && k <= this.offers.length) {   // 锁定：免费，锁住的格子刷新和下一次进店都保留
        const o = this.offers[k - 1];
        if (!o) msg = "nothing in that slot";
        else { o.locked = parts[0] === "unlock" ? false : !o.locked; msg = `${o.locked ? "locked" : "unlocked"} ${k}`; }
      } else if (parts[0] === "sell" && k >= 1 && k <= this.weapons.length) {
        if (this.weapons.length <= 1) msg = "cannot sell your last weapon";
        else { const v = this.sellValue(k - 1), w = this.weapons.splice(k - 1, 1)[0]; this.coins += v; this.sold_n++; this._refresh(); msg = `sold ${w.id} for ${v}`; }
      } else if (parts[0] === "merge" && k >= 1 && k <= this.weapons.length) {
        const w = this.weapons[k - 1], j = this.weapons.findIndex((x, i) => i !== k - 1 && x.id === w.id && x.tier === w.tier);
        if (w.tier >= 4 || j < 0) msg = "nothing to merge with";
        else { this.weapons.splice(j, 1); w.tier++; this._rebate(); this._refresh(); msg = `merged ${w.id} to ${w.tier}`; }
      } else if (parts[0] === "done") { this._nextWave(); msg = "left the shop"; }
      else msg = "unknown command";
    } else return "not in shop";
    const log = this.shop_log[this.shop_log.length - 1];
    if (log) log.actions.push([cmd, msg]);
    return msg;
  }
  _nextWave() {
    this.kept = this.offers.map(o => o && o.locked ? o : null);   // 锁住的留到下一次进店
    this.phase = "fight"; this.offers = []; this.wave++; this.wave_t = 0; this.spawn_acc = 0; this.drops_wave = { crate: 0, heart: 0 };
    this.hp = this.maxhp(); this.invuln = P.waveInvuln;
    this.weapons.forEach((w, i) => { w.cd = CMB.weaponStagger * i; });
    this.lobs = []; this.traps = [];   // 陷阱、没落地的手雷波次结束清空
    this._minionsWave();
    if (this.fx.credit && this.coins < 0) { const add = Math.ceil(-this.coins * this.fx.credit.rate); this.coins -= add; this.events.push({ t: "debt", debt: -this.coins, interest: add }); }   // 信用卡：欠款每波加利息
    this.sanjin_q = this.fx.sanjin ? 1 : 0;   // 千金散尽：这波还能撒一次（_sanjinTick 等怪多了再撒）
    this._placeTurrets();
    const boss = bossWave(this.wave);
    if (boss) {
      // 往场地空的那边（离玩家远的那个角的方向）走 bossDist 出生，镜头跟随时也在画面边上看得到
      const kx = this.x > (AX0 + AX1) / 2 ? AX0 + 60 : AX1 - 60, ky = this.y > (AY0 + AY1) / 2 ? AY0 + 60 : AY1 - 60, dx = kx - this.x, dy = ky - this.y, dd = Math.hypot(dx, dy) || 1, f = Math.min(1, TUNE.bossDist / dd);
      const cx = Math.min(AX1 - 60, Math.max(AX0 + 60, this.x + dx * f)), cy = Math.min(AY1 - 60, Math.max(AY0 + 60, this.y + dy * f));
      this.warn.push([cx, cy, "boss", TUNE.bossWarn, false]);
    }
    this.events.push({ t: "wave_start", wave: this.wave, boss });
    if (this.scene_next) { this.scene = { id: this.scene_next, left: SCENES[this.scene_next].waves }; this.scene_next = null; this.herd = null; this.herd_t = 0; this._refresh(); }
    if (this.scene) this.events.push({ t: "scene", id: this.scene.id, waves_left: this.scene.left });
    this._sceneWave();   // 每波开场都发：前端据此换场景（没有这条就是普通场地）
    if (this.rich_queue.length) {   // 暴富视频：几段连着放，不能开火的时长加起来
      this.mute = this.rich_queue.reduce((t, q) => t + q.sec, 0);
      this.events.push({ t: "rich_play", clips: this.rich_queue, mute: this.mute });
      this.rich_queue = [];
    }
  }

  // ---------- 情报和观察 ----------
  waveIntel(w) {
    w = w || this.wave + 1;
    const len = waveLen(w); let count = rateBase(w) * len * 1.25 * (1 + this.fx.spawn / 100) * (TUNE.count || 1); if (bossWave(w)) count *= TUNE.bossRate;
    const pl = this.wavePlan(w);
    const out = { wave: w, seconds: len, count: Math.round(count), mix: {}, boss: null, final: w === FINAL_WAVE, elite: eliteChance(w),
                  tide: pl.tide ? pl.tide.type : null, treasure: !!pl.treasure };   // 下一波有没有怪潮（哪一种）、有没有宝物怪
    for (const [k, p] of mixV3(w)) out.mix[k] = { share: p, hp: Math.max(1, pyRound(ENEMY[k].hp * hpMult(w) * (TUNE.minionHp ?? 1))), speed: Math.round(ENEMY[k].speed * spdMult(w)), dmg: Math.round(ENEMY[k].dmg * dmgMult(w) * (TUNE.minionDmg ?? 1) * 10) / 10, pack: ENEMY[k].pack || 1 };
    if (bossWave(w)) { let hp = pyRound(ENEMY.boss.hp * hpMult(w)); if (w >= FINAL_WAVE) hp = pyRound(hp * B.run.finalBoss.hp); else if (B.bossAI.hp[w]) hp = pyRound(hp * B.bossAI.hp[w]); out.boss = { hp, moves: (B.bossAI.sets[w] || []).filter((m, i, a) => a.indexOf(m) === i) }; }
    return out;
  }
  statSheet() { const o = {}; for (const k of Object.keys(STATS)) o[k] = Math.round(this.stat(k) * 100) / 100; o.maxhp = this.maxhp(); return o; }
  stats() {
    return { score: this.score(), time: Math.round(this.t * 100) / 100, kills: this.kills, waves_cleared: this.waves_cleared, won: this.won, endless: this.endless,
             level: this.level, hp: Math.round(this.hp * 10) / 10, maxhp: this.maxhp(), dead: this.done && !this.won, coins: this.coins, coin_pool: this.coin_pool, earned: this.earned,
             spent: this.spent, inflation: Math.round(this.cpi * 1000) / 1000, weapons: this.weapons.map(w => `${w.id}${w.tier}`), inventory: this.items.slice(), char: this.char, ...(this.start !== CHARS[this.char].weapon ? { start: this.start } : {}), rich: this.rich_bought.slice(), scenes: this.scenes_bought.slice(),
             progress: { max_crit: this.max_crit, nohit_waves: this.nohit_waves, sold: this.sold_n, max_shop_spend: this.max_shop_spend, max_luck: this.max_luck, hearts: this.hearts_got, picked: this.coins_picked }, rules: "v3" };
  }
  observe() {
    const r1 = v => Math.round(v * 10) / 10, rel = (x, y) => [r1(x - this.x), r1(y - this.y)];
    const near = (arr, xy, k) => arr.map(a => { const [x, y] = xy(a), dx = x - this.x, dy = y - this.y; return [a, dx * dx + dy * dy]; }).sort((p, q) => p[1] - q[1]).slice(0, k).map(p => p[0]);
    return {
      rules: "v3", phase: this.phase, done: this.done, won: this.won, tick: this.ticks, wave: this.wave, final_wave: FINAL_WAVE,
      wave_time_left: Math.max(0, Math.round((waveLen(this.wave) - this.wave_t) * 100) / 100),
      player: { x: r1(this.x), y: r1(this.y), hp: r1(this.hp), maxhp: this.maxhp(), invuln: Math.round(this.invuln * 100) / 100, mute: Math.round(this.mute * 100) / 100, level: this.level,
                ...(this.sp.heat ? { heat: this.heat } : {}), ...(this.sp.marginCall ? { margin_call_ready: this.mc_wave !== this.wave } : {}),
                poverty: Math.round(this.poverty() * 100) / 100, recent_spent: this.recentSpent(), ...(this.fx.credit ? { debt: Math.max(0, -this.coins), credit_limit: this.fx.credit.limit, shop_locked: this.shopLocked() } : {}),
                xp: Math.round(this.xp * 10) / 10, xp_next: Math.round(this.xpNext() * 10) / 10, char: this.char, stats: this.statSheet(), weapon_slots: this.slots() },
      weapons: this.weapons.map((w, i) => ({ slot: i + 1, id: w.id, tier: w.tier, damage: r1(this.weaponDamage(w)), cooldown: Math.round(this.weaponCd(w) * 100) / 100, range: Math.round(this.weaponRange(w)), tags: WEAPONS[w.id].tags, ...(WEAPONS[w.id].flaw ? { flaw: flawText(w.id) } : {}), ...(WEAPONS[w.id].t3 ? { up: perkText(w.id) } : {}), ...(bulletText(w.id, w.tier) ? { bullet: bulletText(w.id, w.tier) } : {}) })),
      scene: this.scene ? { id: this.scene.id, name: SCENES[this.scene.id].name, waves_left: this.scene.left, cheer: Math.max(0, Math.round(this.cheer * 100) / 100), bell: Math.max(0, Math.round(this.bellT * 100) / 100), meteors: this.sc ? this.sc.meteors.map(m => ({ rel: rel(m[0], m[1]), r: SCENES[this.scene.id].meteor.r, in: Math.round(m[2] * 100) / 100 })) : [] } : null, scene_next: this.scene_next,
      herd: this.herd ? { front: rel(this.herdFront(), this.herd.y), dir: this.herd.dir, t: Math.round(this.herd.t * 100) / 100, dur: SCENES[this.scene.id].herd.dur, band: SCENES[this.scene.id].herd.band } : null,
      set_bonus: this.setBonus(), items: this.items.slice(), coins: this.coins, coin_pool: this.coin_pool, coin_pool_bonus: B.economy.floorPool.bonus, kills: this.kills, score: this.score(), arena: ARENA,
      enemies: near(this.enemies, e => [e.x, e.y], 40).map(e => ({ kind: e.kind, look: e.look, elite: e.elite, rel: rel(e.x, e.y), hp: r1(e.hp), r: r1(e.r), state: e.st, shield: e.peg,
        dash_dir: (e.kind === "charger" || e.kind === "sol" || e.kind === "avax" || e.kind === "pepe" || e.kind === "maker") && e.st !== "walk" && e.st !== "egg" && e.st !== "down" ? e.dir : e.rush > 0 ? e.dir : null,
        aim: e.st === "aim" ? Math.round(e.ang * 1000) / 1000 : null, hatch: e.st === "egg" ? Math.round(e.tm * 100) / 100 : null, buffed: e.bs > 1, life: e.life !== undefined ? r1(e.life) : null })),
      orders: this.orders.map(o => ({ rel: rel(o[0], o[1]), r: o[3], t: Math.round(o[2] * 100) / 100, kind: o[5] || "limit" })),   // kind：limit 挂单 / smash 砸盘 / slash 镰刀
      bombs0: this.bombs0.map(b => ({ rel: rel(b[0], b[1]), r: b[3], t: Math.round(b[2] * 100) / 100 })),
      tide: this._plan && this._plan.tide && this._plan.tide.warned && !this._plan.tide.done ? { type: this._plan.tide.type, in: Math.round((this._plan.tide.at - this.wave_t) * 100) / 100, ang: Math.round(this._plan.tide.ang * 1000) / 1000 } : null,
      surge: Math.round(this.surge * 100) / 100,
      enemy_shots: near(this.shots_e, p => [p[0], p[1]], 30).map(p => ({ rel: rel(p[0], p[1]), vel: [Math.round(p[2]), Math.round(p[3])] })),
      puddles: this.puddles.map(p => ({ rel: rel(p[0], p[1]), r: MECH.puddle.radius, t: r1(p[2]) })),
      warnings: this.warn.map(w => ({ kind: w[2], elite: w[4], rel: rel(w[0], w[1]), t: Math.round(w[3] * 100) / 100 })),
      coins_on_floor: near(this.gems, g => [g[0], g[1]], 20).map(g => ({ rel: rel(g[0], g[1]), value: g[2] })),
      hearts: this.hearts.map(h => ({ rel: rel(h[0], h[1]), heal: h[2] })),
      levelup: this.phase === "levelup" ? { pending: this.pending_levels, reroll_cost: this.levelRerollCost(), choices: this.lv_choices.map((c, i) => ({ pick: i + 1, stat: c.stat, tier: c.tier, amount: c.amount, name: STATS[c.stat] })) } : null,
      crate: this.phase === "crate" ? { remaining: this.crates, item: this.crate_item, name: ITEMS[this.crate_item].name, tier: ITEMS[this.crate_item].tier, mods: ITEMS[this.crate_item].mods || {}, fx: ITEMS[this.crate_item].fx || {}, recycle_value: this.crateRecycleValue() } : null,
      crates_on_floor: this.crate_drops.map(c => ({ rel: rel(c[0], c[1]) })),
      ...(this._mech2 || this.sp.reel || this.sp.lvShock ? { mech: {   // 机制型第二批：韭菜（ripe 能割了、left 还剩几秒枯）、小狗、转账包、老虎机攒了几个币、被冻住还剩几秒
        ...(this.sp.leek ? { leeks: near(this.leeks, k => [k[0], k[1]], 30).map(k => ({ rel: rel(k[0], k[1]), ripe: k[2] >= this.sp.leek.grow, left: r1(this.sp.leek.grow + this.sp.leek.life - k[2]) })) } : {}),
        ...(this.dog ? { dog: { rel: rel(this.dog.x, this.dog.y), lv: this.dog.lv, fed: this.dog.fed, hp: r1(this.dog.hp), maxhp: this.dogMaxHp(), down: r1(this.dog.down) } } : {}),
        ...(this.sp.courier ? { parcels: this.parcels.map(q => ({ rel: rel(q[0], q[1]), t: Math.round(q[2] * 100) / 100 })), walk: Math.round(this.walk_acc), still: Math.round(this.still_t * 100) / 100 } : {}),
        ...(this.sp.reel ? { reel_coins: this.reel_acc, reel_every: this.sp.reel.every } : {}), frozen: Math.round(this.frozen * 100) / 100 } } : {}),
      shop: this.phase === "shop" ? {
        offers: this.offers.map((o, i) => !o ? { slot: i + 1, sold: true } : o.type === "scene"
          ? { slot: i + 1, type: "scene", id: o.id, name: SCENES[o.id].name, desc: SCENES[o.id].desc, waves: SCENES[o.id].waves, mods: SCENES[o.id].mods || {}, price: this.price(o), outcome: "scene" }
          : o.type === "weapon"
          ? { slot: i + 1, type: "weapon", id: o.id, tier: o.tier, rich: WEAPONS[o.id].rich ? { mute: WEAPONS[o.id].rich.mute } : undefined, name: WEAPONS[o.id].name, tags: WEAPONS[o.id].tags, desc: WEAPONS[o.id].desc, price: this.price(o), outcome: this.buyOutcome(o) }
          : { slot: i + 1, type: "item", id: o.id, tier: o.tier, name: ITEMS[o.id].name, mods: ITEMS[o.id].mods || {}, fx: ITEMS[o.id].fx || {}, price: this.price(o), outcome: this.buyOutcome(o) }).map((x, i) => x.sold ? x : { ...x, locked: !!this.offers[i].locked, ...(x.type !== "scene" ? { school: this.schoolOf(this.offers[i]) } : {}), ...(this.offers[i].sig ? { sig: true } : {}) }),
        main_school: this.mainSchool() || null, school_spent: Object.fromEntries(Object.entries(this.school_spent).map(([k, v]) => [k, Math.round(v)])),
        rich_chance: Math.round(this.richChance() * 1000) / 1000, reroll_cost: this.rerollCost(), inflation: Math.round(this.cpi * 1000) / 1000, sell_values: this.weapons.map((_, i) => this.sellValue(i)), next_wave: this.waveIntel(this.wave + 1),
      } : null,
    };
  }
}

// ---------- 攻击方式：mode → 出手的代码 ----------
// fire(w, slot, d, R, ang, dmg)：冷却到了、射程内有怪时调用；tick(w, slot, d)：自己管冷却的。melee：找目标时射程多算 14（贴身打的）
// 点 (x, y) 到线段 (ax, ay)–(bx, by) 的距离（只用加减乘除开方，回放确定）
function segDist(x, y, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
  let t = L > 0 ? ((x - ax) * dx + (y - ay) * dy) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const qx = ax + t * dx - x, qy = ay + t * dy - y; return Math.sqrt(qx * qx + qy * qy);
}
export const MODES = {
  bullet: {
    fire(w, slot, d, R, ang, dmg, tgt) {
      if (d.fan) {   // 撒币枪：扇形撒小币；每第 big.every 发换成大金币（扣钱、伤害 ×、穿透、落地变币）
        const F = d.fan, B2 = F.big; w.shots = (w.shots || 0) + 1;
        if (w.shots % B2.every === 0 && this.coins > 0) {
          const c = Math.min(this.coins, B2.cost); this.coins -= c; this.recent_spent += c;
          this._bullet(w.id, this.x, this.y, ang, d.speed, R, dmg * B2.mult, slot, d, w.tier, { pierce: B2.pierce + this.fx.pierce, big: true, drop: B2.drop });
          this.events.push({ t: "fire", slot, kind: w.id, ang, big: true }); this.events.push({ t: "ammo", slot, coins: c });
          return;
        }
        const ms = this.fx.multishot, n = F.n + ms, sp = F.spread + ms * BAL.multiSpread;
        for (let k = 0; k < n; k++) this._bullet(w.id, this.x, this.y, ang + (k - (n - 1) / 2) * sp / (n - 1), d.speed, R, dmg * F.mult, slot, d, w.tier);
        this.events.push({ t: "fire", slot, kind: w.id, ang }); return;
      }
      const ms = this.fx.multishot, n = (d.pellets || 1) + ms, spread = (d.spread || 0) + ms * BAL.multiSpread;   // 多签：每次多发，小角度并排
      const pe = tgt && tgt.hp > 0 && !(tgt.enter > 0) ? tgt : null;
      for (let k = 0; k < n; k++) {
        const a = n > 1 ? ang + (k - (n - 1) / 2) * spread / (n - 1) : ang;
        const b = this._bullet(w.id, this.x, this.y, a, d.speed, R, dmg, slot, d, w.tier);
        if (pe && (n === 1 || k === (n - 1) >> 1)) {   // 一次多发时只算正中那颗：散开的不一定打得中
          const sp = this.M.hypot(b.vx, b.vy); b.pe = pe; b.pd = dmg; this._reserve(pe, dmg, this.M.hypot(pe.x - this.x, pe.y - this.y) / sp);
        }
      }
      this.events.push({ t: "fire", slot, kind: w.id, ang });
    },
  },
  swing: {
    melee: true,
    fire(w, slot, d, R, ang, dmg) {
      const M = this.M, pk = this._perk(w), arc = d.arc * (pk.wideArc || 1), far = pk.wave ? R * pk.wave.len : R;   // wideArc：空钱包 IV 扇形变大；wave：机械键盘 III 多一道冲击波
      const sw = w.sw = (w.sw || 0) + 1, force = (pk.critEvery && sw % pk.critEvery === 0) || (pk.brokeCrit && this.coins <= 0);   // 机械键盘 IV 每第 3 下必暴击；空钱包 III 身无分文必暴击
      this.events.push({ t: "swing", slot, kind: w.id, ang, range: R, arc, ...(pk.wave ? { wave: Math.round(far) } : {}), ...(force ? { crit: true } : {}) });
      let n = 0;
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        const dx = e.x - this.x, dy = e.y - this.y, dist = M.hypot(dx, dy);
        if (dist > far + e.r) continue;
        let da = M.atan2(dy, dx) - ang; while (da > PI) da -= 2 * PI; while (da < -PI) da += 2 * PI;
        if (dist > R + e.r) { if (Math.abs(da) <= arc) this._hit(e, dmg * pk.wave.m, slot, force); continue; }   // 冲击波那一段：只打伤害，不带别的效果
        if (Math.abs(da) <= arc || dist < e.r + PR) {
          this._hit(e, dmg, slot, force); n++;
          if (d.knock0 && this.coins <= 0 && e.kind !== "boss" && dist > 0) { e.x += dx / dist * d.knock0; e.y += dy / dist * d.knock0; this._clamp(e); }   // 空钱包：身无分文时每下都击退
          if (d.burn) { const dps = (d.burn[w.tier - 1] + this.stat("element")) * Math.max(CMB.dmgFloor, 1 + this.stat("dmg") / 100); if (dps > e.burnDps || e.burn <= 0) e.burnDps = dps; e.burn = CMB.burnTime; }
          if (d.knock || d.t3) this._meleeAfter(w, slot, d, pk, e, dmg);
        }
      }
      if (n && pk.turretEvery && (w.hits = (w.hits || 0) + 1) % pk.turretEvery.n === 0 && this.turrets.filter(t => t.wrench).length < pk.turretEvery.max) {   // 扳手 IV：每敲中第 n 下在脚下敲出一座炮台（本波最多 max 座）
        this.turrets.push({ x: this.x, y: this.y, cd: 0.3, drop: 0, wrench: true }); this.events.push({ t: "turret_drop", x: Math.round(this.x), y: Math.round(this.y), sec: 0, wrench: true });
      }
    },
  },
  nova: {
    melee: true,
    fire(w, slot, d, R, ang, dmg) {
      this.events.push({ t: "aoe", slot, r: R });
      for (const e of this.enemies) if (e.hp > 0 && this.M.hypot(e.x - this.x, e.y - this.y) < R + e.r) this._hit(e, dmg, slot);
    },
  },
  beam: {
    fire(w, slot, d, R, ang, dmg) {
      const M = this.M, ux = M.cos(ang), uy = M.sin(ang);
      this.events.push({ t: "beam", slot, x: this.x, y: this.y, x2: this.x + ux * R, y2: this.y + uy * R });
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        const dx = e.x - this.x, dy = e.y - this.y, along = dx * ux + dy * uy;
        if (along < 0 || along > R + e.r) continue;
        if (M.hypot(dx - along * ux, dy - along * uy) < e.r + d.width) this._hit(e, dmg, slot);
      }
    },
  },
  thrust: {   // 直刺：沿瞄准方向长 R、半宽 width 的矩形里全部命中（和光束一样判定，只是短、出手快）
    melee: true,
    fire(w, slot, d, R, ang, dmg) {
      const M = this.M, ux = M.cos(ang), uy = M.sin(ang);
      const pk = this._perk(w); let full = false;
      if (d.stack) {   // 杠杆长枪：连续刺同一只怪叠层，换目标清零
        const id = w.tgt ? w.tgt.id : -1; w.stk = id === w.stkId ? Math.min(d.stack.max, (w.stk || 0) + 1) : 0; w.stkId = id;
        dmg *= 1 + d.stack.per * w.stk; full = w.stk >= d.stack.max; if (full && pk.stackRange) R *= pk.stackRange;
      }
      this.events.push({ t: "thrust", slot, kind: w.id, ang, range: R, width: d.width, ...(d.stack ? { stack: w.stk, full } : {}) });
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        const dx = e.x - this.x, dy = e.y - this.y, along = dx * ux + dy * uy;
        if (along < -e.r || along > R + e.r) continue;
        if (Math.abs(dx * uy - dy * ux) < e.r + d.width) { this._hit(e, dmg, slot); this._meleeAfter(w, slot, d, pk, e, dmg); }
      }
      if (pk.tipBlast) { const x = this.x + ux * R, y = this.y + uy * R, r = this.blastR(pk.tipBlast.r); this.events.push({ t: "explode", x: Math.round(x), y: Math.round(y), r, slot }); for (const e of this.enemies) if (e.hp > 0 && M.hypot(e.x - x, e.y - y) < r + e.r) this._hit(e, dmg * pk.tipBlast.m, slot); }   // 空单标枪 IV：枪尖炸一下
      if (full && pk.stackBlast && w.tgt) { const T = w.tgt, r = this.blastR(pk.stackBlast.r); this.events.push({ t: "explode", x: Math.round(T.x), y: Math.round(T.y), r, slot }); for (const e of this.enemies) if (e.hp > 0 && this.M.hypot(e.x - T.x, e.y - T.y) < r + e.r) this._hit(e, dmg * pk.stackBlast.m, slot); }
    },
  },
  // ---- 第一批近战扩充（docs/流派设计.md 2.17 节）：砸地、连剪、前后对敲、转圈、骑车撞 ----
  slam: {   // 金库大锤：跳起来砸向瞄的那只怪当时的位置（最远 R），delay 秒后落地，半径内全中
    melee: true,
    fire(w, slot, d, R, ang, dmg) {
      const M = this.M, T = w.tgt, dist = T ? Math.min(R, M.hypot(T.x - this.x, T.y - this.y)) : 0, pk = this._perk(w);
      const x = this.x + M.cos(ang) * dist, y = this.y + M.sin(ang) * dist, r = Array.isArray(d.radius) ? d.radius[w.tier - 1] : d.radius;
      this.lobs.push({ x, y, t: d.delay, r, dmg, slot, slam: w.id, root: pk.root || 0, ring: pk.ring || null });
      this.events.push({ t: "slam", slot, kind: w.id, x: Math.round(this.x), y: Math.round(this.y), x2: Math.round(x), y2: Math.round(y), sec: d.delay, r });
    },
  },
  snip: {   // K 线剪刀：窄扇形里每只怪连剪两下
    melee: true,
    fire(w, slot, d, R, ang, dmg) {
      const pk = this._perk(w), hit = this._inArc(R, ang, d.arc);
      this.events.push({ t: "snip", slot, kind: w.id, ang, range: R, arc: d.arc });
      for (const e of hit) {
        const c1 = this._hit(e, dmg, slot); if (e.hp <= 0) continue;
        const c2 = this._hit(e, dmg, slot);
        if (e.hp <= 0 && pk.snipChain) {   // III：第二剪剪死了就剪向旁边下一只
          const nx = this._nearestFrom(e.x, e.y, R); if (nx) { this.events.push({ t: "snip", slot, kind: w.id, ang: this.M.atan2(nx.y - this.y, nx.x - this.x), range: R, arc: d.arc, chain: true }); this._hit(nx, dmg, slot); if (nx.hp > 0) this._hit(nx, dmg, slot); }
        } else if (e.hp > 0 && c1 && c2 && pk.critSnip) this._hit(e, dmg, slot);   // IV：两剪都暴击再补一剪
      }
    },
  },
  dual: {   // 庄家对敲：前后同时横扫，每边 sideMult 伤害；III 两边都打中时各 ×bothMult；IV 把打中的怪往你身上拉
    melee: true,
    fire(w, slot, d, R, ang, dmg) {
      const pk = this._perk(w), front = this._inArc(R, ang, d.arc), back = this._inArc(R, ang + PI, d.arc).filter(e => !front.includes(e));
      const m = d.sideMult * (pk.bothMult && front.length && back.length ? pk.bothMult : 1);
      this.events.push({ t: "swing", slot, kind: w.id, ang, range: R, arc: d.arc, dual: true });
      for (const e of front.concat(back)) {
        this._hit(e, dmg * m, slot);
        if (pk.pullIn && e.hp > 0 && e.kind !== "boss" && !(e.enter > 0)) { const dx = this.x - e.x, dy = this.y - e.y, q = this.M.hypot(dx, dy), k = Math.max(0, Math.min(pk.pullIn, q - e.r - PR)) / (q || 1); e.x += dx * k; e.y += dy * k; }
      }
    },
  },
  spin: {   // 割韭菜镰刀：原地转一圈，R 内全中；每 fullEvery 圈第一圈满伤害，其余 × weak
    melee: true,
    fire(w, slot, d, R, ang, dmg) {
      const pk = this._perk(w), full = (w.spins = (w.spins || 0) + 1) % d.fullEvery === 1 || d.fullEvery === 1, n = full && pk.fullTwice ? 2 : 1;
      this.events.push({ t: "spin", slot, kind: w.id, range: R, full, n });
      for (let k = 0; k < n; k++) for (const e of this.enemies) {
        if (e.hp <= 0 || this.M.hypot(e.x - this.x, e.y - this.y) > R + e.r) continue;
        this._hit(e, full ? dmg : dmg * d.weak, slot);
        if (full && pk.fullCoin && e.hp <= 0 && !e.fc) { e.fc = true; this.gems.push([e.x, e.y, pk.fullCoin]); }   // III：满伤那圈割死的怪多掉 1 块
      }
    },
  },
  ram: {   // 外卖电驴：自己管冷却。移动时撞到前方 R 内的怪，伤害 × 移速倍数，撞飞 knock；站着不动不出手
    tick(w, slot, d) {
      if (w.cd > 0 || !this.moving) { if (w.cd < 0) w.cd = 0; return; }
      const M = this.M, v = DIR_VEC[this.face] || DIR_VEC[1], R = this.weaponRange(w), pk = this._perk(w), hit = [];
      for (const e of this.enemies) { if (e.hp <= 0) continue; const dx = e.x - this.x, dy = e.y - this.y; if (M.hypot(dx, dy) < R + e.r + PR && dx * v[0] + dy * v[1] >= 0) hit.push(e); }
      if (!hit.length) return;
      w.cd = this.weaponCd(w);
      const dmg = this.weaponDamage(w) * Math.max(0.5, this.speed() / P.speed);
      this.events.push({ t: "ram", slot, kind: w.id, ang: M.atan2(v[1], v[0]), range: R });
      for (const e of hit) { this._hit(e, dmg, slot); this._meleeAfter(w, slot, d, pk, e, dmg); }
      if (pk.ramInv) this.invuln = Math.max(this.invuln, pk.ramInv);
    },
  },
  lob: {   // 抛投：记下落点（目标当时的位置），flight 秒后落地，半径内全中；落点不跟踪
    fire(w, slot, d, R, ang, dmg) {
      const tgt = this._aimAt(d, R, 0, true) || this._aimAt(d, R) || this._nearestFrom(this.x, this.y, R); if (!tgt) return;
      this._reserve(tgt, dmg, d.flight);
      const r = this.blastR(Array.isArray(d.radius) ? d.radius[w.tier - 1] : d.radius);
      this.lobs.push({ x: tgt.x, y: tgt.y, t: d.flight, r, dmg, slot });
      this.events.push({ t: "lob", slot, kind: w.id, x: Math.round(this.x), y: Math.round(this.y), x2: Math.round(tgt.x), y2: Math.round(tgt.y), sec: d.flight, r });
    },
  },
  chain: {   // 连锁：打最近的，再跳向 jumpR 内最近、这一串没打过的（同距离按编号），第 k 跳 × decay^k
    fire(w, slot, d, R, ang, dmg) {
      const M = this.M; let cur = this._nearestFrom(this.x, this.y, R, 0, true) || this._nearestFrom(this.x, this.y, R); if (!cur) return;
      const hit = [cur.id], pts = [[Math.round(this.x), Math.round(this.y)], [Math.round(cur.x), Math.round(cur.y)]];
      this._hit(cur, dmg, slot);
      for (let k = 1; k <= d.jumps[w.tier - 1]; k++) {
        let best = null, bd = d.jumpR * d.jumpR;
        for (const o of this.enemies) { if (o.hp <= 0 || hit.includes(o.id)) continue; const q = (o.x - cur.x) ** 2 + (o.y - cur.y) ** 2; if (q < bd || (q === bd && best && o.id < best.id)) { bd = q; best = o; } }
        if (!best) break;
        hit.push(best.id); pts.push([Math.round(best.x), Math.round(best.y)]); this._hit(best, dmg * d.decay ** k, slot); cur = best;
      }
      this.events.push({ t: "chain", slot, kind: w.id, pts });
    },
  },
  aura: {   // 光环：不瞄准，冷却到了就打半径内所有怪；没怪也照常进冷却
    tick(w, slot, d) {
      if (w.cd > 0) return;
      w.cd = this.weaponCd(w);
      const M = this.M, r = this.weaponRange(w); let n = 0;
      for (const e of this.enemies) if (e.hp > 0 && M.hypot(e.x - this.x, e.y - this.y) < r + e.r) { this._hit(e, this.weaponDamage(w), slot); n++; }
      if (n) this.events.push({ t: "aura", slot, kind: w.id, r });
    },
  },
  trap: {   // 陷阱：冷却到了且这把武器放的机关 < max，就放在 cluster 落点；怪进 trigger 就触发（拔地毯：放下 delay 秒后自己拉）
    tick(w, slot, d) {
      if (w.cd > 0) return;
      const own = this.traps.filter(T => T.slot === slot).length;
      if (own >= d.max[w.tier - 1]) { w.cd = 0; return; }
      const tgt = this._aimAt({ aim: "cluster" }, this.weaponRange(w)); if (!tgt) { w.cd = 0; return; }
      w.cd = this.weaponCd(w);
      const t = w.tier - 1, r = this.blastR(Array.isArray(d.radius) ? d.radius[t] : d.radius);
      const T = { x: tgt.x, y: tgt.y, slot, wid: w.id, trigger: d.trigger, r, dmg: this.weaponDamage(w), root: d.root ? d.root[t] : 0, knock: d.knock || 0 };
      if (d.delay !== undefined) T.arm = d.delay;
      this.traps.push(T);
      this.events.push({ t: "trap_place", slot, kind: w.id, x: Math.round(T.x), y: Math.round(T.y), r, arm: T.arm });
    },
  },
  summon: {   // 召唤：冷却到了、这把武器的小弟没满，就空降一个（docs/召唤设计.md）
    tick(w, slot, d) {
      if (w.cd > 0) return;
      const own = this.minions.filter(m => m.w === w && !m.child).length, temp = !!d.temp;
      if (own >= this.minionCap(w) || this.minions.filter(m => m.temp === temp).length >= (temp ? SUM.tempCap : SUM.cap)) { w.cd = 0; return; }
      w.cd = d.cd[w.tier - 1] / this._mSpd(d) * (1 + (this.fx.summonCd || 0) / 100);
      this._dropMinion(w, d, w.tier);
    },
  },
  return: {
    fire(w, slot, d, R, ang, dmg) {
      const M = this.M;
      this.bullets.push({ kind: "boom", wid: w.id, ret: true, spd: d.speed, x: this.x, y: this.y, vx: M.cos(ang) * d.speed, vy: M.sin(ang) * d.speed, dist: 0, max: R, back: false, life: 4, dmg, slot, hits: [], pierce: 999 });
      this.events.push({ t: "fire", slot, kind: w.id, ang });
    },
  },
  orbit: {
    tick(w, slot, d) {     // 绕着玩家转，从自己的位置朝附近的怪开枪
      const M = this.M, n = this.weapons.filter(x => x.id === w.id), k = n.indexOf(w), R = this.weaponRange(w);
      const a = this.t * d.orbit + k * 2 * PI / n.length;
      w.px = this.x + M.cos(a) * R; w.py = this.y + M.sin(a) * R;
      if (w.cd <= 0) {
        const tgt = this._nearestFrom(w.px, w.py, d.shoot);
        if (tgt) {
          w.cd = this.weaponCd(w); const ang = M.atan2(tgt.y - w.py, tgt.x - w.px); w.aim = ang;
          this.bullets.push({ kind: "drone", x: w.px, y: w.py, vx: M.cos(ang) * d.speed, vy: M.sin(ang) * d.speed, life: d.shoot / d.speed, dmg: this.weaponDamage(w), slot, hits: [], pierce: 0, fam: { n: 0 } });
          this.events.push({ t: "fire", slot, kind: w.id, ang, x: w.px, y: w.py });
        }
      }
    },
  },
};

// ---------- 重放：inputs = { moves: 每小格一个方向字符, shop: [[小格序号, 指令], ...] }（商店、升级、通关后的指令都放 shop 里） ----------
export function replay3(seed, opts, inputs, maxTicks = 30 * 60 * 40) {
  const g = new Game3(seed, opts);
  const moves = inputs.moves || "", shop = inputs.shop || [];
  let si = 0, mi = 0, guard = 0;
  while (!g.done && guard++ < maxTicks + 20000) {
    if (g.phase !== "fight") {
      if (si < shop.length && shop[si][0] <= mi) { g.shopDo(shop[si][1]); si++; continue; }
      if (si >= shop.length) break;
      g.shopDo(g.phase === "levelup" ? "pick 1" : g.phase === "crate" ? "take" : g.phase === "win" ? "end" : "done"); continue;
    }
    if (mi >= moves.length || mi >= maxTicks) break;
    while (si < shop.length && shop[si][0] < mi) si++;
    g.tickDir(charDir(moves[mi])); g.events.length = 0; mi++;
  }
  return g;
}

// ---------- 文字说明（数值表、商店、AI 都用；只是把数据翻译成中文，不影响规则） ----------
// 里面的数字都现取数值表（TURRET / MINE / CONSUMABLES / REGEN_PER …），调数值后说明跟着变，不要写死
const r2 = x => Math.round(x * 100) / 100;
const scaleText = sc => { const e = Object.entries(sc || {}); return e.length ? `（+${e.map(([k, a]) => `${Math.round(a * 100)}% ${STATS[k] || k}`).join(" +")}）` : ""; };
const pickText = v => { const c = v.chance !== undefined && v.chance < 1 ? ` ${Math.round(v.chance * 100)}% 几率` : "";
  if (v.kind === "zap") return `${c}电一只随机的怪 ${v.dmg}${scaleText(v.scale)} 机制伤害`;
  if (v.kind === "blast") return `${c}以你为中心炸一圈 ${v.dmg}${scaleText(v.scale)} 机制伤害，半径 ${v.r}${v.knock ? `，把怪推开 ${v.knock}` : ""}`;
  if (v.kind === "strike") return `${c}在一只随机的怪那里落一发轰炸 ${v.dmg}${scaleText(v.scale)} 机制伤害（${v.delay ?? 1} 秒后落地，半径 ${v.r || 60}）`;
  return `${c}所有武器立刻装好`; };
const FX_TEXT = {
  dropHeal: v => `杀怪掉红包几率 +${Math.round(v * 100)}%（平时 ${Math.round(CONSUMABLES.hongbao.base * 100)}%）`,
  heartHeal: v => { const H = CONSUMABLES.hongbao; return `捡红包（回血包）多回 ${v} 血（平时回 ${H.heal} + ${Math.round(H.healPct * 100)}% 最大生命）`; }, thorns: v => `被碰到时反伤 ${v}（+护甲）`,
  turret: v => `每波开场在场上随机位置空降 ${v} 座炮台（不跟着你）：每 ${TURRET.cd} 秒打 ${TURRET.range} 内的怪，每发 ${TURRET.dmg} + ${TURRET.perEng} × 工程`,
  mine: v => `每 ${r2(MINE.every / v)} 秒在场上随机位置埋一颗雷（最多 ${MINE.max} 颗）：怪踩到就炸，伤害 ${MINE.dmg} + ${MINE.perEng} × 工程`, discount: v => `商店东西便宜 ${v}%`,
  spawn: v => `怪物数量 +${v}%`, coinBoost: v => `掉钱 +${v}%`, slots: v => `武器槽 +${v}`, inflate: v => `买下时物价立刻 ×${v}`,
  killBoom: v => `杀怪 ${Math.round(v.chance * 100)}% 几率爆炸，伤害 ${v.dmg}${v.waveDmg ? ` + ${v.waveDmg} × 当前波次（第 5 波 ${v.dmg + 5 * v.waveDmg}、第 10 波 ${v.dmg + 10 * v.waveDmg}）` : ''}，半径 ${v.r}`,
  interest: v => `波次结束每 ${v.per} 币给 1 币利息（最多 ${v.cap}）`,
  heartLife: v => `代价：红包 ${v} 秒没捡就消失（平时 ${CONSUMABLES.hongbao.life} 秒）`, selfMine: v => `代价：你站在旁边也会被炸掉 ${v} 血`, selfBoom: v => `代价：爆在你身边 60 内时你也掉 ${v} 血`,
  noInterest: () => `没有利息`, priceUp: v => `商店价格 +${v}%`, sanjin: () => `每波一次，场上怪到 ${SPEND.sanjinTrigger} 只（或这波过了 ${Math.round(SPEND.sanjinLate * 100)}%）时把手里的钱一口气撒出去：每 ${SPEND.sanjinPer} 块一枚大金币（最多 ${SPEND.sanjinMax} 枚，每枚伤害 = 撒币枪的 ${r2(WEAPONS.coin.fan.big.mult * SPEND.sanjinMult)} 倍，没有撒币枪按 I 档算）同时射向最近的怪；金币扎在怪身上，打死就掉回来，没打中的落地能捡`,
  rebate: v => `上一家店每花 ${v.per} 块，这一波伤害 +${v.pct}%（最多 +${v.max}%）`, bigBoom: v => `撒币枪的大金币落地时炸一圈（伤害 ×${v.mult}，半径 ${v.r}），炸过的不能捡`,
  credit: v => `钱可以花成负数，最多欠 ${v.limit} 块；欠钱时算身无分文（越穷越强的效果开到最大）；每波开场欠款加 ${Math.round(v.rate * 100)}% 利息；利息滚到欠超过 ${v.limit} 块时商店锁住，先还钱才能再买`,
  minionCap: v => `每把召唤武器小弟上限 +${v}`, minionDeathCoin: v => `代价：小弟每被打死一只扣 ${v} 块钱`, nonSummonDmg: v => `代价：召唤以外的武器伤害 ${v}%`,
  minionCrit: () => `小弟吃你的全部暴击率`, minionLs: () => `小弟打中也按你的吸血回血`, minionHp: v => `小弟血 ${v > 0 ? "+" : ""}${v}%`,
  waveFee: v => `每波结束扣 ${v} 块会员费`, poolToXp: () => `波末没捡的钱不进待领池，1 块变 1 点经验`, lvChoices: v => `升级时多 ${v} 个选项`,
  noLvHp: () => `代价：升级不再送 ${P.levelMaxhp} 点最大生命`, xpNeed: v => `代价：升级要的经验 ${v > 0 ? "+" : ""}${v}%`,
  perLevel: v => Object.entries(v).map(([s, a]) => `每有 1 级 ${STATS[s] || s} +${a}（10 级 +${r2(a * 10)}，20 级 +${r2(a * 20)}）`).join("，"),
  levelLead: v => Object.entries(v).map(([s, a]) => `等级每比当前波次高 1，${STATS[s] || s} +${a}；低了就是负的`).join("，"),
  xpLate: v => `代价：第 ${v.at} 波起经验再 ${v.xp}%`,
  yolo: v => `手里不到 ${v.under} 块时暴击 +${v.crit}%、移速 +${v.speed}%；超过 ${v.over} 块时伤害 ${v.dmg}%`,
  pierce: v => `子弹穿透 +${v}`, bounce: v => `子弹打中后弹射 ${v} 次`, wall: v => `子弹碰墙反弹 ${v} 次`, splitKill: () => `子弹打死怪时分裂成 2 颗`,
  multishot: v => `子弹武器每次多发 ${v} 颗`, bulletDmg: v => `子弹武器伤害 ${v > 0 ? "+" : ""}${v}%`, bulletSpeed: v => `子弹速度 ${v > 0 ? "+" : ""}${v}%`, bulletRange: v => `子弹武器射程 ${v > 0 ? "+" : ""}${v}%`,
  noPierce: () => `子弹穿透全部归零`, bounceNoDecay: () => `弹射不再打折，每跳伤害 +10%`, turretBallistic: () => `炮台的子弹也吃穿透、弹射、分裂`, turretDmg: v => `炮台伤害 ${v > 0 ? "+" : ""}${v}%`,
  // 机制型（docs/角色/机制型角色设计.md 第 4 节）：数字现取数值表
  pickCoin: v => `捡到币时${pickText(v)}`, pickHeart: v => `捡到红包时${pickText(v)}`, pickCrate: v => `捡到空投箱时${pickText(v)}`,
  onHeal: v => `每回 ${v.per} 点血（满血时多回的也算），电一只随机的怪 ${v.dmg}${scaleText(v.scale)} 机制伤害`,
  mechDmg: v => `机制伤害 ${v > 0 ? "+" : ""}${v}%（捡东西、回血、存钱罐触发的伤害）`, heartHealPct: v => `代价：红包回血 ${v > 0 ? "+" : ""}${v}%`,
  piggyCap: v => `金猪扑满容量 ${v > 0 ? "+" : ""}${v}`, piggyMult: v => `金猪扑满砸碎伤害 ×${r2(1 + v)}`, piggyFrac: v => `代价：捡到的币多 ${Math.round(v * 100)}% 进扑满，口袋里少拿`, piggyExtra: v => `多 ${v} 只金猪扑满轮流存`,
  sellCap: v => `卖武器最多只拿 ${Math.round(v * 100)}%`, sellMinus: v => `卖武器少拿 ${Math.round(v * 100)}%`, noTier1: () => `商店不再出一星道具`, selfBurn: v => `代价：每秒 ${Math.round(v * 100)}% 几率自燃掉 1 血（平均每分钟约 ${r2(v * 60)} 血，几件叠加最多 5%）`,
};
// 子弹属性的文字（卡片上写「穿透 2 · 弹射 1」；tier 给了就只写这一档）
export function bulletText(id, tier) {
  const d = WEAPONS[id] || {}, out = [], v = x => Array.isArray(x) ? (tier ? x[tier - 1] : x.join("/")) : x;
  if (d.pierce) out.push(`穿透 ${v(d.pierce)}`); if (d.bounce) out.push(`弹射 ${v(d.bounce)}`);
  if (d.wall) out.push(`弹墙 ${v(d.wall)}${d.wallGain ? `（每次 +${Math.round(d.wallGain * 100)}%）` : ""}`); if (d.split) out.push(`命中分裂 ${v(d.split)} 颗`);
  return out.join(" · ");
}
// 武器缺陷的文字（docs/流派设计.md 6.2 节末）
export function flawText(id) {
  const F = (WEAPONS[id] || {}).flaw || {}, out = [];
  if (F.ammo) out.push(`每 ${F.ammo.every} 发花 ${F.ammo.coins} 块`);
  if (F.minRange) out.push(`${F.minRange} 以内不开火`);
  if (F.windup) out.push(`前摇 ${F.windup} 秒`);
  if (F.pull) out.push(`把 ${F.pull.r} 内的怪拉向你`);
  if (F.fireSlow) out.push(`出手后 ${F.fireSlow.sec} 秒内移速 ${F.fireSlow.speed}%`);
  if (F.selfCost) out.push(`每挥 ${F.selfCost.every} 下自己掉 ${F.selfCost.hp} 血（不会扣到 0）`);
  return out.join("；");
}
// 武器升阶质变（t3 / t4）的文字：返回 { 3: "...", 4: "..." }，没有就是空对象
const PERK_TEXT = {
  root: v => `命中的怪定住 ${v} 秒`, ring: v => `冲击波再往外扩到 ${v.r} 倍远，外圈 ${Math.round(v.m * 100)}% 伤害`,
  execute: v => `打完血量低于 ${Math.round(v * 100)}% 的小怪直接斩杀（首领不算）`, execReset: () => `斩杀时冷却清零，马上再出手`,
  snipChain: () => `第二剪剪死了怪，就再剪向旁边下一只`, critSnip: () => `两剪都暴击时再补一剪`,
  bumpRoot: v => `撞在一起的两只怪都定住 ${v} 秒`, wallHit: v => `拍到墙上的怪再挨一下（${Math.round(v * 100)}% 伤害）`,
  stackRange: v => `叠满时这一刺射程 ×${v}`, stackBlast: v => `叠满后每刺在目标身上炸一圈（${Math.round(v.m * 100)}% 伤害）`,
  bothMult: v => `前后两边都打中怪时，两边伤害各 ×${v}`, pullIn: v => `把打中的怪往你身上拉 ${v}`,
  fullCoin: v => `满伤那一圈割死的怪多掉 ${v} 块`, fullTwice: () => `满伤那一圈连转两圈`,
  billiard: v => `撞飞的怪撞到别的怪，那只也挨 ${Math.round(v * 100)}% 伤害`, ramInv: v => `撞到怪后无敌 ${v} 秒`,
  wave: v => `挥出去多一道冲击波，打到 ${v.len} 倍远（${Math.round(v.m * 100)}% 伤害）`, critEvery: v => `每第 ${v} 下必暴击`, turretEvery: v => `每敲中第 ${v.n} 下在脚下敲出一座炮台（每波最多 ${v.max} 座）`,
  brokeCrit: () => `身无分文时每下必暴击`, wideArc: v => `扇形变大到 ${v} 倍`, tipBlast: v => `枪尖炸一圈（${Math.round(v.m * 100)}% 伤害）`,
};
export function perkText(id) {
  const d = WEAPONS[id] || {}, out = {}, t = o => Object.entries(o).map(([k, v]) => PERK_TEXT[k] ? PERK_TEXT[k](v) : k).join("；");
  if (d.t3) out[3] = t(d.t3); if (d.t4) out[4] = t(d.t4);
  return out;
}
const statText = m => Object.entries(m).map(([k, v]) => `${STATS[k] || k} ${v > 0 ? "+" : ""}${v}`).join("，");
// 光写"+2"看不出加什么的属性：在道具说明里补一句（只用在道具自己的属性那一行）
const engWeapons = () => Object.values(WEAPONS).filter(d => d.cls === "eng" && d.scale > 0).sort((a, b) => a.scale - b.scale);
const STAT_NOTE = {
  regen: v => v > 0 ? `每秒回 ${r2(v * REGEN_PER)} 血` : "",
  melee: () => "只对近战类武器有用", ranged: () => "只对远程类武器有用", element: () => "只对带元素标签的武器有用",
  eng: v => { if (v <= 0) return ""; const ws = engWeapons();
    return `炮台每发 +${r2(v * TURRET.perEng)}，地雷每颗 +${r2(v * MINE.perEng)}，${ws.map(d => d.name).join(" / ")}每下 +${ws.map(d => r2(v * d.scale)).join(" / ")}，召唤小弟血 +${r2(v * SUM.mhpEng)}`; },
};
const modsText = (m, fx = {}) => Object.entries(m).map(([k, v]) => { const n = !(k === "eng" && (fx.turret || fx.mine)) && STAT_NOTE[k] && STAT_NOTE[k](v); return `${STATS[k] || k} ${v > 0 ? "+" : ""}${v}${n ? `（${n}）` : ""}`; }).join("，");
const COND_TEXT = { perWave: "每过一波永久", still: "站着不动时", moving: "移动时", fullHp: "满血时", lowHp: "低于一半血时" };
export function describeItem(id) {
  const d = ITEMS[id], out = [];
  if (d.mods && Object.keys(d.mods).length) out.push(modsText(d.mods, d.fx));
  for (const [k, v] of Object.entries(d.fx || {})) {
    if (FX_TEXT[k]) out.push(FX_TEXT[k](v));
    else if (k === "byWave") out.push(Object.entries(v).map(([s, a]) => `${STATS[s] || s} 再 +${a} × 当前波次（第 4 波 +${r2(a * 4)}，第 8 波 +${r2(a * 8)}）`).join("，"));   // 不累积，按当时波次算
    else if (k === "emptySlot") { const e = Math.max(1, BASE_SLOTS - 2); out.push(`每个空武器槽：${statText(v)}（${BASE_SLOTS} 格只拿 2 把 = ${statText(Object.fromEntries(Object.entries(v).map(([s, a]) => [s, a * e])))}）`); }
    else if (COND_TEXT[k]) out.push(`${COND_TEXT[k]}：${statText(v)}`);
    else if (k === "perTag") out.push(v.map(([t, s, a]) => `每把${TAGS[t].name}武器 ${STATS[s]} +${a}`).join("，"));
  }
  if (d.own && CHARS[d.own]) out.push(`只有${CHARS[d.own].name}能刷到`);
  if (d.unique) out.push("唯一"); if (d.max) out.push(`限购 ${d.max}`);
  return out.join("；");
}
export const TIER_NAMES = ["普通", "稀有", "史诗", "传奇"];
export { MINE, TURRET, rateBase, spdMult, eliteChance };

// ---------- 第二批小怪的走法（this = Game3；c = { ox, oy, d, ux, uy, v }：指向玩家的向量、距离、单位方向、这一格能走多远） ----------
function keepAway(e, c, keep) {   // 和玩家保持 keep 距离，到了就绕着走
  let vx, vy;
  if (c.d > keep + 30) { vx = c.ux; vy = c.uy; } else if (c.d < keep - 30) { vx = -c.ux; vy = -c.uy; } else { vx = -c.uy * e.side; vy = c.ux * e.side; }
  e.x += vx * c.v; e.y += vy * c.v;
}
export const MOVE3 = {
  limit(e, c) {   // 挂单哥：在玩家脚下挂限价单
    const L = MECH3.limit; keepAway(e, c, L.keep); e.cd -= DT;
    if (e.cd <= 0 && c.d < L.keep + 220) {
      e.cd = L.cd; this.orders.push([this.x, this.y, L.delay, L.radius, L.dmg * dmgMult(this.wave) * e.dm]);
      this.events.push({ t: "order_place", id: e.id, x: Math.round(this.x), y: Math.round(this.y), r: L.radius, in: L.delay });
    }
  },
  market(e, c) {   // 市价单哥：瞄准线亮一下（方向锁死），再开一枪
    const K = MECH3.market;
    if (e.st === "aim") { e.tm -= DT; if (e.tm <= 0) { this._fire(e.x, e.y, e.ang, K.speed, K.life, K.dmg * e.dm * e.bd); e.st = "walk"; e.cd = K.cd; } return; }
    keepAway(e, c, K.keep); e.cd -= DT;
    if (e.cd <= 0 && c.d < K.keep + 120) { e.st = "aim"; e.tm = K.aim; e.ang = this.M.atan2(c.oy, c.ox); this.events.push({ t: "aim", id: e.id, x: e.x, y: e.y, ang: Math.round(e.ang * 1000) / 1000, in: K.aim }); }
  },
  sol(e, c) {   // 大索：插针式冲刺，冲够次数就死机
    const C = MECH2.charge, S = MECH3.sol; e.cd -= DT;
    if (e.st === "down") { e.tm -= DT; if (e.tm <= 0) { e.st = "walk"; e.cd = C.cd; } return; }
    if (e.st === "walk") { e.x += c.ux * c.v; e.y += c.uy * c.v; if (e.cd <= 0 && c.d < C.trigger) { e.st = "wind"; e.tm = C.wind; e.dir = [c.ux, c.uy]; } return; }
    if (e.st === "wind") { e.tm -= DT; if (e.tm <= 0) { e.st = "dash"; e.tm = C.dash; } return; }
    e.x += e.dir[0] * C.speed * DT; e.y += e.dir[1] * C.speed * DT; e.tm -= DT;
    const rr = e.r;
    if (e.tm <= 0 || !(AX0 + rr < e.x && e.x < AX1 - rr && AY0 + rr < e.y && e.y < AY1 - rr)) {
      e.made++;
      if (e.made % S.every === 0) { e.st = "down"; e.tm = S.down; this.events.push({ t: "sol_down", id: e.id, x: e.x, y: e.y, dur: S.down }); }
      else { e.st = "walk"; e.cd = C.cd; }
    }
  },
  uni(e, c) {   // 独角兽：撞到你偷钱，然后逃跑
    const U = MECH3.uni;
    if (e.st === "flee") {
      e.x -= c.ux * c.v * U.flee; e.y -= c.uy * c.v * U.flee; e.tm -= DT;
      if (e.tm <= 0) { e.st = "gone"; this.events.push({ t: "steal_escape", id: e.id, x: e.x, y: e.y, amount: e.stolen }); }
      return;
    }
    e.x += c.ux * c.v; e.y += c.uy * c.v;
    if (c.d < e.r + PR + 2) {
      const n = Math.min(Math.max(0, this.coins), Math.floor(U.steal + U.perWave * this.wave));
      this.coins -= n; this.earned -= n; e.stolen = n; e.st = "flee"; e.tm = U.life;
      this.events.push({ t: "steal", id: e.id, x: e.x, y: e.y, amount: n });
    }
  },
  usdt(e, c) {   // 泰达叔：走过来，定时给身边的怪挂担保
    const U = MECH3.usdt; e.x += c.ux * c.v; e.y += c.uy * c.v; e.cd -= DT;
    if (e.cd > 0) return;
    e.cd = U.cd;
    const M = this.M, near = [];
    for (const o of this.enemies) if (o !== e && o.hp > 0 && !o.peg && o.kind !== "usdt" && o.kind !== "boss" && !(TREASURE && o.kind === TREASURE.kind)) { const q = M.hypot(o.x - e.x, o.y - e.y); if (q < U.radius) near.push([q, o.id, o]); }
    near.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const ids = near.slice(0, U.n).map(p => { p[2].peg = true; return p[1]; });
    if (ids.length) this.events.push({ t: "peg", id: e.id, x: e.x, y: e.y, targets: ids });
  },
  avax(e, c) {   // 雪崩：直线滚，越滚越快越大，撞墙碎开
    const A = MECH3.avax;
    if (e.st === "roll") {
      e.tm += DT; const f = Math.min(1, e.tm / A.roll), sp = A.v0 + (A.v1 - A.v0) * f;
      e.x += e.dir[0] * sp * DT; e.y += e.dir[1] * sp * DT; e.r = e.r0 * (1 + A.grow * f);
      if (!(AX0 + e.r < e.x && e.x < AX1 - e.r && AY0 + e.r < e.y && e.y < AY1 - e.r)) {
        for (let k = 0; k < A.split; k++) { const a = 2 * PI * k / A.split; this._newE.push([A.kind, e.x - e.dir[0] * 20 + this.M.cos(a) * 12, e.y - e.dir[1] * 20 + this.M.sin(a) * 12, { loot: 0 }]); }
        this.events.push({ t: "avax_split", id: e.id, x: e.x, y: e.y, n: A.split });
        e.st = "gone";
      } else if (e.tm >= A.roll) { e.st = "walk"; e.cd = A.cd; e.r = e.r0; }
      return;
    }
    e.x += c.ux * c.v; e.y += c.uy * c.v; e.cd -= DT;
    if (e.cd <= 0 && c.d < A.trigger) { e.st = "roll"; e.tm = 0; e.dir = [c.ux, c.uy]; this.events.push({ t: "roll", id: e.id, x: e.x, y: e.y, dir: [Math.round(c.ux * 1000) / 1000, Math.round(c.uy * 1000) / 1000], dur: A.roll }); }
  },
  pepe(e, c) {   // 青蛙：一跳一跳，落地有冲击
    const F = MECH3.pepe;
    if (e.st === "hop") {
      e.tm -= DT; e.x += e.dir[0] * F.dist / F.hop * DT; e.y += e.dir[1] * F.dist / F.hop * DT;
      if (e.tm <= 0) {
        e.st = "walk"; e.cd = F.cd; this.events.push({ t: "hop_land", id: e.id, x: e.x, y: e.y, r: F.radius });
        if (this.M.hypot(e.x - this.x, e.y - this.y) < F.radius + PR && this.invuln <= 0) this._hurt(F.dmg * dmgMult(this.wave) * e.dm, e.x, e.y);
      }
      return;
    }
    e.cd -= DT;
    if (e.cd <= 0) { e.st = "hop"; e.tm = F.hop; e.dir = [c.ux, c.uy]; }
  },
  fan(e, c) {   // 带单老师：保持距离，扇形散射
    const F = MECH3.fan; keepAway(e, c, F.keep); e.cd -= DT;
    if (e.cd <= 0 && c.d < F.keep + 150) {
      e.cd = F.cd; const a0 = this.M.atan2(c.oy, c.ox);
      for (let k = 0; k < F.n; k++) this._fire(e.x, e.y, a0 - F.spread / 2 + F.spread * k / Math.max(1, F.n - 1), F.speed, F.life, F.dmg * e.dm * e.bd);
      this.events.push({ t: "fan", id: e.id, x: e.x, y: e.y, ang: Math.round(a0 * 1000) / 1000, n: F.n, spread: F.spread });
    }
  },
  liq(e, c) {   // 强平机器人：保持距离，环形弹幕，每次转一点
    const L = MECH3.liq; keepAway(e, c, L.keep); e.cd -= DT;
    if (e.cd <= 0 && c.d < L.keep + 200) {
      e.cd = L.cd; e.made++;
      for (let k = 0; k < L.n; k++) this._fire(e.x, e.y, 2 * PI * k / L.n + L.spin * e.made, L.speed, L.life, L.dmg * e.dm * e.bd);
      this.events.push({ t: "liq_ring", id: e.id, x: e.x, y: e.y, n: L.n });
    }
  },
  kol(e, c) {   // 喊单 KOL：躲在后面，光环在 _kolTick 里
    keepAway(e, c, MECH3.kol.keep);
  },
  maker(e, c) {   // 控盘庄家：绕圈、半径慢慢收紧，定时蓄力扑过来
    const K = MECH3.maker; e.cd -= DT;
    if (e.st === "wind") { e.tm -= DT; if (e.tm <= 0) { e.st = "dash"; e.tm = K.dash; } return; }
    if (e.st === "dash") {
      e.x += e.dir[0] * K.speed * DT; e.y += e.dir[1] * K.speed * DT; e.tm -= DT;
      if (e.tm <= 0) { e.st = "walk"; e.cd = K.cd; e.orb = Math.max(K.r1, Math.min(K.r0, c.d)); }
      return;
    }
    if (e.orb === undefined) e.orb = K.r0;
    e.orb = Math.max(K.r1, e.orb - K.shrink * DT);
    const radial = Math.max(-1, Math.min(1, (c.d - e.orb) / 30));   // 离目标半径远就先靠过去 / 退开
    let vx = c.ux * radial - c.uy * e.side, vy = c.uy * radial + c.ux * e.side; const n = Math.hypot(vx, vy) || 1;
    e.x += vx / n * c.v; e.y += vy / n * c.v;
    if (e.cd <= 0 && c.d < K.r0 + 40) { e.st = "wind"; e.tm = K.wind; e.dir = [c.ux, c.uy]; this.events.push({ t: "maker_wind", id: e.id, x: e.x, y: e.y, dir: [Math.round(c.ux * 1000) / 1000, Math.round(c.uy * 1000) / 1000] }); }
  },
  miner(e, c) {   // 矿机：慢慢走，定时在原地产矿块
    const K = MECH3.miner; e.x += c.ux * c.v; e.y += c.uy * c.v; e.cd -= DT;
    if (e.cd <= 0) {
      e.cd = K.cd;
      if (e.made < K.max && this.enemies.length < TUNE.enemyCap) { e.made++; this._newE.push(["block", e.x - c.ux * 16, e.y - c.uy * 16, { loot: 0 }]); this.events.push({ t: "lay", id: e.id, x: e.x, y: e.y, hatch: K.hatch }); }
    }
  },
  block(e) {   // 矿块：不动，到时间孵化
    const K = MECH3.miner;
    if (e.st !== "egg") { e.st = "egg"; e.tm = K.hatch; }
    e.tm -= DT;
    if (e.tm <= 0) {
      for (let k = 0; k < K.n; k++) this._newE.push([K.kind, e.x + (k ? 10 : -10), e.y, { loot: 0 }]);
      this.events.push({ t: "hatch", id: e.id, x: e.x, y: e.y, n: K.n });
      e.st = "gone";
    }
  },
  smash(e, c) {   // 砸盘巨锤：走近了在你脚下亮红圈，过一会儿砸下来（不打折）
    const K = MECH3.smash; e.cd -= DT;
    if (e.st === "wind") { e.tm -= DT; if (e.tm <= 0) { e.st = "walk"; e.cd = K.cd; } return; }   // 砸的时候站着不动
    e.x += c.ux * c.v; e.y += c.uy * c.v;
    if (e.cd <= 0 && c.d < K.trigger) {
      e.st = "wind"; e.tm = K.delay;
      this.orders.push([this.x, this.y, K.delay, K.radius, K.dmg * dmgMult(this.wave) * e.em * e.bd, "smash"]);
      this.events.push({ t: "smash_wind", id: e.id, x: Math.round(this.x), y: Math.round(this.y), r: K.radius, in: K.delay });
    }
  },
  sniper(e, c) {   // 老鼠仓狙击手：远处架枪，瞄准线锁死后一枪（不打折）
    const K = MECH3.sniper;
    if (e.st === "aim") { e.tm -= DT; if (e.tm <= 0) { this._fire(e.x, e.y, e.ang, K.speed, K.life, K.dmg * e.em * e.bd); e.st = "walk"; e.cd = K.cd; } return; }
    keepAway(e, c, K.keep); e.cd -= DT;
    if (e.cd <= 0 && c.d < K.keep + 120) { e.st = "aim"; e.tm = K.aim; e.ang = this.M.atan2(c.oy, c.ox); this.events.push({ t: "aim", id: e.id, x: e.x, y: e.y, ang: Math.round(e.ang * 1000) / 1000, in: K.aim, sniper: true }); }
  },
  reaper(e, c) {   // 割韭菜镰刀手：隐身走近，闪现到你身后，停一下再砍（不打折）
    const K = MECH3.reaper;
    if (e.tm === 0 && e.st === "walk") { e.st = "stealth"; e.cd = K.first; }
    if (e.st === "wind") { e.tm -= DT; if (e.tm <= 0) { e.st = "stealth"; e.cd = K.cd; } return; }
    e.x += c.ux * c.v; e.y += c.uy * c.v; e.cd -= DT;
    if (e.cd <= 0 && c.d < 320) {
      const f = this.face ? DIR_VEC[this.face] : [-c.ux, -c.uy], fx = f[0], fy = f[1];   // 你面朝的反方向；站着没方向就用它来的方向
      e.x = Math.min(AX1 - e.r, Math.max(AX0 + e.r, this.x - fx * K.behind)); e.y = Math.min(AY1 - e.r, Math.max(AY0 + e.r, this.y - fy * K.behind));
      e.st = "wind"; e.tm = K.wind;
      this.orders.push([e.x, e.y, K.wind, K.radius, K.dmg * dmgMult(this.wave) * e.em * e.bd, "slash"]);
      this.events.push({ t: "reaper_blink", id: e.id, x: Math.round(e.x), y: Math.round(e.y), r: K.radius, in: K.wind });
    }
  },
  margin(e, c) {   // 保证金追缴：保持距离，连发两颗，一半伤害无视护甲
    const K = MECH3.margin; keepAway(e, c, K.keep); e.cd -= DT;
    if (e.cd <= 0 && c.d < K.keep + 150) {
      e.cd = K.cd; const a0 = this.M.atan2(c.oy, c.ox);
      for (let k = 0; k < K.n; k++) this._fire(e.x, e.y, a0 + (k - (K.n - 1) / 2) * K.gap, K.speed, K.life, K.dmg * e.em * e.bd, K.pierce);
      this.events.push({ t: "margin_shot", id: e.id, x: e.x, y: e.y });
    }
  },
  wallet(e, c) {   // 沉睡钱包：见你就跑（贴墙时转着跑），到时间逃走
    const T = TREASURE; e.life -= DT;
    if (e.life <= 0) { e.st = "gone"; this.events.push({ t: "treasure_escape", id: e.id, x: e.x, y: e.y }); return; }
    if (c.d > T.flee) { e.st = "walk"; e.x += -c.uy * e.side * c.v * 0.3; e.y += c.ux * e.side * c.v * 0.3; return; }
    e.st = "flee";
    const m = e.r + 12, M = this.M, a0 = M.atan2(-c.uy, -c.ux);
    for (const da of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8]) {
      const a = a0 + da * e.side, nx = e.x + M.cos(a) * c.v, ny = e.y + M.sin(a) * c.v;
      if (nx > AX0 + m && nx < AX1 - m && ny > AY0 + m && ny < AY1 - m) { e.x = nx; e.y = ny; return; }
    }
    e.side = -e.side;   // 被逼进角落：换个方向绕
  },
};

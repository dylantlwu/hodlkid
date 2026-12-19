// balance/v3.js 的格式检查：返回错误列表（空 = 没问题）。core3.js 套 override 时、npm test 时都会跑。
// 只查"会让规则跑错或悄悄失效"的东西：字段缺失、类型不对、档位数组长度、引用了不存在的属性/武器/道具/怪、占比加起来不是 1。

export const STAT_KEYS = ["maxhp", "dmg", "atkspd", "crit", "range", "armor", "dodge", "regen", "lifesteal", "speed", "harvest", "melee", "ranged", "element", "eng", "luck", "pickup", "summon", "blast", "xp"];
// 攻击方式和各自必须有的字段（数组 = 按 I–IV 档 4 个值；"n|4" = 一个数或 4 个值都行）
export const MODE_FIELDS = {
  bullet: { speed: "n" }, swing: { arc: "n" }, nova: {}, beam: { width: "n" }, return: { speed: "n" }, orbit: { shoot: "n", speed: "n", orbit: "n" },
  thrust: { width: "n" }, slam: { radius: "n|4", delay: "n" }, snip: { arc: "n" }, dual: { arc: "n", sideMult: "n" }, spin: { fullEvery: "n", weak: "n" }, ram: { knock: "n" }, lob: { flight: "n", radius: "n|4" }, chain: { jumps: "4", jumpR: "n", decay: "n" }, aura: { radius: "n|4" },
  summon: { cap: "4", mhp: "4", mspeed: "n", hitCd: "4", hitR: "n", taunt: "n" }, trap: { max: "4", trigger: "n", radius: "n|4" },
};
export const PERK_KEYS = ["root", "ring", "execute", "execReset", "snipChain", "critSnip", "bumpRoot", "wallHit", "stackRange", "stackBlast", "bothMult", "pullIn", "fullCoin", "fullTwice", "billiard", "ramInv", "wave", "critEvery", "turretEvery", "brokeCrit", "wideArc", "tipBlast"];   // 武器 t3 / t4 升阶质变的键（文字在 core3.js PERK_TEXT）
export const ROLES = ["melee", "ranged", "tank", "aura", "spawner", "bomber", "charger", "barker", "spinner"];
export const AIMS = ["nearest", "toughest", "cluster"];
export const CLASSES = ["melee", "ranged", "eng", "element"];
export const CURVES = ["early", "mid", "late", "flat", "grow"];   // grow = 养成：早买、越拿越强
// fx 里每种效果的形状：num = 数字累加；stats = {属性: 数}（条件/成长类）；或特定对象
const FX_SHAPE = {
  dropHeal: "num", heartHeal: "num", thorns: "num", turret: "num", mine: "num", discount: "num", spawn: "num", coinBoost: "num", slots: "num", inflate: "num",
  killBoom: { chance: "num", dmg: "num", r: "num" }, interest: { per: "num", cap: "num" },
  perWave: "stats", byWave: "stats", still: "stats", moving: "stats", emptySlot: "stats", fullHp: "stats", lowHp: "stats",
  perTag: "perTag",
  // 代价（docs/流派设计.md 第 4 节）：heartLife 红包存在秒数改成这个（取最短）；selfMine / selfBoom 地雷、击杀爆炸在你身边也会炸到你（掉这么多血）；
  // sellCap 卖出最多只拿这个比例；sellMinus 卖出比例减这么多；noTier1 商店不再出一星道具；selfBurn 每秒这个几率自燃掉 1 血
  // 弹道流：pierce / bounce / wall 子弹加次数；splitKill 打死怪时分裂；multishot 多发；bulletDmg / bulletSpeed / bulletRange 子弹武器的 %；noPierce 穿透归零；
  // bounceNoDecay 弹射不打折反而加成；turretBallistic 炮台子弹也吃；turretDmg 炮台伤害 %
  pierce: "num", bounce: "num", wall: "num", splitKill: "num", multishot: "num", bulletDmg: "num", bulletSpeed: "num", bulletRange: "num", noPierce: "num", bounceNoDecay: "num", turretBallistic: "num", turretDmg: "num",
  // 撒币流：noInterest 没利息；priceUp 商店价格 %；rebate 消费返利；bigBoom 大金币落地爆炸；credit 信用卡；yolo 及时行乐；sanjin 千金散尽
  noInterest: "num", priceUp: "num", sanjin: "num", rebate: { per: "num", pct: "num", max: "num" }, bigBoom: { mult: "num", r: "num" }, credit: { limit: "num", rate: "num" },
  yolo: { under: "num", crit: "num", speed: "num", over: "num", dmg: "num" },
  // 机制型（docs/角色/机制型角色设计.md 第 5 节）：pickCoin / pickHeart / pickCrate 捡东西时触发（M1）；onHeal 回血触发（M2）；mechDmg 机制伤害 %（M7）；
  // heartHealPct 红包回血 %；piggyCap / piggyMult / piggyFrac / piggyExtra 存钱罐容量、砸碎伤害倍数加成、进罐比例、多几只（M3）
  pickCoin: "pick", pickHeart: "pick", pickCrate: "pick", onHeal: { per: "num", dmg: "num" }, mechDmg: "num", heartHealPct: "num",
  piggyCap: "num", piggyMult: "num", piggyFrac: "num", piggyExtra: "num",
  // 经验流派（docs/流派设计.md 2.16 节）：waveFee 每波会员费；poolToXp 没捡的钱变经验的比例；lvChoices 升级选项 +；noLvHp 升级不送最大生命；xpNeed 升级经验 %；
  // perLevel 每级加属性；levelLead (等级 − 波次) × 属性；xpLate 第 at 波起经验 %
  // 水军（召唤）：minionCap 每把召唤武器小弟上限 +；minionHp 小弟血 %；minionDeathCoin 小弟死一只扣钱；nonSummonDmg 非召唤武器伤害 %；minionCrit 小弟吃暴击率的几成；minionLs 小弟吃吸血
  minionCap: "num", minionHp: "num", minionDeathCoin: "num", nonSummonDmg: "num", minionCrit: "num", minionLs: "num",
  waveFee: "num", poolToXp: "num", lvChoices: "num", noLvHp: "num", xpNeed: "num", perLevel: "stats", levelLead: "stats", xpLate: { at: "num", xp: "num" },
  heartLife: "num", selfMine: "num", selfBoom: "num", sellCap: "num", sellMinus: "num", noTier1: "num", selfBurn: "num",
};
const CHAR_MOD_KEYS = [...STAT_KEYS, "coins"];

export function validateBalance(B) {
  const err = [];
  const isNum = v => typeof v === "number" && Number.isFinite(v);
  const num = (v, p, { min = -Infinity, max = Infinity, int = false } = {}) => {
    if (!isNum(v)) return err.push(`${p}: 应该是数字，现在是 ${JSON.stringify(v)}`);
    if (v < min || v > max) err.push(`${p}: ${v} 超出范围 [${min}, ${max}]`);
    if (int && !Number.isInteger(v)) err.push(`${p}: 应该是整数`);
  };
  const str = (v, p) => { if (typeof v !== "string" || !v) err.push(`${p}: 应该是非空字符串`); };
  const obj = (v, p) => { if (!v || typeof v !== "object" || Array.isArray(v)) { err.push(`${p}: 应该是对象`); return false; } return true; };
  const arr = (v, p, n, opt) => { if (!Array.isArray(v) || (n && v.length !== n)) { err.push(`${p}: 应该是长度 ${n || "任意"} 的数组`); return; } v.forEach((x, i) => num(x, `${p}[${i}]`, opt)); };
  const nums = (o, p, keys, opt) => { if (obj(o, p)) for (const k of keys) num(o[k], `${p}.${k}`, opt); };
  const statMap = (o, p, extra = []) => { if (!obj(o, p)) return; for (const [k, v] of Object.entries(o)) { if (!STAT_KEYS.includes(k) && !extra.includes(k)) err.push(`${p}.${k}: 没有这个属性`); num(v, `${p}.${k}`); } };
  const curve = (v, p) => { if (v !== undefined && !CURVES.includes(v)) err.push(`${p}.curve: 只能是 ${CURVES.join(" / ")}`); };
  if (!obj(B, "balance")) return err;

  nums(B.run, "run", ["finalWave", "bossEvery"], { min: 1, int: true });
  if (B.sceneBoss !== undefined && obj(B.sceneBoss, "sceneBoss")) {
    const SB = B.sceneBoss, MV = ["charge", "ring", "slam", "summon", "spray", "stampede", "avalanche", "tilt", "roulette", "crowd", "drop", "rally"];
    nums(SB, "sceneBoss", ["at", "hp", "coins", "perWave", "gap"], { min: 0 });
    for (const [k, v] of Object.entries(SB)) if (v && typeof v === "object" && v.moves) { str(v.name, `sceneBoss.${k}.name`); for (const m of v.moves) if (!MV.includes(m)) err.push(`sceneBoss.${k}: 没有「${m}」这招`); if (!B.scenes?.[k]) err.push(`sceneBoss.${k}: 没有这个场景`); }
    if (SB.crowd && !B.enemies?.[SB.crowd.kind]) err.push(`sceneBoss.crowd.kind：没有这种怪 ${SB.crowd.kind}`);
  }
  if (B.mechDmg !== undefined) nums(B.mechDmg, "mechDmg", ["waveExp"], { min: 0, max: 2 });
  if (obj(B.bossAI, "bossAI")) {
    const A = B.bossAI; nums(A, "bossAI", ["first", "speed"], { min: 0 });
    for (const k of ["phases", "gap"]) arr(A[k], `bossAI.${k}`, 0, { min: 0 });
    nums(A.charge, "bossAI.charge", ["aim", "speed", "dist", "recover", "dmg"], { min: 0 });
    nums(A.ring, "bossAI.ring", ["wind", "n", "gap", "speed", "life", "rest"], { min: 0 });
    nums(A.slam, "bossAI.slam", ["delay", "stagger", "radius", "spread", "dmg", "rest"], { min: 0 });
    for (const [w, set] of Object.entries(A.sets || {})) for (const m of set) if (!["charge", "ring", "slam", "summon"].includes(m)) err.push(`bossAI.sets.${w}: 没有「${m}」这招`);
    if (A.summon && !B.enemies?.[A.summon.kind]) err.push(`bossAI.summon.kind：没有这种怪 ${A.summon.kind}`);
  }
  nums(B.run?.waveLen, "run.waveLen", ["base", "per", "max"], { min: 0 });
  nums(B.run?.finalBoss, "run.finalBoss", ["hp", "ring", "enrageAt", "enrageCd"], { min: 0 });
  nums(B.difficulty, "difficulty", ["hpLin", "hpQuad", "hpExp", "dmgLin", "dmgQuad", "dmgExp", "endlessHp", "rampInWave", "bossRate", "spawnWarn", "bossWarn", "bossEntry", "bossDist", "spawnMinDist", "enemyCap"], { min: 0 });
  nums(B.difficulty?.speed, "difficulty.speed", ["per", "cap"], { min: 0 });
  if (B.difficulty?.speed?.base !== undefined) nums(B.difficulty.speed, "difficulty.speed", ["base"], { min: 0.1 });
  nums(B.difficulty?.rate, "difficulty.rate", ["base", "per", "endless"], { min: 0 });
  num(B.xpOffset, "xpOffset", { min: 1 });

  const enemyIds = obj(B.enemies, "enemies") ? Object.keys(B.enemies) : [];
  for (const id of ["chaser", "runner", "boss"]) if (!enemyIds.includes(id)) err.push(`enemies.${id}: 规则代码要用到，不能删`);
  for (const id of enemyIds) nums(B.enemies[id], `enemies.${id}`, ["hp", "speed", "r", "coin", "dmg"], { min: 0 });
  if (obj(B.mech, "mech")) {
    nums(B.mech.heal, "mech.heal", ["cd", "radius", "frac", "keep"], { min: 0 });
    nums(B.mech.bomb, "mech.bomb", ["trigger", "wind", "radius", "dmg"], { min: 0 });
    nums(B.mech.shield, "mech.shield", ["radius", "mult"], { min: 0 });
    nums(B.mech.puddle, "mech.puddle", ["cd", "life", "radius", "slow"], { min: 0 });
    nums(B.mech.elite, "mech.elite", ["from", "hp", "r", "speed", "coin", "dmg", "regen"], { min: 0 });
    for (const k of ["split", "summon"]) if (obj(B.mech[k], `mech.${k}`)) { num(B.mech[k].n, `mech.${k}.n`, { min: 0, int: true }); if (!enemyIds.includes(B.mech[k].kind)) err.push(`mech.${k}.kind: 没有这种怪 ${B.mech[k].kind}`); }
    if (B.mech.summon) num(B.mech.summon.max, "mech.summon.max", { min: 0 });
  }
  nums(B.eliteChance, "eliteChance", ["base", "per", "cap"], { min: 0, max: 1 });
  if (obj(B.mech2, "mech2")) {
    nums(B.mech2.spit, "mech2.spit", ["range", "cd", "speed", "life"], { min: 0 });
    nums(B.mech2.charge, "mech2.charge", ["trigger", "wind", "dash", "speed", "cd"], { min: 0 });
    nums(B.mech2.boss, "mech2.boss", ["ring", "cd", "speed", "life"], { min: 0 });
  }
  if (!Array.isArray(B.spawnMix) || !B.spawnMix.length || B.spawnMix[0][0] !== 1) err.push("spawnMix: 应该是非空数组，第一段从第 1 波开始");
  else B.spawnMix.forEach(([from, mix], i) => {
    const p = `spawnMix[${i}]`;
    num(from, p + "[0]", { min: 1, int: true });
    if (i && from <= B.spawnMix[i - 1][0]) err.push(`${p}: 波次要从小到大`);
    if (!Array.isArray(mix) || !mix.length) return err.push(`${p}: 怪物组成不能是空的`);
    let s = 0;
    for (const [k, share] of mix) { if (!enemyIds.includes(k)) err.push(`${p}: 没有这种怪 ${k}`); num(share, `${p}.${k}`, { min: 0, max: 1 }); s += share; }
    if (Math.abs(s - 1) > 1e-6) err.push(`${p}: 占比加起来是 ${s}，应该是 1`);
  });

  if (obj(B.player, "player")) {
    nums(B.player, "player", ["maxhp", "coins", "speed", "speedFloor", "pickup", "pickupFloor", "levelMaxhp", "hitInvuln", "waveInvuln", "regenPer", "lifestealCd"], { min: 0 }); num(B.player.armorK, "player.armorK", { min: 1 });
  if (B.player.crowd !== undefined) { num(B.player.crowd.extra, "player.crowd.extra", { min: 0, max: 1 }); num(B.player.crowd.max, "player.crowd.max", { min: 0, int: true }); }
    nums(B.player.caps, "player.caps", ["dodge", "lifesteal"], { min: 0, max: 100 });
    nums(B.player.grab, "player.grab", ["coin", "heart", "crate"], { min: 0 });
    nums(B.player.magnet, "player.magnet", ["coin", "crate"], { min: 0 });
  }
  nums(B.combat, "combat", ["dmgFloor", "atkspdFloor", "rangeMin", "meleeRange", "elementScale", "critMult", "burnTime", "weaponStagger"], { min: 0 });

  const tagIds = obj(B.tags, "tags") ? Object.keys(B.tags) : [];
  arr(B.tagThresholds, "tagThresholds", 3, { min: 1, int: true });
  for (const t of tagIds) { const d = B.tags[t]; str(d.name, `tags.${t}.name`); if (!STAT_KEYS.includes(d.stat)) err.push(`tags.${t}.stat: 没有这个属性 ${d.stat}`); arr(d.per, `tags.${t}.per`, 3); if (d.set3 !== undefined) nums(d.set3, `tags.${t}.set3`, ["knock"], { min: 0 }); if (d.set4 !== undefined) nums(d.set4, `tags.${t}.set4`, ["killHeal"], { min: 0, max: 1 }); if ((d.set3 || d.set4) && t !== "melee") err.push(`tags.${t}: set3 / set4 目前只有近战实现了`); }

  if (obj(B.arena, "arena")) { nums(B.arena, "arena", ["x0", "y0", "x1", "y1"], { min: 0 }); if (!(B.arena.x1 - B.arena.x0 >= 200 && B.arena.y1 - B.arena.y0 >= 200)) err.push("arena: 场地至少 200 × 200"); }
  if (B.difficulty && B.difficulty.spawnRing !== undefined) { const R = B.difficulty.spawnRing; if (!Array.isArray(R) || R.length !== 2 || !(R[0] >= 0 && R[1] > R[0])) err.push("difficulty.spawnRing: 要是 [内半径, 外半径]，外 > 内"); }
  const weaponIds = obj(B.weapons, "weapons") ? Object.keys(B.weapons) : [];
  for (const id of weaponIds) {
    const w = B.weapons[id], p = `weapons.${id}`;
    str(w.name, p + ".name"); str(w.desc, p + ".desc"); curve(w.curve, p);
    if (!CLASSES.includes(w.cls)) err.push(`${p}.cls: 只能是 ${CLASSES.join(" / ")}`);
    if (!MODE_FIELDS[w.mode]) err.push(`${p}.mode: 只能是 ${Object.keys(MODE_FIELDS).join(" / ")}`);
    else for (const [k, shape] of Object.entries(MODE_FIELDS[w.mode])) {
      const v = w[k], q = `${p}.${k}`;
      if (v === undefined) err.push(`${q}: ${w.mode} 武器必须有这个字段`);
      else if (shape === "4") arr(v, q, 4, { min: 0 });
      else if (shape === "n|4" && Array.isArray(v)) arr(v, q, 4, { min: 0 });
      else num(v, q, { min: 0 });
    }
    for (const k of ["bounce", "wall", "split"]) if (w[k] !== undefined) { if (w.mode !== "bullet") err.push(`${p}.${k}: 只有子弹武器能有`); if (!Array.isArray(w[k]) || w[k].length !== 4) err.push(`${p}.${k}: 要 4 档数组`); else w[k].forEach((v, i) => num(v, `${p}.${k}[${i}]`, { min: 0 })); }
    if (w.perSpent !== undefined && (!Array.isArray(w.perSpent) || w.perSpent.length !== 4)) err.push(`${p}.perSpent: 要 4 档数组`);
    if (w.poor !== undefined && (!Array.isArray(w.poor) || w.poor.length !== 4)) err.push(`${p}.poor: 要 4 档数组`);
    if (w.fan !== undefined) { nums(w.fan, p + ".fan", ["n", "spread", "mult"], { min: 0 }); nums(w.fan.big, p + ".fan.big", ["every", "cost", "mult", "pierce", "drop"], { min: 0 }); if (w.mode !== "bullet") err.push(`${p}.fan: 只有子弹武器能有`); }
    if (w.mode === "summon") {
      if (!ROLES.includes(w.role)) err.push(`${p}.role: 只能是 ${ROLES.join(" / ")}`);
      if (w.boost !== undefined) { const Bo = w.boost; for (const k of Object.keys(Bo)) { if (k === "dmg" || k === "hp") { for (const [s2, c] of Object.entries(Bo[k])) { if (!STAT_KEYS.includes(s2)) err.push(`${p}.boost.${k}: 没有这个属性 ${s2}`); num(c, `${p}.boost.${k}.${s2}`, { min: 0 }); } } else if (["atkspd", "range", "crit", "speed", "armor"].includes(k)) num(Bo[k], `${p}.boost.${k}`, { min: 0 }); else err.push(`${p}.boost.${k}: 不认识`); } }
      if (w.role === "spawner") { if (!B.weapons[w.child] || B.weapons[w.child].mode !== "summon") err.push(`${p}.child: 要是一把召唤武器`); for (const k of ["every", "spawnN", "childTier", "childLife"]) arr(w[k], `${p}.${k}`, 4, { min: 0 }); }
      if (w.role === "aura") for (const k of ["auraDmg", "auraSpd"]) arr(w[k], `${p}.${k}`, 4, { min: 0 });
      if (w.role === "bomber" || w.role === "spinner") arr(w.radius, p + ".radius", 4, { min: 0 });
      if (w.role === "charger") nums(w, p, ["dashLen", "dashSpd", "knock"], { min: 0 });
      if (w.role === "barker") nums(w, p, ["arc", "keep", "knock"], { min: 0 });
      if (w.shout !== undefined) { nums(w.shout, p + ".shout", ["first", "r", "sec"], { min: 0 }); arr(w.shout.every, p + ".shout.every", 4, { min: 0.1 }); }
      if (w.grab !== undefined) arr(w.grab, p + ".grab", 4, { min: 0 });
    }
    if (w.root !== undefined) arr(w.root, p + ".root", 4, { min: 0 });
    for (const k of ["knock", "delay", "clusterR", "flight", "jumpR", "decay"]) if (w[k] !== undefined) num(w[k], `${p}.${k}`, { min: 0 });
    if (w.wallGain !== undefined) num(w.wallGain, p + ".wallGain", { min: 0 });
    // 近战扩充：t3 / t4 升阶质变（键要在 core3.js PERK_TEXT 里有文字）；stack 叠层；lowHpDmg 残血加伤；rerollPct / rerollCap 刷新加伤；billiard 台球
    for (const k of ["t3", "t4"]) if (w[k] !== undefined) { if (!w[k] || typeof w[k] !== "object") err.push(`${p}.${k}: 要是对象`); else for (const [q, v] of Object.entries(w[k])) { if (!PERK_KEYS.includes(q)) err.push(`${p}.${k}.${q}: 不认识的升阶效果（只能是 ${PERK_KEYS.join(" / ")}）`); else if (typeof v === "object") { for (const [a, b] of Object.entries(v)) num(b, `${p}.${k}.${q}.${a}`, { min: 0 }); } else num(v, `${p}.${k}.${q}`, { min: 0 }); } }
    if (w.stack !== undefined) nums(w.stack, p + ".stack", ["per", "max"], { min: 0 });
    for (const k of ["lowHpDmg", "rerollPct", "rerollCap", "billiard"]) if (w[k] !== undefined) num(w[k], `${p}.${k}`, { min: 0 });
    if (w.rerollPct !== undefined && w.rerollCap === undefined) err.push(`${p}.rerollCap: 有 rerollPct 就要写上限`);
    if (w.flaw !== undefined) { const F = w.flaw, K = ["ammo", "minRange", "windup", "pull", "fireSlow", "selfCost"]; for (const k of Object.keys(F)) if (!K.includes(k)) err.push(`${p}.flaw.${k}: 不认识的缺陷`);
      if (F.ammo) nums(F.ammo, p + ".flaw.ammo", ["every", "coins"], { min: 1 }); if (F.minRange !== undefined) num(F.minRange, p + ".flaw.minRange", { min: 0 }); if (F.windup !== undefined) num(F.windup, p + ".flaw.windup", { min: 0 });
      if (F.pull) nums(F.pull, p + ".flaw.pull", ["r", "d"], { min: 0 }); if (F.fireSlow) { num(F.fireSlow.sec, p + ".flaw.fireSlow.sec", { min: 0 }); num(F.fireSlow.speed, p + ".flaw.fireSlow.speed"); } if (F.selfCost) nums(F.selfCost, p + ".flaw.selfCost", ["every", "hp"], { min: 1 }); }
    if (w.aim !== undefined && !AIMS.includes(w.aim)) err.push(`${p}.aim: 只能是 ${AIMS.join(" / ")}`);
    if (w.own !== undefined && !Object.keys(B.chars || {}).includes(w.own)) err.push(`${p}.own: 没有这个角色 ${w.own}`);
    if (w.noAutoCd !== undefined && w.noAutoCd !== true) err.push(`${p}.noAutoCd: 只能是 true（M4 不自动冷却，秒到账不完用，第二批；规则还没用）`);
    if (!Array.isArray(w.tags) || !w.tags.length) err.push(`${p}.tags: 至少一个标签`); else for (const t of w.tags) if (!tagIds.includes(t)) err.push(`${p}.tags: 没有这个标签 ${t}`);
    num(w.price, p + ".price", { min: 1 }); num(w.scale, p + ".scale", { min: 0 }); num(w.range, p + ".range", { min: 1 });
    arr(w.dmg, p + ".dmg", 4, { min: 0 }); arr(w.cd, p + ".cd", 4, { min: 0.01 });
    for (const k of ["burn", "perCoins", "coinCap"]) if (w[k] !== undefined) arr(w[k], `${p}.${k}`, 4, { min: 0 });
    for (const k of ["speed", "pierce", "pellets", "spread", "arc", "width", "shoot", "orbit"]) if (w[k] !== undefined) num(w[k], `${p}.${k}`, { min: 0 });
    if (w.rich !== undefined) { nums(w.rich, p + ".rich", ["mute"], { min: 0, max: 15 }); if (w.own !== undefined) err.push(`${p}: 暴富武器不能是角色专属`); }
  }
  arr(B.upgradeMult, "upgradeMult", 4, { min: 0 });
  statMap(B.levelUps, "levelUps");
  num(B.levelChoices, "levelChoices", { min: 1, max: Object.keys(B.levelUps || {}).length, int: true });

  if (obj(B.economy, "economy")) {
    nums(B.economy.coinRate, "economy.coinRate", ["per", "floor"], { min: 0 });
    nums(B.economy.inflation, "economy.inflation", ["perWave", "perBuy"], { min: 1 });
    arr(B.economy.tierPrice, "economy.tierPrice", 4, { min: 0 });
    num(B.economy.slots, "economy.slots", { min: 1, int: true });
    nums(B.economy.floorPool, "economy.floorPool", ["bonus"], { min: 0 });
  }
  if (obj(B.shop, "shop")) {
    nums(B.shop, "shop", ["weaponChance", "sellFrac", "discountFloor", "crateBump"], { min: 0, max: 1 });
    nums(B.shop, "shop", ["offers", "rerollBase", "levelRerollBase", "luckDiv"], { min: 0 });
    if (obj(B.shop.tierOdds, "shop.tierOdds")) for (const t of ["2", "3", "4"]) nums(B.shop.tierOdds[t], `shop.tierOdds.${t}`, ["from", "step", "cap"], { min: 0 });
    const R = B.shop.rich, richIds = weaponIds.filter(id => B.weapons[id].rich);
    if (obj(R, "shop.rich")) {
      nums(R, "shop.rich", ["base", "cap", "sceneBase"], { min: 0, max: 1 }); num(R.guarantee, "shop.rich.guarantee", { min: 1, int: true }); if (!(Array.isArray(R.tierFrom) && R.tierFrom.length === 2 && R.tierFrom[0] >= 1 && R.tierFrom[1] >= R.tierFrom[0])) err.push("shop.rich.tierFrom: 要是 [出 II 档的波, 出 III 档的波]");
      nums(R.asset, "shop.rich.asset", ["from", "perDecade"], { min: 0 }); if (R.asset && !(R.asset.from > 0)) err.push("shop.rich.asset.from: 要大于 0");
      nums(R.reroll, "shop.rich.reroll", ["per", "max"], { min: 0 }); nums(R.wave, "shop.rich.wave", ["from", "mult"], { min: 0 });
      if (obj(R.luck, "shop.rich.luck")) { nums(R.luck, "shop.rich.luck", ["span", "floor"], { min: 0 }); if (!(R.luck.span > 0)) err.push("shop.rich.luck.span: 要大于 0"); }
      for (const [key, list] of [["luck.mid", R.luck?.mid], ["pick", R.pick]]) {
        if (!Array.isArray(list) || !list.length || list[0][0] !== 1) { err.push(`shop.rich.${key}: 要是 [[起始波, 值], ...]，第一段从第 1 波开始`); continue; }
        list.forEach(([from, v], i) => { if (i && !(from > list[i - 1][0])) err.push(`shop.rich.${key}[${i}]: 起始波要递增`);
          if (key === "pick") { if (!obj(v, `shop.rich.pick[${i}]`)) return; for (const [id, wt] of Object.entries(v)) { if (!richIds.includes(id)) err.push(`shop.rich.pick[${i}].${id}: 不是暴富武器`); num(wt, `shop.rich.pick[${i}].${id}`, { min: 0 }); }
            if (!Object.values(v).some(x => x > 0)) err.push(`shop.rich.pick[${i}]: 至少一把权重大于 0`); }
          else num(v, `shop.rich.luck.mid[${i}]`, { min: 0 }); });
      }
    }
  }

  if (obj(B.scenes, "scenes")) {
    if (typeof B.scenes.enabled !== "boolean") err.push("scenes.enabled: 要是 true / false");
    for (const [id, sc] of Object.entries(B.scenes)) {
      if (id === "enabled") continue;
      const p = `scenes.${id}`; if (!obj(sc, p)) continue;
      str(sc.name, p + ".name"); str(sc.desc, p + ".desc"); num(sc.price, p + ".price", { min: 1 }); num(sc.waves, p + ".waves", { min: 1, int: true });
      if (sc.mods !== undefined) statMap(sc.mods, p + ".mods");
      if (sc.herd !== undefined) { nums(sc.herd, p + ".herd", ["every", "dur", "band"], { min: 0.01 }); nums(sc.herd, p + ".herd", ["dmg", "bossDmg", "slow"], { min: 0, max: 1 }); num(sc.herd?.push, p + ".herd.push", { min: 0 }); }
      if (sc.herd?.freeze !== undefined) num(sc.herd.freeze, p + ".herd.freeze", { min: 0 });
      if (sc.herd?.ev !== undefined) str(sc.herd.ev, p + ".herd.ev");
      if (sc.knock !== undefined) num(sc.knock, p + ".knock", { min: 0 });
      if (sc.cashRain !== undefined) { nums(sc.cashRain, p + ".cashRain", ["coins", "perWave", "r"], { min: 0 }); num(sc.cashRain.piles, p + ".cashRain.piles", { min: 1, int: true }); if (!(Array.isArray(sc.cashRain.n) && sc.cashRain.n.length === 2 && Number.isInteger(sc.cashRain.n[0]) && Number.isInteger(sc.cashRain.n[1]) && sc.cashRain.n[0] >= 0 && sc.cashRain.n[1] >= sc.cashRain.n[0])) err.push(p + ".cashRain.n: 要是 [最少次数, 最多次数] 两个整数"); }
      if (sc.water !== undefined) { num(sc.water.edge, p + ".water.edge", { min: 0 }); num(sc.water.slow, p + ".water.slow", { min: 0, max: 1 }); }
      if (sc.champagne !== undefined) nums(sc.champagne, p + ".champagne", ["every", "r", "push"], { min: 0.01 });
      if (sc.slot !== undefined) { nums(sc.slot, p + ".slot", ["coin", "heal", "jackpot"], { min: 0, max: 1 }); num(sc.slot.jackpotCoins, p + ".slot.jackpotCoins", { min: 1, int: true }); if (sc.slot.coin + sc.slot.heal + sc.slot.jackpot > 1) err.push(p + ".slot: 几率加起来超过 1"); }
      if (sc.hongbao !== undefined) num(sc.hongbao.n, p + ".hongbao.n", { min: 0, int: true });
      if (sc.cheer !== undefined) { nums(sc.cheer, p + ".cheer", ["window", "sec", "atkspd"], { min: 0 }); num(sc.cheer.kills, p + ".cheer.kills", { min: 1, int: true }); if (id !== "concert") err.push(p + ".cheer: 目前只有 concert 能用欢呼"); }
      if (sc.meteor !== undefined) { nums(sc.meteor, p + ".meteor", ["every", "delay", "r"], { min: 0.01 }); nums(sc.meteor, p + ".meteor", ["dmg", "bossDmg"], { min: 0, max: 1 }); }
      if (sc.bell !== undefined) nums(sc.bell, p + ".bell", ["every", "sec", "bossSec"], { min: 0 });
    }
  }
  const schoolIds = B.schools && obj(B.schools, "schools") ? Object.keys(B.schools) : [];
  for (const k of schoolIds) { const d = B.schools[k]; str(d.name, `schools.${k}.name`); if (!Array.isArray(d.stats)) err.push(`schools.${k}.stats: 要是属性数组`); else for (const st of d.stats) if (!STAT_KEYS.includes(st)) err.push(`schools.${k}.stats: 没有这个属性 ${st}`); if (!Array.isArray(d.core)) err.push(`schools.${k}.core: 要是道具 id 数组`); }
  const schoolList = (v, p) => { if (v === undefined) return; if (!Array.isArray(v) || !v.length) err.push(`${p}: 要是流派 id 数组`); else for (const t of v) if (!schoolIds.includes(t)) err.push(`${p}: 没有这个流派 ${t}`); };
  for (const id of Object.keys(B.weapons || {})) schoolList(B.weapons[id].school, `weapons.${id}.school`);
  const itemIds = obj(B.items, "items") ? Object.keys(B.items) : [];
  for (const k of schoolIds) for (const id of B.schools[k].core || []) if (!itemIds.includes(id)) err.push(`schools.${k}.core: 没有这个道具 ${id}`);
  if (B.shop && B.shop.pick) { const K = B.shop.pick; nums(K, "shop.pick", ["likeBonus", "dislikeMult", "sameBonus", "sameCap", "twinBonus", "tagBonus", "tagPerCap", "tagCap", "itemLike", "itemSchool", "itemSchoolCap", "luckMin", "luckMax", "alignP", "pWOpenUntil", "pWMerge", "pWMaxed"], { min: 0 });
    if (!Array.isArray(K.phase) || !K.phase.length || K.phase[0][0] !== 1) err.push("shop.pick.phase: 要从第 1 波开始");
    if (!Array.isArray(K.kinds) || !K.kinds.length || K.kinds[0][0] !== 1 || K.kinds.some(([, r]) => !Array.isArray(r) || r.length !== 3)) err.push("shop.pick.kinds: 要从第 1 波开始，每段 [数值, 混合, 机制] 三个比例"); }
  for (const id of itemIds) {
    const d = B.items[id], p = `items.${id}`;
    str(d.name, p + ".name"); curve(d.curve, p);
    num(d.tier, p + ".tier", { min: 1, max: 4, int: true }); num(d.price, p + ".price", { min: 1 });
    if (d.max !== undefined) num(d.max, p + ".max", { min: 1, int: true });
    if (d.mods !== undefined) statMap(d.mods, p + ".mods");
    fxCheck(d.fx, p); schoolList(d.school, p + ".school");
    if (!["stat", "hybrid", "mech"].includes(d.kind)) err.push(`${p}.kind: 要是 stat / hybrid / mech`);
    if (d.unique !== undefined && d.unique !== true) err.push(`${p}.unique: 只能是 true`);
    if (d.own !== undefined && !Object.keys(B.chars || {}).includes(d.own)) err.push(`${p}.own: 没有这个角色 ${d.own}`);
    if (d.unique && d.max !== undefined) err.push(`${p}: unique 和 max 只写一个`);
    if (!d.mods && !d.fx) err.push(`${p}: 没有任何效果`);
  }
  function fxCheck(fx, p) {
    if (fx !== undefined && obj(fx, p + ".fx")) for (const [k, v] of Object.entries(fx)) {
      const s = FX_SHAPE[k], q = `${p}.fx.${k}`;
      if (!s) err.push(`${q}: 没有这种效果（规则代码不认识，会悄悄失效）`);
      else if (s === "num") num(v, q);
      else if (s === "stats") statMap(v, q);
      else if (s === "perTag") { if (!Array.isArray(v)) err.push(`${q}: 应该是 [[标签, 属性, 数], ...]`); else for (const [t, st, a] of v) { if (!tagIds.includes(t)) err.push(`${q}: 没有标签 ${t}`); if (!STAT_KEYS.includes(st)) err.push(`${q}: 没有属性 ${st}`); num(a, q); } }
      else if (s === "pick") { if (obj(v, q)) { if (!["zap", "blast", "strike", "reload"].includes(v.kind)) err.push(`${q}.kind: 只能是 zap / blast / strike / reload`);
        for (const k of ["chance", "dmg", "r", "knock", "delay"]) if (v[k] !== undefined) num(v[k], `${q}.${k}`, { min: 0 });
        if (v.chance !== undefined && v.chance > 1) err.push(`${q}.chance: 不能大于 1`);
        if (v.kind !== "reload" && v.dmg === undefined) err.push(`${q}.dmg: 要写伤害`); if (v.kind === "blast" && !v.r) err.push(`${q}.r: blast 要写半径`);
        if (v.scale !== undefined) statMap(v.scale, `${q}.scale`); } }
      else { nums(v, q, Object.keys(s)); if (k === "onHeal" && v.scale !== undefined) statMap(v.scale, `${q}.scale`); }
    }
  }
  for (let t = 1; t <= 4; t++) if (!itemIds.some(id => B.items[id].tier === t)) err.push(`items: 第 ${t} 档没有道具（商店会抽空）`);
  if (obj(B.summon, "summon")) { nums(B.summon, "summon", ["cap", "tempCap", "drop", "dropDist", "clusterR", "clusterView", "retarget", "sep", "invuln", "aggroR", "aggroEvery", "playerDmg", "mhpEng", "tankLeash", "tankNear", "mr"], { min: 0 }); arr(B.summon.idle, "summon.idle", 2, { min: 0 }); }
  if (obj(B.modes, "modes")) nums(B.modes, "modes", ["clusterN", "clusterR"], { min: 1 });
  if (obj(B.spend, "spend")) nums(B.spend, "spend", ["povBase", "povWave", "sanjinPer", "sanjinGap", "sanjinTrigger", "sanjinLate", "sanjinMax", "sanjinMult"], { min: 0 });
  if (obj(B.ballistic, "ballistic")) nums(B.ballistic, "ballistic", ["pierceMult", "bounceR", "bounceMult", "chainMult", "splitAng", "splitMult", "splitLife", "maxHits", "maxBullets", "multiSpread"], { min: 0 });
  if (obj(B.consumables, "consumables")) {
    nums(B.consumables.hongbao, "consumables.hongbao", ["heal", "healPct", "life", "base", "waveMax"], { min: 0 });
    nums(B.consumables.crate, "consumables.crate", ["base", "elite", "boss", "recycle", "waveMax"], { min: 0 });
    if (obj(B.consumables.luckCurve, "consumables.luckCurve")) nums(B.consumables.luckCurve, "consumables.luckCurve", ["max", "half"], { min: 0.001 });
  }
  nums(B.turret, "turret", ["range", "cd", "dmg", "perEng", "speed", "edge", "gap", "drop"], { min: 0 });
  nums(B.mine, "mine", ["every", "max", "trigger", "r", "dmg", "perEng"], { min: 0 });

  if (obj(B.chars, "chars")) for (const [id, c] of Object.entries(B.chars)) {
    const p = `chars.${id}`;
    str(c.name, p + ".name"); str(c.desc, p + ".desc"); curve(c.curve, p);
    if (c.sig !== undefined) { if (!Array.isArray(c.sig)) err.push(`${p}.sig: 要是数组`); else for (const t of c.sig) if (!["mix", "same", "top2"].includes(t) && !schoolIds.includes(t) && !tagIds.includes(t)) err.push(`${p}.sig: 不认识 ${t}（流派 id、武器标签或 mix / same / top2）`); }
    if (c.lvPref !== undefined) { if (!Array.isArray(c.lvPref)) err.push(`${p}.lvPref: 要是属性数组`); else for (const k of c.lvPref) if (!STAT_KEYS.includes(k)) err.push(`${p}.lvPref: 没有这个属性 ${k}`); }
    if (c.noStats !== undefined) { if (!Array.isArray(c.noStats)) err.push(`${p}.noStats: 要是属性数组`); else for (const k of c.noStats) if (!STAT_KEYS.includes(k)) err.push(`${p}.noStats: 没有这个属性 ${k}`); }
    if (c.pool !== undefined) for (const k of ["like", "dislike"]) for (const t of c.pool[k] || []) if (!tagIds.includes(t)) err.push(`${p}.pool.${k}: 没有这个标签 ${t}`);
    if (!weaponIds.includes(c.weapon)) err.push(`${p}.weapon: 没有这把武器 ${c.weapon}`);
    for (const w of c.extra || []) if (!weaponIds.includes(w)) err.push(`${p}.extra: 没有这把武器 ${w}`);
    for (const it of [].concat(c.item ?? [])) if (!itemIds.includes(it)) err.push(`${p}.item: 没有这个道具 ${it}`);
    statMap(c.mods, p + ".mods", CHAR_MOD_KEYS);
    fxCheck(c.fx, p);
    if (c.lvChoices !== undefined) num(c.lvChoices, p + ".lvChoices", { min: 1, int: true });
    if (c.pool !== undefined && obj(c.pool, p + ".pool")) {
      for (const k of ["like", "dislike"]) if (c.pool[k] !== undefined) { if (!Array.isArray(c.pool[k])) err.push(`${p}.pool.${k}: 应该是标签数组`); else for (const t of c.pool[k]) if (!tagIds.includes(t)) err.push(`${p}.pool.${k}: 没有标签 ${t}`); }
      if (c.pool.own !== undefined) { if (!weaponIds.includes(c.pool.own)) err.push(`${p}.pool.own: 没有这把武器 ${c.pool.own}`); else if (B.weapons[c.pool.own].own !== id) err.push(`${p}.pool.own: 武器 ${c.pool.own} 的 own 应该是 ${id}`); }
    }
    if (c.free_reroll !== undefined) num(c.free_reroll, p + ".free_reroll", { min: 0, int: true });
    if (c.stars !== undefined) num(c.stars, p + ".stars", { min: 1, max: 3, int: true });
    if (c.type !== undefined && !["weapon", "mech"].includes(c.type)) err.push(`${p}.type: 只能是 weapon / mech（选角页分页用；不写 = weapon）`);
    if (c.rule !== undefined) str(c.rule, p + ".rule");
    if (c.unlock !== undefined && typeof c.unlock !== "string") { if (obj(c.unlock, p + ".unlock")) str(c.unlock.desc, p + ".unlock.desc"); }
    if (c.starts !== undefined) { if (!Array.isArray(c.starts) || !c.starts.length) err.push(`${p}.starts: 要是武器 id 数组`); else { for (const w of c.starts) if (!weaponIds.includes(w) || B.weapons[w].rich) err.push(`${p}.starts: 没有这把普通武器 ${w}`); if (c.starts[0] !== c.weapon) err.push(`${p}.starts: 第一把要等于 weapon（没选时的默认）`); } }
    const S = c.special;
    if (S !== undefined && obj(S, p + ".special")) {
      const known = ["slots", "weaponMult", "tagThresholds", "shopWeapons", "meleeHeal", "critToDmg", "hpLock", "marginCall", "sellFrac", "priceMult", "mergeRebate", "heat", "poverty", "splurge", "noInterest", "moonlight", "goldpig", "hongbao", "noRegen", "xpMult", "crateMult", "shopSlots", "killCoin", "leek", "dog", "reel", "courier", "xpNeed", "itemPrice", "lvShock"];   // crateMult / shopSlots：空投不完（第二批）预留，规则还没用
      for (const k of Object.keys(S)) if (!known.includes(k)) err.push(`${p}.special.${k}: 不认识的角色规则`);
      if (S.slots !== undefined) num(S.slots, p + ".special.slots", { min: 1, max: 12, int: true });
      for (const k of ["weaponMult", "critToDmg", "priceMult"]) if (S[k] !== undefined) num(S[k], `${p}.special.${k}`, { min: 0.01 });
      for (const k of ["meleeHeal", "sellFrac"]) if (S[k] !== undefined) num(S[k], `${p}.special.${k}`, { min: 0, max: 1 });
      if (S.goldpig !== undefined) { nums(S.goldpig, p + ".special.goldpig", ["frac", "cap", "perCoin", "r", "follow", "respawn", "endKeep", "seek", "dash", "fuse"], { min: 0 }); if (S.goldpig.scale !== undefined) statMap(S.goldpig.scale, p + ".special.goldpig.scale"); if (S.goldpig.frac > 1 || S.goldpig.endKeep > 1) err.push(`${p}.special.goldpig: frac / endKeep 不能大于 1`); }
      if (S.hongbao !== undefined) nums(S.hongbao, p + ".special.hongbao", ["rate", "cap", "life", "heal"], { min: 0 });
      if (S.xpMult !== undefined) num(S.xpMult, p + ".special.xpMult", { min: 0 });
      // 机制型第二批：killCoin 怪死掉钱倍数；xpNeed 升级经验倍数；itemPrice 道具价格倍数；leek / dog / reel / courier / lvShock 见 balance/v3.js 的角色注释
      if (S.killCoin !== undefined) num(S.killCoin, p + ".special.killCoin", { min: 0 });
      for (const k of ["xpNeed", "itemPrice"]) if (S[k] !== undefined) num(S[k], `${p}.special.${k}`, { min: 0.05 });
      if (S.leek !== undefined) { nums(S.leek, p + ".special.leek", ["grow", "life", "grab", "r", "dmg", "coin", "perHarvest", "max"], { min: 0 }); if (S.leek.scale !== undefined) statMap(S.leek.scale, p + ".special.leek.scale"); if (!(S.leek.max >= 1)) err.push(`${p}.special.leek.max: 至少 1`); }
      if (S.dog !== undefined) { nums(S.dog, p + ".special.dog", ["dmg", "cd", "reach", "leash", "speed", "size", "feed", "per", "maxLv", "sizeLv", "dmgLv", "spdLv", "harvestPct", "hp", "hpLv", "revive", "invuln"], { min: 0 }); if (S.dog.feed > 1) err.push(`${p}.special.dog.feed: 不能大于 1`); if (!(S.dog.cd > 0) || !(S.dog.per > 0) || !(S.dog.hp > 0)) err.push(`${p}.special.dog: cd / per / hp 要大于 0`); }
      if (S.reel !== undefined) { nums(S.reel, p + ".special.reel", ["every", "coins", "freeze", "pair", "upLuck", "upPct"], { min: 0 }); if (!(S.reel.every > 0) || !(S.reel.upLuck > 0)) err.push(`${p}.special.reel: every / upLuck 要大于 0`); if (obj(S.reel.bull, p + ".special.reel.bull")) { num(S.reel.bull.dmg, p + ".special.reel.bull.dmg", { min: 0 }); if (S.reel.bull.scale !== undefined) statMap(S.reel.bull.scale, p + ".special.reel.bull.scale"); } }
      if (S.courier !== undefined) { nums(S.courier, p + ".special.courier", ["per", "delay", "r", "dmg", "coin", "still", "stillHurt"], { min: 0 }); if (!(S.courier.per > 0)) err.push(`${p}.special.courier.per: 要大于 0`); }
      if (S.lvShock !== undefined) nums(S.lvShock, p + ".special.lvShock", ["r", "perLv", "knock"], { min: 0 });
      if (S.mergeRebate !== undefined) num(S.mergeRebate, p + ".special.mergeRebate", { min: 0, int: true });
      if (S.tagThresholds !== undefined && !(Array.isArray(S.tagThresholds) && S.tagThresholds.length === 3 && S.tagThresholds.every((x, i) => Number.isInteger(x) && x >= 1 && (i === 0 || x > S.tagThresholds[i - 1])))) err.push(`${p}.special.tagThresholds: 要是 3 个递增的整数`);
      if (S.shopWeapons !== undefined && S.shopWeapons !== "close") err.push(`${p}.special.shopWeapons: 目前只支持 "close"`);
      if (S.hpLock !== undefined) { num(S.hpLock.hp, p + ".special.hpLock.hp", { min: 1, int: true }); num(S.hpLock.perHp, p + ".special.hpLock.perHp", { min: 0 }); }
      if (S.marginCall !== undefined) { num(S.marginCall.frac, p + ".special.marginCall.frac", { min: 0, max: 1 }); num(S.marginCall.min, p + ".special.marginCall.min", { min: 0 }); num(S.marginCall.hp, p + ".special.marginCall.hp", { min: 1 }); }
      if (S.heat !== undefined) { nums(S.heat, p + ".special.heat", ["every", "dmg", "speed", "coin"], { min: 0 }); num(S.heat.max, p + ".special.heat.max", { min: 1, int: true }); }
    }
  }
  if (!B.chars?.rookie) err.push("chars.rookie: 默认角色不能删");
  return err;
}

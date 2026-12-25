// HODL Kid 活到牛市 v3 的全部数值 —— 唯一来源。
//   规则代码（core3.js）、数值表、评估、模拟、机器人都从这里读；浏览器和服务器用同一份。
//   只放数据（能原样转成 JSON），不放函数。格式检查在 balance/schema.js，`npm test` 会跑。
//   做实验别改这里：写一个 override 文件（只写要改的字段，写 null 表示删掉），用工具的 --balance 参数套上去，见 docs/后端架构.md。
//   改这里 = 改正式规则：要跑 `REGEN_GOLDEN=1 npm test` 重新生成标准答案，再跑 tools/tables.mjs 和 tools/eval3.mjs。
//   curve：强度曲线定位（early 前期强 / mid 中期 / late 后期发力 / flat 全程平稳 / grow 养成），设计思路见 docs/强度曲线.md。
export default {
  version: "v3",

  // ---------- 一局的结构 ----------
  run: {
    finalWave: 20,
    waveLen: { base: 20, per: 5, max: 60 },   // 第 w 波秒数 = min(max, base + per·(w-1))
    bossEvery: 5,     // 2026-12-13：首领从每 10 波改成每 5 波（第 5、10、15、20 波），每波首领招式不同（bossAI.sets）
    finalBoss: { hp: 2.0, ring: 16, enrageAt: 0.5, enrageCd: 0.6 },   // 第 20 波终极首领：血 ×2、一圈 16 发、半血以下开火间隔 ×0.6
  },

  // ---------- 难度曲线（怪随波次变强） ----------
  // 场地可走区域（世界坐标）。大场地 1000×700，镜头跟着人物（docs/武器系统设计.md 3.6 节）；以前是 16/40/624/352 的固定全景
  arena: { x0: 20, y0: 20, x1: 1020, y1: 720 },
  difficulty: {
    // 怪血量倍数 = (1 + hpLin·(w-1) + hpQuad·(w-1)²) × hpExp^(w-1)（到第 20 波为止）× endlessHp^(w-20)
    hpLin: 0.35, hpQuad: 0.02, hpExp: 1.04, dmgLin: 0.15, dmgQuad: 0.0135, dmgExp: 1.035,   // 2026-12-14 中期重调 v2（机器人会躲预警后）：hpLin 0.3→0.35、hpQuad 0.035→0.02（更线性：中期稍难、11 波以后稍易）；dmgQuad 0.008→0.011（后期怪更疼）
    endlessHp: 1.15,
    speed: { base: 1.15, per: 0.02, cap: 1.55 },     // 怪速度倍数 = min(cap, base + per·(w-1))；2026-12-13 Dylan 试玩"一直走就碰不到"：base 1 → 1.15
    rate: { base: 0.7, per: 0.27, endless: 1.05 },   // 每秒刷怪 = base + per·(w-1)，无尽每波再 ×endless
    rampInWave: 0.5,                                 // 一波里越到后面刷得越快：末尾 ×(1 + rampInWave)
    bossRate: 0.7,                                   // 首领波小怪少一些（2026-12-14 中期重调：0.35 → 0.6，首领波钱和经验别断档）
    spawnWarn: 0.8, bossWarn: 1.5,                   // 出怪前的预警秒数
    bossEntry: 1.8,                                  // 首领出来后站着亮相几秒：不动、不打人、不吃伤害（前端放登场演出）
    bossDist: 260,                                   // 首领在离玩家多远的地方出（朝场地空的那边），镜头跟随时在画面边上
    spawnMinDist: 130,                               // 出怪点离玩家至少多远（没设 spawnRing 时用）
    spawnRing: [250, 450],                           // 在玩家周围这个圆环里出怪（不出场地）；删掉这行就回到「全场任意位置、离玩家至少 spawnMinDist」
    enemyCap: 150,                                   // 场上超过这么多怪，群主就不再召唤
    // 怪物数量翻倍（docs/小怪与怪潮设计.md 第 4 节）：刷怪速度 × count；普通怪（不含首领、宝物怪）单只血 × minionHp、伤害 × minionDmg；
    // 每只掉的钱、经验、红包和空投箱几率 × loot，一波的总收入基本不变；场上（含预警）到 aliveCap 只就先不刷
    count: 1.3, minionHp: 0.65, minionDmg: 0.6, loot: 0.5, aliveCap: 120,   // 2026-12-12 体检后：数量 2 → 1.3、同屏上限 260 → 120
  },
  xpOffset: 3,   // 第 L 级升到 L+1 级要 (L + xpOffset)² 经验

  // ---------- 怪 ----------
  enemies: {
    chaser:   { hp: 2,  speed: 58,  r: 9,  coin: 1,  dmg: 1 },   // 阴线：直线追你
    runner:   { hp: 1,  speed: 100, r: 6,  coin: 1,  dmg: 1 },   // 恐慌小鬼：快、血少
    brute:    { hp: 12, speed: 34,  r: 14, coin: 4,  dmg: 2 },   // 空头熊：慢、血厚
    spitter:  { hp: 3,  speed: 48,  r: 8,  coin: 2,  dmg: 1 },   // 喊单哥：保持距离吐子弹
    charger:  { hp: 20, speed: 40,  r: 10, coin: 2,  dmg: 2 },   // 插针：蓄力冲刺
    boss:     { hp: 260,speed: 36,  r: 22, coin: 50, dmg: 1.2 },   // 2026-12-14 中期重调：掉钱 20 → 50   // 撞人伤害低一点：第 10 波以前七成伤害是被首领撞的   // 爆仓巨熊
    splitter: { hp: 6,  speed: 50,  r: 11, coin: 2,  dmg: 1 },   // 分裂阴线：死了裂成 3 只恐慌小鬼
    healer:   { hp: 5,  speed: 45,  r: 9,  coin: 3,  dmg: 1 },   // 托儿：躲在后面，每 3 秒给周围的怪回 25% 血
    bomber:   { hp: 3,  speed: 85,  r: 8,  coin: 2,  dmg: 0 },   // 自爆空单：冲到身边蓄力 0.8 秒后爆炸
    summoner: { hp: 15, speed: 28,  r: 13, coin: 5,  dmg: 1 },   // 拉盘群主：每 4 秒召唤 2 个小弟
    shield:   { hp: 10, speed: 40,  r: 12, coin: 3,  dmg: 2 },   // 护盘资金：周围的怪受到的伤害减半
    puddler:  { hp: 6,  speed: 40,  r: 10, coin: 3,  dmg: 1 },   // 流动性陷阱：留下水坑，踩进去减速
    // 第二批小怪（docs/小怪与怪潮设计.md）。look = 前端还没有新模型时借哪只老怪的模型；pack = 一次来几只
    btc:      { hp: 8,  speed: 32,  r: 14, coin: 3,  dmg: 2, look: "brute" },     // 大饼：血越少越硬
    air:      { hp: 1,  speed: 92,  r: 6,  coin: 0,  dmg: 1, look: "runner", pack: 5 },   // 空气币：成群、不掉钱不给经验
    limit:    { hp: 4,  speed: 45,  r: 9,  coin: 2,  dmg: 1, look: "spitter" },   // 挂单哥（下单怪 · 限价单）：在你脚下挂单，过一会儿成交炸开
    market:   { hp: 4,  speed: 46,  r: 9,  coin: 2,  dmg: 1, look: "spitter" },   // 市价单哥（下单怪 · 市价单）：瞄准线亮一下再打一发快子弹
    sol:      { hp: 6,  speed: 44,  r: 10, coin: 2,  dmg: 2, look: "charger" },   // 大索：冲 3 次就死机，死机时吃双倍伤害
    uni:      { hp: 5,  speed: 95,  r: 9,  coin: 2,  dmg: 0, look: "runner" },    // 独角兽：撞到你偷钱就跑，打死吐回来
    doge:     { hp: 2,  speed: 105, r: 7,  coin: 1,  dmg: 1, look: "runner", pack: 4 },   // 狗狗：成群
    luna:     { hp: 8,  speed: 48,  r: 11, coin: 2,  dmg: 1, look: "splitter" },  // 月球币：死了分成两个半血的，再分一次
    usdt:     { hp: 10, speed: 38,  r: 12, coin: 3,  dmg: 1, look: "shield" },    // 泰达叔：给身边的怪挂「担保」，挡下一次伤害
    avax:     { hp: 8,  speed: 40,  r: 8,  coin: 2,  dmg: 2, look: "chaser" },    // 雪崩：直线滚过来，越滚越快越大，撞墙碎开
    pepe:     { hp: 7,  speed: 70,  r: 10, coin: 2,  dmg: 1, look: "charger" },   // 青蛙：一跳一跳，落地有冲击
    tudog:    { hp: 3,  speed: 82,  r: 8,  coin: 1,  dmg: 1, look: "bomber" },    // 土狗：死了变成「0」字炸弹
    // 第三批：对照同类游戏补的攻击模式（docs/小怪与怪潮设计.md 第 9 节）
    fan:      { hp: 5,  speed: 44,  r: 9,  coin: 2,  dmg: 1, look: "spitter" },   // 带单老师：扇形散射
    ponzi:    { hp: 7,  speed: 46,  r: 11, coin: 2,  dmg: 1, look: "splitter" },  // 资金盘：死了朝四面八方放慢子弹
    kol:      { hp: 6,  speed: 42,  r: 9,  coin: 3,  dmg: 1, look: "healer" },    // 喊单 KOL：光环让身边的怪加速加攻
    maker:    { hp: 8,  speed: 60,  r: 10, coin: 2,  dmg: 2, look: "charger" },   // 控盘庄家：绕圈收紧，再扑过来
    miner:    { hp: 12, speed: 30,  r: 13, coin: 4,  dmg: 1, look: "brute" },     // 矿机：一路产矿块，矿块不打掉会孵出小怪
    block:    { hp: 3,  speed: 0,   r: 9,  coin: 0,  dmg: 0, look: "brute" },     // 矿块（矿机产的蛋）：不动、不打人
    liq:      { hp: 8,  speed: 36,  r: 10, coin: 3,  dmg: 1, look: "spitter" },   // 强平机器人：环形弹幕
    // 第四批：高伤害威胁型（docs/小怪与怪潮设计.md 第 10 节）。大招不吃 minionDmg 打折，都有预警
    smash:    { hp: 14, speed: 34,  r: 14, coin: 4,  dmg: 2, look: "brute" },     // 砸盘巨锤：地上亮红圈，1.2 秒后砸下来
    sniper:   { hp: 5,  speed: 40,  r: 9,  coin: 3,  dmg: 1, look: "spitter" },   // 老鼠仓狙击手：远处架枪，瞄准线锁 1 秒后一枪
    reaper:   { hp: 6,  speed: 70,  r: 9,  coin: 3,  dmg: 1, look: "runner" },    // 割韭菜镰刀手：隐身，闪现到你身后再砍
    margin:   { hp: 7,  speed: 42,  r: 10, coin: 3,  dmg: 1, look: "spitter" },   // 保证金追缴：子弹一半伤害无视护甲
    wallet:   { hp: 40, speed: 108, r: 12, coin: 0,  dmg: 0, look: "brute" },     // 沉睡钱包（宝物怪）：见你就跑，每击最多掉 8% 血，限时逃走；钱在 treasure 段
  },
  // 怪的技能
  mech: {
    split: { n: 3, kind: "runner" },
    heal: { cd: 3.0, radius: 90, frac: 0.25, keep: 120 },
    bomb: { trigger: 40, wind: 0.8, radius: 55, dmg: 3 },
    summon: { cd: 4.0, n: 2, kind: "chaser", max: 40 },
    shield: { radius: 70, mult: 0.5 },
    puddle: { cd: 2.5, life: 6.0, radius: 26, slow: 0.55 },
    elite: { from: 14, hp: 4, r: 1.3, speed: 1.15, coin: 5, dmg: 1.5, regen: 0.02 },
  },
  // 第二批小怪的技能（docs/小怪与怪潮设计.md 第 1 节）
  mech3: {
    btc:    { floor: 0.4 },                                           // 受到的伤害 × (floor + (1 - floor) × 剩余血比例)
    limit:  { keep: 150, cd: 4.5, delay: 1.5, radius: 32, dmg: 1.5 },   // 保持 keep 远；每 cd 秒在玩家脚下挂单，delay 秒后成交，半径 radius 内吃 dmg × 波次伤害倍数
    market: { keep: 170, cd: 3.5, aim: 0.6, speed: 330, life: 1.6, dmg: 1.2 },   // 瞄 aim 秒（方向锁死）再开一枪
    sol:    { every: 3, down: 2.0, mult: 2 },                         // 冲 every 次后死机 down 秒，期间受伤 × mult
    uni:    { steal: 3, perWave: 0.34, flee: 1.3, life: 10 },         // 偷 steal + perWave × 波次 个币（向下取整），逃跑速度 × flee，偷到后 life 秒跑掉
    luna:   { n: 2, gens: 1, hp: 0.5, r: 0.7 },                       // 死了分 n 个，最多分 gens 代；每代血 × hp、半径 × r；分出来的不掉钱
    usdt:   { cd: 4.0, n: 3, radius: 90 },                            // 每 cd 秒给 radius 内最近的 n 只怪挂担保（挡一次伤害）
    avax:   { trigger: 260, roll: 1.6, v0: 120, v1: 300, grow: 0.5, split: 3, kind: "runner", cd: 2.5 },   // 滚 roll 秒，速度 v0→v1，半径最多 +grow；撞墙碎成 split 只 kind
    pepe:   { cd: 1.1, hop: 0.35, dist: 70, radius: 34, dmg: 1 },     // 每 cd 秒跳一次，hop 秒落地，落地 radius 内吃 dmg
    tudog:  { fuse: 1.5, radius: 50, dmg: 2 },                        // 死后 fuse 秒爆炸
    fan:    { keep: 180, cd: 3.0, n: 5, spread: 0.9, speed: 140, life: 2.5, dmg: 1 },   // 每 cd 秒朝你打 n 发、张开 spread 弧度
    ponzi:  { n: 8, speed: 90, life: 3.0, dmg: 1 },   // 死时朝 n 个方向各一发
    kol:    { keep: 160, radius: 110, speed: 1.3, dmg: 1.25 },        // radius 内其他怪：速度 × speed、伤害 × dmg（不叠加）
    maker:  { r0: 170, r1: 90, shrink: 15, cd: 3.5, wind: 0.4, dash: 0.45, speed: 300 },   // 绕圈半径从 r0 每秒收 shrink 到 r1；每 cd 秒蓄力 wind 后以 speed 扑 dash 秒
    miner:  { cd: 4.0, hatch: 4.0, n: 2, kind: "runner", max: 6 },   // 每 cd 秒产一个矿块；矿块 hatch 秒后孵出 n 只 kind；一只矿机最多产 max 个
    smash:  { trigger: 110, cd: 3.5, delay: 1.2, radius: 46, dmg: 2.5 },          // 离你 trigger 内就在你脚下亮圈，delay 秒后砸，radius 内吃 dmg × 波次倍数（不打折）
    sniper: { keep: 400, cd: 4.5, aim: 1.0, speed: 650, life: 1.0, dmg: 1.5 },   // 瞄 aim 秒（方向锁死）后一枪
    reaper: { cd: 5.0, behind: 45, wind: 0.5, radius: 40, dmg: 1.2, first: 2.0 },   // 每 cd 秒闪现到你身后 behind 处，wind 秒后砍 radius 内
    margin: { keep: 220, cd: 2.5, n: 2, gap: 0.15, speed: 170, life: 2.5, dmg: 1.0, pierce: 0.5 },   // 每 cd 秒 n 发，pierce 比例的伤害无视护甲
    rage:   { from: 8,  chance: 0.5, dmg: 2 },                                       // 精英「爆仓」词缀：from 波起，精英有 chance 几率伤害再 × dmg
    liq:    { keep: 200, cd: 4.0, n: 8, speed: 85, life: 4.0, spin: 0.2, dmg: 1 },  // 每 cd 秒一圈 n 发，每次转 spin 弧度
  },
  // 宝物怪：沉睡钱包。从 from 波起的非首领波，每波按 chance 判一次，在本波 window 时间段里出现
  treasure: {
    kind: "wallet", from: 3, chance: [[3, 0.35], [10, 0.5]], window: [0.2, 0.6], dist: 300, warn: 1.0,
    flee: 320, hitCap: 0.08, life: 15,                                // 你在 flee 内就跑；每一击最多掉 hitCap × 最大血；life 秒后逃走
    coin: 8, coinPerWave: 2, piles: 4, crate: 1, heart: 1,            // 打死：coin + coinPerWave × 波次 个币分 piles 堆；必掉空投箱（不占每波上限）和红包
  },
  // 怪潮来袭（docs/小怪与怪潮设计.md 第 3 节）：from 波起的非首领波，按 chance 判有没有，在本波 at 时间段里来，提前 warn 秒预警
  tides: {
    from: 5, chance: [[5, 0.2], [8, 0.45], [12, 0.65], [16, 0.9]],   // 2026-12-14 中期重调：原来 [[5,0.35],[7,0.7],[11,0.85],[16,1]]，第 7、11 波跳得太猛
    at: [0.35, 0.65], warn: 3, hp: 0.6, loot: 0.5,
    types: {
      ring:     { w: 4, radius: 300, gap: 1.4, n: 8, per: 1.1 },                                         // 一圈 n + per × 波次 只，留 gap 弧度的缺口
      stampede: { w: 3, dist: 380, width: 600, rush: 3, n: 10, per: 1.0, kinds: ["runner", "air", "doge"] },   // 一侧一排，先直线冲 rush 秒
      surge:    { w: 3, dur: 8, mult: 3 },                                                              // dur 秒刷怪 × mult
      airdrop:  { w: 1, from: 12, n: 3 },                                                               // 一次 n 只宝物怪
    },
  },
  eliteChance: { base: 0.005, per: 0.01, cap: 0.08 },   // 从 mech.elite.from 波起（2026-12-14 中期重调 v2（机器人会躲预警后）：精英从第 10 波改到第 14 波）：min(cap, base + per·(w-from))
  // 老怪（v2 起就有）的技能
  // 首领出招（core3 _bossAI）。sets：第几波的首领用哪些招（按顺序轮流）；hp：这一波首领血量再乘几（第 20 波用 run.finalBoss）。
  // phases：血量低于 60% 进二阶段、低于 30% 进三阶段；gap / waves / n 按阶段取 [一, 二, 三]。
  bossAI: {
    first: 1.2, speed: 1.4, phases: [0.6, 0.3], gap: [1.6, 1.1, 0.7],
    charge: { aim: 0.9, speed: 460, dist: 480, recover: 0.7, dmg: 1.5 },          // 冲锋：红线预警 aim 秒后沿线冲 dist，冲的时候撞人 ×dmg，冲完喘 recover 秒
    ring:   { wind: 0.5, n: 12, waves: [2, 3, 4], gap: 0.35, speed: 120, life: 4.0, rest: 0.5 },   // 弹幕：停 wind 秒，连发几圈，每圈错开半格
    slam:   { n: [3, 4, 5], delay: 1.0, stagger: 0.15, radius: 55, spread: 85, dmg: 2.2, rest: 0.6 },   // 砸地：你脚下一个、周围再几个红圈，delay 秒后砸
    summon: { kind: "runner", n: [4, 6, 8], rest: 0.6 },                         // 召唤：身边冒出几只恐慌小鬼
    sets: { 5: ["charge", "ring", "charge"], 10: ["charge", "slam", "ring"], 15: ["slam", "charge", "summon", "ring"], 20: ["charge", "slam", "ring", "summon", "charge"] },
    hp: { 5: 0.5, 10: 0.7, 15: 0.9 },
  },
  // 场景首领（core3 _sceneMove）：暴富场景期间每波（首领波除外）在这波过了 at 时出一只，血 = 首领血 × hp；打死掉 coins + perWave × 波次 块钱。
  // 每个场景的招式表 moves 混着通用招（charge / ring / slam / summon，数值用 bossAI）和场景特色招（下面）
  sceneBoss: {
    at: 0.3, hp: 0.25, coins: 15, perWave: 2, gap: 1.6,   // gap：招与招之间的停顿是首领的几倍（场景首领没那么密）
    villa:    { name: "香槟保安",     moves: ["spray", "charge", "spray", "ring"] },
    safari:   { name: "领头角马",     moves: ["stampede", "charge", "stampede", "slam"] },
    yacht:    { name: "浪里白条",     moves: ["tilt", "ring", "tilt", "slam"] },
    casino:   { name: "荷官",         moves: ["roulette", "ring", "roulette", "charge"] },
    concert:  { name: "粉丝团团长",   moves: ["crowd", "charge", "crowd", "ring"] },
    moon:     { name: "低重力外星人", moves: ["drop", "ring", "drop", "summon"] },
    exchange: { name: "敲钟人",       moves: ["rally", "charge", "rally", "slam"] },
    ski:      { name: "雪怪",         moves: ["avalanche", "slam", "avalanche", "ring"] },
    spray:    { aim: 0.8, volleys: 5, n: 5, spread: 0.16, speed: 220, life: 2.5, gap: 0.12, rest: 0.6 },   // 香槟：红线 aim 秒，然后连喷 volleys 排，每排 n 发
    band:     { warn: 1.0, dur: 2.2, band: 110, dmg: 2.0, rest: 1.0 },          // 角马群 / 雪崩：对准你这一行，warn 秒后从一边冲到另一边，撞到你 dmg × 波次倍数
    tilt:     { sec: 2.5, force: 70, rest: 0.4 },                                // 大浪：场地倾斜 sec 秒，你和小怪都被往一边推（每秒 force 像素）
    roulette: { r: 55, step: 105, safe: 120, delay: 1.6, dmg: 2.2, rest: 1.0 },  // 轮盘：全场红圈，只留半径 safe 的一块安全区
    crowd:    { n: 14, r: 180, gap: 2, kind: "chaser", rest: 0.8 },              // 粉丝团：你周围一圈 n 只往里挤，留 gap 个缺口
    drop:     { up: 1.4, r: 85, dmg: 2.6, rest: 0.8 },                           // 外星人：飞上天 up 秒（打不到），砸在你原来的位置
    rally:    { sec: 3.5, speed: 1.5, rest: 0.5 },                               // 敲钟：全场小怪 sec 秒移速 ×speed
  },
  mech2: {
    spit: { range: 170, cd: 3.2, speed: 160, life: 3.0 },
    charge: { trigger: 300, wind: 0.7, lock: 0.35, dash: 0.5, over: 180, speed: 480, cd: 2.4, dashDmg: 2.0, armor: 0.4 },   // 2026-12-13 Dylan「像重骑兵」：盯你转向到最后 0.35 秒，冲过你再跑 180，冲时撞人 ×2、受伤 ×0.4
    boss: { ring: 8, cd: 3.8, speed: 100, life: 4.0 },
  },
  // 每波刷什么怪：[从第几波起, [[怪, 占比], ...]]，取最后一个 ≤ 当前波次的。成群的怪（pack）按一群算一次。
  // 2026-12-23 方案 B（tools/reports/wave-11-14-2026-12-22.md）：第 11–14 波减少月球币、插针、四种大招怪、资金盘、KOL，换成阴线；大招怪到第 17 波才加满。同时改了 bossRate、dmgQuad、eliteChance
  // 每章的招牌怪在第一次登场那波占比最高（docs/小怪与怪潮设计.md 1.1 节）
  spawnMix: [
    [1, [["chaser", 0.9], ["btc", 0.1]]],
    [2, [["chaser", 0.6], ["runner", 0.28], ["btc", 0.08], ["air", 0.04]]],
    [3, [["chaser", 0.56], ["runner", 0.22], ["brute", 0.1], ["btc", 0.08], ["air", 0.04]]],
    [4, [["chaser", 0.4463], ["runner", 0.1984], ["brute", 0.0794], ["spitter", 0.0794], ["btc", 0.0595], ["air", 0.0298], ["limit", 0.0992], ["smash", 0.008]]],
    [5, [["chaser", 0.3096], ["runner", 0.164], ["brute", 0.0729], ["spitter", 0.0638], ["bomber", 0.1093], ["btc", 0.0546], ["air", 0.0273], ["limit", 0.1093], ["fan", 0.0792], ["smash", 0.01]]],
    [6, [["chaser", 0.2571], ["runner", 0.1333], ["brute", 0.0667], ["spitter", 0.0572], ["bomber", 0.0952], ["charger", 0.0572], ["splitter", 0.0572], ["btc", 0.0477], ["air", 0.019], ["limit", 0.0667], ["market", 0.0952], ["fan", 0.0295], ["smash", 0.012], ["sniper", 0.006]]],
    [7, [["chaser", 0.2188], ["runner", 0.1141], ["brute", 0.057], ["spitter", 0.0475], ["bomber", 0.0951], ["charger", 0.057], ["splitter", 0.057], ["btc", 0.0475], ["air", 0.019], ["limit", 0.0666], ["market", 0.057], ["sol", 0.1141], ["fan", 0.0293], ["smash", 0.012], ["sniper", 0.008]]],
    [8, [["chaser", 0.1879], ["runner", 0.0941], ["brute", 0.0565], ["spitter", 0.0471], ["bomber", 0.0847], ["charger", 0.0471], ["splitter", 0.0565], ["puddler", 0.0471], ["btc", 0.0376], ["air", 0.0188], ["limit", 0.0565], ["market", 0.0565], ["sol", 0.0752], ["uni", 0.0752], ["fan", 0.0292], ["smash", 0.015], ["sniper", 0.01], ["reaper", 0.005]]],
    [9, [["chaser", 0.243], ["runner", 0.0748], ["brute", 0.0561], ["spitter", 0.0467], ["bomber", 0.0748], ["charger", 0.0467], ["splitter", 0.0467], ["puddler", 0.0373], ["btc", 0.0373], ["air", 0.0186], ["limit", 0.0467], ["market", 0.0467], ["sol", 0.0654], ["uni", 0.0467], ["doge", 0.0467], ["fan", 0.0288], ["smash", 0.015], ["sniper", 0.012], ["reaper", 0.006], ["margin", 0.004]]],
    [10, [["chaser", 0.1854], ["runner", 0.0924], ["brute", 0.0646], ["spitter", 0.0554], ["bomber", 0.0739], ["charger", 0.0461], ["splitter", 0.0461], ["healer", 0.0369], ["shield", 0.0369], ["puddler", 0.0369], ["btc", 0.0369], ["air", 0.0185], ["limit", 0.0461], ["market", 0.0461], ["sol", 0.0461], ["uni", 0.0276], ["doge", 0.0276], ["fan", 0.0285], ["smash", 0.012], ["sniper", 0.012], ["reaper", 0.012], ["margin", 0.012]]],
    [11, [["chaser", 0.2548], ["runner", 0.073], ["brute", 0.0547], ["spitter", 0.0456], ["bomber", 0.0639], ["charger", 0.0164], ["splitter", 0.0364], ["healer", 0.0364], ["shield", 0.0273], ["puddler", 0.0273], ["btc", 0.0364], ["air", 0.0182], ["limit", 0.0456], ["market", 0.0456], ["sol", 0.0456], ["uni", 0.0273], ["doge", 0.0273], ["luna", 0.05], ["fan", 0.0282], ["smash", 0.01], ["sniper", 0.01], ["reaper", 0.01], ["margin", 0.01]]],
    [12, [["chaser", 0.2177], ["runner", 0.0574], ["brute", 0.0409], ["spitter", 0.0409], ["bomber", 0.0574], ["charger", 0.0148], ["splitter", 0.0328], ["healer", 0.0328], ["shield", 0.0246], ["puddler", 0.0246], ["summoner", 0.0328], ["btc", 0.0328], ["air", 0.0163], ["limit", 0.0409], ["market", 0.0409], ["sol", 0.0409], ["uni", 0.0246], ["doge", 0.0246], ["luna", 0.05], ["usdt", 0.0491], ["fan", 0.0276], ["ponzi", 0.0276], ["smash", 0.012], ["sniper", 0.012], ["reaper", 0.012], ["margin", 0.012]]],
    [13, [["chaser", 0.1489], ["runner", 0.0519], ["brute", 0.0432], ["spitter", 0.0432], ["bomber", 0.0519], ["charger", 0.0156], ["splitter", 0.0346], ["healer", 0.0346], ["shield", 0.0259], ["puddler", 0.0259], ["summoner", 0.0346], ["btc", 0.0346], ["air", 0.0173], ["limit", 0.0432], ["market", 0.0432], ["sol", 0.0346], ["uni", 0.0259], ["doge", 0.0173], ["luna", 0.05], ["usdt", 0.0519], ["avax", 0.0605], ["fan", 0.0276], ["ponzi", 0.0276], ["smash", 0.014], ["sniper", 0.014], ["reaper", 0.014], ["margin", 0.014]]],
    [14, [["chaser", 0.1847], ["runner", 0.047], ["brute", 0.0392], ["spitter", 0.0392], ["bomber", 0.047], ["charger", 0.0141], ["splitter", 0.0313], ["healer", 0.0313], ["shield", 0.0235], ["puddler", 0.0235], ["summoner", 0.0313], ["btc", 0.0313], ["air", 0.0157], ["limit", 0.0392], ["market", 0.0392], ["sol", 0.0313], ["uni", 0.0235], ["doge", 0.0157], ["luna", 0.047], ["usdt", 0.047], ["avax", 0.0548], ["fan", 0.0264], ["ponzi", 0.0264], ["kol", 0.0264], ["smash", 0.016], ["sniper", 0.016], ["reaper", 0.016], ["margin", 0.016]]],
    [15, [["chaser", 0.124], ["runner", 0.0438], ["brute", 0.0365], ["spitter", 0.0365], ["bomber", 0.0438], ["charger", 0.0292], ["splitter", 0.0292], ["healer", 0.0292], ["shield", 0.0219], ["puddler", 0.0219], ["summoner", 0.0292], ["btc", 0.0292], ["air", 0.0146], ["limit", 0.0365], ["market", 0.0365], ["sol", 0.0292], ["uni", 0.0219], ["doge", 0.0146], ["luna", 0.0438], ["usdt", 0.0438], ["avax", 0.0511], ["fan", 0.0264], ["ponzi", 0.0264], ["kol", 0.0264], ["maker", 0.0704], ["smash", 0.021], ["sniper", 0.021], ["reaper", 0.021], ["margin", 0.021]]],
    [16, [["chaser", 0.0698], ["runner", 0.031], ["brute", 0.0387], ["spitter", 0.0387], ["bomber", 0.0387], ["charger", 0.0232], ["splitter", 0.031], ["healer", 0.031], ["shield", 0.0232], ["puddler", 0.0232], ["summoner", 0.031], ["btc", 0.031], ["air", 0.0155], ["limit", 0.0387], ["market", 0.0387], ["sol", 0.031], ["uni", 0.0232], ["doge", 0.0155], ["luna", 0.0387], ["usdt", 0.0387], ["avax", 0.0387], ["pepe", 0.0852], ["fan", 0.0264], ["ponzi", 0.0264], ["kol", 0.0264], ["maker", 0.0264], ["smash", 0.03], ["sniper", 0.03], ["reaper", 0.03], ["margin", 0.03]]],
    [17, [["chaser", 0.0484], ["runner", 0.0285], ["brute", 0.0356], ["spitter", 0.0356], ["bomber", 0.0356], ["charger", 0.0214], ["splitter", 0.0285], ["healer", 0.0285], ["shield", 0.0214], ["puddler", 0.0214], ["summoner", 0.0285], ["btc", 0.0285], ["air", 0.0143], ["limit", 0.0356], ["market", 0.0356], ["sol", 0.0285], ["uni", 0.0214], ["doge", 0.0143], ["luna", 0.0356], ["usdt", 0.0356], ["avax", 0.0356], ["pepe", 0.0784], ["fan", 0.0264], ["ponzi", 0.0264], ["kol", 0.0264], ["maker", 0.0264], ["miner", 0.0616], ["smash", 0.034], ["sniper", 0.034], ["reaper", 0.034], ["margin", 0.034]]],
    [18, [["chaser", 0.0441], ["runner", 0.0299], ["brute", 0.0299], ["spitter", 0.0299], ["bomber", 0.0299], ["charger", 0.0224], ["splitter", 0.0299], ["healer", 0.0299], ["shield", 0.0224], ["puddler", 0.0224], ["summoner", 0.0299], ["btc", 0.0299], ["air", 0.015], ["limit", 0.0299], ["market", 0.0299], ["sol", 0.0299], ["uni", 0.0224], ["doge", 0.015], ["luna", 0.0299], ["usdt", 0.0299], ["avax", 0.0374], ["pepe", 0.0524], ["tudog", 0.0898], ["fan", 0.0264], ["ponzi", 0.0264], ["kol", 0.0264], ["maker", 0.0264], ["miner", 0.0264], ["smash", 0.034], ["sniper", 0.034], ["reaper", 0.034], ["margin", 0.034]]],
    [19, [["chaser", 0.0383], ["runner", 0.0271], ["brute", 0.0271], ["spitter", 0.0271], ["bomber", 0.0271], ["charger", 0.0203], ["splitter", 0.0271], ["healer", 0.0271], ["shield", 0.0203], ["puddler", 0.0203], ["summoner", 0.0271], ["btc", 0.0271], ["air", 0.0136], ["limit", 0.0271], ["market", 0.0271], ["sol", 0.0271], ["uni", 0.0203], ["doge", 0.0136], ["luna", 0.0271], ["usdt", 0.0271], ["avax", 0.0339], ["pepe", 0.0474], ["tudog", 0.0813], ["fan", 0.0264], ["ponzi", 0.0264], ["kol", 0.0264], ["maker", 0.0264], ["miner", 0.0264], ["liq", 0.0704], ["smash", 0.034], ["sniper", 0.034], ["reaper", 0.034], ["margin", 0.034]]],
  ],

  // ---------- 玩家 ----------
  player: {
    maxhp: 13, coins: 5,
    speed: 130, speedFloor: 0.3,       // 移速 = speed × max(speedFloor, 1 + 移速%/100)
    pickup: 45, pickupFloor: 0.2,      // 吸东西的半径
    levelMaxhp: 1,                     // 每升一级白送的最大生命
    hitInvuln: 0.4, waveInvuln: 1.0,   // 挨打后 / 每波开始的无敌秒数
    crowd: { extra: 0.5, max: 4 },     // 被围：同时贴身的怪，最疼那只算全额，其余每只再加它伤害的 extra 倍，最多算 max 只（不然挨一下就无敌 0.5 秒，站在怪堆里和只碰一只一样疼）
    regenPer: 0.12,                    // 每点回血每秒回多少
    lifestealCd: 0.5,                  // 吸血回过一次后几秒内不再触发（原 0.25：后期站怪堆里回得比掉得快）
    armorK: 15,                        // 护甲减伤：受到伤害 × armorK / (armorK + 护甲)
    caps: { dodge: 60, lifesteal: 20 },
    grab: { coin: 12, heart: 14, crate: 14 },     // 走到多近算捡到
    magnet: { coin: 260, crate: 200 },            // 进了拾取半径后飞过来的速度
  },
  combat: {
    dmgFloor: 0.1, atkspdFloor: 0.3, rangeMin: 20,
    meleeRange: 0.5,      // 近战武器吃"范围"属性的比例（远程吃 100%）
    elementScale: 0.5,    // 元素标签武器每点元素伤害加多少
    critMult: 2,
    burnTime: 2.0,
    weaponStagger: 0.15,  // 多把武器开火错开的秒数
  },

  // ---------- 武器（数组是 I..IV 档）。cls 决定吃"近战伤害"还是"远程伤害"，eng 表示吃"工程" ----------
  // mode = 攻击方式（规则代码按它分派，见 core3.js 的 MODES）：bullet 子弹 / swing 扇形 / nova 冲击波 / beam 光束 / return 回旋 / orbit 环绕
  weapons: {
    pistol:    { mode: "bullet", curve: "early", name: "小手枪",     tags: ["ranged"],                   cls: "ranged", price: 10, scale: 0.6, dmg: [4, 5, 6, 7],   cd: [0.65, 0.62, 0.59, 0.56], range: 200, speed: 400, pierce: 1, desc: "单发，平平无奇" },
    keyboard:  { mode: "swing", curve: "late", name: "机械键盘",   tags: ["melee"],                    cls: "melee",  price: 12, scale: 1.5, dmg: [6, 10, 16, 26], cd: [0.90, 0.85, 0.80, 0.70], range: 55, arc: 1.05, t3: { wave: { len: 1.6, m: 0.5 } }, t4: { critEvery: 3 }, desc: "近身扇形横扫" },
    laser:     { mode: "beam", curve: "late", name: "K 线激光笔", tags: ["ranged", "tech", "precise"], cls: "ranged", price: 15, scale: 0.8, dmg: [3, 5, 8, 13],   cd: [1.20, 1.10, 1.00, 0.90], range: 220, width: 6, flaw: { windup: 0.25 }, desc: "一条直线全部穿透" },
    horn:      { school: ["element"], mode: "nova", curve: "late", name: "喊单喇叭",   tags: ["melee", "element"],         cls: "melee",  price: 14, scale: 1.2, dmg: [3, 5, 8, 13],   cd: [1.60, 1.50, 1.40, 1.20], range: 70, flaw: { pull: { r: 250, d: 25 } }, desc: "以自己为中心的冲击波" },
    shotgun:   { mode: "bullet", curve: "early", name: "空投散弹",   tags: ["ranged"],                   cls: "ranged", price: 14, scale: 0.25, dmg: [3, 3, 4, 5],    cd: [1.00, 0.97, 0.94, 0.90], range: 130, speed: 420, pierce: 0, pellets: 5, spread: 0.5, desc: "近距离一次 5 颗" },
    sniper:    { school: ["risk"], mode: "bullet", curve: "late", name: "限价单狙击", tags: ["ranged", "precise"],        cls: "ranged", price: 16, scale: 2.4, dmg: [8, 16, 32, 60], cd: [1.45, 1.35, 1.25, 1.15], range: 340, speed: 700, pierce: 3, flaw: { minRange: 30 }, desc: "又远又狠，穿透 3 个" },
    drone:     { mode: "orbit", curve: "early", name: "跟单无人机", tags: ["tech"],                     cls: "ranged", price: 15, scale: 0.6, dmg: [6, 11, 17, 26], cd: [0.45, 0.42, 0.38, 0.34], range: 50, shoot: 130, speed: 420, orbit: 3, desc: "绕着你转，自己找怪开枪" },
    boomerang: { school: ["speed"], mode: "return", curve: "flat", name: "止盈止损",   tags: ["melee", "tech"],            cls: "melee",  price: 14, scale: 1.0, dmg: [5, 8, 13, 20],  cd: [1.60, 1.50, 1.40, 1.20], range: 180, speed: 300, desc: "飞出去再飞回来，来回都打" },
    coin:      { school: ["hoard", "spend"], mode: "bullet", curve: "flat", name: "撒币枪",     tags: ["econ", "ranged"],           cls: "ranged", price: 12, scale: 0.6, dmg: [6, 8, 10, 13],  cd: [0.60, 0.55, 0.50, 0.45], range: 190, speed: 380, pierce: 0, perCoins: [20, 15, 12, 10], perSpent: [10, 8, 6, 5], coinCap: [6, 10, 15, 22],
                 fan: { n: 3, spread: 0.35, mult: 0.45, big: { every: 8, cost: 1, mult: 3, pierce: 2, drop: 1 } }, desc: "扇形撒 3 枚小币；每第 8 发是大金币（扣 1 块、伤害 ×3、穿透 2、落地变成能捡的币）。伤害按手里的钱或最近花掉的钱，取高的" },
    flame:     { school: ["element"], mode: "swing", curve: "late", name: "情绪喷枪",   tags: ["element"],                  cls: "melee",  price: 16, scale: 0.4, dmg: [1, 2, 3, 5],    cd: [0.35, 0.33, 0.30, 0.27], range: 85, arc: 0.45, burn: [1.5, 2.5, 4, 6.5], flaw: { fireSlow: { sec: 0.4, speed: -20 } }, desc: "近距离喷火，让怪持续掉血 2 秒" },
    // 暴富武器（商业化演示）：和同价位的普通武器差不多强，略强一点（Dylan：效果要有感，但不能破坏平衡）；特色靠视频和打法，不靠数值；不进普通武器池，按 shop.rich 的权重单独出现；买下后下一波开场画中画放一段视频，放的 mute 秒里 HODL Kid 不能开火
    baofu_car:    { mode: "bullet", curve: "flat", name: "暴富·跑车",     tags: ["ranged"],            cls: "ranged", price: 30, scale: 0.8, dmg: [5, 9, 14, 22],     cd: [0.62, 0.59, 0.56, 0.52], range: 240, speed: 650, pierce: 2, rich: { mute: 3 }, desc: "一脚油门撞穿一排；买下后开场 3 秒忙着提车，不能开火" },
    baofu_yacht:  { mode: "nova",   curve: "flat", name: "暴富·游艇",     tags: ["melee", "element"],  cls: "melee",  price: 45, scale: 1.0, dmg: [6, 7, 9, 11],      cd: [1.40, 1.32, 1.24, 1.15], range: 85, rich: { mute: 4 }, desc: "掀起一圈大浪；买下后开场 4 秒在甲板上，不能开火" },
    baofu_market: { mode: "nova",   curve: "flat", name: "暴富·买下市场", tags: ["ranged", "econ"],    cls: "ranged", price: 70, scale: 1.2, dmg: [8, 10, 12, 16],    cd: [6.00, 5.80, 5.60, 5.40], range: 240, rich: { mute: 5 }, desc: "清屏；买下后开场 5 秒在签合同，不能开火" },
    wrench:    { school: ["camp"], mode: "swing", curve: "late", name: "扳手",       tags: ["melee", "eng"],             cls: "eng",    price: 11, scale: 1.0, dmg: [4, 7, 11, 18],  cd: [0.80, 0.75, 0.70, 0.60], range: 50, arc: 0.8, t3: { root: 0.3 }, t4: { turretEvery: { n: 6, max: 2 } }, desc: "近身敲打，伤害吃工程" },
    // 新攻击方式（docs/武器系统设计.md 3.2 节、4.2 节）：thrust 直刺 / lob 抛投 / chain 连锁 / aura 光环 / trap 陷阱；aim = nearest / toughest / cluster
    shortspear: { mode: "thrust", curve: "mid",  name: "空单标枪", tags: ["melee", "precise"], cls: "melee",   price: 13, scale: 1.2, dmg: [5, 8, 13, 21],  cd: [0.90, 0.85, 0.80, 0.70], range: 110, width: 10, t3: { root: 0.3 }, t4: { tipBlast: { r: 40, m: 0.5 } }, desc: "朝前一刺到底，一条线上的怪全部刺穿，比键盘远" },
    grenade:    { school: ["blast"], mode: "lob",    curve: "mid",  name: "砸盘手雷", tags: ["ranged", "blast"],  cls: "ranged",  price: 14, scale: 0.8, dmg: [6, 10, 16, 26], cd: [1.50, 1.40, 1.30, 1.15], range: 200, flight: 0.6, radius: [45, 50, 55, 65], aim: "cluster", desc: "扔进怪最密的地方，0.6 秒后落地炸一圈；能越过前排，快怪躲得开" },
    lightning:  { school: ["element"], mode: "chain",  curve: "late", name: "闪电网络", tags: ["element", "tech"],  cls: "element", price: 16, scale: 1.0, dmg: [4, 6, 9, 14],  cd: [1.10, 1.05, 1.00, 0.90], range: 200, jumps: [2, 3, 4, 6], jumpR: 90, decay: 0.8, desc: "打中一只再跳向附近下一只，每跳伤害 ×0.8，专克排队的怪" },
    consensus:  { school: ["element"], mode: "aura",   curve: "late", name: "共识节点", tags: ["element", "tech"],  cls: "element", price: 15, scale: 0.6, dmg: [1, 2, 3, 5],    cd: [0.50, 0.50, 0.45, 0.40], range: 55, radius: [55, 60, 65, 70], desc: "不用瞄准，每隔一会儿打一下身边一圈所有怪" },
    honeypot:   { mode: "trap",   curve: "late", name: "貔貅合约", tags: ["eng"],              cls: "eng",     price: 14, scale: 1.5, dmg: [6, 10, 16, 25], cd: [3.0, 2.8, 2.5, 2.2],     range: 200, max: [2, 3, 3, 4], trigger: 18, radius: 30, root: [1.0, 1.2, 1.4, 1.6], desc: "在怪堆里埋合约，踩中的怪受伤并被定住（能买不能卖）" },
    rugpull:    { school: ["blast"], mode: "trap",   curve: "late", name: "拔地毯",   tags: ["eng", "blast"],     cls: "eng",     price: 16, scale: 2.0, dmg: [10, 16, 26, 42], cd: [4.0, 3.8, 3.5, 3.0],    range: 200, max: [1, 1, 2, 2], trigger: 0, delay: 1.5, radius: [50, 55, 60, 70], knock: 60, desc: "在怪堆里铺块地毯，1.5 秒后猛地一拉，上面的怪全部受伤并被甩开" },
    // 召唤（docs/召唤设计.md 第 3 节）：cd 是放一个的间隔；cap / mhp / hitCd 按档；boost 是提升表（伤害、血吃哪些属性，攻速 / 射程 / 暴击 / 移速吃几成）
    // role：melee 近战、ranged 远程、tank 坦克（守在玩家身边）、aura 光环（不打怪）、spawner 产卵（不动）、bomber 自爆（临时小弟）
    shills:     { school: ["summon"], mode: "summon", role: "melee",   curve: "late", name: "水军小号",   tags: ["summon"],          cls: "eng", price: 15, scale: 0, dmg: [3, 5, 8, 12],  cd: [2.5, 2.2, 2.0, 1.8], range: 260, seek: 260,
                  cap: [3, 4, 5, 6], mhp: [8, 12, 18, 26], hitCd: [0.6, 0.55, 0.5, 0.5], hitR: 16, mspeed: 150, taunt: 0.8,
                  boost: { dmg: { melee: 0.6, eng: 0.4 }, hp: { maxhp: 0.2, eng: 0.5 }, atkspd: 0.5, speed: 1 }, mark: { sec: 1.5, mult: 0.2 }, slam: { every: 4, r: 50 },
                  desc: "空降一群小号冲进怪堆乱戳，顺便替你挨打。III 档带节奏（被戳过的怪挨别的小弟 +20%），IV 档每第 4 下砸一圈" },
    shillbot:   { school: ["summon"], mode: "summon", role: "ranged",  curve: "late", name: "喊单机器人", tags: ["summon", "ranged"], cls: "eng", price: 16, scale: 0, dmg: [3, 5, 8, 12],  cd: [3.0, 2.8, 2.5, 2.2], range: 260, seek: 260,
                  cap: [2, 2, 3, 4], mhp: [5, 7, 10, 14], hitCd: [0.8, 0.75, 0.7, 0.6], hitR: 180, mspeed: 140, taunt: 1.3, keep: 150, bspeed: 380, pierce3: 1, twin: true,
                  boost: { dmg: { ranged: 0.6, eng: 0.3 }, hp: { eng: 0.3 }, atkspd: 0.5, range: 0.5, crit: 0.5 },
                  desc: "站在远处朝血最少的怪发帖，和怪保持距离，血少。III 档子弹穿透 1，IV 档一次两发" },
    ironfan:    { school: ["summon"], mode: "summon", role: "tank",    curve: "mid",  name: "铁粉",       tags: ["summon", "melee"],  cls: "eng", price: 14, scale: 0, dmg: [2, 3, 4, 6],   cd: [5.0, 4.5, 4.0, 3.5], range: 80, seek: 80,
                  cap: [1, 1, 2, 2], mhp: [20, 32, 48, 70], hitCd: [1.0, 1.0, 0.9, 0.9], hitR: 18, mspeed: 140, taunt: 0.5,
                  boost: { dmg: { melee: 0.3 }, hp: { maxhp: 0.5, armor: 2, eng: 0.5 }, armor: 0.5 }, block: { r: 40, slow: 0.4, elemCap: 20 }, guard: 0.3,
                  desc: "血厚、很招怪（精英也追它），守在你身边。III 档挡枪（身边 40 的怪移速 -40%），IV 档护主（你挨的打 30% 转给它）" },
    groupadmin: { school: ["summon"], mode: "summon", role: "aura",    curve: "late", name: "群管理员",   tags: ["summon", "eng"],    cls: "eng", price: 18, scale: 0, dmg: [0, 0, 0, 0],   cd: [6.0, 5.5, 5.0, 4.5], range: 110, seek: 0,
                  cap: [1, 1, 1, 2], mhp: [10, 14, 18, 24], hitCd: [1, 1, 1, 1], hitR: 0, mspeed: 130, taunt: 1.5,
                  auraR: 110, auraDmg: [20, 30, 40, 50], auraSpd: [0, 15, 20, 25], engDmg: 1, engDmgCap: 30, heal3: 1, revive: 10, engReviveCap: 0.4,
                  boost: { hp: { maxhp: 0.2, eng: 0.5 }, range: 0.5 },
                  desc: "自己不打怪，给身边 110 的小弟加伤害和攻速（取最高的，不叠加）。III 档光环里每秒回 1 血，IV 档每 10 秒把刚死的小弟拉回来" },
    poster:     { school: ["summon"], mode: "summon", role: "spawner", curve: "late", name: "裂变海报",   tags: ["summon", "eng"],    cls: "eng", price: 17, scale: 0, dmg: [0, 0, 0, 0],   cd: [8.0, 7.0, 6.0, 5.0], range: 100, seek: 0,
                  cap: [1, 1, 2, 2], mhp: [10, 15, 22, 30], hitCd: [1, 1, 1, 1], hitR: 0, mspeed: 0, taunt: 1.0,
                  child: "shills", every: [6, 5, 5, 4], spawnN: [2, 2, 3, 3], childTier: [1, 1, 1, 2], childLife: [8, 8, 8, 12], regen3: 0.2, engCdCap: 0.4,
                  boost: { hp: { maxhp: 0.3, armor: 1 } },
                  desc: "立在空降点不动，定时生出临时小号（活几秒就走）。III 档临时小号打死怪有 20% 再生一个，IV 档产 II 档小号、活 12 秒" },
    boomer:     { school: ["summon", "blast"], mode: "summon", role: "bomber",  curve: "mid",  name: "炸群小号",   tags: ["summon", "blast"],  cls: "eng", price: 15, scale: 0, dmg: [8, 13, 20, 30], cd: [3.0, 2.7, 2.4, 2.0], range: 100, seek: 0, temp: true,
                  cap: [2, 2, 3, 3], mhp: [3, 4, 5, 6], hitCd: [1, 1, 1, 1], hitR: 12, mspeed: 170, taunt: 1.2, radius: [45, 50, 55, 65], stun: 1, stunElemCap: 50, splitN: 2, splitLife: 6,
                  boost: { dmg: { element: 0.6, eng: 0.3 }, hp: { eng: 0.2 } },
                  desc: "直冲全场最密的怪堆，碰到怪就炸（吃爆炸范围 %）。III 档炸晕 1 秒，IV 档炸完分出 2 个 I 档炸群小号" },
    hunter:     { school: ["summon"], mode: "summon", role: "melee",   curve: "grow", name: "空投猎人",   tags: ["summon", "econ"],   cls: "eng", price: 16, scale: 0, dmg: [4, 6, 9, 14],  cd: [4.0, 3.6, 3.2, 2.8], range: 260, seek: 260,
                  cap: [1, 1, 2, 2], mhp: [9, 13, 18, 25], hitCd: [0.7, 0.7, 0.65, 0.6], hitR: 16, mspeed: 170, taunt: 1.2, killCoin: 1, grab: [0, 120, 120, 120], hearts3: true, double4: 0.1,
                  boost: { dmg: { ranged: 0.4, eng: 0.3 }, hp: { eng: 0.5 }, atkspd: 0.5, speed: 1 },
                  desc: "它打死的怪必掉 1 块钱。II 档起先去捡 120 内地上的钱（算你的，捡钱时不打怪），III 档也捡红包给你回血，IV 档捡钱 10% 翻倍" },
    // 梗图召唤物（2026-12-18）：charger 冲锋（dashLen 冲多远、dashSpd 冲多快、hitCd 两次冲锋之间喘几秒）、barker 扇形吠（hitR 吠多远、arc 扇形弧度、keep 站多远）、spinner 原地转圈（radius 每档半径、hitCd 每下间隔）
    bullrun:    { school: ["summon"], mode: "summon", role: "charger", curve: "mid",  name: "牛来了",     tags: ["summon", "melee"],  cls: "eng", price: 16, scale: 0, dmg: [6, 9, 14, 21], cd: [4.5, 4.0, 3.6, 3.2], range: 260, seek: 300,
                  cap: [1, 1, 2, 2], mhp: [16, 24, 34, 48], hitCd: [1.4, 1.3, 1.2, 1.0], hitR: 20, mspeed: 120, taunt: 0.9, dashLen: 200, dashSpd: 460, knock: 45, stun3: 0.6, stomp: { r: 70, mult: 1.5 },
                  boost: { dmg: { melee: 0.5, eng: 0.4 }, hp: { maxhp: 0.4, armor: 1, eng: 0.5 }, atkspd: 0.5, speed: 1 },
                  desc: "一头牛低头直线冲进怪堆，一路撞飞（冲锋时刀枪不入）。III 档被撞的怪晕 0.6 秒，IV 档冲完原地跺一脚，砸一圈 1.5 倍伤害" },
    daodun:     { school: ["summon"], mode: "summon", role: "melee",   curve: "early", name: "我的刀盾",  tags: ["summon", "melee"],  cls: "eng", price: 14, scale: 0, dmg: [4, 6, 9, 13], cd: [3.5, 3.2, 2.9, 2.6], range: 200, seek: 200,
                  cap: [2, 2, 3, 3], mhp: [18, 26, 36, 50], hitCd: [0.8, 0.75, 0.7, 0.65], hitR: 20, mspeed: 130, taunt: 0.6, shield: 0.4, counter: 0.6,
                  shout: { first: 1.0, every: [7, 6.5, 6, 5], r: 120, sec: 2.5 },
                  boost: { dmg: { melee: 0.5, eng: 0.3 }, hp: { maxhp: 0.5, armor: 2, eng: 0.5 }, armor: 0.5, atkspd: 0.5 },
                  desc: "一团拿菜刀和骑士盾的柴犬毛球（梗：what da dog doin'），举盾少挨 40% 伤害。隔几秒大喊「我的刀盾！」，身边 120 的怪 2.5 秒内全来打它。III 档精英也吃这一嗓子，IV 档盾反：被贴身打一下就还一刀" },
    doge:       { school: ["summon"], mode: "summon", role: "barker",  curve: "mid",  name: "神烦狗",     tags: ["summon", "element"], cls: "eng", price: 16, scale: 0, dmg: [3, 5, 8, 12], cd: [3.0, 2.8, 2.5, 2.2], range: 260, seek: 260,
                  cap: [2, 2, 3, 3], mhp: [9, 13, 18, 25], hitCd: [1.5, 1.4, 1.3, 1.1], hitR: 90, mspeed: 150, taunt: 1.1, keep: 60, arc: 1.4, knock: 25, daze: 0.5, full4: true,
                  boost: { dmg: { element: 0.6, eng: 0.3 }, hp: { eng: 0.4 }, atkspd: 0.5, range: 0.5 },
                  desc: "柴犬站在怪堆边上朝前狂吠（such wow），扇形 90 内的怪都挨打、被吠退。III 档吓呆 0.5 秒，IV 档一圈 360° 都吠" },
    spincat:    { school: ["summon"], mode: "summon", role: "spinner", curve: "late", name: "转圈猫",     tags: ["summon", "element"], cls: "eng", price: 17, scale: 0, dmg: [2, 3, 5, 8], cd: [4.0, 3.6, 3.2, 2.8], range: 260, seek: 300,
                  cap: [1, 2, 2, 3], mhp: [12, 17, 24, 34], hitCd: [0.45, 0.42, 0.38, 0.34], hitR: 0, mspeed: 110, taunt: 1.0, radius: [36, 40, 46, 56], pull3: 40,
                  boost: { dmg: { element: 0.5, eng: 0.4 }, hp: { maxhp: 0.3, eng: 0.4 }, atkspd: 0.6 },
                  desc: "一只猫钻进最密的怪堆原地转圈，每 0.4 秒打身边一圈（吃爆炸范围 %）。III 档把身边的怪往里吸，IV 档转得更大" },
    // 撒币流（docs/流派设计.md 2.14 节）：poor = 每档穷度满时加多少伤害；richPenalty 手里钱超过「10 + 5 × 波次」时伤害打折；knock0 身无分文时每下击退多远
    emptywallet: { school: ["spend"], mode: "swing", curve: "mid", name: "空钱包", tags: ["melee", "econ"], cls: "melee", price: 12, scale: 1.0, dmg: [3, 5, 8, 12], cd: [0.70, 0.65, 0.60, 0.55], range: 60, arc: 0.9, poor: [4, 6, 9, 14], richPenalty: 0.3, knock0: 14, t3: { brokeCrit: 1 }, t4: { wideArc: 1.6 }, desc: "越穷越痛：手里的钱越少伤害越高，身无分文时每下都击退；揣着钱就挥不动" },
    // ---- 第一批近战扩充（2026-12-18，docs/流派设计.md 2.17 节；机器人逐把对比后板砖、强平刀、电驴加强一档）：每把一套自己的打法和招式，t3 / t4 = III 档、IV 档起多出来的效果（core3.js PERK_TEXT 写文字） ----
    vaulthammer: { school: ["hoard"], mode: "slam", curve: "late", name: "金库大锤", tags: ["melee", "econ"], cls: "melee", price: 16, scale: 1.6, dmg: [10, 17, 27, 42], cd: [1.80, 1.70, 1.60, 1.40], range: 90, radius: [45, 50, 55, 60], delay: 0.3, perCoins: [12, 10, 8, 6], coinCap: [10, 18, 28, 45], flaw: { fireSlow: { sec: 0.6, speed: -40 } }, t3: { root: 0.4 }, t4: { ring: { r: 1.7, m: 0.5 } }, desc: "跳起来砸向怪的位置，落点一圈全中；手里钱越多越痛" },
    liqblade:    { school: ["risk"], mode: "thrust", curve: "mid", name: "强平刀", tags: ["melee", "precise"], cls: "melee", price: 14, scale: 1.2, dmg: [6, 10, 16, 25], cd: [0.75, 0.70, 0.65, 0.55], range: 105, width: 8, lowHpDmg: 1, flaw: { selfCost: { every: 5, hp: 1 } }, t3: { execute: 0.1 }, t4: { execReset: 1 }, desc: "一道细长的居合斩，一条线全中；你越残血越痛（空血时 ×2）" },
    kscissors:   { school: ["trader"], mode: "snip", curve: "grow", name: "K 线剪刀", tags: ["melee", "tech"], cls: "melee", price: 12, scale: 1.0, dmg: [3, 5, 8, 13], cd: [0.80, 0.75, 0.70, 0.60], range: 45, arc: 0.45, rerollPct: 1, rerollCap: 80, t3: { snipChain: 1 }, t4: { critSnip: 1 }, desc: "每只怪连剪两下；整局每刷新一次商店伤害 +1%（最多 +80%）" },
    coldbrick:   { mode: "swing", curve: "mid", name: "冷钱包板砖", tags: ["melee"], cls: "melee", price: 13, scale: 1.6, dmg: [11, 18, 29, 46], cd: [1.10, 1.00, 0.90, 0.80], range: 50, arc: 0.5, knock: 45, billiard: 0.5, flaw: { windup: 0.2 }, t3: { bumpRoot: 0.5 }, t4: { wallHit: 1 }, desc: "一下很重，把怪拍飞；飞出去撞到别的怪，那只也挨一半伤害" },
    leverspear:  { school: ["lucky"], mode: "thrust", curve: "late", name: "杠杆长枪", tags: ["melee", "precise"], cls: "melee", price: 13, scale: 1.0, dmg: [3, 5, 8, 13], cd: [0.55, 0.50, 0.45, 0.40], range: 100, width: 10, stack: { per: 0.2, max: 10 }, t3: { stackRange: 1.6 }, t4: { stackBlast: { r: 45, m: 0.6 } }, desc: "连续刺同一只怪每下 +20%（最多 ×3）；换目标就清零" },
    dealerpair:  { mode: "dual", curve: "mid", name: "庄家对敲", tags: ["melee"], cls: "melee", price: 12, scale: 1.5, dmg: [8, 13, 21, 33], cd: [0.85, 0.80, 0.75, 0.65], range: 55, arc: 0.9, sideMult: 0.5, t3: { bothMult: 1.5 }, t4: { pullIn: 30 }, desc: "前后两边同时横扫，背后的怪也打；每边只有一半伤害" },
    leeksickle:  { mode: "spin", curve: "late", name: "割韭菜镰刀", tags: ["melee"], cls: "melee", price: 14, scale: 1.3, dmg: [8, 13, 21, 34], cd: [1.00, 0.95, 0.90, 0.80], range: 70, fullEvery: 3, weak: 0.4, t3: { fullCoin: 1 }, t4: { fullTwice: 1 }, desc: "原地转一整圈，身边的怪全中；每 3 圈只有一圈满伤害，其余只有 40%" },
    scooter:     { school: ["speed"], mode: "ram", curve: "mid", name: "外卖电驴", tags: ["melee"], cls: "melee", price: 13, scale: 1.4, dmg: [7, 12, 19, 30], cd: [0.50, 0.45, 0.40, 0.35], range: 30, knock: 40, t3: { billiard: 0.5 }, t4: { ramInv: 0.3 }, desc: "你自己就是武器：移动时撞到前面的怪，撞飞它；移速越快越痛；站着不动时不出手" },
    // 弹道流（docs/流派设计.md 2.15 节）：bounce 弹射次数、wall 弹墙次数、split 命中时分裂成几颗（数组 = I..IV 档）
    brick:     { school: ["ballistic"], mode: "bullet", curve: "mid", name: "搬砖枪",     tags: ["ranged"], cls: "ranged", price: 14, scale: 0.6, dmg: [4, 6, 9, 13],  cd: [0.75, 0.70, 0.65, 0.60], range: 150, speed: 420, pierce: 0, bounce: [2, 3, 4, 5], desc: "打中后在怪之间弹来弹去；第一下射程只有 150" },
    splitgun:  { school: ["ballistic"], mode: "bullet", curve: "mid", name: "分叉链枪",   tags: ["ranged"], cls: "ranged", price: 15, scale: 0.6, dmg: [5, 7, 10, 15], cd: [0.90, 0.85, 0.80, 0.75], range: 210, speed: 260, pierce: 0, split: [2, 2, 3, 3], desc: "打中就分裂，打进怪堆炸开一片；子弹慢" },
    rebound:   { school: ["ballistic"], mode: "bullet", curve: "mid", name: "K 线反弹枪", tags: ["ranged"], cls: "ranged", price: 13, scale: 0.6, dmg: [4, 6, 8, 12],  cd: [0.70, 0.65, 0.60, 0.55], range: 320, speed: 450, pierce: 0, wall: [2, 2, 3, 4], wallGain: 0.2, desc: "碰墙反弹，每弹一次伤害 +20%；打中第一只就停" },
  },
  // 召唤物（docs/召唤设计.md 第 2、7 节）：cap 常驻上限、tempCap 临时上限；drop 空降秒数；playerDmg 玩家伤害 % 对小弟算几成；mr 小弟半径；invuln 小弟挨一下后几秒不再挨打
  summon: { cap: 30, tempCap: 20, drop: 0.5, dropDist: 70, clusterR: 100, clusterView: 500, idle: [150, 250], retarget: 0.25, sep: 10, invuln: 0.5,
            aggroR: 140, aggroEvery: 0.5, playerDmg: 0.5, mhpEng: 0.5, tankLeash: 80, tankNear: 40, mr: 8,
            hpWave: 1 },   // hpWave：小弟血量跟着怪的伤害倍数一起涨（× (1 + hpWave × (dmgMult − 1))），后期不再一碰就死
  // 瞄准 cluster：只看离玩家最近的 clusterN 只，数 clusterR 内的邻居
  modes: { clusterN: 24, clusterR: 50 },
  // 撒币流：穷度 = 1 − 手里的钱 ÷ (povBase + povWave × 波次)；千金散尽每 sanjinPer 块变一枚大金币、每 sanjinGap 秒射一枚
  spend: { povBase: 10, povWave: 5, sanjinPer: 5, sanjinGap: 0.2, sanjinTrigger: 25, sanjinLate: 0.5, sanjinMax: 40, sanjinMult: 1.5 },   // 千金散尽：怪到 sanjinTrigger 只或过了 sanjinLate 才撒，一次最多 sanjinMax 枚，伤害再 ×sanjinMult
  // 子弹通用规则（弹道流）：穿透每只 × pierceMult；弹射找 bounceR 内的怪、每跳 × bounceMult（连环套利 × chainMult）；分裂 ±splitAng 弧度、× splitMult；
  // 一颗子弹连同分裂出来的最多打 maxHits 次；全场超过 maxBullets 颗就不再分裂；多签每多一颗扇形张开 multiSpread 弧度
  ballistic: { pierceMult: 0.85, bounceR: 120, bounceMult: 0.8, chainMult: 1.1, splitAng: 0.61, splitMult: 0.5, splitLife: 0.4, maxHits: 8, maxBullets: 400, multiSpread: 0.12 },
  // 武器标签套装：同标签武器 2 / 4 / 6 把时分别加 per[0] / per[1] / per[2]
  tagThresholds: [2, 3, 4],   // 2026-12-14 前期凑流派：2/4/6 → 2/3/4（tools/reports/early-build-2026-12-14.md）
  tags: {   // 2026-12-14：套装加成全部 ×2
    melee:   { name: "近战", stat: "armor",   per: [2, 4, 8], set3: { knock: 12 }, set4: { killHeal: 0.1 } },   // 3 把起近战武器命中把怪推开 knock；4 把起近战武器打死怪 killHeal 几率回 1 血（2026-12-18 近战扩充）
    ranged:  { name: "远程", stat: "range",   per: [30, 60, 100] },
    precise: { name: "精准", stat: "crit",    per: [10, 20, 40] },
    tech:    { name: "科技", stat: "atkspd",  per: [10, 20, 40] },
    econ:    { name: "经济", stat: "harvest", per: [6, 12, 20] },
    element: { name: "元素", stat: "element", per: [3, 6, 10] },   // 元素本来就最强，只 ×1.5
    eng:     { name: "工程", stat: "eng",     per: [4, 8, 14] },
    summon:  { name: "召唤", stat: "summon",  per: [20, 40, 70] },   // 4 把起每把召唤武器的小弟上限再 +1（core3.js 召唤）
    blast:   { name: "爆破", stat: "blast",   per: [20, 40, 70] },
  },

  // ---------- 升级：每次升级在波次结束时从 4 个选项里挑 1 个。数值 = 基础值 × 档位倍数（取整，至少等于基础值） ----------
  upgradeMult: [1, 1.6, 2.4, 3.5],
  levelUps: { maxhp: 3, dmg: 5, atkspd: 6, crit: 4, range: 15, armor: 1, dodge: 4, regen: 1, lifesteal: 3, speed: 6, harvest: 4, melee: 2, ranged: 2, element: 2, eng: 2, luck: 15 },
  levelChoices: 4,

  // ---------- 经济 ----------
  economy: {
    coinRate: { per: 0.04, floor: 0.35 },       // 每只怪掉钱的系数 = max(floor, 1 - per·(w-1))：前期照常，后期怪多、掉少
    inflation: { perWave: 1.07, perBuy: 1.015 },   // 通货膨胀：每过一波物价复利涨；每买一件东西再涨
    tierPrice: [1, 1.8, 3.2, 5.5],               // 武器 I..IV 档的价格倍数
    slots: 6,
    floorPool: { bonus: 1 },                    // 波末没捡的金币进待领池（不算利息）；以后每捡 1 块从池里多给 bonus 块，直到池空
  },
  // 12 个流派（docs/流派设计.md）。武器和道具的 school 字段标它属于哪个流派（和武器的套装标签 tags 分开，流派不给套装加成）。
  // stats：这个流派是主流派时，升级选项往这些属性偏；core：三星核心件，到第 9 家店还没见过就在本命位保底出
  schools: {
    scavenge: { name: "拾荒",     stats: ["speed", "harvest"],          core: [] },
    hoard:    { name: "囤币",     stats: ["harvest", "armor"],          core: [] },
    lp:       { name: "做市",     stats: ["armor", "maxhp", "regen"],   core: [] },
    mining:   { name: "挖矿",     stats: ["eng", "harvest"],            core: [] },
    speed:    { name: "飞毛腿",   stats: ["speed", "dodge"],            core: [] },
    lucky:    { name: "彩票",     stats: ["luck", "crit"],              core: [] },
    risk:     { name: "爆仓边缘", stats: ["dmg", "lifesteal", "dodge"], core: [] },
    summon:   { name: "水军",     stats: ["summon", "eng"],             core: ["groupowner", "fanecon"] },
    camp:     { name: "躺平布阵", stats: ["eng", "armor"],              core: [] },
    element:  { name: "情绪元素", stats: ["element", "atkspd"],         core: [] },
    blast:    { name: "连环爆仓", stats: ["dmg", "blast"],              core: [] },
    trader:   { name: "操盘手",   stats: ["luck", "harvest"],           core: [] },
    spend:    { name: "撒币",     stats: ["dmg", "atkspd"],             core: ["credit", "sanjin", "rebate"] },
    ballistic: { name: "弹道",   stats: ["ranged", "atkspd"],          core: ["arbchain", "multisig", "matryo"] },
    xp:       { name: "知识付费", stats: ["dmg", "atkspd"],             core: ["dimred"] },   // 经验流派：多升级、每次升级更值钱
  },
  shop: {
    offers: 4,
    weaponChance: 0.4,
    rerollBase: 2,            // 刷新价 = (rerollBase + 已刷新次数) × 物价指数
    levelRerollBase: 1,
    sellFrac: 0.4,
    discountFloor: 0.5,       // 优惠券叠满最多打 5 折
    // 稀有度：从 from 波起，每波 +step，最多 cap；幸运按 1 + 幸运/luckDiv 放大
    tierOdds: { 2: { from: 3, step: 0.07, cap: 0.45 }, 3: { from: 6, step: 0.035, cap: 0.25 }, 4: { from: 10, step: 0.015, cap: 0.10 } },
    luckDiv: 200,
    crateBump: 0.25,          // 空投箱比商店高一档的几率
    // 按权重抽（docs/武器系统设计.md 6.1–6.2、docs/流派设计.md 核心方向 C–E）
    // 武器权重 = 冷门 × 波次 × (1 + 角色 + 幸运系数 × (同名 + 同标签))；道具权重 = 波次 × (1 + 角色 + 幸运系数 × 同流派)
    // 角色：带角色 pool.like 的标签、或属于角色前期主流派 sig → likeBonus（道具 itemLike）；同流派：手里同流派的武器和道具每件 itemSchool，最多 itemSchoolCap
    pick: {
      likeBonus: 0.8, dislikeMult: 0.35, sameBonus: 0.6, sameCap: 2, twinBonus: 1.5,
      tagBonus: 0.12, tagPerCap: 3, tagCap: 1.2, itemLike: 0.8, itemSchool: 0.25, itemSchoolCap: 1.5,
      luckMin: 0.5, luckMax: 2.5, alignP: 0.35,
      pWOpen: [0.5, 0.4], pWOpenUntil: 3, pWMerge: 0.25, pWMaxed: 0.05,
      wave: { early: [1.25, 1.0, 0.7], mid: [0.9, 1.15, 0.95], late: [0.65, 1.0, 1.25], grow: [1.2, 1.0, 0.6], flat: [1, 1, 1] },
      waveBands: [5, 12],
      // 阶段：从第 from 波起，角色偏好 × like、同流派 × tag、三四星几率 × high
      phase: [[1, { like: 1.5, tag: 1.0, high: 1 }], [5, { like: 1.0, tag: 1.5, high: 1 }], [14, { like: 0.7, tag: 1.0, high: 1.5 }]],
      // 本命位：第 1–until 家店第 1 格只出主流派；到 backupUntil 为止整家店没有流派货时第 1 格变本命位；coreAt 这几家店保底出主流派三星核心件
      sig: { until: 5, backupUntil: 13, coreAt: [9, 10] },
      // 升级选项权重 = 1 + pref × [角色偏向属性] + school × [主流派属性或主武器类别]；flatFrom 波起只留流派那项
      level: { pref: 2, school: 1.5, flatFrom: 14 },
      // 道具格先按阶段抽类别（数值 / 混合 / 机制），再在类别里按权重抽；一家店最多 mechMax 件机制；三星唯一从第 uniqueFrom[3] 波起、四星唯一从第 uniqueFrom[4] 波起；
      // 第 mechBy 家店之前一定见过一件主流派的机制道具（本命位兜底）；空投箱机制 +crateMech
      kinds: [[1, [0.5, 0.3, 0.2]], [5, [0.3, 0.35, 0.35]], [14, [0.4, 0.3, 0.3]]], mechMax: 2, uniqueFrom: { 3: 3, 4: 8 }, mechBy: 3, crateMech: 0.1,
    },
    // 暴富武器出现率（每次进货/刷新判一次，出现就占最后一格）= base × 资产系数 × 刷新系数 × 幸运系数 × 关卡系数，最多 cap
    rich: {
      base: 0.25, cap: 0.9,
      asset: { from: 150, perDecade: 0.5 },          // 手里的钱（含待领池）到 from 起计入，每多一个数量级 +50%
      reroll: { per: 0.05, max: 1.0 },               // 本局每刷新 1 次 +5%，最多 +100%
      luck: { mid: [[1, 80], [6, 50], [11, 20]], span: 30, floor: 0.02 },   // 幸运到 mid 时系数 0.5，mid±span 之间平滑过渡；最低 floor（前期也不是完全没有）
      wave: { from: 15, mult: 2 },                   // 第 15 波起翻倍
      guarantee: 18,                                 // 第 18 波起每次逛商店至少出现 1 次
      sceneBase: 0.15,                               // 暴富场景用同一套系数，只是基础概率不同；出现就占倒数第二格；没有保底
      tierFrom: [7, 12],                             // 暴富武器从第 7 波起出 II 档、第 12 波起出 III 档（价格按档位倍数）
      pick: [[1, { baofu_car: 6, baofu_yacht: 3, baofu_market: 1 }], [6, { baofu_car: 4, baofu_yacht: 4, baofu_market: 2 }], [11, { baofu_car: 2, baofu_yacht: 4, baofu_market: 4 }]],
    },
  },

  // ---------- 暴富场景（商业化演示）：买下后从下一波起把战场换成别的地方，持续 waves 波；再买一个就替换掉 ----------
  // mods 在场景期间直接加属性；herd = 动物群每 every 秒横穿一次战场：带子宽 band，dur 秒跑完，撞到的怪掉 dmg × 最大血（首领按 bossDmg）并被推开 push，玩家在带子里移速 × slow
  scenes: {
    enabled: true,            // 总开关：false 时商店不出现暴富场景
    // 场景玩法（都用场景自己的随机数流，不影响出怪和掉落）：
    //   cashRain：每波 n[0]..n[1] 次钱雨，在场内随机一处撒 piles 堆钱，共 coins + perWave × 波次 个，散在半径 r 里
    //   herd：动物群每 every 秒横穿（ev = 前端事件名），撞到的怪掉 dmg × 最大血（首领 bossDmg）、被推开 push、冻住 freeze 秒；你在带子里移速 × slow
    //   water：场地最外 edge 像素是水，怪在水里移速 × slow；champagne：每 every 秒以你为圆心推开 r 内的怪 push 像素（不伤）
    //   slot：每杀一只怪转一次老虎机：coin 几率多掉 1 币、heal 几率回 1 血、jackpot 几率掉 jackpotCoins 币
    //   hongbao：每波往场里扔 n 个红包；cheer：window 秒内杀 kills 只 → sec 秒攻速 +atkspd
    //   meteor：每 every 秒在怪最多的地方附近落一颗，提前 delay 秒预警，半径 r 内的怪掉 dmg × 最大血（首领 bossDmg），不伤你
    //   bell：每波开场和之后每 every 秒敲钟，全场怪定住 sec 秒（首领 bossSec）
    //   knock：场景推怪（香槟、动物群、雪崩）的距离倍数（低重力、雪地打滑）；以后武器击退也乘它
    villa:  { name: "暴富·别墅派对",   price: 55, waves: 3, mods: { harvest: 10, luck: 20, speed: -10 },
              cashRain: { n: [2, 3], coins: 4, perWave: 0.8, piles: 6, r: 50 },
              desc: "战场变成私人别墅泳池派对：每波收获 +10、幸运 +20，宾客每波撒 2–3 次钱雨；人太多，移速 -10%" },
    safari: { name: "暴富·草原大迁徙", price: 55, waves: 3, mods: {},
              herd: { every: 6, dur: 2.5, band: 120, dmg: 0.3, bossDmg: 0.05, push: 70, slow: 0.5, ev: "herd" },
              desc: "包机去看动物大迁徙：每 6 秒一大群角马横穿战场，撞到的怪掉 30% 血；你被挡住时移速减半" },
    yacht:  { name: "暴富·游艇派对",   price: 55, waves: 3, mods: {},
              water: { edge: 60, slow: 0.6 }, champagne: { every: 8, r: 140, push: 90 },
              desc: "包下一艘游艇开派对：场地外圈是海，怪在水里移速 -40%；每 8 秒开一瓶香槟，把你身边的怪全喷开" },
    casino: { name: "暴富·私人赌场",   price: 55, waves: 3, mods: {},
              slot: { coin: 0.08, heal: 0.02, jackpot: 0.005, jackpotCoins: 5 },
              desc: "包下整间赌场：每杀一只怪转一次老虎机，8% 多掉 1 币、2% 回 1 血、0.5% 中 777 大奖掉 5 币" },
    concert:{ name: "暴富·包场演唱会", price: 55, waves: 3, mods: {},
              hongbao: { n: 2 }, cheer: { kills: 10, window: 3, sec: 3, atkspd: 15 },
              desc: "把体育馆包下来开演唱会：粉丝每波往场里扔 2 个红包；3 秒内连杀 10 只全场欢呼，3 秒内攻速 +15%" },
    moon:   { name: "暴富·登月",       price: 55, waves: 3, mods: {}, knock: 1.8,
              meteor: { every: 10, delay: 1, r: 90, dmg: 0.4, bossDmg: 0.05 },
              desc: "坐私人火箭上月球：低重力，怪被推得更远；每 10 秒落一颗陨石，砸到的怪掉 40% 血，不伤你" },
    exchange:{ name: "暴富·交易所敲钟", price: 55, waves: 3, mods: { harvest: 5 },
              bell: { every: 12, sec: 1.5, bossSec: 0.5 },
              desc: "包下交易所亲手敲钟：每波开场和之后每 12 秒敲一次，全场怪定住 1.5 秒（首领 0.5 秒）；每波收获 +5" },
    ski:    { name: "暴富·雪山度假村", price: 55, waves: 3, mods: {}, knock: 1.5,
              herd: { every: 12, dur: 2.5, band: 100, dmg: 0.25, bossDmg: 0.05, push: 70, slow: 0.5, freeze: 1, ev: "avalanche" },
              desc: "包下整座雪山：每 12 秒一场雪崩横扫战场，卷到的怪掉 25% 血、冻住 1 秒；雪地打滑，怪被推得更远" },
  },

  // ---------- 道具：tier 1 普通 / 2 稀有 / 3 史诗 / 4 传奇；mods 直接加属性；fx 是特殊效果；max 是限购数量 ----------
  // 道具：kind 数值 stat / 混合 hybrid（有条件或会成长）/ 机制 mech（改规则）；unique 唯一（拿过后商店和空投箱都不再出）；max 限购 n 件（docs/流派设计.md 第 10 节）
  items: {
    // 普通
    sharp:   { kind: "stat", curve: "flat", tier: 1, name: "钻石手",       price: 9,  mods: { dmg: 6 } },
    spring:  { kind: "stat", curve: "flat", tier: 1, name: "能量饮料",     price: 8,  mods: { atkspd: 8 } },
    vital:   { kind: "stat", curve: "flat", tier: 1, name: "足浴套餐",     price: 7,  mods: { maxhp: 4 } },
    medkit:  { kind: "stat", curve: "early", tier: 1, name: "撸猫",         price: 7,  mods: { regen: 3 } },
    boots:   { kind: "stat", curve: "flat", tier: 1, name: "新球鞋",       price: 6,  mods: { speed: 6 } },
    magnet:  { kind: "stat", curve: "flat", tier: 1, name: "吸金磁铁",     price: 4,  mods: { pickup: 40 } },
    plating: { kind: "stat", curve: "flat", tier: 1, name: "止损单",       price: 7,  mods: { armor: 1 } },
    lucky:   { kind: "stat", school: ["lucky"], curve: "flat", tier: 1, name: "内线消息",     price: 6,  mods: { luck: 15, armor: -1 } },
    piggy:   { kind: "hybrid", school: ["hoard"], curve: "grow", tier: 1, name: "存钱罐",       price: 6,  mods: { harvest: 3 }, fx: { perWave: { harvest: 1 }, sellMinus: 0.1 } },
    scope:   { kind: "stat", curve: "flat", tier: 1, name: "望远镜",       price: 8,  mods: { range: 15 } },
    dice:    { kind: "stat", curve: "flat", tier: 1, name: "骰子",         price: 8,  mods: { crit: 4 } },
    bull:    { kind: "stat", curve: "early", tier: 1, name: "牛市手套",     price: 9,  mods: { melee: 2 } },
    bear:    { kind: "stat", curve: "early", tier: 1, name: "熊市瞄具",     price: 12, mods: { ranged: 2 } },
    wrench:  { kind: "stat", curve: "flat", tier: 1, name: "工具箱",       price: 7,  mods: { eng: 2 } },
    lighter: { kind: "hybrid", school: ["element"], curve: "late", tier: 1, name: "打火机",       price: 8,  mods: { element: 1 }, fx: { byWave: { element: 0.25 }, selfBurn: 0.02 } },
    coffee:  { kind: "stat", curve: "flat", tier: 1, name: "冰美式",       price: 10, mods: { atkspd: 12, maxhp: -2 } },
    // 稀有
    glass:   { kind: "stat", school: ["risk"], curve: "early", tier: 2, name: "10 倍杠杆",    price: 16, mods: { dmg: 20, maxhp: -4 } },
    leech:   { kind: "stat", school: ["risk"], curve: "flat", tier: 2, name: "吸血鬼口罩",   price: 18, mods: { lifesteal: 6, regen: -2 } },
    slide:   { kind: "stat", curve: "flat", tier: 2, name: "滑跪护膝",     price: 13, mods: { dodge: 9, armor: -1 } },
    hongbao: { kind: "mech", school: ["scavenge"], curve: "flat", tier: 2, name: "红包雨",       price: 13, fx: { dropHeal: 0.05, heartHeal: 1, heartLife: 5 } },
    kettle:  { kind: "hybrid", school: ["lp"], curve: "flat", tier: 1, name: "养生壶",       price: 6,  mods: { regen: 2 }, fx: { heartHeal: 3 } },
    cactus:  { kind: "hybrid", school: ["lp"], curve: "flat", tier: 2, name: "仙人掌",       price: 15, mods: { armor: 2 }, fx: { thorns: 6 } },
    turret:  { kind: "mech", school: ["camp"], curve: "early", tier: 2, name: "自动交易机器人", price: 20, mods: { eng: 1 }, fx: { turret: 1 } },
    mine:    { kind: "mech", school: ["camp", "blast"], curve: "early", tier: 2, name: "埋雷",         price: 18, mods: { eng: 1 }, fx: { mine: 1, selfMine: 1 } },
    still:   { kind: "hybrid", school: ["camp"], curve: "flat", tier: 2, name: "躺平",         price: 16, fx: { still: { dmg: 25, atkspd: 15 }, moving: { dmg: -15 } } },
    surf:    { kind: "hybrid", school: ["speed"], curve: "flat", tier: 2, name: "冲浪板",       price: 15, fx: { moving: { speed: 10, dodge: 5 }, still: { dodge: -10 } } },
    fomo:    { kind: "hybrid", school: ["risk"], curve: "grow", tier: 2, name: "FOMO 情绪",    price: 18, fx: { perWave: { dmg: 3, maxhp: -1 } } },
    coupon:  { kind: "mech", school: ["trader"], curve: "grow", tier: 2, name: "优惠券",       price: 14, max: 3, fx: { discount: 8, sellCap: 0.2 } },
    deposit: { kind: "hybrid", school: ["hoard"], curve: "grow", tier: 2, name: "定期存款",     price: 16, fx: { interest: { per: 8, cap: 12 }, sellCap: 0.2 } },
    // 史诗
    nuke:    { kind: "mech", school: ["blast"], curve: "late", tier: 3, name: "一键清仓",     price: 35, fx: { killBoom: { chance: 0.08, dmg: 2, waveDmg: 2, r: 50 }, selfBoom: 1 } },
    whale:   { kind: "stat", school: ["lp"], curve: "flat", tier: 3, name: "巨鲸",         price: 32, mods: { maxhp: 10, armor: 3, speed: -10 } },
    minimal: { kind: "mech", curve: "flat", tier: 3, name: "极简主义",     price: 30, unique: true, fx: { emptySlot: { dmg: 15, atkspd: 10 } } },
    allin:   { kind: "stat", school: ["risk"], curve: "early", tier: 3, name: "梭哈",         price: 34, mods: { dmg: 40, armor: -3, dodge: -5 } },
    bubble:  { kind: "mech", school: ["hoard"], curve: "grow", tier: 3, name: "泡沫",         price: 28, max: 2, fx: { spawn: 20, coinBoost: 50 } },
    hedge:   { kind: "hybrid", curve: "late", tier: 3, name: "对冲",         price: 32, fx: { perTag: [["melee", "armor", 1], ["ranged", "range", 10]] } },
    fullpos: { kind: "hybrid", curve: "early", tier: 3, name: "满仓",         price: 30, fx: { fullHp: { dmg: 30 } } },
    // 传奇
    diamond: { kind: "hybrid", school: ["risk"], curve: "mid", tier: 4, name: "钻石底",       price: 55, unique: true, mods: { regen: -5 }, fx: { lowHp: { dmg: 50, atkspd: 30, lifesteal: 10 } } },
    printer: { kind: "hybrid", school: ["hoard"], curve: "grow", tier: 4, name: "印钞机",       price: 50, unique: true, mods: { harvest: 15 }, fx: { perWave: { harvest: 2 }, inflate: 1.05 } },
    golden:  { kind: "stat", curve: "flat", tier: 4, name: "金色传说卡",   price: 85, unique: true, fx: { noTier1: 1 }, mods: { dmg: 15, atkspd: 15, crit: 10, speed: 10, maxhp: 10 } },
    fork:    { kind: "mech", curve: "late", tier: 4, name: "硬分叉",       price: 55, unique: true, fx: { slots: 1 } },
    // 撒币流道具（docs/流派设计.md 2.14 节）
    rebate:   { school: ["spend"], kind: "hybrid", curve: "early", tier: 2, name: "消费返利", price: 18, fx: { rebate: { per: 10, pct: 2, max: 20 }, noInterest: 1 } },   // 2026-12-16 消费返利上限 30 → 20（撒币在默认机器人赢局里占 68%，见 midgame-retune-v2 报告第 5 节）
    cashrain: { school: ["spend"], kind: "mech", curve: "mid", tier: 2, name: "撒钱雨",   price: 20, fx: { bigBoom: { mult: 0.5, r: 50 } } },
    credit:   { school: ["spend"], kind: "mech", curve: "mid", tier: 3, name: "信用卡",   price: 28, unique: true, fx: { credit: { limit: 30, rate: 0.2 } } },
    chop:     { school: ["spend"], kind: "stat", curve: "early", tier: 1, name: "剁手",     price: 9,  mods: { dmg: 5, atkspd: 5 }, fx: { priceUp: 5 } },
    yolo:     { school: ["spend"], kind: "hybrid", curve: "mid", tier: 3, name: "及时行乐", price: 30, fx: { yolo: { under: 10, crit: 15, speed: 10, over: 30, dmg: -15 } } },
    sanjin:   { school: ["spend"], kind: "mech", curve: "late", tier: 4, name: "千金散尽", price: 50, unique: true, fx: { sanjin: 1 } },
    // 弹道流道具（docs/流派设计.md 2.15 节）：只对子弹武器生效（跨链路由另管炮台）
    pierceup: { school: ["ballistic"], kind: "hybrid", curve: "mid", tier: 2, name: "穿仓",     price: 20, fx: { pierce: 1, bulletDmg: -10 } },
    hopper:   { school: ["ballistic"], kind: "mech", curve: "mid", tier: 2, name: "跳单",     price: 22, mods: { atkspd: -8 }, fx: { bounce: 1 } },
    matryo:   { school: ["ballistic"], kind: "mech", curve: "mid", tier: 3, name: "套娃",     price: 32, fx: { splitKill: 1, bulletRange: -15 } },
    fence:    { school: ["ballistic"], kind: "mech", curve: "mid", tier: 2, name: "墙头草",   price: 18, fx: { wall: 1, bulletSpeed: -15 } },
    multisig: { school: ["ballistic"], kind: "hybrid", curve: "mid", tier: 3, name: "多签",     price: 34, fx: { multishot: 1, bulletDmg: -25 } },
    router:   { school: ["ballistic", "camp"], kind: "mech", curve: "mid", tier: 2, name: "跨链路由", price: 20, fx: { turretBallistic: 1, turretDmg: -10 } },
    arbchain: { school: ["ballistic"], kind: "mech", curve: "late", tier: 4, name: "连环套利", price: 52, unique: true, fx: { bounce: 2, bounceNoDecay: 1, noPierce: 1 } },
    // 机制型道具（docs/角色/机制型角色设计.md 第 4 节）：造成的都是机制伤害——不吃武器伤害 %、不吃暴击，只吃「手续费上调」这类机制加成。
    // pickCoin / pickHeart / pickCrate：捡到币 / 红包 / 空投箱时触发 { kind: zap 电一只随机怪 | blast 以你为中心炸一圈 | strike 延迟轰炸 | reload 武器装好, chance, dmg, scale: { 属性: 比例 }, r, knock, delay }
    // onHeal：每回 per 点血（满血溢出也算）电一只随机怪；own：只有这个角色能刷到
    alert:    { kind: "mech", school: ["lucky"], curve: "grow", tier: 1, name: "到账提醒",   price: 10, fx: { pickCoin: { kind: "zap", chance: 0.15, dmg: 1, scale: { luck: 0.2 } } } },
    firecracker: { kind: "mech", school: ["blast"], curve: "mid", tier: 2, name: "红包鞭炮", price: 18, fx: { pickHeart: { kind: "blast", dmg: 4, scale: { maxhp: 0.25 }, r: 80 }, heartHealPct: -50 } },
    goji:     { kind: "mech", school: ["lp"], curve: "mid", tier: 2, name: "枸杞保温杯", price: 18, mods: { speed: -3 }, fx: { onHeal: { per: 3, dmg: 2, scale: { maxhp: 0.05 } } } },
    airnav:   { kind: "mech", school: ["camp"], curve: "mid", tier: 2, name: "空投导航",   price: 16, fx: { pickCrate: { kind: "strike", dmg: 8, scale: { eng: 1 }, r: 70, delay: 1 } } },
    feeup:    { kind: "hybrid", curve: "mid", tier: 3, name: "手续费上调", price: 30, mods: { dmg: -10 }, fx: { mechDmg: 25 } },
    pigplus:  { kind: "mech", own: "piggy", curve: "mid", tier: 3, name: "扑满扩容",   price: 32, unique: true, fx: { piggyCap: 10, piggyMult: 0.5, piggyFrac: 0.1 } },
    installment: { kind: "mech", own: "piggy", curve: "mid", tier: 2, name: "储蓄罐分期", price: 20, max: 1, fx: { piggyExtra: 1, piggyCap: -5 } },

    // 经验流派「知识付费」（docs/流派设计.md 2.16 节）：经验 % 只从道具来，不进升级选项
    club:     { kind: "hybrid", school: ["xp"], curve: "early", tier: 1, name: "付费社群",   price: 8,  mods: { xp: 35 }, fx: { waveFee: 1 } },
    allnight: { kind: "stat",   school: ["xp"], curve: "flat",  tier: 1, name: "熬夜复盘",   price: 7,  mods: { xp: 40, regen: -2 } },
    crash:    { kind: "hybrid", school: ["xp"], curve: "early", tier: 2, name: "速成班",     price: 14, mods: { xp: 100 }, fx: { xpLate: { at: 10, xp: -125 } } },
    tenure:   { kind: "hybrid", school: ["xp"], curve: "grow",  tier: 2, name: "从业年限",   price: 18, fx: { perLevel: { dmg: 1 }, noLvHp: 1 } },
    tuition:  { kind: "mech",   school: ["xp"], curve: "mid",   tier: 2, name: "交学费",     price: 15, unique: true, fx: { poolToXp: 1 } },
    research: { kind: "mech",   school: ["xp"], curve: "flat",  tier: 2, name: "多看几家研报", price: 16, max: 2, mods: { xp: -10 }, fx: { lvChoices: 1 } },
    // 水军（召唤）道具（docs/流派设计.md 2.8 节；粉丝经济是 2026-12-18 新加的）：主角的暴击、吸血平时对小弟无效，伤害 % 只算一半
    buyfans:  { kind: "mech",   school: ["summon"], curve: "mid", tier: 2, name: "买粉",     price: 20, fx: { minionCap: 1, minionDeathCoin: 1 } },
    groupowner: { kind: "hybrid", school: ["summon"], curve: "mid", tier: 3, name: "群主",   price: 32, mods: { summon: 40 }, fx: { nonSummonDmg: -30 } },
    fanecon:  { kind: "mech",   school: ["summon"], curve: "late", tier: 3, name: "粉丝经济", price: 30, unique: true, fx: { minionCrit: 1, minionLs: 1, nonSummonDmg: -20 } },
    dimred:   { kind: "hybrid", school: ["xp"], curve: "mid",   tier: 3, name: "降维打击",   price: 30, fx: { levelLead: { dmg: 4 } } },
  },
  // 消耗品：打怪掉在地上，走过去捡。红包回血；空投箱在波次结束时开出一件道具（收下或回收换钱）
  // 机制伤害（docs/角色/机制型角色设计.md M7）：除了「手续费上调」，还跟着怪的血量曲线长——每下伤害 × hpMult(波次)^waveExp（第 1 波 = 1）。
  // 设计文档的数字是按不长算的，但本作武器伤害后期会长到几十倍，不跟着长机制伤害第 8 波以后就只剩个位数 %（2026-12-17 测算）。
  mechDmg: { waveExp: 1.0 },
  consumables: {
    hongbao: { name: "红包",   heal: 3, healPct: 0.05, life: 8, base: 0.01, waveMax: 8, desc: "回 3 + 5% 最大生命；每波最多掉 8 个" },
    crate:   { name: "空投箱", base: 0.004, elite: 1, boss: 2, recycle: 0.5, waveMax: 3, desc: "精英必掉 1 个、首领必掉 2 个，普通怪 0.4%；波次结束时开出一件道具；每波最多 3 个（首领的不算）" },
    // 幸运让空投箱和红包掉得更多，但越堆越不值钱：加成 = max × 幸运 / (幸运 + half)。幸运 40 → +43%，80 → +75%，160 → +100%，400 → +125%，永远到不了 +150%
    // （红包吃一半）。以前是直线：幸运 100 → 箱子 ×2，幸运 300 → ×4
    luckCurve: { max: 1.5, half: 80 },
  },
  turret: { range: 210, cd: 1.1, dmg: 4, perEng: 1.5, speed: 450, edge: 60, gap: 150, drop: 0.5 },   // 炮台每波在全场随机点位空降（离场边 ≥ edge、彼此 ≥ gap），落地前 drop 秒不开火；不跟着人走（docs/召唤设计.md 第 8 节）
  mine: { every: 6, max: 12, trigger: 8, r: 45, dmg: 10, perEng: 3 },

  // ---------- 角色 ----------
  chars: {
    rookie:  { pool: {}, sig: ["mix"], lvPref: ["dmg", "atkspd"], curve: "flat", name: "HODL Kid",  weapon: "pistol", extra: ["pistol"],    desc: "均衡，开局两把小手枪；生命 +3，伤害 +10%，升级时多一个选项。", mods: { maxhp: 3, dmg: 10 }, lvChoices: 5 },
    gunner:  { pool: { like: ["precise", "ranged"], dislike: ["melee"] }, sig: ["precise", "risk"], lvPref: ["crit", "dmg", "ranged"], curve: "late", name: "梭哈 Kid", weapon: "sniper", extra: ["sniper"],    desc: "开局两把狙击；范围 +30，生命 +2；越往后越敢梭：伤害 % +1.5 × 当前波次（第 10 波 +15%，第 20 波 +30%）。", mods: { range: 30, maxhp: 2 }, fx: { byWave: { dmg: 1.5 } } },
    scout:   { pool: { like: ["melee", "tech"] }, sig: ["speed"], lvPref: ["speed", "melee", "dodge"], curve: "early", name: "外卖 Kid", weapon: "boomerang", extra: ["boomerang"], desc: "开局两把回旋镖；移速 +20%，拾取 +50%，近战伤害 +3，生命 +3，护甲 +1。前期跑得快、扛得住。", mods: { speed: 20, pickup: 50, melee: 3, maxhp: 3, armor: 1 } },
    banker:  { pool: { like: ["econ"] }, sig: ["element", "hoard"], lvPref: ["element", "harvest"], curve: "late", name: "HODL Kid", weapon: "coin", extra: ["coin"],      desc: "开局两把撒币枪和一张定期存款；开局多 10 币，攻速 -10%；收获 +0.6 × 当前波次（第 10 波 +6，第 20 波 +12）。拿得越久越有钱。", mods: { coins: 10, atkspd: -10 }, item: "deposit", fx: { byWave: { harvest: 0.6 } } },
    tank:    { pool: { like: ["eng", "melee"], dislike: ["precise"] }, sig: ["mining", "camp"], lvPref: ["eng", "armor"], curve: "late", name: "工地 Kid", weapon: "wrench", extra: ["wrench"],    desc: "开局两把扳手和一台交易机器人；护甲 +3，生命 +8，移速 -15%。", mods: { armor: 3, maxhp: 8, speed: -15, eng: 2 }, item: "turret" },
    twin:    { pool: { like: ["ranged", "tech"], dislike: ["eng"] }, sig: ["same", "trader"], lvPref: ["ranged", "atkspd"], curve: "early", name: "双开 Kid", weapon: "pistol",    desc: "开局两把小手枪；远程伤害 +1，攻速 +10%。", mods: { ranged: 1, atkspd: 10 }, extra: ["pistol"] },
    gambler: { pool: { like: ["element"], dislike: ["econ"] }, sig: ["lucky", "element"], lvPref: ["luck", "element"], curve: "late", name: "割不完",  weapon: "flame", extra: ["flame"],     desc: "开局两把情绪喷枪；幸运 +20，生命 -4；每家店第一次刷新免费。", mods: { luck: 20, maxhp: -4 }, free_reroll: 1 },
    // 第二批角色（docs/角色设计.md 第 3 节；id 和前端造型一致）。stars = 难度；unlock 没写 = 开局可用；starts = 开局三选一（新武器做好前只列已有的）；
    // special = 角色专属规则：slots 武器槽数、weaponMult 所有武器伤害倍数、tagThresholds 套装门槛、shopWeapons "close" 商店只出近身武器、meleeHeal 近身命中回 1 血几率、
    //   critToDmg 暴击换伤害 %（暴击率归零）、hpLock { hp 锁定最大生命, perHp 多出来的每点换伤害 % }、marginCall { frac, min, hp } 每波一次花钱免死、
    //   sellFrac 卖出比例、priceMult 价格倍数、mergeRebate 合成返现、heat { every 秒叠 1 层, max, dmg/speed 每层 %, coin 波末每层打赏 }
    diversify: { pool: {}, sig: ["top2"], lvPref: [], curve: "flat", stars: 1, name: "分散投资 Kid", weapon: "pistol", extra: ["pistol"], starts: ["pistol", "boomerang", "coin"], mods: {},
                 special: { slots: 8, weaponMult: 0.85, tagThresholds: [2, 3, 4] },
                 rule: "8 个武器槽，每把弱一点，套装更好凑", desc: "什么都买一点，什么都没赚到：武器槽 8 个；每把武器伤害 -15%；标签套装门槛和大家一样是 2/3/4 把。" },
    ground:    { pool: { like: ["melee"] }, sig: ["scavenge", "risk"], lvPref: ["melee", "armor"], curve: "early", stars: 1, name: "地推 Kid", weapon: "keyboard", extra: ["keyboard"], starts: ["keyboard", "wrench", "horn"], mods: { melee: 2, armor: 1, maxhp: 4 },
                 special: { shopWeapons: "close", meleeHeal: 0.03 }, noStats: ["ranged"],
                 rule: "只用近身武器，近战回血", desc: "线下扫楼发传单，靠腿和嗓门：商店只出近身武器；近战伤害 +2、护甲 +1、生命 +4；近身武器命中时 3% 几率回 1 血；商店和升级不出纯远程伤害。" },
    quant:     { pool: { like: ["precise", "tech"] }, sig: ["trader", "precise"], lvPref: ["dmg", "atkspd"], curve: "flat", stars: 2, name: "量化 Kid", weapon: "drone", extra: ["drone"], starts: ["drone", "laser", "sniper"], mods: { atkspd: 10, dodge: -5 },
                 special: { critToDmg: 1.5 }, unlock: { desc: "任意角色一局里暴击率到 40%", stat: "crit", min: 40 },
                 rule: "没有暴击，暴击全换成伤害", desc: "只信模型不信运气：暴击率永远是 0，得到的暴击每 1 点换 1.5% 伤害；攻速 +10%，闪避 -5。" },
    futures:   { pool: { like: ["ranged"] }, sig: ["risk"], lvPref: ["dmg", "dodge", "lifesteal"], curve: "mid", stars: 3, name: "合约 Kid", weapon: "shotgun", extra: ["shotgun"], starts: ["shotgun", "pistol", "laser"], mods: { dmg: 30 },
                 special: { hpLock: { hp: 8, perHp: 2 }, marginCall: { frac: 0.4, min: 10, hp: 3 } }, unlock: { desc: "任意角色通关第 15 波", wave: 15 },
                 rule: "生命锁 8，致命伤花钱保命", desc: "开了 100 倍忘了止损：最大生命锁在 8，加最大生命的东西改成每点 +2% 伤害；伤害 +30%；每波第一次受到致命伤时花掉手里 40% 的钱（至少 10 块）回到 3 血，钱不够就爆仓。" },
    bagholder: { pool: { like: ["econ"] }, sig: ["trader"], lvPref: ["luck", "harvest"], curve: "flat", stars: 1, name: "接盘侠 Kid", weapon: "pistol", extra: ["pistol"], starts: ["pistol", "wrench", "keyboard"], mods: {},
                 special: { sellFrac: 1, priceMult: 1.08, mergeRebate: 5 },
                 rule: "卖武器全额退钱", desc: "永远在高位接盘，但永远舍得卖：卖武器按原价全额退钱；买东西贵 8%；每次合成返 5 块手续费。" },
    streamer:  { pool: { like: ["precise", "ranged"] }, sig: ["speed", "precise"], lvPref: ["dodge", "speed"], curve: "mid", stars: 2, name: "直播 Kid", weapon: "pistol", extra: ["pistol"], starts: ["pistol", "sniper", "laser"], mods: { dodge: 5 },
                 special: { heat: { every: 4, max: 15, dmg: 3, speed: 2, coin: 1 } }, unlock: { desc: "任意角色一整波不受伤", noHitWave: true },
                 rule: "不挨打就叠热度", desc: "开播就翻车：不受伤每 4 秒 +1 层热度（最多 15 层），每层伤害 +3%、移速 +2%，波末每层打赏 1 块；被打中掉一半热度；闪避 +5。" },
    zen:       { pool: { like: ["eng"] }, sig: ["camp"], lvPref: ["eng", "armor", "regen"], curve: "mid", stars: 2, name: "佛系 Kid", weapon: "drone", extra: ["drone"], starts: ["drone", "sniper", "laser"], mods: { speed: -10, pickup: 150 },
                 fx: { still: { dmg: 35, atkspd: 20, regen: 4 }, moving: { dmg: -20 } }, unlock: { desc: "带着道具「躺平」通关第 10 波", item: "still", wave: 10 },
                 rule: "站着变强，走着变弱", desc: "买了就不看，一年后再说：站着不动时伤害 +35%、攻速 +20%、每秒回约 0.5 血；走动时伤害 -20%；移速 -10%，拾取范围 +150%。" },
    // 撒币流核心角色（docs/流派设计.md 2.14 节）。special：poverty 穷度满时加的伤害 % / 攻速 %；splurge 上一家店每花 1 块这一波伤害 +per%（最多 max）；noInterest 没利息；moonlight 波末钱掉这个比例
    spender:   { pool: { like: ["econ"] }, sig: ["spend"], lvPref: ["dmg", "atkspd", "ranged"], curve: "early", stars: 2, name: "散财 Kid", weapon: "coin", extra: ["coin"], starts: ["coin", "emptywallet", "shotgun"], mods: { maxhp: 3 },
                 special: { poverty: { dmg: 40, atkspd: 20 }, splurge: { per: 0.4, max: 40 }, noInterest: true, moonlight: 0.5 }, unlock: { desc: "任意角色在一家店里一次花掉 100 块以上", shopSpend: 100 },
                 rule: "越穷越猛，钱留不住", desc: "月光族，钱留不住：越穷伤害、攻速越高（手里没钱时伤害 +40%、攻速 +20%）；在商店每花 1 块，下一波伤害 +0.4%（最多 +40%）；没有利息；波末手里的钱掉一半；生命 +3。" },
    // 机制型角色第一批（docs/角色/机制型角色设计.md 3.1 / 3.3 / 3.4 节）：主要伤害来自捡东西触发的机制伤害（不吃武器伤害 %、不吃暴击）。
    // extraStart：开局第二把武器 = 三选一选中的那把。special：piggy 存钱罐（M3）；hongbao 红包掉率 / 每波上限 / 寿命倍数、回血倍数（0 = 不回，M5）；noRegen 生命回复无效；xpMult 经验倍数
    piggy:     { type: "mech", pool: { like: ["econ", "eng"] }, sig: ["hoard", "mining"], lvPref: ["harvest", "eng", "armor"], curve: "flat", stars: 1, name: "存钱罐不完", weapon: "wrench", extraStart: true, starts: ["wrench", "pistol", "keyboard"], mods: { harvest: 3 },
                 special: { goldpig: { frac: 0.3, cap: 20, perCoin: 4, scale: { harvest: 2 }, r: 90, follow: 40, respawn: 1, endKeep: 0.5, seek: 260, dash: 380, fuse: 1 } },   // seek / dash / fuse：存满后冲向 seek 以内最近的怪（每秒 dash），碰到或 fuse 秒后砸
                 rule: "金猪扑满存满就砸，炸一圈", desc: "开局带一只「金猪扑满」跟在身后（不能卖）：捡到的币三成进扑满；存满 20 个自动砸碎，按存的币炸一圈，币撒回地上还能再捡；收获 +3。代价：波末没砸的币一半没了。" },
    coinzap:   { type: "mech", pool: { like: ["econ"], dislike: ["precise"] }, sig: ["lucky", "trader"], lvPref: ["luck", "pickup", "speed"], curve: "grow", stars: 2, name: "捡币不完", weapon: "pistol", extraStart: true, starts: ["pistol", "coin", "boomerang"], mods: { luck: 40, maxhp: 2, atkspd: -50 },
                 fx: { pickCoin: { kind: "zap", chance: 0.5, dmg: 2, scale: { luck: 0.2 } } }, special: { xpMult: 0.7 }, unlock: { desc: "任意角色一局幸运到 80", stat: "luck", min: 80 },
                 rule: "捡币就放电", desc: "每捡到一个币，50% 几率电一只随机的怪（2 + 20% 幸运）；幸运 +40，生命 +2。代价：攻速 -50%，经验 -30%。" },
    redpack:   { type: "mech", pool: { like: ["melee", "blast"], dislike: ["ranged"] }, sig: ["blast", "risk"], lvPref: ["maxhp", "armor", "melee"], curve: "mid", stars: 2, name: "抢红包不完", weapon: "keyboard", extraStart: true, starts: ["keyboard", "shotgun", "boomerang"], mods: { maxhp: 10 },
                 fx: { pickHeart: { kind: "blast", dmg: 10, scale: { maxhp: 0.6 }, r: 110, knock: 40 } }, special: { hongbao: { rate: 25, cap: 2.5, life: 0.5, heal: 0 }, noRegen: true },
                 unlock: { desc: "任意角色一局捡到 15 个红包", hearts: 15 },
                 rule: "抢到红包就炸", desc: "红包掉得多 25 倍（每波最多 20 个），4 秒就消失；捡到红包以你为中心炸一圈（10 + 60% 最大生命）并把怪推开；生命 +10。代价：红包不回血，生命回复无效。" },
    // 机制型角色第二批（2026-12-17 Dylan「继续拓展新的机制跟角色」）：伤害都是机制伤害（slot -9，金字，不吃暴击和武器伤害 %，跟着波次长，见 mechDmg）。
    // special：killCoin 怪死掉钱倍数（0 = 不掉）；leek 韭菜；dog 小狗；reel 老虎机；courier 转账包；xpNeed 升级经验倍数；itemPrice 商店道具价格倍数；lvShock 升级冲击波
    leek:      { type: "mech", pool: { like: ["melee", "econ"] }, sig: ["scavenge", "hoard"], lvPref: ["melee", "harvest", "armor"], curve: "mid", stars: 1, name: "割韭菜不完", weapon: "keyboard", extraStart: true, starts: ["keyboard", "wrench", "boomerang"], mods: {},
                 special: { killCoin: 0, leek: { grow: 5, life: 15, grab: 18, r: 75, dmg: 20, scale: { melee: 1.5 }, coin: 3, perHarvest: 10, max: 40 } },   // grow 秒长成，长成后 life 秒不割就枯；场上最多 max 棵（多了最老的先枯）
                 rule: "杀怪种韭菜，走过去割", desc: "杀掉的怪原地留下韭菜根，5 秒后长成韭菜，15 秒不割就枯；走到韭菜上就割：以韭菜为中心横扫一圈（20 + 150% 近战伤害，半径 75），掉 3 个币，每 10 点收获多掉 1 个。代价：怪死了不直接掉钱，钱全从韭菜来。" },
    dog:       { type: "mech", pool: { like: ["econ"] }, sig: ["summon", "hoard"], lvPref: ["harvest", "armor", "maxhp"], curve: "grow", stars: 2, name: "养狗不完", weapon: "pistol", extraStart: true, starts: ["pistol", "boomerang", "keyboard"], mods: {},
                 special: { weaponMult: 0.7, dog: { dmg: 5, cd: 0.8, reach: 14, leash: 180, speed: 320, size: 9, feed: 0.2, per: 10, maxLv: 20, sizeLv: 0.1, dmgLv: 3, spdLv: 0.05, harvestPct: 2, hp: 40, hpLv: 10, revive: 6, invuln: 1.2 } },   // leash：只咬离你这么近的怪；挨打吃你的护甲
                 unlock: { desc: "任意角色一局捡到 1000 个币", picked: 1000 },
                 rule: "喂狗，狗咬人", desc: "开局带一只小狗（不能卖），自动咬附近的怪（每口 5，0.8 秒一口）；捡到的币两成喂狗，每喂 10 个升一级：体型 +10%、每口 +3、攻速 +5%，最多 20 级，整局保留；每点收获咬伤 +2%。小狗有 40 + 10×等级 的血，被打倒掉一级，6 秒后复活。代价：武器伤害 -30%，喂狗的币不进口袋。" },
    jackpot:   { type: "mech", pool: { like: ["econ", "element"] }, sig: ["lucky", "risk"], lvPref: ["luck", "pickup", "maxhp"], curve: "mid", stars: 2, name: "老虎机不完", weapon: "pistol", extraStart: true, starts: ["pistol", "coin", "flame"], mods: {},
                 special: { weaponMult: 0.65, reel: { every: 25, bull: { dmg: 4, scale: { luck: 0.2 } }, coins: 6, freeze: 1, pair: 0.2, upLuck: 20, upPct: 0.05 } },   // 每捡 every 个币转一次；三格各从 牛 / 钱 / 心 / 熊 等概率抽
                 unlock: { desc: "用{char}打过第 15 波", char: "gambler", wave: 15 },
                 rule: "捡币就转老虎机", desc: "开局带一台链上老虎机（不能卖），每捡 25 个币自动转一次：三牛 = 全场每只怪挨 4 + 20% 幸运 伤害；三钱 = 脚下爆 6 个币；三心 = 回满血；三熊 = 你被冻住 1 秒；两个相同 = 对应效果的 20%；全不同 = 没事。每 20 幸运，两同升三同的几率 +5%。代价：武器伤害 -35%。" },
    runner:    { type: "mech", pool: { like: ["ranged", "tech"] }, sig: ["speed", "blast"], lvPref: ["speed", "dodge", "maxhp"], curve: "early", stars: 1, name: "跑腿不完", weapon: "boomerang", extraStart: true, starts: ["boomerang", "pistol", "laser"], mods: {},
                 special: { killCoin: 0.5, courier: { per: 240, delay: 1, r: 55, dmg: 9, coin: 1, still: 1, stillHurt: 0.3 } },   // 每走 per 距离丢一个包，delay 秒后炸；站着超过 still 秒，受到伤害 +stillHurt
                 rule: "边跑边丢转账包", desc: "每跑 240 距离，脚下丢一个转账包，1 秒后爆炸（半径 55，伤害 9 ×（1 + 移速%）），炸完掉 1 个币。代价：怪掉的钱 -50%；站着不动超过 1 秒，受到的伤害 +30%。" },
    listing:   { type: "mech", pool: {}, sig: ["trader", "blast"], lvPref: ["blast", "maxhp", "armor"], curve: "early", stars: 1, name: "上币不完", weapon: "pistol", extraStart: true, starts: ["pistol", "keyboard", "boomerang"], mods: {}, lvChoices: 2,
                 special: { xpNeed: 0.6, itemPrice: 1.2, lvShock: { r: 150, perLv: 8, knock: 40 } },
                 rule: "升级就放冲击波", desc: "升级要的经验 -40%；每次升级以你为中心放一圈冲击波（半径 150，伤害 = 等级 × 8），把怪推开。代价：升级只给 2 个选项；商店道具贵 20%。" },
  },
};

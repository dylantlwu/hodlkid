// 把 Agent 挑战 SDK 的 observe() 输出（HodlKid#observe，规则 7891cfa640fd）转成走位模型要的「可见状态」（研究代码 visible.mjs 的格式）。
// 纯 JS，没有 import；浏览器和 Node 都能跑。
//
//   const toVis = makeAdapter(info());   // info：SDK 的 info()（静态数据：道具表、角色表、mechanics）。只用来算 self.still 和 geom。
//   const v = toVis(o);                  // o：observe() 的结果（中英文都行，只读 id 和数字）
//   每波开始（进入战斗前）调 toVis.reset()。
//
// 逐字段的对应和差别（详见 docs/走位模型交接说明.md「SDK 观测和模型输入的差别」）：
//   坐标：SDK 给相对玩家的 rel（四舍五入到 0.1），这里换回绝对坐标 = 玩家坐标 + rel，再四舍五入到 0.1。研究代码是直接把绝对坐标四舍五入，
//         两边最多差 0.1 像素。
//   怪最多 40 只、子弹最多 30 颗、钱最多 20 个（按离玩家距离取最近的），SDK 和研究代码一样，没有少。
//   缺的字段（SDK 不给，这里补）：
//     enemies[].hpFrac   SDK 只给 hp 不给 maxhp。这里按「同种类、同精英、上一帧 60 像素内最近」跟踪每只怪，记它见过的最大 hp 当 maxhp；
//                        第一次见到的怪用「这一波同种（分精英）见过的最大 hp」兜底（防第一眼就掉过血）。hp 只给到 0.1，比例会差 0.01 左右。
//     enemies[].rush     SDK 不给。dash_dir 对不会冲刺的怪有值 ⇒ rush；会冲刺的怪在 walk/egg/down 状态下有值 ⇒ rush；其余猜 false。
//     enemies[].dir      SDK 的 dash_dir 给得比研究代码宽（会冲刺的怪在 rest/gone 等状态也给），这里按研究代码的条件筛，并四舍五入到 0.01。
//     enemies[].carrying SDK 不给偷了多少钱。这里用「独角兽在 flee 或 gone 状态」近似（偷到 0 个币时会误判）。
//     enemies[].boss     kind === 'boss'。
//     self.still         SDK 不给。按 info 里道具 / 角色的 fx.still 算（有任何一件带 fx.still 的道具或角色效果 ⇒ true），和引擎同一个定义。
//     self.invuln        SDK 给剩余秒数，这里只取「> 0」。
//     wave_len           SDK 不给。按规则 7891cfa640fd 的公式 min(60, 20 + 5·(波 − 1)) 算。
//     geom               bombR / puddleR 从 info.mechanics 取；pepeHop / pepeR（青蛙跳距、落地半径）SDK 不给，写死规则 7891cfa640fd 的 70 / 34。
//     arena              SDK 的 {AX0, AY0, AX1, AY1} 改名成 {x0, y0, x1, y1}。

export const ADAPTER_RULES_ID = '7891cfa640fd';
const DIRSTATE = new Set(['wind', 'dash', 'aim', 'hop', 'roll', 'spray']);
const DIRKIND = new Set(['charger', 'sol', 'avax', 'pepe', 'maker']);
const NODASH = new Set(['walk', 'egg', 'down']);
const r1 = v => Math.round(v * 10) / 10;
const r2 = v => Math.round(v * 100) / 100;
const waveLen = w => Math.min(60, 20 + 5 * (w - 1));

export function makeAdapter(info = null, opt = {}) {
  const geom = {
    bombR: info?.mechanics?.bomb?.radius ?? 55, puddleR: info?.mechanics?.puddle?.radius ?? 26,
    pepeHop: opt.pepeHop ?? 70, pepeR: opt.pepeR ?? 34,
  };
  if (info && info.rules_id && info.rules_id !== ADAPTER_RULES_ID && !opt.anyRules) throw new Error(`转换代码按规则 ${ADAPTER_RULES_ID} 写，SDK 是 ${info.rules_id}：先核对 wave_len 公式和 geom 常数`);
  const hasStill = id => !!(info?.items?.[id]?.fx && info.items[id].fx.still);
  let tracks = [], kindMax = {}, trackWave = -1;   // 上一帧的怪：{kind, elite, x, y, max}；kindMax：这一波里每种怪（分精英）见过的最大 hp

  function hpFracs(o, en) {
    if (o.wave !== trackWave) { tracks = []; kindMax = {}; trackWave = o.wave; }
    const out = [], next = [];
    for (const e of en) {
      let best = null, bd = 60 * 60;
      for (const t of tracks) if (t.kind === e.kind && t.elite === e.elite) { const q = (t.x - e.x) ** 2 + (t.y - e.y) ** 2; if (q < bd) { bd = q; best = t; } }
      const key = e.kind + (e.elite ? '*' : ''), km = opt.kindMax === false ? 0 : (kindMax[key] || 0);
      const max = Math.max(best ? best.max : km, e.hp);
      if (max > (kindMax[key] || 0)) kindMax[key] = max;
      next.push({ kind: e.kind, elite: e.elite, x: e.x, y: e.y, max });
      out.push(max > 0 ? r2(Math.max(0, Math.min(1, e.hp / max))) : 1);
    }
    tracks = next;
    return out;
  }

  function toVis(o) {
    const p = o.player, px = p.x, py = p.y, ab = rel => [r1(px + rel[0]), r1(py + rel[1])];
    const raw = o.enemies.map(e => {
      const [x, y] = ab(e.rel), dd = e.dash_dir, dk = DIRKIND.has(e.kind);
      const rush = !!dd && (!dk || NODASH.has(e.state));
      const dirOn = rush || (DIRSTATE.has(e.state) && dk);
      return { kind: e.kind, look: e.look || e.kind, elite: !!e.elite, boss: e.kind === 'boss', x, y, r: e.r, state: e.state,
        dir: dirOn && dd ? [r2(dd[0]), r2(dd[1])] : null,
        aim: e.state === 'aim' && Number.isFinite(e.aim) ? e.aim : null,
        rush, carrying: e.kind === 'uni' && (e.state === 'flee' || e.state === 'gone'), shield: !!e.shield, hp: e.hp };
    });
    const hf = hpFracs(o, raw);
    const enemies = raw.map((e, i) => { const { hp, ...rest } = e; return { ...rest, hpFrac: hf[i] }; });
    const still = (o.items || []).some(hasStill) || !!info?.chars?.[p.char]?.fx?.still;
    return {
      tick: o.tick, phase: o.phase, wave: o.wave, wave_len: (opt.waveLen || waveLen)(o.wave), wave_time_left: o.wave_time_left,
      arena: { x0: o.arena.AX0, y0: o.arena.AY0, x1: o.arena.AX1, y1: o.arena.AY1 },
      geom,
      self: { x: px, y: py, hp: p.hp, maxhp: p.maxhp, invuln: p.invuln > 0, still },
      enemies,
      shots: o.enemy_shots.map(s => { const [x, y] = ab(s.rel); return { x, y, vx: s.vel[0], vy: s.vel[1] }; }),
      orders: (o.orders || []).map(q => { const [x, y] = ab(q.rel); return { x, y, r: q.r, t: q.t, kind: q.kind || 'limit' }; }),
      bombs0: (o.bombs0 || []).map(q => { const [x, y] = ab(q.rel); return { x, y, r: q.r, t: q.t }; }),
      puddles: (o.puddles || []).map(q => { const [x, y] = ab(q.rel); return { x, y }; }),
      warnings: (o.warnings || []).map(w => { const [x, y] = ab(w.rel); return { x, y, kind: w.kind, t: w.t }; }),
      gems: (o.coins_on_floor || []).map(g => { const [x, y] = ab(g.rel); return { x, y, v: g.value }; }),
      hearts: (o.hearts || []).map(h => { const [x, y] = ab(h.rel); return { x, y }; }),
      tide: o.tide ? { type: o.tide.type, in: o.tide.in, ang: o.tide.ang } : null,
    };
  }
  toVis.reset = () => { tracks = []; kindMax = {}; trackWave = -1; };
  return toVis;
}

// 走位编码 → SDK 的 act 参数（0 = 不动）
export function codeToMove(c) { return c ? [Math.cos((c - 1) * 2 * Math.PI / 32), Math.sin((c - 1) * 2 * Math.PI / 32)] : [0, 0]; }

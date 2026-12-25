// 强走位（第九步 scratch-1 前向模型 + 推演搜索），自包含版。默认走法是第十一步定的 v2（子弹用几何判断 + 近身子弹强制多方向搜索）。
// 纯 JS，没有任何 import，不碰游戏引擎；浏览器和 Node 都能跑。
// 内容是研究代码逐字拷过来的（只删了 import / 用不上的函数和研究用的钩子 trace、shotHold，改了权重加载入口）：
//   nn.mjs（linear / silu）、vis_rule.mjs（dirCode / dirVec / ruleVis）、vis_feat.mjs（KINDS / STATES / visThreat）、
//   fwd_model.mjs（前向模型和推演）、fwd_agent.mjs（搜索和节奏）。
// 出处：分支 research/jepa-adapt，tools/jepa/ 同名文件（v2 冻结于提交 bfcbd4c，配置 tools/jepa/shots_opts/v2.json）；
//   权重 tools/jepa/runs/adapt/final/scratch-1.{json,bin}。
// 两种走法：createMover(w) 默认 v2；createMover(w, { preset: 'orig' }) 退回上一版交接包（提交 cc9c9ff）的原走法，逐决策相同。
// 输入是研究代码 visible.mjs 格式的「可见状态」v；SDK 的 observe() 要先过 sdk_adapter.mjs 转一下。
// 输出是 0–32 的走位编码：0 不动，k = 1..32 是方向角 (k−1)·2π/32（0 朝右，y 向下），和引擎 dirCode、SDK 一致。

export const WEIGHTS_SHA256 = { bin: '81662278fcd3a2a706d735a04baead698b52ea23b7e40d1d56062efc60584ada', json: 'b09d2febdb1170fa7e9394fcf2276e2a001c1754de83f167963205f4a5437127' };

// ---------------- nn.mjs ----------------
// 权重：manifest = scratch-1.json 解析后的对象；bin = scratch-1.bin 的字节（ArrayBuffer 或 Uint8Array / Buffer），float32 小端。
export function loadWeightsFrom(manifest, bin) {
  const u8 = bin instanceof ArrayBuffer ? new Uint8Array(bin) : new Uint8Array(bin.buffer, bin.byteOffset, bin.byteLength);
  const f = new Float32Array(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength));
  const T = {};
  for (const [k, [off, shape]] of Object.entries(manifest.tensors)) T[k] = { data: f.subarray(off, off + shape.reduce((a, b) => a * b, 1)), shape };
  return { man: manifest, T };
}
// x: Float32Array(B*I) → Float32Array(B*O)；W 形状 [O, I]（PyTorch 布局）
function linear(x, B, W, b) {
  const [O, I] = W.shape, w = W.data, bb = b.data, y = new Float32Array(B * O);
  for (let n = 0; n < B; n++) {
    const xo = n * I, yo = n * O;
    for (let o = 0; o < O; o++) {
      let s = bb[o]; const wo = o * I;
      for (let i = 0; i < I; i++) s += w[wo + i] * x[xo + i];
      y[yo + o] = s;
    }
  }
  return y;
}
function silu(y) { for (let i = 0; i < y.length; i++) { const v = y[i]; y[i] = v / (1 + Math.exp(-v)); } return y; }

// ---------------- vis_rule.mjs ----------------
export const NDIR = 32;
// 和 core3.js 的 dirCode 相同的定义（0 = 不动，第 k 个 = (k-1)·2π/32，0 度朝右，y 向下）
export function dirCode(dx, dy) {
  if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) return 0;
  let a = Math.atan2(dy, dx); if (a < 0) a += 2 * Math.PI;
  return (Math.round(a / (2 * Math.PI / NDIR)) % NDIR) + 1;
}
export const dirVec = c => c ? [Math.cos((c - 1) * 2 * Math.PI / NDIR), Math.sin((c - 1) * 2 * Math.PI / NDIR)] : [0, 0];

// 规则走位（力场）。强走位附近没威胁时、以及推演里候选方向保持完之后，都用它。
export function ruleVis(v) {
  const s = v.self, { x0, y0, x1, y1 } = v.arena, gx = s.x, gy = s.y;
  let fx = 0, fy = 0, danger = 0;
  for (const e of v.enemies) {
    if (e.kind === 'wallet' || e.kind === 'block' || (e.kind === 'uni' && e.state === 'flee')) continue;
    const dx = gx - e.x, dy = gy - e.y, d = Math.max(1, Math.hypot(dx, dy) - e.r - 10);
    const bombing = e.kind === 'bomber' && e.state === 'wind';
    const reach = bombing ? v.geom.bombR + 30 : e.kind === 'boss' ? 170 : 120;
    if (d < reach) { const w = (bombing ? 6 : e.kind === 'boss' ? 4 : (e.elite || v.wave >= 7) ? 2 : 1) / (d * d); fx += dx / d * w; fy += dy / d * w; danger += w; }
    const dashing = ((e.kind === 'charger' || e.kind === 'sol' || e.kind === 'maker') && (e.state === 'wind' || e.state === 'dash')) || (e.kind === 'avax' && e.state === 'roll') || e.rush;
    if (dashing && e.dir) {
      const [ux, uy] = e.dir;
      const ax = gx - e.x, ay = gy - e.y, al = ax * ux + ay * uy, lim = e.kind === 'avax' || e.rush ? 320 : 200;
      if (al > 0 && al < lim) { const px = ax - al * ux, py = ay - al * uy, pd = Math.hypot(px, py) || 1; if (pd < 35 + e.r) { const w = 3 / Math.max(al, 15) ** 2; fx += px / pd * w; fy += py / pd * w; } }
    }
    if ((e.kind === 'market' || e.kind === 'sniper') && e.state === 'aim' && e.aim !== null) {
      const ux = Math.cos(e.aim), uy = Math.sin(e.aim), ax = gx - e.x, ay = gy - e.y, al = ax * ux + ay * uy;
      if (al > 0 && al < 450) { const px = ax - al * ux, py = ay - al * uy, pd = Math.hypot(px, py) || 1; if (pd < 30) { const w = 2 / Math.max(al, 40) ** 2 * 4; fx += px / pd * w; fy += py / pd * w; danger += w; } }
    }
    if (e.kind === 'pepe' && e.state === 'hop' && e.dir) {
      const lx = e.x + e.dir[0] * v.geom.pepeHop * 0.5, ly = e.y + e.dir[1] * v.geom.pepeHop * 0.5, ddx = gx - lx, ddy = gy - ly, dd = Math.max(4, Math.hypot(ddx, ddy) - v.geom.pepeR);
      if (dd < 30) { const w = 3 / (dd * dd); fx += ddx / dd * w; fy += ddy / dd * w; danger += w; }
    }
  }
  for (const o of [...v.orders, ...v.bombs0]) {
    const dx = gx - o.x, dy = gy - o.y, dd = Math.hypot(dx, dy) || 1, edge = dd - o.r - 10;
    if (edge < 25) { const w = 4 / Math.max(edge + 30, 6) ** 2 / Math.max(o.t, 0.2); fx += dx / dd * w; fy += dy / dd * w; danger += w * 0.3; }
  }
  for (const p of v.shots) {
    const dx = gx - p.x, dy = gy - p.y, d = Math.hypot(dx, dy) || 1, sp = Math.hypot(p.vx, p.vy) || 1, vx = p.vx / sp, vy = p.vy / sp, al = dx * vx + dy * vy;
    if (d < 110 && al > 0) { const px = dx - al * vx, py = dy - al * vy, pd = Math.hypot(px, py) || 1; if (pd < 25) { const w = 1.2 / Math.max(d, 8) ** 2; fx += px / pd * w; fy += py / pd * w; danger += w; } }
  }
  for (const p of v.puddles) { const dx = gx - p.x, dy = gy - p.y, d = Math.max(4, Math.hypot(dx, dy) - v.geom.puddleR); if (d < 40) { const w = 0.5 / (d * d); fx += dx / d * w; fy += dy / d * w; } }
  for (const [dist, ux, uy] of [[gx - x0, 1, 0], [x1 - gx, -1, 0], [gy - y0, 0, 1], [y1 - gy, 0, -1]]) if (dist < 70) { const w = 0.6 / Math.max(dist, 5) ** 2; fx += ux * w; fy += uy * w; }
  let prize = null, pd2 = 1e18;
  for (const e of v.enemies) if ((e.kind === 'wallet' || (e.kind === 'uni' && e.carrying)) && danger < 2e-3) { const q = (e.x - gx) ** 2 + (e.y - gy) ** 2; if (q < pd2) { pd2 = q; prize = e; } }
  if (prize) { const d = Math.sqrt(pd2) || 1, want = Math.max(40, prize.r + 30); const sg = d > want ? 1 : -0.5; fx += (prize.x - gx) / d * 3e-4 * sg; fy += (prize.y - gy) / d * 3e-4 * sg; }
  if (s.still && danger < 1.5e-4) return 0;
  const pick = [...v.gems, ...v.hearts];
  if (danger < 4e-4 && pick.length) { const t = pick.reduce((a, b) => Math.hypot(a.x - gx, a.y - gy) < Math.hypot(b.x - gx, b.y - gy) ? a : b); const d = Math.hypot(t.x - gx, t.y - gy) || 1; fx += (t.x - gx) / d * 2e-4; fy += (t.y - gy) / d * 2e-4; }
  const cx = (x0 + x1) / 2 - gx, cy = (y0 + y1) / 2 - gy, d = Math.hypot(cx, cy) || 1; fx += cx / d * 3e-5; fy += cy / d * 3e-5;
  return Math.hypot(fx, fy) < 1e-5 ? 0 : dirCode(fx, fy);
}

// ---------------- vis_feat.mjs（只留用得上的） ----------------
export const KINDS = ['chaser', 'runner', 'brute', 'spitter', 'charger', 'boss', 'splitter', 'healer', 'bomber', 'summoner', 'shield', 'puddler', 'btc', 'air', 'limit', 'market', 'sol', 'uni', 'doge', 'luna', 'usdt', 'avax', 'pepe', 'tudog', 'fan', 'ponzi', 'kol', 'maker', 'miner', 'block', 'liq', 'smash', 'sniper', 'reaper', 'margin', 'wallet'];
export const STATES = ['walk', 'rest', 'wind', 'gone', 'dash', 'aim', 'stealth', 'flee', 'spray', 'roll', 'ring', 'hop', 'egg', 'down', 'boom', 'air'];
// 「附近有没有威胁」：R 像素内有会伤人的怪、敌方子弹、地上的圈
export function visThreat(v, R) {
  const R2 = R * R, gx = v.self.x, gy = v.self.y, near = (x, y) => (x - gx) ** 2 + (y - gy) ** 2 < R2;
  for (const e of v.enemies) if (e.kind !== 'wallet' && e.kind !== 'block' && !(e.kind === 'uni' && e.state === 'flee') && near(e.x, e.y)) return true;
  for (const p of v.shots) if (near(p.x, p.y)) return true;
  for (const q of [...v.orders, ...v.bombs0]) if (near(q.x, q.y)) return true;
  return false;
}

// ---------------- fwd_model.mjs ----------------
const KI = Object.fromEntries(KINDS.map((k, i) => [k, i])), SI = Object.fromEntries(STATES.map((k, i) => [k, i]));
const NK = KINDS.length, NS = STATES.length + 1;   // 动画状态多一格「其他」
const STATE_OF = i => i < STATES.length ? STATES[i] : 'other';
const kindIdx = k => KI[k] ?? 0;
const stateIdx = s => SI[s] ?? STATES.length;
const EF = 29 + NK + NS;          // 怪的特征维数
const EO = 2 + NS + 1 + 2 + 2;    // 怪的输出：位移(2) 状态(NS) 消失(1) 冲刺方向(2) 瞄准线(2)
const HF = 16 + NK + NS;          // 危险物特征维数
const GF = 5;                     // 钱 / 爱心特征维数
const RM = 450;
const RH = 250;
const RG = 160;
const clip = (x, a, b) => x < a ? a : x > b ? b : x;

// 前一帧（上一次决策时的画面）按同种怪就近配对估速度。返回 Float32Array(3n)：vx, vy（每 tick）, ok
function matchVel(v, prev) {
  const n = v.enemies.length, out = new Float32Array(3 * n);
  if (!prev || prev.wave !== v.wave) return out;
  const dt = v.tick - prev.tick; if (dt <= 0 || dt > 8) return out;
  for (let i = 0; i < n; i++) {
    const e = v.enemies[i]; let best = null, bd = 60 * 60;
    for (const p of prev.enemies) if (p.kind === e.kind) { const q = (p.x - e.x) ** 2 + (p.y - e.y) ** 2; if (q < bd) { bd = q; best = p; } }
    if (best) { out[3 * i] = (e.x - best.x) / dt; out[3 * i + 1] = (e.y - best.y) / dt; out[3 * i + 2] = 1; }
  }
  return out;
}
function neighbors(en) {
  const n = en.length, out = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    const a = en[i];
    for (let j = i + 1; j < n; j++) {
      const b = en[j], rr = a.r + b.r + 8, ox = a.x - b.x, oy = a.y - b.y;
      if (ox >= rr || ox <= -rr || oy >= rr || oy <= -rr) continue;
      const d = Math.hypot(ox, oy); if (d >= rr) continue;
      const k = (rr - d) / 10 / (d || 1), px = d > 0 ? ox * k : 0, py = d > 0 ? oy * k : 0;
      out[3 * i] += px; out[3 * i + 1] += py; out[3 * i + 2]++; out[3 * j] -= px; out[3 * j + 1] -= py; out[3 * j + 2]++;
    }
  }
  return out;
}
function frameOf(ex, ey, px, py) { const rx = px - ex, ry = py - ey, d = Math.hypot(rx, ry); return d > 1e-6 ? [rx / d, ry / d, d] : [1, 0, d]; }
function enemyFeat(e, px, py, vx, vy, vok, pdx, pdy, nbx, nby, nbn, wave, wfrac, ar, out, off) {
  const [ux, uy, dist] = frameOf(e.x, e.y, px, py), wx = -uy, wy = ux;
  const U = (ax, ay) => ax * ux + ay * uy, W = (ax, ay) => ax * wx + ay * wy;
  let j = off; const put = x => { out[j++] = x; };
  put(Math.min(4, dist / 300)); put(clip((dist - e.r) / 100, -1, 4)); put(Math.exp(-Math.max(0, dist - e.r) / 40)); put(e.r / 30);
  put(clip(U(vx, vy) / 5, -4, 4)); put(clip(W(vx, vy) / 5, -4, 4)); put(vok);
  if (e.dir) { put(U(e.dir[0], e.dir[1])); put(W(e.dir[0], e.dir[1])); put(1); } else { put(0); put(0); put(0); }
  if (e.aim !== null && e.aim !== undefined) { const c = Math.cos(e.aim), s = Math.sin(e.aim); put(U(c, s)); put(W(c, s)); put(1); } else { put(0); put(0); put(0); }
  put(clip(U(pdx, pdy) / 20, -3, 3)); put(clip(W(pdx, pdy) / 20, -3, 3));
  const wpx = Math.max(0, 1 - (e.x - ar.x0) / 80) - Math.max(0, 1 - (ar.x1 - e.x) / 80), wpy = Math.max(0, 1 - (e.y - ar.y0) / 80) - Math.max(0, 1 - (ar.y1 - e.y) / 80);
  put(U(wpx, wpy)); put(W(wpx, wpy)); put(Math.min(1, Math.min(e.x - ar.x0, ar.x1 - e.x, e.y - ar.y0, ar.y1 - e.y) / 100));
  put(clip(U(nbx, nby), -3, 3)); put(clip(W(nbx, nby), -3, 3)); put(Math.min(3, nbn / 5));
  put(e.elite ? 1 : 0); put(e.boss ? 1 : 0); put(e.rush ? 1 : 0); put(e.carrying ? 1 : 0); put(e.shield ? 1 : 0); put(e.hpFrac);
  put(wave / 20); put(wfrac);
  for (let k = 0; k < NK + NS; k++) out[j + k] = 0;
  out[j + kindIdx(e.kind)] = 1; out[j + NK + stateIdx(e.state)] = 1; j += NK + NS;
  if (j - off !== EF) throw new Error('怪特征长度 ' + (j - off));
  return [ux, uy];
}
function minDist(r0x, r0y, r1x, r1y) {
  const dx = r1x - r0x, dy = r1y - r0y, dd = dx * dx + dy * dy;
  const t = dd > 0 ? clip(-(r0x * dx + r0y * dy) / dd, 0, 1) : 0;
  return Math.hypot(r0x + dx * t, r0y + dy * t);
}
// v2：把这一步分成 n 份，只在每份的末尾量距离（引擎每 tick 量一次，不是连续的）
function subHit(r0x, r0y, r1x, r1y, n, R) { for (let j = 1; j <= n; j++) { const t = j / n; if (Math.hypot(r0x + (r1x - r0x) * t, r0y + (r1y - r0y) * t) < R) return true; } return false; }
function hazFeat(type, e, r0x, r0y, r1x, r1y, rad, t, wave, out, off) {
  let j = off; const put = x => { out[j++] = x; };
  for (let k = 0; k < 4; k++) put(k === type ? 1 : 0);
  const cm = minDist(r0x, r0y, r1x, r1y) - rad, ce = Math.hypot(r1x, r1y) - rad, cs = Math.hypot(r0x, r0y) - rad;
  put(clip(cm / 20, -3, 6)); put(clip(ce / 20, -3, 6)); put(clip(cs / 20, -3, 6)); put(Math.exp(-Math.max(0, cm) / 8)); put(cm < 0 ? 1 : 0);
  put(type >= 2 ? Math.min(3, t / 0.5) : 0); put(type >= 2 && t < 0.2 ? 1 : 0);
  put(e && e.elite ? 1 : 0); put(e && e.boss ? 1 : 0); put(e && e.rush ? 1 : 0);
  put(wave / 20); put(Math.min(3, Math.hypot(r1x - r0x, r1y - r0y) / 20));
  for (let k = 0; k < NK + NS; k++) out[j + k] = 0;
  if (type === 0) { out[j + kindIdx(e.kind)] = 1; out[j + NK + stateIdx(e.state)] = 1; }
  j += NK + NS;
  if (j - off !== HF) throw new Error('危险物特征长度 ' + (j - off));
}
function gemFeat(dEnd, dStart, val, heart, out, off) { out[off] = dEnd / 50; out[off + 1] = dStart / 50; out[off + 2] = val / 10; out[off + 3] = heart; out[off + 4] = 1; }

function initSim(v, vel, spd) {
  const en = v.enemies.map((e, i) => ({ kind: e.kind, x: e.x, y: e.y, r: e.r, state: e.state, dir: e.dir, aim: e.aim, elite: e.elite, boss: e.boss, rush: e.rush, carrying: e.carrying, shield: e.shield, hpFrac: e.hpFrac,
    vx: vel[3 * i], vy: vel[3 * i + 1], vok: vel[3 * i + 2], slot: i }));
  return { wave: v.wave, wfrac: v.wave_time_left / Math.max(1, v.wave_len), wlen: v.wave_len, arena: v.arena, geom: v.geom,
    self: { x: v.self.x, y: v.self.y, still: v.self.still }, hp: v.self.hp, maxhp: v.self.maxhp, pinv: v.self.invuln ? 1 : 0, spd,
    enemies: en, shots: v.shots.map(p => ({ ...p })), orders: v.orders.map(o => ({ ...o })), bombs0: v.bombs0.map(o => ({ ...o })), puddles: v.puddles,
    warnings: v.warnings.map((w, i) => ({ ...w, slot: 1000 + i })), gems: v.gems.map(q => ({ ...q, w: 1 })), hearts: v.hearts.map(h => ({ ...h, w: 1 })) };
}
function cloneSim(s) {
  return { ...s, self: { ...s.self }, enemies: s.enemies.map(e => ({ ...e })), shots: s.shots.map(p => ({ ...p })), orders: s.orders.map(o => ({ ...o })), bombs0: s.bombs0.map(o => ({ ...o })),
    warnings: s.warnings.map(w => ({ ...w })), gems: s.gems.map(q => ({ ...q })), hearts: s.hearts.map(h => ({ ...h })) };
}
function simView(s) { return { ...s, gems: s.gems.filter(q => q.w > 0.5), hearts: s.hearts.filter(h => h.w > 0.5) }; }
function crn(seed, slot, k, j) {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(slot + 1, 0xc2b2ae35) ^ Math.imul(k + 1, 0x27d4eb2f) ^ Math.imul(j + 1, 0x165667b1);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
const NCONT = { dyn: 29, haz: 16 };
// manifest / bin 见 loadWeightsFrom
export function loadFwdFrom(manifest, bin) {
  const W = loadWeightsFrom(manifest, bin), T = W.T, F = W.man.fwd;
  if (W.man.arch.EF !== EF || W.man.arch.HF !== HF || W.man.arch.EO !== EO) throw new Error('前向模型特征维数不符');
  for (const [pre, nc] of Object.entries(NCONT)) { const m = T[pre + '.mean'].data, sd = T[pre + '.std'].data; for (let i = nc; i < m.length; i++) if (m[i] !== 0 || sd[i] !== 1) throw new Error(pre + ' 独热部分不该标准化'); }
  return { T, F, sha256: null, man: W.man };
}
function linear1(X, B, D, W, b, nc) {
  const O = W.shape[0], w = W.data, bb = b.data, y = new Float32Array(B * O);
  for (let n = 0; n < B; n++) {
    const xo = n * D, yo = n * O;
    for (let o = 0; o < O; o++) { let acc = bb[o]; const wo = o * D; for (let i = 0; i < nc; i++) acc += w[wo + i] * X[xo + i]; y[yo + o] = acc; }
    for (let i = nc; i < D; i++) { const xv = X[xo + i]; if (xv === 0) continue; for (let o = 0; o < O; o++) y[yo + o] += w[o * D + i] * xv; }
  }
  return y;
}
function mlp(M, pre, X, B, D) {
  const m = M.T[pre + '.mean'].data, s = M.T[pre + '.std'].data, nc = NCONT[pre];
  for (let n = 0; n < B; n++) for (let i = 0; i < D; i++) X[n * D + i] = (X[n * D + i] - m[i]) / s[i];
  let h = silu(linear1(X, B, D, M.T[pre + '.l1.weight'], M.T[pre + '.l1.bias'], nc));
  if (M.T[pre + '.l2.weight']) h = silu(linear(h, B, M.T[pre + '.l2.weight'], M.T[pre + '.l2.bias']));
  return linear(h, B, M.T[pre + '.out.weight'], M.T[pre + '.out.bias']);
}
const sig = x => 1 / (1 + Math.exp(-x));

function simStep(M, s, a, opt) {
  const F = M.F, ar = s.arena, mg = F.wallMargin, [dx, dy] = dirVec(a);
  const px0 = s.self.x, py0 = s.self.y;
  const px1 = clip(px0 + dx * s.spd * 4, ar.x0 + mg, ar.x1 - mg), py1 = clip(py0 + dy * s.spd * 4, ar.y0 + mg, ar.y1 - mg);
  const pdx = px1 - px0, pdy = py1 - py0;
  const en = s.enemies, n = en.length, rm = opt.rm ?? RM, near = [];
  for (let i = 0; i < n; i++) if (Math.hypot(en[i].x - px0, en[i].y - py0) <= rm) near.push(i);
  const old = en.map(e => [e.x, e.y]), st0 = en.map(e => e.state), gone = new Uint8Array(n);
  if (near.length) {
    const nb = neighbors(en), B = near.length, X = new Float32Array(B * EF), fr = [];
    near.forEach((i, b) => { const e = en[i]; fr.push(enemyFeat(e, px0, py0, e.vx, e.vy, e.vok, pdx, pdy, nb[3 * i], nb[3 * i + 1], nb[3 * i + 2], s.wave, s.wfrac, ar, X, b * EF)); });
    const Y = mlp(M, 'dyn', X, B, EF);
    near.forEach((i, b) => {
      const e = en[i], y = b * EO, [ux, uy] = fr[b], wx = -uy, wy = ux;
      const du = Y[y] * 10, dw = Y[y + 1] * 10, mx = du * ux + dw * wx, my = du * uy + dw * wy;
      let si = 0;
      if (opt.sample) { let z = 0; for (let k = 0; k < NS; k++) z += Math.exp(Y[y + 2 + k] - Y[y + 2]); const u = crn(opt.seed, e.slot, opt.k, 0) * z; let acc = 0; for (si = 0; si < NS - 1; si++) { acc += Math.exp(Y[y + 2 + si] - Y[y + 2]); if (u < acc) break; } }
      else for (let k = 1; k < NS; k++) if (Y[y + 2 + k] > Y[y + 2 + si]) si = k;
      const pg = sig(Y[y + 2 + NS]);
      gone[i] = opt.sample ? (crn(opt.seed, e.slot, opt.k, 1) < pg ? 1 : 0) : (pg > 0.5 ? 1 : 0);
      e.x = clip(e.x + mx, ar.x0 + e.r, ar.x1 - e.r); e.y = clip(e.y + my, ar.y0 + e.r, ar.y1 - e.r);
      e.vx = (e.x - old[i][0]) / 4; e.vy = (e.y - old[i][1]) / 4; e.vok = 1;
      const st = STATE_OF(si), key = e.kind + '|' + st;
      e.state = st;
      if (F.dirOn[key]) { const a1 = Y[y + 3 + NS], b1 = Y[y + 4 + NS], l = Math.hypot(a1, b1) || 1; e.dir = [(a1 * ux + b1 * wx) / l, (a1 * uy + b1 * wy) / l]; } else e.dir = null;
      if (F.aimOn[key]) { const c = Y[y + 5 + NS], d = Y[y + 6 + NS]; e.aim = Math.atan2(c * uy + d * wy, c * ux + d * wx); } else e.aim = null;
    });
  }
  const isNear = new Uint8Array(n); for (const i of near) isNear[i] = 1;
  for (let i = 0; i < n; i++) if (!isNear[i]) { const e = en[i]; if (e.vok) { e.x = clip(e.x + e.vx * 4, ar.x0 + e.r, ar.x1 - e.r); e.y = clip(e.y + e.vy * 4, ar.y0 + e.r, ar.y1 - e.r); } }
  const hz = [], R2 = RH * RH;
  const close = (x0, y0, x1, y1) => (x0 - px0) ** 2 + (y0 - py0) ** 2 < R2 || (x1 - px1) ** 2 + (y1 - py1) ** 2 < R2;
  for (let i = 0; i < n; i++) {
    const e = en[i], [x0, y0] = old[i], x1 = gone[i] ? x0 : e.x, y1 = gone[i] ? y0 : e.y;
    if (close(x0, y0, x1, y1)) hz.push([0, { kind: e.kind, state: st0[i], elite: e.elite, boss: e.boss, rush: e.rush }, x0 - px0, y0 - py0, x1 - px1, y1 - py1, e.r, 0]);
  }
  // v2 选项 shotR（0 = 关）：子弹和玩家这一步的距离 < shotR 就按概率 shotP 算挨打（几何判断，和受伤网络 noisy-OR 合并）；shotNet = false：子弹不再进受伤网络
  let geoQ = 1;
  for (const p of s.shots) { const x1 = p.x + p.vx * F.kShot, y1 = p.y + p.vy * F.kShot; if (close(p.x, p.y, x1, y1)) { if (opt.shotNet !== false) hz.push([1, null, p.x - px0, p.y - py0, x1 - px1, y1 - py1, 0, 0]); if (opt.shotR > 0 && (opt.shotSub > 0 ? subHit(p.x - px0, p.y - py0, x1 - px1, y1 - py1, opt.shotSub, opt.shotR) : minDist(p.x - px0, p.y - py0, x1 - px1, y1 - py1) < opt.shotR)) geoQ *= 1 - opt.shotP; } p.x = x1; p.y = y1; }
  for (const [arr, ty] of [[s.orders, 2], [s.bombs0, 3]]) for (const o of arr) { if (close(o.x, o.y, o.x, o.y)) hz.push([ty, null, o.x - px0, o.y - py0, o.x - px1, o.y - py1, o.r, o.t]); o.t -= F.kGround; }
  let q = 1 - sig(F.hazBias), num = 0, den = 0;
  if (hz.length) {
    const B = hz.length, X = new Float32Array(B * HF);
    hz.forEach((h, b) => hazFeat(h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], s.wave, X, b * HF));
    const Y = mlp(M, 'haz', X, B, HF);
    for (let b = 0; b < B; b++) { const p = sig(Y[2 * b]); q *= 1 - p; num += p * Math.exp(Y[2 * b + 1]); den += p; }
  }
  if (geoQ < 1) { const pg = 1 - geoQ, mg = opt.shotDmg > 0 ? opt.shotDmg : Math.exp(F.logDmg0); q *= geoQ; num += pg * mg; den += pg; }
  const qa = 1 - q, m = den > 1e-9 ? num / den : Math.exp(F.logDmg0);
  const p = qa * ((1 - s.pinv) + s.pinv * F.rhoInv);
  s.pinv = p * F.qHit + (1 - p) * (s.pinv * F.qStay + (1 - s.pinv) * F.qNoInv);
  let earn = 0, heal = 0; const gf = new Float32Array(GF);
  for (const g of s.gems) { if (g.w <= 1e-3) continue; const d1 = Math.hypot(g.x - px1, g.y - py1), d0 = Math.hypot(g.x - px0, g.y - py0); if (d0 > RG && d1 > RG) continue; gemFeat(d1, d0, g.v, 0, gf, 0); let z = 0; for (let k = 0; k < GF; k++) z += F.gemW[k] * gf[k]; const pc = sig(z); earn += g.w * pc * g.v; g.w *= 1 - pc; }
  for (const h of s.hearts) { if (h.w <= 1e-3) continue; const d1 = Math.hypot(h.x - px1, h.y - py1), d0 = Math.hypot(h.x - px0, h.y - py0); if (d0 > RG && d1 > RG) continue; gemFeat(d1, d0, 0, 1, gf, 0); let z = 0; for (let k = 0; k < GF; k++) z += F.heartW[k] * gf[k]; const pc = sig(z); heal += h.w * pc * (F.healA * s.maxhp + F.healB); h.w *= 1 - pc; }
  s.enemies = en.filter((e, i) => !gone[i]);
  s.shots = s.shots.filter(p => p.x >= ar.x0 && p.x <= ar.x1 && p.y >= ar.y0 && p.y <= ar.y1);
  s.orders = s.orders.filter(o => o.t > 0); s.bombs0 = s.bombs0.filter(o => o.t > 0);
  const keepW = [];
  for (const w of s.warnings) {
    w.t -= F.kWarn;
    if (w.t > 0) { keepW.push(w); continue; }
    const sp = F.spawn[w.kind] || F.spawn._;
    s.enemies.push({ kind: w.kind, x: w.x, y: w.y, r: sp.r, state: sp.state, dir: null, aim: null, elite: false, boss: w.kind === 'boss', rush: false, carrying: false, shield: false, hpFrac: 1, vx: 0, vy: 0, vok: 0, slot: w.slot });
  }
  s.warnings = keepW;
  s.self.x = px1; s.self.y = py1; s.wfrac = Math.max(0, s.wfrac - F.kWarn / Math.max(1, s.wlen));
  return { p, m, earn, heal, pdx, pdy };
}
function rollout(M, s0, c, o, seed) {
  const s = cloneSim(s0), Ht = 4 * o.H;
  let D = 0, heal = 0, earn = 0, Pd = 0, pen = 0, none = 1;
  const hp0 = s.hp;
  for (let k = 0; k < o.H; k++) {
    const a = k < o.hold ? c : ruleVis(simView(s));
    const r = simStep(M, s, a, { sample: o.sample, seed, k, rm: o.rm, shotR: o.shotR, shotP: o.shotP, shotDmg: o.shotDmg, shotNet: o.shotNet, shotSub: o.shotSub });
    if (hp0 + heal - D - r.m <= 0) { const dP = (1 - Pd) * r.p; Pd += dP; pen += dP * (1 + (Ht - 4 * (k + 1)) / Ht); }
    D += r.p * r.m; heal += r.heal; earn += r.earn; none *= 1 - r.p;
  }
  return { c, u: o.wHp * (heal - D) - o.death * pen + o.wEarn * earn, hit: 1 - none, dmg: D, pd: Pd };
}

// ---------------- fwd_agent.mjs ----------------
// 两套配置。orig：第九步验收用的（noid_opts/L000.json 的 agent 字段），即上一版交接包（cc9c9ff）的走法。
// v2：第十一步（tools/jepa/SHOTS.md）定的，= orig 加上子弹几项，和 tools/jepa/shots_opts/v2.json 的 agent 字段相同：
//   shotR 14.5（像素，子弹半径 4 + 玩家半径 10 再加 0.5）、shotP 1、shotSub 4（每步分 4 份量距离）、shotNet false（子弹不进受伤网络，只靠几何判断）、
//   shotNear 60（60 像素内有正朝玩家飞的子弹，就跳过两道闸门、一定展开搜索）、shotNdir 16（这时候选方向从 8 个加到 16 个）。shotDmg 0 = 用数据里的平均伤害。
const ORIG = { H: 8, hold: 3, ndir: 8, far: 260, wHp: 1, wEarn: 0.05, death: 1000, gate: true, gateHit: 0.1, sticky: 0.3, sample: true, K: 1, rm: 400, follow: false,
  shotR: 0, shotP: 1, shotDmg: 0, shotNet: true, shotSub: 0, shotNear: 0, shotNdir: 0 };
export const PRESETS = { orig: ORIG, v2: { ...ORIG, shotR: 14.5, shotP: 1, shotSub: 4, shotNet: false, shotNear: 60, shotNdir: 16 } };
export const FWD_DEFAULTS = PRESETS.v2;

function cadence(agent, every, follow) {
  let left = 0, cur = 0, fol = false;
  agent.heavy = false;
  agent.act = v => {
    if (left <= 0) { cur = agent.decide(v); left = every; fol = follow && cur === ruleVis(v); agent.heavy = true; } else agent.heavy = false;
    left--;
    return fol ? ruleVis(v) : cur;
  };
  const r0 = agent.reset; agent.reset = () => { left = 0; r0(); };
  return agent;
}

// M：loadFwdFrom(...) 的返回值。opt：{ preset: 'v2'（默认）| 'orig', 其余字段覆盖该套配置的同名项 }。返回的对象：
//   decide(v)：做一次决策，返回 0–32；按研究里的节奏，每 4 tick 调一次（每波第一个战斗 tick 起）。
//   act(v)：每 tick 调一次，内部每 4 tick 调一次 decide，其余 tick 沿用上次结果。
//   reset()：每波开始（进入战斗前）调一次。
export function makeFwdAgent(M, opt = {}) {
  const base = PRESETS[opt.preset || 'v2']; if (!base) throw new Error('未知 preset ' + opt.preset);
  const { preset, ...rest } = opt, o = { ...base, ...rest, preset: opt.preset || 'v2' }, F = M.F;
  let prevV = null, prev = 0, lastA = 0, spdS = [], ctr = 0x1234567;
  const stats = { decisions: 0, planned: 0, searched: 0, changed: 0, rollouts: 0, hot: 0 };
  function speed() {   // 自己的速度（像素 / tick）：最近 16 次「上一步在动」的位移 / tick 的第 80 百分位；没有就用数据里的中位数
    if (!spdS.length) return F.speed0;
    const s = spdS.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(0.8 * s.length))];
  }
  function observe(v) {
    if (prevV && lastA && prevV.wave === v.wave) {
      const dt = v.tick - prevV.tick, ar = v.arena, m = F.wallMargin + 3, s0 = prevV.self, s1 = v.self;
      const inside = s => s.x > ar.x0 + m && s.x < ar.x1 - m && s.y > ar.y0 + m && s.y < ar.y1 - m;
      if (dt > 0 && dt <= 8 && inside(s0) && inside(s1)) { const d = Math.hypot(s1.x - s0.x, s1.y - s0.y) / dt; if (d > 0.05) { spdS.push(d); if (spdS.length > 16) spdS.shift(); } }
    }
  }
  function roll(sim, c, seeds) {
    let u = 0, hit = 0, pd = 0;
    for (const sd of seeds) { const r = rollout(M, sim, c, o, sd); u += r.u; hit = Math.max(hit, r.hit); pd = Math.max(pd, r.pd); stats.rollouts++; }
    return { c, u: u / seeds.length, hit, pd };
  }
  // v2：shotNear 像素内有可见子弹、而且正朝玩家飞（(玩家 − 子弹) · 子弹速度 > 0）
  function shotThreat(v) {
    if (!(o.shotNear > 0)) return false;
    const gx = v.self.x, gy = v.self.y, R2 = o.shotNear * o.shotNear;
    for (const p of v.shots) { const dx = gx - p.x, dy = gy - p.y; if (dx * dx + dy * dy < R2 && dx * p.vx + dy * p.vy > 0) return true; }
    return false;
  }
  function plan(v, vel, ra, hot) {
    const sim = initSim(v, vel, speed());
    const seeds = []; for (let k = 0; k < o.K; k++) { ctr ^= ctr << 13; ctr ^= ctr >>> 17; ctr ^= ctr << 5; seeds.push(ctr >>> 0); }
    const base = roll(sim, ra, seeds);
    if (o.gate && !hot && base.hit <= o.gateHit && base.pd < 1e-3) return ra;
    stats.searched++;
    const cands = new Set([0]);
    const nd = hot && o.shotNdir > 0 ? o.shotNdir : o.ndir;
    for (let k = 0; k < nd; k++) cands.add(1 + Math.round(k * 32 / nd) % 32);
    if (prev) cands.add(prev);
    const pick = [...v.gems, ...v.hearts].sort((a, b) => Math.hypot(a.x - v.self.x, a.y - v.self.y) - Math.hypot(b.x - v.self.x, b.y - v.self.y))[0];
    if (pick) cands.add(dirCode(pick.x - v.self.x, pick.y - v.self.y));
    cands.delete(ra);
    let best = base;
    for (const c of cands) { const r = roll(sim, c, seeds); if (r.c === prev) r.u += o.sticky; if (r.u > best.u + 1e-9) best = r; }
    return best.c;
  }
  function decide(v) {
    stats.decisions++;
    observe(v);
    const vel = matchVel(v, prevV), ra = ruleVis(v);
    let a = ra;
    const hot = shotThreat(v); if (hot) stats.hot++;
    if (hot || !(o.far > 0 && !visThreat(v, o.far))) { stats.planned++; a = plan(v, vel, ra, hot); if (a !== ra) stats.changed++; }
    prevV = v; prev = a; lastA = a; return a;
  }
  return cadence({ name: 'fwd', decide, speed, stats, opts: o, model: M, reset() { prev = 0; prevV = null; lastA = 0; } }, 4, !!o.follow);
}

// 一步到位：createMover({ manifest, bin }) → 走位器（同 makeFwdAgent 的返回值，默认 v2）；createMover(w, { preset: 'orig' }) → 原走法
export function createMover({ manifest, bin }, opt = {}) { return makeFwdAgent(loadFwdFrom(manifest, bin), opt); }

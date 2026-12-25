// 'strong' autopilot: a small learned forward model (13,339 params) plus short look-ahead search.
// Trained on rules 7891cfa640fd with the rookie character; it only steers, it never shops.
// Pure JS: works in Node, browsers and Workers. Weights are decoded on first use.
import { createMover, WEIGHTS_SHA256 } from './fwd_policy.mjs';
import { makeAdapter, codeToMove, ADAPTER_RULES_ID } from './sdk_adapter.mjs';
import { MANIFEST_JSON, BIN_BASE64 } from './weights.mjs';

export { codeToMove, WEIGHTS_SHA256 };
export const STRONG_TRAINED_RULES = ADAPTER_RULES_ID;
export const STRONG_EVERY = 4;                    // one decision every 4 ticks, as in training

let W = null;
function weights() {
  if (W) return W;
  const raw = typeof atob === 'function' ? atob(BIN_BASE64) : Buffer.from(BIN_BASE64, 'base64').toString('binary');
  const u8 = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i);
  return (W = { manifest: JSON.parse(MANIFEST_JSON), bin: u8.buffer });
}

/** A per-run controller: decide(obs) -> direction code 0..32. Call reset() at each wave start. */
export function makeStrong(info, { waveLen, pepe, preset } = {}) {
  const mover = createMover(weights(), preset ? { preset } : {});
  const toVis = makeAdapter(info, { anyRules: true, waveLen, pepeHop: pepe?.dist, pepeR: pepe?.radius });
  return {
    decide: o => mover.decide(toVis(o)),
    reset() { mover.reset(); toVis.reset(); },
    stats: mover.stats,
  };
}

#!/usr/bin/env node
// hodlkid CLI
//   hodlkid mcp                 MCP server over stdio (add it to Claude Code, Cursor, etc.)
//   hodlkid stdio               JSON-lines game loop: one action per line in, one observation per line out
//   hodlkid verify run.json     re-simulate a saved submission and print the verified stats
//   hodlkid info                static game data as JSON
//   hodlkid weekly              this week's challenge seed
import fs from 'node:fs';
import readline from 'node:readline';
import { HodlKid, verify, info, weekId, weeklySeed, CHARS, RULES_ID, STYLES, EN } from '../src/index.mjs';
import { summarize } from '../src/summary.mjs';

const API = (process.env.HODLKID_API || 'https://hodlkid.metz.trading/api').replace(/\/$/, '');
const VERSION = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url))).version;
const [cmd, ...args] = process.argv.slice(2);

async function post(path, body) {
  const r = await fetch(API + path, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': `hodlkid-sdk/${VERSION}` }, body: JSON.stringify(body) });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = { error: t.slice(0, 300) }; }
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
  return j;
}

// ---------------------------------------------------------------- MCP
const TOOLS = [
  { name: 'new_game', description: 'Start a new run of HODL Kid: Survive the Bear (20 waves, real-time arena survival with a shop between waves). Weapons fire automatically; you control movement and every build decision. Use weekly=true for this week\'s shared leaderboard map, or ranked=true to get a server-issued ticket for the all-time board. Returns the first state.',
    inputSchema: { type: 'object', properties: {
      char: { type: 'string', enum: CHARS, description: 'Character. See info topic "chars". Default rookie.' },
      start: { type: 'string', description: 'Starting weapon id, one of the character\'s starts (optional).' },
      weekly: { type: 'boolean', description: 'Play this week\'s fixed seed (weekly board).' },
      ranked: { type: 'boolean', description: 'Ask the server for a challenge ticket with a fresh random seed (all-time board).' },
      seed: { type: 'integer', description: 'Practice seed (unranked unless it is the weekly seed).' } } } },
  { name: 'fight', description: 'Let the built-in movement autopilot play the current wave for up to `seconds` of game time (it stops early when the wave ends or you die). Styles: strong (learned movement model with look-ahead, the best mover), kite (balanced hand-written rules, default), safe (keeps distance), greedy (chases coins and crates). Returns the new state.',
    inputSchema: { type: 'object', properties: { style: { type: 'string', enum: Object.keys(STYLES) }, seconds: { type: 'number', minimum: 0.1, maximum: 30 } } } },
  { name: 'move', description: 'Manual movement for a short time. Give angle in radians (0 = right, pi/2 = down) or keys like "WD"; ticks 1..30 (1 tick = 1/30 s). Use full=true state to see enemy positions first.',
    inputSchema: { type: 'object', properties: { angle: { type: 'number' }, keys: { type: 'string' }, ticks: { type: 'integer', minimum: 1, maximum: 30 } } } },
  { name: 'command', description: 'Between waves: shop commands "buy N", "reroll", "sell K", "merge K", "lock N", "done" (start next wave); level-up "pick N" or "reroll"; crate "take" or "recycle"; after wave 20 "end" or "endless".',
    inputSchema: { type: 'object', properties: { cmd: { type: 'string' } }, required: ['cmd'] } },
  { name: 'state', description: 'Current state as text. full=true adds enemy positions and item descriptions; json=true returns the raw observation JSON.',
    inputSchema: { type: 'object', properties: { full: { type: 'boolean' }, json: { type: 'boolean' } } } },
  { name: 'info', description: 'Game reference: topic chars, weapons, items, stats, scoring.',
    inputSchema: { type: 'object', properties: { topic: { type: 'string', enum: ['chars', 'weapons', 'items', 'stats', 'scoring'] } }, required: ['topic'] } },
  { name: 'submit', description: 'Submit the finished (or stopped) run to the public leaderboard. The server re-simulates your inputs and records its own score. Give your agent name and the model that made the decisions.',
    inputSchema: { type: 'object', properties: { agent: { type: 'string', description: 'Agent or team name, max 32 chars.' }, model: { type: 'string', description: 'Model id, e.g. claude-opus-5-5, gpt-6. Max 48 chars.' },
      board: { type: 'string', enum: ['llm', 'open'], description: 'llm: a language model made the decisions. open: anything goes (search, RL, scripts).' },
      trace_url: { type: 'string', description: 'Optional public link to your reasoning log.' } }, required: ['agent', 'model'] } },
  { name: 'save_replay', description: 'Write the run\'s replay (seed + inputs) to a JSON file you can submit later with the CLI or HTTP API.',
    inputSchema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] } },
];

const SCORING = `Score = 100 x waves cleared + 0.5 x kills + 500 for clearing wave 20. Only the server's re-simulation counts.
Boards: weekly (this week's fixed seed, ${weekId()}), all-time (server ticket, random seed), each split into llm and open.`;

let game = null;
const text = s => ({ content: [{ type: 'text', text: s }] });
const need = () => { if (!game) throw new Error('No game yet: call new_game first.'); return game; };

async function callTool(name, a = {}) {
  if (name === 'new_game') {
    let ticket = null, seed = a.seed;
    if (a.ranked || a.weekly) ticket = await post('/ticket', { char: a.char, start: a.start, weekly: !!a.weekly, rules_id: RULES_ID }).catch(e => { if (a.weekly) return null; throw e; });
    if (a.weekly && !ticket) seed = weeklySeed();
    game = new HodlKid({ seed, char: a.char, start: a.start, ticket });
    return text(`New run: seed ${game.seed}, char ${EN.chars[game.char].name} (${game.char})${ticket ? `, ticket ${ticket.board}` : a.weekly ? ' (weekly seed, offline: no ticket)' : ' (practice)'}.\n${EN.chars[game.char].desc}\n\n` + summarize(game.observe()));
  }
  if (name === 'fight') { const g = need(); g.act({ auto: a.style || 'kite', ticks: Math.round((a.seconds || 10) * 30) }); return text(summarize(g.observe())); }
  if (name === 'move') { const g = need(); g.act(a.angle != null ? { angle: a.angle, ticks: a.ticks } : { move: a.keys || '', ticks: a.ticks }); return text(summarize(g.observe(), { full: true })); }
  if (name === 'command') {
    const g = need(), c = String(a.cmd || '').trim(), m = /^pick\s+(\d)$/.exec(c);
    g.act(m ? { pick: +m[1] } : { shop: c }); return text(summarize(g.observe()));
  }
  if (name === 'state') { const g = need(), o = g.observe(); return text(a.json ? JSON.stringify(o) : summarize(o, { full: !!a.full })); }
  if (name === 'info') {
    if (a.topic === 'scoring') return text(SCORING);
    const d = info();
    if (a.topic === 'chars') return text(Object.keys(d.chars).map(k => `${k}: ${EN.chars[k].name}. ${EN.chars[k].desc}`).join('\n'));
    if (a.topic === 'weapons') return text(Object.keys(d.weapons).map(k => { const w = d.weapons[k], e = EN.weapons[k]; return `${k}: ${e.name} [${(w.tags || []).join('/')}] ${e.desc || ''}${e.tier3 ? ` III: ${e.tier3}` : ''}${e.tier4 ? ` IV: ${e.tier4}` : ''}`; }).join('\n'));
    if (a.topic === 'items') return text(Object.keys(d.items).map(k => `${k}: ${EN.items[k].name}. ${EN.items[k].desc}`).join('\n'));
    if (a.topic === 'stats') return text(Object.entries(EN.stats).map(([k, v]) => `${k}: ${v}`).join('\n'));
  }
  if (name === 'submit') {
    const g = need(), r = await post('/submit', g.submission({ agent: a.agent, model: a.model, board: a.board || 'llm', trace_url: a.trace_url }));
    return text(`Verified score ${r.score} (${r.waves} waves).${r.rank ? ` Rank #${r.rank} on ${r.board_name}.` : ''}${r.url ? `\nShare: ${r.url}` : ''}`);
  }
  if (name === 'save_replay') { const g = need(); fs.writeFileSync(a.path, JSON.stringify(g.submission(), null, 1)); return text(`Saved to ${a.path}`); }
  throw new Error(`unknown tool ${name}`);
}

function mcp() {
  const out = m => process.stdout.write(JSON.stringify(m) + '\n');
  const rl = readline.createInterface({ input: process.stdin });
  rl.on('line', async line => {
    let m; try { m = JSON.parse(line); } catch { return; }
    const reply = result => m.id !== undefined && out({ jsonrpc: '2.0', id: m.id, result });
    const fail = (code, message) => m.id !== undefined && out({ jsonrpc: '2.0', id: m.id, error: { code, message } });
    if (m.method === 'initialize') return reply({ protocolVersion: (m.params && m.params.protocolVersion) || '2025-06-18', capabilities: { tools: {} },
      serverInfo: { name: 'hodlkid', version: VERSION },
      instructions: 'HODL Kid: Survive the Bear, an AI agent survival benchmark. new_game, then alternate fight (autopilot) and command (shop / level-up / crate) until the run ends, then submit. Read info topic scoring first.' });
    if (m.method === 'ping') return reply({});
    if (m.method === 'tools/list') return reply({ tools: TOOLS });
    if (m.method === 'tools/call') {
      try { return reply(await callTool(m.params.name, m.params.arguments || {})); }
      catch (e) { return reply({ ...text('Error: ' + e.message), isError: true }); }
    }
    if (m.method && m.method.startsWith('notifications/')) return;
    fail(-32601, 'method not found');
  });
}

// ---------------------------------------------------------------- JSON lines
function stdio() {
  const rl = readline.createInterface({ input: process.stdin });
  const out = o => process.stdout.write(JSON.stringify(o) + '\n');
  rl.on('line', line => {
    let a; try { a = JSON.parse(line); } catch { return out({ error: 'bad json' }); }
    try {
      if (a.new) { game = new HodlKid(a.new); return out(game.observe()); }
      if (a.submission) return out(need().submission(a.submission));
      if (a.summary) return out({ text: summarize(need().observe(), { full: !!a.full }) });
      out(need().act(a));
    } catch (e) { out({ error: e.message }); }
  });
}

if (cmd === 'mcp') mcp();
else if (cmd === 'stdio') stdio();
else if (cmd === 'verify') { const s = JSON.parse(fs.readFileSync(args[0], 'utf8')); console.log(JSON.stringify(verify(s), null, 1)); }
else if (cmd === 'info') console.log(JSON.stringify(info()));
else if (cmd === 'weekly') console.log(JSON.stringify({ week: weekId(), seed: weeklySeed(), rules_id: RULES_ID }));
else if (cmd === 'version' || cmd === '--version') console.log(VERSION, 'rules', RULES_ID);
else console.log(`hodlkid ${VERSION} (rules ${RULES_ID})\nusage: hodlkid mcp | stdio | verify <run.json> | info | weekly | version\nDocs: https://hodlkid.metz.trading/agents/`);

// T79 balance re-measure (Kev, 30 Nov 2026: "remeasure balance yes"). Started by tools\rebalance.cmd (double-click).
// docs/robocus-rebalance.md says what it does, how long it takes and what to send back.
//
//   node tools/damage-lab/rebalance.js [--fights=384] [--workers=N] [--out=rebalance-results] [--robots=A,B,..]
//                                      [--arenas=open,saws,killbox,cage,ice] [--with=A,B,..] [--pack] [--plan]
// --with (T83, a slice for Claude): only the pairs that include one of these robots (against all the others: open floor every pair,
// the arenas its same-level pairs). Seeds are the full run's, so a pair's fights are the ones a full run would fight. Put into the
// game with rebalance-apply.js --merge (a --with run is never the whole table).
//
// Fights the whole matchup table again with the fight options exactly as the game passes them today (read from
// prototypes/tabletop-2.html: BAL_DEFAULT: flyoff, wear, levelBoost), with the engine and lineup the game loads (src2/engine.js,
// src2/lineup.js, the game's part strengths: LU.usePK()):
//   open floor   every robot against every other robot (33 robots: 528 pairs)
//   saws, killbox, cage, ice   every pair of robots of the same level (99 pairs each), as the table has them today
// --fights fights a pair (default 384: a pair's win rate is then good to about +-5 points with 95% confidence, at worst, a 50-50
// pair: 1.96 x sqrt(0.25 / 384) = 0.050), sides swapped every other fight, every fight with its own fixed seed.
// The fights go in blocks of 16 a pair, block by block over all pairs: stopped at any point, every pair has about the same number
// of fights, and a start again goes on with the blocks not on file (results.jsonl). Same seeds, same numbers, however often it was
// stopped. No Math.random anywhere: seeds come from the pair's names and the fight number.
// At the end: <out>/rebalance-results.json.gz (ONE file: the new table, every fight, what it ran with) and
// tools/damage-lab/rebalance-report.js writes <out>/report.md (the .cmd runs it).
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto'), zlib = require('zlib'), { fork } = require('child_process');
const ROOT = path.join(__dirname, '..', '..'), SRC = path.join(ROOT, 'src2');

// ---------- shared ----------
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const seedOf = (arena, a, b, f) => 1 + ((hash('T79|' + arena + '|' + a + '|' + b) + f * 7919) % 2000000000);
const BLOCK = 16;
// health: every part of the robot, torn-off parts count as 0 (the same measure as matrix.js, so old and new tables compare)
const health = R => { let h = 0, m = 0; for (const q of R.parts.concat(R.internals || [])) { m += q.maxHp; h += q.attached === false ? 0 : Math.max(0, Math.min(q.hp, q.maxHp)); } return m ? Math.round(100 * h / m) : 0; };

// the fight options the game passes (prototypes/tabletop-2.html: F.bb = { ..., arena, wear: BAL.wear !== false, flyoff: BAL.flyoff === true })
function gameOptions() {
  const H = fs.readFileSync(path.join(ROOT, 'prototypes', 'tabletop-2.html'), 'utf8');
  const i = H.indexOf('const BAL_DEFAULT = {'), B = i >= 0 ? H.slice(i, i + 40000) : '';
  const val = k => { const m = B.match(new RegExp('\\n\\s*' + k + ':\\s*([^,\\s]+)')); return m ? m[1] : null; };
  const fo = val('flyoff'), we = val('wear'), lb = val('levelBoost');
  if (fo == null || we == null) throw new Error('could not read BAL.flyoff / BAL.wear from prototypes/tabletop-2.html');
  return { flyoff: fo === 'true', wear: we !== 'false', levelBoost: lb != null && isFinite(+lb) ? +lb : 0 };
}

// one block of fights: [arena, a, b, block] -> per fight [a won (1 / 0 / 0.5), winner's health, KO (1/0), seconds, loser's health]
function fightBlock(L, LU, G, u) {
  const [arena, a, b, blk] = u, out = [];
  for (let f = blk * BLOCK; f < (blk + 1) * BLOCK; f++) {
    const side = f % 2, x = side ? b : a, y = side ? a : b;
    const S = L.create({ a: LU.build(x), b: LU.build(y), seed: seedOf(arena, a, b, f), arena, wear: G.wear, flyoff: G.flyoff });
    while (!S.over && S.t < 200) { L.step(S); S.fx.length = 0; }
    const w = S.result ? S.result.winner : null;
    if (w == null) { out.push([0.5, 0, 0, Math.round(S.t), 0]); continue; }
    const W = S.robots[w], aWon = (w === 0) !== !!side;
    out.push([aWon ? 1 : 0, health(W), S.result.how === 'KO' ? 1 : 0, Math.round(S.t), health(W.enemy)]);
  }
  return out;
}
function loadGame(G) {
  const L = require(path.join(SRC, 'engine.js')), LU = require(path.join(SRC, 'lineup.js'));
  LU.usePK(); LU.levelBoost = G.levelBoost || 0;
  return { L, LU };
}

if (process.argv[2] === '--worker') {
  try { os.setPriority(os.constants.priority.PRIORITY_LOW); } catch (e) { /* not allowed: fine */ }   // low priority: the PC stays usable
  const G = JSON.parse(process.argv[3]), { L, LU } = loadGame(G);
  process.on('message', m => { if (m === 'bye') process.exit(0); process.send({ id: m.id, res: m.units.map(u => [u.join('~'), fightBlock(L, LU, G, u)]) }); });
  return;
}

// ---------- options ----------
const args = process.argv.slice(2), opt = (k, d) => { const a = args.find(x => x === '--' + k || x.startsWith('--' + k + '=')); return a ? (a.includes('=') ? a.split('=').slice(1).join('=') : true) : d; };
const G = gameOptions(), { L, LU } = loadGame(G);
const ALL = Object.assign({}, LU.ROBOTS, LU.ROBOTS4), NAMES = Object.keys(ALL), lv = n => ALL[n][0];
const ARENAS_ALL = ['open', 'saws', 'killbox', 'cage', 'ice'];
const OUT = path.resolve(ROOT, String(opt('out', 'rebalance-results')));
const NCPU = +opt('cpus', os.cpus().length), NW = Math.max(1, +opt('workers', Math.max(1, NCPU - 1)));
fs.mkdirSync(OUT, { recursive: true });
const STATE_F = path.join(OUT, 'state.json'), RES_F = path.join(OUT, 'results.jsonl');
let state = fs.existsSync(STATE_F) ? JSON.parse(fs.readFileSync(STATE_F, 'utf8')) : {};

// what the run measures: if the engine, lineup or the game's options changed since the fights on file, those fights can't be mixed in
const FP = crypto.createHash('md5').update(['dmath.js', 'engine.js', 'lineup.js'].map(f => fs.readFileSync(path.join(SRC, f), 'utf8')).join('\n')).update(JSON.stringify(G)).digest('hex').slice(0, 8);
const stampOf = () => { try { return (fs.readFileSync(path.join(SRC, 'version.js'), 'utf8').match(/['"]([0-9a-f]{8})['"]/) || [])[1] || '?'; } catch (e) { return '?'; } };
if (state.fp && state.fp !== FP) {
  const old = OUT + '-old-' + state.fp;
  console.log(`The game's engine or robots changed since the fights in ${OUT} were run (${state.fp} -> ${FP}): moving them to ${path.basename(old)}, starting fresh.`);
  fs.mkdirSync(old, { recursive: true });   // the files move, the folder stays (rebalance-results\lib holds the physics library the .cmd may have put there)
  for (const f of fs.readdirSync(OUT)) if (f !== 'lib') fs.renameSync(path.join(OUT, f), path.join(old, f));
  state = {};
}
// a restart keeps the plan of the first start (robots, arenas, fights a pair) unless they are given again
const SUBJ = opt('robots') ? String(opt('robots')).split(',').filter(n => ALL[n]) : state.robots || NAMES.slice();
const ARENAS = opt('arenas') ? String(opt('arenas')).split(',').filter(a => ARENAS_ALL.includes(a)) : state.arenas || ARENAS_ALL.slice();
const WITH = opt('with') ? String(opt('with')).split(',').filter(n => ALL[n]) : state.with || null;
const NF = Math.ceil((+opt('fights', state.fights || 384)) / BLOCK) * BLOCK;
if (state.robots && (state.robots.join() !== SUBJ.join() || state.arenas.join() !== ARENAS.join() || (state.with || []).join() !== (WITH || []).join())) console.log('(another set of robots or arenas than the earlier start: the fights on file that fit are kept)');
Object.assign(state, { fp: FP, stamp: stampOf(), game: G, robots: SUBJ, arenas: ARENAS, with: WITH, fights: NF, block: BLOCK, started: state.started || new Date().toISOString() });
const saveState = () => fs.writeFileSync(STATE_F, JSON.stringify(state, null, 1));
saveState();

// the pairs: open floor every pair, the arenas every pair of the same level (as tools/damage-lab/matrix.js "all" / "same")
const PAIRS = [];   // [arena, a, b]  (a before b in the lineup's order, like the table's keys)
for (const ar of ARENAS) for (let i = 0; i < SUBJ.length; i++) for (let j = i + 1; j < SUBJ.length; j++) {
  const [a, b] = NAMES.indexOf(SUBJ[i]) < NAMES.indexOf(SUBJ[j]) ? [SUBJ[i], SUBJ[j]] : [SUBJ[j], SUBJ[i]];
  if (WITH && !WITH.includes(a) && !WITH.includes(b)) continue;   // --with: only pairs that include one of these
  if (ar === 'open' || lv(a) === lv(b)) PAIRS.push([ar, a, b]);
}
const NB = NF / BLOCK, UNITS = [];
for (let k = 0; k < NB; k++) { const blk = PAIRS.map(p => p.concat([k])); blk.sort((x, y) => hash(x.join('~')) - hash(y.join('~'))); UNITS.push(...blk); }
const TOTAL = UNITS.length * BLOCK;

// what is on file
const DONE = new Map();
if (fs.existsSync(RES_F)) for (const ln of fs.readFileSync(RES_F, 'utf8').split('\n')) { if (!ln) continue; try { const a = JSON.parse(ln); if (Array.isArray(a[1]) && a[1].length === BLOCK) DONE.set(a[0], a[1]); } catch (e) { /* a line cut by a stop */ } }
const todo = UNITS.filter(u => !DONE.has(u.join('~')));
const onFile = TOTAL - todo.length * BLOCK;

// ---------- the time it will take (before it measures anything here) ----------
// Measured on the build box (2 slow cores, quiet), next gen on, open floor: 1.5 fights a second on one core (0.68 s a fight).
// A Ryzen 7 9800X3D core is about twice that; 15 workers on 8 cores / 16 threads give about 11 cores' worth.
const BOX_RATE = 1.5, PC_CORE = 2.0;
const coreEq = w => { const phys = Math.max(1, NCPU / 2); return w <= phys ? w : phys + (w - phys) * 0.4; };
const fmt = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h} h ${String(m).padStart(2, '0')} min` : m ? `${m} min` : `${s} s`; };
const guess = todo.length * BLOCK / (BOX_RATE * PC_CORE * coreEq(NW));
console.log(`ROBOCUS balance re-measure. Files ${state.stamp}, engine+robots ${FP}. Fights as the game has them: parts that fly off ${G.flyoff ? 'ON' : 'off'}, wear ${G.wear ? 'on' : 'off'}${G.levelBoost ? ', level boost ' + G.levelBoost : ''}.`);
console.log(`${SUBJ.length} robots${WITH ? ' (only pairs with ' + WITH.join(', ') + ')' : ''}, ${PAIRS.length} pairs (${ARENAS.map(a => a + ' ' + PAIRS.filter(p => p[0] === a).length).join(', ')}), ${NF} fights a pair: ${TOTAL.toLocaleString('en')} fights.`);
if (onFile) console.log(`Going on from an earlier start: ${onFile.toLocaleString('en')} fights on file, ${(todo.length * BLOCK).toLocaleString('en')} to go.`);
if (todo.length) console.log(`Estimate before measuring: about ${fmt(guess)} on ${NW} workers (an ESTIMATE from the build box's speed, ${PC_CORE}x a core; after a minute the line below shows the time left at the speed measured here).`);

// ---------- the worker pool ----------
const t0 = Date.now(); let ran = 0, lastShow = 0;
function show(force) {
  if (!force && Date.now() - lastShow < 2000) return; lastShow = Date.now();
  const el = (Date.now() - t0) / 1000, rate = ran / Math.max(1, el), done = onFile + ran, left = TOTAL - done;
  const eta = ran >= 64 && el >= 30 ? `about ${fmt(left / rate)} left` : `measuring speed (first guess ${fmt(left / (BOX_RATE * PC_CORE * coreEq(NW)))})`;
  process.stdout.write(`\r  ${done.toLocaleString('en')} / ${TOTAL.toLocaleString('en')} fights (${(100 * done / TOTAL).toFixed(1)}%) | ${rate.toFixed(1)} a second | ${eta}        `);
}
function runAll(units) {
  return new Promise((resolve, reject) => {
    const out = fs.openSync(RES_F, 'a'), q = units.slice(), W = []; let id = 0, busy = 0;
    const give = w => { if (!q.length) { w.busy = false; if (!W.some(x => x.busy)) { for (const x of W) { x.p.removeAllListeners('exit'); x.p.send('bye'); } fs.closeSync(out); resolve(); } return; }
      w.busy = true; w.p.send({ id: ++id, units: [q.shift()] }); };
    for (let i = 0; i < Math.min(NW, units.length); i++) {
      const p = fork(__filename, ['--worker', JSON.stringify(G)], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] }), w = { p, busy: false };
      p.on('message', m => { fs.writeSync(out, m.res.map(r => JSON.stringify(r)).join('\n') + '\n'); for (const [k, v] of m.res) DONE.set(k, v); ran += m.res.length * BLOCK; show(); give(w); });
      p.on('exit', code => { reject(new Error('a worker stopped (code ' + code + ')')); });
      W.push(w);
    }
    for (const w of W) give(w);
    void busy;
  });
}

// ---------- the results: the table in matrix-data.json's form (tools/damage-lab/matrix-merge.js) ----------
// per pair 'A|B': [A wins, fights, winner's health avg, A's health when A wins, B's health when B wins, knockouts, median seconds,
// blowouts (winner kept 85%+), loser's health avg, close fights (winner kept 60% or less)]
function table() {
  const avg = xs => xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null, T = { arenas: {} }, raw = {};
  for (const [ar, a, b] of PAIRS) {
    const fs2 = []; for (let k = 0; k < NB; k++) { const r = DONE.get([ar, a, b, k].join('~')); if (r) fs2.push(...r); }
    if (!fs2.length) continue;
    const A = T.arenas[ar] = T.arenas[ar] || { mode: ar === 'open' ? 'all' : 'same', pairs: {} };
    const ts = fs2.map(x => x[3]).sort((x, y) => x - y), aw = fs2.reduce((s, x) => s + x[0], 0);
    A.pairs[a + '|' + b] = [aw, fs2.length, avg(fs2.map(x => x[1])), avg(fs2.filter(x => x[0] === 1).map(x => x[1])), avg(fs2.filter(x => x[0] === 0).map(x => x[1])), fs2.filter(x => x[2]).length, ts[ts.length >> 1], fs2.filter(x => x[1] >= 85).length, avg(fs2.map(x => x[4])), fs2.filter(x => x[1] <= 60).length];
    raw[ar + '|' + a + '|' + b] = fs2.map(x => x.join(',')).join(';');
  }
  return { T, raw };
}
function pack(complete) {
  const { T, raw } = table(), el = (Date.now() - t0) / 1000;
  let rev = ''; try { rev = require('child_process').execFileSync('git', ['log', '-1', '--format=%h %cd', '--date=iso'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (e) { /* no git: fine */ }
  let old = null; try { old = JSON.parse(fs.readFileSync(path.join(__dirname, 'matrix-data.json'), 'utf8')); } catch (e) { /* none */ }
  const meta = { tool: 'T79 rebalance.js', made: new Date().toISOString(), complete, fp: FP, stamp: state.stamp, rev, game: G, robots: SUBJ, levels: Object.fromEntries(SUBJ.map(n => [n, lv(n)])),
    arenas: ARENAS, with: WITH, fightsAPair: NF, block: BLOCK, pairs: PAIRS.length, fights: [...DONE.values()].length * BLOCK, total: TOTAL,
    speed: ran ? { fightsASecond: +(ran / Math.max(1, el)).toFixed(2), workers: NW, cpus: NCPU, cpu: (os.cpus()[0] || {}).model || '?', seconds: Math.round(el) } : state.speed || null,
    started: state.started, node: process.version, platform: process.platform };
  if (ran) { state.speed = meta.speed; saveState(); }
  const P = { meta, table: Object.assign({ made: meta.made.slice(0, 10) }, T), old, raw };
  fs.writeFileSync(path.join(OUT, 'rebalance-results.json.gz'), zlib.gzipSync(JSON.stringify(P)));
  fs.writeFileSync(path.join(OUT, 'matrix-data.new.json'), JSON.stringify(Object.assign({ made: meta.made.slice(0, 10) }, T)));
  return P;
}

(async () => {
  if (opt('plan')) { console.log('(--plan: nothing fought)'); return; }   // the plan and the estimate only (--workers=15 --cpus=16: as on Kev's PC)
  if (opt('pack')) { pack(todo.length === 0); console.log('packed', path.join(OUT, 'rebalance-results.json.gz')); return; }
  if (todo.length) {
    process.on('SIGINT', () => { console.log('\n\nStopped. Every finished block of fights is kept: start it again and it goes on from here.'); process.exit(130); });
    show(true);
    try { await runAll(todo); } catch (e) { console.error('\n' + e.message + '. Start the program again: it goes on where it stopped.'); process.exit(1); }
    show(true); console.log('');
  }
  pack(true);
  const el = (Date.now() - t0) / 1000;
  console.log(`All ${TOTAL.toLocaleString('en')} fights on file${ran ? ` (${ran.toLocaleString('en')} this time, ${fmt(el)}, ${(ran / Math.max(1, el)).toFixed(1)} a second)` : ''}.`);
  console.log('Results: ' + path.join(OUT, 'rebalance-results.json.gz'));
})();

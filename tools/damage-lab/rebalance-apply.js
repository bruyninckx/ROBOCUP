// T79: put a balance re-measure (tools/damage-lab/rebalance.js, Kev's run) into the game. For Claude, not for Kev.
//   node tools/damage-lab/rebalance-apply.js <results folder or rebalance-results.json.gz> [--root=<repo copy>] [--merge] [--force] [--no-build]
// Writes <root>/tools/damage-lab/matrix-data.json from the run (the form tools/damage-lab/matrix-merge.js writes), then runs
// python3 tools/damage-lab/build.py there (src2/matrix.js, the Lineup Arena and Contact Lab pages, the files stamp).
//   --root    the repo copy to write into (default: this one). Use a scratch copy to try it.
//   --merge   only the pairs the run measured are replaced, every other pair of today's table stays (for a slice; a full run
//             replaces the whole table, and a run that is not complete or not every robot is refused without --merge)
//   --force   apply even when the engine, the robots or the game's fight options in <root> are not what the run fought with
// What it refreshes and what it does not: printed at the end (and docs/robocus-rebalance.md).
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process');
const { load } = require('./rebalance-report.js');
const args = process.argv.slice(2), flag = k => args.includes('--' + k), val = k => { const a = args.find(x => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : null; };
const src = args.find(a => !a.startsWith('--'));
if (!src) { console.log('usage: node tools/damage-lab/rebalance-apply.js <results> [--root=dir] [--merge] [--force] [--no-build]'); process.exit(2); }
const ROOT = path.resolve(val('root') || path.join(__dirname, '..', '..')), DL = path.join(ROOT, 'tools', 'damage-lab'), SRC = path.join(ROOT, 'src2');
const { P } = load(path.resolve(src)), M = P.meta;
const die = m => { console.error('NOT APPLIED: ' + m); process.exit(1); };

// the same fingerprint rebalance.js keeps (engine, lineup, deterministic maths, the game's fight options)
function gameOptions() {
  const H = fs.readFileSync(path.join(ROOT, 'prototypes', 'tabletop-2.html'), 'utf8'), B = H.slice(H.indexOf('const BAL_DEFAULT = {'), H.indexOf('const BAL_DEFAULT = {') + 40000);
  const v = k => { const m = B.match(new RegExp('\\n\\s*' + k + ':\\s*([^,\\s]+)')); return m ? m[1] : null; };
  const lb = v('levelBoost'); return { flyoff: v('flyoff') === 'true', wear: v('wear') !== 'false', levelBoost: lb != null && isFinite(+lb) ? +lb : 0 };
}
const FP = crypto.createHash('md5').update(['dmath.js', 'engine.js', 'lineup.js'].map(f => fs.readFileSync(path.join(SRC, f), 'utf8')).join('\n')).update(JSON.stringify(gameOptions())).digest('hex').slice(0, 8);
if (FP !== M.fp) { const m = `the run fought with engine+robots ${M.fp}, ${ROOT} has ${FP} (the engine, the robots or the game's fight options changed since)`; if (!flag('force')) die(m + '. Run it again, or --force.'); console.log('WARNING: ' + m); }
const LU = require(path.join(SRC, 'lineup.js')), NAMES = Object.keys(Object.assign({}, LU.ROBOTS, LU.ROBOTS4));
const full = M.complete && !(M.with && M.with.length) && NAMES.every(n => M.robots.includes(n)) && ['open', 'saws', 'killbox', 'cage', 'ice'].every(a => M.arenas.includes(a));
if (!full && !flag('merge')) die(`the run is ${M.with && M.with.length ? 'a slice (only pairs with ' + M.with.join(', ') + ') and ' : ''}${M.complete ? '' : 'not complete and '}${NAMES.every(n => M.robots.includes(n)) ? '' : 'not every robot (' + M.robots.length + ' of ' + NAMES.length + ') and '}not the whole table: use --merge to replace only its pairs.`);

const F = path.join(DL, 'matrix-data.json'), OLD = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, 'utf8')) : { arenas: {} };
const how = { tool: 'T79 rebalance.js', run: M.made, fights: M.fights, fightsAPair: M.fightsAPair, fp: M.fp, stamp: M.stamp, flyoff: M.game.flyoff, wear: M.game.wear, merged: !full };
let T;
if (full) T = { made: M.made.slice(0, 10), how, arenas: P.table.arenas };
else { T = JSON.parse(JSON.stringify(OLD)); T.made = M.made.slice(0, 10); T.how = how; let n = 0;
  for (const [ar, A] of Object.entries(P.table.arenas)) { const D = T.arenas[ar] = T.arenas[ar] || { mode: A.mode, pairs: {} };
    for (const [k, x] of Object.entries(A.pairs)) { const [a, b] = k.split('|'); delete D.pairs[b + '|' + a]; D.pairs[k] = x; n++; } }
  console.log(`merged ${n} pairs of the run into today's table (the other pairs stay as they were)`); }
fs.writeFileSync(F, JSON.stringify(T));
const cnt = X => Object.entries(X.arenas).map(([a, A]) => a + ' ' + Object.keys(A.pairs).length + ' pairs / ' + Object.values(A.pairs).reduce((s, x) => s + x[1], 0) + ' fights').join(', ');
console.log('wrote ' + F + ': ' + cnt(T) + '  (was ' + cnt(OLD) + ')');
if (!flag('no-build')) { console.log(execFileSync('python3', [path.join(DL, 'build.py')], { cwd: ROOT, encoding: 'utf8' }).trim()); }

console.log(`
REFRESHED by this run (they read the matchup table, src2/matrix.js):
  - the bookie's formula odds for robots as they come (pairP / mxP), and from them the odds with parts and damage (the table is their base)
  - what a level gap usually gives (MX_EXP), the counter tags (Counter pick / Bad matchup, BAL.counterTag) and the scout panel's chips
  - the power map: each robot's place (Bradley-Terry rating from the table), its tough-matchup and counter marks, the level-up %
  - the AI's choices where they use the odds above (who to send, bets, bids that weigh the odds); robot value does not read the table
  - the Lineup Arena's and the Contact Lab's matchup overview (prototypes/lineup-arena.html, contact-lab.html)
NOT refreshed (separate measurements, still from before next gen):
  - PART_FIT / EPIC / TRIPLE (great and poor fits, epic combos, giant-slayer builds): the combo hunt, tools\\combo-hunt.cmd
    (tools/damage-lab/combo-hunt.js; since T83 it fights with the game's options: next gen on, wear on)
  - what a lost piece costs (src2/repair.js PIECE_WINS): tools/damage-lab/flyoff.js gone <robot> 4 --game, then flyoff.js piecewins
    (docs/robocus-flyoff-game.md; re-measured with next gen on in T83, 2 Dec)
  - what carried damage costs (BODY_COST, DRIVE_LOST, MARK_COST in src2/repair.js): wear-study.js / wear-fit.js / markcost.js
  - the strength model's level and part values (LEVEL, PART, LEG, CHIP in src2/repair.js): parttest.js / chipfit.js
  - arena fits (ARENA_FIT), free-for-all and 2v2 tags (FFA_FIT, TEAM_FIT), style tags and hard hitters: wear-tables.js jobs
    arenafit, ffa, tv (tag-sim2.js), all without flyoff today
Next: read report.md, then (when Kev agrees) commit tools/damage-lab/matrix-data.json, src2/matrix.js, src2/version.js and the pages
build.py changed, a CHANGES line and BUILD string in prototypes/tabletop-2.html, and run the checks of AGENTS.md 4.3.`);

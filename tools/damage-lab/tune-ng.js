// T81 (30 Nov 2026, Kev: "1 and 2 yes"): tuning after the next-gen re-measure. Fights as the game has them (flyoff on, shapes
// follow, wear on), with next-gen-only levers changed at run time, so a candidate can be measured before it goes into engine.js.
//
//   node tune-ng.js field <robots|all> [--per=8] [--vs=<level>] [--shard=i/n] [--var=<name>] [--set=PATH=JSON;PATH=JSON] [--opt=keep|noshapes|ngoff] > out.jsonl
//       each robot against every other robot of the lineup (or only those of level --vs), --per fights an opponent, sides swapped
//       every other fight; seeds as tools/damage-lab/rebalance.js (the pair's names and the fight number; f from 1000 up, so they
//       are not the fights of Kev's run)
//   node tune-ng.js pairs A:B,A:C [--per=96] [--arena=open] ...           the same for listed pairs
//   node tune-ng.js report out.jsonl ...                                   win % per robot and variant, 95% ranges, paired change
//
// --set changes the engine's next-gen tables before the fights, e.g. --set='FLYOFF.Pogo.pool=120;NG_BODY.Pincher.extHp=0.15'.
// --opt=keep: the robot's piece never comes off; noshapes: flyoff on, old body shapes (both robots); noown: only its own old shape; ngoff: next gen off (the old game).
// Only the measured robot gets --opt (its opponents fight as in the game). --dir=src2 uses the game's copy of the files.
'use strict';
const path = require('path'), fs = require('fs');
const args = process.argv.slice(2), opt = (k, d) => { const a = args.find(x => x === '--' + k || x.startsWith('--' + k + '=')); return a ? (a.includes('=') ? a.split('=').slice(1).join('=') : true) : d; };
if (args[0] === 'report') { report(args.slice(1).filter(a => !a.startsWith('--'))); return; }
const DIR = opt('dir') === 'src2' ? path.join(__dirname, '..', '..', 'src2') : __dirname;
const L = require(path.join(DIR, 'engine.js')), LU = require(path.join(DIR, 'lineup.js')); LU.usePK();
const ALL = Object.assign({}, LU.ROBOTS, LU.ROBOTS4), NAMES = Object.keys(ALL), lv = n => ALL[n][0];
const SET = String(opt('set', '')).split(';').filter(Boolean);
for (const s of SET) { const i = s.indexOf('='), p = s.slice(0, i).split('.'), v = JSON.parse(s.slice(i + 1)); let o = L[p[0]] || (p[0] === 'ROBOTS' ? ALL : null); for (const k of p.slice(1, -1)) o = o[k]; o[p[p.length - 1]] = v; }
const VAR = opt('var', SET.length ? SET.join(';') : 'base'), OPT = opt('opt', ''), PER = +opt('per', 8), [si, sn] = String(opt('shard', '0/1')).split('/').map(Number);
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const seedOf = (arena, a, b, f) => 1 + ((hash('T79|' + arena + '|' + a + '|' + b) + f * 7919) % 2000000000);
let jobs = [];
if (args[0] === 'field') { const who = args[1] === 'all' ? NAMES : args[1].split(','), vs = opt('vs', null);
  for (const n of who) for (const o of NAMES) if (o !== n && (vs == null || lv(o) === +vs)) jobs.push([opt('arena', 'open'), n, o]); }
else if (args[0] === 'pairs') { for (const p of args[1].split(',')) { const [a, b, ar] = p.split(':'); jobs.push([ar || opt('arena', 'open'), a, b]); } }
else { console.error('usage: see the top of the file'); process.exit(1); }
let job = 0; const NGB0 = {};
for (const [arena, name, opp] of jobs) for (let k = 0; k < PER; k++) {
  if (job++ % sn !== si) continue;
  const f = 1000 + k, swap = k % 2 === 1, a0 = name < opp ? name : opp, b0 = name < opp ? opp : name, seed = seedOf(arena, a0, b0, f);
  const me = LU.build(name), them = LU.build(opp);
  if (OPT === 'keep') me.flyoffKeep = true;
  const o = { a: swap ? them : me, b: swap ? me : them, seed, arena, wear: true, flyoff: OPT !== 'ngoff' };
  if (OPT === 'noshapes') o.shapes = false;
  if (OPT === 'noown') { NGB0[name] = NGB0[name] || L.NG_BODY[name]; delete L.NG_BODY[name]; }   // its own old shape, the field's new ones
  const S = L.create(o); if (OPT === 'noown' && NGB0[name]) L.NG_BODY[name] = NGB0[name];
  const R = S.robots[swap ? 1 : 0], E = S.robots[swap ? 0 : 1];
  while (!S.over && S.t < 200) { L.step(S); S.fx.length = 0; }
  const w = S.result ? S.result.winner : null;
  console.log(JSON.stringify({ v: VAR + (OPT ? '|' + OPT : ''), arena, name, opp, olv: lv(opp), f, win: w == null ? 0.5 : w === R.id ? 1 : 0, t: Math.round(S.t), ko: S.result && S.result.how === 'KO' ? 1 : 0,
    foOff: R.fo && R.fo.n > 0 ? 1 : 0, foOffT: R.fo && R.fo.n > 0 && R.fo.offT != null ? +(+R.fo.offT).toFixed(1) : null, eFoOff: E.fo && E.fo.n > 0 ? 1 : 0, lostExt: R.parts.filter(q => q.ext && !q.attached).length }));
}
function report(files) {
  const rows = files.flatMap(f => fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)));
  const by = {}; for (const r of rows) { const k = r.name + '\t' + r.v + (r.arena !== 'open' ? '\t' + r.arena : ''); (by[k] = by[k] || []).push(r); }
  const m = (A, f) => A.reduce((a, x) => a + f(x), 0) / A.length, pc = x => (100 * x).toFixed(1), ci = (w, n) => 1.96 * Math.sqrt(Math.max(w * (1 - w), 0.01) / n);
  const base = {}; for (const r of rows) if (r.v === 'base') base[r.name + '|' + r.opp + '|' + r.arena + '|' + r.f] = r.win;
  console.log('robot | variant | fights | win % (95%) | own level | a level up | piece off | hull piece torn | paired change vs base (95%)');
  for (const [k, A] of Object.entries(by).sort()) { const [n, v] = k.split('\t'), w = m(A, x => x.win), own = A.filter(x => x.olv === ALLV(n, A)), up = A.filter(x => x.olv === ALLV(n, A) + 1);
    const P = A.map(x => [base[x.name + '|' + x.opp + '|' + x.arena + '|' + x.f], x.win]).filter(p => p[0] != null), d = P.map(p => p[1] - p[0]), md = d.length ? m(d, x => x) : 0, sd = d.length > 1 ? Math.sqrt(m(d, x => (x - md) ** 2) * d.length / (d.length - 1)) : 0;
    console.log(`${n} | ${k.split('\t').slice(1).join(' ')} | ${A.length} | ${pc(w)} ± ${pc(ci(w, A.length))} | ${own.length ? pc(m(own, x => x.win)) + ' (' + own.length + ')' : '-'} | ${up.length ? pc(m(up, x => x.win)) + ' (' + up.length + ')' : '-'} | ${pc(m(A, x => x.foOff))}% | ${pc(m(A, x => x.lostExt > 0 ? 1 : 0))}% | ${v !== 'base' && P.length ? (md >= 0 ? '+' : '') + pc(md) + ' ± ' + pc(1.96 * sd / Math.sqrt(P.length)) + ' (' + P.length + ')' : '-'}`); }
  function ALLV(n, A) { const LUx = require('./lineup.js'), X = Object.assign({}, LUx.ROBOTS, LUx.ROBOTS4); return X[n] ? X[n][0] : null; }
}

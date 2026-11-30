// T79: the report of a balance re-measure (tools/damage-lab/rebalance.js): old matchup table vs new, in plain markdown.
//   node tools/damage-lab/rebalance-report.js <results folder or rebalance-results.json.gz> [--old=matrix-data.json] [--final]
// Writes report.md next to the results file. The old table is the one that was in the game when the run started (inside the
// results file); --old= compares with another file (for example tools/damage-lab/matrix-data.json of today's main).
// --final (the .cmd): ends with the DONE line that names the files to send.
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const ROOT = path.join(__dirname, '..', '..');

function load(p) {
  const f = fs.statSync(p).isDirectory() ? path.join(p, 'rebalance-results.json.gz') : p;
  const buf = fs.readFileSync(f); return { file: f, P: JSON.parse((buf[0] === 0x1f ? zlib.gunzipSync(buf) : buf).toString('utf8')) };
}
// the game page's own numbers (bands, how far the bookie trusts the table, the counter and tough-matchup marks)
function pageConsts() {
  const C = { bands: [[0.75, 'Heavy favourite'], [0.58, 'Favourite'], [0.42, 'Even'], [0.25, 'Underdog'], [-1, 'Heavy underdog']], counterTrust: 1, counterTag: 0.4, toughTag: 0.2 };
  try {
    const H = fs.readFileSync(path.join(ROOT, 'prototypes', 'tabletop-2.html'), 'utf8');
    const bi = H.indexOf('const BANDS = ['), bs = bi >= 0 ? H.slice(bi, H.indexOf('];', bi)) : '';
    const b = [...bs.matchAll(/min:\s*(-?[\d.]+),\s*name:\s*'([^']+)'/g)].map(m => [+m[1], m[2]]); if (b.length >= 3) C.bands = b;
    const B = H.slice(H.indexOf('const BAL_DEFAULT = {'));
    for (const k of ['counterTrust', 'counterTag', 'toughTag']) { const m = B.match(new RegExp('\\n\\s*' + k + ':\\s*([\\d.]+)')); if (m) C[k] = +m[1]; }
  } catch (e) { /* defaults */ }
  return C;
}

function report(P, OLD, C) {
  const M = P.meta, names = M.robots, LV = M.levels, lv = n => LV[n];
  const NEW = P.table.arenas, O = (OLD && OLD.arenas) || {};
  const get = (T, ar, a, b) => { const X = T[ar] && T[ar].pairs; if (!X) return null; if (X[a + '|' + b]) return { w: X[a + '|' + b][0], n: X[a + '|' + b][1] }; if (X[b + '|' + a]) return { w: X[b + '|' + a][1] - X[b + '|' + a][0], n: X[b + '|' + a][1] }; return null; };
  const pc = x => x == null ? '-' : Math.round(100 * x) + '';
  const pm = (p, n) => n ? Math.round(100 * 1.96 * Math.sqrt(Math.max(p * (1 - p), 0.0625) / n)) : 0;
  const sg = x => (x > 0 ? '+' : x < 0 ? '−' : '±') + Math.abs(Math.round(x));
  const L = [];
  const nNew = Object.values(NEW).reduce((s, A) => s + Object.values(A.pairs).reduce((t, x) => t + x[1], 0), 0);
  const nOld = Object.values(O).reduce((s, A) => s + Object.values(A.pairs).reduce((t, x) => t + x[1], 0), 0);
  L.push('# ROBOCUS balance re-measure: the matchup table with next gen on', '');
  L.push(`Run of ${M.made.slice(0, 16).replace('T', ' ')} UTC${M.complete ? '' : ' (**NOT COMPLETE**: what was on file when it was packed)'}: ${M.fights.toLocaleString('en')} fights, ${names.length} robots, ${M.pairs} pairs (${M.arenas.join(', ')}), ${M.fightsAPair} fights a pair planned, sides swapped every fight.`);
  L.push(`Fights as the game has them: parts that fly off ${M.game.flyoff ? 'on' : 'OFF'} (body shapes follow), wear ${M.game.wear ? 'on' : 'OFF'}. Game files ${M.stamp}, engine+robots ${M.fp}${M.rev ? ', folder at ' + M.rev : ''}.`);
  if (M.speed) L.push(`Speed: ${M.speed.fightsASecond} fights a second on ${M.speed.workers} workers (${M.speed.cpu}, ${M.speed.cpus} logical processors).`);
  L.push(`Old table: made ${OLD ? OLD.made : '?'}, ${nOld.toLocaleString('en')} fights (wear on, next gen off). A pair's old win rate (20 fights) is good to about ±22 points; the new one (${M.fightsAPair}) to about ±${pm(0.5, M.fightsAPair)} (95%, a 50-50 pair). So most of a pair's change is the old table's noise; the robot and level numbers below (hundreds of fights) are what to read.`, '');

  // ---- the levels ----
  const step = (T, la, lb) => { let w = 0, n = 0; for (const a of names) for (const b of names) if (lv(a) === la && lv(b) === lb) { const x = get(T, 'open', a, b); if (x) { w += x.w; n += x.n; } } return n ? { p: w / n, n } : null; };
  L.push('## Do the levels still order the robots?', '', 'How often the higher level wins, open floor, robots as they come (no parts, no damage):', '', '| step | old | new | fights new |', '|---|---|---|---|');
  for (const [la, lb] of [[1, 0], [2, 1], [3, 2], [4, 3], [2, 0], [3, 1], [4, 2]]) { const o = step(O, la, lb), n = step(NEW, la, lb); if (!n) continue;
    L.push(`| ${lb} → ${la} | ${o ? pc(o.p) + '% ± ' + pm(o.p, o.n) : '-'} | ${pc(n.p)}% ± ${pm(n.p, n.n)} | ${n.n.toLocaleString('en')} |`); }
  // Bradley-Terry ratings from the open-floor table (the power map's way, tabletop-2.html pmBase): a robot out of order = rated
  // above the average of the level above, or below the average of the level below
  const bt = T => { const ix = {}, N = names.length, W = new Array(N).fill(0), pr = []; names.forEach((n, i) => { ix[n] = i; });
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { const x = get(T, 'open', names[i], names[j]); if (!x) continue; const n = x.n + 1, w = x.w + 0.5; pr.push([i, j, n]); W[i] += w; W[j] += n - w; }
    if (!pr.length) return null; let s = new Array(N).fill(1);
    for (let it = 0; it < 200; it++) { const D = new Array(N).fill(0); for (const [a, b, n] of pr) { const q = n / (s[a] + s[b]); D[a] += q; D[b] += q; }
      const ns = s.map((v, i) => D[i] ? W[i] / D[i] : v), g = Math.exp(ns.reduce((x, v) => x + Math.log(v), 0) / N); s = ns.map(v => v / g); }
    const R = {}; names.forEach((n, i) => { R[n] = Math.log(s[i]); }); return R; };
  const outOfOrder = R => { if (!R) return null; const avg = []; for (let l = 0; l <= 4; l++) { const a = names.filter(n => lv(n) === l).map(n => R[n]); avg[l] = a.length ? a.reduce((x, y) => x + y, 0) / a.length : null; }
    return { avg, list: names.filter(n => (avg[lv(n) + 1] != null && R[n] > avg[lv(n) + 1]) || (avg[lv(n) - 1] != null && R[n] < avg[lv(n) - 1])) }; };
  const btO = bt(O), btN = bt(NEW), ooO = outOfOrder(btO), ooN = outOfOrder(btN);
  if (ooN) { L.push('', `Rating per level (logits, the power map's fit; one level is about 0.62): ${ooN.avg.map((a, l) => a == null ? '' : 'L' + l + ' ' + (ooO && ooO.avg[l] != null ? ooO.avg[l].toFixed(2) + ' → ' : '') + a.toFixed(2)).filter(Boolean).join(', ')}.`);
    const ord = ooN.avg.filter(x => x != null).every((x, i, a) => !i || x > a[i - 1]);
    L.push(`Levels in order (each level's average above the one below): ${ord ? '**yes**' : '**NO**'}. Robots rated past the average of the next level (out of order): old ${ooO ? ooO.list.length + (ooO.list.length ? ' (' + ooO.list.join(', ') + ')' : '') : '-'}, new **${ooN.list.length}**${ooN.list.length ? ' (' + ooN.list.map(n => n + ' L' + lv(n)).join(', ') + ')' : ''}.`); }

  // ---- per robot ----
  const rob = (T, n, f) => { let w = 0, k = 0, c = 0; for (const o of names) if (o !== n && f(o)) { const x = get(T, 'open', n, o); if (x) { w += x.w / x.n; k += x.n; c++; } } return c ? { p: w / c, n: k, c } : null; };
  const rows = names.map(n => ({ n, l: lv(n), fo: rob(O, n, () => true), fn: rob(NEW, n, () => true), so: rob(O, n, o => lv(o) === lv(n)), sn: rob(NEW, n, o => lv(o) === lv(n)),
    uo: rob(O, n, o => lv(o) === lv(n) + 1), un: rob(NEW, n, o => lv(o) === lv(n) + 1), ro: btO && btO[n], rn: btN && btN[n] }));
  const d = r => r.fo && r.fn ? 100 * (r.fn.p - r.fo.p) : 0, se = r => r.fo && r.fn ? Math.round(100 * 1.96 * Math.sqrt(0.0625 * (1 / r.fo.n + 1 / r.fn.n) * 2)) : 0;   // the change's 95% range (pairs vary: a rough x2 on the variance)
  L.push('', '## Each robot against the field', '', 'Win % on open floor, every opponent counted equally. "field" = all the others, "own" = its own level, "up" = a level up. * = moved more than its range.', '',
    '| robot | lv | field old → new | change | own level | a level up |', '|---|---|---|---|---|---|');
  for (const r of rows.slice().sort((a, b) => a.l - b.l || (b.fn ? b.fn.p : 0) - (a.fn ? a.fn.p : 0))) {
    const ch = d(r), big = Math.abs(ch) > se(r) && r.fo;
    L.push(`| ${r.n} | ${r.l} | ${pc(r.fo && r.fo.p)} → ${pc(r.fn && r.fn.p)} | ${r.fo ? sg(ch) + ' ± ' + se(r) : '-'}${big ? ' *' : ''} | ${pc(r.so && r.so.p)} → ${pc(r.sn && r.sn.p)} | ${r.un ? pc(r.uo && r.uo.p) + ' → ' + pc(r.un.p) : '-'} |`); }
  const mv = rows.filter(r => r.fo && r.fn).sort((a, b) => Math.abs(d(b)) - Math.abs(d(a))).slice(0, 8);
  L.push('', '**Moved most:** ' + mv.map(r => `${r.n} ${sg(d(r))}`).join(', ') + '.');

  // ---- pairs: flips, bookie bands, counters ----
  const pairs = []; for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) { const a = names[i], b = names[j], o = get(O, 'open', a, b), n = get(NEW, 'open', a, b); if (o && n) pairs.push({ a, b, po: o.w / o.n, pn: n.w / n.n, no: o.n, nn: n.n }); }
  const flips = pairs.filter(p => (p.po - 0.5) * (p.pn - 0.5) < 0), clear = flips.filter(p => Math.abs(p.po - 0.5) >= 0.1 && Math.abs(p.pn - 0.5) >= 0.1);
  L.push('', '## Pairs that flipped (favourite ↔ underdog, open floor)', '', `${flips.length} of ${pairs.length} pairs changed side of 50%; **${clear.length}** clearly (60%+ on one side before, 60%+ on the other side now).`);
  if (clear.length) { L.push('', '| pair | old | new |', '|---|---|---|'); for (const p of clear.sort((x, y) => Math.abs(y.pn - y.po) - Math.abs(x.pn - x.po)).slice(0, 25)) L.push(`| ${p.a} (L${lv(p.a)}) vs ${p.b} (L${lv(p.b)}) | ${pc(p.po)}% | ${pc(p.pn)}% |`); }
  // the bookie's odds for two robots as they come (tabletop-2.html pairP with no parts and no damage: the table, pulled towards the
  // level gap by BAL.counterTrust, clamped)
  const expOf = T => { const by = {}; for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) { const x = get(T, 'open', names[i], names[j]); if (!x) continue; const p = x.w / x.n, g = lv(names[i]) - lv(names[j]); (by[g] = by[g] || []).push(p); (by[-g] = by[-g] || []).push(1 - p); }
    const o = {}; for (const g in by) o[g] = by[g].reduce((x, y) => x + y, 0) / by[g].length; return o; };
  const EO = expOf(O), EN = expOf(NEW), k = C.counterTrust;
  const bookie = (p, e) => { const mp = k < 1 && e != null ? e + k * (p - e) : p; return Math.max(0.03, Math.min(0.97, Math.max(0.04, Math.min(0.96, mp)))); };
  const band = p => C.bands.findIndex(x => p >= x[0]);
  let moved = 0, two = 0; const bl = [];
  for (const p of pairs) { const g = lv(p.a) - lv(p.b), bo = band(bookie(p.po, EO[g])), bn = band(bookie(p.pn, EN[g])); if (bo !== bn) { moved++; if (Math.abs(bo - bn) >= 2) two++; bl.push([p, bo, bn]); } }
  L.push('', '## The bookie\'s bands', '', `For two robots as they come, the bookie's odds are the table's (pulled towards the level gap ×${k}). **${moved} of ${pairs.length}** pairs change band (${C.bands.map(b => b[1]).join(' / ')}), ${two} by two bands or more.`);
  if (two) { L.push('', 'Two bands or more:', ''); for (const [p, bo, bn] of bl.filter(x => Math.abs(x[1] - x[2]) >= 2).slice(0, 20)) L.push(`- ${p.a} vs ${p.b}: ${C.bands[bo][1]} (${pc(p.po)}%) → ${C.bands[bn][1]} (${pc(p.pn)}%)`); }
  const tag = (p, E, a, b) => { const e = E[lv(a) - lv(b)]; if (e == null) return ''; const dd = p - e; return Math.abs(dd) >= C.counterTag - 1e-9 ? (dd > 0 ? 'counter' : 'countered') : dd >= C.toughTag - 1e-9 ? 'tough' : ''; };
  const ct = []; for (const p of pairs) { const to = tag(p.po, EO, p.a, p.b), tn = tag(p.pn, EN, p.a, p.b); if ((to === 'counter' || to === 'countered') !== (tn === 'counter' || tn === 'countered')) ct.push(`${p.a} vs ${p.b}: ${to || '-'} → ${tn || '-'} (${pc(p.po)}% → ${pc(p.pn)}%)`); }
  const nC = (E, key) => pairs.filter(p => { const t = tag(p[key], E, p.a, p.b); return t === 'counter' || t === 'countered'; }).length;
  L.push('', `**Counter tags** (⚠️, ${Math.round(100 * C.counterTag)}+ points off what the level gap gives): old ${nC(EO, 'po')}, new ${nC(EN, 'pn')}.` + (ct.length ? ' Changed:' : ''));
  for (const x of ct.slice(0, 25)) L.push('- ' + x);

  // ---- arenas ----
  const ars = Object.keys(NEW).filter(a => a !== 'open');
  if (ars.length) { L.push('', '## Arenas (same-level pairs)', '', 'Each robot\'s win % against its own level on that floor, old → new; listed when it moved 15+ points.', '');
    for (const ar of ars) { const ch = []; for (const n of names) { const f = T => { let w = 0, c = 0; for (const o of names) if (o !== n && lv(o) === lv(n)) { const x = get(T, ar, n, o); if (x) { w += x.w / x.n; c++; } } return c ? w / c : null; };
        const a = f(O), b = f(NEW); if (a != null && b != null && Math.abs(b - a) >= 0.15) ch.push(`${n} ${pc(a)} → ${pc(b)}`); }
      L.push(`- **${ar}** (${Object.keys(NEW[ar].pairs).length} pairs): ${ch.length ? ch.join(', ') : 'nobody moved 15+ points'}`); } }

  // ---- how fights end ----
  const ends = T => { const A = T.open; if (!A) return null; let n = 0, ko = 0, s = 0, wh = 0;   // only the pairs of this run's robots
    for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) { const x = A.pairs[names[i] + '|' + names[j]] || A.pairs[names[j] + '|' + names[i]]; if (!x) continue; n += x[1]; ko += x[5]; s += x[6] * x[1]; wh += (x[2] || 0) * x[1]; }
    return n ? { ko: ko / n, s: s / n, wh: wh / n } : null; };
  const eo = ends(O), en = ends(NEW);
  if (en) L.push('', '## How fights end (open floor)', '', `Knockouts ${eo ? pc(eo.ko) + '% → ' : ''}${pc(en.ko)}%; median fight length (pair average) ${eo ? Math.round(eo.s) + ' s → ' : ''}${Math.round(en.s)} s; the winner keeps ${eo ? Math.round(eo.wh) + '% → ' : ''}${Math.round(en.wh)}% of its health.`);
  L.push('', '## What this run refreshes', '', 'Applied with `tools/damage-lab/rebalance-apply.js`: the matchup table (`tools/damage-lab/matrix-data.json` → `src2/matrix.js`), so the bookie\'s formula odds for robots as they come, the power map (ratings, tough and counter marks), the counter tags and the Lineup Arena\'s overview. Not refreshed: PART_FIT / EPIC / TRIPLE (combo hunt), lost-piece costs (PIECE_WINS), damage costs, arena fits, free-for-all and 2v2 tags (see docs/robocus-rebalance.md).', '');
  return L.join('\n');
}

function main() {
  const args = process.argv.slice(2), src = args.find(a => !a.startsWith('--')) || path.join(ROOT, 'rebalance-results');
  const oldArg = (args.find(a => a.startsWith('--old=')) || '').slice(6);
  const { file, P } = load(src);
  const OLD = oldArg ? JSON.parse(fs.readFileSync(oldArg, 'utf8')) : P.old;
  const md = report(P, OLD, pageConsts()), out = path.join(path.dirname(file), 'report.md');
  fs.writeFileSync(out, md);
  console.log('Report: ' + out);
  if (args.includes('--final')) console.log(`\nDONE. Send these two files back to Claude (they are in the folder ${path.dirname(file)}):\n  rebalance-results.json.gz\n  report.md`);
}
if (require.main === module) main();
module.exports = { report, load, pageConsts };

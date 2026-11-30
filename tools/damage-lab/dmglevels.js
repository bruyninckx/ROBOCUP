// T74 damage levels (next gen): how long robots spend at each level in seeded fights (switch on, open floor, the tuned lineup).
// node dmglevels.js [fights=330] [shard=0/1] > out.jsonl     (one JSON line a fight: per robot the seconds at each level, the level at the end)
// node dmglevels.js report out.jsonl ...                     (the numbers for docs/robocus-damage-levels.md)
// Level of a robot = its worst zone (engine dmgLevels); time is counted while it is alive; a robot counted out ends as a wreck.
const L = require('./engine.js'), LU = require('./lineup.js'); LU.usePK();
const names = Object.keys(LU.ROBOTS).concat(Object.keys(LU.ROBOTS4)), args = process.argv.slice(2);
if (args[0] === 'report') { report(args.slice(1)); return; }
const N = +(args[0] || 330), [si, sn] = (args[1] || '0/1').split('/').map(Number), Z = ['drive', 'weapon', 'body'];
for (let f = 0; f < N; f++) {
  if (f % sn !== si) continue;
  const a = names[f % 33]; let b = names[(f * 7 + 3 + Math.floor(f / 33)) % 33]; if (b === a) b = names[(f + 1) % 33];
  const seed = 31000 + f * 97, S = L.create({ a: LU.build(a), b: LU.build(b), seed, arena: 'open', flyoff: true, countdown: 0 });
  const rob = S.robots.map(R => ({ name: R.name, t: [0, 0, 0, 0], z: { drive: [0, 0, 0, 0], weapon: [0, 0, 0, 0], body: [0, 0, 0, 0] }, first: [0, null, null, null] }));
  let k = 0; const dt = L.DT * 30;
  while (!S.over && S.t < 200) { L.step(S); S.fx.length = 0; if (++k % 30) continue;
    S.robots.forEach((R, i) => { if (!R.alive) return; const v = L.dmgLevels(R), o = rob[i]; o.t[v.max] += dt; for (const z of Z) o.z[z][v[z]] += dt; for (let l = 1; l <= v.max; l++) if (o.first[l] == null) o.first[l] = +S.t.toFixed(1); }); }
  S.robots.forEach((R, i) => { const v = L.dmgLevels(R), o = rob[i]; o.end = R.alive ? v.max : 'wreck'; o.endZ = Z.map(z => v[z]); o.t = o.t.map(x => +x.toFixed(2)); for (const z of Z) o.z[z] = o.z[z].map(x => +x.toFixed(2)); o.piece = R.fo ? R.fo.n : 0; o.pieceT = R.fo && R.fo.offT != null ? +R.fo.offT.toFixed(1) : null; o.lvAtPiece = null; });
  console.log(JSON.stringify({ f, seed, a, b, t: +S.t.toFixed(1), how: S.result ? S.result.how : '-', r: rob }));
}
function report(files) {
  const fs = require('fs'), rows = files.flatMap(f => fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)));
  const pc = x => (100 * x).toFixed(0) + '%', n = rows.length;
  const endMax = r => Math.max(...r.r.map(o => o.end === 'wreck' ? 4 : o.end)), seen = r => Math.max(...r.r.map(o => o.first.findIndex((x, l) => l > 0 && x == null) === -1 ? 3 : o.first.findIndex((x, l) => l > 0 && x == null) - 1));
  const sum = [0, 0, 0, 0]; let tt = 0; const zs = { drive: [0, 0, 0, 0], weapon: [0, 0, 0, 0], body: [0, 0, 0, 0] }; const ends = { 0: 0, 1: 0, 2: 0, 3: 0, wreck: 0 };
  for (const r of rows) for (const o of r.r) { o.t.forEach((x, l) => { sum[l] += x; tt += x; }); for (const z of Object.keys(zs)) o.z[z].forEach((x, l) => zs[z][l] += x); ends[o.end]++; }
  console.log(`${n} fights (${n * 2} robot fights), switch on, open floor; median fight ${rows.map(r => r.t).sort((a, b) => a - b)[n >> 1]} s; ${rows.filter(r => r.how === 'KO').length} end by KO`);
  console.log(`- fights where at least one robot ends at level 2 or worse (wreck counts): ${pc(rows.filter(r => endMax(r) >= 2).length / n)}; with both robots still going at the end: ${pc(rows.filter(r => r.r.every(o => o.end !== 'wreck') && endMax(r) >= 2).length / Math.max(1, rows.filter(r => r.r.every(o => o.end !== 'wreck')).length))} of ${rows.filter(r => r.r.every(o => o.end !== 'wreck')).length}`);
  console.log(`- fights where level 3 (torn open) is seen on a robot that is still going: ${pc(rows.filter(r => seen(r) >= 3).length / n)}; level 2 or worse seen: ${pc(rows.filter(r => seen(r) >= 2).length / n)}`);
  console.log(`- share of fight time (robots still going) at its worst zone's level: new ${pc(sum[0] / tt)}, scuffed ${pc(sum[1] / tt)}, dented ${pc(sum[2] / tt)}, torn open ${pc(sum[3] / tt)}`);
  for (const z of Object.keys(zs)) { const t = zs[z].reduce((a, x) => a + x, 0); console.log(`  - ${z} zone: ${zs[z].map((x, l) => ['new', 'scuffed', 'dented', 'torn open'][l] + ' ' + pc(x / t)).join(', ')}`); }
  console.log(`- level at the end (robot fights): new ${ends[0]}, scuffed ${ends[1]}, dented ${ends[2]}, torn open ${ends[3]}, wreck ${ends.wreck}`);
  const fl = l => { const v = rows.flatMap(r => r.r.map(o => o.first[l])).filter(x => x != null).sort((a, b) => a - b); return v.length ? v[v.length >> 1] + ' s (' + pc(v.length / (2 * n)) + ' of robot fights)' : '-'; };
  console.log(`- first reached (median): scuffed ${fl(1)}, dented ${fl(2)}, torn open ${fl(3)}`);
  console.log('\nrobot | fights | new | scuffed | dented | torn open | ends: 0/1/2/3/wreck');
  const by = {}; for (const r of rows) for (const o of r.r) (by[o.name] = by[o.name] || []).push(o);
  for (const [nm, os] of Object.entries(by).sort()) { const s = [0, 0, 0, 0]; let T = 0; const e = { 0: 0, 1: 0, 2: 0, 3: 0, wreck: 0 }; for (const o of os) { o.t.forEach((x, l) => { s[l] += x; T += x; }); e[o.end]++; }
    console.log(`${nm} | ${os.length} | ${s.map(x => pc(x / T)).join(' | ')} | ${e[0]}/${e[1]}/${e[2]}/${e[3]}/${e.wreck}`); }
}

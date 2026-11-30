// T75 next-gen body shapes: each reshaped robot against the whole tuned field, switch on (flyoff), with and without its new shape
// (fight option shapes: false / true), same seeds and sides (paired), 8 seeds an opponent, sides swapped every other seed.
// node shapes-ng.js [robots=all eight] [seedsPerOpponent=8] [shard=0/1] > out.jsonl
// node shapes-ng.js report out.jsonl ...
// T78a: BATCH=Forklift,Mincer,... : "before" = the shapes already in (switch on) without this batch's new shapes, "after" = with them
const L = require('./engine.js'), LU = require('./lineup.js'); LU.usePK();
const args = process.argv.slice(2), all = Object.keys(LU.ROBOTS).concat(Object.keys(LU.ROBOTS4));
if (args[0] === 'report') { report(args.slice(1)); return; }
const BATCH = process.env.BATCH ? process.env.BATCH.split(',') : null, NGB = Object.assign({}, L.NG_BODY);
const who = args[0] && args[0] !== 'all' ? args[0].split(',') : BATCH || Object.keys(L.NG_BODY), per = +(args[1] || 8), [si, sn] = (args[2] || '0/1').split('/').map(Number);
let job = 0;
for (const name of who) { const field = all.filter(n => n !== name);
  for (const opp of field) for (let k = 0; k < per; k++) {
    if (job++ % sn !== si) continue;
    const seed = 1000 + k * 37 + field.indexOf(opp) * 1009, swap = k % 2 === 1;
    for (const shapes of [false, true]) {
      if (BATCH) for (const k of BATCH) { if (shapes) L.NG_BODY[k] = NGB[k]; else delete L.NG_BODY[k]; }
      const me = LU.build(name), them = LU.build(opp), S = L.create(Object.assign(swap ? { a: them, b: me } : { a: me, b: them }, { seed, arena: 'open', flyoff: true, shapes: BATCH ? true : shapes, countdown: 0 }));
      const R = S.robots[swap ? 1 : 0], E = S.robots[swap ? 0 : 1], st = { flips: 0, pin: 0, eflips: 0 }; let was = false, ewas = false, n = 0;
      while (!S.over && S.t < 200) { L.step(S); S.fx.length = 0; if (++n % 10) continue;
        if (R.flipped && !was) st.flips++; was = R.flipped; if (E.flipped && !ewas) st.eflips++; ewas = E.flipped;
        const p = R.body.getPosition(), q = E.body.getPosition(), H = L.HALF;
        if (R.alive && E.alive && Math.max(Math.abs(p.x), Math.abs(p.y)) > H - R.hl - 0.3 && Math.hypot(p.x - q.x, p.y - q.y) < R.hl + E.hl + 0.3) st.pin += L.DT * 10; }
      const ext = R.parts.filter(q => q.ext), lostExt = ext.filter(q => !q.attached).length;
      console.log(JSON.stringify({ name, opp, seed, shapes, win: S.result ? (S.result.winner === R.id ? 1 : S.result.winner == null ? 0.5 : 0) : 0.5, t: +S.t.toFixed(2), how: S.result ? S.result.how : '-',
        out: !R.alive && /counted out/.test(R.ko || '') ? 1 : 0, ko: !R.alive ? 1 : 0, eout: !E.alive && /counted out/.test(E.ko || '') ? 1 : 0, flips: st.flips, eflips: st.eflips, pin: +st.pin.toFixed(2), lostExt, dealt: Math.round(R.stats.dealt), taken: Math.round(R.stats.taken), foOff: R.fo && R.fo.n > 0 ? 1 : 0, bodyTorn: L.dmgLevels(R).body >= 3 ? 1 : 0 }));
    }
  } }
function report(files) {
  const fs = require('fs'), rows = files.flatMap(f => fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)));
  const key = r => r.name + '|' + r.opp + '|' + r.seed, off = new Map(rows.filter(r => !r.shapes).map(r => [key(r), r])), by = {};
  for (const r of rows) if (r.shapes && off.has(key(r))) (by[r.name] = by[r.name] || []).push([off.get(key(r)), r]);
  const m = (A, f) => A.reduce((a, x) => a + f(x), 0) / A.length, pc = x => (100 * x).toFixed(1);
  console.log('robot | shape | fights | win before | win after | change (95%) | fight length before / after | flipped a fight | wall-pinned s | counted out | KO\'d | hull piece torn off | piece off before / after | body torn open before / after');
  for (const [n, P] of Object.entries(by)) { const N = P.length, d = P.map(([a, b]) => b.win - a.win), md = m(d, x => x), sd = Math.sqrt(m(d, x => (x - md) ** 2) * N / (N - 1)), ci = 1.96 * sd / Math.sqrt(N);
    const wb = m(P, x => x[0].win), wa = m(P, x => x[1].win), se = w => 1.96 * Math.sqrt(w * (1 - w) / N);
    console.log(`${n} | ${(L.NG_BODY[n] || {}).shape} | ${N} | ${pc(wb)}% ± ${pc(se(wb))} | ${pc(wa)}% ± ${pc(se(wa))} | ${md >= 0 ? '+' : ''}${pc(md)} ± ${pc(ci)} | ${m(P, x => x[0].t).toFixed(1)} / ${m(P, x => x[1].t).toFixed(1)} s | ${m(P, x => x[0].flips).toFixed(2)} / ${m(P, x => x[1].flips).toFixed(2)} | ${m(P, x => x[0].pin).toFixed(1)} / ${m(P, x => x[1].pin).toFixed(1)} | ${pc(m(P, x => x[0].out))}% / ${pc(m(P, x => x[1].out))}% | ${pc(m(P, x => x[0].ko))}% / ${pc(m(P, x => x[1].ko))}% | ${pc(m(P, x => x[1].lostExt > 0 ? 1 : 0))}% | ${pc(m(P, x => x[0].foOff || 0))}% / ${pc(m(P, x => x[1].foOff || 0))}% | ${pc(m(P, x => x[0].bodyTorn || 0))}% / ${pc(m(P, x => x[1].bodyTorn || 0))}% |`); }
  // the rest of the field: each opponent's change in its fights against the reshaped robots, scaled to its whole field (8 of 32 opponents)
  const opp = {}; for (const P of Object.values(by)) for (const [a, b] of P) { if (by[a.opp]) continue; (opp[a.opp] = opp[a.opp] || []).push((1 - b.win) - (1 - a.win)); }
  const rows2 = Object.entries(opp).map(([o, d]) => { const md = m(d, x => x), sd = Math.sqrt(m(d, x => (x - md) ** 2) * d.length / Math.max(1, d.length - 1)); return { o, n: d.length, vs: md, ci: 1.96 * sd / Math.sqrt(d.length), field: md * d.length / 256 }; }).sort((a, b) => Math.abs(b.field) - Math.abs(a.field));
  console.log('\nthe rest of the field, most moved (change vs the reshaped robots; whole-field change = that x its fights / 256):');
  for (const r of rows2.slice(0, 6)) console.log(`${r.o} | ${r.n} fights | vs the reshaped ${r.vs >= 0 ? '+' : ''}${pc(r.vs)} ± ${pc(r.ci)} | whole field ${r.field >= 0 ? '+' : ''}${pc(r.field)}`);
}

const { chromium } = require('/home/claude/robocup/node_modules/playwright');
const PLK = require('/home/claude/wt-ng/tools/planck-local.js'), PL = PLK.find('');
const PAIRS = (process.argv[2] || 'Snapjaw:Mauler,Buzzkill:Tarantula,Angler:Scythe,Thwacker:Bricklayer,Hornet:Vertigo,Gyro:Scavenger,Rotisserie:Hydra,Mauler:Pogo,Whaler:Buzzkill,Trebuchet:Snapjaw,Tarantula:Wrecker,Bricklayer:Hornet,Yoyo:Angler,Popcorn:Thumper').split(',').map(x => x.split(':'));
const N = +(process.argv[3] || 14);
(async () => {
  const b = await chromium.launch(); const p = await b.newPage(); await PLK.route(p, PL);
  await p.goto('file:///home/claude/wt-ng/prototypes/flyoff-lab.html'); await p.waitForTimeout(400);
  if (process.argv[4] === 'probe') { console.log(await p.evaluate(() => { const L = window.DamageLab, LU = window.Lineup; const S = L.run({ a: LU.build('Snapjaw'), b: LU.build('Mauler'), seed: 3, arena: 'open', flyoff: true }); const R = S.robots[0]; return JSON.stringify({ lv: L.dmgLevels(R), fo: { off: R.fo.off, offT: R.fo.offT, n: R.fo.n }, parts: R.parts.map(q => [q.label, q.dead || q.lost || q.gone || false, Math.round(q.hp)]).slice(0, 30) }); })); await b.close(); return; }
  const out = [];
  for (const [A, B] of PAIRS) {
    const r = await p.evaluate(([A, B, N]) => {
      const L = window.DamageLab, LU = window.Lineup; let best = null;
      for (let seed = 1; seed <= N; seed++) {
        const S = L.create({ a: LU.build(A), b: LU.build(B), seed, arena: 'open', flyoff: true, countdown: 0 });
        const ev = []; const seen = {}; let next = 0;
        const mark = (k, t, txt) => { if (!seen[k]) { seen[k] = 1; ev.push({ t: +t.toFixed(1), txt }); } };
        while (!S.over && S.t < 181) {
          L.step(S); S.fx.length = 0;
          if (S.t >= next) { next = S.t + 0.5;
            for (const R of S.robots) {
              const lv = L.dmgLevels(R); const mx = lv.wreck && S.over ? 0 : lv.max;
              if (mx >= 2) mark(R.name + 'd', S.t, R.name + ' is dented'); if (mx >= 3) mark(R.name + 't', S.t, R.name + ' is torn open');
              if (R.fo && R.fo.off) mark(R.name + 'o', R.fo.offT, R.name + ' loses its piece');
              for (const q of R.parts) if (/Hook arm|^Tail$|Prong/.test(q.label || '') && (q.dead || q.lost || q.detached || q.hp <= 0) && R.name !== 'Thwacker' && !(R.name === 'Angler' && q.label === 'Hook arm')) mark(R.name + q.label, S.t, R.name + ' loses its ' + q.label.toLowerCase());
            }
          }
        }
        const sc = ev.length * 2 + (S.result && S.result.how === 'KO' ? 2 : 0) + (S.t > 35 && S.t < 110 ? 2 : 0) + (ev.some(e => /loses its (hook|tail|prong)/.test(e.txt)) ? 4 : 0) + (ev.filter(e => /piece/.test(e.txt)).length * 2);
        if (!best || sc > best.sc) best = { A, B, seed, sc, t: +S.t.toFixed(0), res: S.result && S.result.text, ev: ev.sort((x, y) => x.t - y.t) };
      }
      return best;
    }, [A, B, N]);
    out.push(r); console.log(JSON.stringify(r));
  }
  require('fs').writeFileSync('/home/claude/arena/picks.json', JSON.stringify(out, null, 1));
  await b.close();
})();

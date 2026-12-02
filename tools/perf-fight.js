// T85 (2 Dec 2026, ready for Friday): frames per second of a LIVE fight in the game page (prototypes/tabletop-2.html), next gen on
// (pieces off, damage levels, next-gen shapes), at 1920 x 1080: a moment with two robots torn open (level 3+), both missing a piece,
// and pieces on the floor, played on from there at the game's speed (2x). Counts requestAnimationFrame callbacks for 10 s and
// times each frame's work on the page (physics steps + drawing) with long frames (> 50 ms).
//   node tools/perf-fight.js [tabs=1,2] [seconds=10]   tabs=2: two pages play the same fight at once (a host and a joined screen on one PC)
// What it says: this box (2 shared cores, no GPU: Chromium draws the canvas in software). A friend's laptop has a GPU but may have
// a slower CPU; the per-frame work (ms) is the number to compare.
const path = require('path');
const TABS = (process.argv[2] || '1,2').split(',').map(Number), SEC = +(process.argv[3] || 10);
(async () => {
  const b = await require('./mp-scenario/launch.js')(require('playwright'));
  const PLK = require('./planck-local.js'), PL = PLK.find(), errs = [];
  const url = require('url').pathToFileURL(path.resolve(__dirname, '../prototypes/tabletop-2.html')).href + '?seed=3';
  const mk = async () => { const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); p.on('pageerror', e => errs.push(e.message)); await PLK.route(p, PL); await p.goto(url); await p.waitForTimeout(1200);
    await p.evaluate(() => { window.__noAuto = true; window.__noSlide = true; try { localStorage.setItem('robocus.tips', JSON.stringify({ off: true })); } catch (e) {} }); return p; };
  const p0 = await mk();
  // find the moment once (in node-free page code, next gen on as the game has it)
  const f = await p0.evaluate(() => { const L = window.DamageLab, LU = window.Lineup, R2 = window.Repair2; if (R2 && R2.OPT) R2.OPT.shapes = true;
    const pairs = [['Gyro', 'Bricklayer'], ['Hydra', 'Buzzkill'], ['Scythe', 'Railgun'], ['Snapjaw', 'Orbiter'], ['Mauler', 'Whaler'], ['Trebuchet', 'Mincer']];
    for (const [a, b] of pairs) for (let seed = 1; seed < 30; seed++) { const S = L.create({ a: LU.build(a), b: LU.build(b), seed, arena: 'open', flyoff: true, wear: true, shapes: true, countdown: 0 }); let k = 0;
      while (!S.over && S.t < 110) { L.step(S); S.fx.length = 0; if (++k % 60) continue; const [A, B] = S.robots; if (!A.alive || !B.alive) break;
        const la = L.dmgLevels(A), lb = L.dmgLevels(B);
        if (la.max >= 3 && lb.max >= 3 && A.fo && A.fo.n && B.fo && B.fo.n && S.debris.length > 2) return { a, b, seed, t: S.t, debris: S.debris.length }; } }
    return null; });
  if (!f) { console.log('FAIL: no moment with two torn-open robots and pieces off'); await b.close(); process.exit(1); }
  console.log('scene: ' + f.a + ' vs ' + f.b + ' seed ' + f.seed + ' from t ' + f.t.toFixed(1) + ' s, ' + f.debris + ' pieces on the floor');
  const play = p => p.evaluate(f => { const L = window.DamageLab, LU = window.Lineup, VW = window.RobocusView, R2 = window.Repair2; if (R2 && R2.OPT) R2.OPT.shapes = true; VW.V.dmgLv = true;
    const S = L.create({ a: LU.build(f.a), b: LU.build(f.b), seed: f.seed, arena: 'open', flyoff: true, wear: true, shapes: true, countdown: 0 }); while (S.t < f.t - 1e-9 && !S.over) { L.step(S); S.fx.length = 0; }
    VW.play(S, { title: 'perf ' + f.a + ' vs ' + f.b }); window.__S = S; return true; }, f);
  const measure = (p, sec) => p.evaluate(sec => new Promise(res => { const d = []; let last = performance.now(); const t0 = last, s0 = window.__S.t;
    const tick = now => { d.push(now - last); last = now; if (now - t0 < sec * 1000) requestAnimationFrame(tick); else { const S = window.__S; d.sort((a, b) => a - b);
      res({ fps: +(d.length / sec).toFixed(1), medianMs: +d[d.length >> 1].toFixed(1), p90Ms: +d[Math.floor(d.length * 0.9)].toFixed(1), long: d.filter(x => x > 50).length, fightSecondsPlayed: +(S.t - s0).toFixed(1), debris: S.debris.length, over: S.over }); } };
    requestAnimationFrame(tick); }), sec);
  for (const n of TABS) {
    const ps = [p0]; while (ps.length < n) ps.push(await mk());
    await Promise.all(ps.map(play)); await p0.waitForTimeout(800);
    const r = await Promise.all(ps.map(p => measure(p, SEC)));
    console.log(n + ' tab' + (n > 1 ? 's' : '') + ' at once: ' + r.map(x => JSON.stringify(x)).join(' | '));
    await Promise.all(ps.map(p => p.evaluate(() => window.RobocusView.close())));
    if (n === TABS[0]) await p0.screenshot({ path: '/home/claude/out/t85/perf-scene.png' }).catch(() => {});
  }
  // the draw alone (as tools/levels-shots.js perf): 300 frames of draw() on the paused scene
  await play(p0); await p0.waitForTimeout(500); await p0.evaluate(() => document.querySelector('.fv-pause').click());
  const dm = await p0.evaluate(() => { const VW = window.RobocusView, d = []; for (let k = 0; k < 300; k++) { const t0 = performance.now(); VW.drawFrame(); d.push(performance.now() - t0); } d.sort((a, b) => a - b); return { median: +d[150].toFixed(2), p90: +d[270].toFixed(2) }; });
  console.log('draw() alone, 300 frames, ms: ' + JSON.stringify(dm));
  console.log(errs.length ? 'page errors: ' + errs.slice(0, 3).join(' | ') : '0 page errors');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });

// T74 damage levels in the next-gen game: a robot card with a dented and a torn-open zone (the portrait at its level, the zone words).
//   node tools/levels-game-shots.js [outDir=/home/claude/out] [robot=Thumper]   -> t74-card-1280x720.png (and 1920x1080), t74-card-hover.png
const path = require('path'), fs = require('fs');
const OUT = process.argv[2] || '/home/claude/out', WHO = process.argv[3] || 'Thumper';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await require('./mp-scenario/launch.js')(require('playwright'));
  const PLK = require('./planck-local.js'), PL = PLK.find(), errs = [], bad = [];
  for (const [w, h] of [[1280, 720], [1920, 1080]]) {
    const p = await b.newPage({ viewport: { width: w, height: h } }), tag = w + 'x' + h; p.on('pageerror', e => errs.push(tag + ': ' + e.message));
    await PLK.route(p, PL);
    await p.goto(require('url').pathToFileURL(path.resolve(__dirname, '../prototypes/tabletop-2.html')).href + '?seed=13'); await p.waitForTimeout(800);
    await p.evaluate(() => { window.__noSlide = true; window.__noAuto = true; try { localStorage.setItem('robocus.tips', JSON.stringify({ off: true })); } catch (e) {} });
    await p.click('#pAct2'); await p.waitForTimeout(1500);
    // our first robot becomes WHO, back from a hard fight: weapon zone dented, body torn open, drive scuffed (wear as the engine keeps it)
    const st = await p.evaluate(who => { const D = window.ROBOCUS_DEBUG, L = window.DamageLab, LU = window.Lineup, G = D.G, t = G.teams[0], r = t.robots[0];
      r.name = who; r.level = D.mkRobot(who).level; r.parts = []; delete r.leg; delete r.rar;
      const R = L.create({ a: LU.build(who), b: LU.build(who), seed: 1 }).robots[0], wear = { parts: {}, lost: [], ints: {}, dents: {}, drones: [], lid: 0.2 };
      const f = { drive: 0.85, weapon: 0.42, body: 0.3 };
      for (const q of R.parts) { const z = L.dmgZoneOf(q); wear.parts[q.label] = f[z]; }
      for (const q of R.internals) { const z = L.dmgZoneOf(q); wear.ints[q.label] = q.key === 'battery' || q.key === 'radio' ? 0.35 : f[z]; }
      r.wear = wear; t.credits = 9; t.rep = { used: {}, free: 1 }; D.updateHud();
      const Z = D.zonesOf(r); return { phase: G.phase, lv: Object.values(Z).map(q => q.key + ' ' + q.lv + ' ' + q.lvWord + (q.broken ? ' broken' : q.damaged ? ' damaged' : '')).join(', '), id: String(r.id) }; }, WHO);
    console.log(tag + ': ' + JSON.stringify(st)); if (!/weapon 2/.test(st.lv) || !/body 3/.test(st.lv)) bad.push(tag + ': levels not as wanted: ' + st.lv);
    await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/t74-card-${tag}.png` });
    const pt = await p.evaluate(id => { const D = window.ROBOCUS_DEBUG, hh = D.hitRegions.slice().reverse().find(x => x.kind === 'zone_fix' && String(x.robot.id) === id && x.zone === 'body'); return hh ? D.worldToScreen(hh.x + hh.w / 2, hh.y + hh.h / 2) : null; }, st.id);
    if (pt && w === 1280) { await p.mouse.move(pt.x, pt.y); await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/t74-card-hover.png` }); }
    await p.close();
  }
  console.log(errs.length ? 'page errors: ' + errs.join(' | ') : '0 page errors'); console.log(bad.length ? 'FAIL ' + bad.join('; ') : 'OK');
  await b.close();
})();

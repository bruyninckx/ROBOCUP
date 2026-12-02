// T85 (2 Dec 2026): the 13th tip, "A piece flew off" (id piecelost), shows on a robot's red LOST tag. Solo, 1280 x 720, ?tips=1, every
// other tip already seen; Quick-Start to Upkeep, our first robot (Gyro) has lost its shell: the tip must show, on the tag, and Got it
// closes it for good (not back after a reload).   node tools/mp-scenario/tip-piece.js [outDir=/home/claude/out]
const path = require('path'), fs = require('fs');
(async () => {
  const out = process.argv[2] || '/home/claude/out'; fs.mkdirSync(out, { recursive: true });
  const b = await require('./launch.js')(require('playwright')), PLK = require('../planck-local.js'), PL = PLK.find();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }); await PLK.route(ctx, PL);
  const seen = {}; for (const id of ['note', 'garage', 'hand', 'rarity', 'lotodds', 'floor', 'bookie', 'wait', 'pmap', 'value', 'log', 'files']) seen[id] = 1;
  await ctx.addInitScript(s => { try { if (!sessionStorage.getItem('t85')) { localStorage.setItem('robocus.tips', s); sessionStorage.setItem('t85', '1'); } } catch (e) {} }, JSON.stringify({ seen }));
  const errs = [], bad = [], want = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) bad.push(m); };
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto(require('url').pathToFileURL(path.resolve('prototypes/tabletop-2.html')).href + '?seed=13&tips=1'); await p.waitForTimeout(800);
  await p.evaluate(() => { window.__noSlide = true; window.__noAuto = true; }); await p.click('#pAct2'); await p.waitForTimeout(1500);
  await p.evaluate(() => { const D = window.ROBOCUS_DEBUG, t = D.G.teams[0], r = t.robots[0]; r.name = 'Gyro'; r.level = D.mkRobot('Gyro').level; r.parts = []; delete r.leg; delete r.rar;
    r.wear = { parts: {}, lost: [], ints: {}, dents: {}, drones: [], fo: 1 }; D.updateHud(); });
  let id = null; for (let t = 0; t < 40 && id !== 'piecelost'; t++) { await p.waitForTimeout(300); id = await p.evaluate(() => window.ROBOCUS_DEBUG.tips.cur()); }
  const g = await p.evaluate(() => { const D = window.ROBOCUS_DEBUG, el = document.getElementById('tipBox'); return { id: D.tips.cur(), text: el && !el.hidden ? el.innerText.replace(/\s+/g, ' ') : null, phase: D.G.phase }; });
  console.log('  ' + JSON.stringify(g)); want(g.id === 'piecelost' && g.text, 'the tip "A piece flew off" shows (' + g.phase + ')');
  await p.screenshot({ path: path.join(out, 't85-tip-piecelost.png') });
  if (g.text) { await p.click('#tipBox .tp-ok'); await p.waitForTimeout(300); }
  await p.reload(); await p.waitForTimeout(1500);
  const st = await p.evaluate(() => { try { return JSON.parse(localStorage.getItem('robocus.tips')).seen.piecelost; } catch (e) { return null; } });
  want(!!st, 'Got it: stored as seen');
  want(!errs.length, '0 page errors' + (errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''));
  console.log(bad.length ? 'FAIL: ' + bad.join('; ') : 'OK'); await b.close(); process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

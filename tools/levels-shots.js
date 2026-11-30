// T74 damage levels (next gen): pictures from prototypes/flyoff-lab.html (the game's own fight view, src2/view.js).
//   node tools/levels-shots.js [outDir=/home/claude/out] robots Gyro,Hydra,...   -> t74-levels-<robot>.png (new, scuffed, dented, torn open, wreck; large)
//   node tools/levels-shots.js [outDir] all                                       -> t74-levels-all.png (all 33 robots x levels 0-3)
//   node tools/levels-shots.js [outDir] fights                                    -> t74-fight-<n>.png (fight moments, both robots at different levels)
//   node tools/levels-shots.js [outDir] mates                                     -> t77-mates-shapes.png (the eight next-gen shapes, each at a damage level)
//   node tools/levels-shots.js [outDir] perf                                      -> ms per frame drawing a fight with two torn-open robots and floor pieces
const { chromium } = require('playwright'), path = require('path');
const PLK = require('./planck-local.js'), PL = PLK.find('');
const OUT = process.argv[2] || '/home/claude/out', MODE = process.argv[3] || 'robots', ARG = process.argv[4] || '', TAG = process.env.TAG || 't74';
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: MODE === 'fights' || MODE === 'shapefights' || MODE === 'fightsB' ? 2 : 1 }), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await PLK.route(p, PL);
  await p.goto('file://' + path.resolve(__dirname, '../prototypes/flyoff-lab.html')); await p.waitForTimeout(300);
  const sheet = async (fn, arg, file) => { const n = await p.evaluate(fn, arg); await p.waitForTimeout(100); const el = await p.$('#sheet'); await el.screenshot({ path: file }); console.log(file, n || ''); };
  if (MODE === 'robots') for (const who of ARG.split(',').filter(Boolean)) {
    await sheet(nm => { const LU = window.Lineup, VW = window.RobocusView, sz = 300, c = document.createElement('canvas'); c.width = 5 * (sz + 10) + 10; c.height = sz + 60; c.id = 'sheet';
      const x = c.getContext('2d'); x.fillStyle = '#EFE8DA'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#2B2118'; x.font = '700 20px system-ui'; x.fillText(nm + ': damage levels (all three zones at the same level)', 10, 24);
      [['0 new', 0], ['1 scuffed', 1], ['2 dented', 2], ['3 torn open', 3], ['wreck (counted out)', 3, 1]].forEach(([t, k, w], i) => { const im = VW.portrait(Object.assign(LU.build(nm), { flyoffKeep: true }), sz, { lv: { drive: k, weapon: k, body: k }, wreck: !!w }), X = 10 + i * (sz + 10);
        x.fillStyle = '#E4DCCB'; x.fillRect(X, 34, sz, sz); x.drawImage(im, X, 34); x.strokeStyle = '#2B2118'; x.strokeRect(X, 34, sz, sz); x.fillStyle = '#2B2118'; x.font = '600 16px system-ui'; x.fillText(t, X + 4, 34 + sz + 20); });
      document.body.innerHTML = ''; document.body.appendChild(c); }, who, `${OUT}/${TAG}-levels-${who}.png`);
  }

  if (MODE === 'shapes') await sheet(() => { const L = window.DamageLab, LU = window.Lineup, VW = window.RobocusView, names = ['Thumper'].concat(Object.keys(L.NG_BODY)), sz = 200, cw = 2 * sz + 40;
    const c = document.createElement('canvas'); c.width = 4 * cw + 10; c.height = 2 * (sz + 50) + 50; c.id = 'sheet'; const x = c.getContext('2d'); x.fillStyle = '#EFE8DA'; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#2B2118'; x.font = '700 20px system-ui'; x.fillText('Next-gen body shapes: each robot as it was (left) and its new shape (right)', 10, 28);
    names.forEach((nm, k) => { const X = 10 + (k % 4) * cw, Y = 44 + Math.floor(k / 4) * (sz + 50);
      [false, true].forEach((ng, j) => { const im = VW.portrait(Object.assign(LU.build(nm), { flyoffKeep: true }), sz, { shapes: ng }); x.fillStyle = '#E4DCCB'; x.fillRect(X + j * (sz + 6), Y, sz, sz); x.drawImage(im, X + j * (sz + 6), Y); x.strokeStyle = '#2B2118'; x.strokeRect(X + j * (sz + 6), Y, sz, sz); });
      x.fillStyle = '#2B2118'; x.font = '600 16px system-ui'; x.fillText(nm + ' · ' + (L.NG_BODY[nm] ? L.NG_BODY[nm].shape : 'square (reference, unchanged)'), X, Y + sz + 20); });
    document.body.innerHTML = ''; document.body.appendChild(c); return names.length; }, null, `${OUT}/t75-shapes-before-after.png`);

  // T77, the mates page: the eight robots in their next-gen shapes, each at a damage level (new, scuffed, dented, torn open in turn)
  if (MODE === 'mates') await sheet(() => { const L = window.DamageLab, LU = window.Lineup, VW = window.RobocusView, names = ['Thumper'].concat(Object.keys(L.NG_BODY)), sz = 210, W = ['new', 'scuffed', 'dented', 'torn open'];
    const c = document.createElement('canvas'); c.width = 4 * (sz + 10) + 10; c.height = 2 * (sz + 34) + 10; c.id = 'sheet'; const x = c.getContext('2d'); x.fillStyle = '#EFE8DA'; x.fillRect(0, 0, c.width, c.height);
    names.forEach((nm, k) => { const X = 10 + (k % 4) * (sz + 10), Y = 10 + Math.floor(k / 4) * (sz + 34), lv = [0, 1, 2, 3, 3, 2, 1, 0][k];
      const im = VW.portrait(Object.assign(LU.build(nm), { flyoffKeep: true }), sz, { shapes: true, lv: { drive: lv, weapon: lv, body: lv } });
      x.fillStyle = '#E4DCCB'; x.fillRect(X, Y, sz, sz); x.drawImage(im, X, Y); x.strokeStyle = '#2B2118'; x.lineWidth = 1.5; x.strokeRect(X, Y, sz, sz);
      x.fillStyle = '#2B2118'; x.font = '600 15px system-ui'; x.fillText(nm + ' · ' + (L.NG_BODY[nm] ? L.NG_BODY[nm].shape.split(/[ (]/)[0] : 'square') + ' · ' + W[lv], X + 2, Y + sz + 20); });
    document.body.innerHTML = ''; document.body.appendChild(c); return names.length; }, null, `${OUT}/t77-mates-shapes.png`);

  if (MODE === 'shapefights') for (const [who, opp, at] of [['Thumper', 'Mauler', 14], ['Bricklayer', 'Scythe', 14], ['Hornet', 'Pincher', 10], ['Vertigo', 'Wrecker', 12], ['Thwacker', 'Mincer', 16], ['Snapjaw', 'Gaucho', 14], ['Buzzkill', 'Forklift', 18], ['Angler', 'Yoyo', 16]]) {
    const box = await p.evaluate(([who, opp, at]) => { const L = window.DamageLab, LU = window.Lineup, VW = window.RobocusView;
      let S, seed = 1; for (; seed < 30; seed++) { S = L.create({ a: LU.build(who), b: LU.build(opp), seed, arena: 'open', flyoff: true, countdown: 0 }); while (S.t < at && !S.over) { L.step(S); S.fx.length = 0; }
        const [A, B] = S.robots, pa = A.body.getPosition(), pb = B.body.getPosition(); if (A.alive && B.alive && !A.flipped && Math.hypot(pa.x - pb.x, pa.y - pb.y) < 2) break; }
      VW.play(S, { title: who + ' (' + L.NG_BODY[who] ? '' : '' + ') vs ' + opp }); document.querySelector('.fv-pause').click();
      const ps = S.robots.map(R => R.body.getPosition()), cx = (ps[0].x + ps[1].x) / 2, cy = (ps[0].y + ps[1].y) / 2, span = Math.max(2.4, Math.abs(ps[0].x - ps[1].x) + 1.6, Math.abs(ps[0].y - ps[1].y) + 1.6);
      const a = VW.clientOf(cx - span / 2, cy - span / 2), c = VW.clientOf(cx + span / 2, cy + span / 2), cvr = document.querySelector('.fv-arena canvas').getBoundingClientRect(), v = L.dmgLevels(S.robots[0]);
      return { x: Math.min(a[0], c[0]), y: Math.min(a[1], c[1]), w: Math.abs(c[0] - a[0]), h: Math.abs(c[1] - a[1]), cv: { x: cvr.left, y: cvr.top, w: cvr.width, h: cvr.height }, t: S.t, seed, lv: 'drive ' + v.drive + ', weapon ' + v.weapon + ', body ' + v.body }; }, [who, opp, at]);
    await p.waitForTimeout(350); const cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), cv = box.cv, x = cl(box.x, cv.x, cv.x + cv.w - 50), y = cl(box.y, cv.y, cv.y + cv.h - 50);
    await p.screenshot({ path: `${OUT}/t75-fight-${who}.png`, clip: { x, y, width: Math.min(box.w, cv.x + cv.w - x), height: Math.min(box.h, cv.y + cv.h - y) } });
    console.log(`${OUT}/t75-fight-${who}.png: vs ${opp} seed ${box.seed} t ${box.t.toFixed(1)} s (${box.lv})`); await p.evaluate(() => window.RobocusView.close());
  }
  // T78a: a batch of reshaped robots, old and new portrait side by side (ARG: the robots), and every reshaped robot so far (new only)
  const B78 = 'Forklift,Mincer,Popcorn,Scythe,Wrecker,Blacksmith,Corkscrew,Mauler,Gyro,Pincher,Whaler,Yoyo,Gaucho';
  const B78b = 'Grandmaster,Hydra,Scavenger,Slingshot,Tarantula,Jukebox,Lodestone,Orbiter,Pogo,Railgun,Rotisserie,Trebuchet';   // T78b: the last twelve (TAG=t78b: the default list)
  if (process.env.GONE) await p.evaluate(() => { window.__gone = true; });
  await p.evaluate(t => { window.__tag = t; }, TAG);
  if (MODE === 'shapesB') await sheet(list => { const L = window.DamageLab, LU = window.Lineup, VW = window.RobocusView, names = list.split(','), sz = 220, cw = 2 * sz + 30, cols = 3;
    const c = document.createElement('canvas'); c.width = cols * cw + 10; c.height = Math.ceil(names.length / cols) * (sz + 46) + 50; c.id = 'sheet'; const x = c.getContext('2d'); x.fillStyle = '#EFE8DA'; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#2B2118'; x.font = '700 20px system-ui'; x.fillText('New body shapes (' + window.__tag + '): each robot as it was (left) and its new shape (right)' + (window.__gone ? ', without its breakaway piece' : ''), 10, 28);
    names.forEach((nm, k) => { const X = 10 + (k % cols) * cw, Y = 44 + Math.floor(k / cols) * (sz + 46);
      const bare = nm === 'Gyro' || !!window.__gone;   // its shell hides the body: shown with the shell off (GONE=1: every robot without its piece)
      [false, true].forEach((ng, j) => { const im = VW.portrait(Object.assign(LU.build(nm), bare ? { flyoffGone: true } : { flyoffKeep: true }), sz, { shapes: ng }); x.fillStyle = '#E4DCCB'; x.fillRect(X + j * (sz + 6), Y, sz, sz); x.drawImage(im, X + j * (sz + 6), Y); x.strokeStyle = '#2B2118'; x.strokeRect(X + j * (sz + 6), Y, sz, sz); });
      x.fillStyle = '#2B2118'; x.font = '600 16px system-ui'; x.fillText(nm + ' · ' + (L.NG_BODY[nm] ? L.NG_BODY[nm].shape : '-') + (window.__gone ? ' · piece off' : bare ? ' · shell off' : ''), X, Y + sz + 20); });
    document.body.innerHTML = ''; document.body.appendChild(c); return names.length; }, ARG || (TAG === 't78b' ? B78b : B78), `${OUT}/${TAG}-shapes-before-after.png`);
  if (MODE === 'allshapes') await sheet(() => { const L = window.DamageLab, LU = window.Lineup, VW = window.RobocusView, names = ['Thumper'].concat(Object.keys(L.NG_BODY)), sz = 180, cols = 6;
    const c = document.createElement('canvas'); c.width = cols * (sz + 12) + 10; c.height = Math.ceil(names.length / cols) * (sz + 40) + 50; c.id = 'sheet'; const x = c.getContext('2d'); x.fillStyle = '#EFE8DA'; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#2B2118'; x.font = '700 20px system-ui'; x.fillText('All ' + names.length + ' next-gen body shapes' + (names.length < 33 ? ' so far' : '') + ' (Thumper: the square reference)' + (window.__gone ? ': each WITHOUT its breakaway piece' : ''), 10, 28);
    names.forEach((nm, k) => { const X = 10 + (k % cols) * (sz + 12), Y = 44 + Math.floor(k / cols) * (sz + 40);
      const im = VW.portrait(Object.assign(LU.build(nm), window.__gone ? { flyoffGone: true } : { flyoffKeep: true }), sz, { shapes: true }); x.fillStyle = '#E4DCCB'; x.fillRect(X, Y, sz, sz); x.drawImage(im, X, Y); x.strokeStyle = '#2B2118'; x.strokeRect(X, Y, sz, sz);
      x.fillStyle = '#2B2118'; x.font = '600 14px system-ui'; x.fillText(nm + ' · ' + (L.NG_BODY[nm] ? L.NG_BODY[nm].shape.replace(/ \(.*\)/, '') : 'square'), X, Y + sz + 18); });
    document.body.innerHTML = ''; document.body.appendChild(c); return names.length; }, null, `${OUT}/${TAG}-all-${process.env.GONE ? 'gone' : 'shapes'}.png`);
  if (MODE === 'fightsB') for (const [who, opp, at] of (ARG ? ARG.split(',').map(s => s.split(':')).map(([a, b, t]) => [a, b, +t || 14]) : [['Forklift', 'Thumper', 14], ['Mincer', 'Hornet', 12], ['Popcorn', 'Vertigo', 12], ['Scythe', 'Bricklayer', 14], ['Wrecker', 'Snapjaw', 12], ['Blacksmith', 'Buzzkill', 14], ['Corkscrew', 'Angler', 14], ['Mauler', 'Thwacker', 12], ['Gyro', 'Pincher', 12], ['Pincher', 'Whaler', 12], ['Whaler', 'Gaucho', 14], ['Yoyo', 'Corkscrew', 14], ['Gaucho', 'Mincer', 12]])) {
    const box = await p.evaluate(([who, opp, at]) => { const L = window.DamageLab, LU = window.Lineup, VW = window.RobocusView;
      let S, seed = 1; for (; seed < 30; seed++) { S = L.create({ a: LU.build(who), b: LU.build(opp), seed, arena: 'open', flyoff: true, countdown: 0 }); while (S.t < at && !S.over) { L.step(S); S.fx.length = 0; }
        const [A, B] = S.robots, pa = A.body.getPosition(), pb = B.body.getPosition(); if (A.alive && B.alive && !A.flipped && Math.hypot(pa.x - pb.x, pa.y - pb.y) < 2) break; }
      VW.play(S, { title: who + ' vs ' + opp }); document.querySelector('.fv-pause').click();
      const ps = S.robots.map(R => R.body.getPosition()), cx = (ps[0].x + ps[1].x) / 2, cy = (ps[0].y + ps[1].y) / 2, span = Math.max(2.4, Math.abs(ps[0].x - ps[1].x) + 1.6, Math.abs(ps[0].y - ps[1].y) + 1.6);
      const a = VW.clientOf(cx - span / 2, cy - span / 2), c = VW.clientOf(cx + span / 2, cy + span / 2), cvr = document.querySelector('.fv-arena canvas').getBoundingClientRect(), v = L.dmgLevels(S.robots[0]);
      return { x: Math.min(a[0], c[0]), y: Math.min(a[1], c[1]), w: Math.abs(c[0] - a[0]), h: Math.abs(c[1] - a[1]), cv: { x: cvr.left, y: cvr.top, w: cvr.width, h: cvr.height }, t: S.t, seed, lv: 'drive ' + v.drive + ', weapon ' + v.weapon + ', body ' + v.body, off: S.robots[0].fo && S.robots[0].fo.off }; }, [who, opp, at]);
    await p.waitForTimeout(350); const cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), cv = box.cv, x = cl(box.x, cv.x, cv.x + cv.w - 50), y = cl(box.y, cv.y, cv.y + cv.h - 50);
    await p.screenshot({ path: `${OUT}/${TAG}-fight-${who}.png`, clip: { x, y, width: Math.min(box.w, cv.x + cv.w - x), height: Math.min(box.h, cv.y + cv.h - y) } });
    console.log(`${OUT}/${TAG}-fight-${who}.png: vs ${opp} seed ${box.seed} t ${box.t.toFixed(1)} s (${box.lv}${box.off ? ', piece off' : ''})`); await p.evaluate(() => window.RobocusView.close());
  }
  if (MODE === 'all') await sheet(() => { const LU = window.Lineup, VW = window.RobocusView, names = Object.keys(LU.ROBOTS).concat(Object.keys(LU.ROBOTS4)), sz = 96, cols = 3, cw = 4 * (sz + 4) + 110, rows = Math.ceil(names.length / cols);
    const c = document.createElement('canvas'); c.width = cols * cw + 10; c.height = rows * (sz + 8) + 50; c.id = 'sheet'; const x = c.getContext('2d'); x.fillStyle = '#EFE8DA'; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#2B2118'; x.font = '700 18px system-ui'; x.fillText('All ' + names.length + ' robots, damage levels 0 new · 1 scuffed · 2 dented · 3 torn open (card portrait size)', 10, 26);
    names.forEach((nm, k) => { const X = 10 + (k % cols) * cw, Y = 40 + Math.floor(k / cols) * (sz + 8); x.fillStyle = '#2B2118'; x.font = '600 13px system-ui'; x.fillText(nm, X, Y + sz / 2 + 4);
      for (let l = 0; l < 4; l++) { const im = VW.portrait(Object.assign(LU.build(nm), { flyoffKeep: true }), sz, { lv: { drive: l, weapon: l, body: l } }), xx = X + 100 + l * (sz + 4); x.fillStyle = '#E4DCCB'; x.fillRect(xx, Y, sz, sz); x.drawImage(im, xx, Y); x.strokeStyle = '#2B2118'; x.strokeRect(xx, Y, sz, sz); } });
    document.body.innerHTML = ''; document.body.appendChild(c); return names.length; }, null, `${OUT}/${TAG}-levels-all.png`);

  if (MODE === 'fights' || MODE === 'perf') {
    // fight moments: both robots alive (or one just counted out) at different levels; perf: both robots torn open with pieces on the floor
    const want = MODE === 'perf' ? [[3, 3]] : [[1, 3], [0, 2], [2, 'w']];
    const pairs = [['Mauler', 'Whaler'], ['Pincher', 'Thumper'], ['Hydra', 'Buzzkill'], ['Gyro', 'Bricklayer'], ['Forklift', 'Vertigo'], ['Corkscrew', 'Popcorn'], ['Trebuchet', 'Mincer'], ['Snapjaw', 'Orbiter'], ['Scythe', 'Railgun'], ['Lodestone', 'Wrecker']];
    let n = 0;
    for (const w of want) {
      const pe = process.env.PERF && MODE === 'perf' ? process.env.PERF.split(',') : null;   // PERF=a,b,seed,t: a moment found in node (tools/damage-lab/dmglevels.js output), the search here is slow
      const f = pe ? { a: pe[0], b: pe[1], seed: +pe[2], t: +pe[3] } : await p.evaluate(([w, pairs, perf]) => { const L = window.DamageLab, LU = window.Lineup;
        for (const [a, b] of pairs) for (let seed = 1; seed < 40; seed++) { const S = L.create({ a: LU.build(a), b: LU.build(b), seed, arena: 'open', flyoff: true, countdown: 0 }); let k = 0;
          while (!S.over && S.t < 120) { L.step(S); S.fx.length = 0; if (++k % 60) continue; const [A, B] = S.robots, la = L.dmgLevels(A), lb = L.dmgLevels(B);
            if (A.flipped || B.flipped) continue;
            const pk = (R, l) => (R.fo && R.fo.n > 0) || S.debris.length > 2;
            if (w[1] === 'w') { if (!A.alive && B.alive && lb.max === w[0] && S.t < A.koT + 1.5) return { a, b, seed, t: S.t }; continue; }
            if (!A.alive || !B.alive) break;
            if (perf ? (la.max >= 3 && lb.max >= 3 && pk(A) && pk(B) && A.fo && A.fo.n && B.fo && B.fo.n) : (la.max === w[0] && lb.max === w[1] && Math.hypot(A.body.getPosition().x - B.body.getPosition().x, A.body.getPosition().y - B.body.getPosition().y) < 2.2)) return { a, b, seed, t: S.t };
          } }
        return null; }, [w, pairs, MODE === 'perf']);
      if (!f) { console.log('no fight moment for ' + w); continue; }
      const box = await p.evaluate(f => { const L = window.DamageLab, LU = window.Lineup, VW = window.RobocusView;
        const S = L.create({ a: LU.build(f.a), b: LU.build(f.b), seed: f.seed, arena: 'open', flyoff: true, countdown: 0 }); while (S.t < f.t - 1e-9 && !S.over) { L.step(S); S.fx.length = 0; }
        VW.play(S, { title: f.a + ' vs ' + f.b + ' · seed ' + f.seed + ' · t ' + S.t.toFixed(1) + ' s' }); if (f.pause !== false) document.querySelector('.fv-pause').click();
        const lv = S.robots.map(R => { const v = L.dmgLevels(R); return R.name + ': ' + (v.wreck ? 'wreck' : 'drive ' + v.drive + ', weapon ' + v.weapon + ', body ' + v.body); });
        const ps = S.robots.map(R => R.body.getPosition()), cx = (ps[0].x + ps[1].x) / 2, cy = (ps[0].y + ps[1].y) / 2, span = Math.max(2.2, Math.abs(ps[0].x - ps[1].x) + 1.5, Math.abs(ps[0].y - ps[1].y) + 1.5);
        const a = VW.clientOf(cx - span / 2, cy - span / 2), c = VW.clientOf(cx + span / 2, cy + span / 2), cvr = document.querySelector('.fv-arena canvas').getBoundingClientRect();
        return { x: Math.min(a[0], c[0]), y: Math.min(a[1], c[1]), w: Math.abs(c[0] - a[0]), h: Math.abs(c[1] - a[1]), cv: { x: cvr.left, y: cvr.top, w: cvr.width, h: cvr.height }, lv, t: S.t };
      }, f);
      if (MODE !== 'perf') { await p.evaluate(() => { const V = window.RobocusView.V; V.speed = 0.25; document.querySelector('.fv-pause').click(); }); await p.waitForTimeout(700); await p.evaluate(() => { document.querySelector('.fv-pause').click(); window.RobocusView.V.speed = 2; }); }
      await p.waitForTimeout(400);
      if (MODE === 'perf') {
        const ms = await p.evaluate(() => { const VW = window.RobocusView, V = VW.V, out = {};   // draw() timed directly: 300 frames each way, three rounds
          for (let round = 0; round < 3; round++) for (const off of [true, false]) { V.dmgOff = off; const d = []; for (let k = 0; k < 300; k++) { const t0 = performance.now(); VW.drawFrame(); d.push(performance.now() - t0); }
            d.sort((a, b) => a - b); (out[off ? 'without' : 'with'] = out[off ? 'without' : 'with'] || []).push({ median: +d[d.length >> 1].toFixed(2), p90: +d[Math.floor(d.length * 0.9)].toFixed(2), mean: +(d.reduce((a, x) => a + x, 0) / d.length).toFixed(2) }); }
          V.dmgOff = false; return out; });
        console.log('perf scene: ' + f.a + ' vs ' + f.b + ' seed ' + f.seed + ' t ' + box.t.toFixed(1) + ' · ' + box.lv.join(' · '));
        console.log('ms per frame (draw() of the whole fight view, 300 frames each way, three rounds): ' + JSON.stringify(ms));
        const cv = box.cv; await p.screenshot({ path: `${OUT}/${TAG}-perf-scene.png`, clip: { x: cv.x, y: cv.y, width: cv.w, height: cv.h } });
      } else {
        const cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), cv = box.cv, x = cl(box.x, cv.x, cv.x + cv.w - 50), y = cl(box.y, cv.y, cv.y + cv.h - 50);
        n++; await p.screenshot({ path: `${OUT}/${TAG}-fight-${n}.png`, clip: { x, y, width: Math.min(box.w, cv.x + cv.w - x), height: Math.min(box.h, cv.y + cv.h - y) } });
        console.log(`${OUT}/${TAG}-fight-${n}.png: ${f.a} vs ${f.b} seed ${f.seed} t ${box.t.toFixed(1)} s · ${box.lv.join(' · ')}`);
      }
      await p.evaluate(() => window.RobocusView.close());
    }
  }
  console.log(errs.length ? 'page errors: ' + errs.join(' | ') : '0 page errors'); await b.close();
})();

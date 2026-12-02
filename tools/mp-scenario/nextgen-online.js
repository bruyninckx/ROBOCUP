// T85 (2 Dec 2026, ready for Friday): next gen on HOST and JOINED screens (host + 3 joined tabs, local transport, 1280 x 720).
// Part 1, a live game (watch: every screen plays every fight in real time; the bots play the seats):
//   - a piece flying off: every screen sees the same piece come off at the same fight time (R.fo.offs) and the screenshots
//     taken at that moment on all four screens (ng-off-<screen>.png);
//   - after the fight: every screen has the same lost pieces (wear.fo) and the same damage levels and words per zone (zonesOf),
//     and draws the red "… LOST" tag on the robot's picture (a piece_tag hit region) (ng-lost-<screen>.png);
//   - a robot that starts a later fight without its piece: every screen starts that fight with the piece already off;
//   - a joined screen closes its tab in the middle of a fight with a lost piece and comes back with the same name: the same
//     pieces and levels as the host;
//   - the round-start save with lost pieces and damage, loaded in a new room (host + 1 joined): pieces, levels, shapes the same.
// Part 2, frozen in Upkeep (bots stopped): a joined seat gets two robots with a lost piece (Gyro's shell, Buzzkill's bar arm) and
//   damage; on every screen the tag and the zone words; the joined screen repairs the first with a click on the zone's FIX (free
//   action) and the second with no free action left (crew or credits); every screen sees the piece back; the joined screen
//   closes and comes back in the middle of Upkeep with a piece still lost: the same as the host (ng-up-*.png).
//   node tools/mp-scenario/nextgen-online.js [seed=11] [outDir=/home/claude/out/t85/ng] [parts=123] [liveMinutes=7]
const { setup, modal } = require('./lib.js');
const path = require('path'), fs = require('fs');
const SEED = +(process.argv[2] || 11), OUT = process.argv[3] || '/home/claude/out/t85/ng', PARTS = process.argv[4] || '12', LIVE_MIN = +(process.argv[5] || 7);
fs.mkdirSync(OUT, { recursive: true });
const bad = [], say = (...a) => console.log(...a), want = (c, m) => { if (!c) { bad.push(m); say('  FAIL ' + m); } else say('  ok   ' + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
// in every page: watch the fight view and note each fight's pieces (start without, come off at fight time t)
const WATCH = () => { window.__ng = { fights: {} }; setInterval(() => { try { const V = window.RobocusView, S = V && V.state; if (!S || !S.robots) return;
  const key = S.seed + '|' + S.robots.map(R => R.spec.preset).join('+'), f = window.__ng.fights[key] || (window.__ng.fights[key] = { at: Date.now(), start: null, offs: {}, wall: {} });
  S.robots.forEach((R, i) => { if (!R.fo) return; const id = i + ':' + R.spec.preset;
    if (f.start == null && S.t < 0.5) f.start = {}; if (f.start && S.t < 0.5 && !(id in f.start)) f.start[id] = R.fo.n || 0;
    (R.fo.offs || []).forEach((t, k) => { const kk = id + '#' + k; if (!(kk in f.offs)) { f.offs[kk] = +(+t).toFixed(4); f.wall[kk] = Date.now(); } }); });
  f.t = S.t; f.over = !!S.over; } catch (e) {} }, 30); };
// what a screen knows about every robot's pieces and damage
const ROBOTS = p => p.evaluate(() => { const D = window.ROBOCUS_DEBUG, G = D && D.G; if (!G) return null; const o = {};
  G.teams.forEach((t, ti) => (t.robots || []).forEach(r => { const Z = D.zonesOf(r);
    o[ti + ':' + r.id + ':' + r.name] = { fo: (r.wear && r.wear.fo) || 0, z: Object.values(Z).map(q => q.key + ' ' + (q.lv || 0) + ' ' + (q.lvWord || '') + (q.broken ? ' broken' : q.damaged ? ' damaged' : '') + (q.piece ? ' piece:' + q.piece.tag : '')).join(', ') }; }));
  return o; });
const TAGS = p => p.evaluate(() => window.ROBOCUS_DEBUG.hitRegions.filter(h => h.kind === 'piece_tag').map(h => String(h.robot.id)));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const diff = (a, b) => Object.keys(Object.assign({}, a, b)).filter(k => !same(a && a[k], b && b[k])).map(k => k + ': ' + JSON.stringify(a && a[k]) + ' vs ' + JSON.stringify(b && b[k])).slice(0, 4).join(' | ');
const until = async (p, f, ms = 10000, arg) => { for (let t = 0; t < ms; t += 200) { try { if (await p.evaluate(f, arg)) return true; } catch (e) {} await sleep(200); } return false; };
const names = ['host', 'P1', 'P2', 'P3'];

async function part1(seed = SEED, inject = false) {
  say('== Part ' + (inject ? 3 : 1) + ': a live game, seed ' + seed + (inject ? ' (in the Market every robot is given a lost piece: the next fight starts without it)' : ''));
  const S = await setup(seed, inject ? () => { const G = window.ROBOCUS_GAME && window.ROBOCUS_GAME.G; return !!(G && G.round >= 1 && G.phase === 'market'); } : () => { const G = window.ROBOCUS_GAME && window.ROBOCUS_GAME.G; return !!(G && G.round >= 1 && G.phase === 'upkeep'); }, { watch: true, vp: { width: 1280, height: 720 } });
  const { b, ctx, base, host, errs } = S; let pages = S.all.slice();
  if (inject) say('  given: ' + await host.evaluate(() => { const D = window.ROBOCUS_DEBUG; let n = 0; D.G.teams.forEach(t => t.robots.forEach(r => { r.wear = Object.assign({ parts: {}, lost: [], ints: {}, dents: {}, drones: [] }, r.wear || {}, { fo: 1 }); n++; })); D.updateHud(); return n + ' robots'; }));
  await Promise.all(pages.map(p => p.evaluate(WATCH)));
  await Promise.all(pages.map(p => p.evaluate(() => { window.__noBot = false; })));
  const t0 = Date.now(); let offShot = false, lostChecked = false, startChecked = false, rejoined = false, saveDone = false, fightsSeen = 0, offFights = 0, startFights = 0, lastFight = null, repairsSeen = 0;
  let prevFo = null;
  while (Date.now() - t0 < LIVE_MIN * 60000) {
    const st = await host.evaluate(() => { const G = window.ROBOCUS_DEBUG.G, V = window.RobocusView, S = V && V.state; return { over: G.over, round: G.round, phase: G.phase, fight: !!(S && !S.over && V && document.getElementById('fightView') && !document.getElementById('fightView').hidden), fkey: S ? S.seed + '|' + S.robots.map(R => R.spec.preset).join('+') : null, t: S ? S.t : 0,
      offs: S ? S.robots.reduce((n, R) => n + (R.fo ? (R.fo.offs || []).length : 0), 0) : 0, start0: S ? S.robots.filter(R => R.fo && R.fo.offT === 0).length : 0 }; }).catch(() => null);
    if (!st) { await sleep(300); continue; }
    if (st.over) break;
    // a piece comes off in a live fight: screenshot every screen at once
    if (st.fight && st.offs > 0 && !offShot && st.t > 0.6) { offShot = true; await Promise.all(pages.map((p, i) => p.screenshot({ path: path.join(OUT, 'ng-off-' + names[i] + '.png') })));
      const vs = await Promise.all(pages.map(p => p.evaluate(() => { const S = window.RobocusView.state; return S ? { t: +S.t.toFixed(2), off: S.robots.map(R => R.fo ? R.spec.preset + ' ' + (R.fo.offs || []).length : R.spec.preset).join(', ') } : null; })));
      say('  a piece came off: fight time per screen ' + vs.map((v, i) => names[i] + ' ' + JSON.stringify(v)).join(' · ')); }
    // a robot starts this fight without its piece: rejoin one joined screen in the middle of it (once)
    if (st.fight && st.start0 > 0 && !rejoined && st.t > 2) { rejoined = true;
      await Promise.all(pages.map((p, i) => p.screenshot({ path: path.join(OUT, 'ng-start-without-' + names[i] + '.png') })));
      const k = 2, url = await pages[k].url(); say('  P2 closes its tab mid-fight (a robot started this fight without its piece)'); await pages[k].close({ runBeforeUnload: true }); await sleep(2500);
      const p = await ctx.newPage(); p.on('pageerror', e => errs.push('P2b: ' + e.message)); await p.addInitScript(WATCH); await p.goto(url); pages[k] = p;
      const ok = await until(p, () => window.ROBOCUS_GAME && window.ROBOCUS_GAME.role === 'client' && window.ROBOCUS_DEBUG && window.ROBOCUS_DEBUG.G && window.ROBOCUS_DEBUG.G.teams, 30000);
      await sleep(1500);
      const [h, c] = [await ROBOTS(host), await ROBOTS(p)];
      want(ok && same(h, c), 'rejoin mid-fight (P2 back): lost pieces and levels as on the host' + (same(h, c) ? '' : ': ' + diff(h, c)));
      await p.screenshot({ path: path.join(OUT, 'ng-rejoin-fight-P2.png') }); }
    // fight bookkeeping: when the host's fight changes, compare the last one on every screen
    if (st.fkey && st.fkey !== lastFight) { lastFight = st.fkey; fightsSeen++; }
    if (!st.fight) {
      // after a fight: compare every screen's pieces / levels; the tag on the picture
      const all = await Promise.all(pages.map(p => p.evaluate(() => window.__ng.fights).catch(() => ({}))));
      for (const key of Object.keys(all[0])) { const f0 = all[0][key]; if (!f0.over || f0.cmp) continue; f0.cmp = true; await host.evaluate(k => { window.__ng.fights[k].cmp = true; }, key);
        const others = all.slice(1).map(a => a[key]).filter(Boolean);
        const nOff = Object.keys(f0.offs).length, nStart = Object.values(f0.start || {}).filter(n => n > 0).length;
        if (nOff) offFights++; if (nStart) startFights++;
        const offsSame = others.every(f => same(Object.entries(f.offs).filter(([k]) => !(f0.start && f0.start[k.split('#')[0]] > +k.split('#')[1])).sort(), Object.entries(f0.offs).filter(([k]) => !(f0.start && f0.start[k.split('#')[0]] > +k.split('#')[1])).sort()));
        const startSame = others.every(f => !f.start || !f0.start || same(f.start, f0.start));
        const skew = nOff ? Math.max(...others.map(f => Math.max(...Object.keys(f0.offs).map(k => f.wall[k] ? Math.abs(f.wall[k] - f0.wall[k]) : 0)))) : 0;
        say('  fight ' + key + ': pieces off ' + JSON.stringify(f0.offs) + ' started without ' + JSON.stringify(f0.start) + ' | seen by ' + (others.length + 1) + ' screens, same: offs ' + offsSame + ', start ' + startSame + ', wall-clock skew ' + skew + ' ms');
        want(offsSame && startSame, 'fight ' + key + ': the same pieces come off at the same fight time on every screen');
      }
      if (st.phase !== 'arena' && st.phase !== 'bets') {
        await sleep(1200);
        const R = await Promise.all(pages.map(p => ROBOTS(p).catch(() => null)));
        const fo = Object.values(R[0] || {}).reduce((n, r) => n + r.fo, 0);
        if (prevFo != null && fo < prevFo) repairsSeen += prevFo - fo; prevFo = fo;
        const lost = Object.entries(R[0] || {}).filter(([, r]) => r.fo > 0);
        if (lost.length && !lostChecked) { lostChecked = true;
          const okAll = R.slice(1).every(r => same(r, R[0]));
          want(okAll, 'after the fight: lost pieces and damage levels the same on every screen' + (okAll ? '' : ': ' + R.slice(1).map(r => diff(R[0], r)).filter(Boolean).join(' || ')));
          const tags = await Promise.all(pages.map(TAGS)), ids = lost.map(([k]) => k.split(':')[1]);
          say('  robots with a lost piece: ' + lost.map(([k, r]) => k + ' (' + r.z + ')').join('; '));
          tags.forEach((t, i) => say('  ' + names[i] + ' draws a LOST tag on ' + ids.filter(id => t.includes(id)).length + ' of ' + ids.length));
          want(tags.every(t => ids.every(id => t.includes(id))), 'the red LOST tag on every screen for every robot with a lost piece');
          await Promise.all(pages.map((p, i) => p.screenshot({ path: path.join(OUT, 'ng-lost-' + names[i] + '.png') })));
        }
        // the round-start save with lost pieces and damage: kept to load in a new room
        if (!saveDone && st.phase === 'upkeep') { const sv = await host.evaluate(() => window.ROBOCUS_GAME.saveText()); if (sv) { const o = JSON.parse(sv); const n = o.G.teams.reduce((a, t) => a + t.robots.reduce((x, r) => x + ((r.wear && r.wear.fo) || 0), 0), 0);
          const lv = o.G.teams.reduce((a, t) => a + t.robots.filter(r => r.wear).length, 0);
          if (n > 0 && lv > 0) { saveDone = sv; say('  kept the round ' + o.G.round + ' save: ' + n + ' lost pieces, ' + lv + ' robots with wear'); } } }
      }
    }
    for (const p of pages) await p.evaluate(() => { const v = document.getElementById('fightView'); if (v && !v.hidden) { const d = v.querySelector('.fv-done:not([hidden])'); if (d) d.click(); } }).catch(() => {});
    if (offShot && lostChecked && startFights && rejoined && saveDone && Date.now() - t0 > 60000) break;
    if (inject && startFights && rejoined) break;
    await sleep(250);
  }
  say('  live: ' + Math.round((Date.now() - t0) / 1000) + ' s, fights ' + fightsSeen + ', with a piece off ' + offFights + ', starting without a piece ' + startFights + ', lost pieces repaired ' + repairsSeen);
  if (inject) { want(startFights > 0, 'saw a robot start a fight without its piece'); want(rejoined, 'rejoined mid-fight with a lost piece'); }
  else { want(offShot, 'saw a piece fly off in a live fight'); want(lostChecked, 'saw a lost piece after a fight'); }
  // the save in a new room
  if (inject) {} else if (saveDone) {
    const room2 = 'NG' + SEED + 'L', h2 = await ctx.newPage(); h2.on('pageerror', e => errs.push('load: ' + e.message));
    const fileUrl = base.split('?')[0];
    await h2.goto(fileUrl + '?net=local&room=' + room2 + '&host=1&name=Host'); await sleep(600);
    await h2.setInputFiles('#nlLoad', { name: 'save.json', mimeType: 'application/json', buffer: Buffer.from(saveDone) }); await sleep(600);
    const c2 = await ctx.newPage(); c2.on('pageerror', e => errs.push('load P1: ' + e.message)); await c2.addInitScript(() => { window.__noBot = true; window.__noAuto = true; }); await c2.goto(fileUrl + '?net=local&room=' + room2 + '&name=P1&bot=1'); await sleep(2500);
    await h2.evaluate(() => { window.__noBot = true; window.__noAuto = true; });
    await h2.waitForSelector('#nlStart:not([disabled])', { timeout: 20000 }).catch(() => {}); await h2.evaluate(() => { const s = document.getElementById('nlStart'); if (s) s.click(); }); await sleep(3000);
    const o = JSON.parse(saveDone), want0 = {}; o.G.teams.forEach((t, ti) => t.robots.forEach(r => { want0[ti + ':' + r.id] = JSON.stringify(r.wear || null); }));
    const got = p => p.evaluate(() => { const G = window.ROBOCUS_DEBUG.G, o = {}; G.teams.forEach((t, ti) => t.robots.forEach(r => { o[ti + ':' + r.id] = JSON.stringify(r.wear || null); })); return o; });
    const [gh, gc] = [await got(h2), await got(c2)], [lh, lc] = [await ROBOTS(h2), await ROBOTS(c2)];
    const shapes = await Promise.all([h2, c2].map(p => p.evaluate(() => ({ shapes: !!(window.Repair2 && window.Repair2.OPT ? window.Repair2.OPT.shapes : null), flyoff: window.ROBOCUS_DEBUG.BALref.flyoff, round: window.ROBOCUS_DEBUG.G.round, phase: window.ROBOCUS_DEBUG.G.phase }))));
    say('  loaded in a new room: host ' + JSON.stringify(shapes[0]) + ', P1 ' + JSON.stringify(shapes[1]));
    want(same(gh, want0), 'save loaded in a new room: the host has every robot\'s wear (lost pieces, damage) as saved' + (same(gh, want0) ? '' : ': ' + diff(want0, gh)));
    want(same(gc, want0), 'save loaded in a new room: the joined screen too' + (same(gc, want0) ? '' : ': ' + diff(want0, gc)));
    want(same(lh, lc), 'save loaded: damage levels and words the same on host and joined');
    want(shapes.every(s => s.flyoff === true && s.round === o.G.round), 'save loaded: next gen on, same round');
    const tg = await TAGS(h2); say('  loaded host draws ' + tg.length + ' LOST tags');
    await h2.screenshot({ path: path.join(OUT, 'ng-loaded-host.png') }); await c2.screenshot({ path: path.join(OUT, 'ng-loaded-P1.png') });
    // the host's Resume (browser save) holds the same text as the round save
    const hs = await host.evaluate(() => { try { return JSON.parse(localStorage.getItem('robocus2.hostSave')).save; } catch (e) { return null; } });
    say('  the Resume save in the host browser: ' + (hs ? 'there, round ' + JSON.parse(hs).G.round + ', lost pieces ' + JSON.parse(hs).G.teams.reduce((a, t) => a + t.robots.reduce((x, r) => x + ((r.wear && r.wear.fo) || 0), 0), 0) : 'none'));
  } else want(false, 'never got a round save with a lost piece');
  if (errs.length) bad.push('part ' + (inject ? 3 : 1) + ': ' + errs.length + ' page errors: ' + errs.slice(0, 3).join(' | '));
  await b.close();
}

async function part2() {
  say('== Part 2: Upkeep, frozen, seed ' + (SEED + 1));
  const S = await setup(SEED + 1, () => { const G = window.ROBOCUS_GAME && window.ROBOCUS_GAME.G; if (G && G.phase === 'upkeep' && G.round >= 1) { window.__noAuto = true; return true; } return false; }, { vp: { width: 1280, height: 720 } });
  const { b, ctx, host, errs, seatOf } = S;
  const c = await host.evaluate(() => { const G = window.ROBOCUS_DEBUG.G, g = G.gather; return [1, 2, 3].find(s => window.ROBOCUS_GAME.isHuman(s) && !(g && g.done && g.done[s])); });
  if (c == null) { bad.push('part 2: every joined seat was already done with Upkeep'); await b.close(); return; }
  let cp = seatOf[c]; const url = cp.url(); say('  joined seat ' + c);
  for (const p of S.all) await p.evaluate(() => { window.__noAuto = true; });
  const ids = await host.evaluate(c => { const D = window.ROBOCUS_DEBUG, G = D.G, t = G.teams[c];
    const mk = (who, k) => { const r = JSON.parse(JSON.stringify(t.robots[0])); r.id = 'NG' + k; r.uid = 'NGu' + k; r.name = who; r.level = D.mkRobot(who).level; r.parts = []; delete r.leg; delete r.rar; r.ready = true; r.rest = 0;
      r.wear = { parts: {}, lost: [], ints: {}, dents: {}, drones: [], fo: 1 }; return r; };
    t.robots = [mk('Gyro', 1), mk('Buzzkill', 2)]; t.credits = 9; t.rep = { used: {}, free: 1 }; D.updateHud(); return t.robots.map(r => String(r.id)); }, c);
  for (let t = 0; t < 20; t++) { const r = await ROBOTS(cp); if (r && Object.keys(r).some(k => k.includes(':NG2:'))) break; await sleep(300); }
  await sleep(1000);
  const R0 = await Promise.all(S.all.map(ROBOTS));
  say('  the two robots on the host: ' + Object.entries(R0[0]).filter(([k]) => /:NG\d:/.test(k)).map(([k, r]) => k + ' fo ' + r.fo + ' (' + r.z + ')').join('; '));
  want(R0.every(r => same(r, R0[0])), 'Upkeep: lost pieces and zone words the same on every screen');
  const tags = await Promise.all(S.all.map(TAGS)); tags.forEach((t, i) => say('  ' + names[i] + ': LOST tags on ' + ids.filter(id => t.includes(id)).length + ' of 2'));
  want(tags.every(t => ids.every(id => t.includes(id))), 'Upkeep: the red tag on every screen');
  const note = await cp.evaluate(() => (document.getElementById('promptBar') || {}).innerText || ''); say('  joined screen note: ' + note.replace(/\s+/g, ' ').slice(0, 300));
  want(/LOST/i.test(note), 'the joined screen\'s YOUR MOVE note offers the lost piece');
  for (const [i, p] of S.all.entries()) await p.screenshot({ path: path.join(OUT, 'ng-up-' + names[i] + '.png') });
  // the rejoin in the middle of Upkeep with a piece lost
  await cp.close({ runBeforeUnload: true }); await sleep(2500);
  cp = await ctx.newPage(); cp.on('pageerror', e => errs.push('P' + c + 'b: ' + e.message)); await cp.addInitScript(() => { window.__noBot = true; window.__noAuto = true; }); await cp.goto(url);
  await until(cp, () => window.ROBOCUS_DEBUG && window.ROBOCUS_DEBUG.G && window.ROBOCUS_DEBUG.G.phase === 'upkeep', 30000); await sleep(2000);
  { const [h, r] = [await ROBOTS(host), await ROBOTS(cp)]; want(same(h, r), 'rejoin mid-Upkeep: the joined screen has the lost pieces and levels as the host' + (same(h, r) ? '' : ': ' + diff(h, r))); }
  await cp.screenshot({ path: path.join(OUT, 'ng-up-rejoined.png') });
  // repair by a click on the zone's FIX: first with the free action, then without (crew or credits)
  const fix = async id => { const pt = await cp.evaluate(id => { const D = window.ROBOCUS_DEBUG, Z = D.zonesOf(D.G.teams[window.ROBOCUS_GAME.HS].robots.find(r => String(r.id) === id)), z = Object.values(Z).find(q => q.piece);
    const hh = D.hitRegions.slice().reverse().find(x => x.kind === 'zone_fix' && String(x.robot.id) === id && (!z || x.zone === z.key)); return hh ? D.worldToScreen(hh.x + hh.w / 2, hh.y + hh.h / 2) : null; }, id);
    if (!pt) return 'no FIX'; await cp.mouse.click(pt.x, pt.y); return 'clicked'; };
  const team = p => p.evaluate(c => { const t = window.ROBOCUS_DEBUG.G.teams[c]; return { cr: t.credits, free: t.rep && t.rep.free, crew: (t.crew || []).filter(x => !x.used && !x.exh).length, fo: t.robots.map(r => (r.wear && r.wear.fo) || 0) }; }, c);
  // T70's pressed look on a joined screen: a board click gets a spinning ring, a button looks pressed (net-wait) until the host answers
  await cp.evaluate(() => { window.__press = { ring: 0, btn: 0 }; new MutationObserver(ms => { for (const m of ms) { for (const n of m.addedNodes || []) if (n.classList && n.classList.contains('net-ring')) window.__press.ring++;
    if (m.type === 'attributes' && m.target.classList && m.target.classList.contains('net-wait')) window.__press.btn++; } }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] }); });
  for (const [k, id] of ids.entries()) {
    if (k === 1) await host.evaluate(c => { const t = window.ROBOCUS_DEBUG.G.teams[c]; t.rep = Object.assign({}, t.rep, { free: 0 }); window.ROBOCUS_DEBUG.updateHud(); }, c);
    await sleep(1200);
    const before = await team(host), r = await fix(id);
    const ok = await until(host, ([c, k]) => { const r = window.ROBOCUS_DEBUG.G.teams[c].robots[k]; return !(r.wear && r.wear.fo); }, 8000, [c, k]);
    const after = await team(host); say('  repair ' + (k ? 'without a free action' : 'with the free action') + ': ' + r + '; host before ' + JSON.stringify(before) + ' after ' + JSON.stringify(after));
    want(ok, 'repair ' + (k + 1) + ' (' + (k ? 'crew / credits' : 'free action') + ') by a click on the joined screen: the piece is back on the host');
    await sleep(1500); const R = await Promise.all([host, cp, ...S.all.filter(p => p !== host && p !== seatOf[c])].map(ROBOTS));
    want(R.every(x => same(x, R[0])), 'repair ' + (k + 1) + ': every screen sees the piece back');
    await cp.screenshot({ path: path.join(OUT, 'ng-up-repaired' + (k + 1) + '.png') });
  }
  { const bt = await cp.$('#promptBar button:has-text("Done")'); if (bt) await bt.click(); await sleep(1500);
    const pr = await cp.evaluate(() => window.__press), lat = await cp.evaluate(() => (document.getElementById('netBadge') || {}).textContent || '');
    say('  joined screen: spinning rings on board clicks ' + pr.ring + ', pressed buttons ' + pr.btn + ', badge "' + lat.trim() + '"');
    want(pr.ring > 0 && pr.btn > 0, 'the pressed look on the joined screen (ring on a board click, pressed Done button)'); want(/\d+\s*ms/.test(lat), 'the link-delay number in the joined screen badge'); }
  if (errs.length) bad.push('part 2: ' + errs.length + ' page errors: ' + errs.slice(0, 3).join(' | '));
  await b.close();
}

(async () => {
  if (PARTS.includes('1')) await part1().catch(e => bad.push('part 1 crashed: ' + e.message));
  if (PARTS.includes('3')) await part1(SEED + 2, true).catch(e => bad.push('part 3 crashed: ' + e.message));
  if (PARTS.includes('2')) await part2().catch(e => bad.push('part 2 crashed: ' + e.message));
  console.log(bad.length ? 'FAIL: ' + bad.join('; ') : 'OK');
  process.exit(bad.length ? 1 : 0);
})();

// T84 (Kev, 21 Nov playtest: as host he "ran out of time picking the fighters (30 s) and on spare or scrap (20 s)"; in three of his
// games a half-made pick was wiped when the clock ran out). The host's own steps: picking the fighters 60 s (BAL.hostPickMs),
// spare or scrap 30 s (BAL.hostFateMs); when the fighter pick runs out, what the host picked stays and only the missing team(s)
// are filled in (the most fame), with a ⌛ line that says what was kept and what was filled in. Fame [8, 9, 7, 10] in every case,
// so "the most fame" is team 3, then team 1.
// Solo (you are seat 0, three AI teams):
//   1. real lengths: the note counts down from 60 s (fighters) and 30 s (spare or scrap);
//   2. short clock (4 s): pick team 2 in the note (a real click), let it run out: team 2 kept, team 3 filled in; the ⌛ line says so;
//   3. pick yourself and team 1, no Invite click: both kept, nothing filled in;
//   4. pick nothing: teams 3 and 1 (the most fame), "nothing picked";
//   5. while the other players may still offer you a deal (G.pickTeams not open yet) the note has no pick buttons (a click there
//      used to do nothing, and a joined host's pressed pick vanished).
// Online (one host page + 3 joined screens, local transport, bots frozen, BAL.hostPickMs 5 s):
//   6. the host page's seat (0) is the round's host: picks team 2 in its note, runs out: [2, 3] on the host and every joined screen;
//   7. joined seat 1 is the round's host: picks team 2 in its own note (a real click on the joined screen), runs out: [1?]: the
//      fight is team 2 + team 3 on every screen, and the ⌛ line reaches seat 1's log;
//   8. joined seat 1 picks team 0, then the host page presses Skip for seat 1 (src2/net.js waiting list): team 0 kept, team 3 filled in.
//   node tools/mp-scenario/host-pick.js
const path = require('path');
(async () => {
  const b = await require('./launch.js')(require('playwright'));
  const PLK = require('../planck-local.js'), PL = PLK.find();
  const bad = [], errs = [], say = (tag, x) => console.log(tag + ': ' + x);
  const FAME = [8, 9, 7, 10];
  async function open(bal = {}) {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', e => errs.push(e.message));
    await PLK.route(p, PL);
    await p.goto(require('url').pathToFileURL(path.resolve('prototypes/tabletop-2.html')).href + '?seed=11&bal=' + encodeURIComponent(JSON.stringify(Object.assign({ tradeFloor: false }, bal)))); await p.waitForTimeout(800);
    await p.evaluate(() => { window.__noSlide = true; window.__noAuto = true; });
    await p.click('#pAct2'); await p.waitForTimeout(1500); await p.mouse.move(5, 5);
    return p;
  }
  // the arena before the pick, host `host`, every team one ready robot; pick: [] = the pick is open, null = offers still pending
  const prepJs = ([host, fame, pick]) => { const D = window.ROBOCUS_DEBUG || window.ROBOCUS_GAME, G = D.G;
    G.teams.forEach((t, i) => { t.credits = 12; t.fame = fame[i]; t.hand = []; t.secBots = 0; t.debt = 0; t.robots.forEach(r => { r.exhausted = false; }); });
    for (let s = 0; s < 4; s++) if (D.PS) D.PS(s).choose = false;
    G.phase = 'arena'; G.host = host; G.fight = null; G.hostStep = false; G.chooseMyBot = false; G.arenaEvent = null; G.houseRobot = false; G.arenaPick = 'open'; G.pendingFormat = 'duel'; G.nextEvent = null; G.standIn = null; G.inviteOffers = []; G.awaitingJudgment = false;
    G.pickTeams = pick; D.updateHud(); };
  const fightTeams = p => p.evaluate(() => { const G = (window.ROBOCUS_DEBUG || window.ROBOCUS_GAME).G; return G.fight ? G.fight.teams.slice().sort() : null; });
  const waitFight = async (p, ms) => { for (let t = 0; t < ms; t += 150) { const f = await fightTeams(p); if (f) return f; await p.waitForTimeout(150); } return null; };
  const logOf = (p, n = 8) => p.evaluate(n => window.ROBOCUS_DEBUG.PT.game.events.filter(e => e.k === 'msg').slice(-n).map(e => e.text.replace(/<[^>]+>/g, '')), n);
  const lateLine = async (p, re) => { for (let t = 0; t < 4000; t += 200) { const l = (await logOf(p, 12)).filter(x => /^⌛ No answer in time \(👑 picking the fighters\)/.test(x)).pop(); if (l && re.test(l)) return l; await p.waitForTimeout(200); } return (await logOf(p, 12)).filter(x => /^⌛/.test(x)).pop() || '(no ⌛ line)'; };
  const clickInv = async (p, ti) => { const sel = '#promptBar [data-inv="' + ti + '"]'; await p.waitForSelector(sel + ':not([disabled])', { timeout: 6000 }); await p.click(sel); await p.mouse.move(5, 5); };
  const waitPick = async (p, host, want) => { for (let t = 0; t < 5000; t += 100) { if (JSON.stringify(await host.evaluate(() => (window.ROBOCUS_DEBUG.G.pickTeams || []).slice())) === JSON.stringify(want)) return true; await p.waitForTimeout(100); } return false; };
  const sec = p => p.evaluate(() => (document.querySelector('#promptBar .st-clock .rx-sec') || {}).textContent || '');
  const N = [];

  // ---- 1. real lengths
  { const p = await open(); N.push(...await p.evaluate(() => window.ROBOCUS_DEBUG.G.teams.map(t => t.name)));
    await p.evaluate(prepJs, [0, FAME, []]); await p.waitForTimeout(1200); const s1 = await sec(p);
    await p.evaluate(() => { const D = window.ROBOCUS_DEBUG, G = D.G, L = G.teams[1]; G.pickTeams = null; G.phase = 'after'; G.fight = { teams: [0, 1], robots: [G.teams[0].robots[0], L.robots[0]], sides: [0, 1], loser: { team: 1, robot: L.robots[0] }, fateI: 1, fateN: 1, fateOffers: { spare: [], scrap: [] }, crateQueue: [] }; G.fateBusy = false; G.awaitingJudgment = true; D.updateHud(); });
    await p.waitForTimeout(1200); const s2 = await sec(p);
    say('1 countdowns', 'fighters ' + s1 + ', spare or scrap ' + s2);
    if (!/^(59|60) s$/.test(s1)) bad.push('1: fighters countdown ' + s1 + ', want 60 s');
    if (!/^(29|30) s$/.test(s2)) bad.push('1: spare or scrap countdown ' + s2 + ', want 30 s');
    await p.close(); }
  // ---- 2-5. solo, short clock
  for (const [k, picks, want, re] of [
    [2, [2], [2, 3], /kept your pick .*\b(\w+ )*/],
    [3, [0, 1], [0, 1], /nothing filled in/],
    [4, [], [1, 3], /nothing picked: the game invites/]]) {
    const p = await open({ hostPickMs: 4000 });
    await p.evaluate(prepJs, [0, FAME, []]); await p.waitForTimeout(300);
    for (const ti of picks) await clickInv(p, ti);
    const ok = await waitPick(p, p, picks); if (!ok) bad.push(k + ': the clicks did not make the pick ' + JSON.stringify(picks));
    const t0 = Date.now(), f = await waitFight(p, 10000), dt = (Date.now() - t0) / 1000;
    const l = await lateLine(p, k === 2 ? new RegExp('kept your pick ' + N[2] + '; the game filled in ' + N[3] + ' \\(the most fame\\)') : re);
    say(k + ' solo, picked ' + JSON.stringify(picks), 'fight ' + JSON.stringify(f) + ' after ' + dt.toFixed(1) + ' s · ' + l);
    if (JSON.stringify(f) !== JSON.stringify(want)) bad.push(k + ': fight ' + JSON.stringify(f) + ', want ' + JSON.stringify(want));
    if (k === 2 && !new RegExp('kept your pick ' + N[2] + '; the game filled in ' + N[3] + ' \\(the most fame\\)').test(l)) bad.push(k + ': log ' + l);
    if (k === 3 && !new RegExp('kept your pick ' + N[0] + ' and ' + N[1] + ' \\(nothing filled in\\)').test(l)) bad.push(k + ': log ' + l);
    if (k === 4 && !new RegExp('nothing picked: the game invites ' + N[3] + ' and ' + N[1]).test(l)) bad.push(k + ': log ' + l);
    await p.close(); }
  { const p = await open();
    await p.evaluate(prepJs, [0, FAME, null]); await p.waitForTimeout(400);
    const n = await p.evaluate(() => ({ btns: document.querySelectorAll('#promptBar [data-inv]').length, txt: document.getElementById('promptBar').innerText.replace(/\s+/g, ' ') }));
    say('5 offers pending', JSON.stringify(n));
    if (n.btns || !/offer you a deal first/.test(n.txt)) bad.push('5: while offers are pending the note shows ' + JSON.stringify(n));
    await p.close(); }
  await b.close();

  // ---- online
  if (!process.env.NO_ONLINE) {
    const { setup } = require('./lib.js');
    const { b: b2, host, cl, errs: e2, seatOf } = await setup(7, () => { const G = window.ROBOCUS_GAME && window.ROBOCUS_GAME.G; return !!(G && G.phase === 'intrigue' && G.round >= 1 && G.intrigueTurn >= 0 && !G.ivBusy); }, { bal: { hostPickMs: 5000 } });
    const M = await host.evaluate(() => window.ROBOCUS_DEBUG.G.teams.map(t => t.name));
    const all = [host, ...cl];
    const everyScreen = async (k, want) => { for (const p of all) { let f = null; for (let t = 0; t < 4000; t += 150) { f = await fightTeams(p); if (f) break; await p.waitForTimeout(150); }
      if (JSON.stringify(f) !== JSON.stringify(want)) bad.push(k + ': screen of seat ' + await p.evaluate(() => window.ROBOCUS_GAME.HS) + ' shows fight ' + JSON.stringify(f) + ', want ' + JSON.stringify(want)); } };
    const reset = async () => { await host.evaluate(() => { const G = window.ROBOCUS_DEBUG.G; for (let s = 0; s < 4; s++) window.ROBOCUS_DEBUG.PS(s).choose = false; G.chooseMyBot = false; G.fight = null; G.pickTeams = null; window.ROBOCUS_DEBUG.updateHud(); }); await host.waitForTimeout(800); };
    // 6. the host page's seat 0 is the round's host
    await host.evaluate(prepJs, [0, FAME, []]); await host.waitForTimeout(800);
    await clickInv(host, 2); await waitPick(host, host, [2]);
    { const f = await waitFight(host, 12000), l = await lateLine(host, /kept your pick/);
      say('6 host page hosts, picked [2]', 'fight ' + JSON.stringify(f) + ' · ' + l);
      if (!new RegExp('kept your pick ' + M[2] + '; the game filled in ' + M[3]).test(l)) bad.push('6: log ' + l);
      await everyScreen(6, [2, 3]); }
    await reset();
    // 7. joined seat 1 is the round's host, picks team 2 on its own screen
    await host.evaluate(prepJs, [1, FAME, []]); await host.waitForTimeout(1200);
    await clickInv(seatOf[1], 2);
    if (!(await waitPick(seatOf[1], host, [2]))) bad.push('7: the joined host\'s click did not reach the host');
    { const s = await sec(seatOf[1]); say('7 joined host note countdown', s); if (!/^\d s$/.test(s)) bad.push('7: no countdown on the joined host\'s note (' + s + ')'); }
    { const f = await waitFight(host, 12000), l = await lateLine(seatOf[1], /kept your pick/);
      say('7 joined host, picked [2]', 'fight ' + JSON.stringify(f) + ' · seat 1 log: ' + l);
      if (!new RegExp('kept your pick ' + M[2] + '; the game filled in ' + M[3]).test(l)) bad.push('7: seat 1 log ' + l);
      await everyScreen(7, [2, 3]); }
    await reset();
    // 8. joined seat 1 picks team 0, then the host page's Skip for seat 1
    await host.evaluate(([F]) => { window.ROBOCUS_DEBUG.BAL.hostPickMs = 60000; }, [FAME]);
    await host.evaluate(prepJs, [1, FAME, []]); await host.waitForTimeout(1200);
    await clickInv(seatOf[1], 0);
    if (!(await waitPick(seatOf[1], host, [0]))) bad.push('8: the joined host\'s click did not reach the host');
    await host.evaluate(() => window.ROBOCUS_GAME.skipSeat(1));
    { const f = await waitFight(host, 6000), L = await logOf(seatOf[1], 10), l = L.filter(x => /Skipped \(👑 picking the fighters\)/.test(x)).pop() || '(no line)';
      say('8 joined host picked [0], host pressed Skip', 'fight ' + JSON.stringify(f) + ' · seat 1 log: ' + l);
      if (JSON.stringify(f) !== '[0,3]') bad.push('8: fight ' + JSON.stringify(f) + ', want [0,3] (the pick kept, the most fame filled in)');
      if (!new RegExp('kept your pick ' + M[0] + '; filled in ' + M[3]).test(l)) bad.push('8: seat 1 log ' + l); }
    errs.push(...e2);
    await b2.close();
  }
  if (errs.length) bad.push(errs.length + ' page errors: ' + errs.slice(0, 3).join(' | '));
  console.log(bad.length ? 'FAIL\n  ' + bad.join('\n  ') : 'OK');
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

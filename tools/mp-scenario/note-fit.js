// T84 (K63a; docs/robocus-playtest-ready.md section 3: at 1280 x 720 long questions in the yellow note ran under its buttons).
// Walks every question the note can show (the table in docs/robocus-2.0.1-screen.md, T31) with the longest texts the game
// makes: 20-letter team names (the name box's limit, in W, the widest letter), the longest card text, next-gen damage text on
// robots ("Weapon broken, tip gone"...), two and three lines of list. For each, at each size (default 1280x720 and 1920x1080):
// where it shows (the note, or the box over the pit when the note can't hold it), and what a player can't read or reach:
//   cutPx  - pixels of the question's text hidden (the text box scrolls; 0 = all of it shows);
//   under  - the text runs under the first answer button (px);
//   btnOut - answer buttons outside the note or off screen;
//   rail   - rows of "Before we move on" cut, or the list off screen; logPx - the log's height left (at least 60 px);
//   box    - for a question in the box: buttons off screen.
// Also the host's own fighter pick (the note with the arena list and four team buttons). The trading floor's hint line: first-minute.js.
//   node tools/mp-scenario/note-fit.js [shotsDir] [sizes]   (shotsDir: a screenshot of the five worst at each size)
// Exit 0 = nothing cut anywhere.
const path = require('path'), fs = require('fs');
(async () => {
  const shots = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : null; if (shots) fs.mkdirSync(shots, { recursive: true });
  const sizes = (process.argv[3] || '1280x720,1920x1080').split(',').map(s => s.split('x').map(Number));
  const PREFIX = process.env.SHOT_PREFIX || 't84';
  const b = await require('./launch.js')(require('playwright'));
  const PLK = require('../planck-local.js'), PL = PLK.find();
  const bad = [], errs = [];
  const W20 = process.env.NAMES ? process.env.NAMES.split(',') : ['WWWWWWWWWWWWWWWWWWW1', 'WWWWWWWWWWWWWWWWWWW2', 'WWWWWWWWWWWWWWWWWWW3', 'WWWWWWWWWWWWWWWWWWW0'];
  // the questions: [id, title, html, buttons (label; '!' first = secondary), small (reaction window)]
  const Z = '⚙️ Drive 38%, bent 23°, warped · ⚔️ Weapon broken, tip gone · 🛡️ Body 41%, torn open (🧠 chip fried)';
  const [A, B2, C, ME] = W20.map(n => '<b>' + n + '</b>');
  const CQ = n => 'Smoke and Mirrors (' + n + ')';   // a flavour name and the card's name, as cardQ writes it
  const Q = ct => [
    ['reaction-none', '⏱️ Reaction window', A + ' plays ' + CQ('Hostile Buyout') + ' on ' + C + ': <i>' + ct + '</i> Now: Grandmaster for 11 Cr.<br>' + A + ' has 3 Security Bots ready.<div class="rw-none">You have no card to play here.</div>', ['!OK'], true],
    ['reaction-cards', '⏱️ Reaction window', A + ' plays ' + CQ('Hostile Buyout') + ' on YOU: <i>' + ct + '</i> Now: Grandmaster for 11 Cr.', ['🛡️ Roll a Security Bot (2 in your garage, 4-6 blocks it)', '⛓️ Override (cancel the card; you pay 2 Cr)', '🔥 Firewall (block it, the card goes back)', '!Let it happen (you lose Grandmaster, worth 11 Cr, for 11 Cr)'], true],
    ['reaction-botch', '🔧 Botched Install?', 'Parts won in the Market:<br>' + A + ': Sensor scrambler on Grandmaster (5 Cr)<br>' + B2 + ': Reinforced hull on Bricklayer (4 Cr)<br>Botched Install: the install fails and the part is scrapped (its owner gets half the price back, you take 1 Cr). Or threaten it and ask for a payoff.', ['🔧 Botch Sensor scrambler', '🔧 Botch Reinforced hull', '💰 Threaten ' + W20[0], '💰 Threaten ' + W20[1], '!Let it happen'], true],
    ['second-robot', '🤖🤖 Second robot?', 'The host called <b>2 robots per side</b>. Send a second robot with <b>Grandmaster</b>?', ['🤖 Bricklayer (' + Z + ')', '🤖 Juggernaut (' + Z + ')', '🤖 Thwacker (' + Z + ')', '!Just one'], false],
    ['joint-venture', '🤝 ' + CQ('Joint Venture'), A + ' and ' + B2 + ' each secretly commit 2 Cr. Both commit: each gains 7. One defects: the defector takes both stakes.', ['Commit', '!Defect'], false],
    ['hostile-buyout', '🏢 ' + CQ('Hostile Buyout'), A + ' wants to buy your <b>Grandmaster</b> (worth 14 Cr) for 14 Cr (its value: level 3, two parts, a Fan token). Refuse and lose 1 fame.', ['Sell it (+14 Cr)', '!Refuse (−1 fame)'], false],
    ['tag-licence', '🤝 Tag Team Licence', 'Pick your ally for this round\'s 2v2. Refusing costs them 1 fame.', [W20[0] + ' (11 fame)', W20[1] + ' (10 fame)', W20[2] + ' (9 fame)'], false],
    ['tag-offer', '🤝 Tag Team offer', A + ' wants you as its ally in a 2v2 this round and offers <b>3 Cr, Sensor scrambler</b>. Refuse and lose 1 fame.', ['Team up', '!Refuse (−1 fame)'], false],
    ['stash-fit', '🔩 Fit Sensor scrambler (Legendary)', 'On which robot?', ['Grandmaster', 'Bricklayer', 'Juggernaut', '!Cancel'], false],
    ['upkeep-debt', '🧾 You can\'t pay your upkeep', 'You are <b>2 Cr</b> short. Spartacus rule: scrap one robot of your choice for each credit you can\'t pay.', ['👎 Scrap Grandmaster (worth 14 Cr)', '👎 Scrap Bricklayer (worth 9 Cr)', '👎 Scrap Juggernaut (worth 7 Cr)', '👎 Scrap Thwacker (worth 5 Cr)', '👎 Scrap Scavenger (worth 3 Cr)', '👎 Scrap Lodestone (worth 3 Cr)'], false],
    ['backing-request', '🤝 Backing request', A + ' asks you to back a scheme against ' + B2 + ' and offers <b>2 Cr, Sensor scrambler</b>.<br>Your 11 fame would count for that one card. They don\'t have to tell you what it is.', ['🤝 Accept', '!Refuse'], false],
    ['offer-robot', '🤝 Offer from ' + W20[0], A + ' offers you its robot <b>Grandmaster</b> (★★★, Hammer, damage: ' + Z + ', worth 14 Cr) for <b>9 Cr</b>: you give 9 Cr, you get Grandmaster in your garage.<br>Your bays: 2 of 3 used.', ['🤝 Accept', '!Refuse'], false],
    ['offer-part', '🤝 Offer from ' + W20[0], A + ' offers you Sensor scrambler (Legendary) for <b>5 Cr</b>: you give 5 Cr, you get the part.<br>On Grandmaster: 40-60% → 60-80% vs the field; on Bricklayer: no change; on Juggernaut: 20-40% → 40-60%.', ['🤝 Accept', '!Refuse'], false],
    ['trade-offer', '🤝 Trade offer from ' + W20[0], A + ' offers <b>4 Cr, Sensor scrambler, Reinforced hull, 1 Security Bot</b> for your <b>Grandmaster (worth 14 Cr), Bodyguard drone</b>. A yes unlocks your bids.', ['🤝 Accept', '!Refuse'], false],
    ['paid-off', '💰 Paid Off', 'Which team gets your 3 credits?', [W20[0] + ' (11 fame, 14 Cr)', W20[1] + ' (10 fame, 12 Cr)', W20[2] + ' (9 fame, 3 Cr)'], false],
    ['not-my-robot', '🙅 Not My Robot', 'Who does ' + A + '\'s scheme hit instead of you?', [W20[1] + ' (10 fame)', W20[2] + ' (9 fame)', W20[3] + ' (8 fame)'], false],
    ['museum', '🏛️ Museum Donation', 'Donate a robot or a ready crew member to the museum for +1 fame. Which one?', ['🤖 Grandmaster (worth 14 Cr)', '🤖 Bricklayer (worth 9 Cr)', '🤖 Juggernaut (worth 7 Cr)', '🔧 Mechanic', '👷 Chief Engineer', '🧮 Accountant'], false],
    ['botch-now', '🔧 Botch it now?', A + ' didn\'t pay. Play Botched Install on its Sensor scrambler (Legendary)?', ['🔧 Botch it', '!Let it go'], false],
    ['threat-pay', '💰 A threat', A + ' says it will wreck your Sensor scrambler (Legendary) (Botched Install) unless you pay <b>3 Cr</b>.', ['Pay 3 Cr', '🤝 Offer something else', '!Refuse'], false],
    ['host-picks', '👑 Host ' + W20[0] + ' picks the fighters', 'This round: <b>⚔️ Duel · open floor</b>.<br>Make the host a deal? You pay only if the host does what you ask.', ['✋ Invite me', '🙈 Leave me out', '!No deal'], false],
    ['host-picks-event', '👑 Host ' + W20[0] + ' picks the fighters', 'This round: <b>🤖🤖 2 robots per side</b> (the host paid 1 Cr; each team sends two robots; 🪚 Floor Saws, 1 Cr).<br>Make the host a deal? You pay only if the host does what you ask.', ['✋ Invite me', '🙈 Leave me out', '!No deal'], false],
    ['host-step', '🏟️ Host step', 'This round\'s fight is a ⚔️ Duel on 🪚 Floor Saws with the House Robot. You are the host. Play an Arena card?<br>🪞 ' + CQ('Mirror Match') + ': each robot fights as 2 copies and keeps its healthiest copy\'s damage.', ['🪞 Play ' + CQ('Mirror Match'), '!No'], false],
    ['hacker', '💻 Hacker', 'Your Hacker gets into ' + W20[0] + '\'s systems: face-down Smear Campaign (played by ' + W20[1] + ').', ['OK'], false],
    ['scope', '✦ Scope', 'Your Sniper spots a face-down card on <b>Grandmaster</b>: Smear Campaign (played by ' + W20[1] + ').', ['OK'], false],
    ['bookies-friend', '🔍 Bookie\'s Friend', 'Hidden cards in this fight:<br>On Grandmaster (' + W20[0] + '): Coolant Leak, played by ' + W20[1] + '<br>On Bricklayer (' + W20[2] + '): Smear Campaign, played by ' + W20[3], ['OK'], false],
    ['swap-entry', '🔀 ' + CQ('Swap the Entry') + '?', 'Bets are locked. Change which robot a team sends:', [W20[0] + ': Grandmaster → Bricklayer', W20[0] + ': Grandmaster → Juggernaut', W20[1] + ': Thwacker → Scavenger', W20[1] + ': Thwacker → Lodestone', W20[2] + ': Hornet → Pincher', '!No'], false],
    ['swap-payoff', '🔀 Swap or payoff?', 'Swap now, or ask ' + A + ' to pay you to leave its line-up alone?', ['🔀 Swap now', '💰 Demand a payoff'], false],
    ['threat-swap', '💰 A threat', A + ' will make you send <b>Bricklayer</b> instead of Grandmaster (' + CQ('Swap the Entry') + ') unless you pay <b>2 Cr</b>.', ['Pay 2 Cr', '!Refuse'], false],
    ['spare-scrap', '👑 Spare or scrap? (2 of 3)', 'Host ' + A + ' decides the fate of ' + B2 + '\'s <b>Grandmaster</b> (worth 14 Cr) (every losing robot is judged in turn). Push the decision? You pay only if the host does what you ask.<br>It lost its hammer head in a fight. Without it the hammer hits for half.', ['👍 Plead to spare', '👎 Push to scrap', '!Stay out'], false],
    ['treacherous', '✦ Treacherous', 'Grandmaster may switch to the other side of this 2v2 (3 against 1). Your team gets fame if its new side wins.', ['Switch sides', '!Stay'], false],
    ['stand-in', '👑 Who steps in?', A + ' has no ready robot and declines (−1 fame). Who steps in against ' + B2 + '\'s Grandmaster (★★★, 40-60%)?', [W20[2] + ' · Bricklayer · 40-60%', W20[3] + ' · Juggernaut · 20-40%'], false],
    ['fire-sale', '💼 ' + CQ('Fire Sale'), 'Sold: Grandmaster, Bricklayer (+23 Cr). Sell to the bank at value + 1, one at a time. You keep at least one robot.', ['💼 Sell Juggernaut (+8 Cr)', '💼 Sell Thwacker (+6 Cr)', '!Done'], false],
    ['press-tour', '📣 Press Tour', 'Exhaust two robots for +1 fame each set. Which?', ['Exhaust Grandmaster and Bricklayer (+1 fame)', 'Exhaust Juggernaut and Thwacker (+1 fame)', '!Not now'], false],
    ['six-long', '🧪 Six answers', 'A long question: ' + 'Grandmaster '.repeat(18).trim() + '.', ['Answer one ' + W20[0], 'Answer two ' + W20[1], 'Answer three ' + W20[2], 'Answer four ' + W20[3], 'Answer five', '!Answer six'], false],
  ];
  const measure = p => p.evaluate(() => {
    const vw = innerWidth, vh = innerHeight, R = el => el.getBoundingClientRect();
    const pb = document.getElementById('promptBar'), iv = document.getElementById('ivModal'), wr = document.getElementById('waitRail'), lg = document.getElementById('logPanel');
    const a = R(pb), out = { where: pb.classList.contains('qpop') ? 'box' : pb.classList.contains('rxmode') ? 'note' : 'plain', tight: pb.classList.contains('tight'), h: Math.round(a.height), cutPx: 0, under: 0, btnOut: [], rail: [], logPx: 0, box: [] };
    const tx = pb.querySelector('.rx-txt'); if (tx) out.cutPx = Math.max(0, tx.scrollHeight - tx.clientHeight);
    if (!tx) out.cutPx = Math.max(0, pb.scrollHeight - pb.clientHeight);
    const bs = [...pb.querySelectorAll('[data-rk], button, select')].filter(x => x.offsetParent !== null);
    if (tx && bs.length) { const tb = R(tx).bottom, bt = Math.min(...bs.map(x => R(x).top)); out.under = Math.max(0, Math.round(tb - bt)); }
    for (const x of bs) { const q = R(x); if (q.top < a.top - 1 || q.bottom > a.bottom + 1 || q.left < a.left - 1 || q.right > a.right + 1 || q.bottom > vh || q.right > vw) out.btnOut.push((x.textContent || '').trim().slice(0, 30)); }
    if (a.bottom > vh || a.right > vw || a.top < 0) out.btnOut.push('the note itself is off screen');
    if (wr && wr.children.length && getComputedStyle(wr).display !== 'none') { const w = R(wr); if (w.bottom > vh + 1) out.rail.push('list off screen');
      if (w.top < a.bottom - 1 && w.left < a.right && w.right > a.left) out.rail.push('note covers the list by ' + Math.round(a.bottom - w.top) + ' px');
      for (const r of wr.querySelectorAll('.wr-row')) { const q = R(r); if (q.bottom > w.bottom - 1) out.rail.push('row cut: ' + r.textContent.trim().slice(0, 24)); } }
    if (lg) { const l = R(lg); out.logPx = Math.round(Math.min(vh, l.bottom) - l.top); if (l.top < a.bottom - 1 && l.left < a.right && l.right > a.left) out.rail.push('note covers the log'); }
    if (iv && !iv.hidden) for (const x of iv.querySelectorAll('button')) { const q = R(x); if (q.bottom > vh || q.right > vw || q.top < 0) out.box.push((x.textContent || '').trim().slice(0, 30)); }
    return out; });
  const verdict = m => [m.cutPx > 1 ? 'text cut ' + m.cutPx + ' px' : '', m.under > 1 ? 'text under the buttons ' + m.under + ' px' : '', m.btnOut.length ? 'buttons out: ' + m.btnOut.join(', ') : '', m.rail.join(', '), m.logPx && m.logPx < 60 ? 'log only ' + m.logPx + ' px' : '', m.box.length ? 'box buttons off screen: ' + m.box.join(', ') : ''].filter(Boolean).join('; ');
  const score = m => m.cutPx + m.under + 40 * (m.btnOut.length + m.rail.length + m.box.length);
  const rows = [];
  for (const [w, h] of sizes) {
    const tag = w + 'x' + h;
    const p = await b.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', e => errs.push(tag + ': ' + e.message));
    await PLK.route(p, PL);
    await p.goto(require('url').pathToFileURL(path.resolve('prototypes/tabletop-2.html')).href + '?seed=11'); await p.waitForTimeout(800);
    await p.evaluate(() => { window.__noSlide = true; window.__noAuto = true; });
    await p.click('#pAct2'); await p.waitForTimeout(1500); await p.mouse.move(5, 5);
    const ct = await p.evaluate(W20 => { const D = window.ROBOCUS_DEBUG, G = D.G; G.teams.forEach((t, i) => { t.name = W20[(i + 3) % 4]; }); D.updateHud();
      return Object.values(D.CARDS).map(c => c.text || '').sort((x, y) => y.length - x.length)[0]; }, W20);
    const clear = async () => { for (let i = 0; i < 20; i++) { const any = await p.evaluate(() => { const R = window.ROBOCUS_DEBUG.RX; let any = false;
      if (R.q && !R.q.over) { R.q.cancel(); any = true; } if (R.cur && !R.cur.over) { R.cur.cancel(); any = true; }
      for (const id of ['ivModal', 'dealModal']) { const el = document.getElementById(id); if (el && !el.hidden && el._finish) { el._finish(); any = true; } } return any; }); if (!any) break; await p.waitForTimeout(300); } };
    const worst = [];
    for (const [id, title, html, labels, small] of Q(ct)) {
      await clear(); await p.waitForTimeout(250);
      await p.evaluate(([title, html, labels, small]) => { const D = window.ROBOCUS_DEBUG;
        const bs = labels.map((l, k) => ({ label: l.replace(/^!/, ''), secondary: l[0] === '!', value: () => k }));
        D.askSeat(0, title, html, bs, small ? 60000 : 0, null, small ? { small: true } : { ms: 60000 }); }, [title, html, labels, small]);
      await p.waitForTimeout(1300);
      const m = await measure(p), v = verdict(m);
      rows.push([tag, id, m.where, m.h, m.cutPx, m.under, v || 'ok']);
      if (v) bad.push(tag + ' ' + id + ': ' + v);
      worst.push({ id, s: score(m) + m.h / 1000, shot: shots ? await p.screenshot() : null });
    }
    await clear();
    // the host's own fighter pick (the note with the arena list and a button per team) and the waiting state before it
    for (const [id, pick] of [['you-host-pick', []], ['you-host-offers-pending', null]]) {
      await p.evaluate(pick => { const D = window.ROBOCUS_DEBUG, G = D.G; G.phase = 'arena'; G.host = 0; G.fight = null; G.hostStep = false; G.chooseMyBot = false; G.inviteOffers = pick ? [{ team: 1, want: 'in', B: { cr: 3, parts: [] } }, { team: 2, want: 'out', B: { cr: 2, parts: [] } }] : []; G.pickTeams = pick; G.pendingFormat = 'double'; G.houseRobot = true; D.updateHud(); }, pick);
      await p.waitForTimeout(900);
      const m = await measure(p), v = verdict(m); rows.push([tag, id, m.where, m.h, m.cutPx, m.under, v || 'ok']); if (v) bad.push(tag + ' ' + id + ': ' + v);
      worst.push({ id, s: score(m) + m.h / 1000, shot: shots ? await p.screenshot() : null });
    }
    await p.evaluate(() => { const D = window.ROBOCUS_DEBUG, G = D.G; G.pickTeams = null; G.phase = 'upkeep'; G.houseRobot = false; D.updateHud(); });
    // (the trading floor's hint line: checked in a real Market by first-minute.js; a faked Market can't be drawn here)
    if (shots) { worst.sort((x, y) => y.s - x.s); const pick = process.env.SHOT_IDS ? worst.filter(x => process.env.SHOT_IDS.split(',').includes(x.id)) : worst.slice(0, 5);   // SHOT_IDS: these instead (the same five before and after)
      for (const x of pick) fs.writeFileSync(path.join(shots, PREFIX + '-' + tag + '-' + x.id + '.png'), x.shot); console.log(tag + ' screenshots: ' + pick.map(x => x.id).join(', ')); }
    await p.close();
  }
  console.log('size       question                  where  note-h  cutPx  under  verdict');
  for (const r of rows) console.log(r[0].padEnd(10) + ' ' + r[1].padEnd(25) + ' ' + r[2].padEnd(6) + ' ' + String(r[3]).padStart(6) + ' ' + String(r[4]).padStart(6) + ' ' + String(r[5]).padStart(6) + '  ' + r[6]);
  const tot = sz => rows.filter(r => r[0] === sz).reduce((a, r) => [a[0] + (r[6] === 'ok' ? 0 : 1), a[1] + r[4], a[2] + r[5]], [0, 0, 0]);
  for (const [w, h] of sizes) { const t = tot(w + 'x' + h); console.log(w + 'x' + h + ': ' + t[0] + ' of ' + rows.filter(r => r[0] === w + 'x' + h).length + ' with a problem; text cut ' + t[1] + ' px in all; under buttons ' + t[2] + ' px in all'); }
  if (errs.length) bad.push(errs.length + ' page errors: ' + errs.slice(0, 3).join(' | '));
  console.log(bad.length ? 'FAIL (' + bad.length + ')' : 'OK');
  await b.close();
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });

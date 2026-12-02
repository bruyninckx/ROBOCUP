# ROBOCUS: ready for Friday? (T85, 2 Dec 2026)

Kev: "OK JUST GO AHEAD FINISH UP FOR THE GAME FRIDAY DO YHOUR BEST". Friends play on **Friday 4 Dec**. This page: the whole T64
sweep (22 Nov) again on today's game, plus the new next-gen parts on host and joined screens. Branch `claude/t85`, run on main
9bcd25d: BUILD **"tabletop 2.1 2026-12-02c"**, files stamp **98915133**. No game file changed in this sweep (only tests and docs),
so that build and stamp are what Friday plays. After this, `main` is frozen until after Friday.

The box: 2 slow cores; most runs had two test queues side by side (load 6-19), so timing tests ran slower than a real PC.
A FAIL that passed when run again alone is marked *flaky*. Outputs (not in git): `/home/claude/out/t85/`; running notes:
`playtests/t85-running.txt`.

**Verdict: GO.** Every check passed (one flaky, passed alone); nothing in the game needed fixing. The one thing no test here can
show is two real PCs on two networks with next gen: that is Kev's ten-minute check on Thursday (`docs/robocus-two-pc-test.md`).

## 1. Results

| Check | What it covers | Result |
|---|---|---|
| sync-check | 2.0 fights bit for bit | OK: TOTAL CODE 89a95280 (unchanged) |
| l4-regress | stock-fight fingerprint | OK: 470f6923 (unchanged) |
| game-sim check | 2 all-AI games | OK: 2/2 finished, 0 page errors |
| serve-check, serve-port-check | play-latest's local server | OK, OK |
| fight-engines (300 fights) | same fight twice, every engine installed | OK in Chromium. Firefox / WebKit not installed: cross-browser still open |
| 40 all-AI games, seeds 101-140 | stalls, page errors, rounds, pieces | OK: 40/40 finished, 0 stalls, 0 page errors; rounds 12.0 (8-17); 465 fights (11.6 a game); **pieces lost 12.6 a game** (0-23), **repaired 8.8 a game**; 35 of 1,246 fight starts had a robot without its piece. (Seed 140 was cut by my own 15-min shard limit, run again alone: finished, 15 rounds.) |
| checks.js members (cards, reaction, logs, backing, decline, waiting, fight-panels; bot-game = mp-test; fight-engines above) | run one by one, not through checks.js | all OK. cards: 0 differences host vs joined (25 min under load) |
| mp-test, 3 clients, seeds 11-15 | a whole online game by bots, fights compared | 5 of 5 OK, 0 desyncs on every client; 8 / 13 / 7 / 12 / 7 fights; 4.5-16.5 min |
| mp-test chaos, seeds 5 and 21 (drop + rejoin in Upkeep, host Skip in the Market, a player leaves for good, save loaded in a new room) | rejoin, skip, seat to AI, load | 2 of 2 OK, 0 desyncs; the save loads in a new room at the same round, seats by name |
| mp-test on the 1.0 page | old game still works | OK (13 min) |
| single-situation scripts: rejoin, host-reload, first-minute, tips, lag, host-pick, note-fit, trading-floor, stand-in, repair-all, garage, garage-online, repair-note, repair-note-online, resting, exhaust-cards, vote-rules, market-step, market-step-online, reaction-note, reaction-own, questions-note, questions-remote, buyout-price, robot-value | each feature on host and joined screens | **all OK, first run**. note-fit: 0 of 36 notes cut at 1280 x 720 and at 1920 x 1080. host-pick: a half-made pick is kept on time-out and on Skip (solo, host page, joined host). lag: click to painted median 189 ms (local link, loaded box), snapshot applied median 6 ms |
| first-minute, 1280 x 720 and 1920 x 1080 | a friend's first minute from the web address | OK: no button off screen, no cut note text, 0 page errors |
| layout-check 1280x720, 1920x1080 | every phase of the **1.0** page (this tool drives tabletop-prototype.html) | 15 states each, 0 page errors, 0 modals that don't fit; notes by design as on 22 Nov (opened hand / fight view over help regions). The 2.0 page's layout is covered by first-minute and note-fit |
| click games, 6 x 8 min (real mouse clicks on 4 screens; 2 with page reloads and slow lines) | trapped overlays, stuck steps | 17 rounds, 0 stuck, 0 errors. One finding in a chaos game: "seat 1 did not come back within 20 s after its page was reloaded" (load 15, 8 browser tabs on 2 cores); the same game run again alone: OK, 7 reloads survived: *flaky* (load), see risk 3. Never clicked (covered by scripts): trading floor, garage Lock, Stash, trade-in |
| remote.js both (the two-PC tool on one box, 1 game, 10 min) | the tool itself | OK: 4 rounds in 10 min (loaded box), 3 fights, 9 of 9 the same on joined screens, 0 stuck, 0 errors, 0 lost-host |
| **new** `nextgen-online.js` (host + 3 joined, 1280 x 720) | next gen on every screen, see 2 | OK (parts 1-3) |
| **new** `tip-piece.js` | the 13th tip, "A piece flew off" | OK: shows on the red tag in Upkeep (13 / 13), Got it stores it |
| flyoff-game-shots, levels-game-shots | lost-piece card, hover, power map, repair; damage words on the card | OK at both sizes, 0 page errors |
| **new** `perf-fight.js` | frames per second, see 3 | measured |
| bookie-speed + fight cost with next gen | test fights before Bets, see 3 | measured |

## 2. Next gen on host and joined screens (new since 22 Nov)

`tools/mp-scenario/nextgen-online.js` (host + 3 joined tabs, local transport, 1280 x 720; screenshots in `/home/claude/out/t85/ng/`):

| Situation | Result |
|---|---|
| A piece flies off in a live fight (watched on every screen) | the same piece comes off at the same fight time on all four screens (e.g. Hornet's spear tip at 69.02 s); the screens play the fight within 0.2-0.25 s of each other on the clock; screenshots at that moment show it on every screen |
| After the fight: the red "… LOST" tag | lost pieces and every zone's damage level and word (new / scuffed / dented / torn open) the same on all four screens; every screen draws the tag on the robot's picture (own card and rival tickets) |
| A robot starts the next fight without its piece | every screen starts that fight with the piece already off (Buzzkill's half bar, Popcorn's teeth plate); same pieces, same times |
| Rejoin mid-fight with a lost piece | a joined player closes its tab during that fight, comes back with the same name: pieces and levels as on the host |
| Repair in Upkeep from a joined screen | YOUR MOVE note lists "Gyro · ⚔ Weapon (shell lost) · 2 actions"; a click on the zone's FIX on the joined screen repairs it (free action); the second with no free action left costs 2 Cr; every screen sees the piece back |
| Rejoin mid-Upkeep with a lost piece | back with the same name: the same pieces and levels as the host |
| Round save with lost pieces and damage, loaded in a new room | every robot's wear (pieces, damage) exactly as saved on the host and the joined screen; levels and words the same; next gen on, same round; the tag drawn. Resume after a host reload uses the same save text (host-reload.js OK) |
| The garage flow | garage.js / garage-online.js OK; flyoff-game-shots: the garage's repair offer in the note brings the piece back |
| Body shapes | seen in portraits (cards, tickets, garage), the power map and the fight (e.g. Snapjaw's L, Buzzkill's T); the bookie's odds overview was not screenshotted separately |
| The 13th tip | OK (tip-piece.js) |
| Link delay and the pressed look on a joined screen | badge "🌐 · P1 · 📶 35 ms"; a board click shows the spinning ring, the Done button looks pressed until the host answers |
| Host's 60 s pick keeps a half-made pick | host-pick.js OK (time-out and Skip keep the pick, fill in only the missing team) |
| Long questions in the note | note-fit.js: 0 of 36 cut at 1280 x 720 |

Cosmetic, seen in screenshots at 1280 x 720 (not fixed, freeze): on the small rival tickets the red tag is cut ("SCYTHE BLADE LO…")
and the zone tags read "DENT…"; the full text is on the robot's own card and on hover. In a busy fight, the call-outs can stack
("BERSERK! SPEAR TIP OFF! STUCK IN!").

## 3. Speed

**Frames per second** (`tools/perf-fight.js`: the game page at 1920 x 1080, a live fight at 2x from a moment where Hydra and
Buzzkill are both torn open and missing pieces, 15-17 pieces on the floor; this box has no GPU, so Chromium draws the page in software):
- one tab: **32 fps** (frames 33 ms, p90 33 ms), the fight keeps real time (20 fight seconds in 10 s);
- two tabs at once (a host and a joined screen on one PC): 25 and 22 fps, frames 33-50 ms, the fights fell a little behind
  (16-19 fight seconds in 10 s);
- the fight drawing itself: **1.7 ms a frame** (p90 3.4 ms); the damage levels add about 0.3 ms (T74).
What this says: the game's own work per frame is small; on this box the cost is the software drawing of a full-HD page on two
weak cores. A laptop with any GPU draws the page in hardware, so it should do better; a laptop with a weak CPU and power saving on
may fall to 20-30 fps in big fights (playable, the fight stays in step because every screen runs the same fight). What we can't
say from here: a real integrated-GPU laptop's number. Ask a friend with a weak laptop to say if fights stutter.

**The bookie's test fights before Bets.** The bookie works on a time budget (4 s for a duel, 8 s for 3+ robots; T52), so the Bets
step never waits longer with next gen; it can only get fewer test fights in that time. A next-gen fight costs about the same per
fight second (5.1 vs 5.4 ms in node, 120 duels each way) but lasts longer (81 vs 71 s), so about **6% fewer test fights** in the
same budget. Here (`bookie-speed.js`, 2 cores pretending 16): 1 helper 3.3 duels a second, 0.7 2v2s a second, about 6 MB a helper.
On a fast PC with 14 helpers that is still well over the 40 the bookie needs for duels; big fights rest more on the formula, as before.

## 4. What was fixed

- **In the game: nothing.** No game fault found; BUILD and files stamp unchanged (98915133).
- **Tests:** `lib.js` setup takes a screen size (`o.vp`) and returns the context. New: `nextgen-online.js`, `tip-piece.js`,
  `tools/perf-fight.js`. No test was out of date.

## 5. Known risks, ranked

1. **Next gen was never played between two real PCs.** Everything above ran in tabs of one browser. The last two-PC run was
   15 Nov. Kev's Thursday ten minutes (`docs/robocus-two-pc-test.md`) is the test that matters. The relay is essential (no direct
   link from his home network to the 5G PC on 15 Nov); if the relay is down, a friend on such a network can't join.
2. **The host's PC is the game.** If it sleeps, crashes or loses internet, everyone waits; joined screens need 10 s to notice.
   Resume brings the game back to the start of the round (that round's moves are lost; lost pieces and damage come back as saved);
   friends must use the same names. Keep the host tab in front and the PC on power.
3. **A rejoin can take longer than 20 s on a busy PC** (one click game under heavy load; fine when run alone). Tell friends to wait
   half a minute before trying again (in the note).
4. **Only Chrome-family browsers tested.** Fights must come out the same on every screen; Firefox / Safari never tested.
5. **A slow laptop**: 20-30 fps in big fights is possible (section 3). Zoom out (Ctrl + minus) on a small screen.
6. **Joining before the host opens the room** gives a misleading message ("No game in room" / "no direct link"): open the room
   first, then send the link (in the note).
7. **An update during the session**: a friend who reloads gets the new version and is refused. `main` is frozen: don't merge.
8. Cosmetic: cut tags on small tickets at 1280 (section 2); long labels on two-per-row answer buttons end in "..." (T84).

Switch-off, if next gen itself misbehaves on Friday (e.g. a robot stuck on a wall every fight): the host sets `BAL.flyoff` to
false (fights as before, shapes off; pieces already lost stay lost until repaired). Only at the start of a game, and only if it
is really needed: everyone's screen follows the host.

## 6. What was not tested

Two real PCs and two networks with next gen; a friend's internet dropping (rather than a closed tab) over a real PeerJS link;
Firefox, Safari, Mac; a phone (dropped by Kev); real people for a full 2-hour game; the relay under load; sound; frames per second
on a real laptop with a GPU; more than 1 host + 3 joined at once.

## Questions for Kev

1. Thursday: did the ten-minute two-PC check pass (stamp 98915133 on both)? That is the last GO condition.
2. Fine to tell friends "wait 30 s before you try the link again" after a drop (risk 3)?

---

# Before: the T64 check of 22 Nov (history)

### 1. Results

First run on main 142c8ac (before any fix), then again after the fixes (rebased on main 2d91339 with T62 and T65).

| Check | What it covers | Result |
|---|---|---|
| `checks.js` (9 checks) | cards, reaction, logs, backing, decline, waiting, fight panels, a bot game, 300 fights per browser engine | 7 OK. cards: killed at its 20-min limit under load; alone: 1 "difference" that was the test (fixed, see 2). reaction: closed 4.1 s after the last click (load); alone OK: *flaky* |
| fight-engines | 300 fights twice in Chromium | identical. Firefox / WebKit not installed here: cross-browser still open |
| serve-check, serve-port-check | play-latest's local server | OK, OK |
| sync-check | 2.0 fights bit for bit | TOTAL CODE 89a95280 (unchanged), before and after |
| l4-regress | stock-fight fingerprint | 470f6923 (unchanged) |
| game-sim check | 2 all-AI games | 2/2 finished, 0 page errors (before and after) |
| 40 all-AI games (seeds 101-140, after the fixes) | stalls, page errors | 40/40 finished, 0 page errors, 0 stalls; rounds 12.1 (10-14) |
| mp-test 3 clients, seeds 11 12 13 14 15 | a whole online game by bots, fights compared | 5 of 5 OK, 0 desyncs on every client; 6-10 fights each |
| mp-test chaos (drop + rejoin in Upkeep, host Skip in the Market, a player leaves for good, save loaded in a new room), seeds 5, 21, 5 again after the net.js fix | rejoin, skip, seat to AI, load | 3 of 3 OK, 0 desyncs |
| mp-test on the 1.0 page | old game still works | OK (3.5 min) |
| 26 single-situation scripts (trading-floor, garage, garage-online, stand-in, repair-note(-online), repair-all, resting, exhaust-cards, vote-rules, market-step(-online), reaction-note, reaction-own, questions-note, questions-remote, buyout-price, robot-value, cards, logs, backing, decline, waiting, fight-panels, reaction) | each feature on host and joined screens | all OK in the end. robot-value: test out of date (fixed). repair-all: test read the screen before it was drawn (fixed). stand-in, questions-remote: *flaky* (OK alone) |
| **new** rejoin.js | drop and rejoin mid-Market with offers open, mid-Upkeep with a garage draft, while "Who steps in?" waits; host Nudge / Skip in Upkeep; seat to AI; an unanswered ticket | see 4 |
| **new** host-reload.js | host closes its tab mid-game and comes back | OK after the fixes (see 2 and 4) |
| **new** first-minute.js | a friend's first minute at 1280 x 720 and 1920 x 1080 | OK: no button off screen, no box over the note, 0 page errors; notes in 3 |
| layout-check 1280x720, 1920x1080 | every phase, help regions hidden, modals that don't fit | 15 states each, 0 page errors, 0 modals that don't fit; the 2 states with notes are by design: the opened hand covers the robot cards' help regions, and the fight view covers the board |
| click-many, 6 games x 8 min (real mouse clicks on 4 screens, 2 with reloads) | trapped overlays, stuck steps | 33 rounds, **no findings**. Coverage: the clicker never used the trading floor (offerSend / offerAnswer / offerBack), the garage (garageLock) or the Stash: those are covered by the scripts above, not by clicks |
| remote.js both (the two-PC tool on one box, 1 game, 10 min) | the tool itself | 9 rounds, 7 fights, 21 of 21 the same on the joined screens, 0 errors; 4 "stuck" on the joined side: all the rarity ladder panel left open by the clicker (a person closes it with ×, Esc or a click beside it). The clicker now closes it (see 2).
Run again after the fix (low load): 1 game, 24 of 24 fights the same, 1 late live card (replayed, same result), **0 stuck**, 0 errors |

### 2. What was fixed

**In the game** (players see these; CHANGES block "safe host reload", BUILD 2026-11-22k):
1. **The host's page asks "Leave site?"** while an online game with joined players runs. Before, a reload (for example Ctrl+F5
   on the red bar) or a closed tab ended the game for everyone without a word.
2. **Resume after a host reload.** The host's page keeps the last round-start save in the browser (12 hours, cleared when a game
   ends). Host a game again: the lobby shows **↩ Resume the last game (round N, time)**; it loads that save like "Load saved game".
3. **net.js: a joined screen sees the host's new lobby.** A joined screen whose host came back stayed on the old game screen
   with no Ready button (the old "game started" flag was kept), so the host could never press Start. Now the lobby shows.
4. **net.js: loading a save puts players on their saved seats.** Players who joined before the host loaded the save kept their
   arrival seats (Bob could get Ann's team). Now they move to the seat with their name (swapping if needed).
5. **index.html:** the first link is now "▶ Play ROBOCUS" (2.0). Before, the first game link was the old 1.0 tabletop
   ("Online with friends") and 2.0 said "work in progress, separate from the game above": a friend would pick the wrong one.

3 and 4 change `src2/net.js`, so the files stamp moved 28762982 → 41c0103e; every online test above ran again after it.

**Tests** (out of date or wrong, the game was fine): robot-value.js (the AI's robot offer is a trading-floor ticket since T55),
cards.js (the host is named "Host", so "Hostile Buyout" read as a name), repair-all.js (waits two frames, not 120 ms),
clicker.js (closes the rarity ladder panel), rejoin.js (its own wait bug, see 4).

### 3. The friend's first minute (1280 x 720 and 1920 x 1080)

Path: index.html → ▶ Play ROBOCUS → (host) 🌐 Online → 👑 Host a game → 📋 Copy invite link → (friend) the link → name →
Join → I'm ready → (host) Start → round 1 and into round 2, looked at in 12 steps per size. Screenshots: `/home/claude/out/t64-*.png`
(not in git).

What works: the join box is short and clear ("Your name", Join, "Rejoining a game? Use the same name as before"); the files
stamp is bottom left on every screen; the note says YOUR MOVE with a countdown; the "Before we move on" list says who is
deciding; the trading floor fits under the pit at 1280 x 720; no button off screen at either size.

Confusions (not fixed: looks / wording, Kev's call; 1 and 2 fixed in T84, 2 Dec: the note grows, the hint wraps):
1. **1280 x 720: long questions in the note are cut.** The note's text runs under its buttons: "Host Moss Gears picks the
   fighters. This round: ⚔️ Duel · open floor." loses its last line under "Invite me"; the reaction window's "You have no card to
   play here." is half hidden. The buttons work; the sentence is lost. At 1920 x 1080 it fits.
2. The trading floor's hint line is cut with "..." at 1280 ("A deal that goes through...").
3. In the friend's first round the backing request ("Plum Ohms asks you to back a scheme and offers 2 Cr") arrives within
   seconds of the start: a new player won't know what backing is. The rules page explains it; the question does not link there.
4. The host lobby says "Start fame 4 (rulebook)" but the solo screen's default is 0. Two different defaults (not a bug, may confuse).
5. Nothing tells a friend what the robots' level stars or the band pills mean until they hover; fine for a playtest with Kev
   on Discord.
6. The host's ⏳ row says "upkeep" in small letters where the rest of the screen says "Upkeep" (raw step name). Cosmetic.

### 4. Rejoin and recovery

| Situation | Result |
|---|---|
| Joined player closes the tab mid-Market with two offers open (to and from it), comes back with the same name | host shows "⏸ Game paused, waiting for P1" with "🤖 Let the AI play P1"; offers stay open; back: its floor shows the same tickets as the host at once; its Yes moves the credits on every screen; the last lock calls the rest off |
| ... mid-Upkeep with a garage draft | the draft was only on its screen and is gone (expected); the host's team unchanged; Upkeep waits; a new move locked after the rejoin is applied |
| ... while it is the joined host and "👑 Who steps in?" waits for it | the question comes back on its screen; its answer picks the team that fights |
| Host's Nudge / Skip on a player who does not click Done in Upkeep (new since T56) | the ⏳ row shows the player after 8 s; Nudge reaches the screen ("The host is waiting for you!" + a beep); Skip ends its Upkeep |
| Host's Skip on a player with an unanswered trading-floor ticket | Skip locks its bids; the ticket runs out on its own clock (⌛ NO ANSWER), nothing moves |
| A player leaves for good: "Let the AI play" | the seat goes to the AI, the pause box closes, the game plays on (rejoin.js, mp-test chaos ×3) |
| Host closes its tab (or the browser crashes) | since T64: "Leave site?" first; the joined screens say "📡 Lost the host, trying to reconnect" after 10 s; the host opens the game, Host a game (same or new room), ↩ Resume; the friends come back to the lobby by themselves (same room) or open the new link with the same name, get their seats, Start: the game is back at the start of that round, with the joined screens in step |
| A friend on an old cached page | two guards: the red bar ("Old game files are loaded ... Press Ctrl+F5, or close the tab and open the game again") when the page and the game files differ; and the host refuses a different version with a message that says what to do ("Refresh this page with Ctrl+F5 ... If it still differs, the host should refresh too, before starting"), and the host's lobby names who has another version. Clear enough; the friend note repeats it |

rejoin.js: OK on the final branch (all five parts, 0 desyncs, 0 page errors). Earlier runs "failed" part 4 because the test waited for the end of the game instead of the next round (its own bug, fixed); under load 34 one run also saw a rejoined screen take over 20 s to come back, which passed on every later run.

Not covered by any script: a friend's internet dropping (rather than a closed tab) over a real PeerJS link with the new
features; the 15 Nov two-PC run covered drops in principle and remote.js drops the link in every second game.

### 5. GO / NOT YET

**GO for Kev's own two-PC session now. GO for friends after that session, if it shows nothing new.**

Why: every test we have passes on the final branch (the flaky ones pass alone); 5 + 3 online bot games and 6 click games with
0 desyncs, 0 page errors and no stuck step; the biggest hole found (a host reload ends the game) is closed and tested.

**Known risks, ranked:**
1. **Never run between two real PCs since 15 Nov.** Everything today (timers, trading floor, garage, stand-in, Upkeep Done,
   Resume) was tested in tabs of one browser. Kev's two-PC run is the test that matters. The relay is essential (15 Nov: no
   direct link between his home network and the 5G PC); if the relay is down, a friend on such a network can't join.
2. **The host's PC is the game.** If it sleeps, crashes or loses internet, everyone waits. Resume brings the game back to the
   start of the round (the round's moves are lost); the friends must use the same names. Joined screens need 10 s to notice.
3. **Only Chrome-family browsers tested.** Fights must come out the same on every screen; Firefox / Safari never tested
   (not installed here). Ask friends to use Chrome or Edge.
4. **1280 x 720 is tight**: the note cuts long questions (3.1). Friends on a laptop at 1280 x 720 may miss a line; zooming the
   browser out (Ctrl + minus) helps.
5. **Joining before the host opens the room** gives a misleading message (15 Nov; not fixed): "No game in room" or "no direct
   link after 15 s". Fix: the host opens the room first; a friend tries again.
6. **An update during the session.** If main is pushed while friends play, a friend who reloads gets the new version and is
   refused ("different version"). Don't merge during a session.
7. Bot-only coverage of the new step flows: the click games never clicked the trading floor or the garage (covered by scripts).

**What was not tested:** a phone (dropped by Kev), Firefox / Safari / Mac, two real networks today, more than 3 joined
players' worth of real people, a full 2-hour game played by people, the relay under load, sound.

### Questions for Kev
1. Keep "Resume the last game" and the "Leave site?" question? (Safest for a playtest; easy to switch off.)
2. 1280 x 720: shorten the long questions in the note, or let the note grow? (Looks: your call; not done in the freeze.)
3. Start fame: 4 in the online lobby ("rulebook"), 0 solo. Which for the friends' game?

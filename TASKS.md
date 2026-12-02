# ROBOCUS task board

Kept by the orchestrator (see `CLAUDE.md`). Workers change only the status line of their own task. Newest at the top of
each list. A task is done when it is on `main` (commit and files stamp in the Done list).

## Waiting for Kev

- **K79. Thursday 3 Dec, ten minutes on two PCs (the last condition for GO):** did steps 1-5 pass with files 98915133
  on both PCs? And is it OK that the friends' note says to wait 30 s before reopening the link after a drop?

- **K78. Before / after Friday (2 Dec):** (a) the combo hunt (`tools\\combo-hunt.cmd`, Enter at the hours question,
  about 2 h): if Kev runs it by Thursday midday it is applied before the freeze, otherwise after Friday; (b) after
  Friday: Gyro vs its own level (about 19%: loses to Angler, Whaler, Pincher and now Yoyo); long labels on
  two-per-row answer buttons; stand-in pick 30 s; side plates hiding part of some outlines.
- **Next-gen arena for Kev (30 Nov).** His words: "give me an arena with latest changes for me to easily check and
  highlight some fights to watch". One page that runs real next-gen fights in the browser (nextgen `612be8a`, files
  9c7c8261): ten picked fights with jump-to-the-moment buttons, and "pick your own":
  https://claude.ai/artifact/1JjogHgCdPinJUjFwyQSn4 (source `tools/nextgen-arena/`: `find.js` picks the fights,
  `build.py` builds the page; republish with the new `src2` files after each nextgen change). Open: Kev asked how
  the levels and the breakaway pieces line up; choice put to him: leave two counters, or the piece comes off when
  its zone reaches a fixed level (dented or torn open), which needs a re-measure.
- **K72. Damage levels and body shapes (next gen, 30 Nov):** (a) go on with shapes for the other 25 robots (proposal
  in `docs/robocus-body-shapes.md`), or change any of the eight first? (b) "torn open" shows in about 6 fights of 10:
  more often? (c) a robot's scratches are in the same places every fight: keep, or different every fight? (d) the
  L's arm, T's tail and fork's prongs come off in a quarter to a third of fights and stay lost until repaired:
  tougher? (e) is the wreck (soot, embers, flames) too much or not enough?

- **K71. Next-gen game with lost pieces (28 Nov):** (a) Buzzkill's lopsided bar loses almost nothing (29 of 30 wins):
  shake and drift harder, or fine? (b) all spinner pictures now show the bar across the nose: keep? (c) repairing a
  lost piece costs 2 repair actions like a broken zone, also for pieces that barely matter (Railgun's clamp): cheaper?
  (d) only 4% of fights start with a piece missing because the AI and the free actions repair almost everything:
  should repairs be dearer so robots more often fight on without their piece? (e) Repair kit / Field hospital slow a
  piece's wear but can't put back one that is off: right?

- **K69. After the lag fix (28 Nov):** in the next two-PC game, what does the link number next to the online badge
  show on the joined screen (under 100 = near the limit of this design; over 150-200 = a nearer relay is the next
  step)? Is the spinner on a pressed button OK? Any short freeze on a joined screen after the host clicks "Skip to
  result"?

- **K68. Parts that fly off, the last six (next gen, 28 Nov).** (a) Pogo without its spring has no weapon at all (-13
  points; 4 wins of 128 if it starts like that): keep, or give it a weak stomp? (b) The spring on the floor bounces
  Pogo itself more than the other robot: only bounce others? (c) Blacksmith's open forge comes out even: hotter burn or
  longer overheat pause? (d) Lodestone's weaker pull costs almost nothing: more? (e) Hornet's stuck tip stays in for
  the whole fight (about 47 damage): fall out after a while? (f) Tarantula loses at most 3 legs, all on one side: may
  all come off? (g) Hydra got two new side heads that only set how often it strikes: should they bite? (h) Looks: on
  the portrait sheet Tarantula, Lodestone and Blacksmith change least; draw them bolder? Overall: is it right that
  most pieces cost the robot only 0-4 points, with Bricklayer and Pogo the exceptions?

- **K67. Parts that fly off, the next six (next gen, 28 Nov).** (a) Gyro without its shell is very weak (8 wins of 128
  when it starts a fight like that): make the bare flywheel stronger, or is that the price? (b) Grandmaster wins MORE
  without its hat (89 vs 77 of 128): a random tool beats its own choices. Keep as a funny surprise, make blind picks
  worse, or look at how it chooses? (c) Railgun firing wide (up to 17 degrees off) costs it almost nothing: wider?
  (d) Jukebox: the worker made the tipped crate also bend the loader arm, so it must drive right up to a record;
  right idea? (e) Whaler's rope is cut only by spinners and saws (13 of 103 fights): anything sharp? (f) May
  Scavenger suck its spilled junk back up? (Now not.)

- **K66. Parts that fly off, first three robots (next gen, 28 Nov).** (a) How often should a piece come off? Now
  Buzzkill 45% of fights, Popcorn 65%, Bricklayer 47%. (b) Bricklayer drops from 76% to 57% wins once its bricks are
  gone (the crane can't pick them up again): keep it that hard, or let the crane pick bricks up from the floor?
  (c) Should loose pieces hurt (a flying half bar cuts)? Now they are plain junk. (d) Bricks: rust-red like the sketch,
  or grey iron like the blocks? (e) Popcorn's bare flipper rarely bends far because its gas runs out first: bend
  faster? (f) Later, for the garage: starting a fight without the piece costs Buzzkill about 10 points and Popcorn
  about 16: cheap repair? Safe choices made so far: a third to two thirds, can't pick up, no hurt, rust-red.

Questions only Kev can answer. The orchestrator collects them here and asks in one message.

- **K64 (T66, 22 Nov). Tips:** (a) the 12 texts and their order: change any; (b) one new tip a phase (all 12 take
  about 3 rounds): right pace? (c) a tip box can sit over part of the pit or a team panel until clicked away: fine, or
  wait until the player has acted in that phase? (d) tips also show on the host's (your) screen: keep?
- **K63 (T64, 22 Nov). Before friends play:** (a) at 1280 x 720 long questions in the yellow note are cut (the last
  line runs under the buttons; they still work): shorten the texts or let the note grow? (b) start fame: the online
  lobby starts at 4, a solo game at 0: which for friends? (c) a backing request reaches a new player seconds after the
  start with no explanation of backing: add one line? (d) friends should use Chrome or Edge (nothing else tested).
  Known and not fixed: joining before the host opens the room gives a misleading message; do not merge to main
  during a session.
- **K62 (T65, 22 Nov).** The rules page shows a GIF of Popcorn + Overdrive as "the right part on the right robot"; that
  pair is no longer a fit. Swap it for a real epic (Thwack-a-mole)? Thwacker now has 2 epics, a giant-slayer build and
  3 great fits: on the after-playtest list.
- **K60 (T62, 22 Nov).** When the bookie's time is up, fights still running are thrown away. Wait up to half a second
  more for them (a few more test fights, half a second slower)?
- **K59 (T58, 22 Nov). Combo hunt:** (a) "ultimate" = a full build (2 parts + a legendary): right? (b) the epic rule
  compares with the part's average, so a part that is strong for everyone (Quantum shield, +30 for all) can be epic
  nowhere: change the rule after the run? (c) new epics come out as "NEW ...": you name them.
- **K58 (T60, 22 Nov).** (a) Parts count as about a level against anyone ("fights like ★7"), but against Scavenger
  the Booster and Jammer were worth nothing: is the "tough matchup" marker enough, or should bands use part values per
  matchup (a big job)? (b) "tough" starts at 15 points worse than the level gap (a table cell is 20 fights): or 20?
  (c) pill wording ("Heavy dog", "Even · tough") and the amber ring: fine?
- **K57 (T59, 22 Nov). Who steps in:** (a) 30 s to choose, then the team with the most fame: fine? (b) a person who
  steps in after another team DECLINES is not asked which robot (the strongest goes); after a "no robot" drop-out they
  are asked: ask in both cases? (c) the host's own team can be a candidate when it is not in the fight: keep?
- **K56 (T59, 22 Nov).** A team that is invited but has no ready robot "declines" and loses 1 fame. A host can invite
  such a team on purpose to cost it a fame. Keep, or no fame loss when it simply has no robot (or grey its invite
  button out)?
- **K55 (T56, 22 Nov).** (a) Bookie wording "odds from 158 test fights" under the bet cards: right words, right
  place? (b) A person who never clicks Done in Upkeep now holds the table (the host has Nudge and Skip): fine, or a
  long timer (60 s)? (c) the host-bid step shows "NEXT FIGHT" only when an event is already known: also for a plain
  duel?
- **K54 (T55, 22 Nov). Trading floor:** (a) one open offer to each rival at a time (up to three out, three in): more?
  (b) every ticket has 45 s (an offer in the note had 20 s): shorter? (c) AI teams answer your offer at once: let them
  "think" 1-2 s so you see your ticket first? (d) other teams' open tickets show both sides in full: fine, or only
  "Moss and Plum, offer open"? (e) finished deals stay 6 s: longer? (f) the trade banner is replaced by those finished
  tickets: fine? (g) the hand of cards drops to a thin strip while the floor shows and comes up on hover: fine?
- **K53 (T54, 22 Nov). Robot pictures:** Buzzkill's blade, Jukebox's record and Scythe's sweeper stick out slightly past
  the edge of their picture. Fit the frame to them too (small task)?
- **K52 (T49, 22 Nov). Repair kit extra.** The kit is weak since wear came in (+0.4 of a level; other parts about
  +0.8). (1) Which extra: (c) "also hammers out bends and cracks" (recommended, +0.74, marks fade during the fight),
  (b) restarts dead motors (+0.66), (d) judges count repairs (+0.74, only matters at time-out), or your battery idea
  (a) (barely helps alone)? (2) Until then the card badge says +3/4 but the kit gives +0.4: correct the badge now?
  (3) Energy shield measures +1.14 with wear on, above target: re-tune as its own task? Optional bigger run on your
  PC: double-click `tools\kit-extra.cmd` (15-30 min, does not touch the ROBOCUS folder).
- **K51. Bookie** (T52): (a) lower the minimum to about 25 test fights for 3-4 robot fights, so 4-6 core PCs also get
  test-fight odds (only 15 fights back it so far; a longer run would settle it)? (b) 14 helpers leave the browser 2
  processors: tell me if fights stutter while the bookie watches.
- **K50. Look batch** (T48): (a) dents gone after 5 s (2.5 s steady, 2.5 s fade): longer or shorter? (b) robot-on-robot
  flash from power 100: about 3 a fight, up to 12 in a long spinner duel: stricter? (c) show an epic combo or fit on
  the power map token itself, not only in the detail? (d) the glow also on rival tickets and the odds overview (they
  are small)? (e) bigger corner spark on the Masterwork tag?
- **K49. Garage** (T38): (a) AI teams never move a part between robots at 2 / 4 Cr (the gain is worth about 0.6 Cr to
  them): keep the fees, or 1 Cr for a whole move? (b) with parts but nothing touched, Upkeep goes on after 8 s (was
  0.6 s): right? (c) a part taken off a robot whose zone is broken comes off broken: keep? (d) most parts from a
  scrapped robot come back broken (losers usually have a broken Body); one repair action each: right price? (e) the
  AI keeps at most 4 Stash parts: fine?
- **K48. Smarter AI hosts** (T46): (a) next to a team that hoards and hosts, AI teams spend about 10% less in the
  Market (they keep credits for the host seat): fine, or should they save less? (b) the host seat costs about 0.7 Cr a
  round more and hosts take about 10 Cr a game more in deals: fine? (c) the AI still can't outbid a 40+ Cr pile; only
  a cap or a credit sink would, and Kev chose neither: leave it?
- **K46. From the 21 Nov playtest** (T51): (a) as host you ran out of time picking the fighters (30 s) and on spare or
  scrap (20 s): longer for the host (60 s / 30 s)? (b) six AI trade offers timed out while you were bidding: fewer
  offers, longer, or keep them out of the way until you open them? (c) 9 of 15 fights were 90%+ for one side: is that
  the game you want (the host's power), or should something pull fights closer?
- **K45. Fire Sale and Hostile Buyout** (T45): (a) a person can win a cheap level 3-4 robot in the Market and Fire-Sell
  it the same round for +1 to +7 Cr: stop that (a robot gained this round sells without the +1, or can't be
  fire-sold that round)? (b) the AI now almost never plays Hostile Buyout and an AI target never refuses: fine, or
  should the AI use it to cost a target fame? (c) Fire Sale pays crew by a card value shown nowhere: show a value on
  crew, or leave crew out? (d) Fire Sale with no answer in time sells nothing and the card is spent: right?
- **K47. From the rules batch** (T47): (a) a won part asks only when two or more robots can take it (with one it goes
  on at once, with Undo): right? (b) 20 s for which robot, 30 s for sending a robot: right? (c) the trade banner: 4 s
  over the top of the pit; also for a Hostile Buyout? (d) Bookie's Friend and Hedge Bet are out of the deck (0
  copies): bring them back? (e) Crunch Week: keep the second button "Exhaust nothing"?
- **K43. Wear, after the merge** (T41): (a) level steps 0→1 (74%) and 1→2 (70%) are above the 63-68% band, and Hornet
  (-16) and Buzzkill (+13) moved: nudge them now (about 6-8% power each)? (b) Overdrive now measures about half a
  level stronger: run a parts test on Kev's PC (about 23,000 fights)? (c) three combos held at epic level in both
  rounds (Thwacker + Mine layer, Thwacker + Pester chip, Wrecker + Pester chip): make them epics, with names?

### Answered

- **K70 (28 Nov 20:15, page https://claude.ai/artifact/JnieB2Eb3n2dAX34XtRZ8L):** Keep on 31 robots; Buzzkill =
  Change: "do not just make the size smaller, make it asymmetrical one half of blade perhaps"; Forklift: no vote.
  How much it hurts: fine as it is. How often: fine as it is. New parts on Angler, Pincher, Hydra: keep them. This
  also settles the per-robot questions of K66-K68 as "keep the worker's safe choice" unless he says otherwise.

- **22 Nov (K63c):** the backing request reaching a new player early: "I think this is fine"; instead he wants
  click-away first-time tips that point at things (T66).

- **22 Nov (K61, combo hunt):** apply the new tables before the playtest: "yes"; the six names: "good" (Sea Wall,
  Second Wind, Heckler, Laser Tag, Bad Dog, Thwack-a-mole); giant-slayers (keep the game's Gyro and Whaler builds, add
  Thwacker): "ok"; the too-strong list (Thwacker + Race-spec Tow cable 93-98%, full builds of Thwacker 98%, Vertigo
  99%, Mauler 97%, Bricklayer 96%; Masterwork stand-outs) after the playtest: "yes". T65.

- **22 Nov (screens):** "drop the phone, smallest res should be 1280". No phone layout; the smallest supported screen is
  1280 wide (tested at 1280 x 720). Passed to T64.

- **22 Nov (K58, T61):** the loose-shell "debris grinding" (a knocked-off shell destroys its own chassis in 2 s, about 1
  fight in 200): "don't fix, kinda like it". T61 cancelled; the effect stays. "Tough matchup" marker: "20 is good" (from
  15; with T62's branch). Parts per matchup: wants a design first (T63).

- **Voting page "ROBOCUS open questions" (21 Nov, saved 17:35 UTC, https://claude.ai/artifact/XCgvAo3mtoDkWjSzU5uiZi):**
  39 questions, all of K10-K42 closed. Changes Kev chose: a wear mark is shown only, repair optional, AI ignores it
  (T41); Fire Sale back with 2 copies (T45); AI teams make the same deals with each other (T46); Crunch Week: "I tick
  everything myself: crew, bots and robots"; Repair kit 2 copies and "give it something extra, for example protecting
  the battery"; Bookie's Friend and Hedge Bet playable after locking; an open trade is cancelled when the last player
  locks; trades between other teams shown more clearly ("this would also be relevant when 2 players trade in a real
  life game which you are not involved in right"); "send a robot" gets 30 s, then the strongest ready robot; a won
  part: "Always ask me first which robot"; a log line for everyone when someone unlocks; rarity: "make them all
  distinctive with bigger glow for rarer items"; power map: great fits and epic combos move the robot; power map look:
  "draw me up some ideas to see if we can improve, can be fancy, try to be creative for some attempts"; wall slam: a
  plain flash and dents that fade; the impact also robot against robot. Kept as built: hoarding = teach the AI only;
  10 start credits; early robot prices; arenas rare with AI hosts ("we have to explore different arenas in the future
  that add real decisions"); Press Tour no answer = no; Mauler's repair; no Override of your own block; any trade
  unlocks; no AI offers after locking; timers 20/30/45 and their defaults; no timer on your own trade panel; no click
  delay on the reaction window; next lots on the strip; Done top right; Stash fit button; odds strip and rarity header
  clicks; bets on the cards only; power map arrows from 30 points, smooth; yellow-and-black cable. Left to the
  orchestrator (not asked): bookie arena tables one source, AI part pricing on a robot vs in a Stash, lab pages.
- **Fan Favourite, AI, prices (21 Nov):** no Fan Favourite brake ("lets not do that"); AI hosts should stop inviting
  a rival's Fan Favourite and the fame leader ("improving AI is always good"); hoarding: "yes" (read as: teach the AI
  to save for host bids, the first of the three options; no new sink or cap); Hostile Buyout's price follows the value,
  at least 4 ("ok, it should cost something to take a big robot"); Fire Sale: "pay value +1". T45, T46.
- **Hostile Buyout and robot value (21 Nov):** Kev: "I would like it to only taget robots. But then we should have a
  clear visual on robot value as well, that was a problem last time". Asked: Hostile Buyout stays as now (weakest
  robot, flat 4 Cr); robot value = a price in credits on the robot card. T44.
- **Kev's PC (21 Nov):** AMD Ryzen 7 9800X3D, 8 cores / 16 logical processors, 31 GB RAM. Enough for the bookie's
  test fights through workers (K31's processor question is answered). He offers it for big runs: "let me know if you
  want a big one to run on my pc, which is pretty fast".
- **Bump effects (21 Nov): stay out.** Kev: "no, I didnt like the visual aspect of the bump effects". The four
  Contact Lab bump switches (slide, under, crush, gut) stay off and are not measured for the game.
- **Card names (21 Nov):** fight formats keep the game's names ("keep games name"). Antikythera Core: "decide
  yourself" → on the Matador chip (T42). Wear drawing in the game's fight view: "port them then" (cracks, fold lines,
  saw grooves; part of T41).
- **K27 (20 Nov): Crunch Week and Press Tour exhaust robots as well.** Kev: "exhaust robots as well". T34 (same worker as
  T33).
- **Repair kit (20 Nov): back into the deck.** Kev: "put it back". T33. (The rest of K18 stays open.)
- **K9 (20 Nov): `play-latest` starts a local server.** Kev: "yes". T32.
- **K28 (20 Nov): timers.** Kev: "yes, put them all on a timer" (to: should threats, Tag Team offers and backing requests
  get a timer too?). 20 s for the three already timed stays (no objection). T31.
- **K26 (17 Nov): sponsors.** Kev: "10, fine, ok": teams start with 10 Cr (was 8), T29; the AI bidding at most 3 Cr for a
  sponsor is fine; Joint Venture with no answer counts as Defect.
- **K25 (17 Nov): a trade after locking unlocks you.** Kev: "yes" (to: a trade that changes your credits after you locked
  your bids takes your lock off, as a changed bid does). He did not object to the reading of T26 (the open market runs
  during the sealed bids), so T26 goes ahead on that reading once T21 is merged.
- **K23 (17 Nov): the fate step tie stays.** Kev: "I think the spare scrap situation was handled well". The host keeps
  deciding between equal offers as it does now; T25 only makes the outcome clearer.
- **Rogue Firmware (17 Nov): out for 2 rounds.** Kev: "this is ambigous to me, just make it 2 rounds then, how can it sit
  out its next fight if it cannot be selected its fight". The rule stays as coded (this round and the next); every text
  says "2 rounds" and the round it is back, not "its next fight". Part of T25.
- **K20 (17 Nov): reaction window.** Kev: "1 ok so window can end early; 2 let it happen; 3 move into note yes": a player
  with no card keeps the OK button; the button "Pass" becomes "Let it happen"; the other popup questions move into the
  note (T20).
- **K19 (17 Nov): arenas.** Kev: "Keep arena credit at 1. 2. Good 3. Ok": an arena stays 1 Cr; Thwacker's weakness on Ice
  and in the Cage stays; Whaler stays the Saw specialist. (The Killbox question was not asked: it stays as it is.)
- **K7 (16 Nov): the YOUR MOVE box flashes red when a choice has to be made.** Kev: "I meant the your move box should
  flash red when a choice needs to be made". Part of T12.
- **K8 (16 Nov): the in-game power map shows robots as they are.** Kev: "power map shold be the shifted version, lets wait
  until other workers finish and then start". Each robot is placed by its level plus its parts and damage.
- **K4 (16 Nov): the auction odds overview is refined with test fights.** Kev: "lets refine a bit, put another worker on
  it". Part of T7.
- **K6 (16 Nov): big odds swings against a wrecked robot stay.** Kev: "no it is what it is". No change.
- **K5 (16 Nov): the formula counts damage again.** Kev: "let the formula count damage again". Task T8.
- **K1 (16 Nov): the test-fight bookie keeps damage.** Kev: "test fight bookie does not ignore damage, it should run the
  simulation as is". No change to the code.
- **K2 (16 Nov): counter trust stays 1.** Kev: "don't counter trust, bookies run simulations anyway".
- **K3 (16 Nov): judges' calls stay as they are.** Kev: "leave as is". T3 no longer waits for this.

## To do

- **After the second re-measure (T82):** (1) combo hunt with fly-off on (`combo-hunt.js` needs `flyoff: true`
  first; then Kev runs `tools\\combo-hunt.cmd`, then apply) so PART_FIT / EPIC / TRIPLE are true again; (2)
  lost-piece costs (`flyoff.js gone`) for the reshaped and tuned robots; (3) Yoyo, if Kev says so.
- **After T76 (next gen in the game), in this order:** (1) done in T77 (it was the test); (2) re-measure the matchup table with next gen on, on
  Kev's PC (a `tools\\*.cmd` like the combo hunt), so bookie formula odds and the power map match the fights players
  now see; (3) shapes for the other 25 robots (proposal in `docs/robocus-body-shapes.md`) after Kev's word; (4)
  rules page, rulebook, playtest kit and mates page: parts fly off, damage levels, repairs.

- **T51. From Kev's playtest of 21 Nov (build 2026-11-21k, 15 rounds, 64 min, he won 13-10-9-9; log in
  /home/claude/t-play/kev-log.json).** Findings: (1) he hosted 9 of 15 rounds for 76 Cr and took 6 fame from hosting;
  AI host bids were 1-9 (T46 is on this); (2) the bookie ran 8 workers: duels got 77-200 test fights, but the three
  4-robot fights got 26-37, under the 40 needed, so they fell back to the formula: raise the worker cap (8 → cores
  minus 2) or the time for 4-robot fights; (3) 10 timeouts: 6 AI trade offers in the Market (20 s, while he was
  bidding), 2 backing requests, and twice as host: picking the fighters (30 s, round 7) and spare or scrap (round 11);
  (4) Plum (AI) traded in 6 robots, one of them its Fan Favourite (−1 fame), and spent 111 Cr in the Market: the AI
  trade-in rule churns; (5) 9 of 15 fights had a 90%+ favourite and the favourite won 14 of 15: hosts pick
  mismatches, and teams send robots with a broken Body; (6) round 5: he had no ready robot and sat out (−1 fame).
  (2) and (4) are done (T52, 22 Nov); (3) and (5) need Kev (K46).
- **After the playtest (K61d): combos that look too strong.** Thwacker + a Race-spec or better Tow cable (93-98%);
  full builds: Thwacker (Booster + Mine layer + Prototype core: 98% a level up, 56% against kitted robots two levels
  up), Vertigo 99%, Mauler 97%, Bricklayer 96%; Masterwork stand-outs: Scythe + Sensor scrambler +41, Mauler + Laser
  drone +40, Popcorn + Overdrive +38. Numbers: `tools/damage-lab/combo-hunt/kev-2026-11-22/report.md`.
- **T57. `tools/mp-scenario/robot-value.js` is out of date** (found by T56): it looks for the robot offer in the yellow
  note; since T55 offers are tickets on the trading floor. Fix the test (or run it with `tradeFloor: false`).
- **T50. Power map: new look, ideas first.** Kev: "draw me up some ideas to see if we can improve, can be fancy, try
  to be creative for some attempts". The orchestrator draws 3-4 concepts on a design canvas; Kev picks; then a worker.
- **Idea box (Kev, 28 Nov, "not convinced yet"): a solo roguelike of ROBOCUS, as a mobile game, in a separate
  instance.** His words: "do you think in a seperate instance we could make a roguelike/lite out of it? How would it
  look"; "I'm thinking mobile game design, can you draw some concepts up, not convinced yet". Seven phone screens
  (run map, before the fight with bookie and bet, the fight watched vs with two thumb buttons, part pick, garage with
  a lost piece, run over with unlocks): https://claude.ai/artifact/WNmiYTE5h9F5koggAjNeF6 (source `/home/claude/rl/`
  in the orchestrator's workspace). Open question: watch the fight (no new fight code) or two buttons (new rules).
  Nothing built. If he likes it: a rough playable sketch of five stops with real fights, on its own page and branch.
- **Idea box (Kev, 22 Nov, parked: "lets hold off on this for now, put it in idea box"): what each part does in THIS
  matchup.** Design canvas https://claude.ai/artifact/6bkK5bh9GBjXo2uGZwAUJz (A Bets screen "parts in this fight", B
  power map panel, C Market lot); study `docs/robocus-parts-by-matchup.md` (T63: against Scavenger the Booster boosts a
  weapon Gyro has already lost; the Jammer slows a cannon that is short of junk, not of reload time). Open with it: the
  Jammer slows Scavenger's cannon a flat x1.6 where every other weapon gets its full strength (what-if with full
  strength: Gyro 88% instead of 38%): leave, wire fully, or in between? Kev has not said.
- **Idea box (Kev, 21 Nov):** "we have to explore different arenas in the future that add real decisions".
- **T30. Watch: `click-game.js` got stuck once on the rarity ladder panel** (a joined seat's Intrigue turn, the panel
  open over the screen, nothing but its ✕ to click; passed on a re-run). Clicker flake or a real trap for a player?
- **T18. Watch: one online test run stalled in round 8, step "after", nobody waited for** (seen once by the T16 worker,
  0 desyncs, not seen again in three later runs). If it shows again: find it.
- (T41, 21 Nov: with wear on the steps are 74 / 70 / 69 / 63%; level 2→3 is no longer the soft one; see K43.)
- **T3. Level 2 is the softest step** (60% vs level 1; the others 64-66%). Small power nudges for Pincher and Whaler, then
  check the level steps again (`tools/damage-lab/tag-sim2.js` duel section). Done when: every step is 63-68%.
- **T1. Kev: retire the side folders.** Double-click `tools/retire-side-folders.cmd` once: it pushes the three 11 Nov
  experiment branches (`claude/arena-25d`, `claude/arena-3d`, `claude/arena-looks`; 4 commits only on Kev's PC) and only
  then removes the `.wt` folders.

## In progress

- **FREEZE until after Friday 4 Dec.** `main` stays as it is (BUILD 2.1 2026-12-02c, files 98915133) until the friends'
  game is over: nothing that changes a game file is merged or pushed. Only exception: a fix for something Kev's Thursday
  two-PC check breaks, with the full checks again. Fallback on the night: the host sets `BAL.flyoff` to false.

## Done

- **T83. Last balance and odds work before Friday** (2 Dec; in the game: BUILD 2.1 2026-12-02c, files stamp
  98915133). (A) Yoyo: it was weak before next gen too (not its piece or shape); next-gen-only power dial 1.12; its
  48 pairs re-measured here (192 fights a pair, `rebalance.js --with=Yoyo`, merged into the table): vs the field 39
  -> 47%, own level 36 -> 47%, a level up 24 -> 33%. Side effect: Gyro vs Yoyo 60 -> 36%, so Gyro vs its own level is
  about 19% again. (B) PIECE_WINS (what a lost piece costs in the odds) re-measured for all 33 with next gen on (128
  fights each way). (C) `combo-hunt.js` fights as the game does (next gen on); old results folder is set aside by
  fingerprint; `tools\\combo-hunt.cmd` about 2 h on Kev's PC; proved on a slice; NOT run in full, PART_FIT / EPIC /
  TRIPLE unchanged. My checks: fingerprint 470f6923, sync 89a95280, game-sim 2/2, mp-test OK desyncs 0 x3.

- **T85. Ready for Friday: the full sweep** (2 Dec; merged, tests and docs only, no game file changed: BUILD 2.1
  2026-12-02c, files stamp 98915133). Verdict: **GO**, on the condition that Kev's ten-minute two-PC check on Thursday
  passes (`docs/robocus-two-pc-test.md`, "Thursday 3 Dec"). 40/40 AI games, 5 + 2 chaos online bot games with 0 desyncs,
  6 click games (one flaky under load, OK alone), 25 single-situation scripts, next gen the same on host and joined
  screens (new `tools/mp-scenario/nextgen-online.js`, `tip-piece.js`, `tools/perf-fight.js`). Not shown here: two real
  PCs with next gen, Firefox/Safari, fps on a real laptop. Results: `docs/robocus-playtest-ready.md`. Orchestrator
  checks after merge: 470f6923, sync 89a95280, game-sim 2/2, mp-test OK 0 desyncs. After Friday: red tags cut short on
  small rival tickets at 1280, fight call-outs stacking, misleading message when joining before the host opens the room.

- **T84. Two playtest pains** (2 Dec; in the game: BUILD 2.1 2026-12-02b, files stamp unchanged d3afed43: only the
  page changed). (1) Host's fighter pick 60 s, spare or scrap 30 s. What really wiped a half-made pick was the
  host's Skip / a seat handed to the AI (it invited the two teams with most fame), and pick buttons that did nothing
  while offers to the host were pending: time-out and Skip now keep the pick and fill in only the missing teams; the
  note has no dead buttons. (2) The yellow note grows down when a question needs it: at 1280 x 720, 28 of 36
  questions were cut (1,248 px hidden), now 0; the floor hint wraps. New tests `host-pick.js`, `note-fit.js`. My
  checks: fingerprint 470f6923, game-sim 2/2, mp-test OK desyncs 0 x3, both new tests OK. Left for after Friday:
  long labels on two-per-row answer buttons still end in "..." (full text on hover); stand-in pick stays 30 s.

- **T82. Second balance re-measure applied** (2 Dec; Kev ran `tools\\rebalance.cmd` again after the tune: 354,816
  fights in 2 h 31 min; results in `tools/damage-lab/rebalance/kev-2026-12-02/`). New matchup table in the game: BUILD
  2.1 2026-12-02a, files stamp d3afed43. Checks: fingerprint 470f6923, sync 89a95280, game-sim 2/2, mp-test OK
  desyncs 0 x3. The tune held on the full run: a level up wins 71 / 64 / 62 / 64% (level 3 -> 4 was 56%); level 4
  robots all 72-77% vs the field (Pogo 74, Railgun 76, Orbiter 77, Trebuchet 73, Bricklayer 72, Jukebox 77,
  Rotisserie 75, Lodestone 75); Grandmaster 75 -> 65 (29% a level up); Pincher 57 -> 52; Gyro vs its own level 10 ->
  25. Left over: Yoyo is the one robot out of order (L2: 39% vs the field, 36% vs its own level, below the level 1
  average); Scavenger 26% and Gyro 25% vs their own level; Forklift 17% and Corkscrew 14% a level up.

- **T81. Balance tune after the re-measure** (30 Nov, Kev: "1 and 2 yes"; in the game: BUILD 2.1 2026-11-30g, files
  stamp f1f82cbb; next-gen-only levers, switch-off fights unchanged). Vs the field, before -> after (256 fights a
  robot here, +-6): Pogo 66 -> 75 (casing holds longer: off in 56% -> 25%), Bricklayer 60 -> 74 (stack 37% -> 22%,
  less wide), Trebuchet 68 -> 76 (less stretched, arm holds longer), Railgun 69 -> 72 (less long and narrow),
  Orbiter 73 -> 76 (rotor lock 57% -> 16%), Grandmaster 78 -> 66 (next-gen-only power dial 0.88), Pincher 56 -> 51
  (0.93), Gyro vs its own level 19 -> 27 (Yoyo's saw and Pincher's squeeze wear its shell slower; Angler and Whaler
  still beat it almost always, as before next gen). Level 3 -> 4: 64.6% on 2,016 fights (Kev's run 56%). My checks:
  fingerprint 470f6923, sync 89a95280, game-sim 2/2, mp-test OK desyncs 0 x3. The matchup table is stale for these
  eight until Kev's second `tools\\rebalance.cmd` run.

- **T80. Balance re-measure applied** (30 Nov; Kev ran `tools\\rebalance.cmd`: 354,816 fights in 2 h 29 min, 39.6 a
  second; results fetched from his folder, kept in `tools/damage-lab/rebalance/kev-2026-11-30/`). New matchup table in
  the game: BUILD 2.1 2026-11-30f, files stamp 9fac6118. Checks: fingerprint 470f6923, sync 89a95280, game-sim 2/2,
  mp-test OK desyncs 0 x3. What the report shows: levels still in order but closer together (a level up wins 71 / 66
  / 62 / 56%, was 74 / 70 / 69 / 63); two robots rate past the next level's average (Grandmaster L3, Yoyo L2 the
  other way: below); moved most vs the field: Pincher +13, Grandmaster +12, Mincer +9, Pogo -11, Trebuchet -9,
  Scavenger -7, Railgun -7, Tarantula -6, Gyro -6 (Gyro wins 10% against its own level); 193 of 528 pairs change
  bookie band. NOT refreshed: combo-hunt tables, lost-piece costs, wear and arena tables (see To do).

- **T78. New body shapes for the other 25 robots** (30 Nov, Kev: "start new body shape for 25, don't change rules
  page, remeasure balance yes"; in the game: BUILD 2.1 2026-11-30e, files stamp 27403a1d). All 33 robots now have
  their own shape (Thumper stays the square reference); table of all 33 in `docs/robocus-body-shapes.md`. T78a (13):
  win change -3.1 to +7.4. T78b (12): Grandmaster oval +0.8, Orbiter notched coin -2.3, Hydra wide -2.3, Lodestone
  horseshoe -1.6, Scavenger L -7.0, Slingshot narrow -2.7, Railgun long -1.2, Tarantula hexagon across -6.3, Jukebox
  arch -2.0, Pogo cross -5.5, Rotisserie H +4.3, Trebuchet long wedge -0.8 (256 fights each way; five tuned by shape
  after a first run: Trebuchet -14.8, Scavenger -14.5, Grandmaster +9.8, Rotisserie +9.0, Slingshot -8.6). Tarantula
  is now about 12 points below where it stood before body shapes (its own shape -6.3 plus -5.5 from batch A). My
  checks after each merge: fingerprint 470f6923, sync 89a95280, game-sim 2/2, mp-test OK desyncs 0 x3. rules.html
  not touched. NEXT: Kev runs `tools\\rebalance.cmd`.

- **T79. Balance re-measure tool for Kev's PC** (30 Nov; merged, tools only, files stamp unchanged 783275c5).
  `tools\\rebalance.cmd` (double-click): all 33 robots against each other with the game's own next-gen options, 924
  pairs (open floor all pairs; saws, killbox, cage, ice same-level pairs), 384 fights a pair = 354,816 fights, about
  3 hours on his PC (estimate, not timed there), stop and restart safe (proved here on a 608-fight slice: identical
  to an uninterrupted run), writes only `rebalance-results\\`, ends with two files to send
  (`rebalance-results.json.gz`, `report.md`). `rebalance-report.js` compares old and new table; `rebalance-apply.js`
  (for the orchestrator) writes `matrix-data.json` and rebuilds. Refreshes everything that reads the matchup table
  (bookie formula odds, counter tags, power map, AI choices). NOT refreshed: the combo-hunt tables (PART_FIT, EPIC,
  TRIPLE: the hunt still fights without fly-off), the lost-piece costs, the wear and arena tables: list in
  `docs/robocus-rebalance.md`. Not tested: the .cmd on Windows. WAITS: Kev runs it after T78 (all shapes) is in.

- **T77. After next gen went in: the tips check, and the players' texts** (30 Nov; merged, files stamp unchanged
  783275c5: no game file touched). The failing "bookie tip shows in bets" check was the TEST's bot, not the game: it
  stopped its bot from a 250 ms poll, usually after Bets had passed or after the bot had locked, and then never
  answered the 30 s "Swap the Entry" question; a player is not blocked. Test made robust: part 6 passes 10 of 10
  (before 5 of 8); mine: 3 of 3. Texts brought up to date: `rules.html` (section 06, Upkeep repairs, notes that the
  damage table and balance chart are from before next gen), `docs/rulebook.md`, `docs/playtest-kit.md`,
  `docs/robocus-playtest-ready.md`, `docs/robocus-two-pc-test.md`, mates page (new section "New since you last
  looked" with two pictures; stamp line corrected to 783275c5).

- **T76. Next gen put into the real game** (30 Nov, Kev: "looks very good, put it in"; asked which, he chose "Yes,
  into the real game"). `nextgen` (612be8a: parts that fly off for all 33 robots, lost pieces on the card and in the
  garage, visual damage levels, eight body shapes) merged into `main` together with the lag fix; BUILD "tabletop 2.1
  2026-11-30c", files stamp 783275c5. The engine's own default stays off; the game page switches it on with
  `BAL.flyoff` (set it to false to go back to the old fights). Checks on the merged game: stock-fight fingerprint
  470f6923 and sync check 89a95280 (engine default off), game-sim 2/2 finished 0 errors, mp-test OK desyncs 0 x3,
  scenarios trading-floor, rejoin, stand-in, host-reload OK. NOT clean: the tips scenario's "bookie tip shows in
  Bets" check passes only some runs (also on `nextgen` before the merge; the bot game sometimes sits with a box open
  in Bets): see To do. Not done yet: balance re-measure on Kev's PC (the bookie's matchup table `src2/matrix.js` and
  the power map are still from fights WITHOUT the next-gen damage and shapes), shapes for the other 25 robots, rules
  page / rulebook / mates page text.

- **T74 + T75. Visual damage levels for all 33 robots; body shapes for eight robots** (30 Nov; NEXT GEN ONLY: branch
  `nextgen` at `612be8a`, files stamp there 9c7c8261, BUILD "nextgen 2026-11-30b"; not on `main`). T74: each zone
  (drive, weapon, body) is drawn new / scuffed / dented / torn open, wreck when counted out; the card tags say it
  ("WEAPON · DENTED · 42%"); drawing only (120 fights bit-identical). 330 fights: time at each level new 15%, scuffed
  32%, dented 44%, torn open 8%; torn open seen in 61% of fights; +0.3 ms a frame. T75: Thumper square (reference),
  Bricklayer wide, Hornet narrow, Vertigo wedge, Thwacker round, Snapjaw L (hook arm), Buzzkill T (tail), Angler fork
  (two prongs); same weight and weapon; arm / tail / prongs are real soft spots that tear off in 24-36% of fights and
  stay lost until the Body zone is repaired. Win-rate change per robot (256 fights each way): between -4.7 and +0.4,
  all within their range (Buzzkill's first T was -8.2: tail widened and toughened, now -2.7). My checks on nextgen:
  fingerprint 470f6923 (engine default off), game-sim 2/2, mp-test OK desyncs 0 x3. Docs on nextgen and in the
  project: `docs/robocus-damage-levels.md`, `docs/robocus-body-shapes.md` (with a shape proposal for the other 25).
  NEXT, after Kev's look: shapes for the other 25, then a balance re-measure on his PC.

- **T72 + T73. Buzzkill's lopsided bar; lost pieces in the next-gen GAME (card and garage)** (28 Nov; NEXT GEN ONLY:
  branch `nextgen` at `eef6db5`, files stamp there 5cdc4673, BUILD "tabletop 2.0.1 nextgen 2026-11-28a"; not on
  `main`). T72: one arm snaps, the other keeps full length; the robot shakes and drifts (14 cm in 6 s standing still);
  hits only with the long end (0.24 hits/s at 6.3 damage; before the snap 0.69 at 7.3); starting without the piece 29
  wins of 128 vs 30 with it; to keep hits real the motor is 2.5x and the long end hits 1.8x; all spinner portraits now
  draw the bar across the nose. T73: the game page fights with the switch on (`BAL.flyoff`); a lost piece stays in the
  robot's damage (`r.wear.fo`), the card / garage / power map show the robot without it with a red tag ("SHELL LOST"),
  Upkeep offers the repair as a broken zone (2 actions); bookie and power map count with it; 13th first-time tip.
  8 AI games: 13.4 pieces lost and 9.4 repaired a game, 4% of fight starts with a piece missing, game length
  unchanged (12.3 vs 12.4 rounds). My checks on nextgen: fingerprint 470f6923 (engine default off), game-sim 2/2,
  mp-test OK desyncs 0 x3. Kev opens the next-gen game with `play-nextgen.cmd` (lab: `play-nextgen-lab.cmd`). Docs on
  nextgen: `docs/robocus-flyoff-game.md`, `docs/robocus-flyoff.md`.

- **T71. Parts that fly off for ALL 33 robots** (28 Nov, Kev: "implement these changes to all robots go all out";
  NEXT GEN ONLY: branch `nextgen` at `e35d15b`, files stamp there bf1b6a26; not on `main`). Three batches (T71a
  Forklift, Mincer, Scythe, Snapjaw, Thumper, Wrecker + bolder Tarantula/Lodestone/Blacksmith; T71b Corkscrew, Mauler,
  Thwacker, Vertigo, Angler, Pincher; T71c Yoyo, Gaucho, Slingshot, Orbiter, Rotisserie, Trebuchet + stronger back-ups
  for Scythe, Wrecker, Pogo, Hornet). Checked by me after each merge: fingerprint 470f6923 with the switch off,
  game-sim 2/2 finished 0 errors, no Math.random added. Every piece comes off in 35-65% of fights; 30 of 33 robots win
  about as often with the switch on as off; outside their range: Bricklayer -14, Pogo -6, Buzzkill +9 (128-256 fights
  each way; table `docs/robocus-flyoff-all33.csv` on nextgen, list of all 33 at the top of `docs/robocus-flyoff.md`).
  Lab page with all 33: `play-nextgen.cmd`. Voting page for Kev with the real with/without pictures and numbers:
  https://claude.ai/artifact/JnieB2Eb3n2dAX34XtRZ8L (source `tools/flyoff-page/all33/`). NEXT, after his votes: tuning
  round from his answers, then card and garage (rule 3), then the balance re-measure on his PC.

- **T70. Joined screen feels sluggish** (28 Nov, Kev: "go for the lag fixes"; merged, files stamp 8a074599, BUILD
  2026-11-28a). The host answers a joined screen's click at once instead of on the 100 ms timer (also when its window
  is hidden or minimised: 965 -> 70 ms per click in the test), a pressed look with a spinner until the host answered,
  a link-delay number next to the online badge. Click to result on a joined screen: 148 -> 82 ms with no link delay,
  351 -> 282 ms with 80 ms each way. Checks: fingerprint 470f6923, game-sim 2/2, mp-test OK desyncs 0 x3, scenarios
  trading-floor, rejoin, host-reload, stand-in, tips OK. Doc `docs/robocus-joined-lag.md` (bigger options: nearer
  relay, send only what changed, predict clicks, slice the fight check after "Skip to result"). Tool
  `tools/mp-scenario/lag.js`. Kev was not sure whether the host window was hidden on 23 Nov.

- **T69. Parts that fly off, step 3: Pogo, Blacksmith, Lodestone, Hornet, Tarantula, Hydra** (28 Nov; NEXT GEN ONLY:
  on branch `nextgen` at `5777e2f`, files stamp there 33c577ae; not on `main`). All 15 robots Kev voted for now work
  in the lab page (`play-nextgen.cmd`). Checked by me on nextgen: fingerprint 470f6923 with the switch off, game-sim
  2/2 finished 0 errors, no Math.random added, portrait sheet. Piece comes off (256 fights each): Pogo 49%, Blacksmith
  43%, Lodestone 48%, Hornet 50%, Tarantula 62% (1.75 legs), Hydra 61% (1.21 heads). Win rate vs the field off -> on:
  Pogo 76.2 -> 63.3, Blacksmith 43.0 -> 44.1, Lodestone 75.4 -> 75.0, Hornet 16.4 -> 16.4, Tarantula 71.1 -> 69.1,
  Hydra 60.5 -> 59.0. Biggest movers in the whole field: Bricklayer -16, Pogo -13, Angler +4.7. NEXT (not started,
  waits for Kev's look at the lab and his answers K66-K68): step 4 = card and garage (rule 3), step 5 = balance
  re-measure on Kev's PC, then the other 18 robots.

- **T68. Parts that fly off, step 2: Gyro, Railgun, Scavenger, Grandmaster, Whaler, Jukebox** (28 Nov; NEXT GEN ONLY:
  on branch `nextgen` at `2a74710`, files stamp there 928db213; not on `main`). Checked by me on nextgen: fingerprint
  470f6923 with the switch off, game-sim 2/2 finished 0 errors, no Math.random added, pictures. Piece comes off
  (256 fights each): Gyro 62%, Railgun 32%, Scavenger 46%, Grandmaster 45%, Whaler 40%, Jukebox 34%. Win rate vs the
  field off -> on: Gyro 53.5 -> 49.6, Railgun 73.8 -> 72.7, Scavenger 67.2 -> 62.9, Grandmaster 61.7 -> 63.7, Whaler
  52.0 -> 52.7, Jukebox 80.1 -> 77.7. Starting a fight without the piece (wins of 128, with -> without): Gyro 69 -> 8,
  Scavenger 83 -> 24, Jukebox 101 -> 27, Whaler 72 -> 59, Railgun 93 -> 91, Grandmaster 77 -> 89. (Note: the first
  push of nextgen after T67 had not arrived; fixed here, checked with ls-remote.)

- **T67. Parts that fly off, step 1: the mechanism and three robots** (28 Nov; NEXT GEN ONLY: merged into branch
  `nextgen` at `67e2647`, files stamp there 00214113; NOT on `main`, by Kev's word "this is a test phase for next gen,
  not for current gen"). Kev's votes: Build it on all 15, Yes on the three rules. One switch (`ARC.flyoff`, off by
  default), one table `FLYOFF`, Buzzkill / Popcorn / Bricklayer, lab page `prototypes/flyoff-lab.html` (Kev opens it
  with `play-nextgen.cmd`, which keeps its own folder), doc `docs/robocus-flyoff.md` (on nextgen). Checked by me on
  nextgen: fingerprint 470f6923 with the switch off, game-sim 2/2 finished 0 errors, no Math.random added, pictures.
  Numbers (256 fights on, 256 off per robot): piece comes off Buzzkill 45%, Popcorn 65%, Bricklayer 47%; win rate vs
  the field off -> on: Buzzkill 29.7 -> 30.1, Popcorn 21.1 -> 19.1, Bricklayer 75.8 -> 56.6.

- **T66. First-time tips that point at things** (22 Nov; Kev: "some tutorial box that people can click and then it can
  point out certain things ... once they clicked it once it doesnt appear again"). A 💡 tip box with an arrow and a ring
  on the thing; Got it / click / Esc closes it for good on that browser (`localStorage robocus.tips`); one new tip a
  phase, never over a timed question or the fight; a "💡 tips" button lists all 12 with "Show the tips again" and "No
  more tips". 12 tips: yellow note, garage, hand and Gate, rarity, lot odds, trading floor, bookie, waiting list, power
  map, value chip, log/report, files stamp. Display only, each screen its own; off in bot and tool runs (`BAL.tips`,
  `?tips=1`). Commit `6ff2790`; BUILD `2026-11-22l`, files stamp `41c0103e` unchanged. Orchestrator's checks on the
  merge: game-sim 2/2, tips.js, first-minute, trading-floor OK, mp-test OK (3x desyncs 0), fingerprint 470f6923.
  Texts in `docs/robocus-2.0.1-screen.md` (T66 section). Questions: K64.
- **T64. A version to playtest** (22 Nov; Kev: "I'm trying to go to a version to playtest, first myself only (with 2
  pcs) then with friends"; "drop the phone, smallest res should be 1280"). Worker's verdict: GO for Kev's two-PC
  session; GO for friends after it if it shows nothing new. Fixed in the game: the host's page asks before closing a
  running online game; the host lobby offers "Resume the last game (round N)" after a reload (round-start save, 12 h);
  `src2/net.js`: joined screens show the new lobby when the host comes back, and loading a save puts joined players in
  their saved seats; `index.html` links the 2.0 game. Tests fixed (robot-value, cards, repair-all, the clicker closes
  the rarity ladder) and new (`rejoin.js`, `host-reload.js`, `first-minute.js`). Docs: `docs/robocus-playtest-ready.md`
  (results table, risks), `docs/robocus-two-pc-test.md` (what Kev double-clicks), `docs/playtest-kit.md` (one-page note
  for friends). Worker's runs: 40/40 AI games, mp-test 5 of 5 seeds and 3 of 3 with drop-outs (0 desyncs), click games,
  layout at 1280 x 720 and 1920 x 1080. Commit `0efa0e5`; BUILD `2026-11-22k`, NEW files stamp `41c0103e`, fingerprint
  470f6923, sync-check 89a95280. Orchestrator's checks on the merge: game-sim 2/2, host-reload, rejoin, first-minute,
  trading-floor OK, mp-test seeds 5 and 11 OK (3x desyncs 0 each). Questions: K63.
- **T65. The combo hunt's tables are in the game** (22 Nov; Kev: "1 yes 2 good 3 ok 4 yes"). PART_FIT as his run gives
  it (13 great, 5 poor; 9 old fits gone); EPIC: Phantom Hook, Overclock, Whiplash with new numbers, and Sea Wall
  (Whaler + Waller drone), Second Wind (Vertigo + Field hospital), Heckler (Wrecker + Pester chip), Laser Tag (Mauler +
  Laser drone), Bad Dog (Mauler + Pester chip), Thwack-a-mole (Thwacker + Mine layer); Iron Bolas is a great fit now;
  TRIPLE: the game's Gyro and Whaler builds kept with new numbers, Thwacker added. Commit `8cd12b5`; BUILD
  `2026-11-22j`, stamp `28762982`. 40 AI games, same seeds: Brier 0.179 → 0.173 (same within noise), favourite wins
  73% → 74%, epics completed 0.33 → 0.50 a game. Orchestrator's checks: tables equal apply.txt and Kev's names,
  game-sim 2/2, fingerprint 470f6923. Stale and left: the rules page GIF (Popcorn + Overdrive is no fit) and old sim
  quotes there (K62).
- **T62. The bookie gap: the helpers fought without the part tuning** (22 Nov; found by T60 on Kev's round 11: bookie
  55% for Gyro, real 40%). Cause: the bookie's background helpers loaded the engine without `src2/lineup.js`, so the part
  tuning (`LU.usePK()`: Booster 0.85, Jammer 1.1, Blocker 2.9, Repair kit 12 ...) was missing and every part card's
  drone or module fought at strength 1. On Kev's 126 seeds: old helpers 68 Gyro wins (logged: 69), the page 51, the new
  helpers 51 (same winner and time on 126 of 126: re-run by the orchestrator). Elsewhere 0.6 points on average, 5 at
  most. Also: only an unbroken run of seeds counts at the time cut; the `bookie` log event carries what a replay needs;
  `tools/bookie-replay.js <log> [round]`, `tools/bookie-page-check.js`. Extra: power map "tough matchup" from 20 points
  (`BAL.toughTag`; Kev: "20 is good"), so Scavenger is no longer marked for Gyro. Commit `c0894cd`; BUILD
  `2026-11-22h`, stamp `28762982`. Orchestrator's checks on the merge: game-sim 2/2, pmap-gyro-scav.js,
  bookie-page-check.js, mp-test (see commit), fingerprint 470f6923. Question: K60.
- **T63. Study: what is a part worth in THIS matchup?** (22 Nov; parked by Kev the same day: idea box). Against
  Scavenger: the drones are never shot down; the Jammer jams 87% of the fight but Scavenger is short of junk, not of
  reload time; the Booster is docked on a spinning shell only 12% of the fight. Only this matchup for the Jammer (+64
  against Whaler, 25 fights). A part's value moves 8-12 points from opponent to opponent; telling 0 from +15 takes
  120-150 paired fights; showing it for a duel would cost 4-18 s on Kev's PC. Partial (stopped early). Commit `108ec44`;
  docs and tools only. Doc `docs/robocus-parts-by-matchup.md`.
- **T60. Scavenger against Kev's stacked Gyro** (22 Nov; "can you check with these specific matchup if it was odd
  chance, also, it really didnt show in the power map, also not if I clicked on it"). A: round 9 (Killbox) Gyro wins
  58% of 1,000 rebuilt fights (bookie 65%); a KO inside 15 s is 1 in 100; round 11 (open) Gyro wins 40% of 1,000
  (bookie said 55%: T62). Scavenger's junk takes Gyro's shell motor in 9 fights of 10; of Kev's parts only the Quantum
  shield counted (without it 7.5%), Booster and Jammer nothing. ENGINE BUG found: a knocked-off shell ring jammed on its
  own chassis is a "debris" hit every physics step (seed 1583827593, replays on main; about 1 fight in 200): T61.
  Doc `docs/robocus-gyro-scavenger.md`, tool `tools/gyro-scavenger.js`. B: power map: click one of this game's robots
  and every other robot of this game shows its band against it (not dimmed), listed toughest first; a "tough matchup"
  marker for 15-39 points worse than the level gap as new. Commit `5374f57`; BUILD `2026-11-22g`, stamp `28762982`.
  Orchestrator's checks on the merge: game-sim 2/2, pmap-gyro-scav.js (state hash unchanged, 0 errors), report re-run,
  bug seed replayed, fingerprint 470f6923. Questions: K58.
- **T59. The host picks who steps in** (22 Nov; Kev: "wonder how it was decided that rust rivets steps in here", "yes"
  to the host picking). When an invited team drops out (no ready robot, or it declines) and 2+ teams could step in,
  the host chooses: a person gets "Who steps in?" in the note and in the pit (team, strongest ready robot, band; 30 s,
  then the most fame); an AI host uses its invitation valuation. One candidate: no question. `BAL.hostPicksStandIn`.
  Fame rule unchanged (K56). Commit `83c8b8e`; BUILD `2026-11-22f`, files stamp `28762982`. 40 AI games: stand-ins
  0.05 a game, no balance effect. Orchestrator's checks on the merge: game-sim 2/2, stand-in.js, decline.js OK, mp-test
  OK (3x desyncs 0), fingerprint 470f6923. Questions: K57.
- **T56. Three remarks from Kev's playtest of 22 Nov** (22 Nov; log /home/claude/t-play/kev-log-22nov.json, 12 rounds,
  Moss won 12-10-9-7). (1) The bookie says what its odds rest on ("odds from 158 test fights", "stopped early: clear
  favourite", "odds from the formula"): Bets pit and note, band help, fight card, odds panel; `F.bk`, shared with
  joined screens. (2) The round's format as a yellow banner in the pit and a headline in the note during host bid,
  Host and Bets (2v2 Tag Team, Grand Final, free-for-all, Mirror, 2 per side, House Robot, arena); a plain duel gets
  one quiet line. (3) A person's Upkeep ends only on the Done click (`BAL.upkeepAuto` false; true = old skip and 8 s
  garage countdown); button "Nothing to repair · Done → Intrigue". Commit `4f094b4`; BUILD `2026-11-22e`, files stamp
  `28762982` (no src2 change). All-AI games identical on 20 seeds. Orchestrator's checks on the merge: game-sim 2/2,
  garage.js, repair-note.js, trading-floor.js OK, mp-test OK (3x desyncs 0), fingerprint 470f6923. Questions: K55.
- **T55. Market: the trading floor** (22 Nov; Kev picked layout A, "counter is ok, see deals as they happen"). Every
  Market offer is a ticket in a panel under the pit: Yes / Counter / No with a timer, own offers with Take back, other
  teams' offers read-only, finished deals stay 6 s; new offers and counters are built in the panel (no pop-up); the
  yellow note is back to bids and Lock. Offers live in `G.offers` on the host (actions `offerSend`, `offerAnswer`,
  `offerBack`); rules unchanged. `BAL.tradeFloor` (false = old flow), `floorPair: 1`, `floorMs`, `floorShowMs: 6000`.
  The old-flow scripts (market-step, questions-note, market-step-online, vote-rules) now run with the floor off.
  All-AI games are identical with the floor on or off (60 + 60). Commit `edc97aa`; BUILD `2026-11-22d`, files stamp
  `28762982` (no src2 change). Orchestrator's checks on the merge: game-sim 2/2, trading-floor.js, market-step.js,
  questions-note.js OK, mp-test OK (3x desyncs 0, 11 fights), fingerprint 470f6923. Doc
  `docs/robocus-trading-floor.md`. Questions: K54.
- **T54. Forks show in robot pictures** (22 Nov; Kev: "lifts of forklift are not displayed"). `portrait()` in
  `src2/view.js` now draws the forks (one helper `drawForks`, shared with the fight view): Forklift and Trebuchet. Display
  only. Commit `9b4523e`; BUILD `2026-11-22c`, files stamp `28762982`; fingerprint 470f6923 and sync-check 89a95280
  unchanged; game-sim 2/2 (orchestrator). Left for Kev: Buzzkill's blade, Jukebox's record and Scythe's sweeper poke
  slightly past the picture edge (K53).
- **T49. Repair kit: "something extra" study** (22 Nov; Kev, 21 Nov vote: "2 copies + something extra e.g. battery").
  With wear on, today's kit is worth +0.40 ± 0.16 of a level (2,448 fights; target about +0.75; before wear +0.64).
  Four extras built as switches, ALL OFF (`PK.repairBatt/repairBattAny/repairFix/repairWear/repairScore` in
  `tools/damage-lab/lineup.js`), 31,008 fights: (a) shielded battery +0.46 total (almost nothing over today's kit);
  (b) restarts dead motors +0.66; (c) mends bends and cracks at 0.5: +0.74, even over all levels (worker's pick);
  (d) judges count repaired HP +0.74. Doc `docs/robocus-repair-kit-extra.md`; questions in K52. Branch
  `claude/repair-kit-extra`, commit `6a4f582`, merge `b6d2170` (keep the branch: `tools/kit-extra.cmd` for Kev's PC
  clones it). No BUILD change; files stamp `588e81b8` (engine text changed, fights the same: fingerprint 470f6923,
  sync-check 89a95280). Orchestrator's checks: build.py no diff, fingerprint, game-sim 2/2, repair-note OK, mp-test OK
  (3x desyncs 0), report script re-run gives the worker's table.
- **T53. Three small fixes** (22 Nov; T40, T36, T28; nothing new for players, no BUILD). (1) Lineup Arena and Contact
  Lab open again. (2) `play-latest.cmd` copies itself to %TEMP% and runs the copy, so an update of the file cannot cut
  a line in half; padded so the 20 Nov file on Kev's PC resumes at a line start (byte 1181, checked by the
  orchestrator); `tools/serve.js` says what holds port 8765. Not run on Windows: Kev's next double-click is the test
  (expected once: "Checking GitHub..." twice). (3) The repair tests damage a zone the way a fight does; new
  `tools/mp-scenario/repair-all.js`: all 33 robots after 198 real fights, every damaged or broken zone has its repair
  button. Commit `9968020`, merge `4b5804b`; stamp `3e38ef63`, fingerprint 470f6923 unchanged. Checks: serve-check,
  serve-port-check, repair-note, repair-note-online, garage OK; game-sim 2/2; three lab pages open with 0 errors.
- **T52. Bookie on all cores for big fights; AI trade-in stops churning** (22 Nov; from Kev's playtest, T51 (2) and (4)).
  Up to 14 helpers and 8 s for 3-4 robot fights. Merge `89e06d0`, BUILD `2026-11-22b`, stamp `3e38ef63`. Questions: K51.
- **T48. Look batch from the voting page** (22 Nov): rarity glow ladder, plain slam flash with fading dents, robot-on-robot
  flash, fits and epics move a robot on the power map. Merge `8e26419`. Questions: K50.
- **T38. The garage** (21 Nov): swap parts between robots in Upkeep on a bill you lock in; a scrapped robot's parts come
  back; no Stash limit. Merge `2464ede`. Doc `docs/robocus-garage.md`. Questions: K49.
- **T46. Smarter AI hosts** (21 Nov): AI hosts invite like people, guard the host seat, AI teams deal with each other.
  Merge `eb0569d`. Questions: K48.
- **T47. Rules and clicks from the voting page** (21 Nov). Merge `87ae4f1`. Questions: K47.
- **T45. Hostile Buyout costs the robot's value (at least 4 Cr); Fire Sale pays value + 1, back with 2 copies** (21 Nov).
  Merge `b306388`. Questions: K45.
- **T41. Wear in the game** (21 Nov): bends, cracks, fragments, saw grooves; marks stay until repaired; retune; tables
  from Kev's PC run. Merge `9a5c602`. Doc `docs/robocus-wear-in-game.md`. Questions: K43.
- **T44. A robot's value in credits on its card** (21 Nov): `robotValue(r)`: 1 + 2 x level; each fitted part at its bank
  price (half its Market value, at least 1); +1 per Fan token, +2 more for a Fan Favourite; -1 per repair action
  needed; -1 per extra round a rival's card keeps it out; never below 1. Shown as a gold "N Cr" chip on own robots,
  rival tickets and Market robot lots, and as "worth N Cr" where a robot changes hands. Display only; `BAL.showValue`.
  72 AI games: AI-to-AI sales paid value +0.3 +/- 0.2 (n=94); Market lots +1.4 (level 1 lots +3.5 in rounds 1-4).
  Doc `docs/robocus-robot-value.md`, test `tools/mp-scenario/robot-value.js`. Branch `claude/robot-value`, commit
  `058d62b`; build `2026-11-21j`, files stamp `352be701` (unchanged). Orchestrator's checks on the merge:
  game-sim 2/2, 0 page errors; robot-value, questions-note, market-step OK; mp-test OK, 0 desyncs, 8 fights.
- **T43. Mirror and Hostile Buyout texts say what the game does** (21 Nov; Kev: "fix text"): Mirror "fights as 2
  copies"; Hostile Buyout "Target sells you its weakest robot for 4 credits, or loses 1 fame" (the game never takes
  crew and always the weakest robot). Scalper Bot line: "Four credits each, no refunds." No rule changes. Branch
  `claude/card-flavour`, commit `bffe510`; build `2026-11-21i`, files stamp `352be701`. Orchestrator's checks on the
  merge: game-sim 2/2, 0 page errors; questions-note OK.
- **T42. Antikythera Core on the Matador chip** (21 Nov; Kev: "decide yourself"): 19 themed cards now. Branch
  `claude/card-flavour`, commit `c938616`; build `2026-11-21h`, files stamp `352be701` (unchanged). Orchestrator's
  checks on the merge: game-sim 2/2, 0 page errors; market-step and questions-note OK.
- **T37. Bending and wear measured for the game** (21 Nov): nothing switched on. 5,928 fights (every pair at most one
  level apart, 8 fights, three variants on the same seeds). Level steps hold on average (65% → 65% bend only / 67% all
  four) but 9-10 robots move outside their range (Thwacker −23/−26, Popcorn +18/+18, Whaler +17/+9, Gaucho −12/−15);
  bookie Brier 0.182 → 0.204 / 0.200, favourite wins 75% → 69% / 70%. Buzzkill vs Whirlwind bend 26-28° on average with
  bending on. The game's fight view draws bent outlines and debris but not fold lines, cracks, grooves or warps; a bend
  does not carry to the next fight. Doc `docs/robocus-wear-in-game.md`, tools `tools/damage-lab/wear-game*.js`. Branch
  `claude/wear-measure`, commit `4872da4`. Side finding: Lineup Arena and Contact Lab pages throw a script error on
  opening (fourth robot card defaults to Juggernaut, no longer in the lineup): T40.
- **T39. Themed names and drawings on 18 cards** (21 Nov): `FLAVOR` table keyed by card ids (6 parts, 12 cards), 18
  drawings in the scrapyard style (`FLAV_ART`), new name big with the game's name small under it, the line in the hover;
  `BAL.flavor` (true) turns it off. The log, rules and docs keep the game's names; a question that names a themed card
  says "Flavour name (Game name)". Display only. Antikythera Core held back (K35). Branch `claude/card-flavour`, commit
  `574317a`; build `2026-11-21g`, files stamp `352be701` (unchanged). Orchestrator's checks on the merge: game-sim
  2/2, 0 page errors; market-step, exhaust-cards, reaction 7 OK; questions-note OK on 2 of 3 runs (one 1-second
  countdown mismatch on a loaded box); mp-test OK, 0 desyncs, 9 fights. Doc: `docs/robocus-card-flavour.md`.
- **T26. Open market and sealed bids are one step** (20 Nov): the lots can be bid on from the start of the Market; trades,
  bank sales and AI offers run while people bid; no "Start the auction". Everyone locked: trading closes, the lots go out.
  A trade that goes through or a bank sale unlocks you; bids above your credits grey the Lock (Skip or a drop lowers them
  from the last lot down); an open deal at the last lock holds the step until it is answered or times out (`G.mDeals`).
  60 solo bot games each way: one click-wait less per round (3.73 → 2.90), rounds −0.28 ± 0.55, Market spend unchanged,
  trades with the person 3.52 → 2.92. New tests `market-step.js`, `market-step-online.js`, `tools/market-step-measure.js`.
  Branch `claude/market-one-step`, commit `62cb06b`; build `2026-11-20f`, files stamp `352be701`. Orchestrator's checks
  on the merge: game-sim 2/2, 0 page errors; market-step, market-step-online 7 (0 desyncs), questions-note,
  exhaust-cards OK; mp-test OK (0 desyncs, 8 fights); click-game 5 3 OK.
- **T33. Repair kit back in the deck; T34. Crunch Week and Press Tour exhaust robots** (20 Nov): `BAL.lots.partCopies`
  no longer has `repair: 0` (1 card; part cards 19 → 20). Crunch Week: crew and Security Bots as before, plus the robots
  you tick (+1 Cr each). Press Tour: crew, then bots, then robots the target picks, or "No thanks". The AI only gives
  spare robots, never its strongest ready one. Banner "RESTING · Crunch Week (you) · ready next Upkeep". 40 bot games
  each way (start credits 8): kit bought 58% of offers, median 2 Cr; game length −0.25 ± 0.62 rounds (kit), +0.23 ± 0.35
  (cards). New test `tools/mp-scenario/exhaust-cards.js`. Branch `claude/repair-kit-back`, commit `fdd76db`; build
  `2026-11-20e`, files stamp `352be701` (unchanged by this task). Orchestrator's checks on the merge: game-sim 2/2, 0 page
  errors; exhaust-cards, resting, questions-note OK; mp-test OK, 0 desyncs.
- **T31. Every question to one player has a timer** (20 Nov): 20 s in the note, 30 s in the box and for the host picking
  the fighters, 45 s for a deal panel (`BAL.askMs`, `askBoxMs`, `askDealMs`); time up takes the default and logs a ⌛ line.
  One game clock that stops while paused; a queued question gets its full time; online the host judges every time-out
  (new `shown` message and `cancelQ` in `src2/net.js`), a rejoining player gets the time left. Table of every question
  in `docs/robocus-2.0.1-screen.md`. Fixes on the way: Tag Team Licence crash on a closed question; hand limit that could
  not end; upkeep debt cleared without a scrap. Branch `claude/timers-everywhere`, commit `6f649ea`; build `2026-11-20d`,
  files stamp `352be701`. Orchestrator's checks: game-sim 2/2, 0 page errors; questions-note, questions-remote 7,
  reaction 7, waiting 7 OK; mp-test OK, 0 desyncs, 8 fights. Known limit: a reaction window over a question does not stop its clock.
- **T32. `play-latest` serves the game from this PC** (20 Nov): `tools/serve.js` (Node; `tools/serve.py` for Python), on
  127.0.0.1:8765 only, read-only, repo files only; `play-latest` starts it and opens the game there, reuses a running
  one; `play-latest file` is the old way, `play-latest online` unchanged. From a local address the invite link points to
  the GitHub Pages copy. The batch file was not run on Windows (none here): Kev's first double-click is the test. Branch
  `claude/play-local-server`, commit `e6364d5`.
- **T29. Teams start with 10 Cr** (20 Nov): `BAL.startCredits` 10. 80 bot games each way: the first Market spends 9.6 Cr and
  sells 2.15 lots (before sponsors cost money: 8.2 Cr, 1.65 lots; with 8 Cr: 6.9, 1.36), so 10 overshoots a little; game
  length unchanged. Branch `claude/start-10`, commit `a3846f3`.
  T29 + T32 merged together: BUILD `2026-11-20c`, files stamp `a63dc7e9` (net.js changed); game-sim 2/2, online test 0
  desyncs; the server checked by hand (200 for the game, 403 for `..`, `.git` and a foreign Host).
- **T27. Reactions are only offered where they can help you; buttons say what they do** (20 Nov): the scheme's player is
  no longer offered Firewall against an Override that pushes its own scheme through (Kev's case); a team is not offered a
  block of a scheme that only gives it something, nor Override against its own block; the AI follows the same rule;
  every button and the window text say what happens to whom. Table in `docs/intrigue-deck.md`. Branch
  `claude/reaction-own-scheme`, commit `61f38c8`. BUILD `2026-11-20a`, files stamp `d318237d`; game-sim 2/2;
  `reaction-own.js`, `reaction.js`, `questions-note.js` OK (the last one failed once on a timing check with the box at
  load 18, passed on re-run); online test: the worker's run 0 desyncs (6 fights); the orchestrator's run timed out at
  round 5 on the overloaded box with no desync.
- **T20. Questions and offers in the note; timers; no accidental yes** (17 Nov): the reaction button reads "Let it
  happen"; second robot, Joint Venture, Hostile Buyout, Tag Team, Stash fit, backing requests, AI and player trade offers,
  threats, spare-or-scrap and more are asked in the note with the red flash; offers say what you give and get; answer
  buttons ignore clicks for 0.8 s and while the pointer was already on them; a yes that costs credits or changes the
  garage is never the default; Joint Venture, Hostile Buyout and the host's Arena card count down 20 s (Defect, Refuse,
  No); the waiting list shows YOUR MOVE for any open question. Tick-box and deal-panel questions stay boxes with the
  note pointing at them. Sent back once (broke with T21 and T25 merged), fixed. Branch `claude/questions-in-note`, commit
  `abddac4`. BUILD `2026-11-17g`, files stamp `d318237d`; game-sim 2/2; `questions-note.js`, `resting.js`,
  `repair-note.js`, `reaction.js`, `waiting.js` OK; online test 0 desyncs (12 fights).
- **T21. Sponsors are bid for** (17 Nov): all 6 sponsors on the table; sealed bids, a change after locking unlocks, tie
  rebid, a random draw if still tied, a free sponsor for a team that wins none; the draft shows who signed what for how
  much. The "flip": with 4 people the dealt hands overlapped, and when another player signed a sponsor you also held, your
  card was swapped for another in place. Economy (80 bot games each way): teams pay 1.6 Cr on average, round-1 Market
  spend 8.2 → 6.9 Cr, game length unchanged (+0.11 ± 0.29 rounds). Branch `claude/sponsor-auction`, commit `68cdd60`.
- **T25. Resting robots say why and when they are back; the fate step says why** (17 Nov): banner "OUT · Rogue Firmware
  (Rust Rivets) · back in round 8"; Rogue Firmware reads "out for 2 rounds" everywhere; per-robot status at the fate step
  and a why line after the host decides. No robot can get stuck resting (checked). Branch `claude/resting-and-fate`,
  commit `ef5feef`.
  T21 + T25 merged together: BUILD `2026-11-17f`, files stamp `d318237d`; game-sim 2/2, `resting.js` and
  `repair-note.js` OK, online test 0 desyncs.
- **T23. Power map: counter arrows sized by strength** (17 Nov): width and head grow from 30 to 85+ points off the level
  odds; 30-39 thin and light (no tag in the game), 40+ dark (the game's 🎯/⚠️ counters); lists strongest first with a
  bar; hover picks out a pair. Arrows per robot: median 2 → 4 (max 14). Display only. Branch `claude/power-map-arrows`,
  commit `c614f0c`. BUILD `2026-11-17d`, files stamp `d318237d`; game-sim 2/2.
- **T22. Repair buttons in the YOUR MOVE note** (17 Nov): one button per damaged zone with its cost (actions, crew
  exhausted, credits), broken first; greyed with the reason when it can't be paid; Done stays at the top right; Stash
  parts that fit also get a button. Same `repairZone` / `fitStash` actions as the card. Branch `claude/repairs-in-note`,
  commit `86ba19b`. BUILD `2026-11-17c`, files stamp `d318237d`; game-sim 2/2, `repair-note.js` OK, online test 0
  desyncs.
- **T19. Game length after the arena change** (17 Nov, measuring only): 200 paired bot games, 11.55 → 11.63 rounds
  (+0.09 ± 0.13): not longer. Also found: the host's edge on its own picked arena is not seen in whole games (78% won vs
  77% expected without the arena); the bookie's same-level arena duels still use the 15 Nov per-arena tables; the AI
  rarely pays for an arena (keeps 3 Cr back). `docs/robocus-game-length-arenas.md`, `tools/arena-games-report.js`.
  Branch `claude/game-length`, commit `0ab3723`. No game file changed.
- **T2. The reaction window lives in the yellow note** (17 Nov): the floating box is gone; a player who can answer gets
  the cards and Pass as buttons and the note flashes red; a player with nothing to answer gets a quiet OK in a grey note.
  Timing as before (10 s, closes early when everyone has clicked; the first hand-back dropped the OK and was sent back).
  Branch `claude/reaction-in-note`, commit `9f6d1b4`. BUILD `2026-11-17b`, files stamp `d318237d`; game-sim 2/2,
  `reaction.js` OK, online test 0 desyncs.
- **T4. Arenas change who wins** (17 Nov): Saws and Killbox damage grows with the victim's level, Killbox spikes along the
  whole wall, Cage 4.75 m (was 6), Ice grip 0.3 (was 0.4). Robots moved 8+ points vs open floor: Saws 19, Cage 15,
  Ice 17, Killbox 9 (3,168 fights an arena; a cell ±4 to ±6). An arena pick is worth about +11 points to the host (was
  +4). Open floor unchanged (25 of 32 fingerprint lines identical; the 7 Killbox lines changed, as intended). New
  `ARENA_FIT`, tags, texts; `docs/robocus-arenas.md`. Also: Scythe + Repair kit poor-fit tag removed. Branch
  `claude/arenas`, commit `6794fff`. BUILD `2026-11-17a`, files stamp `d318237d`; game-sim 2/2, online test 0 desyncs.
- **T5. The Repair kit card repairs under fire too** (16 Nov): slowly (0.3 of its rate) while hit, full rate after 1.5 s
  without a hit. Measured +0.64 of a level (was +0.53), about ±0.13, 1,632 fights each way: at the bottom edge of the
  +0.65 to +0.85 target, not clearly inside; healing faster does not lift it (K18). Mauler's own module and every robot
  without the card fight as before (stock-fight fingerprint unchanged). The card is still out of the deck
  (`partCopies.repair: 0`). Branch `claude/repair-kit`, commit `9124a4c`. BUILD `2026-11-16j`, files stamp `b62ec563`;
  game-sim 2/2, online test 0 desyncs (9 fights checked).
- **T14 + T17. The online check tests the 2.0 page, also offline; `market-install-test.js` updated** (16 Nov):
  `node tools/mp-test.js` now runs `tabletop-2.html` with a local planck (`tools/planck-local.js`, shared with game-sim
  and the scenario scripts); planck is a devDependency; `AGENTS.md` 4.3 names the command and what a pass looks like.
  `market-install-test.js` covers the fit-at-once flow (32 checks). Tools only: no game file changed. Branch
  `claude/mp-test-2`, commit `e21c984`.
- **T13. Power map overlay** (16 Nov): `🗺 power map` button and key M; all 33 robots by level and strength for their
  level; this game's robots ringed in team colours and placed where they fight now (parts, tiers, damage) with a ghost
  at their as-new spot; click for counters and bands. The 15 Nov artifact is now in the repo as
  `docs/robocus-power-map.html`. Display only. Branch `claude/power-map`, commit `618037a`. BUILD `2026-11-16i`, files
  stamp `c572d16c`; game-sim 2/2, online test on the 2.0 page 0 desyncs (8 fights checked).
- **T15. A click in the note shows it worked** (16 Nov): cause found: after a send the bookie's test fights ran on the page
  before anything was painted (5.4 s frozen on the test box), and the note had no text for "bookie busy". Now: "✓ <robot>
  sent" at once (25 ms), others greyed, a bookie line, the same ✓ on the card and for the other note choices. Branch
  `claude/send-feedback`, commit `0531870`.
- **T16. Bids can change after locking until everyone has locked** (16 Nov): lot bids, host bid and robot count, bets,
  fight-card bids, tie rebids; a change takes your lock off; late changes are refused with a line. Test bot bids once per
  step. Branch `claude/relock-bids`, commit `3e5a3e1`.
  T15 + T16 merged together: BUILD `2026-11-16h`, files stamp `c572d16c`; game-sim 2/2, 0 page errors; online test on the
  2.0 page 0 desyncs (12 fights checked).
- **T12. A won part goes on at once, with Undo and Move; the note flashes red for a choice** (16 Nov): one robot: fitted,
  Undo for 5 s; several robots: fitted on the one whose odds gain most, the others as Move buttons; Undo and Move are
  synced actions, final on the host's clock. Also a test-bot fix (repairs once per round). Branch `claude/fit-at-once`,
  commit `504fbee`. BUILD `2026-11-16f`, files stamp `c572d16c`; game-sim 2/2, online test on the 2.0 page 0 desyncs
  (11 fights checked).
- **T7. Odds overview on Market lots, refined with test fights** (16 Nov): click the 🎩 odds strip of a lot; a tab per team
  that could win it, every robot against every rival robot, bands before → after, your changed duels outlined; test
  fights in the background (12 a pair, 24 for your changed duels). Display only. Branch `claude/odds-overview`, commit
  `4465b9b`. BUILD `2026-11-16e`, files stamp `c572d16c`.
- **T9. Send to the pit and other choices in the yellow note** (16 Nov): a button per robot when you are invited; also
  sponsor, starter, fitting a part, host invite, tie rebid. Branch `claude/pit-in-note`, commit `962cafa`.
- **T10. Tow cable and wall slams can be seen** (16 Nov): `src2/view.js`, drawing only; stock-fight fingerprint unchanged.
  Branch `claude/sling-visuals`, commit `a477ee1`. Files stamp `c572d16c`.
- **T11. Rarity ladder overlay** (16 Nov): hover tip and click-through overlay from part card headers, robots' parts
  lines, the Stash, the log. Branch `claude/rarity-overlay`, commit `bb02d5c`.
  T9-T11 merged together: BUILD `2026-11-16d`, files stamp `c572d16c`; game-sim 2/2 games, 0 page errors; online test on
  the 2.0 page (`PAGE=tabletop-2.html`, planck served locally) 0 desyncs, 5 fights checked.
- **T6. Bookie speed on Kev's PC** (16 Nov, from Kev's playtest log): 62-81 test fights a duel in 4 s, 9-11 for a mirror
  or double duel; always on the page, not in workers (the game was opened as a file). `BAL.bookie` not changed yet: K9.
  Numbers in `docs/robocus-sim-bookie.md`.
- **T8. The formula bookie counts damage again** (16 Nov, K5): `BAL.oddsDamage` true; changelog line, BUILD
  `2026-11-16a`. Example: a Scythe with a broken Body against a new Mincer, 65% as new, 56% damaged. Check: 2/2 games,
  0 page errors. Branch `claude/formula-counts-damage`, commit `8017271`. Files stamp unchanged: `e63a7588`.
- **Orchestration setup** (16 Nov): `AGENTS.md` rules, `CLAUDE.md` roles and worker brief, this board,
  `docs/orchestration.md` (Kev's guide), `play-latest.cmd`, files stamp and stale-file warning (`tools/stamp.py`, run by
  `build.py`), `tools/retire-side-folders.cmd`, the project-only docs copied into `docs/`. Branch `claude/orchestration`.

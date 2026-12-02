# ROBOCUS: the combo hunt (T58, 22 Nov 2026)

Kev (22 Nov): "can we do a recheck on epic and ultimate combos, see if we find some new or different things with the new damage
models etc, make a gigantic program to run on my pc to find combos that work really well".

Branch `claude/combo-hunt`. Kev's run came back on 22 Nov (278,626 fights) and its tables are in the game since build
2026-11-22j (T65): see "Results of Kev's run, 22 Nov" at the end.

## The next-gen hunt (T83, 2 Dec 2026): run it again after the playtest

Kev's run of 22 Nov fought with wear on but **next gen off** (no parts flying off, the old square bodies). The game plays with next
gen on since T73-T81, so PART_FIT / EPIC / TRIPLE are from the old fights. Since T83 the hunt fights exactly as the game does: it
reads the fight options from the game page (`BAL_DEFAULT` in `prototypes/tabletop-2.html`: parts that fly off on, so the 33 body
shapes and the T81 / T83 tune; wear on), the same way `tools/damage-lab/rebalance.js` does. Everything else is as before (staged,
resumable, all cores but one, low priority, the same report and apply).

- **What Kev double-clicks:** `tools\combo-hunt.cmd` (from the ROBOCUS folder, the Desktop, anywhere). It now gets the latest game
  (`main`, after this is merged) into its own folder `%USERPROFILE%\robocus-combo` (it never touches the ROBOCUS folder), asks
  "How many hours? [3]": press Enter.
- **How long on Kev's PC:** next-gen fights run about 39 a second there (his rebalance runs: 39.1 and 39.6 a second on 15 workers).
  Stage 1 (22,176 fights) takes about 10 minutes and times the PC; with 3 hours the program then picks depth 7 of 8, the same depth
  as his last hunt (278,626 fights), which is **about 2 hours** (2-2.5 h with the PC in use). Typing 8 (overnight) picks depth 8
  (about 400,000 fights, about 3 hours).
- **What comes back:** one file, `%USERPROFILE%\robocus-combo\combo-results\combo-hunt-results.json.gz` (the window names it at
  the end). `report.md` next to it is the plain-English report.
- **Old results are never mixed in:** the results folder's fingerprint is now engine + robots + the game's fight options. Kev's old
  `combo-results` folder (from 22 Nov, next gen off) is moved to `combo-results-old-<fingerprint>` on the first start, and the hours
  question is asked again (`combo-hunt.js --resumable` tells the .cmd whether there is a run it can go on with). Stop (close the
  window) and double-click again as before: it goes on where it stopped.
- **Checked on the build box** (2 Dec, a slice: Thwacker, `--screen=1 --depth=0`, 1 worker): see "Checks (T83)" below.

## Run it (Kev)

1. Double-click **`tools\combo-hunt.cmd`** (from the ROBOCUS folder, the Desktop, anywhere: it is self-contained).
2. It asks one thing: "How many hours? [3]". Enter = 3 hours. Type 8 for overnight.
3. Leave the window open. One progress line shows the stage, the fights done, the speed and the time left.
4. Close the window to stop; double-click again to go on (it does not ask again, it keeps every fight already done).
5. At the end it names **one file to send back**: `%USERPROFILE%\robocus-combo\combo-results\combo-hunt-results.json.gz`.
   The plain-English report is next to it (`report.md`) if you want to read it first.

It does not touch the ROBOCUS folder: it clones the game (`main` since T83; before that the branch `claude/combo-hunt`) into `%USERPROFILE%\robocus-combo` (or updates that clone), installs
planck there once, and runs on all logical processors but one (15 of 16), each at low priority, so the PC stays usable (it just
gets slower). Needs Git and Node (no Python).

## What it searches

Today's engine (wear on: bends, cracks, fragments, saw grooves), the tuned lineup as retuned on 21 Nov (33 robots), all 27 part
cards (9 drones, 7 modules, 5 stat parts, 3 legendaries, 3 tuning chips) and the rarity tiers, every robot built exactly as the
game builds it (`Lineup.build`, the game's part strengths, parts that grow with the robot's level), open floor.

Slot rules are the game's own `canFit` (prototypes/tabletop-2.html): 2 part slots (a tuning chip takes one), one chip, at most 3
drones, one legendary. Two rules of ours on top: a second module would replace the first (pointless, not tried) and a part with one
card in the deck can't be on a robot twice (Weapon overhaul, Reinforced hull, Medic drone and Energy shield have two). A Field
hospital whose drone would not fit (3 drones already) only adds HP: not tried.

**"Ultimate" = a full build: 2 parts + a legendary** (the most a robot can carry). That is the same shape as the game's
giant-slayer builds (TRIPLE).

## The stages

Every fight has a fixed seed from (seed set, robot, opponent, fight number); a robot with and without parts meets the same seeds
(paired), sides alternate. Each stage uses its own seed set, so what is reported was never used to pick it.

| Stage | What | Opponents | Fights a pair |
|---|---|---|---|
| 1 screen | every part on every robot, and the bare robot | 4 robots a level up + 2 of its own level (level 4: 6 of its own) | 4 |
| 2 confirm | the promising and the surprising (both ends) plus every combo in the game's PART_FIT / EPIC today | every robot a level up | 2 a round, up to `r2` rounds |
| 2 verify | everything stage 2 calls epic / great / poor, plus the game's list | every robot a level up, fresh seeds | `fv` |
| 3 pairs | each robot's best `top` single parts paired up, plus `rnd` random pairs (synergy nobody would guess) | stage 1's panel (a level up), stage 1's seeds | 4 |
| 3 synergy | the pairs with the most (and least) synergy, with each half alone and bare | every robot a level up, fresh seeds | `fvy` |
| 3 builds | full builds from the best `P` pairs and the best synergy pair x each legendary (and the game's TRIPLE build) | 3 robots a level up + 3 two levels up | successive halving: 2, 2, 4, 8, 16 more a round, the better half goes on |
| 3 verify | the best build of each robot (and the game's TRIPLE build) | every robot one and two levels up (level 0-2: every level 3-4 robot), **bare and kitted with their own best build**; plus the robot as it comes | `fw` |
| 4 tiers | Tuned / Race-spec / Works / Masterwork copies, only on the verified epics and great fits and each robot's best single part | every robot a level up | `ft` |

Stage 2 is sequential: after each round (from the second on) a candidate stops when its 95% range says it is clearly average
(gain over the part's average surely between -15 and +15), surely epic, surely poor, or surely great but not epic. The rest keep
being sampled until the round limit. Candidates for stage 2: a fit residual (gain minus part average minus robot average, the
15 Nov method) or a gain over the part's average of 15+ points either way, most extreme first, up to `cap`.

### The rules (the same as on 15 Nov, so old and new compare)

- gain = win % with the part minus without, against robots a level up (level 4: its own level), same seeds.
- **Great fit**: gain 15+ points above the part's average gain (and the screen agrees in sign).
- **Poor fit**: gain 15+ points below the part's average.
- **Epic**: gain 30+ and 20+ above the part's average.
- **Giant-slayer** (TRIPLE): a level 0-2 robot whose best full build wins 80%+ against bare level 3-4 robots.
- **Found** = the same verdict on the sorting fights (stage 2) and on the fresh verify fights (the weaker of the two counts).
  Passed only once = "borderline". The report shows the verify numbers alone (not inflated by the picking) and all fights together.
- New on top: synergy = gain of the pair minus the two single gains, per fight on the same seeds, with its 95% range ("real" only
  when the range is above 0); a logit column says the same on a scale where independent parts add up.

### How deep: `--hours`

Stage 1 is the same for every run (33 robots: 22,176 fights). It is timed; then the depth that fits the hours (with 15% spare) is
chosen once and kept in `state.json`. The depths:

| Depth | cap | r2 | fv | top | rnd | synV | fvy | P | hr | fw | tiers | ft | fights (33 robots, all stages) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 100 | 4 | 6 | 4 | 4 | 10 | 6 | 3 | 3 | 2 | Race-spec | 4 | about 52,000 |
| 2 | 160 | 6 | 8 | 5 | 6 | 16 | 8 | 4 | 4 | 4 | Race-spec, Masterwork | 4 | about 74,000 |
| 3 | 240 | 8 | 12 | 6 | 10 | 24 | 10 | 5 | 4 | 8 | + Tuned | 6 | about 108,000 |
| 4 | 320 | 10 | 16 | 7 | 16 | 32 | 12 | 6 | 5 | 12 | all four | 8 | about 147,000 |
| 5 | 400 | 12 | 20 | 8 | 24 | 40 | 16 | 7 | 5 | 16 | all four | 12 | about 184,000 |
| 6 | 500 | 16 | 24 | 9 | 32 | 48 | 20 | 8 | 5 | 24 | all four | 16 | about 233,000 |
| 7 | 600 | 20 | 32 | 10 | 48 | 64 | 24 | 9 | 5 | 32 | all four | 24 | about 302,000 |
| 8 | 700 | 24 | 48 | 11 | 64 | 80 | 32 | 10 | 5 | 48 | all four | 32 | about 402,000 |

(Fight counts are the program's own rough estimate with 250 candidates; the real count depends on what stage 1 finds.)

## What comes back

In `%USERPROFILE%\robocus-combo\combo-results\`:

- `fights.jsonl`: one line a fight, `[key, score, length, how]`, key = `set~robot~build~opponent~opponent build~fight`. Kept between
  starts. If the engine or the lineup changes (a newer branch), the old folder is renamed `combo-results-old-<fingerprint>` and a
  fresh one started, so results of two engines never mix.
- `state.json`: the robots, the measured speed, the depth chosen.
- `analysis.json`: every number the stages computed.
- `report.md`: plain English: top new epics, the game's epics that no longer hold, great and poor fits (new / gone), borderline
  ones, synergy pairs, the best build per robot (vs one and two levels up, bare and kitted), giant slayers, builds that beat kitted
  robots two levels up, rarity tiers, anything 95%+, and whether the old rules still fit.
- `combo-results.json`: compact, what the game tables need (`fits` in PART_FIT form, `epic`, `triple`, `builds`, `synergy`, `tiers`,
  `partAvg`, every single combo).
- `combo-hunt-results.json.gz`: all of the above in one file: **the one to send back**.

After it comes back (orchestrator): unpack it (`node -e "const z=require('zlib'),f=require('fs');const p=JSON.parse(z.gunzipSync(f.readFileSync('combo-hunt-results.json.gz')));f.mkdirSync('cr',{recursive:true});f.writeFileSync('cr/combo-results.json',JSON.stringify(p.results));f.writeFileSync('cr/report.md',p.report);f.writeFileSync('cr/analysis.json',JSON.stringify(p.analysis));f.writeFileSync('cr/fights.jsonl',p.fights)"`), show Kev `report.md`, then
`node tools/damage-lab/combo-apply.js cr/combo-results.json` prints the new PART_FIT / EPIC / TRIPLE text (new epics come out as
`NEW <robot> + <part>`: they need names) and what changed against the game. It changes no file. `node tools/damage-lab/combo-report.js
cr/analysis.json` re-writes the report (for example after a fix to the report code) without fighting. Running the hunt again on the
same folder with `--report` re-plays the plan from `fights.jsonl` and fails if a fight is missing.

## Files

- `tools/combo-hunt.cmd`: the double-click file.
- `tools/damage-lab/combo-hunt.js`: the search (coordinator and workers in one file; `node tools/damage-lab/combo-hunt.js --help`
  is not there: the options are in the first lines of the file). Options: `--hours=N`, `--workers=N`, `--out=dir`,
  `--robots=A,B` (a slice), `--depth=0-8` (0 = the small test slice), `--screen=N` (stage 1 fights a pair, default 4), `--report`.
- `tools/damage-lab/combo-report.js`: report.md and combo-results.json from analysis.json.
- `tools/damage-lab/combo-apply.js`: the table text for review.

## Speed and what the hours buy

Measured here (the build box, 2 slow cores, shared with other jobs): **3.6 fights a second on 2 workers** while the box was otherwise
quiet (about 0.55 s of one core a fight; fights last 95 s of game time on average), 0.2-0.7 a second when other jobs loaded it to
7x its cores. Stage 1 for the whole lineup is 22,176 fights.

Kev's PC (Ryzen 7 9800X3D, 16 logical processors, 15 workers): a 9800X3D core is about twice this box's, and 15 workers on 8 cores /
16 threads give about 11 cores' worth, so **about 40 fights a second, 140,000 an hour**. The wear-tables estimate of 21 Nov assumed
a slower box (1.2 s a fight here) and gives **66,000 an hour**; neither was timed on his PC (his runs came back without a clock). So:

| Hours | Fights it may do | Depth it will pick | What that means |
|---|---|---|---|
| 3 (default) | 200,000-420,000 | 4-7 | every stage, 8-24 confirm fights a pair per opponent, 16-32 verify fights a combo per opponent, all four tiers |
| 8 (overnight) | 530,000-1,100,000 | 8 | the deepest preset (about 400,000 fights); on the fast estimate it ends after 3-4 h, on the slow one after about 6 h |

The program does not guess: it times stage 1 on the PC itself, then picks the depth, prints it ("Speed here: 41.3 fights a second.
For 3 h the search goes to depth 6 of 8 ...") and keeps it for restarts. The time left on the progress line is its own rough
estimate (the size of stages 3-4 depends on what stage 2 finds; on the slice its estimate was 30% too high).

## Checks (build box)

- The slice (below) ran end to end; it was stopped by a kill in stage 1 (492 fights on file) and started again: it said "going on
  from an earlier run: 492 fights on file" and finished with 7,678 fights, no fight twice in the file.
- Determinism: 30 fights picked across all stages of the slice were fought again in a fresh process: 30 of 30 identical (score,
  length to 0.1 s, how it ended). Two separate runs of a smaller slice end to end, at the same time in two folders (Thwacker and Angler, `--screen=1 --depth=0`, 2,148 fights each): the fight files are identical line for line (sorted: the order of lines depends on which worker finishes first), `analysis.json` and `combo-results.json` identical, `report.md` identical apart from the measured speed in its first line.
- No engine change: stock-fight fingerprint (`l4-regress.js | md5sum`) **470f6923**, nothing under `src2/` changed (files stamp
  28762982, sync check 89a95280 untouched), game-sim check 2/2 finished, 0 page errors.

## Checks (T83, 2 Dec, build box)

A slice: `node tools/damage-lab/combo-hunt.js --robots=Thwacker --screen=1 --depth=0 --workers=1` (996 fights; the box was shared
with other jobs, 0.5 fights a second).
- It printed "Fights as the game has them: parts that fly off ON, wear on" and wrote the options into `state.json` and the report
  ("next gen on (parts that fly off, body shapes), wear on").
- Stopped by a kill after 16 fights, started again: "going on from an earlier run: 16 fights on file", finished with 996 fights,
  996 different keys (no fight twice).
- 30 fights picked across every stage (S, C, V, Y, H, W, T) fought again in a fresh process: 30 of 30 identical (score, length to
  0.1 s, how it ended).
- `--report` on the finished folder re-played the whole plan from `fights.jsonl` with no fight missing; report.md identical apart
  from the speed line.
- An old-style folder (a `state.json` with the 22 Nov fingerprint d60cb367) was moved to `<folder>-old-d60cb367` and a fresh one
  started; `--resumable` said 1 (start fresh, ask the hours) for it and 0 for the slice folder.
- `combo-apply.js` on the slice's `combo-results.json` printed the table text and changed no file. Nothing from this slice is in the
  game (a 1-robot slice at depth 0 says nothing reliable; on these few fights Whiplash and Thwack-a-mole would fail the epic rule
  because every part gains a lot for Thwacker with next gen on: only Kev's full run can say).
- `tools\combo-hunt.cmd` keeps CRLF line ends (`.gitattributes`: `*.cmd text eol=crlf`). It fetches `main` and checks out
  FETCH_HEAD, so an old single-branch clone of `claude/combo-hunt` in `%USERPROFILE%\robocus-combo` updates too (tried with a
  single-branch clone here).

## First look, small numbers (the build box's slice, 22 Nov)

`node tools/damage-lab/combo-hunt.js --robots=Buzzkill,Thwacker,Vertigo,Angler,Gaucho,Pogo --depth=0 --workers=2`: 6 robots (one or
two a level, with the game's four epics among them), all 27 parts, stage 1 at full size (4 fights a pair), stages 2-4 at the test
depth 0 (2 confirm rounds, 4 verify fights a pair, 2 halving rounds, 2 build-verify fights a pair, Race-spec only). **7,678 fights,
about 30 minutes.** The full report: `tools/damage-lab/combo-hunt/slice-report.md`. With 6 robots the "part's average" is the
average of these 6 only, so every "over avg" number is rough; the ranges are wide (most are ±25 points). Read it as "what to look
at in Kev's run", not as results.

- **Part averages** (vs a level up): Prototype core +32, Quantum shield +30, Weapon overhaul and Reinforced hull +23, Bodyguard,
  Jammer, Overdrive, Wall Bait +22 ... Power kit +7, EMP +6, Armour kit +4. Wear makes the raw-strength parts (core, hull, weapon,
  Overdrive) count more, as T41 saw for Overdrive.
- **The game's epics:** Phantom Hook (Angler + Quantum) gains +54 but the Quantum shield is strong for everyone now (+30), so by the
  rule it is "only" a great fit; Whiplash (Thwacker + Tow) +30, great fit; Iron Bolas (Gaucho + Overdrive) passed epic on the verify
  seeds (+47) but not on the sorting seeds: borderline; **Overclock (Vertigo + Power kit) +20: gone** (the Power kit is weak now).
- **New candidates:** Angler + Field hospital (+42, epic on both seed sets), Angler + Energy shield (+50, great), Thwacker + Mine
  layer (+35, epic: K43 saw it at epic level too). Poor: Vertigo + Overdrive holds (-15, 37 under the average), new Vertigo + Mine
  layer, Pogo + Prototype core (+11, which is 22 under what the core gives others: a level 4 robot fights its own level, where the
  core helps everyone's rival as much). Thwacker + Pester chip no longer stands out (+25, only 5 over the chip's average).
- **Full builds:** Thwacker + Bodyguard drone + Pester chip + Quantum shield: 14% → 82% against bare level 3-4 robots (giant-slayer
  level), 54% against kitted ones, 83% against kitted level 3s (12 fights). Angler + Overdrive + Waller drone + Field hospital 79%
  vs bare level 3-4, but 18% vs kitted ones. Gaucho + Overdrive + Waller + Prototype core 94% vs bare level 4s (16 fights), 44% vs
  kitted. So: full builds against bare robots two levels up are common; against kitted ones only Thwacker's held. That is the gap
  the 15 Nov test left open, and why Kev's run fights kitted opponents too.
- **Tiers:** a Race-spec copy adds +12 points on average on these combos; Thwacker + Race-spec Tow cable went to 100% (10 fights,
  +50 over a standard copy): the first "looks broken" candidate. Two others at 100% on 10-12 fights (Angler + Race-spec Quantum,
  Vertigo + Race-spec Field hospital) are within noise of 90%.
- **Synergy:** nothing real at this size (4 pairs re-fought, 20 fights each, all ranges cross 0).

## Results of Kev's run, 22 Nov (in the game since build 2026-11-22j, T65)

Kev's PC: 278,626 fights, all 33 robots, every part card, wear on, open floor, depth 7 of 8 (engine d60cb367). Full report:
`tools/damage-lab/combo-hunt/kev-2026-11-22/report.md`; the table text: `apply.txt` next to it (`tools/damage-lab/combo-apply.js`).
Kev's answers (K61): apply the fits and epics, the six names, keep the game's two giant-slayer builds and add Thwacker's, nothing
nerfed before the playtest.

**Epic combos** (`EPIC`; gain 30+ and 20+ over the part's average, held on both seed sets; win % vs robots a level up, all fights):

| Epic | Robot + part | Without → with | Fights |
|---|---|---|---|
| Phantom Hook | Angler + Quantum shield | 24% → 71% | 432 |
| Sea Wall (new) | Whaler + Waller drone | 30% → 69% | 336 |
| Second Wind (new) | Vertigo + Field hospital | 43% → 85% | 250 |
| Heckler (new) | Wrecker + Pester chip | 30% → 64% | 360 |
| Laser Tag (new) | Mauler + Laser drone | 16% → 49% | 360 |
| Bad Dog (new) | Mauler + Pester chip | 16% → 47% | 360 |
| Overclock | Vertigo + Power kit | 44% → 78% | 360 |
| Thwack-a-mole (new) | Thwacker + Mine layer | 35% → 69% | 310 |
| Whiplash | Thwacker + Tow cable | 34% → 68% | 360 |

Iron Bolas (Gaucho + Overdrive, 23% → 56%) is no longer an epic (15 over the Overdrive's average, not 20): a great fit.

**Fits** (`PART_FIT`, 15+ points over / under what the part gives an average robot, on both seed sets): 13 great (the nine epics,
Angler + Energy shield, Angler + Field hospital, Thwacker + Pester chip, Gaucho + Overdrive) and 5 poor (Thwacker + Field
hospital, Thwacker + Armour kit, Rotisserie + Overdrive, Blacksmith + Pester chip, Slingshot + Wall Bait chip). Gone from the game:
Popcorn + Quantum shield, Wrecker + Jammer drone, Snapjaw + Wall Bait chip (great); Hornet + Booster drone, Vertigo + Overdrive,
Rotisserie + Pester chip, Yoyo + Blocker drone, Corkscrew + Pester chip, Forklift + Pester chip (poor).

**Giant-slayer builds** (`TRIPLE`, vs every level 3-4 robot, 448 fights each: as it comes → built, and built vs kitted level 3-4s).
Kev kept the game's two builds rather than the run's "best build" for Gyro and its drop of Whaler (the run's Gyro build, Energy shield
+ Weapon overhaul + Field hospital, does about as well bare but worse against kitted robots: 44% vs 58%):

| Robot | Build | As it comes → built | vs kitted |
|---|---|---|---|
| Gyro | Spotter drone + Waller drone + Quantum shield | 46% → 86% | 58% |
| Whaler | Tow cable + Waller drone + Quantum shield | 19% → 80% | 41% |
| Thwacker (new) | Booster drone + Mine layer + Prototype core | 17% → 83% | 37% |

**Parked until after the playtest (K61d): combos that look too strong.** Thwacker + a Race-spec or better Tow cable (93-98%); full
builds of Thwacker (98% a level up), Vertigo 99%, Mauler 97%, Bricklayer 96%; Masterwork stand-outs (Scythe + Sensor scrambler,
Mauler + Laser drone, Popcorn + Overdrive). Nothing was nerfed or rebalanced for them.

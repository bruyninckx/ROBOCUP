# ROBOCUS: the balance re-measure with next gen on (T79, 30 Nov 2026)

Kev: "remeasure balance yes". Next gen (parts that fly off, damage levels, new body shapes) is in the game since 30 Nov, but the
matchup table the bookie and the power map read was measured on 21 Nov, without it. This run fights that table again, the way
the game's fights run now. Run it **after the new shapes for the other 25 robots (T78) are on main**: it measures whatever game is
in your folder when it runs.

## For Kev: what to do

1. Double-click **play-latest** once (so your ROBOCUS folder has the latest game). Close the game.
2. Double-click **`tools\rebalance.cmd`** in your ROBOCUS folder.
3. Leave the window open. **It takes about 3 hours** on your PC (an estimate: see below). One line shows the fights done, the
   speed and the time left. You can use the PC; it runs at low priority, so it just gets slower.
4. To stop: close the window. To go on: double-click it again. It keeps every fight it finished and goes on from there.
5. At the end it says **DONE** and names two files in `rebalance-results\` in your ROBOCUS folder. **Send these two in the chat:**
   - `rebalance-results.json.gz` (all the results, about 1-2 MB)
   - `report.md` (the plain-English report: you can read it first)

It changes no game file and does not switch branches: it only writes into `rebalance-results\` (if the physics library is missing
it installs it in there too, once). If your folder is behind GitHub it says so at the start and asks before it goes on.

## What it measures

- Every robot the game can field (33, at their levels and power dials, the game's part strengths) against every other robot,
  as they come (no parts, no damage).
- **Open floor: all 528 pairs. Saws, Killbox, Cage, Ice: every pair of the same level** (99 each), the same coverage as today's table.
- **384 fights a pair**, sides swapped every other fight: 354,816 fights. Why 384: a pair's win rate is then good to about **±5
  points** (95% sure, at worst: a 50-50 pair; 1.96 × √(0.25/384) = 0.050). Today's table has 20 fights a pair (±22).
- The fights run with exactly the options the game gives its fights: it reads them from the game page (`BAL_DEFAULT`: parts that
  fly off on, wear on, no level boost) and uses the game's own engine and robot files (`src2/`). Body shapes follow the fly-off switch.
- Every fight has its own fixed seed (from the two robots, the arena and the fight number): no dice. Stopping and starting again
  gives exactly the same numbers. The fights go in rounds of 16 per pair over all pairs, so if it is stopped early, every pair has
  about as many fights as any other, and the results so far are usable.

## How long

Measured on the build box (2 slow cores): **1.5 fights a second on one core** (next gen on, open floor, a mix of robots), 3.9 a second
on 2 workers for the slice below. A Ryzen 7 9800X3D core is about twice as fast, and 15 workers on 8 cores / 16 threads give about
11 cores' worth: **about 32 fights a second, so about 3 hours** for the 354,816 fights. That is an estimate (never timed on your PC);
it could be 2-4 hours. The program prints its estimate at the start and, after a minute, the time left at the speed it measures.

## What happens then (Claude)

1. `node tools/damage-lab/rebalance-report.js <the folder or the .gz>` writes the report again (it compares with the table that was
   in the game when you ran it; `--old=file` for another).
2. Kev reads the report and says yes.
3. `node tools/damage-lab/rebalance-apply.js <the .gz>` writes `tools/damage-lab/matrix-data.json` and runs `build.py`
   (→ `src2/matrix.js`, the Lineup Arena and Contact Lab pages, the files stamp). It refuses a run that is not complete or not
   every robot (`--merge` puts in only the measured pairs), and a run made with another engine or other robots than the copy it
   writes into (`--force`). Then: CHANGES line and BUILD string, the checks of AGENTS.md 4.3, merge.

## What it refreshes, and what it does not

**Refreshed** (all of these read the matchup table, `src2/matrix.js`):
- the bookie's formula odds for robots as they come, and so the base of the odds with parts and damage;
- what a level gap usually gives, the ⚠️ counter tags (40+ points off the level gap) and the scout chips;
- the power map: each robot's place (rated from the table), the tough and counter marks, the level-up percentages;
- the AI's choices where they use those odds;
- the Lineup Arena's matchup overview.

**Not refreshed** (separate measurements, still from before next gen; each would need its own run with fly-off on):

| Table (where) | What it is | Tool | Re-run? |
|---|---|---|---|
| PART_FIT, EPIC, TRIPLE (tabletop-2.html) | great / poor fits, epic combos, giant-slayer builds | combo hunt, `tools\combo-hunt.cmd` (`combo-hunt.js`) | yes, worth it: parts that fly off change which parts help. The hunt fights without fly-off today: it needs `flyoff: true` in its fight first (a small change) |
| PIECE_WINS (src2/repair.js) | what a lost piece costs in the odds and the power map | `tools/damage-lab/flyoff.js gone <robot>` (docs/robocus-flyoff.md) | already measured WITH fly-off on (T73), but before T78's shapes: re-run for the robots whose shape changed |
| BODY_COST, DRIVE_LOST, MARK_COST (src2/repair.js) | what carried damage costs | wear-study.js, wear-fit.js, markcost.js | later; smaller effect |
| LEVEL, PART, LEG, CHIP (src2/repair.js) | the strength model's value of a level, a part, a legendary, a chip | parttest.js, chipfit.js | only if the report shows the level steps moved |
| ARENA_FIT, FFA_FIT, TEAM_FIT, style tags | arena fits, free-for-all and 2v2 tags | wear-tables.js jobs arenafit, ffa, tv (tag-sim2.js) | later; they too fight without fly-off today |

## Checks (build box, 30 Nov)

- A slice: 6 robots (Buzzkill, Hornet, Thwacker, Angler, Gaucho, Pogo: one or two a level), 19 pairs (15 open floor + one same-level
  pair on each arena), 32 fights a pair: 608 fights, 2 min 36 s on 2 workers (3.9 a second).
- The same slice in a second folder, killed after 70 seconds (96 fights on file), started again without options: it said "going on
  from an earlier start: 96 fights on file, 512 to go", kept the plan and finished. The new table and every fight are identical to
  the uninterrupted run.
- Report and apply (with `--merge`) on a scratch copy of the repo: the slice's 19 pairs went into the table, build.py ran (stamp
  58b34b81 there), and the game started with it: game-sim check 2/2 games finished, 0 page errors. Nothing of the slice is committed.
- Without Windows: the .cmd could not be run. It has CRLF line ends; the steps it runs (installing planck into
  `rebalance-results\lib` and finding it with NODE_PATH, the two node commands) were run the same way on Linux.
- No engine change: stock-fight fingerprint 470f6923 and sync check 89a95280 unchanged.

First look at the slice (32 fights a pair, so rough): Pogo fell most against these five (65% → 45% vs the field), Thwacker rose
(46% → 56%), Thwacker vs Pogo flipped (35% → 75%). Read it as "what to watch for in the real run", not as results.

## Tune after the first run (T81, 30 Nov 2026)

Kev: "1 and 2 yes" to (1) bring the five level 4 robots that dropped back up, (2) Grandmaster and Pincher down a bit, Gyro up
against its own level. Next gen is on in the game, so the tuning is for fights with parts that fly off (shapes follow, wear on).
Only next-gen levers: with the switch off every fight is as before (fingerprint 470f6923, sync 89a95280).

Tool: `node tools/damage-lab/tune-ng.js field <robots> [--set=...] [--opt=keep|noshapes|noown|ngoff]` (each robot against the 32
others, 8 fights each, sides swapped: 256 fights a robot; `--set` changes a FLYOFF / NG_BODY number for the run only).

### Why they moved (build box, 256 fights a robot per line, ± about 6 points; paired changes ± 3-7)

| robot | as in the game | piece never comes off | its own old shape | next gen off | what it says |
|---|---|---|---|---|---|
| Pogo (L4) | 66.0 | 76.2 (+10.2 ± 4.3) | 70.3 (+4.3) | 75.8 | the casing comes off in 56% of fights and takes its only weapon; the cross shape's feet (18% HP) cost a few points |
| Bricklayer (L4) | 60.2 | 73.4 (+13.3 ± 4.4) | 64.5 (+4.3) | 73.8 | the brick stack (its weapon) topples in 37%; the wide shape costs a few points |
| Trebuchet (L4) | 68.0 | 71.9 (+3.9 ± 3.4) | 75.4 (+7.4 ± 6.4) | 76.2 | mostly its long wedge shape, a little the arm |
| Railgun (L4) | 69.1 | 69.1 (+0.0) | 80.9 (+11.7 ± 6.2) | 75.4 | its long narrow carriage (1.2 x 0.78): flanked by Scythe, Gaucho, Wrecker, Mauler |
| Orbiter (L4) | 73.0 | 77.3 (+4.3 ± 4.0) | 72.7 (-0.4) | 80.1 | the rotor lock (off in 57%) |
| Grandmaster (L3) | 77.7 | 77.7 (+0.0) | 76.2 (-1.6) | 63.0 | neither its hat nor its oval: the field around it got weaker (it tears pieces off others and beats the level 4 robots that drop theirs) |
| Pincher (L2) | 55.9 | 56.6 (+0.8) | 53.1 (-2.7) | 44.1 | the same: its own piece and H shape add little; the field got weaker against it |
| Gyro (L2) | 52.0, own level 19 | 60.5, own level 31 | 53.1, own level 9 | 60.5, own level 28 | the shell comes off too early against its own level: Yoyo 98% of fights (wins 29%, 75% with the shell kept), Pincher 100% (4% / 21%), Angler 90% (10% / 23%); Whaler beats it either way (6%) |

### What changed, and the numbers (build box; "before" = main at d703926, "after" = this branch, the same 256 fights a robot: each against the 32 others, 8 fights each, sides swapped; ± = 95%)

| robot | what changed (next gen only) | why | vs the field before → after | piece off before → after |
|---|---|---|---|---|
| Pogo (L4) | casing pool 70 → 170; feet 18% → 35% of the chassis's HP | the casing is its only weapon; the soft feet were torn off in 44% of fights | 66.0 → **75.4 ± 5.3** (paired +9.4 ± 5.1) | 56% → 25% |
| Bricklayer (L4) | brick stack pool 75 → 115; shape 0.8 x 1.25 → 0.88 x 1.14 | the stack is its only weapon | 60.2 → **73.8 ± 5.4** (+13.7 ± 6.7) | 37% → 22% |
| Trebuchet (L4) | arm pool 85 → 110; shape 1.06 x 0.95 → 1 x 1 (the wedge outline stays) | mostly its stretched shape | 68.0 → **75.8 ± 5.2** (+7.8 ± 6.2) | 50% → 34% |
| Railgun (L4) | shape 1.2 x 0.78 → 1.0 x 0.96 (still the long straight outline with the back corners cut) | its long narrow carriage got flanked (Scythe, Gaucho, Wrecker, Mauler) | 69.1 → **72.3 ± 5.5** (+3.1 ± 6.9) | 32% → 33% |
| Orbiter (L4) | rotor lock pool 60 → 140 | the lock (off in 57%) cost it 4 points | 73.0 → **76.2 ± 5.2** (+3.1 ± 4.5) | 57% → 16% |
| Grandmaster (L3) | next-gen power dial ngK 0.88 (HP and damage x 0.88, only with next gen on) | neither its hat nor its oval made it strong (piece kept: +0.0; old shape: -1.6); the field got weaker around it, so the only fair lever is its power, and only with next gen on | 77.7 → **65.6 ± 5.8** (-12.1 ± 6.3); a level up 50 → 31% (64 fights) | 33% → 47% |
| Pincher (L2) | next-gen power dial ngK 0.93 | the same story (piece kept: +0.8; old shape: -2.7) | 55.9 → **51.2 ± 6.1** (-4.7 ± 5.6); a level up 60 → 52% (48 fights, ± 14) | 59% → 66% |
| Gyro (L2) | the shell's pool counts a saw bite (Yoyo) or a squeeze (Pincher) at 0.35 of a blow (grindK) | the shell came off in 98-100% of fights against Yoyo and Pincher, about 26-37 s in; with it kept Gyro won 75% / 21% there instead of 29% / 4% | 52.0 → **55.1 ± 6.1**; own level (4 pairs x 96) **27.3 ± 4.5** (was 18.8 on 32; Yoyo 29 → 66, Pincher 4 → 34, Angler 10 → 6, Whaler 6 → 3) | 61% → 59% (Yoyo 98 → 57%) |

Tried and dropped for Gyro: a bigger shell pool (200: own level 22%, field 61; 220 with ngK 0.95: 19% / 54; 260 with 0.92: 17% / 56):
it made Gyro stronger against everyone, not against its own level. Angler and Whaler beat Gyro whether its shell is on or not
(Angler 23-25%, Whaler 3-6% with next gen off too): that is the hook and the harpoon against a shell spinner, not next gen.

**Level 3 → 4** (every level 3 robot against every level 4 robot, 42 fights a pair, sides swapped: 2,016 fights): level 4 wins
**64.6% ± 2.1** (Kev's run: 56% ± 1, before next gen 63% ± 3). Each level 4 robot against level 3: Orbiter 80, Jukebox 71, Pogo 71,
Trebuchet 65, Rotisserie 62, Lodestone 57, Bricklayer 55, Railgun 55. Level 3 against level 4: Hydra 50, Slingshot 42, Tarantula 36,
Scavenger 35, Grandmaster 26, Gaucho 24.

**Honest limits.** 256 fights a robot is good to about ± 6 points; Kev's full re-run of `tools\rebalance.cmd` (about 2.5 h on his
PC) is the final word and should follow this merge. Until then the bookie's matchup table (`matrix-data.json` / `src2/matrix.js`,
not touched by hand) is a little stale for these eight robots. With next gen off nothing changed: fingerprint 470f6923, sync
89a95280. Railgun is at the low end (72.3; its fully old shape measured 80.9 ± 4.8, so the next step, if Kev's run shows it low,
is its last bit of stretch).

## Yoyo (T83, 2 Dec 2026)

Kev's second full run (`rebalance/kev-2026-12-02`, 384 fights a pair) showed one robot out of order: Yoyo (L2) won 39% against the
field, 36% against its own level and 24% a level up, below the level 1 average. Kev: "OK JUST GO AHEAD FINISH UP FOR THE GAME FRIDAY".

### Why (build box, `tune-ng.js field Yoyo`, 256 fights a robot, each against the 32 others, sides swapped; ± about 6)

| variant | vs the field | own level (32) | a level up (48) | winch cover off | paired change |
|---|---|---|---|---|---|
| as in the game | 42.2 | 25 | 29 | 52% | - |
| the winch cover never comes off | 45.7 | 22 | 40 | 0% | +3.5 ± 4.0 |
| its old (square) shape | 35.5 | 34 | 21 | 59% | -6.6 ± 6.7 |
| next gen off (the old game) | 42.2 | 28 | 23 | - | +0.0 ± 7.1 |

So neither its piece (+3.5) nor its drum shape (the drum helps it: the old shape is 6.6 worse) is the cause: Yoyo was this weak
before next gen too (the 21 Nov table had it at 45%; T81 made Gyro's shell stand up to Yoyo's saw, so Gyro went from 23% to 60%
against it). The fair lever is its power, and only with next gen on: the same next-gen-only power dial Grandmaster and Pincher got
(`NG_BODY.Yoyo.ngK`, HP and damage x ngK, only with the switch on).

### What changed (next gen only): `NG_BODY.Yoyo.ngK = 1.12`

Build box, the same seeds before and after (95% ranges):

| | before | ngK 1.12 | fights |
|---|---|---|---|
| vs the field (each of the 32 others, 16 fights each) | 41.2 ± 4.3 | **45.3 ± 4.3** (paired +4.1 ± 4.8) | 512 |
| vs its own level (Angler, Gyro, Pincher, Whaler, 96 each) | 32.3 ± 4.7 | **48.4 ± 5.0** (paired +16.1 ± 6.2) | 384 |
| Angler / Gyro / Pincher / Whaler | 15 / 35 / 50 / 29 | 34 / 64 / 60 / 35 | 96 each |
| a level up (subset of the field run) | 27 | 35 | 96 |
| winch cover off | 54% | 58% | |

Tried: ngK 1.10 (field 45.7, +4.5), 1.15 (52.1, +10.9; own level 56 on 64 fights), 1.25 (54.3, +13.1), 1.10 with a bigger winch
cover pool 120 (46.5 on 256). 1.12 is the smallest step that reaches the targets (about 45-50 vs the field, 42+ vs its own level);
1.15 would be the next step if Kev's next full run still shows Yoyo low. With next gen off nothing changed: fingerprint 470f6923,
sync 89a95280. The winch cover still comes off (about half the fights) and is drawn as before.

### Yoyo's pairs in the matchup table, re-measured (T83 slice)

`node tools/damage-lab/rebalance.js --with=Yoyo --fights=192 --workers=2` (new option `--with`: only the pairs that include these
robots, with the full run's seeds), then `rebalance-apply.js <folder> --merge` (a `--with` run is refused without `--merge`, so it
can never replace the whole table). 48 pairs (open floor 32, saws / killbox / cage / ice 4 each), **192 fights a pair (9,216
fights, 1 h 32 min here)**, not 384: the build box was shared with other jobs and 384 would not have fitted the day; a pair is good
to about ±7 points (95%, a 50-50 pair), Yoyo's robot numbers to ±1-4. Results kept in `tools/damage-lab/rebalance/t83-yoyo-2026-12-02/`.
Every other pair of the table is Kev's run of 2 Dec, unchanged. Files stamp after the merge: c6bb566e.

| Yoyo, open floor | Kev's run (ngK 1) | now (ngK 1.12) | fights |
|---|---|---|---|
| vs the field | 39 | **46.9 ± 1.2** | 6,144 |
| vs its own level | 36 | **47.1 ± 3.5** (Angler 30 → 39, Gyro 40 → 64, Pincher 51 → 59, Whaler 22 → 27) | 768 |
| a level up | 24 | 32.6 ± 2.7 | 1,152 |
| vs level 0 / 1 / 4 | 73 / 47 / 10 | 81 / 54 / 15 | |

Against its own level in the arenas: saws 31 → 41, killbox 26 → 34, cage 38 → 52, ice 30 → 46 (768 fights each, ± 3.5).
Yoyo now sits inside level 2 (the others: 52-57) and above the level 1 average (41). Side effect: Gyro's one good matchup at its own
level was Yoyo (Gyro 60% in Kev's run); it is now 36%, so Gyro's own-level number drops from 25% to about 19%.

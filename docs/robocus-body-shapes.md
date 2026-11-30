# ROBOCUS next gen: different body shapes (T75: the first eight; T78a: thirteen more; T78b: the last twelve, 30 Nov 2026)

Kev: "perhaps also try to change the current robots slightly by changing their shapes, some L shape, some rectangular, narrow, wide etc
etc, to have more differentation". Branch `claude/body-shapes` (from `claude/damage-levels`, for `nextgen`; **not for `main`**).

**Next gen only.** The shapes are used in fights with the next-gen switch on (the fight option `flyoff`, or `shapes` on its own). With
it off, everything is as before: stock-fight fingerprint 470f6923, sync check 89a95280, and the eight robots' own switch-off fights
(64) bit-identical to `nextgen`. With the switch on but `shapes: false`, 120 fights are bit-identical to `nextgen` too.

## The eight

Same total weight, about the same size, the same weapon. The shape is real in the fight: the collision outline, where the weight
sits, where the wheels and armour plates are.

| Robot | Shape | Why this robot | Its soft spot |
|---|---|---|---|
| Thumper | square | the reference: unchanged | - |
| Bricklayer | wide (0.88 x as long, 1.14 x as wide; T81, was 0.8 x 1.25) | a dozer: a broad blade and a broad base under the crane | its long flanks (where its damage shows first) |
| Hornet | narrow / long (1.22 x as long, 0.8 x as wide), its wedge nose kept | a dart behind the spear | the long tail end |
| Vertigo | wedge | a wedge nose round the vertical disc | the thin nose |
| Thwacker | round | it spins its tail: a round shell has nothing to catch | the back, by the tail root |
| Snapjaw | L: a full-width front with the jaws, one arm running back along the left side | the jaws need the full front; the rear corner is open | the **Hook arm** (a real hull piece with its own, lower hit points: it can be torn off) |
| Buzzkill | T: a wide crossbar under the spinning bar, a thin tail behind | the bar needs a wide, stiff front | the **Tail** (a hull piece, can be torn off) |
| Angler | fork (U) open at the back | it trawls hooked robots behind it | the two **Prongs** (hull pieces, can be torn off) |

How it is built (`tools/damage-lab/engine.js`, `NG_BODY`): wide and narrow stretch the hull; wedge and round use the hull outlines the
engine already had; L, T and fork are a chassis piece (convex) plus extra hull pieces: Body-zone parts on the same body with a share of
the weight by area and fewer hit points than the chassis (32% of its hit points; Buzzkill's tail 50%, after tuning). Wheels sit against the
hull where it is (the T's rear wheels tuck in beside the tail), side plates cover the stretch where that side is widest, the rear plate
the hull's back end (the fork has none: its weight went into the prongs), the top plate sits on the chassis piece, and the robot's
insides that were where the hull is now open moved into the chassis piece. A soft spot is where the damage levels (T74) show first: the
corner by it crumples first, the torn panel opens there, and a hull piece shows its own damage (it can be worse than its zone).

Drawing: `src2/view.js` (hull pieces in the robot's own colour with a frame and bolts; armour struts stay on their plate). Portraits:
the game's (next-gen) and the lab's pictures use the new shapes; `src2/repair.js` builds the garage's robot with them (`Repair2.OPT.shapes`,
set by the game from `BAL.flyoff`).

## Numbers (switch on, open floor, the tuned lineup)

Each reshaped robot against all 32 others, 8 seeds each, sides swapped every other seed: **256 fights with its old shape and the same 256
with the new one** (paired: same opponent, seed, sides; `node tools/damage-lab/shapes-ng.js all 8` and `report`). The other reshaped
robots have their new shape in the "after" fights too. ± is the 95% range.

| Robot | Shape | Win vs the field before | after | change | Fight length before / after | Flipped (times a fight) | Pinned on a wall (s a fight) | Counted out | Hull piece torn off |
|---|---|---|---|---|---|---|---|---|---|
| Bricklayer | wide | 62.9% ± 5.9 | 60.2% ± 6.0 | -2.7 ± 7.1 | 69.9 / 64.6 s | 1.12 / 1.24 | 0.6 / 0.2 | 8.2% / 9.8% | - |
| Hornet | narrow | 19.5% ± 4.9 | 18.4% ± 4.7 | -1.2 ± 6.1 | 53.3 / 62.0 s | 0.88 / 1.12 | 1.5 / 3.3 | 39.8% / 40.6% | - |
| Vertigo | wedge | 42.2% ± 6.0 | 42.2% ± 6.0 | +0.0 ± 6.6 | 65.1 / 60.5 s | 1.59 / 1.60 | 1.3 / 1.5 | 19.5% / 26.6% | - |
| Thwacker | round | 48.0% ± 6.1 | 43.4% ± 6.1 | -4.7 ± 7.0 | 83.5 / 83.1 s | 1.63 / 1.48 | 3.0 / 3.5 | 18.0% / 21.1% | - |
| Snapjaw | L | 25.0% ± 5.3 | 25.4% ± 5.3 | +0.4 ± 5.7 | 55.5 / 58.2 s | 0.92 / 0.86 | 3.4 / 4.3 | 35.9% / 38.7% | 36% of fights |
| Buzzkill | T (tuned) | 36.3% ± 5.9 | 33.6% ± 5.8 | -2.7 ± 6.5 | 76.6 / 76.8 s | 1.01 / 1.04 | 3.8 / 3.7 | 37.5% / 42.2% | 35% of fights |
| Angler | fork | 62.5% ± 5.9 | 59.0% ± 6.0 | -3.5 ± 5.2 | 62.0 / 62.2 s | 0.81 / 0.82 | 1.9 / 2.1 | 15.6% / 14.1% | 24% of fights |

Thumper (the square reference) does not change itself; it only meets reshaped robots.

**Tuning.** Buzzkill's first T (tail 0.76 of the hull's half width, tail hit points 32% of the chassis's) moved **-8.2 ± 6.8**, and it was
counted out much more often (37.5% -> 53.5%): with the rear wheels tucked in by a thin tail it got stuck and lost its tail (42% of fights).
Tuned the shape only (not the weapon): a slightly wider tail (1.0 of the half width), a slightly narrower crossbar (1.1 instead of 1.12),
tail hit points 50%: **-2.7 ± 6.5**, counted out 42%. No other robot moved more than 5 points, so no other shape was tuned. (The other six
robots' rows come from the run with the first T; each meets Buzzkill in 8 of its 256 fights.)

What changed in how they fight (one line each):
- Bricklayer (wide): fights are 5 s shorter; it is pinned on walls less (0.6 -> 0.2 s) but KO'd a bit more (21 -> 26%): a broad target.
- Hornet (narrow): fights 9 s longer, flipped a bit more and pinned on walls twice as long (a long thin body turns badly in a corner).
- Vertigo (wedge): the same wins; counted out more often (20 -> 27%): the nose deflects hits, the narrower front gets it stuck more.
- Thwacker (round): flipped a little less, but loses about 5 points: the round shell gives less to push with.
- Snapjaw (L): the same wins; loses its hook arm in about a third of fights, which costs little.
- Buzzkill (T, tuned): about 3 points down; loses its tail in a third of fights; a bit more often counted out.
- Angler (fork): about 3.5 points down; loses a prong in a quarter of fights; the rest the same.

The rest of the field, most moved (each opponent's change in its 56 fights against the seven reshaped robots, first T; whole field = x 7/32):
Mauler +12.5 ± 16.6 (whole field +2.7), Pincher -12.5 ± 13.3 (-2.7), Rotisserie +12.5 ± 12.3 (+2.7). All within noise; at most about 3
points against the whole field.

## Checks

- Switch off: stock-fight fingerprint 470f6923, sync check 89a95280 (unchanged); the eight robots' own switch-off fights (64, each of them
  against the field) bit-identical to `nextgen`.
- Switch on with `shapes: false`: 120 fights bit-identical to `nextgen` (so "before" above is the old robot).
- `game-sim` check: 2 of 2 games, 0 page errors. `mp-test` (`node tools/mp-test.js 3 5 27`, 3 clients): OK, desyncs 0 on all three, 8 fights checked, 3.3 min.
- Pictures: `/home/claude/out/t75-shapes-before-after.png` (old and new portrait), `t75-fight-<robot>.png` (all eight in a fight),
  `t75-levels-Snapjaw.png`, `-Buzzkill.png`, `-Angler.png` (the damage levels on the new shapes)
  (`node tools/levels-shots.js /home/claude/out shapes|shapefights`, `TAG=t75 node tools/levels-shots.js /home/claude/out robots Snapjaw,Buzzkill,Angler`).

## T78a: thirteen more robots (30 Nov 2026, in the real game)

Kev: "start new body shape for 25, don't change rules page". Branch `claude/t78a` (from `main`). Next gen is in the game, so these shapes are
in the game too (the game page passes `flyoff`); the engine's own default stays off. Same rules as the first eight: same weight, about the same
size, the same weapon, real in the fight (collision outline, where the weight, the wheels or tracks and the plates sit). Asked for more variety
than the proposal's nine round ones: eleven new outlines.

| Robot | Shape | Why this robot | Its soft spot |
|---|---|---|---|
| Forklift | stepped: a broad fork deck (1.06 x as wide), the counterweight on a narrower step behind (0.85 x) | a forklift: the forks need a broad deck, the counterweight sits behind; the rear wheels sit in the steps | the **Rear deck** (a hull piece, 45% of the chassis's hit points, can be torn off; hits on it wear the counterweight as hits on the back did) |
| Mincer | U open at the front | a grinder on the tip of each prong: robots are pulled into the gap and ground from both sides | the two **Prongs** (40%, can be torn off) |
| Popcorn | hexagon: a flat front, the flanks angled back from a point in the middle | the flipper needs a flat front edge; side hits glance off | the side points |
| Scythe | lopsided (asymmetric): one strong right shoulder, the left front corner cut away | the blade folds into the cut and sweeps out of it | the cut corner |
| Wrecker | cross (plus): a long spine and two short side arms | the flail swings over it all; the wheels sit in the four corners | the **Left / Right arm** (40%, can be torn off) |
| Blacksmith | anvil (trapezoid): a broad face at the front, narrowing to the forge at the back | the tongs clamp robots against an anvil face; the face overhangs its tracks | the narrow back by the forge |
| Corkscrew | bullet: 1.12 x as long, 0.88 x as wide, the tail drawn in | a long ram body behind the drill | the drawn-in tail |
| Mauler | diamond: pointed at both ends, between its tracks | rams glance off the points; the flail spins over it | the back point |
| Gyro | round inside the shell (**small change**) | the shell was round already and is the same size; only the body under it is round now (seen when the shell flies off) | the back |
| Pincher | H: two rails and a bridge, a notch in front and a deeper one behind | the clapper arms on the horn tips clap robots into the notch | the **Horns** and **Heels** (4 pieces, 22% each, can be torn off) |
| Whaler | boat: a pointed bow, a flat stern (1.12 x as long, 0.88 x as wide) | a whaling boat with the harpoon in the bow | the stern quarter |
| Yoyo | drum: short and wide (0.88 x as long, 1.14 x as wide), round | a drum like the yo-yo it throws | the flanks |
| Gaucho | arrow: a slim body with a pointed nose, two short wings at the back with the rear wheels | the nose saw on the point, the bolas thrown from a stable back | the **Left / Right wing** (40%, can be torn off) |

How it is built: `NG_BODY` entries with `exact: true` (`tools/damage-lab/engine.js`). The eight first shapes keep their own rules (their fights
did not change). With `exact`, the wheels or tracks sit against the hull where it really is (the width at that point, not the widest point), the
side plates run along the stretch where that side is near its widest (`plateK`, default 85%) **and along all the wheels** (so the wheels stay
shielded, as before), close outside the wheels; the front and rear plates are as wide as the nose and the back are; the top plate is the chassis
outline shrunk. Hull pieces (prongs, arms, horns, heels, wings, rear deck) are Body parts with their own lower hit points, as on Snapjaw, Buzzkill,
Angler. Hits on Mincer's prongs, Pincher's horns and Gaucho's wings feed their breakaway piece as hits on the chassis there did.

Every breakaway piece still works and is drawn on the new body: it comes off in 33-70% of the fights below (table), and the robots without
their piece were drawn on the new bodies and looked at (`GONE=1 TAG=... node tools/levels-shots.js <dir> shapesB`: the engine where the
counterweight was, the bare spindle, the bare flipper, the pole, the chain end, the open forge, the smooth bar, the whip, the bare flywheel, the
broken gear, the split hull, the slack winch, the empty turret ring); Popcorn's and Corkscrew's came off in their fight pictures.

### Numbers (switch on, open floor, the tuned lineup)

Each reshaped robot against all 32 others, 8 seeds, sides swapped every other seed: **256 fights with its old shape, the same 256 with the new
one** (paired). "Before" = the game as it is on `main` (the first eight reshaped, these thirteen not), "after" = these thirteen reshaped too
(`BATCH=Forklift,...,Gaucho node tools/damage-lab/shapes-ng.js all 8 0/2` and `1/2`, then `report`). ± is the 95% range. Counted out, KO'd,
piece off and body torn open are shares of the 256 fights.

| Robot | Shape | Win before | after | change | Counted out before / after | Soft-spot piece torn off | Breakaway piece off before / after | Body torn open before / after |
|---|---|---|---|---|---|---|---|---|
| Forklift | stepped | 23.8% ± 5.2 | 23.8% ± 5.2 | +0.0 ± 5.6 | 25.4% / 23.8% | 37% | 46% / 52% | 56% / 47% |
| Mincer | U front | 20.7% ± 5.0 | 25.0% ± 5.3 | +4.3 ± 6.3 | 22.7% / 28.9% | 61% | 67% / 70% | 58% / 38% |
| Popcorn | hexagon | 22.7% ± 5.1 | 23.4% ± 5.2 | +0.8 ± 5.4 | 23.8% / 28.5% | - | 63% / 63% | 56% / 43% |
| Scythe | asymmetric | 27.7% ± 5.5 | 26.2% ± 5.4 | -1.6 ± 6.0 | 27.3% / 30.9% | - | 56% / 56% | 53% / 47% |
| Wrecker | cross | 29.3% ± 5.6 | 27.7% ± 5.5 | -1.6 ± 6.6 | 24.2% / 33.6% | 35% | 49% / 48% | 46% / 31% |
| Blacksmith | anvil | 42.2% ± 6.0 | 49.6% ± 6.1 | +7.4 ± 6.0 | 26.6% / 25.8% | - | 42% / 43% | 30% / 27% |
| Corkscrew | bullet | 33.6% ± 5.8 | 32.4% ± 5.7 | -1.2 ± 5.7 | 31.3% / 32.0% | - | 58% / 63% | 45% / 42% |
| Mauler | diamond | 37.1% ± 5.9 | 38.3% ± 6.0 | +1.2 ± 6.5 | 29.7% / 34.4% | - | 43% / 46% | 21% / 18% |
| Gyro | round inside | 50.0% ± 6.1 | 50.8% ± 6.1 | +0.8 ± 6.2 | 36.7% / 37.5% | - | 63% / 61% | 13% / 8% |
| Pincher | H | 46.9% ± 6.1 | 52.3% ± 6.1 | +5.5 ± 6.3 | 17.2% / 14.1% | 58% (any of 4) | 48% / 59% | 26% / 17% |
| Whaler | boat | 55.9% ± 6.1 | 53.1% ± 6.1 | -2.7 ± 6.3 | 19.9% / 27.3% | - | 41% / 33% | 22% / 20% |
| Yoyo | drum | 42.6% ± 6.1 | 39.5% ± 6.0 | -3.1 ± 6.9 | 22.7% / 26.2% | - | 59% / 57% | 24% / 24% |
| Gaucho | arrow (tuned) | 59.0% ± 6.0 | 59.4% ± 6.0 | +0.4 ± 7.5 | 20.7% / 20.3% | 10% | 40% / 40% | 17% / 11% |

"Soft-spot piece torn off": only shapes with hull pieces have one; on the others the soft spot is where the damage shows first (the corner
there crumples first, the torn panel opens there). "Body torn open" goes down for most: the hull pieces and the plates now along the wheels take
hits the chassis took before.

**Tuning (the shape, never the weapon).** First run (6656 fights): Gaucho **-18.8 ± 7.0** (counted out 21% -> 38%), Pincher **+10.2 ± 6.4**,
Scythe -7.4, Blacksmith +7.4. Why Gaucho fell: the side plates only covered the stretch where the hull is widest (the wings), so the front
wheels beside the slim nose had no plate and were shot off (the robot was then counted out, crippled). Fixes: side plates now run along all the
wheels on every `exact` shape (this also brought Scythe from -7.4 to -1.6, Popcorn from -4.3 to +0.8, Yoyo from -5.9 to -3.1); Gaucho's body
less slim (0.84 of the half width, wings 1.12, was 0.56 / 1.16): -18.8 -> +0.4; Pincher's four hull pieces 22% of the chassis's hit points each
(was 40%: together they added 160% hit points): +10.2 -> +5.5; Scythe's cut a bit smaller. Blacksmith (+7.4) was left: inside the 8 points.
The table above is the second full run (6656 fights) with all of that.

What changed in how they fight (one line each):
- Forklift (stepped): the same; loses its rear deck in a third of fights, and its counterweight a little more often (46 -> 52%).
- Mincer (U): +4: fights 8 s longer; the prongs come off in 60% of fights, but the chassis is torn open far less often (58 -> 38%).
- Popcorn (hexagon): the same wins; counted out a little more (24 -> 29%).
- Scythe (asymmetric): about the same; flipped a bit less.
- Wrecker (cross): about the same; counted out more (24 -> 34%) and pinned on walls longer (4.9 -> 6.4 s): the arms catch on walls.
- Blacksmith (anvil): +7: the broad face covers its tracks at the front; fewer KOs (52 -> 47%).
- Corkscrew (bullet): the same; fights 5 s longer.
- Mauler (diamond): the same; pinned on walls longer (2.6 -> 3.9 s).
- Gyro (round inside): the same (as expected: the shell is unchanged).
- Pincher (H): +5.5: the horns and heels soak hits (KO'd 39 -> 30%); its timing gear comes off more often (48 -> 59%).
- Whaler (boat): -3: flipped less (1.33 -> 1.12 a fight) but counted out more (20 -> 27%): the pointed bow gives less to push with.
- Yoyo (drum): -3: flipped less, counted out a bit more.
- Gaucho (arrow, tuned): the same; loses a wing in 10% of fights.

The rest of the field, most moved (each opponent's change in its 104 fights against these thirteen; whole field = x 104/256): Tarantula
-13.5 ± 8.9 (whole field -5.5), Buzzkill +9.6 ± 11.8 (+3.9), Snapjaw -7.7 ± 9.9 (-3.1). Tarantula is the one to watch in the balance
re-measure (T79).

### Checks (T78a)

- Switch off (the engine's default): stock-fight fingerprint 470f6923, sync check TOTAL CODE 89a95280, and the thirteen robots' own switch-off
  fights (416, each against all 32, `tools/damage-lab/shapes-off-check.js`) bit-identical to `main`. (Compare a copy of each engine: lineup.js
  loads `./engine.js` too, and a process with two engines gives other fights than one with one, so both runs must load two.)
- `game-sim` check and `mp-test`: see PROGRESS.md (30 Nov, T78a).
- Pictures (`TAG=t78a node tools/levels-shots.js /home/claude/out shapesB|allshapes|fightsB`): `/home/claude/out/t78a-shapes-before-after.png`
  (the thirteen, old and new; Gyro with its shell off, else nothing would show), `t78a-all-shapes.png` (all 21 reshaped robots and Thumper),
  `t78a-fight-<robot>.png` (each in a fight).

## T78b: the last twelve robots (30 Nov 2026, in the real game)

Kev: "start new body shape for 25, don't change rules page". Branch `claude/t78b` (from `main`). Same rules as before: same weight, about the
same size (outline area within about 15% of the old one), the same weapon, real in the fight (collision outline, where the weight, the wheels
or tracks and the plates sit), engine default off. All twelve use the `exact` rules of T78a from the start (side plates along all the wheels).
Started from the proposal; changed: Grandmaster an oval (the disc was too strong, see tuning), Orbiter's notches made real (four small rim
lobes), Tarantula's hexagon has a narrow back so it differs from Popcorn's.

| Robot | Shape | Why this robot | Its soft spot |
|---|---|---|---|
| Grandmaster | oval (round, smooth; tuned from a disc; T81: next-gen power dial ngK 0.88) | its carousel of tools runs round the rim | the back, by the carousel drive |
| Orbiter | coin with a notch in each flank | a top; its two blades dock in the notches | the four **Rim lobes** (12% of the chassis's hit points each, can be torn off) |
| Hydra | wide and low (0.88 x as long, 1.14 x as wide), big chamfers | a broad turret base on its tracks; the arm and the side heads swing over it | the back chamfer |
| Lodestone | horseshoe: round at the back, two poles at the front either side of the drum | a horseshoe magnet | the two **Poles** (35%, can be torn off) |
| Scavenger | L: the long arm down its right side (Snapjaw's is on the left), the hopper on the arm | the intake needs the full-width front; the hopper rides on the arm | the **Hopper arm** (40%, can be torn off) |
| Slingshot | narrow coffin (1.08 x as long, 0.92 x as wide), tapered at both ends | it flings itself prow first like a dart | the tapered tail |
| Railgun | narrow, long and straight (T81: 1.0 x as long, 0.96 x as wide, was 1.2 x 0.78: the long carriage got flanked), square nose, back corners cut | a long carriage for the rails | the cut back corner |
| Tarantula | hexagon across (0.88 x as long, 1.14 x as wide): widest at the middle legs, a narrow back | a spider's body between six legs (Popcorn's hexagon is even front to back) | the narrow back |
| Jukebox | arch: a box with a round front | a jukebox | the back corner |
| Pogo | cross with four short equal feet (T81: each foot 35% of the chassis's HP, was 18%); the wheels sit in the notches between them | it lands on its feet whichever way it comes down (Wrecker's cross has a long spine) | the four **Feet** (18%, can be torn off) |
| Rotisserie | H with a notch in front (tuned: shallower) and a shallow one behind | the pincers on the horn tips pull robots into the notch, over the flame | the **Spit horns** and **Heels** (22% each, can be torn off) |
| Trebuchet | long wedge (T81: 1 x 1, was 1.06 long, 0.95 wide): full width to the middle, then narrowing to the nose | the scoops slide under | the nose shoulder |

New in the engine (`tools/damage-lab/engine.js`, `NG_BODY`, all next-gen only): `plateSplit` (Scavenger): where a wheel sits tucked into the
open corner of an L, that side gets two plates, each close outside its own wheels ("Left armour" and "Left armour (corner)", the side plate's
weight and hit points shared by length), so the plate does not cover the open corner and the tucked wheel is still shielded. `hopper`: where
Scavenger's hopper is drawn (on its arm; `src2/view.js`). Breakaway feeds: hits on Lodestone's poles, Scavenger's arm, Orbiter's lobes, Pogo's
feet, Rotisserie's horns and heels count as chassis hits there (before, as armour). Hull pieces are named so they never start with
Left/Right/Front/Rear (the engine finds a side's plate by that word).

Every breakaway piece still works and is drawn on the new body: it comes off in 35-62% of the fights below, and all 33 robots were drawn without
their piece on the new bodies and looked at (`t78b-all-gone.png`): Hydra's two side-head stumps sit on the new front corners, Tarantula's leg
stumps on the hexagon's sides, Pogo's burst casing on the cross, Scavenger's broken hopper on its arm.

### Numbers (switch on, open floor, the tuned lineup)

Same method as T78a: each robot against all 32 others, 8 seeds, sides swapped every other seed, **256 fights with its old shape and the same
256 with the new one** (paired; "before" = `main` as it is, the 21 shapes in, these twelve not; `BATCH=Grandmaster,...,Trebuchet node
tools/damage-lab/shapes-ng.js all 8 0/2` and `1/2`, then `report`). Second full run, after tuning (6144 fights); Slingshot's row is its own
256 after-fights with its tuned shape (the others meet Slingshot in 8 of their 256 fights). ± is the 95% range.

| Robot | Shape | Win before | after | change | Counted out before / after | Soft-spot piece torn off | Breakaway piece off before / after | Body torn open before / after |
|---|---|---|---|---|---|---|---|---|
| Grandmaster | oval | 71.9% ± 5.5 | 72.7% ± 5.5 | +0.8 ± 6.6 | 11.7% / 9.4% | - | 41% / 41% | 8% / 7% |
| Hydra | wide | 62.5% ± 5.9 | 60.2% ± 6.0 | -2.3 ± 6.3 | 18.4% / 23.0% | - | 62% / 55% | 25% / 17% |
| Scavenger | L (tuned) | 69.5% ± 5.6 | 62.5% ± 5.9 | -7.0 ± 6.5 | 17.6% / 16.8% | 9% | 41% / 48% | 12% / 8% |
| Slingshot | coffin (tuned) | 60.5% ± 6.0 | 57.8% ± 6.1 | -2.7 ± 6.5 | 11.3% / 12.9% | - | 50% / 57% | 9% / 9% |
| Tarantula | hexagon across | 66.4% ± 5.8 | 60.2% ± 6.0 | -6.3 ± 6.4 | 9.4% / 15.2% | - | 68% / 62% | 22% / 25% |
| Jukebox | arch | 77.7% ± 5.1 | 75.8% ± 5.2 | -2.0 ± 6.5 | 8.2% / 11.7% | - | 36% / 35% | 12% / 12% |
| Lodestone | horseshoe | 73.8% ± 5.4 | 72.3% ± 5.5 | -1.6 ± 5.7 | 10.9% / 14.8% | 26% | 48% / 52% | 19% / 11% |
| Orbiter | notched coin | 78.5% ± 5.0 | 76.2% ± 5.2 | -2.3 ± 6.6 | 11.7% / 13.3% | 24% (any of 4) | 41% / 50% | 8% / 6% |
| Pogo | cross | 68.8% ± 5.7 | 63.3% ± 5.9 | -5.5 ± 5.8 | 13.3% / 12.9% | 47% (any of 4) | 52% / 52% | 23% / 20% |
| Railgun | long straight | 73.8% ± 5.4 | 72.7% ± 5.5 | -1.2 ± 6.6 | 14.8% / 16.0% | - | 34% / 37% | 11% / 10% |
| Rotisserie | H (tuned) | 71.1% ± 5.6 | 75.4% ± 5.3 | +4.3 ± 6.4 | 9.4% / 7.4% | 43% (any of 4) | 32% / 41% | 18% / 10% |
| Trebuchet | long wedge (tuned) | 72.7% ± 5.5 | 71.9% ± 5.5 | -0.8 ± 5.7 | 11.3% / 12.5% | - | 55% / 46% | 17% / 16% |

**Tuning (the shape, never the weapon).** First full run (6144 fights): Trebuchet **-14.8 ± 6.5** (counted out 11% -> 27%: its wedge narrowed
from the middle, so the front wheels were tucked in; 1.12 long), Scavenger **-14.5 ± 7.0** (a long thin arm, a big open corner), Grandmaster
**+9.8 ± 6.1** (a true disc, 0.93 of its length across), Rotisserie **+9.0 ± 6.4** (a notch twice as deep), Slingshot -7.4 (-8.6 in the second
run). Each tried as 256 after-fights against the same "before" fights: Trebuchet full width to the middle, a 0.7 nose, 1.06 long: 0.0; Scavenger
a shorter, wider arm: -4.7 (a tougher arm did not help); Grandmaster an oval of its old size -0.8 (a bigger disc still +7.0); Rotisserie: cutting
the hull pieces' hit points did NOT help (12%: +10.2), a shallower notch did: +4.7; Slingshot 1.08 x 0.92 with a 0.85 nose: -2.7. Tarantula
(-6.3) was left as it is (inside the 8 points; not "fixed" by its shape).

What changed in how they fight (one line each):
- Grandmaster (oval): the same.
- Hydra (wide): fights 7 s shorter, flipped less (1.6 -> 1.3 a fight), counted out a bit more; its side heads come off less often (62 -> 55%).
- Scavenger (L): -7: loses its arm in 9% of fights; its hopper breaks more often (41 -> 48%): hits on the arm feed it.
- Slingshot (coffin): about the same; fights a few seconds longer (it is pinned on walls longer).
- Tarantula (spider): -6: counted out more (9 -> 15%), probably because the narrow back puts its rear legs closer in. Where it stands: -5.5 after batch A,
  -6.3 from its own shape now: together about 12 points below where it was before body shapes (66% -> about 60% against this field).
- Jukebox (arch): the same; flipped a bit more.
- Lodestone (horseshoe): the same; loses a pole in a quarter of fights; its body is torn open less (19 -> 11%: the poles take those hits).
- Orbiter (notched coin): the same; loses a rim lobe in a quarter of fights, its rotor lock a bit more often (41 -> 50%).
- Pogo (cross): -5.5: loses a foot in almost half of fights (small pieces, often hit).
- Railgun (long straight): the same; pinned on walls a bit longer.
- Rotisserie (H): +4: KO'd less (27 -> 20%): the horns and heels soak hits; its fuel tanks come off more (32 -> 41%).
- Trebuchet (long wedge): the same; its arm snaps less often (55 -> 46%).

The rest of the field, most moved (each opponent's change in its 96 fights against these twelve; whole field = x 96/256): Bricklayer
+14.6 ± 12.6 (whole field +5.5), Scythe +12.5 ± 7.8 (+4.7), Yoyo +10.4 ± 11.0 (+3.9).

### Checks (T78b)

- Switch off (the engine's default): stock-fight fingerprint 470f6923, sync check TOTAL CODE 89a95280, the twelve robots' own switch-off fights
  (384, each against all 32, `shapes-off-check.js`, two engine copies) bit-identical to `main`.
- `game-sim` check and `mp-test`: see PROGRESS.md (30 Nov, T78b).
- Pictures (`TAG=t78b node tools/levels-shots.js /home/claude/out shapesB|allshapes`, `GONE=1 ... allshapes`, `fightsB <robot:opponent:s,...>`):
  `/home/claude/out/t78b-shapes-before-after.png` (the twelve, old and new), `t78b-all-shapes.png` (all 33), `t78b-all-gone.png` (all 33 without
  their breakaway piece), `t78b-fight-<robot>.png` (each in a fight).

## All 33 body shapes (next gen, in the game)

No shape more than five times; robots with the same shape differ in proportions.

| Shape family | Robots |
|---|---|
| square | Thumper (the reference) |
| round (5) | Thwacker (round octagon), Gyro (round inside its shell), Yoyo (short wide drum), Grandmaster (long oval), Orbiter (coin with notched flanks) |
| narrow / long (3) | Hornet (wedge nose), Slingshot (coffin), Railgun (long straight) |
| U / fork / horseshoe (3) | Angler (open at the back), Mincer (open at the front), Lodestone (horseshoe, round back) |
| wide (2) | Bricklayer, Hydra (chamfered) |
| wedge (2) | Vertigo, Trebuchet (long) |
| L (2) | Snapjaw (arm on the left), Scavenger (arm on the right, shorter and wider) |
| hexagon (2) | Popcorn (even), Tarantula (across, narrow back) |
| cross (2) | Wrecker (long spine, two arms), Pogo (four short feet) |
| H (2) | Pincher (notch front and back), Rotisserie (front notch, shallow back notch) |
| one each | Buzzkill T, Forklift stepped, Scythe asymmetric, Blacksmith anvil, Corkscrew bullet, Mauler diamond, Whaler boat, Gaucho arrow, Jukebox arch |

## Questions for Kev

1. A torn-off hull piece (the L's arm, the T's tail, a prong) stays lost until the Body zone is repaired, like any lost part. It comes off in a
   quarter to a third of fights. Tougher (rarer), or is that right?
2. Go on with the other 25 robots (the table above), or change any of the eight first?

T78a (thirteen more):
3. Gyro looks the same (its shell hides the body): fine, or should its shell itself change (it is its weapon, so it was left alone)?
4. Gaucho's wings had to be made small (with big wings it lost 19 points): keep, or try another shape for it?
5. The side plates now run along all the wheels on the new shapes (without that, robots with a slim front lost their front wheels). That hides
   a bit of the outline (Popcorn's hexagon, Wrecker's cross). Fine?

T78b (the last twelve):
6. Grandmaster's new shape (an oval) is close to its old rounded one: a true disc won about 10 points more. Keep the oval, or take the disc
   and accept a stronger Grandmaster?
7. Rotisserie's notch had to be made shallow (the deep one won 9 points): fine as it is?
8. Tarantula is now about 12 points below where it was before body shapes (its own shape -6, the other new shapes -5.5): leave that to the
   balance re-measure (T79), or give it a less narrow back?

# ROBOCUS next gen: different body shapes (T75: the first eight; T78a: thirteen more, 30 Nov 2026)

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
| Bricklayer | wide (0.8 x as long, 1.25 x as wide) | a dozer: a broad blade and a broad base under the crane | its long flanks (where its damage shows first) |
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

## Proposal for the other twelve robots (T78b, not built)

So far (21 reshaped + Thumper): round family 3 (Thwacker, Gyro, Yoyo's drum), U / fork 2 (Angler, Mincer), one each of square, wide, narrow,
bullet, wedge, L, T, stepped, hexagon, asymmetric, cross, anvil, diamond, H, boat, arrow. With the twelve below no shape is used more than five
times, and two robots with the same shape differ in proportions.

| Robot | Suggested shape | Why | Count after |
|---|---|---|---|
| Grandmaster | round | its carousel of tools runs round a round hull | round 4 |
| Orbiter | round (a disc with two notches in the flanks where the blades dock) | a top; the notches make it differ from the others | round 5 |
| Hydra | wide, low and broad (huge, on tracks) | the arm on a turret ring | wide 2 |
| Lodestone | horseshoe (a U open at the front, round at the back) | a horseshoe magnet | U 3 |
| Scavenger | L, the long arm on the right (Snapjaw's is on the left), the intake in the open corner | the hopper on the long arm | L 2 |
| Slingshot | narrow / long with a pointed prow | it flings itself prow first like a dart | narrow 2 |
| Railgun | narrow / long, straight-sided, a squared nose | long rails down its length | narrow 3 |
| Tarantula | hexagon, long axis across (a spider's body between six legs) | wider than long, unlike Popcorn's | hexagon 2 |
| Jukebox | arch: a box with a rounded front | a jukebox seen from above | arch 1 |
| Pogo | cross with short feet (four stubby arms, all the same) | it lands on its feet any way up; unlike Wrecker's long spine | cross 2 |
| Rotisserie | H with a wide front notch | it grabs robots into the notch, onto the spit | H 2 |
| Trebuchet | wedge, a long low one | the scoops slide under | wedge 2 |

## Questions for Kev

1. A torn-off hull piece (the L's arm, the T's tail, a prong) stays lost until the Body zone is repaired, like any lost part. It comes off in a
   quarter to a third of fights. Tougher (rarer), or is that right?
2. Go on with the other 25 robots (the table above), or change any of the eight first?

T78a (thirteen more):
3. Gyro looks the same (its shell hides the body): fine, or should its shell itself change (it is its weapon, so it was left alone)?
4. Gaucho's wings had to be made small (with big wings it lost 19 points): keep, or try another shape for it?
5. The side plates now run along all the wheels on the new shapes (without that, robots with a slim front lost their front wheels). That hides
   a bit of the outline (Popcorn's hexagon, Wrecker's cross). Fine?


# ROBOCUS next gen: different body shapes, a first try on eight robots (T75, 30 Nov 2026)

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

## Proposal for the other 25 robots (not built)

| Robot | Suggested shape | Why |
|---|---|---|
| Forklift | wide | the forks need a broad, stable base; the counterweight at the back |
| Mincer | fork (U) open at the front | a grinder on each prong, robots pinched in the gap |
| Popcorn | wedge | a flipper wants to get under first |
| Scythe | L | the sweep arm's pivot on the arm of the L, swinging across the front |
| Wrecker | round | the flail swings all round; nothing for it to snag |
| Blacksmith | T | a wide anvil front for the hammer, the forge as the tail |
| Corkscrew | narrow / long | a drill on a long ram rail |
| Mauler | round | spins its flail; a round shell turns under it |
| Gyro | round | already a round shell; keep |
| Pincher | fork (U) open at the front | the arms close across the gap |
| Whaler | narrow / long | a boat hull with the harpoon in the bow |
| Yoyo | round | a drum-shaped robot that throws its saw from the middle |
| Gaucho | T | the turret on a wide crossbar, a thin tail as a counterweight |
| Grandmaster | round | its carousel of tools runs round a round hull |
| Hydra | wide | huge, on tracks, the arm on a turret ring: low and broad |
| Scavenger | L | the hopper on the long arm, the intake in the open corner |
| Slingshot | narrow / long | a prow that winches itself in like a dart |
| Tarantula | round | a spider's round body between six legs |
| Jukebox | square | a jukebox is a box |
| Lodestone | wide | a broad magnet face |
| Orbiter | round | already round; a top |
| Pogo | round | it lands any way up |
| Railgun | narrow / long | long rails down its length |
| Rotisserie | fork (U) open at the front | grabs robots into the gap, onto the spit |
| Trebuchet | wedge | the scoops slide under |

## Questions for Kev

1. A torn-off hull piece (the L's arm, the T's tail, a prong) stays lost until the Body zone is repaired, like any lost part. It comes off in a
   quarter to a third of fights. Tougher (rarer), or is that right?
2. Go on with the other 25 robots (the table above), or change any of the eight first?

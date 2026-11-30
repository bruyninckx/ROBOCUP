# ROBOCUS next gen: damage you can read at a glance (T74, 30 Nov 2026)

Kev: "for the damage model, can you think of a level-type visual destruction system, where robots get damaged progressivly visually
obvious". Branch `claude/damage-levels` (from `nextgen` eef6db5; **not for `main`**). Drawing only: it does not change who wins.

## What a player sees

Every robot has three zones, the same as the garage: **drive** (wheels, tracks, legs, drive motors), **weapon** (the weapon, its motor,
arm, turret...) and **body** (hull, armour plates, top plate, battery, radio, chip). Each zone is drawn at one of four levels, on that
robot's own parts and outline:

| Level | Name | What you see |
|---|---|---|
| 0 | new | clean paint |
| 1 | scuffed | scratches; paint chipped off the edges down to bare metal (light patches along the outline); tyres and tracks get grey scuffs |
| 2 | dented | the zone goes darker (grime); a corner of each plate is crumpled in (the outline itself is bent, with a fold line); big dents; an open seam with its edge lifted; popped bolts; chunks out of the tread; a spark now and then. On the top plate, over the weapon or drive motor of a dented zone: a split seam with popped bolts |
| 3 | torn open | two corners crumpled; a torn gash; a panel ripped out of the top plate with the insides showing (the robot's own battery, radio, chip in their colours where they sit, a gear, red/blue/yellow wires; a copper motor for the weapon or drive zone), bent-back petals of bright metal round the hole, smoke; a broken track or torn tyre (the sprocket shows, a loose end of track hangs out) |
| wreck | counted out | soot over everything, char spots, glowing embers, flames and black smoke |

- **Where**: the body's torn panel sits where the robot's seed puts it on the top plate; the weapon zone tears open over the weapon motor,
  the drive zone over one of the drive motors. Robots whose weapon is drawn by its own code (level 4 arms, discs...) still show their
  weapon zone on the hull this way. Gyro's shell covers its hull: on Gyro you mostly see the shell (weapon zone) get worse.
- **The piece that flies off** (FLYOFF) is part of the same story: its zone shows at least scuffed once the piece starts to go (the
  warning stage) and at least dented once it is off. When it comes off did not change.
- **In the fight** a zone that gets worse gives a small burst (shards, sparks; smoke when it tears open).
- **Between fights** the card, garage, power map and every portrait show the robot at its level (the wear already carries over), and the
  zone tags name it next to the existing words: `⚙ DRIVE · SCUFFED · ok`, `⚔ WEAPON · DENTED · 42%`, `⛨ BODY · TORN OPEN · 20%`; the
  small tags say `SCUF`, `DENT`, `TORN`. Repairing a zone puts it back to new. (The Body heals to half on its own every Upkeep, as before.)
- **The lab**: `prototypes/flyoff-lab.html` has a row "Damage levels": pick any robot, see new, scuffed, dented, torn open and the wreck
  side by side.

## How the levels are decided

Engine `tools/damage-lab/engine.js`, `dmgLevels(R)` (read only; also `dmgZoneOf`, `DMGLV`, `DMG_WORD`). For each zone:

- score = 1 - health, where health is half the zone's hit points left (each part weighted by its hit points) and half the plain average of
  its parts (so a lost armour plate or a dead motor counts); a lost or dead part counts 0;
- level 1 from a score of 0.06 (drive, weapon) / 0.10 (body); level 2 from 0.30; level 3 from 0.60 (drive), 0.80 (weapon), 0.58 (body);
- the zone of the breakaway piece (the weapon; Tarantula's legs: the drive) is at least 1 once the piece warns and at least 2 once it is off;
- wreck = the robot is counted out.

The thresholds were picked from 214 seeded fights so that robots pass through the levels and level 3 is seen in a bit under two thirds of
fights. The robot's level in the numbers below is its worst zone.

Drawing: `src2/view.js` (section "T74"): `dmgMarks` (scratches, chips, grime, fold lines, dents, seam, bolts, gash, broken tread),
`dmgOl` (the crumpled outline), `dmgLid` and `dmgHole` (the top plate), `dmgSoot` (wreck), `dmgFlap` (loose track), `dmgEmit` (sparks,
smoke, bursts, fire), `dmgStillFx` (smoke and flames in still pictures). Every mark's place comes from a seed made of the robot's name
and the part's label, and its look from the level: the same picture on every screen and between fights. Sparks and smoke puffs are
passing particles like every other effect in the fight view. On when the fight has the next-gen switch on (`flyoff`), or
`RobocusView.V.dmgLv` (the game sets it from `BAL.flyoff`), or a level forced on a portrait (`portrait(spec, size, { lv, wreck })`).
`src2/repair.js` `zones()` gives each zone `lv` and `lvWord`; the game page shows the word when `BAL.flyoff` is on.

## Measured: time at each level (330 fights)

`node tools/damage-lab/dmglevels.js 330` and `report` (switch on, open floor, the tuned lineup, every robot in 19-21 fights, seeds 31000+):

- median fight 61.5 s; 268 of 330 end by KO;
- fights where at least one robot ends at level 2 or worse: **100%** (counting the wreck); in the 62 fights where both robots were still
  going at the end, also 100%;
- fights where a robot still going reaches level 3 (torn open): **61%**; level 2 or worse: 99%;
- share of fight time (robots still going) at its worst zone's level: **new 15%, scuffed 32%, dented 44%, torn open 8%**;
  per zone: drive 43 / 33 / 20 / 4%, weapon 29 / 30 / 38 / 4%, body 36 / 39 / 22 / 3%;
- first reached (median): scuffed after 4.5 s (96% of robot fights), dented after 18 s (78%), torn open after 43 s (31%);
- level at the end (660 robot fights): new 29, scuffed 116, dented 216, torn open 30, wreck 269.

So a typical robot is scuffed within seconds, dented around a third of the way in, and either gets torn open late or is counted out.

| Robot | fights | new | scuffed | dented | torn open | ends new/scuffed/dented/torn/wreck |
|---|---|---|---|---|---|---|
| Angler | 20 | 28% | 60% | 11% | 1% | 3/14/0/1/2 |
| Blacksmith | 19 | 14% | 29% | 51% | 5% | 1/5/6/0/7 |
| Bricklayer | 20 | 11% | 15% | 75% | 0% | 1/1/16/0/2 |
| Buzzkill | 21 | 13% | 35% | 40% | 13% | 0/3/4/2/12 |
| Corkscrew | 20 | 6% | 24% | 56% | 14% | 0/2/5/2/11 |
| Forklift | 20 | 19% | 30% | 33% | 19% | 0/2/6/1/11 |
| Gaucho | 20 | 26% | 41% | 33% | 0% | 3/2/10/1/4 |
| Grandmaster | 19 | 16% | 38% | 45% | 1% | 1/6/9/0/3 |
| Gyro | 19 | 9% | 35% | 44% | 12% | 1/0/8/2/8 |
| Hornet | 20 | 5% | 18% | 44% | 33% | 0/0/4/0/16 |
| Hydra | 20 | 10% | 44% | 41% | 5% | 0/4/8/1/7 |
| Jukebox | 19 | 2% | 3% | 82% | 12% | 0/0/12/2/5 |
| Lodestone | 20 | 10% | 17% | 66% | 7% | 0/5/11/1/3 |
| Mauler | 21 | 7% | 31% | 53% | 9% | 0/1/8/4/8 |
| Mincer | 20 | 8% | 24% | 62% | 5% | 0/0/7/0/13 |
| Orbiter | 21 | 28% | 47% | 18% | 7% | 3/9/4/0/5 |
| Pincher | 20 | 13% | 49% | 33% | 5% | 0/3/8/0/9 |
| Pogo | 20 | 17% | 19% | 50% | 14% | 2/5/7/1/5 |
| Popcorn | 19 | 3% | 21% | 65% | 11% | 0/3/3/3/10 |
| Railgun | 20 | 37% | 33% | 30% | 1% | 3/6/7/0/4 |
| Rotisserie | 19 | 11% | 39% | 42% | 8% | 1/6/5/2/5 |
| Scavenger | 21 | 23% | 44% | 29% | 4% | 4/3/6/0/8 |
| Scythe | 20 | 8% | 32% | 48% | 12% | 0/1/4/1/14 |
| Slingshot | 20 | 30% | 35% | 34% | 2% | 2/5/9/1/3 |
| Snapjaw | 21 | 7% | 21% | 52% | 20% | 0/1/5/0/15 |
| Tarantula | 20 | 11% | 23% | 62% | 4% | 1/3/9/1/6 |
| Thumper | 20 | 5% | 30% | 45% | 19% | 0/0/2/0/18 |
| Thwacker | 20 | 21% | 34% | 39% | 6% | 2/2/8/1/7 |
| Trebuchet | 20 | 28% | 32% | 35% | 5% | 0/9/7/2/2 |
| Vertigo | 20 | 12% | 41% | 30% | 16% | 0/4/3/0/13 |
| Whaler | 21 | 35% | 43% | 17% | 5% | 1/6/3/0/11 |
| Wrecker | 20 | 12% | 23% | 53% | 13% | 0/0/6/1/13 |
| Yoyo | 20 | 9% | 28% | 61% | 2% | 0/5/6/0/9 |

Jukebox and Bricklayer sit at "dented" most of the fight: their piece warns or comes off early (their weapon zone then shows dented).

## Checks

- Engine default off: stock-fight fingerprint 470f6923 and sync check 89a95280, unchanged.
- Switch on, drawing only: 120 seeded fights (all 33 robots) give bit-identical end states (every part's health, positions, pieces lost,
  result and time) before and after the change.
- `game-sim` check: 2 of 2 games, 0 page errors. `mp-test` (`node tools/mp-test.js 3 5 27`, 3 clients): OK, desyncs 0 on all three clients,
  10 fights checked, 3.9 min.
- When the piece flies off (132 fights, `flyoff` on): its zone's level from damage alone just before it came off was new 31, scuffed 28,
  dented 53, torn open 2 times. So it mostly comes off around "dented"; from then on its zone shows at least dented. At the piece's
  warning the zone was new 57, scuffed 56, dented 49, torn open 1 times.
- Drawing time (`PERF=Forklift,Mauler,34298,92.75 node tools/levels-shots.js /home/claude/out perf`: a fight moment with both robots torn open
  in a zone and 12 loose pieces on the floor, the whole fight view drawn 300 times each way, three rounds, headless Chromium): median
  1.0-1.4 ms a frame without the levels, 1.3-1.8 ms with them; 90th percentile 1.7-2.2 ms vs 2.1-2.6 ms. About +0.3 ms a frame.
- Pictures (`node tools/levels-shots.js /home/claude/out robots|all|fights`, `node tools/levels-game-shots.js`):
  `/home/claude/out/t74-levels-<robot>.png`, `t74-levels-all.png`, `t74-fight-1..3.png`, `t74-card-1280x720.png` (and 1920x1080, hover).

## Questions for Kev

1. Level 3 shows in about 6 fights out of 10. More often (tear open sooner), or is that right?
2. Should a robot's damage marks be the same every time (they are now: the same scratches in the same places for the same robot), or
   different every fight?
3. Is the wreck (soot, embers, flames) too much, or not enough?

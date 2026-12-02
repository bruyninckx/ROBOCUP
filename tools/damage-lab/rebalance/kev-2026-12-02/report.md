# ROBOCUS balance re-measure: the matchup table with next gen on

Run of 2026-12-02 14:26 UTC: 354,816 fights, 33 robots, 924 pairs (open, saws, killbox, cage, ice), 384 fights a pair planned, sides swapped every fight.
Fights as the game has them: parts that fly off on (body shapes follow), wear on. Game files f1f82cbb, engine+robots a20d5f45, folder at 4a2b00c 2026-11-30 23:38:37 +0100.
Speed: 39.06 fights a second on 15 workers (AMD Ryzen 7 9800X3D 8-Core Processor           , 16 logical processors).
Old table: made 2026-11-30, 354,816 fights (wear on, next gen off). A pair's old win rate (20 fights) is good to about ±22 points; the new one (384) to about ±5 (95%, a 50-50 pair). So most of a pair's change is the old table's noise; the robot and level numbers below (hundreds of fights) are what to read.

## Do the levels still order the robots?

How often the higher level wins, open floor, robots as they come (no parts, no damage):

| step | old | new | fights new |
|---|---|---|---|
| 0 → 1 | 71% ± 1 | 71% ± 1 | 17,280 |
| 1 → 2 | 66% ± 1 | 64% ± 1 | 9,600 |
| 2 → 3 | 62% ± 1 | 62% ± 1 | 11,520 |
| 3 → 4 | 56% ± 1 | 64% ± 1 | 18,432 |
| 0 → 2 | 85% ± 1 | 84% ± 1 | 17,280 |
| 1 → 3 | 70% ± 1 | 69% ± 1 | 11,520 |
| 2 → 4 | 79% ± 1 | 84% ± 1 | 15,360 |

Rating per level (logits, the power map's fit; one level is about 0.62): L0 -1.20 → -1.25, L1 -0.38 → -0.41, L2 0.13 → 0.06, L3 0.60 → 0.48, L4 1.05 → 1.27.
Levels in order (each level's average above the one below): **yes**. Robots rated past the average of the next level (out of order): old 2 (Yoyo, Grandmaster), new **1** (Yoyo L2).

## Each robot against the field

Win % on open floor, every opponent counted equally. "field" = all the others, "own" = its own level, "up" = a level up. * = moved more than its range.

| robot | lv | field old → new | change | own level | a level up |
|---|---|---|---|---|---|
| Buzzkill | 0 | 31 → 30 | −1 ± 1 | 55 → 55 | 34 → 34 |
| Mincer | 0 | 30 → 30 | −1 ± 1 | 55 → 55 | 36 → 36 |
| Wrecker | 0 | 30 → 29 | −1 ± 1 | 64 → 64 | 33 → 33 |
| Scythe | 0 | 25 → 25 | −0 ± 1 | 49 → 49 | 30 → 30 |
| Forklift | 0 | 25 → 24 | −0 ± 1 | 53 → 53 | 17 → 17 |
| Snapjaw | 0 | 24 → 24 | −1 ± 1 | 44 → 44 | 24 → 24 |
| Hornet | 0 | 24 → 23 | −1 ± 1 | 41 → 41 | 29 → 29 |
| Thumper | 0 | 22 → 22 | −1 ± 1 | 41 → 41 | 28 → 28 |
| Popcorn | 0 | 22 → 22 | −0 ± 1 | 48 → 48 | 28 → 28 |
| Blacksmith | 1 | 47 → 47 | −0 ± 1 | 45 → 45 | 59 → 61 |
| Thwacker | 1 | 46 → 46 | −0 ± 1 | 58 → 58 | 39 → 40 |
| Vertigo | 1 | 42 → 42 | −0 ± 1 | 64 → 64 | 44 → 45 |
| Mauler | 1 | 39 → 38 | −1 ± 1 * | 41 → 41 | 17 → 19 |
| Corkscrew | 1 | 33 → 33 | −0 ± 1 | 42 → 42 | 13 → 14 |
| Angler | 2 | 58 → 57 | −0 ± 1 | 69 → 71 | 31 → 33 |
| Whaler | 2 | 56 → 55 | −1 ± 1 | 78 → 80 | 30 → 32 |
| Gyro | 2 | 51 → 52 | +1 ± 1 * | 10 → 25 | 52 → 53 |
| Pincher | 2 | 57 → 52 | −5 ± 1 * | 47 → 39 | 52 → 49 |
| Yoyo | 2 | 41 → 39 | −2 ± 1 * | 45 → 36 | 23 → 24 |
| Grandmaster | 3 | 75 → 65 | −11 ± 1 * | 63 → 53 | 50 → 29 |
| Hydra | 3 | 63 → 63 | +0 ± 1 | 61 → 65 | 55 → 51 |
| Tarantula | 3 | 62 → 61 | −1 ± 1 | 52 → 53 | 38 → 34 |
| Slingshot | 3 | 59 → 58 | −1 ± 1 * | 59 → 60 | 49 → 43 |
| Scavenger | 3 | 58 → 58 | −1 ± 1 | 23 → 26 | 42 → 37 |
| Gaucho | 3 | 57 → 55 | −2 ± 1 * | 43 → 45 | 32 → 23 |
| Jukebox | 4 | 78 → 77 | −1 ± 1 | 58 → 52 | - |
| Orbiter | 4 | 72 → 77 | +5 ± 1 * | 50 → 51 | - |
| Railgun | 4 | 70 → 76 | +6 ± 1 * | 60 → 62 | - |
| Rotisserie | 4 | 75 → 75 | +0 ± 1 | 47 → 46 | - |
| Lodestone | 4 | 75 → 75 | −1 ± 1 | 48 → 41 | - |
| Pogo | 4 | 66 → 74 | +8 ± 1 * | 54 → 60 | - |
| Trebuchet | 4 | 68 → 73 | +5 ± 1 * | 31 → 33 | - |
| Bricklayer | 4 | 67 → 72 | +5 ± 1 * | 52 → 54 | - |

**Moved most:** Grandmaster −11, Pogo +8, Railgun +6, Bricklayer +5, Pincher −5, Trebuchet +5, Orbiter +5, Yoyo −2.

## Pairs that flipped (favourite ↔ underdog, open floor)

22 of 528 pairs changed side of 50%; **3** clearly (60%+ on one side before, 60%+ on the other side now).

| pair | old | new |
|---|---|---|
| Gyro (L2) vs Yoyo (L2) | 23% | 60% |
| Hydra (L3) vs Pogo (L4) | 68% | 33% |
| Hydra (L3) vs Railgun (L4) | 37% | 60% |

## The bookie's bands

For two robots as they come, the bookie's odds are the table's (pulled towards the level gap ×1). **56 of 528** pairs change band (Heavy favourite / Favourite / Even / Underdog / Heavy underdog), 7 by two bands or more.

Two bands or more:

- Blacksmith vs Bricklayer: Favourite (61%) → Underdog (40%)
- Gyro vs Yoyo: Heavy underdog (23%) → Favourite (60%)
- Grandmaster vs Bricklayer: Favourite (59%) → Underdog (41%)
- Grandmaster vs Lodestone: Favourite (59%) → Underdog (40%)
- Grandmaster vs Railgun: Even (46%) → Heavy underdog (22%)
- Hydra vs Pogo: Favourite (68%) → Underdog (33%)
- Hydra vs Railgun: Underdog (37%) → Favourite (60%)

**Counter tags** (⚠️, 40+ points off what the level gap gives): old 37, new 33. Changed:
- Wrecker vs Pogo: counter → tough (55% → 33%)
- Blacksmith vs Slingshot: tough → counter (61% → 61%)
- Blacksmith vs Bricklayer: counter → tough (61% → 40%)
- Mauler vs Pogo: counter → tough (68% → 48%)
- Gyro vs Pincher: countered → - (8% → 32%)
- Slingshot vs Bricklayer: counter → tough (77% → 65%)

## Arenas (same-level pairs)

Each robot's win % against its own level on that floor, old → new; listed when it moved 15+ points.

- **saws** (99 pairs): nobody moved 15+ points
- **killbox** (99 pairs): nobody moved 15+ points
- **cage** (99 pairs): nobody moved 15+ points
- **ice** (99 pairs): Gyro 9 → 27

## How fights end (open floor)

Knockouts 82% → 83%; median fight length (pair average) 69 s → 68 s; the winner keeps 80% → 80% of its health.

## What this run refreshes

Applied with `tools/damage-lab/rebalance-apply.js`: the matchup table (`tools/damage-lab/matrix-data.json` → `src2/matrix.js`), so the bookie's formula odds for robots as they come, the power map (ratings, tough and counter marks), the counter tags and the Lineup Arena's overview. Not refreshed: PART_FIT / EPIC / TRIPLE (combo hunt), lost-piece costs (PIECE_WINS), damage costs, arena fits, free-for-all and 2v2 tags (see docs/robocus-rebalance.md).

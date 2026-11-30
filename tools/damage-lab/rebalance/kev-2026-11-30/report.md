# ROBOCUS balance re-measure: the matchup table with next gen on

Run of 2026-11-30 19:19 UTC: 354,816 fights, 33 robots, 924 pairs (open, saws, killbox, cage, ice), 384 fights a pair planned, sides swapped every fight.
Fights as the game has them: parts that fly off on (body shapes follow), wear on. Game files 27403a1d, engine+robots d88583df, folder at 7307f6f 2026-11-30 17:47:24 +0100.
Speed: 39.57 fights a second on 15 workers (AMD Ryzen 7 9800X3D 8-Core Processor           , 16 logical processors).
Old table: made 2026-11-21, 18,480 fights (wear on, next gen off). A pair's old win rate (20 fights) is good to about ±22 points; the new one (384) to about ±5 (95%, a 50-50 pair). So most of a pair's change is the old table's noise; the robot and level numbers below (hundreds of fights) are what to read.

## Do the levels still order the robots?

How often the higher level wins, open floor, robots as they come (no parts, no damage):

| step | old | new | fights new |
|---|---|---|---|
| 0 → 1 | 74% ± 3 | 71% ± 1 | 17,280 |
| 1 → 2 | 70% ± 4 | 66% ± 1 | 9,600 |
| 2 → 3 | 69% ± 4 | 62% ± 1 | 11,520 |
| 3 → 4 | 63% ± 3 | 56% ± 1 | 18,432 |
| 0 → 2 | 83% ± 2 | 85% ± 1 | 17,280 |
| 1 → 3 | 75% ± 3 | 70% ± 1 | 11,520 |
| 2 → 4 | 83% ± 3 | 79% ± 1 | 15,360 |

Rating per level (logits, the power map's fit; one level is about 0.62): L0 -1.28 → -1.20, L1 -0.48 → -0.38, L2 0.03 → 0.13, L3 0.63 → 0.60, L4 1.25 → 1.05.
Levels in order (each level's average above the one below): **yes**. Robots rated past the average of the next level (out of order): old 0, new **2** (Yoyo L2, Grandmaster L3).

## Each robot against the field

Win % on open floor, every opponent counted equally. "field" = all the others, "own" = its own level, "up" = a level up. * = moved more than its range.

| robot | lv | field old → new | change | own level | a level up |
|---|---|---|---|---|---|
| Buzzkill | 0 | 32 → 31 | −1 ± 3 | 66 → 55 | 39 → 34 |
| Mincer | 0 | 21 → 30 | +9 ± 3 * | 43 → 55 | 20 → 36 |
| Wrecker | 0 | 28 → 30 | +2 ± 3 | 62 → 64 | 19 → 33 |
| Scythe | 0 | 24 → 25 | +1 ± 3 | 53 → 49 | 30 → 30 |
| Forklift | 0 | 25 → 25 | −0 ± 3 | 57 → 53 | 22 → 17 |
| Snapjaw | 0 | 23 → 24 | +2 ± 3 | 49 → 44 | 27 → 24 |
| Hornet | 0 | 19 → 24 | +5 ± 3 * | 28 → 41 | 28 → 29 |
| Thumper | 0 | 24 → 22 | −2 ± 3 | 50 → 41 | 28 → 28 |
| Popcorn | 0 | 20 → 22 | +2 ± 3 | 42 → 48 | 23 → 28 |
| Blacksmith | 1 | 45 → 47 | +3 ± 3 | 48 → 45 | 49 → 59 |
| Thwacker | 1 | 42 → 46 | +5 ± 3 * | 55 → 58 | 37 → 39 |
| Vertigo | 1 | 39 → 42 | +3 ± 3 | 60 → 64 | 39 → 44 |
| Mauler | 1 | 37 → 39 | +3 ± 3 | 48 → 41 | 14 → 17 |
| Corkscrew | 1 | 35 → 33 | −2 ± 3 | 40 → 42 | 11 → 13 |
| Angler | 2 | 54 → 58 | +4 ± 3 * | 70 → 69 | 22 → 31 |
| Pincher | 2 | 44 → 57 | +13 ± 3 * | 39 → 47 | 25 → 52 |
| Whaler | 2 | 53 → 56 | +3 ± 3 | 70 → 78 | 26 → 30 |
| Gyro | 2 | 57 → 51 | −6 ± 3 * | 23 → 10 | 64 → 52 |
| Yoyo | 2 | 45 → 41 | −3 ± 3 * | 49 → 45 | 18 → 23 |
| Grandmaster | 3 | 63 → 75 | +12 ± 3 * | 40 → 63 | 27 → 50 |
| Hydra | 3 | 60 → 63 | +3 ± 3 | 64 → 61 | 47 → 55 |
| Tarantula | 3 | 68 → 62 | −6 ± 3 * | 63 → 52 | 42 → 38 |
| Slingshot | 3 | 65 → 59 | −6 ± 3 * | 68 → 59 | 46 → 49 |
| Scavenger | 3 | 65 → 58 | −7 ± 3 * | 29 → 23 | 34 → 42 |
| Gaucho | 3 | 59 → 57 | −2 ± 3 | 36 → 43 | 26 → 32 |
| Jukebox | 4 | 76 → 78 | +2 ± 3 | 53 → 58 | - |
| Lodestone | 4 | 73 → 75 | +3 ± 3 | 30 → 48 | - |
| Rotisserie | 4 | 75 → 75 | +0 ± 3 | 44 → 47 | - |
| Orbiter | 4 | 78 → 72 | −6 ± 3 * | 52 → 50 | - |
| Railgun | 4 | 77 → 70 | −7 ± 3 * | 62 → 60 | - |
| Trebuchet | 4 | 77 → 68 | −9 ± 3 * | 37 → 31 | - |
| Bricklayer | 4 | 73 → 67 | −6 ± 3 * | 59 → 52 | - |
| Pogo | 4 | 77 → 66 | −11 ± 3 * | 63 → 54 | - |

**Moved most:** Pincher +13, Grandmaster +12, Pogo −11, Mincer +9, Trebuchet −9, Scavenger −7, Railgun −7, Tarantula −6.

## Pairs that flipped (favourite ↔ underdog, open floor)

53 of 528 pairs changed side of 50%; **16** clearly (60%+ on one side before, 60%+ on the other side now).

| pair | old | new |
|---|---|---|
| Pincher (L2) vs Tarantula (L3) | 15% | 98% |
| Mincer (L0) vs Tarantula (L3) | 0% | 78% |
| Mincer (L0) vs Vertigo (L1) | 0% | 70% |
| Hydra (L3) vs Pogo (L4) | 10% | 68% |
| Mincer (L0) vs Thumper (L0) | 10% | 65% |
| Mauler (L1) vs Pogo (L4) | 15% | 68% |
| Gyro (L2) vs Tarantula (L3) | 85% | 38% |
| Blacksmith (L1) vs Yoyo (L2) | 20% | 65% |
| Hydra (L3) vs Railgun (L4) | 80% | 37% |
| Gyro (L2) vs Yoyo (L2) | 65% | 23% |
| Slingshot (L3) vs Bricklayer (L4) | 35% | 77% |
| Gaucho (L3) vs Scavenger (L3) | 30% | 68% |
| Gaucho (L3) vs Grandmaster (L3) | 75% | 39% |
| Thwacker (L1) vs Hydra (L3) | 30% | 66% |
| Gyro (L2) vs Gaucho (L3) | 65% | 37% |
| Buzzkill (L0) vs Mauler (L1) | 65% | 40% |

## The bookie's bands

For two robots as they come, the bookie's odds are the table's (pulled towards the level gap ×1). **193 of 528** pairs change band (Heavy favourite / Favourite / Even / Underdog / Heavy underdog), 39 by two bands or more.

Two bands or more:

- Buzzkill vs Wrecker: Heavy favourite (80%) → Even (48%)
- Buzzkill vs Mauler: Favourite (65%) → Underdog (40%)
- Forklift vs Mincer: Favourite (60%) → Underdog (41%)
- Hornet vs Thumper: Underdog (40%) → Favourite (73%)
- Hornet vs Pogo: Heavy underdog (20%) → Even (52%)
- Mincer vs Scythe: Heavy underdog (20%) → Even (56%)
- Mincer vs Thumper: Heavy underdog (10%) → Favourite (65%)
- Mincer vs Vertigo: Heavy underdog (0%) → Favourite (70%)
- Mincer vs Hydra: Heavy favourite (85%) → Even (52%)
- Mincer vs Tarantula: Heavy underdog (0%) → Heavy favourite (78%)
- Popcorn vs Gyro: Favourite (60%) → Underdog (34%)
- Wrecker vs Corkscrew: Heavy underdog (10%) → Even (45%)
- Wrecker vs Grandmaster: Even (45%) → Heavy underdog (20%)
- Wrecker vs Pogo: Heavy underdog (20%) → Even (55%)
- Blacksmith vs Yoyo: Heavy underdog (20%) → Favourite (65%)
- Corkscrew vs Rotisserie: Even (45%) → Heavy underdog (18%)
- Mauler vs Vertigo: Favourite (70%) → Underdog (42%)
- Mauler vs Scavenger: Heavy underdog (15%) → Even (43%)
- Mauler vs Pogo: Heavy underdog (15%) → Favourite (68%)
- Thwacker vs Hydra: Underdog (30%) → Favourite (66%)

**Counter tags** (⚠️, 40+ points off what the level gap gives): old 50, new 37. Changed:
- Buzzkill vs Hornet: counter → tough (90% → 79%)
- Forklift vs Snapjaw: counter → tough (95% → 90%)
- Hornet vs Wrecker: countered → - (0% → 23%)
- Hornet vs Corkscrew: counter → tough (75% → 65%)
- Mincer vs Thumper: countered → - (10% → 65%)
- Mincer vs Yoyo: counter → tough (60% → 52%)
- Mincer vs Hydra: counter → tough (85% → 52%)
- Mincer vs Tarantula: - → counter (0% → 78%)
- Popcorn vs Thumper: countered → - (10% → 29%)
- Popcorn vs Gyro: counter → - (60% → 34%)
- Thumper vs Blacksmith: counter → tough (75% → 58%)
- Wrecker vs Pogo: - → counter (20% → 55%)
- Blacksmith vs Mauler: counter → tough (90% → 78%)
- Blacksmith vs Vertigo: countered → - (10% → 15%)
- Blacksmith vs Whaler: counter → tough (75% → 72%)
- Blacksmith vs Slingshot: counter → tough (70% → 61%)
- Blacksmith vs Tarantula: counter → tough (60% → 55%)
- Blacksmith vs Bricklayer: tough → counter (50% → 61%)
- Corkscrew vs Thwacker: - → countered (15% → 7%)
- Mauler vs Pogo: - → counter (15% → 68%)
- Thwacker vs Pincher: counter → tough (75% → 60%)
- Thwacker vs Yoyo: tough → counter (70% → 94%)
- Thwacker vs Hydra: - → counter (30% → 66%)
- Vertigo vs Yoyo: counter → tough (75% → 71%)
- Vertigo vs Gaucho: tough → counter (55% → 66%)

## Arenas (same-level pairs)

Each robot's win % against its own level on that floor, old → new; listed when it moved 15+ points.

- **saws** (99 pairs): Pogo 64 → 47
- **killbox** (99 pairs): Buzzkill 63 → 46, Gyro 34 → 16, Grandmaster 43 → 64
- **cage** (99 pairs): Grandmaster 51 → 66
- **ice** (99 pairs): Mincer 31 → 46, Gyro 26 → 9, Scavenger 44 → 28

## How fights end (open floor)

Knockouts 86% → 82%; median fight length (pair average) 66 s → 69 s; the winner keeps 80% → 80% of its health.

## What this run refreshes

Applied with `tools/damage-lab/rebalance-apply.js`: the matchup table (`tools/damage-lab/matrix-data.json` → `src2/matrix.js`), so the bookie's formula odds for robots as they come, the power map (ratings, tough and counter marks), the counter tags and the Lineup Arena's overview. Not refreshed: PART_FIT / EPIC / TRIPLE (combo hunt), lost-piece costs (PIECE_WINS), damage costs, arena fits, free-for-all and 2v2 tags (see docs/robocus-rebalance.md).

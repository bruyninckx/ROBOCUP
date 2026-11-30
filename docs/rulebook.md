# ROBOCUS rulebook (v1.0, first published game)

v1.2, 8 Nov 2026 · Kev with Claude (v1.1: Intrigue trim and the live-card auction; v1.2: card pass). These are the rules of the game as published on GitHub Pages: `prototypes/tabletop-prototype.html` (play it at https://bruyninckx.github.io/ROBOCUP/). Where the game and this text disagree, the game wins; tell Claude. Living version: https://claude.ai/artifact/FXXP1hQx6jc67uGHtmzGiv

## 1. The game in one page

Four robotics teams scheme, bid and fight until one reaches **12 fame**. ROBOCUS is *Spartacus: A Game of Blood & Treachery* rebuilt as a digital robot-fight game: 1–4 people online (voice on Discord), the AI plays every empty seat, about 2 hours.

Each round, teams play Intrigue cards against each other, bid blind on robots and parts, and bid to host the fight. The host picks who fights, everyone bets, and the robots auto-battle while everyone watches. The bookie's odds come from simulating the robots everyone can see, so hidden sabotage makes them wrong.

| You own | What it does |
| --- | --- |
| **Fame** | Your score (1–12), and the key to Intrigue cards: each card needs a minimum fame (its gate) |
| **Credits** | Pay for bids, repairs, bets, scouting and sparring |
| **Robots** (1–3) | Each robot is a full build; Market robot cards also have one quirk. Robots cost upkeep and fight in the arena |
| **Parts** | Weapon upgrades, calibres, armour, modules, helper drones and stat upgrades fitted to robots, or kept in your Stash |
| **Crew** | Named cards: Mechanics earn credits, Chief Engineers keep robots reliable, specialists give powers |
| **Intrigue hand** | Schemes, reactions, Arena cards and Security Bots (live fight cards are won at auction for one fight) |

Everything on a robot is open information. Surprise comes only from face-down Intrigue cards.

## 2. Setup

Each team starts with **4 fame** (the host can pick 7, 4, 2 or 1 before the game: 7 is quick, 1 is long), **8 credits**, 3 Mechanics, 1 Chief Engineer and 1 Security Bot installed in its garage.

| Component | Contents |
| --- | --- |
| Intrigue deck | 57 different cards, 130 copies (18 of them Security Bots), in 7 families: Contracts 9, Publicity 14, Smear 6, Sabotage 10, Corporate 3, Match-fixing 6, Security 9 |
| Auction deck | 16 cards: Remote Trigger 2, Pilot Waypoint 3, Target Overclock 2, Field Engineer 3, Oil Canister 2, EMP Grenade 2, Swap the Entry 2 |
| Lot deck (Market) | 29 cards (21 Nov 2026, T47): 6 upgrades, 8 modules (2 of them Repair kits), 4 helper drones, 3 tuning chips, 4 New Robot, 4 New Crew; legendary parts and level 4 robots come on top |
| Robot deck | 11 Market robot cards, each with a quirk |
| Legendaries | Railgunner (robot), Twin Turret, Quantum Shield: one copy each |
| Starter deck | 9 stock `s1.` robots (11 stat points, levels up to 3, stock parts, 1 Chief Engineer) |
| Crew deck | 10 crew cards: 2 Mechanics, 2 Chief Engineers, Accountant, Hacker, Market Analyst, Fixer, Security Chief, Repair Tech |
| Sponsors | 6 sponsor cards, one rule each |
| Scrap Crate | 7 salvage items for the losers of a fight |

**Setup steps**

1. **Sponsor auction** (17 Nov, T21; was: dealt 2, keep 1): all 6 sponsors lie face up. Every team bids for them in secret, at the same time, in credits (at most its credits in total; bidding nothing is allowed). Bids can change after locking until everyone has locked. Then the sponsor with the highest bid is decided first (equal highest bids: in table order); its highest bidder pays its bid to the bank and signs it, and that team's other bids are dropped (a team signs exactly one). A tie for the highest bid: only the tied teams rebid in secret, adding on top; if they are still tied, a random draw decides (logged). Repeat until no unsigned team has a bid on a free sponsor. A team with no sponsor then gets one of the rest at random, for free. Sovereign Foundry's tie rule does not apply here (nobody has a sponsor yet).
2. **Starter draft:** every team is dealt 2 `s1.` starters at the same time and keeps 1 in secret; all picks are revealed together, so nobody can pick a counter to what the others took (the AI keeps the one with the better average). The other goes back into the starter deck. The starter goes into bay 1 with its Chief Engineer. Starter matchups: `docs/starter-balance.md`.

| Sponsor | Rule |
| --- | --- |
| Aegis Heavy | Repairs 25 damage on each robot for free every Upkeep |
| Blackwire Syndicate | Draws 1 extra Intrigue card in Upkeep; Intrigue schemes need 2 less fame |
| Sovereign Foundry | Starts with 3 Mechanics; wins every Market lot tie outright (not the host bid) |
| Apex Media | +2 credits when it hosts; Fan Favourite at 2 wins (not 3) |
| Lucky Seven | Bets up to 5 credits; a winning bet pays one band better (Even pays like Underdog); a losing bet refunds 1 credit |
| Vulture Salvage | +2 credits whenever any robot is scrapped; keeps 2 Scrap Crate items |

## 3. A round

A round has 7 steps (the bar at the top of the screen). A game runs about 8–12 rounds.

1. **Upkeep:** robots and crew ready again, the ledger pays out, everyone draws 3 Intrigue cards, repairs and tunes robots.
2. **Intrigue:** one turn each, last round's host first, then clockwise.
3. **Market:** sealed bids on 4 lots with the open market (trades, bank sales) at the same time, then the separate host bid.
4. **Host:** Arena cards that change the fight, then the host invites the fighters.
5. **Bets:** the bookie sets the odds; everyone bets in public and bids in secret on 2 fight cards.
6. **Fight:** the robots auto-battle; live combat cards can be played.
7. **Fate:** the host spares or scraps each losing robot; each losing team gets a free repair action next Upkeep.

The game checks for a winner after the Intrigue phase, after the Market and after the Fate step (section 9).

## 4. Upkeep

All teams do Upkeep at the same time; the game does the bookkeeping. Upkeep ends when every person has pressed **Done**.

1. **Ready:** every robot, crew card and Security Bot is ready again, unless a card keeps it out (Rogue Firmware, an Intrigue-step scheme: the robot is out for 2 rounds, the round it is played and the next one, and is ready again in the Upkeep after that). The robot card says why a robot rests and in which round it is back.
2. **Ledger:** +1 credit per Mechanic, −1 credit per robot, −1 credit per 2 helper drones (the Accountant: only your first robot costs 1). The ledger is in the log.
3. **Can't pay:** scrap one robot of your choice for each credit you can't pay (2.0: its parts go to your Stash, broken from a broken zone; no free Scrap Bot).
4. **Draw:** 3 Intrigue cards (Blackwire +1; a Tinker that sat out last round +1).
5. **Repairs:** click a damaged robot to repair it to full health. Cost: 0.7 credits per 20 damage, times its battle wear (section 8), rounded up, plus each broken part (weapon 2, weapon upgrade 2, Twin Turret 3, drone 2, other parts 1). The Repair Tech halves the damage cost; Aegis repairs 25 damage per robot for free first.
6. **Tune:** set each robot's Chief Engineers (0–3), range (short, mid, long) and target focus (main robot, medic drones, helper drones).
6a. **Garage (2.0, T38, 21 Nov 2026):** move parts between your robots and your Stash on a garage bill. Taking a part off costs 1 credit, putting one on 1 credit (a legendary 2 + 2); robot to robot pays both (2, legendary 4). Slot rules as always (2 part slots, 1 legendary slot). Nothing is paid until you lock the bill in (Done locks it first); the others see the changes after that. A part you just won in the Market still goes on free; a Stash part pays its 1 credit to go on. A part taken off a robot whose zone for it is broken comes off broken; a broken Stash part needs 1 repair action (free actions, crew, then 2 credits) before it can be fitted. A player with no parts and an empty Stash has nothing to do here. Upkeep still waits for your **Done** (T56, 22 Nov 2026: "we should have to click here"; the button says "Nothing to repair · Done → Intrigue"); AI teams finish at once.
7. **Scout (1 credit, any time but a fight):** exact win % for every matchup until the end of the round, instead of the fuzzy bands.
8. **Sparring match (2 credits, once a round):** one of your ready robots fights any rival robot in a test fight. Everyone watches; nothing carries over (no damage, no fame, no breaks, no cards).

## 5. Intrigue phase

Starting with last round's host and going clockwise (round 1: the first team), each team takes one Intrigue turn. The turn itself has no timer; a question to you during it does (see 10. Online play, Timers).

**Your turn.** In any order, you may:

- **Play schemes**, one at a time: drag the card onto a garage (a rival's, or your own for cards that help you).
- **Install Security Bots** from your hand in your garage.
- **Cash in** cards: switch on cash-in mode and click cards to discard them for the credits on their coin.

**Hand limit:** 4 cards at fame 1–4, 5 at fame 5–8, 6 at fame 9–12. At the end of your turn you cash in down to the limit (the cheapest cards are ticked for you).

**Playing a scheme.** Your fame must be at least the card's gate (▲ = only against a team with more fame than you, ▼ = less). If nothing blocks it, the effect happens at once and the card is discarded.

**Backing.** Short on fame? Ask other teams to back you, one at a time. Each backer adds its fame to yours for that one card; you don't have to say which card it is. You may offer credits and Stash parts; backers are paid only if the backing is enough and the card is really played. The Fixer counts +2 fame.

**Defence.** When a harmful scheme targets you, your Security Bots roll first: each bot (installed or in hand) is spent and rolls a die, 4–6 blocks it (3–6 with a Security Chief), one roll per bot until one blocks (Security Override and Asset Strip can't be blocked by Security Bots). Then a **reaction window** opens for every team holding a blocking reaction (Paid Off, Fall Guy, Firewall, PR Spin, Not My Robot, Sponsor's Lawyers, Under the Radar, Overreach). A blocked scheme has no effect and is discarded.

**Face-down cards** (Sugar in the Tank, Smudged Lens, Secret Upgrade, Overclock) go onto a robot without being shown (🂠). They stay hidden, also from the bookie, until that robot's next fight starts.

**Ready and exhausted.** Some cards exhaust robots, crew or Security Bots. An exhausted robot can't fight this round; exhausted crew can't be used for card conditions. Everything readies in the next Upkeep.

**Not played here:** Arena cards wait for the Host or Bets step, Botched Install for the Market. All of them can be cashed in on your turn instead.

## 6. Market phase

Two steps (T26, Kev 17 Nov: the open market runs during the bidding). Robots, crew and Security Bots change hands only here.

**1. Trade and bid.** One step, everyone at the same time: you bid on the lots in secret (below) and the open market is open at once. No turn order. On the trading floor (under the pit, T55, 22 Nov) you trade credits, Stash parts, robots (with their fitted parts; Chief Engineers stay home), crew cards and installed Security Bots with any team; each open offer is a ticket there; the other side says Yes, No or Counter (a counter-offer replaces it), in any order while everyone keeps bidding; you can take back your own; one open offer from a team to another at a time, each way; no answer in 45 s is a No; nothing moves until a yes, and then both sides move at once. A team always keeps at least one robot and has 3 bays. You can also sell Stash parts to the bank at half value. AI teams make offers too (not to a person who has locked). The step ends when every person has locked their bids; trading ends with it.
- **A trade or a sale unlocks you.** A trade that goes through takes the lock off both teams (if they had locked); a bank sale takes yours off. Check your bids and lock again.
- **Your bids can never add up to more than your credits.** If a trade leaves them higher, you cannot lock until you lower them.
- **The last lock closes the Market** (21 Nov, T47; was: it waited for an open deal). When the last team locks, every deal still open (a deal panel, a trade offer or an AI offer waiting for its answer) is called off: no deal, nothing moves, both sides get a line saying the Market closed, and the lots go out at once. A yes that reached the host before the last lock still counts (and unlocks both). A trade or bid sent after that is refused ("Too late").
- **Unlocking is announced** (T47): when a team that had locked changes a bid (lots, host bid, a tie rebid, sponsor bids) or a bet, every other player's log says "<team> changed a bid and is deciding again" (no amounts).
- **Trades between others** (T47; T55): everyone sees the open offers between other teams on the trading floor, and every finished deal stays there a few seconds (who traded with whom and what moved). AI teams answer an offer at once: yes when they come out ahead. Sealed bids are never shown.
- Host Skip (or a person who leaves) locks the bids as they are, lowered to the credits if needed.

**Stash.** Spare parts per team, open for everyone to see: lots no robot could take, parts kept aside, swapped-out modules and armour, parts taken off in the garage and the parts of scrapped robots. No limit (2.0, T38; it was 4). Fit a Stash part in the Upkeep garage or the Market (1 credit, a legendary 2), trade it, or sell it to the bank (half value, minimum 1: drones and weapon upgrades are worth 3, legendaries 5, other parts 2). A broken part sells for half of that (minimum 1) and can be traded; it can't be fitted until repaired.

**The lots.** Four lots are laid out, face up from the start of the step. A New Robot lot is a real robot, face up (stats, weapon, quirk, the bookie's band). In rounds 1–5 at least one lot is a robot. From round 2, every other round announces a legendary for the next round, where it takes the last lot.

1. Every team bids on all 4 lots at once, in secret, with at most the credits it has, and locks its bids. Until every team has locked, a team that already locked may still change its bids (or trade, or sell); that takes its lock off and it locks again (the same for the host bid, a tie rebid, and bets and fight-card bids in the Bets step). When everyone has locked, the bids are final.
2. Lots are resolved in order: the highest bid pays the bank and takes the lot; everyone else keeps their credits.
3. **Tie:** only the tied teams rebid in secret, adding to their first bid (only with credits not already bid on later lots). **Sovereign Foundry** wins any lot tie it is in, without a rebid (not the host bid). If a rebid ties again with nobody adding, the team with less fame wins.
4. No bids: the lot goes back (an unsold robot to its deck, a legendary comes back later).
5. **Botched Install:** before anything is fitted, a team holding Botched Install may wreck a rival's won part (normal defence applies; it can also demand a payoff instead). A botched part is scrapped; the winner gets half its bid back and the saboteur 1 credit.
6. **Installs:** a won part with only one robot that can take it goes on at once; for a few seconds you can undo that (then fit it or keep it in your Stash). With two or more robots that can take it (21 Nov, T47) the game asks which robot first, or Keep in Stash; no answer in 20 s: the one it helps most, then the same few seconds to undo or move it. A part no robot can take goes to your Stash. A swapped-out module or armour goes to the Stash. New crew joins your team.

**2. Host bid.** A separate sealed bid with the credits you have left; ties are rebid the same way. The winner pays, becomes host and gains **+1 fame** at once, unless it is the sole fame leader (Apex Media +2 credits). No bids: a random team hosts. With the host bid you also name a **robot count**: 1 or 2 robots per side. Only the winning host's count is used, and only for a normal duel. Calling 2 costs the host 1 credit; each invited team sends up to 2 ready robots; if the fight ends up uneven (2 vs 1) the host loses its +1 host fame.

## 7. Arena phase

One fight per round. Most fights are duels; Arena cards turn them into events. The round's format is announced on screen before anyone is picked (T56): a yellow banner in the pit and a headline in the note (2v2 TAG TEAM, GRAND FINAL, FREE-FOR-ALL, MIRROR DUEL, 2 ROBOTS PER SIDE, + HOUSE ROBOT, the arena when it is not open floor); a plain duel on open floor is one quiet line.

**1. Host step.** Starting with the host and going clockwise, teams may play Arena cards: the host may play **Mirror** (each robot fights as 2 copies; afterwards it keeps the damage of its healthiest copy) or **Unleash the House Robot** (a neutral heavy-gun robot drops in and attacks whoever is closest); any team may play **Grand Melee** (a free-for-all for every team with a ready robot; host +1 fame when it happens). Events set up on Intrigue turns also apply: **Tag Team Licence** (2v2, you pick your ally; refusing costs the ally 1 fame) and **Grand Final** (gate 10: the two fame leaders vs the other two, double fame).

**2. Invitations.** In a duel the host invites 2 teams (it may invite itself); other teams may offer the host a deal to be invited or left out, paid only if the host does it. Each invited person sends one of their ready robots (30 seconds; no answer: its strongest ready robot goes, T47). In a duel an invited team may decline for −1 fame and a team with a ready robot steps in. A team with no ready robot declines automatically (−1 fame); in an event it sits out. **Who steps in (T59, 22 Nov):** when two teams with a ready robot could step in, the host picks which (a person host: a question, 30 seconds, no answer = the team with the most fame, then seat order; an AI host: the team it would rather see in the fight, as it weighs its invitations). With one such team it steps in without a question. A team that steps in for a decline sends its strongest ready robot; one that steps in for a team without a ready robot picks its robot as an invited team does. Events can't be declined. With fewer than 2 sides there is no fight this round.

**3. Appearance money.** Each invited team gets 2 credits, plus 2 per Fan token on its robot (6 for a Fan Favourite), once per team.

**4. Bets.** The bookie runs up to 200 test fights of the visible builds on the host's PC (face-down cards stay hidden) and shows each side in a band; too few in time (under 40) and it uses its formula. The screen always says what the odds rest on: "odds from 158 test fights", "(stopped early: clear favourite)", or "only 26 test fights: odds from the formula" (T56). Each team may bet 1–3 credits on one side (Lucky Seven: 5), but not against its own robot. **Bets are public** and update live as anyone clicks; when a team changes its bet, everyone who already locked is un-locked so they can react (no timer). The Hacker and a Sniper's Scope each show one face-down card on a rival robot.

**Fight-card auction.** At the same time, 2 cards from the Auction deck are turned up. Every team may make a **sealed bid** on each (a 🔥 shows a card is wanted: 3+ credits bid on it in total, or 2+ teams bidding). Everyone locks bet and bids together; until the last team locks, a locked team may still change them (which unlocks it). The bets are paid first, then each card goes to its highest bid, which pays its bid (minimum 1 credit); a team wins at most **1 card per fight**, and a tie goes to the team with less fame (equal fame: nobody). A won card is for **this fight only** (no fame gate); unused or unclaimed cards are discarded. The bookie's odds ignore the cards. **Swap the Entry** is used right after the auction and changes which robot a team sends (bets and odds stay).

| Band | Win chance | A winning bet returns |
| --- | --- | --- |
| Heavy favourite | 75% and up | 1.33× the stake (1:3) |
| Favourite | 58–75% | 1.5× (1:2) |
| Even | 42–58% | 2× (1:1) |
| Underdog | 25–42% | 3× (2:1) |
| Heavy underdog | under 25% | 4× (3:1) |

A losing bet goes to the bank (Lucky Seven gets 1 credit back; its winning bets pay one band better). A draw or a House Robot win refunds every bet. An Underdog or Heavy underdog win is an **UPSET!**

**5. The fight.** Face-down cards and garage sabotage are revealed, the robots roll in, a 3-second countdown, then the auto-battle. Drag the **live fight card** you won at auction into the fight: Remote Trigger, Pilot Waypoint, Target Overclock, Field Engineer, Oil Canister or EMP Grenade. After 60 seconds (+30 s per robot beyond two) sudden death starts: over 20 seconds the walls close in to a small box, then the floor overheats and every robot loses health faster and faster (armour doesn't help) until one side falls.

**6. Results.** Every team on the winning side gains **1 fame** (2 in a Grand Final), once per team, and no prize money. Each winning robot gets a Fan token; its 3rd (Apex: 2nd) makes it a **Fan Favourite**: +1 fame. A House Robot win or a draw gives nobody fame. Each fighter adds its seconds in the arena to its battle time (section 8). A spared loser keeps at most half its health as damage.

**7. Fate: spare or scrap.** The host judges every losing robot, one at a time, first knocked out first. The losing team may offer the host a deal to spare it, rivals to scrap it; the host takes the offers of the side it picks. The host's own robot and Fan Favourites are always safe; before any offer, each owner sees which of its losing robots are safe and which the host decides. Offers are only paid by the side the host picks. An AI host leans to scrap a robot of a team that leads or is close to it in fame (most of the time) and then needs spare offers worth 2 credits more than the scrap offers to spare it; without that lean, scrap offers must be worth 2 credits more than the spare offers. After the decision the owner (and everyone who made an offer) is told why. A scrapped robot is gone (its card goes back to its deck); 2.0 (T38): its parts go to its owner's Stash, and a part from a zone that was broken at that moment comes back broken (weapon upgrades belong to the Weapon zone, the Power kit to Drive, everything else to Body); Vulture Salvage gets 2 credits; a team left without robots gets no free robot: it wins one in the Market.

**8. Scrap Crate.** Then each losing team draws 3 of the 7 Scrap Crate items and keeps 1 (Vulture Salvage keeps 2): Salvaged Plate, Hull, Servo, Gear or Sights (+1 armour, health, speed, turret or accuracy level, ⚡1, gone for good when it breaks; it goes on the losing robot, else another robot, else the Stash), Scrap Patch Kit (repair 30 damage) or Black-Box Tape (draw 1 Intrigue card, +1 credit).

## 8. Robots and parts

A robot has 7 stats from 0 to 4 (health, armour, speed, turret turn, firepower, accuracy, bullet speed) and these slots:

| Slot | Limit | Notes |
| --- | --- | --- |
| Weapon | 1, for life | Gun (medium, heavy, rapid or burst calibre), laser, mortar, saw blades, spinner, flamethrower, railgun. Twin Turret adds a second weapon at 60% firepower |
| Weapon upgrade | 1 | Only for its weapon: Match-grade Barrel, Focusing Lens, Serrated Blade, Ricochet Rig, Napalm Mix, Cluster Shells |
| Armour | 1 | Heat Shield, Ablative Plating, Reactive Spikes, Composite Mesh |
| Module | 1 | 12 modules (shield, decoy, EMP, hook, flipper, mines, repair, self-destruct, smoke, reflective, jump jets, oil slick) plus the legendary Quantum Shield |
| Helper drones | up to 3 | Medic, Waller, Spotter, Gun, Bodyguard, Jammer. Fortress: 4 |
| Stat upgrades | max level 4 per stat | Tuned Engine, Turret Motor, Targeting Chip, Reinforced Hull |

- **No weapon swaps:** a robot keeps its weapon; a part only fits robots it suits. A gun may change calibre (the game warns which stats stop or start mattering). Want another weapon: get another robot, or fit the Twin Turret.
- **Market robot cards** come pre-built with a drive and a processor (fixed) and a quirk: Juggernaut (Showstopper), Wasp (Hotshot), Sniper (Scope), Ricochet (Trick Shot), Brawler (Grudge), Artillery (Underrated), Hookshot (Sticky Fire), Turncoat (Treacherous), Slick (Fireproof), Fortress (Bastion), Tinker (Cunning); legendary Railgunner (Headline Act). A module swap keeps the quirk.
- **Strain (⚡) and reliability.** Every part shows its strain. In a fight a robot can **malfunction** (8% per ⚡, ×0.6 per Chief Engineer on it, at most 90%) and each part can **break** (3.5% per ⚡ of that part, more when the robot carries over 4 ⚡, halved per Chief Engineer). A broken part stops working for the rest of the fight and stays broken until repaired in Upkeep; a broken salvaged item is gone for good. Each Chief Engineer works on one robot (max 3 per robot).
- **Damage and battle wear.** Damage stays on a robot between fights. Every second a robot has ever fought adds to its battle time, and its repairs cost ×(1 + battle time / 60 s), for good: after about 60 seconds of fights its repairs cost double.
- **2.0: bends, cracks and saw cuts** (Kev, 21 Nov): in every fight hits bend, crack and saw parts (spinner bars, spears and tails kink, plates fold into the wheels, discs warp, piercing hits crack metal, saws cut grooves). These marks stay on the robot from fight to fight until the zone they are in (Drive, Weapon, Body) is repaired. A mark alone does not count as damage (Kev, 21 Nov): it shows on the card, repairing it is optional (1 repair action), the AI ignores it.
- **2.0.1: pieces that fly off** (Kev, 30 Nov: "looks very good, put it in"). Every robot can lose its own piece in a fight (Gyro its shell, Buzzkill one arm of its bar, Scavenger its hopper, Tarantula up to three legs). The piece lies on the floor for the rest of the fight and the robot fights differently without it. After the fight the piece stays lost: the robot's card shows it without the piece, with a red tag naming it ("SHELL LOST"), and its zone counts as broken (the Weapon; Tarantula's legs: the Drive) until that zone is repaired in Upkeep, at the price of a broken zone (2 repair actions). The repair puts the piece back. The bookie's test fights start the robot without its piece.
- **2.0.1: damage you can see.** Each zone (Drive, Weapon, Body) is drawn new, scuffed, dented or torn open, in the fight and on the card; the zone tags say it too ("⚔ WEAPON · DENTED · 42%"). A counted-out robot is drawn as a sooty wreck. Drawing only: it does not change who wins. A repaired zone looks new again.
- **2.0.1: body shapes.** Eight robots have their own shape, real in the fight (collision outline, weight, wheels and plates): Bricklayer wide, Hornet narrow, Vertigo a wedge, Thwacker round, Snapjaw an L, Buzzkill a T, Angler a fork open at the back; Thumper stays square. Snapjaw's arm, Buzzkill's tail and Angler's prongs are Body pieces with fewer hit points that can be torn off. The other 25 robots keep their old shape for now.
- **Size.** A robot's frame grows with its strain: Light (0–2 ⚡), Medium (3–4), Heavy (5–6), Titan (7+). Bigger is easier to hit.
- **How strong is my robot?** Every robot shows the bookie's band vs the field (its average chance against every robot of the other teams). Market lots show how a part would move that band. Counter tags show ▲ strong vs / ▼ weak vs weapon types, measured in the fight simulator. Scout and sparring: section 4.

## 9. Winning

The first team at **12 fame** when the game checks wins. The checks: at the end of the Intrigue phase (after all 4 turns, so a team that gets there mid-Intrigue can still be pushed back), after the Market auction, after the host bid, and after each spare/scrap decision and Scrap Crate. A red 🏁 pill in the top bar shows every team 2 or 1 fame from winning (the log says so too). If more than one team is there, the one with the most fame wins; still tied, the one with the most credits. The host can start a rematch.

## 10. Online play

- **Start:** the host clicks 🌐 Online → Host a game and sends the invite link. Players open it, type a name, pick a colour and press Ready. Seats nobody takes are played by the AI. A person's team carries their name.
- **The host's browser runs the game.** Everyone else sees the same table from their own seat: own hand, own bids, own questions. Hidden from others: hand cards, deck order, sealed bids, face-down cards.
- **Same time:** Upkeep, the Market's trade-and-bid step, host bid, bets, robot picks and the next-round button wait until every person is done ("Waiting for …"). Intrigue turns and the starter draft go one person at a time.
- **Timers on questions** (Kev, 20 Nov; solo too): every question to one player that holds up the table (an offer, a threat, a backing request, a Tag Team offer, the second robot, a deal panel, the host picking the fighters or deciding spare or scrap, ...) counts down: 20 s, 30 s for a question in the box (ticks or a list), 45 s for a deal panel. No answer in time: the safe default (refuse, no deal, no swap, just one robot; a forced choice: what the AI or the host's Skip would do), and a ⌛ line in your log says what was decided. The clock starts when the question is on your screen and stops while the game is paused. Steps where everyone acts at once (Upkeep, Market, bids, bets, sponsor bids, the draft, sending a robot) have no timer: if someone keeps the table waiting there, the host gets 🔔 Nudge and ⏭ Skip buttons (Skip takes the default answer for that step). The table of every question: docs/robocus-2.0.1-screen.md (T31).
- **Drop-outs:** the game pauses until the player is back (same link, same name). The host can let the AI take the seat instead.
- **Save:** the game saves at the start of every round; the host downloads it from the 🌐 badge (💾 Save game) and can load it in the lobby of a new room (same names get the same seats).
- **Fights** run on every screen in sync; live combat cards land at the same moment for everyone.

## 11. Not in the game yet (from draft v0.1)

These were in the 5 Nov draft but the published game does not do them. Kev to decide: build them, or drop them from the rules.

- **Close call and Scrapped bets** (2:1): only bets on a side exist.
- **Fame cost for scrapping:** the draft charged the host 1 fame per Fan token on a scrapped robot, and losing a Fan Favourite cost its owner 1 fame. In the game a Fan Favourite simply can't be scrapped, and nothing else costs fame.
- **Parts back after a scrap:** in the game a scrapped robot's parts are lost with it.
- **Tie-break fights** at 12 fame: the game uses most fame, then most credits.
- **Invitations one team at a time** (and the 2v2 invite pairing): the host picks both teams at once.
- **Fitting parts only in the open market** (Kev, 5 Nov): the game also lets you fit Stash parts in Upkeep.
- **Selling robots and crew to the bank:** only Stash parts can be sold to the bank.
- **Soft timers and voting to move on:** replaced by timers on one player's questions (20 Nov) plus the host's Nudge and Skip for the steps everyone plays at once.
- **Robot-count wager of 3** and the Mirror with 3 copies: the game uses 1–2 robots per side and 2 copies.
- **Breaks only on legendaries and parts worth 4–5:** in the game every part can break, at a rate set by its strain.

The Spartacus rules come from the [Universal Head rules summary v4.1](https://www.orderofgamers.com/downloads/Spartacus_v4.1.pdf).

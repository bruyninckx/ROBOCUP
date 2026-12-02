// ROBOCUS Damage Lab engine (beta sandbox). Top-down rigid-body sim on planck.js (Box2D port).
// Robots are built from parts: every part has its own HP; outer parts are physics fixtures that tear off
// and become debris, inner parts (battery, motors, radio, weapon motor) are hit through the hull.
// Deterministic: fixed 120 Hz step and the seeded RNG only (no Math.random in here).
(function (root) {
  'use strict';
  // deterministic maths (dmath.js) must be in place before planck loads: node does it here, pages load dmath.js first
  if (!root.planck && typeof require !== 'undefined') require('./dmath.js').install();
  else if (!Math.__dmath && typeof console !== 'undefined') console.warn('ROBOCUS: dmath.js was not loaded before planck.js: fights may differ between browsers');
  const pl = root.planck || (typeof require !== 'undefined' ? require('planck') : null);
  const V = (x, y) => pl.Vec2(x, y);
  // tuning knobs: dmg = global damage scale, other keys = damage multiplier per cause (weapon key)
  const TUNE = { buzzsaw: 1, sawrocket: 1, rocket: 1, harpoon: 1, dmg: 0.68, spinner: 1.15, drum: 0.62, flipper: 1.6, hammer: 0.75, crusher: 1.5, medium: 0.8, flame: 0.72, glove: 0.85, spear: 0.9, flail: 1.25 };
  const NOKNOB = { squeeze: 1, strain: 1, wrench: 1, dronegun: 1, dronelaser: 1, popper: 1, mine: 1, boom: 1, ram: 1, wall: 1, spikes: 1, floorsaw: 1, debris: 1, impact: 1, spikeplate: 1, ceiling: 1, piston: 1 };
  // arcade knobs: knock = extra knockback from weapon hits, fly = how far torn-off parts fly
  const ARC = { flyoff: false, knock: 1, fly: 2, events: true, crates: true, omni: 0.75, omniFace: 1, ff: 0.35, cx: { slide: false, under: false, crush: false, gut: false, crack: true, frag: true, bend: true, grindout: true, count: false }, pk: {}, chipNim: { f: 1.25, v: 1.2, turn: 1.5, maxLv: 1 } };   // chipNim (Kev, 9 Nov): tuning chips make a level 0/1 frame nimble // pk: 2.0 part potency knobs, e.g. pk.medic = 0.5 (default 1) // ff = friendly fire in 2v2
  const DT = 1 / 120, G = 9.8, HALF = 4; // arena is 8 x 8 m, centred on 0,0
  const TAU = Math.PI * 2;
  // Contact experiments (Kev, 11 Nov): what a bump does depends on where and how it lands. Four switches in ARC.cx, all off by default:
  // with every switch off, fights are bit-identical to before. slide = grip breaks on a hard side / corner hit (T-bone, spin-out);
  // under = a low nose gets under a higher edge and props it up (those wheels lose the floor, can tip a narrow robot);
  // crush = a robot squeezed between a pusher and a wall (or two robots) takes damage while it is held; gut = hits on a hull side whose plate was torn off go deep.
  const CXK = { slideV: 0.45, slideW: 3.2, slideMu: 0.25, slideGrip: 0.5, spinKick: 0.5, spinOut: 1.9, underJ: 8, underPush: 1.3, underMax: 2.2, underCd: 2.5, tipT: 0.6, tipK: 2.2, crushF: 260, crushT: 0.3, crushD: 5, gutK: 1.8, gutMin: 3 };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const wrap = a => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
  function mkRng(seed) {
    let s = (seed >>> 0) || 1;
    return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // ---------- Parts catalogue ----------
  const CHASSIS = {
    light: { hl: 0.34, hw: 0.27, mass: 26, hp: 160, force: 330, vmax: 5.0, label: 'Light' },
    medium: { hl: 0.40, hw: 0.31, mass: 38, hp: 220, force: 450, vmax: 4.4, label: 'Medium' },
    heavy: { hl: 0.46, hw: 0.36, mass: 54, hp: 290, force: 600, vmax: 3.8, label: 'Heavy' },
    huge: { hl: 0.52, hw: 0.4, mass: 64, hp: 330, force: 760, vmax: 3.6, label: 'Huge (level 4)' }, // end-game frames: bigger robot, bigger target
    giant: { hl: 0.66, hw: 0.5, mass: 95, hp: 420, force: 1050, vmax: 3.0, label: 'Giant (house robot)' }, // the House Robot only
  };
  // drives from the Battleground: kb = knockback taken, strain = malfunction risk
  const DRIVES = {
    '2wd': { label: '2 wheels (nimble)', n: 2, kb: 1, strain: 0, mass: 0 },
    '4wd': { label: '4 wheels (grip)', n: 4, kb: 1, strain: 0, mass: 4 },
    tracks: { label: 'Tank tracks (planted, slow)', n: 2, kb: 0.5, strain: 0, mass: 10, d: 'Huge grip, shrugs off half the knockback, pushes like a bulldozer. Slower.' },
    omni: { label: 'Omni wheels (strafes)', n: 4, kb: 1.35, strain: 1, mass: 4, d: 'Slides sideways while it faces the enemy. Light grip: gets thrown around more.' },
    boost: { label: 'Overboost thrusters (dash)', n: 2, kb: 1, strain: 1, mass: 6, d: 'Rocket at the back: a 0.6 s dash every 4.5 s. Turns slowly.' },
    legs: { label: 'Six legs (walker)', n: 6, kb: 0.8, strain: 1, mass: 8, d: 'Level 4: walks on six legs. Strafes while facing the enemy, ignores oil, keeps walking on two legs. Slower than wheels.' },
  };
  // AI processors from the Battleground
  const PROCS = {
    standard: { label: 'Stock controller', strain: 0, d: 'Plain AI.' },
    zigzag: { label: 'Zigzag evasion chip', strain: 1, d: 'Weaves in on sharp diagonals and jukes incoming shots.' },
    kiter: { label: 'Kiter logic chip', strain: 1, d: 'Hit and run: backs off after every hit, gunners keep their distance.' },
    flanker: { label: 'Flanker chip', strain: 1, d: 'Swings wide round the enemy weapon and goes for its sides and back: hits there do +25% (BACKSTAB!).' },
    rammer: { label: 'Rammer aggression chip', strain: 1, d: 'Chases with a lead, never backs off, high-speed rams hit hard and stun.' },
  };
  // modules from the Battleground (one per robot)
  const MODULES = {
    none: { label: 'No module', strain: 0, mass: 0 },
    shield: { label: 'Energy shield', strain: 1, mass: 4, d: '30 HP bubble, recharges 8 HP/s after 3 s without a hit.' },
    emp: { label: 'EMP burst', strain: 2, mass: 4, d: 'Stuns the enemy within 1.5 m for 1.8 s (drive and weapon dead). Every 10 s.' },
    grapple: { label: 'Grappling hook', strain: 2, mass: 4, d: 'Yanks the enemy towards you from up to 3.2 m. Every 6 s.' },
    jets: { label: 'Jump jets', strain: 2, mass: 5, d: 'Leaps 1.6 m clear when the enemy gets close. Every 5 s.' },
    oil: { label: 'Oil slick', strain: 1, mass: 3, d: 'Leaves oil puddles: robots in them slide and spin.' },
    mines: { label: 'Mine layer', strain: 1, mass: 4, d: 'Drops a mine every 3 s while driving (max 3), 22 damage blast from below.' },
    repair: { label: 'Repair drone', strain: 1, mass: 3, d: 'Patches the robot up after 1.5 s without being hit.' },
    boom: { label: 'Self-destruct core', strain: 1, mass: 5, d: 'Below 30% it charges and blows up: 50 damage around it, its own armour and weapon fly off.' },
    tow: { label: 'Tow cable', strain: 1, mass: 4, d: 'Hooks the enemy and slings it into the nearest wall (a slam). Every 8 s.' },
    jam: { label: 'Sensor scrambler', strain: 1, mass: 2, d: 'Scrambles the enemy\'s sensors within 3 m: it steers haywire and its module is offline for 3 s. Every 6 s.' },
    quantum: { label: 'Quantum shield', strain: 2, mass: 3, d: 'Once per fight, below 40%: 3 s of no damage.' },
    smoke: { label: 'Smoke screen', strain: 0, mass: 2, d: 'At 50%: a 4 s smoke cloud. Guns spray, the enemy loses track of it.' },
    popper: { label: 'Pop-up flipper', strain: 2, mass: 5, d: 'On contact: 14 damage, throws the enemy back, 0.8 s stun. Every 3 s.' },
  };
  // helper drones (Battleground helpers + new ones). Not part of a robot's weight; up to 3 per robot, 1 strain each.
  // physical: a solid disc that robots bump into; the others hover (only shots, beams, flames, saws and swinging weapons reach them)
  const HELPERS = {
    medic: { label: 'Medic drone', hp: 45, r: 0.1, mass: 3, col: '#4CC26A', ic: '+', d: 'Hangs behind its robot and patches it up: chassis +4 HP/s, parts +3 HP/s, puts out battery fires and restarts a burnt-out motor after 9 s, while it stays close.' },
    fieldmedic: { label: 'Field hospital medic', hp: 45, r: 0.1, mass: 3, col: '#2FD27A', ic: '+', d: 'Hangs behind its robot and patches it up: chassis +4 HP/s, parts +3 HP/s, puts out battery fires and restarts a burnt-out motor after 9 s, while it stays close.' },  // legendary (ROBOCUS 2.0): a medic drone that always runs at full strength
    gunner: { label: 'Gun drone', hp: 45, r: 0.1, mass: 3, col: '#E8C547', ic: 'G', d: 'Orbits its robot and fires 2 small shots per second at the enemy.' },
    laser: { label: 'Laser drone', hp: 40, r: 0.1, mass: 3, col: '#FF5A3C', ic: 'L', d: 'Hangs back about 2 m and burns the enemy with a thin beam that heats parts up.' },
    booster: { label: 'Booster drone', hp: 60, r: 0.11, mass: 4, col: '#FF8A2A', ic: 'B', d: 'Docks on the back and pushes: +50% push, +15% speed, weapon overdrive (+8% damage) and a nitro kick every 7 s when lined up.' },
    blocker: { label: 'Blocker drone', hp: 150, r: 0.17, mass: 10, col: '#8E9088', ic: 'X', physical: true, d: 'Heavy armoured disc that throws itself in front of the enemy: takes the charges, hits and shots.' },
    bodyguard: { label: 'Bodyguard drone', hp: 90, r: 0.13, mass: 4, col: '#47A8FF', ic: 'U', d: 'Hovers between its robot and the enemy weapon: takes 40% of every hit for it and eats bullets, beams, flames and saw discs.' },
    waller: { label: 'Waller drone', hp: 45, r: 0.1, mass: 3, col: '#7FD1CC', ic: 'W', d: 'Every 4.5 s raises an energy wall towards the enemy for 3.5 s: stops shots and charges.' },
    spotter: { label: 'Spotter drone', hp: 35, r: 0.09, mass: 2, col: '#B266FF', ic: 'S', d: 'Marks weak spots: +25% damage, guns 40% more accurate, sees through smoke.' },
    jammer: { label: 'Jammer drone', hp: 40, r: 0.1, mass: 3, col: '#D24B3A', ic: 'J', d: 'Flies in close to the enemy: its turret turns at 45%, spinners spin up and weapons reload half as fast, its module is blocked.' },
  };
  const MOTORS = { std: { label: 'Standard', f: 1, heat: 1, mass: 0 }, hot: { label: 'Hot-wound (+35%)', f: 1.35, heat: 1.9, mass: 3 },
    oc: { label: 'Overclocked (+35%, no extra heat)', f: 1.35, heat: 1, mass: 0 } };   // ROBOCUS 2.0 Overclock card, BAL.cards.ocMode 'noheat'
  // chassis outlines: not everything has to be a box. Angled faces make hits glance off.
  const SHAPES = {
    box: { label: 'Box', d: 'Plain box: most room, square corners catch everything.' },
    chamfer: { label: 'Chamfered box', d: 'Corners cut off: spinners and rams glance off the corners, rolls back over a bit easier.' },
    wedge: { label: 'Wedge nose', d: 'Narrow pointed nose: deflects frontal hits sideways, less to grab at the front.' },
    round: { label: 'Round shell', d: 'Eight-sided shell: hard to grab or hit square, and it rolls back onto its wheels when flipped.' },
  };
  /* T75 (Kev, 30 Nov: "try to change the current robots slightly by changing their shapes, some L shape, some rectangular, narrow, wide etc,
   * to have more differentiation"). NEXT GEN ONLY: a fight with the next-gen switch on (S.ng: the fight option `shapes`, else `flyoff`).
   * Eight robots, one per shape; the same total weight, about the same size, the same weapon. kl / kw stretch the hull (length / width);
   * hullShape swaps the hull outline; hull(hl, hw) gives a hull of several pieces: the chassis (main, convex) and extra hull pieces (ext:
   * real parts on the robot's body, Body zone, fewer hit points than the chassis: the shape's soft spot, they can be torn off).
   * soft: where the shape's soft spot is (x in hl, y in hw), for the damage drawing (T74). Thumper stays square: the reference.
   * Off (the default, and every current-game fight): nothing here runs. */
  const rectP = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const ngoly = (cx, cy, rx, ry, n) => { const v = []; for (let k = 0; k < n; k++) { const a = (k + 0.5) / n * TAU - Math.PI; v.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); } return v; };   // T78b: a regular n-gon (an ellipse if rx != ry)
  const NG_BODY = {
    Bricklayer: { shape: 'wide', kl: 0.88, kw: 1.14,   /* T81: 0.8 x 1.25 -> 0.88 x 1.14 */ soft: [0.6, -1] },   // a wide, low dozer: room for the crane, hard to turn round; soft spot: its long flanks
    Hornet: { shape: 'narrow', kl: 1.22, kw: 0.8, soft: [-1, 0] },        // a long thin dart behind the spear; soft spot: the long tail end
    Vertigo: { shape: 'wedge', hullShape: 'wedge', soft: [1, 0] },          // a wedge nose round the disc; soft spot: the thin nose
    Thwacker: { shape: 'round', hullShape: 'round', soft: [-1, 0] },       // a round shell that spins its tail; soft spot: the tail root at the back
    Snapjaw: { shape: 'L', soft: [-0.65, -0.6], hull: (hl, hw) => ({ main: rectP(-0.3 * hl, hl, -hw, hw), ext: [{ label: 'Hook arm', v: rectP(-hl, -0.3 * hl, -hw, -0.15 * hw) }] }) },   // jaws on a full-width front; one arm runs back along the left side
    Buzzkill: { shape: 'T', soft: [-1, 0], extHp: 0.5, hull: (hl, hw) => ({ main: rectP(0, hl, -1.1 * hw, 1.1 * hw), ext: [{ label: 'Tail', v: rectP(-hl - 0.06, 0, -0.5 * hw, 0.5 * hw) }] }) },   // a wide crossbar under the bar, a thin tail behind (tuned: tail 0.76 -> 1.0 of the hull's half width, its hit points 0.32 -> 0.5 of the chassis's)
    Angler: { shape: 'fork', soft: [-0.7, 0.7], hull: (hl, hw) => ({ main: rectP(-0.15 * hl, hl, -hw, hw), ext: [{ label: 'Prong (left)', v: rectP(-hl - 0.06, -0.15 * hl, -hw, -0.42 * hw) }, { label: 'Prong (right)', v: rectP(-hl - 0.06, -0.15 * hl, 0.42 * hw, hw) }], noRear: true }) },   // a U open at the back: it trawls robots behind it
    /* T78a (30 Nov, Kev: "start new body shape for 25"): thirteen more, batch A. exact: wheels, tracks and plates follow the outline where it
     * really is (the width at that x, not the widest point), plates cover the stretch where that side is at least plateK of its widest, the
     * front and rear plates are as wide as the hull is there, and the top plate is the chassis outline shrunk. (The eight above keep their own
     * rules, so their fights do not change.) */
    Forklift: { shape: 'stepped', exact: true, soft: [-0.8, 0.6], extHp: 0.45, hull: (hl, hw) => ({ main: rectP(-0.3 * hl, hl, -1.06 * hw, 1.06 * hw), ext: [{ label: 'Rear deck', v: rectP(-hl - 0.04, -0.3 * hl, -0.85 * hw, 0.85 * hw) }] }) },   // a broad fork deck, the counterweight on a narrower step behind it; the rear wheels sit in the steps
    Mincer: { shape: 'U (open at the front)', exact: true, soft: [0.8, -0.72], extHp: 0.4, hull: (hl, hw) => ({ main: rectP(-hl, 0.3 * hl, -hw, hw), ext: [{ label: 'Prong (left)', v: rectP(0.3 * hl, hl, -hw, -0.45 * hw) }, { label: 'Prong (right)', v: rectP(0.3 * hl, hl, 0.45 * hw, hw) }] }) },   // a grinder on the tip of each prong: robots get pulled into the gap and ground from both sides
    Popcorn: { shape: 'hexagon', exact: true, plateK: 0.8, soft: [0, -1.08], hull: (hl, hw) => ({ main: [[-hl, -0.65 * hw], [0.02 * hl, -1.08 * hw], [hl, -0.65 * hw], [hl, 0.65 * hw], [0.02 * hl, 1.08 * hw], [-hl, 0.65 * hw]], ext: [] }) },   // a flat front for the flipper, flanks angled back from a point in the middle: side hits glance off
    Scythe: { shape: 'asymmetric', exact: true, soft: [0.7, -0.55], hull: (hl, hw) => ({ main: [[-hl, -hw], [0.38 * hl, -hw], [hl, -0.3 * hw], [hl, 1.04 * hw], [-0.72 * hl, 1.04 * hw], [-hl, 0.72 * hw]], ext: [] }) },   // one strong shoulder (right), the left front corner cut away: the blade folds into the cut and sweeps out of it
    Wrecker: { shape: 'cross', exact: true, soft: [0, -0.9], extHp: 0.4, hull: (hl, hw) => ({ main: rectP(-hl, hl, -0.55 * hw, 0.55 * hw), ext: [{ label: 'Left arm', v: rectP(-0.42 * hl, 0.42 * hl, -1.14 * hw, -0.55 * hw) }, { label: 'Right arm', v: rectP(-0.42 * hl, 0.42 * hl, 0.55 * hw, 1.14 * hw) }] }) },   // a plus: a long spine and two short side arms; the wheels sit in the four corners, the flail swings over it all
    Blacksmith: { shape: 'anvil (trapezoid)', exact: true, soft: [-1, 0.55], hull: (hl, hw) => ({ main: [[-hl, -0.62 * hw], [0.5 * hl, -1.08 * hw], [hl, -1.08 * hw], [hl, 1.08 * hw], [0.5 * hl, 1.08 * hw], [-hl, 0.62 * hw]], ext: [] }) },   // a broad anvil face at the front for the tongs, tapering back to the forge: the face overhangs the tracks
    Corkscrew: { shape: 'bullet (long, tapered tail)', exact: true, kl: 1.12, kw: 0.88, soft: [-1, 0.3], hull: (hl, hw) => ({ main: [[-0.4 * hl, -hw], [hl, -hw], [hl, hw], [-0.4 * hl, hw], [-hl, 0.38 * hw], [-hl, -0.38 * hw]], ext: [] }) },   // a long ram body behind the drill, its tail drawn in to a short flat end
    Mauler: { shape: 'diamond', exact: true, kl: 1.15, kw: 1.02, plateK: 0.75, soft: [-1, 0], hull: (hl, hw) => ({ main: [[-hl, 0], [-0.3 * hl, -hw], [0.3 * hl, -hw], [hl, 0], [0.3 * hl, hw], [-0.3 * hl, hw]], ext: [] }) },   // pointed at both ends between its tracks: rams glance off the points, the flail spins over it
    Gyro: { shape: 'round (inside the shell)', exact: true, soft: [-1, 0], hull: () => { const r0 = 0.386, v = []; for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * TAU - Math.PI; v.push([Math.cos(a) * r0, Math.sin(a) * r0]); } return { main: v, ext: [] }; } },   // its body under the shell is round now too (the shell is the same size): seen when the shell flies off
    Pincher: { shape: 'H', exact: true, ngK: 0.93,   /* T81: next-gen-only power dial */ soft: [-0.8, 0.75], extHp: 0.22, hull: (hl, hw) => ({ main: rectP(-0.4 * hl, 0.62 * hl, -hw, hw), ext: [{ label: 'Left horn', v: rectP(0.62 * hl, hl, -hw, -0.5 * hw) }, { label: 'Right horn', v: rectP(0.62 * hl, hl, 0.5 * hw, hw) }, { label: 'Left heel', v: rectP(-hl, -0.4 * hl, -hw, -0.5 * hw) }, { label: 'Right heel', v: rectP(-hl, -0.4 * hl, 0.5 * hw, hw) }] }) },   // two rails and a bridge: the arms on the horn tips clap robots into the notch in front
    Whaler: { shape: 'boat (pointed bow)', exact: true, kl: 1.12, kw: 0.88, soft: [-0.85, -0.75], hull: (hl, hw) => ({ main: [[-hl, -0.8 * hw], [0.4 * hl, -hw], [hl, -0.18 * hw], [hl, 0.18 * hw], [0.4 * hl, hw], [-hl, 0.8 * hw]], ext: [] }) },   // a boat: a pointed bow with the harpoon in it, a flat stern
    Yoyo: { shape: 'drum (short, wide, round)', exact: true, ngK: 1.12,   /* T83: next-gen-only power dial (it was weak before next gen too) */ kl: 0.88, kw: 1.14, plateK: 0.8, soft: [0, -1], hull: (hl, hw) => { const v = []; for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * TAU - Math.PI; v.push([Math.cos(a) * hl / Math.cos(Math.PI / 8), Math.sin(a) * hw / Math.cos(Math.PI / 8)]); } return { main: v, ext: [] }; } },   // a short wide drum, like the yo-yo it throws
    Gaucho: { shape: 'arrow (rear wings)', exact: true, soft: [-0.6, 0.85], extHp: 0.4, hull: (hl, hw) => ({ main: [[-hl, -0.84 * hw], [0.55 * hl, -0.84 * hw], [hl, -0.36 * hw], [hl, 0.36 * hw], [0.55 * hl, 0.84 * hw], [-hl, 0.84 * hw]], ext: [{ label: 'Left wing', v: rectP(-hl, -0.15 * hl, -1.12 * hw, -0.84 * hw) }, { label: 'Right wing', v: rectP(-hl, -0.15 * hl, 0.84 * hw, 1.12 * hw) }] }) },   // a slim body with the nose saw on its point and two wings at the back, the rear wheels on the wing tips
    /* T78b (30 Nov, Kev: "start new body shape for 25"): the last twelve, batch B (same exact rules as batch A). Hull pieces get few hit
     * points (batch A: Pincher's four at 40% added too much), and hits on them feed the breakaway piece as chassis hits there did. */
    Grandmaster: { shape: 'oval', exact: true, ngK: 0.88,   /* T81: next-gen-only power dial */ soft: [-0.95, 0.3], hull: (hl, hw) => ({ main: ngoly(0, 0, hl, 1.04 * hw, 16), ext: [] }) },   // a smooth oval: the carousel of tools runs round its rim (tuned: a true disc, 0.93 of its length across, won +9.8)
    Orbiter: { shape: 'coin (notched flanks)', exact: true, soft: [0, 0.7], extHp: 0.12, hull: (hl, hw) => { const r = hl, yc = 0.66 * hw, xn = 0.3 * hl, al = Math.asin(yc / r), xe = Math.sqrt(r * r - yc * yc), main = [];
      for (let k = 0; k <= 6; k++) { const a = -al + 2 * al * k / 6; main.push([Math.cos(a) * r, Math.sin(a) * r]); } for (let k = 0; k <= 6; k++) { const a = Math.PI - al + 2 * al * k / 6; main.push([Math.cos(a) * r, Math.sin(a) * r]); }
      const lobe = (sx, sy) => { const v = []; for (let k = 0; k <= 5; k++) { const x = xn + (xe - xn) * k / 5; v.push([sx * x, sy * Math.sqrt(r * r - x * x)]); } v.push([sx * xn, sy * yc]); return v; };
      return { main, ext: [{ label: 'Rim lobe (front left)', v: lobe(1, -1) }, { label: 'Rim lobe (front right)', v: lobe(1, 1) }, { label: 'Rim lobe (back left)', v: lobe(-1, -1) }, { label: 'Rim lobe (back right)', v: lobe(-1, 1) }] }; } },   // a round top with a notch in each flank where its blades dock
    Hydra: { shape: 'wide (chamfered)', exact: true, kl: 0.88, kw: 1.14, soft: [-1, 0.6], hull: (hl, hw) => { const c = 0.45 * hw; return { main: [[-hl, -hw + c], [-hl + c, -hw], [hl - c, -hw], [hl, -hw + c], [hl, hw - c], [hl - c, hw], [-hl + c, hw], [-hl, hw - c]], ext: [] }; } },   // a low, broad turret base on its tracks: the arm and the side heads swing over it
    Lodestone: { shape: 'horseshoe', exact: true, kl: 1.08, soft: [0.75, -0.7], extHp: 0.35, hull: (hl, hw) => { const cx = -hl + hw, v = [[0.3 * hl, -hw]]; for (let k = 0; k <= 8; k++) { const a = -Math.PI / 2 - Math.PI * k / 8; v.push([cx + Math.cos(a) * hw, Math.sin(a) * hw]); } v.push([0.3 * hl, hw]);
      return { main: v.reverse(), ext: [{ label: 'Pole (left)', v: rectP(0.3 * hl, hl, -hw, -0.28 * hw) }, { label: 'Pole (right)', v: rectP(0.3 * hl, hl, 0.28 * hw, hw) }] }; } },   // a horseshoe magnet: round at the back, two poles at the front either side of the drum
    Scavenger: { shape: 'L', exact: true, plateSplit: true, kl: 1.06, kw: 0.96, soft: [-0.7, 0.55], extHp: 0.4, hopper: [-0.7, 0.4], hull: (hl, hw) => ({ main: rectP(-0.45 * hl, hl, -hw, hw), ext: [{ label: 'Hopper arm', v: rectP(-hl - 0.04, -0.45 * hl, -0.2 * hw, hw) }] }) },   // the intake across a full-width front, the hopper on a long arm down its right side (Snapjaw's arm is on the left; tuned: the first arm, longer and thinner, lost 14.5 points)
    Slingshot: { shape: 'narrow (coffin)', exact: true, kl: 1.08, kw: 0.92, soft: [-1, 0], hull: (hl, hw) => ({ main: [[-hl, -0.62 * hw], [-0.55 * hl, -hw], [0.45 * hl, -hw], [hl, -0.85 * hw], [hl, 0.85 * hw], [0.45 * hl, hw], [-0.55 * hl, hw], [-hl, 0.62 * hw]], ext: [] }) },   // a long body tapered at both ends: it flings itself prow first like a dart (tuned: the first, 1.12 x 0.88 with a 0.7 nose, lost 8.6)
    Railgun: { shape: 'narrow (long, straight)', exact: true, kl: 1.0, kw: 0.96,   /* T81: 1.2 x 0.78 -> 1.0 x 0.96 (the long carriage got flanked) */ soft: [-1, -0.7], hull: (hl, hw) => ({ main: [[-hl, -0.62 * hw], [-0.8 * hl, -hw], [hl, -hw], [hl, hw], [-0.8 * hl, hw], [-hl, 0.62 * hw]], ext: [] }) },   // a long straight carriage for the rails, a square nose, the back corners cut
    Tarantula: { shape: 'hexagon across (spider)', exact: true, kl: 0.88, kw: 1.14, soft: [-0.7, -0.5], hull: (hl, hw) => ({ main: [[-hl, -0.34 * hw], [-0.1 * hl, -hw], [hl, -0.64 * hw], [hl, 0.64 * hw], [-0.1 * hl, hw], [-hl, 0.34 * hw]], ext: [] }) },   // wider than long, widest at the middle legs, a narrow abdomen at the back (unlike Popcorn's, which is even front to back)
    Jukebox: { shape: 'arch (rounded front)', exact: true, soft: [-1, -0.8], hull: (hl, hw) => { const cx = hl - hw, v = [[-hl, -hw]]; for (let k = 0; k <= 8; k++) { const a = -Math.PI / 2 + Math.PI * k / 8; v.push([cx + Math.cos(a) * hw, Math.sin(a) * hw]); } v.push([-hl, hw]); return { main: v, ext: [] }; } },   // a jukebox: a box with a round arch at the front, where the turntable is
    Pogo: { shape: 'cross (four feet)', exact: true, soft: [0.55, -0.55], extHp: 0.35,   /* T81: feet 0.18 -> 0.35 */ hull: (hl, hw) => ({ main: rectP(-0.66 * hl, 0.66 * hl, -0.66 * hw, 0.66 * hw), ext: [{ label: 'Foot (front)', v: rectP(0.66 * hl, hl, -0.48 * hw, 0.48 * hw) }, { label: 'Foot (back)', v: rectP(-hl, -0.66 * hl, -0.48 * hw, 0.48 * hw) }, { label: 'Foot (left)', v: rectP(-0.48 * hl, 0.48 * hl, -hw, -0.66 * hw) }, { label: 'Foot (right)', v: rectP(-0.48 * hl, 0.48 * hl, 0.66 * hw, hw) }] }) },   // four short equal feet: it lands on its feet whichever way it comes down; the wheels sit in the notches between them
    Rotisserie: { shape: 'H (front notch)', exact: true, soft: [-0.85, -0.8], extHp: 0.22, hull: (hl, hw) => ({ main: rectP(-0.76 * hl, 0.6 * hl, -hw, hw), ext: [{ label: 'Spit horn (left)', v: rectP(0.6 * hl, hl, -hw, -0.5 * hw) }, { label: 'Spit horn (right)', v: rectP(0.6 * hl, hl, 0.5 * hw, hw) }, { label: 'Heel (left)', v: rectP(-hl, -0.76 * hl, -hw, -0.5 * hw) }, { label: 'Heel (right)', v: rectP(-hl, -0.76 * hl, 0.5 * hw, hw) }] }) },   // the pincers on the horn tips pull robots into the wide notch, over the flame: onto the spit (tuned: the first notch, twice as deep, 1.08 wide, won +9.0)
    Trebuchet: { shape: 'wedge (long)', exact: true, kl: 1.0, kw: 1.0,   /* T81: 1.06 x 0.95 -> 1 x 1 */ soft: [0.8, 0.55], hull: (hl, hw) => ({ main: [[-hl, -0.86 * hw], [-0.85 * hl, -hw], [0.4 * hl, -hw], [hl, -0.7 * hw], [hl, 0.7 * hw], [0.4 * hl, hw], [-0.85 * hl, hw], [-hl, 0.86 * hw]], ext: [] }) },   // a long low wedge, narrowing to the nose: the scoops slide under (tuned: the first, narrowing from the middle to 0.62 at the nose, 1.12 long, tucked its front wheels in and lost 14.8)
  };
  // T78a: the width of a convex polygon at x ([ymin, ymax]; x clamped into its length)
  function spanAt(P, x) { const xs = P.map(q => q[0]); x = clamp(x, Math.min(...xs), Math.max(...xs)); let a = 1e9, b = -1e9;
    for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], lo = Math.min(p[0], q[0]), hi = Math.max(p[0], q[0]); if (x < lo - 1e-9 || x > hi + 1e-9) continue;
      const y = hi - lo < 1e-9 ? null : p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0]); for (const yy of y == null ? [p[1], q[1]] : [y]) { a = Math.min(a, yy); b = Math.max(b, yy); } }
    return [a, b]; }
  const NG_EXT_HP = 0.32;   // an extra hull piece's hit points, as a share of the chassis's
  function hullVerts(shape, hl, hw) {
    if (shape === 'chamfer') { const c = hw * 0.38; return [[-hl, -hw + c], [-hl + c, -hw], [hl - c, -hw], [hl, -hw + c], [hl, hw - c], [hl - c, hw], [-hl + c, hw], [-hl, hw - c]]; }
    if (shape === 'wedge') return [[-hl, -hw], [hl * 0.15, -hw], [hl, -hw * 0.42], [hl, hw * 0.42], [hl * 0.15, hw], [-hl, hw]];
    if (shape === 'round') { const c = hw * 0.62; return [[-hl, -hw + c], [-hl + c, -hw], [hl - c, -hw], [hl, -hw + c], [hl, hw - c], [hl - c, hw], [-hl + c, hw], [-hl, hw - c]]; }
    return rect(0, 0, hl, hw);
  }
  const BATTERIES = { std: { label: 'Standard', hp: 50, mass: 6, p: 1 }, big: { label: 'Big (tough, heavy)', hp: 80, mass: 10, p: 1.08 } };
  // cat: spin (physical bar), front (front-mounted tool), top (overhead / turret, can't work upside down)
  const WEAPONS = {
    spinner: { label: 'Bar spinner', cat: 'spin', mass: 14, invert: true, d: 'A steel bar on a motor. Takes time to spin up, then every hit is pure kinetic energy. Hits push it back too.' },
    drum: { label: 'Drum', cat: 'front', mass: 12, invert: true, d: 'Spinning drum on the nose: kicks robots into the air.' },
    flipper: { label: 'Flipper', cat: 'front', mass: 10, invert: true, d: 'Gas-powered plate (12 shots of gas): throws robots, flips them over. Can self-right.' },
    hammer: { label: 'Axe hammer', cat: 'top', mass: 11, invert: false, d: 'Overhead axe: slow, hits from above, goes through the top armour. Can self-right.' },
    crusher: { label: 'Crusher', cat: 'front', mass: 12, invert: false, d: 'Hydraulic jaws: grabs, crushes through armour and drags the victim around.' },
    wedge: { label: 'Wedge (rammer)', cat: 'front', mass: 10, invert: true, d: 'Low steel wedge and strong motors: gets under robots and shoves them into hazards.' },
    glove: { label: 'Boxing glove', cat: 'front', mass: 11, invert: true, d: 'Spring-loaded glove on a scissor arm: one punch sends a robot across the arena.' },
    spear: { label: 'Spear', cat: 'front', mass: 9, invert: true, d: 'Long steel lance: lines up, dashes in and skewers straight through armour. Can snap off.' },
    flail: { label: 'Flail', cat: 'spin', mass: 15, invert: true, d: 'Spiked ball on a chain, swung round on a motor arm: wild, heavy hits from every side.' },
    rocket: { label: 'Rocket pod', cat: 'top', mass: 10, invert: false, rocket: { reload: 4, dmg: 22 }, d: 'Slow reload, homing rocket you can see coming: the blast throws robots and rips parts off. Can be dodged or knocked off course.' },
    sawrocket: { label: 'Buzzsaw + rocket pod', cat: 'front', mass: 15, invert: true, rocket: { reload: 5, dmg: 15 }, d: 'Small fast saw up front that grinds and throws robots sideways, plus a rocket pod on top for the approach.' },
    buzzsaw: { label: 'Buzzsaw', cat: 'front', mass: 9, invert: true, d: 'Small fast circular saw on the nose: grinds, throws sparks, flings the enemy sideways. Slows down when it bites.' },
    shell: { label: 'Shell spinner', cat: 'spin', mass: 17, invert: true, d: 'The whole outer shell spins round the robot: no front, no back, whatever touches it gets flung away. Slow to spin up, and every hit spins it down a bit.' },
    sweeper: { label: 'Sweeper axe', cat: 'front', mass: 11, invert: true, d: 'Long axe on a pivot at the nose that swings across the front like a wiper: catches robots that try to get round the side.' },
    twinsaw: { label: 'Twin grinders', cat: 'front', mass: 12, invert: true, d: 'Two saws on the front corners spinning inwards: they suck whatever touches them into the gap and grind it from both sides.' },
    clapper: { label: 'Clapper arms', cat: 'front', mass: 13, invert: true, d: 'Two big arms on the front corners slam shut from the sides, squeeze, and hold on while the robot drags its victim to a hazard.' },
    tail: { label: 'Thwack tail', cat: 'rear', mass: 10, invert: true, d: 'A jointed tail with a spiked mace on the end. Up close the robot spins on the spot and the tail whips round.' },
    lifter: { label: 'Lifter fork', cat: 'front', mass: 9, invert: true, d: 'Two low forks slide under the enemy, lift it off its wheels, carry it to a hazard and tip it over.' },
    batram: { label: 'Battering ram', cat: 'front', mass: 16, invert: true, d: 'A heavy spiked ram head on a rail: fires forward when something is in reach, and keeps sliding forward on its own weight when the robot stops hard.' },
    vdisc: { label: 'Vertical disc', cat: 'front', mass: 13, invert: true, d: 'A heavy disc spinning upright on the nose: hits from below and throws robots high in the air. Needs lining up, and the kick bounces itself back too.' },
    hydra: { label: 'Hydra strike arm', cat: 'top', mass: 12, invert: false, l4: true, d: 'Level 4: a three-segment arm folded on top. It unfolds over the enemy weapon and slams down on its lid, from any side.' },
    corkscrew: { label: 'Drill auger', cat: 'front', mass: 14, invert: true, l4: true, d: 'Level 4: a spinning auger on a rail. Grinds, anchors after 0.8 s of biting, turns the victim on the spit and bores into its insides.' },
    trebuchet: { label: 'Throwing scoop', cat: 'front', mass: 12, invert: true, l4: true, d: 'Level 4: low scoops slide under the enemy, the frame locks, an arm hurls it over the robot\'s own back. 6 throws.' },
    angler: { label: 'Gaff hook + drum', cat: 'front', mass: 15, invert: true, l4: true, d: 'Level 4: a pantograph hook snaps round, gaffs the enemy\'s back and winches it into a chest drum.' },
    lodestone: { label: 'Electromagnet + drum', cat: 'front', mass: 16, invert: true, l4: true, d: 'Level 4: pulls steel in, clamps it, then flips polarity and fires the junk it collected as shrapnel. Rubber and fibreglass are immune.' },
    orbiter: { label: 'Orbiting tether blades', cat: 'spin', mass: 14, invert: true, l4: true, d: 'Level 4: two saw discs docked in the flanks fly out on tethers and orbit the spinning robot, then reel back in. Can lasso.' },
    beak: { label: 'Piercing beak', cat: 'front', mass: 12, invert: false, l4: true, d: 'Level 4 (after Robot Wars\' Razer): a hooked beak drops from above, pierces the lid, holds on and lifts the victim off its wheels to carry it to a wall.' },
    roaster: { label: 'Pincers + flamethrower', cat: 'front', mass: 12, invert: false, l4: true, d: 'Level 4 (after Sgt Bash): pincers grab and hold, a flamethrower roasts what they hold, and they turn it so the flames reach its sides.' },
    smith: { label: 'Tongs + hammer', cat: 'front', mass: 16, invert: false, l4: true, d: 'Level 4 (after Mr Psycho): tongs clamp the enemy to an anvil nose and an overhead hammer pounds it while it is held.' },
    jukebox: { label: 'Record launcher', cat: 'front', mass: 10, invert: true, l4: true, d: 'Four steel records on its back. A loader drops one on the turntable, it spins up and flies: a heavy saw that bounces round the arena, curving off the walls. It picks spent records back up.' },
    scav: { label: 'Vacuum + air cannon', cat: 'front', mass: 10, invert: true, l4: true, d: 'No ammo of its own: a vacuum mouth sucks up the junk the fight tears off (wheels, plates, blades, records) and an air cannon fires it back. Every shot gets the same energy: light junk flies fast, heavy plates slow. Fired junk lands and gets sucked up again.' },
    bricks: { label: 'Crane + iron blocks', cat: 'top', mass: 12, invert: false, l4: true, d: 'A slewing crane and a stack of 25 kg iron blocks. It swings a block out over the enemy and drops it: the fall is the hit. Hit or miss, the block stays in the arena as an obstacle, and the crane picks blocks back up.' },
    anchor: { label: 'Harpoon + bungee slingshot', cat: 'front', mass: 12, invert: true, l4: true, d: 'Fires a grapnel past the enemy into the wall, spikes itself to the floor and winches a heavy bungee tight. Then it lets go: the bungee flings it down the cable, spiked prow first. Get off the line while it charges; spinners cut the cable.' },
    pogo: { label: 'Spring leg (pogo stomp)', cat: 'top', mass: 12, invert: false, l4: true, d: 'A winch squeezes a spring leg, then the whole robot jumps and lands on the enemy: the hit is the fall. Nothing can touch it in the air; the landing marker shows where it comes down. The landing shockwave shoves everything close.' },
    rail: { label: 'Railgun (3 slugs)', cat: 'front', mass: 12, invert: true, l4: true, d: 'A capacitor bank charges and dumps into the rails: a 4 kg steel slug at about 25 m/s, with a big recoil. Three slugs: fired ones lie on the floor until it drives over them to reload.' },
    yoyo: { label: 'Yo-yo saw on a cable', cat: 'front', mass: 12, invert: false, l4: true, d: 'A heavy saw disc spun up on the nose, thrown out on a cable, reeled back in and spun up again. It bites whatever it touches; spinning weapons cut the cable and then it has to fetch the disc.' },
    bola: { label: 'Bola launcher + nose saw', cat: 'front', mass: 10, invert: true, l4: true, d: 'Throws bolas: two steel balls on a cord that wrap whatever they hit. Round the wheels they tie that side up, round the front they tie the weapon. Then the nose saw goes in. Spinning weapons cut the cord.' },
    fangs: { label: 'Venom fangs', cat: 'front', mass: 8, invert: false, l4: true, d: 'Level 4: fangs that bite, hold and heat up what is inside. Built for a walker that pounces.' },
    mallet: { label: 'House mallet', cat: 'top', mass: 26, invert: false, house: true, d: 'House robot: a giant overhead hammer. Slow wind-up with a strobe, then it slams down where its target was. Rarely lands, hurts a lot. Can take a lid off.' },
    carousel: { label: 'Tool carousel', cat: 'front', mass: 16, invert: true, l4: true, d: 'Level 4: a wedge, an axe and a saw on a turning carousel. Its brain picks the tool that counters the enemy.' },
    harpoon: { label: 'Harpoon gun', cat: 'top', mass: 9, invert: false, harpoon: true, d: 'Spears the enemy on a rope, reels it in and swings it round into the walls. The rope can snap.' },
    rapid: { label: 'Rapid gun', cat: 'top', mass: 7, invert: false, gun: { rate: 8, dmg: 2.4, speed: 26, spread: 0.07, range: 3.2, r: 0.025, kick: 1.5 }, d: 'Bullet hose. Armour shrugs most of it off.' },
    medium: { label: 'Medium gun', cat: 'top', mass: 8, invert: false, gun: { rate: 2, dmg: 8, speed: 22, spread: 0.035, range: 3.6, r: 0.035, kick: 7 }, d: 'All-rounder. Real slugs: they ricochet off walls and shove robots.' },
    heavy: { label: 'Heavy cannon', cat: 'top', mass: 11, invert: false, gun: { rate: 0.5, dmg: 28, speed: 16, spread: 0.02, range: 3.6, r: 0.06, kick: 45 }, d: 'Slow shells, punch through plating, knock robots back.' },
    laser: { label: 'Laser', cat: 'top', mass: 6, invert: false, d: 'Continuous beam, burns a hole in whatever it hits and heats it up.' },
    mortar: { label: 'Mortar', cat: 'top', mass: 9, invert: false, d: 'Lobbed shells, blast hits everything nearby from above. Not up close.' },
    saw: { label: 'Saw launcher', cat: 'top', mass: 8, invert: false, d: 'Fires saw discs that bounce around the arena.' },
    flame: { label: 'Flamethrower', cat: 'top', mass: 7, invert: false, invertDrive: true, d: 'Short cone of fire: heats parts until they cook. Batteries can catch fire.' },
  };
  // weapon designs (Mk II): only shape, size and mass change. No damage numbers are touched, the physics decides if it helps.
  // dm = extra kg on the robot (counts for speed and weight class)
  const DESIGNS = {
    spinner: { long: { label: 'Long bar', L: 0.64, mass: 11, dm: 2, d: 'Bar 23% longer: more reach and faster tips, but heavier to spin up and catches walls.' }, heavy: { label: 'Heavy bar', H: 0.068, mass: 13.5, dm: 4.5, d: 'Thick bar: stores half again as much energy, spins up slower.' } },
    spear: { long: { label: 'Long lance', len: 0.95, mass: 11, dm: 2, d: 'Hits from further away, more leverage for the other robot too.' }, heavy: { label: 'Heavy pike', w: 0.075, mass: 13, dm: 4, d: 'Fat steel head: hits like a ram, harder to snap.' } },
    drum: { big: { label: 'Big drum', r: 0.14, mass: 15, dm: 3, d: 'Bigger, heavier drum that sticks out further.' }, wide: { label: 'Wide drum', wide: 0.09, mass: 14, dm: 2, d: 'Drum wider than the robot: hard to get round.' } },
    glove: { long: { label: 'Long piston', stroke: 0.72, cm: 2, dm: 2, d: 'Arm shoots out 0.72 m instead of 0.5: punches from further and faster at the end.' }, big: { label: 'Big glove', gk: 1.3, mass: 8, dm: 3, d: 'Bigger, heavier glove: more mass behind every punch.' } },
    flail: { chain: { label: 'Long chain', chain: 0.62, d: 'Ball swings on a longer chain: wider circle, faster ball, less control.' }, heavy: { label: 'Heavy ball', br: 0.135, mass: 10.5, dm: 3.5, d: 'Bigger, heavier ball.' } },
    buzzsaw: { big: { label: 'Big saw', br: 0.19, mass: 6.5, dm: 2.5, d: 'Bigger blade: more reach and rim speed, slower to spin up.' } },
    sawrocket: { big: { label: 'Big saw', br: 0.19, mass: 6.5, dm: 2.5, d: 'Bigger blade: more reach and rim speed, slower to spin up.' } },
  };
  const design = s => (DESIGNS[s.weapon] && DESIGNS[s.weapon][s.wd]) || {};
  const ARENAS = { // the centre pit was removed (Kev, 8 Nov): every arena is open floor now
    open: { label: 'Open floor', pit: false, saws: [], spikes: false },
    saws: { label: 'Floor saws', pit: false, saws: [[-1.7, -1.7], [1.7, 1.7], [-1.7, 1.7], [1.7, -1.7]], spikes: false },
    // Kev, 17 Nov (T4, "lets change the arenas so they have an impact"): spikes along the whole of every wall (was the middle 2.8 m)
    killbox: { label: 'Killbox (saws, spiked walls)', pit: false, saws: [[0, -2.5], [0, 2.5]], spikes: true, spikeLen: 3.7 },
    // Kev, 9 Nov (arena layouts for the tabletop): a smaller cage and a slippery floor
    cage: { label: 'The Cage (4.75 x 4.75 m)', pit: false, saws: [], spikes: false, inset: 1.625 },        // the walls start 1.625 m in (17 Nov, T4: was 1 m, 6 x 6)
    ice: { label: 'Ice rink (slippery floor)', pit: false, saws: [], spikes: false, ice: 0.3, iceTracks: 0.6 },   // wheels grip x 0.3 (was 0.4), studded tracks x 0.6, legs keep their footing (17 Nov, T4)
    // Kev, 11 Nov (gang test: how many starters beat one stacked robot): an exotic floor. A turntable in the middle that
    // flips direction every 10 s, two conveyor belts along the top and bottom walls (clockwise loop), floor saws where the
    // belts end, and two spring pylons that throw robots back. Not in the tabletop's arena list.
    crucible: { label: 'The Crucible (turntable, belts, saws, pylons)', pit: false, saws: [[3.15, -3.15], [-3.15, 3.15]], spikes: false, exotic: true,
      table: { r: 1.25, w: 1.1, flip: 10 }, belts: [{ y0: -3.85, y1: -3.05, vx: 1.3 }, { y0: 3.05, y1: 3.85, vx: -1.3 }], pylons: [[0, -2.15], [0, 2.15]], pylonR: 0.24 },
  };
  const PIT = 0.65; // half size of the centre pit
  // bumpers: the material of the armour plates. blunt / sharp = damage taken from blunt / sharp hits
  const BUMPERS = {
    steel: { label: 'Steel plate', hpK: 1, thrK: 1, massK: 1, rest: 0.2, blunt: 1, sharpK: 1, d: 'Tough and heavy, dents but holds.' },
    rubber: { label: 'Rubber bumper', hpK: 1.15, thrK: 0.3, massK: 0.7, rest: 0.75, blunt: 0.35, sharpK: 1.5, d: 'Soaks rams, punches and drums, bounces, but blades cut right through.' },
    spring: { label: 'Spring bumper', hpK: 0.9, thrK: 0.6, massK: 0.9, rest: 0.95, blunt: 0.7, sharpK: 1.1, d: 'Throws whatever hits it back across the arena.' },
    spiked: { label: 'Spiked plate', hpK: 0.9, thrK: 1, massK: 1.2, rest: 0.2, blunt: 1, sharpK: 1, d: 'Whoever rams it gets hurt.' },
    fibre: { label: 'Fibreglass shell', hpK: 0.55, thrK: 0.5, massK: 0.35, rest: 0.3, blunt: 1.2, sharpK: 1.2, d: 'Very light (faster robot), shatters in a shower of shards.' },
  };
  const SHARP = { vdisc: 1, shell: 1, sweeper: 1, twinsaw: 1, buzzsaw: 1, harpoon: 1, spinner: 1, saw: 1, spear: 1, spikes: 1, floorsaw: 1, flame: 1, laser: 1, crusher: 1, flail: 1 };
  const frontTool = w => WEAPONS[w].cat === 'front' || w === 'spinner';
  const CALL = { tail: 'THWACK!', lifter: 'LIFTED!', batram: 'BATTERED!', vdisc: 'SKY HIGH!', shell: 'SPUN OUT!', sweeper: 'SWEPT!', twinsaw: 'MINCED!', clapper: 'CLAMPED!', buzzsaw: 'GRIND!', rocket: 'KABOOM!', harpoon: 'HOOKED!', spinner: 'SHREDDED!', flail: 'WRECKED!', glove: 'KAPOW!', spear: 'SKEWERED!', hammer: 'BONK!', drum: 'LAUNCHED!', crusher: 'CRUNCH!', slam: 'INTO THE WALL!', spikeplate: 'OUCH!', heavy: 'BOOM!', mortar: 'BOOM!', ceiling: 'FLATTENED!', saw: 'SLICED!' };
  function callout(S, text, x, y, big) { if (!big && S.t - (S.lastCall == null ? -9 : S.lastCall) < 0.7) return; S.lastCall = S.t; S.fx.push({ type: 'callout', text, x, y, big: !!big }); }

  // The 7 market robots: Battleground drives, processors and modules mixed into the arcade rules (8 Nov, 60 fights per matchup on fresh seeds, open floor + centre pit, see docs/damage-lab.md).
  // classic = the 10 arcade robots of the first arcade pass (8 Nov, no modules). The rest are test builds, not balanced.
  const PRESETS = {
    Juggernaut: { weapon: 'drum', chassis: 'medium', drive: 'tracks', motor: 'std', battery: 'big', bumper: 'steel', proc: 'rammer', mod: 'grapple', armour: { front: 0, side: 1, rear: 1, top: 1 }, helpers: [], shape: 'chamfer', dmgK: 1, market: true },
    Hornet: { weapon: 'spear', chassis: 'medium', drive: 'boost', motor: 'std', battery: 'std', bumper: 'steel', proc: 'zigzag', mod: 'jets', armour: { front: 0, side: 2, rear: 1, top: 1 }, dmgK: 1.35, helpers: [], shape: 'wedge', market: true },
    Whirlwind: { weapon: 'spinner', chassis: 'medium', drive: '4wd', motor: 'hot', battery: 'std', bumper: 'steel', proc: 'kiter', mod: 'shield', armour: { front: 0, side: 2, rear: 1, top: 2 }, dmgK: 1.12, helpers: [], shape: 'box', market: true },
    Brawler: { weapon: 'glove', chassis: 'heavy', drive: '4wd', motor: 'std', battery: 'std', bumper: 'rubber', proc: 'rammer', mod: 'emp', armour: { front: 0, side: 3, rear: 0, top: 1 }, dmgK: 0.65, helpers: [], shape: 'chamfer', market: true },
    Slick: { weapon: 'medium', chassis: 'heavy', drive: 'omni', motor: 'std', battery: 'std', bumper: 'spring', proc: 'kiter', mod: 'oil', armour: { front: 1, side: 1, rear: 1, top: 1 }, classic: true, retired: true },
    Hellfire: { weapon: 'flame', chassis: 'light', drive: '4wd', motor: 'std', battery: 'big', bumper: 'steel', proc: 'zigzag', mod: 'boom', armour: { front: 2, side: 1, rear: 0, top: 1 }, dmgK: 1.25, classic: true, retired: true },
    Mauler: { weapon: 'flail', chassis: 'light', drive: 'tracks', motor: 'std', battery: 'big', bumper: 'spiked', proc: 'standard', mod: 'repair', armour: { front: 1, side: 2, rear: 0, top: 1 }, dmgK: 1.12, helpers: [], shape: 'chamfer', market: true },
    Rocketeer: { weapon: 'rocket', chassis: 'medium', drive: '4wd', motor: 'std', battery: 'std', bumper: 'steel', proc: 'kiter', mod: 'none', armour: { front: 1, side: 2, rear: 1, top: 1 }, trial: true },
    Sawblast: { weapon: 'sawrocket', chassis: 'medium', drive: '4wd', motor: 'std', battery: 'std', bumper: 'steel', proc: 'zigzag', mod: 'none', armour: { front: 0, side: 2, rear: 1, top: 1 }, helpers: [], dmgK: 1.12, shape: 'wedge', market: true },
    Whaler: { weapon: 'harpoon', chassis: 'heavy', drive: 'tracks', motor: 'std', battery: 'std', bumper: 'steel', proc: 'standard', mod: 'none', armour: { front: 1, side: 2, rear: 1, top: 1 }, helpers: [], dmgK: 1.8, shape: 'round', market: true },
    Thwacker: { weapon: 'tail', chassis: 'medium', drive: '2wd', motor: 'hot', battery: 'std', bumper: 'steel', proc: 'standard', mod: 'none', armour: { front: 2, side: 2, rear: 0, top: 1 }, dmgK: 5, trial: true },
    Forklift: { weapon: 'lifter', chassis: 'heavy', drive: '4wd', motor: 'hot', battery: 'std', bumper: 'steel', proc: 'standard', mod: 'none', armour: { front: 0, side: 2, rear: 1, top: 1 }, dmgK: 2, trial: true },
    Ramrod: { weapon: 'batram', chassis: 'heavy', drive: '4wd', motor: 'std', battery: 'std', bumper: 'steel', proc: 'rammer', mod: 'none', armour: { front: 0, side: 2, rear: 1, top: 1 }, dmgK: 1.1, trial: true },
    Vertigo: { weapon: 'vdisc', chassis: 'medium', drive: '4wd', motor: 'std', battery: 'std', bumper: 'steel', proc: 'standard', mod: 'none', armour: { front: 0, side: 2, rear: 1, top: 1 }, dmgK: 0.95, trial: true },
    Gyro: { weapon: 'shell', chassis: 'medium', drive: '2wd', motor: 'std', battery: 'big', bumper: 'steel', proc: 'standard', mod: 'none', armour: { front: 0, side: 0, rear: 0, top: 1 }, dmgK: 1.1, trial: true },
    Scythe: { weapon: 'sweeper', chassis: 'medium', drive: '4wd', motor: 'std', battery: 'std', bumper: 'steel', proc: 'standard', mod: 'none', armour: { front: 0, side: 2, rear: 1, top: 1 }, dmgK: 1.2, trial: true },
    Mincer: { weapon: 'twinsaw', chassis: 'medium', drive: '4wd', motor: 'std', battery: 'std', bumper: 'steel', proc: 'rammer', mod: 'none', armour: { front: 0, side: 2, rear: 1, top: 1 }, dmgK: 1.55, trial: true },
    Pincher: { weapon: 'clapper', chassis: 'heavy', drive: '4wd', motor: 'std', battery: 'std', bumper: 'steel', proc: 'standard', mod: 'none', armour: { front: 0, side: 2, rear: 1, top: 1 }, dmgK: 1.8, trial: true },
    Grindstone: { weapon: 'buzzsaw', chassis: 'medium', drive: '4wd', motor: 'std', battery: 'std', bumper: 'spiked', proc: 'rammer', mod: 'none', armour: { front: 0, side: 2, rear: 1, top: 2 }, trial: true },
    Buzzkill: { weapon: 'spinner', chassis: 'medium', drive: '4wd', motor: 'hot', battery: 'std', bumper: 'spiked', armour: { front: 0, side: 3, rear: 1, top: 2 }, classic: true },
    Rumbler: { weapon: 'drum', chassis: 'heavy', drive: '2wd', motor: 'std', battery: 'big', bumper: 'steel', armour: { front: 0, side: 2, rear: 1, top: 1 }, classic: true },
    Popcorn: { weapon: 'flipper', chassis: 'light', drive: '4wd', motor: 'std', battery: 'std', bumper: 'steel', armour: { front: 0, side: 2, rear: 2, top: 2 }, classic: true },
    Thumper: { weapon: 'hammer', chassis: 'medium', drive: '4wd', motor: 'std', battery: 'big', bumper: 'spiked', armour: { front: 2, side: 2, rear: 0, top: 2 }, classic: true },
    Snapjaw: { weapon: 'crusher', chassis: 'medium', drive: '4wd', motor: 'std', battery: 'std', bumper: 'steel', armour: { front: 0, side: 3, rear: 0, top: 1 }, classic: true },
    Peppershot: { weapon: 'medium', chassis: 'medium', drive: '4wd', motor: 'std', battery: 'std', bumper: 'steel', armour: { front: 1, side: 2, rear: 1, top: 1 }, classic: true },
    Blowtorch: { weapon: 'flame', chassis: 'light', drive: '4wd', motor: 'std', battery: 'big', bumper: 'steel', armour: { front: 2, side: 1, rear: 0, top: 1 }, classic: true },
    Haymaker: { weapon: 'glove', chassis: 'medium', drive: '4wd', motor: 'std', battery: 'std', bumper: 'rubber', armour: { front: 0, side: 2, rear: 1, top: 1 }, classic: true },
    Jouster: { weapon: 'spear', chassis: 'medium', drive: '2wd', motor: 'hot', battery: 'std', bumper: 'fibre', armour: { front: 0, side: 2, rear: 1, top: 1 }, classic: true },
    Wrecker: { weapon: 'flail', chassis: 'medium', drive: '4wd', motor: 'std', battery: 'big', bumper: 'spiked', armour: { front: 1, side: 3, rear: 0, top: 2 }, classic: true },
    // ROBOCUS 2.0 level 4 (end game): exotic mechanisms, power grade near 1
    Hydra: { weapon: 'hydra', chassis: 'huge', drive: 'tracks', motor: 'std', battery: 'big', bumper: 'steel', proc: 'standard', mod: 'none', armour: { front: 2, side: 2, rear: 1, top: 2 }, shape: 'chamfer', helpers: [], dmgK: 1.8, l4: true },
    Corkscrew: { weapon: 'corkscrew', chassis: 'heavy', drive: 'tracks', motor: 'std', battery: 'big', bumper: 'steel', proc: 'standard', mod: 'none', armour: { front: 0, side: 2, rear: 1, top: 1 }, shape: 'box', helpers: [], dmgK: 1, l4: true },
    Trebuchet: { weapon: 'trebuchet', chassis: 'heavy', drive: '4wd', motor: 'hot', battery: 'std', bumper: 'steel', proc: 'standard', mod: 'none', armour: { front: 0, side: 2, rear: 1, top: 1 }, shape: 'chamfer', helpers: [], dmgK: 1.1, l4: true },
    Angler: { weapon: 'angler', chassis: 'heavy', drive: '4wd', motor: 'std', battery: 'std', bumper: 'steel', proc: 'standard', mod: 'none', armour: { front: 0, side: 2, rear: 1, top: 1 }, shape: 'chamfer', helpers: [], dmgK: 1, l4: true },
    Lodestone: { weapon: 'lodestone', chassis: 'heavy', drive: 'tracks', motor: 'std', battery: 'big', bumper: 'steel', proc: 'standard', mod: 'none', armour: { front: 0, side: 2, rear: 1, top: 1 }, shape: 'box', helpers: [], dmgK: 1, l4: true },
    Orbiter: { weapon: 'orbiter', chassis: 'heavy', drive: '4wd', motor: 'hot', battery: 'std', bumper: 'steel', proc: 'standard', mod: 'none', armour: { front: 1, side: 0, rear: 1, top: 1 }, shape: 'round', helpers: [], dmgK: 2, l4: true },
    Tarantula: { weapon: 'fangs', chassis: 'medium', drive: 'legs', motor: 'std', battery: 'std', bumper: 'spiked', proc: 'standard', mod: 'none', armour: { front: 0, side: 2, rear: 1, top: 1 }, shape: 'round', helpers: [], dmgK: 1.4, l4: true },
    Grandmaster: { weapon: 'carousel', chassis: 'heavy', drive: '4wd', motor: 'std', battery: 'std', bumper: 'steel', proc: 'standard', mod: 'none', armour: { front: 0, side: 2, rear: 1, top: 2 }, shape: 'round', helpers: [], dmgK: 1.45, l4: true },
    // the House Robot (tabletop card "Unleash the House Robot"): neutral, huge, slow, a giant hammer; other robots keep away from it
    'Big Mallet': { weapon: 'mallet', chassis: 'giant', drive: 'tracks', motor: 'std', battery: 'big', bumper: 'steel', proc: 'standard', mod: 'none', armour: { front: 3, side: 3, rear: 2, top: 3 }, shape: 'chamfer', helpers: [], house: true, pal: { name: 'House', col: '#D9A520', dark: '#2E2A25', light: '#F2D27A' } },
    Jukebox: { weapon: 'jukebox', chassis: 'heavy', drive: '4wd', motor: 'std', battery: 'std', bumper: 'steel', proc: 'standard', mod: 'none', armour: { front: 0, side: 2, rear: 1, top: 1 }, shape: 'chamfer', helpers: [], dmgK: 1, l4: true },
    Scavenger: { weapon: 'scav', chassis: 'heavy', drive: '4wd', motor: 'std', battery: 'std', bumper: 'steel', proc: 'standard', mod: 'none', armour: { front: 1, side: 2, rear: 1, top: 1 }, shape: 'wedge', helpers: [], dmgK: 1, l4: true },
    Bricklayer: { weapon: 'bricks', chassis: 'heavy', drive: 'tracks', motor: 'std', battery: 'big', bumper: 'steel', proc: 'standard', mod: 'none', armour: { front: 1, side: 2, rear: 1, top: 1 }, shape: 'box', helpers: [], dmgK: 1, l4: true },
    Slingshot: { weapon: 'anchor', chassis: 'heavy', drive: '4wd', motor: 'hot', battery: 'std', bumper: 'steel', proc: 'standard', mod: 'none', armour: { front: 0, side: 2, rear: 1, top: 1 }, shape: 'chamfer', helpers: [], dmgK: 1, l4: true },
    Pogo: { weapon: 'pogo', chassis: 'heavy', drive: '4wd', motor: 'hot', battery: 'std', bumper: 'steel', proc: 'standard', mod: 'none', armour: { front: 1, side: 2, rear: 1, top: 2 }, shape: 'round', helpers: [], dmgK: 1, l4: true },
    Railgun: { weapon: 'rail', chassis: 'heavy', drive: '4wd', motor: 'std', battery: 'big', bumper: 'steel', proc: 'standard', mod: 'none', armour: { front: 1, side: 2, rear: 1, top: 1 }, shape: 'wedge', helpers: [], dmgK: 1, l4: true },
    Yoyo: { weapon: 'yoyo', chassis: 'heavy', drive: '4wd', motor: 'hot', battery: 'std', bumper: 'steel', proc: 'standard', mod: 'none', armour: { front: 0, side: 2, rear: 1, top: 1 }, shape: 'chamfer', helpers: [], dmgK: 1, l4: true },
    Gaucho: { weapon: 'bola', chassis: 'medium', drive: '4wd', motor: 'hot', battery: 'std', bumper: 'steel', proc: 'standard', mod: 'none', armour: { front: 0, side: 2, rear: 1, top: 1 }, shape: 'wedge', helpers: [], dmgK: 1, l4: true },
    Talon: { weapon: 'beak', chassis: 'heavy', drive: '4wd', motor: 'hot', battery: 'std', bumper: 'steel', proc: 'standard', mod: 'none', armour: { front: 0, side: 2, rear: 1, top: 2 }, shape: 'wedge', helpers: [], dmgK: 1, l4: true },
    Rotisserie: { weapon: 'roaster', chassis: 'heavy', drive: '4wd', motor: 'std', battery: 'big', bumper: 'steel', proc: 'standard', mod: 'none', armour: { front: 0, side: 2, rear: 1, top: 1 }, shape: 'box', helpers: [], dmgK: 1, l4: true },
    Blacksmith: { weapon: 'smith', chassis: 'heavy', drive: 'tracks', motor: 'std', battery: 'big', bumper: 'steel', proc: 'standard', mod: 'none', armour: { front: 0, side: 2, rear: 1, top: 2 }, shape: 'box', helpers: [], dmgK: 1, l4: true },
    Doorstop: { weapon: 'wedge', chassis: 'heavy', drive: '4wd', motor: 'hot', battery: 'big', armour: { front: 0, side: 3, rear: 2, top: 2 } },
    Rattler: { weapon: 'rapid', chassis: 'light', drive: '2wd', motor: 'std', battery: 'std', armour: { front: 1, side: 1, rear: 1, top: 1 } },
    Boomer: { weapon: 'heavy', chassis: 'heavy', drive: '4wd', motor: 'std', battery: 'std', armour: { front: 2, side: 2, rear: 1, top: 1 } },
    Sparky: { weapon: 'laser', chassis: 'light', drive: '2wd', motor: 'std', battery: 'std', armour: { front: 1, side: 1, rear: 0, top: 1 } },
    Lobster: { weapon: 'mortar', chassis: 'medium', drive: '2wd', motor: 'std', battery: 'std', armour: { front: 1, side: 1, rear: 1, top: 2 } },
    Grinder: { weapon: 'saw', chassis: 'medium', drive: '4wd', motor: 'std', battery: 'std', armour: { front: 2, side: 1, rear: 1, top: 1 } },
  };

  // ---------- geometry helpers ----------
  const rect = (cx, cy, hx, hy) => [[cx - hx, cy - hy], [cx + hx, cy - hy], [cx + hx, cy + hy], [cx - hx, cy + hy]];
  function area(vs) { let a = 0; for (let i = 0; i < vs.length; i++) { const p = vs[i], q = vs[(i + 1) % vs.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2; }
  function centroid(vs) { let x = 0, y = 0; for (const p of vs) { x += p[0]; y += p[1]; } return [x / vs.length, y / vs.length]; }
  function subdivide(vs, step = 0.035) { // outline used for drawing dents
    const out = [];
    for (let i = 0; i < vs.length; i++) {
      const p = vs[i], q = vs[(i + 1) % vs.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(L / step));
      for (let k = 0; k < n; k++) out.push([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]);
    }
    return out;
  }

  // ---------- spec helpers ----------
  function normSpec(s) {
    const p = PRESETS[s.preset] || {};
    const o = Object.assign({ weapon: 'spinner', chassis: 'medium', drive: '2wd', motor: 'std', battery: 'std', bumper: 'steel', proc: 'standard', mod: 'none' }, p, s);
    o.helpers = (Array.isArray(s.helpers) ? s.helpers : Array.isArray(p.helpers) ? p.helpers : []).filter(k => HELPERS[k]).slice(0, 3);
    if (!DRIVES[o.drive]) o.drive = '2wd'; if (!PROCS[o.proc]) o.proc = 'standard'; if (!MODULES[o.mod]) o.mod = 'none';
    o.armour = Object.assign({ front: 1, side: 1, rear: 1, top: 1 }, p.armour || {}, s.armour || {});
    if (!SHAPES[o.shape]) o.shape = 'box';
    if (!(DESIGNS[o.weapon] && DESIGNS[o.weapon][o.wd])) o.wd = 'std';
    if (frontTool(o.weapon)) o.armour.front = 0; // the front tool is the front armour
    return o;
  }
  function weightOf(spec) {
    const s = normSpec(spec), C = CHASSIS[s.chassis], a = s.armour;
    const D = DRIVES[s.drive], wheels = D.n;
    return Math.round(C.mass + wheels * 2.2 + D.mass + MODULES[s.mod].mass + MOTORS[s.motor].mass + BATTERIES[s.battery].mass + WEAPONS[s.weapon].mass +
      (a.front * 2.5 + a.rear * 2.5 + a.side * 2 * 3.5) * BUMPERS[s.bumper].massK + a.top * 4 + 2 + (design(s).dm || 0));
  }

  // ---------- wear switches (T41, Kev 21 Nov: "bend as much as possible", "include all") ----------
  // The four wear effects (cracks, fragments, bends, saw grooves) are ON in every fight by default: ARC.cx is the one place.
  // A fight can say otherwise in its options: wear: false (all off), true (all on) or { bend: true, crack: false, ... };
  // unset keys come from ARC.cx. Read once at create(), so a fight is the same on every screen that builds it from the same options.
  const WEAR4 = ['crack', 'frag', 'bend', 'grindout'];
  function wearSwitches(w) { const o = {}; for (const k of WEAR4) o[k] = w === false ? false : w === true ? true : w && typeof w === 'object' && w[k] != null ? !!w[k] : !!ARC.cx[k]; return o; }
  // ---------- world ----------
  function create(opts) {
    const S = {
      t: 0, step: 0, rng: mkRng(opts.seed || 1), seed: opts.seed || 1, arenaKey: ARENAS[opts.arena] ? opts.arena : 'open', arena: ARENAS[opts.arena] || ARENAS.open, // old configs may still say 'pit': that is open floor now
      world: pl.World({ gravity: V(0, 0) }), robots: [], debris: [], projs: [], shells: [], discs: [], hitQ: [], contactQ: [], beginQ: [],
      fx: [], log: [], over: false, result: null, timeLimit: opts.timeLimit || 120, countdown: opts.countdown == null ? 0 : opts.countdown,
      sawState: [], slowmo: 0, oils: [], mines: [], smokes: [], snags: [], rng2: mkRng(((opts.seed || 1) * 7919 + 13) >>> 0),
    };
    S.wx = wearSwitches(opts.wear); // T41: the wear switches this fight runs with (fixed at the start, travels with the fight's options)
    const world = S.world;
    // walls
    // four walls on kinematic bodies so arena events can move them in (they crush whatever is in the way)
    const T = 0.25;
    const INSET = S.arena.inset || 0;   // The Cage: the walls start this far in (S.sq = how far in the walls are now)
    S.walls = []; S.sq = { x: INSET, y: INSET }; S.crates = []; S.nextCrate = 9 + S.rng() * 4; S.evt = null; S.nextEvt = 18 + S.rng() * 4;
    for (let [cx, cy, hx, hy, axis, sgn] of [[0, -HALF - T, HALF + T, T, 'y', -1], [0, HALF + T, HALF + T, T, 'y', 1], [-HALF - T, 0, T, HALF + T, 'x', -1], [HALF + T, 0, T, HALF + T, 'x', 1]]) {
      if (INSET) { if (axis === 'x') cx -= sgn * INSET; else cy -= sgn * INSET; }
      const wb = world.createBody({ type: 'kinematic', position: V(cx, cy) });
      wb.createFixture({ shape: pl.Box(hx, hy), friction: 0.5, restitution: 0.5, userData: { wall: true } });
      if (S.arena.spikes) { const sx = axis === 'x' ? -sgn * (T + 0.06) : 0, sy = axis === 'y' ? -sgn * (T + 0.06) : 0; const sl = S.arena.spikeLen || 1.4; wb.createFixture({ shape: pl.Box(axis === 'x' ? 0.06 : sl, axis === 'y' ? 0.06 : sl, V(sx, sy)), friction: 0.6, restitution: 0.3, userData: { wall: true, spike: true } }); }
      S.walls.push({ body: wb, axis, sgn, home: [cx, cy] });
    }
    S.arena.saws.forEach((p, i) => S.sawState.push({ x: p[0], y: p[1], r: 0.36, up: false, t: i * 1.3, spin: 0 }));
    if (S.arena.pylons) S.pylons = S.arena.pylons.map(([x, y]) => { const pb = world.createBody({ type: 'static', position: V(x, y) }); pb.createFixture({ shape: pl.Circle(S.arena.pylonR), friction: 0.2, restitution: 1.15, userData: { wall: true, pylon: true } }); return { x, y, r: S.arena.pylonR, body: pb, hitT: -9 }; });
    if (S.arena.table) S.table = { a: 0, dir: 1, w: S.arena.table.w };
    world.on('post-solve', (c, imp) => {
      const m = c.getManifold(); let J = 0;
      for (let i = 0; i < m.pointCount; i++) J += imp.normalImpulses[i];
      if (ARC.cx.crush && J > 0.3) pressNote(S, c, J);
      if (J < 4) return;
      const wm = c.getWorldManifold(null); if (!wm || !wm.points.length) return;
      let px = 0, py = 0; const n = Math.max(1, m.pointCount);
      for (let i = 0; i < n; i++) { px += wm.points[i].x; py += wm.points[i].y; }
      S.contactQ.push({ fa: c.getFixtureA(), fb: c.getFixtureB(), J, x: px / n, y: py / n, nx: wm.normal.x, ny: wm.normal.y });
    });
    world.on('begin-contact', c => { S.beginQ.push({ fa: c.getFixtureA(), fb: c.getFixtureB() }); });
    world.on('pre-solve', c => { // airborne robots sail over saw discs and debris lying on the floor
      const ua = c.getFixtureA().getUserData() || {}, ub = c.getFixtureB().getUserData() || {};
      // level 4: raised arms pass over robots; only tall weapons (spinners, swinging and vertical weapons) reach them
      if ((ua.part && ua.part.high && ua.part.attached) || (ub.part && ub.part.high && ub.part.attached)) { const hi = ua.part && ua.part.high && ua.part.attached ? ua.part : ub.part, o = hi === ua.part ? ub : ua; if (!(o.part && o.part.attached && o.part.robot !== hi.robot && HIGHHIT[o.part.key])) { c.setEnabled(false); return; } }
      for (const [x1, x2] of [[ua, ub], [ub, ua]]) if (x1.part && x1.part.noHit && x2.part && x2.part.robot === x1.part.noHit && S.t < x1.part.noHitT) { c.setEnabled(false); return; }
      if ((ua.drone && ((ub.part && !ub.part.attached) || ub.disc)) || (ub.drone && ((ua.part && !ua.part.attached) || ua.disc))) { c.setEnabled(false); return; }
      const ra = ua.part && ua.part.attached ? ua.part.robot : null, rb = ub.part && ub.part.attached ? ub.part.robot : null;
      if (ra && rb && ra !== rb && ((ra.overFly === rb && S.t < ra.overFlyT) || (rb.overFly === ra && S.t < rb.overFlyT))) { c.setEnabled(false); return; } // thrown over a Trebuchet's back
      // lifter forks are low: they slide under robots on the ground instead of bumping into them
      if (ra && rb && ra !== rb && ((ua.part.key === 'lifter' && rb.airborne <= 0) || (ub.part.key === 'lifter' && ra.airborne <= 0))) { c.setEnabled(false); return; }
      if ((ra && ra.airborne > 0.12 && ub.part && !ub.part.attached) || (rb && rb.airborne > 0.12 && ua.part && !ua.part.attached)) c.setEnabled(false);
    });
    S.ng = opts.shapes != null ? !!opts.shapes : opts.flyoff != null ? !!opts.flyoff : !!ARC.flyoff;   // T75: next-gen body shapes (with the next-gen switch unless the option says otherwise)
    const r = S.rng;
    if (opts.robots && (opts.robots.length > 2 || (opts.mode === 'gang' && opts.robots.length === 2))) { // 2v2 or free-for-all: up to 4 robots, each with a team
      S.multi = true; S.mode = opts.mode || 'ffa';
      const list = opts.robots.slice(0, S.mode === 'gang' ? 10 : 4), n = list.length, seen = {};
      list.forEach((o, i) => {
        const team = S.mode === 'gang' ? (i ? 0 : 1) : S.mode === '2v2' ? (o.team != null ? o.team : i % 2) : i;
        // spawn: 2v2 = teams on opposite sides, FFA = the corners
        const mates = list.filter((q, j) => (S.mode === '2v2' ? (q.team != null ? q.team : j % 2) : j) === team), k = mates.indexOf(o);
        let x, y; if (S.mode === 'gang') { const g = n - 1, col = g > 5 ? (i - 1) % 2 : 0, row = g > 5 ? (i - 1) >> 1 : i - 1, rows = g > 5 ? Math.ceil(g / 2) : g; // gang (up to 9): the boss on the right, the gang in one or two columns on the left
          if (!i) { x = 2.6; y = (r() - 0.5) * 0.6; } else { x = -2.7 + col * 0.95; y = rows > 1 ? -2.5 + 5 * row / (rows - 1) : 0; y += (r() - 0.5) * 0.2; } }
        else if (S.mode === '2v2') { x = team ? 2.6 : -2.6; y = (k ? 1 : -1) * 1.7 + (r() - 0.5) * 0.6; } else { const c = [[-2.6, -2.6], [2.6, 2.6], [2.6, -2.6], [-2.6, 2.6]][i]; x = c[0]; y = c[1]; }
        if (INSET) { const f = (HALF - INSET) / HALF; x *= f; y *= f; }
        const spec = normSpec(o); let nm = spec.name || spec.preset || WEAPONS[spec.weapon].label; seen[nm] = (seen[nm] || 0) + 1; if (seen[nm] > 1) spec.name = nm + ' ' + ['', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][seen[nm] - 1];
        const R = makeRobot(S, spec, i, x, y, Math.atan2(-y, -x) + (r() - 0.5) * 0.4); R.team = team; R.home = [x, y]; R.orbit = r() < 0.5 ? 1 : -1; S.robots.push(R);
      });
      for (const R of S.robots) R.enemy = S.robots.filter(Q => Q.team !== R.team).sort((a, b) => (R.house ? 0 : (a.house ? 1 : 0) - (b.house ? 1 : 0)) || dist2(R, a) - dist2(R, b))[0]; // nobody picks the House Robot first
    } else {
    const jy = (r() - 0.5) * 1.2;
    const f0 = (HALF - INSET) / HALF;
    const A = makeRobot(S, normSpec(opts.a), 0, -2.5 * f0, jy * f0, (r() - 0.5) * 0.5), B = makeRobot(S, normSpec(opts.b), 1, 2.5 * f0, -jy * f0, Math.PI + (r() - 0.5) * 0.5);
    A.orbit = r() < 0.5 ? 1 : -1; B.orbit = r() < 0.5 ? 1 : -1;
    A.team = 0; B.team = 1; A.enemy = B; B.enemy = A; S.robots.push(A, B);
    }
    S.house = S.robots.find(R => R.house) || null;
    S.drones = []; S.ewalls = [];
    for (const R of S.robots) { R.drones = []; R.strain += R.spec.helpers.length; const dw = (R.spec.wear && R.spec.wear.drones) || [];
      R.spec.helpers.forEach((k, i) => { if (dw[i] != null && dw[i] <= 0) return; makeDrone(S, R, k, i); const d = R.drones[R.drones.length - 1]; d.idx = i; if (dw[i] != null) d.hp = dw[i] * d.maxHp; }); } // 2.0: a drone shot down last fight stays home
    S.fo = opts.flyoff != null ? !!opts.flyoff : !!ARC.flyoff; // T67: parts that fly off (next-gen test), off by default
    for (const R of S.robots) if (S.fo || R.spec.flyoffGone || R.spec.flyoffKeep || (R.spec.wear && R.spec.wear.fo)) foInit(S, R); // T73: wear.fo (a piece lost in an earlier fight) too
    return S;
  }

  function dist2(A, B) { const p = A.body.getPosition(), q = B.body.getPosition(); return (p.x - q.x) ** 2 + (p.y - q.y) ** 2; }
  // multi-robot fights: every robot picks who to go after. Close ones first, sticks to its pick,
  // likes a wounded target, turns on whoever just hit it, and in 2v2 helps a teammate that is under attack.
  // Locked while it holds someone (jaws, harpoon rope, snag).
  function retarget(S) {
    for (const R of S.robots) {
      if (!R.alive) continue;
      const cur = R.enemy, locked = R.grab || R.tether || S.snags.some(g => g.pa.robot === R || g.pb.robot === R);
      if (cur && cur.alive && (locked || (S.step + R.id * 15) % 60 !== 0)) continue;
      let foes = S.robots.filter(Q => Q.alive && Q.team !== R.team); if (!foes.length) continue;
      // the House Robot is a hazard, not a target: only go for it when it is helpless or there is nobody else
      if (S.house && !R.house) { const rest = foes.filter(Q => !Q.house || houseDown(Q)); if (rest.length) foes = rest; }
      let best = null, bs = 1e9;
      for (const Q of foes) {
        if (R.house) { const sc = Math.sqrt(dist2(R, Q)) - (Q === cur ? 0.3 : 0); if (sc < bs) { bs = sc; best = Q; } continue; } // the House Robot goes for whoever is closest
        let sc = Math.sqrt(dist2(R, Q));
        if (Q === cur) sc -= 1.0;
        sc -= 1.4 * (1 - f01(Q));
        if (R.lastAtk === Q && S.t - R.lastAtkT < 2) sc -= 1.2;
        if (S.mode === '2v2' && S.robots.some(M => M !== R && M.alive && M.team === R.team && M.lastAtk === Q && S.t - M.lastAtkT < 2)) sc -= 0.7;
        if (sc < bs) { bs = sc; best = Q; }
      }
      if (best !== cur) { R.enemy = best; R.closeSince = S.t; if (cur && cur.alive && S.step - (S.lastSwitchSay || -999) > 240) { S.lastSwitchSay = S.step; say(S, `${R.name} turns on ${best.name}`, R.id); } }
    }
  }
  function makeDrone(S, R, key, i) {
    const H = HELPERS[key], b = R.body, p = b.getWorldPoint(V(-R.hl - 0.35, (i - 1) * 0.35));
    const body = S.world.createBody({ type: 'dynamic', position: p, linearDamping: 2.5, angularDamping: 2, fixedRotation: true });
    const d = { key, H, owner: R, body, hp: H.hp * Math.max(1, pk(key)) * pkR(key, R) / pk(key), maxHp: H.hp * Math.max(1, pk(key)) * pkR(key, R) / pk(key), alive: true, cool: 1 + S.rng() * 2, ang: i * 2.1, off: 0, beam: null, spin: 0 };
    d.fx = body.createFixture({ shape: pl.Circle(H.r), density: H.mass / (Math.PI * H.r * H.r), isSensor: !H.physical, friction: 0.3, restitution: 0.5, filterGroupIndex: R.group, userData: { drone: d } });
    R.drones.push(d); S.drones.push(d);
  }
  function damageDrone(S, d, dmg, src, x, y) {
    if (!d.alive || dmg <= 0) return;
    d.hp -= dmg; d.hitT = 0.12; const R = d.owner;
    if (src && src !== R) { src.stats.dealt += dmg; src.lastHit = S.t; src.stats.dealtBy.drone = (src.stats.dealtBy.drone || 0) + dmg; }
    if (d.hp > 0) return;
    d.alive = false; d.beam = null;
    const p = d.body.getPosition(), v = d.body.getLinearVelocity(), lp = R.body.getLocalPoint(p);
    const oct = []; for (let k = 0; k < 6; k++) oct.push([Math.cos(k / 6 * TAU) * d.H.r, Math.sin(k / 6 * TAU) * d.H.r]);
    S.world.destroyBody(d.body);
    spawnLoose(S, R, d.H.label + ' wreck', oct, [lp.x, lp.y], d.H.mass, [v.x + (S.rng() - 0.5) * 3, v.y + (S.rng() - 0.5) * 3]);
    R.stats.lost.push({ t: S.t, label: d.H.label, cause: 'drone', by: src && src !== R ? src.name : '' });
    if (src && src !== R) src.hype = Math.min(100, (src.hype || 0) + 8);
    S.fx.push({ type: 'boom', x: p.x, y: p.y, power: 12 }); callout(S, 'DRONE DOWN!', p.x, p.y, false);
    say(S, `${R.name}: ${d.H.label.toLowerCase()} shot down${src && src !== R ? ` by ${src.name}` : ''}`, R.id, true);
  }
  // drones fly to a spot that depends on their job, then do it
  function drones(S) {
    for (const R of S.robots) { R.boostK = 1; R.spotting = false; }
    for (const d of S.drones) {
      if (!d.alive) continue;
      const R = d.owner, E = R.enemy, b = d.body, p = b.getPosition(), v = b.getLinearVelocity(), rp = R.body.getPosition(), ep = E.body.getPosition();
      const fwd = R.body.getWorldVector(V(1, 0)); let ux = ep.x - rp.x, uy = ep.y - rp.y; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
      const duty = pk(d.key), idle = !R.alive || d.off > 0 || R.stun > 0 || R.fried || R.chipFreeze > 0 || (duty < 1 && ((S.t / 4 + d.ang * 0.13) % 1) > duty); // potency < 1: recharges part of the time
      if (d.off > 0) d.off -= DT; if (d.cool > 0) d.cool -= DT; if (d.hitT > 0) d.hitT -= DT;
      d.spin += DT * (idle ? 8 : 40);
      let tx = rp.x - fwd.x * (R.hl + 0.4), ty = rp.y - fwd.y * (R.hl + 0.4), vmax = 6;
      const k = d.key, de = Math.hypot(p.x - ep.x, p.y - ep.y);
      if (!idle) {
        if (k === 'gunner') { d.ang += DT * 1.7; tx = rp.x + Math.cos(d.ang) * 0.8; ty = rp.y + Math.sin(d.ang) * 0.8; }
        else if (k === 'laser') { const a = Math.atan2(rp.y - ep.y, rp.x - ep.x) + Math.sin(S.t * 0.7 + d.ang) * 0.6; tx = ep.x + Math.cos(a) * 2.0; ty = ep.y + Math.sin(a) * 2.0; }
        else if (k === 'booster') { tx = rp.x - fwd.x * (R.hl + 0.16); ty = rp.y - fwd.y * (R.hl + 0.16); vmax = 9; }
        else if (k === 'blocker') { tx = rp.x + ux * (R.hl + 0.5); ty = rp.y + uy * (R.hl + 0.5); vmax = 4.5; }
        else if (k === 'bodyguard') { tx = rp.x + ux * (R.hl + 0.55) - uy * 0.12; ty = rp.y + uy * (R.hl + 0.55) + ux * 0.12; }
        else if (k === 'waller') { tx = rp.x - uy * 0.65; ty = rp.y + ux * 0.65; }
        else if (k === 'spotter') { tx = rp.x - fwd.x * 0.3 + uy * 0.55; ty = rp.y - fwd.y * 0.3 - ux * 0.55; }
        else if (k === 'jammer') { const a = Math.atan2(rp.y - ep.y, rp.x - ep.x) + 1.1 * (d.ang ? 1 : -1); tx = ep.x + Math.cos(a) * 1.15; ty = ep.y + Math.sin(a) * 1.15; vmax = 5; }
      } else { tx = p.x; ty = p.y; vmax = 0.5; }
      tx = clamp(tx, -(HALF - S.sq.x - 0.25), HALF - S.sq.x - 0.25); ty = clamp(ty, -(HALF - S.sq.y - 0.25), HALF - S.sq.y - 0.25);
      let vx = (tx - p.x) * 5, vy = (ty - p.y) * 5; const vl = Math.hypot(vx, vy); if (vl > vmax) { vx *= vmax / vl; vy *= vmax / vl; }
      const m = b.getMass(); b.applyForce(V((vx - v.x) * m * 10, (vy - v.y) * m * 10), p, true);
      d.beam = null; if (idle) continue;
      const near = Math.hypot(p.x - rp.x, p.y - rp.y);
      const hurt = (k === 'medic' || k === 'fieldmedic') && near < 1.3 && (f01(R) < 1 || R.internals.some(q => q.hp < q.maxHp && (q.hp > 0 || q.key === 'motor' || q.key === 'wmotor')) || R.parts.some(q => q.attached && q.hp < q.maxHp));
      if (!hurt) d.revive = 0;
      if (hurt) {
        const c = R.chassis, hk = k === 'fieldmedic' ? pkR('fieldmedic', R) : pkR('medic', R); c.hp = Math.min(c.maxHp, c.hp + 4 * hk * DT); for (const q of R.internals) if (q.hp > 0) q.hp = Math.min(q.maxHp, q.hp + 2 * hk * DT); for (const q of R.parts) if (q.attached && q.hp > 0 && q !== c) q.hp = Math.min(q.maxHp, q.hp + 3 * hk * DT); if (R.fo && !R.fo.done && !R.fo.keep) R.fo.pool = Math.min(R.fo.max, R.fo.pool + 3 * hk * DT); // T73: the piece too
        // a burnt-out motor gets restarted after 5 s of patching
        const dead = R.internals.find(q => q.hp <= 0 && (q.key === 'motor' || q.key === 'wmotor'));
        if (dead) { d.revive = (d.revive || 0) + DT; if (d.revive > 9) { d.revive = 0; dead.hp = dead.maxHp * 0.35; dead.state = ''; dead.heat = 0; callout(S, 'PATCHED UP!', rp.x, rp.y, false); say(S, `${R.name}: medic drone restarts the ${dead.label.toLowerCase()}`, R.id, true); } } if (R.battery.fire) R.battery.fire = Math.max(0, R.battery.fire - DT);
        d.beam = { x0: p.x, y0: p.y, x1: rp.x, y1: rp.y, heal: true };
      } else if (k === 'gunner' && E.alive && de < 4 && d.cool <= 0) {
        const ev = E.body.getLinearVelocity(), lead = de / 20, a = Math.atan2(ep.y + ev.y * lead - p.y, ep.x + ev.x * lead - p.x) + (S.rng() - 0.5) * 0.12 * (R.spotting ? 0.6 : 1);
        fireShot(S, R, p.x, p.y, Math.cos(a) * 20, Math.sin(a) * 20, { dmg: 3.2 * pkR('gunner', R), r: 0.02, mass: 0.05, life: 0.4, cause: 'dronegun', kick: 1.5, bounces: 0 }); d.cool = 0.5; d.muzzle = 0.06;
      } else if (k === 'laser' && E.alive && de < 2.8) {
        const end = [p.x + (ep.x - p.x) / de * 3.2, p.y + (ep.y - p.y) / de * 3.2], h = ray(S, [p.x, p.y], end, R.group);
        d.beam = { x0: p.x, y0: p.y, x1: h ? h.x : end[0], y1: h ? h.y : end[1] };
        if (h && h.part && h.part.attached) { const lp = h.part.body.getLocalPoint(V(h.x, h.y)); hit(S, h.part, 3.5 * pkR('laser', R) * DT, { src: R, cause: 'dronelaser', lp: [lp.x, lp.y], blp: h.part.body === h.part.robot.body ? [lp.x, lp.y] : null, x: h.x, y: h.y, ignoreThr: true, pen: 1 }); h.part.heat += 10 * DT; h.part.robot.lastHeater = R; }
        else if (h && h.drone) damageDrone(S, h.drone, 6 * DT, R, h.x, h.y);
      } else if (k === 'booster' && near < R.hl + 0.45) {
        R.boostK = 1 + 0.5 * pkQ('booster', R);
        const err = Math.abs(wrap(Math.atan2(ep.y - rp.y, ep.x - rp.x) - R.body.getAngle()));
        if (d.cool <= 0 && E.alive && ul > 1.2 && ul < 3.2 && err < 0.3 && R.airborne <= 0) { R.nitro = Math.max(R.nitro || 0, 1.2); d.cool = 7; /* Kev, 9 Nov parts check: 4.5 s made it as strong as a legendary */ S.fx.push({ type: 'dash', robot: R.id }); callout(S, 'BOOST!', rp.x, rp.y, false); }
      } else if (k === 'waller' && d.cool <= 0 && E.alive && ul > 1.0 && ul < 4.5) {
        const cx = rp.x + ux * (R.hl + 0.6), cy = rp.y + uy * (R.hl + 0.6);
        if (S.robots.some(Q => { const q = Q.body.getPosition(); return Math.hypot(q.x - cx, q.y - cy) < Q.hl + 0.25; }) || Math.abs(cx) > HALF - 0.3 || Math.abs(cy) > HALF - 0.3) d.cool = 0.3;
        else {
          const wb = S.world.createBody({ type: 'static', position: V(cx, cy), angle: Math.atan2(uy, ux) });
          wb.createFixture({ shape: pl.Box(0.035, 0.5), friction: 0.2, restitution: 0.8, filterGroupIndex: R.group, userData: { ewall: true, owner: R } });
          S.ewalls.push({ body: wb, life: 3.5 * pkQ('waller', R), owner: R, x: cx, y: cy, a: Math.atan2(uy, ux) }); d.cool = 4.5; S.fx.push({ type: 'ewall', x: cx, y: cy });
        }
      } else if (k === 'spotter') R.spotting = true;
      else if (k === 'jammer' && de < 1.7) { E.jammed = 0.15; E.jamQ = pq('jammer', R); E.modOff = Math.max(E.modOff || 0, 0.15); }
    }
  }
  const f01 = R => Math.min(R.chassis.hp / R.chassis.maxHp, 1);
  const pk = k => ARC.pk[k] == null ? 1 : ARC.pk[k];
  // Kev, 15 Nov: a part's numbers (damage, healing, HP) grow with the robot that carries it (spec.partK, set by lineup.js from its level);
  // only for drones and modules that came from part cards (spec.fromParts), never a robot's own module
  // Kev, 16 Nov (rarity): a part card can be a better copy; spec.partQ[part] is its strength multiplier (lineup.js RAR_Q), on top of the above
  const pq = (k, R) => R && R.spec && R.spec.partQ && R.spec.partQ[k] ? R.spec.partQ[k] : 1;
  const pkQ = (k, R) => pk(k) * pq(k, R);
  const pkR = (k, R) => pk(k) * pq(k, R) * (R && R.spec && R.spec.partK && (R.spec.fromParts || []).includes(k) ? R.spec.partK : 1);
  const QSHIELD = { t: 1.5, cd: 8 }; // legendary quantum shield: phase time and recharge (s)
  function makeRobot(S, spec, id, x, y, ang) {
    const NB = S.ng && NG_BODY[spec.preset] ? NG_BODY[spec.preset] : null;   // T75 (next gen): its body shape
    if (NB && NB.hullShape) spec.shape = NB.hullShape;
    if (NB && NB.ngK) { spec.hpK = (spec.hpK || 1) * NB.ngK; spec.dmgK = (spec.dmgK || 1) * NB.ngK; }   // T81: a next-gen-only power dial (HP and damage x ngK, only with the switch on)
    const C = CHASSIS[spec.chassis], hl = C.hl * (NB && NB.kl || 1), hw = C.hw * (NB && NB.kw || 1), W = WEAPONS[spec.weapon], a = spec.armour;
    const HB = NB && NB.hull ? NB.hull(hl, hw) : null, HP = HB ? [HB.main].concat(HB.ext.map(e => e.v)) : null;
    const EX = !!(NB && NB.exact && HP), xsAll = HP ? HP.flatMap(P => P.map(q => q[0])) : [], hxMin = HP ? Math.min(...xsAll) : -hl, hxMax = HP ? Math.max(...xsAll) : hl;   // T78a: exact outlines
    const wAt = (x, side) => { let m = -1e9; for (const P of HP) { const xs = P.map(q => q[0]); if (x < Math.min(...xs) - 0.02 || x > Math.max(...xs) + 0.02) continue; const [a, b] = spanAt(P, x); m = Math.max(m, side < 0 ? -a : b); } return m > -1e9 ? m : hw; };
    const hwAt = (x, side) => { if (!HP) return hw; if (EX) return wAt(x, side); let m = -1e9; for (const P of HP) { const xs = P.map(q => q[0]); if (x < Math.min(...xs) - 0.02 || x > Math.max(...xs) + 0.02) continue; for (const q of P) m = Math.max(m, side * q[1]); } return m > -1e9 ? m : hw; };
    const body = S.world.createBody({ type: 'dynamic', position: V(x, y), angle: ang, linearDamping: 0.12, angularDamping: 0.5 });
    const group = -(id + 1);
    const R = {
      id, spec, body, group, name: spec.name || spec.preset || W.label, parts: [], internals: [], slots: [], hl, hw, C, W,
      ctl: { L: 0, R: 0 }, alive: true, ko: null, airborne: 0, airMax: 0, lifted: 0, flipped: false, selfRight: 0,
      stats: { dealt: 0, taken: 0, biggest: 0, biggestBy: '', lost: [], dealtBy: {} }, stuckT: 0, unstick: 0, glitch: 0, glitchCtl: null,
      noDrive: 0, turretA: ang, cool: 0, gas: 12, swing: 0, grab: null, drumE: 0, bladeW: 0, beam: null, flameOn: 0, orbit: id ? 1 : -1, mortarAim: null,
    };
    const parts = R.parts;
    const hpK = spec.hpK || 1; // power level knob (2.0 tiers): multiplies every part's HP
    R.hpK0 = hpK;
    const addPart = (key, label, kind, verts, o) => {
      const ar = area(verts), mass = o.mass;
      const fx = (o.body || body).createFixture({ shape: pl.Polygon(verts.map(p => V(p[0], p[1]))), density: mass / ar, friction: o.friction == null ? 0.45 : o.friction, restitution: o.rest == null ? 0.15 : o.rest, filterGroupIndex: group });
      const part = { key, label, kind, verts, home: verts.map(q => q.slice()), outline: subdivide(verts), dents: [], scratches: [], fx, body: o.body || body, robot: R, attached: true, hp: o.hp * hpK, maxHp: o.hp * hpK, heat: 0, thr: o.thr || 0, sharp: o.sharp == null ? 0.35 : o.sharp, tough: o.tough || 1, mass, state: '', jam: 0, z: o.z || 0, v0: verts, m0: mass };   // v0 / m0: the shape and mass it was built with (wear marks, T41)
      fx.setUserData({ part }); parts.push(part); return part;
    };
    const addInt = (key, label, lp, hp, o = {}) => { hp *= hpK; const p = Object.assign({ key, label, kind: 'internal', lp, hp, maxHp: hp, heat: 0, robot: R, attached: true, state: '', jam: 0, stuck: 0, stuckDir: 1 }, o); R.internals.push(p); return p; };
    // internals first (their mass goes into the chassis)
    const bat = BATTERIES[spec.battery];
    R.battery = addInt('battery', 'Battery', [-0.45 * hl, 0.2 * hw], bat.hp);
    R.radio = addInt('radio', 'Radio receiver', [0.12 * hl, -0.4 * hw], 26);
    const D = DRIVES[spec.drive], wheelsN = D.n, tracks = spec.drive === 'tracks';
    R.D = D; R.P = PROCS[spec.proc]; R.M = MODULES[spec.mod]; R.mod = spec.mod; R.proc = spec.proc; R.kbK = D.kb;
    R.strain = D.strain + R.P.strain + R.M.strain; R.modCd = 2 + S.rng() * 1.5; R.stun = 0; R.lastHurt = -9; R.dashCd = 1.5; R.dashT = 0; R.weave = 1; R.weaveT = 0;
    if (R.mod === 'shield') { R.eShMax = 30 * pkR('shield', R); R.eSh = R.eShMax; }
    const wx = wheelsN === 6 ? [0.62 * hl, 0, -0.62 * hl] : wheelsN === 4 ? [0.55 * hl, -0.55 * hl] : [0];
    const wy = hw + 0.075, whx = tracks ? hl * 0.92 : wheelsN === 4 ? 0.11 : 0.135, why = tracks ? 0.062 : wheelsN === 4 ? 0.05 : 0.056;
    const extraMass = MOTORS[spec.motor].mass + bat.mass + a.top * 4 + 2 + D.mass + R.M.mass + (W.cat === 'top' ? W.mass : W.cat === 'spin' ? 5 : 0) + (design(spec).cm || 0);
    const cm = C.mass + extraMass, aAll = HP ? HP.reduce((t, P) => t + area(P), 0) : 1, rearM = HB && HB.noRear && a.rear > 0 ? 2.5 * a.rear * (BUMPERS[spec.bumper] || BUMPERS.steel).massK : 0;
    const chassis = addPart('chassis', 'Chassis', 'chassis', HB ? HB.main : hullVerts(spec.shape, hl, hw), { mass: HB ? cm * area(HB.main) / aAll : cm, hp: C.hp, thr: 2, z: 1 });
    R.chassis = chassis;
    if (HB) for (const e of HB.ext) { const q = addPart('armour', e.label, 'armour', e.v, { mass: cm * area(e.v) / aAll + rearM / HB.ext.length, hp: C.hp * (NB.extHp || NG_EXT_HP), thr: 2, rest: 0.15 }); q.ext = true; }   // T75: the extra hull pieces (their share of the weight; a fork's rear plate weight goes into its prongs)
    if (NB) { R.ng = NB.shape; R.ngSoft = NB.soft ? [NB.soft[0] * hl, NB.soft[1] * hw] : null; if (NB.hopper) R.ngHopper = [NB.hopper[0] * hl, NB.hopper[1] * hw]; }   // (T78b: where Scavenger's hopper is drawn, on its arm)
    // wheels + their motors
    for (const side of [-1, 1]) for (const xx of wx) {
      const nm = (side < 0 ? 'Left' : 'Right') + (wheelsN === 6 ? (xx > 0 ? ' front' : xx < 0 ? ' rear' : ' middle') : wheelsN === 4 ? (xx > 0 ? ' front' : ' rear') : '');
      const wyS = HP ? hwAt(xx, side) + 0.075 : wy, hwS = HP ? hwAt(xx, side) : hw;   // T75: a wheel sits against the hull where it is
      const wheel = wheelsN === 6 ? addPart('wheel', nm + ' leg', 'wheel', rect(xx, side * (wyS + 0.05), 0.06, 0.045), { mass: 2.2, hp: 45, friction: 0.7, tough: 0.9 })
        : addPart('wheel', nm + (tracks ? ' track' : spec.drive === 'omni' ? ' omni wheel' : ' wheel'), 'wheel', rect(xx, side * wyS, whx, why), { mass: 2.2, hp: tracks ? 80 : 38, friction: 0.7, tough: tracks ? 0.8 : 1.1 });
      if (wheelsN === 6) { wheel.leg = true; }
      const motor = addInt('motor', nm + ' motor', [xx, side * (hwS - 0.09)], 34);
      const slot = { lp: [xx, side * wyS], side, wheel, motor, spin: 0, r: why * 0 + 0.07, slip: 0 };
      if (wheelsN === 6) slot.tri = (side > 0) !== (xx === 0); // alternating tripods
      wheel.slot = slot; motor.slot = slot; R.slots.push(slot);
    }
    // armour plates (t = thickness grows with level)
    const plate = lvl => 0.022 + 0.016 * lvl;
    const BK = BUMPERS[spec.bumper] ? spec.bumper : 'steel', BB = BUMPERS[BK];
    const amat = lvl => ({ hp: 30 * lvl * BB.hpK, thr: 3 * lvl * BB.thrK, rest: BB.rest, sharp: BK === 'spiked' ? 1.6 : 0.35 });
    if (a.side > 0) for (const side of [-1, 1]) {
      // plates follow the hull: bevelled ends on chamfered and round hulls, a swept-back front on the wedge
      if (EX && NB.plateSplit) { const hs = wx.map(xw => hwAt(xw, side)), mx = Math.max(...hs);   // T78b: where a wheel sits tucked into an open corner (an L), that side gets two plates, each close outside its own wheels
        if (mx - Math.min(...hs) > 0.1 * hw) { const t = plate(a.side), A0 = amat(a.side), G = [wx.filter((xw, j) => hs[j] > mx - 0.05 * hw), wx.filter((xw, j) => hs[j] <= mx - 0.05 * hw)];
          const segs = G.map((g, gi) => { let x0 = Math.min(...g.map(xw => xw - whx - 0.02)), x1 = Math.max(...g.map(xw => xw + whx + 0.02)); const y = Math.max(...g.map(xw => hwAt(xw, side))) + 0.075 + why + 0.015;
            if (!gi) for (let j = 0; j <= 40; j++) { const x = hxMin + (hxMax - hxMin) * j / 40; if (wAt(x, side) > mx - 0.05 * hw) { x0 = Math.min(x0, x - 0.03 * hl); x1 = Math.max(x1, x + 0.03 * hl); } }
            return { x0: x0 + 0.03 * hl, x1: x1 - 0.03 * hl, y }; });
          const Lt = segs.reduce((s2, g) => s2 + g.x1 - g.x0, 0);
          segs.forEach((g, gi) => { const f = (g.x1 - g.x0) / Lt, pv = [[g.x0, side * g.y], [g.x1, side * g.y], [g.x1, side * (g.y + t)], [g.x0, side * (g.y + t)]]; if (side > 0) pv.reverse();
            addPart('armour', (side < 0 ? 'Left' : 'Right') + ' armour' + (gi ? ' (corner)' : ''), 'armour', pv, Object.assign({}, A0, { mass: 3.5 * a.side * BB.massK * f, hp: A0.hp * f })); });
          continue; } }
      let sx0 = -hl, sx1 = hl, sw = hw;   // T75: on a hull of several pieces the plate covers the stretch where that side is widest
      if (HP) { sw = Math.max(...HP.map(P => Math.max(...P.map(q => side * q[1])))); sx0 = 1e9; sx1 = -1e9; for (const P of HP) if (Math.max(...P.map(q => side * q[1])) > sw - 1e-6) { for (const q of P) { sx0 = Math.min(sx0, q[0]); sx1 = Math.max(sx1, q[0]); } } }
      if (EX) { sx0 = 1e9; sx1 = -1e9; const k = NB.plateK || 0.85; for (let j = 0; j <= 40; j++) { const x = hxMin + (hxMax - hxMin) * j / 40; if (wAt(x, side) >= k * sw - 1e-6) { sx0 = Math.min(sx0, x); sx1 = Math.max(sx1, x); } } sx0 -= 0.03 * hl; sx1 += 0.03 * hl; for (const xw of wx) { sx0 = Math.min(sx0, xw - whx - 0.02); sx1 = Math.max(sx1, xw + whx + 0.02); }   // T78a: the stretch where that side is near its widest, and along all its wheels (they stay shielded),
        let yy = sw + 0.03; for (const xw of wx) if (xw + whx > sx0 && xw - whx < sx1) yy = Math.max(yy, hwAt(xw, side) + 0.075 + why + 0.015); sw = yy - 0.15; }   // close outside the wheels or tracks that are there
      const t = plate(a.side), yi = side * (sw + 0.15), yo = side * (sw + 0.15 + t), xa = HP ? sx0 + 0.03 * hl : -hl * 0.97, xb = HP ? sx1 - 0.03 * hl : hl * 0.97, sh = spec.shape;   // (without a new shape: exactly as before)
      let eB = sh === 'chamfer' ? hw * 0.35 : sh === 'round' ? hw * 0.6 : 0, eF = sh === 'wedge' ? hl * 0.75 : eB; if (EX) { eB = Math.min(eB, 0.3 * (xb - xa)); eF = Math.min(eF, 0.3 * (xb - xa)); }   // (T78a: a short plate keeps its bevels short)
      const pv = [[xa, yi], [xb, yi], [xb - eF, yo], [xa + eB, yo]]; if (side > 0) pv.reverse();
      addPart('armour', (side < 0 ? 'Left' : 'Right') + ' armour', 'armour', pv, Object.assign({ mass: 3.5 * a.side * BB.massK }, amat(a.side)));
    }
    let bev = spec.shape === 'chamfer' ? hw * 0.3 : spec.shape === 'round' ? hw * 0.55 : 0;
    if (a.rear > 0 && !(HB && HB.noRear)) { const t = plate(a.rear), W2 = hw + 0.15;
      let rx = -hl, ry0 = -W2, ry1 = W2; if (HP) { rx = Math.min(...HP.map(P => Math.min(...P.map(q => q[0])))); const at = HP.filter(P => Math.min(...P.map(q => q[0])) < rx + 1e-6); ry0 = Math.min(...at.map(P => Math.min(...P.map(q => q[1])))) - 0.04; ry1 = Math.max(...at.map(P => Math.max(...P.map(q => q[1])))) + 0.04; }   // T75: across the hull's back end
      if (EX) { const x = rx + 0.04 * hl, w0 = Math.max(0.3 * hw, wAt(x, -1)), w1 = Math.max(0.3 * hw, wAt(x, 1)); ry0 = -w0 - 0.04; ry1 = w1 + 0.04; bev = Math.min(bev, 0.25 * (ry1 - ry0)); }   // T78a: as wide as the back end is
      addPart('armour', 'Rear armour', 'armour', [[rx, ry0], [rx, ry1], [rx - t, ry1 - bev], [rx - t, ry0 + bev]].reverse(), Object.assign({ mass: 2.5 * a.rear * BB.massK }, amat(a.rear))); }
    if (a.front > 0) { const t = plate(a.front); let W2 = spec.shape === 'wedge' ? hw * 0.5 : hw + 0.15, fx = hl; if (EX) { fx = hxMax; const x = fx - 0.04 * hl, ww = Math.max(wAt(x, -1), wAt(x, 1)); W2 = Math.max(0.3 * hw, ww) + (ww > 0.95 * hw ? 0.15 : 0.04); bev = Math.min(bev, 0.25 * W2); }   // T78a: as wide as the nose is
      addPart('armour', 'Front armour', 'armour', [[fx, -W2], [fx + t, -W2 + bev], [fx + t, W2 - bev], [fx, W2]], Object.assign({ mass: 2.5 * a.front * BB.massK }, amat(a.front))); }
    R.topArmour = a.top; R.bumper = BK;
    // top plate (lid) over the electronics: rattles loose under hits; when it flies off the processor chip is exposed
    { let lv = hullVerts(spec.shape, hl * 0.72, hw * 0.78).map(q => [q[0] - 0.05 * hl, q[1]]);
      if (HB) { const xs = HB.main.map(q => q[0]), ys = HB.main.map(q => q[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2; lv = EX ? HB.main.map(q => [cx - 0.03 * hl + (q[0] - cx) * 0.72, cy + (q[1] - cy) * 0.78]) : rect(cx - 0.03 * hl, cy, (Math.max(...xs) - Math.min(...xs)) / 2 * 0.72, (Math.max(...ys) - Math.min(...ys)) / 2 * 0.78); }   /* T75: the top plate sits on the chassis piece */ R.lid = { key: 'lid', label: 'Top plate', kind: 'lid', verts: lv, home: lv.map(q => q.slice()), outline: subdivide(lv), dents: [], scratches: [], body, robot: R, attached: true, hp: 18 + 26 * a.top, maxHp: 18 + 26 * a.top, heat: 0, state: '' }; }
    for (const q of parts) if (q.kind === 'armour') q.bumper = BK;
    // weapon
    const w = spec.weapon;
    if (w === 'spinner') {
      const px = hl + 0.1;
      const blade = S.world.createBody({ type: 'dynamic', position: body.getWorldPoint(V(px, 0)), angle: ang + 0.4, bullet: true, angularDamping: 0.05, linearDamping: 0.1 });
      const D = design(spec), L = D.L || 0.52, H = D.H || 0.045;
      R.blade = addPart('blade', 'Spinner bar', 'weapon', [[-L, -H * 0.6], [-L + 0.06, -H], [L - 0.06, -H], [L, -H * 0.6], [L, H * 0.6], [L - 0.06, H], [-L + 0.06, H], [-L, H * 0.6]], { mass: D.mass || 9, hp: 120, sharp: 3.4, tough: 0.12, rest: 0.25, friction: 0.3, body: blade, z: 2 });
      R.blade.home = R.blade.verts.map(q => [px + q[1], q[0] * 0.8]);
      R.joint = S.world.createJoint(pl.RevoluteJoint({ enableMotor: true, motorSpeed: 0, maxMotorTorque: 16 }, body, blade, body.getWorldPoint(V(px, 0))));
      R.wmotor = addInt('wmotor', 'Spinner motor', [0.62 * hl, 0], 40);
      R.bladeMax = 72;
    } else if (w === 'drum') {
      const D = design(spec), dr = D.r || 0.1;
      R.tool = addPart('drum', 'Drum', 'weapon', rect(hl + dr, 0, dr, hw + 0.03 + (D.wide || 0)), { mass: D.mass || 12, hp: 120, sharp: 0.6, tough: 0.4, z: 2 });
      R.wmotor = addInt('wmotor', 'Drum motor', [0.62 * hl, 0], 40);
    } else if (w === 'flipper') {
      R.tool = addPart('flipper', 'Flipper', 'weapon', [[hl, -hw - 0.12], [hl + 0.24, -hw + 0.0], [hl + 0.24, hw - 0.0], [hl, hw + 0.12]], { mass: 10, hp: 130, sharp: 0.3, tough: 0.6, friction: 0.15, z: 2 });
      R.wmotor = addInt('wmotor', 'Gas ram', [0.3 * hl, 0], 40);
    } else if (w === 'crusher') {
      R.tool = addPart('jaws', 'Crusher jaws', 'weapon', rect(hl + 0.06, 0, 0.06, hw), { mass: 12, hp: 100, sharp: 0.5, tough: 0.5, z: 2 });
      R.wmotor = addInt('wmotor', 'Hydraulic pump', [0.2 * hl, 0], 40);
    } else if (w === 'wedge') {
      R.tool = addPart('wedge', 'Wedge', 'weapon', [[hl, -hw - 0.16], [hl + 0.28, -hw - 0.2], [hl + 0.28, hw + 0.2], [hl, hw + 0.16]], { mass: 10, hp: 150, sharp: 0.25, tough: 0.35, friction: 0.05, z: 2 });
      R.wedgeBoost = 1.25;
    } else if (w === 'glove') {
      // a real piston: the glove is its own body on a sliding joint that shoots out 0.5 m and pulls back
      const D = design(spec), gk = D.gk || 1; R.gloveK = gk; R.stroke = D.stroke || 0.5;
      const gx = hl + 0.09 * gk, gb = S.world.createBody({ type: 'dynamic', position: body.getWorldPoint(V(gx, 0)), angle: ang, linearDamping: 0.5, angularDamping: 2 });
      R.tool = addPart('glove', 'Boxing glove', 'weapon', rect(0, 0, 0.085 * gk, 0.17 * gk), { mass: D.mass || 5, hp: 160, sharp: 0.35, tough: 0.22, rest: 0.6, body: gb, z: 2 });
      R.tool.home = rect(gx, 0, 0.085 * gk, 0.17 * gk);
      R.gjoint = S.world.createJoint(pl.PrismaticJoint({ enableLimit: true, lowerTranslation: 0, upperTranslation: R.stroke, enableMotor: true, maxMotorForce: 2500, motorSpeed: -3 }, body, gb, body.getWorldPoint(V(gx, 0)), body.getWorldVector(V(1, 0))));
      R.wmotor = addInt('wmotor', 'Piston ram', [0.4 * hl, 0], 40);
    } else if (w === 'buzzsaw' || w === 'sawrocket') {
      const px = hl + 0.13 + (design(spec).br ? design(spec).br - 0.14 : 0), sb = S.world.createBody({ type: 'dynamic', position: body.getWorldPoint(V(px, 0)), angle: ang, bullet: true, angularDamping: 0.05 });
      const D = design(spec), br = D.br || 0.14; R.buzzR = br;
      const circ = []; for (let k = 0; k < 12; k++) circ.push([Math.cos(k / 12 * TAU) * br, Math.sin(k / 12 * TAU) * br]);
      R.buzz = addPart('buzz', 'Buzzsaw', 'weapon', circ, { mass: D.mass || 4, hp: 95, sharp: 2.4, tough: 0.3, rest: 0.1, friction: 0.7, body: sb, z: 2 });
      R.buzz.home = circ.map(q => [q[0] + px, q[1]]);
      R.bjoint = S.world.createJoint(pl.RevoluteJoint({ enableMotor: true, motorSpeed: 0, maxMotorTorque: 7 }, body, sb, body.getWorldPoint(V(px, 0))));
      R.wmotor = addInt('wmotor', 'Saw motor', [0.6 * hl, 0], 40); R.buzzMax = 110;
      if (w === 'sawrocket') R.turret = addInt('turret', 'Rocket pod', [-0.2 * hl, 0], 48, { top: true });
    } else if (w === 'spear') {
      const D = design(spec), sl = D.len || 0.72, sw = D.w || 0.05, sm = D.len ? sl * 0.694 : 0.5, sn = D.w ? sw * 0.7 : 0.035;
      R.tool = addPart('spear', 'Spear', 'weapon', [[hl, -sw], [hl + sm, -sn], [hl + sl, 0], [hl + sm, sn], [hl, sw]], { mass: D.mass || 9, hp: 85, sharp: 3.2, tough: 0.55, friction: 0.2, z: 2 });
    } else if (w === 'flail') {
      const arm = S.world.createBody({ type: 'dynamic', position: body.getWorldPoint(V(0, 0)), angle: ang, angularDamping: 0.05 });
      arm.createFixture({ shape: pl.Box(0.2, 0.03, V(0.2, 0)), density: 40, filterMaskBits: 0, filterCategoryBits: 0 });
      const D = design(spec), ch = D.chain || 0.42, br = D.br || 0.11; R.ballK = br / 0.11;
      const tip = arm.getWorldPoint(V(0.4, 0)), bp = V(tip.x + Math.cos(ang) * ch, tip.y + Math.sin(ang) * ch);
      const ballBody = S.world.createBody({ type: 'dynamic', position: bp, bullet: true, linearDamping: 0.3, angularDamping: 0.3 });
      const oct = []; for (let k = 0; k < 8; k++) oct.push([Math.cos(k / 8 * TAU) * br, Math.sin(k / 8 * TAU) * br]);
      R.ball = addPart('ball', 'Flail ball', 'weapon', oct, { mass: D.mass || 7, hp: 150, sharp: 1.3, tough: 0.25, rest: 0.4, body: ballBody, z: 2 });
      R.ball.home = oct.map(q => [q[0] + hl + 0.3, q[1]]);
      R.flailArm = arm;
      R.joint = S.world.createJoint(pl.RevoluteJoint({ enableMotor: true, motorSpeed: 0, maxMotorTorque: 60 }, body, arm, body.getWorldPoint(V(0, 0))));
      R.rope = S.world.createJoint(pl.DistanceJoint({ frequencyHz: 0, dampingRatio: 0 }, arm, ballBody, tip, bp));
      R.wmotor = addInt('wmotor', 'Flail motor', [0, 0.25 * hw], 45);
      R.bladeMax = 16;
    } else if (w === 'shell') {
      // the shell has to cover everything bolted to the chassis
      let rad = 0; for (const q of parts) if (q.body === body) for (const v of q.verts) rad = Math.max(rad, Math.hypot(v[0], v[1]));
      rad += 0.05; R.shellR = rad;
      const sb = S.world.createBody({ type: 'dynamic', position: body.getPosition(), angle: ang, bullet: true, angularDamping: 0.05, linearDamping: 0.1 });
      const vs = []; for (let k = 0; k < 12; k++) vs.push([Math.cos(k / 12 * TAU) * rad, Math.sin(k / 12 * TAU) * rad]);
      R.shell = addPart('shell', 'Spinning shell', 'weapon', vs, { mass: 11, hp: 240, sharp: 1.7, tough: 0.18, rest: 0.3, friction: 0.35, body: sb, z: 2 });
      for (const sg of [1, -1]) { const tv = [[rad - 0.04, -0.05], [rad + 0.07, -0.025], [rad + 0.07, 0.025], [rad - 0.04, 0.05]].map(q => [q[0] * sg, q[1] * sg]); sb.createFixture({ shape: pl.Polygon(tv.map(q => V(q[0], q[1]))), density: 1 / area(tv), friction: 0.35, restitution: 0.3, filterGroupIndex: group, userData: { part: R.shell } }); }
      R.sjoint = S.world.createJoint(pl.RevoluteJoint({ enableMotor: true, motorSpeed: 0, maxMotorTorque: 30 }, body, sb, body.getPosition()));
      R.shell.sep = true; R.shell.joint = R.sjoint; R.shell.jname = 'sjoint';
      R.wmotor = addInt('wmotor', 'Shell motor', [0.1 * hl, 0.2 * hw], 45);
      R.bladeMax = 34;
    } else if (w === 'sweeper') {
      const px = hl + 0.04, a0 = -1.5, ab = S.world.createBody({ type: 'dynamic', position: body.getWorldPoint(V(px, 0)), angle: ang + a0, bullet: true, angularDamping: 0.3 });
      const Lr = 0.62, av = [[0, -0.03], [Lr, -0.08], [Lr + 0.03, 0], [Lr, 0.08], [0, 0.03]];
      R.sweep = addPart('sweeper', 'Sweeper axe', 'weapon', av, { mass: 7, hp: 150, sharp: 2.6, tough: 0.2, rest: 0.2, friction: 0.3, body: ab, z: 2 });
      R.sweep.home = av.map(q => [px + q[0] * Math.cos(a0) - q[1] * Math.sin(a0), q[0] * Math.sin(a0) + q[1] * Math.cos(a0)]);
      R.swjoint = S.world.createJoint(pl.RevoluteJoint({ enableLimit: true, lowerAngle: -1.6, upperAngle: 1.6, referenceAngle: 0, enableMotor: true, motorSpeed: 0, maxMotorTorque: 15 }, body, ab, body.getWorldPoint(V(px, 0))));
      R.sweep.sep = true; R.sweep.joint = R.swjoint; R.sweep.jname = 'swjoint'; R.armSide = -1; R.swingT = 0;
      R.wmotor = addInt('wmotor', 'Swing motor', [0.6 * hl, 0], 40);
    } else if (w === 'twinsaw') {
      R.twins = [];
      for (const sg of [-1, 1]) {
        const px = hl + 0.08, py = sg * (hw - 0.03), r0 = 0.12, sb = S.world.createBody({ type: 'dynamic', position: body.getWorldPoint(V(px, py)), angle: ang, bullet: true, angularDamping: 0.05 });
        const circ = []; for (let k = 0; k < 12; k++) circ.push([Math.cos(k / 12 * TAU) * r0, Math.sin(k / 12 * TAU) * r0]);
        const q = addPart('twinsaw', sg < 0 ? 'Left grinder' : 'Right grinder', 'weapon', circ, { mass: 4, hp: 80, sharp: 2.2, tough: 0.3, rest: 0.1, friction: 0.8, body: sb, z: 2 });
        q.home = circ.map(c => [c[0] + px, c[1] + py]);
        q.joint = S.world.createJoint(pl.RevoluteJoint({ enableMotor: true, motorSpeed: 0, maxMotorTorque: 5 }, body, sb, body.getWorldPoint(V(px, py))));
        q.sep = true; q.dir = -sg; q.spin = 0; q.mount = [px, py]; R.twins.push(q);
      }
      R.wmotor = addInt('wmotor', 'Grinder motor', [0.6 * hl, 0], 40); R.buzzMax = 100;
    } else if (w === 'clapper') {
      R.claps = []; R.clampT = 0; R.clapCd = 0;
      for (const sg of [-1, 1]) {
        const px = hl - 0.02, py = sg * (hw + 0.02), ao = sg * 0.9, ab = S.world.createBody({ type: 'dynamic', position: body.getWorldPoint(V(px, py)), angle: ang + ao, bullet: true, angularDamping: 0.5 });
        const av = [[0, -0.04], [0.5, -0.055], [0.56, 0], [0.5, 0.055], [0, 0.04]];
        const q = addPart('clapper', sg < 0 ? 'Left clapper arm' : 'Right clapper arm', 'weapon', av, { mass: 5, hp: 120, sharp: 1.0, tough: 0.3, rest: 0.2, friction: 0.9, body: ab, z: 2 });
        q.home = av.map(c => [px + c[0] * Math.cos(ao) - c[1] * Math.sin(ao), py + c[0] * Math.sin(ao) + c[1] * Math.cos(ao)]);
        q.joint = S.world.createJoint(pl.RevoluteJoint({ enableLimit: true, lowerAngle: sg < 0 ? -0.9 : -0.8, upperAngle: sg < 0 ? 0.8 : 0.9, referenceAngle: 0, enableMotor: true, motorSpeed: 0, maxMotorTorque: 10 }, body, ab, body.getWorldPoint(V(px, py))));
        q.sep = true; q.side = sg; R.claps.push(q);
      }
      R.wmotor = addInt('wmotor', 'Arm hydraulics', [0.3 * hl, 0], 40);
    } else if (w === 'tail') {
      // three segments on hinges off the back, the last one carries the mace
      R.tails = []; let prev = body, ax = -hl - 0.02;
      const segs = [[0.3, 0.03, 1.5, 70, 0.5, 'Tail root'], [0.3, 0.03, 1.5, 70, 0.5, 'Tail middle'], [0.26, 0.09, 6, 120, 1.9, 'Tail mace']];
      segs.forEach(([len, hw2, ms, hp, sh, lb], k) => {
        const c = body.getWorldPoint(V(ax - len / 2, 0)), sb = S.world.createBody({ type: 'dynamic', position: c, angle: ang, bullet: k === 2, angularDamping: 0.2, linearDamping: 0.2 });
        const vs = k === 2 ? [[len / 2, -0.03], [-len / 2 + 0.1, -hw2], [-len / 2, -0.04], [-len / 2, 0.04], [-len / 2 + 0.1, hw2], [len / 2, 0.03]] : rect(0, 0, len / 2, hw2);
        const q = addPart('tail', lb, 'weapon', vs, { mass: ms, hp, sharp: sh, tough: 0.3, rest: 0.3, friction: 0.4, body: sb, z: 2 });
        q.home = vs.map(v => [v[0] + ax - len / 2, v[1]]);
        q.joint = S.world.createJoint(pl.RevoluteJoint({ enableLimit: true, lowerAngle: k ? -1.0 : -1.2, upperAngle: k ? 1.0 : 1.2, referenceAngle: 0 }, prev, sb, body.getWorldPoint(V(ax, 0))));
        q.sep = true; if (R.tails.length) R.tails[R.tails.length - 1].child = q; R.tails.push(q); prev = sb; ax -= len;
      });
      R.tailLen = -ax - hl;
    } else if (w === 'lifter') {
      R.forks = [];
      for (const sg of [-1, 1]) { const q = addPart('lifter', sg < 0 ? 'Left fork' : 'Right fork', 'weapon', [[hl, sg * hw * 0.55 - 0.035], [hl + 0.34, sg * hw * 0.55 - 0.025], [hl + 0.36, sg * hw * 0.55], [hl + 0.34, sg * hw * 0.55 + 0.025], [hl, sg * hw * 0.55 + 0.035]], { mass: 4, hp: 120, sharp: 0.3, tough: 0.3, friction: 0.05, z: 2 }); R.forks.push(q); }
      R.wmotor = addInt('wmotor', 'Lift ram', [0.3 * hl, 0], 40); R.carry = null;
    } else if (w === 'batram') {
      const gx = hl + 0.12, rb = S.world.createBody({ type: 'dynamic', position: body.getWorldPoint(V(gx, 0)), angle: ang, linearDamping: 0.3, angularDamping: 2 });
      const hv = [[-0.1, -0.16], [0.08, -0.16], [0.13, -0.06], [0.14, 0], [0.13, 0.06], [0.08, 0.16], [-0.1, 0.16]];
      R.ramHead = addPart('batram', 'Ram head', 'weapon', hv, { mass: 12, hp: 210, sharp: 0.9, tough: 0.2, rest: 0.25, body: rb, z: 2 });
      R.ramHead.home = hv.map(v => [v[0] + gx, v[1]]);
      R.rjoint = S.world.createJoint(pl.PrismaticJoint({ enableLimit: true, lowerTranslation: 0, upperTranslation: 0.38, enableMotor: true, maxMotorForce: 600, motorSpeed: -2 }, body, rb, body.getWorldPoint(V(gx, 0)), body.getWorldVector(V(1, 0))));
      R.ramHead.sep = true; R.ramHead.joint = R.rjoint; R.ramHead.jname = 'rjoint';
      R.wmotor = addInt('wmotor', 'Ram cylinder', [0.3 * hl, 0], 40);
    } else if (w === 'vdisc') {
      R.tool = addPart('vdisc', 'Vertical disc', 'weapon', rect(hl + 0.16, 0, 0.17, 0.04), { mass: 10, hp: 140, sharp: 2.2, tough: 0.3, z: 2 });
      R.wmotor = addInt('wmotor', 'Disc motor', [0.62 * hl, 0], 40); R.vE = 0;
    } else if (w === 'hammer') {
      R.arm = addInt('arm', 'Axe arm', [0, 0], 75, { top: true });
      R.wmotor = addInt('wmotor', 'Arm actuator', [-0.3 * hl, -0.2 * hw], 40);
    } else if (L4W[w]) { R.fx = {}; L4W[w].build(S, R, { addPart, addInt, body, hl, hw, ang, group, spec });
    } else {
      R.turret = addInt('turret', w === 'flame' ? 'Flame nozzle' : w === 'laser' ? 'Laser emitter' : w === 'mortar' ? 'Mortar tube' : w === 'rocket' ? 'Rocket pod' : w === 'harpoon' ? 'Harpoon gun' : 'Gun turret', [0, 0], 48, { top: true });
    }
    R.chipPart = addInt('chip', 'Processor chip', [0.12 * hl, -0.12 * hw], 30, { top: true });
    if (spec.drive === 'boost') R.thruster = addInt('thruster', 'Thruster', [-0.75 * hl, 0], 40);
    if (R.mod !== 'none') R.module = addInt('module', R.M.label, [-0.1 * hl, 0.3 * hw], 40, { top: true });
    if (HB) { const xs = HB.main.map(q => q[0]), ys = HB.main.map(q => q[1]), x0 = Math.min(...xs) + 0.06, x1 = Math.max(...xs) - 0.06, y0 = Math.min(...ys) + 0.06, y1 = Math.max(...ys) - 0.06;   // T75: what sat where the hull is now open goes inside the chassis piece
      const inHull = p => HP.some(P => { const px = P.map(q => q[0]), py = P.map(q => q[1]); return p[0] >= Math.min(...px) && p[0] <= Math.max(...px) && p[1] >= Math.min(...py) && p[1] <= Math.max(...py); });
      for (const q of R.internals) if (!inHull(q.lp)) q.lp = [Math.max(x0, Math.min(x1, q.lp[0])), Math.max(y0, Math.min(y1, q.lp[1]))]; }
    if (spec.wear) applyWear(S, R, spec.wear); // 2.0: damage carried over from the last fight
    R.massStart = body.getMass();
    R.prof = sideProfile(R, spec);
    if (spec.house) R.house = true;
    return R;
  }
  // ---- ROBOCUS 2.0: damage that carries over between fights ----
  // wearOf(R) after a fight: what is broken, as fractions of full HP, keyed by part label; dents kept as battle scars.
  // spec.wear = that object: the robot starts its next fight in that state (lost parts are simply not there).
  const r3 = x => Math.round(x * 1000) / 1000;
  function wearOf(R) {
    const w = { parts: {}, lost: [], ints: {}, lid: R.lid.attached ? r3(Math.max(0, R.lid.hp) / R.lid.maxHp) : 0, dents: {}, drones: R.spec.helpers.map((k, i) => { const d = (R.drones || []).find(q => q.idx === i); return d && d.alive ? r3(Math.max(0, d.hp) / d.maxHp) : 0; }) };
    for (const q of R.parts) {
      if (q.foOff || q.foShaped) continue; // T73: a piece that flew off (and what it left): foInit makes it again from w.fo
      if (!q.attached) { w.lost.push(q.label); continue; }
      if (q.hp < q.maxHp) w.parts[q.label] = r3(Math.max(0, q.hp) / q.maxHp);
      if (q.dents.length && q.body === R.body) w.dents[q.label] = q.dents.map(d => [r3(d.x), r3(d.y), Math.round(d.a)]);
    }
    if (R.lid.attached && R.lid.dents.length) w.dents['Top plate'] = R.lid.dents.map(d => [r3(d.x), r3(d.y), Math.round(d.a)]);
    for (const q of R.internals) if (q.hp < q.maxHp) w.ints[q.label] = r3(Math.max(0, q.hp) / q.maxHp);
    const mk = marksOf(R); if (mk) w.marks = mk;
    if (R.fo && R.fo.n > 0 && !R.fo.keep) w.fo = R.fo.n; // T73 (Kev's rule 3): the pieces it lost stay lost until repaired in the garage
    return w;
  }
  /* T41 (Kev, 21 Nov: "keep bend until repair"): the wear marks a fight leaves stay on the robot until the zone is repaired.
   * marks[label] = what is left on that part, numbers only (shapes in the part's own frame, 4 decimals):
   *   v: its outline now (if a kink, warp, split or snap changed it), vb: the straight shape kinks and warps are worked from,
   *   mk: mass now / mass when built (a piece broke off), k: kinks [[at, root, side, angle, weak 0/1]], b: plate bends [[at, depth]],
   *   c: cracks [[ox, oy, len, [[base, cur, done 0/1, x1, y1, x2, y2...], ...]]], g: saw grooves [[x, y, depth, open 0/1]],
   *   w: [warp, fold angle], ab: an axe handle bent (Thumper), bb: a beak bent (its strike lands off to the side).
   * A robot starts its next fight with them: same shape, same handling, same weak spots. Lost parts stay lost (w.lost). */
  const r4 = x => Math.round(x * 10000) / 10000, pt4 = v => [r4(v[0]), r4(v[1])], pt3 = v => [r3(v[0]), r3(v[1])];
  const sameVs = (a, b) => a && b && a.length === b.length && a.every((v, i) => Math.abs(v[0] - b[i][0]) < 5e-5 && Math.abs(v[1] - b[i][1]) < 5e-5);
  /* T74 (Kev, 30 Nov: "a level-type visual destruction system, where robots get damaged progressively, visually obvious"). Next gen.
   * READ ONLY: works out how bad each repair zone looks from the state a fight already keeps (part health, lost parts, the breakaway
   * piece); nothing here changes a fight. Levels: 0 new, 1 scuffed, 2 dented, 3 torn open; wreck = counted out (not alive).
   * Score of a zone = 1 - health, half weighted by each part's hit points, half the plain mean of its parts (a lost part counts 0).
   * Thresholds DMGLV picked from 214 seeded fights (docs/robocus-damage-levels.md). The breakaway piece (FLYOFF) is part of the same
   * story: its zone shows at least scuffed once the piece starts to go (warn), at least dented once it is off. */
  const DMG_WINT = new Set(['wmotor', 'turret', 'arm', 'ring', 'reel', 'coil', 'auger', 'rotor', 'carousel', 'tarm', 'winch', 'boom', 'fang', 'hook', 'beakram', 'nozzle', 'smitharm', 'loader', 'launcher', 'intake', 'aircan', 'crane', 'pogo', 'rails', 'caps', 'spool']);
  function dmgZoneOf(q) { // the same zones as the garage (src2/repair.js zoneOfPart)
    if (q.kind === 'wheel' || q.leg) return 'drive';
    if (q.kind === 'weapon') return 'weapon';
    if (q.kind === 'internal') return q.key === 'motor' || q.key === 'thruster' ? 'drive' : DMG_WINT.has(q.key) ? 'weapon' : 'body';
    return 'body';
  }
  const DMGLV = { drive: [0.06, 0.3, 0.6], weapon: [0.06, 0.3, 0.8], body: [0.1, 0.3, 0.58], mix: 0.5, foWarn: 1, foOff: 2 };
  const DMG_WORD = ['new', 'scuffed', 'dented', 'torn open'];
  function dmgLevels(R) {
    const Z = { drive: [0, 0, 0, 0], weapon: [0, 0, 0, 0], body: [0, 0, 0, 0] }; // [hp, maxHp, sum of fractions, parts]
    const add = (q, z) => { const f = q.attached !== false && q.hp > 0 ? Math.min(1, q.hp / q.maxHp) : 0, o = Z[z]; o[0] += f * q.maxHp; o[1] += q.maxHp; o[2] += f; o[3]++; };
    for (const q of R.parts) if (!q.foOff && !q.foShaped) add(q, dmgZoneOf(q));
    for (const q of R.internals) add(q, dmgZoneOf(q));
    if (R.lid) add(R.lid, 'body');
    const out = { wreck: !R.alive, s: {} }, F = R.fo, foZ = F ? (F.key === 'Tarantula' ? 'drive' : 'weapon') : null;
    for (const z of ['drive', 'weapon', 'body']) {
      const o = Z[z], s = o[3] ? DMGLV.mix * (1 - o[0] / o[1]) + (1 - DMGLV.mix) * (1 - o[2] / o[3]) : 0, T = DMGLV[z];
      let l = s >= T[2] ? 3 : s >= T[1] ? 2 : s >= T[0] ? 1 : 0;
      if (z === foZ) { if (F.n > 0) l = Math.max(l, DMGLV.foOff); else if (F.warned) l = Math.max(l, DMGLV.foWarn); }
      out[z] = l; out.s[z] = Math.round(s * 1000) / 1000;
    }
    out.max = Math.max(out.drive, out.weapon, out.body);
    return out;
  }
  function marksOf(R) {
    const out = {}; let n = 0;
    const put = (lb, m) => { if (Object.keys(m).length) { out[lb] = Object.assign(out[lb] || {}, m); n++; } };
    for (const q of R.parts) {
      if (!q.attached || q.kind === 'wheel' || q.foShaped) continue; // (T73: a part the piece's pop reshaped: foInit makes it again)
      const m = {};
      if (q.v0 && !sameVs(q.verts, q.v0)) m.v = q.verts.map(pt4);
      if (q.vBase && !sameVs(q.vBase, q.v0)) m.vb = q.vBase.map(pt4);
      if (q.m0 && Math.abs(q.mass / q.m0 - 1) > 1e-4) m.mk = r4(q.mass / q.m0);
      if (q.kinks && q.kinks.some(k => Math.abs(k.th) >= 0.002)) m.k = q.kinks.map(k => [r4(k.s), r4(k.r), k.side, r4(k.th), k.why ? 1 : 0]);
      if (q.bends && q.bends.some(b => b.depth >= 0.001)) m.b = q.bends.map(b => [r4(b.s), r4(b.depth)]);
      if (q.cracks && q.cracks.length) m.c = q.cracks.map(c => [r4(c.o[0]), r4(c.o[1]), r4(c.len), c.tips.map(t => [r4(t.base), r4(t.cur), t.done ? 1 : 0].concat(...t.pts.map(pt3)))]);
      if (q.grooves && q.grooves.some(g => g.depth >= 0.001)) m.g = q.grooves.map(g => [r4(g.x), r4(g.y), r4(g.depth), g.open ? 1 : 0]);
      if (q.warp) m.w = [r4(q.warp), r4(q.foldA || 0)];
      put(q.label, m);
    }
    if (R.arm && R.armBend) put(R.arm.label, { ab: r4(R.armBend) });
    if (R.beakRam && R.beakBend) put(R.beakRam.label, { bb: r4(R.beakBend) });
    return n ? out : null;
  }
  function applyMarks(S, R, marks) {
    for (const q of R.parts) {
      const m = marks[q.label]; if (!m || !q.attached) continue;
      if (m.mk) { q.mass *= m.mk; q.thr *= m.mk; }
      if (m.v || m.mk) wRefit(R, q, (m.v || q.verts).map(v => v.slice()));
      if (m.k || m.w) { q.vBase = (m.vb || q.v0).map(v => v.slice()); }
      if (m.k) { q.kAx = wAxis({ verts: q.vBase }); q.kinks = m.k.map(([s, r, side, th, why]) => ({ s, r, side, th, why: why ? 'weak' : '' })); q.kinkSum = q.kinks.reduce((a, k) => a + Math.abs(k.th), 0); }
      if (m.w) { q.warp = m.w[0]; q.foldA = m.w[1]; }
      if (m.b) { q.bAx = wAxis(q); q.bends = m.b.map(([s, depth]) => ({ s, depth })); if (q.key === 'wedge' && q.bends.some(b => b.depth >= 0.03)) q.bentUp = true; }
      if (m.c) q.cracks = m.c.map(([ox, oy, len, tips]) => ({ o: [ox, oy], len, born: -9, hitInt: {}, tips: tips.map(t => { const pts = []; for (let i = 3; i + 1 < t.length; i += 2) pts.push([t[i], t[i + 1]]); return { base: t[0], cur: t[1], done: !!t[2], pts }; }) }));
      if (m.g) { q.grooves = m.g.map(([x, y, depth, open]) => ({ x, y, depth, drawn: depth, hot: -9, open: !!open })); if (q.kind === 'chassis') for (const g of q.grooves) if (g.open) (R.wounds = R.wounds || []).length < 6 && R.wounds.push([g.x, g.y]); }
      wRebuild(q);
      if (m.b) wheelRub(S, R, q, null, true);
    }
    if (R.arm && marks[R.arm.label] && marks[R.arm.label].ab) R.armBend = marks[R.arm.label].ab;
    if (R.beakRam && marks[R.beakRam.label] && marks[R.beakRam.label].bb) R.beakBend = marks[R.beakRam.label].bb;
  }
  function applyWear(S, R, w) {
    if (!w) return;
    const lost = new Set(w.lost || []);
    for (const q of R.parts.slice()) {
      if (q.kind === 'chassis') { if (w.parts && w.parts[q.label] != null) q.hp = Math.max(1, w.parts[q.label] * q.maxHp); continue; }
      if (lost.has(q.label)) { // not there at all: no debris, no fixture, no joint
        q.attached = false; q.hp = 0; q.gone = true;
        if (q.sep || q.body !== R.body) {
          for (const jn of ['joint', 'rope', 'gjoint', 'bjoint', 'sjoint', 'swjoint', 'rjoint']) if (q.jname === jn || ({ blade: 'joint', ball: 'rope', glove: 'gjoint', buzz: 'bjoint' })[q.key] === jn) { if (R[jn]) { S.world.destroyJoint(R[jn]); R[jn] = null; } }
          if (q.joint) { S.world.destroyJoint(q.joint); q.joint = null; }
          if (!R.parts.some(o => o !== q && o.attached && o.body === q.body)) S.world.destroyBody(q.body);
        } else q.body.destroyFixture(q.fx);
        if (q.slot) q.slot.wheel = null;
        continue;
      }
      if (w.parts && w.parts[q.label] != null) q.hp = Math.max(1, w.parts[q.label] * q.maxHp);
      if (w.dents && w.dents[q.label] && q.body === R.body) for (const [x, y, a] of w.dents[q.label]) addDent(q, [x, y], a);
    }
    if (w.marks) applyMarks(S, R, w.marks);   // T41: bends, cracks, grooves, warps from the last fight
    if (R.flailArm && R.ball && !R.ball.attached) { /* the arm still swings, harmless */ }
    for (const q of R.internals) {
      if (!w.ints || w.ints[q.label] == null) continue;
      const f = w.ints[q.label], vital = q.key === 'battery' || q.key === 'radio';
      q.hp = vital ? Math.max(1, f * q.maxHp) : f * q.maxHp;
      if (q.hp <= 0) { q.hp = 0; q.state = 'dead'; if (q.key === 'chip') { R.fried = true; R.proc = 'standard'; } if (q.key === 'module') R.eSh = 0; }
    }
    if (w.lid != null) {
      if (w.lid <= 0) { R.lid.attached = false; R.lid.hp = 0; R.topArmour = 0; R.chipExposed = true; }
      else { R.lid.hp = w.lid * R.lid.maxHp; if (w.lid < 0.4) R.lid.state = 'loose'; if (w.dents && w.dents['Top plate']) for (const [x, y, a] of w.dents['Top plate']) addDent(R.lid, [x, y], a); }
    }
  }
  // how a robot comes down after a hard landing, worked out from its own build:
  // width (wheels and plates), a height estimate (frame + top-mounted gear), how top-heavy it is, and the hull shape.
  // (8 Nov: robots no longer stop on their side, it looked wrong from above. Where a side landing used to be rolled,
  // the robot now goes straight to one of the two flat outcomes with the same build-based odds.)
  function sideProfile(R, spec) {
    let wy = 0; for (const q of R.parts) if (q.body === R.body) for (const v of q.verts) wy = Math.max(wy, Math.abs(v[1]));
    const Wd = wy * 2, W = R.W, a = spec.armour;
    const H = { light: 0.16, medium: 0.2, heavy: 0.24, huge: 0.27, giant: 0.32 }[spec.chassis] + (W.cat === 'top' ? 0.1 : 0) + 0.02 * a.top + (spec.weapon === 'shell' ? 0.06 : 0);
    const topMass = a.top * 4 + (W.cat === 'top' ? W.mass : 0) + (R.module ? 3 : 0), topK = topMass / R.body.getMass();
    const shapeK = spec.weapon === 'shell' ? 0.3 : { box: 1, chamfer: 0.55, wedge: 0.45, round: 0.12 }[spec.shape] || 1, hr = clamp(H / Wd * 3, 0.4, 1.4); // a shell spinner is round from the outside
    const selfRight = spec.weapon === 'flipper' || spec.weapon === 'hammer';
    return {
      W: Wd, H, topK: Math.round(topK * 100) / 100,
      pTip: clamp(0.32 * shapeK * hr, 0.03, 0.45), // chance a hard landing rolls it over the edge (tall, narrow, boxy robots more often)
      pUp: selfRight ? 1 : clamp(0.78 - topK * 2.2 + (spec.shape === 'round' ? 0.2 : 0), 0.25, 0.97), // then: chance it comes down on its wheels (else on its back)
    };
  }
  // a hard landing that rolls it over the edge: it comes down flat, either the way it was or toppled over
  function sideSettle(S, R) {
    const up = S.rng2() < R.prof.pUp, p = R.body.getPosition();
    if (up) return;
    R.flipped = !R.flipped;
    S.fx.push({ type: 'thud', x: p.x, y: p.y, power: 0.3 });
    say(S, R.flipped ? `${R.name} topples over onto its back` + (R.W.invert ? ', keeps driving' : '') : `${R.name} topples back onto its wheels`, R.id, true);
    callout(S, 'TOPPLED!', p.x, p.y, false);
  }

  // ---------- helpers on robots ----------
  const alivePart = p => p && p.attached && p.hp > 0;
  function power(R) { const b = R.battery; if (b.hp <= 0) return 0; const f = b.hp / b.maxHp; return (f > 0.5 ? 1 : 0.45 + f * 1.1) * BATTERIES[R.spec.battery].p * (b.fire ? 0.8 : 1); }
  function canDrive(R) { return !(R.flipped && !R.W.invert && !R.W.invertDrive) && R.slots.some(s => alivePart(s.wheel) && s.motor.hp > 0); }
  function weaponOk(R) {
    if (!R.alive) return false;
    if (R.flipped && !R.W.invert) return false;
    if (R.wmotor && R.wmotor.hp <= 0) return false;
    if (R.turret && R.turret.hp <= 0) return false;
    if (R.arm && R.arm.hp <= 0) return false;
    if (R.tool && !alivePart(R.tool)) return false;
    if (R.buzz && R.spec.weapon === 'buzzsaw' && !alivePart(R.buzz)) return false;
    if (R.blade && !alivePart(R.blade)) return false;
    if (R.ball && !alivePart(R.ball)) return false;
    if (R.shell && !alivePart(R.shell)) return false;
    if (R.sweep && !alivePart(R.sweep)) return false;
    if (R.twins && !R.twins.some(alivePart)) return false;
    if (R.claps && !R.claps.some(alivePart)) return false;
    if (R.tails && !R.tails.every(alivePart)) return false;
    if (R.forks && !R.forks.some(alivePart)) return false;
    if (R.ramHead && !alivePart(R.ramHead)) return false;
    if (L4W[R.spec.weapon] && !L4W[R.spec.weapon].ok(R)) return false;
    if (R.stun > 0 || R.chipFreeze > 0 || R.misfireOff) return false;
    return true;
  }
  const modOn = R => R.module && R.module.hp > 0 && R.alive && !(R.modOff > 0) && !R.fried && !(R.chipFreeze > 0);
  // knockback through the drive: tracks take half, omni wheels more
  function knock(T, x, y, at) { const k = T.kbK || 1; T.body.applyLinearImpulse(V(x * k, y * k), at || T.body.getWorldCenter(), true); }
  function say(S, text, side, big) { S.log.push({ t: S.t, text, side, big: !!big }); }
  const nameOf = R => R.name;

  // queue a hit on a part. lp = local point on the part's body.
  // arena hazards (floor saws, wall spikes) grow with the victim's level like part cards do (lineup PART_K -> spec.hzK; 17 Nov, T4)
  const hzK = R => (R && R.spec && R.spec.hzK) || 1;
  function hit(S, part, dmg, o) { if (part && dmg > 0) S.hitQ.push(Object.assign({ part, dmg }, o)); }

  function applyHit(S, h) {
    const part = h.part, R = part.robot;
    if (!R.alive && !h.post) { /* wrecks still dent */ }
    if (!part.attached && part.kind !== 'internal') { // debris: just dents
      if (h.lp) addDent(part, h.lp, h.dmg); return;
    }
    // weapon knob: scales everything a robot's weapon causes (incl. flame heat/fire and landings after a flip/kick)
    const own = h.src && !NOKNOB[h.cause] ? h.src.spec.weapon : null;
    let d = h.dmg * TUNE.dmg * (own && TUNE[own] != null ? TUNE[own] : 1) * (own && h.src.spec.dmgK ? h.src.spec.dmgK : 1); // dmgK: per-robot damage knob (market robots)
    if (h.top && (part.kind === 'chassis' || part.kind === 'internal')) d *= 1 - 0.18 * R.topArmour;
    if (part.kind === 'armour' && part.thr && d < part.thr && !h.ignoreThr) d *= 0.3;
    if (part.kind === 'armour' && part.bumper) { const B = BUMPERS[part.bumper]; d *= SHARP[h.cause] ? B.sharpK : B.blunt; }
    const atk = h.src && h.src !== R ? h.src : null;
    if (atk && S.multi) { if (atk.team === R.team) d *= ARC.ff; else { R.lastAtk = atk; R.lastAtkT = S.t; } }
    // Overdrive (stat part, Kev 9 Nov): the weapon hits much harder but strains itself: its motor (or the weapon) takes a share of every hit it lands
    if (atk && atk.spec.overdrive && own && h.cause !== 'strain' && d > 0) { const wq = atk.wmotor && atk.wmotor.hp > 0 ? atk.wmotor : atk.parts.find(q => q.kind === 'weapon' && q.attached && q.hp > 0); if (wq) hit(S, wq, d * atk.spec.overdrive, { src: atk, cause: 'strain', inner: wq === atk.wmotor }); }
    if (atk) d *= (atk.over > 0 ? 1.8 : 1) * (atk.rage > 0 ? 1.4 : 1) * (atk.spotting ? 1 + 0.25 * pkQ('spotter', atk) : 1) * (atk.boostK > 1 ? 1.08 : 1) * (atk.berserk > 0 ? 1.3 : 1);
    // side / rear hits: tracked for every robot, +25% for the flanker chip
    if (atk && !h.inner && h.blp && part.body === R.body && h.cause !== 'landing' && h.cause !== 'heat' && h.cause !== 'fire') {
      const bx = h.blp[0], by = h.blp[1], rear = bx < -R.hl * 0.35, sideHit = Math.abs(by) > R.hw * 0.75 && bx < R.hl * 0.7;
      if (rear || sideHit) { atk.stats.flankD = (atk.stats.flankD || 0) + d; if (atk.proc === 'flanker') { d *= 1.25; if (d >= 8 && S.t - (atk.lastBack || -9) > 1.2) { atk.lastBack = S.t; callout(S, rear ? 'BACKSTAB!' : 'FLANKED!', h.x, h.y, d >= 20); } } }
      if (atk.spec.chip === 'pester' && (rear || sideHit)) { d *= CHIP_K.pester; if (d >= 8 && S.t - (atk.lastBack || -9) > 1.2) { atk.lastBack = S.t; callout(S, 'PESTERED!', h.x, h.y, false); } }   // tuning chip pay-off
      if ((atk.spec.chip === 'matador' || atk.spec.chip === 'bait') && atk.cStrike > 0) { d *= ARC.pk['chip_' + atk.spec.chip] || CHIP_K[atk.spec.chip];   /* Kev, 15 Nov: tunable via ARC.pk.chip_matador / chip_bait */ if (S.t - (atk.lastBack || -9) > 1.2) { atk.lastBack = S.t; callout(S, 'COUNTER!', h.x, h.y, true); } }
      atk.stats.anyD = (atk.stats.anyD || 0) + d;
    }
    // legendary quantum shield (2.0): the first real hit after it has recharged is cancelled and the robot phases out for a moment
    if (R.spec.qshield && atk && d >= 6 && !(R.qsCd > 0) && R.alive && !(R.quantumT > 0)) { R.qsCd = QSHIELD.cd; R.quantumT = QSHIELD.t * pkQ('qshield', R); const qp = R.body.getPosition(); callout(S, 'PHASED!', qp.x, qp.y, d >= 20); S.fx.push({ type: 'shieldhit', robot: R.id }); return; }
    if (R.quantumT > 0 && h.cause !== 'pit') { if (S.step % 10 === 0) S.fx.push({ type: 'shieldhit', robot: R.id }); return; }
    if (R.shield > 0 && h.cause !== 'heat' && h.cause !== 'fire') { const ab = Math.min(R.shield, d); R.shield -= ab; d -= ab; if (S.step % 6 === 0) S.fx.push({ type: 'shieldhit', robot: R.id }); if (R.shield <= 0) { R.shieldT = 0; say(S, `${R.name}: shield popped`, R.id); } if (d <= 0) return; }
    if (R.eSh > 0 && atk && modOn(R)) { const ab = Math.min(R.eSh, d); R.eSh -= ab; d -= ab; if (S.step % 6 === 0) S.fx.push({ type: 'shieldhit', robot: R.id }); if (R.eSh <= 0) say(S, `${R.name}: energy shield down`, R.id); R.lastHurt = S.t; if (d <= 0) return; }
    if (atk && R.drones.length && !h.inner) { const bg = R.drones.find(q => q.alive && q.key === 'bodyguard' && !(q.off > 0)); if (bg) { const bp = bg.body.getPosition(), rp0 = R.body.getPosition(); if (Math.hypot(bp.x - rp0.x, bp.y - rp0.y) < R.hl + 0.9) { const ab = d * 0.4; d -= ab; damageDrone(S, bg, ab, atk, bp.x, bp.y); bg.hitT = 0.12; } } }
    if (atk || h.cause === 'heat' || h.cause === 'fire') R.lastHurt = S.t;
    // the lid takes the overhead hits and gets rattled by big hits on the chassis
    if (R.lid.attached && R.alive && !h.inner && (h.top ? (part.kind === 'chassis' || part.kind === 'internal') : part.kind === 'chassis' && d >= 9)) {
      const ld = d * (h.top ? 0.6 : 0.3); if (h.top) d -= ld; lidHit(S, R, ld, h);
    }
    // exposed chip: overhead hits go straight for it
    if (R.chipExposed && h.top && !h.inner && part.kind === 'chassis' && R.chipPart.hp > 0 && S.rng() < 0.5) { hit(S, R.chipPart, d * 0.6, { src: h.src, cause: h.cause, x: h.x, y: h.y, inner: true }); d *= 0.4; }
    if (part.hp <= 0) { if (part.kind === 'chassis' || part.kind === 'internal') return; }
    let gutK = 1;
    if (ARC.cx.gut && part.kind === 'chassis' && atk && !h.inner && !h.top && h.blp && d >= CXK.gutMin) {
      const face = cxFace(R, h.blp[0], h.blp[1]), pl = R.parts.find(q => q.kind === 'armour' && q.label.startsWith(face));
      if (pl && !pl.attached && pl.goneT == null) pl.goneT = S.t; // (not the hit that tore it off)
      if (pl && !pl.attached && S.t - pl.goneT > 0.3) { // the plate that covered this side is gone: the hit goes deep
        gutK = CXK.gutK; (R.wounds = R.wounds || []).length < 5 && R.wounds.push([h.blp[0], h.blp[1]]);
        cxCount(S, R, 'gut'); if (h.x != null) S.fx.push({ type: 'gut', x: h.x, y: h.y, robot: R.id, power: d });
        if (S.t - (R.gutAt == null ? -9 : R.gutAt) > 1.5 && h.x != null) { R.gutAt = S.t; callout(S, 'GUT SHOT!', h.x, h.y, d >= 14); say(S, `${atk.name} hits ${R.name} where the ${face.toLowerCase()} plate is gone`, atk.id); }
      }
    }
    if (part.kind === 'chassis') d *= 0.5;
    if (ARC.pk.repairBatt && part.key === 'battery' && kitCard(R) && (ARC.pk.repairBattAny || modOn(R))) d *= Math.max(0, 1 - ARC.pk.repairBatt);   // T49 (a): off on main
    if (S.wx.crack || S.wx.grindout) d = wearPre(S, R, part, h, d);
    const before = part.hp;
    part.hp -= d;
    if (R.fo) foFeed(S, R, part, d, h); // T67 (switch off: R.fo is never set)
    const src = h.src && h.src !== R && !(S.multi && h.src.team === R.team) ? h.src : null;
    R.stats.taken += d; if (h.cause === 'floorsaw' || h.cause === 'spikes' || h.cause === 'icewall') R.stats.hz = (R.stats.hz || 0) + d;   // arena hazard damage (stats only)
    if (src) {
      src.stats.dealt += d; src.lastHit = S.t; const k = h.cause || 'impact'; if (src.fo) { foTally(src, d, k); if (foDef(src).dealt) foFedBy(S, src, d, k, part); } src.stats.dealtBy[k] = (src.stats.dealtBy[k] || 0) + d;
      if (d > src.stats.biggest) { src.stats.biggest = d; src.stats.biggestBy = k; }
      src.hype = Math.min(100, (src.hype || 0) + d * 0.3 + (d > 15 ? 5 : 0));
      if (src.hype >= 100 && !(src.rage > 0) && src.alive) { src.hype = 0; src.rage = 6; say(S, `${src.name} goes into RAGE MODE`, src.id, true); const sp = src.body.getPosition(); callout(S, 'RAGE MODE!', sp.x, sp.y, true); }
      if (d >= 16 && !h.inner && h.x != null) callout(S, CALL[k] || 'SMASH!', h.x, h.y, d >= 30);
    }
    if (h.lp && part.kind !== 'internal') addDent(part, h.lp, d);
    if (d >= 18) { let fx0 = h.x, fy0 = h.y; if (fx0 == null || fy0 == null) { const q = R.body.getPosition(); fx0 = q.x; fy0 = q.y; } S.fx.push({ type: 'bigHit', x: fx0, y: fy0, power: d, cause: h.cause || null }); }   /* cause: for the sound of that weapon (view only) */
    // damage travels inwards
    const pen = h.noPen ? 0 : h.pen == null ? 1 : h.pen;
    const toInternal = (amt) => {
      if (amt <= 0.3) return;
      const blp = h.blp || (h.lp && part.body === R.body ? h.lp : null);
      const target = R.chipExposed && R.chipPart.hp > 0 && S.rng() < 0.35 ? R.chipPart : nearestInternal(R, blp);
      if (target) hit(S, target, amt, { src: h.src, cause: h.cause, top: h.top, x: h.x, y: h.y, inner: true });
    };
    if (part.kind === 'chassis') toInternal(d * 0.55 * pen * gutK * (h.cxPen || 1));
    else if (part.kind === 'armour' && d > part.thr * 3) toInternal((d - part.thr * 3) * 0.25 * pen);
    else if (part.kind === 'wheel' && part.slot) hit(S, part.slot.motor, d * 0.25, { src: h.src, cause: h.cause, x: h.x, y: h.y });
    else if (part.kind === 'weapon' && R.wmotor && d > 10) hit(S, R.wmotor, d * 0.15, { src: h.src, cause: h.cause, x: h.x, y: h.y });
    // jolts: big hits shake things loose
    if (d >= 22 && R.alive && !h.inner) {
      const r = S.rng();
      if (r < 0.12) { const s = R.slots[Math.floor(S.rng() * R.slots.length)]; if (s.motor.hp > 0 && alivePart(s.wheel)) { s.motor.stuck = 2 + S.rng() * 3; s.motor.stuckDir = S.rng() < 0.5 ? 1 : -1; say(S, `${R.name}: ${s.motor.label.toLowerCase()} jammed on`, R.id); } }
      else if (r < 0.22 && R.wmotor && R.wmotor.hp > 0) { R.wmotor.jam = 1.5 + S.rng() * 2.5; say(S, `${R.name}: weapon jammed`, R.id); }
      else if (r < 0.28 && R.radio.hp > 0) { R.glitch = 1 + S.rng() * 1.5; say(S, `${R.name}: radio glitch`, R.id); }
    }
    if (part.key === 'chip' && part.hp > 0 && d > 1.5 && !(R.chipCd > 0) && R.alive) chipFx(S, R, d);
    if ((S.wx.crack || S.wx.bend || S.wx.grindout) && part.hp > 0) wearPost(S, R, part, h, d, atk);
    // state labels
    const f = part.hp / part.maxHp;
    if (part.hp <= 0 && before > 0) destroyPart(S, part, h, -part.hp);
    else if (part.kind === 'wheel' && f < 0.5 && part.state !== 'bent') { part.state = 'bent'; say(S, `${R.name}: ${part.label.toLowerCase()} bent`, R.id); }
    else if (part.kind === 'weapon' && part.key === 'blade' && f < 0.6 && part.state !== 'bent') { part.state = 'bent'; say(S, `${R.name}: spinner bar bent, it shakes the whole robot`, R.id); }
  }

  function nearestInternal(R, lp) {
    let best = null, bd = 1e9;
    for (const p of R.internals) {
      if (p.hp <= 0) continue;
      if (p.key === 'chip' && !R.chipExposed) continue;
      const d = lp ? Math.hypot(p.lp[0] - lp[0], p.lp[1] - lp[1]) + (p.key === 'radio' ? 0.08 : 0) : 0;
      if (d < bd) { bd = d; best = p; }
    }
    return lp && bd > 0.5 ? null : best;
  }

  function addDent(part, lp, d) {
    if (d < 2.5 || !part.outline) return;
    const r = Math.min(0.12, 0.035 + d * 0.0025), depth = Math.min(0.045, 0.004 + d * 0.0011);
    if (part.dents.length < 40) part.dents.push({ x: lp[0], y: lp[1], r, d: depth, a: d });
    else { const k = part.dents.findIndex(q => q.a < d); if (k >= 0) part.dents[k] = { x: lp[0], y: lp[1], r, d: depth, a: d }; }
    const c = centroid(part.verts);
    for (const p of part.outline) {
      const dist = Math.hypot(p[0] - lp[0], p[1] - lp[1]);
      if (dist < r * 1.6) {
        const k = depth * Math.pow(1 - dist / (r * 1.6), 2), vx = c[0] - p[0], vy = c[1] - p[1], L = Math.hypot(vx, vy) || 1;
        const room = L * 0.45; const mv = Math.min(k, room);
        p[0] += vx / L * mv; p[1] += vy / L * mv;
      }
    }
  }

  function destroyPart(S, part, h, overflow) {
    const R = part.robot, by = h.src && h.src !== R ? ` (${h.src.name}'s ${causeLabel(h.cause)})` : h.cause && h.cause !== 'impact' ? ` (${causeLabel(h.cause)})` : '';
    part.hp = 0;
    R.stats.lost.push({ t: S.t, label: part.label, cause: h.cause || 'impact', by: h.src && h.src !== R ? h.src.name : '' });
    const kick = h.dir ? [h.dir[0] * 2.5, h.dir[1] * 2.5] : [0, 0];
    if (part.kind === 'internal') {
      part.state = 'dead';
      if (part.key === 'battery') { ko(S, R, 'battery destroyed' + by); for (const q of R.parts.slice()) if (q.attached && q.kind !== 'chassis') detach(S, q, [(S.rng() - 0.5) * 7, (S.rng() - 0.5) * 7]); S.fx.push({ type: 'boom', x: R.body.getWorldPoint(V(part.lp[0], part.lp[1])).x, y: R.body.getWorldPoint(V(part.lp[0], part.lp[1])).y, power: 30 }); }
      else if (part.key === 'radio') ko(S, R, 'radio receiver destroyed, no control' + by);
      else if (part.key === 'motor') say(S, `${R.name}: ${part.label.toLowerCase()} burned out, that wheel just freewheels${by}`, R.id, true);
      else if (part.key === 'wmotor') say(S, `${R.name}: ${part.label.toLowerCase()} dead, weapon is out${by}`, R.id, true);
      else if (part.key === 'chip') { R.fried = true; R.proc = 'standard'; R.eSh = 0; callout(S, 'BRAIN FRIED!', R.body.getPosition().x, R.body.getPosition().y, true); say(S, `${R.name}: processor chip fried, it limps on backup control${by}`, R.id, true); S.fx.push({ type: 'chipfry', robot: R.id }); }
      else if (part.key === 'module') { say(S, `${R.name}: ${part.label.toLowerCase()} wrecked, module offline${by}`, R.id, true); R.eSh = 0; }
      else if (part.key === 'thruster') say(S, `${R.name}: thruster blown, no more dashes${by}`, R.id, true);
      else if (part.key === 'turret') say(S, `${R.name}: ${part.label.toLowerCase()} smashed, can't shoot${by}`, R.id, true);
      else if (part.key === 'arm') { say(S, `${R.name}: axe arm snapped off${by}`, R.id, true); spawnLoose(S, R, 'Axe head', [[-0.12, -0.06], [0.12, -0.08], [0.12, 0.08], [-0.12, 0.06]], [R.hl + 0.25, 0], 4, kick); }
      return;
    }
    if (h.src && h.src !== R) h.src.hype = Math.min(100, (h.src.hype || 0) + 8);
    if (part.kind === 'chassis') {
      ko(S, R, 'chassis torn apart' + by);
      if (R.lid.attached) lidHit(S, R, R.lid.hp + 1, h);
      // everything falls off
      for (const p of R.parts.slice()) if (p.attached && p !== part) detach(S, p, [(S.rng() - 0.5) * 6, (S.rng() - 0.5) * 6]);
      return;
    }
    if (part.kind === 'armour' && part.bumper === 'fibre') { // shatters into shards
      const c0 = centroid(part.home); for (let i = 0; i < 3; i++) spawnLoose(S, R, 'Fibreglass shard', [[-0.05, -0.02], [0.05, -0.03], [0.01, 0.04]], c0, 0.2, [(S.rng() - 0.5) * 8, (S.rng() - 0.5) * 8]);
      const wpS = R.body.getWorldPoint(V(c0[0], c0[1])); S.fx.push({ type: 'shatter', x: wpS.x, y: wpS.y });
    }
    if (S.wx.frag && part.bumper !== 'fibre' && part.body === R.body && !part.sep && (part.kind === 'armour' || (part.kind === 'weapon' && (part.key === 'spear' || part.key === 'wedge' || part.key === 'flipper' || part.key === 'jaws')))) fragment(S, R, part, h);
    detach(S, part, kick);
    { const wpC = part.body.getPosition(); callout(S, part.kind === 'wheel' ? (part.leg ? 'LEG OFF!' : 'WHEEL GONE!') : part.key === 'blade' || part.key === 'ball' || part.key === 'glove' || part.key === 'buzz' ? 'WEAPON GONE!' : part.kind === 'armour' ? 'ARMOUR OFF!' : 'RIPPED OFF!', wpC.x, wpC.y, false); }
    const verb = part.kind === 'wheel' ? 'torn off' : part.kind === 'armour' ? 'ripped off' : part.key === 'blade' ? 'snapped off and flies away' : 'broken off';
    say(S, `${R.name}: ${part.label.toLowerCase()} ${verb}${by}`, R.id, true);
    if (part.kind === 'armour' && overflow > 0) hit(S, R.chassis, overflow * 0.6, { src: h.src, cause: h.cause, lp: h.blp, blp: h.blp, x: h.x, y: h.y });
  }

  function lidHit(S, R, ld, h) {
    const L0 = R.lid; if (ld <= 0) return;
    L0.hp -= ld; if (h.lp && R.body === (h.part ? h.part.body : R.body)) addDent(L0, h.blp || h.lp, ld * 1.5);
    if (L0.hp > 0) { if (L0.hp / L0.maxHp < 0.4 && L0.state !== 'loose') { L0.state = 'loose'; say(S, `${R.name}: top plate rattling loose`, R.id); } return; }
    L0.attached = false; L0.hp = 0; R.topArmour = 0; R.chipExposed = true;
    let lidV = L0.verts.map(q => [q[0] * 0.9, q[1] * 0.9]), lidM = 2 + R.spec.armour.top * 2;
    if (S.wx.frag && R.chassis.cracks && R.chassis.cracks.length) { // a cracked shell: the top plate breaks in two along the worst crack
      const c = R.chassis.cracks.reduce((a, b) => a.len > b.len ? a : b), P = c.tips.flatMap(t => t.pts), a0 = P[0], a1 = P[P.length - 1]; let tx = a1[0] - a0[0], ty = a1[1] - a0[1]; const tl = Math.hypot(tx, ty) || 1;
      const pr = c.len > 0.05 ? splitPoly(lidV, a0[0], a0[1], -ty / tl, tx / tl) : null;
      if (pr) { const [A, B] = pr, cb2 = centroid(B), ka = Math.abs(area(A)) / Math.abs(area(lidV)); lidV = A; const pc = spawnLoose(S, R, 'Top plate piece', B.map(q => [q[0] - cb2[0], q[1] - cb2[1]]), cb2, lidM * (1 - ka), [(S.rng() - 0.5) * 9, (S.rng() - 0.5) * 9]); if (pc) { pc.lid = true; pc.col = 'lid'; } lidM *= ka; cxCount(S, R, 'frag'); }
    }
    const fly = spawnLoose(S, R, 'Top plate', lidV, [0, 0], lidM, [(S.rng() - 0.5) * 9, (S.rng() - 0.5) * 9]);
    if (fly) { fly.noHit = R; fly.noHitT = S.t + 0.6; fly.lid = true; fly.dents = L0.dents.slice(); fly.col = 'lid'; }
    const p = R.body.getPosition(); S.fx.push({ type: 'detach', x: p.x, y: p.y }); callout(S, 'LID OFF!', p.x, p.y, true);
    R.stats.lost.push({ t: S.t, label: 'Top plate', cause: h.cause || 'impact', by: h.src && h.src !== R ? h.src.name : '' });
    say(S, `${R.name}: top plate flies off, the processor chip is exposed!`, R.id, true);
    if (h.src && h.src !== R) h.src.hype = Math.min(100, (h.src.hype || 0) + 10);
  }
  // a hit on the exposed chip: something goes wrong in the robot's head
  const CHIPFX = [['glitch', 'CHIP GLITCH!', 'steering goes haywire'], ['freeze', 'REBOOTING...', 'chip crashes and reboots'], ['crossed', 'WIRES CROSSED!', 'left is right, forward is back'], ['berserk', 'BERSERK!', 'goes berserk'], ['misfire', 'MISFIRE!', 'weapon control flickers']];
  function chipFx(S, R, d) {
    R.chipCd = 2.2;
    const [k, txt, msg] = CHIPFX[Math.floor(S.rng() * CHIPFX.length)], p = R.body.getPosition(), t = 1 + Math.min(1.5, d / 12);
    if (k === 'glitch') R.glitch = Math.max(R.glitch, 1.2 * t);
    else if (k === 'freeze') R.chipFreeze = 1.1 * t;
    else if (k === 'crossed') R.crossed = 2 * t;
    else if (k === 'berserk') R.berserk = 3 * t;
    else R.misfire = 2.2 * t;
    callout(S, txt, p.x, p.y, k === 'berserk' || k === 'freeze'); S.fx.push({ type: 'chipzap', robot: R.id, kind: k });
    say(S, `${R.name}: chip hit, ${msg}`, R.id, true);
  }
  function spawnLoose(S, R, label, verts, lp, mass, kick) { // a loose chunk that was not a fixture (axe head)
    const b = R.body, wp = b.getWorldPoint(V(lp[0], lp[1])), v = b.getLinearVelocityFromWorldPoint(wp);
    const body = S.world.createBody({ type: 'dynamic', position: wp, angle: b.getAngle(), linearDamping: 1.4, angularDamping: 1.6 });
    body.setLinearVelocity(V(v.x + kick[0], v.y + kick[1])); body.setAngularVelocity((S.rng() - 0.5) * 14);
    const part = { key: 'chunk', label, kind: 'debris', verts, outline: subdivide(verts), dents: [], fx: null, body, robot: R, attached: false, hp: 0, maxHp: 1, heat: 0, sharp: 0.4, tough: 1, wheelRoll: false };
    part.fx = body.createFixture({ shape: pl.Polygon(verts.map(p => V(p[0], p[1]))), density: mass / area(verts), friction: 0.5, restitution: 0.2, userData: { part } });
    S.debris.push(part);
    const chunks = S.debris.filter(d => d.kind === 'debris' && !d.gone && !d.fo); // (T67: breakaway pieces stay for the whole fight)
    if (chunks.length > 24) { const old = chunks[0]; old.gone = true; S.world.destroyBody(old.body); }
    return part;
  }

  function detach(S, part, kick) {
    const R = part.robot, b = part.body;
    part.attached = false;
    if (part.sep) { // new mechanical weapons: own body on a joint
      if (part.joint) { S.world.destroyJoint(part.joint); part.joint = null; } if (part.jname) R[part.jname] = null;
      for (let f = b.getFixtureList(); f; f = f.getNext()) f.setFilterData({ groupIndex: 0, categoryBits: 1, maskBits: 0xffff });
      b.setLinearDamping(1.0); b.setAngularDamping(0.8); b.setBullet(true);
      const v = b.getLinearVelocity(); b.setLinearVelocity(V(v.x + kick[0] * 1.5, v.y + kick[1] * 1.5));
      S.debris.push(part); S.fx.push({ type: 'detach', x: b.getPosition().x, y: b.getPosition().y });
      if (part.child && part.child.attached) detach(S, part.child, kick);
      return;
    }
    if (part.key === 'blade' || part.key === 'ball' || part.key === 'glove' || part.key === 'buzz') { // separate body already
      const jk = { blade: 'joint', ball: 'rope', glove: 'gjoint', buzz: 'bjoint' }[part.key];
      if (R[jk]) { S.world.destroyJoint(R[jk]); R[jk] = null; }
      part.fx.setFilterData({ groupIndex: 0, categoryBits: 1, maskBits: 0xffff });
      b.setLinearDamping(1.0); b.setAngularDamping(0.8); b.setBullet(true);
      const v = b.getLinearVelocity(); b.setLinearVelocity(V(v.x + kick[0] * 1.5, v.y + kick[1] * 1.5));
      S.debris.push(part); return;
    }
    const c = centroid(part.verts), wp = b.getWorldPoint(V(c[0], c[1])), v = b.getLinearVelocityFromWorldPoint(wp);
    const shift = p => [p[0] - c[0], p[1] - c[1]];
    const verts = part.verts.map(shift);
    const nb = S.world.createBody({ type: 'dynamic', position: wp, angle: b.getAngle(), linearDamping: part.kind === 'wheel' ? 0.25 : 0.9, angularDamping: part.kind === 'wheel' ? 0.6 : 1.0, bullet: false });
    const spin = (S.rng() - 0.5) * 24 + b.getAngularVelocity(), F = ARC.fly;
    nb.setLinearVelocity(V(v.x + kick[0] * F + (S.rng() - 0.5) * 1.5 * F, v.y + kick[1] * F + (S.rng() - 0.5) * 1.5 * F)); nb.setAngularVelocity(spin);
    b.destroyFixture(part.fx);
    part.verts = verts; part.outline = part.outline.map(shift); part.dents = part.dents.map(d => Object.assign({}, d, { x: d.x - c[0], y: d.y - c[1] }));
    if (part.cracks) part.cracks.forEach(cr => { cr.o = shift(cr.o); cr.tips.forEach(t => { t.pts = t.pts.map(shift); }); });
    if (part.grooves) part.grooves.forEach(g => { g.x -= c[0]; g.y -= c[1]; });
    if (part.bends && part.bAx) { part.bends.forEach(b => { b.s -= c[part.bAx.ax]; }); part.bAx = Object.assign({}, part.bAx, { lo: part.bAx.lo - c[part.bAx.ax], hi: part.bAx.hi - c[part.bAx.ax] }); }
    part.body = nb; part.wheelRoll = part.kind === 'wheel';
    part.fx = nb.createFixture({ shape: pl.Polygon(verts.map(p => V(p[0], p[1]))), density: part.mass / area(verts), friction: 0.5, restitution: 0.2, userData: { part } });
    if (part.slot) part.slot.wheel = null;
    S.debris.push(part);
    S.fx.push({ type: 'detach', x: wp.x, y: wp.y });
  }

  function ko(S, R, why) {
    if (!R.alive) return;
    R.alive = false; R.ko = why; R.koT = S.t;
    if (S.multi) { const by = R.lastAtk && S.t - R.lastAtkT < 6 ? R.lastAtk : null; R.koBy = by; if (by) { by.stats.kos = (by.stats.kos || 0) + 1; by.hype = Math.min(100, (by.hype || 0) + 25); } const p = R.body.getPosition(); callout(S, 'ELIMINATED!', p.x, p.y, true);
      say(S, `KO! ${R.name}: ${why}${by ? ` (credit: ${by.name})` : ''}`, R.id, true); S.fx.push({ type: 'ko', robot: R.id }); return; }
    say(S, `KO! ${R.name}: ${why}`, R.id, true);
    S.fx.push({ type: 'ko', robot: R.id });
  }

  const CAUSES = { crack: 'crack', squeeze: 'crushed against a wall', strain: 'overdrive strain', tail: 'thwack tail', lifter: 'lifter fork', batram: 'battering ram', vdisc: 'vertical disc', shell: 'shell spinner', sweeper: 'sweeper axe', twinsaw: 'twin grinders', clapper: 'clapper arms', wrench: 'wrenched free', buzzsaw: 'buzzsaw', rocket: 'rocket', harpoon: 'harpoon', drone: 'drone', dronegun: 'gun drone', dronelaser: 'laser drone', popper: 'pop-up flipper', mine: 'mine', boom: 'self-destruct blast', glove: 'boxing glove', spear: 'spear', flail: 'flail', spikeplate: 'spiked bumper', ceiling: 'ceiling hammer', piston: 'floor bumper', spinner: 'spinner', drum: 'drum', flipper: 'flipper', hammer: 'axe', crusher: 'crusher', wedge: 'wedge', rapid: 'rapid gun', medium: 'gun', heavy: 'cannon', laser: 'laser', mortar: 'mortar', saw: 'saw disc', flame: 'flames', ram: 'ram', wall: 'wall', spikes: 'spikes', floorsaw: 'floor saw', landing: 'hard landing', slam: 'thrown into the wall', debris: 'debris', fire: 'fire', heat: 'heat', impact: 'impact' };
  const causeLabel = c => CAUSES[c] || c || 'hit';

  // ---------- contacts -> damage ----------
  // snags: two weapons can lock together (a spear jammed in a spinner bar, a flail chain round a saw...).
  // The robots then fight a tug of war until the weld breaks; break it hard and something gets wrenched.
  const SNAGGY = { sweeper: 0.35, twinsaw: 0.4, spear: 1, blade: 1, buzz: 1, ball: 1, glove: 1, jaws: 1, flipper: 0.5, drum: 0.5, wedge: 0.4 };
  function trySnag(S, pa, pb, c) {
    if (!pa.attached || !pb.attached || pa.robot === pb.robot || !pa.robot.alive || !pb.robot.alive) return;
    if (pa.kind !== 'weapon' || !SNAGGY[pa.key] || !(pb.kind === 'weapon' || pb.kind === 'armour')) return;
    const A = pa.robot, B = pb.robot; if (S.t < (A.snagCd || 0) || S.t < (B.snagCd || 0) || S.snags.length) return;
    const pair = pa.key + '/' + pb.key, base = pair === 'spear/blade' || pair === 'spear/buzz' ? 0.5 : pa.key === 'spear' ? 0.25 : pb.kind === 'armour' ? (pa.key === 'spear' || pa.key === 'buzz' ? 0.06 : 0) : 0.06;
    const chance = base * SNAGGY[pa.key] * (c.J > 12 ? 1 : 0);
    if (!chance || S.rng() > chance) return;
    // stop separate spinning bodies first (a jammed blade stops dead), then weld the two bodies at the contact point
    for (const p of [pa, pb]) if (p.body !== p.robot.body) { p.body.setAngularVelocity(p.robot.body.getAngularVelocity()); }
    const joint = S.world.createJoint(pl.WeldJoint({ frequencyHz: 4, dampingRatio: 0.7 }, pa.body, pb.body, V(c.x, c.y)));
    S.snags.push({ joint, pa, pb, t: 0, dur: 1.4 + S.rng() * 1.4, x: c.x, y: c.y });
    A.snagged = B.snagged = 1; A.snagCd = B.snagCd = S.t + 5;
    callout(S, 'STUCK!', c.x, c.y, true); say(S, `${A.name}'s ${pa.label.toLowerCase()} is stuck in ${B.name}'s ${pb.label.toLowerCase()}!`, A.id, true);
  }
  function snags(S) {
    for (const sn of S.snags) {
      sn.t += DT; const A = sn.pa.robot, B = sn.pb.robot;
      let fl = 0; if (sn.t > 0.05) { try { const f = sn.joint.getReactionForce(1 / DT); fl = Math.hypot(f.x, f.y) || 0; } catch (e) { fl = 0; } }
      sn.force = fl; const p = sn.pa.body.getWorldPoint(sn.pa.body.getLocalPoint(V(sn.x, sn.y)));
      if (S.step % 5 === 0) S.fx.push({ type: 'spark', x: sn.x, y: sn.y, power: 10 });
      const gone = !sn.pa.attached || !sn.pb.attached;
      if (gone || sn.t > sn.dur || fl > 7000) {
        /* Kev, 11 Nov (playtest: Jouster's spear stayed "stuck" in Thumper after the armour it was stuck in had been ripped off,
         * with a gap between them, for the rest of the fight): armour is part of the robot's body, so the weld held on after the
         * plate was gone. The weld now always goes, unless the body it was on has left the world and taken it along. */
        { let live = false; for (let j = S.world.getJointList(); j; j = j.getNext()) if (j === sn.joint) { live = true; break; } if (live) S.world.destroyJoint(sn.joint); }
        sn.done = true; A.snagged = B.snagged = 0;
        if (!gone && fl > 7000) { // wrenched free: the weaker part pays
          const loser = sn.pa.hp / sn.pa.maxHp < sn.pb.hp / sn.pb.maxHp ? sn.pa : sn.pb, other = loser === sn.pa ? B : A;
          hit(S, loser, 26, { src: other, cause: 'wrench', x: sn.x, y: sn.y, lp: centroid(loser.verts), blp: loser.body === loser.robot.body ? centroid(loser.verts) : null, ignoreThr: true });
          callout(S, 'WRENCHED!', sn.x, sn.y, true);
        } else callout(S, 'UNSTUCK!', sn.x, sn.y, false);
      }
    }
    S.snags = S.snags.filter(x => !x.done);
  }
  function processContacts(S) {
    for (const c of S.contactQ) {
      const ua = c.fa.getUserData() || {}, ub = c.fb.getUserData() || {};
      if (ua.part && ub.part) { trySnag(S, ua.part, ub.part, c); trySnag(S, ub.part, ua.part, c); }
      if (ua.disc || ub.disc || ua.shrap || ub.shrap) { if (c.J > 8) S.fx.push({ type: 'spark', x: c.x, y: c.y, power: c.J * 0.3 }); continue; }
      for (const [u, o] of [[ua, ub], [ub, ua]]) if (u.drone && u.drone.alive && o.part && o.part.attached && o.part.robot !== u.drone.owner && c.J > 6) damageDrone(S, u.drone, (c.J - 6) * 0.22 * Math.max(0.4, o.part.sharp), o.part.robot, c.x, c.y);
      if (ua.drone || ub.drone) { if (c.J > 10) S.fx.push({ type: 'spark', x: c.x, y: c.y, power: c.J }); continue; }
      sideDamage(S, ua, ub, c); sideDamage(S, ub, ua, c);
      if ((ARC.cx.slide || ARC.cx.under || ARC.cx.count) && ua.part && ub.part) cxBump(S, ua.part, ub.part, c);
      if (c.J > 10) S.fx.push({ type: 'spark', x: c.x, y: c.y, power: c.J, nx: c.nx, ny: c.ny, metal: !!(ua.part && ub.part) });
      // flipped robots can roll back over when they bash into a wall
      for (const [u, o] of [[ua, ub], [ub, ua]]) if (u.part && u.part.attached && o.wall && u.part.robot.flipped && c.J > 14 && S.rng() < 0.3) { u.part.robot.flipped = false; u.part.robot.airborne = 0.25; say(S, `${u.part.robot.name} rolls back onto its wheels off the wall`, u.part.robot.id); }
    }
    S.contactQ.length = 0;
  }
  function sideDamage(S, ux, uy, c) {
    const px = ux.part; if (!px) return;
    let sharp, src = null, cause = 'impact';
    if (uy.wall) { if (px.attached && c.J > 10) px.robot.lastWall = S.t;   // (bait chip: it crashed into the wall)
      sharp = uy.spike ? 1.8 : 0.25; cause = uy.spike ? 'spikes' : 'wall'; if (px.attached && px.robot.airborne > 0 && px.robot.thrownBy) { src = px.robot.thrownBy; cause = 'slam'; sharp = uy.spike ? 2.2 : 0.7; } }
    else if (uy.part) {
      const py = uy.part;
      sharp = py.sharp; if (py.attached) { src = py.robot; cause = py.kind === 'weapon' ? ({ blade: 'spinner', jaws: 'crusher', ball: 'flail', buzz: 'buzzsaw' }[py.key] || py.key) : py.bumper === 'spiked' ? 'spikeplate' : 'ram'; } else if (py.shrapBy && S.t < py.shrapT && py.shrapBy !== px.robot) { src = py.shrapBy; cause = 'shrapnel'; sharp = 1.1; } // level 4: magnet shrapnel
      else if (py.key === 'record' && py.state === 'fly' && py.flyBy) { const own = py.flyBy === px.robot; src = own ? null : py.flyBy; cause = 'record'; sharp = 1.8 * (own ? JUKE.ffK : 1) * Math.min(1, Math.abs(py.body.getAngularVelocity()) / JUKE.rpm + 0.3); } // level 4: a flying record
      else if (py.key === 'brick') { const own = py.robot === px.robot; src = own ? null : py.robot; cause = own ? 'wall' : 'brick'; sharp = own ? 0.25 : 0.5; } // level 4 candidate: a Bricklayer's iron block on the floor
      else if (py.key === 'orbdisc' && Math.abs(py.body.getAngularVelocity()) > 25) { src = null; cause = 'orbdisc'; sharp = 1.6; } // a loose orbit blade still cuts while it spins
      else { src = null; cause = 'debris'; sharp = Math.min(sharp, 0.45); }
      if (py.attached && px.attached && py.robot === px.robot) return;
      // spring bumper: whatever hits it gets thrown back
      if (px.attached && px.bumper === 'spring' && py.attached && c.J > 10 && px.robot.alive && S.step - (px.robot.boingStep || -99) > 20) {
        px.robot.boingStep = S.step;
        const ob = py.robot.body, oc = ob.getWorldCenter(), mc = px.robot.body.getWorldCenter(); let kx = oc.x - mc.x, ky = oc.y - mc.y; const kl = Math.hypot(kx, ky) || 1;
        const mag = Math.min(150, 25 + c.J * 1.1) * ARC.knock; knock(py.robot, kx / kl * mag, ky / kl * mag, oc);
        py.robot.airborne = Math.max(py.robot.airborne, 0.2); py.robot.airMax = Math.max(py.robot.airMax, 0.2); py.robot.thrownBy = px.robot;
        S.fx.push({ type: 'boing', x: c.x, y: c.y }); if (mag > 60) callout(S, 'BOING!', c.x, c.y, false);
      }
      // wedge gets under: the other robot loses grip for a moment
      if (py.attached && py.key === 'wedge' && !py.bentUp && px.attached && px.robot !== py.robot) {
        const W = py.robot.body, fwd = W.getWorldVector(V(1, 0)), vv = W.getLinearVelocity();
        if (fwd.x * vv.x + fwd.y * vv.y > 0.6) px.robot.lifted = Math.max(px.robot.lifted, 0.4);
      }
    } else return;
    const J = c.J, Jd = cause === 'wall' || cause === 'debris' || cause === 'spikes' || cause === 'brick' ? Math.min(J, 45) : J; // walls and loose junk can crush, but not infinitely
    let d = Math.max(0, Jd - 7) * 0.2 * sharp * px.tough;
    if (uy.spike && px.attached) d *= hzK(px.robot);   // arena spikes take the same share of a level 3 robot as of a level 0 one (17 Nov, T4)
    if (!px.attached && cause !== 'spinner' && cause !== 'flail' && cause !== 'shell' && cause !== 'sweeper') return; // debris barely matters
    if (S.wx.bend && px.attached && px.hp > 0 && WARP[px.key] && J > 25) { const lq = px.body.getLocalPoint(V(c.x, c.y)); warpHit(S, px.robot, px, { lp: [lq.x, lq.y], J, cause }, src); }
    if (S.wx.bend && px.attached && px.hp > 0 && BOWS[px.key] && px.body === px.robot.body && J > 45) { const lq = px.body.getLocalPoint(V(c.x, c.y)); bendHit(S, px.robot, px, { lp: [lq.x, lq.y], cause }, (J - 7) * 0.1, src); }
    if (S.wx.bend && px.attached && px.kind === 'weapon' && BARS[px.key] && J > 20 && px.hp > 0) {
      const lq = px.body.getLocalPoint(V(c.x, c.y)), va = px.body.getLinearVelocityFromWorldPoint(V(c.x, c.y)), vo = uy.part && uy.part.body ? uy.part.body.getLinearVelocityFromWorldPoint(V(c.x, c.y)) : V(0, 0);
      let rx = vo.x - va.x, ry = vo.y - va.y; const rl = Math.hypot(rx, ry); // pushed the way the other thing moves relative to it: a spinner's arm is knocked back against its spin
      kinkHit(S, px.robot, px, { lp: [lq.x, lq.y], dir: rl > 0.3 ? [rx / rl, ry / rl] : [c.nx, c.ny], J, cause }, 0, src);
    }
    if (d < 0.8) return;
    const lp = px.body.getLocalPoint(V(c.x, c.y));
    const blp = px.attached && px.body === px.robot.body ? [lp.x, lp.y] : null;
    let dir = null; if (uy.part && uy.part.body) { const v = uy.part.body.getLinearVelocityFromWorldPoint(V(c.x, c.y)); const L = Math.hypot(v.x, v.y) || 1; dir = [v.x / L, v.y / L]; }
    // arcade knockback: weapon hits throw the victim
    if (src && px.attached && (cause === 'spinner' || cause === 'flail' || cause === 'spear' || cause === 'shell' || cause === 'sweeper' || cause === 'tail' || cause === 'batram' || cause === 'orbdisc' || cause === 'record') && J > 12 && uy.part && uy.part.body) {
      const tb = px.robot.body, tp = tb.getWorldCenter(), spp = uy.part.body.getWorldCenter(); let kx = tp.x - spp.x, ky = tp.y - spp.y; const kl = Math.hypot(kx, ky) || 1;
      const mag = Math.min(140, J * 0.8) * ARC.knock; knock(px.robot, kx / kl * mag, ky / kl * mag, tp);
      if (mag > 40) { px.robot.airborne = Math.max(px.robot.airborne, 0.15); px.robot.airMax = Math.max(px.robot.airMax, 0.15); px.robot.thrownBy = src; }
    }
    // rammer chip: a fast ram hits hard, shoves and stuns for a moment
    if (cause === 'ram' && src && src.proc === 'rammer' && !(src.ramCd > 0) && px.attached && src.alive) {
      const vs = src.body.getLinearVelocity(), vt = px.robot.body.getLinearVelocity(), sp2 = src.body.getPosition(), tp2 = px.robot.body.getPosition();
      let ux = tp2.x - sp2.x, uy2 = tp2.y - sp2.y; const ul = Math.hypot(ux, uy2) || 1; ux /= ul; uy2 /= ul;
      const close = (vs.x - vt.x) * ux + (vs.y - vt.y) * uy2;
      if (close > 1.6) { src.ramCd = 1.8; d += Math.min(22, 5 + close * 4); knock(px.robot, ux * 55, uy2 * 55); px.robot.stun = Math.max(px.robot.stun, 0.25); S.fx.push({ type: 'punch', x: c.x, y: c.y, power: 20 }); callout(S, 'RAMMED!', c.x, c.y, close > 3); }
    }
    hit(S, px, d, { cxc: S.wx.bend ? 1 : undefined, src, cause, lp: [lp.x, lp.y], blp, x: c.x, y: c.y, dir, pen: cause === 'spinner' ? 1.2 : cause === 'spear' ? 1.7 : cause === 'flail' || cause === 'shell' ? 1.1 : cause === 'sweeper' || cause === 'tail' ? 1.3 : cause === 'batram' ? 1.2 : 0.8, ignoreThr: cause === 'spear' });
  }

  // ---------- contact experiments (ARC.cx) ----------
  function cxCount(S, R, k) { S.cx = S.cx || {}; S.cx[k] = (S.cx[k] || 0) + 1; const st = R.stats.cx || (R.stats.cx = {}); st[k] = (st[k] || 0) + 1; }
  function cxFace(R, lx, ly) { return lx > R.hl * 0.6 ? 'Front' : lx < -R.hl * 0.6 ? 'Rear' : ly < 0 ? 'Left' : 'Right'; }
  // how low the front edge sits: 0 = a wedge or flipper scraping the floor, 1 = wedge hull, 2 = chamfered / round hull, 3 = square box (or upside down)
  function cxNose(R) { if (R.flipped) return 3; if (R.parts.some(q => q.attached && q.hp > 0 && !q.bentUp && (q.key === 'wedge' || q.key === 'flipper'))) return 0; const n = { wedge: 1, chamfer: 2, round: 2, box: 3 }[R.spec.shape]; return n == null ? 3 : n; }
  // how low an edge of the victim sits: its own nose at the front; a side or rear with its plate on = 2, bare = 3
  function cxSkirt(T, face) { if (T.flipped) return 3; if (face === 'Front') return cxNose(T); const pl = T.parts.find(q => q.kind === 'armour' && q.label.startsWith(face)); return pl && pl.attached ? 2 : 3; }
  function cxBump(S, pa, pb, c) {
    if (!pa.attached || !pb.attached || pa.robot === pb.robot) return;
    const A = pa.robot, B = pb.robot;
    if (pa.body === A.body && pb.body === B.body && c.J > 12 && S.t - Math.max(A.bumpT == null ? -9 : A.bumpT, B.bumpT == null ? -9 : B.bumpT) > 0.4) { A.bumpT = B.bumpT = S.t; cxCount(S, A, 'bump'); }
    if (ARC.cx.slide) { cxSlide(S, B, A, pb, c.nx * c.J, c.ny * c.J, c); cxSlide(S, A, B, pa, -c.nx * c.J, -c.ny * c.J, c); }
    if (ARC.cx.under) { cxUnder(S, A, pa, B, pb, c); cxUnder(S, B, pb, A, pa, c); }
  }
  // slide: a hit that kicks the hull sideways or round faster than the tyres can hold breaks their grip for a moment
  function cxSlide(S, T, by, part, jx, jy, c) {
    if (part.body !== T.body || T.airborne > 0 || T.inPit || T.spec.drive === 'omni') return;
    const b = T.body, m = b.getMass(), right = b.getWorldVector(V(0, 1)), ctr = b.getWorldCenter();
    const grip = T.spec.drive === 'tracks' ? 1.6 : T.spec.drive === 'legs' ? 1.3 : 1;
    const dv = Math.abs(jx * right.x + jy * right.y) / m / grip;
    const tq = (c.x - ctr.x) * jy - (c.y - ctr.y) * jx, dw = Math.abs(tq) / b.getInertia() / grip;
    if (dv < CXK.slideV && dw < CXK.slideW) return;
    const fresh = !(T.slideT > 0);
    T.slideT = Math.max(T.slideT || 0, clamp(0.3 + dv * 0.6 + dw * 0.08, 0.35, 1.3));
    if (!fresh) return;
    T.slideYaw = 0; T.slideHold = 0; T.spunOut = false; T.slideBy = by; cxCount(S, T, 'slide');
    b.applyAngularImpulse(tq * CXK.spinKick / grip, true);
    const lp = b.getLocalPoint(V(c.x, c.y));
    if (Math.abs(lp.y) > T.hw * 0.7 && Math.abs(lp.x) < T.hl * 0.8 && dv > CXK.slideV * 1.6 && by.alive && T.alive) { cxCount(S, T, 'tbone'); callout(S, 'T-BONED!', c.x, c.y, dv > 1); say(S, `${by.name} T-bones ${T.name}: it slides sideways`, by.id); }
  }
  // under: a low nose driving into a higher edge gets under it; the wheels on that side come off the floor
  function cxUnder(S, A, pa, T, pt, c) {
    if (!A.alive || A.flipped || A.airborne > 0 || T.airborne > 0 || T.inPit || A.spec.weapon === 'lifter') return;
    if (pa.body !== A.body || pt.body !== T.body) return;
    const la = A.body.getLocalPoint(V(c.x, c.y)); if (la.x < A.hl * 0.55) return; // only the nose gets under
    if ((A.ctl.L + A.ctl.R) / 2 < 0.3) return; // and only while it drives in
    const lt = T.body.getLocalPoint(V(c.x, c.y)), face = cxFace(T, lt.x, lt.y);
    if (cxNose(A) >= cxSkirt(T, face)) return;
    if (T.prop) { if (T.prop.by === A && T.prop.total < CXK.underMax) { T.prop.t = Math.max(T.prop.t, 0.25); A.underT = 0.25; } return; }
    if (c.J < CXK.underJ || S.t - (T.propEnd == null ? -9 : T.propEnd) < CXK.underCd) return;
    const L = Math.hypot(lt.x, lt.y) || 1;
    T.prop = { t: 0.6, total: 0, lx: lt.x / L, ly: lt.y / L, by: A, face, rolled: false }; A.underT = 0.6;
    cxCount(S, T, 'under'); // no UNDER! text: the lift itself is drawn (Kev: show it, don't label it) S.fx.push({ type: 'under', x: c.x, y: c.y, robot: T.id }); say(S, `${A.name} gets under ${T.name}'s ${face.toLowerCase()}: wheels off the floor`, A.id);
  }
  // crush: every push on a hull this step (from the post-solve listener), as a direction and a size
  function pressNote(S, c, J) {
    const fa = c.getFixtureA(), fb = c.getFixtureB(), ua = fa.getUserData() || {}, ub = fb.getUserData() || {};
    const ra = ua.part && ua.part.attached ? ua.part.robot : null, rb = ub.part && ub.part.attached ? ub.part.robot : null;
    if ((!ra && !rb) || ra === rb || !(ra || ua.wall) || !(rb || ub.wall)) return;
    const wm = c.getWorldManifold(null); if (!wm || !wm.points.length) return;
    const nx = wm.normal.x, ny = wm.normal.y, q = wm.points[0];
    if (ra && ua.part.body === ra.body) (ra.press = ra.press || []).push({ nx: -nx, ny: -ny, J, by: rb, part: ua.part, x: q.x, y: q.y });
    if (rb && ub.part.body === rb.body) (rb.press = rb.press || []).push({ nx, ny, J, by: ra, part: ub.part, x: q.x, y: q.y });
  }
  function cxStep(S) {
    for (const R of S.robots) {
      if (R.underT > 0) R.underT -= DT;
      // propped up on someone's nose
      if (R.prop) {
        const P = R.prop; P.t -= DT; P.total += DT;
        if (!P.rolled && P.total > CXK.tipT && (P.face === 'Left' || P.face === 'Right') && R.airborne <= 0) {
          P.rolled = true;
          if (S.rng2() < clamp(R.prof.pTip * CXK.tipK, 0.05, 0.7)) {
            R.flipped = !R.flipped; R.airborne = 0.22; R.airMax = 0.2; R.flipChance = 0; R.thrownBy = P.by; P.t = 0;
            const p = R.body.getPosition(); cxCount(S, R, 'tip'); callout(S, 'TIPPED OVER!', p.x, p.y, true); S.fx.push({ type: 'tip', robot: R.id, ux: P.lx, uy: P.ly }); S.fx.push({ type: 'thud', x: p.x, y: p.y, power: 0.3 });
            say(S, `${P.by.name} tips ${R.name} over` + (R.flipped ? (R.W.invert ? ', it keeps driving' : ' onto its back') : ' back onto its wheels'), P.by.id, true);
          }
        }
        if (P.t <= 0 || R.airborne > 0.25 || !P.by.alive) { R.prop = null; R.propEnd = S.t; }
      }
      // squeezed between two things pushing from opposite sides
      const pr = R.press; R.press = null;
      if (!ARC.cx.crush) continue;
      let sq = 0, ga = null, gb = null;
      if (pr && R.airborne <= 0 && !R.inPit) {
        const gs = []; // one push per source (a robot, or the walls)
        for (const e of pr) { let g = gs.find(o => o.by === e.by); if (!g) { g = { by: e.by, x: 0, y: 0, J: 0, part: e.part, px: e.x, py: e.y, top: 0 }; gs.push(g); } g.x += e.nx * e.J; g.y += e.ny * e.J; if (e.J > g.top) { g.top = e.J; g.part = e.part; g.px = e.x; g.py = e.y; } }
        for (const g of gs) g.J = Math.hypot(g.x, g.y);
        for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) {
          const a = gs[i], b = gs[j]; if (a.J < 0.01 || b.J < 0.01) continue;
          const cs = (a.x * b.x + a.y * b.y) / (a.J * b.J); if (cs > -0.5) continue;
          const v = Math.min(a.J, b.J) * -cs / DT; if (v > sq) { sq = v; ga = a; gb = b; }
        }
      }
      R.sq = (R.sq || 0) + (sq - (R.sq || 0)) * 0.12; // smoothed squeeze, in newtons
      const foe = ga && ((ga.by && ga.by !== R && !(S.multi && ga.by.team === R.team) && ga.by) || (gb.by && gb.by !== R && !(S.multi && gb.by.team === R.team) && gb.by)) || null;
      if (R.sq > CXK.crushF && ga && foe) {
        R.pinT = (R.pinT || 0) + DT;
        if (R.pinT > CXK.crushT && S.t - (R.crushAt == null ? -9 : R.crushAt) >= 0.25) {
          R.crushAt = S.t; const k = Math.min(3, R.sq / CXK.crushF), both = ga.by && gb.by;
          for (const g of [ga, gb]) if (g.part.attached) { const lp = g.part.body.getLocalPoint(V(g.px, g.py)); hit(S, g.part, CXK.crushD * k * (both ? 0.7 : 1), { src: foe, cause: 'squeeze', lp: [lp.x, lp.y], blp: [lp.x, lp.y], x: g.px, y: g.py, ignoreThr: true, pen: 0.5 }); }
          S.fx.push({ type: 'creak', x: (ga.px + gb.px) / 2, y: (ga.py + gb.py) / 2, robot: R.id, power: k });
          if (!R.crushing) { R.crushing = true; cxCount(S, R, 'crush'); const p = R.body.getPosition(); callout(S, both ? 'SANDWICHED!' : 'CRUSHED!', p.x, p.y, false); say(S, both ? `${R.name} is squeezed between two robots` : `${foe.name} crushes ${R.name} against the wall`, foe.id); }
        }
      } else { R.pinT = Math.max(0, (R.pinT || 0) - DT * 2); if (R.pinT <= 0) R.crushing = false; }
    }
  }

  // ---------- wear experiments (Kev, 11 Nov): cracks, fragments, bends, saw grooves (S.wx.crack / frag / bend / grindout) ----------
  // Everything lives in the part's own frame (the robot's frame while it is attached), so it moves with the robot and can be drawn.
  const WEAR = { crackMin: 5, crackK: 0.0055, vib: 0.0022, seg: 0.022, splitAt: 0.62, bendMin: 7, bendK: 0.0034, bendMax: 0.075, bendR: 0.17, rubMin: 0.006, grooveK: 0.0012, cutK: 0.85, chOpen: 0.05, weakMax: 2.2, hpExp: 0.5, rubK: 0.45 };   // T41: hpExp = how much a robot's part strength (spec.hpK) resists bends, cracks and grooves (d / hpK^hpExp; weapons already resist kinks by sqrt(HP)); rubK = how much a plate bent into a wheel slows it
  const PIERCE = { spear: 1, harpoon: 1, fang: 0.9, crusher: 0.7, spikeplate: 0.7, sweeper: 0.6, hammer: 0.55, auger: 0.5, spikes: 0.5, shrapnel: 0.5, flail: 0.4, spinner: 0.4, tail: 0.35, slam: 0.3 };
  const GRINDY = { record: 1, saw: 1, twinsaw: 1, buzzsaw: 1, auger: 1, orbdisc: 1, gmsaw: 1 };
  const BLUNT = { impact: 1, ram: 1, wall: 1, slam: 1, landing: 1, squeeze: 1, hammer: 1, batram: 1, glove: 1, punch: 1, tail: 1, flail: 1, clapper: 1, crusher: 1, drum: 1, lifter: 1, flipper: 1, treb: 1, wedge: 1, spinner: 1, shell: 1, vdisc: 1, debris: 1, spikeplate: 1 };
  const wbb = vs => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of vs) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return [x0, y0, x1, y1]; };
  function wAxis(part) { const [x0, y0, x1, y1] = wbb(part.verts), c = centroid(part.verts), lx = x1 - x0 >= y1 - y0; // long axis, and which way is in (towards the robot's middle)
    return lx ? { ax: 0, len: x1 - x0, th: y1 - y0, lo: x0, hi: x1, tlo: y0, thi: y1, inn: c[1] > 0 ? -1 : 1 } : { ax: 1, len: y1 - y0, th: x1 - x0, lo: y0, hi: y1, tlo: x0, thi: x1, inn: c[0] > 0 ? -1 : 1 }; }
  function inPoly(vs, x, y) { let c = false; for (let i = 0, j = vs.length - 1; i < vs.length; j = i++) { const [xi, yi] = vs[i], [xj, yj] = vs[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
  function splitPoly(vs, px, py, nx, ny) { // cut a convex polygon by a line (point, normal) into two convex pieces
    const A = [], B = [], sd = q => (q[0] - px) * nx + (q[1] - py) * ny;
    for (let i = 0; i < vs.length; i++) { const a = vs[i], b = vs[(i + 1) % vs.length], da = sd(a), db = sd(b);
      (da <= 0 ? A : B).push(a.slice());
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db), m = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; A.push(m); B.push(m.slice()); } }
    if (A.length < 3 || B.length < 3 || Math.abs(area(A)) < 0.0004 || Math.abs(area(B)) < 0.0004) return null;
    return [A, B];
  }
  function wRebuild(part) { // outline = shape + bends + dents + saw grooves (drawing only)
    part.outline = subdivide(part.verts);
    if (part.bends && part.bAx) { const A = part.bAx; for (const q of part.outline) for (const b of part.bends) { const k = Math.max(0, 1 - Math.abs(q[A.ax] - b.s) / WEAR.bendR); q[1 - A.ax] += A.inn * b.depth * k; } }
    const c = centroid(part.verts);
    for (const d of part.dents) for (const q of part.outline) { const dist = Math.hypot(q[0] - d.x, q[1] - d.y); if (dist < d.r * 1.6) { const k = d.d * Math.pow(1 - dist / (d.r * 1.6), 2), vx = c[0] - q[0], vy = c[1] - q[1], L = Math.hypot(vx, vy) || 1, mv = Math.min(k, L * 0.45); q[0] += vx / L * mv; q[1] += vy / L * mv; } }
    if (part.grooves) for (const g of part.grooves) for (const q of part.outline) { const dist = Math.hypot(q[0] - g.x, q[1] - g.y), w = 0.026; if (dist < w) { const vx = c[0] - q[0], vy = c[1] - q[1], L = Math.hypot(vx, vy) || 1, mv = Math.min(g.depth * (1 - (dist / w) ** 2), L * 0.8); q[0] += vx / L * mv; q[1] += vy / L * mv; } }
  }
  function wRefit(R, part, verts) { // give an attached part a new shape (new fixture)
    const f = part.fx, ud = f.getUserData(), fr = f.getFriction(), re = f.getRestitution(), g = f.getFilterGroupIndex(), cb = f.getFilterCategoryBits(), mb = f.getFilterMaskBits();
    part.body.destroyFixture(f);
    part.fx = part.body.createFixture({ shape: pl.Polygon(verts.map(q => V(q[0], q[1]))), density: part.mass / Math.abs(area(verts)), friction: fr, restitution: re, filterGroupIndex: g, filterCategoryBits: cb, filterMaskBits: mb });
    part.fx.setUserData(ud); part.verts = verts;
  }
  function wInside(part, x, y) { return inPoly(part.verts, x, y); }
  // break a piece off an attached part along a line; keep: 'near' (the piece nearer the robot's middle) or 'big'
  function wSplit(S, R, part, px, py, nx, ny, keep, label) {
    const pr = splitPoly(part.verts, px, py, nx, ny); if (!pr) return null;
    const [A, B] = pr, ca = centroid(A), cb2 = centroid(B);
    const aKeep = keep === 'big' ? Math.abs(area(A)) >= Math.abs(area(B)) : Math.hypot(ca[0], ca[1]) <= Math.hypot(cb2[0], cb2[1]);
    const K = aKeep ? A : B, O = aKeep ? B : A, kr = Math.abs(area(K)) / Math.abs(area(part.verts)), co = centroid(O);
    const om = part.mass * (1 - kr); part.mass *= kr; part.hp = Math.max(1, part.hp * kr); part.thr *= kr;
    wRefit(R, part, K); if (part.vBase) { part.vBase = K.map(v => v.slice()); part.kinks = []; part.kAx = wAxis(part); }
    const keepIn = q => inPoly(K, q[0], q[1]);
    const oDents = part.dents.filter(d => !keepIn([d.x, d.y])); part.dents = part.dents.filter(d => keepIn([d.x, d.y]));
    if (part.cracks) part.cracks = part.cracks.filter(c => keepIn(c.o));
    if (part.grooves) part.grooves = part.grooves.filter(g => keepIn([g.x, g.y]));
    if (part.bends) part.bends = part.bends.filter(b => b.s > Math.min(...K.map(q => q[part.bAx.ax])) && b.s < Math.max(...K.map(q => q[part.bAx.ax])));
    wRebuild(part);
    const PB = part.body, wco = PB.getWorldPoint(V(co[0], co[1])), rco = R.body.getLocalPoint(wco), da = PB.getAngle() - R.body.getAngle(), dc = Math.cos(da), dsn = Math.sin(da);
    let wx = wco.x - R.body.getWorldCenter().x, wy = wco.y - R.body.getWorldCenter().y; const kl = Math.hypot(wx, wy) || 1; wx /= kl; wy /= kl;
    const pv = PB.getLinearVelocityFromWorldPoint(wco), rv = R.body.getLinearVelocityFromWorldPoint(wco);
    const pc = spawnLoose(S, R, label || (part.label + ' piece'), O.map(q => { const x = q[0] - co[0], y = q[1] - co[1]; return [x * dc - y * dsn, x * dsn + y * dc]; }), [rco.x, rco.y], Math.max(0.3, om), [wx * 2.2 + (S.rng() - 0.5) + (pv.x - rv.x), wy * 2.2 + (S.rng() - 0.5) + (pv.y - rv.y)]);
    if (pc) { pc.dents = PB === R.body ? oDents.map(d => Object.assign({}, d, { x: d.x - co[0], y: d.y - co[1] })) : []; pc.fillAs = part.kind === 'armour' ? '#8A8C84' : part.key === 'spear' || part.key === 'blade' ? '#C9CBC4' : '#9A9C94'; wRebuild(pc); }
    const wp = wco; S.fx.push({ type: 'shatter', x: wp.x, y: wp.y, small: true });
    return pc;
  }
  function wNear(part, x, y, r) { if (part.cracks) for (const c of part.cracks) for (const t of c.tips) for (const q of t.pts) if (Math.hypot(q[0] - x, q[1] - y) < r) return true; return false; }
  // before a hit lands: cracked or sawn-into metal gives way more easily; cracks in the chassis let hits reach the insides
  function wearPre(S, R, part, h, d) {
    if (!h.lp || part.kind === 'internal' || !part.attached) return d;
    let k = 1; const sz = Math.max(...wbb(part.verts).slice(2).map((v, i) => v - wbb(part.verts)[i]));
    if (part.cracks && part.cracks.length) k += Math.min(0.8, part.cracks.reduce((a, c) => a + c.len, 0) / sz * 1.2);
    if (part.grooves) for (const g of part.grooves) if (Math.hypot(g.x - h.lp[0], g.y - h.lp[1]) < 0.06) k += Math.min(1, g.depth / Math.max(0.03, wAxis(part).th));
    if (part.kind === 'chassis') {
      if (wNear(part, h.lp[0], h.lp[1], 0.09) || (part.grooves && part.grooves.some(g => g.depth > WEAR.chOpen && Math.hypot(g.x - h.lp[0], g.y - h.lp[1]) < 0.09))) h.cxPen = 1.7;
      k = 1 + (k - 1) * 0.3;
    }
    return d * Math.min(WEAR.weakMax, k);
  }
  // after a hit lands on a part that survived it
  function wearPost(S, R, part, h, d, atk) {
    if (!part.attached || part.hp <= 0 || !h.lp || h.inner) return;
    if (part.body !== R.body) { if (S.wx.bend && part.kind === 'weapon' && BARS[part.key] && kinkCause(h.cause) && !h.cxc) kinkHit(S, R, part, h, d, atk); return; } // weapons on their own body (spinner bar, axe arm...) can only bend
    const ok = part.kind === 'chassis' || part.kind === 'armour' || (part.kind === 'weapon' && (part.key === 'wedge' || BARS[part.key]));
    if (!ok) return;
    const soft = part.bumper === 'rubber' || part.bumper === 'spring';
    if (WEAR.hpExp && R.hpK0 !== 1) d /= Math.pow(R.hpK0, WEAR.hpExp);   // T41: tougher metal bends, cracks and saws less for the same blow
    if (S.wx.crack && !soft) {
      const pk = PIERCE[h.cause] || (d >= 22 ? 0.3 : 0);
      if (pk && d >= WEAR.crackMin && S.rng() < Math.min(1, pk * d / 10)) crackHit(S, R, part, h, d * pk, atk);
      else if (part.cracks && part.cracks.length && d >= 8 && !GRINDY[h.cause]) { const c = part.cracks.reduce((a, b) => a.len > b.len ? a : b); crackGrow(S, R, part, c, d * WEAR.vib, h, atk); } // shaken: the worst crack creeps on
    }
    if (S.wx.bend && part.kind === 'weapon' && BARS[part.key]) { if (kinkCause(h.cause) && !h.cxc) kinkHit(S, R, part, h, d, atk); }
    else if (S.wx.bend && BLUNT[h.cause] && d >= WEAR.bendMin && part.bumper !== 'rubber' && part.bumper !== 'fibre' && part.attached) bendHit(S, R, part, h, d, atk);
    if (S.wx.grindout && GRINDY[h.cause] && part.attached) grooveHit(S, R, part, h, d, atk);
  }
  function crackHit(S, R, part, h, amt, atk) {
    const [x, y] = h.lp; part.cracks = part.cracks || [];
    let best = null, bd = 0.08;
    for (const c of part.cracks) { const ends = [c.o].concat(c.tips.map(t => t.pts[t.pts.length - 1])); for (const q of ends) { const dd = Math.hypot(q[0] - x, q[1] - y); if (dd < bd) { bd = dd; best = c; } } }
    if (!best && part.cracks.length >= 4) best = part.cracks.reduce((a, b) => Math.hypot(a.o[0] - x, a.o[1] - y) < Math.hypot(b.o[0] - x, b.o[1] - y) ? a : b);
    if (!best) {
      // start a new crack at the hit point (pulled just inside the part)
      const c0 = centroid(part.verts); let ox = x, oy = y; for (let i = 0; i < 6 && !inPoly(part.verts, ox, oy); i++) { ox += (c0[0] - ox) * 0.25; oy += (c0[1] - oy) * 0.25; }
      const c = { o: [ox, oy], tips: [], len: 0, born: S.t, hitInt: {} };
      if (part.kind === 'chassis') { // runs inwards, the way the blow was going
        let dx = -ox, dy = -oy; if (h.dir) { const a = -R.body.getAngle(); dx = h.dir[0] * Math.cos(a) - h.dir[1] * Math.sin(a); dy = h.dir[0] * Math.sin(a) + h.dir[1] * Math.cos(a); if (dx * -ox + dy * -oy < 0) { dx = -dx; dy = -dy; } }
        const an = Math.atan2(dy, dx) + (S.rng() - 0.5) * 0.8, nt = amt >= 12 ? 3 : amt >= 7 ? 2 : 1; // a hard stab starts a star of cracks
        for (let i = 0; i < nt; i++) { const ai = an + (i - (nt - 1) / 2) * 0.75; c.tips.push({ pts: [[ox, oy]], base: ai, cur: ai }); }
      } else { // a plate or blade: runs along it both ways from the hit
        const A = wAxis(part), an = A.ax === 0 ? 0 : Math.PI / 2; c.tips.push({ pts: [[ox, oy]], base: an, cur: an }, { pts: [[ox, oy]], base: an + Math.PI, cur: an + Math.PI });
      }
      part.cracks.push(c); best = c; cxCount(S, R, 'crack');
      const wp = R.body.getWorldPoint(V(ox, oy)); if (amt >= 9) callout(S, 'CRACKED!', wp.x, wp.y, false);
      if (atk && S.t - (part.crackSaid == null ? -9 : part.crackSaid) > 3) { part.crackSaid = S.t; say(S, `${atk.name}'s ${causeLabel(h.cause)} cracks ${R.name}'s ${part.label.toLowerCase()}`, atk.id); }
    }
    crackGrow(S, R, part, best, amt * WEAR.crackK * (part.kind === 'chassis' ? 2.4 : 1), h, atk); // the shell is big: its cracks run further
  }
  function crackGrow(S, R, part, c, L, h, atk) {
    if (!part.attached) return;
    const chas = part.kind === 'chassis', A = chas ? null : wAxis(part), live = c.tips.filter(t => !t.done); if (!live.length) return;
    const share = L / live.length;
    for (const t of live) {
      let add = 0;
      while (add < share - 1e-4) {
        const seg = Math.min(WEAR.seg * (chas ? 1.4 : 1), share - add), lim = chas ? 0.4 : 0.3;
        t.cur = t.base + clamp(t.cur - t.base + (S.rng() - 0.5) * 0.7, -lim, lim); // straight-ish runs with sharp kinks, like cracked steel
        const last = t.pts[t.pts.length - 1]; let nx = last[0] + Math.cos(t.cur) * seg, ny = last[1] + Math.sin(t.cur) * seg;
        if (A) { const k = 1 - A.ax, m = 0.008; const v = [nx, ny]; v[k] = clamp(v[k], A.tlo + m, A.thi - m); nx = v[0]; ny = v[1]; }
        if (!inPoly(part.verts, nx, ny)) { t.done = true; break; }
        t.pts.push([nx, ny]); add += seg; c.len += seg;
        if (chas) {
          for (const q of R.internals) if (q.hp > 0 && !c.hitInt[q.key + q.label] && Math.hypot(q.lp[0] - nx, q.lp[1] - ny) < 0.075) { // the crack runs into something inside
            c.hitInt[q.key + q.label] = 1; hit(S, q, 6 + c.len * 25, { src: atk, cause: h.cause, x: h.x, y: h.y, inner: true });
            say(S, `${R.name}: the crack runs into the ${q.label.toLowerCase()}`, atk ? atk.id : R.id); cxCount(S, R, 'crackin');
          }
          if (S.rng() < 0.08 && part.cracks.length < 7) { const an = t.cur + (S.rng() < 0.5 ? -1 : 1) * (0.6 + S.rng() * 0.5); part.cracks.push({ o: [nx, ny], tips: [{ pts: [[nx, ny]], base: an, cur: an }], len: 0, born: S.t, hitInt: c.hitInt }); } // it forks
        }
      }
    }
    if (A) { // a plate splits along the crack once it runs most of the way along
      const xs = c.tips.flatMap(t => t.pts.map(q => q[A.ax])), ext = Math.max(...xs) - Math.min(...xs);
      if (ext >= WEAR.splitAt * A.len || c.tips.every(t => t.done)) {
        const ts = c.tips.flatMap(t => t.pts.map(q => q[1 - A.ax])), mid = ts.reduce((a, b) => a + b, 0) / ts.length, px = A.ax === 0 ? 0 : mid, py = A.ax === 0 ? mid : 0;
        const pc = wSplit(S, R, part, px, py, A.ax === 0 ? 0 : 1, A.ax === 0 ? 1 : 0, 'near', part.label + ' sliver');
        if (pc) { cxCount(S, R, 'split'); const wp = pc.body.getPosition(); callout(S, 'SPLIT!', wp.x, wp.y, true); say(S, `${R.name}: ${part.label.toLowerCase()} splits along the crack, a strip of it falls off`, atk ? atk.id : R.id, true); }
        else c.tips.forEach(t => { t.done = true; });
      }
    }
  }
  function bendHit(S, R, part, h, d, atk) {
    const amt = Math.min(WEAR.bendMax, d * WEAR.bendK);
    if (part.kind === 'weapon' && BARS[part.key]) return kinkHit(S, R, part, h, d, atk);
    if (part.kind === 'weapon' && !BOWS[part.key]) return; // a drum or a flipper plate bows along its length
    part.bAx = part.bAx || wAxis(part); part.bends = part.bends || [];
    const A = part.bAx, sAt = h.lp[A.ax]; let b = part.bends.find(q => Math.abs(q.s - sAt) < WEAR.bendR * 0.5);
    if (!b) { if (part.bends.length >= 4) return; b = { s: clamp(sAt, A.lo, A.hi), depth: 0 }; part.bends.push(b); }
    const was = b.depth; b.depth = Math.min(WEAR.bendMax, b.depth + amt); if (b.depth - was < 0.001) return;
    wRebuild(part);
    if (was < 0.02 && b.depth >= 0.02) { cxCount(S, R, 'bend'); const wp = R.body.getWorldPoint(V(A.ax === 0 ? b.s : centroid(part.verts)[0], A.ax === 0 ? centroid(part.verts)[1] : b.s)); callout(S, 'BENT!', wp.x, wp.y, false); }
    if (part.key === 'wedge' && b.depth >= 0.03 && !part.bentUp) { part.bentUp = true; say(S, `${R.name}: wedge lip bent up, it can't get under any more`, atk ? atk.id : R.id, true); }
    wheelRub(S, R, part, atk, false);
  }
  // a side plate pushed in far enough drags on the wheels behind it (quiet: a robot that starts a fight with the plate already bent, T41)
  function wheelRub(S, R, part, atk, quiet) {
    const A = part.bAx;
    if (part.kind === 'armour' && A && A.ax === 0 && part.bends) {
      const sd = Math.sign(centroid(part.verts)[1]), plIn = Math.min(...part.verts.map(q => Math.abs(q[1])));
      for (const sl of R.slots) { if (Math.sign(sl.lp[1]) !== sd || !alivePart(sl.wheel)) continue;
        const [wx0, , wx1] = wbb(sl.wheel.verts), wOut = Math.max(...sl.wheel.verts.map(q => Math.abs(q[1]))), gap = Math.max(0.004, plIn - wOut);
        let push = 0; for (const q of part.bends) { const dx = q.s < wx0 ? wx0 - q.s : q.s > wx1 ? q.s - wx1 : 0; push = Math.max(push, q.depth * Math.max(0, 1 - dx / WEAR.bendR)); }
        if (push > gap + WEAR.rubMin) { const r0 = sl.rub || 0; sl.rub = clamp((push - gap) / 0.025, 0.25, 1); sl.rubBy = part;
          if (!r0 && !quiet) { cxCount(S, R, 'rub'); const wp = R.body.getWorldPoint(V(sl.lp[0], sl.lp[1])); callout(S, 'WHEEL RUB!', wp.x, wp.y, false); say(S, `${R.name}: ${part.label.toLowerCase()} bent into the ${sl.wheel.label.toLowerCase()}, it drags`, atk ? atk.id : R.id, true); } } }
    }
  }
  // ---- bending weapons (Kev, 11 Nov: realistically) ----
  // A weapon is treated as a beam held at its root (the end nearest the robot, or the hub of a spinner bar).
  // A blow bends it like a cantilever: the bending moment is force x distance from the root, so a hit at the tip bends it far
  // more than one near the mount, and nothing happens below the yield moment (it springs back). The bend forms where the beam is
  // weakest: at its earlier kink, else at a crack or saw groove between root and hit, else just out from the root where the
  // moment peaks. The part beyond the kink swings the way it was pushed. Bent hard where it is also cracked or sawn, it snaps.
  const BARS = { spear: 1, blade: 1, lifter: 1, sweeper: 1, tail: 1, fang: 1, clapper: 1, hydra: 1, angler: 1, auger: 1, vdisc: 1 };
  const BOWS = { drum: 1, flipper: 1, jaws: 1, wedge: 1 }; // wide plates and drums bow along their length
  const KSTIFF = { hydra: 0.55, angler: 0.55, fang: 0.45, tail: 0.45, lifter: 0.6, clapper: 0.65, auger: 0.8 }; // short or slender beams: tuned so each weapon visibly bends in a fair share of fights (Kev, 11 Nov)
  const HUB = { vdisc: 1 }; // on the robot's body but held in the middle (an axle): two halves, each bends on its own
  const KINK = { yield: 3.2, k: 0.011, bladeK: 2.2, perHit: 0.14, max: 0.6, snap: 0.42, rootK: 0.15 };
  const NOKINK = { record: 1, heat: 1, fire: 1, strain: 1, flame: 1, laser: 1, emp: 1, pit: 1, crack: 1, saw: 1, twinsaw: 1, buzzsaw: 1, auger: 1, gmsaw: 1, orbdisc: 1 };
  const kinkCause = c => !NOKINK[c]; // any knock bends a weapon, weapon clashes included; heat and saws don't
  function kinkShape(base, ax, kinks, c) { // base outline -> bent outline (kinks from the root outwards)
    let vs = base.map(v => v.slice());
    for (const kk of kinks.slice().sort((a, b) => Math.abs(a.s - a.r) - Math.abs(b.s - b.r))) {
      const out = []; // insert the points where the kink line crosses the outline, then swing everything beyond it
      for (let i = 0; i < vs.length; i++) { const a = vs[i], b = vs[(i + 1) % vs.length], da = (a[ax] - kk.s) * kk.side, db = (b[ax] - kk.s) * kk.side; out.push(a);
        if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }
      const pv = ax === 0 ? [kk.s, c] : [c, kk.s], cs = Math.cos(kk.th), sn = Math.sin(kk.th);
      vs = out.map(v => (v[ax] - kk.s) * kk.side > 1e-6 ? [pv[0] + (v[0] - pv[0]) * cs - (v[1] - pv[1]) * sn, pv[1] + (v[0] - pv[0]) * sn + (v[1] - pv[1]) * cs] : v);
    }
    return vs;
  }
  function kinkHit(S, R, part, h, d, atk) {
    if (!part.vBase) { part.vBase = part.verts.map(v => v.slice()); part.kAx = wAxis(part); part.kinks = []; }
    // the root: where it is held. On its own body (spinner bar, axe arm) that is the joint's pin (a spinner's hub, so each arm
    // of the bar is its own beam and bends on its own); on the robot's body it is the end nearest the robot's middle.
    const A = part.kAx, ax = A.ax, B = part.body; let rc = B.getLocalPoint(R.body.getWorldCenter());
    if (B !== R.body) { const wc = R.body.getWorldCenter(); let bd = 1e9; for (let je = B.getJointList(); je; je = je.next) { const jj = je.joint; if (!jj.getType || jj.getType() !== 'revolute-joint') continue; const la = jj.getBodyA() === B ? jj.getLocalAnchorA() : jj.getLocalAnchorB(), w = B.getWorldPoint(la), dd = Math.hypot(w.x - wc.x, w.y - wc.y); if (dd < bd) { bd = dd; rc = la; } } }
    else if (HUB[part.key]) { const cc = centroid(part.vBase); rc = V(cc[0], cc[1]); }
    const r = clamp(rc[ax === 0 ? 'x' : 'y'], A.lo, A.hi), sHit = h.lp[ax], side = Math.sign(sHit - r), lever = Math.abs(sHit - r);
    if (!side || lever < 0.04 || (r <= A.lo + 1e-6 && side < 0) || (r >= A.hi - 1e-6 && side > 0)) return; // held at one end: only the free side can bend
    const M = (h.J != null ? Math.max(0, h.J - 7) * 0.2 : d / Math.max(0.1, part.tough)) * lever, stiff = Math.sqrt(part.maxHp / 60) * (KSTIFF[part.key] || 1), kK = part.key === 'blade' ? KINK.bladeK : 1; // a spinner bar takes the biggest blows in the arena, end-on at speed: it bends readily
    const over = M - KINK.yield * stiff; if (over <= 0) return; // springs back
    let push = 0; if (h.dir) { const a = -B.getAngle(), lx = h.dir[0] * Math.cos(a) - h.dir[1] * Math.sin(a), ly = h.dir[0] * Math.sin(a) + h.dir[1] * Math.cos(a); push = Math.sign(ax === 0 ? ly : lx); }
    if (!push) { const cc = centroid(part.vBase); push = -Math.sign(h.lp[1 - ax] - cc[1 - ax]) || 1; }
    let kk = part.kinks.find(q => q.side === side);
    if (h.dir) { const a = -B.getAngle(), lx = h.dir[0] * Math.cos(a) - h.dir[1] * Math.sin(a), ly = h.dir[0] * Math.sin(a) + h.dir[1] * Math.cos(a), along = Math.abs(ax === 0 ? lx : ly), across = Math.abs(ax === 0 ? ly : lx);
      if (along > across) { // end-on: it buckles, and a bent bar buckles further the way it already bends
        const sgnK = ax === 0 ? side : -side; push = kk && Math.abs(kk.th) > 0.005 ? Math.sign(kk.th) * sgnK : (S.rng() < 0.5 ? -1 : 1); } }
    if (!kk) { // the weakest spot between root and hit: a crack or groove, else just out from the root
      let at = r + side * (part.key === 'blade' ? 0.3 : KINK.rootK) * (side > 0 ? A.hi - r : r - A.lo), why = ''; // a spinner bar gives out along the arm, past the hub boss
      const weak = [].concat((part.cracks || []).map(c => c.o), (part.grooves || []).filter(g => g.depth > 0.004).map(g => [g.x, g.y]));
      for (const q of weak) if ((q[ax] - r) * side > 0.02 && (sHit - q[ax]) * side > 0.02) { at = q[ax]; why = 'weak'; }
      kk = { s: at, r, side, th: 0, why }; part.kinks.push(kk);
    }
    const dth = Math.min(KINK.perHit, over * KINK.k * kK / stiff) * push * (ax === 0 ? side : -side);
    const was = Math.abs(kk.th), before = kk.th; kk.th = clamp(kk.th + dth, -KINK.max, KINK.max); if (Math.abs(kk.th - before) < 0.002) return;
    const cline = (A.tlo + A.thi) / 2;
    wRefit(R, part, kinkShape(part.vBase, ax, part.kinks, cline)); wRebuild(part);
    part.kinkSum = part.kinks.reduce((a, q) => a + Math.abs(q.th), 0);
    const nm = part.key === 'blade' ? 'spinner bar' : part.label.toLowerCase(), wp = B.getWorldPoint(V(ax === 0 ? kk.s : cline, ax === 0 ? cline : kk.s));
    if (was < 0.1 && Math.abs(kk.th) >= 0.1) { cxCount(S, R, 'wbend'); callout(S, 'BENT!', wp.x, wp.y, false);
      say(S, `${R.name}: ${nm} bent ${Math.round(Math.abs(kk.th) * 57)}°` + (part.key === 'blade' ? ', it wobbles' : part.key === 'spear' ? ', the tip points off to the side' : '') + (kk.why ? ' (at the crack)' : ''), atk ? atk.id : R.id, true); }
    const weakHere = (part.cracks || []).some(c => Math.abs(c.o[ax] - kk.s) < 0.05) || (part.grooves || []).some(g => Math.abs((ax === 0 ? g.x : g.y) - kk.s) < 0.05 && g.depth > 0.006);
    if ((Math.abs(kk.th) >= KINK.snap && weakHere) || Math.abs(kk.th) >= KINK.max) { // bent too far, or bent hard where it was already weak: it snaps there
      if (R.fo && !R.fo.off && !R.fo.keep && foDef(R).watch && foDef(R).watch(R) === part) { foPop(S, R, { src: atk, cause: h.cause }, true); return; } // T67: it snaps the way its breakaway piece says
      const pc = wSplit(S, R, part, ax === 0 ? kk.s : 0, ax === 0 ? 0 : kk.s, ax === 0 ? 1 : 0, ax === 0 ? 0 : 1, 'near', (part.key === 'blade' ? 'Spinner bar' : part.label) + ' tip');
      if (pc) { part.kinkSum = 0; cxCount(S, R, 'snap'); const q = pc.body.getPosition(); callout(S, 'SNAPPED!', q.x, q.y, true); say(S, `${R.name}: ${nm} snaps where it was bent`, atk ? atk.id : R.id, true); }
    }
  }
  // ---- discs warp (a 'taco') ----
  // A spinning disc hit hard on its rim folds along a line through its middle: the half that was hit tips up out of the plane,
  // so from above that half looks shorter. It is then out of balance (it shakes its robot while it spins) and only part of its
  // edge still bites (saws and grinders cut less). Discs are stiff: only big rim impacts do it, and it builds up.
  const WARP = { record: 1, orbdisc: 1, twinsaw: 1, buzz: 1, gmsaw: 1, shell: 1 };
  const WRP = { yield: 6, k: 0.004, perHit: 0.08, max: 0.45, fold: 0.42 };
  function warpShape(base, ux, uy, w) { const sq = 1 - WRP.fold * w / WRP.max; return base.map(([x, y]) => { const d = x * ux + y * uy; return d > 0 ? [x - (1 - sq) * d * ux, y - (1 - sq) * d * uy] : [x, y]; }); }
  function warpHit(S, R, part, h, atk) {
    if (!part.vBase) part.vBase = part.verts.map(v => v.slice());
    const M = Math.max(0, h.J - 7) * 0.2, stiff = Math.sqrt(part.maxHp / 60) * (part.key === 'shell' ? 1 : 0.6); // saw blades are thin plate
    const over = M - WRP.yield * stiff; if (over <= 0) return;
    if (part.foldA == null) part.foldA = Math.atan2(h.lp[1], h.lp[0]); // the half that took the first big hit is the one that folds
    const was = part.warp || 0; part.warp = Math.min(WRP.max, was + Math.min(WRP.perHit, over * WRP.k / stiff)); if (part.warp - was < 0.002) return;
    wRefit(R, part, warpShape(part.vBase, Math.cos(part.foldA), Math.sin(part.foldA), part.warp)); wRebuild(part);
    if (was < 0.12 && part.warp >= 0.12) { cxCount(S, R, 'warp'); const q = part.body.getPosition(); callout(S, 'WARPED!', q.x, q.y, false);
      say(S, `${R.name}: ${part.key === 'shell' ? 'shell knocked out of round' : (part.label || 'disc').toLowerCase() + ' warped'}, it wobbles`, atk ? atk.id : R.id, true); }
  }
  function warpStep(S) { // a warped disc or a bent spinner bar shakes its robot while it spins
    for (const R of S.robots) for (const q of R.parts) { if (!q.attached || !q.warp || q.body === R.body) continue;
      const w = q.body.getAngularVelocity() - R.body.getAngularVelocity(); if (Math.abs(w) < 5) continue;
      const F = Math.min(500, q.mass * w * w * q.warp * 0.0022), a = q.body.getAngle() + q.foldA, bp = q.body.getWorldCenter();
      q.body.applyForce(V(Math.cos(a) * F, Math.sin(a) * F), bp, true); }
  }
  function grooveHit(S, R, part, h, d, atk) {
    part.grooves = part.grooves || []; const [x, y] = h.lp;
    let g = part.grooves.find(q => Math.hypot(q.x - x, q.y - y) < 0.035);
    if (!g) { if (part.grooves.length >= 6) return; g = { x, y, depth: 0, drawn: 0, hot: S.t }; part.grooves.push(g); }
    g.depth += d * WEAR.grooveK; g.hot = S.t; g.x += (x - g.x) * 0.05; g.y += (y - g.y) * 0.05;
    if (g.depth - g.drawn > 0.003) { g.drawn = g.depth; wRebuild(part); }
    if (part.kind === 'chassis') {
      if (g.depth > WEAR.chOpen && !g.open) { g.open = true; cxCount(S, R, 'cut'); (R.wounds = R.wounds || []).length < 6 && R.wounds.push([g.x, g.y]); const wp = R.body.getWorldPoint(V(g.x, g.y)); callout(S, 'SAWN OPEN!', wp.x, wp.y, true); say(S, `${atk ? atk.name + "'s saw" : 'A saw'} cuts right into ${R.name}'s chassis`, atk ? atk.id : R.id, true); }
      return;
    }
    const A = wAxis(part);
    if (g.depth >= A.th * WEAR.cutK) { // sawn through: the part comes apart at the groove
      const pc = wSplit(S, R, part, g.x, g.y, A.ax === 0 ? 1 : 0, A.ax === 0 ? 0 : 1, part.kind === 'weapon' ? 'near' : 'big', part.label + ' (sawn off)');
      if (pc) { cxCount(S, R, 'cut'); const wp = pc.body.getPosition(); callout(S, 'SAWN THROUGH!', wp.x, wp.y, true); say(S, `${R.name}: ${part.label.toLowerCase()} sawn clean through`, atk ? atk.id : R.id, true); }
      else g.depth = A.th * 0.5;
    }
  }
  // when a part is destroyed it can break into pieces: along its cracks if it has any, else across
  function fragment(S, R, part, h) {
    const A = wAxis(part); let px, py, nx, ny;
    const c = part.cracks && part.cracks.length ? part.cracks.reduce((a, b) => a.len > b.len ? a : b) : null;
    if (c && c.len > 0.03) { const P = c.tips.flatMap(t => t.pts), a0 = P[0], a1 = P[P.length - 1]; let tx = a1[0] - a0[0], ty = a1[1] - a0[1]; const tl = Math.hypot(tx, ty) || 1; px = (a0[0] + a1[0]) / 2; py = (a0[1] + a1[1]) / 2; nx = -ty / tl; ny = tx / tl; }
    else { const q = h.blp || h.lp || centroid(part.verts); px = q[0]; py = q[1]; const an = (A.ax === 0 ? 0 : Math.PI / 2) + (S.rng() - 0.5) * 1.0; nx = Math.cos(an); ny = Math.sin(an); }
    let n = 0;
    if (wSplit(S, R, part, px, py, nx, ny, 'big', part.label + ' fragment')) n++;
    if (h.dmg * TUNE.dmg >= 18 || part.mass > 6) { const cc = centroid(part.verts), an = (A.ax === 0 ? 0 : Math.PI / 2) + (S.rng() - 0.5) * 1.2; if (wSplit(S, R, part, cc[0], cc[1], Math.cos(an), Math.sin(an), 'big', part.label + ' fragment')) n++; }
    if (n) { cxCount(S, R, 'frag'); const wp = R.body.getWorldPoint(V(px, py)); callout(S, 'SHATTERED!', wp.x, wp.y, n > 1); }
  }

  // begin-contacts: drum kicks and saw discs
  function processBegins(S) {
    for (const b of S.beginQ) {
      const ua = b.fa.getUserData() || {}, ub = b.fb.getUserData() || {};
      for (const [u, o, fu, fo] of [[ua, ub, b.fa, b.fb], [ub, ua, b.fb, b.fa]]) {
        if (u.disc) discHit(S, u, o, fu, fo);
        if (u.shot) shotHit(S, u.shot, o);
        if (u.part && u.part.fo) foTouch(S, u, o); // T67: a loose breakaway piece bumped
        if (u.part && u.part.attached && u.part.key === 'glove' && u.part.robot.punching > 0 && o.part && o.part.attached && o.part.robot !== u.part.robot) punchHit(S, u.part.robot, o.part);
        if (u.drone && u.drone.alive && !u.drone.H.physical && o.part && o.part.attached && o.part.kind === 'weapon' && o.part.robot !== u.drone.owner) {
          const db = u.drone.body, dp = db.getPosition(), va = db.getLinearVelocity(), vb = o.part.body.getLinearVelocityFromWorldPoint(dp), rs = Math.hypot(vb.x - va.x, vb.y - va.y);
          if (rs > 1.2) { damageDrone(S, u.drone, Math.min(60, rs * 2.6 * Math.max(0.5, o.part.sharp)), o.part.robot, dp.x, dp.y); db.applyLinearImpulse(V((vb.x - va.x) * db.getMass() * 0.8, (vb.y - va.y) * db.getMass() * 0.8), dp, true); S.fx.push({ type: 'spark', x: dp.x, y: dp.y, power: 20 }); }
        }
        if (u.part && u.part.attached && u.part.key === 'vdisc' && o.part && o.part.attached && o.part.robot !== u.part.robot) vertKick(S, u.part.robot, o.part);
        if (u.part && u.part.attached && u.part.key === 'drum' && o.part && o.part.attached && o.part.robot !== u.part.robot) drumKick(S, u.part.robot, o.part);
      }
    }
    S.beginQ.length = 0;
  }
  function discHit(S, u, o, fu, fo) {
    const d = u.disc; if (d.dead) return;
    const v = fu.getBody().getLinearVelocity(), sp = Math.hypot(v.x, v.y);
    if (o.drone && o.drone.alive && o.drone.owner !== d.owner) { const p = fu.getBody().getPosition(); damageDrone(S, o.drone, 9 * d.power, d.owner, p.x, p.y); d.hits++; d.power *= 0.6; S.fx.push({ type: 'spark', x: p.x, y: p.y, power: 18 }); }
    if (o.part && o.part.attached && o.part.robot !== d.owner) {
      const p = fu.getBody().getPosition(), lp = o.part.body.getLocalPoint(p);
      hit(S, o.part, 9 * d.power * Math.min(1.3, sp / 12), { src: d.owner, cause: 'saw', lp: [lp.x, lp.y], blp: o.part.body === o.part.robot.body ? [lp.x, lp.y] : null, x: p.x, y: p.y, pen: 0.9 });
      d.hits++; S.fx.push({ type: 'spark', x: p.x, y: p.y, power: 18 });
    }
    d.power *= 0.75;
    if (d.hits >= 3 || d.power < 0.3) d.dead = true;
  }
  function punchHit(S, R, target) {
    R.punching = 0; if (R.gjoint) R.gjoint.setMotorSpeed(-3);
    const T = target.robot, gb = R.tool.body, fwd = R.body.getWorldVector(V(1, 0)), q = gb.getPosition();
    const m = clamp(R.body.getMass() / T.body.getMass(), 0.6, 1.6), imp = 110 * m * ARC.knock * (R.rage > 0 ? 1.3 : 1);
    knock(T, fwd.x * imp, fwd.y * imp, q); T.body.applyAngularImpulse((S.rng() - 0.5) * 25, true);
    launch(S, T, 0.28 + 0.15 * m, R); T.flipChance = Math.min(T.flipChance || 0, 0.15);
    const lp = target.body.getLocalPoint(q);
    hit(S, target, 22, { src: R, cause: 'glove', lp: [lp.x, lp.y], blp: target.body === T.body ? [lp.x, lp.y] : null, x: q.x, y: q.y, dir: [fwd.x, fwd.y], pen: 0.9 });
    S.fx.push({ type: 'punch', x: q.x, y: q.y, power: 30 });
  }
  // vertical disc: hits from below, throws the victim high and flips it; the kick bounces the vert back too
  function vertKick(S, R, target) {
    if (!weaponOk(R) || R.vE < 0.35 || R.cool > 0) return;
    const T = target.robot, e = R.vE, b = R.body, fwd = b.getWorldVector(V(1, 0)), mRatio = clamp(b.getMass() / T.body.getMass(), 0.5, 1.6);
    const dk = target.key === 'wedge' || target.key === 'flipper' || target.key === 'lifter' ? 0.6 : 1; // low plates get under the disc
    const imp = 55 * e * mRatio * dk;
    if (R.foThrow) { // T71b: the disc has tipped over: it throws the robot sideways and spins it, and twists Vertigo the other way; no lift
      const Fv = FLYOFF.Vertigo, sd = R.foThrow, lat = b.getWorldVector(V(0, sd)), kx = lat.x * Fv.side + fwd.x * Fv.fwd, ky = lat.y * Fv.side + fwd.y * Fv.fwd;
      knock(T, kx * imp, ky * imp); T.body.applyAngularImpulse(sd * Fv.spin * e * clamp(T.body.getMass() / 100, 0.5, 1.5), true); launch(S, T, 0.08 * dk, R); T.flipChance = Math.min(T.flipChance || 0, 0.05);
      b.applyLinearImpulse(V(-kx * imp * 0.45, -ky * imp * 0.45), b.getWorldCenter(), true); b.applyAngularImpulse(-sd * 6 * e, true);
      const p = target.body.getWorldCenter(), lp = target.body.getLocalPoint(p);
      hit(S, target, 36 * e * dk, { src: R, cause: 'vdisc', lp: [lp.x, lp.y], blp: target.body === T.body ? [lp.x, lp.y] : null, x: p.x, y: p.y, dir: [kx, ky], pen: 1.3 });
      R.vE -= 0.85; R.cool = 0.3; S.fx.push({ type: 'spark', x: p.x, y: p.y, power: 55 }); foEv(R, 'swipe'); if (e > 0.6) callout(S, 'SIDESWIPE!', p.x, p.y, true);
      return;
    }
    knock(T, fwd.x * imp, fwd.y * imp); T.body.applyAngularImpulse((S.rng() - 0.5) * 40 * e, true);
    launch(S, T, (0.3 + 0.5 * e * mRatio) * dk, R); T.flipChance = Math.max(T.flipChance || 0, 0.35 + 0.4 * e);
    b.applyLinearImpulse(V(-fwd.x * imp * 0.6, -fwd.y * imp * 0.6), b.getWorldCenter(), true); launch(S, R, 0.1 + 0.15 * e, null);
    const p = target.body.getWorldCenter(), lp = target.body.getLocalPoint(p);
    hit(S, target, 36 * e * dk, { src: R, cause: 'vdisc', lp: [lp.x, lp.y], blp: target.body === T.body ? [lp.x, lp.y] : null, x: p.x, y: p.y, dir: [fwd.x, fwd.y], pen: 1.3 });
    R.vE -= 0.85; R.cool = 0.3;
    S.fx.push({ type: 'spark', x: p.x, y: p.y, power: 55 });
    if (e > 0.7) callout(S, 'SKY HIGH!', p.x, p.y, true);
  }
  function drumKick(S, R, target) {
    if (!weaponOk(R) || R.drumE < 0.3 || R.cool > 0) return;
    const T = target.robot, e = R.drumE, b = R.body, fwd = b.getWorldVector(V(1, 0));
    const mRatio = clamp(R.body.getMass() / T.body.getMass(), 0.5, 1.6);
    // a low plate (flipper, wedge) deflects the drum: the drum rides up instead of kicking
    let dk = 1;
    if (target.key === 'flipper' || target.key === 'wedge') { dk = 0.5; b.applyLinearImpulse(V(-fwd.x * 20 * e, -fwd.y * 20 * e), b.getWorldCenter(), true); launch(S, R, 0.15 + 0.15 * e, T); }
    const imp = 70 * e * mRatio * dk;
    knock(T, fwd.x * imp, fwd.y * imp);
    T.body.applyAngularImpulse((S.rng() - 0.5) * 30 * e, true);
    b.applyLinearImpulse(V(-fwd.x * imp * 0.45, -fwd.y * imp * 0.45), b.getWorldCenter(), true);
    launch(S, T, (0.2 + 0.36 * e * mRatio) * dk, R);
    const p = target.body.getWorldCenter(), lp = target.body.getLocalPoint(p);
    hit(S, target, 30 * e, { src: R, cause: 'drum', lp: [lp.x, lp.y], blp: target.body === T.body ? [lp.x, lp.y] : null, x: p.x, y: p.y, dir: [fwd.x, fwd.y], pen: 1 });
    R.drumE -= 0.75; R.cool = 0.25;
    S.fx.push({ type: 'spark', x: p.x, y: p.y, power: 40 });
  }
  function launch(S, T, air, by) {
    if (by) T.thrownBy = by;
    if (T.airborne > 0) { T.airborne = Math.max(T.airborne, air); T.airMax = Math.max(T.airMax, air); return; }
    T.airborne = air; T.airMax = air; T.flipChance = clamp(air * 0.65, 0.1, 0.6);
  }

  // ---------- floor point query ----------
  function partsAt(S, x, y, r, notRobot) {
    const out = [];
    S.world.queryAABB(pl.AABB(V(x - r, y - r), V(x + r, y + r)), fx => {
      const u = fx.getUserData(); if (!u || !u.part || !u.part.attached || u.part.robot === notRobot) return true;
      if (r <= 0.02 ? fx.testPoint(V(x, y)) : true) out.push(u.part);
      return true;
    });
    return out;
  }
  function topPartAt(S, x, y, notRobot) { // what an overhead hit lands on
    let best = null;
    S.world.queryAABB(pl.AABB(V(x - 0.01, y - 0.01), V(x + 0.01, y + 0.01)), fx => {
      const u = fx.getUserData(); if (!u || !u.part || !u.part.attached || u.part.robot === notRobot) return true;
      if (fx.testPoint(V(x, y)) && (!best || u.part.z > best.z || (u.part.kind === 'armour' && best.kind !== 'chassis'))) best = u.part;
      return true;
    });
    return best;
  }

  // ---------- driving ----------
  function drive(S, R) {
    const b = R.body, m = b.getMass(), fwd = b.getWorldVector(V(1, 0)), right = b.getWorldVector(V(0, 1));
    let ground = R.airborne > 0 ? 0 : R.lifted > 0 ? 0.25 : 1;
    const onBack = R.flipped && !R.W.invert && !R.W.invertDrive; // lying on its back, wheels spin in the air
    const n = R.slots.length, load = m * G / n;
    const pw = R.alive ? power(R) : 0, mot = MOTORS[R.spec.motor];
    const dk = R.spec.drive, trk = dk === 'tracks', omni = dk === 'omni', legs = dk === 'legs';
    if (R.magGrip > 0) { R.magGrip -= DT; ground *= 0.6; } // level 4: an electromagnet drags the wheels
    // tuning chip nimbleness (Kev, 9 Nov): a chipped light frame (level <= chipNim.maxLv) gets more push, top speed and a sharper turn
    const nim = R.spec.chip && (R.spec.lv || 0) <= ARC.chipNim.maxLv ? ARC.chipNim : null;
    const Fw = (nim ? nim.f : 1) * R.C.force * mot.f * (R.wedgeBoost || 1) * (n === 4 ? 1.25 : 1) * (trk ? 1.45 : 1) * (legs ? 1.35 : 1) / n * (R.nitro > 0 ? 1.6 : 1) * (R.rage > 0 ? 1.2 : 1) * (R.boostK || 1) * (R.underT > 0 ? CXK.underPush : 1);
    let vmax = R.C.vmax * Math.sqrt(R.massStart / m) ** 0.5 * (R.nitro > 0 ? 1.5 : 1) * (trk ? 0.84 : dk === 'boost' ? 1.08 : omni ? 0.95 : legs ? 0.8 : 1) * (R.boostK > 1 ? 1.15 : 1) * (nim ? nim.v : 1);
    if (R.foLegs) vmax *= FLYOFF.Tarantula.slow[Math.min(3, R.foLegs)]; // T69: legs lost: limps, circles, drags
    // oil: robots in a puddle lose most of their grip and start to spin
    let oiled = false;
    if (S.oils.length && R.airborne <= 0) { const pp = b.getPosition(); for (const o of S.oils) if (Math.hypot(pp.x - o.x, pp.y - o.y) < o.r + 0.1) { oiled = true; break; } }
    if (S.arena.ice && !legs) ground *= trk && S.arena.iceTracks ? S.arena.iceTracks : S.arena.ice;   // the ice rink: wheels slide most, studded tracks less, legs keep their footing
    if (oiled && !legs) { ground *= 0.22; if (S.step % 20 === 0) b.applyAngularImpulse((S.rng() - 0.5) * 18, true); R.oiled = 0.3; }
    // thruster dash
    if (R.dashT > 0) { R.dashT -= DT; if (R.thruster && R.thruster.hp > 0 && R.alive) { b.applyForce(V(fwd.x * m * 9, fwd.y * m * 9), b.getWorldCenter(), true); vmax *= 1.6; R.thruster.heat += 30 * DT; } }
    if (R.dashCd > 0) R.dashCd -= DT;
    if (R.ctl.dash && dk === 'boost' && R.dashCd <= 0 && R.thruster && R.thruster.hp > 0 && R.alive && ground > 0) { R.dashT = 0.6; R.dashCd = 4.5; S.fx.push({ type: 'dash', robot: R.id }); }
    // omni wheels: push sideways too
    if ((omni || legs) && R.alive && ground > 0 && R.ctl.S && !onBack && pw > 0) {
      const live = R.slots.filter(s => alivePart(s.wheel) && s.motor.hp > 0).length / n;
      const vlc = b.getLinearVelocity(), vls = vlc.x * right.x + vlc.y * right.y, Fs = R.C.force * mot.f * ARC.omni * live * pw * R.ctl.S * clamp(1 - vls * Math.sign(R.ctl.S) / (vmax * 0.8), 0, 1);
      b.applyForce(V(right.x * Fs, right.y * Fs), b.getWorldCenter(), true);
    }
    // contact experiments: tyres that broke loose (slide), wheels held off the floor by a nose underneath (prop)
    let sideK = 1, fwdK = 1; const prop = R.prop || null;
    if (R.slideT > 0) {
      const w = Math.abs(b.getAngularVelocity()), vc = b.getLinearVelocity(), vls = Math.abs(vc.x * right.x + vc.y * right.y);
      R.slideT -= DT; R.slideYaw += w * DT;
      if (R.slideT < 0.1 && (vls > 1 || w > 4) && R.slideHold < 1.2) { R.slideT = 0.1; R.slideHold += DT; } // still going round: the tyres have not caught yet
      if (ground > 0) { sideK = CXK.slideMu; fwdK = CXK.slideGrip; }
      if (!R.spunOut && R.slideYaw > CXK.spinOut && R.alive) { R.spunOut = true; const q = b.getPosition(); cxCount(S, R, 'spin'); callout(S, 'SPUN OUT!', q.x, q.y, R.slideYaw > 3); say(S, `${R.name} spins out` + (R.slideBy ? ` after ${R.slideBy.name}'s hit` : ''), R.slideBy ? R.slideBy.id : R.id); }
    }
    for (const s of R.slots) {
      const p = b.getWorldPoint(V(s.lp[0], s.lp[1])), v = b.getLinearVelocityFromWorldPoint(p);
      const vf = v.x * fwd.x + v.y * fwd.y, vl = v.x * right.x + v.y * right.y;
      const mo = s.motor;
      if (prop && s.lp[0] * prop.lx + s.lp[1] * prop.ly > -0.02) { s.slip = 1; s.up = true; s.spin += (R.alive ? (s.side < 0 ? R.ctl.L : R.ctl.R) : 0) * vmax * DT / 0.07; continue; } else if (s.up) s.up = false;
      if (alivePart(s.wheel) && !onBack) {
        const bent = s.wheel.state === 'bent';
        const mu = (bent ? 0.6 : 1) * ground * (trk ? 1.6 : 1), muSide = (omni ? mu * 0.12 : legs ? mu * 0.5 : mu) * sideK;
        let thr = s.side < 0 ? R.ctl.L : R.ctl.R;
        if (nim && nim.turn !== 1) { const avg = (R.ctl.L + R.ctl.R) / 2; thr = clamp(avg + (thr - avg) * nim.turn, -1, 1); }   // sharper turns
        if (!R.alive) thr = 0;
        if (mo.stuck > 0 && mo.hp > 0) thr = mo.stuckDir;
        if (s.rub && !(s.rubBy && s.rubBy.attached)) s.rub = 0; // the plate it rubbed on is gone
        let mf = mo.hp > 0 ? (mo.hp / mo.maxHp < 0.35 ? 0.55 : 1) : 0;
        if (s.rub) mf *= 1 - WEAR.rubK * s.rub;
        if (mo.heat > 85) mf *= 0.4;
        let F = thr * Fw * mf * pw * clamp(1 - (vf * Math.sign(thr)) / vmax, 0, 1);
        if (bent) F *= 1 + 0.6 * Math.sin(s.spin * 1.0);
        if (s.tangled > 0) { s.tangled -= DT; F *= trk ? 0.45 : 0.1; } // a bola wrapped round it (tracks shrug a cord off better)
        if (legs) F *= 0.75 + 0.5 * Math.max(0, Math.sin(s.spin * 0.7 + (s.tri ? Math.PI : 0))); // tripod gait
        if (R.foLegs) F *= 0.55 + 0.45 * Math.abs(Math.sin(s.spin * 0.35)); // T69: a leg gone: the gait limps
        const tmax = mu * load * 1.15 * fwdK;
        s.slip = Math.abs(F) > tmax ? 1 : 0;
        F = clamp(F, -tmax, tmax);
        if (F && ground > 0) b.applyForce(V(fwd.x * F, fwd.y * F), p, true);
        // wheel spin for the drawing: ground speed, or flat out when it slips or is in the air
        const spinV = ground > 0 && !s.slip ? vf : thr * vmax * mf * pw;
        s.spin += spinV * DT / 0.07;
        if (mo.hp > 0) mo.heat += Math.abs(thr) * mf * (1 - Math.min(1, Math.abs(vf) / vmax)) * 3 * mot.heat * DT;
        // side grip + rolling resistance / motor brake
        if (ground > 0) {
          const me = m / n, jl = clamp(-vl * me, -muSide * load * DT, muSide * load * DT);
          b.applyLinearImpulse(V(right.x * jl, right.y * jl), p, true);
          const brake = thr === 0 && mo.hp > 0 && R.alive ? 0.12 : R.freewheel ? 0.004 : 0.012; // freewheel: a Pendulum on its cable (clutch out above top speed)
          const jr = clamp(-vf * me * (brake + (s.rub ? 0.1 * s.rub * (WEAR.rubK / 0.45) : 0)), -mu * load * DT, mu * load * DT);
          if (s.rub && Math.abs(vf) > 0.4 && S.step % 5 === 0) S.fx.push({ type: 'spark', x: p.x, y: p.y, power: 6 + 8 * s.rub, small: true });
          b.applyLinearImpulse(V(fwd.x * jr, fwd.y * jr), p, true);
        }
      } else if (ground > 0) { // missing wheel: that corner scrapes the floor
        const mu = 0.5, me = m / n, mx = mu * load * DT;
        let jx = -v.x * me, jy = -v.y * me; const L = Math.hypot(jx, jy); if (L > mx) { jx *= mx / L; jy *= mx / L; }
        b.applyLinearImpulse(V(jx, jy), p, true);
        if (Math.hypot(v.x, v.y) > 0.6 && S.step % 4 === 0) S.fx.push({ type: 'scrape', x: p.x, y: p.y });
      }
      if (ground > 0 && alivePart(s.wheel) && ((Math.abs(vl) > 0.9 && !omni) || s.slip) && S.step % 2 === 0) S.fx.push({ type: 'skid', x: p.x, y: p.y, a: b.getAngle(), id: R.id });
    }
  }

  const CHIP_GLITCH = [0, 0, 0.15, 0.3, 0.45];
  const CHIP_K = { matador: 3, pester: 2.4, bait: 3, baitStun: 2.5 };   // pay-offs: counter-strike damage, side/back damage, stun after a crash   // by level: chance per 4 s that the chip overloads (a 1 s glitch)
  function chipThink(S, R) {
    const E = R.enemy, b = R.body, p = b.getPosition(), ep = E.body.getPosition(), ev = E.body.getLinearVelocity();
    const dx = ep.x - p.x, dy = ep.y - p.y, dist = Math.hypot(dx, dy) || 0.001, ux = dx / dist, uy = dy / dist;
    const w = R.spec.weapon, melee = !(R.W.gun || w === 'laser' || w === 'saw' || w === 'mortar' || w === 'flame' || w === 'rocket' || w === 'harpoon');
    const ef = E.body.getWorldVector(V(1, 0)), rel = wrap(Math.atan2(p.y - ep.y, p.x - ep.x) - E.body.getAngle()), rel2 = Math.abs(rel);
    const charge = (ev.x * -ux + ev.y * -uy);   // enemy speed towards me
    const reach = E.hl + R.hl + 0.25;
    // overload on heavier frames
    R.chipT = (R.chipT || 0) + DT;
    if (R.chipT >= 4) { R.chipT = 0; const g = CHIP_GLITCH[Math.min(4, Math.max(0, R.spec.lv || 0))]; if (g && S.rng() < g) { R.glitch = Math.max(R.glitch || 0, 1); say(S, `${R.name}: tuning chip overloads (not made for this frame)`, R.id, true); callout(S, 'CHIP GLITCH!', p.x, p.y, false); } }
    for (const k of ['cDodge', 'cStrike', 'cCd', 'cBack', 'baitCd']) if (R[k] > 0) R[k] -= DT;
    const side = (sd) => [-uy * sd, ux * sd];
    const chip = R.spec.chip, front = rel2 < 1.1;   // front: I'm in front of its weapon
    const back = () => [ep.x - ef.x * E.hl * 0.8, ep.y - ef.y * E.hl * 0.8];
    // light touch (v2): the robot drives as it always does; the chip only takes over for a dodge, the punish after it, and a fade-out
    R.chipGo = null;
    if (R.cDodge > 0) { R.chipGo = [p.x + R.cDir[0] * 1.8, p.y + R.cDir[1] * 1.8, 1]; return; }
    if (R.cNext) { R.cNext = 0; R.cStrike = melee ? 0.9 : 0; }
    if (R.cStrike > 0) { const q = back(); R.chipGo = [q[0], q[1], 1]; return; }
    if (R.cBack > 0) { R.chipGo = [p.x - ux * 1.4 + R.cDir2[0], p.y - uy * 1.4 + R.cDir2[1], 1]; return; }
    const cs = R.chipStats || (R.chipStats = { dodge: 0, crash: 0, drift: 0, fade: 0 });
    const dodge = (t) => { cs.dodge++; const sd = rel >= 0 ? 1 : -1; R.cDir = side(sd); R.cDodge = t; R.cCd = 1.6; R.cNext = 1; R.chipGo = [p.x + R.cDir[0] * 1.8, p.y + R.cDir[1] * 1.8, 1]; };
    if (chip === 'matador') {   // a charge from the front: sidestep at the last moment, then hit its side
      if (front && charge > 1.1 && dist < reach + 0.9 && !(R.cCd > 0)) { dodge(0.35); callout(S, 'OLÉ!', p.x, p.y, false); }
    } else if (chip === 'bait') {   // near a wall or hazard and it charges: step aside so it crashes in; from afar, drift towards one
      const hz = nearestHazard(S, p.x, p.y), dh = Math.hypot(hz[0] - p.x, hz[1] - p.y);
      if (dh < 1.5 && front && charge > 0.9 && dist < reach + 1.0 && !(R.cCd > 0)) { dodge(0.4); callout(S, 'BAITED!', p.x, p.y, false); }
      else if (melee && dist > reach + 2.2 && dh > 1.2 && !(R.cCd > 0)) { cs.drift += DT; const hx = ep.x - hz[0], hy = ep.y - hz[1], hl = Math.hypot(hx, hy) || 1; R.chipGo = [hz[0] + hx / hl * 1.0, hz[1] + hy / hl * 1.0, 0.8]; }
      const eh = nearestHazard(S, ep.x, ep.y), ed = Math.hypot(eh[0] - ep.x, eh[1] - ep.y), espd = Math.hypot(ev.x, ev.y);
      const crashed = (E.lastWall && S.t - E.lastWall < 0.3) || (ed < E.hl + 0.9 && espd > 0.3);   // it hit the wall, or ended up right against it or a hazard
      if (crashed && R.cCd > 0.4 && !(R.baitCd > 0)) {   // ...just after my sidestep: dazed, then punish
        R.baitCd = 2; cs.crash++; E.stun = Math.max(E.stun || 0, CHIP_K.baitStun); callout(S, 'CRASH!', ep.x, ep.y, true); if (melee) R.cStrike = 1.0; }
    } else if (chip === 'pester') {   // after a hit, fade out sideways; never drive into the front of a dangerous weapon
      if (melee && R.lastHit && S.t - R.lastHit < 0.05 && dist < reach + 0.6) { R.cBack = 0.5; R.cDir2 = side(R.orbit); cs.fade++; return; }
      if (melee && front && frontTool(E.spec.weapon) && dist < reach + 0.7 && dist > reach - 0.1 && !(E.stun > 0)) { const cur = Math.atan2(p.y - ep.y, p.x - ep.x) + R.orbit * 0.9, gr = reach + 0.4; R.chipGo = [ep.x + Math.cos(cur) * gr, ep.y + Math.sin(cur) * gr, 1]; }
    }
  }
  // ---------- AI ----------
  function think(S, R) {
    const b = R.body, p = b.getPosition(), a = b.getAngle(), E = R.enemy;
    R.ctl.S = 0; R.ctl.dash = false;
    if (!R.alive) { R.ctl.L = R.ctl.R = 0; return; }
    if (R.stun > 0) { R.ctl.L = R.ctl.R = 0; return; }
    let ep = E.body.getPosition(), ev = E.body.getLinearVelocity();
    if (R.wp && R.wp.t > 0) { R.wp.t -= DT; ep = V(R.wp.x, R.wp.y); ev = V(0, 0); if (Math.hypot(ep.x - p.x, ep.y - p.y) < 0.35) R.wp.t = 0; } // live card: Pilot Waypoint
    // the enemy is hidden in its own smoke: aim at a guess
    if (!R.spotting && S.smokes.some(c => (c.owner === E || c.any) && Math.hypot(ep.x - c.x, ep.y - c.y) < c.r)) { if (!R.fog || S.step % 60 === 0) R.fog = [(S.rng() - 0.5) * 1.6, (S.rng() - 0.5) * 1.6]; ep = V(ep.x + R.fog[0], ep.y + R.fog[1]); ev = V(0, 0); }
    const dx = ep.x - p.x, dy = ep.y - p.y, dist = Math.hypot(dx, dy) || 0.001;
    const w = R.spec.weapon, W = R.W;
    const lead = R.proc === 'rammer' ? 0.5 : 0.25, melee = !(W.gun || w === 'laser' || w === 'saw' || w === 'mortar' || w === 'flame' || w === 'rocket' || w === 'harpoon');
    let tx = ep.x + ev.x * lead, ty = ep.y + ev.y * lead, speed = 1, face = true;
    const ok = weaponOk(R);
    const orbitPt = (r0) => { const ang = Math.atan2(p.y - ep.y, p.x - ep.x) + 0.55 * R.orbit; return [ep.x + Math.cos(ang) * r0, ep.y + Math.sin(ang) * r0]; };
    if (!E.alive) { speed = 0; }
    else if (R.tether) { // harpooned: drive round in a circle so the victim swings out into the walls
      const ang2 = Math.atan2(ep.y - p.y, ep.x - p.x) + R.orbit * 1.9; tx = p.x + Math.cos(ang2) * 2; ty = p.y + Math.sin(ang2) * 2; speed = 1;
    }
    else if (W.gun || w === 'laser' || w === 'saw' || w === 'mortar' || w === 'flame' || w === 'rocket' || w === 'harpoon') {
      const r0 = (w === 'flame' ? 0.9 : w === 'mortar' ? 3.4 : w === 'laser' ? 2.8 : w === 'rocket' ? 3.0 : w === 'harpoon' ? 2.4 : 2.6) * (R.proc === 'kiter' && w !== 'flame' ? 1.12 : 1) + (w !== 'flame' && (E.spec.weapon === 'flame' || E.spec.weapon === 'spinner') ? 0.6 : 0); // gunners keep well clear of flamethrowers and spinners
      if (!ok) { [tx, ty] = [ep.x, ep.y]; } // nothing left but ramming
      else if (R.proc === 'kiter' && dist < r0 * 0.78) { tx = p.x - dx / dist * 2; ty = p.y - dy / dist * 2; R.kiting = 0.2; } // danger zone: back straight off
      else { [tx, ty] = orbitPt(r0); if (Math.abs(dist - r0) < 0.6) speed = 0.6; }
      if (S.step % 360 === (R.id * 180) % 360) R.orbit = S.rng() < 0.3 ? -R.orbit : R.orbit;
    } else if (w === 'spinner' || w === 'flail' || w === 'shell') {
      const spun = R.bladeW / R.bladeMax;
      if (ok && spun < 0.65 && dist < 2.6) { [tx, ty] = orbitPt(2.4); }
    } else if (w === 'wedge' || (w === 'crusher' && R.grab) || (w === 'clapper' && R.clampT > 0) || (w === 'lifter' && R.carry)) {
      // push the victim towards the closest hazard (pit, saw, or the wall)
      const hz = nearestHazard(S, ep.x, ep.y);
      const hx = hz[0] - ep.x, hy = hz[1] - ep.y, hl = Math.hypot(hx, hy) || 1;
      if (dist < 1.4) { tx = ep.x + hx / hl * 1.2; ty = ep.y + hy / hl * 1.2; }
      if ((w === 'crusher' && R.grab) || (w === 'clapper' && R.clampT > 0) || (w === 'lifter' && R.carry)) { tx = p.x + hx / hl * 2; ty = p.y + hy / hl * 2; }
    }
    if (L4W[w] && L4W[w].think) { const o4 = L4W[w].think(S, R, { E, ep, ev, dist, dx, dy, ok }); if (o4) { tx = o4.tx; ty = o4.ty; if (o4.speed != null) speed = o4.speed; } }
    if (R.foWhip && ok && E.alive) { const rr = 0.4 + FLYOFF.Mauler.whipL + E.hl * 0.5; if (dist < rr + 1.2) { [tx, ty] = orbitPt(rr); speed = 1; if (dist < rr - 0.2) R.kiting = 0.2; } } // T71b: Mauler's whip: hang back at whip range and lash
    if (R.foOne && ok && E.alive && dist < 2.6) { const lat = b.getWorldVector(V(0, 1)), k = R.hw * FLYOFF.Mincer.crab * R.foOne; tx -= lat.x * k; ty -= lat.y * k; } // T71a: one grinder left: come in crabwise, the good grinder first
    // kiter chip on a melee robot: hit and run
    if (R.kiteCd > 0) R.kiteCd -= DT;
    if (R.proc === 'kiter' && melee && E.alive && ok) {
      if (S.t - (R.lastHit || -9) < 0.05 && !(R.kiteCd > 0) && dist < R.hl + E.hl + 0.8) { R.kite = 1.0; R.kiteCd = 2.4; }
      if (R.kite > 0) { R.kite -= DT; tx = p.x - dx / dist * 2 + (-dy / dist) * R.orbit; ty = p.y - dy / dist * 2 + (dx / dist) * R.orbit; R.kiting = 0.2; }
    }
    if (R.kiting > 0) R.kiting -= DT;
    // zigzag chip: weave in on sharp diagonals, juke incoming shots
    if (R.proc === 'zigzag' && E.alive) {
      R.weaveT -= DT; if (R.weaveT <= 0) { R.weave = -R.weave; R.weaveT = 0.35 + S.rng() * 0.25; }
      const gx = tx - p.x, gy = ty - p.y, gl = Math.hypot(gx, gy);
      if (gl > 1.1 && dist > R.hl + E.hl + 0.5) { const wa = R.weave * 0.62, c = Math.cos(wa), sn = Math.sin(wa); tx = p.x + gx * c - gy * sn; ty = p.y + gx * sn + gy * c; }
      if (!(R.jukeCd > 0)) { for (const pr of S.projs) { if (pr.owner === R) continue; const rx = p.x - pr.x, ry = p.y - pr.y, rl = Math.hypot(rx, ry), ps = Math.hypot(pr.vx, pr.vy) || 1; if (rl < 1.1 && (rx * pr.vx + ry * pr.vy) / (rl * ps) > 0.8) { const sd = (rx * pr.vy - ry * pr.vx) > 0 ? 1 : -1; R.juke = 0.35; R.jukeDir = [pr.vy / ps * sd, -pr.vx / ps * sd]; R.jukeCd = 0.6; break; } } }
      if (R.jukeCd > 0) R.jukeCd -= DT;
      if (R.juke > 0) { R.juke -= DT; tx = p.x + R.jukeDir[0] * 1.5; ty = p.y + R.jukeDir[1] * 1.5; speed = 1; }
    }
    // flanker chip: circle round the enemy's front and strike its side or back.
    // It circles against the enemy's turn (cuts behind it), and if it can't get round in 2.5 s it commits and charges in anyway.
    if (R.proc === 'flanker' && E.alive && ok && !(R.kite > 0)) {
      const ea = E.body.getAngle(), rel = wrap(Math.atan2(p.y - ep.y, p.x - ep.x) - ea), rel2 = Math.abs(rel), ew = E.body.getAngularVelocity();
      const danger = frontTool(E.spec.weapon), arc = danger ? 1.3 : 0.9, rr = E.hl + R.hl + 0.55;
      const ev2 = E.body.getLinearVelocity(), charge = (ev2.x * (p.x - ep.x) + ev2.y * (p.y - ep.y)) / dist; // enemy speed towards me
      if (R.dodge > 0) { R.dodge -= DT; tx = p.x + R.dodgeDir[0] * 1.6; ty = p.y + R.dodgeDir[1] * 1.6; speed = 1; }
      else if (R.commit > 0) { R.commit -= DT; tx = ep.x; ty = ep.y; speed = 1; }
      else if (rel2 < arc && charge > 1.3 && dist < 1.9 && !(R.dodgeCd > 0)) { // it charges at me: sidestep at the last moment, it overshoots and shows its side
        const sd = R.flankSide || (rel >= 0 ? 1 : -1), ux2 = (p.x - ep.x) / dist, uy2 = (p.y - ep.y) / dist;
        R.dodge = 0.45; R.dodgeCd = 2.2; R.dodgeDir = [-uy2 * sd, ux2 * sd]; tx = p.x + R.dodgeDir[0] * 1.6; ty = p.y + R.dodgeDir[1] * 1.6; speed = 1; callout(S, 'SIDESTEP!', p.x, p.y, false);
      }
      else if (rel2 < arc && dist < 3.4) {
        if (R.flankSide == null || S.step % 60 === 0) R.flankSide = Math.abs(ew) > 0.6 ? -Math.sign(ew) : (rel >= 0 ? 1 : -1);
        R.flankT = (R.flankT || 0) + DT;
        if (R.flankT > 3 && dist < 2) { R.flankT = 0; R.commit = 1.2; R.flankSide = -R.flankSide; }
        const cur = Math.atan2(p.y - ep.y, p.x - ep.x), goal = cur + R.flankSide * 1.3, gr = melee ? Math.max(rr, Math.min(dist - 0.15, rr + 0.5)) : Math.max(2.2, dist);
        tx = ep.x + Math.cos(goal) * gr; ty = ep.y + Math.sin(goal) * gr; speed = 1; R.flanking = 0.3;
      } else { R.flankT = 0; if (melee) { const ef = E.body.getWorldVector(V(1, 0)); tx = ep.x + ev.x * 0.2 - ef.x * E.hl * 0.6; ty = ep.y + ev.y * 0.2 - ef.y * E.hl * 0.6; speed = 1; R.flanking = 0.3; } } // aim at its rear quarter so it can't turn its weapon round in time
    }
    if (R.flanking > 0) R.flanking -= DT; if (R.dodgeCd > 0) R.dodgeCd -= DT;
    // ---------- tuning chips (Kev, 9 Nov): routines worked out for light robots to beat heavier ones (spec.chip) ----------
    // matador: wait at a distance in front of its weapon, sidestep its charge, then hit its side or back
    // bait: stand with your back to the nearest wall or hazard, sidestep at the last moment so it crashes in, then hit it
    // pester: circle at the edge of its reach and only dart in when it is turned away
    // Not tested on heavier frames: from level 2 up the chip can overload (spec.lv; CHIP_GLITCH per 4 s, a 1 s glitch).
    if (R.spec.chip && E.alive && !R.house) chipThink(S, R);
    if (R.spec.chip && R.chipGo && E.alive) { tx = R.chipGo[0]; ty = R.chipGo[1]; speed = R.chipGo[2]; }
    // armed self-destruct: charge
    if (R.boomArm > 0 || R.berserk > 0) { tx = ep.x; ty = ep.y; speed = 1; }
    const HX = HALF - S.sq.x, HY = HALF - S.sq.y;
    // power-up crates: grab one when it is closer to you than to the enemy
    if (S.crates.length && E.alive && !R.grab) { const cr = S.crates[0], dm = Math.hypot(cr.x - p.x, cr.y - p.y), de = Math.hypot(cr.x - ep.x, cr.y - ep.y); const want = cr.type !== 'repair' || R.chassis.hp / R.chassis.maxHp < 0.7; if (want && dm < de * 0.9 && dm < 3.5 && dist > 1.3) { tx = cr.x; ty = cr.y; speed = 1; } }
    // spinners keep the bar off the walls while it spins up
    if ((w === 'spinner' || w === 'flail' || w === 'shell') && ok && R.bladeW < R.bladeMax * 0.5 && (Math.abs(p.x) > HX - 1.1 || Math.abs(p.y) > HY - 1.1) && dist > 1.2) { tx = p.x * 0.3; ty = p.y * 0.3; }
    // never aim for a point hugging the wall
    if (!(w === 'wedge' && dist < 1.4) && !R.grab) { tx = clamp(tx, -(HX - 0.85), HX - 0.85); ty = clamp(ty, -(HY - 0.85), HY - 0.85); }
    // get out from under a ceiling hammer or off a floor bumper that is about to fire
    if (S.evt && S.evt.warnPts && S.evt.t < S.evt.warn) for (const q of S.evt.warnPts) { const dq = Math.hypot(p.x - q[0], p.y - q[1]); if (dq < q[2] + R.hl + 0.25) { tx = p.x + (p.x - q[0]) / (dq || 1) * 1.5; ty = p.y + (p.y - q[1]) / (dq || 1) * 1.5; speed = 1; } }
    // keep clear of the House Robot, and run when its mallet is winding up nearby
    if (S.house && !R.house) { const o = houseAvoid(S, R, p, tx, ty); if (o) { tx = o[0]; ty = o[1]; speed = o[2]; if (o[3]) R.kiting = 0.25; if (o[3] === 'flee') { R.unstick = 0; R.escape = 0; R.stuckT = 0; } } } // backing away from it: may reverse; running from the mallet: no backing-off moves
    // keep clear of Floor Spikes (warning or up), unless shoving the enemy onto them
    if (S.spikes) for (const k of S.spikes) { const ds = Math.hypot(p.x - k.x, p.y - k.y) || 0.01; if (ds < k.r + R.hl + 0.45 && !(w === 'wedge' && dist < 1.4)) { tx = p.x + (p.x - k.x) / ds * 1.5; ty = p.y + (p.y - k.y) / ds * 1.5; speed = 1; } }
    // keep clear of floor saws that are up (unless shoving the enemy onto one)
    for (const sw of S.sawState) { const ds = Math.hypot(p.x - sw.x, p.y - sw.y); if ((sw.up || (sw.t % 4) > 3.3) && ds < sw.r + R.hl + 0.7 && !(w === 'wedge' && dist < 1.4)) { tx = p.x + (p.x - sw.x) / ds * 1.5; ty = p.y + (p.y - sw.y) / ds * 1.5; } }
    // flipped and can self-right? do it
    if (R.flipped && (w === 'flipper' || w === 'hammer') && R.wmotor && R.wmotor.hp > 0 && R.airborne <= 0) {
      R.selfRight += DT; if (R.selfRight > 0.9) { R.flipped = false; R.selfRight = 0; R.airborne = 0.3; if (w === 'flipper') R.gas = Math.max(0, R.gas - 1); say(S, `${R.name} self-rights with its ${w === 'flipper' ? 'flipper' : 'axe'}`, R.id); }
    }
    // a walker on its back kicks itself over if it still has four legs
    if (R.flipped && R.spec.drive === 'legs' && R.airborne <= 0 && R.slots.filter(s => alivePart(s.wheel) && s.motor.hp > 0).length >= 4) { R.selfRight += DT; if (R.selfRight > 1.4) { R.flipped = false; R.selfRight = 0; R.airborne = 0.3; say(S, `${R.name} kicks itself back onto its legs`, R.id); } }
    // path round the pit instead of dancing on its edge: if the straight line to the target crosses it, aim for a point beside it
    if (S.arena.pit && !R.grab) {
      const sx = tx - p.x, sy = ty - p.y, sl = Math.hypot(sx, sy) || 1, tt = clamp(-(p.x * sx + p.y * sy) / (sl * sl), 0, 1), cx = p.x + sx * tt, cy = p.y + sy * tt;
      if (Math.hypot(cx, cy) < PIT + 0.55 && Math.hypot(p.x, p.y) > PIT + 0.4) {
        const am = Math.atan2(p.y, p.x), at = Math.atan2(ty, tx), sg = wrap(at - am) >= 0 ? 1 : -1, wa = am + sg * 0.85, rr = PIT + 1.15;
        tx = Math.cos(wa) * rr; ty = Math.sin(wa) * rr; speed = 1;
      }
    }
    // stay out of the pit
    if (S.arena.pit) {
      const v = b.getLinearVelocity(), lx = p.x + v.x * 0.45 + Math.cos(a) * 0.3, ly = p.y + v.y * 0.45 + Math.sin(a) * 0.3;
      if (Math.max(Math.abs(lx), Math.abs(ly)) < PIT + 0.4 || Math.max(Math.abs(p.x), Math.abs(p.y)) < PIT + 0.55) { const away = Math.atan2(p.y, p.x); tx = p.x + Math.cos(away) * 2; ty = p.y + Math.sin(away) * 2; speed = 1; }
    }
    // stuck against a wall or in a corner: head for the middle for a moment and swap orbit direction
    const vv0 = b.getLinearVelocity(), sp0 = Math.hypot(vv0.x, vv0.y);
    if (R.escape > 0) { R.escape -= DT; tx = p.x * 0.2; ty = p.y * 0.2; speed = 1; }
    else if ((Math.abs(p.x) > HX - 0.75 || Math.abs(p.y) > HY - 0.75) && sp0 < 0.3 && !R.grab && !(dist < R.hl + E.hl + 0.9 && w === "wedge")) { R.wallT = (R.wallT || 0) + DT; if (R.wallT > 1.5) { R.escape = 1.1; R.wallT = 0; R.orbit = -R.orbit; } }
    else R.wallT = 0;
    // a player drives this robot (Draft Arena, Kev 13 Nov): head for the stick direction, the weapon still works by itself. Off (null) = the AI as always.
    const pil = R.pilot;
    if (pil) { R.escape = 0; R.unstick = 0; R.stuckT = 0; const an = pil.tank ? a : pil.d * TAU / 32; tx = p.x + Math.cos(an) * 2; ty = p.y + Math.sin(an) * 2; speed = pil.tank ? 0 : pil.go ? 1 : 0; }
    let err = wrap(Math.atan2(ty - p.y, tx - p.x) - a);
    let fwdC;
    // gunners may back up instead of turning around
    let rev = false;
    if (Math.abs(err) > 2.2 && (W.gun || w === 'laser' || w === 'mortar' || w === 'saw' || w === 'rocket' || w === 'harpoon' || R.kiting > 0) && Math.hypot(tx - p.x, ty - p.y) < 2.4) { rev = true; err = wrap(err + Math.PI); }
    let turn = clamp(err * 2.2, -1, 1) * (R.spec.drive === 'boost' ? 0.72 : 1);
    fwdC = clamp(1 - Math.abs(err) / 1.1, -0.2, 1) * speed * (rev ? -1 : 1);
    // omni wheels: face the enemy and slide towards the target
    if ((R.spec.drive === 'omni' || R.spec.drive === 'legs') && ARC.omniFace && E.alive && dist < 4 && !(R.driveLock > 0) && !R.flipped) {
      const fe = wrap(Math.atan2(dy, dx) - a), gx = tx - p.x, gy = ty - p.y, gl = Math.hypot(gx, gy) || 1, k = Math.min(1, gl / 0.4) * speed;
      turn = clamp(fe * 2.2, -1, 1); fwdC = (gx * Math.cos(a) + gy * Math.sin(a)) / gl * k; R.ctl.S = (-gx * Math.sin(a) + gy * Math.cos(a)) / gl * k;
    }
    // overboost: dash when lined up
    if (R.spec.drive === 'boost' && !(R.driveLock > 0) && !rev && Math.abs(err) < 0.25 && Math.hypot(tx - p.x, ty - p.y) > 1.3 && (melee && ok && !(R.kite > 0) ? dist < 3.4 && dist > 1.0 : R.kiting > 0 || dist > 3)) R.ctl.dash = true;
    let L = fwdC + turn, Rr = fwdC - turn;
    const mx = Math.max(1, Math.abs(L), Math.abs(Rr)); L /= mx; Rr /= mx;
    // car-style driving (Kev): up = forward wherever it faces, left / right steer; standing still they turn on the spot, on the move they arc
    if (pil && pil.tank) { const f = pil.thr || 0, tn = (pil.tn || 0) * (f ? 0.55 : 0.85) * (f < 0 ? -1 : 1); L = f + tn; Rr = f - tn; const m2 = Math.max(1, Math.abs(L), Math.abs(Rr)); L /= m2; Rr /= m2; R.ctl.S = 0; R.ctl.dash = false; }
    // unstick: pushing hard but not moving -> back off and turn
    const sp = Math.hypot(b.getLinearVelocity().x, b.getLinearVelocity().y);
    // a spinner whose bar got stopped backs off to spin up again
    if (R.backCool > 0) R.backCool -= DT;
    if ((w === 'spinner' || w === 'flail' || w === 'shell') && ok && R.bladeW < R.bladeMax * 0.35 && dist < R.hl + E.hl + 1.0 && R.unstick <= 0 && !(R.backCool > 0)) { R.unstick = 0.9; R.backCool = 2.5; }
    // close in but nothing is happening (both shoving, no damage): back off and come in again
    const close = dist < R.hl + E.hl + 0.9; if (!close) R.closeSince = null; else if (R.closeSince == null) R.closeSince = S.t;
    if (E.alive && close && S.t - Math.max(R.closeSince, R.lastHit || 0, E.lastHit || 0, R.reengaged || 0) > (R.proc === 'rammer' ? 3.5 : R.proc === 'flanker' ? 1.8 : 2.5) && !(R.boomArm > 0) && !(R.berserk > 0) && R.unstick <= 0 && !R.grab && !(w === 'wedge')) { R.unstick = 0.7 + S.rng() * 0.4; R.reengaged = S.t; R.orbit = -R.orbit; }
    if (pil) { R.unstick = 0; R.stuckT = 0; }   // a driver backs off on their own
    const effort = (Math.abs(L) + Math.abs(Rr)) / 2, wv = Math.abs(b.getAngularVelocity());
    if (R.unstick > 0) { R.unstick -= DT; L = -0.9 + (R.orbit > 0 ? 0.6 : 0); Rr = -0.9 + (R.orbit > 0 ? 0 : 0.6); }
    else if (effort > 0.45 && sp < 0.15 && wv < 0.4 && !R.grab) {
      // pushing but going nowhere. Pinning the enemy is allowed for 3 s, otherwise back off after 1 s
      R.stuckT += DT;
      const pinning = dist < R.hl + E.hl + 0.6 && Math.abs(err) < 0.6;
      if (R.stuckT > (pinning ? 2 : 1)) { R.unstick = 0.6 + S.rng() * 0.5; R.stuckT = 0; R.orbit = -R.orbit; }
    } else R.stuckT = Math.max(0, R.stuckT - DT * 0.5);
    // thwack tail: spin on the spot when the enemy is in reach of the tail
    if (!pil && w === 'tail' && weaponOk(R) && E.alive && dist < R.hl + R.tailLen + E.hl + 0.8 && !(R.unstick > 0)) { const rel2 = wrap(Math.atan2(dy, dx) - a), fc = 0.45 * Math.cos(rel2) * (dist > R.hl + R.tailLen * 0.7 + E.hl ? 1 : -0.4); L = clamp(R.orbit * 0.85 + fc, -1, 1); Rr = clamp(-R.orbit * 0.85 + fc, -1, 1); R.thwack = 0.2; } // spin, and creep towards the enemy (back off when it is inside the tail)
    if (!pil && R.foSting && weaponOk(R) && E.alive && !(R.unstick > 0)) { const eb = wrap(Math.atan2(dy, dx) - a - Math.PI), tn = clamp(eb * 2.2, -1, 1), fw = -clamp(1 - Math.abs(eb) / 1.1, -0.2, 1); L = clamp(fw + tn, -1, 1); Rr = clamp(fw - tn, -1, 1); } // T71b: no tail: back into the robot, stinger first
    if (L4W[w] && L4W[w].drive && !(R.unstick > 0) && !pil) { const o4 = L4W[w].drive(S, R, { E, dist, dx, dy, ok: weaponOk(R) }); if (o4) { L = o4[0]; Rr = o4[1]; } }
    if (R.fleeT > 0) { R.fleeT -= DT; L = Rr = R.flee; R.ctl.S = 0; } // the House Robot's mallet is coming down here: full throttle straight out
    else if (R.awayT > 0) { R.awayT -= DT; let e = wrap(Math.atan2(R.away[1], R.away[0]) - a), dir = 1; if (Math.abs(e) > Math.PI / 2) { e = wrap(e + Math.PI); dir = -1; } const tn = clamp(e * 2.2, -1, 1), fw = clamp(1.2 - Math.abs(e) / 1.2, 0, 1) * dir; L = clamp(fw + tn, -1, 1); Rr = clamp(fw - tn, -1, 1); R.ctl.S = 0; } // right next to the House Robot: get out
    // a damaged radio scrambles the commands
    if (R.radio.hp / R.radio.maxHp < 0.45 && S.rng() < 0.004) R.glitch = 0.5 + S.rng();
    if (R.fried) { if (!R.wander || S.step % 240 === 0) R.wander = [S.rng() * 0.8 - 0.2, S.rng() * 0.8 - 0.2]; if (S.step % 480 < 200) [L, Rr] = R.wander; L *= 0.6; Rr *= 0.6; }
    if (R.snagged) { const tw = Math.sin(S.t * 5 + R.id * 2) * 0.6; L = -1 + tw; Rr = -1 - tw; }
    if (R.crossed > 0) [L, Rr] = [-Rr, -L];
    if (R.chipFreeze > 0) { L = 0; Rr = 0; R.ctl.S = 0; R.ctl.dash = false; }
    if (R.glitch > 0) { R.glitch -= DT; if (!R.glitchCtl || S.step % 30 === 0) R.glitchCtl = [S.rng() * 2 - 1, S.rng() * 2 - 1]; [L, Rr] = R.glitchCtl; }
    R.ctl.L = L; R.ctl.R = Rr;
  }
  function nearestHazard(S, x, y) {
    let best = null, bd = 1e9;
    const cand = [];
    if (S.arena.pit) cand.push([0, 0]);
    for (const s of S.sawState) cand.push([s.x, s.y]);
    if (S.arena.spikes) cand.push([0, -HALF], [0, HALF], [-HALF, 0], [HALF, 0]);
    // the nearest wall
    const wx = x > 0 ? HALF - S.sq.x : -(HALF - S.sq.x), wy = y > 0 ? HALF - S.sq.y : -(HALF - S.sq.y);
    cand.push(Math.abs(wx - x) < Math.abs(wy - y) ? [wx, y] : [x, wy]);
    for (const c of cand) { const d = Math.hypot(c[0] - x, c[1] - y) * (c[0] === 0 && c[1] === 0 ? 0.6 : 1); if (d < bd) { bd = d; best = c; } }
    return best;
  }

  // ---------- weapons ----------
  // ---------- modules ----------
  function integ(R) { return Math.min(R.chassis.hp / R.chassis.maxHp, R.battery.hp / R.battery.maxHp); }
  /* T49 (Kev, 21 Nov: the Repair kit card gets "something extra"; docs/robocus-repair-kit-extra.md). Study knobs, all off on main
   * (unset or 0 = today's kit, the same fights bit for bit); only the part card, never Mauler's built-in module:
   *   ARC.pk.repairBatt  (a) while the kit works, the battery takes this much less damage (1 = it can't be destroyed)   [engine hit()]
 *   ARC.pk.repairBattAny   with (a): the battery stays shielded after the kit itself is wrecked (its casing shields it)
   *   ARC.pk.repairFix   (b) the kit gets burned-out drive motors and a dead weapon motor going again, and clears jams:
   *                          a dead motor regains repairFix x the kit's internal repair rate (HP/s) and runs again at 25% HP
   *   ARC.pk.repairWear  (c) the kit straightens bends, kinks and warps and closes cracks and saw grooves: every mark shrinks
   *                          by this share a second (full rate; under fire x repairFire)
   *   ARC.pk.repairScore (d) on a time-out the judges add this x the chassis HP the kit repaired                       [judge()] */
  const kitCard = R => R.mod === 'repair' && R.spec && (R.spec.fromParts || []).includes('repair');
  function kitExtra(S, R, rk) {
    const fix = ARC.pk.repairFix, wr = ARC.pk.repairWear;
    if (fix) { const hk = pkR('repair', R) * rk * fix;
      for (const q of R.internals) { if (q.key !== 'motor' && q.key !== 'wmotor') continue;
        if (q.jam > 0) q.jam = Math.max(0, q.jam - fix * rk * DT); if (q.stuck > 0) q.stuck = Math.max(0, q.stuck - fix * rk * DT);
        if (q.hp > 0) continue;
        if (q.key === 'motor') { const s = R.slots.find(s2 => s2.motor === q); if (!s || !alivePart(s.wheel)) continue; }   // a wheel that is gone stays gone
        q.fixHp = (q.fixHp || 0) + hk * DT;
        if (q.fixHp >= q.maxHp * 0.25) { q.hp = q.fixHp; q.fixHp = 0; q.state = ''; q.heat = 0; const p = R.body.getPosition(); callout(S, 'FIXED!', p.x, p.y, false); say(S, `${R.name}: the repair kit gets the ${q.label.toLowerCase()} going again`, R.id, true); } } }
    if (wr && S.step % 60 === 0) { const k = Math.max(0, 1 - wr * rk * 0.5);   // twice a second
      for (const q of R.parts) { if (!q.attached || q.hp <= 0) continue; let shape = false, out = false;
        if (q.bends && q.bends.length) { for (const b of q.bends) b.depth *= k; q.bends = q.bends.filter(b => b.depth >= 0.002); out = true;
          if (q.bentUp && !q.bends.some(b => b.depth >= 0.03)) q.bentUp = false;
          for (const sl of R.slots) if (sl.rubBy === q) { sl.rub = 0; sl.rubBy = null; } wheelRub(S, R, q, null, true); }
        if (q.kinks && q.kinks.some(kk => Math.abs(kk.th) >= 0.002)) { for (const kk of q.kinks) { kk.th *= k; if (Math.abs(kk.th) < 0.002) kk.th = 0; } q.kinkSum = q.kinks.reduce((a, kk) => a + Math.abs(kk.th), 0); shape = 'kink'; }
        if (q.warp) { q.warp *= k; if (q.warp < 0.002) q.warp = 0; shape = shape || 'warp'; }
        if (q.grooves && q.grooves.length) { for (const g of q.grooves) g.depth *= k; q.grooves = q.grooves.filter(g => g.depth >= 0.0005); out = true; }
        if (q.cracks && q.cracks.length) { for (const c of q.cracks) { const goal = c.len * k; let guard = 50;
            while (c.len > goal && guard-- > 0) { const t = c.tips.filter(t2 => t2.pts.length > 1).sort((a, b) => b.pts.length - a.pts.length)[0]; if (!t) { c.len = 0; break; }
              const a = t.pts.pop(), b = t.pts[t.pts.length - 1]; c.len = Math.max(0, c.len - Math.hypot(a[0] - b[0], a[1] - b[1])); t.done = false; } }
          q.cracks = q.cracks.filter(c => c.len > 0.004); }
        if (shape === 'kink' && q.vBase && q.kAx) { const A = q.kAx; wRefit(R, q, kinkShape(q.vBase, A.ax, q.kinks, (A.tlo + A.thi) / 2)); out = true; }
        else if (shape === 'warp' && q.vBase && q.foldA != null) { wRefit(R, q, warpShape(q.vBase, Math.cos(q.foldA), Math.sin(q.foldA), q.warp)); out = true; }
        if (out) wRebuild(q); } }
  }
  function modules(S, R) {
    if (R.modCd > 0) R.modCd -= DT;
    if (!modOn(R)) return;
    const E = R.enemy, b = R.body, p = b.getPosition(), ep = E.body.getPosition(), dx = ep.x - p.x, dy = ep.y - p.y, dist = Math.hypot(dx, dy) || 0.001;
    const err = wrap(Math.atan2(dy, dx) - b.getAngle()), v = b.getLinearVelocity(), sp = Math.hypot(v.x, v.y), m = R.mod, f = integ(R);
    const ready = R.modCd <= 0 && E.alive && R.stun <= 0;
    const back = () => b.getWorldPoint(V(-R.hl - 0.25, 0));
    if (m === 'shield') { if (S.t - R.lastHurt > 3 && R.eSh < R.eShMax) R.eSh = Math.min(R.eShMax, R.eSh + 8 * pkR('shield', R) * DT); }
    else if (m === 'repair') {
      // Kev, 16 Nov (T5): the Repair kit part card also patches the robot up while it is being hit, at ARC.pk.repairFire of the full
      // rate (full rate after ARC.pk.repairWait s without a hit); a robot's built-in module (Mauler) keeps 1.5 s and nothing under fire
      const kit = R.spec && (R.spec.fromParts || []).includes('repair'), quiet = S.t - R.lastHurt > (kit && ARC.pk.repairWait != null ? ARC.pk.repairWait : 1.5);
      const rk = quiet ? 1 : kit ? (ARC.pk.repairFire || 0) : 0;
      R.healing = rk > 0 && f < 1;
      if (R.healing) { const c = R.chassis, hk = pkR('repair', R) * rk, c0 = c.hp; c.hp = Math.min(c.maxHp, c.hp + 4 * hk * DT); for (const q of R.internals) if (q.hp > 0) q.hp = Math.min(q.maxHp, q.hp + 1 * hk * DT); for (const q of R.parts) if (q.attached && q.hp > 0 && q !== c) q.hp = Math.min(q.maxHp, q.hp + 1.5 * hk * DT); if (R.fo && !R.fo.done && !R.fo.keep) R.fo.pool = Math.min(R.fo.max, R.fo.pool + 1.5 * hk * DT); // T73: and the piece that may fly off, like a part (one that is off stays off)
        if (kit && ARC.pk.repairScore) R.stats.healed = (R.stats.healed || 0) + (c.hp - c0); }   // T49 (d): what the kit card repairs, for the judges
      if (kit && rk > 0 && (ARC.pk.repairFix || ARC.pk.repairWear)) kitExtra(S, R, rk);   // T49 (b), (c): off on main
    }
    else if (m === 'emp' && ready && dist < 1.5) {
      E.stun = Math.max(E.stun, 1.8 * pkQ('emp', R)); R.modCd = 10; for (const dd of E.drones) { if (!dd.alive) continue; const q = dd.body.getPosition(); if (Math.hypot(q.x - p.x, q.y - p.y) < 2) dd.off = Math.max(dd.off, 2.5); } S.fx.push({ type: 'emp', x: p.x, y: p.y, robot: R.id });
      callout(S, 'EMP!', ep.x, ep.y, true); say(S, `${R.name} fires its EMP: ${E.name} is stunned`, R.id, true);
    }
    else if (m === 'grapple' && ready && dist > 1.6 && dist < 3.2 && Math.abs(err) < 0.7 && !R.grab) {
      const mE = E.body.getMass(), k = 3.2 * pk('grapple'); knock(E, -dx / dist * mE * k, -dy / dist * mE * k);
      b.applyLinearImpulse(V(dx / dist * b.getMass() * 0.8, dy / dist * b.getMass() * 0.8), b.getWorldCenter(), true);
      R.modCd = 6; S.fx.push({ type: 'grapple', robot: R.id, x: ep.x, y: ep.y }); callout(S, 'YOINK!', ep.x, ep.y, false); say(S, `${R.name} hooks ${E.name} and reels it in`, R.id);
    }
    else if (m === 'tow' && ready && dist < R.hl + E.hl + 1.6 && E.airborne <= 0) {   // Tow cable (Kev, 9 Nov): sling it into the nearest wall
      const ax = Math.abs(ep.x), ay = Math.abs(ep.y), wx = ax > ay ? Math.sign(ep.x) || 1 : 0, wy = ax > ay ? 0 : Math.sign(ep.y) || 1, mE = E.body.getMass(), k = 4.8 * pkQ('tow', R);
      knock(E, wx * mE * k, wy * mE * k); E.thrownBy = R; E.airborne = Math.max(E.airborne, 0.25); E.airMax = Math.max(E.airMax || 0, 0.2); E.stun = Math.max(E.stun, 0.5);   // airborne + thrownBy: the wall hit counts as a slam
      R.modCd = 8; S.fx.push({ type: 'grapple', robot: R.id, x: ep.x, y: ep.y }); callout(S, 'SLUNG!', ep.x, ep.y, true); say(S, `${R.name} hooks ${E.name} and slings it at the wall`, R.id);
    }
    else if (m === 'jam' && ready && dist < 3) {   // Sensor scrambler (Kev, 9 Nov): the enemy steers haywire for a moment
      E.glitch = Math.max(E.glitch || 0, 3 * pkQ('jam', R)); E.modOff = Math.max(E.modOff || 0, 3); R.modCd = 6; S.fx.push({ type: 'emp', x: p.x, y: p.y, robot: R.id }); callout(S, 'SCRAMBLED!', ep.x, ep.y, false); say(S, `${R.name} scrambles ${E.name}'s sensors`, R.id);
    }
    else if (m === 'jets' && ready && dist < R.hl + E.hl + 0.6 && R.airborne <= 0 && (R.W.gun || /^(laser|saw|mortar|rocket|harpoon)$/.test(R.spec.weapon) || Math.abs(err) > 1.2 || R.stuckT > 0.5 || E.grab === R)) {
      let a = Math.atan2(-dy, -dx) + (S.rng() < 0.5 ? 0.6 : -0.6); const cx = -p.x, cy = -p.y; if (Math.cos(a) * cx + Math.sin(a) * cy < -1.5) a += Math.PI * 0.5;
      if (E.grab === R) { E.grab = null; }
      b.setLinearVelocity(V(Math.cos(a) * 5.2, Math.sin(a) * 5.2)); R.airborne = 0.42; R.airMax = 0.3; R.flipChance = 0;
      R.modCd = 5; S.fx.push({ type: 'jets', x: p.x, y: p.y }); callout(S, 'JUMP JETS!', p.x, p.y, false); say(S, `${R.name} jumps clear on its jets`, R.id);
    }
    else if (m === 'oil' && R.modCd <= 0 && sp > 0.8 && R.airborne <= 0) {
      const mine = S.oils.filter(o => o.owner === R); if (mine.length >= 4) mine[0].life = 0;
      const q = back(); S.oils.push({ x: q.x, y: q.y, r: 0.36, life: 7, owner: R }); R.modCd = 2.2;
    }
    else if (m === 'mines' && R.modCd <= 0 && sp > 0.6 && R.airborne <= 0) {
      const mine = S.mines.filter(o => o.owner === R); if (mine.length >= 3) mine[0].dead = true;
      const q = back(); S.mines.push({ x: q.x, y: q.y, owner: R, arm: 1.0 }); R.modCd = 3;
    }
    else if (m === 'boom') {
      if (!R.boomUsed && f < 0.3 && E.alive) { R.boomUsed = true; R.boomArm = 4; callout(S, 'SELF-DESTRUCT!', p.x, p.y, true); say(S, `${R.name} arms its self-destruct core and charges!`, R.id, true); }
      if (R.boomArm > 0) { R.boomArm -= DT; if (dist < R.hl + E.hl + 0.35 || R.boomArm <= 0) { R.boomArm = 0; selfDestruct(S, R); } }
    }
    else if (m === 'quantum' && !R.qUsed && f < 0.4) { R.qUsed = true; R.quantumT = 3 * pk('quantum'); R.battery.fire = 0; callout(S, 'QUANTUM SHIELD!', p.x, p.y, true); say(S, `${R.name}: quantum shield, 3 s of no damage`, R.id, true); }
    else if (m === 'smoke' && !R.smUsed && f < 0.5) { R.smUsed = true; S.smokes.push({ x: p.x, y: p.y, r: 1.3, life: 4, owner: R }); S.fx.push({ type: 'smokebomb', x: p.x, y: p.y }); callout(S, 'SMOKE!', p.x, p.y, false); say(S, `${R.name} pops a smoke screen`, R.id); }
    else if (m === 'popper' && ready && dist < R.hl + E.hl + 0.3 && E.airborne <= 0) {
      const tp = topPartAt(S, ep.x - dx / dist * E.hl * 0.6, ep.y - dy / dist * E.hl * 0.6, R) || E.chassis, lp = tp.body.getLocalPoint(ep);
      hit(S, tp, 14 * pkR('popper', R), { src: R, cause: 'popper', lp: [lp.x, lp.y], blp: tp.body === E.body ? [lp.x, lp.y] : null, x: ep.x, y: ep.y, dir: [dx / dist, dy / dist], pen: 0.8 });
      knock(E, dx / dist * 60 * pkQ('popper', R), dy / dist * 60 * pkQ('popper', R)); launch(S, E, 0.35, R); E.stun = Math.max(E.stun, 0.8);
      R.modCd = 3; S.fx.push({ type: 'punch', x: ep.x, y: ep.y, power: 20 }); callout(S, 'POP!', ep.x, ep.y, false);
    }
  }
  function selfDestruct(S, R) {
    const p = R.body.getPosition(), E = R.enemy, R0 = 1.1;
    S.fx.push({ type: 'boom', x: p.x, y: p.y, power: 50 }); S.fx.push({ type: 'scorch', x: p.x, y: p.y, r: 0.7 }); S.fx.push({ type: 'slam', x: p.x, y: p.y, power: 50 });
    callout(S, 'KABOOM!', p.x, p.y, true); say(S, `${R.name} self-destructs!`, R.id, true);
    const seen = new Set();
    S.world.queryAABB(pl.AABB(V(p.x - R0, p.y - R0), V(p.x + R0, p.y + R0)), fx => {
      const u = fx.getUserData(); if (!u || !u.part) return true;
      const part = u.part, b = part.body, c = centroid(part.verts), wp = b.getWorldPoint(V(c[0], c[1])), d = Math.hypot(wp.x - p.x, wp.y - p.y); if (d > R0) return true;
      const k = 1 - d / R0, L = d || 1; b.applyLinearImpulse(V((wp.x - p.x) / L * 70 * k, (wp.y - p.y) / L * 70 * k), wp, true);
      if (part.attached && part.robot === E && !seen.has(part)) { seen.add(part); hit(S, part, 50 * k, { src: R, cause: 'boom', lp: c, blp: b === E.body ? c : null, x: wp.x, y: wp.y, pen: 1.2 }); }
      return true;
    });
    launch(S, E, 0.5, R);
    for (const q of R.parts.slice()) if (q.attached && (q.kind === 'armour' || q.kind === 'weapon')) { R.stats.lost.push({ t: S.t, label: q.label, cause: 'boom', by: '' }); detach(S, q, [(S.rng() - 0.5) * 8, (S.rng() - 0.5) * 8]); }
    R.chassis.hp = Math.max(1, R.chassis.hp - 20); R.module.hp = 0; R.module.state = 'dead';
  }
  // oil, mines, smoke clouds, strain malfunctions, stun timers
  function gadgets(S) {
    for (const o of S.oils) o.life -= DT; S.oils = S.oils.filter(o => o.life > 0);
    for (const c of S.smokes) c.life -= DT; S.smokes = S.smokes.filter(c => c.life > 0);
    for (const mn of S.mines) {
      if (mn.arm > 0) { mn.arm -= DT; continue; }
      for (const R of S.robots) { if (R.airborne > 0 || R.inPit || R === mn.owner) continue; const p = R.body.getPosition(); if (Math.hypot(p.x - mn.x, p.y - mn.y) < R.hl * 0.7 + 0.12) { mn.dead = true; mineBlast(S, mn); break; } } // its own mines don't go off under it
    }
    S.mines = S.mines.filter(m => !m.dead);
    for (const w of S.ewalls) { w.life -= DT; if (w.life <= 0) S.world.destroyBody(w.body); } S.ewalls = S.ewalls.filter(w => w.life > 0);
    for (const R of S.robots) {
      if (R.jammed > 0) R.jammed -= DT; if (R.chipCd > 0) R.chipCd -= DT; if (R.chipFreeze > 0) R.chipFreeze -= DT; if (R.crossed > 0) R.crossed -= DT; if (R.berserk > 0) R.berserk -= DT; if (R.misfire > 0) R.misfire -= DT;
      R.misfireOff = R.misfire > 0 && Math.floor(S.t * 3) % 2 === 0; if (R.stun > 0) R.stun -= DT; if (R.quantumT > 0) R.quantumT -= DT; if (R.qsCd > 0) R.qsCd -= DT; if (R.ramCd > 0) R.ramCd -= DT; if (R.modOff > 0) R.modOff -= DT; if (R.driveLock > 0) R.driveLock -= DT; if (R.oiled > 0) R.oiled -= DT;
      // strain: every strain point is a small chance per second of a malfunction
      if (R.alive && R.strain > 0 && S.rng() < 0.004 * R.strain * DT) {
        const r = S.rng(), opts = [];
        if (R.P.strain) opts.push('chip'); if (R.M.strain) opts.push('module'); if (R.D.strain) opts.push('drive'); for (const dd of R.drones) if (dd.alive) opts.push(dd);
        const k = opts[Math.floor(r * opts.length)];
        if (k && k.H) { k.off = 3; say(S, `${R.name}: ${k.H.label.toLowerCase()} drops offline for 3 s`, R.id); }
        else if (k === 'chip') { R.glitch = 0.8 + S.rng() * 0.6; say(S, `${R.name}: ${R.P.label.toLowerCase()} malfunctions`, R.id); }
        else if (k === 'module') { R.modOff = 3; say(S, `${R.name}: ${R.M.label.toLowerCase()} glitches out for 3 s`, R.id); }
        else if (k === 'drive') { R.driveLock = 3; say(S, `${R.name}: ${R.spec.drive === 'omni' ? 'omni rollers lock up' : 'thrusters flame out'} for 3 s`, R.id); }
        R.malf = 1.2;
      }
      if (R.malf > 0) R.malf -= DT;
    }
  }
  function mineBlast(S, mn) {
    const R0 = 0.7, x = mn.x, y = mn.y;
    S.fx.push({ type: 'boom', x, y, power: 26 }); S.fx.push({ type: 'scorch', x, y, r: 0.3 }); callout(S, 'MINE!', x, y, false);
    const seen = new Set();
    S.world.queryAABB(pl.AABB(V(x - R0, y - R0), V(x + R0, y + R0)), fx => {
      const u = fx.getUserData(); if (!u || !u.part) return true;
      const part = u.part, b = part.body, c = centroid(part.verts), wp = b.getWorldPoint(V(c[0], c[1])), d = Math.hypot(wp.x - x, wp.y - y); if (d > R0) return true;
      const k = 1 - d / R0, L = d || 1; b.applyLinearImpulse(V((wp.x - x) / L * 30 * k, (wp.y - y) / L * 30 * k), wp, true);
      if (part.attached && !seen.has(part)) { seen.add(part); hit(S, part, 22 * k * pkR('mines', mn.owner), { src: part.robot === mn.owner ? null : mn.owner, cause: 'mine', lp: c, blp: b === part.robot.body ? c : null, x: wp.x, y: wp.y, pen: 1 }); }
      return true;
    });
    for (const R of S.robots) { const p = R.body.getPosition(); if (Math.hypot(p.x - x, p.y - y) < 0.6) launch(S, R, 0.45, R === mn.owner ? null : mn.owner); }
  }

  function weapons(S, R) {
    const jk = R.jammed > 0 ? Math.max(0.1, 1 - 0.5 * pk('jammer') * (R.jamQ || 1)) : 1;
    if (R.cool > 0) R.cool -= DT * jk;
    if (R.flipAnim > 0) R.flipAnim -= DT;
    const b = R.body, E = R.enemy, w = R.spec.weapon, ok = weaponOk(R) && R.alive && (!R.wmotor || R.wmotor.jam <= 0);
    if (R.wmotor && R.wmotor.jam > 0) R.wmotor.jam -= DT;
    const pw = power(R);
    const fwd = b.getWorldVector(V(1, 0)), pos = b.getPosition();
    const front = (dx, dy) => b.getWorldPoint(V(R.hl + dx, dy));
    const mf0 = R.wmotor ? (R.wmotor.hp > 0 ? (R.wmotor.hp / R.wmotor.maxHp < 0.4 ? 0.6 : 1) : 0) : 1;
    if (L4W[w]) { L4W[w].step(S, R, { ok, pw, mf0, jk, E, fwd, pos }); return; }
    if (w === 'vdisc') { if (ok) R.vE = Math.min(1, R.vE + DT / 3.0 * jk * Math.min(1, pw) * mf0); else R.vE = Math.max(0, R.vE - DT / 3); return; }
    if (w === 'tail') return; // the tail is passive: the robot spins (see think)
    if (w === 'batram') {
      const J = R.rjoint; if (!J) return;
      if (R.punching > 0) { R.punching -= DT; if (R.punching <= 0) { J.setMotorSpeed(-2); J.setMaxMotorForce(600); } }
      if (!ok || R.cool > 0 || !E.alive || R.punching > 0) return;
      const pts = [front(0.3, 0), front(0.5, 0), front(0.62, 0), front(0.5, 0.15), front(0.5, -0.15)];
      if (pts.some(q => topPartAt(S, q.x, q.y, R))) { J.setMotorSpeed(9 * Math.min(1, pw) * mf0); J.setMaxMotorForce(9000); R.punching = 0.16; R.cool = 1.4; b.applyLinearImpulse(V(-fwd.x * 40, -fwd.y * 40), b.getWorldCenter(), true); }
      return;
    }
    if (w === 'lifter') {
      const on = ok && mf0 > 0;
      if (R.carry) {
        const g = R.carry, T = g.robot; g.t -= DT; T.lifted = Math.max(T.lifted, 0.12);
        if (g.t <= 0 || !on || !T.alive || T.inPit) {
          if (g.joint) S.world.destroyJoint(g.joint); R.carry = null; R.cool = 1.6;
          if (on && T.alive && !T.inPit) { // tip it over
            knock(T, fwd.x * 85, fwd.y * 85); T.body.applyAngularImpulse((S.rng() - 0.5) * 30, true);
            launch(S, T, 0.45, R); T.flipChance = 0.8; const tp = T.body.getPosition(); callout(S, 'TIPPED OVER!', tp.x, tp.y, true); say(S, `${R.name} tips ${T.name} over`, R.id);
          }
        }
        return;
      }
      if (!on || R.cool > 0 || !E.alive) return;
      // lift when a robot sits over the forks (at least halfway up them)
      const pts = [front(0.2, R.hw * 0.55), front(0.2, -R.hw * 0.55), front(0.32, R.hw * 0.55), front(0.32, -R.hw * 0.55)];
      const tgt = pts.map(q => topPartAt(S, q.x, q.y, R)).find(q => q && q.robot !== R);
      if (tgt && tgt.robot.airborne <= 0 && tgt.robot.alive) {
        const T = tgt.robot;
        if (tgt.key === 'blade' && T.bladeW > 25 || tgt.key === 'drum' && T.drumE > 0.4 || tgt.key === 'vdisc' && T.vE > 0.4) { R.cool = 0.8; return; } // spinning weapons knock the forks away
        if (R.foFlick) { // T71a: no counterweight: it can't hold a robot up, it flicks it off the forks at once (or nose-dives under a heavy one)
          const q = front(0.2, 0), def = FLYOFF.Forklift;
          if (T.body.getMass() > b.getMass() * def.heavyK) { R.lifted = Math.max(R.lifted, 0.45); T.lifted = Math.max(T.lifted, 0.2); R.cool = 1.3; foEv(R, 'nosedive'); callout(S, 'NOSE DIVE!', q.x, q.y, false); return; }
          const m = clamp(b.getMass() / T.body.getMass(), 0.6, 1.4); knock(T, fwd.x * def.flickK * m, fwd.y * def.flickK * m); T.body.applyAngularImpulse((S.rng() - 0.5) * 24, true);
          launch(S, T, 0.3, R); T.flipChance = 0.35; R.lifted = Math.max(R.lifted, 0.15); R.cool = 1.1;
          hit(S, tgt, 8, { src: R, cause: 'flick', x: q.x, y: q.y, lp: [0, 0] }); foEv(R, 'flick'); callout(S, 'FLICK!', q.x, q.y, false); return;
        }
        if (T.body.getMass() > b.getMass() * 1.35) { T.lifted = Math.max(T.lifted, 0.5); R.cool = 1.2; return; } // too heavy: only lifts a corner
        const q = front(0.2, 0), joint = S.world.createJoint(pl.WeldJoint({ frequencyHz: 5, dampingRatio: 0.7 }, b, T.body, q));
        R.carry = { robot: T, joint, t: 2.4 }; T.lifted = 0.5;
        hit(S, tgt, 6, { src: R, cause: 'lifter', x: q.x, y: q.y, lp: [0, 0] });
        callout(S, 'LIFTED!', q.x, q.y, false); say(S, `${R.name} lifts ${T.name} off its wheels`, R.id);
      }
      return;
    }
    if (w === 'shell') {
      if (R.sjoint) {
        R.sjoint.setMotorSpeed(ok ? R.bladeMax * mf0 * Math.min(1, pw) * (R.rage > 0 ? 1.15 : 1) : 0); R.sjoint.setMaxMotorTorque(ok ? 30 * jk * Math.min(1, pw) : 1);
        R.bladeW = Math.abs(R.shell.body.getAngularVelocity() - b.getAngularVelocity());
        if (R.wmotor.hp > 0 && ok) R.wmotor.heat += 1.0 * DT;
      } else R.bladeW = 0;
      return;
    }
    if (w === 'sweeper') {
      const J = R.swjoint; if (!J) return;
      const a = J.getJointAngle(), on = ok && mf0 > 0;
      if (R.foBat) { // T71a: the blade is gone: a bare pole. No wiping: wait until a robot is in reach, then one hard swat that knocks it away spinning
        const def = FLYOFF.Scythe, q = R.sweep;
        if (R.swingT > 0) { R.swingT -= DT; J.setMotorSpeed(R.armSide * 26 * mf0 * Math.min(1, pw)); J.setMaxMotorTorque(on ? 300 * jk * Math.min(1, pw) : 2);
          if (on && !R.swatted) for (let ce = q.body.getContactList(); ce; ce = ce.next) { const c = ce.contact; if (!c.isTouching()) continue;
            const fo = c.getFixtureA().getBody() === q.body ? c.getFixtureB() : c.getFixtureA(), u = fo.getUserData() || {}; if (!u.part || !u.part.attached || u.part.robot === R || !u.part.robot.alive) continue;
            const T = u.part.robot, pa = q.body.getAngle(), m = clamp(b.getMass() / T.body.getMass(), 0.6, 1.4), k = def.swat * m * ARC.knock, wm = c.getWorldManifold(null), cp = wm && wm.points.length ? wm.points[0] : T.body.getPosition();
            knock(T, -Math.sin(pa) * R.armSide * k, Math.cos(pa) * R.armSide * k, cp); T.body.applyAngularImpulse(R.armSide * def.spinImp * m, true);
            const lp = u.part.body.getLocalPoint(cp); hit(S, u.part, def.dmg * Math.min(1, pw), { src: R, cause: 'swat', pen: 1.2, lp: [lp.x, lp.y], blp: u.part.body === T.body ? [lp.x, lp.y] : null, x: cp.x, y: cp.y });
            R.swatted = true; foEv(R, 'swat'); callout(S, 'SWAT!', cp.x, cp.y, false); break; }
          if (R.armSide * a > 1.5) R.swingT = 0;
          return; }
        J.setMotorSpeed(R.armSide * 1.5); J.setMaxMotorTorque(on ? 14 : 1);
        if (!on || R.cool > 0 || !E.alive) return;
        const pv = b.getWorldPoint(V(R.hl + 0.04, 0)), ep2 = E.body.getPosition(), lx = ep2.x - pv.x, ly = ep2.y - pv.y, d2 = Math.hypot(lx, ly), rel = wrap(Math.atan2(ly, lx) - b.getAngle());
        if (d2 < 0.4 + E.hl + 0.15 && Math.abs(rel) < 1.5) { R.armSide = -R.armSide; R.swingT = 0.45; R.cool = def.cool; R.swatted = false; }
        return;
      }
      if (R.swingT > 0) { // swinging across to the other side
        R.swingT -= DT; J.setMotorSpeed(R.armSide * 22 * mf0 * Math.min(1, pw) * (R.rage > 0 ? 1.2 : 1)); J.setMaxMotorTorque(on ? 220 * jk * Math.min(1, pw) : 2);
        if (R.armSide * a > 1.5) R.swingT = 0;
        return;
      }
      J.setMotorSpeed(R.armSide * 1.5); J.setMaxMotorTorque(on ? 14 : 1);
      if (!on || R.cool > 0 || !E.alive) return;
      const pv = b.getWorldPoint(V(R.hl + 0.04, 0)), ep2 = E.body.getPosition(), lx = ep2.x - pv.x, ly = ep2.y - pv.y, d2 = Math.hypot(lx, ly), rel = wrap(Math.atan2(ly, lx) - b.getAngle());
            if (d2 < 0.62 + E.hl + 0.2 && Math.abs(rel) < 1.5) { R.armSide = -R.armSide; R.swingT = 0.4; R.cool = 0.3; } // wipes back and forth while something is in reach
      return;
    }
    if (w === 'twinsaw') {
      for (const q of R.twins) {
        const on = ok && q.attached && q.joint && mf0 > 0;
        if (q.joint) { q.joint.setMotorSpeed(on ? q.dir * R.buzzMax * Math.min(1, pw) * (R.rage > 0 ? 1.2 : 1) : 0); q.joint.setMaxMotorTorque(on ? 5 * jk * Math.min(1, pw) : 0.4); }
        const sb = q.body, spin = q.joint ? sb.getAngularVelocity() - b.getAngularVelocity() : 0, sf = Math.min(1, Math.abs(spin) / R.buzzMax); q.spin = spin;
        q.bite = null; if (!on || sf < 0.25) continue;
        for (let ce = sb.getContactList(); ce; ce = ce.next) {
          const c = ce.contact; if (!c.isTouching()) continue;
          const fo = c.getFixtureA().getBody() === sb ? c.getFixtureB() : c.getFixtureA(), u = fo.getUserData() || {};
          const wm = c.getWorldManifold(null); if (!wm || !wm.points.length) continue; const cp = wm.points[0], sc = sb.getPosition();
          let tx2 = -(cp.y - sc.y), ty2 = cp.x - sc.x; const tl = Math.hypot(tx2, ty2) || 1; tx2 = tx2 / tl * Math.sign(spin); ty2 = ty2 / tl * Math.sign(spin);
          if (u.part && u.part.attached && u.part.robot !== R) {
            const T = u.part.robot, lp = u.part.body.getLocalPoint(cp); q.bite = T;
            hit(S, u.part, 17 * DT * sf, { src: R, cause: 'twinsaw', lp: [lp.x, lp.y], blp: u.part.body === T.body ? [lp.x, lp.y] : null, x: cp.x, y: cp.y, ignoreThr: true, pen: 0.9 });
            knock(T, tx2 * 220 * sf * DT * ARC.knock, ty2 * 220 * sf * DT * ARC.knock, cp); // drags it in along the saw edge
            sb.applyAngularImpulse(-Math.sign(spin) * 0.012, true);
            if (S.step % 3 === 0) S.fx.push({ type: 'spark', x: cp.x, y: cp.y, power: 14, nx: tx2, ny: ty2 });
          } else if (u.part && !u.part.attached) { u.part.body.applyLinearImpulse(V(tx2 * 2 * sf, ty2 * 2 * sf), cp, true); }
          else if (u.drone && u.drone.alive && u.drone.owner !== R) damageDrone(S, u.drone, 16 * DT * sf, R, cp.x, cp.y);
        }
      }
      // both saws in the same robot: it is stuck in the gap
      const bt = R.twins[0].bite; if (bt && bt === R.twins[1].bite) { R.pinch = (R.pinch || 0) + DT; if (R.pinch > 0.6 && S.t - (R.pinchCall || -9) > 2.5) { R.pinchCall = S.t; const q3 = front(0.15, 0); callout(S, 'MINCED!', q3.x, q3.y, true); say(S, `${R.name} has ${bt.name} stuck between its grinders`, R.id); } } else R.pinch = 0;
      return;
    }
    if (w === 'clapper') {
      const on = ok && mf0 > 0, P = Math.min(1, pw);
      if (R.foSlap) { // T71b: a timing gear is gone: the arms slap one after the other (no squeeze, no hold), batting the robot between them
        const sl = R.foSlap, Fp = FLYOFF.Pincher;
        for (const q of R.claps) { if (!q.joint) continue; const inw = -q.side, act = sl.t > 0 && q.side === sl.side;
          if (act) { q.joint.setMotorSpeed(inw * 16); q.joint.setMaxMotorTorque(on ? 130 * jk * P : 2); } else { q.joint.setMotorSpeed(-inw * 6); q.joint.setMaxMotorTorque(25); } }
        if (sl.t > 0) { sl.t -= DT; const q = R.claps.find(x => x.side === sl.side);
          if (on && !sl.hit && q && q.attached) for (let ce = q.body.getContactList(); ce; ce = ce.next) { const c = ce.contact; if (!c.isTouching()) continue;
            const fo = c.getFixtureA().getBody() === q.body ? c.getFixtureB() : c.getFixtureA(), u = fo.getUserData() || {}; if (!u.part || !u.part.attached || u.part.robot === R || !u.part.robot.alive) continue;
            const wm = c.getWorldManifold(null); if (!wm || !wm.points.length) continue; const cp = wm.points[0], T = u.part.robot, lp = u.part.body.getLocalPoint(cp), lat = b.getWorldVector(V(0, -q.side)), m = clamp(b.getMass() / T.body.getMass(), 0.7, 1.4);
            hit(S, u.part, Fp.slap * P, { src: R, cause: 'clapper', lp: [lp.x, lp.y], blp: u.part.body === T.body ? [lp.x, lp.y] : null, x: cp.x, y: cp.y, dir: [lat.x, lat.y], pen: 1.2 });
            knock(T, lat.x * Fp.bat * m * ARC.knock, lat.y * Fp.bat * m * ARC.knock); T.body.applyAngularImpulse(-q.side * 12 * m, true);
            sl.hit = true; S.fx.push({ type: 'punch', x: cp.x, y: cp.y, power: 18 }); callout(S, 'SLAP!', cp.x, cp.y, false); foEv(R, 'slap'); break; }
          if (sl.t <= 0) { sl.cd = Fp.slapCd; sl.side = -sl.side; }
          return; }
        if (sl.cd > 0) { sl.cd -= DT; return; }
        if (!on || !E.alive) return;
        const pts = [front(0.18, 0), front(0.32, 0), front(0.3, R.hw * 0.5), front(0.3, -R.hw * 0.5), front(0.2, sl.side * R.hw * 0.8)];
        if (pts.some(q => topPartAt(S, q.x, q.y, R))) { sl.t = Fp.slapT; sl.hit = false; }
        return;
      }
      for (const q of R.claps) {
        if (!q.joint) continue; const inw = -q.side;
        if (R.clampT > 0) { const slam = R.clampT > 1.6; q.joint.setMotorSpeed(inw * (slam ? 14 : 5)); q.joint.setMaxMotorTorque(on ? (slam ? 140 : 70) * jk * P : 2); }
        else if (R.clapCd > 0) { q.joint.setMotorSpeed(-inw * 6); q.joint.setMaxMotorTorque(25); }
        else { q.joint.setMotorSpeed(-inw * 2); q.joint.setMaxMotorTorque(10); }
      }
      if (R.clampT > 0) {
        R.clampT -= DT;
        // squeeze: arms pressing on the victim
        if (on) for (const q of R.claps) if (q.attached) for (let ce = q.body.getContactList(); ce; ce = ce.next) {
          const c = ce.contact; if (!c.isTouching()) continue;
          const fo = c.getFixtureA().getBody() === q.body ? c.getFixtureB() : c.getFixtureA(), u = fo.getUserData() || {};
          if (u.part && u.part.attached && u.part.robot !== R) { const wm = c.getWorldManifold(null); if (!wm || !wm.points.length) continue; const cp = wm.points[0], lp = u.part.body.getLocalPoint(cp); hit(S, u.part, 9 * DT * P, { src: R, cause: 'clapper', lp: [lp.x, lp.y], blp: u.part.body === u.part.robot.body ? [lp.x, lp.y] : null, x: cp.x, y: cp.y, pen: 1.2 }); if (S.step % 6 === 0) S.fx.push({ type: 'spark', x: cp.x, y: cp.y, power: 9 }); }
        }
        if (R.clampT <= 0) { // let go with a shove: whatever is still between the arms gets thrown
          R.clapCd = 1.3; const q2 = front(0.3, 0), T = topPartAt(S, q2.x, q2.y, R);
          if (on && T && T.robot !== R && T.robot.alive) { const V0 = T.robot, m = clamp(b.getMass() / V0.body.getMass(), 0.7, 1.4); knock(V0, fwd.x * 95 * m * ARC.knock, fwd.y * 95 * m * ARC.knock); V0.airborne = Math.max(V0.airborne, 0.3); V0.airMax = Math.max(V0.airMax, 0.3); V0.thrownBy = R; callout(S, 'TOSSED!', q2.x, q2.y, true); say(S, `${R.name} throws ${V0.name} away`, R.id); }
        }
        return;
      }
      if (R.clapCd > 0) { R.clapCd -= DT; return; }
      if (!on || !E.alive) return;
      const pts = [front(0.18, 0), front(0.32, 0), front(0.3, R.hw * 0.5), front(0.3, -R.hw * 0.5)];
      if (pts.some(q => topPartAt(S, q.x, q.y, R))) { R.clampT = 1.8; callout(S, 'CLAP!', pts[1].x, pts[1].y, false); }
      return;
    }
    if (w === 'flail') {
      if (R.joint && R.ball && R.ball.attached) {
        const mf = R.wmotor.hp > 0 ? (R.wmotor.hp / R.wmotor.maxHp < 0.4 ? 0.6 : 1) : 0;
        R.joint.setMotorSpeed(ok ? R.bladeMax * mf * Math.min(1, pw) * (R.rage > 0 ? 1.2 : 1) : 0); R.joint.setMaxMotorTorque(ok ? 60 * jk * Math.min(1, pw) : 3);
        R.bladeW = Math.abs(R.flailArm.getAngularVelocity() - b.getAngularVelocity());
      } else R.bladeW = 0;
      return;
    }
    if (w === 'glove') {
      if (R.punching > 0) { R.punching -= DT; if (R.punching <= 0 && R.gjoint) R.gjoint.setMotorSpeed(-3); }
      if (!R.gjoint || !ok || R.cool > 0 || !E.alive) return;
      // fire the piston when something of the enemy is in reach
      const ex = (R.stroke || 0.5) - 0.5, pts = [front(0.3, 0), front(0.55 + ex, 0), front(0.75 + ex, 0), front(0.55 + ex, 0.15), front(0.55 + ex, -0.15)];
      if (pts.some(q => topPartAt(S, q.x, q.y, R))) { R.gjoint.setMotorSpeed(11 * Math.min(1, pw)); R.gjoint.setMaxMotorForce(5000); R.punching = 0.13; R.cool = 1.25; R.punchArmed = true; b.applyLinearImpulse(V(-fwd.x * 25, -fwd.y * 25), b.getWorldCenter(), true); }
      return;
    }
    if (R.buzz) { // buzzsaw: spins up fast, grinds whatever it touches and throws it sideways, bogs down while it bites
      const sb = R.buzz.body, on = ok && R.buzz.attached && R.bjoint && (!R.wmotor || R.wmotor.hp > 0);
      if (R.bjoint) { R.bjoint.setMotorSpeed(on ? R.buzzMax * Math.min(1, pw) * (R.rage > 0 ? 1.2 : 1) : 0); R.bjoint.setMaxMotorTorque(on ? 7 * jk * Math.min(1, pw) : 0.4); }
      const spin = R.bjoint ? sb.getAngularVelocity() - b.getAngularVelocity() : 0, sf = Math.min(1, Math.abs(spin) / R.buzzMax); R.buzzW = spin;
      if (on && sf > 0.25) for (let ce = sb.getContactList(); ce; ce = ce.next) {
        const c = ce.contact; if (!c.isTouching()) continue;
        const fo = c.getFixtureA().getBody() === sb ? c.getFixtureB() : c.getFixtureA(), u = fo.getUserData() || {};
        const wm = c.getWorldManifold(null); if (!wm || !wm.points.length) continue; const cp = wm.points[0], sc = sb.getPosition();
        let tx2 = -(cp.y - sc.y), ty2 = cp.x - sc.x; const tl = Math.hypot(tx2, ty2) || 1; tx2 = tx2 / tl * Math.sign(spin); ty2 = ty2 / tl * Math.sign(spin);
        if (u.part && u.part.attached && u.part.robot !== R) {
          const T = u.part.robot, lp = u.part.body.getLocalPoint(cp);
          hit(S, u.part, 18 * DT * sf, { src: R, cause: 'buzzsaw', lp: [lp.x, lp.y], blp: u.part.body === T.body ? [lp.x, lp.y] : null, x: cp.x, y: cp.y, ignoreThr: true, pen: 0.9, noPen: false });
          knock(T, tx2 * 260 * sf * DT * ARC.knock, ty2 * 260 * sf * DT * ARC.knock, cp); // throws it along the saw's edge
          sb.applyAngularImpulse(-Math.sign(spin) * 0.6 * DT * 60 * 0.02, true); // bites and slows
          if (S.step % 3 === 0) S.fx.push({ type: 'spark', x: cp.x, y: cp.y, power: 16, nx: tx2, ny: ty2 });
        } else if (u.part && !u.part.attached) { u.part.body.applyLinearImpulse(V(tx2 * 3 * sf, ty2 * 3 * sf), cp, true); if (S.step % 4 === 0) S.fx.push({ type: 'spark', x: cp.x, y: cp.y, power: 8 }); }
        else if (u.drone && u.drone.alive && u.drone.owner !== R) damageDrone(S, u.drone, 20 * DT * sf, R, cp.x, cp.y);
        else if (u.wall && S.step % 4 === 0) S.fx.push({ type: 'spark', x: cp.x, y: cp.y, power: 10 });
      }
      if (w === 'buzzsaw') return;
    }
    if (w === 'spear') {
      if (R.dash > 0) R.dash -= DT;
      if (!ok || R.cool > 0 || !E.alive) return;
      const ep2 = E.body.getPosition(), d2 = Math.hypot(ep2.x - pos.x, ep2.y - pos.y), er = Math.abs(wrap(Math.atan2(ep2.y - pos.y, ep2.x - pos.x) - b.getAngle()));
      if (d2 > 1.0 && d2 < 2.8 && er < 0.18) { const m = b.getMass(); b.applyLinearImpulse(V(fwd.x * m * 3.2, fwd.y * m * 3.2), b.getWorldCenter(), true); R.dash = 0.6; R.cool = R.foBash ? FLYOFF.Hornet.lunge : 2.6; S.fx.push({ type: 'dash', robot: R.id }); }
      return;
    }
    if (w === 'spinner') {
      if (R.joint) {
        const mf = R.wmotor.hp > 0 ? (R.wmotor.hp / R.wmotor.maxHp < 0.4 ? 0.6 : 1) : 0;
        const target = ok ? R.bladeMax * mf * Math.min(1, pw) * (R.blade.state === 'bent' ? 0.8 : 1) : 0;
        R.joint.setMotorSpeed(target); R.joint.setMaxMotorTorque(ok ? 16 * jk * Math.min(1, pw) * (R.foLop ? FLYOFF.Buzzkill.torqueK : 1) : 0.6); // T72: the lopsided bar's motor works harder against the shaking
        R.bladeW = Math.abs(R.blade.body.getAngularVelocity() - b.getAngularVelocity());
        if (R.wmotor.hp > 0 && ok) R.wmotor.heat += 1.2 * DT;
        if (R.blade.state === 'bent' && R.bladeW > 10) { // imbalance shakes the robot
          const imb = (1 - R.blade.hp / R.blade.maxHp) * 0.035 + (R.blade.kinkSum || 0) * 0.07, F = Math.min(900, R.blade.mass * R.bladeW * R.bladeW * imb), ba = R.blade.body.getAngle();
          b.applyForce(V(Math.cos(ba) * F, Math.sin(ba) * F), R.blade.body.getPosition(), true);
        }
      } else R.bladeW = 0;
      return;
    }
    if (w === 'drum') { if (ok) R.drumE = Math.min(1, R.drumE + DT / 1.6 * jk * Math.min(1, pw)); else R.drumE = Math.max(0, R.drumE - DT / 3); return; }
    if (!E.alive && !R.grab) return;
    if (w === 'flipper') {
      if (!ok || R.cool > 0 || R.gas <= 0) return;
      if (E.flipped && !E.W.invert && !E.W.invertDrive) return; // already helpless on its back: don't flip it back over
      const pts = [front(0.31, 0), front(0.31, R.hw * 0.6), front(0.31, -R.hw * 0.6)];
      const target = pts.map(q => topPartAt(S, q.x, q.y, R)).find(Boolean);
      if (target) {
        const T = target.robot, m = clamp(R.body.getMass() / T.body.getMass(), 0.6, 1.5), fk = R.fo && R.fo.off && foDef(R).flipK ? foDef(R).flipK(R) : 1; // T67: a bare flipper flips weaker
        T.body.applyLinearImpulse(V(fwd.x * 68 * m * fk, fwd.y * 68 * m * fk), T.body.getWorldCenter(), true);
        T.body.applyAngularImpulse((S.rng() - 0.5) * 40, true);
        launch(S, T, (0.55 + 0.4 * m * S.rng()) * fk, R);
        if (R.fo && R.fo.off && foDef(R).flipped) foDef(R).flipped(S, R);
        const lp = target.body.getLocalPoint(pts[0]);
        hit(S, target, 6, { src: R, cause: 'flipper', lp: [lp.x, lp.y], x: pts[0].x, y: pts[0].y });
        R.gas--; R.cool = 2.2; R.flipAnim = 0.35;
        say(S, `${R.name} flips ${T.name} into the air` + (R.gas <= 3 ? ` (${R.gas} gas left)` : ''), R.id);
      }
      return;
    }
    if (w === 'hammer') {
      if (R.swing > 0) {
        R.swing -= DT;
        if (R.swing <= 0) { // the axe lands
          const J = R.foJab ? FLYOFF.Thumper : null; // T71a: the axe head is gone: the jagged handle stabs, short and quick, through armour
          const q = front((J ? J.reach : 0.32) - Math.abs(R.armBend || 0) * 0.3, (R.armBend || 0) * 0.62), target = topPartAt(S, q.x, q.y, R);
          if (target) {
            const lp = target.body.getLocalPoint(q);
            if (J) { hit(S, target, J.dmg * Math.min(1, pw), { src: R, cause: 'jab', top: true, lp: [lp.x, lp.y], blp: target.body === target.robot.body ? [lp.x, lp.y] : null, x: q.x, y: q.y, pen: 1.9, ignoreThr: true }); foEv(R, 'jab'); }
            else hit(S, target, 34 * Math.min(1, pw), { src: R, cause: 'hammer', top: true, lp: [lp.x, lp.y], blp: target.body === target.robot.body ? [lp.x, lp.y] : null, x: q.x, y: q.y, pen: 1.4 });
            target.robot.lifted = 0.3;
            if (S.wx.bend && R.arm.hp > 0 && (target.kind === 'chassis' || target.kind === 'armour')) { // a blow that lands off-centre on hard metal wrenches the handle sideways
              const was = R.armBend || 0, dir = was ? Math.sign(was) : (S.rng() < 0.5 ? -1 : 1), add = (0.012 + S.rng() * 0.03) * Math.min(1, pw) * (target.kind === 'armour' && target.bumper === 'rubber' ? 0.3 : 1);
              R.armBend = clamp(was + dir * add, -0.45, 0.45);
              if (Math.abs(was) < 0.12 && Math.abs(R.armBend) >= 0.12) { cxCount(S, R, 'wbend'); callout(S, 'BENT!', q.x, q.y, false); say(S, `${R.name}: axe handle bent, it lands off to the side now`, R.id, true); }
            }
            S.fx.push({ type: 'spark', x: q.x, y: q.y, power: 50 });
          } else S.fx.push({ type: 'thud', x: q.x, y: q.y });
          R.cool = J ? J.coolT : 1.0; R.recover = J ? J.recT : 0.6;
        }
        return;
      }
      if (R.recover > 0) { R.recover -= DT; return; }
      if (!ok || R.cool > 0) return;
      const q = front(R.foJab ? FLYOFF.Thumper.reach : 0.32, 0); if (topPartAt(S, q.x, q.y, R)) { R.swing = R.foJab ? FLYOFF.Thumper.swingT : 0.2; }
      return;
    }
    if (w === 'crusher') {
      if (R.grab) {
        const g = R.grab; g.t -= DT;
        const q = front(0.3, 0), target = topPartAt(S, q.x, q.y, R);
        if (ok && target && target.robot === g.robot) {
          const lp = target.body.getLocalPoint(q);
          hit(S, target, 36 * DT * Math.min(1, pw) * (R.foLeak ? FLYOFF.Snapjaw.crushK : 1), { src: R, cause: 'crusher', top: true, lp: [lp.x, lp.y], blp: target.body === target.robot.body ? [lp.x, lp.y] : null, x: q.x, y: q.y, pen: 1.5, ignoreThr: true });
        }
        if (g.t <= 0 || !ok || !g.robot.alive && g.t < 1.5) { if (g.joint) S.world.destroyJoint(g.joint); R.grab = null; R.cool = R.foLeak ? FLYOFF.Snapjaw.cool : 1.8; }
        return;
      }
      if (!ok || R.cool > 0) return;
      const q = front(0.3, 0), target = topPartAt(S, q.x, q.y, R);
      if (target && target.robot.airborne <= 0) {
        // reaching for a spinning drum or bar: the jaws get kicked away instead
        if (target.key === 'drum' && target.robot.drumE > 0.3) { R.cool = 0.8; drumKick(S, target.robot, R.tool); return; }
        if (target.key === 'blade' && target.robot.bladeW > 25) { R.cool = 0.8; return; }
        const joint = S.world.createJoint(pl.WeldJoint({ frequencyHz: 6, dampingRatio: 0.7 }, b, target.robot.body, q));
        R.grab = { robot: target.robot, joint, t: R.foLeak ? FLYOFF.Snapjaw.hold : 2.6 };
        if (R.foLeak) { foEv(R, 'chomp'); if (S.t - (R.chompCall || -9) > 2) { R.chompCall = S.t; callout(S, 'CHOMP!', q.x, q.y, false); } } // T71a: no pressure: a short bite, then let go
        else say(S, `${R.name} grabs ${target.robot.name}'s ${target.label.toLowerCase()}`, R.id);
      }
      return;
    }
    if (w === 'wedge') return;
    // turret weapons
    if (!R.turret) return;
    const E2 = E.body.getPosition(), ev = E.body.getLinearVelocity();
    const dist = Math.hypot(E2.x - pos.x, E2.y - pos.y);
    const gun = R.W.gun;
    const lead = gun ? dist / gun.speed : w === 'mortar' ? 1.1 : w === 'saw' ? dist / 11 : w === 'harpoon' ? dist / 17 : 0;
    const ax = E2.x + ev.x * lead, ay = E2.y + ev.y * lead;
    const want = Math.atan2(ay - pos.y, ax - pos.x);
    const tr = (R.turret.hp / R.turret.maxHp < 0.4 ? 1.4 : 3.2) * DT * (jk < 1 ? 0.45 : 1);
    R.turretA += clamp(wrap(want - R.turretA), -tr, tr);
    // a turret with no body rotation is in body space; keep it world-based but drag it a bit with the body
    R.turretA += b.getAngularVelocity() * DT * 0.3;
    const aimErr = Math.abs(wrap(want - R.turretA));
    R.beam = null; R.flameOn = Math.max(0, R.flameOn - DT);
    if (!ok) return;
    const ta = R.turretA, dx = Math.cos(ta), dy = Math.sin(ta);
    const muzzle = [pos.x + dx * 0.25, pos.y + dy * 0.25];
    const ePos = E.body.getPosition(), wobble = (R.turret.hp / R.turret.maxHp < 0.5 ? 2 : 1) * (!R.spotting && S.smokes.some(c => Math.hypot(ePos.x - c.x, ePos.y - c.y) < c.r) ? 5 : 1) * (R.spotting ? 0.6 : 1);
    if (R.W.rocket) {
      if (R.cool > 0 || aimErr > 0.15 || dist < 1.0 || dist > 5.5 || R.turret.hp <= 0) return;
      const a = ta + (S.rng() - 0.5) * 0.08 * wobble;
      fireShot(S, R, muzzle[0], muzzle[1], Math.cos(a) * 5, Math.sin(a) * 5, { rocket: true, dmg: R.W.rocket.dmg, r: 0.045, mass: 1.2, life: 2.6, cause: 'rocket', kick: 0, bounces: 0 });
      R.cool = R.W.rocket.reload; R.muzzle = 0.12; b.applyLinearImpulse(V(-dx * 8, -dy * 8), pos, true); S.fx.push({ type: 'launch', x: muzzle[0], y: muzzle[1] });
      return;
    }
    if (R.W.harpoon) {
      if (R.tether || R.cool > 0 || aimErr > 0.12 || dist < 1.1 || dist > 3.8) return;
      fireShot(S, R, muzzle[0], muzzle[1], dx * 17, dy * 17, { harpoon: true, dmg: 8, r: 0.03, mass: 0.6, life: 0.3, cause: 'harpoon', kick: 4, bounces: 0 });
      R.cool = 1.2; R.muzzle = 0.08;
      return;
    }
    if (gun) {
      if (R.cool > 0 || aimErr > 0.18 || dist > gun.range + 0.6) return;
      if (R.turret.hp / R.turret.maxHp < 0.4 && S.rng() < 0.15) { R.cool = 1.2; say(S, `${R.name}: gun jams`, R.id); return; }
      const sa = ta + (S.rng() - 0.5) * 2 * gun.spread * wobble;
      fireShot(S, R, muzzle[0], muzzle[1], Math.cos(sa) * gun.speed, Math.sin(sa) * gun.speed, { dmg: gun.dmg, r: gun.r, mass: gun.r * gun.r * 120, life: 0.9, cause: w, kick: gun.kick || 2, bounces: w === 'heavy' ? 1 : 2 });
      R.cool = 1 / gun.rate; R.muzzle = 0.06;
      if (gun.kick) b.applyLinearImpulse(V(-dx * gun.kick * 0.3, -dy * gun.kick * 0.3), pos, true);
      return;
    }
    if (w === 'laser') {
      if (aimErr > 0.12 || dist > 4.6) return;
      const end = [muzzle[0] + dx * 4.6, muzzle[1] + dy * 4.6];
      const h = ray(S, muzzle, end, R.group);
      R.beam = { x0: muzzle[0], y0: muzzle[1], x1: h ? h.x : end[0], y1: h ? h.y : end[1] };
      if (h && h.part) {
        const lp = h.part.body.getLocalPoint(V(h.x, h.y));
        hit(S, h.part, 14 * DT * Math.min(1, pw), { src: R, cause: 'laser', lp: [lp.x, lp.y], blp: h.part.attached && h.part.body === h.part.robot.body ? [lp.x, lp.y] : null, x: h.x, y: h.y, ignoreThr: true, pen: 1.2 });
        h.part.heat += 30 * DT;
        if (S.step % 6 === 0) S.fx.push({ type: 'scorch', x: h.x, y: h.y, r: 0.03 });
      } else if (h && h.drone) damageDrone(S, h.drone, 14 * DT * Math.min(1, pw), R, h.x, h.y);
      return;
    }
    if (w === 'flame') {
      if (aimErr > 0.35 || dist > 1.8) return;
      R.flameOn = 0.1;
      for (let i = -3; i <= 3; i++) {
        const fa = ta + i * 0.11, end = [muzzle[0] + Math.cos(fa) * 1.5, muzzle[1] + Math.sin(fa) * 1.5];
        const h = ray(S, muzzle, end, R.group);
        if (h && h.drone) damageDrone(S, h.drone, 1.6 * DT, R, h.x, h.y);
        if (h && h.part && h.part.attached) {
          h.part.heat += 6 * DT; const lp = h.part.body.getLocalPoint(V(h.x, h.y));
          hit(S, h.part, 1.0 * DT, { src: R, cause: 'flame', ignoreThr: true, noPen: true }); h.part.robot.lastHeater = R;
          // heat soaks through to the parts inside
          if (h.part.robot && h.part.body === h.part.robot.body) { const inn = nearestInternal(h.part.robot, [lp.x, lp.y]); if (inn) inn.heat += 2.2 * DT; }
        }
      }
      return;
    }
    if (w === 'mortar') {
      if (R.cool > 0 || aimErr > 0.2 || dist < 1.4) return;
      const tx = ax + (S.rng() - 0.5) * 0.5 * wobble, ty = ay + (S.rng() - 0.5) * 0.5 * wobble;
      S.shells.push({ x0: muzzle[0], y0: muzzle[1], x1: tx, y1: ty, t: 0, T: 1.1, owner: R });
      R.cool = 2.2; R.muzzle = 0.1;
      return;
    }
    if (w === 'saw') {
      if (R.cool > 0 || aimErr > 0.15 || dist > 5) return;
      const body = S.world.createBody({ type: 'dynamic', position: V(muzzle[0] + dx * 0.1, muzzle[1] + dy * 0.1), bullet: true, linearDamping: 0.15, angularDamping: 0 });
      const disc = { owner: R, hits: 0, power: 1, dead: false, life: 4, body };
      body.createFixture({ shape: pl.Circle(0.085), density: 30, restitution: 0.85, friction: 0.05, filterGroupIndex: R.group, userData: { disc } });
      body.setLinearVelocity(V(dx * 11, dy * 11)); body.setAngularVelocity(40);
      S.discs.push(disc); R.cool = 1.1;
    }
  }
  function ray(S, a, b, group) {
    let best = null;
    S.world.rayCast(V(a[0], a[1]), V(b[0], b[1]), (fx, pt, n, frac) => {
      if (fx.getFilterGroupIndex() === group && group !== 0) return -1;
      const u = fx.getUserData() || {}; if (u.disc) return -1;
      best = { x: pt.x, y: pt.y, part: u.part || null, wall: !!u.wall || !!u.ewall, drone: u.drone && u.drone.alive ? u.drone : null, frac };
      return frac;
    });
    return best;
  }

  // ---------- physical shots: real bodies that ricochet, shove and can be blocked ----------
  function fireShot(S, R, x, y, vx, vy, o) {
    const body = S.world.createBody({ type: 'dynamic', position: V(x, y), bullet: true, linearDamping: o.rocket ? 0 : 0.05, fixedRotation: true });
    const pr = Object.assign({ owner: R, x, y, vx, vy, body, bnc: 0, v0: Math.hypot(vx, vy), t: 0 }, o);
    body.createFixture({ shape: pl.Circle(o.r), density: o.mass / (Math.PI * o.r * o.r), friction: 0, restitution: o.rocket || o.harpoon ? 0.1 : 0.75, filterGroupIndex: R.group, userData: { shot: pr } });
    body.setLinearVelocity(V(vx, vy)); S.projs.push(pr); return pr;
  }
  function shotHit(S, pr, o) {
    if (pr.dead) return;
    const p = pr.body.getPosition(), v = pr.body.getLinearVelocity(), sp = Math.hypot(v.x, v.y) || 1, vf = Math.min(1.3, sp / pr.v0 + 0.2), R = pr.owner;
    if (o.part && o.part.attached && o.part.robot !== R) {
      const T = o.part.robot, b = o.part.body, lp = b.getLocalPoint(p);
      if (pr.rocket) { pr.dead = true; rocketBlast(S, p.x, p.y, R, pr.dmg); return; }
      hit(S, o.part, pr.dmg * vf * Math.pow(0.75, pr.bnc), { src: R, cause: pr.cause, lp: [lp.x, lp.y], blp: b === T.body ? [lp.x, lp.y] : null, x: p.x, y: p.y, dir: [v.x / sp, v.y / sp], pen: pr.cause === 'heavy' ? 1.3 : pr.harpoon ? 1.2 : 0.8 });
      knock(T, v.x / sp * pr.kick * vf * ARC.knock, v.y / sp * pr.kick * vf * ARC.knock, p);
      if (pr.cause === 'heavy') { launch(S, T, 0.15, R); }
      S.fx.push({ type: 'spark', x: p.x, y: p.y, power: pr.dmg * 1.5, small: true });
      if (pr.harpoon && R.alive && !R.tether) attachTether(S, R, o.part, p);
      pr.dead = true; return;
    }
    if (o.drone && o.drone.alive && o.drone.owner !== R) { if (pr.rocket) { pr.dead = true; rocketBlast(S, p.x, p.y, R, pr.dmg); return; } damageDrone(S, o.drone, pr.dmg * 0.8, R, p.x, p.y); pr.dead = true; return; }
    if (o.wall || o.ewall || (o.part && !o.part.attached) || o.shot || o.disc) {
      if (pr.rocket) { pr.dead = true; rocketBlast(S, p.x, p.y, R, pr.dmg); return; }
      if (o.shot || o.disc) return;
      pr.bnc++; if (pr.harpoon || pr.bnc > pr.bounces) pr.dead = true; else S.fx.push({ type: 'ricochet', x: p.x, y: p.y });
    }
  }
  function rocketBlast(S, x, y, owner, dmg) {
    const R0 = 0.95;
    S.fx.push({ type: 'boom', x, y, power: 40 }); S.fx.push({ type: 'scorch', x, y, r: 0.4 }); callout(S, 'KABOOM!', x, y, true);
    const seen = new Set();
    S.world.queryAABB(pl.AABB(V(x - R0, y - R0), V(x + R0, y + R0)), fx => {
      const u = fx.getUserData() || {};
      if (u.drone && u.drone.alive && u.drone.owner !== owner) { const q = u.drone.body.getPosition(), dd = Math.hypot(q.x - x, q.y - y); if (dd < R0) damageDrone(S, u.drone, dmg * (1 - dd / R0), owner, q.x, q.y); return true; }
      if (!u.part) return true;
      const part = u.part, b = part.body, c = centroid(part.verts), wp = b.getWorldPoint(V(c[0], c[1])), d = Math.hypot(wp.x - x, wp.y - y); if (d > R0) return true;
      const f = 1 - d / R0, L = d || 1; b.applyLinearImpulse(V((wp.x - x) / L * 60 * f * ARC.knock, (wp.y - y) / L * 60 * f * ARC.knock), wp, true);
      if (part.attached && !seen.has(part)) { seen.add(part); hit(S, part, dmg * f * (part.robot === owner ? 0.4 : 1), { src: part.robot === owner ? null : owner, cause: 'rocket', lp: c, blp: b === part.robot.body ? c : null, x: wp.x, y: wp.y, pen: 1.1 }); }
      return true;
    });
    for (const R of S.robots) { const p = R.body.getPosition(); if (Math.hypot(p.x - x, p.y - y) < 0.8) launch(S, R, 0.45, R === owner ? null : owner); }
  }
  function attachTether(S, R, part, p) {
    const T = part.robot, lp = part.body.getLocalPoint(p), rp = R.body.getPosition(), len = Math.hypot(p.x - rp.x, p.y - rp.y);
    const joint = S.world.createJoint(pl.RopeJoint({ maxLength: len, collideConnected: true }, R.body, part.body, rp, p));
    R.tether = { joint, robot: T, body: part.body, lp: [lp.x, lp.y], t: 0, len };
    callout(S, 'HOOKED!', p.x, p.y, true); say(S, `${R.name} harpoons ${T.name}!`, R.id, true);
  }
  function tethers(S) {
    for (const R of S.robots) {
      const T = R.tether; if (!T) continue;
      T.t += DT; T.len = Math.max(0.9, T.len - (T.t < 1.2 ? 2.6 : 0.4) * (R.foReel || 1) * DT); T.joint.setMaxLength(T.len);
      if (R.foCut && foRopeCut(S, R, T)) continue; // T68: the hull split, the rope runs bare: a spinning weapon or a saw cuts it
      const V0 = T.robot; V0.lifted = Math.max(V0.lifted, 0.12); V0.thrownBy = R;
      const vv = V0.body.getLinearVelocity(); if (Math.hypot(vv.x, vv.y) > 2.2) V0.airborne = Math.max(V0.airborne, 0.04);
      let fl = 0; if (T.t > 0.05) { try { const f = T.joint.getReactionForce(1 / DT); fl = Math.hypot(f.x, f.y) || 0; } catch (e) { fl = 0; } }
      if (T.t > 2.4 || !R.alive || !V0.alive || fl > 9000 || !R.turret || R.turret.hp <= 0) {
        S.world.destroyJoint(T.joint); R.tether = null; R.cool = 3.5;
        const p = V0.body.getPosition();
        if (fl > 9000 || !R.alive || !V0.alive) callout(S, 'SNAP!', p.x, p.y, false);
        else { // the fling: hurl it at the nearest wall or hazard
          const hz = nearestHazard(S, p.x, p.y); let fx2 = hz[0] - p.x, fy2 = hz[1] - p.y; const fl2 = Math.hypot(fx2, fy2) || 1;
          const m = clamp(R.body.getMass() / V0.body.getMass(), 0.6, 1.6), imp = 120 * m * ARC.knock;
          const kb = Math.max(0.85, V0.kbK || 1); V0.body.applyLinearImpulse(V(fx2 / fl2 * imp * kb, fy2 / fl2 * imp * kb), V0.body.getWorldCenter(), true); V0.body.applyAngularImpulse((S.rng() - 0.5) * 30, true); launch(S, V0, 0.45, R);
          callout(S, 'FLUNG!', p.x, p.y, true); say(S, `${R.name} reels in ${V0.name} and flings it away`, R.id, true);
        }
      }
    }
  }
  function projectiles(S) {
    tethers(S);
    for (const pr of S.projs) {
      if (pr.dead) continue;
      const b = pr.body, p = b.getPosition(), v = b.getLinearVelocity(); pr.t += DT;
      if (pr.rocket) { // accelerates and homes in a little
        const E = pr.owner.enemy, ep = E.body.getPosition(), sp = Math.hypot(v.x, v.y) || 1, want = Math.atan2(ep.y - p.y, ep.x - p.x), cur = Math.atan2(v.y, v.x);
        const na = cur + clamp(wrap(want - cur), -1.6 * DT, 1.6 * DT), ns = Math.min(13, sp + 16 * DT);
        b.setLinearVelocity(V(Math.cos(na) * ns, Math.sin(na) * ns));
        if (S.step % 3 === 0) S.fx.push({ type: 'rtrail', x: p.x, y: p.y });
      }
      pr.px = pr.x; pr.py = pr.y; pr.x = p.x; pr.y = p.y; pr.vx = v.x; pr.vy = v.y;
      if (pr.t >= pr.life) { if (pr.rocket) rocketBlast(S, p.x, p.y, pr.owner, pr.dmg); pr.dead = true; }
    }
    for (const pr of S.projs) if (pr.dead && !pr.gone) { pr.gone = true; S.world.destroyBody(pr.body); }
    S.projs = S.projs.filter(p => !p.gone);
    for (const s of S.shells) {
      s.t += DT;
      if (s.t >= s.T) { s.dead = true; explode(S, s.x1, s.y1, s.owner); }
    }
    S.shells = S.shells.filter(s => !s.dead);
    for (const d of S.discs) { d.life -= DT; if (d.life <= 0 || d.dead) { S.world.destroyBody(d.body); d.gone = true; } }
    S.discs = S.discs.filter(d => !d.gone);
  }
  function explode(S, x, y, owner) {
    const R0 = 0.85;
    S.fx.push({ type: 'boom', x, y, power: 26 }); S.fx.push({ type: 'scorch', x, y, r: 0.32 });
    const seen = new Set();
    S.world.queryAABB(pl.AABB(V(x - R0, y - R0), V(x + R0, y + R0)), fx => {
      const u = fx.getUserData(); if (u && u.drone && u.drone.alive && u.drone.owner !== owner) { const q = u.drone.body.getPosition(), dd = Math.hypot(q.x - x, q.y - y); if (dd < R0) damageDrone(S, u.drone, 15 * (1 - dd / R0), owner, q.x, q.y); return true; }
      if (!u || !u.part) return true;
      const part = u.part, b = part.body, c = centroid(part.verts), wp = b.getWorldPoint(V(c[0], c[1]));
      const d = Math.hypot(wp.x - x, wp.y - y); if (d > R0) return true;
      const f = 1 - d / R0;
      const L = d || 1; b.applyLinearImpulse(V((wp.x - x) / L * 45 * f, (wp.y - y) / L * 45 * f), wp, true);
      if (part.attached && !seen.has(part)) { seen.add(part); hit(S, part, 15 * f, { src: owner, cause: 'mortar', top: true, lp: c, blp: b === part.robot.body ? c : null, x: wp.x, y: wp.y, pen: 1 }); }
      return true;
    });
    for (const R of S.robots) { const p = R.body.getPosition(); if (Math.hypot(p.x - x, p.y - y) < R0 * 0.7) R.lifted = Math.max(R.lifted, 0.3); }
  }

  // ---------- heat, fire, hazards, airtime ----------
  function heatAndHazards(S) {
    for (const R of S.robots) {
      const all = R.parts.concat(R.internals);
      for (const p of all) {
        if (p.heat > 0) {
          if (p.heat > 75 && (p.hp > 0)) hit(S, p, (p.heat - 75) * 0.3 * DT, { cause: 'heat', src: R.lastHeater || null, noPen: true });
          p.heat = Math.max(0, p.heat - (p.kind === 'internal' ? 2.5 : 9) * DT);
          if (p.heat > 120) p.heat = 120;
        }
      }
      // battery fire
      const bt = R.battery;
      if (bt.hp > 0 && !bt.fire && ((bt.heat > 70) || (bt.hp / bt.maxHp < 0.3 && S.rng() < 0.0015))) { bt.fire = 4 + S.rng() * 4; say(S, `${R.name}: battery is on fire!`, R.id, true); }
      if (bt.fire) { bt.fire -= DT; bt.heat = Math.max(bt.heat, 60); hit(S, bt, 2.2 * DT, { cause: 'fire', src: R.lastHeater || null, noPen: true }); for (const q of R.internals) if (q !== bt) q.heat += 4 * DT; if (bt.fire <= 0) bt.fire = 0; }
      for (const s of R.slots) if (s.motor.stuck > 0) s.motor.stuck -= DT;
      if (R.nitro > 0) R.nitro -= DT; if (R.over > 0) R.over -= DT; if (R.rage > 0) R.rage -= DT;
      if (R.shieldT > 0) { R.shieldT -= DT; if (R.shieldT <= 0) R.shield = 0; }
      R.hype = Math.max(0, (R.hype || 0) - 1.5 * DT);
      // pick up a crate
      if (R.alive && R.airborne <= 0) for (const cr of S.crates) { const pp = R.body.getPosition(); if (!cr.taken && Math.hypot(pp.x - cr.x, pp.y - cr.y) < R.hl + 0.2) pickUp(S, R, cr); }
      // in the air
      if (R.airborne > 0) {
        R.airborne -= DT;
        if (R.airborne <= 0) { // landing
          R.airborne = 0;
          const hard = R.airMax;
          if (hard > 0.35) {
            const n = 1 + Math.floor(S.rng() * 2);
            for (let i = 0; i < n; i++) { const cand = R.parts.filter(p => p.attached && p.body === R.body); const p = cand[Math.floor(S.rng() * cand.length)]; if (p) { const c0 = centroid(p.verts), w0 = R.body.getWorldPoint(V(c0[0], c0[1])); hit(S, p, hard * 22, { cause: 'landing', src: R.enemy, lp: c0, blp: c0, x: w0.x, y: w0.y }); } }
            S.fx.push({ type: 'thud', x: R.body.getPosition().x, y: R.body.getPosition().y, power: hard });
          if (R.overFly) { const tp = R.body.getPosition(); hit(S, R.chassis, 16 * hard, { src: R.overFly, cause: 'treb', top: true, x: tp.x, y: tp.y }); R.overFly = null; } // level 4: landing flat after a Trebuchet throw rattles the lid
          }
          if (hard > 0.2 && R.alive && S.rng2() < R.prof.pTip) sideSettle(S, R); // rolls over the edge: comes down flat, right side up or on its back
          else if (S.rng() < (R.flipChance || 0)) { R.flipped = !R.flipped; if (R.flipped) say(S, `${R.name} lands upside down` + (R.W.invert ? ', keeps driving' : R.W.invertDrive ? ', drives on but the weapon points at the floor' : ', weapon is useless now'), R.id, true); }
          R.airMax = 0; R.flipChance = 0;
        }
      }
      if (R.lifted > 0) R.lifted -= DT;
      // pit
      if (S.arena.pit && R.airborne <= 0 && !R.inPit) {
        const p = R.body.getPosition();
        if (Math.abs(p.x) < PIT && Math.abs(p.y) < PIT) { R.inPit = S.t; R.body.setLinearVelocity(V(0, 0)); R.body.setAngularVelocity(0); R.body.setType('static'); if (R.blade) { R.blade.body.setType('static'); } if (R.ball) { R.ball.body.setType('static'); R.flailArm.setType('static'); } for (const q of R.parts) if (q.sep && q.attached) q.body.setType('static'); for (const Q of S.robots) if (Q.carry && (Q.carry.robot === R || Q === R)) { if (Q.carry.joint) S.world.destroyJoint(Q.carry.joint); Q.carry = null; } ko(S, R, 'fell into the pit'); }
      }
      // count-out: no way left to drive
      if (R.alive && R.flipped && !R.W.invert && R.airborne <= 0 && !(R.spec.weapon === 'hammer' && R.wmotor.hp > 0) && S.rng() < (R.spec.shape === 'round' ? 0.8 : R.spec.shape === 'chamfer' ? 0.3 : 0.12) * DT) { R.flipped = false; R.airborne = 0.25; say(S, R.spec.shape === 'round' ? `${R.name} rolls its round shell back over` : `${R.name} wriggles back onto its wheels`, R.id); }
      if (R.alive) { if (!canDrive(R) || power(R) <= 0) { R.noDrive += DT; if (R.noDrive > 6) ko(S, R, R.flipped && !R.W.invert && !R.W.invertDrive ? 'stuck upside down, counted out' : 'immobilised (no working wheels), counted out'); } else R.noDrive = 0; }
      // refs count out a robot that shows no controlled movement for 12 s (not while it is being pinned or attacked up close)
      if (R.alive && S.step % 120 === 0) {
        const q = R.body.getPosition(); (R.trail = R.trail || []).push([q.x, q.y]); if (R.trail.length > 13) R.trail.shift();
        const eq = R.enemy.body.getPosition(), near = Math.hypot(eq.x - q.x, eq.y - q.y) < R.hl + R.enemy.hl + 0.7;
        const crippled = R.spec.drive === 'legs' ? R.slots.filter(s2 => alivePart(s2.wheel) && s2.motor.hp > 0).length < 3 : R.slots.some(s2 => !(alivePart(s2.wheel) && s2.motor.hp > 0));
        if (R.trail.length === 13 && crippled && !near && !R.grab) { let mx = 0; for (const t of R.trail) mx = Math.max(mx, Math.hypot(t[0] - q.x, t[1] - q.y)); if (mx < 0.45) ko(S, R, 'crippled, no controlled movement for 12 s, counted out'); }
      }
      // aggression for the judges: closing in on the enemy
      if (R.alive && R.enemy.alive) { const p = R.body.getPosition(), q = R.enemy.body.getPosition(), v = R.body.getLinearVelocity(), dx = q.x - p.x, dy = q.y - p.y, dd = Math.hypot(dx, dy) || 1; if (dd < 1.8 && (v.x * dx + v.y * dy) / dd > 0.25) R.stats.aggr = (R.stats.aggr || 0) + DT; }
    }
    S.crates = S.crates.filter(c => !c.taken && (c.life -= DT) > 0);
    if (ARC.crates && !S.over && S.t >= S.nextCrate) { S.nextCrate = S.t + 13 + S.rng() * 6; spawnCrate(S); }
    if (ARC.events && !S.over) arenaEvents(S);
    // floor saws: up 2 s, down 2 s
    for (const s of S.sawState) {
      s.t += DT; const ph = s.t % 4; s.up = ph < 1.5; s.spin += DT * (s.up ? 40 : 4);
      if (!s.up || S.step % 6) continue;
      for (const part of partsAt(S, s.x, s.y, s.r, null)) {
        const R = part.robot; if (R.airborne > 0 || !part.attached) continue;
        const c = centroid(part.verts), wp = part.body.getWorldPoint(V(c[0], c[1]));
        if (Math.hypot(wp.x - s.x, wp.y - s.y) > s.r + 0.08) continue;
        hit(S, part, 1.1 * hzK(R), { cause: 'floorsaw', lp: c, blp: part.body === R.body ? c : null, x: wp.x, y: wp.y, ignoreThr: true, src: R.enemy });
        part.body.applyLinearImpulse(V((S.rng() - 0.5) * 30, (S.rng() - 0.5) * 30), wp, true);
        R.lifted = Math.max(R.lifted, 0.2);
        S.fx.push({ type: 'spark', x: wp.x, y: wp.y, power: 20 });
      }
    }
    // debris over the pit falls in; loose wheels roll
    for (const d of S.debris) {
      if (d.gone) continue;
      const b = d.body, p = b.getPosition();
      if (S.arena.pit && Math.abs(p.x) < PIT && Math.abs(p.y) < PIT) { d.gone = true; d.fellT = S.t; S.world.destroyBody(b); continue; }
      if (d.wheelRoll) { // a loose wheel keeps rolling along its own axis
        const right = b.getWorldVector(V(0, 1)), v = b.getLinearVelocity(), vl = v.x * right.x + v.y * right.y;
        const j = -vl * b.getMass() * 0.25; b.applyLinearImpulse(V(right.x * j, right.y * j), b.getWorldCenter(), true);
        const fwd = b.getWorldVector(V(1, 0)); d.spin = (d.spin || 0) + (v.x * fwd.x + v.y * fwd.y) * DT / 0.07;
      }
    }
    S.debris = S.debris.filter(d => !d.gone || d.fellT);
  }

  // ---------- power-ups ----------
  const CRATES = [['nitro', 3], ['overcharge', 3], ['repair', 2], ['shield', 2]];
  function spawnCrate(S) {
    for (let k = 0; k < 25; k++) {
      const lim = Math.min(HALF - S.sq.x, HALF - S.sq.y) - 1.1, x = (S.rng() * 2 - 1) * lim, y = (S.rng() * 2 - 1) * lim;
      if (S.arena.pit && Math.abs(x) < PIT + 0.6 && Math.abs(y) < PIT + 0.6) continue;
      if (S.robots.some(R => { const p = R.body.getPosition(); return Math.hypot(p.x - x, p.y - y) < 1.2; })) continue;
      if (S.sawState.some(sw => Math.hypot(sw.x - x, sw.y - y) < 0.9)) continue;
      let r = S.rng() * 10, type = 'nitro'; for (const [t, wgt] of CRATES) { if ((r -= wgt) < 0) { type = t; break; } }
      S.crates.push({ x, y, type, life: 12, t0: S.t }); S.fx.push({ type: 'crate', x, y }); say(S, `A ${type} crate drops into the arena`, null); return;
    }
  }
  function pickUp(S, R, cr) {
    cr.taken = true; const p = R.body.getPosition();
    if (cr.type === 'nitro') { R.nitro = 5; callout(S, 'NITRO!', p.x, p.y, true); }
    else if (cr.type === 'overcharge') { R.over = 6; callout(S, 'OVERCHARGE!', p.x, p.y, true); }
    else if (cr.type === 'shield') { R.shield = 60; R.shieldT = 10; callout(S, 'SHIELD!', p.x, p.y, true); }
    else { R.chassis.hp = Math.min(R.chassis.maxHp, R.chassis.hp + R.chassis.maxHp * 0.35); for (const q of R.internals) if (q.hp > 0) { q.hp = Math.min(q.maxHp, q.hp + q.maxHp * 0.3); q.heat = 0; } for (const q of R.parts) if (q.attached && q.hp > 0) q.hp = Math.min(q.maxHp, q.hp + q.maxHp * 0.4); R.battery.fire = 0; callout(S, 'REPAIRED!', p.x, p.y, true); }
    say(S, `${R.name} grabs the ${cr.type} crate`, R.id, true); S.fx.push({ type: 'pickup', x: cr.x, y: cr.y, kind: cr.type });
  }
  // ---------- arena events: closing walls, floor bumpers, ceiling hammer ----------
  function arenaEvents(S) {
    const sudden = S.t > S.timeLimit - 30;
    if (!S.evt && S.t >= S.nextEvt && S.robots.filter(R => R.alive).length >= 2) {
      const types = ['walls', 'bumpers', 'hammer'], type = types[Math.floor(S.rng() * 3)];
      if (type === 'walls') { S.evt = { type, axis: S.rng() < 0.5 ? 'x' : 'y', t: 0, dur: 11 }; callout(S, 'WALLS CLOSING!', 0, 0, true); say(S, 'Arena: the walls are closing in!', null, true); }
      else if (type === 'bumpers') { const pts = []; for (let k = 0; k < 4; k++) { const al = S.robots.filter(Q => Q.alive), R = al[k % al.length], p = R.body.getPosition(), v = R.body.getLinearVelocity(); pts.push([clamp(p.x + v.x * 0.8 + (S.rng() - 0.5) * 1.6, -HALF + 0.8, HALF - 0.8), clamp(p.y + v.y * 0.8 + (S.rng() - 0.5) * 1.6, -HALF + 0.8, HALF - 0.8), 0.45]); } S.evt = { type, t: 0, warn: 1.2, dur: 1.8, warnPts: pts }; callout(S, 'FLOOR BUMPERS!', 0, 0, true); say(S, 'Arena: floor bumpers armed', null, true); }
      else { const al = S.robots.filter(Q => Q.alive), R = al[Math.floor(S.rng() * al.length)], p = R.body.getPosition(), v = R.body.getLinearVelocity(); S.evt = { type, t: 0, warn: 1.5, dur: 2.1, warnPts: [[clamp(p.x + v.x * 1.2, -HALF + 0.7, HALF - 0.7), clamp(p.y + v.y * 1.2, -HALF + 0.7, HALF - 0.7), 0.6]] }; callout(S, 'CEILING HAMMER!', 0, 0, true); say(S, 'Arena: the ceiling hammer is coming down', null, true); }
    }
    const E = S.evt; if (!E) { for (const w of S.walls) w.body.setLinearVelocity(V(0, 0)); return; }
    E.t += DT;
    if (E.type === 'walls') {
      const t = E.t, want = t < 2.5 ? 1.1 * t / 2.5 : t < 8.5 ? 1.1 : t < 11 ? 1.1 * (11 - t) / 2.5 : 0;
      for (const w of S.walls) { if (w.axis !== E.axis) { w.body.setLinearVelocity(V(0, 0)); continue; } const pos = w.body.getPosition(), cur = w.axis === 'x' ? (w.home[0] - pos.x) * w.sgn : (w.home[1] - pos.y) * w.sgn; const vel = clamp((want - cur) / DT, -0.6, 0.6) * -w.sgn; w.body.setLinearVelocity(w.axis === 'x' ? V(vel, 0) : V(0, vel)); S.sq[w.axis] = (S.arena.inset || 0) + Math.max(0, cur); }
      if (t >= E.dur + 0.6) { for (const w of S.walls) w.body.setLinearVelocity(V(0, 0)); S.sq.x = S.sq.y = S.arena.inset || 0; S.evt = null; }
    } else if (E.type === 'bumpers') {
      if (!E.fired && E.t >= E.warn) { E.fired = true;
        for (const q of E.warnPts) { S.fx.push({ type: 'piston', x: q[0], y: q[1] });
          for (const R of S.robots) { const p = R.body.getPosition(); if (R.airborne <= 0 && !R.inPit && Math.hypot(p.x - q[0], p.y - q[1]) < q[2] + 0.2) { const a = S.rng() * TAU; knock(R, Math.cos(a) * 80, Math.sin(a) * 80); R.body.applyAngularImpulse((S.rng() - 0.5) * 40, true); launch(S, R, 0.75, null); R.thrownBy = R.enemy; callout(S, 'SENT FLYING!', p.x, p.y, true); } }
          for (const d of S.debris) if (!d.gone) { const p = d.body.getPosition(); if (Math.hypot(p.x - q[0], p.y - q[1]) < 0.6) d.body.applyLinearImpulse(V((S.rng() - 0.5) * 8, (S.rng() - 0.5) * 8), p, true); } }
      }
      if (E.t >= E.dur) S.evt = null;
    } else if (E.type === 'hammer') {
      if (!E.fired && E.t >= E.warn) { E.fired = true; const [x, y, r] = E.warnPts[0];
        S.fx.push({ type: 'slam', x, y, power: 40 }); S.fx.push({ type: 'scorch', x, y, r: 0.4 });
        S.world.queryAABB(pl.AABB(V(x - r, y - r), V(x + r, y + r)), fx => { const u = fx.getUserData(); if (!u || !u.part) return true; const part = u.part, c = centroid(part.verts), wp = part.body.getWorldPoint(V(c[0], c[1])); if (Math.hypot(wp.x - x, wp.y - y) > r) return true; if (part.attached && !part.robot.inPit) hit(S, part, 30, { cause: 'ceiling', top: true, lp: c, blp: part.body === part.robot.body ? c : null, x: wp.x, y: wp.y, pen: 1.2, src: part.robot.enemy }); else if (!part.attached) part.body.applyLinearImpulse(V((S.rng() - 0.5) * 6, (S.rng() - 0.5) * 6), wp, true); return true; });
        for (const R of S.robots) { const p = R.body.getPosition(); if (Math.hypot(p.x - x, p.y - y) < r + 0.2) R.lifted = Math.max(R.lifted, 0.5); }
      }
      if (E.t >= E.dur) S.evt = null;
    }
    if (!S.evt) S.nextEvt = S.t + (sudden ? 7 : 16 + S.rng() * 6);
  }

  // ---------- ROBOCUS 2.0 live combat cards: commands applied at a given step (deterministic) ----------
  // command(S, {type, robot (index), x, y, crate, by, tick}) queues a card; tick defaults to the next step.
  const LIVE = {
    trigger: { target: 'bot', label: 'Remote Trigger' }, waypoint: { target: 'arena', label: 'Pilot Waypoint', own: true }, overclock: { target: 'bot', label: 'Target Overclock', own: true },
    field_eng: { target: 'bot', label: 'Field Engineer', own: true }, oil: { target: 'arena', label: 'Oil Canister' }, emp: { target: 'arena', label: 'EMP Grenade' },
    hammer: { target: 'arena', label: 'Call the Hammer' }, launcher: { target: 'arena', label: 'Floor Launcher' }, supply: { target: 'arena', label: 'Supply Drop' },
    chiphack: { target: 'bot', label: 'Chip Hack' }, rattle: { target: 'bot', label: 'Rattle Loose' }, hype: { target: 'bot', label: 'Hype Surge', own: true },
    magnet: { target: 'arena', label: 'Electromagnet' }, smoke: { target: 'arena', label: 'Smoke Bomb' },
    spikes: { target: 'arena', label: 'Floor Spikes' },
  };
  // live card strengths (the game's BAL.live sets these; the defaults are the cards as designed)
  const LIVE_K = { overclockS: 3.5, fieldHp: 18, empStun: 0.9, empDmg: 5, oilS: 8, rattleLid: 0.3, hypeS: 6, magnetS: 2, smokeS: 5, supplyS: 12, spikesWarn: 0.8, spikesS: 4, spikesR: 0.7, spikesDps: 9, spikesWheel: 14 };
  function command(S, c) { S.cmdQ = S.cmdQ || []; S.cmdQ.push(Object.assign({ tick: S.step + 1 }, c)); }
  function magnets(S) {
    for (const m of S.magnets) {
      m.life -= DT;
      for (const R of S.robots) { if (R.airborne > 0) continue; const p = R.body.getPosition(), dx = m.x - p.x, dy = m.y - p.y, d = Math.hypot(dx, dy); if (d > 2.6 || d < 0.05) continue; const f = R.body.getMass() * 7 * (1 - d / 2.6); R.body.applyForceToCenter(V(dx / d * f, dy / d * f), true); }
      for (const q of S.debris) { if (q.gone || q.attached) continue; const b = q.body, p = b.getPosition(), dx = m.x - p.x, dy = m.y - p.y, d = Math.hypot(dx, dy); if (d > 2.6 || d < 0.05) continue; const f = b.getMass() * 10 * (1 - d / 2.6); b.applyForceToCenter(V(dx / d * f, dy / d * f), true); }
      if (S.step % 12 === 0) S.fx.push({ type: 'ewall', x: m.x, y: m.y });
    }
    S.magnets = S.magnets.filter(m => m.life > 0);
  }
  function applyCmd(S, c) {
    if (c.type === 'pilot') { const P = S.robots[c.robot]; if (P) P.pilot = c.auto ? null : c.tk != null ? { tank: 1, thr: c.tk, tn: c.tn } : { d: c.d, go: c.go }; return; }   // a player drives (Draft Arena): direction d in 1/32 turns + go = throttle, or tk = forward / back (1, -1) + tn = steer (1 right, -1 left on screen); auto = hand back to the AI
    const R = c.robot != null ? S.robots[c.robot] : null, who = c.by ? c.by + ': ' : '', lab = (LIVE[c.type] || {}).label || c.type;
    const x = c.x == null ? 0 : clamp(c.x, -HALF + 0.4, HALF - 0.4), y = c.y == null ? 0 : clamp(c.y, -HALF + 0.4, HALF - 0.4);
    if (R && !R.alive) return;
    const at = R ? R.body.getPosition() : V(x, y);
    say(S, `${who}${lab}${R ? ' on ' + R.name : ''}`, R ? R.id : null, true);
    if (c.type === 'trigger' && R) { // fire the robot's module now
      const E = R.enemy, ep = E.body.getPosition(), dx = ep.x - at.x, dy = ep.y - at.y, d = Math.hypot(dx, dy) || 0.01, m = R.mod;
      if (!R.module || R.module.hp <= 0 || m === 'none') { callout(S, 'NOTHING HAPPENS', at.x, at.y, false); return; }
      if (m === 'emp') { if (d < 2.2) { E.stun = Math.max(E.stun, 1.8 * pkQ('emp', R)); for (const dd of E.drones) dd.off = Math.max(dd.off, 2.5); } S.fx.push({ type: 'emp', x: at.x, y: at.y, robot: R.id }); callout(S, 'EMP!', at.x, at.y, true); }
      else if (m === 'grapple') { if (d < 3.6) { const mE = E.body.getMass(); knock(E, -dx / d * mE * 3.2, -dy / d * mE * 3.2); S.fx.push({ type: 'grapple', robot: R.id, x: ep.x, y: ep.y }); } callout(S, 'YOINK!', ep.x, ep.y, true); }
      else if (m === 'jets') { const a = Math.atan2(-dy, -dx) + 0.6; R.body.setLinearVelocity(V(Math.cos(a) * 5.2, Math.sin(a) * 5.2)); R.airborne = 0.42; R.airMax = 0.3; S.fx.push({ type: 'jets', x: at.x, y: at.y }); callout(S, 'JUMP JETS!', at.x, at.y, true); }
      else if (m === 'oil') { S.oils.push({ x: at.x, y: at.y, r: 0.7, life: 7, owner: R }); callout(S, 'OIL!', at.x, at.y, true); }
      else if (m === 'mines') { S.mines.push({ x: at.x, y: at.y, owner: R, arm: 0.6 }); callout(S, 'MINE!', at.x, at.y, true); }
      else if (m === 'smoke') { S.smokes.push({ x: at.x, y: at.y, r: 1.3, life: 4, owner: R }); S.fx.push({ type: 'smokebomb', x: at.x, y: at.y }); callout(S, 'SMOKE!', at.x, at.y, true); }
      else if (m === 'shield') { R.eSh = R.eShMax; R.shieldFlash = 0.3; callout(S, 'SHIELD UP!', at.x, at.y, true); }
      else if (m === 'repair') { const ch = R.chassis; ch.hp = Math.min(ch.maxHp, ch.hp + 15); callout(S, 'PATCHED!', at.x, at.y, true); }
      else if (m === 'quantum') { R.quantumT = Math.max(R.quantumT || 0, 2); callout(S, 'QUANTUM!', at.x, at.y, true); }
      else if (m === 'popper') { if (d < R.hl + E.hl + 0.6) { knock(E, dx / d * 60, dy / d * 60); launch(S, E, 0.35, R); E.stun = Math.max(E.stun, 0.8); } callout(S, 'POP!', at.x, at.y, true); }
      else if (m === 'boom') { if (!R.boomUsed) { R.boomUsed = true; R.boomArm = 4; } callout(S, 'SELF-DESTRUCT!', at.x, at.y, true); }
      R.modCd = Math.max(R.modCd, 3);
    } else if (c.type === 'waypoint' && R) { R.wp = { x, y, t: 3 }; S.fx.push({ type: 'ewall', x, y }); callout(S, 'GO THERE!', x, y, false); }
    else if (c.type === 'overclock' && R) { R.nitro = Math.max(R.nitro || 0, LIVE_K.overclockS); callout(S, 'OVERCLOCK!', at.x, at.y, true); }
    else if (c.type === 'field_eng' && R) { // clear jams and stalls, put out fires, patch 18 HP into the worst parts
      if (R.wmotor) R.wmotor.jam = 0; for (const s2 of R.slots) { s2.motor.stuck = 0; if (s2.motor.hp > 0) s2.motor.heat = 0; } R.glitch = 0; R.battery.fire = 0; R.stun = 0;
      const ch = R.chassis; ch.hp = Math.min(ch.maxHp, ch.hp + LIVE_K.fieldHp);
      const worst = R.internals.filter(q => q.hp > 0 && q.hp < q.maxHp).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]; if (worst) worst.hp = Math.min(worst.maxHp, worst.hp + LIVE_K.fieldHp);
      S.fx.push({ type: 'pickup', x: at.x, y: at.y, kind: 'repair' }); callout(S, 'FIELD FIX!', at.x, at.y, true);
    }
    else if (c.type === 'oil') { S.oils.push({ x, y, r: 0.75, life: LIVE_K.oilS, owner: null }); callout(S, 'OIL SPILL!', x, y, true); }
    else if (c.type === 'emp') {
      S.fx.push({ type: 'emp', x, y }); callout(S, 'EMP!', x, y, true);
      for (const Q of S.robots) { if (!Q.alive) continue; const p = Q.body.getPosition(); if (Math.hypot(p.x - x, p.y - y) > 1.0 + Q.hl) continue; Q.stun = Math.max(Q.stun, LIVE_K.empStun); hit(S, Q.chassis, LIVE_K.empDmg, { cause: 'emp', x: p.x, y: p.y }); for (const dd of Q.drones) dd.off = Math.max(dd.off, 2.5); }
    }
    else if (c.type === 'hammer' || c.type === 'launcher') {
      const e = c.type === 'hammer' ? { type: 'hammer', t: 0, warn: 1.1, dur: 1.7, warnPts: [[x, y, 0.6]], card: true } : { type: 'bumpers', t: 0, warn: 0.9, dur: 1.5, warnPts: [[x, y, 0.55]], card: true };
      S.cardEvt = S.cardEvt || []; S.cardEvt.push(e); callout(S, c.type === 'hammer' ? 'HAMMER CALLED!' : 'LAUNCHER ARMED!', x, y, true);
    }
    else if (c.type === 'supply') { const type = ['nitro', 'overcharge', 'repair', 'shield'].includes(c.crate) ? c.crate : 'repair'; S.crates.push({ x, y, type, life: LIVE_K.supplyS, t0: S.t }); S.fx.push({ type: 'crate', x, y }); callout(S, 'SUPPLY DROP!', x, y, true); }
    else if (c.type === 'chiphack' && R) {
      if (R.chipExposed && R.chipPart.hp > 0) chipFx(S, R, 18); else { R.glitch = Math.max(R.glitch, 1.6); callout(S, 'HACKED!', at.x, at.y, true); }
      S.fx.push({ type: 'chipzap', robot: R.id });
    }
    else if (c.type === 'rattle' && R) { if (R.lid.attached) { R.lid.hp = Math.min(R.lid.hp, R.lid.maxHp * LIVE_K.rattleLid); R.lid.state = 'loose'; } callout(S, 'BOLTS LOOSE!', at.x, at.y, true); }
    else if (c.type === 'hype' && R) { R.hype = 0; R.rage = LIVE_K.hypeS; callout(S, 'RAGE!', at.x, at.y, true); }
    else if (c.type === 'magnet') { S.magnets = S.magnets || []; S.magnets.push({ x, y, life: LIVE_K.magnetS }); callout(S, 'MAGNET!', x, y, true); }
    else if (c.type === 'smoke') { S.smokes.push({ x, y, r: 1.3, life: LIVE_K.smokeS, owner: null, any: true }); S.fx.push({ type: 'smokebomb', x, y }); callout(S, 'SMOKE!', x, y, true); }
    else if (c.type === 'spikes') { S.spikes = S.spikes || []; S.spikes.push({ x, y, r: LIVE_K.spikesR, t: 0, warn: LIVE_K.spikesWarn, dur: LIVE_K.spikesS }); callout(S, 'SPIKES INCOMING!', x, y, true); }
  }
  // Floor Spikes (live card): a warning ring, then spikes for spikesS seconds that hurt the chassis and puncture wheels.
  // Only runs once the card was played (S.spikes is created then), so other fights stay bit-identical.
  function spikes(S) {
    for (const k of S.spikes) {
      k.t += DT;
      if (k.t < k.warn) continue;
      if (!k.up) { k.up = true; callout(S, 'SPIKES!', k.x, k.y, true); }
      for (const R of S.robots) {
        if (!R.alive || R.airborne > 0 || R.inPit || R.house) continue;
        const p = R.body.getPosition(); if (Math.hypot(p.x - k.x, p.y - k.y) > k.r + R.hl * 0.5) continue;
        hit(S, R.chassis, LIVE_K.spikesDps * DT, { cause: 'spikes', x: p.x, y: p.y, noPen: true });
        for (const s2 of R.slots) if (alivePart(s2.wheel)) hit(S, s2.wheel, LIVE_K.spikesWheel * DT, { cause: 'spikes', x: p.x, y: p.y, noPen: true });
        if (S.step % 10 === 0) S.fx.push({ type: 'spark', x: p.x, y: p.y, power: 8 });
      }
    }
    S.spikes = S.spikes.filter(k => k.t < k.warn + k.dur);
  }
  // ---------- main step ----------
  // =====================================================================================================
  // ROBOCUS 2.0 LEVEL 4: the end-game robots (Kev, 8 Nov; plan in docs/robocus-2.0-level4-plan.md).
  // The level comes from exotic mechanisms and smarter driving, not from bigger damage/HP knobs.
  // Everything in this block only runs for the level 4 weapons and the legs drive, so every existing
  // fight stays bit-identical (tools/damage-lab/l4-regress.js).
  // L4W[weapon] = { build(S, R, k), ok(R), step(S, R, c), think(S, R, c) -> {tx, ty, speed} | null, drive(S, R, c) -> [L, R] | null }
  // =====================================================================================================
  const L4W = {};
  // weapons tall enough to hit a raised arm (Hydra, Angler) as it passes over a robot
  const HIGHHIT = { record: 1, blade: 1, ball: 1, shell: 1, sweeper: 1, tail: 1, vdisc: 1, buzz: 1, clapper: 1, twinsaw: 1, orbdisc: 1, hydra: 1, angler: 1, gmsaw: 1 };
  const MAGNETIC = { steel: 1, spiked: 1, spring: 1 }; // bumper materials the electromagnet pulls (rubber and fibreglass don't)
  const SPINNY = { jukebox: 1, spinner: 1, drum: 1, vdisc: 1, shell: 1, flail: 1, batram: 1, orbiter: 1, angler: 1, lodestone: 1, buzzsaw: 1, sawrocket: 1, twinsaw: 1 };
  const BIGSPIN = { spinner: 1, shell: 1, vdisc: 1, flail: 1 };
  const FLIPME = { jukebox: 1, drum: 1, vdisc: 1, batram: 1, angler: 1, lodestone: 1, lifter: 1, trebuchet: 1, clapper: 1, crusher: 1, glove: 1, corkscrew: 1, spear: 1, sawrocket: 1, buzzsaw: 1, twinsaw: 1, harpoon: 1, hammer: 1, fangs: 1 }; // front-weapon robots a flipper gets under
  const l4front = (R, dx, dy) => R.body.getWorldPoint(V(R.hl + dx, dy));
  // drive a revolute joint to a target angle (P-controller on the motor)
  function jointTo(J, target, gain, torque, vmax) { if (!J) return; const e = wrap(target - J.getJointAngle()); J.setMotorSpeed(clamp(e * gain, -(vmax || 30), vmax || 30)); J.setMaxMotorTorque(torque); }
  // two-link inverse kinematics: joint angles that put the tip at (x, y) in the base frame
  function ik2(x, y, L1, L2, elbow) {
    const d = clamp(Math.hypot(x, y), Math.abs(L1 - L2) + 0.03, L1 + L2 - 0.005), c2 = clamp((d * d - L1 * L1 - L2 * L2) / (2 * L1 * L2), -1, 1), q2 = elbow * Math.acos(c2);
    return [Math.atan2(y, x) - Math.atan2(L2 * Math.sin(q2), L1 + L2 * Math.cos(q2)), q2];
  }
  // articulated chain: segments on motorised hinges, built at the given relative angles. Losing a segment drops everything beyond it.
  function chainArm(S, R, k, o) {
    const body = k.body, out = []; let prev = body, ax = o.base[0], ay = o.base[1], a = 0;
    o.segs.forEach((sg, i) => {
      a += o.angs[i];
      const ca = Math.cos(a), sa = Math.sin(a), c = body.getWorldPoint(V(ax + ca * sg.len / 2, ay + sa * sg.len / 2));
      const sb = S.world.createBody({ type: 'dynamic', position: c, angle: body.getAngle() + a, bullet: !!sg.bullet, angularDamping: 0.6, linearDamping: 0.3 });
      const vs = sg.verts || rect(0, 0, sg.len / 2, sg.w);
      const q = k.addPart(o.key, sg.label, 'weapon', vs, { mass: sg.mass, hp: sg.hp, sharp: sg.sharp || 0.5, tough: sg.tough || 0.3, rest: 0.2, friction: 0.4, body: sb, z: 3 });
      q.home = vs.map(v => [ax + ca * (v[0] + sg.len / 2) - sa * v[1], ay + sa * (v[0] + sg.len / 2) + ca * v[1]]);
      q.joint = S.world.createJoint(pl.RevoluteJoint({ enableMotor: true, motorSpeed: 0, maxMotorTorque: sg.torque || 20, referenceAngle: 0 }, prev, sb, body.getWorldPoint(V(ax, ay))));
      q.sep = true; q.high = !!o.high; q.seg = i; q.len = sg.len;
      if (out.length) out[out.length - 1].child = q; out.push(q); prev = sb;
      ax += ca * sg.len; ay += sa * sg.len;
    });
    return out;
  }
  // a spinning blade body cuts whatever it touches and throws it along its edge
  function grind(S, R, part, sf, dmg, cause, knockK) {
    if (part.warp) dmg *= 1 - 0.6 * part.warp / WRP.max;
    const sb = part.body, spin = sb.getAngularVelocity() - R.body.getAngularVelocity(); let bit = null;
    for (let ce = sb.getContactList(); ce; ce = ce.next) {
      const cc = ce.contact; if (!cc.isTouching()) continue;
      const fo = cc.getFixtureA().getBody() === sb ? cc.getFixtureB() : cc.getFixtureA(), u = fo.getUserData() || {};
      const wm = cc.getWorldManifold(null); if (!wm || !wm.points.length) continue; const cp = wm.points[0], sc = sb.getPosition();
      let tx2 = -(cp.y - sc.y), ty2 = cp.x - sc.x; const tl = Math.hypot(tx2, ty2) || 1; tx2 = tx2 / tl * Math.sign(spin); ty2 = ty2 / tl * Math.sign(spin);
      if (u.part && u.part.attached && u.part.robot !== R) {
        const T = u.part.robot, lp = u.part.body.getLocalPoint(cp); bit = u.part;
        hit(S, u.part, dmg * DT * sf, { src: R, cause, lp: [lp.x, lp.y], blp: u.part.body === T.body ? [lp.x, lp.y] : null, x: cp.x, y: cp.y, ignoreThr: true, pen: 0.9 });
        knock(T, tx2 * knockK * sf * DT * ARC.knock, ty2 * knockK * sf * DT * ARC.knock, cp);
        if (S.step % 3 === 0) S.fx.push({ type: 'spark', x: cp.x, y: cp.y, power: 14, nx: tx2, ny: ty2 });
      } else if (u.part && !u.part.attached) u.part.body.applyLinearImpulse(V(tx2 * 2 * sf, ty2 * 2 * sf), cp, true);
      else if (u.drone && u.drone.alive && u.drone.owner !== R) damageDrone(S, u.drone, dmg * DT * sf, R, cp.x, cp.y);
    }
    return bit;
  }
  // a lamp on the robot (body frame). mode: on / pulse / strobe / chase / state (brightness from R.fx[src]) / beacon / eyes
  function lamp(R, x, y, col, mode, o) { (R.lamps = R.lamps || []).push(Object.assign({ x, y, r: 0.026, col, mode }, o || {})); }
  // ---- the Tactician: what a clever driver can read off the enemy (nothing here is hidden information) ----
  function readEnemy(S, R) {
    const E = R.enemy, w = E.spec.weapon, ok = weaponOk(E);
    let spin = 1;
    if (E.blade || w === 'flail' || w === 'shell') spin = E.bladeW / (E.bladeMax || 1);
    else if (E.tool && E.tool.key === 'drum') spin = E.drumE || 0;
    else if (w === 'vdisc') spin = E.vE || 0;
    else if (E.buzz) spin = Math.abs(E.buzzW || 0) / (E.buzzMax || 110);
    else if (E.records) spin = E.l4.rpm || 0;
    else if (E.discs) spin = E.l4 && E.l4.mode === 'out' ? 1 : 0.2;
    let reload = Math.max(0, E.cool || 0); if (w === 'flipper' && E.gas <= 0) reload = 9;
    const busy = !!(E.grab || E.carry || E.tether || E.clampT > 0 || E.punching > 0 || E.swing > 0 || E.recover > 0 || (E.l4 && E.l4.busy));
    const p = R.body.getPosition(), ep = E.body.getPosition(), rel = Math.abs(wrap(Math.atan2(p.y - ep.y, p.x - ep.x) - E.body.getAngle()));
    const front = frontTool(w), inArc = rel < (front ? 1.3 : 0.9);
    const helpless = E.stun > 0 || (E.flipped && !E.W.invert) || E.chipFreeze > 0 || E.airborne > 0.1;
    const weak = !ok || helpless || (SPINNY[w] && spin < 0.4) || reload > 0.6 || busy || !inArc;
    return { ok, spin, reload, busy, inArc, weak, helpless, spinny: !!SPINNY[w], lid: E.lid.attached, lidLoose: E.lid.state === 'loose', chip: E.chipExposed && E.chipPart.hp > 0,
      crippled: E.slots.some(s => !(alivePart(s.wheel) && s.motor.hp > 0)), drones: (E.drones || []).some(d => d.alive), magnetic: !!MAGNETIC[E.bumper], heavy: E.body.getMass() / R.body.getMass() };
  }
  // holding a robot (drill, magnet, fangs): drag it to the nearest hazard or wall
  function l4Drag(S, R, ep) { const hz = nearestHazard(S, ep.x, ep.y), p = R.body.getPosition(), hx = hz[0] - ep.x, hy = hz[1] - ep.y, hl = Math.hypot(hx, hy) || 1; return { tx: p.x + hx / hl * 2, ty: p.y + hy / hl * 2, speed: 1 }; }
  function weldForce(J) { try { const f = J.getReactionForce(1 / DT); return Math.hypot(f.x, f.y) || 0; } catch (e) { return 0; } }
  function partInFront(S, R, xs, ys) { for (const x of xs) for (const y of ys) { const q = l4front(R, x, y), t = topPartAt(S, q.x, q.y, R); if (t && t.robot !== R) return t; } return null; }
  function spinningPart(q) { const T = q.robot; return (q.key === 'record' && q.state === 'table' && Math.abs(q.spin || 0) > 40) || (q.key === 'blade' && T.bladeW > 25) || (q.key === 'drum' && T.drumE > 0.4) || (q.key === 'vdisc' && T.vE > 0.4) || (q.key === 'shell' && T.bladeW > 12) || (q.key === 'orbdisc' && !q.docked) || (q.key === 'buzz' && Math.abs(T.buzzW || 0) > 40) || (q.key === 'gmsaw' && Math.abs(q.spin || 0) > 40); }

  // ---------------- CORKSCREW: a boring drill on a ram rail. Grinds, anchors after 0.8 s of biting, then bores inwards ----------------
  L4W.corkscrew = {
    build(S, R, k) {
      const { body, hl, hw } = k, gx = hl + 0.04;
      const rb = S.world.createBody({ type: 'dynamic', position: body.getWorldPoint(V(gx, 0)), angle: body.getAngle(), linearDamping: 0.3, angularDamping: 2, bullet: true });
      const hv = [[-0.1, -0.1], [0.06, -0.09], [0.2, -0.055], [0.34, 0], [0.2, 0.055], [0.06, 0.09], [-0.1, 0.1]];
      R.auger = k.addPart('auger', 'Drill auger', 'weapon', hv, { mass: 9, hp: 190, sharp: 1.1, tough: 0.22, rest: 0.1, friction: 0.7, body: rb, z: 2 });
      R.auger.home = hv.map(v => [v[0] + gx, v[1]]);
      R.ajoint = S.world.createJoint(pl.PrismaticJoint({ enableLimit: true, lowerTranslation: 0, upperTranslation: 0.3, enableMotor: true, maxMotorForce: 800, motorSpeed: -2 }, body, rb, body.getWorldPoint(V(gx, 0)), body.getWorldVector(V(1, 0))));
      R.auger.sep = true; R.auger.joint = R.ajoint; R.auger.jname = 'ajoint';
      R.wmotor = k.addInt('wmotor', 'Drill motor', [0.35 * hl, 0], 45);
      R.l4 = { mode: 'idle', t: 0, bite: 0, depth: 0, spin: 0 };
      for (let i = 0; i < 5; i++) lamp(R, (0.45 - i * 0.2) * hl, 0, '#FF5A3C', 'state', { src: 'depth', at: i / 5, r: 0.024 });
      lamp(R, -0.72 * hl, -0.62 * hw, '#7CFF6B', 'state', { src: 'ready' }); lamp(R, -0.72 * hl, 0.62 * hw, '#7CFF6B', 'state', { src: 'ready' });
    },
    ok: R => alivePart(R.auger),
    step(S, R, c) {
      const st = R.l4, J = R.ajoint, E = c.E, on = c.ok && c.mf0 > 0, P = Math.min(1, c.pw);
      st.spin += DT * (on ? 70 * P : 0); R.fx.depth = st.mode === 'anchor' ? 0.2 + 0.8 * st.depth : st.bite / 0.8 * 0.2; R.fx.ready = on && R.cool <= 0 && st.mode === 'idle' ? 1 : 0;
      if (!J) { if (R.grab) { S.world.destroyJoint(R.grab.joint); R.grab = null; } return; }
      if (st.mode === 'anchor') {
        const g = R.grab, T = g.robot; st.t -= DT; st.depth = Math.min(1, st.depth + DT / 2.0); st.busy = true;
        T.lifted = Math.max(T.lifted, 0.12); T.drilled = 0.12;
        if (S.step % 12 === 0) T.body.applyAngularImpulse((S.rng() - 0.5) * 10 * T.body.getMass() / 100, true); // turned on the spit
        const fl = weldForce(g.joint);
        if (on) {
          const ap = T.body.getWorldPoint(V(st.alp[0], st.alp[1]));
          let tgt = alivePart(st.part) && st.depth <= 0.3 ? st.part : T.chassis, inner = false;
          if (st.depth > 0.62) { tgt = nearestInternal(T, st.alp) || (T.battery.hp > 0 ? T.battery : T.radio); inner = true; if (!st.cored) { st.cored = true; callout(S, 'CORED!', ap.x, ap.y, true); say(S, `${R.name} drills right into ${T.name}'s ${tgt.label.toLowerCase()}`, R.id, true); } }
          if (tgt) hit(S, tgt, 24 * DT * P, { src: R, cause: 'auger', lp: inner ? null : st.alp, blp: inner ? null : st.alp, x: ap.x, y: ap.y, ignoreThr: true, pen: 1.3, inner });
          if (S.step % 2 === 0) S.fx.push({ type: 'spark', x: ap.x, y: ap.y, power: 16 });
          J.setMotorSpeed(1.2); J.setMaxMotorForce(2500);
        }
        if (st.t <= 0 || !on || !T.alive || fl > 8000) {
          S.world.destroyJoint(g.joint); R.grab = null; st.mode = 'clear'; st.t = 2.6; R.cool = 2.6; st.busy = false;
          if (fl > 8000 && on) { const q = R.auger.body.getPosition(); callout(S, 'WRENCHED!', q.x, q.y, true); hit(S, R.auger, 18, { src: T, cause: 'wrench', x: q.x, y: q.y, lp: [0.1, 0], ignoreThr: true }); }
        }
        return;
      }
      if (st.mode === 'clear') { st.t -= DT; J.setMotorSpeed(-3); J.setMaxMotorForce(900); if (st.t <= 0) st.mode = 'idle'; return; }
      const reach = on && R.cool <= 0 && E.alive && partInFront(S, R, [0.4, 0.62], [0, 0.12, -0.12]);
      J.setMotorSpeed(reach ? 2.5 : -2); J.setMaxMotorForce(reach ? 2600 : 800);
      if (!on) { st.bite = 0; return; }
      let bit = null, cp0 = null;
      for (let ce = R.auger.body.getContactList(); ce; ce = ce.next) { const cc = ce.contact; if (!cc.isTouching()) continue; const fo = cc.getFixtureA().getBody() === R.auger.body ? cc.getFixtureB() : cc.getFixtureA(), u = fo.getUserData() || {}; if (!u.part || !u.part.attached || u.part.robot === R) continue; const wm = cc.getWorldManifold(null); if (!wm || !wm.points.length) continue; bit = u.part; cp0 = wm.points[0]; break; }
      if (!bit) { st.bite = Math.max(0, st.bite - DT * 2); return; }
      const T = bit.robot;
      if (spinningPart(bit)) { // a spinning weapon knocks the auger off line before it can bite
        const sd = S.rng() < 0.5 ? 1 : -1; R.auger.body.applyLinearImpulse(V(-c.fwd.y * 18 * sd, c.fwd.x * 18 * sd), R.auger.body.getPosition(), true);
        st.mode = 'clear'; st.t = 0.9; st.bite = 0; R.cool = 0.9; callout(S, 'DEFLECTED!', cp0.x, cp0.y, false); return;
      }
      const lp = bit.body.getLocalPoint(cp0);
      hit(S, bit, 11 * DT * P, { src: R, cause: 'auger', lp: [lp.x, lp.y], blp: bit.body === T.body ? [lp.x, lp.y] : null, x: cp0.x, y: cp0.y, ignoreThr: true, pen: 0.9 });
      if (S.step % 3 === 0) S.fx.push({ type: 'spark', x: cp0.x, y: cp0.y, power: 12 });
      st.bite += DT;
      if (R.foSmooth) { bit.heat += FLYOFF.Corkscrew.heatK * DT; T.lastHeater = R; foEv(R, 'rubS', DT); return; } // T71b: the smooth bar can't screw in: it rubs, and the part gets hot
      const grip = bit.body === T.body && bit.kind !== 'wheel' && bit.bumper !== 'rubber' && bit.bumper !== 'fibre' && T.airborne <= 0 && !(T.quantumT > 0);
      if (st.bite > 0.8 && grip && !R.grab) {
        const joint = S.world.createJoint(pl.WeldJoint({ frequencyHz: 6, dampingRatio: 0.7 }, R.auger.body, T.body, cp0));
        const al = T.body.getLocalPoint(cp0);
        R.grab = { robot: T, joint, t: 2.2 }; Object.assign(st, { mode: 'anchor', t: 2.2, depth: 0, part: bit, alp: [al.x, al.y], cored: false, bite: 0 });
        callout(S, 'DRILLED!', cp0.x, cp0.y, true); say(S, `${R.name}'s drill bites into ${T.name}'s ${bit.label.toLowerCase()} and anchors`, R.id, true);
      }
    },
    think(S, R, c) { return R.grab || (R.foSmooth && R.l4.bite > 0) ? l4Drag(S, R, c.ep) : null; }, // (T71b: the smooth bar pins the robot on the wall)
  };

  // ---------------- HYDRA: a three-segment strike arm on a turret ring. Folded flat on top, it unfolds over the enemy's weapon onto its lid ----------------
  const HYDRA = { L: [0.56, 0.5, 0.3], fold: [Math.PI, -2.85, 2.85], base: 0.14, reach: 1.3 };
  L4W.hydra = {
    build(S, R, k) {
      const segs = [{ len: 0.56, w: 0.045, mass: 3, hp: 120, sharp: 0.5, torque: 120, label: 'Arm root' }, { len: 0.5, w: 0.04, mass: 2.4, hp: 110, sharp: 0.5, torque: 80, label: 'Arm middle' },
        { len: 0.3, w: 0.05, mass: 6, hp: 150, sharp: 1.6, torque: 40, label: 'Strike head', bullet: true, verts: [[-0.15, -0.04], [0.07, -0.05], [0.13, -0.12], [0.17, -0.03], [0.17, 0.03], [0.13, 0.12], [0.07, 0.05], [-0.15, 0.04]] }];
      R.arms = chainArm(S, R, k, { base: [HYDRA.base, 0], angs: HYDRA.fold, segs, high: true, key: 'hydra' });
      R.ring = k.addInt('ring', 'Turret ring', [0.05 * k.hl, 0.22 * k.hw], 70, { top: true });
      R.wmotor = k.addInt('wmotor', 'Arm actuators', [-0.35 * k.hl, -0.25 * k.hw], 45);
      R.l4 = { mode: 'fold', t: 0, goal: null };
      for (let n = 0; n < 6; n++) { const an = n / 6 * TAU; lamp(R, Math.cos(an) * 0.17, Math.sin(an) * 0.17, '#FFB020', 'state', { src: 'swivel', r: 0.02 }); }
      lamp(R, k.hl * 0.82, -k.hw * 0.7, '#FF3B2B', 'state', { src: 'lock' }); lamp(R, k.hl * 0.82, k.hw * 0.7, '#FF3B2B', 'state', { src: 'lock' });
    },
    ok: R => alivePart(R.arms[2]) && R.arms.every(alivePart),
    step(S, R, c) {
      const st = R.l4, A = R.arms, b = R.body, E = c.E, on = c.ok && c.mf0 > 0, P = Math.min(1, c.pw);
      let tgtW = null;
      if (E.alive) tgtW = E.chipExposed && E.chipPart.hp > 0 ? E.body.getWorldPoint(V(E.chipPart.lp[0], E.chipPart.lp[1])) : E.body.getWorldPoint(V(-0.05 * E.hl, 0));
      let loc = tgtW ? b.getLocalPoint(tgtW) : null; if (loc) loc = V(loc.x - HYDRA.base, loc.y); // in the turret's frame
      if (loc && R.ring.hp <= 0 && Math.abs(Math.atan2(loc.y, loc.x)) > 0.6) loc = null; // ring jammed: forward strikes only
      const dl = loc ? Math.hypot(loc.x, loc.y) : 9;
      R.fx.lock = st.mode === 'reach' ? 1 : loc && dl < HYDRA.reach + 0.3 ? 0.35 : 0; R.fx.swivel = R.ring.hp > 0 ? (st.mode === 'fold' ? 0.25 : 1) : 0; R.fx.chase = st.mode === 'reach' ? 1 - st.t / 0.3 : 0;
      let pose = HYDRA.fold, gain = 9, tq = [80, 50, 24];
      if (st.mode === 'fold' && on && R.cool <= 0 && loc && dl < HYDRA.reach && dl > 0.35) { st.mode = 'reach'; st.t = 0.3; st.goal = [loc.x, loc.y]; st.busy = true; }
      if (st.mode === 'reach') {
        st.t -= DT; if (loc) st.goal = [st.goal[0] * 0.85 + loc.x * 0.15, st.goal[1] * 0.85 + loc.y * 0.15];
        const [q1, q2] = ik2(st.goal[0], st.goal[1], HYDRA.L[0], HYDRA.L[1] + 0.24, st.goal[1] >= 0 ? -1 : 1);
        pose = [q1, q2, 0]; gain = 24; tq = [300 * P, 190 * P, 90 * P];
        if (st.t <= 0) { // the head comes down
          let hp = A[2].body.getWorldPoint(V(0.08, 0)), tp = topPartAt(S, hp.x, hp.y, R);
          for (const yy of [0.09, -0.09]) if (!tp) { const q = A[2].body.getWorldPoint(V(0.08, yy)); tp = topPartAt(S, q.x, q.y, R); if (tp) hp = q; } // the head is wide
          if (tp && tp.robot.alive) {
            const T = tp.robot, lp = tp.body.getLocalPoint(hp);
            hit(S, tp, 30 * P, { src: R, cause: 'hydra', top: true, lp: [lp.x, lp.y], blp: tp.body === T.body ? [lp.x, lp.y] : null, x: hp.x, y: hp.y, pen: 1.4 });
            T.lifted = Math.max(T.lifted, 0.25); if (tp.body === T.body) T.stun = Math.max(T.stun, 0.3); // a blow on the lid dazes the electronics for a moment
            S.fx.push({ type: 'spark', x: hp.x, y: hp.y, power: 50 }); S.fx.push({ type: 'punch', x: hp.x, y: hp.y, power: 26 });
          } else S.fx.push({ type: 'thud', x: hp.x, y: hp.y, power: 0.4 });
          st.mode = 'recover'; st.t = 0.36; R.cool = 0.95 * (R.foBite || 1); // (T69: fewer heads, fewer bites)
        }
      } else if (st.mode === 'recover') { st.t -= DT; gain = 12; tq = [160, 110, 50]; if (st.t <= 0) { st.mode = 'fold'; st.busy = false; } }
      for (let i = 0; i < 3; i++) if (A[i].attached && A[i].joint) jointTo(A[i].joint, pose[i], gain, on ? tq[i] : 3, 40);
    },
    think(S, R, c) { // keep the armoured face to the enemy at strike distance
      if (R.flipped && R.airborne <= 0 && R.wmotor.hp > 0 && alivePart(R.arms[1])) { R.selfRight += DT; if (R.selfRight > 1.1) { R.flipped = false; R.selfRight = 0; R.airborne = 0.3; say(S, `${R.name} levers itself back over with its arm`, R.id); } } // the arm can push it back over
      if (!c.E.alive || !c.ok) return null;
      // strike from just outside the enemy's front weapon: back off a little if it is in its arc and closer than arm's reach
      const I = readEnemy(S, R), want = HYDRA.base + HYDRA.reach - 0.15, p = R.body.getPosition();
      const ev = c.E.body.getLinearVelocity(), closing = -(ev.x * c.dx + ev.y * c.dy) / c.dist; // enemy speed towards Hydra
      if (I.inArc && frontTool(c.E.spec.weapon) && c.dist < want - 0.1 && closing < 1.2) return { tx: p.x - c.dx / c.dist * 1.5, ty: p.y - c.dy / c.dist * 1.5, speed: 0.8 }; // (a charging rammer is met head-on: reversing only gets it slammed into a wall)
      if (c.dist < want + 0.05) return { tx: c.ep.x, ty: c.ep.y, speed: 0.15 };
      return null;
    },
  };

  // ---------------- TREBUCHET: low forks scoop the enemy, the frame locks, a throwing arm hurls it over the robot's own back ----------------
  L4W.trebuchet = {
    build(S, R, k) {
      const { hl, hw } = k; R.forks = [];
      for (const sg of [-1, 1]) R.forks.push(k.addPart('lifter', sg < 0 ? 'Left scoop' : 'Right scoop', 'weapon', [[hl, sg * hw * 0.55 - 0.04], [hl + 0.36, sg * hw * 0.55 - 0.03], [hl + 0.39, sg * hw * 0.55], [hl + 0.36, sg * hw * 0.55 + 0.03], [hl, sg * hw * 0.55 + 0.04]], { mass: 4.5, hp: 130, sharp: 0.3, tough: 0.3, friction: 0.05, z: 2 }));
      R.tarm = k.addInt('tarm', 'Throwing arm', [-0.1 * hl, 0], 90, { top: true });
      R.wmotor = k.addInt('wmotor', 'Arm ram', [-0.45 * hl, 0.2 * hw], 45); R.carry = null; R.gas = 6;
      R.l4 = { mode: 'idle' };
      for (const y of [-0.55, 0.55]) for (const x of [0.6, 0.2, -0.2]) lamp(R, x * hl, y * hw, '#FFB020', 'state', { src: 'charge', strobe: true });
      for (let n = 0; n < 6; n++) lamp(R, (-0.7 + n * 0.0) * hl, (n - 2.5) * 0.085, '#5AB0FF', 'state', { src: 'gas', at: n / 6, r: 0.018 });
    },
    ok: R => R.forks.some(alivePart),
    step(S, R, c) {
      const b = R.body, E = c.E, on = c.ok && c.mf0 > 0, fwd = c.fwd; R.fx.charge = 0; R.fx.gas = R.gas / 6;
      if (R.gas < 6 && on) { R.gasT = (R.gasT || 0) + DT; if (R.gasT > 9) { R.gasT = 0; R.gas++; } } // the compressor tops up a throw every 9 s
      if (R.armAnim > 0) R.armAnim -= DT;
      if (R.carry) {
        const g = R.carry, T = g.robot; g.t -= DT; T.lifted = Math.max(T.lifted, 0.12); R.fx.charge = 1 - Math.max(0, g.t) / g.T; R.l4.busy = true;
        const wallHit = R.foBarrow && T.alive && g.T - g.t > 0.25 && (() => { const tp = T.body.getPosition(), lx = HALF - S.sq.x, ly = HALF - S.sq.y; return Math.min(lx - Math.abs(tp.x), ly - Math.abs(tp.y)) < T.hl + 0.12 || weldForce(g.joint) > 7000; })(); // T71c: the wheelbarrow reached the wall
        if (g.t <= 0 || !on || !T.alive || wallHit) {
          if (g.joint) S.world.destroyJoint(g.joint); R.carry = null; R.cool = 1.8; R.l4.busy = false;
          if (on && T.alive && R.foBarrow) { // T71c: no arm: DUMPED. Tipped off the scoops into the wall, as hard as it was going
            const Fb = FLYOFF.Trebuchet, v = b.getLinearVelocity(), sp2 = Math.max(0, v.x * fwd.x + v.y * fwd.y), m = clamp(b.getMass() / T.body.getMass(), 0.7, 1.3), tp = T.body.getPosition();
            knock(T, fwd.x * Fb.shove * m * ARC.knock, fwd.y * Fb.shove * m * ARC.knock); T.body.applyAngularImpulse((S.rng() - 0.5) * 20, true); launch(S, T, 0.3, R); T.flipChance = 0.45;
            hit(S, T.chassis, (Fb.dmg0 + Fb.dmgV * sp2) * (wallHit ? Fb.wallK : 1) * Math.min(1, c.pw), { src: R, cause: 'barrow', x: tp.x, y: tp.y, lp: [0, 0], blp: [0, 0], pen: 1.1 });
            S.fx.push({ type: 'punch', x: tp.x, y: tp.y, power: 20 }); callout(S, wallHit ? 'DUMPED!' : 'TIPPED OUT!', tp.x, tp.y, true); foEv(R, wallHit ? 'dumpWall' : 'dump');
          } else if (on && T.alive) {
            if (R.gas > 0 && R.tarm.hp > 0) { // AIRMAIL: the arm swings over and throws it over the robot's back
              if (R.fo) foWear(S, R, FLYOFF.Trebuchet.throwWear, { cause: 'treb' }); // T71c: every throw strains the arm
              const m = T.body.getMass(), v0 = b.getLinearVelocity(), k2 = clamp(b.getMass() / m, 0.75, 1.3) * Math.min(1, c.pw);
              T.body.setLinearVelocity(V(v0.x, v0.y)); T.body.applyLinearImpulse(V(-fwd.x * m * 3.4 * k2, -fwd.y * m * 3.4 * k2), T.body.getWorldCenter(), true);
              T.body.setAngularVelocity((S.rng() - 0.5) * 9);
              T.overFly = R; T.overFlyT = S.t + 1.0;
              launch(S, T, 0.95, R); T.airMax = Math.max(T.airMax, 0.95); T.flipChance = 0.7;
              b.applyLinearImpulse(V(fwd.x * m * 0.8, fwd.y * m * 0.8), b.getWorldCenter(), true);
              R.gas--; R.armAnim = 0.55; const tp = T.body.getPosition(); callout(S, 'AIRMAIL!', tp.x, tp.y, true); S.fx.push({ type: 'launch', x: tp.x, y: tp.y });
              say(S, `${R.name} hurls ${T.name} over its own back` + (R.gas <= 2 ? ` (${R.gas} throws left)` : ''), R.id, true);
            } else { // no gas or no arm: just tip it over like a forklift
              knock(T, fwd.x * 85, fwd.y * 85); T.body.applyAngularImpulse((S.rng() - 0.5) * 30, true); launch(S, T, 0.45, R); T.flipChance = 0.8;
              const tp = T.body.getPosition(); callout(S, 'TIPPED OVER!', tp.x, tp.y, true);
            }
          }
        }
        return;
      }
      if (!on || R.cool > 0 || !E.alive) return;
      const pts = [l4front(R, 0.2, R.hw * 0.55), l4front(R, 0.2, -R.hw * 0.55), l4front(R, 0.32, R.hw * 0.55), l4front(R, 0.32, -R.hw * 0.55)];
      const tgt = pts.map(q => topPartAt(S, q.x, q.y, R)).find(q => q && q.robot !== R);
      if (tgt && tgt.robot.airborne <= 0 && tgt.robot.alive) {
        const T = tgt.robot;
        if (spinningPart(tgt)) { R.cool = 0.8; return; }
        if (T.body.getMass() > b.getMass() * 1.35) { T.lifted = Math.max(T.lifted, 0.5); R.cool = 1.2; return; }
        const q = l4front(R, 0.2, 0), joint = S.world.createJoint(pl.WeldJoint({ frequencyHz: 5, dampingRatio: 0.7 }, b, T.body, q));
        const cT = R.foBarrow ? FLYOFF.Trebuchet.carryT : 0.55; R.carry = { robot: T, joint, t: cT, T: cT }; T.lifted = 0.5; // (T71c: the wheelbarrow carries it longer)
        hit(S, tgt, 5, { src: R, cause: 'treb', x: q.x, y: q.y, lp: [0, 0] });
        callout(S, 'SCOOPED!', q.x, q.y, false);
      }
    },
    think(S, R, c) { // while charging: turn the back towards the nearest wall, so the throw goes into it
      if (!R.carry) return null;
      if (R.foBarrow) { const tp = R.carry.robot.body.getPosition(), hz = nearestHazard(S, tp.x, tp.y); return { tx: hz[0], ty: hz[1], speed: 1 }; } // T71c: run it into the nearest wall
      const p = R.body.getPosition(), hz = nearestHazard(S, p.x, p.y), hx = hz[0] - p.x, hy = hz[1] - p.y, hl = Math.hypot(hx, hy) || 1;
      return { tx: p.x - hx / hl * 2, ty: p.y - hy / hl * 2, speed: 0.6 };
    },
  };

  // ---------------- ANGLER: a pantograph hook snaps round, gaffs the enemy's back and winches it into a chest drum ----------------
  const ANG = { L1: 0.4, L2: 0.34, stow: [Math.PI, 3.0] };
  L4W.angler = {
    build(S, R, k) {
      const { hl, hw } = k;
      R.tool = k.addPart('drum', 'Drum', 'weapon', rect(hl + 0.09, 0, 0.09, hw + 0.03), { mass: 11, hp: 120, sharp: 0.6, tough: 0.4, z: 2 });
      R.wmotor = k.addInt('wmotor', 'Drum motor', [0.6 * hl, 0], 40); R.drumE = 0;
      const segs = [{ len: ANG.L1, w: 0.035, mass: 1.8, hp: 95, sharp: 0.5, torque: 60, label: 'Hook arm' },
        { len: ANG.L2, w: 0.03, mass: 1.6, hp: 95, sharp: 1.4, torque: 30, label: 'Gaff hook', verts: [[-0.17, -0.03], [0.1, -0.03], [0.15, -0.09], [0.19, -0.06], [0.17, 0.03], [-0.17, 0.03]] }];
      R.l4 = { mode: 'stow', t: 0, cd: 1, base: [0.18 * hl, -(hw + 0.06)] };
      R.arms = chainArm(S, R, k, { base: R.l4.base, angs: ANG.stow, segs, high: true, key: 'angler' });
      R.winch = k.addInt('winch', 'Winch', [-0.2 * hl, -0.3 * hw], 55);
      for (let n = 0; n < 4; n++) lamp(R, (0.4 - n * 0.25) * hl, -hw * 0.82, '#3CFF8A', 'chase', { idx: n, n: 4, src: 'hook' });
      lamp(R, hl * 0.85, hw * 0.55, '#FF8A2A', 'state', { src: 'drum' });
    },
    ok: R => alivePart(R.tool),
    step(S, R, c) {
      const st = R.l4, A = R.arms, b = R.body, E = c.E, on = c.ok && c.mf0 > 0, P = Math.min(1, c.pw);
      const prevE = R.drumE; if (c.ok) R.drumE = Math.min(1, R.drumE + DT / 1.6 * c.jk * P); else R.drumE = Math.max(0, R.drumE - DT / 3);
      const kicked = prevE - R.drumE > 0.4; R.fx.drum = R.drumE; R.fx.hook = st.mode === 'hold' ? 1 : st.mode === 'reach' ? 0.6 : 0;
      const armOk = A.every(alivePart) && R.winch.hp > 0;
      const base = V(st.base[0], st.base[1]);
      let pose = ANG.stow, gain = 9, tq = [40, 20];
      if (st.cd > 0) st.cd -= DT;
      let rearW = E.alive ? E.body.getWorldPoint(V(-E.hl * 0.85, 0)) : null;
      if (R.foTrawl && E.alive) { const bw = b.getWorldPoint(base), ec = E.body.getPosition(), ux = bw.x - ec.x, uy = bw.y - ec.y, ul = Math.hypot(ux, uy) || 1; rearW = V(ec.x + ux / ul * E.hl * 0.8, ec.y + uy / ul * E.hl * 0.8); } // T71b: no reel: it gaffs the nearest side, not only the back
      const rl = rearW ? b.getLocalPoint(rearW) : null, rx = rl ? rl.x - base.x : 0, ry = rl ? rl.y - base.y : 0, rd = Math.hypot(rx, ry);
      if (st.mode === 'stow' && on && armOk && st.cd <= 0 && E.alive && (R.drumE > 0.4 || R.foTrawl) && rd < ANG.L1 + ANG.L2 - 0.02 && rd > 0.2) { st.mode = 'reach'; st.t = 0.28; st.busy = true; }
      if (st.mode === 'reach') {
        st.t -= DT; const [q1, q2] = ik2(rx, ry, ANG.L1, ANG.L2, 1); pose = [q1, q2]; gain = 26; tq = [220 * P, 110 * P];
        const tip = A[1].body.getWorldPoint(V(0.15, -0.05));
        if (st.t <= 0 || (rearW && Math.hypot(tip.x - rearW.x, tip.y - rearW.y) < 0.08)) {
          const cand = partsAt(S, tip.x, tip.y, 0.07, R).filter(q => q.robot.alive && q.robot.team !== R.team && q.body === q.robot.body);
          if (cand.length && armOk) {
            const pt = cand[0], T = pt.robot, joint = S.world.createJoint(pl.WeldJoint({ frequencyHz: 5, dampingRatio: 0.7 }, A[1].body, T.body, tip));
            R.grab = { robot: T, joint, t: 2 }; st.mode = 'hold'; st.t = 2.0; st.kickT = 0; st.hlp = T.body.getLocalPoint(tip);
            if (R.foTrawl) { st.t = FLYOFF.Angler.holdT; foEv(R, 'trawl'); callout(S, 'TRAWLED!', tip.x, tip.y, true); } // T71b: no reel: it drags the robot off behind it
            callout(S, 'GAFFED!', tip.x, tip.y, true); say(S, `${R.name} hooks ${T.name}'s ${pt.label.toLowerCase()} and reels it in`, R.id, true);
          } else { st.mode = 'back'; st.t = 0.45; st.cd = 1.2; }
        }
      } else if (st.mode === 'hold') {
        const g = R.grab, T = g.robot; st.t -= DT; gain = 3; tq = [6, 4];
        const hpw = T.body.getWorldPoint(V(st.hlp.x, st.hlp.y)), dp = l4front(R, 0.22, 0), dx = dp.x - hpw.x, dy = dp.y - hpw.y, dd = Math.hypot(dx, dy) || 1, F = 950 * P;
        if (R.foTrawl) { if (on) { hit(S, T.chassis, FLYOFF.Angler.scrape * DT * P, { src: R, cause: 'angler', lp: [st.hlp.x, st.hlp.y], blp: [st.hlp.x, st.hlp.y], x: hpw.x, y: hpw.y, ignoreThr: true, pen: 0.6 }); foEv(R, 'trawlS', DT); if (S.step % 5 === 0) S.fx.push({ type: 'spark', x: hpw.x, y: hpw.y, power: 8 }); } } // T71b: dragged along the floor, scraping
        else if (on && dd > 0.15) { T.body.applyForce(V(dx / dd * F, dy / dd * F), hpw, true); b.applyForce(V(-dx / dd * F * 0.5, -dy / dd * F * 0.5), b.getWorldCenter(), true); }
        T.lifted = Math.max(T.lifted, 0.06);
        if (kicked) st.kickT = 0.12; if (st.kickT > 0) { st.kickT -= DT; if (st.kickT <= 0) st.t = 0; }
        const fl = weldForce(g.joint);
        if (st.t <= 0 || !on || !T.alive || !armOk || fl > 7000) {
          S.world.destroyJoint(g.joint); R.grab = null; st.mode = 'back'; st.t = 0.5; st.cd = 2.2;
          if (fl > 7000) callout(S, 'UNHOOKED!', hpw.x, hpw.y, false);
        }
      } else if (st.mode === 'back') { st.t -= DT; gain = 12; tq = [90, 45]; if (st.t <= 0) { st.mode = 'stow'; st.busy = false; } }
      for (let i = 0; i < 2; i++) if (A[i].attached && A[i].joint) jointTo(A[i].joint, pose[i], gain, on ? tq[i] : 2, 40);
    },
    think(S, R, c) {
      if (R.grab && R.foTrawl) { const p = R.body.getPosition(), d = Math.hypot(p.x - c.ep.x, p.y - c.ep.y) || 1; return { tx: p.x + (p.x - c.ep.x) / d * 2.5, ty: p.y + (p.y - c.ep.y) / d * 2.5, speed: 1 }; } // T71b: drive off, trawling it
      if (R.grab) return { tx: c.ep.x, ty: c.ep.y, speed: 0.45 };
      // come in on the enemy's back quarter, hook side (left) first
      if (!c.E.alive || !c.ok || c.dist > 2.2) return null;
      const E = c.E, ef = E.body.getWorldVector(V(1, 0)), er = E.body.getWorldVector(V(0, 1)), sd = (R.l4.side = R.l4.side || (S.rng() < 0.5 ? 1 : -1));
      return { tx: c.ep.x - ef.x * E.hl * 0.6 + er.x * sd * 0.5, ty: c.ep.y - ef.y * E.hl * 0.6 + er.y * sd * 0.5, speed: 1 };
    },
  };

  // ---------------- LODESTONE: an electromagnet with a small drum. PULL, CLAMP, REPULSE on a 7 s cycle. Rubber and fibreglass are immune ----------------
  L4W.lodestone = {
    build(S, R, k) {
      const { hl, hw } = k;
      R.tool = k.addPart('drum', 'Drum', 'weapon', rect(hl + 0.08, 0, 0.08, hw * 0.7), { mass: 9, hp: 110, sharp: 0.6, tough: 0.4, z: 2 });
      R.wmotor = k.addInt('wmotor', 'Drum motor', [0.62 * hl, 0.3 * hw], 40); R.drumE = 0;
      R.coil = k.addInt('coil', 'Electromagnet coil', [0.55 * hl, -0.1 * hw], 70);
      R.l4 = { mode: 'rest', t: 1.5, cloud: [] };
      for (let n = 0; n < 3; n++) lamp(R, (0.5 - n * 0.16) * hl, 0, '#47A8FF', 'state', { src: 'field', at: n / 3, r: 0.03 });
      lamp(R, -0.7 * hl, -0.55 * hw, '#FF3B2B', 'state', { src: 'repulse' }); lamp(R, -0.7 * hl, 0.55 * hw, '#FF3B2B', 'state', { src: 'repulse' });
    },
    ok: R => alivePart(R.tool),
    step(S, R, c) {
      const st = R.l4, b = R.body, on = c.ok && R.coil.hp > 0 && power(R) > 0, P = Math.min(1, c.pw);
      if (c.ok) R.drumE = Math.min(1, R.drumE + DT / 1.6 * c.jk * P); else R.drumE = Math.max(0, R.drumE - DT / 3);
      R.fx.field = st.mode === 'pull' ? 0.6 + 0.4 * Math.sin(S.t * 18) : st.mode === 'clamp' ? 1 : 0; R.fx.repulse = Math.max(0, (R.fx.repulse || 0) - DT * 3);
      const C = l4front(R, 0.02, 0), fwd = c.fwd;
      st.t -= DT;
      if (!on) { if (R.grab) { S.world.destroyJoint(R.grab.joint); R.grab = null; } st.mode = 'rest'; st.t = Math.max(st.t, 1); for (const d of st.cloud) d.mag = null; st.cloud = []; return; }
      if (st.mode === 'rest') { if (st.t <= 0) { st.mode = 'pull'; st.t = 3.0; } return; }
      const inCone = (x, y, rmax) => { const dx = x - C.x, dy = y - C.y, d = Math.hypot(dx, dy); if (d > rmax || d < 0.01) return 0; return (dx * fwd.x + dy * fwd.y) / d > Math.cos(0.85) ? d : 0; }; // within 0.85 rad of the nose
      if (st.mode === 'pull') {
        st.busy = false;
        for (const T of S.robots) {
          if (T === R || !T.alive || T.team === R.team || !MAGNETIC[T.bumper]) continue;
          const tp = T.body.getWorldCenter(), d = inCone(tp.x, tp.y, 1.7); if (!d) continue;
          const F = 1100 * Math.sqrt(1 - d / 1.7) * P * (R.foPull || 1), ux = (C.x - tp.x) / d, uy = (C.y - tp.y) / d;
          T.body.applyForce(V(ux * F, uy * F), tp, true); b.applyForce(V(-ux * F * 0.55, -uy * F * 0.55), b.getWorldCenter(), true); T.magGrip = 0.1;
        }
        // loose steel gets sucked in and orbits the coil
        for (const d of S.debris) {
          if (d.gone || d.attached || d.mag || d.noMag || st.cloud.length >= 8 || d.bumper === 'rubber' || d.bumper === 'fibre' || d.kind === 'chassis') continue;
          const dp = d.body.getPosition(), dd = inCone(dp.x, dp.y, 1.7); if (!dd || d.body.getMass() > 6) continue;
          if (dd < 0.5) { d.mag = R; st.cloud.push(d); } else d.body.applyForce(V((C.x - dp.x) / dd * 40 * (R.foPull || 1), (C.y - dp.y) / dd * 40 * (R.foPull || 1)), dp, true); // (T69: foPull, the bare core pulls weaker; noMag: copper wire)
        }
        for (const pr of S.projs) { if (pr.rocket || pr.harpoon || pr.owner === R || !pr.body) continue; const pp = pr.body.getPosition(), dd = inCone(pp.x, pp.y, 1.6); if (dd) pr.body.applyForce(V((C.x - pp.x) / dd * 7, (C.y - pp.y) / dd * 7), pp, true); }
        if (st.t <= 0) {
          const E = c.E, ep = E.body.getWorldCenter(), d = Math.hypot(ep.x - C.x, ep.y - C.y);
          if (E.alive && MAGNETIC[E.bumper] && d < E.hl + 0.4 && E.airborne <= 0 && !R.grab) {
            const joint = S.world.createJoint(pl.WeldJoint({ frequencyHz: 4, dampingRatio: 0.7 }, b, E.body, C));
            R.grab = { robot: E, joint, t: 1.2 }; st.mode = 'clamp'; st.t = 1.2; st.busy = true; callout(S, 'CLAMPED!', C.x, C.y, true); say(S, `${R.name}'s magnet clamps ${E.name} to its nose`, R.id, true);
            if (E.bumper === 'spring') st.t = 0.4; // spring bumpers bounce out of the clamp
          } else { st.mode = 'repulse'; st.t = 0; }
        }
      }
      if (st.mode === 'clamp') {
        const g = R.grab, T = g.robot;
        if (T.alive) { const tp = l4front(R, 0.12, 0), pt = topPartAt(S, tp.x, tp.y, R); if (pt && pt.robot === T) { const lp = pt.body.getLocalPoint(tp); hit(S, pt, 16 * DT * P, { src: R, cause: 'magnet', lp: [lp.x, lp.y], blp: pt.body === T.body ? [lp.x, lp.y] : null, x: tp.x, y: tp.y, pen: 1.0 }); if (S.step % 4 === 0) S.fx.push({ type: 'spark', x: tp.x, y: tp.y, power: 12 }); } }
        if (st.t <= 0 || !T.alive || weldForce(g.joint) > 8000) { S.world.destroyJoint(g.joint); R.grab = null; st.mode = 'repulse'; st.t = 0; }
      }
      // the cloud orbits the coil
      st.cloud = st.cloud.filter(d => !d.gone && d.mag === R);
      st.cloud.forEach((d, i) => { const an = S.t * 7 + i * TAU / Math.max(1, st.cloud.length), tx = C.x + fwd.x * 0.25 + Math.cos(an) * 0.36, ty = C.y + fwd.y * 0.25 + Math.sin(an) * 0.36, dp = d.body.getPosition(); d.body.setLinearVelocity(V((tx - dp.x) * 12, (ty - dp.y) * 12)); });
      if (st.mode === 'repulse') { // polarity flip: the cloud becomes shrapnel, steel robots get shoved off
        for (const d of st.cloud) { const dp = d.body.getPosition(); let ux = dp.x - C.x, uy = dp.y - C.y; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul; ux = ux * 0.6 + fwd.x * 0.8; uy = uy * 0.6 + fwd.y * 0.8; d.body.setLinearVelocity(V(ux * 11, uy * 11)); d.mag = null; d.shrapBy = R; d.shrapT = S.t + 1.2; }
        const n = st.cloud.length; st.cloud = [];
        for (const T of S.robots) {
          if (T === R || !T.alive || T.team === R.team) continue; const tp = T.body.getWorldCenter(), d = Math.hypot(tp.x - C.x, tp.y - C.y); if (d > 1.9) continue;
          const mg = MAGNETIC[T.bumper] ? 1 : 0.35, imp = 110 * (1 - d / 1.9) * mg * P, ux = (tp.x - C.x) / (d || 1), uy = (tp.y - C.y) / (d || 1);
          knock(T, ux * imp, uy * imp); if (mg === 1) { launch(S, T, 0.25, R); hit(S, T.chassis, 7 * P, { src: R, cause: 'magnet', top: true, x: tp.x, y: tp.y }); }
        }
        R.fx.repulse = 1; callout(S, n ? 'SHRAPNEL!' : 'REPULSE!', C.x, C.y, n > 2); S.fx.push({ type: 'boom', x: C.x, y: C.y, power: 10 });
        st.mode = 'rest'; st.t = 2.8; st.busy = false;
      }
    },
    think(S, R, c) { return R.grab ? l4Drag(S, R, c.ep) : null; },
  };

  // ---------------- ORBITER: two saw discs docked in the flanks shoot out on telescoping booms from a spinning rotor, then pull back in ----------------
  // (first tried free tethers: a rope from a small rotor can't whip the discs round, so the booms are rigid sliders: the rotor's torque reaches the discs)
  L4W.orbiter = {
    build(S, R, k) {
      const { body, hl, hw } = k; R.discs = [];
      const rot = S.world.createBody({ type: 'dynamic', position: body.getPosition(), angle: body.getAngle(), angularDamping: 0.05 });
      rot.createFixture({ shape: pl.Box(0.06, 0.3), density: 5 / (0.12 * 0.6), filterMaskBits: 0, filterCategoryBits: 0 });
      R.rotor = rot; R.rjoint4 = S.world.createJoint(pl.RevoluteJoint({ enableMotor: true, motorSpeed: 0, maxMotorTorque: 90, referenceAngle: 0 }, body, rot, body.getPosition()));
      R.r0 = hw + 0.13;
      for (const sg of [-1, 1]) {
        const by = sg * R.r0, wp = body.getWorldPoint(V(0, by));
        const sl = S.world.createBody({ type: 'dynamic', position: wp, angle: body.getAngle() });
        sl.createFixture({ shape: pl.Circle(0.03), density: 1 / (Math.PI * 0.0009), filterMaskBits: 0, filterCategoryBits: 0 });
        const sb = S.world.createBody({ type: 'dynamic', position: wp, angle: body.getAngle(), bullet: true, angularDamping: 0.05, linearDamping: 0.1 });
        const circ = []; for (let n = 0; n < 14; n++) circ.push([Math.cos(n / 14 * TAU) * 0.13, Math.sin(n / 14 * TAU) * 0.13]);
        const q = k.addPart('orbdisc', sg < 0 ? 'Left orbit blade' : 'Right orbit blade', 'weapon', circ, { mass: 4.5, hp: 120, sharp: 2.4, tough: 0.3, rest: 0.15, friction: 0.6, body: sb, z: 2 });
        q.home = circ.map(v => [v[0], v[1] + by]); q.sep = true; q.side = sg; q.slider = sl; q.spin = 0;
        q.boom = S.world.createJoint(pl.PrismaticJoint({ enableLimit: true, lowerTranslation: 0, upperTranslation: 0.6, enableMotor: true, maxMotorForce: 900, motorSpeed: -1 }, rot, sl, wp, rot.getWorldVector(V(0, sg))));
        q.joint = S.world.createJoint(pl.RevoluteJoint({ enableMotor: true, motorSpeed: 0, maxMotorTorque: 3 }, sl, sb, wp));
        R.discs.push(q);
      }
      R.lock4 = S.world.createJoint(pl.WeldJoint({ frequencyHz: 0 }, body, rot, body.getPosition())); // docked: the rotor is locked, the discs are side armour
      R.wmotor = k.addInt('wmotor', 'Rotor motor', [0.3 * hl, 0], 45); R.reel = k.addInt('reel', 'Boom rams', [-0.3 * hl, 0.15 * hw], 55);
      R.l4 = { mode: 'docked', t: 1.0, ext: 0, rw: 0 };
      for (const sg of [-1, 1]) for (const x of [-0.5, 0, 0.5]) lamp(R, x * hl, sg * hw * 0.78, '#47A8FF', 'state', { src: 'reel', strobe: true, r: 0.022 });
      lamp(R, -0.55 * hl, 0, '#FF3B2B', 'beacon', { src: 'live', r: 0.04 });
    },
    ok: R => R.discs.some(alivePart) && !!R.rjoint4,
    step(S, R, c) {
      const st = R.l4, b = R.body, E = c.E, on = c.ok && c.mf0 > 0, P = Math.min(1, c.pw), live = R.discs.filter(q => q.attached), rot = R.rotor, J = R.rjoint4;
      const out = st.mode === 'out';
      R.fx.live = out ? 1 : 0; R.fx.reel = st.mode === 'reel' ? 1 : 0;
      st.rw = Math.abs(rot.getAngularVelocity() - b.getAngularVelocity()); R.fx.spin = st.rw / 20;
      if (J) { J.setMotorSpeed(on && out ? 20 * P * (R.rage > 0 ? 1.15 : 1) * (R.foSpin ? FLYOFF.Orbiter.spinK : 1) : 0); J.setMaxMotorTorque(on && out ? 170 * c.jk * P * (R.foSpin ? FLYOFF.Orbiter.torqueK : 1) : 30); if (on && out && R.wmotor.hp > 0) R.wmotor.heat += 0.8 * DT; }
      for (const q of live) {
        if (q.joint) { q.joint.setMotorSpeed(on && !st.docked ? q.side * 95 * P : 0); q.joint.setMaxMotorTorque(on ? 3 : 0.3); }
        q.spin = q.body.getAngularVelocity() - rot.getAngularVelocity();
        if (q.boom) { const ext = st.mode === 'out' ? Math.min(0.6, st.ext) : st.mode === 'reel' ? 0 : 0; q.boom.setMotorSpeed(clamp((ext - q.boom.getJointTranslation()) * 8, -3, 3)); q.boom.setMaxMotorForce(R.reel.hp > 0 ? 1600 : 0); }
        const sf = Math.min(1, Math.abs(q.spin) / 95); if (on && sf > 0.3 && st.mode !== 'docked') grind(S, R, q, sf, 15, 'orbdisc', 200);
        if (q.boom && st.mode === 'out' && weldForce(q.boom) > 12000) { const p = q.body.getPosition(), w0 = q.body.getAngularVelocity(); detach(S, q, [0, 0]); q.body.setAngularVelocity(w0); callout(S, 'SNAP!', p.x, p.y, true); say(S, `${R.name}: a boom snaps, the blade flies off on its own`, R.id, true); }
      }
      const threat = E.alive && BIGSPIN[E.spec.weapon] && readEnemy(S, R).spin > 0.7 && Math.sqrt(dist2(R, E)) < 1.6; // a big spinner coming: pull the blades in, take it on the hull
      if (R.foSpin) { // T71c: the rotor lock is gone: it can't dock the blades any more. Always out on short (jammed) booms, always spinning
        if (R.lock4) { S.world.destroyJoint(R.lock4); R.lock4 = null; } if (st.mode !== 'out') { st.mode = 'out'; st.ext = Math.min(st.ext || 0, FLYOFF.Orbiter.ext); }
        st.ext = Math.min(FLYOFF.Orbiter.ext, st.ext + (st.rw > 6 ? 0.9 : 0.2) * DT); st.stall = st.rw < 3.5 && st.ext > 0.2 ? (st.stall || 0) + DT : 0;
        if (st.stall > 0.7 && !(R.unstick > 0)) { R.unstick = 0.6; st.stall = 0; foEv(R, 'jam'); } // jammed against the robot: back off and spin up again
        if (on) foEv(R, 'spinS', DT);
        return;
      }
      if (st.mode === 'docked') {
        st.t -= DT;
        if (on && st.t <= 0 && E.alive && Math.sqrt(dist2(R, E)) < 3.4 && Math.sqrt(dist2(R, E)) > R.r0 + E.hl + 0.25 && !threat && live.length) {
          if (R.lock4) { S.world.destroyJoint(R.lock4); R.lock4 = null; }
          st.mode = 'out'; st.t = 7; st.ext = 0; const p = b.getPosition(); callout(S, 'BLADES OUT!', p.x, p.y, false);
        }
        return;
      }
      if (st.mode === 'out') {
        st.ext = Math.min(0.6, st.ext + (st.rw > 6 ? 0.9 : 0.2) * DT); st.t -= DT; // the booms run out as the rotor spins up
        st.stall = st.rw < 3.5 && st.ext > 0.3 ? (st.stall || 0) + DT : 0; // jammed against the enemy: pull in and try again
        if (st.t <= 0 || !on || threat || st.stall > 0.7 || live.some(q => q.hp / q.maxHp < 0.3) || !E.alive) { st.mode = 'reel'; st.t = 1.6; }
      } else if (st.mode === 'reel') {
        st.t -= DT; const ext = Math.max(0, ...live.map(q => q.boom ? q.boom.getJointTranslation() : 0));
        if (ext < 0.03 && st.rw < 2.5 || st.t <= 0) { // lock the rotor again with the blades in the flanks
          const err = wrap(rot.getAngle() - b.getAngle()); if (Math.abs(err) < 0.25 || Math.abs(Math.abs(err) - Math.PI) < 0.25 || st.t <= -1.5) { if (!R.lock4) R.lock4 = S.world.createJoint(pl.WeldJoint({ frequencyHz: 0 }, b, rot, b.getPosition())); st.mode = 'docked'; st.t = 1.6; }
          else if (J) { J.setMotorSpeed(clamp(-wrap(err * 2) * 4, -4, 4)); J.setMaxMotorTorque(40); }
        }
      }
    },
    think(S, R, c) {
      const st = R.l4, p = R.body.getPosition(); if (!c.E.alive) return null;
      if (st.mode === 'reel') return { tx: p.x - c.dx / c.dist * 2, ty: p.y - c.dy / c.dist * 2, speed: 0.7 };
      if (st.mode === 'out') { // circle out of reach until the rotor is up to speed, then lean in with the ring
        const cur = Math.atan2(p.y - c.ep.y, p.x - c.ep.x), up = st.rw > 13 && st.ext > (R.foSpin ? FLYOFF.Orbiter.ext - 0.05 : 0.45), rr = up ? R.r0 + st.ext + c.E.hl * 0.6 : 2.4, goal = cur + R.orbit * (up ? 0.25 : 0.6);
        if (!up && c.dist < R.r0 + 0.6 + c.E.hl + 0.4) return { tx: p.x - c.dx / c.dist * 2, ty: p.y - c.dy / c.dist * 2, speed: 1 }; // too close to spin up: get out first
        return { tx: c.ep.x + Math.cos(goal) * rr, ty: c.ep.y + Math.sin(goal) * rr, speed: up ? 0.8 : 1 };
      }
      return null;
    },
  };

  // ---------------- TARANTULA: a six-legged walker with venom fangs and a stalker brain (pounces in the enemy's weak moments) ----------------
  L4W.fangs = {
    build(S, R, k) {
      const { hl, hw } = k; R.fangs = [];
      for (const sg of [-1, 1]) R.fangs.push(k.addPart('fang', sg < 0 ? 'Left fang' : 'Right fang', 'weapon', [[hl - 0.02, sg * hw * 0.62], [hl - 0.02, sg * hw * 0.2], [hl + 0.17, sg * hw * 0.1], [hl + 0.23, sg * hw * 0.22]], { mass: 3, hp: 95, sharp: 1.6, tough: 0.35, z: 2 }));
      R.wmotor = k.addInt('wmotor', 'Fang hydraulics', [0.3 * hl, 0], 42);
      R.l4 = { mode: 'stalk', plan: null, planT: 0, tell: 0, pounce: 0, stalkT: 0, feint: 0, side: 1 };
      for (let n = 0; n < 8; n++) { const row = n < 4 ? 0 : 1, col = n % 4; lamp(R, hl * (0.82 - row * 0.12), (col - 1.5) * hw * 0.28, '#FF3B2B', 'eyes', { idx: n, r: row ? 0.017 : 0.024 }); }
    },
    ok: R => R.fangs.some(alivePart),
    step(S, R, c) {
      const b = R.body, on = c.ok && c.mf0 > 0, P = Math.min(1, c.pw);
      R.fx.tell = R.l4.tell > 0 ? 1 : 0; R.fx.hunt = R.l4.pounce > 0 ? 1 : 0;
      if (R.grab) {
        const g = R.grab, T = g.robot; g.t -= DT; R.l4.busy = true;
        const q = l4front(R, 0.16, 0), pt = topPartAt(S, q.x, q.y, R);
        if (on && pt && pt.robot === T) {
          const lp = pt.body.getLocalPoint(q); hit(S, pt, 28 * DT * P, { src: R, cause: 'fangs', lp: [lp.x, lp.y], blp: pt.body === T.body ? [lp.x, lp.y] : null, x: q.x, y: q.y, pen: 1.5, ignoreThr: true });
          const inn = nearestInternal(T, pt.body === T.body ? [lp.x, lp.y] : null); if (inn) inn.heat += 28 * DT; T.lastHeater = R; // venom: heats what is inside
          if (S.step % 5 === 0) S.fx.push({ type: 'spark', x: q.x, y: q.y, power: 10 });
        }
        if (g.t <= 0 || !on || !T.alive) { S.world.destroyJoint(g.joint); R.grab = null; R.cool = 1.6; R.l4.busy = false; }
        return;
      }
      if (!on || R.cool > 0) return;
      const tgt = partInFront(S, R, [0.2], [0, 0.1, -0.1]);
      if (tgt && tgt.robot.airborne <= 0 && tgt.robot.alive) {
        if (spinningPart(tgt)) { R.cool = 0.8; return; }
        const q = l4front(R, 0.16, 0), joint = S.world.createJoint(pl.WeldJoint({ frequencyHz: 6, dampingRatio: 0.7 }, b, tgt.robot.body, q));
        R.grab = { robot: tgt.robot, joint, t: 1.6 }; R.l4.pounce = 0;
        callout(S, 'BITTEN!', q.x, q.y, false); say(S, `${R.name} sinks its fangs into ${tgt.robot.name}'s ${tgt.label.toLowerCase()}`, R.id);
      }
    },
    think(S, R, c) {
      const st = R.l4, E = c.E, p = R.body.getPosition(), b = R.body;
      if (R.grab) return l4Drag(S, R, c.ep);
      if (!E.alive || !c.ok || R.fried) return null;
      if (S.step % 60 === (R.id * 30) % 60 || !st.plan) st.plan = readEnemy(S, R); // re-plans every 0.5 s: clever, not omniscient
      if (st.tell > 0) { st.tell -= DT; if (st.tell <= 0) { st.pounce = 1.0; const m = b.getMass(), f = b.getWorldVector(V(1, 0)), err = Math.abs(wrap(Math.atan2(c.dy, c.dx) - b.getAngle())); if (err < 0.5) b.applyLinearImpulse(V(f.x * m * 2.6, f.y * m * 2.6), b.getWorldCenter(), true); callout(S, 'POUNCE!', p.x, p.y, false); } }
      if (st.pounce > 0) { st.pounce -= DT; return { tx: c.ep.x + c.ev.x * 0.3, ty: c.ep.y + c.ev.y * 0.3, speed: 1 }; }
      if (st.feint > 0) { st.feint -= DT; if (st.feint <= 0.2) return { tx: p.x - c.dx / c.dist * 2, ty: p.y - c.dy / c.dist * 2, speed: 1 }; return { tx: c.ep.x, ty: c.ep.y, speed: 1 }; }
      if (st.plan.weak && c.dist < 2.8 && st.tell <= 0) { st.tell = 0.35; st.stalkT = 0; }
      st.stalkT += DT; if (st.stalkT > 6 && c.dist < 2.4) { st.stalkT = 0; st.feint = 0.6; }
      // stalk: circle at 1.6 m against the way the enemy turns, staying out of its weapon arc
      const ew = E.body.getAngularVelocity(); if (S.step % 90 === 0) st.side = Math.abs(ew) > 0.5 ? -Math.sign(ew) : st.side;
      const cur = Math.atan2(p.y - c.ep.y, p.x - c.ep.x), goal = cur + st.side * 0.8, rr = Math.max(1.5, R.hl + E.hl + 0.75);
      return { tx: c.ep.x + Math.cos(goal) * rr, ty: c.ep.y + Math.sin(goal) * rr, speed: 1 };
    },
  };

  // ---------------- GRANDMASTER: a carousel of three small tools (wedge, axe, saw). Its brain picks the counter, and baits the enemy into arena traps ----------------
  const GMT = ['flipper', 'saw', 'axe'], GMA = [0, TAU / 3, -TAU / 3];
  // ---------------- THE HOUSE ROBOT: a huge neutral robot with a giant overhead mallet ----------------
  // It winds up slowly (strobe lamps = the tell), locks its aim on where the target is, then slams. Robots that keep moving
  // get out of the way, so it lands about 1 swing in 10, but a hit takes the lid off and does heavy damage.
  const HOUSE = { reach: 0.85, wind: 2.0, head: 0.04, dmg: 160, lid: 45, rec: 0.7, cool: 1.0, keep: 2.2, speed: 0.3, patrol: 1.5, scatter: 0.38, run: 0.8 };
  const houseDown = H => H.stun > 0 || (H.flipped && !H.W.invert) || H.chipFreeze > 0 || !weaponOk(H);
  function houseAvoid(S, R, p, tx, ty) {
    const H = S.house; if (!H || !H.alive || R.enemy === H || houseDown(H)) return null;
    const hp = H.body.getPosition(), hx = p.x - hp.x, hy = p.y - hp.y, d = Math.hypot(hx, hy) || 0.01, st = H.l4 || {};
    // the mallet is going up and I'm under where it will come down: get out
    // (straight along its own axis, forwards or backwards, whichever takes it away from the spot and not into the House Robot: no time to turn)
    const bolt = (ax, ay) => {
      const a0 = R.body.getAngle(), fx = Math.cos(a0), fy = Math.sin(a0);
      if (R.fleeFrom !== st.swing) { // pick a way out once per swing and stick to it (flip it once if it is blocked)
        let sg = fx * ax + fy * ay; if (Math.abs(sg) < 0.1) sg = -(fx * p.x + fy * p.y); sg = sg >= 0 ? 1 : -1;
        if (-(fx * hx + fy * hy) * sg > 0.8 * d) sg = -sg; // that way is straight into it
        const lim = HALF - S.sq.x - 0.45; if (Math.abs(p.x + fx * sg * 1.2) > lim || Math.abs(p.y + fy * sg * 1.2) > lim) sg = -sg; // or into the wall
        R.fleeFrom = st.swing; R.flee = sg; R.fleeStuck = 0; R.fleeFlipped = false;
      }
      const v = R.body.getLinearVelocity(); if (Math.hypot(v.x, v.y) < 0.25) R.fleeStuck += DT; else R.fleeStuck = 0;
      if (R.fleeStuck > 0.35 && !R.fleeFlipped) { R.flee = -R.flee; R.fleeFlipped = true; }
      R.fleeT = 0.1; return [p.x + fx * R.flee * 1.6, p.y + fy * R.flee * 1.6, 1, 'flee'];
    };
    if (st.mode === 'wind' && st.aim) { const ax = p.x - st.aim[0], ay = p.y - st.aim[1], da = Math.hypot(ax, ay) || 0.01; if (da < R.hl + HOUSE.run) return bolt(ax, ay); }
    const gx = tx - p.x, gy = ty - p.y;
    if (d < HOUSE.keep) { // too close: back off, sliding round it on the side of my target
      const k = (HOUSE.keep - d) / HOUSE.keep, sg = (hx * gy - hy * gx) >= 0 ? 1 : -1;
      if (d < HOUSE.keep * 0.85 && !R.grab) { R.away = [hx / d - hy / d * sg * 0.6, hy / d + hx / d * sg * 0.6]; R.awayT = 0.1; } // much too close: drive out, forwards or backwards
      return [p.x + hx / d * (0.8 + 0.8 * k) - hy / d * sg * 0.5, p.y + hy / d * (0.8 + 0.8 * k) + hx / d * sg * 0.5, 1, 'keep']; // close target: it may reverse out
    }
    // the way to my target passes close to it: go round
    const sl2 = gx * gx + gy * gy || 1, tt = clamp(-(hx * gx + hy * gy) / sl2, 0, 1), cx = hx + gx * tt, cy = hy + gy * tt, cl = Math.hypot(cx, cy);
    if (tt > 0 && tt < 1 && cl < HOUSE.keep) { const ux = cl > 0.05 ? cx / cl : -hy / d, uy = cl > 0.05 ? cy / cl : hx / d; return [hp.x + ux * HOUSE.keep * 1.2, hp.y + uy * HOUSE.keep * 1.2, 1]; }
    return null;
  }
  L4W.mallet = {
    build(S, R, k) {
      const { hl, hw } = k;
      R.arm = k.addInt('arm', 'Mallet arm', [-0.2 * hl, 0], 160, { top: true });
      R.wmotor = k.addInt('wmotor', 'Mallet ram', [-0.5 * hl, 0.3 * hw], 80);
      R.l4 = { mode: 'idle', t: 0, aim: null, swing: 0, swings: 0, hits: 0 };
      R.fx.beacon = 1;
      for (const y of [-0.62, 0.62]) lamp(R, -0.05 * hl, y * hw, '#FF8A1A', 'beacon', { src: 'beacon', r: 0.045 }); // the house beacons
      for (const [x, y] of [[0.78, -0.78], [0.78, 0.78], [-0.78, -0.78], [-0.78, 0.78]]) lamp(R, x * hl, y * hw, '#FF3B2B', 'state', { src: 'wind', strobe: true, r: 0.03 });
    },
    ok: R => R.arm.hp > 0,
    step(S, R, c) {
      const st = R.l4; R.fx.beacon = 1; R.fx.wind = st.mode === 'wind' ? clamp(1 - st.t / HOUSE.wind, 0.06, 1) : 0;
      if (st.mode === 'wind') {
        st.t -= DT;
        if (!c.ok) { st.mode = 'idle'; st.aim = null; R.cool = HOUSE.cool; return; }
        if (st.t <= 0) L4W.mallet.slam(S, R, c);
        return;
      }
      if (st.mode === 'slam') { st.t -= DT; if (st.t <= 0) { st.mode = 'idle'; st.aim = null; R.cool = HOUSE.cool; } return; }
      if (!c.ok || R.cool > 0) return;
      // someone in reach of the mallet: start the wind-up and lock the aim on where it is now.
      // It doesn't swing at a robot that can't get away (flipped, stunned, stuck, held).
      const b = R.body, p = b.getPosition(), a = b.getAngle(); let best = null, bd = 1e9;
      for (const Q of S.robots) {
        if (Q === R || !Q.alive || Q.airborne > 0.1 || Q.flipped || Q.stun > 0 || Q.snagged || !canDrive(Q) || Q.noDrive > 0.3 || S.robots.some(G => (G.grab && G.grab.robot === Q) || (G.carry && G.carry.robot === Q))) continue;
        if (Q === st.lastHit && S.t - st.lastHitT < 5) continue; // it just hit this one: it lets it crawl away
        const qp = Q.body.getPosition(); if (Math.max(Math.abs(qp.x) - (HALF - S.sq.x), Math.abs(qp.y) - (HALF - S.sq.y)) > -(Q.hl + 0.45)) continue; // pinned against the wall: no way out
        const dx = qp.x - p.x, dy = qp.y - p.y, d = Math.hypot(dx, dy), rel = Math.abs(wrap(Math.atan2(dy, dx) - a));
        if (d < R.hl + HOUSE.reach + Q.hl * 0.5 && d > R.hl * 0.9 && rel < 0.75 && d < bd) { bd = d; best = Q; }
      }
      if (best) {
        const qp = best.body.getPosition(), dx = qp.x - p.x, dy = qp.y - p.y, d = Math.hypot(dx, dy) || 1, dc = clamp(d, R.hl + 0.25, R.hl + HOUSE.reach);
        st.mode = 'wind'; st.t = HOUSE.wind; st.aim = [p.x + dx / d * dc, p.y + dy / d * dc]; st.victim = best; st.swing++;
        if (st.swing % 4 === 1) say(S, `${R.name} raises the mallet over ${best.name}`, R.id);
      }
    },
    slam(S, R, c) { // SLAM: it comes down where the target was when the wind-up started
      const st = R.l4, b = R.body, sa = S.rng() * 6.283, sr = HOUSE.scatter * Math.sqrt(S.rng()); st.mode = 'slam'; st.t = HOUSE.rec; st.swings++;
      const x = st.aim[0] + Math.cos(sa) * sr, y = st.aim[1] + Math.sin(sa) * sr; st.aim = [x, y]; // a huge, clumsy hammer: it lands a little off the mark
      let tgt = null;
      for (const [ox, oy] of [[0, 0], [HOUSE.head, 0], [-HOUSE.head, 0], [0, HOUSE.head], [0, -HOUSE.head]]) { const q = topPartAt(S, x + ox, y + oy, R); if (q && q.robot !== R && q.robot.alive && q.robot.airborne <= 0.1) { tgt = q; break; } }
      S.fx.push({ type: 'slam', x, y, power: 60 }); S.fx.push({ type: 'thud', x, y, power: 1 });
      // only a blow on the body (chassis, under the lid) lands; on a wheel, plate or weapon it glances off the edge
      const glance = tgt && tgt.kind !== 'chassis';
      st.lastSlam = { t: S.t, hit: !!tgt && !glance, glance, dealt0: R.stats.dealt, victim: tgt ? tgt.robot.id : null, part: tgt ? tgt.label : null };
      if (glance) {
        const T = tgt.robot, lp = tgt.body.getLocalPoint(V(x, y)); st.glances = (st.glances || 0) + 1;
        hit(S, tgt, HOUSE.dmg * 0.25 * Math.min(1, c.pw) * c.mf0, { src: R, cause: 'mallet', top: true, lp: [lp.x, lp.y], blp: tgt.body === T.body ? [lp.x, lp.y] : null, x, y, pen: 1 });
        S.fx.push({ type: 'spark', x, y, power: 30 }); callout(S, 'GLANCING BLOW!', x, y, false);
      } else if (tgt) {
        const T = tgt.robot, lp = tgt.body.getLocalPoint(V(x, y));
        hit(S, tgt, HOUSE.dmg * Math.min(1, c.pw) * c.mf0, { src: R, cause: 'mallet', top: true, lp: [lp.x, lp.y], blp: tgt.body === T.body ? [lp.x, lp.y] : null, x, y, pen: 2 });
        if (T.lid.attached) lidHit(S, T, HOUSE.lid, { src: R, cause: 'mallet', lp: [lp.x, lp.y], blp: [lp.x, lp.y] }); // big enough to take a lid off
        const tp = T.body.getPosition(), hp = b.getPosition(), ux = tp.x - hp.x, uy = tp.y - hp.y, ul = Math.hypot(ux, uy) || 1, m = T.body.getMass();
        knock(T, ux / ul * m * 2.2, uy / ul * m * 2.2); T.stun = Math.max(T.stun, 0.3); T.lifted = 0.4; st.hits++; st.lastHit = T; st.lastHitT = S.t; // knocked clear and dazed
        S.fx.push({ type: 'spark', x, y, power: 70 }); callout(S, 'SMASHED!', x, y, true); say(S, `${R.name} brings the mallet down on ${T.name}!`, R.id, true);
      } else { callout(S, 'WHUMP!', x, y, false); if (st.swings % 3 === 1) say(S, `${R.name}'s mallet hits the floor`, R.id); }
      for (const Q of S.robots) if (Q !== R && Q.alive) { const qp = Q.body.getPosition(), dd = Math.hypot(qp.x - x, qp.y - y); if (dd < 0.9 && dd > 0.01) { const k = 18 * (1 - dd / 0.9) * Q.body.getMass() / 40; knock(Q, (qp.x - x) / dd * k, (qp.y - y) / dd * k); } } // the floor jumps
    },
    think(S, R, c) {
      const st = R.l4, p = R.body.getPosition();
      if (R.flipped) { R.selfRight += DT; if (R.selfRight > 2.5 && R.arm.hp > 0) { R.flipped = false; R.selfRight = 0; R.airborne = 0.3; say(S, `${R.name} heaves itself back over with the mallet`, R.id); } }
      if (st.mode === 'wind' && st.aim) return { tx: st.aim[0], ty: st.aim[1], speed: 0 }; // stands still and faces the spot
      if (st.mode === 'slam') return { tx: p.x + Math.cos(R.body.getAngle()), ty: p.y + Math.sin(R.body.getAngle()), speed: 0 };
      const m = HOUSE.patrol; return { tx: clamp(c.ep.x, -m, m), ty: clamp(c.ep.y, -m, m), speed: HOUSE.speed }; // it patrols the middle: it doesn't chase robots into the corners
    },
  };
  L4W.carousel = {
    build(S, R, k) {
      const { body, hl, hw } = k, cb = S.world.createBody({ type: 'dynamic', position: body.getPosition(), angle: body.getAngle(), angularDamping: 2, linearDamping: 0.2 });
      cb.createFixture({ shape: pl.Circle(0.12), density: 6 / (Math.PI * 0.0144), filterMaskBits: 0, filterCategoryBits: 0 });
      const rot = (vs, an) => vs.map(([x, y]) => [x * Math.cos(an) - y * Math.sin(an), x * Math.sin(an) + y * Math.cos(an)]);
      const r0 = hl * 0.92;
      const wv = rot([[r0, -0.22], [r0 + 0.24, -0.2], [r0 + 0.24, 0.2], [r0, 0.22]], GMA[0]);
      R.gmWedge = k.addPart('flipper', 'Carousel flipper', 'weapon', wv, { mass: 6, hp: 140, sharp: 0.3, tough: 0.5, friction: 0.15, body: cb, z: 2 }); R.gas = 10;
      const av = rot([[r0, -0.07], [r0 + 0.12, -0.12], [r0 + 0.2, -0.05], [r0 + 0.2, 0.05], [r0 + 0.12, 0.12], [r0, 0.07]], GMA[2]);
      R.gmAxe = k.addPart('gmaxe', 'Carousel axe', 'weapon', av, { mass: 5, hp: 130, sharp: 0.9, tough: 0.3, body: cb, z: 2 });
      const sp = rot([[r0 + 0.1, 0]], GMA[1])[0], sbw = cb.getWorldPoint(V(sp[0], sp[1])), sb = S.world.createBody({ type: 'dynamic', position: sbw, angle: body.getAngle(), bullet: true, angularDamping: 0.05 });
      const circ = []; for (let n = 0; n < 12; n++) circ.push([Math.cos(n / 12 * TAU) * 0.12, Math.sin(n / 12 * TAU) * 0.12]);
      R.gmSaw = k.addPart('gmsaw', 'Carousel saw', 'weapon', circ, { mass: 3.5, hp: 90, sharp: 2.2, tough: 0.3, rest: 0.1, friction: 0.7, body: sb, z: 2 });
      R.gmSaw.home = circ.map(v => [v[0] + sp[0], v[1] + sp[1]]); R.gmSaw.sep = true; R.gmSaw.spin = 0; R.gmSaw.mount = sp;
      R.gmSaw.joint = S.world.createJoint(pl.RevoluteJoint({ enableMotor: true, motorSpeed: 0, maxMotorTorque: 6 }, cb, sb, sbw));
      R.carJ = S.world.createJoint(pl.RevoluteJoint({ enableMotor: true, motorSpeed: 0, maxMotorTorque: 150, referenceAngle: 0 }, body, cb, body.getPosition()));
      R.car = cb; R.wmotor = k.addInt('wmotor', 'Carousel drive', [-0.4 * hl, 0.25 * hw], 45);
      R.l4 = { sel: 0, want: 0, last: -9, plan: null, lidSeen: true, think: 0 };
      lamp(R, -0.62 * hl, 0, '#B79AD8', 'state', { src: 'think', r: 0.035 });
      for (let n = 0; n < 3; n++) lamp(R, -0.62 * hl + 0.075 * (n - 1), -0.45 * hw, ['#7D8078', '#47A8FF', '#FF5A3C'][n], 'state', { src: 'tool' + n, r: 0.02 });
    },
    ok: R => !!R.carJ && [R.gmWedge, R.gmAxe, R.gmSaw].some(alivePart),
    step(S, R, c) {
      const st = R.l4, b = R.body, E = c.E, on = c.ok && c.mf0 > 0, P = Math.min(1, c.pw);
      const alive = [R.gmWedge, R.gmSaw, R.gmAxe].map(alivePart);
      // the brain: pick the tool that counters this enemy right now (re-plans every 0.5 s, switches at most every 6 s unless the enemy's lid just came off)
      if (S.step % 60 === (R.id * 30) % 60 || !st.plan) {
        const I = (st.plan = E.alive ? readEnemy(S, R) : st.plan); st.think = 0.3;
        if (I) {
          const ew = E.spec.weapon; let want = (FLIPME[ew] && R.gas > 0) ? 0 : I.chip || I.drones || I.crippled ? 1 : I.lid ? 2 : 1;
          if (!alive[want]) want = [0, 1, 2].filter(k2 => alive[k2]).sort((a2, b2) => (a2 === 1 ? -1 : 0) - (b2 === 1 ? -1 : 0))[0];
          const lidEvt = st.lidSeen && !I.lid; st.lidSeen = I.lid;
          if (R.foRandom) { if (S.t - st.last > 6) { const al = [0, 1, 2].filter(k2 => alive[k2]); st.last = S.t; if (al.length) { want = al[Math.floor(S.rng() * al.length)]; R.fo.picks = (R.fo.picks || 0) + 1; if (want !== st.want) { st.want = want; const p = b.getPosition(); callout(S, ['FLIPPER?!', 'SAW?!', 'AXE?!'][want], p.x, p.y, false); say(S, `${R.name} has no hat to think with: it grabs its ${GMT[want]} at random`, R.id); } } } } // T68: the hat is off, the brain picks blind
          else if (want != null && want !== st.want && (S.t - st.last > 6 || lidEvt)) { st.want = want; st.last = S.t; const p = b.getPosition(); callout(S, ['FLIPPER!', 'SAW!', 'AXE!'][want], p.x, p.y, false); say(S, `${R.name} reads ${E.name} and spins up its ${GMT[want]}`, R.id); }
        }
      }
      if (st.think > 0) st.think -= DT;
      R.fx.think = st.think > 0 ? 1 : 0.25;
      const err = R.carJ ? wrap(-GMA[st.want] - R.carJ.getJointAngle()) : 9; st.switching = Math.abs(err) > 0.25; st.sel = st.switching ? -1 : st.want;
      for (let n = 0; n < 3; n++) R.fx['tool' + n] = !alive[n] ? 0 : st.sel === n ? 1 : st.want === n ? 0.5 + 0.5 * Math.sin(S.t * 20) : 0.2;
      if (R.carJ) jointTo(R.carJ, -GMA[st.want], 10, on ? 160 * P : 6, 9);
      // the flipper: throws whatever is on it (10 shots of gas); it gets under drums, discs and rams
      if (R.flipAnim > 0) R.flipAnim -= DT;
      if (on && st.sel === 0 && alivePart(R.gmWedge) && R.cool <= 0 && R.gas > 0 && E.alive && !(E.flipped && !E.W.invert)) {
        const tg = partInFront(S, R, [0.3], [0, R.hw * 0.4, -R.hw * 0.4]);
        if (tg && tg.robot.airborne <= 0) { const T = tg.robot, m = clamp(b.getMass() / T.body.getMass(), 0.6, 1.5), q = l4front(R, 0.3, 0);
          T.body.applyLinearImpulse(V(c.fwd.x * 70 * m, c.fwd.y * 70 * m), T.body.getWorldCenter(), true); T.body.applyAngularImpulse((S.rng() - 0.5) * 40, true); launch(S, T, 0.55 + 0.4 * m * S.rng(), R);
          const lp = tg.body.getLocalPoint(q); hit(S, tg, 6, { src: R, cause: 'gmflip', lp: [lp.x, lp.y], x: q.x, y: q.y }); R.gas--; R.cool = 2.0; R.flipAnim = 0.35; callout(S, 'FLIPPED!', q.x, q.y, false); }
      }
      // the saw: full speed when it is the front tool, idling otherwise
      if (alivePart(R.gmSaw) && R.gmSaw.joint) {
        const sm = on ? (st.sel === 1 ? 110 : 35) * P : 0; R.gmSaw.joint.setMotorSpeed(sm); R.gmSaw.joint.setMaxMotorTorque(on ? 6 * c.jk * P : 0.4);
        R.gmSaw.spin = R.gmSaw.body.getAngularVelocity() - R.car.getAngularVelocity(); const sf = Math.min(1, Math.abs(R.gmSaw.spin) / 110);
        if (on && sf > 0.25) grind(S, R, R.gmSaw, sf, 18, 'gmsaw', 240);
      }
      // the axe: an overhead chop when it is in front and something is under it
      if (R.swing > 0) {
        R.swing -= DT;
        if (R.swing <= 0) { const q = l4front(R, 0.3, 0), tg = topPartAt(S, q.x, q.y, R); if (tg && tg.robot !== R) { const lp = tg.body.getLocalPoint(q); hit(S, tg, 30 * P, { src: R, cause: 'gmaxe', top: true, lp: [lp.x, lp.y], blp: tg.body === tg.robot.body ? [lp.x, lp.y] : null, x: q.x, y: q.y, pen: 1.4 }); tg.robot.lifted = 0.3; S.fx.push({ type: 'spark', x: q.x, y: q.y, power: 45 }); } else S.fx.push({ type: 'thud', x: q.x, y: q.y }); R.cool = 0.9; R.recover = 0.45; }
        return;
      }
      if (R.recover > 0) { R.recover -= DT; return; }
      if (on && st.sel === 2 && alivePart(R.gmAxe) && R.cool <= 0 && partInFront(S, R, [0.3], [0])) R.swing = 0.2;
    },
    think(S, R, c) {
      const st = R.l4, E = c.E, p = R.body.getPosition();
      if (!E.alive || R.fried) return null;
      if (st.switching) return { tx: p.x - c.dx / c.dist * 1.5, ty: p.y - c.dy / c.dist * 1.5, speed: 0.8 }; // back off while the carousel turns
      // bait: an arena trap is about to fire near the enemy: stand behind it so the enemy drives through it
      if (S.evt && S.evt.warnPts && S.evt.t < S.evt.warn) for (const q of S.evt.warnPts) {
        const de = Math.hypot(c.ep.x - q[0], c.ep.y - q[1]), dm = Math.hypot(p.x - q[0], p.y - q[1]);
        if (de < 2.2 && de > q[2] && dm > q[2] + R.hl) { const ux = (q[0] - c.ep.x) / (de || 1), uy = (q[1] - c.ep.y) / (de || 1); st.bait = q; return { tx: q[0] + ux * (q[2] + R.hl + 0.45), ty: q[1] + uy * (q[2] + R.hl + 0.45), speed: 1 }; }
      }
      // rockets and slugs coming in: sidestep
      if (!(st.jukeCd > 0)) for (const pr of S.projs) { if (pr.owner === R || !pr.body) continue; const pp = pr.body.getPosition(), v = pr.body.getLinearVelocity(), rx = p.x - pp.x, ry = p.y - pp.y, rl = Math.hypot(rx, ry), ps = Math.hypot(v.x, v.y) || 1; if (rl < 1.4 && (rx * v.x + ry * v.y) / (rl * ps) > 0.9) { const sd = (v.x * ry - v.y * rx) > 0 ? 1 : -1; st.juke = 0.35; st.jukeDir = [-v.y / ps * sd, v.x / ps * sd]; st.jukeCd = 1.2; break; } }
      if (st.jukeCd > 0) st.jukeCd -= DT;
      if (st.juke > 0) { st.juke -= DT; return { tx: p.x + st.jukeDir[0] * 1.5, ty: p.y + st.jukeDir[1] * 1.5, speed: 1 }; }
      // crates: deny them when it is about as close as the enemy
      if (S.crates.length) { const cr = S.crates[0], dm = Math.hypot(cr.x - p.x, cr.y - p.y), de = Math.hypot(cr.x - c.ep.x, cr.y - c.ep.y); if (dm < de * 1.25 && dm < 3.5 && c.dist > 1.0) return { tx: cr.x, ty: cr.y, speed: 1 }; }
      return null;
    },
  };
  // ================= Robot Wars designs (Kev, 13 Nov): new level 4 mechanisms, built for the 2.0.1 contact and wear physics =================
  // TALON: a hooked beak drops from above, pierces the lid (cracks!), holds on and carries the victim up off its wheels like a trophy.
  // ROTISSERIE: rotating pincers grab and hold, a flamethrower roasts what they hold and the pincers turn it so the flames reach its sides.
  // BLACKSMITH: tongs clamp the enemy against an anvil nose and an overhead hammer pounds it while it is held.
  const RW = { beakDmg: 40, beakHold: 2.0, beakSqueeze: 28, flameHeat: 8, flameDmg: 1.8, roastT: 3.0, smithHold: 2.4, smithDmg: 20, smithBeat: 0.8 };
  // the first point ahead of the nose that lands on the enemy's body (chassis or a plate) rather than its weapon; else the first part at all
  function bodyAhead(S, R, xs, yo) { let first = null; for (const x of xs) { const q = l4front(R, x, yo || 0), t = topPartAt(S, q.x, q.y, R); if (!t || t.robot === R) continue; if (!first) first = { part: t, q }; if (t.body === t.robot.body && (t.kind === 'chassis' || t.kind === 'armour')) return { part: t, q }; } return first; }
  function rwRight(S, R, can, what) { if (!(R.flipped && can && R.airborne <= 0)) return; R.selfRight += DT; if (R.selfRight > 1.0) { R.flipped = false; R.selfRight = 0; R.airborne = 0.3; say(S, `${R.name} pushes itself back over with its ${what}`, R.id); } }
  function grabWeld(S, R, T, q, t) { const joint = S.world.createJoint(pl.WeldJoint({ frequencyHz: 6, dampingRatio: 0.7 }, R.body, T.body, q)); R.grab = { robot: T, joint, t }; return R.grab; }
  function letGo(S, R, cool) { if (R.grab) { if (R.grab.joint) S.world.destroyJoint(R.grab.joint); R.grab = null; } R.cool = Math.max(R.cool, cool || 0); if (R.l4) R.l4.busy = false; }
  L4W.beak = {
    build(S, R, k) {
      const { hl, hw } = k;
      R.tool = k.addPart('wedge', 'Lower beak', 'weapon', [[hl, -hw * 0.75], [hl + 0.24, -hw * 0.32], [hl + 0.27, 0], [hl + 0.24, hw * 0.32], [hl, hw * 0.75]], { mass: 8, hp: 150, sharp: 0.3, tough: 0.35, friction: 0.08, z: 2 });
      R.beakRam = k.addInt('beakram', 'Beak ram', [0.15 * hl, 0], 110, { top: true });
      R.wmotor = k.addInt('wmotor', 'Beak hydraulics', [-0.35 * hl, 0.2 * hw], 45);
      R.l4 = { mode: 'idle', t: 0, alp: null }; R.beakBend = 0;
      lamp(R, hl * 0.55, -hw * 0.42, '#FF3B2B', 'state', { src: 'grip', r: 0.03 }); lamp(R, hl * 0.55, hw * 0.42, '#FF3B2B', 'state', { src: 'grip', r: 0.03 });
      for (let n = 0; n < 4; n++) lamp(R, (0.25 - n * 0.2) * hl, 0, '#FFB020', 'chase', { idx: n, n: 4, src: 'strike', r: 0.02 });
    },
    ok: R => R.beakRam.hp > 0 && alivePart(R.tool),
    step(S, R, c) {
      const st = R.l4, b = R.body, E = c.E, on = c.ok && c.mf0 > 0, P = Math.min(1, c.pw);
      R.fx.grip = R.grab ? 1 : 0; R.fx.strike = st.mode === 'strike' ? 1 : 0;
      if (R.grab) { // holding: squeeze through the hole, keep it up off its wheels, carry it to a wall
        const g = R.grab, T = g.robot; g.t -= DT; st.busy = true; T.lifted = Math.max(T.lifted, 0.12); T.trophyT = S.t + 0.1;
        if (on && T.alive) { const ap = T.body.getWorldPoint(V(st.alp[0], st.alp[1])); hit(S, T.chassis, RW.beakSqueeze * DT * P, { src: R, cause: 'beak', top: true, lp: st.alp, blp: st.alp, x: ap.x, y: ap.y, pen: 1.8, ignoreThr: true }); if (S.step % 6 === 0) S.fx.push({ type: 'spark', x: ap.x, y: ap.y, power: 10 }); }
        if (g.t <= 0 || !on || !T.alive || weldForce(g.joint) > 9000) { letGo(S, R, 1.3); const tp = T.body.getPosition(); if (T.alive && on) { knock(T, c.fwd.x * 40, c.fwd.y * 40); callout(S, 'DROPPED!', tp.x, tp.y, false); } }
        return;
      }
      if (st.mode === 'strike') {
        st.t -= DT; if (st.t > 0) return;
        st.mode = 'idle'; R.cool = 1.2;
        const off = R.beakBend * 0.6, ah = bodyAhead(S, R, [0.22, 0.32, 0.42, 0.52].map(x => x - Math.abs(R.beakBend) * 0.2), off), tp = ah && ah.part, q = ah ? ah.q : l4front(R, 0.3, off); // the beak reaches over a front weapon to the body behind it
        if (!tp || !tp.robot.alive) { S.fx.push({ type: 'thud', x: q.x, y: q.y }); return; }
        const T = tp.robot, lp = tp.body.getLocalPoint(q);
        hit(S, tp, RW.beakDmg * P, { src: R, cause: 'beak', top: true, lp: [lp.x, lp.y], blp: tp.body === T.body ? [lp.x, lp.y] : null, x: q.x, y: q.y, pen: 2.0, ignoreThr: true });
        S.fx.push({ type: 'spark', x: q.x, y: q.y, power: 45 }); S.fx.push({ type: 'punch', x: q.x, y: q.y, power: 22 });
        if (S.wx.bend && (tp.kind === 'chassis' || tp.kind === 'armour') && tp.bumper !== 'rubber' && Math.abs(lp.y) > 0.08) { // off-centre on hard metal: the beak is wrenched sideways
          const was = R.beakBend; R.beakBend = clamp(was + Math.sign(lp.y) * (0.01 + S.rng() * 0.025) * P, -0.4, 0.4);
          if (Math.abs(was) < 0.12 && Math.abs(R.beakBend) >= 0.12) { cxCount(S, R, 'wbend'); callout(S, 'BENT!', q.x, q.y, false); say(S, `${R.name}: beak bent, it strikes off to the side now`, R.id, true); }
        }
        // pierced the body: hold on (not a spinning weapon, not too heavy, not on its way up)
        if (tp.body === T.body && T.airborne <= 0 && !spinningPart(tp) && T.body.getMass() < b.getMass() * 1.5 && !(T.quantumT > 0)) {
          grabWeld(S, R, T, q, RW.beakHold); st.alp = [lp.x, lp.y]; st.busy = true; callout(S, 'TROPHY!', q.x, q.y, true); say(S, `${R.name}'s beak pierces ${T.name}'s ${tp.label.toLowerCase()} and lifts it off its wheels`, R.id, true);
        } else callout(S, 'PECKED!', q.x, q.y, false);
        return;
      }
      if (on && R.cool <= 0 && E.alive) { const tp = partInFront(S, R, [0.22, 0.32], [0, 0.1, -0.1]); if (tp && tp.robot.airborne <= 0) { st.mode = 'strike'; st.t = 0.16; } }
    },
    think(S, R, c) { rwRight(S, R, R.beakRam.hp > 0, 'beak'); return R.grab ? l4Drag(S, R, c.ep) : null; },
  };
  L4W.roaster = {
    build(S, R, k) {
      const { body, hl, hw } = k; R.pincers = [];
      for (const sg of [-1, 1]) {
        const px = hl + 0.02, py = sg * (hw - 0.02), ao = sg * 0.75, ab = S.world.createBody({ type: 'dynamic', position: body.getWorldPoint(V(px, py)), angle: body.getAngle() + ao, bullet: true, angularDamping: 0.6 });
        const av = [[0, -0.06], [0.34, -0.065], [0.47, -0.03], [0.53, 0.05], [0.44, 0.065], [0, 0.06]].map(([x, y]) => [x, y * -sg]); // a big curved claw, tip hooked inwards (level 4 looks the part: Kev, 13 Nov)
        const q = k.addPart('pincer', sg < 0 ? 'Left pincer' : 'Right pincer', 'weapon', av, { mass: 5.5, hp: 130, sharp: 1.1, tough: 0.3, rest: 0.2, friction: 0.9, body: ab, z: 2 });
        q.home = av.map(v => [px + v[0] * Math.cos(ao) - v[1] * Math.sin(ao), py + v[0] * Math.sin(ao) + v[1] * Math.cos(ao)]);
        q.joint = S.world.createJoint(pl.RevoluteJoint({ enableLimit: true, lowerAngle: sg < 0 ? -0.95 : -0.75, upperAngle: sg < 0 ? 0.75 : 0.95, referenceAngle: 0, enableMotor: true, motorSpeed: 0, maxMotorTorque: 10 }, body, ab, body.getWorldPoint(V(px, py))));
        q.sep = true; q.side = sg; R.pincers.push(q);
      }
      R.nozzle = k.addInt('nozzle', 'Flame nozzle', [0.25 * hl, 0], 60, { top: true });
      R.wmotor = k.addInt('wmotor', 'Pincer drive', [-0.3 * hl, 0.2 * hw], 42);
      R.l4 = { mode: 'idle', close: 0, roll: 1 };
      lamp(R, -0.55 * hl, 0, '#5AB0FF', 'state', { src: 'pilot', r: 0.03 }); // pilot light
      for (let n = 0; n < 5; n++) lamp(R, -0.3 * hl + n * 0.07 - 0.14, -0.6 * hw, n < 2 ? '#E8C547' : n < 4 ? '#FF8A2A' : '#FF3B2B', 'state', { src: 'heat', at: n / 5, r: 0.018 }); // how hot the victim is
    },
    ok: R => R.pincers.some(alivePart) && R.nozzle.hp > 0,
    step(S, R, c) {
      const st = R.l4, b = R.body, E = c.E, on = c.ok && c.mf0 > 0, P = Math.min(1, c.pw), fwd = c.fwd;
      R.fx.pilot = c.ok && R.nozzle.hp > 0 ? 1 : 0;
      const T = R.grab ? R.grab.robot : E; let hot = 0; if (T && T.alive) for (const q of T.internals) hot = Math.max(hot, q.heat); R.fx.heat = Math.min(1, hot / 90);
      // pincers: open wide, slam shut on a robot in the mouth, hold while gripping
      const closing = R.grab || st.close > 0; if (st.close > 0) st.close -= DT;
      for (const q of R.pincers) if (q.joint) { const inw = -q.side; q.joint.setMotorSpeed(closing ? inw * (R.grab ? 4 : 12) : -inw * 4); q.joint.setMaxMotorTorque(on ? (closing ? 120 : 30) * c.jk * P : 2); }
      // the flamethrower: a short cone from the nose; at point blank on a held robot it is twice as hot
      st.flame = false;
      if (on && R.nozzle.hp > 0 && E.alive && !R.foTrail) { // (T71c: no fuel tanks, no flame at the nose)
        const ep = E.body.getPosition(), dx = ep.x - c.pos.x, dy = ep.y - c.pos.y, d = Math.hypot(dx, dy), rel = Math.abs(wrap(Math.atan2(dy, dx) - b.getAngle()));
        if (R.grab || (d < R.hl + E.hl + 1.0 && rel < 0.45)) {
          st.flame = true; const k2 = R.grab ? 2 : 1, mz = l4front(R, -0.05, 0), ta = b.getAngle();
          for (let i = -3; i <= 3; i++) {
            const fa = ta + i * 0.1, end = [mz.x + Math.cos(fa) * 1.3, mz.y + Math.sin(fa) * 1.3], h = ray(S, [mz.x, mz.y], end, R.group);
            if (h && h.drone) damageDrone(S, h.drone, 1.6 * DT, R, h.x, h.y);
            if (h && h.part && h.part.attached && h.part.robot !== R) {
              h.part.heat += RW.flameHeat * k2 * DT; const lp = h.part.body.getLocalPoint(V(h.x, h.y));
              hit(S, h.part, RW.flameDmg * k2 * DT, { src: R, cause: 'flame', ignoreThr: true, noPen: true }); h.part.robot.lastHeater = R;
              if (h.part.body === h.part.robot.body) { const inn = nearestInternal(h.part.robot, [lp.x, lp.y]); if (inn) inn.heat += 2.6 * k2 * DT; }
            }
          }
        }
      }
      R.flameOn = st.flame ? 0.1 : 0;
      if (R.grab) { // turn it on the spit: alternate twists, so the flames reach its sides and back
        const g = R.grab, T2 = g.robot; g.t -= DT; st.busy = true; T2.lifted = Math.max(T2.lifted, 0.12);
        if (on) { // turn it on the spit: its weapon swings away to one side, so the flames reach its flank (and its weapon misses)
          const tp2 = T2.body.getPosition(), toR = Math.atan2(c.pos.y - tp2.y, c.pos.x - tp2.x), side = wrap(T2.body.getAngle() - toR); if (S.step % 90 === 0 && Math.abs(side) > 1.2) st.roll = -Math.sign(side) || st.roll;
          const want = st.roll * 1.6, e = wrap(want - side); T2.body.applyTorque(clamp(e * 3, -1, 1) * 140 * T2.body.getMass() / 100 - T2.body.getAngularVelocity() * 12, true); }
        if (g.t <= 0 || !on || !T2.alive || weldForce(g.joint) > 8500 || R.pincers.filter(alivePart).length < 2) { letGo(S, R, 1.4); if (T2.alive && on) { const tp = T2.body.getPosition(); knock(T2, fwd.x * 50, fwd.y * 50); callout(S, 'WELL DONE!', tp.x, tp.y, false); } }
        return;
      }
      if (!on || R.cool > 0 || !E.alive) return;
      const tg = partInFront(S, R, [0.18, 0.3], [0, 0.12, -0.12]);
      if (tg && tg.robot.airborne <= 0) {
        if (spinningPart(tg)) { R.cool = 0.8; return; }
        st.close = 0.3;
        const bent = R.pincers.some(q => q.kinkSum > 0.3); // bent claws don't close round anything any more
        if (!bent && R.pincers.filter(alivePart).length === 2 && tg.robot.body.getMass() < b.getMass() * 1.4) { const q = l4front(R, 0.14, 0); grabWeld(S, R, tg.robot, q, RW.roastT); callout(S, 'ON THE SPIT!', q.x, q.y, true); say(S, `${R.name} grabs ${tg.robot.name} and turns the flames on`, R.id, true); }
        else R.cool = 0.8;
      }
    },
    think(S, R, c) { rwRight(S, R, R.pincers.some(alivePart) && R.wmotor.hp > 0, 'pincers'); return R.grab ? { tx: c.ep.x, ty: c.ep.y, speed: 0.15 } : null; }, // holding: stay put and cook
    drive(S, R, c) { if (!R.foTrail || !R.grab) return null; R.ctl.S = 0; const k = FLYOFF.Rotisserie.back, tw = Math.sin(S.t * 1.7) * 0.25; foEv(R, 'dragS', DT); return [-k + tw, -k - tw]; }, // T71c: no flame: back up, dragging it through the burning fuel trail
  };
  L4W.smith = {
    build(S, R, k) {
      const { hl, hw } = k;
      R.tool = k.addPart('jaws', 'Tongs', 'weapon', [[hl, -hw * 0.95], [hl + 0.14, -hw * 0.9], [hl + 0.16, -hw * 0.55], [hl + 0.16, hw * 0.55], [hl + 0.14, hw * 0.9], [hl, hw * 0.95]], { mass: 11, hp: 150, sharp: 0.6, tough: 0.4, z: 2 });
      R.hammerArm = k.addInt('smitharm', 'Hammer arm', [-0.15 * hl, 0], 130, { top: true });
      R.wmotor = k.addInt('wmotor', 'Hammer ram', [-0.45 * hl, -0.25 * hw], 48);
      R.l4 = { mode: 'idle', beats: 0 };
      for (let n = 0; n < 3; n++) lamp(R, (0.35 - n * 0.22) * hl, hw * 0.6, '#FF8A2A', 'state', { src: 'forge', at: n / 3, r: 0.026 }); // forge lamps: the beats on the anvil
      lamp(R, hl * 0.8, -hw * 0.6, '#FF3B2B', 'state', { src: 'grip', r: 0.025 });
    },
    ok: R => R.hammerArm.hp > 0 && alivePart(R.tool),
    step(S, R, c) {
      const st = R.l4, b = R.body, E = c.E, on = c.ok && c.mf0 > 0 && !(R.foPause > 0), P = Math.min(1, c.pw); // (T69: the bare forge overheated: it pauses)
      R.fx.grip = R.grab ? 1 : 0; R.fx.forge = Math.min(1, st.beats / 6);
      if (R.swing > 0) { R.swing -= DT; if (R.swing <= 0) { // the hammer lands
          const T0 = R.grab ? R.grab.robot : null, ah = T0 ? { q: T0.body.getWorldPoint(V(-0.05 * T0.hl, 0)) } : bodyAhead(S, R, [0.24, 0.34, 0.44]), q = ah ? ah.q : l4front(R, 0.24, 0), tp = ah ? topPartAt(S, q.x, q.y, R) : null; // on the anvil: straight on its lid
          if (tp && tp.robot.alive) { const lp = tp.body.getLocalPoint(q); hit(S, tp, RW.smithDmg * P * (R.grab ? 1.15 : 1), { src: R, cause: 'smith', top: true, lp: [lp.x, lp.y], blp: tp.body === tp.robot.body ? [lp.x, lp.y] : null, x: q.x, y: q.y, pen: 1.4 }); tp.robot.lifted = Math.max(tp.robot.lifted, 0.25); st.beats++; S.fx.push({ type: 'spark', x: q.x, y: q.y, power: 50 }); if (R.grab && st.beats % 3 === 0) callout(S, 'CLANG!', q.x, q.y, false); }
          else S.fx.push({ type: 'thud', x: q.x, y: q.y });
          R.recover = R.grab ? 0.25 : 0.5; R.cool = R.grab ? RW.smithBeat : 1.25; } }
      if (R.recover > 0) R.recover -= DT;
      if (R.grab) {
        const g = R.grab, T = g.robot; g.t -= DT; st.busy = true;
        if (on && R.cool <= 0 && !(R.swing > 0) && !(R.recover > 0)) R.swing = 0.18;
        if (g.t <= 0 || !on || !T.alive || weldForce(g.joint) > 9000) { letGo(S, R, 1.5); st.beats = 0; }
        return;
      }
      if (!on || R.cool > 0 || R.swing > 0 || R.recover > 0 || !E.alive) return;
      const tg = partInFront(S, R, [0.2, 0.3], [0, 0.12, -0.12]);
      if (tg && tg.robot.airborne <= 0) {
        if (spinningPart(tg)) { R.cool = 0.8; return; }
        if (tg.robot.body.getMass() < b.getMass() * 1.4 && !(tg.robot.quantumT > 0)) { const q = l4front(R, 0.1, 0); grabWeld(S, R, tg.robot, q, RW.smithHold); st.beats = 0; callout(S, 'ON THE ANVIL!', q.x, q.y, true); say(S, `${R.name}'s tongs clamp ${tg.robot.name} to the anvil`, R.id, true); }
        else R.swing = 0.18; // too heavy to clamp: just hit it
      }
    },
    think(S, R, c) { rwRight(S, R, R.hammerArm.hp > 0 && R.wmotor.hp > 0, 'hammer'); return R.grab ? l4Drag(S, R, c.ep) : null; }, // held: pin it against a wall too (squeezes it with the crush rule on)
  };
  Object.assign(PIERCE, { beak: 1.2, smith: 0.55, prow: 0.7, rail: 0.9 }); Object.assign(GRINDY, { yoyo: 1 }); Object.assign(WARP, { yoyo: 1 }); Object.assign(NOKINK, { yoyo: 1 }); Object.assign(BLUNT, { pogo: 1, rail: 1, beak: 1, smith: 1, brick: 1, junk: 1, plough: 1 }); BARS.pincer = 1; KSTIFF.pincer = 0.6;
  // ---------------- JUKEBOX: four steel records stacked on its back. A tone-arm loader drops one on the turntable on its nose,
  // the turntable spins it up, then it is let go: a heavy free saw that bounces round the arena (walls curve it with its spin),
  // hurts anyone it touches (its own robot too, a bit), spins down, and lies there until someone picks it up again (ENCORE!) ----------------
  // record states: stack (welded on the back, only the top one collides), load (on the loader arm, in the air), table (on the turntable joint),
  // fly (free, spinning, dangerous), floor (spun down, loose junk that the loader can pick up), broken (destroyed)
  const JUKE = { r: 0.21, mass: 10, rpm: 130, launch: 9, loadT: 0.7, english: 0.22, ffK: 0.4, eK: 0.08, keep: 0.86 }; // keep: spin kept after a hit or a wall. eK: damage per joule the rim loses in a bite (2.0.1: no knob, the energy decides)
  function jukeFilter(q, on) { // on: collide like a normal part of this robot; 'free': collide with everything; off: no collisions
    for (let f = q.body.getFixtureList(); f; f = f.getNext()) f.setFilterData(on === 'free' ? { groupIndex: 0, categoryBits: 1, maskBits: 0xffff } : on ? { groupIndex: q.robot.group, categoryBits: 1, maskBits: 0xffff } : { groupIndex: q.robot.group, categoryBits: 0, maskBits: 0 });
  }
  L4W.jukebox = {
    build(S, R, k) {
      const { body, hl, hw } = k; R.records = [];
      R.l4 = { stackAt: [-0.42 * hl, 0], tableAt: [hl + 0.1, 0], table: null, load: null, rpm: 0, spilled: false, last: -9 };
      const circ = []; for (let n = 0; n < 16; n++) circ.push([Math.cos(n / 16 * TAU) * JUKE.r, Math.sin(n / 16 * TAU) * JUKE.r]);
      for (let n = 0; n < 4; n++) {
        const wp = body.getWorldPoint(V(R.l4.stackAt[0], R.l4.stackAt[1])), sb = S.world.createBody({ type: 'dynamic', position: wp, angle: body.getAngle() + n * 0.7, bullet: true, angularDamping: 0.22, linearDamping: 0.35 });
        const q = k.addPart('record', 'Record ' + (n + 1), 'weapon', circ, { mass: JUKE.mass, hp: 110, sharp: 0.6, tough: 0.3, rest: 0.55, friction: 0.25, body: sb, z: 2 });
        q.home = circ.map(v => [v[0] + R.l4.stackAt[0], v[1] + R.l4.stackAt[1]]); q.sep = true; q.idx = n; q.state = 'stack'; q.col = ['#E8C547', '#D24B3A', '#47A8FF', '#4CC26A'][n];
        q.joint = S.world.createJoint(pl.WeldJoint({ frequencyHz: 0 }, body, sb, wp));
        R.records.push(q);
      }
      R.records.forEach((q, n) => jukeFilter(q, n === 3)); // only the top record of the stack collides
      R.loader = k.addInt('loader', 'Record loader', [-0.05 * hl, 0.55 * hw], 70, { top: true });
      R.wmotor = k.addInt('wmotor', 'Turntable motor', [0.55 * hl, 0], 45);
      for (let n = 0; n < 8; n++) lamp(R, -0.15 * hl + n * 0.052 - 0.18, -0.62 * hw, n < 4 ? '#4CC26A' : n < 6 ? '#E8C547' : '#FF3B2B', 'state', { src: 'rpm', at: n / 8, r: 0.018 }); // VU meter: the turntable's speed
      lamp(R, 0.25 * hl, 0.55 * hw, '#FF5AC8', 'state', { src: 'live', strobe: true, r: 0.028 }); // ON AIR: a record is flying
    },
    ok: R => !!R.wmotor && R.records.some(q => q.state !== 'broken' && !q.gone),
    step(S, R, c) {
      const st = R.l4, b = R.body, E = c.E, on = c.ok && c.mf0 > 0, P = Math.min(1, c.pw), fwd = c.fwd;
      const recs = R.records.filter(q => !q.gone);
      for (const q of recs) { if (q.state !== 'broken' && q.hp <= 0) q.state = 'broken'; if (q.state !== 'table') q.sharp = 0.6; }
      const stack = recs.filter(q => q.state === 'stack' && q.attached).sort((a, b2) => a.idx - b2.idx);
      // the top of the stack is the only one that collides; a big hit on it knocks it loose
      stack.forEach((q, n) => { const top = n === stack.length - 1; if (q.top !== top) { jukeFilter(q, top); q.top = top; } });
      const top = stack[stack.length - 1];
      if (top) { if (top.hpSeen != null && top.hpSeen - top.hp >= 12 && S.rng() < 0.5) loose(top, 2.5, 'KNOCKED LOOSE!'); top.hpSeen = top.hp; }
      function loose(q, kick, say0) { // off the robot, onto the floor as junk
        if (q.joint) { S.world.destroyJoint(q.joint); q.joint = null; }
        q.attached = false; q.state = 'floor'; q.top = false; jukeFilter(q, 'free'); q.body.setBullet(true);
        const a = S.rng() * TAU; q.body.setLinearVelocity(V(Math.cos(a) * kick + b.getLinearVelocity().x, Math.sin(a) * kick + b.getLinearVelocity().y));
        if (!S.debris.includes(q)) S.debris.push(q); if (say0) { const p = q.body.getPosition(); callout(S, say0, p.x, p.y, false); }
      }
      // landing upside down spills the whole stack
      if (R.flipped && !st.spilled && stack.length) { st.spilled = true; for (const q of stack) loose(q, 2 + S.rng() * 2); const p = b.getPosition(); callout(S, 'SPILLED!', p.x, p.y, true); say(S, `${R.name} lands upside down and spills its records`, R.id, true); }
      if (!R.flipped) st.spilled = false;
      // the turntable
      const T = st.table;
      if (T && T.joint && T.attached && T.state === 'table') {
        T.joint.setMotorSpeed(on ? JUKE.rpm * P * (R.rage > 0 ? 1.15 : 1) : 0); T.joint.setMaxMotorTorque(on ? 60 * c.jk * P : 0.5);
        T.spin = T.body.getAngularVelocity() - b.getAngularVelocity(); st.rpm = Math.min(1, Math.abs(T.spin) / JUKE.rpm);
        T.sharp = 0.6 + 2.0 * st.rpm; // on the platter it is a horizontal disc spinner: a spun-up record hits like one
        if (on && st.rpm > 0.3) grind(S, R, T, st.rpm, 12, 'record', 180);
        if (on && R.wmotor.hp > 0) R.wmotor.heat += 0.7 * DT;
      } else { st.rpm = Math.max(0, st.rpm - DT); if (T && T.state !== 'table') st.table = null; }
      R.fx.rpm = st.rpm; R.fx.live = recs.some(q => q.state === 'fly') ? 1 : 0;
      // flying records: hurt, ricochet with english, spin down to the floor
      for (const q of recs) {
        if (q.state !== 'fly') continue;
        const w = q.body.getAngularVelocity(), sf = Math.min(1, Math.abs(w) / JUKE.rpm); q.spin = w;
        if (Math.abs(w) < 15) { q.state = 'floor'; q.flyBy = null; continue; }
        if (q.wallCd > 0) q.wallCd -= DT; if (q.hitCd > 0) q.hitCd -= DT;
        for (let ce = q.body.getContactList(); ce; ce = ce.next) {
          const cc = ce.contact; if (!cc.isTouching()) continue;
          const fo = cc.getFixtureA().getBody() === q.body ? cc.getFixtureB() : cc.getFixtureA(), u = fo.getUserData() || {};
          const wm = cc.getWorldManifold(null); if (!wm || !wm.points.length) continue; const cp = wm.points[0], sc = q.body.getPosition();
          if (u.wall && !(q.wallCd > 0)) { // a spinning disc grabs the wall and kicks off sideways: bank shots curve
            let nx = sc.x - cp.x, ny = sc.y - cp.y; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
            const tv = -w * JUKE.r * JUKE.english; q.body.applyLinearImpulse(V(-ny * tv * JUKE.mass, nx * tv * JUKE.mass), sc, true); q.body.setAngularVelocity(w * JUKE.keep);
            q.wallCd = 0.15; q.banked = (q.banked || 0) + 1; if (S.step % 2 === 0) S.fx.push({ type: 'spark', x: cp.x, y: cp.y, power: 18 });
          } else if (u.part && u.part.attached && !(u.part.robot === q.noHit && S.t < q.noHitT)) { // cuts whatever it touches; its own robot too (less)
            const Q = u.part.robot, own = Q === q.flyBy, lp = u.part.body.getLocalPoint(cp);
            let tx2 = -(cp.y - sc.y), ty2 = cp.x - sc.x; const tl = Math.hypot(tx2, ty2) || 1; tx2 = tx2 / tl * Math.sign(w); ty2 = ty2 / tl * Math.sign(w);
            hit(S, u.part, 16 * DT * sf * (own ? JUKE.ffK : 1), { src: own ? null : q.flyBy, cause: 'record', lp: [lp.x, lp.y], blp: u.part.body === Q.body ? [lp.x, lp.y] : null, x: cp.x, y: cp.y, ignoreThr: true, pen: 0.9 });
            knock(Q, tx2 * 200 * sf * DT * ARC.knock, ty2 * 200 * sf * DT * ARC.knock, cp);
            if (!(q.hitCd > 0)) { q.hitCd = 0.15; q.body.setAngularVelocity(w * JUKE.keep); if (q.flyBy && !own) q.flyBy.l4.hits = (q.flyBy.l4.hits || 0) + 1; // the bite: the rim's energy goes into the cut
              hit(S, u.part, 0.5 * (0.5 * JUKE.mass * JUKE.r * JUKE.r) * w * w * (1 - JUKE.keep * JUKE.keep) * JUKE.eK * (own ? JUKE.ffK : 1), { src: own ? null : q.flyBy, cause: 'record', lp: [lp.x, lp.y], blp: u.part.body === Q.body ? [lp.x, lp.y] : null, x: cp.x, y: cp.y, pen: 1.1 }); if (q.banked && !own && sf > 0.4) { callout(S, 'B-SIDE!', cp.x, cp.y, true); say(S, `${q.flyBy ? q.flyBy.name : 'A record'}'s record banks off the wall into ${Q.name}`, q.flyBy ? q.flyBy.id : 0, true); } q.banked = 0; }
            if (S.step % 3 === 0) S.fx.push({ type: 'spark', x: cp.x, y: cp.y, power: 14, nx: tx2, ny: ty2 });
          } else if (u.drone && u.drone.alive && u.drone.owner !== q.flyBy) damageDrone(S, u.drone, 16 * DT * sf, q.flyBy, cp.x, cp.y);
        }
      }
      // the loader: carries a record from the stack (or the floor) to the turntable
      const loaderOk = R.loader.hp > 0 && on && !R.flipped;
      if (st.load) {
        const L0 = st.load, q = L0.q; L0.t += DT; const k2 = Math.min(1, L0.t / JUKE.loadT), e = k2 * k2 * (3 - 2 * k2);
        const from = L0.from, to = st.tableAt, lx = from[0] + (to[0] - from[0]) * e, ly = from[1] + (to[1] - from[1]) * e + Math.sin(Math.PI * e) * 0.22; // swings over on the loader's side
        const wp = b.getWorldPoint(V(lx, ly)); q.body.setTransform(wp, q.body.getAngle() + DT * 3); q.body.setLinearVelocity(b.getLinearVelocityFromWorldPoint(wp)); q.body.setAngularVelocity(b.getAngularVelocity());
        st.armAt = [lx, ly]; st.busy = true;
        if (!q.attached || q.state === 'broken' || !loaderOk) { if (q.attached && q.state !== 'broken') loose(q, 1); st.load = null; st.busy = false; } // the loader lost it: it drops to the floor
        else if (k2 >= 1) { // on the platter
          const tp = b.getWorldPoint(V(st.tableAt[0], st.tableAt[1])); q.body.setTransform(tp, q.body.getAngle());
          q.joint = S.world.createJoint(pl.RevoluteJoint({ enableMotor: true, motorSpeed: 0, maxMotorTorque: 10 }, b, q.body, tp)); q.state = 'table'; jukeFilter(q, true); for (let f = q.body.getFixtureList(); f; f = f.getNext()) f.setFriction(0.25); st.table = q; st.load = null; st.busy = false;
          if (L0.floor) { callout(S, 'ENCORE!', tp.x, tp.y, false); say(S, `${R.name} picks a record back up`, R.id); if (R.fo) R.fo.fetch = (R.fo.fetch || 0) + 1; }
        }
        return;
      }
      st.armAt = null;
      if (!loaderOk) return;
      if (!st.table) {
        const top2 = stack[stack.length - 1];
        // pick one up off the floor (any record of its own that has spun down and lies within reach), else take the top of the stack
        const pk = recs.find(q => q.state === 'floor' && !q.mag && Math.hypot(q.body.getPosition().x - b.getPosition().x, q.body.getPosition().y - b.getPosition().y) < R.hl + (R.foReach != null ? R.foReach : 0.7)); // the loader reaches out 0.7 m (T68: 0.25 m once its crate has tipped)
        if (pk) { const lp = b.getLocalPoint(pk.body.getPosition()); S.debris.splice(S.debris.indexOf(pk), 1); pk.attached = true; pk.state = 'load'; jukeFilter(pk, false); st.load = { q: pk, t: 0, from: [lp.x, lp.y], floor: true }; }
        else if (top2) { if (top2.joint) { S.world.destroyJoint(top2.joint); top2.joint = null; } top2.state = 'load'; top2.top = false; jukeFilter(top2, false); st.load = { q: top2, t: 0, from: st.stackAt.slice() }; }
        return;
      }
      // let go: spun up, lined up on the enemy (with a lead), at range. The last record stays on as a spinner unless one is lying around to fetch
      const q = st.table; if (!E.alive || st.rpm < 0.8 || !q.joint) return;
      const ep = E.body.getPosition(), ev = E.body.getLinearVelocity(), pos = c.pos, d0 = Math.hypot(ep.x - pos.x, ep.y - pos.y), lead = d0 / JUKE.launch;
      const ax = ep.x + ev.x * lead - pos.x, ay = ep.y + ev.y * lead - pos.y, err = Math.abs(wrap(Math.atan2(ay, ax) - b.getAngle()));
      if (err < (d0 < 1.6 ? 0.3 : 0.1) && d0 < 4.6 && S.t - st.last > 0.6) { // point-blank too: the record slams straight in and bounces back within reach
        S.world.destroyJoint(q.joint); q.joint = null; q.attached = false; q.state = 'fly'; q.flyBy = R; q.banked = 0; jukeFilter(q, 'free'); q.noHit = R; q.noHitT = S.t + 0.35;
        for (let f = q.body.getFixtureList(); f; f = f.getNext()) f.setFriction(0.05); // slick rim: it glances off and keeps its spin (the cut is the bite above)
        const v = b.getLinearVelocity(); q.body.setLinearVelocity(V(v.x + fwd.x * JUKE.launch, v.y + fwd.y * JUKE.launch)); if (!S.debris.includes(q)) S.debris.push(q);
        b.applyLinearImpulse(V(-fwd.x * JUKE.mass * 3, -fwd.y * JUKE.mass * 3), b.getWorldCenter(), true); st.table = null; st.last = S.t; st.rpm = 0; st.thrown = (st.thrown || 0) + 1;
        const tp = q.body.getPosition(); callout(S, 'DROP THE DISC!', tp.x, tp.y, false); say(S, `${R.name} lets a record fly`, R.id);
      }
    },
    think(S, R, c) {
      const st = R.l4, p = R.body.getPosition(), E = c.E; if (!E.alive || R.fried) return null;
      const recs = R.records.filter(q => !q.gone), ready = st.table && st.rpm > 0.8;
      // nothing to throw: go and fetch the nearest record of its own lying on the floor (not right next to the enemy)
      if (!st.table && !st.load && !recs.some(q => q.state === 'stack')) {
        const fl = recs.filter(q => q.state === 'floor' && !q.mag).map(q => { const qp = q.body.getPosition(); return { q, d: Math.hypot(qp.x - p.x, qp.y - p.y), de: Math.hypot(qp.x - c.ep.x, qp.y - c.ep.y) }; }).filter(o => o.de > 0.8).sort((a, b2) => a.d - b2.d)[0];
        if (fl) { const qp = fl.q.body.getPosition(); return { tx: qp.x, ty: qp.y, speed: 1 }; }
        return null;
      }
      if (!ready) { // spinning up: keep out of reach, circle at 2.3 m
        if (c.dist < 2.0) { const cur = Math.atan2(p.y - c.ep.y, p.x - c.ep.x) + R.orbit * 0.6; return { tx: c.ep.x + Math.cos(cur) * 2.3, ty: c.ep.y + Math.sin(cur) * 2.3, speed: 1 }; }
        return { tx: c.ep.x, ty: c.ep.y, speed: 0.25 };
      }
      // ready: turn onto the enemy (with a lead) and let go; from far away close in to 3.5 m first
      const lead = c.dist / JUKE.launch, tx = c.ep.x + c.ev.x * lead, ty = c.ep.y + c.ev.y * lead;
      return { tx, ty, speed: c.dist > 3.5 ? 1 : 0.1 };
    },
  };
  // ---------------- GAUCHO: a bola launcher. Two steel balls on a short cord, thrown spinning; whatever they hit, they wrap:
  // round a wheel or a flank they tie that side's wheels up, round the front they tie the weapon. Then the nose saw goes in.
  // Spinning weapons cut the cord. (Kev, 13 Nov: projectiles, but something new.)
  const BOLA = { r: 0.055, mass: 1.6, half: 0.2, v: 9, spin: 18, life: 2.4, tie: 3.0, reload: 2.4 };
  L4W.bola = {
    build(S, R, k) {
      const { hl, hw } = k;
      { const px = hl + 0.12, body = k.body, sb = S.world.createBody({ type: 'dynamic', position: body.getWorldPoint(V(px, 0)), angle: body.getAngle(), bullet: true, angularDamping: 0.05 }); // the finisher: a saw on the nose
        const circ = []; for (let n = 0; n < 12; n++) circ.push([Math.cos(n / 12 * TAU) * 0.15, Math.sin(n / 12 * TAU) * 0.15]);
        R.gSaw = k.addPart('gmsaw', 'Nose saw', 'weapon', circ, { mass: 4.5, hp: 100, sharp: 2.4, tough: 0.3, rest: 0.1, friction: 0.7, body: sb, z: 2 });
        R.gSaw.home = circ.map(v => [v[0] + px, v[1]]); R.gSaw.sep = true; R.gSaw.spin = 0;
        R.gSaw.joint = S.world.createJoint(pl.RevoluteJoint({ enableMotor: true, motorSpeed: 0, maxMotorTorque: 7 }, body, sb, body.getWorldPoint(V(px, 0)))); }
      R.wmotor = k.addInt('wmotor', 'Saw motor', [0.55 * hl, 0], 40);
      R.launcher = k.addInt('launcher', 'Bola launcher', [-0.1 * hl, 0], 70, { top: true });
      R.bolaA = R.body.getAngle(); R.bolas = []; R.l4 = { mode: 'idle' };
      lamp(R, -0.6 * hl, -0.5 * hw, '#4CC26A', 'state', { src: 'ready', r: 0.025 }); lamp(R, -0.6 * hl, 0.5 * hw, '#FF8A2A', 'state', { src: 'tied', strobe: true, r: 0.025 });
    },
    ok: R => R.launcher.hp > 0 || alivePart(R.gSaw),
    step(S, R, c) {
      const b = R.body, E = c.E, on = c.ok && R.launcher.hp > 0 && power(R) > 0, pos = c.pos, P = Math.min(1, c.pw);
      if (alivePart(R.gSaw) && R.gSaw.joint) { const sOn = c.ok && c.mf0 > 0; R.gSaw.joint.setMotorSpeed(sOn ? 110 * P : 0); R.gSaw.joint.setMaxMotorTorque(sOn ? 7 * c.jk * P : 0.4); R.gSaw.spin = R.gSaw.body.getAngularVelocity() - b.getAngularVelocity(); const sf = Math.min(1, Math.abs(R.gSaw.spin) / 110); if (sOn && sf > 0.25) grind(S, R, R.gSaw, sf, 18, 'gmsaw', 260); }
      // the launcher turret tracks the enemy (with a lead)
      if (E.alive) { const ep = E.body.getPosition(), ev = E.body.getLinearVelocity(), d0 = Math.hypot(ep.x - pos.x, ep.y - pos.y), ld = d0 / BOLA.v, want = Math.atan2(ep.y + ev.y * ld - pos.y, ep.x + ev.x * ld - pos.x), tr = 3 * DT * (c.jk < 1 ? 0.45 : 1); R.bolaA += clamp(wrap(want - R.bolaA), -tr, tr) + b.getAngularVelocity() * DT * 0.3; R.bolaErr = Math.abs(wrap(want - R.bolaA)); R.bolaD = d0; }
      if (R.foFlick) { R.bolaA = b.getAngle(); if (E.alive) { const ep = E.body.getPosition(); R.bolaErr = Math.abs(wrap(Math.atan2(ep.y - pos.y, ep.x - pos.x) - R.bolaA)); } } // T71c: no turret: it can only flick bolas straight off its nose
      for (const Q of S.robots) if (Q.wmotor && Q.wmotor.bolaJam > 0) Q.wmotor.bolaJam -= DT / Math.max(1, S.robots.filter(X => X.spec.weapon === 'bola').length);
      const tiedE = E.alive && (E.slots.some(s => s.tangled > 0) || (E.wmotor && E.wmotor.bolaJam > 0));
      R.fx.ready = on && R.cool <= 0 ? 1 : 0; R.fx.tied = tiedE ? 1 : 0;
      for (const B of R.bolas) this.fly(S, R, B);
      R.bolas = R.bolas.filter(B => !B.done);
      if (!on || R.cool > 0 || !E.alive || tiedE || R.bolas.length || R.bolaErr > 0.15 || R.bolaD < 1.1 || R.bolaD > (R.foFlick ? FLYOFF.Gaucho.reach : 4.6)) return;
      // throw: two balls either side of the aim line, the pair spinning round its middle
      const dx = Math.cos(R.bolaA), dy = Math.sin(R.bolaA), px = -dy, py = dx, cx = pos.x + dx * 0.35, cy = pos.y + dy * 0.35, v = b.getLinearVelocity(), balls = [];
      for (const sg of [-1, 1]) {
        const bb = S.world.createBody({ type: 'dynamic', position: V(cx + px * sg * BOLA.half, cy + py * sg * BOLA.half), bullet: true, linearDamping: 0.25, angularDamping: 0.5 });
        bb.createFixture({ shape: pl.Circle(BOLA.r), density: BOLA.mass / (Math.PI * BOLA.r * BOLA.r), restitution: 0.3, friction: 0.6, filterGroupIndex: R.group, userData: { bola: true } });
        balls.push(bb);
      }
      const bv = BOLA.v * (R.foFlick ? FLYOFF.Gaucho.vK : 1); for (const [k2, bb] of balls.entries()) { const sg = k2 ? 1 : -1, tv = BOLA.spin * BOLA.half; bb.setLinearVelocity(V(v.x + dx * bv + dx * tv * sg, v.y + dy * bv + dy * tv * sg)); } // spun about the middle: one ball leads, one lags
      const joint = S.world.createJoint(pl.DistanceJoint({ frequencyHz: 0, dampingRatio: 0, collideConnected: false }, balls[0], balls[1], balls[0].getPosition(), balls[1].getPosition()));
      R.bolas.push({ balls, joint, t: 0, stuck: [null, null], welds: [], tie: null, done: false });
      R.cool = BOLA.reload; b.applyLinearImpulse(V(-dx * 6, -dy * 6), b.getWorldCenter(), true); S.fx.push({ type: 'launch', x: cx, y: cy });
    },
    fly(S, R, B) {
      B.t += DT;
      const end = () => { for (const w of B.welds) if (w) S.world.destroyJoint(w); if (B.joint) S.world.destroyJoint(B.joint); for (const bb of B.balls) S.world.destroyBody(bb); B.done = true; };
      if (B.tie) { B.tie.t -= DT; if (B.tie.t <= 0 || !B.tie.robot.alive) { const p = B.balls[0].getPosition(); callout(S, 'UNTIED!', p.x, p.y, false); end(); R.cool = Math.max(R.cool, BOLA.reload); } return; } // the next bola only once this one is off: no tie-lock
      if (B.t > BOLA.life && !B.stuck.some(Boolean)) { end(); return; }
      B.balls.forEach((bb, i) => {
        if (B.stuck[i]) return;
        for (let ce = bb.getContactList(); ce; ce = ce.next) {
          const cc = ce.contact; if (!cc.isTouching()) continue;
          const fo = cc.getFixtureA().getBody() === bb ? cc.getFixtureB() : cc.getFixtureA(), u = fo.getUserData() || {};
          if (!u.part || !u.part.attached || u.part.robot === R) continue;
          const P = u.part, p = bb.getPosition();
          if (B.joint && (spinningPart(P) || ((P.key === 'blade' || P.key === 'shell') && P.robot.bladeW > 12))) { S.world.destroyJoint(B.joint); B.joint = null; callout(S, 'CUT!', p.x, p.y, false); return; } // a spinning weapon cuts the cord
          B.welds[i] = S.world.createJoint(pl.WeldJoint({ frequencyHz: 8, dampingRatio: 0.7 }, bb, P.body, p)); B.stuck[i] = P;
          const lp = P.body.getLocalPoint(p); hit(S, P, 5, { src: R, cause: 'bola', lp: [lp.x, lp.y], blp: P.body === P.robot.body ? [lp.x, lp.y] : null, x: p.x, y: p.y });
          return;
        }
      });
      // wrapped: once both balls are on it (or one has been on it a moment while the cord swings round), it is tied up
      const st = B.stuck.filter(Boolean); if (!st.length) return;
      B.wrapT = (B.wrapT || 0) + DT; if (st.length < 2 && B.wrapT < 0.3) return;
      const T = st[0].robot; let what = '';
      for (const P of st) {
        if (P.robot !== T) continue;
        const wp = P.body.getWorldPoint(V(centroid(P.verts)[0], centroid(P.verts)[1])), lp = T.body.getLocalPoint(wp);
        if (P.kind === 'wheel' && P.slot) { P.slot.tangled = BOLA.tie; what = 'wheels'; }
        else if (lp.x > T.hl * 0.45 && T.wmotor && P.kind === 'weapon') { T.wmotor.jam = Math.max(T.wmotor.jam, BOLA.tie * 0.8); T.wmotor.bolaJam = BOLA.tie * 0.8; what = what || 'weapon'; }
        else { const sd = Math.sign(lp.y) || 1; for (const s of T.slots) if (Math.sign(s.lp[1]) === sd) s.tangled = BOLA.tie; what = 'wheels'; }
      }
      B.tie = { robot: T, t: BOLA.tie }; const p = T.body.getPosition();
      callout(S, what === 'weapon' ? 'WEAPON TIED!' : 'TANGLED!', p.x, p.y, true); say(S, `${R.name}'s bola wraps round ${T.name}'s ${what || 'hull'}`, R.id, true);
    },
    think(S, R, c) {
      const E = c.E, p = R.body.getPosition(); if (!E.alive) return null;
      if (E.slots.some(s => s.tangled > 0) || (E.wmotor && E.wmotor.bolaJam > 0)) return { tx: c.ep.x, ty: c.ep.y, speed: 1 }; // tied up: go in with the saw
      const cur = Math.atan2(p.y - c.ep.y, p.x - c.ep.x) + R.orbit * 0.45; // keep throwing range and circle
      if (R.foFlick && R.cool <= 0 && !R.bolas.length && c.dist > 1.6 && c.dist < FLYOFF.Gaucho.reach) return { tx: c.ep.x, ty: c.ep.y, speed: 0.05 }; // T71c: no turret: stop and turn its nose on the robot to flick a bola
      if (c.dist < 1.6) return { tx: p.x - c.dx / c.dist * 2, ty: p.y - c.dy / c.dist * 2, speed: 1 };
      return { tx: c.ep.x + Math.cos(cur) * 2.8, ty: c.ep.y + Math.sin(cur) * 2.8, speed: 1 };
    },
  };
  // =====================================================================================================
  // Three arena-physics candidates (Kev, 13 Nov: "really think about new design, look at the disc jockey").
  // Like the Jukebox, each weapon has a life cycle in the arena; there is no damage knob anywhere:
  // a hit's damage is the energy it carries times the same joules-to-damage rate as the Jukebox's records (JUKE.eK).
  // =====================================================================================================
  function freeBody(q) { for (let f = q.body.getFixtureList(); f; f = f.getNext()) f.setFilterData({ groupIndex: 0, categoryBits: 1, maskBits: 0xffff }); }
  function noCollide(q) { for (let f = q.body.getFixtureList(); f; f = f.getNext()) f.setFilterData({ groupIndex: q.robot.group, categoryBits: 0, maskBits: 0 }); }
  function inArena(S, x, y, m) { const lx = HALF - S.sq.x - m, ly = HALF - S.sq.y - m; return [clamp(x, -lx, lx), clamp(y, -ly, ly)]; }
  function firstTouch(body, R, skipRobot) { // the first attached robot part (not R's) this body is touching
    for (let ce = body.getContactList(); ce; ce = ce.next) {
      const cc = ce.contact; if (!cc.isTouching()) continue;
      const fo = cc.getFixtureA().getBody() === body ? cc.getFixtureB() : cc.getFixtureA(), u = fo.getUserData() || {};
      if (!u.part || !u.part.attached || u.part.robot === R || u.part.robot === skipRobot) continue;
      const wm = cc.getWorldManifold(null); if (!wm || !wm.points.length) continue;
      return { part: u.part, p: wm.points[0] };
    }
    return null;
  }

  // ---------------- SCAVENGER: no ammo of its own. A vacuum mouth sucks up the junk the fight tears off (wheels, plates,
  // records, blades, its own bits too) and an air cannon fires it back. The cannon gives every shot the same energy, so a light
  // bolt flies fast and a heavy plate flies slow; the shot's damage is the energy it loses in the hit. Fired junk lands on the
  // floor again and gets sucked back up: the messier the fight, the deadlier it gets.
  const SCAV = { starter: 3, reach: 1.6, cone: 0.75, suck: 55, mouth: 0.36, cap: 6, maxM: 9, shotE: 520, vmax: 22, reload: 0.9 };
  function scavEdible(d) { return !d.gone && !d.foLost && !d.attached && !d.mag && !d.inHopper && !d.shotBy && d.kind !== 'chassis' && d.key !== 'brick' && !(d.key === 'record' && d.state !== 'floor') && d.body && d.body.isActive() && d.body.getMass() <= SCAV.maxM; }
  L4W.scav = {
    build(S, R, k) {
      const { hl, hw } = k;
      R.tool = k.addPart('wedge', 'Intake scoop', 'weapon', [[hl, -hw - 0.04], [hl + 0.2, -hw * 0.85], [hl + 0.2, hw * 0.85], [hl, hw + 0.04]], { mass: 9, hp: 150, sharp: 0.3, tough: 0.35, friction: 0.05, z: 2 });
      R.intake = k.addInt('intake', 'Vacuum fan', [0.35 * hl, 0], 60);
      R.cannon = k.addInt('aircan', 'Air cannon', [-0.05 * hl, -0.35 * hw], 80, { top: true });
      R.hopper = []; R.shots = []; R.l4 = { suck: 0, last: -9, fired: 0, ate: 0 };
      // it comes in with a starter load of scrap (3 x 2.5 kg) so it is not toothless before the fight makes junk; fired, it lands like any junk
      for (let n = 0; n < SCAV.starter; n++) {
        const vs = [[-0.08, -0.05], [0.06, -0.07], [0.09, 0.03], [0.0, 0.08], [-0.09, 0.04]].map(([x, y]) => [x * (1 + 0.15 * n), y]);
        const sb = S.world.createBody({ type: 'dynamic', position: k.body.getPosition(), linearDamping: 0.9, angularDamping: 1.2 });
        const part = { key: 'chunk', label: 'Scrap lump', kind: 'debris', verts: vs, outline: subdivide(vs), dents: [], body: sb, robot: R, attached: false, hp: 0, maxHp: 1, heat: 0, sharp: 0.4, tough: 1, wheelRoll: false, inHopper: true };
        part.fx = sb.createFixture({ shape: pl.Polygon(vs.map(p => V(p[0], p[1]))), density: 2.5 / area(vs), friction: 0.5, restitution: 0.2, userData: { part } }); sb.setActive(false); R.hopper.push(part);
      }
      for (let n = 0; n < SCAV.cap; n++) lamp(R, (-0.75 + n * 0.11) * hl, 0.62 * hw, '#E8C547', 'state', { src: 'ammo', at: n / SCAV.cap, r: 0.02 }); // ammo gauge
      lamp(R, 0.62 * hl, -0.55 * hw, '#47A8FF', 'state', { src: 'suck', r: 0.026 }); lamp(R, 0.62 * hl, 0.55 * hw, '#47A8FF', 'state', { src: 'suck', r: 0.026 });
    },
    ok: R => R.intake.hp > 0 || R.cannon.hp > 0 || alivePart(R.tool),
    step(S, R, c) {
      const st = R.l4, b = R.body, E = c.E, on = c.ok && power(R) > 0, P = Math.min(1, c.pw), fwd = c.fwd, M = l4front(R, 0.24, 0); // it works either way up (the mouth and the barrel go right through)
      R.fx.ammo = R.hopper.length / SCAV.cap; R.fx.suck = st.suck;
      // shots in flight: the bite is the energy the junk loses when it hits a robot
      for (const sh of R.shots) {
        const d = sh.d, v = d.body.getLinearVelocity(), v2 = v.x * v.x + v.y * v.y; sh.t += DT;
        if (d.gone || !d.body.isActive()) { sh.done = true; continue; }
        const tch = sh.t > 0.06 ? firstTouch(d.body, null, null) : firstTouch(d.body, R, null);
        if (tch && tch.part.robot !== R) {
          const T = tch.part.robot, mm = d.body.getMass(), lost = Math.max(0, 0.5 * mm * (sh.v2 - v2)), lp = tch.part.body.getLocalPoint(tch.p);
          hit(S, tch.part, lost * JUKE.eK, { src: R, cause: 'junk', lp: [lp.x, lp.y], blp: tch.part.body === T.body ? [lp.x, lp.y] : null, x: tch.p.x, y: tch.p.y, pen: 1.0 });
          st.hits = (st.hits || 0) + 1; st.dmg = (st.dmg || 0) + lost * JUKE.eK;
          if (lost > 250) { callout(S, 'RETURN TO SENDER!', tch.p.x, tch.p.y, d.robot === T); if (d.robot === T) say(S, `${R.name} fires ${T.name}'s own ${d.label.toLowerCase()} back at it`, R.id, true); }
          sh.done = true;
        }
        if (v2 < 9 || sh.t > 1.5) sh.done = true;
        sh.v2 = v2;
        if (sh.done) { d.body.setLinearDamping(sh.damp); d.shotBy = null; }
      }
      R.shots = R.shots.filter(s => !s.done);
      // the vacuum: a cone in front of the mouth pulls loose junk in (the same pull on everything: light junk flies in, heavy plates creep)
      st.suck = 0;
      if (on && R.intake.hp > 0 && R.hopper.length < SCAV.cap) {
        for (const d of S.debris) {
          if (!scavEdible(d)) continue;
          const dp = d.body.getPosition(), dx = M.x - dp.x, dy = M.y - dp.y, dd = Math.hypot(dx, dy); if (dd > SCAV.reach) continue;
          if (dd > 0.2 && (-dx * fwd.x - dy * fwd.y) / dd < Math.cos(SCAV.cone)) continue;
          let lipT = false; for (let ce = d.body.getContactList(); ce && !lipT; ce = ce.next) { const cc = ce.contact, fo = cc.getFixtureA().getBody() === d.body ? cc.getFixtureB() : cc.getFixtureA(); if (cc.isTouching() && (fo.getUserData() || {}).part === R.tool) lipT = true; }
          if (dd < SCAV.mouth || lipT) { // swallowed: into the hopper (in reach of the mouth, or touching the scoop's lip)
            d.inHopper = true; d.body.setLinearVelocity(V(0, 0)); d.body.setAngularVelocity(0); d.body.setActive(false); if (d.key === 'record') d.state = 'hopper';
            S.debris.splice(S.debris.indexOf(d), 1); R.hopper.push(d); st.ate++;
            if (S.rng() < 0.5) callout(S, 'SLURP!', M.x, M.y, false); say(S, `${R.name} sucks up ${d.robot === R ? 'its own' : d.robot.name + "'s"} ${d.label.toLowerCase()}`, R.id);
            if (R.hopper.length >= SCAV.cap) break; continue;
          }
          const F = SCAV.suck * (1 - dd / SCAV.reach) * P; d.body.applyForceToCenter(V(dx / dd * F, dy / dd * F), true); st.suck = 1;
        }
        if (on) R.intake.heat += 0.4 * DT;
      }
      // the air cannon: lined up on the enemy (with a lead), in range
      if (!on || R.cannon.hp <= 0 || !R.hopper.length || !E.alive || S.t - st.last < SCAV.reload * (c.jk < 1 ? 1.6 : 1)) return;
      const d = R.hopper[R.hopper.length - 1], mm = d.body.getMass(), sp = Math.min(SCAV.vmax, Math.sqrt(2 * SCAV.shotE * P / mm));
      const ep = E.body.getPosition(), ev = E.body.getLinearVelocity(), pos = c.pos, d0 = Math.hypot(ep.x - pos.x, ep.y - pos.y), ld = d0 / sp;
      const err = Math.abs(wrap(Math.atan2(ep.y + ev.y * ld - pos.y, ep.x + ev.x * ld - pos.x) - b.getAngle()));
      if (d0 > 4.2 || d0 < R.hl + E.hl + 0.15 || err > (d0 < 1.8 ? 0.22 : 0.1)) return;
      R.hopper.pop(); st.last = S.t; st.fired++;
      const mz = l4front(R, 0.32, 0), v = b.getLinearVelocity();
      d.body.setActive(true); d.inHopper = false; if (d.key === 'record') d.state = 'floor';
      d.body.setTransform(mz, b.getAngle()); d.body.setLinearVelocity(V(v.x + fwd.x * sp, v.y + fwd.y * sp)); d.body.setAngularVelocity((S.rng() - 0.5) * 20);
      freeBody(d); d.body.setBullet(true); const damp = d.body.getLinearDamping(); d.body.setLinearDamping(0.15); // in the air it barely slows
      S.debris.push(d); d.shotBy = R; R.shots.push({ d, t: 0, v2: sp * sp, damp });
      b.applyLinearImpulse(V(-fwd.x * mm * sp, -fwd.y * mm * sp), b.getWorldCenter(), true); // recoil: a heavy shot shoves it back
      S.fx.push({ type: 'launch', x: mz.x, y: mz.y }); S.fx.push({ type: 'boom', x: mz.x, y: mz.y, power: 5 }); callout(S, 'FWOOMP!', mz.x, mz.y, false);
      say(S, `${R.name} fires ${d.robot === R ? 'its own' : d.robot.name + "'s"} ${d.label.toLowerCase()} out of its air cannon`, R.id);
    },
    think(S, R, c) {
      const p = R.body.getPosition(), E = c.E; if (!E.alive) return null;
      // hungry: drive the mouth over the nearest junk that is not right next to the enemy
      if (R.hopper.length < SCAV.cap && R.intake.hp > 0) {
        const j = S.debris.filter(scavEdible).map(d => { const dp = d.body.getPosition(); return { d, dp, dm: Math.hypot(dp.x - p.x, dp.y - p.y), de: Math.hypot(dp.x - c.ep.x, dp.y - c.ep.y) }; })
          .filter(o => o.de > 1.0 && (R.hopper.length === 0 || o.dm < 2.2)).sort((a, b2) => a.dm - b2.dm)[0];
        if (j) return { tx: j.dp.x, ty: j.dp.y, speed: j.dm < 0.9 ? 0.45 : 1 };
      }
      if (!R.hopper.length || R.cannon.hp <= 0) return null; // nothing to fire: just shove with the scoop
      // loaded: keep at 2-3 m and turn onto the lead point
      const mm = R.hopper[R.hopper.length - 1].body.getMass(), sp = Math.min(SCAV.vmax, Math.sqrt(2 * SCAV.shotE / mm)), ld = c.dist / sp, tx = c.ep.x + c.ev.x * ld, ty = c.ep.y + c.ev.y * ld;
      if (c.dist < 1.8) { const cur = Math.atan2(p.y - c.ep.y, p.x - c.ep.x) + R.orbit * 0.5; return { tx: c.ep.x + Math.cos(cur) * 2.6, ty: c.ep.y + Math.sin(cur) * 2.6, speed: 1 }; }
      return { tx, ty, speed: c.dist > 3.4 ? 0.8 : 0.08 };
    },
  };

  // ---------------- BRICKLAYER: a slewing crane on top and a stack of iron blocks on its back. It swings a block out over the
  // enemy and lets go: the block's fall (mass x g x height) is the hit. Hit or miss, the block stays in the arena as an obstacle
  // (a wall to pin against, cover from shots), and the crane picks blocks back up. Lighter as it lays them: faster.
  // A crane can drop on any side, so it never has to face the enemy's weapon.
  const BRICK = { n: 3, half: 0.17, mass: 25, reach: 1.3, rmin: 0.62, height: 1.3, swing: 0.45, slew: 6, back: 0.35, lift: 0.6, damp: 5 };
  L4W.bricks = {
    build(S, R, k) {
      const { body, hl, hw } = k; R.bricks = [];
      R.tool = k.addPart('plough', 'Dozer blade', 'weapon', [[hl, -hw - 0.06], [hl + 0.12, -hw - 0.08], [hl + 0.14, 0], [hl + 0.12, hw + 0.08], [hl, hw + 0.06]], { mass: 10, hp: 170, sharp: 0.3, tough: 0.3, z: 2 });
      R.crane = k.addInt('crane', 'Crane', [0.05 * hl, 0], 90, { top: true });
      R.l4 = { mode: 'idle', t: 0, T: 1, from: null, to: null, carry: null, stackAt: [-0.45 * hl, 0], laid: 0, drops: 0, hits: 0 };
      const sq = rect(0, 0, BRICK.half, BRICK.half);
      for (let n = 0; n < BRICK.n; n++) {
        const wp = body.getWorldPoint(V(R.l4.stackAt[0], R.l4.stackAt[1])), sb = S.world.createBody({ type: 'dynamic', position: wp, angle: body.getAngle(), linearDamping: BRICK.damp, angularDamping: 6 });
        const q = k.addPart('brick', 'Iron block ' + (n + 1), 'weapon', sq, { mass: BRICK.mass, hp: 320, sharp: 0.5, tough: 0.2, rest: 0.05, friction: 0.6, body: sb, z: 4 + n });
        q.home = sq.map(v => [v[0] + R.l4.stackAt[0], v[1] + R.l4.stackAt[1]]); q.sep = true; q.idx = n; q.state = 'stack';
        q.joint = S.world.createJoint(pl.WeldJoint({ frequencyHz: 0 }, body, sb, wp)); noCollide(q); R.bricks.push(q);
      }
      lamp(R, 0.05 * hl, 0, '#FFB020', 'state', { src: 'swing', strobe: true, r: 0.032 }); // the crane's warning beacon
      for (let n = 0; n < BRICK.n; n++) lamp(R, -0.85 * hl, (n - 1) * 0.12, '#4CC26A', 'state', { src: 'load', at: n / BRICK.n, r: 0.02 });
    },
    ok: R => R.crane.hp > 0 || alivePart(R.tool),
    step(S, R, c) {
      const st = R.l4, b = R.body, E = c.E, on = c.ok && R.crane.hp > 0 && power(R) > 0 && !R.flipped, P = Math.min(1, c.pw);
      const live = R.bricks.filter(q => !q.gone), stack = live.filter(q => q.state === 'stack' && q.attached);
      R.fx.swing = st.mode === 'out' || st.mode === 'lift' ? 1 : 0; R.fx.load = stack.length / BRICK.n;
      const loose = (q, kick) => { // off the robot, onto the floor
        if (q.joint) { S.world.destroyJoint(q.joint); q.joint = null; }
        q.attached = false; q.state = 'floor'; freeBody(q); q.body.setLinearDamping(BRICK.damp);
        if (kick) { const a = S.rng() * TAU; q.body.setLinearVelocity(V(Math.cos(a) * kick, Math.sin(a) * kick)); }
        if (!S.debris.includes(q)) S.debris.push(q);
      };
      for (const q of stack) if (q.hp <= 0) loose(q, 1); // smashed off its back
      if (R.flipped && stack.length) { for (const q of stack) loose(q, 1.5); const p = b.getPosition(); callout(S, 'SPILLED!', p.x, p.y, true); say(S, `${R.name} lands upside down and drops its iron blocks`, R.id, true); }
      rwRight(S, R, R.crane.hp > 0, 'crane');
      // a block on the hook: it moves with the crane (robot frame), up in the air, touching nothing
      const hook = (lx, ly) => { const q = st.carry, wp = b.getWorldPoint(V(lx, ly)); q.body.setTransform(wp, b.getAngle() + (st.spin || 0)); q.body.setLinearVelocity(b.getLinearVelocityFromWorldPoint(wp)); q.body.setAngularVelocity(b.getAngularVelocity()); st.armAt = [lx, ly]; };
      const arc = (from, to, e) => { const a0 = Math.atan2(from[1], from[0]), a1 = a0 + wrap(Math.atan2(to[1], to[0]) - a0), r0 = Math.hypot(from[0], from[1]), r1 = Math.hypot(to[0], to[1]), a = a0 + (a1 - a0) * e, r = r0 + (r1 - r0) * e; return [Math.cos(a) * r, Math.sin(a) * r]; };
      if (st.mode !== 'idle') {
        st.t += DT; const e0 = Math.min(1, st.t / st.T), e = e0 * e0 * (3 - 2 * e0);
        if (st.carry && (!on || !st.carry.attached)) { const q = st.carry; st.carry = null; if (q.attached) loose(q, 0.5); st.mode = 'back'; st.t = 0; st.T = BRICK.back; st.from = st.armAt || [0, 0]; st.to = [0, 0]; } // the crane died: it drops what it holds
        else if (st.mode === 'out' || st.mode === 'lift') hook(...arc(st.from, st.to, e));
        else st.armAt = arc(st.from, st.to, e);
        if (e0 < 1) return;
        if (st.mode === 'out') this.drop(S, R, c);
        else if (st.mode === 'lift') { const q = st.carry, wp = b.getWorldPoint(V(st.stackAt[0], st.stackAt[1])); q.body.setTransform(wp, b.getAngle()); q.joint = S.world.createJoint(pl.WeldJoint({ frequencyHz: 0 }, b, q.body, wp)); q.state = 'stack'; st.carry = null; st.mode = 'idle'; st.armAt = null; callout(S, 'RELOAD', wp.x, wp.y, false); }
        else { st.mode = 'idle'; st.armAt = null; }
        return;
      }
      if (!on || R.cool > 0 || (R.fo && R.fo.off)) return; // (T67: the stack has toppled, nothing left to drop)
      // swing a block out over where the enemy will be when it gets there
      if (stack.length && E.alive && E.airborne <= 0) {
        const ep = E.body.getPosition(), ev = E.body.getLinearVelocity(), pos = c.pos;
        let lp = b.getLocalPoint(ep); const top = stack[stack.length - 1], from = st.stackAt.slice(), T0 = BRICK.swing + Math.abs(wrap(Math.atan2(lp.y, lp.x) - Math.atan2(from[1], from[0]))) / BRICK.slew;
        lp = b.getLocalPoint(V(ep.x + ev.x * T0, ep.y + ev.y * T0)); const r = Math.hypot(lp.x, lp.y);
        if (r < BRICK.reach + 0.05 && r > BRICK.rmin && Math.hypot(ep.x - pos.x, ep.y - pos.y) < BRICK.reach + 0.25) {
          const rr = clamp(r, BRICK.rmin, BRICK.reach); if (top.joint) { S.world.destroyJoint(top.joint); top.joint = null; }
          top.state = 'hook'; st.carry = top; st.mode = 'out'; st.t = 0; st.T = T0; st.from = from; st.to = [lp.x / r * rr, lp.y / r * rr]; st.spin = (S.rng() - 0.5) * 0.6; st.busy = false;
          return;
        }
      }
      // lift a block off the floor back onto its back
      if (stack.length < BRICK.n) {
        const fl = live.filter(q => q.state === 'floor' && !q.gone).map(q => ({ q, lp: b.getLocalPoint(q.body.getPosition()) })).filter(o => { const r = Math.hypot(o.lp.x, o.lp.y); return r < BRICK.reach && r > 0.5; })[0];
        if (fl) { const q = fl.q; S.debris.splice(S.debris.indexOf(q), 1); q.attached = true; q.state = 'hook'; noCollide(q); st.carry = q; st.mode = 'lift'; st.t = 0; st.T = BRICK.lift; st.from = [fl.lp.x, fl.lp.y]; st.to = st.stackAt.slice(); st.spin = 0; }
      }
    },
    drop(S, R, c) {
      const st = R.l4, b = R.body, q = st.carry, P = Math.min(1, c.pw), qp = q.body.getPosition(); st.carry = null; st.drops++;
      // what is under the block: its middle first, then its corners
      let tp = null, at = qp; for (const [ox, oy] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const x = qp.x + ox * BRICK.half * 0.8, y = qp.y + oy * BRICK.half * 0.8, t = topPartAt(S, x, y, R); if (t && t.robot.alive) { tp = t; at = V(x, y); break; } }
      if (q.joint) { S.world.destroyJoint(q.joint); q.joint = null; }
      q.attached = false; q.state = 'floor'; freeBody(q); q.body.setLinearDamping(BRICK.damp); if (!S.debris.includes(q)) S.debris.push(q);
      if (tp) {
        const T = tp.robot, lp = tp.body.getLocalPoint(at), E0 = BRICK.mass * G * BRICK.height * P;
        hit(S, tp, E0 * JUKE.eK, { src: R, cause: 'brick', top: true, lp: [lp.x, lp.y], blp: tp.body === T.body ? [lp.x, lp.y] : null, x: at.x, y: at.y, pen: 1.3 });
        st.hits++; T.lifted = Math.max(T.lifted, 0.25); S.fx.push({ type: 'thud', x: at.x, y: at.y, power: 1 }); S.fx.push({ type: 'punch', x: at.x, y: at.y, power: 26 });
        callout(S, 'BRICKED!', at.x, at.y, true); say(S, `${R.name} drops an iron block on ${T.name}'s ${tp.label.toLowerCase()}`, R.id, true);
        // it bounces off the top and lands beside the robot
        const tc = T.body.getPosition(); let ux = qp.x - tc.x, uy = qp.y - tc.y; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
        const out = Math.hypot(T.hl, T.hw) + BRICK.half * 1.45 + 0.02, [x2, y2] = inArena(S, tc.x + ux * out, tc.y + uy * out, BRICK.half + 0.02);
        q.body.setTransform(V(x2, y2), q.body.getAngle()); q.body.setLinearVelocity(V(ux * 1.2, uy * 1.2));
      } else {
        const [x2, y2] = inArena(S, qp.x, qp.y, BRICK.half + 0.02); q.body.setTransform(V(x2, y2), q.body.getAngle()); q.body.setLinearVelocity(V(0, 0));
        S.fx.push({ type: 'thud', x: x2, y: y2, power: 0.6 }); callout(S, 'THUD', x2, y2, false); st.laid++;
      }
      st.mode = 'back'; st.t = 0; st.T = BRICK.back; st.from = st.armAt || st.to; st.to = [0, 0]; R.cool = 0.25;
    },
    think(S, R, c) {
      const st = R.l4, p = R.body.getPosition(), E = c.E; if (!E.alive) return null;
      const live = R.bricks.filter(q => !q.gone), stack = live.filter(q => q.state === 'stack' && q.attached);
      if (R.fo && R.fo.off) return null; // T67: the stack toppled: shove with the dozer blade
      // empty: go and stand next to a block lying on the floor (not right next to the enemy)
      if (!stack.length && !st.carry) {
        const fl = live.filter(q => q.state === 'floor').map(q => { const qp = q.body.getPosition(); return { qp, d: Math.hypot(qp.x - p.x, qp.y - p.y), de: Math.hypot(qp.x - c.ep.x, qp.y - c.ep.y) }; }).filter(o => o.de > 0.9).sort((a, b2) => a.d - b2.d)[0];
        if (fl) { if (fl.d < BRICK.reach - 0.25) return { tx: p.x, ty: p.y, speed: 0 }; return { tx: fl.qp.x, ty: fl.qp.y, speed: 1 }; }
        return null; // nothing to drop: shove with the dozer blade
      }
      // loaded: circle the enemy at crane reach, keeping out of line with its weapon
      const ea = E.body.getAngle(), off = R.orbit * (Math.PI / 2 + 0.35), r = BRICK.reach - 0.25;
      const want = Math.atan2(p.y - c.ep.y, p.x - c.ep.x), side = ea + off, cur = want + clamp(wrap(side - want), -0.6, 0.6);
      return { tx: c.ep.x + Math.cos(cur) * r, ty: c.ep.y + Math.sin(cur) * r, speed: c.dist < r - 0.15 ? 0.6 : 1 };
    },
  };

  // ---------------- SLINGSHOT (was Pendulum, 14 Nov): a harpoon gun on top fires a grapnel past the enemy into the arena wall.
  // A spike drops into the floor to hold the robot, and the winch stretches a heavy bungee in the cable (energy = winch power x
  // time, up to the bungee's limit). Spike up: the bungee flings the robot down the cable, spiked prow first, through whatever
  // is in between and on towards the wall. The hit is the robot's own momentum (normal contact physics, no damage number).
  // The swinging version (Pendulum) could not work: wheels' side grip fights a swinging cable, and the arena is too small to
  // build speed (measured: 2-4 m/s). Counters: get off the line while it charges, spinners cut the cable, the middle of the
  // arena (no wall in reach), and flippers (it can't charge upside down).
  const SLING = { gunV: 22, rope: 6.5, k: 1600, winchP: 2600, Emax: 3400, hold: 6000, rip: 9500, cool: 1.4, minRun: 0.9 };
  L4W.anchor = {
    build(S, R, k) {
      const { hl, hw } = k;
      R.tool = k.addPart('prow', 'Spiked prow', 'weapon', [[hl, -hw * 0.95], [hl + 0.24, -hw * 0.25], [hl + 0.3, 0], [hl + 0.24, hw * 0.25], [hl, hw * 0.95]], { mass: 16, hp: 230, sharp: 1.3, tough: 0.25, z: 2 });
      R.winch = k.addInt('winch', 'Harpoon winch', [-0.3 * hl, 0], 85, { top: true });
      R.l4 = { mode: 'free', A: null, rope: null, shot: null, E: 0, flings: 0, peak: 0 };
      for (let n = 0; n < 6; n++) lamp(R, (0.3 - n * 0.12) * hl, -0.62 * hw, n < 3 ? '#4CC26A' : n < 5 ? '#E8C547' : '#FF3B2B', 'state', { src: 'charge', at: n / 6, r: 0.019 }); // the charge meter
      lamp(R, -0.3 * hl, 0.5 * hw, '#FF3B2B', 'state', { src: 'spiked', strobe: true, r: 0.028 });
    },
    ok: R => R.winch.hp > 0 || alivePart(R.tool),
    cut(S, R, why, big) {
      const st = R.l4; if (st.A && st.mode !== 'free') st.ret = { from: (st.mode === 'shot' && st.shot ? st.shot.at : st.A).slice(), t0: S.t };
      if (st.spike) { S.world.destroyJoint(st.spike); st.spike = null; } if (st.gnd) { S.world.destroyBody(st.gnd); st.gnd = null; }
      st.mode = 'free'; st.E = 0; R.cool = Math.max(R.cool, SLING.cool); if (why) { const p = R.body.getPosition(); callout(S, why, p.x, p.y, !!big); }
    },
    aim(S, R, E) { // straight ahead to a wall: where would the grapnel land, and is the enemy on that line?
      const b = R.body, pos = b.getPosition(), f = b.getWorldVector(V(1, 0)), lx = HALF - S.sq.x - 0.02, ly = HALF - S.sq.y - 0.02;
      const tx = f.x > 0 ? (lx - pos.x) / f.x : f.x < 0 ? (-lx - pos.x) / f.x : 1e9, ty = f.y > 0 ? (ly - pos.y) / f.y : f.y < 0 ? (-ly - pos.y) / f.y : 1e9, d = Math.min(tx, ty);
      if (!(d > 1.6 && d < SLING.rope)) return null;
      const ep = E.body.getPosition(), ex = ep.x - pos.x, ey = ep.y - pos.y, along = ex * f.x + ey * f.y, off = Math.abs(ex * f.y - ey * f.x);
      const ev = E.body.getLinearVelocity(), T = 1.1, fx2 = ex + ev.x * T, fy2 = ey + ev.y * T, off2 = Math.abs(fx2 * f.y - fy2 * f.x), along2 = fx2 * f.x + fy2 * f.y; // where it will be when the bungee is wound up
      return { A: [pos.x + f.x * d, pos.y + f.y * d], d, along, off, ok: along > SLING.minRun && along < d - 0.3 && off < E.hw + 0.25 && off2 < E.hw + 0.3 && along2 > 0.6 };
    },
    step(S, R, c) {
      const st = R.l4, b = R.body, E = c.E, on = c.ok && R.winch.hp > 0 && power(R) > 0 && !R.flipped, P = Math.min(1, c.pw), pos = b.getPosition(), v = b.getLinearVelocity(), sp = Math.hypot(v.x, v.y);
      R.fx.charge = st.E / SLING.Emax; R.fx.spiked = st.spike ? 1 : 0; st.peak = Math.max(st.peak, sp);
      // the bite: when the flung robot hits the enemy, the energy the collision takes out of the pair (in their shared frame)
      // goes into the hit at the same joules rate as the Jukebox's records (once per fling)
      if (st.hotT > S.t && !st.bit && E.alive) {
        const tch = firstTouch(b, R, null);
        if (tch && tch.part.robot === E && st.vPrev) {
          const ev = E.body.getLinearVelocity(), mA = b.getMass(), mB = E.body.getMass(), mu = mA * mB / (mA + mB);
          const vb2 = (st.vPrev[0] - st.vPrev[2]) ** 2 + (st.vPrev[1] - st.vPrev[3]) ** 2, va2 = (v.x - ev.x) ** 2 + (v.y - ev.y) ** 2, lost = Math.max(0, 0.5 * mu * (vb2 - va2)), lp = tch.part.body.getLocalPoint(tch.p);
          st.bit = true; st.hits = (st.hits || 0) + 1; st.dmg = (st.dmg || 0) + lost * JUKE.eK;
          if (lost > 40) { hit(S, tch.part, lost * JUKE.eK, { src: R, cause: 'prow', lp: [lp.x, lp.y], blp: tch.part.body === E.body ? [lp.x, lp.y] : null, x: tch.p.x, y: tch.p.y, pen: 1.6 }); S.fx.push({ type: 'punch', x: tch.p.x, y: tch.p.y, power: Math.min(40, lost / 20) }); if (lost > 400) { callout(S, 'IMPALED!', tch.p.x, tch.p.y, true); say(S, `${R.name} slams into ${E.name} at ${Math.sqrt(vb2).toFixed(1)} m/s`, R.id, true); } }
        }
      }
      { const ev = E.body.getLinearVelocity(); st.vPrev = [v.x, v.y, ev.x, ev.y]; }
      if (st.mode === 'shot') { // the grapnel in flight
        st.shot.t += DT; const k2 = Math.min(1, st.shot.t / st.shot.T), h = b.getWorldPoint(V(R.winch.lp[0], R.winch.lp[1])); st.shot.at = [h.x + (st.A[0] - h.x) * k2, h.y + (st.A[1] - h.y) * k2];
        if (!on) { this.cut(S, R); return; } if (k2 < 1) return;
        if (R.foZip) { st.mode = 'zip'; st.t = 0; st.pinT = 0; st.hotT = S.t + FLYOFF.Slingshot.zipT + 0.3; st.bit = false; st.flings++; (st.scars = st.scars || []).push(st.A.slice()); if (st.scars.length > 6) st.scars.shift(); // T71c: no bungee: it winches itself straight down the cable
          S.fx.push({ type: 'spark', x: st.A[0], y: st.A[1], power: 30 }); callout(S, 'ZIP!', pos.x, pos.y, false); say(S, `${R.name} winches itself down its cable`, R.id); foEv(R, 'zip'); return; }
        st.gnd = S.world.createBody({ type: 'static', position: pos }); st.spike = S.world.createJoint(pl.WeldJoint({ frequencyHz: 0 }, st.gnd, b, pos)); // the floor spike goes down
        st.mode = 'charge'; st.E = 0; st.t = 0; (st.scars = st.scars || []).push(st.A.slice()); if (st.scars.length > 6) st.scars.shift();
        S.fx.push({ type: 'spark', x: st.A[0], y: st.A[1], power: 30 }); S.fx.push({ type: 'thud', x: pos.x, y: pos.y, power: 0.5 }); callout(S, 'ANCHORED!', st.A[0], st.A[1], false); say(S, `${R.name} fires its grapnel into the wall and spikes itself to the floor`, R.id);
        return;
      }
      if (st.mode === 'charge') { // spiked down, the winch stretches the bungee
        st.t += DT; if (!on || !E.alive) { this.cut(S, R); return; }
        if (weldForce(st.spike) > SLING.hold) { this.cut(S, R, 'SPIKE TORN OUT!', false); return; } // shoved off its spike
        if (Math.abs(st.A[0]) > HALF - S.sq.x + 0.05 || Math.abs(st.A[1]) > HALF - S.sq.y + 0.05) { this.cut(S, R, 'RIPPED OUT!', false); return; } // the walls closing in pull it out
        st.E = Math.min(SLING.Emax, st.E + SLING.winchP * P * c.jk * DT); R.winch.heat += 0.6 * DT;
        const ep = E.body.getPosition(), f = c.fwd, ex = ep.x - pos.x, ey = ep.y - pos.y, along = ex * f.x + ey * f.y, off = Math.abs(ex * f.y - ey * f.x);
        const full = st.E >= SLING.Emax, leaving = st.E > SLING.Emax * 0.45 && off > E.hw + 0.1, close = along > 0 && along < R.hl + E.hl + 0.35 && off < E.hw + 0.3 && st.E > SLING.Emax * 0.3;
        if (!(full || leaving || close) && st.t < 3) return;
        // let go: the bungee's stretch e0 holds the energy (E = k e0^2 / 2); the rest length is the cable minus that stretch
        const L0 = Math.hypot(st.A[0] - pos.x, st.A[1] - pos.y), e0 = Math.sqrt(2 * st.E / SLING.k); st.rest = Math.max(0.3, L0 - e0);
        S.world.destroyJoint(st.spike); st.spike = null; S.world.destroyBody(st.gnd); st.gnd = null;
        st.mode = 'fling'; st.t = 0; st.flings++; R.freewheel = true; st.E0 = st.E; st.hotT = S.t + 2.2; st.bit = false;
        callout(S, 'SLINGSHOT!', pos.x, pos.y, st.E > SLING.Emax * 0.7); say(S, `${R.name}'s bungee flings it down the cable`, R.id, st.E > SLING.Emax * 0.7);
        return;
      }
      if (st.mode === 'fling') { // the bungee pulls it towards the grapnel until it goes slack
        st.t += DT; const dx = st.A[0] - pos.x, dy = st.A[1] - pos.y, L1 = Math.hypot(dx, dy) || 1, e = L1 - st.rest;
        if (e <= 0 || st.t > 1.6 || !R.alive) { this.cut(S, R); R.cool = 0.6; st.E = 0; return; }
        const F = SLING.k * e; b.applyForce(V(dx / L1 * F, dy / L1 * F), b.getWorldCenter(), true); st.E = 0.5 * SLING.k * e * e;
        if (F > SLING.rip * P) { this.cut(S, R, 'RIPPED OUT!', false); return; }
        for (const q of E.parts) { // spinning weapons cut the cable
          if (!q.attached || !spinningPart(q)) continue; const qp = q.body.getPosition(), ax = st.A[0], ay = st.A[1], ddx = pos.x - ax, ddy = pos.y - ay, L2 = ddx * ddx + ddy * ddy || 1, tt = clamp(((qp.x - ax) * ddx + (qp.y - ay) * ddy) / L2, 0, 1);
          if (Math.hypot(ax + ddx * tt - qp.x, ay + ddy * tt - qp.y) < 0.2) { this.cut(S, R, 'CABLE CUT!', true); say(S, `${E.name} cuts ${R.name}'s cable`, E.id, true); return; }
        }
        return;
      }
      if (st.mode === 'zip') { // T71c: the winch drags it down the cable, prow first; once it hits, it keeps winching: the robot is pinned on the spikes
        const Fz = FLYOFF.Slingshot; st.t += DT; const dx = st.A[0] - pos.x, dy = st.A[1] - pos.y, L1 = Math.hypot(dx, dy) || 1;
        if (!on || !R.alive || st.t > Fz.zipT || L1 < R.hl + 0.25 || st.pinT > Fz.pinT) { this.cut(S, R, st.pinT > Fz.pinT ? 'LET GO' : '', false); R.cool = Fz.cool; return; }
        b.applyForce(V(dx / L1 * Fz.pull * P * c.jk, dy / L1 * Fz.pull * P * c.jk), b.getWorldCenter(), true); R.winch.heat += 0.6 * DT;
        for (const q of E.parts) { // spinning weapons cut the cable
          if (!q.attached || !spinningPart(q)) continue; const qp = q.body.getPosition(), ax = st.A[0], ay = st.A[1], ddx = pos.x - ax, ddy = pos.y - ay, L2 = ddx * ddx + ddy * ddy || 1, tt = clamp(((qp.x - ax) * ddx + (qp.y - ay) * ddy) / L2, 0, 1);
          if (Math.hypot(ax + ddx * tt - qp.x, ay + ddy * tt - qp.y) < 0.2) { this.cut(S, R, 'CABLE CUT!', true); say(S, `${E.name} cuts ${R.name}'s cable`, E.id, true); return; }
        }
        const tch = E.alive ? firstTouch(b, R, null) : null;
        if (tch && tch.part.robot === E && alivePart(R.tool)) { const lp = tch.part.body.getLocalPoint(tch.p); st.pinT += DT;
          if (Fz.pin > 0) hit(S, tch.part, Fz.pin * P * DT, { src: R, cause: 'prow', lp: [lp.x, lp.y], blp: tch.part.body === E.body ? [lp.x, lp.y] : null, x: tch.p.x, y: tch.p.y, ignoreThr: true, pen: 1.2 }); foEv(R, 'pinS', DT);
          if (st.pinT < DT * 1.5) callout(S, 'PINNED!', tch.p.x, tch.p.y, true); if (S.step % 6 === 0) S.fx.push({ type: 'spark', x: tch.p.x, y: tch.p.y, power: 10 }); }
        return;
      }
      if (R.freewheel && sp < 2) R.freewheel = false;
      // free: fire when the enemy is on the line ahead and a wall is in reach behind it
      if (!on || R.cool > 0 || !E.alive || E.airborne > 0) return;
      const a = this.aim(S, R, E); if (!a || !a.ok) return;
      st.A = a.A; st.mode = 'shot'; st.shot = { t: 0, T: a.d / SLING.gunV, at: [pos.x, pos.y] }; S.fx.push({ type: 'launch', x: pos.x, y: pos.y }); callout(S, 'HARPOON!', pos.x, pos.y, false);
    },
    think(S, R, c) {
      const st = R.l4, p = R.body.getPosition(), E = c.E; if (!E.alive) return null;
      if (st.mode !== 'free') return { tx: st.A ? st.A[0] : c.ep.x, ty: st.A ? st.A[1] : c.ep.y, speed: 0 };
      // set up: stand so the enemy is between us and the wall nearest to it, 2-3 m back, and face it
      const lx = HALF - S.sq.x, ly = HALF - S.sq.y, wx = c.ep.x > 0 ? lx : -lx, wy = c.ep.y > 0 ? ly : -ly, dxw = Math.abs(wx - c.ep.x), dyw = Math.abs(wy - c.ep.y);
      const nx = dxw < dyw ? Math.sign(wx) : 0, ny = dxw < dyw ? 0 : Math.sign(wy), dw = Math.min(dxw, dyw);
      if (dw > SLING.rope - 2.4) return null; // the enemy is out in the middle: nothing to fling against, just ram it
      const back = clamp(SLING.rope - dw - 0.4, 1.6, 2.8), [bx, by] = inArena(S, c.ep.x - nx * back, c.ep.y - ny * back, 0.55), dd = Math.hypot(bx - p.x, by - p.y);
      if (dd > 0.5) return { tx: bx, ty: by, speed: dd > 1.2 ? 1 : 0.5 };
      return { tx: c.ep.x, ty: c.ep.y, speed: 0.05 }; // in place: turn to face it (the gun fires straight ahead)
    },
    drive(S, R, c) {
      const st = R.l4;
      if (st.mode === 'charge' || st.mode === 'shot') { R.ctl.S = 0; return [0, 0]; }
      if (st.mode !== 'fling' && st.mode !== 'zip') return null;
      R.ctl.S = 0; const b = R.body, p = b.getPosition(), ta = Math.atan2(st.A[1] - p.y, st.A[0] - p.x), err = wrap(ta - b.getAngle()), turn = clamp(err * 1.5, -0.4, 0.4);
      return [clamp(1 + turn, -1, 1), clamp(1 - turn, -1, 1)];
    },
  };

  // =====================================================================================================
  // Three more stored-energy / arena candidates (Kev, 14 Nov: "I liked the slingshot, we need more of these different mechanisms").
  // Same rule as the others: a hit is the energy it carries times the Jukebox's joules rate (JUKE.eK). No damage knob.
  // =====================================================================================================
  const setSensor = (R, on) => { for (const q of R.parts) if (q.attached && q.body === R.body && q.fx) q.fx.setSensor(on); };

  // ---------------- POGO: a spring leg. A winch compresses it (energy = winch power x time), then the whole robot jumps and comes
  // down on the enemy's lid: the hit is the fall (m g h) plus what is left of the run. While it is in the air nothing can touch it;
  // the landing marker shows where it will come down, so a robot that keeps moving can step out of the way. The landing sends
  // a shockwave through anything close. Can't jump upside down.
  const POGO = { T: 0.8, P: 2200, Emax: 2600, range: 2.8, cool: 0.7, wave: 1.2 };
  L4W.pogo = {
    build(S, R, k) {
      const { hl, hw } = k;
      R.tool = k.addPart('wedge', 'Skid plate', 'weapon', [[hl, -hw * 0.9], [hl + 0.14, -hw * 0.7], [hl + 0.14, hw * 0.7], [hl, hw * 0.9]], { mass: 6, hp: 140, sharp: 0.25, tough: 0.35, friction: 0.08, z: 2 });
      R.leg = k.addInt('pogo', 'Spring leg', [0, 0], 95, { top: true });
      R.l4 = { mode: 'idle', E: 0, t: 0, from: null, to: null, jumps: 0, hits: 0 };
      for (let n = 0; n < 6; n++) lamp(R, (0.3 - n * 0.12) * hl, 0.62 * hw, n < 3 ? '#4CC26A' : n < 5 ? '#E8C547' : '#FF3B2B', 'state', { src: 'spring', at: n / 6, r: 0.019 });
    },
    ok: R => R.leg.hp > 0,
    need(R, d) { const PG = R.foHop || POGO, m = R.body.getMass(), vz = G * PG.T / 2, vh = d / PG.T; return 0.5 * m * (vz * vz + vh * vh); },
    step(S, R, c) {
      const st = R.l4, b = R.body, E = c.E, on = c.ok && R.leg.hp > 0 && power(R) > 0 && !R.flipped && !(R.foNoJump && !R.foHop), P = Math.min(1, c.pw), pos = b.getPosition(), PG = (R.l4.mode === 'air' && R.l4.jp) || R.foHop || POGO; // (T71c: the stub of spring still hops: R.foHop)
      R.fx.spring = st.E / PG.Emax;
      if (st.mode === 'air') {
        st.t += DT; const k2 = Math.min(1, st.t / PG.T);
        b.setLinearVelocity(V((st.to[0] - st.from[0]) / PG.T, (st.to[1] - st.from[1]) / PG.T)); b.setAngularVelocity(0);
        R.airborne = PG.T - st.t + 0.05; R.airMax = PG.T; R.flipChance = 0; R.lifted = 0.1;
        if (k2 < 1) return;
        this.land(S, R, c); return;
      }
      if (!on) { st.E = Math.max(0, st.E - 2000 * DT); st.mode = 'idle'; return; }
      if (R.cool > 0) return;
      if (!E.alive || E.airborne > 0) { st.E = Math.max(0, st.E - 1000 * DT); return; }
      const ep = E.body.getPosition(), ev = E.body.getLinearVelocity(), tx = ep.x + ev.x * PG.T, ty = ep.y + ev.y * PG.T, d = Math.hypot(tx - pos.x, ty - pos.y);
      if (d > PG.range + 0.6) { st.E = Math.max(0, st.E - 800 * DT); st.mode = 'idle'; return; }
      st.mode = 'crouch'; st.E = Math.min(PG.Emax, st.E + PG.P * P * c.jk * DT); R.leg.heat += 0.4 * DT; // the winch squeezes the spring
      if (d < PG.range && st.E >= this.need(R, d)) { // jump: aim where the enemy will be
        const [lx, ly] = inArena(S, tx, ty, R.hl + 0.1); st.from = [pos.x, pos.y]; st.to = [lx, ly]; st.mode = 'air'; st.t = 0; st.E -= this.need(R, Math.hypot(lx - pos.x, ly - pos.y)); st.jumps++; st.jp = PG; if (R.foHop) foEv(R, 'hop');
        setSensor(R, true); R.airborne = PG.T + 0.05; R.airMax = PG.T; R.flipChance = 0; R.thrownBy = null;
        S.fx.push({ type: 'launch', x: pos.x, y: pos.y }); callout(S, 'BOING!', pos.x, pos.y, false); say(S, `${R.name} springs into the air`, R.id);
      }
    },
    land(S, R, c) {
      const st = R.l4, b = R.body, E = c.E, pos = b.getPosition(), m = b.getMass(), PG = st.jp || R.foHop || POGO, vz = G * PG.T / 2, vh = Math.hypot(st.to[0] - st.from[0], st.to[1] - st.from[1]) / PG.T;
      setSensor(R, false); R.airborne = 0; R.airMax = 0; R.flipChance = 0; st.mode = 'idle'; R.cool = PG.cool;
      let tp = null, at = pos; for (const [ox, oy] of [[0, 0], [0.25, 0], [-0.25, 0], [0, 0.22], [0, -0.22]]) { const q = b.getWorldPoint(V(ox, oy)), t2 = topPartAt(S, q.x, q.y, R); if (t2 && t2.robot.alive) { tp = t2; at = q; break; } }
      S.fx.push({ type: 'thud', x: pos.x, y: pos.y, power: 1.2 }); S.fx.push({ type: 'boom', x: pos.x, y: pos.y, power: 6 });
      if (tp && spinningPart(tp)) { // came down on a spinning weapon: the spinner bites the pogo instead and throws it off
        const T = tp.robot, lost = 0.5 * m * (vz * vz + 0.36 * vh * vh), tc = T.body.getPosition(); let ux = pos.x - tc.x, uy = pos.y - tc.y; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
        hit(S, R.chassis, lost * JUKE.eK * 0.6, { src: T, cause: tp.key === 'blade' ? 'spinner' : tp.key, top: false, x: at.x, y: at.y, pen: 1.2 }); const need = Math.hypot(T.hl, T.hw) + Math.hypot(R.hl, R.hw) * 0.75, [x2, y2] = inArena(S, tc.x + ux * need, tc.y + uy * need, R.hl + 0.05);
        b.setTransform(V(x2, y2), b.getAngle()); b.setLinearVelocity(V(ux * 4, uy * 4)); b.setAngularVelocity((S.rng() - 0.5) * 14); callout(S, 'SHREDDED!', at.x, at.y, true); say(S, `${R.name} comes down on ${T.name}'s spinning weapon and gets thrown off`, T.id, true);
      } else if (tp) {
        const T = tp.robot, lost = 0.5 * m * (vz * vz + 0.36 * vh * vh), lp = tp.body.getLocalPoint(at);
        hit(S, tp, lost * JUKE.eK * (PG.dmgK || 1), { src: R, cause: 'pogo', top: true, lp: [lp.x, lp.y], blp: tp.body === T.body ? [lp.x, lp.y] : null, x: at.x, y: at.y, pen: 1.4 });
        st.hits++; T.lifted = Math.max(T.lifted, 0.3); S.fx.push({ type: 'punch', x: at.x, y: at.y, power: 30 });
        callout(S, 'STOMPED!', at.x, at.y, true); say(S, `${R.name} lands on ${T.name}'s ${tp.label.toLowerCase()}`, R.id, true);
        // it slides off the top: put it down beside the robot it landed on
        const tc = T.body.getPosition(); let ux = pos.x - tc.x, uy = pos.y - tc.y; const ul = Math.hypot(ux, uy) || 1; if (ul < 0.01) { ux = -Math.cos(b.getAngle()); uy = -Math.sin(b.getAngle()); } else { ux /= ul; uy /= ul; }
        const need = Math.hypot(T.hl, T.hw) + Math.hypot(R.hl, R.hw) * 0.75, [x2, y2] = inArena(S, tc.x + ux * need, tc.y + uy * need, R.hl + 0.05); b.setTransform(V(x2, y2), b.getAngle()); b.setLinearVelocity(V(ux * 1.5, uy * 1.5));
      }
      for (const Q of S.robots) { // the shockwave
        if (Q === R || !Q.alive || (tp && Q === tp.robot)) continue; const qp = Q.body.getPosition(), d = Math.hypot(qp.x - pos.x, qp.y - pos.y); if (d > PG.wave + Q.hl) continue;
        const imp = 70 * (1 - d / (PG.wave + Q.hl)); knock(Q, (qp.x - pos.x) / (d || 1) * imp, (qp.y - pos.y) / (d || 1) * imp); Q.lifted = Math.max(Q.lifted, 0.15);
      }
      for (const dd of S.debris) { if (dd.gone || !dd.body || !dd.body.isActive()) continue; const qp = dd.body.getPosition(), d = Math.hypot(qp.x - pos.x, qp.y - pos.y); if (d < PG.wave && d > 0.01) dd.body.applyLinearImpulse(V((qp.x - pos.x) / d * 6, (qp.y - pos.y) / d * 6), qp, true); }
    },
    think(S, R, c) {
      const st = R.l4, E = c.E; if (!E.alive) return null;
      if (st.mode === 'air') return null;
      if (R.foNoJump && !R.foHop) return { tx: c.ep.x, ty: c.ep.y, speed: 1 }; // T69: no spring any more: drive in and shove with the skid plate
      const PG = R.foHop || POGO; // (T71c: the stub of spring: short hops from close in)
      if (st.mode === 'crouch' && c.dist < PG.range) return { tx: c.ep.x, ty: c.ep.y, speed: 0 }; // squeezing the spring: sit still
      if (R.foHop) { if (c.dist < PG.near) { const p = R.body.getPosition(); return { tx: p.x - c.dx / c.dist * 2, ty: p.y - c.dy / c.dist * 2, speed: 1 }; } return { tx: c.ep.x, ty: c.ep.y, speed: c.dist > PG.range - 0.2 ? 1 : 0.3 }; }
      if (c.dist < 1.3) { const p = R.body.getPosition(); return { tx: p.x - c.dx / c.dist * 2, ty: p.y - c.dy / c.dist * 2, speed: 1 }; } // too close to jump on it: back off
      return { tx: c.ep.x, ty: c.ep.y, speed: c.dist > 2.4 ? 1 : 0.4 };
    },
    drive(S, R, c) { if (R.l4.mode === 'crouch' && c.dist < (R.foHop || POGO).range) { R.ctl.S = 0; return [0, 0]; } return null; },
  };

  // ---------------- RAILGUN: a capacitor bank charges (power x time, up to what the caps hold) and dumps into the rails: a 4 kg
  // steel slug leaves at about 25 m/s. The recoil shoves the robot back. Three slugs; a fired slug is just steel on the floor,
  // and the robot has to drive over it to load it again (an enemy Scavenger can suck it up, a Lodestone can pull it away).
  const RAIL = { caps: 2200, P: 2400, eff: 0.55, slug: 4, mag: 3, pick: 0.42, range: 4.6 };
  L4W.rail = {
    build(S, R, k) {
      const { hl, hw } = k;
      R.tool = k.addPart('wedge', 'Front plate', 'weapon', [[hl, -hw * 0.9], [hl + 0.12, -hw * 0.75], [hl + 0.12, hw * 0.75], [hl, hw * 0.9]], { mass: 6, hp: 150, sharp: 0.25, tough: 0.35, friction: 0.08, z: 2 });
      R.coil = k.addInt('rails', 'Rail coils', [0.2 * hl, 0], 85, { top: true });
      R.caps = k.addInt('caps', 'Capacitor bank', [-0.5 * hl, 0], 80);
      R.slugs = []; R.mag = []; R.l4 = { E: 0, last: -9, fired: 0, hits: 0, fly: [] };
      for (let n = 0; n < RAIL.mag; n++) {
        const vs = [[-0.11, -0.04], [0.11, -0.04], [0.14, 0], [0.11, 0.04], [-0.11, 0.04]], sb = S.world.createBody({ type: 'dynamic', position: k.body.getPosition(), linearDamping: 0.9, angularDamping: 1.2 });
        const part = { key: 'slug', label: 'Rail slug', kind: 'debris', verts: vs, outline: subdivide(vs), dents: [], body: sb, robot: R, attached: false, hp: 0, maxHp: 1, heat: 0, sharp: 0.6, tough: 1, wheelRoll: false, inMag: true, fillAs: '#B9BBB4' };
        part.fx = sb.createFixture({ shape: pl.Polygon(vs.map(p => V(p[0], p[1]))), density: RAIL.slug / area(vs), friction: 0.4, restitution: 0.2, userData: { part } }); sb.setActive(false); R.slugs.push(part); R.mag.push(part);
      }
      for (let n = 0; n < 6; n++) lamp(R, (-0.75 + n * 0.1) * hl, -0.62 * hw, '#47A8FF', 'state', { src: 'caps', at: n / 6, r: 0.019 });
      for (let n = 0; n < RAIL.mag; n++) lamp(R, (-0.75 + n * 0.12) * hl, 0.62 * hw, '#E8C547', 'state', { src: 'mag', at: n / RAIL.mag, r: 0.022 });
    },
    ok: R => R.coil.hp > 0 && R.caps.hp > 0 && R.slugs.some(q => !q.gone),
    step(S, R, c) {
      const st = R.l4, b = R.body, E = c.E, on = c.ok && power(R) > 0, P = Math.min(1, c.pw), fwd = c.fwd, pos = c.pos;
      R.fx.caps = st.E / RAIL.caps; R.fx.mag = R.mag.length / RAIL.mag;
      // slugs in flight: the bite is the energy lost in the first robot they hit
      for (const sh of st.fly) {
        const d = sh.d, v = d.body.getLinearVelocity(), v2 = v.x * v.x + v.y * v.y; sh.t += DT;
        const tch = firstTouch(d.body, sh.t > 0.08 ? null : R, null);
        if (tch && tch.part.robot !== R) { const T = tch.part.robot, lost = Math.max(0, 0.5 * RAIL.slug * (sh.v2 - v2)), lp = tch.part.body.getLocalPoint(tch.p);
          hit(S, tch.part, lost * JUKE.eK, { src: R, cause: 'rail', lp: [lp.x, lp.y], blp: tch.part.body === T.body ? [lp.x, lp.y] : null, x: tch.p.x, y: tch.p.y, pen: 1.8 }); st.hits++;
          if (lost > 300) { callout(S, 'RAILED!', tch.p.x, tch.p.y, true); say(S, `${R.name}'s slug punches into ${T.name}'s ${tch.part.label.toLowerCase()}`, R.id, true); } S.fx.push({ type: 'spark', x: tch.p.x, y: tch.p.y, power: 40 }); sh.done = true; }
        if (v2 < 9 || sh.t > 1.2) sh.done = true; sh.v2 = v2; if (sh.done) { d.body.setLinearDamping(0.9); d.shotBy = null; }
      }
      st.fly = st.fly.filter(s => !s.done);
      // reload: drive the nose over a slug lying on the floor
      if (R.mag.length < RAIL.mag && !R.flipped) for (const q of R.slugs) { if (q.inMag || q.gone || q.attached || q.mag || q.shotBy || !q.body.isActive()) continue; const qp = q.body.getPosition(), nz = l4front(R, -0.05, 0); if (Math.hypot(qp.x - nz.x, qp.y - nz.y) < RAIL.pick) { const i = S.debris.indexOf(q); if (i >= 0) S.debris.splice(i, 1); q.inMag = true; q.body.setActive(false); R.mag.push(q); callout(S, 'RELOADED', qp.x, qp.y, false); } }
      if (!on || R.coil.hp <= 0 || R.caps.hp <= 0) { st.E = Math.max(0, st.E - 1500 * DT); return; }
      if (R.mag.length) { st.E = Math.min(RAIL.caps, st.E + RAIL.P * P * c.jk * DT); R.caps.heat += 0.3 * DT; }
      if (!E.alive || !R.mag.length || st.E < RAIL.caps * 0.98) return;
      const sp = Math.sqrt(2 * st.E * RAIL.eff / RAIL.slug), ep = E.body.getPosition(), ev = E.body.getLinearVelocity(), d0 = Math.hypot(ep.x - pos.x, ep.y - pos.y), ld = d0 / sp;
      const err = Math.abs(wrap(Math.atan2(ep.y + ev.y * ld - pos.y, ep.x + ev.x * ld - pos.x) - b.getAngle()));
      if (d0 > RAIL.range || d0 < R.hl + E.hl + 0.1 || err > Math.atan2(E.hw * 0.7, d0)) return; // fire only when the line is on its body
      const q = R.mag.pop(), mz = l4front(R, 0.25, 0), v = b.getLinearVelocity();
      let fx = fwd.x, fy = fwd.y; if (R.foSpread) { const da = (S.rng() * 2 - 1) * R.foSpread, ca = Math.cos(da), sa = Math.sin(da); fx = fwd.x * ca - fwd.y * sa; fy = fwd.x * sa + fwd.y * ca; R.fo.wide = (R.fo.wide || 0) + 1; } // T68: peeled rails fire wide
      q.inMag = false; q.body.setActive(true); q.body.setTransform(mz, b.getAngle()); q.body.setLinearVelocity(V(v.x + fx * sp, v.y + fy * sp)); q.body.setAngularVelocity(0); q.body.setBullet(true); q.body.setLinearDamping(0.1); freeBody(q);
      S.debris.push(q); q.shotBy = R; st.fly.push({ d: q, t: 0, v2: sp * sp }); st.E = 0; st.last = S.t; st.fired++;
      b.applyLinearImpulse(V(-fx * RAIL.slug * sp, -fy * RAIL.slug * sp), b.getWorldCenter(), true); // recoil
      S.fx.push({ type: 'launch', x: mz.x, y: mz.y }); S.fx.push({ type: 'boom', x: mz.x, y: mz.y, power: 8 }); callout(S, 'KZZAKK!', mz.x, mz.y, false);
    },
    think(S, R, c) {
      const st = R.l4, p = R.body.getPosition(), E = c.E; if (!E.alive) return null;
      if (!R.mag.length || (R.mag.length < RAIL.mag && st.E < RAIL.caps * 0.6)) { // fetch slugs (not next to the enemy)
        const s2 = R.slugs.filter(q => !q.inMag && !q.gone && !q.shotBy && q.body.isActive()).map(q => { const qp = q.body.getPosition(); return { qp, d: Math.hypot(qp.x - p.x, qp.y - p.y), de: Math.hypot(qp.x - c.ep.x, qp.y - c.ep.y) }; }).filter(o => o.de > 1.0).sort((a, b2) => a.d - b2.d)[0];
        if (s2 && (!R.mag.length || s2.d < 1.6)) return { tx: s2.qp.x, ty: s2.qp.y, speed: s2.d < 0.8 ? 0.5 : 1 };
        if (!R.mag.length) return null;
      }
      const sp = Math.sqrt(2 * RAIL.caps * RAIL.eff / RAIL.slug), ld = c.dist / sp, tx = c.ep.x + c.ev.x * ld, ty = c.ep.y + c.ev.y * ld;
      if (c.dist < 2.0) { const cur = Math.atan2(p.y - c.ep.y, p.x - c.ep.x) + R.orbit * 0.5; return { tx: c.ep.x + Math.cos(cur) * 2.8, ty: c.ep.y + Math.sin(cur) * 2.8, speed: 1 }; }
      return { tx, ty, speed: c.dist > 3.8 ? 0.8 : 0.06 };
    },
  };

  // ---------------- YO-YO: a heavy saw disc spun up on the nose, then thrown out on a cable. It keeps its spin in the air and
  // bites whatever it touches (each bite takes energy out of the spin), then the winch reels it back in, docks it and spins it up
  // again. Spinning weapons cut the cable: then the disc is loose on the floor and the robot has to go and fetch it.
  const YOYO = { r: 0.19, mass: 9, rpm: 130, torque: 55, throwV: 8, rope: 2.6, reelV: 5, keep: 0.86, outT: 0.55 };
  L4W.yoyo = {
    build(S, R, k) {
      const { body, hl, hw } = k, circ = []; for (let n = 0; n < 12; n++) circ.push([Math.cos(n / 12 * TAU) * YOYO.r, Math.sin(n / 12 * TAU) * YOYO.r]);
      R.tool = k.addPart('wedge', 'Nose plate', 'weapon', [[hl, -hw * 0.9], [hl + 0.1, -hw * 0.8], [hl + 0.1, hw * 0.8], [hl, hw * 0.9]], { mass: 5, hp: 140, sharp: 0.25, tough: 0.35, friction: 0.08, z: 2 });
      R.spool = k.addInt('spool', 'Yo-yo winch', [0.1 * hl, 0], 85, { top: true });
      R.l4 = { mode: 'dock', dockAt: [hl + YOYO.r + 0.06, 0], rope: null, t: 0, bites: 0, throws: 0 };
      const wp = body.getWorldPoint(V(R.l4.dockAt[0], 0)), sb = S.world.createBody({ type: 'dynamic', position: wp, bullet: true, angularDamping: 0.05, linearDamping: 0.4 });
      R.yo = k.addPart('yoyo', 'Yo-yo saw', 'weapon', circ, { mass: YOYO.mass, hp: 160, sharp: 0.6, tough: 0.3, rest: 0.3, friction: 0.15, body: sb, z: 3 });
      R.yo.sep = true; R.yo.home = circ.map(v => [v[0] + R.l4.dockAt[0], v[1]]);
      this.dock(S, R);
      lamp(R, 0.1 * hl, 0, '#FF5AC8', 'state', { src: 'out', strobe: true, r: 0.028 });
      for (let n = 0; n < 5; n++) lamp(R, (-0.2 - n * 0.12) * hl, -0.62 * hw, n < 3 ? '#4CC26A' : '#E8C547', 'state', { src: 'rpm', at: n / 5, r: 0.018 });
    },
    ok: R => R.spool.hp > 0 && !R.yo.gone && R.yo.hp > 0,
    dock(S, R) { const st = R.l4, b = R.body, q = R.yo, wp = b.getWorldPoint(V(st.dockAt[0], 0)), w = q.body.getAngularVelocity();
      q.body.setTransform(wp, q.body.getAngle()); q.body.setLinearVelocity(b.getLinearVelocityFromWorldPoint(wp)); q.body.setAngularVelocity(w);
      q.joint = S.world.createJoint(pl.RevoluteJoint({ enableMotor: true, motorSpeed: 0, maxMotorTorque: 1 }, b, q.body, wp)); q.attached = true; st.mode = 'dock';
      if (R.foFree) { q.body.setLinearDamping(0.4); foEv(R, 'fetch'); }
      for (let f = q.body.getFixtureList(); f; f = f.getNext()) f.setFilterData({ groupIndex: R.group, categoryBits: 1, maskBits: 0xffff });
      const i = S.debris.indexOf(q); if (i >= 0) S.debris.splice(i, 1); },
    step(S, R, c) {
      const st = R.l4, b = R.body, E = c.E, q = R.yo, on = c.ok && R.spool.hp > 0 && power(R) > 0 && !R.flipped, P = Math.min(1, c.pw), pos = c.pos;
      if (q.gone || q.hp <= 0) return;
      const w = q.body.getAngularVelocity() - (st.mode === 'dock' ? b.getAngularVelocity() : 0); q.spin = w; R.fx.rpm = Math.min(1, Math.abs(w) / YOYO.rpm); R.fx.out = st.mode === 'out' || st.mode === 'reel' ? 1 : 0;
      // the bite (docked, flying, or loose): energy out of the spin into whatever it touches
      if (Math.abs(w) > 25) {
        if (q.hitCd > 0) q.hitCd -= DT;
        for (let ce = q.body.getContactList(); ce; ce = ce.next) {
          const cc = ce.contact; if (!cc.isTouching()) continue; const fo = cc.getFixtureA().getBody() === q.body ? cc.getFixtureB() : cc.getFixtureA(), u = fo.getUserData() || {};
          if (!u.part || !u.part.attached || u.part.robot === R) continue; const wm = cc.getWorldManifold(null); if (!wm || !wm.points.length) continue;
          const cp = wm.points[0], T = u.part.robot, lp = u.part.body.getLocalPoint(cp), sc = q.body.getPosition();
          let tx2 = -(cp.y - sc.y), ty2 = cp.x - sc.x; const tl = Math.hypot(tx2, ty2) || 1; tx2 = tx2 / tl * Math.sign(w); ty2 = ty2 / tl * Math.sign(w);
          knock(T, tx2 * 180 * R.fx.rpm * DT, ty2 * 180 * R.fx.rpm * DT, cp);
          if (!(q.hitCd > 0)) { q.hitCd = 0.15; const I = 0.5 * YOYO.mass * YOYO.r * YOYO.r, lost = 0.5 * I * w * w * (1 - YOYO.keep * YOYO.keep); q.body.setAngularVelocity(q.body.getAngularVelocity() * YOYO.keep); st.bites++;
            hit(S, u.part, lost * JUKE.eK, { src: R, cause: 'yoyo', lp: [lp.x, lp.y], blp: u.part.body === T.body ? [lp.x, lp.y] : null, x: cp.x, y: cp.y, pen: 1.1 }); S.fx.push({ type: 'spark', x: cp.x, y: cp.y, power: 22, nx: tx2, ny: ty2 }); if (st.mode !== 'dock' && lost > 150) callout(S, 'WALK THE DOG!', cp.x, cp.y, false); }
          break;
        }
      }
      if (st.mode === 'dock') {
        if (q.joint) { q.joint.setMotorSpeed(on ? YOYO.rpm * P : 0); q.joint.setMaxMotorTorque(on ? YOYO.torque * c.jk * P : 0.5); if (on) R.spool.heat += 0.4 * DT; }
        if (!on || !E.alive || R.fx.rpm < 0.85) return;
        const ep = E.body.getPosition(), ev = E.body.getLinearVelocity(), d0 = Math.hypot(ep.x - pos.x, ep.y - pos.y), ld = d0 / YOYO.throwV, err = Math.abs(wrap(Math.atan2(ep.y + ev.y * ld - pos.y, ep.x + ev.x * ld - pos.x) - b.getAngle()));
        if (d0 > YOYO.rope + R.hl + 0.2 || d0 < R.hl + E.hl + 0.25 || err > 0.25) return;
        // throw: unhook it, fling it along the nose on the cable
        S.world.destroyJoint(q.joint); q.joint = null; for (let f = q.body.getFixtureList(); f; f = f.getNext()) f.setFilterData({ groupIndex: 0, categoryBits: 1, maskBits: 0xffff });
        const v = b.getLinearVelocity(), fw = c.fwd; q.body.setLinearVelocity(V(v.x + fw.x * YOYO.throwV, v.y + fw.y * YOYO.throwV));
        if (R.foFree) { const Fy = FLYOFF.Yoyo; q.body.setLinearVelocity(V(v.x + fw.x * YOYO.throwV * Fy.throwK, v.y + fw.y * YOYO.throwV * Fy.throwK)); q.body.setLinearDamping(Fy.damp); // T71c: no cable brake: it lets go, the saw flies free
          st.mode = 'loose'; st.flyT = S.t; q.attached = false; if (!S.debris.includes(q)) S.debris.push(q); st.throws++; foEv(R, 'letfly'); const qp0 = q.body.getPosition(); callout(S, 'LET FLY!', qp0.x, qp0.y, false); return; }
        st.rope = S.world.createJoint(pl.RopeJoint({ maxLength: YOYO.rope, collideConnected: false, localAnchorA: V(R.hl, 0), localAnchorB: V(0, 0) }, b, q.body)); st.mode = 'out'; st.t = 0; st.throws++;
        const qp = q.body.getPosition(); callout(S, 'YO!', qp.x, qp.y, false); return;
      }
      if (st.mode === 'out' || st.mode === 'reel') {
        st.t += DT; const nz = l4front(R, 0, 0), qp = q.body.getPosition(), L1 = Math.hypot(qp.x - nz.x, qp.y - nz.y);
        for (const Q of E.parts) { // a spinning weapon cuts the cable: the disc is loose
          if (!Q.attached || !spinningPart(Q)) continue; const pp = Q.body.getPosition(), dx = qp.x - nz.x, dy = qp.y - nz.y, L2 = dx * dx + dy * dy || 1, tt = clamp(((pp.x - nz.x) * dx + (pp.y - nz.y) * dy) / L2, 0, 1);
          if (Math.hypot(nz.x + dx * tt - pp.x, nz.y + dy * tt - pp.y) < 0.2) { S.world.destroyJoint(st.rope); st.rope = null; st.mode = 'loose'; q.attached = false; if (!S.debris.includes(q)) S.debris.push(q); callout(S, 'CABLE CUT!', qp.x, qp.y, true); say(S, `${E.name} cuts ${R.name}'s yo-yo loose`, E.id, true); return; }
        }
        if (st.mode === 'out' && (st.t > YOYO.outT || !on)) st.mode = 'reel';
        if (st.mode === 'reel') { st.rope.setMaxLength(Math.max(0.05, Math.min(st.rope.getMaxLength(), L1) - YOYO.reelV * DT)); if (L1 < 0.32) { S.world.destroyJoint(st.rope); st.rope = null; this.dock(S, R); } }
        return;
      }
      if (st.mode === 'loose') { // drive the nose onto it to pick it up
        const qp = q.body.getPosition(), nz = l4front(R, YOYO.r, 0); if (on && Math.hypot(qp.x - nz.x, qp.y - nz.y) < (R.foFree ? FLYOFF.Yoyo.grab : 0.3) && !(R.foFree && S.t < (st.flyT || 0) + 0.7)) { /* (T71c: a saw it just let fly can't be caught again at once) */ this.dock(S, R); callout(S, 'GOT IT', qp.x, qp.y, false); }
      }
    },
    think(S, R, c) {
      const st = R.l4, p = R.body.getPosition(), E = c.E; if (!E.alive) return null;
      if (st.mode === 'loose') { const qp = R.yo.body.getPosition(); return { tx: qp.x, ty: qp.y, speed: 0.8 }; }
      if (st.mode === 'out' || st.mode === 'reel') return { tx: c.ep.x, ty: c.ep.y, speed: 0.1 };
      const want = 1.8; if (c.dist < 1.3) { const cur = Math.atan2(p.y - c.ep.y, p.x - c.ep.x) + R.orbit * 0.5; return { tx: c.ep.x + Math.cos(cur) * want, ty: c.ep.y + Math.sin(cur) * want, speed: 1 }; }
      return { tx: c.ep.x, ty: c.ep.y, speed: R.fx.rpm > 0.85 ? (c.dist > 2.6 ? 0.8 : 0.1) : (c.dist > 2.4 ? 0.6 : 0) };
    },
  };

  // a judge-friendly name for each cause
  Object.assign(CAUSES, { pogo: 'pogo stomp', rail: 'rail slug', yoyo: 'yo-yo saw', junk: 'fired junk', brick: 'iron block', prow: 'spiked prow', plough: 'dozer blade', bola: 'bola', record: 'flying record', beak: 'beak', smith: 'forge hammer',  gmflip: 'carousel flipper', hydra: 'strike arm', auger: 'drill', treb: 'scoop', angler: 'gaff hook', magnet: 'electromagnet', shrapnel: 'magnet shrapnel', orbdisc: 'orbiting blade', fangs: 'fangs', fang: 'fangs', forge: 'open forge', zap: 'stump zap', tip: 'stuck spear tip', stump: 'spear stump', gmaxe: 'carousel axe', gmsaw: 'carousel saw' });
  Object.assign(CAUSES, { whip: 'whip chain', caltrop: 'spiked half shell' }); // T71b
  Object.assign(CAUSES, { fuelfire: 'burning fuel', barrow: 'wheelbarrow dump', lasso: 'chain lasso', bash: 'spear stump' }); // T71c
  Object.assign(CAUSES, { flick: 'fork flick', loosesaw: 'loose grinder disc', swat: 'pole swat', jab: 'broken axe handle', chainend: 'broken chain' }); // T71a: parts that fly off, batch A (next-gen test)
  Object.assign(CALL, { junk: 'FWOOMP!', brick: 'BRICKED!', record: 'SCRATCH!', beak: 'PIERCED!', smith: 'CLANG!',  hydra: 'HYDRA!', auger: 'DRILLED!', orbdisc: 'BUZZED!', fangs: 'VENOM!', gmaxe: 'CHOP!', gmsaw: 'SLICED!', shrapnel: 'SHRAPNEL!', magnet: 'ZAP!' });
  Object.assign(SHARP, { prow: 1, record: 1, beak: 1,  auger: 1, orbdisc: 1, fangs: 1, fang: 1, gmsaw: 1, shrapnel: 1 });

  // The Crucible: turntable + conveyor belts drag whatever stands on them (like floor friction towards the moving surface),
  // spring pylons throw robots back (restitution > 1); the knock counts as a wall slam
  function exoticFloor(S) {
    const A = S.arena, T = S.table;
    if (T) { if (A.table.flip && S.step % Math.round(A.table.flip / DT) === 0 && S.step) { T.dir = -T.dir; S.fx.push({ type: 'callout', text: 'TABLE REVERSES!', x: 0, y: 0, big: false }); } T.a += T.dir * T.w * DT; }
    const drag = (body, grip, airborne) => {
      if (airborne > 0) return; const c = body.getWorldCenter(), v = body.getLinearVelocity(), m = body.getMass(); let sx = null, sy = 0, sw = null;
      if (T && Math.hypot(c.x, c.y) < A.table.r) { const w = T.dir * T.w; sx = -w * c.y; sy = w * c.x; sw = w; }
      else if (A.belts) for (const bt of A.belts) if (c.y > bt.y0 && c.y < bt.y1) { sx = bt.vx; sy = 0; break; }
      if (sx == null) return;
      const k = Math.min(1, 3.2 * grip * DT);
      body.applyLinearImpulse(V((sx - v.x) * m * k, (sy - v.y) * m * k), c, true);
      if (sw != null) body.applyAngularImpulse((sw - body.getAngularVelocity()) * body.getInertia() * k * 0.6, true);
    };
    for (const R of S.robots) { if (R.inPit) continue; const legs = R.spec.drive === 'legs'; drag(R.body, legs ? 0.5 : 1, R.airborne); }
    for (const d of S.debris) if (!d.gone && d.body) drag(d.body, 1.4, 0);
  }
  function pylonCalls(S) { for (const q of S.contactQ) { const ua = q.fa.getUserData() || {}, ub = q.fb.getUserData() || {}; const o = ua.pylon ? ub : ub.pylon ? ua : null;
    if (o && o.part && o.part.attached && q.J > 25) { const pp = S.pylons.find(P => Math.hypot(P.x - q.x, P.y - q.y) < P.r + 0.3); if (pp && S.t - pp.hitT > 0.4) { pp.hitT = S.t; callout(S, 'BOING!', q.x, q.y, false); } } } }
  function step(S) {
    if (S.countdown > 0) { S.countdown -= DT; return; }
    if (S.cmdQ && S.cmdQ.length) { const due = S.cmdQ.filter(c => c.tick <= S.step); if (due.length) { S.cmdQ = S.cmdQ.filter(c => c.tick > S.step); for (const c of due) applyCmd(S, c); } }
    if (S.cardEvt && S.cardEvt.length && !S.evt) S.evt = S.cardEvt.shift();
    if (S.magnets && S.magnets.length) magnets(S);
    if (S.multi) retarget(S);
    for (const R of S.robots) { think(S, R); modules(S, R); drive(S, R); weapons(S, R); }
    drones(S); gadgets(S);
    if (S.arena.exotic) exoticFloor(S);
    S.world.step(DT, 8, 3);
    if (S.pylons) pylonCalls(S);
    processContacts(S); processBegins(S); snags(S);
    if (S.foAny) foStep(S); // T69: breakaway robots' per-step hooks (never with the switch off)
    if (ARC.cx.slide || ARC.cx.under || ARC.cx.crush) cxStep(S);
    if (S.wx.bend) warpStep(S);
    projectiles(S);
    heatAndHazards(S);
    if (S.spikes) spikes(S);
    let guard = 0; while (S.hitQ.length && guard++ < 50) { const q = S.hitQ; S.hitQ = []; for (const h of q) applyHit(S, h); }
    S.t += DT; S.step++;
    for (const R of S.robots) if (R.muzzle > 0) R.muzzle -= DT;
    // end of the fight
    if (!S.over && S.multi) {
      // the House Robot is neutral: the fight ends when one team is left (it only "wins" if it outlasts every team)
      const teams = [...new Set(S.robots.filter(R => R.alive && !R.house).map(R => R.team))];
      if (teams.length <= 1) {
        if (S.endT == null) S.endT = S.t + 1.5;
        if (S.t >= S.endT) { const hs = S.house && S.house.alive ? S.house.team : null; const last = teams.length ? teams[0] : hs != null ? hs : S.robots.slice().sort((a, b) => b.koT - a.koT)[0].team; finishTeam(S, last, 'KO'); }
      } else if (S.t >= S.timeLimit) {
        const sc = teams.map(t => [t, S.robots.filter(R => R.team === t).reduce((a, R) => a + judge(R, S), 0)]).sort((a, b) => b[1] - a[1]); // judges score the teams only
        finishTeam(S, sc[0][0], 'judges', sc);
      }
    }
    if (!S.over && !S.multi) {
      const [A, B] = S.robots;
      if (!A.alive || !B.alive) {
        if (S.endT == null) S.endT = S.t + 1.5; // let the debris settle a little
        if (S.t >= S.endT) finish(S, !A.alive && !B.alive ? (A.koT <= B.koT ? B : A) : (A.alive ? A : B), 'KO');
      } else if (S.t >= S.timeLimit) {
        const sa = judge(A), sb = judge(B);
        finish(S, sa >= sb ? A : B, 'judges');
      }
    }
  }
  function judge(R, S) {
    if (S && S.multi) return R.stats.dealt + S.robots.reduce((a, Q) => a + Q.stats.lost.filter(l => l.by === R.name).length, 0) * 12 + (R.stats.kos || 0) * 40 + (R.stats.aggr || 0) * 3 + (R.alive ? 30 : 0);
    return R.stats.dealt + R.enemy.stats.lost.length * 12 + (R.stats.aggr || 0) * 3 + (ARC.pk.repairScore && R.stats.healed ? R.stats.healed * ARC.pk.repairScore : 0);   // T49 (d): off on main
  }
  function finishTeam(S, team, how, sc) {
    S.over = true;
    const W = S.robots.filter(R => R.team === team), lead = W.slice().sort((a, b) => (b.alive - a.alive) || (judge(b, S) - judge(a, S)))[0];
    const standing = W.filter(R => R.alive).length, names = S.mode === 'gang' && W.length > 2 ? `The gang of ${W.length}` : W.map(R => R.name).join(' & ');
    const text = how === 'KO' ? ((S.mode === '2v2' || S.mode === 'gang') ? `${names} win${standing === 1 ? ` (${W.find(R => R.alive) ? W.find(R => R.alive).name + ' still standing' : 'last one down'})` : W.length > 2 ? ` (${standing} still standing)` : ', both still standing'}` : `${lead.name} is the last robot standing`)
      : `Time! Judges pick ${S.mode === '2v2' || S.mode === 'gang' ? names : lead.name} (${sc.map(x => Math.round(x[1])).join(' to ')})`;
    const order = S.robots.slice().sort((a, b) => (b.alive - a.alive) || ((b.koT || 0) - (a.koT || 0)));
    S.result = { winner: lead.id, winTeam: team, winners: W.map(R => R.id), how, text, t: S.t, order: order.map(R => R.id) };
    say(S, S.result.text, lead.id, true);
  }
  function finish(S, W, how) {
    S.over = true;
    const L = W.enemy;
    S.result = { winner: W.id, how, text: how === 'KO' ? `${W.name} wins by KO: ${L.name} ${L.ko}` : `Time! Judges pick ${W.name} (${Math.round(judge(W))} to ${Math.round(judge(L))})`, t: S.t };
    say(S, S.result.text, W.id, true);
  }

  // ================= PARTS THAT FLY OFF (T67, Kev 28 Nov 2026; next-gen test, not for the current game) =================
  // Kev: "more unique parts flying off from the robots depending on how the robot looks ... some tops that come off easily and
  // expose a unique robot design". His three rules (votes 28 Nov): what comes off stays on the floor as a real object; every lost
  // piece changes how the robot fights; (later step) it shows on the robot card until repaired.
  // ONE SWITCH: ARC.flyoff (default false), or the fight option flyoff: true / false. Read once at create() into S.fo, so a fight
  // is the same on every screen that builds it from the same options. Off: nothing here runs and fights are bit-identical.
  // ONE ENTRY PER ROBOT in FLYOFF (by preset name, and only while the robot still has that weapon). The piece has its own damage
  // pool: every hit on a part the entry feeds from (feed(R, part, h) = how much of the hit counts) drains it. At warn (the share of
  // the pool gone) the piece shows it is going (bend); at 0, or when the part it sits on would break (watch), it comes off:
  // pop(S, R, h, floor) makes the floor objects (real bodies, kept for the rest of the fight) and changes how the robot fights.
  // spec.flyoffGone: the robot starts without its piece (for the robot card and garage later): changed behaviour, nothing on the floor.
  // spec.flyoffKeep (T68, for measuring): the piece never comes off, but the robot's hits are counted like a robot with the switch on.
  const FLYOFF = {
    // the spinning bar first bends, then snaps at the hub. T72 (Kev: "do not just make the size smaller, make it asymmetrical one half of
    // blade perhaps"): ONE arm snaps off a little way out from the hub; the other arm keeps its full length. What is left is lopsided:
    // a long arm and a short ragged stub (stub = share of the arm left on the broken side). Its centre of mass sits out along the long
    // arm, so the hub joint has to swing it round: the bar shakes the robot (real physics through the joint, plus the rocking and
    // walking of a robot shaken on its wheels: shake, in N per kg m of imbalance a (rad/s)^2, pushed along the long arm; and walk, a
    // slow sideways creep the way the bar spins). Only the long end reaches: about half as many hits per turn, each at full reach.
    // The snapped arm lies on the floor.
    Buzzkill: { weapon: 'spinner', label: 'Half spinner bar', pool: 62, warn: 0.5, stub: 0.12, spinK: 1.0, torqueK: 2.5, hitK: 1.8, shake: 0.2, walk: 0.02, heat: 8,
      feed: (R, q) => q === R.blade ? 1 : 0, watch: R => R.blade,
      bend(S, R) { const q = R.blade; if (!q || !q.attached || (q.kinkSum || 0) >= 0.1) return; foKink(R, q, 0.2); q.state = 'bent';
        const p = q.body.getPosition(); callout(S, 'BENT!', p.x, p.y, false); say(S, `${R.name}: spinner bar bent at the hub, it wobbles`, R.id, true); },
      pop(S, R, h, floor) {
        const q = R.blade; if (!q || !q.attached) return [];
        const vs = q.vBase || q.verts, L0 = Math.max(...vs.map(v => Math.abs(v[0]))), H = Math.max(...vs.map(v => Math.abs(v[1]))), Ls = L0 * this.stub, m0 = q.mass;
        const keep = (L0 + Ls) / (2 * L0); // share of the bar (length, so mass) that stays on the hub
        // what is left: the full arm on +x, a short stub on -x torn ragged where it broke (drawn ragged; the physics shape is its hull)
        const left = [[-Ls, -H * 0.45], [-Ls + 0.03, -H], [L0 - 0.06, -H], [L0, -H * 0.6], [L0, H * 0.6], [L0 - 0.06, H], [-Ls + 0.015, H], [-Ls - 0.025, H * 0.4], [-Ls + 0.012, 0.02], [-Ls - 0.02, -H * 0.2]];
        let pc = null;
        if (floor) { // the snapped arm: from the outer tip of the -x arm to the break, ragged at the break (its +x end)
          const Lp = L0 - Ls, cxp = -(L0 + Ls) / 2;
          const pv = [[-Lp / 2, -H * 0.6], [-Lp / 2 + 0.06, -H], [Lp / 2 - 0.02, -H], [Lp / 2 + 0.02, -H * 0.3], [Lp / 2 - 0.02, H * 0.1], [Lp / 2 + 0.03, H * 0.5], [Lp / 2, H], [-Lp / 2 + 0.06, H], [-Lp / 2, H * 0.6]];
          const wp = q.body.getWorldPoint(V(cxp, 0)), lp = R.body.getLocalPoint(wp), tv = q.body.getLinearVelocityFromWorldPoint(wp), rv = R.body.getLinearVelocityFromWorldPoint(wp);
          pc = spawnLoose(S, R, 'Half spinner bar', pv, [lp.x, lp.y], m0 * (1 - keep), [(tv.x - rv.x) * 0.25, (tv.y - rv.y) * 0.25]);
          if (pc) { pc.body.setTransform(wp, q.body.getAngle()); pc.noHit = R; pc.noHitT = S.t + 0.5; pc.fillAs = '#C9CBC4'; pc.foShape = 'bar'; }
        }
        q.mass = m0 * keep; q.vBase = null; q.kinks = []; q.kinkSum = 0; q.state = ''; q.warp = 0;
        wRefit(R, q, left); q.dents = []; q.cracks = []; q.grooves = []; wRebuild(q); q.label = 'Half spinner bar'; q.half = true; q.lop = (L0 - Ls) / 2; // q.lop: how far out the centre of mass sits (m)
        const px = R.hl + 0.1; q.home = left.map(v => [px + v[1], v[0] * 0.8]);
        q.hp = Math.max(q.hp, q.maxHp * 0.45); R.bladeMax = R.bladeMax * this.spinK; R.foLop = true;
        q.sharp *= this.hitK; // the long end strikes with the whole swing behind it (half the bar's inertia, but the same steel edge): each strike a proper hit
        return pc ? [pc] : [];
      },
      // T72: the lopsided bar shakes and walks the robot while it spins (no randomness: it follows the bar's own angle and spin)
      tick(S, R) {
        const q = R.blade; if (!R.foLop || !R.alive || !q || !q.attached || !R.joint) return;
        const b = R.body, w = q.body.getAngularVelocity() - b.getAngularVelocity(), aw = Math.abs(w); if (aw < 10) return;
        const ba = q.body.getAngle(), F = Math.min(1500, this.shake * q.mass * q.lop * aw * aw), hub = R.joint.getAnchorA();
        b.applyForce(V(Math.cos(ba) * F, Math.sin(ba) * F), hub, true);
        const side = b.getWorldVector(V(0, Math.sign(w))), Fw = this.walk * q.mass * q.lop * aw * aw;
        b.applyForce(V(side.x * Fw, side.y * Fw), hub, true);
        if (R.wmotor && R.wmotor.hp > 0) R.wmotor.heat += this.heat * Math.min(1, aw / R.bladeMax) * DT; // the shaking works the motor and its bearing hot
      } },
    // the yellow teeth plate pops off the flipper: flips are weaker, and the bare flipper bends a little more with every flip
    Popcorn: { weapon: 'flipper', label: 'Teeth plate', pool: 60, flipBase: 0.62, bendPer: 0.07, bendMax: 0.5,
      feed: (R, q, h, d) => q === R.tool ? Math.max(0, 1 - 3 / d) : q.kind === 'chassis' && h.top ? 0.5 * Math.max(0, 1 - 3 / d) : 0, // knocks on the flipper (the part of each above 3), and blows from above
      pop(S, R, h, floor) {
        const q = R.tool; if (!q || !q.attached) return [];
        const hl = R.hl, hw = R.hw, plate = q.verts.map(v => v.slice()), c = centroid(plate);
        let pc = null;
        if (floor) { pc = spawnLoose(S, R, 'Teeth plate', plate.map(v => [v[0] - c[0], v[1] - c[1]]), c, 4, [R.body.getWorldVector(V(1, 0)).x * 2.5 + (S.rng() - 0.5) * 2, R.body.getWorldVector(V(1, 0)).y * 2.5 + (S.rng() - 0.5) * 2]);
          if (pc) { pc.noHit = R; pc.noHitT = S.t + 0.6; pc.fillAs = '#E3B83A'; pc.foShape = 'teeth'; } }
        // the bare flipper under it: a thinner steel plate
        const bare = [[hl, -hw * 0.82], [hl + 0.17, -hw * 0.72], [hl + 0.17, hw * 0.72], [hl, hw * 0.82]];
        q.mass = 6; q.vBase = null; q.bends = null; wRefit(R, q, bare); q.dents = []; q.cracks = []; wRebuild(q); q.label = 'Bare flipper'; q.bare = true; q.home = bare.map(v => v.slice()); q.bareBase = bare;
        R.foBend = 0;
        return pc ? [pc] : [];
      },
      flipped(S, R) { // every flip bends the bare flipper a little more: its tip twists off line, the next flip is weaker still
        const q = R.tool; if (!q || !q.attached || !q.bare) return; R.foBend = Math.min(this.bendMax, (R.foBend || 0) + this.bendPer);
        const b = R.foBend, hl = R.hl, hw = R.hw, d = 0.17 * (1 - 0.5 * b), sk = 0.12 * b;
        const vs = [[hl, -hw * 0.82], [hl + d, -hw * 0.72 + sk], [hl + d + 0.02 * b, hw * 0.72 + sk], [hl, hw * 0.82]];
        wRefit(R, q, vs); wRebuild(q);
        if (b >= 0.2 && b - this.bendPer < 0.2) { const p = R.body.getWorldPoint(V(hl + d, 0)); callout(S, 'BENT!', p.x, p.y, false); say(S, `${R.name}: the bare flipper bends with every flip`, R.id, true); }
      },
      flipK(R) { return R.tool && R.tool.bare ? this.flipBase * (1 - 0.8 * (R.foBend || 0)) : 1; } },
    // the brick stack topples off its back: the blocks break into small bricks that lie around as obstacles for everyone; the crane
    // has nothing left to drop (the blocks it already laid stay where they are, but it can't pick anything up any more)
    Bricklayer: { weapon: 'bricks', label: 'Brick stack', pool: 115,   /* T81: 75 -> 115 */ warn: 0.6, per: 3,
      feed: (R, q, h) => !R.bricks.some(b => b.state === 'stack' && b.attached && !b.gone) ? 0 : q.kind === 'internal' ? 0 : q.key === 'brick' ? 1.5 : h.top ? 1.2 : 1,
      bend(S, R) { const p = R.body.getPosition(); callout(S, 'WOBBLE!', p.x, p.y, false); say(S, `${R.name}: the brick stack is leaning`, R.id); R.foLean = 1; },
      pop(S, R, h, floor) {
        const st = R.l4, out = [], fall = R.bricks.filter(b => !b.gone && ((b.state === 'stack' && b.attached) || b === st.carry));
        for (const b of fall) {
          const bp = b.body.getPosition(), lp = R.body.getLocalPoint(bp);
          if (b.joint) { S.world.destroyJoint(b.joint); b.joint = null; }
          b.attached = false; b.gone = true; b.state = 'broken'; b.body.setActive(false);
          if (!floor) continue;
          for (let k = 0; k < this.per; k++) { // small bricks
            const a = S.rng() * TAU, sp = 1.5 + S.rng() * 2.5, bx = 0.085, by = 0.045;
            const pc = spawnLoose(S, R, 'Brick', [[-bx, -by], [bx, -by], [bx, by], [-bx, by]], [lp.x + Math.cos(a) * 0.08, lp.y + Math.sin(a) * 0.08], 7, [Math.cos(a) * sp, Math.sin(a) * sp]);
            if (pc) { pc.body.setLinearDamping(4); pc.body.setAngularDamping(5); pc.noHit = R; pc.noHitT = S.t + 0.4; pc.fillAs = '#C4521E'; pc.foShape = 'brick'; out.push(pc); }
          }
        }
        if (st.carry) { st.carry = null; } st.mode = 'idle'; st.armAt = null; st.empty = true; R.foLean = 0;
        return out;
      } },
    // ---- step 2 (T68): six more ----
    // GYRO: the grey shell comes off (with the switch on, this is how the shell comes loose: the pool, or the shell's own HP running
    // out). Left: a bare gold flywheel on the blue base, lighter (5 kg for 11) and spun faster, but smaller, without teeth and out of
    // true (it wobbles): quicker, softer hits. The shell lies on the floor as a big bump.
    Gyro: { weapon: 'shell', label: 'Shell', pool: 130, warn: 0.6, flyR: 0.8, flyM: 5, spinK: 1.35, sharp: 1.15, wob: 0.3,
      grindK: 0.35, grind: ['yoyo', 'clapper'],   // T81: a slow bite or squeeze on the spinning shell (Yoyo's saw on its cable, Pincher's arms) loosens its bearing grindK as much as a blow
      feed(R, q, h) { return q === R.shell && !h.inner ? (this.grind.includes(h.cause) ? this.grindK : 1) : 0; }, watch: R => R.shell,
      bend(S, R) { const q = R.shell; if (!q || !q.attached) return; q.state = 'loose'; const p = q.body.getPosition(); callout(S, 'SHELL LOOSE!', p.x, p.y, false); say(S, `${R.name}: the shell rattles on its bearing`, R.id); },
      pop(S, R, h, floor) {
        const q = R.shell, b = R.body; if (!q || !q.attached) return [];
        const out = [];
        if (floor) { const a = S.rng() * TAU; detach(S, q, [Math.cos(a) * 1.5, Math.sin(a) * 1.5]); q.hp = Math.max(1, q.hp); q.label = 'Shell'; q.state = ''; q.noHit = R; q.noHitT = S.t + 0.6; out.push(q); }
        else { if (R.sjoint) { S.world.destroyJoint(R.sjoint); R.sjoint = null; } q.joint = null; q.attached = false; q.hp = 0; q.gone = true; S.world.destroyBody(q.body); }
        const fr = R.shellR * this.flyR, vs = []; for (let k = 0; k < 12; k++) vs.push([Math.cos(k / 12 * TAU) * fr, Math.sin(k / 12 * TAU) * fr]);
        const fb = S.world.createBody({ type: 'dynamic', position: b.getPosition(), angle: b.getAngle(), bullet: true, angularDamping: 0.05, linearDamping: 0.1 });
        fb.setLinearVelocity(b.getLinearVelocity()); fb.setAngularVelocity(b.getAngularVelocity());
        const fw = foPart(S, R, 'shell', 'Bare flywheel', 'weapon', vs, { mass: this.flyM, hp: 130, sharp: this.sharp, tough: 0.2, rest: 0.3, friction: 0.35, body: fb, z: 2 });
        fw.sep = true; fw.bare = true; fw.warp = this.wob; fw.foldA = 0.6; fw.vBase = vs.map(v => v.slice());
        R.sjoint = S.world.createJoint(pl.RevoluteJoint({ enableMotor: true, motorSpeed: 0, maxMotorTorque: 30 }, b, fb, b.getPosition())); fw.joint = R.sjoint; fw.jname = 'sjoint';
        R.shell = fw; R.bladeMax = R.bladeMax * this.spinK; R.bladeW = 0;
        return out;
      } },
    // RAILGUN: the clamp that holds the two rails together bursts and they peel apart. It still fires, but wide (up to 0.3 rad off
    // the line, at random): it can miss, or hit something it was not aiming at. The clamp lies on the floor.
    Railgun: { weapon: 'rail', label: 'Rail clamp', pool: 45, warn: 0.55, spread: 0.3,
      feed: (R, q, h) => h.inner ? (q === R.coil ? 0.8 : 0) : q.kind === 'chassis' ? (h.top ? 1.2 : 0.5) : q === R.tool ? 0.6 : 0,
      bend(S, R) { const p = R.body.getPosition(); callout(S, 'RAILS BUCKLING!', p.x, p.y, false); say(S, `${R.name}: the rails start to spread`, R.id); },
      pop(S, R, h, floor) {
        let pc = null;
        if (floor) { pc = spawnLoose(S, R, 'Rail clamp', [[-0.17, -0.035], [0.17, -0.035], [0.19, 0], [0.17, 0.035], [-0.17, 0.035]], [0.25 * R.hl, 0], 1.6, [(S.rng() - 0.5) * 5, (S.rng() - 0.5) * 5]);
          if (pc) { pc.noHit = R; pc.noHitT = S.t + 0.5; pc.foShape = 'clamp'; } }
        R.foSpread = this.spread; R.foPeel = 1;
        return pc ? [pc] : [];
      } },
    // SCAVENGER: the hopper cracks open: all the junk in it pours out behind it in one pile (a rough patch for everyone; its own lost
    // cargo can't be sucked up again), and it starts collecting from zero. A shard of the hopper glass lies with it.
    Scavenger: { weapon: 'scav', label: 'Hopper', pool: 45, warn: 0.6,
      feed: (R, q, h) => h.inner ? 0 : q.kind === 'chassis' || q.ext ? (h.top ? 1.3 : h.blp && h.blp[0] < -0.2 * R.hl ? 1 : 0.5) : q.kind === 'armour' ? 0.4 : 0,   // (T78b: its hopper arm counts as the chassis there)
      bend(S, R) { const p = R.body.getPosition(); callout(S, 'CRACK!', p.x, p.y, false); say(S, `${R.name}: the hopper glass cracks`, R.id); R.foCrack = 1; },
      pop(S, R, h, floor) {
        const b = R.body, out = [], n0 = R.hopper.length;
        if (floor) {
          R.hopper.forEach((d, n) => { const a = S.rng() * TAU, r = 0.04 + 0.16 * S.rng(), lx = -R.hl - 0.2 + Math.cos(a) * r, ly = (n - (n0 - 1) / 2) * 0.07 + Math.sin(a) * r;
            const wp = b.getWorldPoint(V(lx, ly)), q = inArena(S, wp.x, wp.y, 0.1), v = b.getLinearVelocityFromWorldPoint(wp);
            d.inHopper = false; d.foLost = true; d.body.setActive(true); d.body.setTransform(V(q[0], q[1]), S.rng() * TAU); freeBody(d);
            d.body.setLinearVelocity(V(v.x + Math.cos(a) * 1.2, v.y + Math.sin(a) * 1.2)); d.body.setAngularVelocity((S.rng() - 0.5) * 6); d.body.setLinearDamping(3.5); d.body.setAngularDamping(3);
            if (d.key === 'record') d.state = 'floor'; S.debris.push(d); out.push(d); });
          const gl = spawnLoose(S, R, 'Hopper glass', [[-0.1, -0.05], [0.09, -0.07], [0.12, 0.0], [0.04, 0.06], [-0.08, 0.05]], [-0.45 * R.hl, 0.1], 0.8, [(S.rng() - 0.5) * 4, (S.rng() - 0.5) * 4]);
          if (gl) { gl.noHit = R; gl.noHitT = S.t + 0.5; gl.foShape = 'glass'; out.unshift(gl); }
          if (n0) { const p = b.getWorldPoint(V(-R.hl - 0.2, 0)); callout(S, 'JUNK EVERYWHERE!', p.x, p.y, true); }
        }
        R.fo.spilled = floor ? n0 : 0; R.hopper = []; R.foCrack = 2;
        return out;
      } },
    // GRANDMASTER: the yellow hat comes off and shows its "brain", a wheel of six tools. Without the hat it stops choosing: every
    // time it may change tool (every 6 s) it grabs one at random. The hat lies on the floor.
    Grandmaster: { weapon: 'carousel', label: 'Hat', pool: 60, warn: 0.5,
      feed: (R, q, h) => h.inner ? 0 : h.top ? 1.5 : q.kind === 'chassis' ? 0.4 : (q === R.gmWedge || q === R.gmAxe) ? 0.2 : 0,
      bend(S, R) { const p = R.body.getPosition(); callout(S, 'HAT WOBBLES!', p.x, p.y, false); say(S, `${R.name}: its hat is knocked askew`, R.id); R.foTilt = 1; },
      pop(S, R, h, floor) {
        let pc = null;
        if (floor) { const vs = []; for (let k = 0; k < 10; k++) vs.push([Math.cos(k / 10 * TAU) * 0.21, Math.sin(k / 10 * TAU) * 0.21]);
          const a = S.rng() * TAU; pc = spawnLoose(S, R, 'Hat', vs, [0, 0], 2.5, [Math.cos(a) * 3, Math.sin(a) * 3]);
          if (pc) { pc.noHit = R; pc.noHitT = S.t + 0.6; pc.foShape = 'hat'; } }
        R.foRandom = true; R.foTilt = 0; R.l4.last = -9;
        return pc ? [pc] : [];
      } },
    // WHALER: the hull splits down the middle and shows the winch drum and the rope. The harpoon still fires, but the winch reels in
    // at half speed, and the bare rope can be cut (a spinning weapon or a saw across it). A strip of the hull seam lies on the floor.
    Whaler: { weapon: 'harpoon', label: 'Hull', pool: 95, warn: 0.55, reel: 0.5,
      feed: (R, q, h) => h.inner ? 0 : q.kind === 'chassis' ? (h.top ? 1.3 : 1) : q.kind === 'armour' ? 0.3 : 0,
      bend(S, R) { const p = R.body.getPosition(); callout(S, 'HULL CRACKS!', p.x, p.y, false); say(S, `${R.name}: a crack runs along its hull`, R.id); R.foCrack = 1; },
      pop(S, R, h, floor) {
        let pc = null;
        if (floor) { pc = spawnLoose(S, R, 'Hull seam', [[-0.3, -0.03], [-0.12, -0.05], [0.05, -0.025], [0.3, -0.045], [0.31, 0.02], [0.1, 0.045], [-0.08, 0.02], [-0.3, 0.04]], [0, 0], 2.2, [(S.rng() - 0.5) * 5, (S.rng() - 0.5) * 5]);
          if (pc) { pc.noHit = R; pc.noHitT = S.t + 0.6; pc.foShape = 'seam'; } }
        R.foReel = this.reel; R.foCut = true; R.foCrack = 2;
        return pc ? [pc] : [];
      } },
    // JUKEBOX: the record crate on its back tips over: the records still in it slide out onto the floor, the crate lies with them.
    // The loader's arm sat on the crate: it is bent now and reaches 0.25 m instead of 0.7, so Jukebox has to drive right up to a
    // record on the floor before it can throw again.
    Jukebox: { weapon: 'jukebox', label: 'Record crate', pool: 50, warn: 0.6, reach: 0.25,
      feed: (R, q, h) => h.inner ? 0 : q.key === 'record' && q.state === 'stack' ? 1.2 : q.kind === 'chassis' ? (h.top ? 1.2 : 0.5) : q.kind === 'armour' ? 0.4 : 0,
      bend(S, R) { const p = R.body.getPosition(); callout(S, 'CRATE TILTS!', p.x, p.y, false); say(S, `${R.name}: the record crate is tilting`, R.id); R.foTilt = 1; },
      pop(S, R, h, floor) {
        const st = R.l4, b = R.body, stack = R.records.filter(q => q.state === 'stack' && q.attached && !q.gone), n = stack.length, out = [];
        stack.forEach((q, k) => { // they slide out behind it, fanned out
          if (q.joint) { S.world.destroyJoint(q.joint); q.joint = null; }
          const an = Math.PI + (k - (n - 1) / 2) * 0.62, r = R.hl + 0.38, wp = b.getWorldPoint(V(Math.cos(an) * r, Math.sin(an) * r)), at = inArena(S, wp.x, wp.y, 0.22);
          q.attached = false; q.state = 'floor'; q.top = false; jukeFilter(q, 'free'); q.body.setBullet(true); q.body.setTransform(V(at[0], at[1]), q.body.getAngle());
          const v = b.getLinearVelocity(), dv = b.getWorldVector(V(Math.cos(an), Math.sin(an))); q.body.setLinearVelocity(V(v.x + dv.x * 1.2, v.y + dv.y * 1.2)); q.body.setAngularVelocity(0);
          if (!S.debris.includes(q)) S.debris.push(q); });
        let pc = null;
        if (floor) { pc = spawnLoose(S, R, 'Record crate', [[-0.16, -0.15], [0.16, -0.15], [0.16, 0.15], [-0.16, 0.15]], [st.stackAt[0] - 0.05, 0], 3.5, [b.getWorldVector(V(-1, 0)).x * 2.5, b.getWorldVector(V(-1, 0)).y * 2.5]);
          if (pc) { pc.noHit = R; pc.noHitT = S.t + 0.6; pc.foShape = 'crate'; pc.body.setLinearDamping(3); pc.body.setAngularDamping(3); } }
        R.fo.spilled = n; R.foTilt = 0; R.foCrate = 'gone'; R.foReach = this.reach;
        return pc ? [pc] : [];
      } },
    // ---- step 3 (T69): the last six of the first 15. New in step 3: several pieces per robot (count, pieceLabel, pop's idx),
    // touch(S, R, piece, part): a robot part touched a loose piece of R's; tick(S, R): every step (foStep; exposed parts that act on
    // whoever touches them use foContacts); foStick: a piece that sticks in the other robot.
    // POGO: the round casing over the spring bursts in two halves; the gold spring uncoils across the floor. Pogo can't jump any
    // more (it drives in and shoves with its skid plate). Anyone who drives into the spring on the floor gets bounced (mildly).
    Pogo: { weapon: 'pogo', label: 'Casing', pool: 170,   /* T81: 70 -> 170 (the casing took its only weapon in 56% of fights) */ warn: 0.6, bounce: 38, bounceAir: 0.3, bounceCd: 1.2, hop: { T: 0.45, P: 1300, Emax: 1000, range: 1.6, near: 0.9, cool: 1.1, wave: 0.6, dmgK: 0.4 }, // (T71c: the stub of spring left on the mount: short weak hops)
      feed: (R, q, h) => h.inner ? (q === R.leg ? 0.8 : 0) : h.top ? 1.3 : q.kind === 'chassis' || q.ext ? 0.6 : q.kind === 'armour' ? 0.3 : 0,   // (T78b: its feet count as the chassis)
      bend(S, R) { const p = R.body.getPosition(); callout(S, 'CASING CRACKS!', p.x, p.y, false); say(S, `${R.name}: the spring casing cracks`, R.id); R.foCrack = 1; },
      pop(S, R, h, floor) {
        const out = [], b = R.body, r = Math.min(R.hw, R.hl) * 0.8;
        if (floor) {
          for (const sg of [-1, 1]) { const vs = []; for (let k = 0; k <= 6; k++) { const a = sg * (k / 6) * Math.PI; vs.push([Math.cos(a) * r * 0.5 + 0.0, Math.sin(a) * r * 0.5 * 1.0]); }
            const hv = vs.map(v => [v[0], v[1] * 0.9]), a = S.rng() * TAU, pc = spawnLoose(S, R, 'Casing half', sg < 0 ? hv.reverse() : hv, [0, sg * r * 0.2], 2.2, [Math.cos(a) * 3 + sg * 0, Math.sin(a) * 3]);
            if (pc) { pc.noHit = R; pc.noHitT = S.t + 0.6; pc.foShape = 'casing'; pc.body.setLinearDamping(2.5); out.push(pc); } }
          const a = S.rng() * TAU, L2 = 0.5, sp = spawnLoose(S, R, 'Spring', [[-L2, -0.035], [L2, -0.035], [L2, 0.035], [-L2, 0.035]], [0, 0], 1.6, [Math.cos(a) * 2.2, Math.sin(a) * 2.2]);
          if (sp) { sp.noHit = R; sp.noHitT = S.t + 1.0; sp.foShape = 'spring'; sp.body.setLinearDamping(3.5); sp.body.setAngularDamping(4); sp.cd = {}; out.push(sp); }
        }
        R.foNoJump = true; R.foHop = this.hop; R.foCrack = 0; const st = R.l4; if (st.mode !== 'air') { st.mode = 'idle'; st.E = 0; }
        return out;
      },
      touch(S, R, pc, q) { // the loose spring bounces whoever drives into it (its own robot too)
        if (pc.foShape !== 'spring') return; const Q = q.robot; if (!Q.alive || Q.airborne > 0 || S.t < (pc.cd[Q.id] || 0)) return;
        pc.cd[Q.id] = S.t + this.bounceCd;
        const sp = pc.body.getPosition(), qp = Q.body.getWorldCenter(); let ux = qp.x - sp.x, uy = qp.y - sp.y; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
        const imp = this.bounce * Math.min(1.4, Q.body.getMass() / 100); knock(Q, ux * imp, uy * imp); Q.airborne = this.bounceAir; Q.airMax = this.bounceAir; Q.flipChance = 0; Q.lifted = Math.max(Q.lifted, 0.2);
        pc.body.applyLinearImpulse(V(-ux * 3, -uy * 3), sp, true);
        S.fx.push({ type: 'boing', x: sp.x, y: sp.y }); callout(S, 'BOING!', qp.x, qp.y, false); foEv(R, 'bounce'); foEv(R, Q === R ? 'bounceOwn' : 'bounceOther');
      } },
    // BLACKSMITH: the dark hood comes off and shows the glowing forge. Whoever touches Blacksmith now gets burnt (a little, all the
    // time it touches), but with the hood off the forge overheats: every ~12 s of work it has to stop hammering for 3 s.
    Blacksmith: { weapon: 'smith', label: 'Hood', pool: 150, warn: 0.6, burn: 5, heatT: 12, pauseT: 3,
      feed: (R, q, h) => h.inner ? 0 : h.top ? 1.3 : q.kind === 'chassis' ? 0.5 : q.kind === 'armour' ? 0.3 : 0,
      bend(S, R) { const p = R.body.getPosition(); callout(S, 'HOOD DENTED!', p.x, p.y, false); say(S, `${R.name}: the hood over its forge is coming loose`, R.id); R.foTilt = 1; },
      pop(S, R, h, floor) {
        let pc = null;
        if (floor) { const a = S.rng() * TAU; pc = spawnLoose(S, R, 'Hood', [[-0.2, -0.17], [0.17, -0.15], [0.2, 0.15], [-0.2, 0.17]], [-0.56 * R.hl, 0], 4, [Math.cos(a) * 3, Math.sin(a) * 3]);
          if (pc) { pc.noHit = R; pc.noHitT = S.t + 0.6; pc.foShape = 'hood'; pc.body.setLinearDamping(2.5); } }
        R.foForge = 1; R.foHeat = 0; R.foPause = 0; R.foTilt = 0;
        return pc ? [pc] : [];
      },
      tick(S, R) {
        if (!R.foForge || !R.alive) return;
        if (R.foPause > 0) { R.foPause -= DT; if (R.foPause <= 0) { R.foHeat = 0; const p = R.body.getPosition(); callout(S, 'COOLED', p.x, p.y, false); } }
        else { R.foHeat += DT / this.heatT; if (R.foHeat >= 1) { R.foPause = this.pauseT; letGo(S, R, 0); R.swing = 0; foEv(R, 'overheat'); const p = R.body.getPosition(); callout(S, 'OVERHEAT!', p.x, p.y, true); say(S, `${R.name}: the bare forge overheats, it has to stop hammering`, R.id, true); } }
        const seen = new Set();
        for (const [q, wp] of foContacts(S, R)) { const T = q.robot; if (seen.has(T)) continue; seen.add(T); // the open forge burns whatever leans on it
          const lp = q.body.getLocalPoint(wp); hit(S, q, this.burn * DT, { src: R, cause: 'forge', lp: [lp.x, lp.y], blp: q.body === T.body ? [lp.x, lp.y] : null, x: wp.x, y: wp.y, ignoreThr: true, pen: 0.5 }); q.heat = (q.heat || 0) + 6 * DT;
          foEv(R, 'burnS', DT); if (S.step % 6 === 0) S.fx.push({ type: 'spark', x: wp.x, y: wp.y, power: 8 }); }
      } },
    // LODESTONE: the copper coil unwinds: a thin bare magnet core is left, it pulls half as hard. The loose wire on the floor tangles
    // the tracks or wheels of whoever drives into it (its own too) for a moment.
    Lodestone: { weapon: 'lodestone', label: 'Coil', pool: 55, warn: 0.6, pull: 0.5, tie: 1.2, cd: 2.5,
      feed: (R, q, h) => h.inner ? (q === R.coil ? 1 : 0) : h.top ? 1 : q.kind === 'chassis' || q.ext ? (h.blp && h.blp[0] > 0 ? 0.7 : 0.3) : q === R.tool ? 0.3 : 0,   // (T78b: its poles count as the chassis there)
      bend(S, R) { const p = R.body.getPosition(); callout(S, 'COIL SPARKS!', p.x, p.y, false); say(S, `${R.name}: its magnet coil starts to unwind`, R.id); R.foCrack = 1; },
      pop(S, R, h, floor) {
        let pc = null;
        if (floor) { const a = S.rng() * TAU; pc = spawnLoose(S, R, 'Copper wire', [[-0.45, -0.03], [0.45, -0.03], [0.45, 0.03], [-0.45, 0.03]], [0.55 * R.hl, 0], 1.2, [Math.cos(a) * 2.5, Math.sin(a) * 2.5]);
          if (pc) { pc.noHit = R; pc.noHitT = S.t + 1.0; pc.foShape = 'wire'; pc.noMag = true; pc.body.setLinearDamping(3.5); pc.body.setAngularDamping(4); pc.cd = {}; } }
        R.foPull = this.pull; R.foCrack = 2;
        return pc ? [pc] : [];
      },
      touch(S, R, pc, q) { // the wire wraps round the wheels on that side
        const Q = q.robot; if (!Q.alive || S.t < (pc.cd[Q.id] || 0) || !Q.slots.length) return;
        const lp = Q.body.getLocalPoint(pc.body.getPosition()), sd = Math.sign(lp.y) || 1; let n = 0;
        for (const s of Q.slots) if (Math.sign(s.lp[1]) === sd && alivePart(s.wheel)) { s.tangled = Math.max(s.tangled || 0, this.tie); n++; }
        if (!n) return; pc.cd[Q.id] = S.t + this.cd;
        const qp = Q.body.getPosition(); callout(S, 'TANGLED!', qp.x, qp.y, false); foEv(R, 'tangle'); foEv(R, Q === R ? 'tangleOwn' : 'tangleOther');
      } },
    // HORNET: the spear tip breaks off: a blunt stump is left, it can only shove. If the tip broke in the other robot it stays stuck
    // there and keeps hurting it a little (1.2 damage a second on its hull); else it lies on the floor.
    Hornet: { weapon: 'spear', label: 'Spear tip', pool: 140, warn: 0.6, sting: 0.6, every: 0.5, bash: 20, bashK: 45, lunge: 2.6, stumpSharp: 2.0, // (T71c: the stump is a jagged broken shaft: it still pierces a little (sharpness 2.0, the spear 3.2), and a lunge that lands bashes: 20 and a shove)
      feed: (R, q) => q === R.tool ? 1 : 0, dealt: (R, d, cause) => cause === 'spear' ? 0.3 : 0, // the tip wears from what it hits, too
      bend(S, R) { const q = R.tool; if (!q || !q.attached) return; const p = R.body.getWorldPoint(V(R.hl + 0.4, 0)); callout(S, 'TIP CHIPPED!', p.x, p.y, false); say(S, `${R.name}: the spear tip is chipped`, R.id); R.foChip = 1; },
      pop(S, R, h, floor) {
        const q = R.tool; if (!q || !q.attached) return [];
        const vs = q.vBase || q.v0 || q.verts, tipX = Math.max(...vs.map(v => v[0])), hl = R.hl, sw = Math.max(...vs.filter(v => Math.abs(v[0] - hl) < 0.01).map(v => Math.abs(v[1]))) || 0.06;
        let pc = null;
        if (floor) {
          const L0 = 0.2, tv = [[-L0 / 2, -0.035], [L0 / 2, 0], [-L0 / 2, 0.035]], wp = R.body.getWorldPoint(V(tipX - L0 / 2, 0)), lp = R.body.getLocalPoint(wp);
          pc = spawnLoose(S, R, 'Spear tip', tv, [lp.x, lp.y], 0.8, [0, 0]);
          if (pc) { pc.noHit = R; pc.noHitT = S.t + 0.6; pc.foShape = 'tip'; pc.body.setTransform(wp, R.body.getAngle());
            const tw = R.body.getWorldPoint(V(tipX - 0.03, 0)), E = h.into || ((h.src && h.src !== R) ? h.src : R.enemy);
            const inE = E && E.alive && partsAt(S, tw.x, tw.y, 0.09, R).some(p2 => p2.robot === E && p2.body === E.body);
            if (inE) { foStick(S, pc, E, tw); foEv(R, 'stuck'); callout(S, 'STUCK IN!', tw.x, tw.y, true); say(S, `${R.name}'s spear tip breaks off and stays stuck in ${E.name}`, R.id, true); }
            else { const a = S.rng() * TAU; pc.body.setLinearVelocity(V(Math.cos(a) * 2.5, Math.sin(a) * 2.5)); } } }
        const stump = [[hl, -sw], [hl + 0.09, -sw * 0.85], [hl + 0.12, -sw * 0.3], [hl + 0.12, sw * 0.3], [hl + 0.09, sw * 0.85], [hl, sw]];
        q.mass = q.mass * 0.6; q.vBase = null; q.kinks = []; q.kinkSum = 0; q.state = ''; q.bends = null; wRefit(R, q, stump); q.dents = []; q.cracks = []; q.grooves = []; wRebuild(q);
        q.key = 'stump'; q.label = 'Spear stump'; q.sharp = this.stumpSharp; q.home = stump.map(v => v.slice()); R.foChip = 0; R.foBash = true;
        return pc ? [pc] : [];
      },
      tick(S, R) { // the stuck tip keeps hurting the robot it is in
        const q0 = R.tool; // T71c: a lunge that lands with the blunt stump bashes the robot (once a lunge): a dent and a shove
        if (q0 && q0.attached && q0.key === 'stump' && R.alive) { if (!(R.dash > 0)) R.foBashed = false;
          else if (!R.foBashed) for (let ce = q0.body.getContactList(); ce; ce = ce.next) { const cc = ce.contact; if (!cc.isTouching()) continue;
            const f1 = cc.getFixtureA(), f2 = cc.getFixtureB(), mine = (f1.getUserData() || {}).part === q0 ? f1 : (f2.getUserData() || {}).part === q0 ? f2 : null; if (!mine) continue;
            const u = ((mine === f1 ? f2 : f1).getUserData() || {}); if (!u.part || !u.part.attached || u.part.robot === R || !u.part.robot.alive) continue;
            const wm = cc.getWorldManifold(null); if (!wm || !wm.points.length) continue; const cp = wm.points[0], T = u.part.robot, lp = u.part.body.getLocalPoint(cp), fw = R.body.getWorldVector(V(1, 0)), m = clamp(R.body.getMass() / T.body.getMass(), 0.7, 1.3);
            hit(S, u.part, this.bash, { src: R, cause: 'bash', lp: [lp.x, lp.y], blp: u.part.body === T.body ? [lp.x, lp.y] : null, x: cp.x, y: cp.y, pen: 1.2 }); knock(T, fw.x * this.bashK * m * ARC.knock, fw.y * this.bashK * m * ARC.knock);
            R.foBashed = true; S.fx.push({ type: 'punch', x: cp.x, y: cp.y, power: 18 }); callout(S, 'BASH!', cp.x, cp.y, false); foEv(R, 'bash'); break; } }
        for (const pc of R.fo.pieces) { const T = pc.stuckIn; if (!T || !T.alive) continue;
          if (S.t - (pc.lastSting || pc.stuckT) < this.every) continue; pc.lastSting = S.t;
          const wp = pc.body.getPosition(), lp = T.body.getLocalPoint(wp); hit(S, T.chassis, this.sting, { src: R, cause: 'tip', lp: [lp.x, lp.y], blp: [lp.x, lp.y], x: wp.x, y: wp.y, ignoreThr: true, pen: 0.3 }); foEv(R, 'stings'); }
      } },
    // TARANTULA: its legs come off one at a time (up to three, all on the side that takes the hits), leaving sparking stumps. One
    // gone: it limps; two gone on one side: it turns in circles; three: that side drags on the floor. The legs stay on the floor.
    Tarantula: { weapon: 'fangs', label: 'Leg', count: 3, pool: 60, nextK: 1.4, warn: 0.6, slow: [1, 0.9, 0.8, 0.6],
      pieceLabel: k => ['First leg', 'Second leg', 'Third leg'][k] || 'Leg',
      feed: (R, q, h) => h.inner ? 0 : q.kind === 'wheel' ? 1 : q.kind === 'chassis' ? (h.blp && Math.abs(h.blp[1]) > 0.5 * R.hw ? 0.6 : 0.2) : q.kind === 'armour' ? 0.4 : 0,
      bend(S, R) { const p = R.body.getPosition(); callout(S, 'LEG BUCKLES!', p.x, p.y, false); say(S, `${R.name}: a leg joint is buckling`, R.id); },
      pop(S, R, h, floor, idx) {
        if (R.foSide == null) R.foSide = h.blp && Math.abs(h.blp[1]) > 0.01 ? Math.sign(h.blp[1]) : h.part && h.part.slot ? h.part.slot.side : S.rng() < 0.5 ? -1 : 1;
        const ord = s => (s.side === R.foSide ? 0 : 10) + (s.lp[0] > 0 ? 0 : s.lp[0] < 0 ? 1 : 2); // front, rear, middle; that side first
        const s = R.slots.filter(s2 => s2.wheel && s2.wheel.attached).sort((a, b) => ord(a) - ord(b))[0];
        R.foLegs = (R.foLegs || 0) + 1; R.foStumps = R.foStumps || []; if (!s) return [];
        R.foStumps.push([s.lp[0], s.side]); const q = s.wheel;
        if (!floor) { R.body.destroyFixture(q.fx); q.attached = false; s.wheel = null; q.gone = true; return []; } // spec.flyoffGone: the leg is simply not there
        const out = R.body.getWorldVector(V(0, s.side)); detach(S, q, [out.x * 2, out.y * 2]); q.foShape = 'leg'; q.legSide = s.side; q.noHit = R; q.noHitT = S.t + 0.5;
        return [q];
      } },
    // HYDRA: three heads; the two side heads can be cut off, one by one, leaving sparking stumps. Fewer heads, fewer bites: the strike
    // arm waits longer between strikes (x1.4 with one side head gone, x2 with both). A stump zaps whoever touches it.
    Hydra: { weapon: 'hydra', label: 'Head', count: 2, pool: 150, nextK: 1.2, warn: 0.6, wait: [1, 1.4, 2], zap: 2, zapStun: 0.15, zapCd: 2,
      pieceLabel: k => k ? 'Second head' : 'Side head',
      feed: (R, q, h) => h.inner ? 0 : q.key === 'hydra' ? 0.5 : (q.kind === 'chassis' || q.kind === 'armour') ? (h.top ? 0.6 : h.blp && h.blp[0] > 0.2 * R.hl ? 0.8 : 0.2) : 0,
      bend(S, R) { const p = R.body.getWorldPoint(V(R.hl * 0.6, 0)); callout(S, 'NECK CRACKS!', p.x, p.y, false); say(S, `${R.name}: a side neck is cracking`, R.id); },
      pop(S, R, h, floor, idx) {
        R.foHeadOff = R.foHeadOff || [false, false];
        let k = h.blp && Math.abs(h.blp[1]) > 0.01 ? (h.blp[1] < 0 ? 0 : 1) : idx; if (R.foHeadOff[k]) k = 1 - k; R.foHeadOff[k] = true; // the side that was hit
        const sg = k ? 1 : -1, mp = [R.hl * 0.62, sg * R.hw * 0.62]; R.foBite = this.wait[R.foHeadOff.filter(Boolean).length]; R.foZapT = R.foZapT || [0, 0];
        let pc = null;
        if (floor) { const out = R.body.getWorldVector(V(0.5, sg)); pc = spawnLoose(S, R, 'Hydra head', [[-0.1, -0.08], [0.06, -0.1], [0.13, -0.03], [0.13, 0.03], [0.06, 0.1], [-0.1, 0.08]], [mp[0] + 0.12, mp[1] + sg * 0.08], 2.5, [out.x * 3, out.y * 3]);
          if (pc) { pc.noHit = R; pc.noHitT = S.t + 0.6; pc.foShape = 'head'; pc.body.setLinearDamping(2.5); } }
        return pc ? [pc] : [];
      },
      tick(S, R) { // a sparking stump zaps whoever touches it
        if (!R.foHeadOff || !R.alive) return;
        for (const [q, wp] of foContacts(S, R)) for (let k = 0; k < 2; k++) { if (!R.foHeadOff[k] || S.t < R.foZapT[k]) continue;
          const sp = R.body.getWorldPoint(V(R.hl * 0.62, (k ? 1 : -1) * R.hw * 0.62)); if (Math.hypot(wp.x - sp.x, wp.y - sp.y) > 0.25) continue;
          R.foZapT[k] = S.t + this.zapCd; const T = q.robot, lp = q.body.getLocalPoint(wp);
          hit(S, q, this.zap, { src: R, cause: 'zap', lp: [lp.x, lp.y], blp: q.body === T.body ? [lp.x, lp.y] : null, x: wp.x, y: wp.y, ignoreThr: true, pen: 0.4 }); T.stun = Math.max(T.stun, this.zapStun);
          S.fx.push({ type: 'spark', x: wp.x, y: wp.y, power: 30 }); callout(S, 'ZAP!', wp.x, wp.y, false); foEv(R, 'zap'); }
      } },
    // ---- batch A of all robots (T71a, 28 Nov): Forklift, Mincer, Scythe, Snapjaw, Thumper, Wrecker. Kev: "implement these changes to all
    // robots go all out". Each loses its own kind of piece in its own way, shows a new inside, and fights differently without it.
    // FORKLIFT: the counterweight on its tail drops off (14 kg of its 54 kg frame) and shows the little engine that drives the lift.
    // Without the weight it can't hold a robot up on its forks (it would tip onto its nose): it flicks them off the forks at once
    // instead of carrying them, and a robot much heavier than itself (over 1.25x) makes it nose-dive. The block lies on the floor: a heavy lump.
    Forklift: { weapon: 'lifter', label: 'Counterweight', pool: 70, warn: 0.6, cwM: 14, flickK: 60, heavyK: 1.25,
      feed: (R, q, h) => h.inner ? 0 : q.kind === 'armour' && /^Rear/.test(q.label) ? 1.2 : q.kind === 'chassis' ? (h.blp && h.blp[0] < -0.3 * R.hl ? 1.2 : h.top ? 0.7 : 0.2) : 0,
      bend(S, R) { const p = R.body.getWorldPoint(V(-R.hl, 0)); callout(S, 'WEIGHT SAGS!', p.x, p.y, false); say(S, `${R.name}: the counterweight hangs off one bolt`, R.id); R.foTilt = 1; },
      pop(S, R, h, floor) {
        const C = R.chassis, b = R.body, m = this.cwM; let pc = null;
        if (C.fx) { C.mass = Math.max(10, C.mass - m); C.fx.setDensity(C.mass / Math.abs(area(C.verts))); b.resetMassData(); }
        if (floor) { const hw = R.hw * 0.78; pc = spawnLoose(S, R, 'Counterweight', [[-0.09, -hw], [0.09, -hw], [0.11, -hw + 0.04], [0.11, hw - 0.04], [0.09, hw], [-0.09, hw]], [-R.hl - 0.04, 0], m, [b.getWorldVector(V(-1, 0)).x * 1.2, b.getWorldVector(V(-1, 0)).y * 1.2]);
          if (pc) { pc.noHit = R; pc.noHitT = S.t + 0.8; pc.foShape = 'weight'; pc.body.setLinearDamping(5); pc.body.setAngularDamping(6); } }
        if (R.carry) { if (R.carry.joint) S.world.destroyJoint(R.carry.joint); R.carry = null; R.cool = 1.0; }
        R.foFlick = true; R.foTilt = 0;
        return pc ? [pc] : [];
      } },
    // MINCER: one grinder disc flies off its spindle and skids away across the floor, still spinning: for a few seconds it bites
    // whatever it touches (its own robot too), then it lies there. Left: the bare spindle, its drive gear and the torn belt. The other
    // grinder gets all the motor (1.2x spin), and Mincer comes in crabwise, the good grinder first; no more pinching between two saws.
    Mincer: { weapon: 'twinsaw', label: 'Grinder disc', pool: 110, warn: 0.6, spinK: 1.2, bite: 9, crab: 1.1,
      feed: (R, q, h) => h.inner ? 0 : q.key === 'twinsaw' ? 1 : (q.kind === 'chassis' || q.ext) && h.blp && h.blp[0] > 0.4 * R.hl ? 0.3 : h.top ? 0.2 : 0,
      dealt: (R, d, cause) => cause === 'twinsaw' ? 0.12 : 0, // grinding wears the disc on its spindle
      watch: R => { const t = R.twins.filter(q => q.attached); return t.length === 2 ? t.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0] : null; },
      bend(S, R) { const q = R.twins.filter(x => x.attached).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]; if (!q) return; q.foWob = 1; const p = q.body.getPosition(); callout(S, 'DISC WOBBLES!', p.x, p.y, false); say(S, `${R.name}: a grinder disc wobbles on its spindle`, R.id); },
      pop(S, R, h, floor) {
        const live = R.twins.filter(q => q.attached); if (live.length < 2) return [];
        let q = live.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        if (Math.abs(live[0].hp / live[0].maxHp - live[1].hp / live[1].maxHp) < 0.05 && h.blp) q = live.find(x => Math.sign(x.mount[1]) === Math.sign(h.blp[1])) || q;
        const keep = live.find(x => x !== q), sd = Math.sign(q.mount[1]), w0 = q.dir * R.buzzMax * 0.9; // it flies off at full spin
        R.foSpindle = q.mount.slice(); R.foOne = Math.sign(keep.mount[1]); R.buzzMax *= this.spinK; q.foWob = 0;
        const out = R.body.getWorldVector(V(1.2, 0.5 * sd));
        detach(S, q, [out.x * 2, out.y * 2]); // it skids off forwards, into the fight q.hp = Math.max(1, q.hp); q.label = 'Grinder disc';
        if (!floor) { q.gone = true; S.debris.splice(S.debris.indexOf(q), 1); S.world.destroyBody(q.body); return []; }
        q.body.setAngularVelocity(w0); q.body.setAngularDamping(0.2); q.body.setLinearDamping(1.6); q.foShape = 'disc'; q.noHit = R; q.noHitT = S.t + 0.4; q.cd = {};
        return [q];
      },
      tick(S, R) { // the loose disc bites while it still spins
        for (const pc of R.fo.pieces) { if (pc.foShape !== 'disc') continue; const sb = pc.body, w = Math.abs(sb.getAngularVelocity()); if (w < 15) continue; const sf = Math.min(1, w / 100);
          for (let ce = sb.getContactList(); ce; ce = ce.next) { const c = ce.contact; if (!c.isTouching()) continue;
            const fo = c.getFixtureA().getBody() === sb ? c.getFixtureB() : c.getFixtureA(), u = fo.getUserData() || {}; if (!u.part || !u.part.attached || !u.part.robot.alive) continue;
            const wm = c.getWorldManifold(null); if (!wm || !wm.points.length) continue; const cp = wm.points[0], T = u.part.robot, lp = u.part.body.getLocalPoint(cp);
            hit(S, u.part, this.bite * DT * sf, { src: T === R ? null : R, cause: 'loosesaw', lp: [lp.x, lp.y], blp: u.part.body === T.body ? [lp.x, lp.y] : null, x: cp.x, y: cp.y, ignoreThr: true, pen: 0.5 });
            sb.applyAngularImpulse(-Math.sign(sb.getAngularVelocity()) * 0.004, true); foEv(R, T === R ? 'biteOwnS' : 'biteOtherS', DT);
            if (S.step % 4 === 0) S.fx.push({ type: 'spark', x: cp.x, y: cp.y, power: 10 }); } }
      } },
    // SCYTHE: the curved blade snaps off the end of its arm. A bare steel pole is left: it can't cut any more, so it stops wiping to
    // and fro and swats instead: it waits until a robot is in reach, then one hard swing that knocks it away spinning. The blade lies
    // on the floor.
    Scythe: { weapon: 'sweeper', label: 'Scythe blade', pool: 125, warn: 0.6, swat: 70, spinImp: 22, cool: 1.0, dmg: 15, // (T71c: the torn end of the pole rakes: 15 a swat, was 5; cool 1.0, was 1.3)
      feed: (R, q, h) => h.inner ? 0 : q === R.sweep ? 1 : 0,
      dealt: (R, d, cause) => cause === 'sweeper' ? 0.2 : 0, // cutting hard steel chips the blade
      watch: R => R.sweep,
      bend(S, R) { const q = R.sweep; if (!q || !q.attached) return; q.foChip = 1; const p = q.body.getWorldPoint(V(0.5, 0)); callout(S, 'BLADE CRACKS!', p.x, p.y, false); say(S, `${R.name}: a crack runs across the scythe blade`, R.id); },
      pop(S, R, h, floor) {
        const q = R.sweep; if (!q || !q.attached) return [];
        let pc = null;
        if (floor) { const wp = q.body.getWorldPoint(V(0.5, 0)), lp = R.body.getLocalPoint(wp), tv = q.body.getLinearVelocityFromWorldPoint(wp), rv = R.body.getLinearVelocityFromWorldPoint(wp);
          pc = spawnLoose(S, R, 'Scythe blade', [[-0.14, -0.075], [0.1, -0.06], [0.16, -0.01], [0.13, 0.03], [-0.14, 0.02]], [lp.x, lp.y], 3, [(tv.x - rv.x) * 0.3, (tv.y - rv.y) * 0.3]);
          if (pc) { pc.body.setTransform(wp, q.body.getAngle()); pc.noHit = R; pc.noHitT = S.t + 0.5; pc.foShape = 'scythe'; } }
        const pole = [[0, -0.03], [0.37, -0.034], [0.4, 0], [0.37, 0.034], [0, 0.03]];
        q.mass = 4; q.sharp = 0.5; q.vBase = null; q.kinks = []; q.kinkSum = 0; q.state = ''; q.bends = null; wRefit(R, q, pole); q.dents = []; q.cracks = []; q.grooves = []; wRebuild(q); q.label = 'Bare pole'; q.bare = true; q.foChip = 0;
        q.hp = Math.max(q.hp, q.maxHp * 0.4); R.foBat = true; R.swingT = 0;
        return pc ? [pc] : [];
      } },
    // SNAPJAW: the cover over its hydraulic ram pops off and the hose under it splits. The jaws lose pressure: they can't hold a
    // robot any more, so Snapjaw chomps (a short bite, let go, bite again) instead of grabbing and dragging it to a wall. The split
    // hose spits oil out between the jaws when they bite (a small puddle, at most one every 2 s): the robot in front of it slides in it
    // (and Snapjaw too when it drives over it). The cover lies on the floor.
    Snapjaw: { weapon: 'crusher', label: 'Ram cover', pool: 110, warn: 0.6, hold: 0.45, cool: 0.35, crushK: 0.7, drip: 2, oilR: 0.25, oilT: 5,
      feed: (R, q, h) => h.inner ? (q === R.wmotor ? 1 : 0) : h.top ? 1.2 : q === R.tool ? 0.5 : q.kind === 'chassis' ? (h.blp && h.blp[0] > 0 ? 0.5 : 0.2) : q.kind === 'armour' ? 0.2 : 0,
      bend(S, R) { const p = R.body.getWorldPoint(V(0.2 * R.hl, 0)); callout(S, 'HOSE BULGES!', p.x, p.y, false); say(S, `${R.name}: the cover over its hydraulic ram is coming loose`, R.id); R.foTilt = 1; },
      pop(S, R, h, floor) {
        let pc = null;
        if (floor) { const a = S.rng() * TAU; pc = spawnLoose(S, R, 'Ram cover', [[-0.15, -0.11], [0.13, -0.11], [0.16, -0.07], [0.16, 0.07], [0.13, 0.11], [-0.15, 0.11]], [0.15 * R.hl, 0], 2.5, [Math.cos(a) * 3, Math.sin(a) * 3]);
          if (pc) { pc.noHit = R; pc.noHitT = S.t + 0.6; pc.foShape = 'cover'; pc.body.setLinearDamping(2.5); } }
        if (R.grab) { if (R.grab.joint) S.world.destroyJoint(R.grab.joint); R.grab = null; R.cool = 0.5; }
        R.foLeak = true; R.foDrip = S.t + 1; R.foTilt = 0;
        return pc ? [pc] : [];
      },
      tick(S, R) {
        if (!R.foLeak || !R.alive || !R.fo.off) return;
        if (R.grab && S.t >= R.foDrip && R.airborne <= 0) { R.foDrip = S.t + this.drip; const p = R.body.getWorldPoint(V(R.hl + 0.1, 0)); S.oils.push({ x: p.x, y: p.y, r: this.oilR, life: this.oilT, owner: R, fo: true }); foEv(R, 'drips'); }
        for (const Q of S.robots) if (Q.alive && Q.airborne <= 0) { const qp = Q.body.getPosition(); if (S.oils.some(o => o.owner === R && o.fo && Math.hypot(qp.x - o.x, qp.y - o.y) < o.r + 0.1)) foEv(R, Q === R ? 'oilOwnS' : 'oilOtherS', DT); }
      } },
    // THUMPER: the axe head flies off the handle and bites into the floor (it barely moves: a spike to drive round). The broken handle
    // is a jagged steel tube: Thumper stabs with it, quick and short (about three stabs for one axe blow), small hits that go through
    // armour, instead of one big slow chop.
    Thumper: { weapon: 'hammer', label: 'Axe head', pool: 95, warn: 0.6, dmg: 10, swingT: 0.12, coolT: 0.35, recT: 0.25, reach: 0.2,
      feed: (R, q, h) => h.inner ? (q === R.arm ? 1 : 0) : h.top ? 0.5 : q.kind === 'chassis' ? 0.1 : 0,
      dealt: (R, d, cause) => cause === 'hammer' ? 0.3 : 0, // every blow on hard metal loosens the head on its handle
      bend(S, R) { R.foLoose = 1; const p = R.body.getWorldPoint(V(R.hl * 0.3, 0)); callout(S, 'HEAD LOOSE!', p.x, p.y, false); say(S, `${R.name}: the axe head wobbles on its handle`, R.id); },
      pop(S, R, h, floor) {
        let pc = null;
        const s = R.swing > 0 ? 1 - R.swing / 0.2 : R.recover > 0 ? R.recover / 0.6 : 0, hx = -0.12 + (R.hl + 0.44) * s;
        if (floor) { const a = S.rng() * TAU; pc = spawnLoose(S, R, 'Axe head', [[-0.05, -0.16], [0.06, -0.12], [0.07, 0], [0.06, 0.12], [-0.05, 0.16]], [hx, 0], 5, [Math.cos(a) * 3 + R.body.getWorldVector(V(1, 0)).x * 2, Math.sin(a) * 3 + R.body.getWorldVector(V(1, 0)).y * 2]);
          if (pc) { pc.noHit = R; pc.noHitT = S.t + 0.6; pc.foShape = 'axehead'; pc.body.setLinearDamping(7); pc.body.setAngularDamping(8); } }
        R.foJab = true; R.foLoose = 0; R.swing = 0; R.recover = floor ? this.recT : 0;
        return pc ? [pc] : [];
      } },
    // WRECKER: the chain snaps and the spiked ball flies off: it rolls on across the floor (a heavy ball that hardly slows down, a
    // moving obstacle for both). A short end of broken chain is left on the arm: it still spins, and when it whips into a robot it
    // wraps round it (LASSOED!), drags it round for 0.8 s and flings it away.
    Wrecker: { weapon: 'flail', label: 'Flail ball', pool: 110, warn: 0.6, wrapT: 0.8, wrapCd: 2.2, fling: 40, flingDmg: 10, // (T71c: the fling hurts: 10)
      feed: (R, q, h) => h.inner ? 0 : q === R.ball && q.key === 'ball' ? 1 : 0,
      dealt: (R, d, cause) => cause === 'flail' ? 0.18 : 0, // every hit strains the chain
      watch: R => R.ball && R.ball.key === 'ball' ? R.ball : null,
      bend(S, R) { R.foLink = 1; const p = R.ball.body.getPosition(); callout(S, 'LINK STRETCHED!', p.x, p.y, false); say(S, `${R.name}: a link of the flail chain is pulling open`, R.id); },
      pop(S, R, h, floor) {
        const q = R.ball; if (!q || !q.attached || q.key !== 'ball' || !R.flailArm) return [];
        const out = [], arm = R.flailArm, v = q.body.getLinearVelocity();
        detach(S, q, [v.x * 0.15, v.y * 0.15]); q.hp = Math.max(1, q.hp);
        if (floor) { q.body.setLinearDamping(0.35); q.body.setAngularDamping(0.3); q.fx.setRestitution(0.55); q.foShape = 'ball'; q.noHit = R; q.noHitT = S.t + 0.5; q.label = 'Flail ball'; out.push(q); }
        else { q.gone = true; S.debris.splice(S.debris.indexOf(q), 1); S.world.destroyBody(q.body); }
        const tip = arm.getWorldPoint(V(0.4, 0)), d = arm.getWorldVector(V(1, 0)), cp = V(tip.x + d.x * 0.22, tip.y + d.y * 0.22);
        const cb = S.world.createBody({ type: 'dynamic', position: cp, bullet: true, linearDamping: 0.3, angularDamping: 0.3 });
        cb.setLinearVelocity(arm.getLinearVelocityFromWorldPoint(cp));
        const hx = []; for (let k = 0; k < 6; k++) hx.push([Math.cos(k / 6 * TAU) * 0.05, Math.sin(k / 6 * TAU) * 0.05]);
        const ce = foPart(S, R, 'chainend', 'Chain end', 'weapon', hx, { mass: 1.5, hp: 110, sharp: 0.9, tough: 0.3, rest: 0.2, body: cb, z: 2 });
        ce.sep = true; ce.home = hx.map(p => [p[0] + R.hl + 0.25, p[1]]);
        R.rope = S.world.createJoint(pl.DistanceJoint({ frequencyHz: 0, dampingRatio: 0 }, arm, cb, tip, cp)); ce.joint = R.rope; ce.jname = 'rope';
        R.ball = ce; R.foChain = true; R.foLink = 0;
        return out;
      },
      tick(S, R) { // the broken chain end wraps round whatever it whips into
        if (!R.foChain) return; const ce = R.ball, W = R.foWrap;
        if (W) { W.t -= DT;
          if (W.t <= 0 || !R.alive || !W.T.alive || !ce.attached) { if (W.j) S.world.destroyJoint(W.j); R.foWrap = null; R.foWrapCd = S.t + this.wrapCd;
            if (R.alive && W.T.alive && R.flailArm) { const a = R.flailArm.getAngle(), sg = Math.sign(R.flailArm.getAngularVelocity() - R.body.getAngularVelocity()) || 1, m = clamp(R.body.getMass() / W.T.body.getMass(), 0.6, 1.4), k = this.fling * m * ARC.knock;
              knock(W.T, -Math.sin(a) * sg * k, Math.cos(a) * sg * k); const tp = W.T.body.getPosition(); callout(S, 'FLUNG!', tp.x, tp.y, true); foEv(R, 'fling');
              hit(S, W.T.chassis, this.flingDmg * m, { src: R, cause: 'lasso', x: tp.x, y: tp.y, lp: [0, 0], blp: [0, 0], pen: 1.1 }); } // (T71c: the chain end bites as it rips loose)
          }
          return; }
        if (!R.alive || !ce || !ce.attached || S.t < (R.foWrapCd || 0) || R.bladeW < 7) return;
        for (let c0 = ce.body.getContactList(); c0; c0 = c0.next) { const c = c0.contact; if (!c.isTouching()) continue;
          const fo = c.getFixtureA().getBody() === ce.body ? c.getFixtureB() : c.getFixtureA(), u = fo.getUserData() || {}; if (!u.part || !u.part.attached || u.part.robot === R || !u.part.robot.alive) continue;
          const wm = c.getWorldManifold(null); if (!wm || !wm.points.length) continue; const cp = wm.points[0], T = u.part.robot;
          const j = S.world.createJoint(pl.RopeJoint({ maxLength: 0.06, collideConnected: false }, ce.body, T.body, ce.body.getPosition(), cp));
          R.foWrap = { T, j, t: this.wrapT }; callout(S, 'LASSOED!', cp.x, cp.y, true); say(S, `${R.name}'s broken chain wraps round ${T.name}`, R.id); foEv(R, 'lasso'); return; }
      } },
    // ---- batch B of all robots (T71b, 28 Nov): Corkscrew, Mauler, Thwacker, Vertigo, Angler, Pincher. Each its own kind of piece, lost its
    // own way, a new inside, and a different way to fight without it (and a back-up that still wins). Hooks: R.foSmooth, R.foWhip, R.foSting,
    // R.foTilt, R.foTrawl, R.foSlap; never set with the switch off.
    // CORKSCREW: the screw thread (the spiral flighting round the auger) strips off and lies on the floor as a coil of steel ribbon. A smooth
    // hex bar with a chisel point is left: it can't screw itself in and anchor any more. It pins robots against the wall instead and rubs
    // them with the bare spinning bar: the part it rubs gets hot (it glows, then burns).
    Corkscrew: { weapon: 'corkscrew', label: 'Screw thread', pool: 125, warn: 0.6, heatK: 32,
      feed: (R, q, h) => h.inner ? 0 : q === R.auger ? 1 : q.kind === 'chassis' && h.blp && h.blp[0] > 0.5 * R.hl ? 0.3 : 0,
      dealt: (R, d, cause) => cause === 'auger' ? 0.1 : 0, // drilling wears the thread
      watch: R => R.auger,
      bend(S, R) { R.foFray = 1; const p = R.auger.body.getPosition(); callout(S, 'THREAD TEARS!', p.x, p.y, false); say(S, `${R.name}: the screw thread on its drill is tearing loose`, R.id); },
      pop(S, R, h, floor) {
        const q = R.auger; if (!q || !q.attached) return [];
        if (R.grab) { S.world.destroyJoint(R.grab.joint); R.grab = null; } const st = R.l4; st.mode = 'clear'; st.t = 0.6; st.busy = false; st.bite = 0; st.depth = 0;
        let pc = null;
        if (floor) { const wp = q.body.getWorldPoint(V(0.12, 0)), lp = R.body.getLocalPoint(wp), sd = S.rng() < 0.5 ? -1 : 1, s2 = R.body.getWorldVector(V(0.3, sd));
          pc = spawnLoose(S, R, 'Screw thread', [[-0.26, -0.05], [0.26, -0.05], [0.28, 0], [0.26, 0.05], [-0.26, 0.05], [-0.28, 0]], [lp.x, lp.y], 2.4, [s2.x * 4, s2.y * 4]);
          if (pc) { pc.body.setTransform(wp, q.body.getAngle() + sd * 0.5); pc.noHit = R; pc.noHitT = S.t + 0.6; pc.foShape = 'thread'; pc.body.setLinearDamping(2.5); } }
        const bar = [[-0.1, -0.055], [0.26, -0.05], [0.34, 0], [0.26, 0.05], [-0.1, 0.055]];
        q.vBase = null; q.kinks = []; q.kinkSum = 0; q.state = ''; q.bends = null; wRefit(R, q, bar); q.dents = []; q.cracks = []; q.grooves = []; wRebuild(q);
        q.label = 'Smooth drill bar'; q.sharp = 0.6; q.home = bar.map(v => [v[0] + R.hl + 0.04, v[1]]); R.foSmooth = true; R.foFray = 0;
        return pc ? [pc] : [];
      } },
    // MAULER: the spiked shell round its flail ball cracks in two. Inside the ball was a coil of light whip chain with a small steel tip: it
    // uncoils, twice as long as the old chain. Mauler hangs back at whip range and lashes (CRACK!): quick stinging hits, hardly any knock,
    // instead of closing in to smash. The two spiked half shells lie on the floor spikes up: a wheel or track that rolls over one is punctured.
    Mauler: { weapon: 'flail', label: 'Spiked shell', pool: 100, warn: 0.6, whipL: 0.85, crack: 14, crackCd: 0.3, crackV: 6, prick: 3, prickCd: 1.5,
      feed: (R, q, h) => h.inner ? 0 : q === R.ball && q.key === 'ball' ? 1 : 0,
      dealt: (R, d, cause) => cause === 'flail' ? 0.15 : 0, // every smash cracks the shell a bit more
      watch: R => R.ball && R.ball.key === 'ball' ? R.ball : null,
      bend(S, R) { R.foShellCrack = 1; const p = R.ball.body.getPosition(); callout(S, 'SHELL CRACKS!', p.x, p.y, false); say(S, `${R.name}: the spiked shell on its flail ball is cracking`, R.id); },
      pop(S, R, h, floor) {
        const q = R.ball; if (!q || !q.attached || q.key !== 'ball' || !R.flailArm) return [];
        const out = [], arm = R.flailArm, bp = q.body.getPosition(), v = q.body.getLinearVelocity(), br = 0.11 * (R.ballK || 1);
        detach(S, q, [0, 0]); q.gone = true; S.debris.splice(S.debris.indexOf(q), 1); S.world.destroyBody(q.body); // the ball's shell is gone; its core unspools
        if (floor) for (const sg of [-1, 1]) { const vs = []; for (let k = 0; k <= 6; k++) { const a = sg * (k / 6) * Math.PI; vs.push([Math.cos(a) * br, Math.sin(a) * br]); }
          const lp = R.body.getLocalPoint(bp), pc = spawnLoose(S, R, 'Spiked half shell', sg < 0 ? vs.reverse() : vs, [lp.x, lp.y + sg * 0.03], 1.6, [v.x * 0.3 + sg * 1.5, v.y * 0.3 + sg * 1.5]);
          if (pc) { pc.noHit = R; pc.noHitT = S.t + 0.6; pc.foShape = 'halfshell'; pc.body.setLinearDamping(3); pc.body.setAngularDamping(3); pc.cd = {}; out.push(pc); } }
        const tip = arm.getWorldPoint(V(0.4, 0)), d = arm.getWorldVector(V(1, 0)), L = this.whipL, cp = V(tip.x + d.x * L, tip.y + d.y * L);
        const cb = S.world.createBody({ type: 'dynamic', position: cp, bullet: true, linearDamping: 0.3, angularDamping: 0.3 });
        cb.setLinearVelocity(arm.getLinearVelocityFromWorldPoint(cp));
        const tv = [[-0.05, -0.025], [0.04, -0.03], [0.07, 0], [0.04, 0.03], [-0.05, 0.025]];
        const wt = foPart(S, R, 'whip', 'Whip tip', 'weapon', tv, { mass: 2, hp: 120, sharp: 1.5, tough: 0.3, rest: 0.2, body: cb, z: 2 });
        wt.sep = true; wt.home = tv.map(p => [p[0] + R.hl + 0.5, p[1]]);
        R.rope = S.world.createJoint(pl.DistanceJoint({ frequencyHz: 0, dampingRatio: 0 }, arm, cb, tip, cp)); wt.joint = R.rope; wt.jname = 'rope';
        R.ball = wt; R.foWhip = true; R.foShellCrack = 0; R.foCrackT = 0;
        return out;
      },
      touch(S, R, pc, q) { // a spiked half shell punctures the tyre or track that rolls onto it
        if (pc.foShape !== 'halfshell' || q.kind !== 'wheel') return; const Q = q.robot; if (!Q.alive || S.t < (pc.cd[Q.id] || 0)) return;
        pc.cd[Q.id] = S.t + this.prickCd; const wp = pc.body.getPosition(), lp = q.body.getLocalPoint(wp);
        hit(S, q, this.prick, { src: Q === R ? null : R, cause: 'caltrop', lp: [lp.x, lp.y], blp: q.body === Q.body ? [lp.x, lp.y] : null, x: wp.x, y: wp.y, ignoreThr: true, pen: 0.5 });
        S.fx.push({ type: 'spark', x: wp.x, y: wp.y, power: 8 }); callout(S, 'PUNCTURE!', wp.x, wp.y, false); foEv(R, 'prick'); foEv(R, Q === R ? 'prickOwn' : 'prickOther');
      },
      tick(S, R) { // the whip tip cracks: a fast tip that touches a robot stings it (a fixed small hit), at most every 0.3 s
        if (!R.foWhip || !R.alive) return; const wt = R.ball; if (!wt || !wt.attached || S.t < R.foCrackT || !weaponOk(R)) return;
        const v = wt.body.getLinearVelocity(), sp = Math.hypot(v.x, v.y); if (sp < this.crackV) return;
        for (let ce = wt.body.getContactList(); ce; ce = ce.next) { const c = ce.contact; if (!c.isTouching()) continue;
          const fo = c.getFixtureA().getBody() === wt.body ? c.getFixtureB() : c.getFixtureA(), u = fo.getUserData() || {}; if (!u.part || !u.part.attached || u.part.robot === R || !u.part.robot.alive) continue;
          const wm = c.getWorldManifold(null); if (!wm || !wm.points.length) continue; const cp = wm.points[0], T = u.part.robot, lp = u.part.body.getLocalPoint(cp);
          hit(S, u.part, this.crack * Math.min(1.3, sp / 10), { src: R, cause: 'whip', lp: [lp.x, lp.y], blp: u.part.body === T.body ? [lp.x, lp.y] : null, x: cp.x, y: cp.y, pen: 1.1 });
          R.foCrackT = S.t + this.crackCd; S.fx.push({ type: 'spark', x: cp.x, y: cp.y, power: 14 }); if (S.rng() < 0.3) callout(S, 'CRACK!', cp.x, cp.y, false); foEv(R, 'crack'); return; }
      } },
    // THWACKER: its whole tail drops off at the root, like a lizard's, and thrashes on the floor for a few seconds (it knocks into whatever
    // is near). Under the tail root was a short stiff stinger. Thwacker stops spinning: it turns its back and reverses into robots, stabbing
    // them with the stinger.
    Thwacker: { weapon: 'tail', label: 'Tail', pool: 35, warn: 0.6, thrashT: 5, wrig: 0.9,
      feed: (R, q, h) => h.inner ? 0 : R.tails && R.tails.includes(q) && q.key === 'tail' && !R.foSting ? (q.label === 'Tail root' ? 1.3 : 1) : q.kind === 'chassis' && h.blp && h.blp[0] < -0.5 * R.hl ? 0.5 : 0,
      dealt: (R, d, cause) => cause === 'tail' ? 0.1 : 0, // every thwack wrenches the root
      watch: R => R.tails && !R.foSting ? R.tails[0] : null,
      bend(S, R) { R.foRoot = 1; const p = R.body.getWorldPoint(V(-R.hl, 0)); callout(S, 'TAIL CRACKS!', p.x, p.y, false); say(S, `${R.name}: its tail is cracking at the root`, R.id); },
      pop(S, R, h, floor) {
        const segs = (R.tails || []).filter(q => q.attached); const out = [], hl = R.hl;
        if (segs.length && segs[0].joint) { S.world.destroyJoint(segs[0].joint); segs[0].joint = null; }
        for (const q of segs) { q.attached = false;
          if (!floor) { q.gone = true; S.world.destroyBody(q.body); continue; }
          for (let f = q.body.getFixtureList(); f; f = f.getNext()) f.setFilterData({ groupIndex: 0, categoryBits: 1, maskBits: 0xffff });
          q.body.setLinearDamping(1.2); q.body.setAngularDamping(1.0); q.noHit = R; q.noHitT = S.t + 0.8; q.foShape = 'tailseg'; S.debris.push(q); out.push(q); }
        const sv = [[-hl + 0.01, -0.06], [-hl - 0.2, -0.022], [-hl - 0.27, 0], [-hl - 0.2, 0.022], [-hl + 0.01, 0.06]];
        const sg = foPart(S, R, 'tail', 'Stinger', 'weapon', sv, { mass: 2, hp: 110, sharp: 0.45, tough: 0.3, rest: 0.2, friction: 0.3, body: R.body, z: 2 });
        sg.stinger = true; R.tails = [sg]; R.foSting = true; R.foRoot = 0; R.foThrash = floor ? S.t + this.thrashT : 0;
        if (floor) { const p = R.body.getWorldPoint(V(-hl - 0.3, 0)); callout(S, 'TAIL DROPPED!', p.x, p.y, true); }
        return out;
      },
      tick(S, R) { // the dropped tail thrashes for a few seconds
        if (!R.foThrash || S.t > R.foThrash) return;
        const k0 = (R.foThrash - S.t) / this.thrashT; let n = 0;
        for (const q of R.fo.pieces) if (q.foShape === 'tailseg' && !q.gone) { q.body.applyAngularImpulse(Math.sin(S.t * 13 + n * 2.1) * this.wrig * k0 * q.body.getMass() * 0.05, true); n++; }
        foEv(R, 'thrashS', DT);
      } },
    // VERTIGO: one of the two forks that hold its disc's axle snaps off. The disc tips over on its axle: from above you now see its face.
    // The tilted disc throws robots sideways, spinning them (and Vertigo the other way), instead of high into the air.
    Vertigo: { weapon: 'vdisc', label: 'Disc fork', pool: 170, warn: 0.6, side: 1.0, fwd: 0.35, spin: 55,
      feed: (R, q, h) => h.inner ? (q === R.wmotor ? 0.6 : 0) : q === R.tool ? 1 : q.kind === 'chassis' && h.blp && h.blp[0] > 0.5 * R.hl ? 0.5 : h.top ? 0.4 : 0,
      dealt: (R, d, cause) => cause === 'vdisc' ? 0.12 : 0, // every big kick wrenches the axle in its forks
      bend(S, R) { R.foCrack = 1; const p = R.body.getWorldPoint(V(R.hl + 0.05, 0)); callout(S, 'FORK BENDS!', p.x, p.y, false); say(S, `${R.name}: a fork holding its disc is bending`, R.id); },
      pop(S, R, h, floor) {
        const sd = h.blp && Math.abs(h.blp[1]) > 0.01 ? Math.sign(h.blp[1]) : S.rng() < 0.5 ? -1 : 1; let pc = null;
        if (floor) { const o = R.body.getWorldVector(V(0.6, sd)); pc = spawnLoose(S, R, 'Disc fork', [[-0.09, -0.025], [0.07, -0.025], [0.1, 0], [0.07, 0.03], [-0.09, 0.03]], [R.hl + 0.04, sd * 0.07], 1.2, [o.x * 3, o.y * 3]);
          if (pc) { pc.noHit = R; pc.noHitT = S.t + 0.5; pc.foShape = 'fork'; } }
        const q = R.tool; if (q && q.attached) { const hl = R.hl, vs = []; for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; vs.push([hl + 0.16 + Math.cos(a) * 0.17, Math.sin(a) * 0.095]); }
          q.vBase = null; q.kinks = []; q.kinkSum = 0; q.bends = null; wRefit(R, q, vs); q.dents = []; q.cracks = []; q.grooves = []; wRebuild(q); q.home = vs.map(v => v.slice()); q.label = 'Tilted disc'; }
        R.foThrow = -sd; R.foCrack = 2; // it tips away from the broken fork, and throws robots that way
        return pc ? [pc] : [];
      } },
    // ANGLER: the spool of its fishing reel (on its back, next to the hook arm) flies off and rolls away. Left: the bare reel, its gears and
    // a broken ratchet pawl. It still gaffs, but it can't reel in: it turns and drives off, trawling the hooked robot behind it along the
    // floor (scraping it) until the hook tears out.
    Angler: { weapon: 'angler', label: 'Reel spool', pool: 55, warn: 0.6, scrape: 5, holdT: 2.6,
      feed: (R, q, h) => h.inner ? (q === R.winch ? 1 : 0) : h.top ? 0.8 : q.kind === 'chassis' ? (h.blp && h.blp[0] < 0 && h.blp[1] < 0 ? 0.8 : 0.25) : (R.arms && R.arms.includes(q)) ? 0.4 : 0,
      dealt: (R, d, cause) => cause === 'angler' ? 0.2 : 0, // reeling a robot in strains the reel
      bend(S, R) { R.foCrack = 1; const p = R.body.getWorldPoint(V(-0.3 * R.hl, -0.35 * R.hw)); callout(S, 'REEL SLIPS!', p.x, p.y, false); say(S, `${R.name}: its reel is slipping`, R.id); },
      pop(S, R, h, floor) {
        let pc = null;
        if (floor) { const vs = []; for (let k = 0; k < 10; k++) vs.push([Math.cos(k / 10 * TAU) * 0.12, Math.sin(k / 10 * TAU) * 0.12]); const o = R.body.getWorldVector(V(-0.6, -1));
          pc = spawnLoose(S, R, 'Reel spool', vs, [-0.3 * R.hl, -0.35 * R.hw], 2.2, [o.x * 3.5, o.y * 3.5]);
          if (pc) { pc.noHit = R; pc.noHitT = S.t + 0.6; pc.foShape = 'spool'; pc.body.setLinearDamping(0.6); pc.body.setAngularDamping(0.4); pc.body.setAngularVelocity(18); } }
        R.foTrawl = true; R.foCrack = 2;
        return pc ? [pc] : [];
      } },
    // PINCHER: the two timing gears on its nose make both arms close together; one shatters. The arms are out of step: they can't squeeze
    // a robot together any more, so they slap one after the other (left, right, left: SLAP!), batting it between them, instead of clamping
    // and dragging it. Half of the broken gear lies on the floor.
    Pincher: { weapon: 'clapper', label: 'Timing gear', pool: 150, warn: 0.6, slap: 4, slapT: 0.22, slapCd: 0.45, bat: 55,
      feed: (R, q, h) => h.inner ? (q === R.wmotor ? 0.8 : 0) : R.claps && R.claps.includes(q) ? 0.6 : q.kind === 'chassis' || q.ext ? (h.blp && h.blp[0] > 0.4 * R.hl ? 0.8 : h.top ? 0.6 : 0.1) : 0,
      dealt: (R, d, cause) => cause === 'clapper' ? 0.25 : 0, // squeezing strains the gears
      bend(S, R) { R.foCrack = 1; const p = R.body.getWorldPoint(V(R.hl - 0.1, 0)); callout(S, 'GEARS GRIND!', p.x, p.y, false); say(S, `${R.name}: the timing gears on its nose are slipping`, R.id); },
      pop(S, R, h, floor) {
        let pc = null; const sd = S.rng() < 0.5 ? -1 : 1;
        if (floor) { const vs = []; for (let k = 0; k <= 6; k++) { const a = -Math.PI / 2 + k / 6 * Math.PI; vs.push([Math.cos(a) * 0.1, Math.sin(a) * 0.1]); } const o = R.body.getWorldVector(V(1, sd * 0.6));
          pc = spawnLoose(S, R, 'Half gear', vs, [R.hl - 0.1, sd * 0.09], 1.4, [o.x * 3, o.y * 3]);
          if (pc) { pc.noHit = R; pc.noHitT = S.t + 0.5; pc.foShape = 'gear'; } }
        R.clampT = 0; R.clapCd = 0.4; R.foSlap = { side: -1, t: 0, cd: 0.4, hit: false }; R.foGearSide = sd; R.foCrack = 2;
        return pc ? [pc] : [];
      } },
    // ---- batch C of all robots (T71c, 28 Nov): Yoyo, Gaucho, Slingshot, Orbiter, Rotisserie, Trebuchet: the last six. Each its own kind of
    // piece, lost its own way, a new inside, and a different way to fight without it. Hooks: R.foFree, R.foFlick, R.foZip, R.foSpin, R.foTrail,
    // R.foBarrow; never set with the switch off.
    // YOYO: the round cover on top of its winch pops off, and with it the brake that held the cable on the drum. The bare drum is left, the
    // cable hanging off it in slack loops: it can't reel the saw back in. So Yoyo lets go: it spins the saw up on its nose and throws it free
    // (LET FLY!), a flying saw that bites what it hits, then drives over to pick it up and spin it up again.
    Yoyo: { weapon: 'yoyo', label: 'Winch cover', pool: 70, warn: 0.6, damp: 3, throwK: 1.15, grab: 0.6,
      feed: (R, q, h) => h.inner ? (q === R.spool ? 1 : 0) : h.top ? 1.3 : q.kind === 'chassis' ? (h.blp && h.blp[0] > -0.3 * R.hl && h.blp[0] < 0.5 * R.hl ? 0.5 : 0.2) : 0,
      dealt: (R, d, cause) => cause === 'yoyo' ? 0.1 : 0, // every bite jerks the cable on the drum
      bend(S, R) { R.foCrack = 1; const p = R.body.getWorldPoint(V(R.spool.lp[0], R.spool.lp[1])); callout(S, 'COVER RATTLES!', p.x, p.y, false); say(S, `${R.name}: the cover on its winch is coming loose`, R.id); },
      pop(S, R, h, floor) {
        let pc = null;
        if (floor) { const vs = []; for (let k = 0; k < 10; k++) vs.push([Math.cos(k / 10 * TAU) * 0.15, Math.sin(k / 10 * TAU) * 0.15]); const a = S.rng() * TAU;
          pc = spawnLoose(S, R, 'Winch cover', vs, [R.spool.lp[0], R.spool.lp[1]], 1.8, [Math.cos(a) * 3.5, Math.sin(a) * 3.5]);
          if (pc) { pc.noHit = R; pc.noHitT = S.t + 0.6; pc.foShape = 'lid'; pc.body.setLinearDamping(2); pc.body.setAngularDamping(1); pc.body.setAngularVelocity(12); } }
        const st = R.l4, q = R.yo; R.foFree = true; R.foCrack = 2;
        if (st.rope) { S.world.destroyJoint(st.rope); st.rope = null; } // the cable runs off the drum: a disc out on it is loose now
        if ((st.mode === 'out' || st.mode === 'reel') && q && !q.gone) { st.mode = 'loose'; q.attached = false; q.body.setLinearDamping(this.damp); if (!S.debris.includes(q)) S.debris.push(q); }
        return pc ? [pc] : [];
      } },
    // GAUCHO: the bola launcher turret on its back is knocked off its ring (the loaded bola still in it). Under it: the turret ring, the open
    // magazine of spare bolas and the torn feed. Without the turret it can't aim or throw far: it flicks bolas from the open magazine straight
    // off its nose, slower and only at short range, so it has to face the robot from close in (no more circling at range and leading its
    // throws). The nose saw still goes in once a robot is tied up. The turret lies on the floor.
    Gaucho: { weapon: 'bola', label: 'Launcher turret', pool: 55, warn: 0.6, reach: 3.2, vK: 0.75,
      feed: (R, q, h) => h.inner ? (q === R.launcher ? 1 : 0) : h.top ? 1.3 : q.kind === 'chassis' || q.ext ? (h.blp && Math.abs(h.blp[0] + 0.1 * R.hl) < 0.35 * R.hl ? 0.6 : 0.2) : 0,
      bend(S, R) { R.foTilt = 1; const p = R.body.getWorldPoint(V(R.launcher.lp[0], R.launcher.lp[1])); callout(S, 'TURRET JAMS!', p.x, p.y, false); say(S, `${R.name}: its bola turret is knocked off true`, R.id); },
      pop(S, R, h, floor) {
        let pc = null;
        if (floor) { const a = S.rng() * TAU; pc = spawnLoose(S, R, 'Launcher turret', [[-0.12, -0.09], [0.02, -0.12], [0.3, -0.06], [0.3, 0.06], [0.02, 0.12], [-0.12, 0.09]], [R.launcher.lp[0], R.launcher.lp[1]], 3, [Math.cos(a) * 3, Math.sin(a) * 3]);
          if (pc) { pc.noHit = R; pc.noHitT = S.t + 0.6; pc.foShape = 'turret'; pc.body.setLinearDamping(2.5); pc.body.setAngularDamping(2.5); pc.body.setTransform(pc.body.getPosition(), R.bolaA || R.body.getAngle()); } }
        R.foFlick = true; R.foTilt = 0;
        return pc ? [pc] : [];
      } },
    // SLINGSHOT: the heavy red bungee snaps off its drum. The steel cable and the winch are still there, but nothing stores the energy any more.
    // So it doesn't spike itself down and wait: as soon as the grapnel bites into the wall it winches itself straight down the cable (ZIP!),
    // spiked prow first, and keeps winching once it hits, pinning the robot on its spikes against the wall for a moment. More often, softer.
    // The snapped bungee lies on the floor.
    Slingshot: { weapon: 'anchor', label: 'Bungee', pool: 60, warn: 0.6, pull: 300, zipT: 2.0, pin: 0, pinT: 0.6, cool: 3.5,
      feed: (R, q, h) => h.inner ? (q === R.winch ? 1 : 0) : h.top ? 1.2 : q.kind === 'chassis' ? (h.blp && h.blp[0] < 0 ? 0.6 : 0.25) : 0,
      dealt: (R, d, cause) => cause === 'prow' ? 0.15 : 0, // every fling yanks the bungee
      bend(S, R) { R.foFray = 1; const p = R.body.getWorldPoint(V(R.winch.lp[0], 0)); callout(S, 'BUNGEE FRAYS!', p.x, p.y, false); say(S, `${R.name}: its bungee is fraying`, R.id); },
      pop(S, R, h, floor) {
        if (R.l4.mode !== 'free') L4W.anchor.cut(S, R, '', false);
        let pc = null;
        if (floor) { const vs = [[-0.42, -0.03], [0.42, -0.03], [0.44, 0], [0.42, 0.03], [-0.42, 0.03], [-0.44, 0]], a = S.rng() * TAU;
          pc = spawnLoose(S, R, 'Bungee', vs, [R.winch.lp[0], 0], 1.4, [Math.cos(a) * 4, Math.sin(a) * 4]);
          if (pc) { pc.noHit = R; pc.noHitT = S.t + 0.8; pc.foShape = 'bungee'; pc.fx && pc.fx.setRestitution(0.8); pc.body.setLinearDamping(2.5); pc.body.setAngularDamping(3); pc.body.setAngularVelocity(9); } }
        R.foZip = true; R.foFray = 0;
        return pc ? [pc] : [];
      } },
    // ORBITER: the lock pin in the middle of its rotor (the cap with the hazard stripe) shears off. Without it the rotor can't lock any more:
    // the blades never dock in its flanks again (no side armour, no tucking in when a big spinner comes), and the booms jam half way out.
    // Orbiter becomes a full-time top: always spinning, a little slower, on short tethers. The cap lies on the floor; the bare hub shows the
    // broken lock teeth and a sparking slip ring.
    Orbiter: { weapon: 'orbiter', label: 'Rotor lock', pool: 140,   /* T81: 60 -> 140 */ warn: 0.6, ext: 0.3, spinK: 0.45, torqueK: 0.6,
      feed: (R, q, h) => h.inner ? (q === R.wmotor ? 0.8 : 0) : h.top ? 1.3 : R.discs && R.discs.includes(q) ? 0.35 : q.kind === 'chassis' || q.ext ? 0.25 : 0,   // (T78b: its rim lobes count as the chassis)
      dealt: (R, d, cause) => cause === 'orbdisc' ? 0.08 : 0, // every bite jars the rotor on its lock
      bend(S, R) { R.foCrack = 1; const p = R.body.getPosition(); callout(S, 'LOCK SLIPS!', p.x, p.y, false); say(S, `${R.name}: the lock pin in its rotor is slipping`, R.id); },
      pop(S, R, h, floor) {
        let pc = null;
        if (floor) { const vs = []; for (let k = 0; k < 10; k++) vs.push([Math.cos(k / 10 * TAU) * 0.1, Math.sin(k / 10 * TAU) * 0.1]); const a = S.rng() * TAU;
          pc = spawnLoose(S, R, 'Rotor lock', vs, [0, 0], 1.2, [Math.cos(a) * 4.5, Math.sin(a) * 4.5]);
          if (pc) { pc.noHit = R; pc.noHitT = S.t + 0.6; pc.foShape = 'hubcap'; pc.body.setLinearDamping(1.5); pc.body.setAngularDamping(0.8); pc.body.setAngularVelocity(20); } }
        R.foSpin = true; R.foCrack = 2;
        return pc ? [pc] : [];
      } },
    // ROTISSERIE: the twin fuel tanks on its back tear out of their cradle. No fuel reaches the nozzle: no more flames at the nose. But the torn
    // fuel line at its tail keeps dribbling burning fuel: Rotisserie leaves a trail of small fires behind it (they burn out after a few
    // seconds; they burn whoever drives through; Rotisserie itself is built for fire). It still grabs robots, and now it backs up, dragging them through its own fire.
    // The tanks lie on the floor.
    Rotisserie: { weapon: 'roaster', label: 'Fuel tanks', pool: 90, warn: 0.6, every: 0.3, r: 0.3, life: 6, burn: 18, heat: 10, back: 0.85, max: 20,
      feed: (R, q, h) => h.inner ? (q === R.nozzle ? 0.4 : 0) : h.top ? 1.2 : q.kind === 'chassis' || q.ext ? (h.blp && h.blp[0] < -0.25 * R.hl ? 1 : 0.25) : q.kind === 'armour' && /^Rear/.test(q.label) ? 0.8 : 0,   // (T78b: its horns and heels count as the chassis there)
      bend(S, R) { R.foTilt = 1; const p = R.body.getWorldPoint(V(-0.55 * R.hl, 0)); callout(S, 'TANK STRAP SNAPS!', p.x, p.y, false); say(S, `${R.name}: a strap on its fuel tanks snaps`, R.id); },
      pop(S, R, h, floor) {
        let pc = null;
        if (floor) { const a = S.rng() * TAU, o = R.body.getWorldVector(V(-1, 0));
          pc = spawnLoose(S, R, 'Fuel tanks', [[-0.14, -0.19], [0.14, -0.19], [0.14, 0.19], [-0.14, 0.19]], [-0.55 * R.hl, 0], 4, [o.x * 2.5 + Math.cos(a), o.y * 2.5 + Math.sin(a)]);
          if (pc) { pc.noHit = R; pc.noHitT = S.t + 0.6; pc.foShape = 'tanks'; pc.body.setLinearDamping(2.5); pc.body.setAngularDamping(2.5); } }
        R.foTrail = true; R.foFires = []; R.foDropT = S.t; R.foTilt = 0; R.flameOn = 0;
        return pc ? [pc] : [];
      },
      tick(S, R) { // the torn fuel line: a trail of small fires behind it
        if (!R.foTrail) return;
        const v = R.body.getLinearVelocity();
        if (R.alive && S.t >= R.foDropT && Math.hypot(v.x, v.y) > 0.35) { /* (it dribbles out at its tail whenever it moves: backing up with a robot in its pincers, its tail goes first over the new fire, then the robot) */ const p = R.body.getWorldPoint(V(-R.hl - 0.15, 0)); R.foDropT = S.t + this.every; R.foFires.push({ x: p.x, y: p.y, r: this.r, life: this.life, t0: S.t }); if (R.foFires.length > this.max) R.foFires.shift(); foEv(R, 'fires'); }
        for (const f of R.foFires) f.life -= DT; if (R.foFires.length && R.foFires[0].life <= 0) R.foFires = R.foFires.filter(f => f.life > 0);
        if (!R.foFires.length) return;
        for (const Q of S.robots) { if (!Q.alive || Q.airborne > 0) continue; const qp = Q.body.getPosition(), f = R.foFires.find(f2 => Q !== R && Math.hypot(qp.x - f2.x, qp.y - f2.y) < f2.r + 0.7 * Math.min(Q.hl, Q.hw)); // (Rotisserie itself is built for fire: its own trail doesn't hurt it)
          if (!f) continue; const k = Math.min(1, f.life / 1.0);
          hit(S, Q.chassis, this.burn * k * DT, { src: Q === R ? null : R, cause: 'fuelfire', ignoreThr: true, noPen: true }); Q.chassis.heat = (Q.chassis.heat || 0) + this.heat * k * DT;
          const inn = nearestInternal(Q, [0, 0]); if (inn) inn.heat += this.heat * 0.4 * k * DT; if (Q !== R) Q.lastHeater = R;
          foEv(R, Q === R ? 'fireOwnS' : 'fireOtherS', DT); }
      } },
    // TREBUCHET: its throwing arm snaps at the pivot (the outer half with the counterweight flies off). The scoops and the frame lock still
    // work: it scoops a robot up, but instead of hurling it over its back it runs with it like a wheelbarrow, straight into the nearest wall,
    // and dumps it there (DUMPED!). Left on its back: the jagged stump of the arm on its pivot and the gas ram that drove it.
    Trebuchet: { weapon: 'trebuchet', label: 'Throwing arm', pool: 110,   /* T81: 85 -> 110 */ warn: 0.6, carryT: 3.0, dmg0: 8, dmgV: 5, wallK: 1.6, shove: 55, throwWear: 12,
      feed: (R, q, h) => h.inner ? (q === R.tarm ? 1 : q === R.wmotor ? 0.5 : 0) : h.top ? 1.2 : q.kind === 'chassis' ? (h.blp && Math.abs(h.blp[0] + 0.1 * R.hl) < 0.4 * R.hl ? 0.4 : 0.15) : 0,
      bend(S, R) { R.foCrack = 1; const p = R.body.getWorldPoint(V(-0.1 * R.hl, 0)); callout(S, 'ARM CRACKS!', p.x, p.y, false); say(S, `${R.name}: its throwing arm is cracking at the pivot`, R.id); },
      pop(S, R, h, floor) {
        let pc = null;
        if (floor) { const a = S.rng() * TAU; pc = spawnLoose(S, R, 'Throwing arm', [[-0.24, -0.11], [-0.1, -0.11], [-0.1, -0.035], [0.32, -0.03], [0.34, 0], [0.32, 0.03], [-0.1, 0.035], [-0.1, 0.11], [-0.24, 0.11]], [-0.1 * R.hl, 0], 5, [Math.cos(a) * 3, Math.sin(a) * 3]);
          if (pc) { pc.noHit = R; pc.noHitT = S.t + 0.6; pc.foShape = 'tarm'; pc.body.setLinearDamping(2.5); pc.body.setAngularDamping(2.5); pc.body.setAngularVelocity((S.rng() - 0.5) * 10); } }
        R.foBarrow = true; R.foCrack = 2; R.armAnim = 0;
        return pc ? [pc] : [];
      } },
  };
  function foPart(S, R, key, label, kind, verts, o) { // T68: swap a new part in (its own body, on a joint the caller makes), as create() builds them
    const fx = o.body.createFixture({ shape: pl.Polygon(verts.map(q => V(q[0], q[1]))), density: o.mass / Math.abs(area(verts)), friction: o.friction == null ? 0.45 : o.friction, restitution: o.rest == null ? 0.15 : o.rest, filterGroupIndex: R.group });
    const hp = o.hp * (R.hpK0 || 1), part = { key, label, kind, verts, home: verts.map(q => q.slice()), outline: subdivide(verts), dents: [], scratches: [], fx, body: o.body, robot: R, attached: true, hp, maxHp: hp, heat: 0, thr: 0, sharp: o.sharp == null ? 0.35 : o.sharp, tough: o.tough || 1, mass: o.mass, state: '', jam: 0, z: o.z || 0, v0: verts, m0: o.mass };
    fx.setUserData({ part }); R.parts.push(part); return part;
  }
  function foRopeCut(S, R, T) { // T68: Whaler's bare rope: a spinning weapon (or a saw edge) across the middle of it cuts it
    const a = R.body.getPosition(), e = T.body.getWorldPoint(V(T.lp[0], T.lp[1])), dx = e.x - a.x, dy = e.y - a.y, L2 = dx * dx + dy * dy; if (L2 < 0.25) return false;
    for (const Q of S.robots) { if (Q === R || !Q.alive) continue;
      for (const q of Q.parts) { if (!q.attached || q.kind !== 'weapon' || !(spinningPart(q) || q.sharp >= 2)) continue;
        const c0 = centroid(q.verts), c = q.body.getWorldPoint(V(c0[0], c0[1])), rr = Math.max(...q.verts.map(v => Math.hypot(v[0] - c0[0], v[1] - c0[1])));
        const t = clamp(((c.x - a.x) * dx + (c.y - a.y) * dy) / L2, 0, 1); if (t < 0.12 || t > 0.88) continue;
        if (Math.hypot(a.x + dx * t - c.x, a.y + dy * t - c.y) > rr * 0.9 + 0.02) continue;
        S.world.destroyJoint(T.joint); R.tether = null; R.cool = 3.5; R.fo.cuts = (R.fo.cuts || 0) + 1;
        const px = a.x + dx * t, py = a.y + dy * t; callout(S, 'ROPE CUT!', px, py, true); S.fx.push({ type: 'spark', x: px, y: py, power: 20 }); say(S, `${Q.name} cuts ${R.name}'s harpoon rope`, Q.id, true);
        return true; } }
    return false;
  }
  function foKink(R, q, th) { // bend a bar on its own body by th radians, 30% of the way out along one arm (drawing + physics shape)
    if (!q.vBase) { q.vBase = q.verts.map(v => v.slice()); q.kAx = wAxis(q); q.kinks = []; }
    const A = q.kAx, ax = A.ax, at = 0.3 * A.hi; q.kinks.push({ s: at, r: 0, side: 1, th, why: '' });
    wRefit(R, q, kinkShape(q.vBase, ax, q.kinks, (A.tlo + A.thi) / 2)); wRebuild(q); q.kinkSum = q.kinks.reduce((a, k) => a + Math.abs(k.th), 0);
  }
  function foInit(S, R) {
    const def = FLYOFF[R.spec.preset]; if (!def || def.weapon !== R.spec.weapon) return;
    const pool = def.pool * (R.spec.hpK || 1);
    R.fo = { key: R.spec.preset, label: def.label, pool, max: pool, warned: false, off: false, offT: null, pieces: [], touch: { own: 0, other: 0 }, dealt: { pre: {}, post: {} },
      n: 0, count: def.count || 1, offs: [], done: false, ev: {} }; // T69: several pieces per robot (n lost of count; offs = when), ev = how often its touch / step effects fired
    S.foAny = true; // T69: run the per-step hooks (foStep); never set with the switch off unless a spec asks for it
    const wfo = R.spec.wear && R.spec.wear.fo ? Math.min(R.fo.count, R.spec.wear.fo | 0) : 0; // T73: pieces lost in earlier fights and not repaired (the game keeps them in spec.wear.fo)
    if (R.spec.flyoffGone || wfo) { const g = !R.spec.flyoffGone ? wfo : R.spec.flyoffGone === true ? R.fo.count : Math.min(R.fo.count, +R.spec.flyoffGone || 1); R.fo.warned = true; for (let k = 0; k < g; k++) foPop(S, R, {}, false); R.fo.offT = 0; }
    else if (R.spec.flyoffKeep) R.fo.keep = true; // T68, for measuring: the piece never comes off, but the robot's hits are counted (R.fo.dealt.pre)
  }
  function foDef(R) { return FLYOFF[R.fo.key]; }
  function foFeed(S, R, part, d, h) { // after a hit on one of R's parts (applyHit)
    const F = R.fo; if (F.done || F.keep || !R.alive) return;
    const def = foDef(R), w = def.feed(R, part, h, d) || 0;
    if (w > 0) { F.pool -= d * w; F.fed = (F.fed || 0) + d * w; }
    if (!F.warned && def.warn && F.pool <= F.max * (1 - def.warn)) { F.warned = true; if (def.bend) def.bend(S, R, h); }
    if (F.pool <= 0 || (def.watch && def.watch(R) === part && part.hp <= 0)) foPop(S, R, h, true);
  }
  function foPop(S, R, h, floor) { // one piece comes off (T69: the next of several, if the robot has more)
    const F = R.fo, def = foDef(R); if (F.done) return;
    const idx = F.n; F.n++; F.done = F.n >= F.count; F.offs.push(+S.t.toFixed(2));
    if (!F.off) { F.off = true; F.offT = S.t; }
    F.pool = F.done ? 0 : F.max * (def.nextK || 1); // the next piece has its own pool
    const was = R.parts.map(q => [q, q.attached, q.verts, q.label]); // T73: what the pop changes (so wear can leave it to foInit next fight)
    const pcs = def.pop(S, R, h || {}, floor, idx) || [];
    for (const [q, at, vs, lb] of was) { if (at && !q.attached) q.foOff = true; else if (q.verts !== vs || q.label !== lb) q.foShaped = true; }
    for (const q of R.parts) if (!was.some(x => x[0] === q)) q.foShaped = true; // parts the pop made (Gyro's flywheel...)
    for (const pc of pcs) { pc.fo = F; pc.foOf = R; F.pieces.push(pc); }
    if (!floor) return;
    const atk = h && h.src && h.src !== R ? h.src : null, p = pcs.length ? pcs[0].body.getPosition() : R.body.getPosition();
    const lab = def.pieceLabel ? def.pieceLabel(idx) : def.label;
    S.fx.push({ type: 'detach', x: p.x, y: p.y }); S.fx.push({ type: 'shatter', x: p.x, y: p.y }); callout(S, lab.toUpperCase() + ' OFF!', p.x, p.y, true);
    R.stats.lost.push({ t: S.t, label: lab, cause: (h && h.cause) || 'impact', by: atk ? atk.name : '' });
    if (atk) atk.hype = Math.min(100, (atk.hype || 0) + 10);
    say(S, `${R.name}: ${lab.toLowerCase()} comes off${atk ? ` (${atk.name}'s ${causeLabel(h.cause)})` : ''}`, atk ? atk.id : R.id, true);
  }
  function foFedBy(S, R, d, cause, part) { // T69: the piece wears from the hits the robot deals (Hornet's tip), def.dealt(R, d, cause) = share
    const F = R.fo; if (F.done || F.keep || !R.alive) return; const def = foDef(R), w = def.dealt(R, d, cause) || 0; if (!(w > 0)) return;
    F.pool -= d * w; F.fed = (F.fed || 0) + d * w;
    if (!F.warned && def.warn && F.pool <= F.max * (1 - def.warn)) { F.warned = true; if (def.bend) def.bend(S, R, {}); }
    if (F.pool <= 0) foPop(S, R, { into: part.robot, cause }, true);
  }
  function foWear(S, R, amt, h) { // T71c: the piece wears by a fixed amount (Trebuchet's arm, every throw)
    const F = R.fo; if (!F || F.done || F.keep || !R.alive) return; const def = foDef(R);
    F.pool -= amt; F.fed = (F.fed || 0) + amt;
    if (!F.warned && def.warn && F.pool <= F.max * (1 - def.warn)) { F.warned = true; if (def.bend) def.bend(S, R, {}); }
    if (F.pool <= 0) foPop(S, R, h || {}, true);
  }
  function foTally(src, d, cause) { const F = src.fo, ph = F.off ? F.dealt.post : F.dealt.pre, k = cause || 'impact', o = ph[k] || (ph[k] = { n: 0, d: 0 }); o.n++; o.d += d; }
  function foTouch(S, u, o) { // a loose piece touched an attached robot part (begin-contact)
    const F = u.part.fo; if (!F || u.part.attached || !o.part || !o.part.attached) return;
    if (u.part.stuckIn) return; // T69: a piece stuck in a robot is not lying on the floor
    if (o.part.robot === u.part.foOf) F.touch.own++; else F.touch.other++;
    const def = FLYOFF[F.key]; if (def.touch) def.touch(S, u.part.foOf, u.part, o.part); // T69: what touching it does (spring bounces, wire tangles)
  }
  // T69: the per-step hooks (only fights with a breakaway robot get here: S.foAny). def.tick(S, R): after the physics step, before the
  // hits are applied. Ticks run for every robot with an entry, alive or not (a stuck tip keeps working).
  function foStep(S) { for (const R of S.robots) if (R.fo) { const def = foDef(R); if (def.tick) def.tick(S, R); } }
  function foEv(R, k, n) { R.fo.ev[k] = +((R.fo.ev[k] || 0) + (n == null ? 1 : n)).toFixed(3); }
  // T69: the other robots' parts touching R's body (its own hull and the parts fixed on it) this step: [part, world point]
  function foContacts(S, R) {
    const out = [], b = R.body;
    for (let ce = b.getContactList(); ce; ce = ce.next) {
      const cc = ce.contact; if (!cc.isTouching()) continue;
      const mine = cc.getFixtureA().getBody() === b ? cc.getFixtureA() : cc.getFixtureB(), fo = mine === cc.getFixtureA() ? cc.getFixtureB() : cc.getFixtureA(), u = fo.getUserData() || {};
      if (!u.part || !u.part.attached || u.part.robot === R || !u.part.robot.alive) continue;
      const wm = cc.getWorldManifold(null); if (!wm || !wm.points.length) continue;
      out.push([u.part, wm.points[0], (mine.getUserData() || {}).part]);
    }
    return out;
  }
  // T69: a piece that sticks in another robot: welded at the point it went in, no longer collides (it is in the hull), drawn on top
  function foStick(S, pc, T, wp) {
    for (let f = pc.body.getFixtureList(); f; f = f.getNext()) f.setSensor(true);
    pc.body.setTransform(wp, pc.body.getAngle()); pc.body.setLinearVelocity(T.body.getLinearVelocityFromWorldPoint(wp)); pc.body.setAngularVelocity(T.body.getAngularVelocity());
    pc.stickJ = S.world.createJoint(pl.WeldJoint({ frequencyHz: 0 }, T.body, pc.body, wp)); pc.stuckIn = T; pc.stuckT = S.t;
  }

  function run(opts, maxT = 200) { const S = create(Object.assign({ countdown: 0 }, opts)); while (!S.over && S.t < maxT) { step(S); S.fx.length = 0; } return S; }

  const MARKET_TABLE = {"names":["Juggernaut","Hornet","Whirlwind","Brawler","Mauler","Sawblast","Whaler"],"wins":[[null,70,62,18,17,55,88],[30,null,40,75,53,42,62],[38,60,null,72,60,42,28],[82,25,28,null,62,52,42],[83,47,40,38,null,33,43],[45,58,58,48,67,null,37],[12,38,72,58,57,63,null]],"fights":60}; // open floor only (8 Nov: pit removed)
  // win points a helper drone adds to each market robot (robot + 1 drone vs the other market robots, 120 fights each)
  const DRONE_VALUE = {"fights":120,"drones":{"medic":{"avg":28,"per":{"Juggernaut":39,"Hornet":23,"Whirlwind":25,"Brawler":20,"Mauler":28,"Sawblast":41,"Whaler":17}},"gunner":{"avg":14,"per":{"Juggernaut":13,"Hornet":10,"Whirlwind":13,"Brawler":10,"Mauler":28,"Sawblast":18,"Whaler":7}},"laser":{"avg":15,"per":{"Juggernaut":16,"Hornet":13,"Whirlwind":9,"Brawler":17,"Mauler":22,"Sawblast":18,"Whaler":12}},"booster":{"avg":15,"per":{"Juggernaut":3,"Hornet":6,"Whirlwind":22,"Brawler":31,"Mauler":12,"Sawblast":25,"Whaler":8}},"blocker":{"avg":7,"per":{"Juggernaut":10,"Hornet":2,"Whirlwind":2,"Brawler":8,"Mauler":7,"Sawblast":16,"Whaler":7}},"bodyguard":{"avg":11,"per":{"Juggernaut":18,"Hornet":4,"Whirlwind":5,"Brawler":5,"Mauler":14,"Sawblast":25,"Whaler":4}},"waller":{"avg":18,"per":{"Juggernaut":13,"Hornet":7,"Whirlwind":22,"Brawler":13,"Mauler":28,"Sawblast":24,"Whaler":19}},"spotter":{"avg":15,"per":{"Juggernaut":10,"Hornet":15,"Whirlwind":20,"Brawler":8,"Mauler":18,"Sawblast":24,"Whaler":10}},"jammer":{"avg":16,"per":{"Juggernaut":26,"Hornet":8,"Whirlwind":14,"Brawler":17,"Mauler":17,"Sawblast":13,"Whaler":14}}}}; // open floor (8 Nov)
  const L4 = Object.keys(PRESETS).filter(k => PRESETS[k].l4);
  const API = { FLYOFF, NG_BODY, dmgLevels, dmgZoneOf, DMGLV, DMG_WORD, exoticFloor, WEAR, KINK, KSTIFF, WRP, PIERCE, splitPoly, CXK, HOUSE, L4, readEnemy, LIVE, LIVE_K, command, wearOf, applyWear, QSHIELD, sideProfile, DESIGNS, retarget, finishTeam, SHAPES, DRONE_VALUE, HELPERS, PROCS, MODULES, MARKET_TABLE, TUNE, ARC, BUMPERS, frontTool, DT, HALF, PIT, CHASSIS, DRIVES, MOTORS, BATTERIES, WEAPONS, ARENAS, PRESETS, create, step, run, normSpec, weightOf, power, canDrive, weaponOk, centroid, causeLabel, mkRng, judge };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.DamageLab = API;
})(typeof window !== 'undefined' ? window : globalThis);

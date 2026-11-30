// T78a: the reshaped robots' own fights with the next-gen switch OFF must stay bit-identical (shapes only run with it on).
// ENGINE=./engine-main.tmp.js node shapes-off-check.js [robots] [seeds=1] | md5sum   (compare with ENGINE=./engine-cur.tmp.js, a COPY of this
// engine: lineup.js loads ./engine.js too, and two engines in one process give other fights than one, so both runs must load two)
const L = require(process.env.ENGINE || './engine.js'), LU = require('./lineup.js'); LU.usePK();
const all = Object.keys(LU.ROBOTS).concat(Object.keys(LU.ROBOTS4));
const who = process.argv[2] ? process.argv[2].split(',') : ['Forklift', 'Mincer', 'Popcorn', 'Scythe', 'Wrecker', 'Blacksmith', 'Corkscrew', 'Mauler', 'Gyro', 'Pincher', 'Whaler', 'Yoyo', 'Gaucho'], per = +(process.argv[3] || 1);
const fp = S => `${S.t.toFixed(3)} ${S.result ? S.result.text : '-'} ${S.robots.map(R => R.stats.dealt.toFixed(3) + '/' + R.stats.lost.length + '/' + R.chassis.hp.toFixed(3)).join(' ')}`;
for (const name of who) for (const opp of all) { if (opp === name) continue; for (let k = 0; k < per; k++) {
  const seed = 500 + k * 37 + all.indexOf(opp) * 11, S = L.run(Object.assign(k % 2 ? { a: LU.build(opp), b: LU.build(name) } : { a: LU.build(name), b: LU.build(opp) }, { seed, arena: 'open' }));
  console.log(`${name} v ${opp} ${seed}: ${fp(S)}`); } }

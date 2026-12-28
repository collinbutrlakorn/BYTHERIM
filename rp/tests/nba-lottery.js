// The real pick ledger, the 3-2-1 lottery, expansion and the sim's trades.
const path = require('path');
const NB = require(path.join(__dirname, '..', 'js', 'nba-core.js'));
const P = require(path.join(__dirname, '..', 'js', 'nba-picks.js'));

let failed = 0;
const ok = (cond, name) => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}`); if (!cond) failed++; };

const ids = NB.NBA_TEAMS.map(t => t.id).concat(NB.EXPANSION.map(t => t.id));
const shuffle = a => a.slice().sort(() => Math.random() - 0.5);
const owned = (year, round) => { const o1 = shuffle(ids), first = {}; o1.forEach((t, i) => { first[t] = i + 1; });
  return P.resolve(year, round, round === 1 ? o1 : shuffle(ids), round === 1 ? 1 : 33, first); };

let lac = true, mil = true, once = true;
for (let k = 0; k < 500; k++) {
  for (let y = 2030; y <= 2033; y++) if (owned(y, 1).LAC !== null) lac = false;
  if (owned(2029, 1).IND !== null) lac = false;
  for (const y of [2031, 2032]) if (owned(y, 1).MIL !== null) mil = false;
  for (let y = 2029; y <= 2033; y++) for (const r of [1, 2]) if (Object.keys(owned(y, r)).length !== 32) once = false;
}
ok(lac, 'the Clippers lose a first-rounder in every draft from 2029 to 2033');
ok(mil, 'the Bucks lose their 2031 and 2032 firsts');
ok(once, 'every pick has one owner or is forfeited');
ok(owned(2033, 1).TOR === 'LAC', "the Clippers still get Toronto's 2033 first");

let floor = true, repeat = true, expansion = true, field = true, size = true;
for (let k = 0; k < 600; k++) {
  const year = k % 2 ? 2029 : 2030;
  const league = NB.generateLeagueState(year);
  const last = [league[0].id, league[1].id, league[2].id, league[3].id, league[4].id];
  const lot = NB.runLottery(league, Math.random, { history: [last, last] });
  const want = year === 2029 ? 16 : 18;
  if (lot.drawSize !== want) size = false;
  if (last.includes(lot.top[0])) repeat = false;
  lot.byRecord.slice(0, 3).forEach(t => { const f = lot.field.find(x => x.id === t.id); if (f && f.pick > (year === 2029 ? 14 : 12)) floor = false; });
  if (year === 2029) {
    const e = lot.field.filter(f => f.expansion).map(f => f.pick).sort();
    if (e.join() !== '4,5') expansion = false;
  }
  if (lot.order.length !== lot.from.length || lot.field.filter(f => !f.expansion).length > want) field = false;
}
ok(size, '16 teams in the 2029 draw, 18 with 32 teams');
ok(floor, 'the three worst records pick 12th or better (before expansion slots)');
ok(repeat, 'a team that just won, or has two straight top-fives, cannot win again');
ok(expansion, 'Las Vegas and Seattle pick fourth and fifth in 2029');
ok(field, 'the order and the pick histories line up');

const trades = NB.simTrades(2034);
ok(JSON.stringify(trades) === JSON.stringify(NB.simTrades(2034)), 'trades are the same on every screen');
ok(trades.length >= 8 && trades.every(t => t.picks.every(p => p.protect < 12 || p.protect > 15)), 'trades happen, never protected 12-15');
ok(trades.every(t => t.picks.every(p => !P.encumbered(p.year, p.round).has(t.buyer))), 'no sim trade reuses a pick the real ledger already promised');
ok(new Set(trades.flatMap(t => t.picks.map(p => `${t.buyer}|${p.year}|${p.round}`))).size === trades.reduce((n, t) => n + t.picks.length, 0), 'no pick is traded twice');

process.exit(failed ? 1 : 0);

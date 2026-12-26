// Generated recruits: every class filled to a top 250 around the sheet.
const fs = require('fs'), path = require('path');
const JS = path.join(__dirname, '..', 'js');
global.window = global;
eval(fs.readFileSync(path.join(JS, 'teams-master.js'), 'utf8').replace(/^const TeamsMaster/m, 'global.TeamsMaster'));
global.RosterGen = require(path.join(JS, 'roster-gen.js'));
require(path.join(JS, 'prestige.js'));
const G = require(path.join(JS, 'recruit-gen.js'));
let n = 0;
const ok = (c, m) => { if (!c) throw new Error('FAILED: ' + m); n++; console.log('  ok  ' + m); };

// A class tab with 60 authored players rated down from 95, all committed.
const sheet = (count = 60, extra = []) => Array.from({ length: count }, (_, i) => ({
  __tab: '2030', rank: String(i + 1), classYear: '2030', name: `Sheet Player ${i + 1}`, state: 'TX',
  rating: String(Math.round(95 - i * 0.2)), stars: i < 20 ? '5' : '4', committedSchool: i % 2 ? 'Duke' : 'Kansas', pos: 'SF'
})).concat(extra);
const build = rows => G.augment(rows, { classes: ['2030'] }).filter(r => r.classYear === '2030');

const a0 = build(sheet());
const overseasRows = a0.filter(r => r.generated && r.state === 'INT');
const a = a0.filter(r => r.state !== 'INT');
const gen = a.filter(r => r.generated === 'TRUE');
ok(a.length === 250 && a.every(r => /^\d+$/.test(r.rank)), `the class is filled to a top 250 (${gen.length} generated, ${overseasRows.length} overseas on the radar)`);
const byRank = a.slice().sort((x, y) => x.rank - y.rank);
const sheetOrder = byRank.filter(r => !r.generated).map(r => r.name);
ok(sheetOrder.every((nm, i) => nm === `Sheet Player ${i + 1}`), 'sheet players keep their own order');
ok(gen.some(r => Number(r.rank) <= 60), 'generated players can rank among the sheet players');
ok(new Set(a.map(r => r.rank)).size === a.length, 'no two players share a rank');
// The ranking follows the ratings: a strong #1 and a sheet #2 and #3 rated
// 96 leave no room for a generated player at #2 (who could be 95 at best).
{
  const top = sheet(40).map((r, i) => ({ ...r, rating: String(i === 0 ? 99 : i < 4 ? 96 : Math.round(95 - i * 0.2)) }));
  const c = build(top).filter(r => r.rank).sort((x, y) => x.rank - y.rank);
  ok(c.slice(0, 4).every(r => !r.generated), `no generated player jumps ahead of better-rated sheet players (top 4: ${c.slice(0, 4).map(r => r.rating).join(', ')})`);
  const inv = c.filter((g, i) => g.generated && (c.slice(i + 1).find(x => !x.generated) || { rating: 0 }).rating > Number(g.rating));
  ok(!inv.length, 'and none is ranked ahead of the next sheet player when that player is rated higher');
  const intlRanked = build(sheet(60, [{ __tab: '2030', rank: '30', classYear: '2030', name: 'Ranked Abroad', state: 'INTL', rating: '88', pos: 'SG', hometown: 'Toronto, ON' }]));
  ok(intlRanked.filter(r => r.name === 'Ranked Abroad').length === 1 && new Set(intlRanked.filter(r => r.rank).map(r => r.rank)).size === intlRanked.filter(r => r.rank).length,
    'a ranked player listed as INT/INTL is ranked with his class, without sharing a rank');
}
ok(new Set(a.map(r => r.name.toLowerCase())).size === a.length, 'no generated player shares a name with anyone');
ok(gen.every(r => r.pos && r.height && r.hometown && r.hs && r.dob && r.scouting && r.offers && r.hs_ppg), 'every generated player has a bio, offers and stats');
ok(gen.every(r => r.committedSchool && r.finalList.includes(r.committedSchool)), 'in a committed class they commit, to a school on their final list');
ok(a0.every(r => Number(r.stars) === (r.rating >= 90 ? 5 : r.rating >= 80 ? 4 : r.rating >= 70 ? 3 : 0)), 'stars come from the rating: 90+ five, 80+ four, 70+ three');
const lowR = build(sheet(60, [{ __tab: '2030', rank: '61', classYear: '2030', name: 'Low Rated', state: 'TX', rating: '68', pos: 'SF' }])).find(r => r.name === 'Low Rated');
ok(lowR.rank === '' && !lowR.stars, 'a player rated under 70 is unranked');
const tops = Array.from({ length: 200 }, (_, i) => G.classTop(2028 + i));
ok(Math.min(...tops) >= 94 && Math.max(...tops) === 99 && tops.filter(t => t === 99).length < 20 && tops.filter(t => t <= 95).length > 20, `some classes are stronger than others (#1 rated ${Math.min(...tops)}-${Math.max(...tops)}, a 99 in ${tops.filter(t => t === 99).length} of 200)`);
const empty = y => G.augment([], { keys: 'camel', classes: [String(y)] }).filter(r => r.generated);
const genTop = Math.max(...[2050, 2051, 2052, 2053, 2054, 2055].flatMap(y => empty(y).map(r => Number(r.rating))));
ok(genTop === 95, `no generated player is rated above 95, even in the strongest classes (${genTop})`);
ok(G.projectionFor(99) === 'Generational talent' && /All-NBA/.test(G.projectionFor(97)) && /All-Star/.test(G.projectionFor(96)), 'ratings read as projections');
// About half the top 100 is at a prep school, 50-65% of the top 25.
const classes = G.augment([], { classes: ['2030', '2031', '2032', '2033', '2034', '2035'] });
['2030', '2031', '2032', '2033', '2034', '2035'].forEach(y => {
  const top = classes.filter(r => r.classYear === y && r.rank && +r.rank <= 100);
  const share = list => Math.round(100 * list.filter(r => G.isPrep(r.hs)).length / list.length);
  const counts = {};
  top.filter(r => G.isPrep(r.hs)).forEach(r => { counts[r.hs] = (counts[r.hs] || 0) + 1; });
  const t25 = share(top.filter(r => +r.rank <= 25)), t100 = share(top), most = Math.max(...Object.values(counts));
  ok(t100 >= 45 && t100 <= 55 && t25 >= 50 && t25 <= 65 && most <= 8, `${y}: ${t100}% of the top 100 and ${t25}% of the top 25 at prep schools, at most ${most} from one`);
});
// The best players team up: a power or two stacks top-25 talent, but more
// than five of a class's top 100 at one school is a rare super team.
{
  const ys = Array.from({ length: 24 }, (_, i) => String(2050 + i));
  const all = G.augment([], { classes: ys });
  const most = (y, n) => { const c = {}; all.filter(r => r.classYear === y && r.rank && +r.rank <= n && G.isPrep(r.hs)).forEach(r => { c[r.hs] = (c[r.hs] || 0) + 1; }); return Math.max(...Object.values(c)); };
  const over = ys.filter(y => most(y, 100) > 5).length, stacked = ys.filter(y => most(y, 25) >= 3).length;
  ok(over <= 7, `more than five from one school in a top 100 is rare (${over} of ${ys.length} classes)`);
  ok(stacked >= 12, `top-25 players team up (${stacked} of ${ys.length} classes have three or more at one school)`);
}
const preps = classes.filter(r => r.generated && G.isPrep(r.hs) && !r.country);
const regional = preps.filter(r => G.regionOf(r.hometown.slice(-2)) === G.regionOf(r.state)).length / preps.length;
ok(preps.length > 200 && regional > 0.75 && regional < 0.97, `prep players are mostly from their school's part of the country (${Math.round(100 * regional)}%)`);
ok(preps.filter(r => !G.findSchool(r.hs, r.state).towns.includes(r.hometown)).length > preps.length / 2, 'and not just from the school\'s own city');
ok(classes.filter(r => G.schoolState(r.hs, r.state, r.hometown)).every(r => r.state === G.schoolState(r.hs, r.state, r.hometown)), 'a player is listed in his school\'s state');

// AAU: a real program near home, mostly on the shoe circuits.
const aau = classes.filter(r => r.generated && r.state !== 'INT');
const prog = r => G.AAU_PROGRAMS.find(p => p.name === r.aau_team);
ok(aau.every(prog), 'every generated prospect plays for a real program');
const far = aau.filter(r => G.miles(G.aauHome(r.hometown, r.state), prog(r).state) > 600);
ok(far.length < aau.length * 0.05, `near where he's from (${(100 * far.length / aau.length).toFixed(1)}% over 600 miles)`);
const share = (list, k) => list.filter(r => prog(r).circuit === k).length / list.length;
const stars = aau.filter(r => +r.rank <= 25);
ok(share(stars, 'EYBL') > 0.5 && share(stars, '3SSB') > 0.15 && share(aau, 'EYBL') > share(aau, '3SSB') * 0.9 && share(aau, '3SSB') > share(aau, 'UAA') * 0.9 && share(aau, 'PUMA') < 0.1 && share(aau, 'IND') < 0.025,
  `EYBL ${Math.round(100 * share(aau, 'EYBL'))}% (top 25: ${Math.round(100 * share(stars, 'EYBL'))}%), 3SSB ${Math.round(100 * share(aau, '3SSB'))}%, UAA ${Math.round(100 * share(aau, 'UAA'))}%, PRO16 ${Math.round(100 * share(aau, 'PUMA'))}%, independent ${(100 * share(aau, 'IND')).toFixed(1)}%`);

// Stats follow the scouting report.
const avg = (list, k) => list.reduce((n, r) => n + parseFloat(r[k]), 0) / list.length;
const says = (col, re) => r => re.test(r[col]);
const split = (col, re, list = aau) => [list.filter(says(col, re)), list.filter(r => !re.test(r[col]))];
[['strengths', /Shooter/, 'hs_fg3', 1], ['weaknesses', /Streaky|Shooting Range/, 'hs_fg3', -1], ['strengths', /Rim Protector/, 'hs_bpg', 1],
 ['strengths', /Playmaking|Court Vision/, 'hs_apg', 1], ['strengths', /Rebounder/, 'hs_rpg', 1], ['weaknesses', /Free Throw/, 'hs_ft', -1],
 ['strengths', /Lockdown|On-ball/, 'hs_spg', 1]].forEach(([col, re, stat, way]) => {
  const [a, b] = split(col, re);
  ok((avg(a, stat) - avg(b, stat)) * way > 0, `${col} ${re.source}: ${stat} ${avg(a, stat).toFixed(1)} against ${avg(b, stat).toFixed(1)} for everyone else`);
});
ok(aau.filter(says('weaknesses', /Free Throw/)).every(r => parseFloat(r.hs_ft) <= 66), 'nobody listed as a poor free-throw shooter makes them');

// A written line stays unless the report contradicts it.
const written = { pos: 'C', hs_gp: '30', hs_ppg: '14', hs_mpg: '28', hs_apg: '1.2', hs_rpg: '10.4', hs_bpg: '0.6', hs_ft: '81%', hs_fg2: '58%', hs_fg3: '20%', hs_p3ar: '0.050', hs_ftr: '0.400', hs_ts: '60.0%', hs_blk: '2.0%' };
G.fitLine(k => written[k], (k, v) => { written[k] = v; }, 'hs', 'C', { strengths: 'Rim protector, Rebounder', weaknesses: 'Free throw shooting' }, 'x');
ok(written.hs_rpg === '10.4' && written.hs_apg === '1.2' && written.hs_fg2 === '58%' && written.hs_ppg === '14', 'what already fits is left as written');
ok(parseFloat(written.hs_bpg) >= 1.3 && parseFloat(written.hs_blk) > 2 && parseFloat(written.hs_ft) <= 70 && parseFloat(written.hs_ts) < 60, `what contradicts it moves (${written.hs_bpg} bpg, ${written.hs_ft} FT, ${written.hs_ts} TS)`);

// A foreign-born player at an American high school is ranked, in its state.
const abroad = build(sheet(4).map((r, i) => Object.assign(r, i === 2 ? { hs: 'Montverde Academy', hometown: 'Dakar, Senegal', state: 'INT', rank: '' } : {})));
const exile = abroad.find(r => r.hometown === 'Dakar, Senegal');
ok(exile && exile.state === 'FL' && +exile.rank > 0 && G.AAU_PROGRAMS.some(p => p.name === exile.aau_team), `a foreign-born player at a US school ranks in its state (#${exile && exile.rank} ${exile && exile.state}, ${exile && exile.aau_team})`);

// A sheet player's hometown follows his school.
const placed = build(sheet(4).map((r, i) => Object.assign(r, [
  { hs: 'Duncanville', hometown: 'Seattle, WA' },
  { hs: 'Simeon', hometown: 'Chicago, IL' },
  { hs: 'Montverde Academy', hometown: 'Dakar, Senegal' },
  { hs: '', hometown: '' }
][i]))).filter(r => !r.generated);
const by = n => placed.find(r => r.name === `Sheet Player ${n}`);
ok(G.findSchool('Duncanville').towns.includes(by(1).hometown) && by(1).state === 'TX', `a Duncanville player is from there or nearby (${by(1).hometown})`);
ok(by(2).hometown === 'Chicago, IL', 'a hometown already near the school stays');
ok(by(3).hometown === 'Dakar, Senegal', 'a player from abroad keeps his hometown');
ok(!!by(4).hs, `a ranked sheet player with no school is given one (${by(4).hs})`);
// Internationals: a few in American high schools, ranked; others overseas.
ok(overseasRows.length >= 8 && overseasRows.every(r => r.rank === '' && r.country && r.intl_team && r.hs), 'overseas prospects are on the radar, unranked, with their club');
ok(overseasRows.some(r => r.committedSchool) && overseasRows.some(r => !r.committedSchool && r.proClub), 'some overseas prospects commit to college, others stay pro');
let usIntl = 0;
for (let y = 2050; y < 2060; y++) usIntl += G.augment([], { classes: [String(y)] }).filter(r => r.rank && r.country).length;
ok(usIntl > 10 && usIntl < 90, `a few internationals play high school in the States and are ranked (${usIntl} across ten classes)`);
const withCan = build(sheet(60, [{ __tab: '2030', rank: '30', classYear: '2030', name: 'Maple Leaf', state: 'CAN', rating: '90', pos: 'PG' }]));
const ml = withCan.find(r => r.name === 'Maple Leaf');
ok(/^\d+$/.test(ml.rank) && withCan.filter(r => r.rank === ml.rank).length === 1, 'a ranked international on the sheet keeps a place in the ranking');
const top = gen.filter(r => Number(r.rank) <= 25).map(r => r.committedSchool);
const bottom = gen.filter(r => Number(r.rank) > 200).map(r => r.committedSchool);
const avgP = l => l.reduce((s, x) => s + Prestige.historyScore(x, (TeamsMaster.find(t => t.name === x) || {}).conference), 0) / Math.max(1, l.length);
ok(!top.length || avgP(top) > avgP(bottom) + 15, `top prospects land at bigger programs (${avgP(top).toFixed(0)} vs ${avgP(bottom).toFixed(0)})`);

// Schools sign about as many as they have room for.
const per = {};
a0.filter(r => r.generated && r.committedSchool).forEach(r => { per[r.committedSchool] = (per[r.committedSchool] || 0) + 1; });
const sheetPer = {}; sheet().forEach(r => { sheetPer[r.committedSchool] = (sheetPer[r.committedSchool] || 0) + 1; });
const over = Object.entries(per).filter(([s, n]) => n + (sheetPer[s] || 0) > G.quotaFor(Prestige.historyScore(s, (TeamsMaster.find(t => t.name === s) || {}).conference)) + 1 && !sheetPer[s]);
ok(Object.keys(per).length > 60 && over.length <= 3, `commits spread across ${Object.keys(per).length} schools, each taking about its quota (${over.length} over)`);

// The same class twice is the same class.
const b = build(sheet());
ok(JSON.stringify(a0.map(r => [r.name, r.rank, r.committedSchool])) === JSON.stringify(b.map(r => [r.name, r.rank, r.committedSchool])), 'every page builds the same players');

// A new sheet player moves generated players down; nobody is renamed.
const c = build(sheet(60, [{ __tab: '2030', rank: '5', classYear: '2030', name: 'New Star', state: 'CA', rating: '97', committedSchool: 'UCLA', pos: 'PG' }]));
const genA = gen.map(r => r.name), genC = c.filter(r => r.generated && r.state !== 'INT').map(r => r.name);
ok(genC.every((nm, i) => nm === genA[i]) && genC.length === genA.length - 1, 'adding a sheet player drops the last generated one and renames no one');

// A class the sheet hasn't committed stays uncommitted; stubs get filled in.
const stubs = Array.from({ length: 12 }, (_, i) => ({ __tab: '2038', rank: String(i + 1), classYear: '2038', name: `Stub ${i + 1}` }));
const d = G.augment(stubs, { classes: ['2038'] });
ok(d.filter(r => r.generated).every(r => !r.committedSchool && !r.proClub && !('status' in r)), 'an uncommitted class stays uncommitted, overseas players too (and there is no Status column)');
const st = d.find(r => r.name === 'Stub 1');
ok(st.pos && st.rating && st.height && st.rank === '1', 'a sheet player with only a name gets a build and bio, and keeps his rank');

// The NCAA RP's parser lower-cases the column names.
const low = G.augment([{ __tab: '2030', rank: '1', classyear: '2030', name: 'Low Key', state: 'OH', rating: '93', committedschool: 'Ohio State' }], { keys: 'lower', classes: ['2030'] });
const lg = low.find(r => r.generated);
ok(lg.classyear === '2030' && 'committedschool' in lg && 'hsppg' in lg && !('classYear' in lg), 'rows match the NCAA RP\'s column names');

// Tabs with no generation asked for are left alone.
ok(G.augment(sheet(), { classes: [] }).length > 60, 'class tabs present in the rows are filled even without a tab list');
console.log(`\nGenerated recruits OK (${n} checks).`);

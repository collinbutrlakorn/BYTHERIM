// The high-school season: leagues, tournaments, Nationals, awards,
// McDonald's picks and what it does to the rankings.
const fs = require('fs');
const path = require('path');
const { boot, ok } = require('./harness');
const FIX = path.join(__dirname, 'fixtures');

(async () => {
  const { Sim, window: w } = boot({ roster: fs.readFileSync(path.join(FIX, 'roster.csv'), 'utf8'), recruits: fs.readFileSync(path.join(FIX, 'recruits.csv'), 'utf8') });
  await Sim.init();
  await Sim.startNewGame();
  const S = Sim.state, C = w.PrepCore, H = w.HSCore, year = S.year;
  const P = S.prep;
  ok(P && P.year === year && P.g.length === 0, 'the season is planned when the save opens');
  const lg = k => P.teams.filter(t => t.lg === k).length;
  ok(lg('EYBLS') === 15 && lg('OTE') === 8 && lg('GRIND') >= 8 && lg('NEPSAC') === 9 && lg('IND') > 40, 'every league has its teams, and independents fill in the rest');
  await Sim.simulateWeek();
  await Sim.simulateWeek();
  ok(P.g.length > 50 && P.step > 0 && !P.done, `it plays along with the NCAA season (${P.g.length} games after two weeks)`);

  // The rest of it, straight through.
  const people = C.peopleOf(S.allRecruits, year);
  C.advance(P, people, 1);
  ok(P.done && P.steps.length === P.step, `the season finishes (${P.g.length} games)`);
  const rec = C.records(P);
  ok(rec.every(r => r.w + r.l >= 14 && r.w + r.l <= 42), 'every team plays a real schedule');
  C.LEAGUES.filter(l => l.legs).forEach(l => {
    const t = C.standings(P, l.key), n = t.length;
    ok(t.every(x => x.lw + x.ll === (n - 1) * l.legs), `${l.short}: everyone plays everyone`);
    ok(P.ev[`${l.key}-T`].champ != null, `${l.short} crowns a champion`);
  });
  ok(P.ev.COP.seeds.length === 16 && P.ev.COP.champ != null && !P.ev.COP.seeds.some(i => P.teams[i].lg === 'NEPSAC'), 'City of Palms: sixteen teams, one champion');
  const holiday = C.EVENTS.filter(e => e.size).flatMap(e => P.ev[e.key].seeds);
  ok(new Set(holiday).size === holiday.length, 'nobody is in two holiday tournaments');
  const CN = P.ev.CN;
  ok(CN.seeds.length === 10 && new Set(CN.seeds).size === 10 && CN.auto.every(i => CN.seeds.includes(i)) && P.g.filter(g => g[1] === 'CN').length === 9, 'Chipotle Nationals: ten teams, league champions in, nine games');
  Object.entries(P.b).forEach(([i, b]) => b.forEach((s, k) => { if (s.reduce((n, l) => n + l[2], 0) !== P.g[i][5 + k]) throw new Error('a box score that does not add up'); }));
  ok(true, 'box scores add up');
  // The Recruiting RP replays them, possession by possession.
  let wrong = 0, n = 0;
  Object.entries(P.b).forEach(([i, b]) => {
    const g = P.g[i], L = s => b[s].map(x => { const l = w.SummerCore.unpack(x); return { ...l, id: x[0], name: C.nameOf(P, x[0]), pos: C.posOf(P, x[0]), starter: !!x[16] }; });
    const G = w.LiveCore.build({ key: `prep|${i}`, quarters: true, half: 960, otLen: 240, home: { school: P.teams[g[3]].n }, away: { school: P.teams[g[4]].n }, homeScore: g[5], awayScore: g[6] }, { home: L(0), away: L(1) });
    const e = G.events[G.events.length - 1];
    n++;
    if (e.h !== g[5] || e.a !== g[6] || G.total < 1920 || G.total > 2160) wrong++;
  });
  ok(n > 50 && wrong === 0, `every high-school box score can be watched from the tip to its final (${n} games, ${wrong} off)`);

  // Awards.
  const A = P.aw, N = A.nat, who = new Map(people.map(p => [p.id, p]));
  ok(C.LEAGUES.every(l => { const a = A.lg[l.key]; return a && a.poy && a.dpoy && a.first.length >= 5 && a.def.length === 5; }), 'every league names its awards');
  ok(C.LEAGUES.every(l => A.lg[l.key].honor.every(id => C.gpaOf((who.get(id) || {}).name) >= 3.7)), 'the honor roll is by grades');
  const aa = N.aa.flat();
  ok(aa.length === 15 && new Set(aa).size === 15 && ['naismith', 'maxpreps', 'gatorade', 'wootten'].every(k => N[k]), 'four Players of the Year and three All-American teams');
  ok(P.mcd.includes(N.wootten), "the Morgan Wootten winner is a McDonald's All-American");

  // Rosters and where players have been.
  ok(P.teams.every(t => t.r.length >= 11 && t.r.length <= 13), 'eleven to thirteen on every roster');
  const prepSrs = people.filter(p => p.cls === year + 1 && p.rank <= 100 && (w.RecruitGen.prepSchool(p.hs, p.state, p.hometown) || {}).circuit);
  const paths = prepSrs.map(p => C.path(p)), many = paths.filter(a => new Set(a.filter(Boolean).map(s => s.name)).size > 1).length;
  ok(paths.every((a, i) => a[3].name === w.RecruitGen.prepSchool(prepSrs[i].hs, prepSrs[i].state, prepSrs[i].hometown).name), 'the listed school is where he plays as a senior');
  ok(many > paths.length * 0.6 && paths.some(a => new Set(a.filter(s => s && s.circuit).map(s => s.name)).size > 1), `most prep players started somewhere else, some at another prep (${many} of ${paths.length})`);
  const off = Array.from({ length: 10 }, (_, i) => `S${i}`), kid = { name: 'Some Kid', rank: 40 };
  const seen = [0.5, 1.5, 2.5, 3.4, 4].map(t => C.offersAt(kid, off, t).length);
  ok(seen.every((v, i) => !i || v >= seen[i - 1]) && seen[0] < 3 && seen[4] === 10, `offers build over four years (${seen.join(', ')})`);

  // McDonald's: seniors, half a season, two to a school.
  const at = new Map();
  P.mcd.forEach(id => { const i = P.teams.findIndex(t => t.r.includes(id)); at.set(i, (at.get(i) || 0) + 1); });
  ok(P.mcd.length === 24 && P.mcd.every(id => who.get(id).cls === year + 1), "24 McDonald's All-Americans, all seniors");
  ok(Math.max(...at.values()) <= 3 && [...at.values()].filter(n => n > 2).length <= 2, 'two to a school, a third only rarely');

  // Production follows the rankings, loosely.
  const se = C.seasons(P, people).filter(x => x.p.cls === year + 1 && x.p.rank);
  const mean = (a, b) => { const l = se.filter(x => x.p.rank >= a && x.p.rank <= b); return l.reduce((n, x) => n + x.v, 0) / l.length; };
  ok(mean(1, 10) > mean(11, 30) && mean(11, 30) > mean(31, 60) && mean(31, 60) > mean(61, 100), `better prospects have better seasons (${[mean(1, 10), mean(11, 30), mean(31, 60), mean(61, 100)].map(v => v.toFixed(1)).join(' > ')})`);

  // Rankings: a little movement, the top of the board holds.
  const buzz = C.buzz(P, people);
  S.allRecruits.forEach(r => { if (buzz.has(r.id)) r.hsBuzz = buzz.get(r.id); });
  const cls = S.allRecruits.filter(r => Number(r.recClassYear) === year + 1 && Number(r.rsci) > 0);
  const fin = H.rankClass(cls, 1);
  const top = cls.filter(r => r.rsci <= 10);
  ok(top.every(r => fin.get(r) <= 10) && fin.get(cls.find(r => Number(r.rsci) === 1)) === 1, 'the top 10 stays the top 10, and #1 stays #1');
  const moved = cls.filter(r => r.rsci <= 100).map(r => Math.abs(fin.get(r) - r.rsci));
  ok(moved.some(m => m > 0) && Math.max(...moved) <= 20, `others move a little (up to ${Math.max(...moved)} spots)`);
  ok(top.every(r => H.rankClass(cls, 0.6).get(r) <= 16), 'and the top 10 stays near the top during the season');

  const size = JSON.stringify(P).length / 1024;
  ok(size < 900, `the season stays small in the save (${size.toFixed(0)} KB)`);
  const snap = Sim.prepSnapshot();
  ok(snap && !snap.sched && Object.keys(snap.who).length > 200, 'and is published for the Recruiting page');

  // Everyone else gets a line too, made from what's written or their level.
  const played = new Set(C.lines(P).keys());
  const out = people.filter(p => !p.intl && !played.has(p.id) && p.cls >= year + 1 && p.cls <= year + 4);
  ok(out.length > 20 && snap.fill.length === out.length, `those outside these teams have a line too (${snap.fill.length})`);
  ok(snap.fill.every(([, cls, l]) => l.length === 13 && l[12] === 1 && l[1] >= 10 && l.slice(2, 9).every(v => Number.isFinite(v) && v >= 0) && parseFloat(l[9]) > 20 && parseFloat(l[9]) < 75), 'each of them believable, and marked as made up');
  ok(JSON.stringify(Sim.prepSnapshot().fill) === JSON.stringify(snap.fill), 'the same every time');
  const big = out.filter(p => p.cls === year + 1 && p.written && p.written.hs && p.written.hs[2] >= 30);
  ok(big.every(p => snap.fill.find(r => r[0] === p.name && r[1] === p.cls)[2][3] === p.written.hs[2]), `a written 30-a-game senior averages it (${big.length})`);

  // Final ranks go with him to college.
  const live = Sim.liveRecruitingSnapshot();
  ok(live.v === 2 && live.classes.length === 4 && live.players.some(x => x.c === year + 4), 'every class in high school is published as it stands today');
  S.ncaaDone = true;
  const last = new Map(Sim.hsClassView(year + 1).filter(e => e.rank).map(e => [e.r.id, e.rank]));
  Sim.freezeClass(year + 1);
  S.ncaaDone = false;

  // Next season starts fresh and remembers this one.
  S.year = year + 1; S.hsCalendar = null; S.week = 0;
  Sim.advanceHsCalendar();
  ok(S.prep.year === year + 1 && S.prep.g.length < 200 && S.prepHistory.length === 1 && S.prepHistory[0].nationals && Object.keys(S.prepPrev.l).length > 200, 'the next season opens with last year on the books');
  // Every season stays on file, however many go by.
  C.advance(S.prep, C.peopleOf(S.allRecruits, S.prep.year), 1);
  S.year = year + 2; S.hsCalendar = null; Sim.advanceHsCalendar();
  const kept = Sim.prepSnapshot().past;
  ok(kept.map(x => x.year).join() === `${year},${year + 1}` && kept.every(x => x.p.length > 200 && x.p.some(row => row[3])), `every season's lines and honors are kept (${kept.map(x => x.p.length).join(', ')} players)`);
  ok(kept.every(x => x.p.some(row => row[2] && row[2][12] === 1)), 'the made-up lines stay on file with the rest');
  // A save from before this change still has its last season.
  const old = C.pastSeasons(undefined, S.prepPrev, S.allRecruits);
  ok(old.length === 1 && old[0].year === year + 1 && old[0].p.length > 200, 'and an older save keeps the one it had');
  S.year = year + 1;
  const grads = S.allRecruits.filter(r => last.has(r.id));
  ok(grads.length > 100 && grads.every(r => Number(r.rsci) === last.get(r.id)), 'and each graduate carries his final rank to college');
  process.exit(process.exitCode || 0);
})().catch(e => { console.error(e); process.exit(1); });

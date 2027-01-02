// The NBA RP: the schedule, a full season from made-up rosters, the numbers,
// and the page itself (admin gate, no roster data in the public repo).
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { JSDOM } = require('jsdom');
const { ok, RP } = require('./harness');
const G = require('../js/nba-game.js'), S = require('../js/nba-season.js'), T = require('../js/nba-stats.js');
require('../js/nba-offseason.js'); const W = require('../js/nba-wire.js'), I = S.impact;
const { B } = G, DAY = 864e5;

// Thirty invented teams' worth of players, good to bad.
function league() {
  const r = G.rngOf('test'), pos = ['PG', 'SG', 'SF', 'PF', 'C'], players = [];
  S.ids().forEach((t, k) => { for (let i = 0; i < 16; i++) { const p = pos[i % 5], c = p === 'C', imp = 5 - i * 0.55 + G.gauss(r) * 1.3 + (k % 10 - 4.5) * 0.25;
    players.push({ id: `${t}-${i}`.toLowerCase(), n: `Player ${t}${i}`, t, pos: p, age: 20 + (i * 3 + k) % 16, ht: '6-6', wt: 210, dob: '2002-01-01', col: 'Nowhere', r: Math.round(76 + imp * 2.4), imp, h: 0.7 + r() * 0.28, ct: i > 14 ? 'T' : i % 5 ? 'S' : 'R', sal: [5, i % 4 === 3 ? null : 6, null, null, null, null], opt: null, exp: (i * 3 + k) % 16 > 12 ? 0 : (i + k) % 9, dr: i < 8 && i % 4 < 2 ? [2028 - ((i * 3 + k) % 16 > 12 ? 0 : (i + k) % 9), (k * 2 + i) % 60 + 1, t] : null, hist: [],
      pf: [c ? 18 : 20 + imp, c ? 0.15 : 0.45, 0.25, c ? 10 : 3, c ? 22 : 11, p === 'PG' ? 28 : 13, 1.6, c ? 4 : 1, 12, 0.36, c ? 0.6 : 0.52, 0.78, 3, 0] }); } });
  return { v: 1, kind: 'bytherim-nba-rp', season: 2028, lines: { 'Salary cap': 187, 'Luxury tax': 226.3, 'First apron': 236.3, 'Second apron': 250.6 }, teams: S.ids().map(id => ({ id, coach: `Coach ${id}`, last: [41, 41], dead: 0 })), players, fa: [], owed: [], seasons: [{ y: '2027-28', champ: 'SAS', runner: 'DET' }] };
}

(async () => {
  const data = league(), L = S.create(data, { seed: 'one' }), D = S.dates(2028), iso = t => new Date(t).toISOString().slice(0, 10);

  // ---------- the schedule ----------
  ok(iso(D.open) === '2028-10-17' && iso(D.ncaa) === '2028-10-30', 'opening night is October 17, two weeks before college');
  const days = {}, home = {}, pair = {}; L.sched.forEach(g => { [g.h, g.a].forEach(t => (days[t] = days[t] || []).push(g.d)); home[g.h] = (home[g.h] || 0) + 1; const k = [g.h, g.a].sort().join(); pair[k] = (pair[k] || 0) + 1; });
  ok(L.sched.length === 1230 && Object.values(days).every(d => d.length === 82) && Object.values(home).every(n => n === 41), '1,230 games, 82 a team, 41 at home');
  ok(pair['LAL,SAC'] === 4 && pair['BOS,LAL'] === 2 && Object.values(pair).every(n => n >= 2 && n <= 4), 'division rivals meet four times, the other conference twice');
  let twice = 0, three = 0, b2b = 0; Object.values(days).forEach(d => { d.sort((a, b) => a - b); d.forEach((t, i) => { if (i && t === d[i - 1]) twice++; if (i && t - d[i - 1] === DAY) { b2b++; if (i > 1 && d[i - 1] - d[i - 2] === DAY) three++; } }); });
  ok(!twice && !three, 'nobody plays twice in a day or three days running'); ok(b2b / 30 < 16, `back-to-backs stay down (${(b2b / 30).toFixed(1)} a team)`);
  const on = t => L.sched.filter(g => g.d === t).length;
  ok(!on(D.thanks) && !on(D.eve) && !on(D.title) && !on(D.star) && on(D.xmas) === 5, 'off on Thanksgiving, Christmas Eve, the college final and All-Star weekend; five on Christmas');
  ok(L.sched.every(g => g.m >= 700 && g.m <= 1380), 'every game has a tip time');

  // ---------- a season ----------
  const again = S.create(league(), { seed: 'one' }); let same = true, pf = 0, n = 0, sums = true, mins = true; const boxes = {};
  while (S.nextDate(L) != null) {
    const r = S.playDay(L), q = n < 40 ? S.playDay(again) : null;
    if (q && JSON.stringify(q.games.map(x => x.r.pbp)) !== JSON.stringify(r.games.map(x => x.r.pbp))) same = false;
    r.games.forEach(x => { boxes[x.g.id] = x; [x.r.home, x.r.away].forEach(s => { const t = T.totals(s); if (t[B.pts] !== s.score || s.q.reduce((a, b) => a + b, 0) !== s.score || t[B.pts] !== 2 * (t[B.fgm] - t[B.tpm]) + 3 * t[B.tpm] + t[B.ftm]) sums = false; if (Math.abs(t[0] / 60 - 240 - 25 * x.r.ot) > 1.5) mins = false; }); });
    n++;
  }
  ok(same, 'the same save plays the same games'); ok(sums, 'box scores add up to the score, by player and by quarter'); ok(mins, 'every team’s minutes come to 240, plus overtime');
  const g1 = Object.values(boxes)[5], ev = G.events(g1.r.pbp), end = ev[ev.length - 1];
  ok(end.as === g1.r.away.score && end.hs === g1.r.home.score, 'the play-by-play ends on the final score');
  const lg = T.league(L); pf = lg.b[B.pts] / lg.gp;
  ok(pf > 106 && pf < 124, `teams average NBA points (${pf.toFixed(1)})`); ok(Math.abs(lg.pace - 98.5) < 4, `and an NBA pace (${lg.pace.toFixed(1)})`);
  ok(S.ids().every(t => L.teams[t].rec.w + L.teams[t].rec.l === 82), 'everyone finishes 82 games'); ok(S.ids().reduce((a, t) => a + L.teams[t].rec.w, 0) === 1230, 'wins and losses balance');
  ok(L.star.done && L.star.east.length === 5 && L.star.res.west.length === 7 && L.star.sat.three.r1.length === 8, 'All-Star weekend is played');
  ok(boxes['2028-star'].r.home.lines.length >= 11, 'every All-Star gets in the game');
  ok(L.awards.mvp.length === 5 && L.awards.nba.every(x => x.length === 5) && new Set(L.awards.nba.flat()).size === 15, 'awards name 15 different All-NBA players');
  ok(L.awards.mvp.every(x => L.players[x.id].st.gp >= 65), 'the 65-game rule holds for MVP');
  ok(L.po.series.length === 15 && L.po.series.every(s => Math.max(...s.w) === 4 && s.g.length === s.w[0] + s.w[1]), '15 playoff series, all to four wins');
  ok(L.po.champ && L.seasons[L.seasons.length - 1].champ === L.po.champ && L.po.series.find(s => s.r === 3).mvp, 'a champion and a Finals MVP go in the record book');
  // Months, fan voting and the big moments.
  ok(L.months.length >= 5 && L.months.every(m => m.win.length === 2 && m.win.every(x => L.players[x.id])), 'every month has a player of the month in each conference');
  const upTo = L.votes.concat([L.final]); let up = true;
  upTo.slice(1).forEach((v, i) => ['East', 'West'].forEach(c => v[c].forEach(([id, n]) => { const was = upTo[i][c].find(x => x[0] === id); if (was && was[1] >= n) up = false; })));
  ok(L.votes.length === 3 && up, 'three returns and a final count, and the votes only go up');
  const ks = L.moments.map(m => m.k), order = ['votes', 'starters', 'reserves', 'saturday', 'allstar', 'end', 'awards', 'bracket', 'finals', 'champion', 'expansion'];
  ok(order.every(k => ks.includes(k)) && order.every((k, i) => !i || ks.indexOf(k) >= ks.indexOf(order[i - 1])) && ks.filter(k => k === 'month').length === L.months.length, 'the big moments come in order, one scene each');
  const ppg = Object.values(L.players).filter(p => p.st.gp >= 41).map(p => p.st.b[B.pts] / p.st.gp);
  ok(ppg.filter(x => x >= 20).length >= 12 && Math.max(...ppg) > 24, `stars score like stars (${ppg.filter(x => x >= 20).length} over 20, best ${Math.max(...ppg).toFixed(1)})`);
  // ---------- impact, hot nights and the news ----------
  const im = I.table(L), reg = Object.values(L.players).filter(p => p.st.b[0] > 60 * 900), cor = (f, g) => { const n = reg.length, a = reg.map(f), b = reg.map(g), ma = a.reduce((x, y) => x + y, 0) / n, mb = b.reduce((x, y) => x + y, 0) / n; let xy = 0, xx = 0, yy = 0; a.forEach((v, i) => { xy += (v - ma) * (b[i] - mb); xx += (v - ma) ** 2; yy += (b[i] - mb) ** 2; }); return xy / Math.sqrt(xx * yy); };
  const truth = p => p.imp + p.form, ce = cor(p => im[p.id].epm, truth), cr = cor(p => im[p.id].rapm, truth);
  ok(ce > 0.42 && cr > 0.25 && ce > cr, `EPM finds the players who really help, and better than RAPM alone (${ce.toFixed(2)}, ${cr.toFixed(2)})`);
  const five = I.lineups(L, 5), sec = five.filter(x => x.t === 'SAS').reduce((n, x) => n + x.min, 0); ok(sec > 82 * 46 && sec < 82 * 52, `every minute belongs to a lineup (${Math.round(sec)} for one team)`);
  { const t = [], ft = { c: [0, 0], g: [0, 0] }; Object.values(boxes).forEach(x => [x.r.home, x.r.away].forEach(s => { const q = T.totals(s); t.push(q[B.tpm] / q[B.tpa]); })); const m = t.reduce((a, b) => a + b, 0) / t.length, sd = Math.sqrt(t.reduce((a, b) => a + (b - m) ** 2, 0) / t.length);
    Object.values(L.players).forEach(p => { const k = p.pos === 'C' ? 'c' : 'g'; ft[k][0] += p.st.b[B.fta]; ft[k][1] += p.st.b[B.fga]; });
    ok(m > 0.32 && m < 0.4 && sd > 0.085 && sd < 0.125, `threes come and go (${(m * 100).toFixed(1)}% a night, give or take ${(sd * 100).toFixed(1)})`); ok(ft.c[0] / ft.c[1] > ft.g[0] / ft.g[1], 'bigs get to the line more'); }
  ok(L.lot && L.lot.order.length >= 60 && L.moments.some(m => m.k === 'lottery' && new Date(m.d).getUTCMonth() === 4), 'the lottery is drawn in May, during the playoffs');
  const posts = L.wire.map(w => W.post(L, w)); ok(posts.length > 300 && posts.every(p => p.text && p.n && !/undefined|NaN/.test(p.text)) && posts.some(p => p.who === 'des' && /BYTHERIM/.test(p.text)) && new Set(posts.map(p => p.who)).size === 6, 'six accounts post the news, and the scoops are BYTHERIM’s');
  const wrong = L.po.series.some(s => s.g.some((id, i) => boxes[id].g.h !== ([0, 1, 4, 6].includes(i) ? s.hi : s.lo))); ok(!wrong, 'series go 2-2-1-1-1');
  const one = Object.values(L.players).sort((a, b) => b.st.b[0] - a.st.b[0])[0], x = T.line(L, one, one.st, lg);
  ok(x.per > 5 && x.per < 40 && x.usg > 8 && x.usg < 45 && x.ts > 0.4 && x.ts < 0.8, 'advanced numbers land in range');
  ok(JSON.stringify(L).length < 4.5e6, 'the save stays small');

  // ---------- the stat finder ----------
  const q = T.parse('players 27 or younger averaging 15+ points'); ok(q.rules.length === 2 && q.rules[0].k === 'age' && q.rules[0].v === 27 && q.rules[1].k === 'pts' && q.rules[1].v === 15 && !q.name, 'the search box reads ages and averages');
  const q2 = T.parse('Spurs guards 40% from three under $10M'); ok(q2.f.team === 'SAS' && q2.f.pos === 'G' && q2.rules.some(r => r.k === 'p3' && r.v === 0.4) && q2.rules.some(r => r.k === 'sal' && r.op === '<='), 'and teams, positions, percentages and salaries');

  // ---------- the page ----------
  const ROOT = path.join(RP, '..'), raw = fs.readFileSync(path.join(RP, 'nba.html'), 'utf8');
  ok(/<meta name="robots" content="noindex, nofollow">/.test(raw), 'the page is noindex'); ok(!/rp\/nba/.test(fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8')), 'and not in the sitemap');
  const files = require('child_process').execSync('git ls-files -co --exclude-standard', { cwd: ROOT, maxBuffer: 1e8 }).toString().split('\n').filter(f => /\.json$/.test(f));
  ok(!files.some(f => fs.existsSync(path.join(ROOT, f)) && /"kind":\s*"bytherim-nba-rp"/.test(fs.readFileSync(path.join(ROOT, f), 'utf8').slice(0, 1e7))), 'no roster file sits in the public repo');
  const dom = new JSDOM(raw.replace(/<script[\s\S]*?<\/script>/g, ''), { url: 'http://localhost/rp/nba.html', runScripts: 'outside-only', pretendToBeVisual: true }), w = dom.window, ctx = dom.getInternalVMContext();
  w.__NBA_NO_AUTOSTART = true; w.scrollTo = () => {}; w.confirm = () => true;
  let tell = null; w.BTR = { whenAdmin: fn => { tell = fn; } };
  ['calendar-core', 'nba-picks', 'draft-core', 'nba-core', 'nba-game', 'nba-impact', 'nba-drafts', 'nba-season', 'nba-stats', 'nba-offseason', 'nba-wire', 'court', 'cutscene', 'nba-moments', 'nba-rp', 'nba-summer', 'nba-pages'].forEach(f => vm.runInContext(fs.readFileSync(path.join(RP, 'js', f + '.js'), 'utf8'), ctx, { filename: f }));
  const U = w.NBARP, main = () => w.document.getElementById('main');
  await U.start(); tell(false);
  ok(/Coming soon/.test(main().textContent) && w.document.getElementById('nbaBand').hidden, 'visitors see Coming soon and no header');
  let blob = null; w.Cloud = { admin: true, user: { uid: 'u' }, getBlob: async () => null, putBlob: async (p, t) => { blob = [p, t]; } };
  await U.open(); ok(/Add the rosters/.test(main().textContent), 'an admin is asked for the roster file once');
  await U.takeFile({ text: async () => '{}' }); ok(/isn.t an NBA RP roster file/.test(main().textContent), 'other files are turned away');
  await U.takeFile({ text: async () => JSON.stringify(data) }); await new Promise(r => setTimeout(r, 50));
  ok(blob && blob[0] === 'league/nbarp', 'the rosters go to the admin-only part of the database'); ok(/Opening night/.test(main().textContent), 'the season opens on opening night');
  await U.play(); await U.play(Date.UTC(2029, 6, 30)); ok(U.L.phase === 'over', 'the season plays through to a champion from the page');
  // Every scene builds from a real season, and the file can be sent again.
  const scenes = {}; w.Cutscene.play = o => { scenes[o.label] = o.scenes.map(x => x.html).join(''); };
  U.L.moments.forEach(m => w.NBAMoments.play([m])); w.NBAMoments.play([{ k: 'tipoff' }]);
  const html = Object.values(scenes).join(' ');
  ok(Object.keys(scenes).length >= 10 && !/undefined|NaN|\[object/.test(html), `every cutscene is complete (${Object.keys(scenes).length} kinds)`);
  ok(/Returns/i.test(html) && /SuperSonics/.test(html) && /Player of the Month/.test(html), 'voting, the new teams and the players of the month have theirs');
  const wins = U.L.teams.SAS.rec.w, next = JSON.parse(JSON.stringify(data)); next.players.find(p => p.id === 'sas-0').hon = [['All-Star', [2024, 2025, 2026]]]; next.players.find(p => p.id === 'sas-0').wt = 251;
  await U.takeFile({ text: async () => JSON.stringify(next) });
  ok(U.L.teams.SAS.rec.w === wins && U.L.phase === 'over' && U.L.players['sas-0'].wt === 251, 'a new roster file can update the players and keep the season');
  w.location.hash = '#/player/sas-0'; await U.render(); await new Promise(r => setTimeout(r, 5));
  ok(/All-Star/.test(main().querySelector('.hon').textContent) && /2024/.test(main().querySelector('.hon').textContent), 'honors from before the sim are on his page');
  ok(/Percentile among/.test(main().textContent) && main().querySelectorAll('.pf-zones.pctl li').length === 4, 'shooting by area ranks him at his position');
  const bad = [];
  for (const h of ['', 'scores', 'scores/2028-12-25', 'race', 'race/standings', 'race/divisions', 'race/awards', 'awards/voting', 'teams', 'team/SAS', 'team/SAS/roster', 'team/SAS/stats', 'team/SAS/lineups', 'team/SAS/salaries', 'team/UTA/picks', 'team/SAS/schedule', 'players', 'player/sas-0', 'player/sas-0/stats', 'player/sas-0/splits', 'player/sas-0/impact', 'player/sas-0/contract', 'player/sas-0/log', 'players/classes', 'class/2026', 'playoffs/lottery', 'news', 'news/rumors', 'news/moves', 'news/numbers', 'stats', 'stats/impact', 'stats/lineups', 'stats/teams', 'stats/leaders', 'playoffs', `series/${U.L.po.series[14].id}`, 'awards', 'history', `game/${U.L.sched[0].id}`, `game/${U.L.sched[0].id}/plays`, `game/${U.L.sched[0].id}/team`, `game/${U.L.sched[0].id}/watch`, 'game/2028-star']) {
    w.location.hash = `#/${h}`; await U.render(); await new Promise(r => setTimeout(r, 5));
    const t = main().textContent; if (/couldn’t be drawn|undefined|NaN|\[object|null/.test(t) || t.length < 60) bad.push(`${h}: ${(t.match(/.{20}(couldn’t be drawn|undefined|NaN|\[object|null).{30}/) || [t.slice(0, 60)])[0]}`);
  }
  ok(!bad.length, 'every page draws' + (bad.length ? ` (${bad.join(' | ')})` : ''));
  ok(!/\brating\b(?!s?\s*with)/i.test(main().textContent.replace(/Net rating/gi, '')), 'player ratings stay hidden');
  // Streaks and knocks say so on the page.
  { const p = U.L.players['sas-1'], was = U.L.phase, keep = [p.l5, p.nag, p.inj]; U.L.phase = 'season'; p.inj = null; p.l5 = Array.from({ length: 5 }, () => [45, 16, 22]); p.nag = { what: 'Sore left ankle', until: U.L.date + DAY };
    const n = U.formNote(p); ok(/Hot: 45\.0 points on 73%/.test(n) && /Playing through a sore left ankle/.test(n) && /Heating up/.test(U.formBox()), 'a hot streak and a nagging knock are noted');
    [p.l5, p.nag, p.inj] = keep; U.L.phase = was; }
  // The court: every stored event turns into a play, and the big calls are rare and right.
  const tally = { games: 0, shots: 0, dunk: 0, rim: 0, winner: 0, buzzer: 0, run: 0 };
  let right = true;
  for (const g of U.L.sched.slice(0, 120)) {
    w.location.hash = `#/game/${g.id}/watch`; await U.render(); await U.startWatch(g.id);
    const W = U.watch; if (!W || !W.court) continue; clearTimeout(W.timer); tally.games++;
    let won = 0;
    W.E.forEach((e, k) => { const p = U.toPlay(k); if (!p) return; if (p.kind === 'shot') tally.shots++; if (p.dunk && p.made) tally.dunk++; if (e.code === 'R') tally.rim++; if (p.run) tally.run++; if (p.buzzer) tally.buzzer++; if (p.winner) { won++; tally.winner++; if ((p.side === 'home') !== (W.row.r.home.score > W.row.r.away.score)) right = false; } });
    if (won > 1) right = false;
    if (tally.games === 1) { U.watchSkip('q'); U.animate(0); U.watchSkip('end'); right = right && !!main().querySelector('#wCourt svg') && /Final/.test(main().querySelector('#wCourt').textContent); }
  }
  ok(tally.games === 120 && tally.shots > 10000 && right, 'the watch view plays on the court, and a game has at most one winner, by the winners');
  ok(tally.dunk > tally.rim * 0.08 && tally.dunk < tally.rim * 0.45 && tally.winner > 0 && tally.winner < 30 && tally.buzzer < tally.games * 0.6 && tally.run / tally.games < 5, `dunks, winners and runs stay special (${(tally.dunk / tally.games).toFixed(1)} dunks, ${tally.winner} winners, ${tally.buzzer} buzzer beaters, ${(tally.run / tally.games).toFixed(1)} runs a game)`);
  w.location.hash = ''; clearTimeout((U.watch || {}).timer); U.watch = null;

  // ---------- the summer, step by step, with a college save beside it ----------
  const save = { intlSeed: 1, currentYear: 2028, ncaaDone: true, proPlayers: [], nbaLeagues: {}, draftDeclarations: Array.from({ length: 40 }, (_, i) => ({ id: `c${i}`, name: `College Man ${i}`, pos: ['PG', 'SG', 'SF', 'PF', 'C'][i % 5], school: 'State', class: 'FR', boardRank: i + 1, ppg: '18.0', rpg: '5.0', apg: '3.0' })) };
  w.db = { teams: { count: async () => 1, toArray: async () => [] }, players: { toArray: async () => [] }, leagueState: { get: async () => save, update: async (_, patch) => { Object.assign(save, patch); } } };
  const pages = [], seen = [];
  const draw = async h => { w.location.hash = `#/${h}`; await U.render(); await new Promise(r => setTimeout(r, 5)); const t = main().textContent; if (/couldn’t be drawn|undefined|NaN|\[object|null/.test(t) || t.length < 40) pages.push(`${h}: ${(t.match(/.{20}(couldn’t be drawn|undefined|NaN|\[object|null).{30}/) || [t.slice(0, 60)])[0]}`); return t; };
  ok(/Retirements/.test(w.document.getElementById('simWeekBtn').textContent) || (await draw('offseason'), /Retirements/.test(w.document.getElementById('simWeekBtn').textContent)), 'when the season ends the button turns to the summer');
  Object.keys(scenes).forEach(k => delete scenes[k]); w.NBAMoments.on = () => true;
  while (U.summerNext()) {
    const key = U.summerNext()[0];
    if (key === 'draft') {
      // The college class is waiting, so the draft goes to the Draft RP by itself.
      const quiet = console.error; console.error = () => {}; await U.summerStep(); console.error = quiet;
      ok(U.summerNext()[0] === 'draft' && w.localStorage.getItem('bytherim-nba-draft') === '2029', 'the draft is held in the Draft RP');
      save.draftHistory = [{ year: 2029, picks: U.L.off.lottery.order.slice(0, 40).map((t, i) => ({ ...save.draftDeclarations[i], pick: i + 1, team: { id: t }, year: 2029 })) }];
      await U.draftHeld(); await new Promise(r => setTimeout(r, 10)); seen.push(key);
      ok(U.L.off.draft.length === 40 && U.L.off.draft[0].t === U.L.off.lottery.order[0], 'and its picks join their teams on the way back');
    } else { await U.summerStep(); await new Promise(r => setTimeout(r, 10)); seen.push(key); }
    if (key === 'retire') {
      const gone = U.L.off.retired.filter(r => U.L.players[r.id]).find(r => r.notable) || U.L.off.retired[0], was = U.L.highs.pts[0];
      U.L.highs.pts[0] = [99, gone.id, was[2]];
      U.L.wire.push({ d: U.L.date, k: 'Test', t: gone.t, x: 'A note.', p: gone.id });
      for (const h of ['history', 'awards', 'stats/leaders', 'playoffs', `player/${gone.id}`, `player/${gone.id}/contract`, `game/${U.L.sched[0].id}`, 'players']) await draw(h);
      ok((await draw(`player/${gone.id}`)).includes('Retired') && !U.P().some(p => p.id === gone.id), 'someone who has retired still has his page, and no place on the lists');
      const before = Object.keys(scenes).length; U.L.moments.forEach(m => w.NBAMoments.play([m]));
      ok(Object.keys(scenes).length >= before + 10 && !/undefined|NaN/.test(Object.values(scenes).join(' ')), 'the season’s scenes can still be watched over the summer');
    }
    if (key !== 'camp') await draw(`offseason/${key}`);
    if (key === 'retire') {
      const lot = save.nbaLeagues.rp2029, DC = require('../js/draft-cycle.js');
      ok(lot && lot.order.join() === U.L.off.lottery.order.join() && lot.winners.every(x => x.name && x.logo) && save.nbaLeagues[2029].length === 32 && DC.runLottery({ preset: lot }) === lot, 'the lottery drawn here is the one the Draft RP uses');
      for (const h of ['', 'race/standings', 'teams', 'history', 'playoffs/lottery']) await draw(h);
    }
    if (key === 'freeagency') {
      // A man who has changed teams keeps his old one on the season he had there.
      const m = U.L.off.moves.find(x => x.type === 'signed' && x.from && U.L.players[x.id].st.gp && U.L.players[x.id].t !== x.from), p = U.L.players[m.id];
      await draw(`player/${p.id}`);
      const row = [...main().querySelectorAll('table.nt tr')].find(r => r.cells[0] && r.cells[0].textContent === '2028-29');
      ok(row && row.cells[1].innerHTML.includes(`#/team/${m.from}"`) && !row.cells[1].innerHTML.includes(`#/team/${p.t}"`), 'a player who moves keeps his old team’s logo on last season');
    }
    if (key === 'summer' && U.L.off.summer.live && seen.filter(k => k === 'summer').length === 7) {
      const g = U.L.off.summer.sched.find(x => U.L.off.summer.res[x.id]);
      for (const h of ['offseason/summer/stats', 'offseason/summer/standings', 'offseason/summer/rosters', `game/${g.id}`, `game/${g.id}/watch`, `game/${g.id}/team`]) await draw(h);
      w.location.hash = ''; clearTimeout((U.watch || {}).timer); U.watch = null;
      const st = U.L.off.summer.st, one = Object.keys(st).find(i => U.L.players[i].st.gp === 0);
      ok(one && st[one].gp > 0, 'Summer League keeps numbers of its own');
    }
    if (key === 'expansion') for (const h of ['team/SEA', 'team/LVS/roster', 'players']) await draw(h);
    if (key === 'draft') ok(U.L.off.draft.some(d => /^College Man/.test(U.L.players[d.id].n)), 'the college class is the draft class');
  }
  ok([...new Set(seen)].join() === 'retire,expansion,draft,options,freeagency,summer,trades,camp' && seen.filter(k => k === 'summer').length >= 12, `the summer runs in order (${seen.join()})`);
  const shown = Object.values(scenes).join(' ');
  ok(Object.keys(scenes).length >= 7 && !/undefined|NaN|\[object/.test(shown), `each step has its cutscene (${Object.keys(scenes).join(', ')})`);
  const N = U.L, S2 = w.NBASeason, size = t => Object.values(N.players).filter(p => p.t === t).length;
  ok(N.season === 2029 && N.label === '2029-30' && N.phase === 'season' && S2.ids().length === 32 && N.sched.length === 1312, 'then it is 2029-30, with 32 teams and 1,312 games');
  ok(S2.ids().every(t => size(t) >= 13 && size(t) <= 18 && Object.values(N.players).filter(p => p.t === t && p.ct !== 'T').length <= 15 && Object.values(N.players).filter(p => p.t === t && p.ct === 'T').length <= 3), 'every roster is full and none is over');
  ok(N.seasons[N.seasons.length - 1].y === '2028-29' && N.lastOff && !N.off, 'last season is in the book and last summer is on record');
  const vet = Object.values(N.players).find(p => p.hist && p.hist.some(h => h.y === '2028-29'));
  ok(vet && vet.hist.filter(h => h.y === '2028-29').length === 1, 'and on each player’s record');
  for (const h of ['', 'offseason', 'offseason/draft', 'offseason/trades', 'offseason/summer', 'offseason/freeagency', 'team/SEA', 'team/LVS/picks', 'players', 'stats', 'history', 'awards', `player/${vet.id}`]) await draw(h);
  ok(U.past(1) === '2028-29' && U.leaders('pts').length === 5 && U.leaders('pts')[0][1] > 20, 'before opening night the leaders are last season’s');
  w.Cutscene.enabled = () => false;
  await U.play(); await U.play(S2.nextDate(U.L) + 40 * DAY);
  ok(U.L.day > 20 && Object.values(U.L.teams).some(t => t.rec.w > 10), 'the second season plays');
  for (const h of ['', 'race/standings', 'stats/leaders', 'team/SEA/schedule']) await draw(h);
  await U.play(Date.UTC(2030, 6, 30)); await U.finishSummer();
  ok(U.L.season === 2030 && U.L.phase === 'season' && S2.ids().length === 32, 'a second summer can be run in one go');
  for (const h of ['', 'offseason', 'offseason/retire', 'history']) await draw(h);
  ok(!pages.length, 'every offseason page draws' + (pages.length ? ` (${pages.join(' | ')})` : ''));
  w.close();
  process.exit(process.exitCode || 0);
})().catch(e => { console.error(e); process.exit(1); });

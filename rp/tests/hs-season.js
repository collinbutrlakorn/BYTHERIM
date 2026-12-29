// The high-school side of a season: recruit rankings that move and land
// on the sheet's final ranking, commitments spread over the season, late
// reclassifications, the McDonald's / Jordan Brand / Hoop Summit games,
// and uncommitted internationals turning pro and entering the draft.
const fs = require('fs');
const path = require('path');
const { boot, playSeason, ok } = require('./harness');

const FIX = path.join(__dirname, 'fixtures');

(async () => {
  const roster = fs.readFileSync(path.join(FIX, 'roster.csv'), 'utf8');
  const recruits = fs.readFileSync(path.join(FIX, 'recruits.csv'), 'utf8');
  const { Sim, window: w } = boot({ roster, recruits });
  const HS = w.HSCore;

  // ---------- the rules, on their own ----------
  const cls = Array.from({ length: 60 }, (_, i) => ({ name: `Player ${i + 1}`, recClassYear: 2029, rsci: i + 1, rating: 90 - i * 0.3, state: 'TX', school: 'Duke' }));
  const final = HS.rankClass(cls, 1);
  ok(cls.every(r => final.get(r) === r.rsci), 'at the end of the season the ranking is exactly the sheet\'s');
  const early = HS.rankClass(cls, 0.5);
  ok(cls.some(r => early.get(r) !== r.rsci), 'at the start of the senior season it is not');
  ok([...early.values()].sort((a, b) => a - b).every((v, i) => v === i + 1), 'mid-season ranks run 1..N with no gaps');
  const moves = cls.map(r => Math.abs(early.get(r) - r.rsci));
  ok(moves.filter(m => m >= 20).length >= 1 && moves.filter(m => m <= 5).length >= cls.length / 2, 'most players move a few spots; a few move a lot');

  ok(cls.some(r => !HS.commitVisible(r, 0.5)) && cls.some(r => HS.commitVisible(r, 0.5)), 'some commitments are public by the senior season, some are not');
  ok(cls.every(r => HS.commitVisible(r, 1)), 'every commitment is public at the end');
  const at = cls.map(HS.commitAt);
  ok(at.some(a => a < 0.5) && at.some(a => a > 0.9), 'commitments spread from the junior year to the spring');

  const kam = { name: 'Kameron Jackson', recClassYear: 2029, rsci: 4, dob: '12/12/2011' };
  ok(HS.reclassFrom(kam) === 2030, 'Kameron Jackson reclassifies from 2030');
  ok(HS.reclassFrom({ name: 'Grant Elliot', recClassYear: 2029, rsci: 10, dob: '6/2/2011' }) === 2030, 'so does Grant Elliot');
  ok(HS.reclassFrom({ name: 'Louie Pierce', recClassYear: 2030, rsci: 22 }) === 2031, 'and Louie Pierce, 2031 to 2030');
  ok(HS.reclassFrom({ name: 'Young Guy', recClassYear: 2031, rsci: 40, dob: '10/2/2013' }) === 2032, 'a ranked player born after August 31 of his year is young for his class');
  ok(HS.reclassFrom({ name: 'Normal Guy', recClassYear: 2031, rsci: 40, dob: '6/2/2013' }) === null, 'one born in the normal window is not');
  ok(HS.reclassFrom({ name: 'Sheet Says', recClassYear: 2031, reclassFrom: 2032 }) === 2032, 'a Reclass column in the sheet is honored');
  ok(HS.reclassFrom({ name: 'Leo Newsom', recClassYear: 2030, rsci: 2, dob: '10/12/2012', allStar: { mcd: true } }) === null,
    'a McDonald\'s All-American is never a reclass, however young');
  ok(HS.currentClass(kam, 2028, 0.2) === 2030 && HS.currentClass(kam, 2028, 1) === 2029, 'he is listed in 2030 until late in the season, then in 2029');

  const intl = Array.from({ length: 14 }, (_, i) => ({ name: `Intl ${i}`, recClassYear: 2029, rsci: null, rating: 85 - i, state: 'INT', school: '' }));
  const noFlags = HS.selectRosters(cls.concat(intl), 2029, []);
  ok(noFlags.mcd.length === 24 && noFlags.mcd.every(r => r.rsci <= 35), 'with nothing in the sheet, 24 McDonald\'s All-Americans come from the top 35');
  ok(noFlags.mcd.filter(r => r.rsci <= 15).length >= 12, '...leaning toward the top of it');
  ok(noFlags.jbc.length === 24 && noFlags.jbc.every(r => r.rsci <= 75), 'the Jordan Brand Classic takes 24 from the top 75');
  ok(noFlags.nhs.usa.length === 12 && noFlags.nhs.usa.every(r => r.rsci <= 30 && !HS.isInternational(r)), 'Hoop Summit: 12 Americans from the top 30');
  ok(noFlags.nhs.world.length === 12 && noFlags.nhs.world.every(HS.isInternational), '...against 12 internationals');
  const flaggedCls = cls.map((r, i) => ({ ...r, allStar: { mcd: i >= 20 && i < 44, jbc: false, nhs: false } }));
  const withFlags = HS.selectRosters(flaggedCls, 2029, []);
  ok(withFlags.mcd.map(r => r.rsci).join() === noFlags.mcd.map(r => r.rsci).join(), 'the sheet\'s accolades column names no one: the sim picks');
  const ew = HS.splitEastWest(noFlags.mcd.map((r, i) => ({ ...r, state: ['CA', 'NY', 'TX', 'FL'][i % 4] })));
  ok(ew.East.length === 12 && ew.West.length === 12, 'East and West, 12 a side');

  ok(HS.turnsPro({ state: 'INT', school: '' }) && HS.turnsPro({ state: 'INT', school: 'Real Madrid' }, n => n === 'Duke'), 'an uncommitted international, or one signed with a club, turns pro');
  ok(!HS.turnsPro({ state: 'INT', school: 'Duke' }, n => n === 'Duke') && !HS.turnsPro({ state: 'TX', school: '' }), 'one committed to a college, or an American, does not');
  const line = HS.proLine({ name: 'X', recClassYear: 2029, rating: 85, recRating: 94, pos: 'SF' }, 2028, 0);
  const st0 = HS.proStats(line, 0), st1 = HS.proStats(line, 1);
  ok(st0.gp === 0 && st1.gp >= 30 && parseFloat(st1.ppg) > 2 && parseFloat(st1.ppg) < 16 && parseFloat(st1.mpg) < 30,
    `a teenage pro's line is modest against grown men (${st1.ppg} ppg in ${st1.mpg} mpg)`);

  const DC = w.DraftCore;
  ok(DC.ageEligible({ dob: '12/31/2010' }, 2029) && !DC.ageEligible({ dob: '1/1/2011' }, 2029) && DC.ageEligible({}, 2029),
    'the 2029 draft takes players born in 2010 or earlier');
  const box = n => Array.from({ length: n }, (_, i) => ({ min: i < 9 ? 20 + (i < 5 ? 14 : 0) + i : 0 }));
  const fitted = w.GameCore.fitMinutes(box(12));
  ok(fitted.reduce((t, b) => t + b.min, 0) === 200 && fitted.every(b => b.min <= 40) && fitted.slice(9).every(b => b.min === 0),
    'a box score is fitted to 200 minutes, nobody over 40, nobody who sat put in');

  // ---------- a season ----------
  await Sim.init();
  await Sim.startNewGame();
  const incoming = Sim.getIncomingRecruitClassYear();
  const view0 = Sim.hsClassView(incoming);
  ok(view0.length > 50 && view0.some(e => e.school) && view0.some(e => !e.school && !e.club), 'preseason: some of the class has committed, some has not');
  const draftYear = Sim.upcomingDraftYear();
  ok(Sim.state.proPlayers.every(p => Number(p.recClassYear) + 1 <= draftYear && DC.ageEligible(p, draftYear)),
    `pros are in the draft the year after their class, and old enough (${Sim.state.proPlayers.map(p => p.name + ' ' + p.recClassYear).join(', ')})`);
  ok((Sim.state.proPlayers || []).length > 0 && Sim.state.proPlayers.every(p => p.isPro && p.conference === 'Pro' && p.club),
    `uncommitted internationals are playing pro (${Sim.state.proPlayers.map(p => `${p.name}, ${p.club}`).slice(0, 3).join('; ')})`);
  ok(!Sim.state.activePlayers.some(p => p.isPro), 'no pro is on a college roster');

  // Stars: the 5-star count starts low and never passes the sheet's.
  const finalFive = Sim.state.allRecruits.filter(r => !r.fromOthers && Number(r.recClassYear) === incoming && Number(r.rsci) > 0 && Number(r.stars) >= 5).length;
  const fiveNow = view0.filter(e => e.rank && e.stars === 5).length;
  ok(fiveNow <= finalFive && fiveNow >= Math.min(15, finalFive), `preseason 5-stars (${fiveNow}) sit between 15 and the class's real count (${finalFive})`);
  const rankedStars = view0.filter(e => e.rank).map(e => e.stars);
  ok(rankedStars.every((v, i) => i === 0 || v <= rankedStars[i - 1]), 'stars follow the current ranking: 5-stars on top');

  // A recruit opens as a recruit, not as an empty college profile.
  const rec = view0.find(e => e.rank).r;
  ok(Sim.isUpcomingRecruit(rec), 'an incoming recruit is recognised as one');
  const card = Sim.renderRecruitCard(rec);
  ok(card.includes(rec.name) && card.includes('Class of') && !card.includes('Box Score') && !card.includes('<img src="../emptypfpicon'), 'his card shows his current standing, no college stats and no photo');

  // Tip times: the East tips before the West.
  const slate = Sim.upcomingSlate();
  const east = slate.find(g => Sim.tzOf(g.home) === 0), west = slate.find(g => Sim.tzOf(g.home) === 3);
  if (east && west) {
    const evening = r => { const m = Sim.tipMinutes(r) - Sim.tzOf(r.home) * 60; return m >= 18 * 60; };
    ok(slate.filter(evening).filter(g => Sim.tzOf(g.home) === 3).every(w => slate.filter(evening).filter(g => Sim.tzOf(g.home) === 0).every(e2 => Sim.tipMinutes(e2) < Sim.tipMinutes(w))),
      'evening games tip in the East before the West Coast');
  }
  ok(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), (Oct|Nov|Dec|Jan|Feb|Mar) \d{1,2} · \d{1,2}:\d{2} (AM|PM) ET$/.test(Sim.tipLabel(slate[0])), `tip times read like "${Sim.tipLabel(slate[0])}"`);

  for (let i = 0; i < 4; i++) await Sim.simulateWeek();
  ok(Sim.buildUniverseSnapshot().draft.pool.some(p => p.isPro && p.draftClass && p.dob !== undefined), 'mid-season, the Draft RP\'s live pool carries the pros');
  ok(await playSeason(Sim), 'season played');
  const teamGames = {};
  let maxMin = 0;
  Sim.state.activePlayers.forEach(p => (p.gameLog || []).forEach(l => {
    const k = `${p.school}|${l.week}|${l.phase}|${l.opponent}`;
    teamGames[k] = (teamGames[k] || 0) + (l.min || 0);
    maxMin = Math.max(maxMin, l.min || 0);
  }));
  const sums = Object.values(teamGames);
  const badG = Object.entries(teamGames).filter(([k, v]) => v !== 200).slice(0, 3);
  ok(sums.every(v => v === 200) && maxMin <= 40, `every team plays exactly 200 minutes a game, nobody over 40 (${sums.length} team-games, max ${maxMin})${badG.length ? ' bad: ' + JSON.stringify(badG) : ''}`);
  const guards = Sim.state.activePlayers.filter(p => ['PG', 'CG', 'G'].includes(p.pos) && p.stats && parseFloat(p.stats.fga) >= 4);
  ok(guards.every(p => parseFloat(p.stats.threePar) <= 0.6), `no point or combo guard takes 60% of his shots from three (max ${Math.max(...guards.map(p => parseFloat(p.stats.threePar))).toFixed(3)})`);
  const someTeam = Sim.state.teams.find(t => (t.roster || []).length);
  ok(['2P', '2PA', '2P%'].every(h => Sim.renderTeamPlayerTable(someTeam, 'box').includes(`>${h}<`)), 'team rosters show 2P, 2PA and 2P%');
  const fiveEnd = Sim.hsClassView(incoming).filter(e => e.rank && e.stars === 5).length;
  ok(fiveEnd === finalFive, `after the title game the class has exactly its ${finalFive} 5-stars`);
  const cal = Sim.state.hsCalendar;
  ok(cal && cal.year === Sim.state.year && (cal.wire || []).length > 10, `the recruiting wire filled up over the season (${(cal.wire || []).length} items)`);
  ok(cal.wire.some(x => x.kind === 'commit'), 'commitments came in during the season');
  // All three during the NCAA Tournament: McDonald's with the First Round,
  // Jordan Brand with the Second Round, the Hoop Summit with the Sweet 16.
  ok(['mcd', 'jbc', 'nhs'].every(k => cal.events[k] && cal.events[k].result), 'all three all-star games are played before the season ends');
  ok(cal.events.mcd.round === 1 && cal.events.jbc.round === 2 && cal.events.nhs.round === 3,
    `played in NCAA rounds 1, 2 and 3 (${['mcd', 'jbc', 'nhs'].map(k => cal.events[k].round).join(', ')})`);
  const reveal = Sim.allStarRosterReveal(cal.events.mcd.rosters);
  ok(reveal.length === 2 && reveal.every(t => t.players.length === 12 && t.logo) && /spot-roster/.test(Sim.rosterRevealHTML(reveal)), 'the roster announcement card lists both teams');
  ['mcd', 'jbc', 'nhs'].forEach(k => {
    const e = cal.events[k];
    const teams = e ? Object.keys(e.rosters) : [];
    ok(e && e.result && teams.length === 2 && teams.every(t => e.rosters[t].length === 12),
      `${HS.EVENTS[k].name}: two teams of 12, played (${e && e.result ? `${e.result.home.name} ${e.result.home.score}, ${e.result.away.name} ${e.result.away.score}` : 'not played'})`);
    ok(e.result.home.score > 80 && e.result.away.score > 80, `${HS.EVENTS[k].short} is an all-star shootout, not a grind`);
    ok(e.result.mvp && [e.result.home, e.result.away].some(t => t.lines.some(l => l.id === e.result.mvp.id)), `${HS.EVENTS[k].short} has an MVP from the game`);
    const g = Sim.allStarLiveGame(k);
    ok(g && g.events[g.events.length - 1].h === e.result.home.score && g.events[g.events.length - 1].a === e.result.away.score,
      `${HS.EVENTS[k].short} can be watched in Game Center, ending on the real score`);
  });
  const nhs = cal.events.nhs.rosters;
  const byId = new Map(Sim.state.allRecruits.map(r => [r.id, r]));
  const abroad = id => HS.isInternational(byId.get(id)) || HS.isForeignBorn(byId.get(id));
  ok(nhs.World.every(abroad) && !nhs.USA.some(abroad), 'Hoop Summit: USA against the World');

  const viewF = Sim.hsClassView(incoming);
  // The high-school season moves players a few spots; the top holds.
  const fin = viewF.filter(e => e.rank), sheetTop = fin.filter(e => Number(e.r.rsci) <= 10);
  ok(fin.find(e => Number(e.r.rsci) === 1).rank === 1 && sheetTop.every(e => e.rank <= 10), 'after the title game the sheet\'s #1 and top 10 are still the #1 and the top 10');
  ok(fin.filter(e => Number(e.r.rsci) <= 100).every(e => Math.abs(e.rank - Number(e.r.rsci)) <= 20), '...and the rest of the top 100 finished close to the sheet');
  ok(viewF.filter(e => HS.committedTo(e.r) && !e.pro).every(e => e.school === HS.committedTo(e.r)), '...and every commitment is public');

  const board = Sim.computeDraftBigBoard(120);
  ok(board.some(e => e.player.isPro), `pros are on the draft board (${board.filter(e => e.player.isPro).map(e => `#${board.indexOf(e) + 1} ${e.player.name}`).join(', ')})`);
  const snap = Sim.buildUniverseSnapshot();
  const proDeclared = (Sim.state.draftDeclarations || []).some(d => d.isPro);
  ok(!proDeclared || snap.draft.pool.some(p => p.isPro && p.draftClass), 'the Draft RP\'s published pool carries the pros who declared');

  const di = Sim.OFFSEASON_STAGES.findIndex(s => s.key === 'draft');
  for (let i = 0; i <= di; i++) await Sim.simulateWeek();
  const draftedPros = (Sim.state.draftResults || []).filter(r => Sim.state.proPlayers.some(p => p.id === r.id));
  { let g = 0; while (Sim.state.ncaaDone && g++ < 40) await Sim.simulateWeek(); }
  ok(!Sim.state.proPlayers.some(p => draftedPros.some(d => d.id === p.id)), `drafted pros leave the pro pool (${draftedPros.map(d => '#' + d.pick + ' ' + d.name).join(', ') || 'none drafted'})`);
  ok(!Sim.state.activePlayers.some(p => p.isPro), 'and no pro ever joins a college roster');

  // Players who left can still be looked up, with their last season.
  const hist = (Sim.state.draftHistory || []).find(h => h.year === draftYear);
  ok(hist && hist.picks.every(pk => pk.stats && pk.stats.gp !== undefined && pk.stats.p40pts !== undefined), 'each pick keeps his full final stat line with the draft');
  ok(hist.board.every(b => b.stats), '...and so does the final big board');
  const gone = hist.picks.find(pk => !Sim.state.activePlayers.some(p => p.id === pk.id));
  const ref = gone && Sim.findPlayerRef(gone.id);
  ok(ref && ref.departed && ref.stats && ref.stats.gp > 0 && (ref.seasonHistory || []).length >= 1, `a drafted player's profile is still there (${gone && gone.name})`);
  const html = Sim.renderPlayerPage(ref);
  ok(html.includes(ref.name) && html.includes('Left for the') && html.includes('Per 40'), 'his page shows why he left and his full final season');
  ok(Sim.state.hsCalendar.year === Sim.state.year && Object.keys(Sim.state.hsCalendar.events).length === 0, 'the new season starts a new high-school calendar');

  console.log('\nHigh-school season verified.');
  process.exit(0);
})().catch(e => { console.error(e.stack || e.message); process.exit(1); });

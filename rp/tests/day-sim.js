// The season a day at a time: every game on its date, nobody plays twice in
// a day, the poll only on a week's last day, and March split into its days.
const { boot, ok } = require('./harness');
(async () => {
  const { Sim, window: w } = boot();
  w.__BTR_AUTO_DRAFT = true; w.__BTR_AUTO_SUMMER = true; w.__BTR_NO_CUTSCENES = true;
  const C = w.CalendarCore, d = w.document;
  await Sim.init();
  await Sim.startNewGame();
  const S = Sim.state;
  const btn = () => d.getElementById('simWeekBtn').innerText;
  const at = g => Sim.gameTime(Sim.refOf(g));

  const first = Sim.nextSimDay();
  ok(first != null && btn() === `Sim ${C.long(first)}`, `the button names the day: ${btn()}`);
  let days = 0, lastP = 0, lastT = 0, commits = 0, polls = 0;
  const ms = [];
  const step = async () => {
    const t = Sim.nextSimDay(), before = new Set(S.schedule.filter(g => g.played).map(g => g.id)), poll = JSON.stringify(S.teams.map(x => x.apRank)), wk = Sim.pollWeek();
    const t0 = Date.now();
    await Sim.simulateDay();
    ms.push(Date.now() - t0);
    const now = S.schedule.filter(g => g.played && !before.has(g.id));
    days++;
    if (S.regularSeasonDone && !now.length) return;
    if (!now.length || now.some(g => at(g) !== t)) throw new Error(`FAILED: ${C.long(t)} played ${now.length} games, some on another day`);
    const on = now.flatMap(g => [g.home, g.away]);
    if (new Set(on).size !== on.length) throw new Error(`FAILED: a team played twice on ${C.long(t)}`);
    if (t <= lastT) throw new Error('FAILED: the calendar went backwards');
    if (S.lastDay !== t) throw new Error('FAILED: the last day played is remembered');
    if (Sim.pollWeek() === wk && JSON.stringify(S.teams.map(x => x.apRank)) !== poll) throw new Error('FAILED: the poll moved midweek');
    if (Sim.pollWeek() !== wk) polls++;
    lastT = t;
    const p = Sim.seasonProgress();
    if (p < lastP - 1e-9) throw new Error(`FAILED: season progress went backwards (${lastP} to ${p})`);
    lastP = p;
  };
  await step();
  ok(S.weekOpen && S.week === 1 && /^Sim /.test(btn()), 'one day opens week 1 and leaves the rest of it');
  ok(Sim.slimCheck === undefined && S.lastDaySummary && S.lastDaySummary.games > 0, `the day is summed up (${S.lastDaySummary.games} games)`);
  while (S.week < 5 || S.weekOpen) await step();
  ok(polls === 5, 'the poll came out once a week');
  ok(S.mtes.filter(e => e.week <= 5).every(e => e.done), 'tournaments play a round a day and finish in their week');
  // The rest of a week, and several days at once.
  await step();
  await Sim.simulateWeek();
  ok(S.week === 6 && !S.weekOpen, 'simulateWeek finishes an open week');
  const two = Sim.weekDayList(7)[3];
  await Sim.simThrough(two);
  ok(S.weekOpen && S.lastDay <= two && Sim.nextSimDay() > two, 'simulating to a date stops there');
  ok(Sim.skipReached('conf') === false, 'an open week still counts as unfinished');
  await Sim.skipTo('confT');
  ok(S.regularSeasonDone && /^Sim /.test(btn()), 'skipping ahead still works');

  // Conference tournaments: one day per round.
  const confDays = [];
  while (!S.confChampsDone) { const t = Sim.nextSimDay(); confDays.push(C.long(t)); await Sim.simulateDay(); ok(S.lastDay === t, `${C.long(t)}: conference tournaments`); }
  ok(confDays.length >= 4 && confDays.length <= 5 && /^Sat/.test(confDays[confDays.length - 1]), `they run ${confDays[0]} to ${confDays[confDays.length - 1]}`);
  ok(Object.values(S.confTournaments).every(b => b.champion), 'every league has a champion');

  // The NCAA Tournament.
  const seen = [];
  while (!S.ncaaDone && seen.length < 20) {
    const t = Sim.nextSimDay(), today = Sim.upcomingNcaaGames().filter(g => g.at === t);
    await Sim.simulateDay();
    const all = Sim.state.ncaaTournament, games = all.playIn.concat(all.rounds.flat(), all.today ? all.today.games.filter(Boolean) : []);
    if (!today.every(g => games.some(x => [x.teamA.school, x.teamB.school].includes(g.home) && [x.teamA.school, x.teamB.school].includes(g.away)))) throw new Error('FAILED: a game listed for ' + C.long(t) + ' wasn\'t played');
    const g = today[0];
    if (Sim.gameTime({ ...g, phase: 'ncaa' }) !== t) throw new Error('FAILED: a played game keeps its date');
    seen.push(`${C.long(t)} (${today.length})`);
    const slim = Sim.serializeBracket(all);
    if (all.today && (!slim.today || slim.today.games.filter(Boolean).length !== all.today.games.filter(Boolean).length)) throw new Error('FAILED: a half-played round is saved');
    Sim.updatePostseasonTab(); Sim.updateDashboard();
  }
  console.log('   ' + seen.join(', '));
  ok(seen.length === 11 && /\(4\)/.test(seen[0]) && /\(16\)/.test(seen[1]) && /\(16\)/.test(seen[2]) && /\(1\)$/.test(seen[10]), 'First Four, two days a round, then the Final Four and the title game');
  ok(S.ncaaTournament.rounds.map(r => r.length).join() === '32,16,8,4,2,1' && S.ncaaTournament.champion, 'the bracket is complete');
  ok(/Offseason/.test(btn()), 'then the offseason');
  ms.sort((a, b) => a - b);
  console.log(`   ${days} days, median ${ms[ms.length >> 1]} ms, slowest ${ms[ms.length - 1]} ms`);
  console.log('\nDay-by-day sim verified.');
  process.exit(0);
})().catch(e => { console.error(e.stack || e); process.exit(1); });

// The transfer rules, the portal's effect on recruiting, junior-college
// players, one set of all-star rosters and the Trapezoid of Excellence.
const { boot, playSeason, playOffseason, ok } = require('./harness');
const TC = require('../js/transfer-core.js');
const TZ = require('../js/trapezoid.js');

(async () => {
  const p = (cls, schools, redshirts = 0) => ({ class: cls, collegeHistory: schools, redshirts: Array(redshirts).fill({}) });
  ok(TC.ruleFor(p('SO', ['A'])).free, 'the first transfer is free');
  ok(!TC.ruleFor(p('SO', ['A', 'B'])).free, 'a second one costs a season');
  ok(TC.ruleFor(p('SR', ['A', 'B'])).free, 'unless it\'s for his fifth season');
  ok(TC.ruleFor(p('SO', ['A', 'B']), { coachLeft: true }).free, 'or his coach left');
  ok(TC.hasSeasonLeft(p('SR', ['A'])) && !TC.hasSeasonLeft(p('SR', ['A'], 1)) && !TC.hasSeasonLeft(p('GR', ['A'])), 'five seasons in all, redshirts included');

  const { Sim, window: w } = boot();
  await Sim.init(); await Sim.startNewGame();
  await playSeason(Sim);
  const T = Sim.trapezoid();
  const n = T.rows.filter(r => TZ.inside(r, T.zone)).length;
  ok(T.zone && n >= 5 && n <= 14, `a handful of teams make the Trapezoid (${n})`);
  ok(new Set(T.rows.map(r => r.tempo)).size > 40, 'teams play at different tempos');
  const best = { ovr: 85, net: T.zone.floor + 5, tempo: 67.5 }, fast = { ...best, tempo: 76 };
  ok(TZ.margin(best, fast, T.zone) > 0, 'a team in it is favoured over an equal one outside');

  // A player who has already moved once goes again: he sits, and it counts.
  const S = Sim.state;
  const mover = S.teams.find(t => t.school === 'Duke').roster.find(x => x.class === 'SO') || S.teams[0].roster.find(x => x.class === 'SO');
  const from = mover.school, to = S.teams.find(t => t.school !== from).school;
  Sim.applyTransfers([{ player: mover, from, to }], { counted: true, sits: new Set([mover.id]) });
  let g = 0;
  while ((S.offseasonStageIndex || 0) < 4 && g++ < 60) await Sim.runOffseason();
  const L = S.lastTransfers, juco = L.filter(t => t.juco);
  ok(juco.length >= 15 && juco.filter(t => Sim.isHighMajor(Sim.findTeam(t.to).conference)).length <= 3, `junior-college players sign, nearly all below the high majors (${juco.length})`);
  ok(L.some(t => t.fifth), 'seniors transfer for a fifth season');
  ok(L.filter(t => t.fifth).every(t => !t.sits), '...without sitting');
  Sim.openOffseason('rosters');
  ok(w.document.querySelectorAll('.fr .team-tile').length === S.teams.length && w.document.querySelectorAll('.fr-badges').length === S.teams.length, 'Final Rosters shows every team with its two counts');
  Sim.openOffseason('transfers');
  ok(w.document.querySelectorAll('#ncaaPortalBoard .pb-row').length > 20, 'the portal lists schools');
  ok(S.teams.every(t => { const r = Sim.nextRoster(t); return r.back.length + r.ins.length + r.fresh.length <= 15; }), 'no roster is headed over fifteen');
  await playOffseason(Sim);
  const him = S.activePlayers.find(x => x.id === mover.id);
  if (him && Sim.isSittingOut(him)) ok(!(him.allocatedMpg > 0) && !(him.stats && him.stats.gp), 'a player sitting out doesn\'t play');
  const gr = S.activePlayers.filter(x => x.class === 'GR').length;
  ok(gr > 80, `fifth-season players are on rosters (${gr})`);
  console.log('\nTransfer rules verified.');
})().catch(e => { console.error(e); process.exit(1); });

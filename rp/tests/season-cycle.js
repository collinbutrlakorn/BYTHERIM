// Plays multiple full seasons end to end. Catches anything that only
// breaks on the second or third year: roster drain, rating drift,
// players re-enrolling after leaving, offseason stages stalling.
const { boot, playSeason, playOffseason, ok } = require('./harness');

(async () => {
  const { Sim } = boot();
  await Sim.init();
  await Sim.startNewGame();

  const startYear = Sim.state.year;
  for (let yr = 0; yr < 3; yr++) {
    ok(await playSeason(Sim), `season ${Sim.state.year} completed`);
    const declared = Sim.state.draftDeclarations.map(d => d.id);
    // Honors are recorded with their season, whether or not a tab was opened.
    const year = Sim.state.year;
    const won = () => Sim.state.activePlayers.concat(Sim.state.departedArchive || []).flatMap(p => (p.honors || []).filter(h => h.year === year).map(h => h.text));
    const texts = won();
    const count = t => texts.filter(x => x === t).length;
    ok(count('National POY') === 1 && count('National DPOY') === 1 && count('1st Team All-American') === 5, 'one National POY, one DPOY and five First Team All-Americans on the books');
    ok(count('1st Team All-SEC') === 5 && count('SEC POY') === 1 && count('Final Four Most Outstanding Player') === 1, 'conference and tournament honors too');
    await playOffseason(Sim);
    const after = won();
    ok(after.filter(x => x === 'National POY').length === 1 && after.length >= texts.length * 0.95, `they stay on profiles after the offseason (${after.length} of ${texts.length})`);

    ok(Sim.state.year === startYear + yr + 1, `year advanced to ${Sim.state.year}`);

    const onRoster = new Set();
    Sim.state.teams.forEach(t => t.roster.forEach(p => onRoster.add(p.id)));
    const returned = new Set((Sim.state.returningPlayers || []).map(r => r.id));
    const leaked = declared.filter(id => onRoster.has(id) && !returned.has(id));
    ok(leaked.length === 0, `no declared player stayed enrolled (${leaked.length} leaks)`);

    const sizes = Sim.state.teams.map(t => t.roster.length);
    ok(Math.max(...sizes) <= 15, `no roster exceeds 15 (max ${Math.max(...sizes)})`);
    ok(Math.min(...sizes) >= 9, `no roster collapsed (min ${Math.min(...sizes)})`);
  }

  // A save from before honors were kept gets back what its history names.
  const all = Sim.state.activePlayers.concat(Sim.state.proPlayers || [], Sim.state.departedArchive || []);
  all.forEach(p => { delete p.honors; });
  Sim.state.honorsKept = false;
  Sim.backfillHonors();
  const back = new Set(all.flatMap(p => (p.honors || []).filter(h => h.text === 'National POY').map(h => h.year)));
  ok(back.size === 3, `an older save gets its Players of the Year back (${back.size} of 3 seasons)`);

  const ratings = Sim.state.activePlayers.map(p => parseFloat(p.rating));
  const mean = ratings.reduce((a, b) => a + b, 0) / ratings.length;
  ok(mean > 64 && mean < 76, `league rating has not drifted (mean ${mean.toFixed(1)})`);
  console.log('\nThree-season cycle stable.');
})().catch(e => { console.error(e.message); process.exit(1); });

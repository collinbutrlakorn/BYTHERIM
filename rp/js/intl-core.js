// International pros who never went through the high-school rankings:
// each birth year's class of them, generated once per universe.
//
// Three kinds: now and then a teenage star with a first-round grade, a
// couple of young prospects, and the older professionals teams take in the
// second round the year they turn 22 (draft-and-stash). The same seed and
// birth year always give the same players. No DOM: testable in Node.
(function (root) {
  const hash = str => {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };
  const rngFor = key => {
    let a = hash(String(key)) || 1;
    return () => {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const between = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
  const oneOf = (rng, list) => list[Math.floor(rng() * list.length)];
  const POSITIONS = ['PG', 'PG', 'SG', 'SG', 'SF', 'SF', 'PF', 'PF', 'C', 'C'];
  // Where the veterans are expected to go, spread through the second round.
  const STASH_SLOTS = [34, 39, 43, 48, 53, 57];
  // Where a veteran plays: somewhere he's in the rotation.
  const VETERAN_CLUBS = ['Mega Basket', 'FMP', 'Cedevita Olimpija', 'Buducnost', 'Joventut Badalona', 'Gran Canaria',
    'Unicaja', 'ratiopharm Ulm', 'Bamberg Baskets', 'Cholet Basket', 'Rytas Vilnius', 'Reyer Venezia', 'Besiktas',
    'Hapoel Jerusalem', 'Perth Wildcats', 'Melbourne United', 'Sydney Kings', 'Illawarra Hawks'];
  const TOO_BIG = /real madrid|barcelona|fenerbah|efes|olympiacos|panathinaikos|olimpia milano|virtus|bayern|maccabi|partizan|zvezda|zalgiris|monaco|asvel|paris basketball|baskonia|valencia|overtime elite/i;

  // `tools`: { identity(rng) -> { name, hometown }, build(pos, rng) -> { ht, wt },
  //   club(player) -> name, used: Set of names already taken }.
  function cohort(seed, birthYear, tools) {
    const rng = rngFor(`intl|${seed}|${birthYear}`);
    const used = tools.used || new Set();
    const out = [];
    const make = (kind, i) => {
      let who = null;
      for (let tries = 0; tries < 12; tries++) {
        who = tools.identity(rng);
        // Americans and Canadians come through the high-school ranks.
        if (who && !used.has(who.name) && !/, (ON|QC|BC|AB|MB|NS|SK)$/.test(who.hometown)) break;
      }
      used.add(who.name);
      const pos = oneOf(rng, POSITIONS);
      const b = tools.build(pos, rng);
      const p = {
        id: `intl-${birthYear}-${kind}${i}-${hash(who.name).toString(36)}`,
        name: who.name, hometown: who.hometown, pos, ht: b.ht, wt: b.wt,
        dob: `${between(rng, 1, 12)}/${between(rng, 1, 28)}/${birthYear}`,
        recClassYear: birthYear + 18, jersey: String(between(rng, 0, 35)),
        generated: true, intlKind: kind
      };
      if (kind === 'star') {
        p.baseRating = between(rng, 82, 86); p.growth = 1.5;
        p.recRating = between(rng, 89, 93);
        p.potentialGrade = oneOf(rng, ['A+', 'A', 'A', 'A-']);
      } else if (kind === 'prospect') {
        p.baseRating = between(rng, 76, 80); p.growth = 1.2;
        p.recRating = between(rng, 83, 87);
        p.potentialGrade = oneOf(rng, ['A-', 'B+', 'B', 'B']);
      } else {
        p.baseRating = between(rng, 76, 81); p.growth = 0.6;
        p.recRating = null;
        p.potentialGrade = oneOf(rng, ['B-', 'C+', 'C+', 'C']);
        p.stashYear = birthYear + 22;
        p.stashRank = STASH_SLOTS[i % STASH_SLOTS.length] + between(rng, -2, 2);
      }
      p.club = tools.club(p);
      if (kind === 'veteran' && TOO_BIG.test(p.club)) p.club = oneOf(rng, VETERAN_CLUBS);
      return p;
    };
    const stars = rng() < 0.5 ? 1 : 0;
    for (let i = 0; i < stars; i++) out.push(make('star', i));
    for (let i = 0, n = between(rng, 1, 2); i < n; i++) out.push(make('prospect', i));
    const vets = between(rng, 4, 6);
    for (let i = 0; i < vets; i++) out.push(make('veteran', i));
    // Now and then one of the veterans is good enough to sneak into the first.
    if (rng() < 0.45) out[out.length - vets].stashRank = between(rng, 23, 30);
    return out;
  }

  // A generated pro's rating in a draft year: he keeps improving.
  function ratingIn(p, draftYear) {
    const birth = p.recClassYear - 18;
    const years = Math.max(0, Math.min(3, draftYear - (birth + 19)));
    return p.baseRating + years * (p.growth || 0);
  }

  // The veterans only matter the year they're automatically eligible; the
  // stars and prospects are on the board from their first draft.
  const inDraft = (p, draftYear) => p.intlKind !== 'veteran' || p.stashYear === draftYear;

  const api = { cohort, ratingIn, inDraft };
  root.IntlCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

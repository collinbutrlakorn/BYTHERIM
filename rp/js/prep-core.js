// ============================================================
// The high-school season, played alongside the NCAA season.
//
//   - Four leagues, each with its own schedule, standings, playoffs and
//     awards: Nike EYBL Scholastic, Overtime Elite, The Grind Session and
//     NEPSAC. Everyone else with a top prospect plays an independent
//     schedule in his part of the country.
//   - Holiday tournaments (City of Palms and others) and the Hoophall
//     Classic during the season.
//   - Ten teams picked for Chipotle Nationals: the four league champions
//     and the best six others by national rating.
//   - League awards, then national ones, and the McDonald's All-Americans
//     by the game's published rules.
//
// Every game is played with the college engine. A season is plain data
// (it lives in the save and is published with the universe):
//   teams  [{ n, lg, st, dv, r: [recruit ids], s: strength }]
//   sched  one list of [home, away, event] per week
//   g      [step, event, round, home, away, homeScore, awayScore]
//   b      box scores by game number, kept for the games worth keeping
//   led    season totals by player
// Standings, brackets and lines are worked out from those. Rosters are
// filled out with players who aren't on anyone's board; they're made from
// a seed, so they aren't stored. No DOM: testable in Node.
// ============================================================

(function (root) {
  'use strict';
  const SC = () => root.SummerCore;
  const RG = () => root.RecruitGen || {};
  const GC = () => root.GameCore;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const rngFor = k => SC().rngFor(k);
  const gauss = rng => (rng() + rng() + rng() - 1.5) / 0.5;
  const r1 = v => Math.round(v * 10) / 10;
  const shuffle = (arr, rng) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  const LEAGUES = [
    { key: 'EYBLS', c: 'E', name: 'Nike EYBL Scholastic', short: 'EYBL Scholastic', event: 'EYBL Scholastic Conference Tournament', legs: 1, field: 12 },
    { key: 'OTE', c: 'O', name: 'Overtime Elite', short: 'OTE', event: 'OTE Playoffs', legs: 2, field: 8, series: true },
    { key: 'GRIND', c: 'G', name: 'The Grind Session', short: 'Grind Session', event: 'Grind Session Championship', legs: 1, field: 8 },
    { key: 'NEPSAC', c: 'N', name: 'NEPSAC', short: 'NEPSAC', event: 'NEPSAC Tournament', legs: 2, field: 8 },
    { key: 'IND', c: 'X', name: 'Independents', short: 'Independent' }
  ];
  const leagueOf = key => LEAGUES.find(l => l.key === key);
  const DIVISIONS = ['East', 'South', 'Midwest', 'West'];
  const DIV = {};
  ('East:CT DE DC ME MD MA NH NJ NY PA RI VT VA WV;South:AL AR FL GA KY LA MS NC OK SC TN TX;Midwest:IL IN IA KS MI MN MO NE ND OH SD WI;' +
   'West:AK AZ CA CO HI ID MT NV NM OR UT WA WY').split(';').forEach(x => { const [d, s] = x.split(':'); s.split(' ').forEach(st => { DIV[st] = d; }); });

  // In-season events, earliest first. A team plays in one holiday
  // tournament at most.
  const EVENTS = [
    { key: 'COP', name: 'City of Palms Classic', place: 'Fort Myers, FL', size: 16, at: 0.30, near: ['South', 'East', 'Midwest'], no: ['NEPSAC'] },
    { key: 'TARK', name: 'Tarkanian Classic', place: 'Las Vegas, NV', size: 8, at: 0.31, near: ['West'], no: ['NEPSAC'] },
    { key: 'LSI', name: 'Les Schwab Invitational', place: 'Portland, OR', size: 8, at: 0.33, near: ['West', 'Midwest'], no: ['NEPSAC', 'OTE'] },
    { key: 'BBC', name: 'Beach Ball Classic', place: 'Myrtle Beach, SC', size: 8, at: 0.34, near: ['East', 'South'], no: ['NEPSAC', 'OTE'] },
    { key: 'HOOP', name: 'Hoophall Classic', place: 'Springfield, MA', games: 12, at: 0.43 }
  ];
  const NATIONALS = { key: 'CN', name: 'Chipotle Nationals', place: 'Fishers, IN', size: 10 };
  const eventName = ev => (leagueOf(ev) ? leagueOf(ev).name : ev === 'NL' ? 'Non-league' : ev === 'CN' ? NATIONALS.name : /-T$/.test(ev) ? leagueOf(ev.slice(0, -2)).event : (EVENTS.find(e => e.key === ev) || { name: ev }).name);

  const WEEKS = 13;
  // Which recruits' schools get a season when they aren't at a league
  // school: seniors and juniors in the top 100, the best underclassmen.
  const LIMIT = { 1: 100, 2: 100, 3: 50, 4: 25 };
  // Twelve or so to a team, never more than thirteen recruits' worth.
  const ROSTER = [11, 13], CAP = 13, BIGS = 3;
  const NIGHTS = ['a', 'b', 'c'], WEEK_KEY = /^w\d+[abc]?$/;
  // A step's games: a whole week ("w3", seasons planned before the nights
  // were split) or one night of it ("w3b").
  const weekGames = (sched, key) => {
    const games = sched[parseInt(key.slice(1), 10)] || [], night = NIGHTS.indexOf(key.slice(-1));
    return night < 0 ? games : games.filter(g => g[3] === night);
  };
  const VERSION = 5;
  const POS = ['PG', 'SG', 'SF', 'PF', 'C', 'SG', 'SF', 'PF', 'PG', 'C'];
  const isBig = pos => /C|PF/.test(String(pos || '').toUpperCase()) && !/G/.test(String(pos || '').toUpperCase());
  const isDepth = id => /^hs\|/.test(id);

  function depthPlayer(P, id) {
    const [, , ti, i] = id.split('|');
    const t = P.teams[ti];
    const rng = rngFor(`prep|${P.year}|${t.n}|${t.st}|${i}`);
    const R = root.RosterGen;
    const name = R && R.americanIdentity ? R.americanIdentity(null, rng).name : `${t.n} ${Number(i) + 1}`;
    const base = t.lg === 'IND' && !t.x ? 61 : 65;
    const pos = (t.dp && t.dp[Number(i) - t.d0]) || POS[(Number(i) + Number(ti)) % POS.length];
    return { id, name, pos, rating: Math.round(base + rng() * 6), depth: true };
  }

  // ---------- what a player brings to a season ----------
  //
  // His written high-school line sets the shape of his game. How much of it
  // shows depends on where he's ranked, his age, and a season's form. Some
  // prospects, big men most of all, are ranked on what they could become:
  // they play a notch below their ranking.
  function outlook(p, year) {
    const rng = rngFor(`outlook|${String(p.name).toLowerCase()}|${p.cls}`);
    const big = isBig(p.pos);
    const upside = rng() < (big ? 0.35 : 0.1) ? (big ? 2 + rng() * 3 : 1 + rng() * 2) : 0;
    const form = gauss(rngFor(`form|${String(p.name).toLowerCase()}|${year}`));
    const yrs = clamp((p.cls || year + 1) - year - 1, 0, 3);
    const lift = p.rank && p.rank <= 150 ? 0.14 * (1 - Math.sqrt(p.rank / 150)) : 0;
    return { upside, yrs, m: clamp(1 + lift + form * 0.035 - upside * 0.03 - yrs * 0.065, 0.7, 1.25), form: clamp(1 + form * 0.035 - upside * 0.03, 0.88, 1.1) };
  }
  // Grade-point average: made up, the same for a player every season.
  const gpaOf = name => r1(clamp(3.35 + gauss(rngFor(`gpa|${String(name).toLowerCase()}`)) * 0.28, 2.3, 4) * 1);

  // ---------- where he went to school ----------
  //
  // The school he's listed with is where he plays as a senior. Most prep
  // players got there from a local school after a year or three, and some
  // stopped at another prep on the way. Freshman to senior: [{ name,
  // circuit, state }], null for a year spent abroad.
  function path(p) {
    const own = (RG().prepSchool && RG().prepSchool(p.hs, p.state, p.hometown)) || null;
    const last = own || { name: p.hs, circuit: '', state: String(p.state || '').toUpperCase() };
    const seed = `${String(p.name).toLowerCase()}|${p.cls}`, rng = rngFor(`path|${seed}`);
    const roll = rng(), roll2 = rng(), roll3 = rng(), roll4 = rng();
    const home = RG().localSchool ? RG().localSchool(p.hometown, seed) : null;
    const same = home && home.name.toLowerCase().replace(/ (high school|hs)$/, '') === String(last.name).toLowerCase().replace(/ (high school|hs)$/, '');
    if (!last.circuit) {
      // At a local school most stay all four years.
      if (roll < 0.88 || !home || same) return [last, last, last, last];
      const from = roll2 < 0.6 ? 1 : 2;
      return [0, 1, 2, 3].map(y => (y < from ? home : last));
    }
    if (!home) { const from = roll < 0.4 ? 0 : roll < 0.8 ? 1 : 2; return [0, 1, 2, 3].map(y => (y < from ? null : last)); }
    const from = roll < 0.12 ? 0 : roll < 0.34 ? 1 : roll < 0.68 ? 2 : 3;
    let mid = null, midAt = from;
    if (from >= 2 && roll2 < 0.38) {
      const all = RG().prepSchools().filter(s => s.name !== last.name);
      mid = all[Math.floor(roll3 * all.length)];
      midAt = from - (from === 3 && roll4 < 0.45 ? 2 : 1);
    }
    return [0, 1, 2, 3].map(y => (y >= from ? last : mid && y >= midAt ? mid : home));
  }
  // The school he's at in the season starting in `year`.
  const schoolIn = (p, year) => path(p)[3 - (p.cls - year - 1)] || null;

  // ---------- offers over time ----------
  //
  // An offer comes at some point of his four years: early for the best,
  // later for the rest. t: years since the start of his freshman season
  // (4 is graduation).
  function offersAt(p, offers, t, committed) {
    if (t >= 4) return offers.slice();
    const r = p.rank || 200, open = r <= 10 ? 0.2 : r <= 25 ? 0.6 : r <= 60 ? 1 : r <= 100 ? 1.4 : 1.9;
    return offers.filter((s, i) => s === committed || open + rngFor(`offer|${String(p.name).toLowerCase()}|${s}`)() * (3.4 - open) <= t);
  }

  // ---------- planning ----------
  // people: [{ id, name, rank, talent, recRating, pos, cls, written, hs,
  //   state, hometown, dob }]
  const US = new Set(Object.keys(DIV));
  const plays = (p, year) => p.cls >= year + 1 && p.cls <= year + 4 && p.hs && !/^n\/a$/i.test(p.hs);

  function plan(year, people) {
    const rng = rngFor(`prep|${year}|plan`);
    const teams = [], byKey = new Map();
    const add = (key, t) => { byKey.set(key, t); teams.push(t); return t; };
    (RG().prepSchools ? RG().prepSchools() : []).forEach(s => {
      const lg = LEAGUES.find(l => l.c === s.circuit) || leagueOf('IND');
      add(s.name, { n: s.name, lg: lg.key, st: s.state, dv: DIV[s.state] || 'East', r: [], x: s.circuit === 'X' ? 1 : undefined, prep: 1 });
    });
    const local = new Map();
    const sat = p => {                       // a full prep: he stays home
      const h = RG().localSchool && RG().localSchool(p.hometown, `${String(p.name).toLowerCase()}|${p.cls}`);
      return h || { name: `${p.state} Christian`, circuit: '', state: p.state };
    };
    // Seniors take their listed schools first. An underclassman big doesn't
    // join a school that already has its share; he's still at home.
    const senior = p => (p.cls === year + 1 ? 0 : 1);
    const big = p => SC().isBigPos(p.pos);
    const bigs = new Map();
    const full = (t, p) => senior(p) && big(p) && (bigs.get(t) || 0) >= (t.lg === 'IND' && !t.prep ? 2 : BIGS);
    const join = (t, p) => { t.r.push(p.id); if (big(p)) bigs.set(t, (bigs.get(t) || 0) + 1); };
    people.filter(p => plays(p, year)).sort((a, b) => senior(a) - senior(b) || (a.rank || 999) + (a.cls - year) * 12 - (b.rank || 999) - (b.cls - year) * 12).forEach(p => {
      let sch = schoolIn(p, year);
      if (!sch) return;
      const own = sch.circuit && byKey.get(sch.name);
      if (own && own.r.length < CAP && !full(own, p)) { join(own, p); return; }
      let bumped = own && own.r.length < CAP;
      if (own) sch = sat(p);
      // Listed at a school that isn't a prep and already has its bigs: he
      // starts out somewhere else.
      const there = local.get(`${sch.name}|${sch.state}`);
      if (there && full(there, p)) {
        const home = sat(p);
        sch = home.name !== sch.name ? home : { name: `${String(p.hometown || '').split(',')[0].trim() || p.state} Christian`, circuit: '', state: sch.state };
        bumped = true;
      }
      if (!US.has(sch.state)) return;      // plays abroad
      let k = `${sch.name}|${sch.state}`;
      if (local.has(k) && local.get(k).r.length >= CAP) return;
      if (!local.has(k)) local.set(k, { n: sch.name, lg: 'IND', st: sch.state, dv: DIV[sch.state], r: [], in: false });
      const t = local.get(k);
      join(t, p);
      // He was good enough for a prep, so his home team gets a season too.
      if (bumped || (p.rank && p.rank <= (LIMIT[p.cls - year] || 0))) t.in = true;
    });
    const names = {};
    [...local.values()].filter(t => t.in).forEach(t => { names[t.n] = (names[t.n] || 0) + 1; delete t.in; teams.push(t); });
    teams.forEach(t => { if (names[t.n] > 1) t.n = `${t.n} (${t.st})`; });
    const posOfId = new Map(people.map(p => [p.id, p.pos]));
    teams.forEach((t, ti) => {
      const want = ROSTER[0] + Math.floor(rngFor(`size|${year}|${t.n}|${t.st}`)() * (ROSTER[1] - ROSTER[0] + 1));
      // Filler players: programs carry three bigs, a local school one.
      const n = Math.max(0, want - t.r.length);
      t.d0 = 0;
      t.dp = SC().fillPositions(t.r.map(id => posOfId.get(id)), n, t.lg === 'IND' && !t.prep ? 1 : BIGS, ti % 3);
      for (let i = 0; i < n; i++) t.r.push(`hs|${year}|${ti}|${i}`);
    });

    const P = { v: VERSION, rev: 1, year, step: 0, done: false, teams, sched: [], steps: [], ev: {}, g: [], b: {}, led: {}, out: {}, aw: null };
    const L = live(P, people);
    teams.forEach((t, i) => { t.s = r1(L.ovr[i]); });
    schedule(P, rng);
    invites(P, rng);
    injuries(P, people, rng);

    const steps = [];
    // A week is played over three nights, so the season moves with the NCAA
    // RP's days. (Seasons planned before this have one step a week.)
    for (let w = 0; w < WEEKS; w++) NIGHTS.forEach((n, i) => steps.push({ key: `w${w}${n}`, at: r3(0.03 + w * 0.048 + i * 0.015), label: `Week ${w + 1}` }));
    EVENTS.forEach(e => steps.push({ key: e.key, at: e.at, label: e.name }));
    steps.push({ key: 'LT1', at: 0.68, label: 'League tournaments' }, { key: 'LT2', at: 0.72, label: 'League finals' },
      { key: 'SEL', at: 0.76, label: 'Chipotle Nationals field' }, { key: 'CN1', at: 0.8, label: 'Nationals opening round' },
      { key: 'CN2', at: 0.84, label: 'Nationals quarterfinals' }, { key: 'CN3', at: 0.88, label: 'Nationals semifinals' },
      { key: 'CN4', at: 0.92, label: 'Nationals final' }, { key: 'AW', at: 0.93, label: 'National awards' });
    P.steps = steps.sort((a, b) => a.at - b.at);
    return P;
  }
  const r3 = v => Math.round(v * 1000) / 1000;

  // Round-robin rounds (circle method); a bye when the league is odd.
  function rounds(ids, legs) {
    const a = ids.slice();
    if (a.length % 2) a.push(null);
    const n = a.length, out = [];
    for (let leg = 0; leg < legs; leg++) {
      for (let r = 0; r < n - 1; r++) {
        const games = [];
        for (let i = 0; i < n / 2; i++) { const h = a[i], w = a[n - 1 - i]; if (h != null && w != null) games.push((r + leg) % 2 ? [w, h] : [h, w]); }
        out.push(games);
        a.splice(1, 0, a.pop());
      }
    }
    return out;
  }

  function schedule(P, rng) {
    const weeks = Array.from({ length: WEEKS }, () => []);
    const met = new Set(), key = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
    const idx = P.teams.map((t, i) => i);
    LEAGUES.filter(l => l.legs).forEach(l => {
      const ids = shuffle(idx.filter(i => P.teams[i].lg === l.key), rng);
      const rs = rounds(ids, l.legs);
      rs.forEach((games, r) => games.forEach(([h, a]) => { met.add(key(h, a)); weeks[Math.floor(r * WEEKS / rs.length)].push([h, a, l.key]); }));
    });
    // Independents: a game a week, most of them close to home.
    const pairUp = (pool, week, ev, ok) => {
      const left = pool.slice();
      while (left.length > 1) {
        const a = left.shift();
        let j = left.findIndex(b => ok(a, b) && !met.has(key(a, b)));
        if (j < 0) continue;
        const b = left.splice(j, 1)[0];
        met.add(key(a, b));
        weeks[week].push(rng() < 0.5 ? [a, b, ev] : [b, a, ev]);
      }
    };
    const ind = idx.filter(i => P.teams[i].lg === 'IND');
    for (let w = 0; w < WEEKS; w++) DIVISIONS.forEach(d => pairUp(shuffle(ind.filter(i => P.teams[i].dv === d), rng), w, 'IND', () => true));
    // Non-league games: good teams find each other.
    for (let w = 0; w < WEEKS; w += 1) {
      if (w % 3 === 2) continue;
      const pool = idx.map(i => ({ i, s: P.teams[i].s + gauss(rng) * 2.2 })).sort((a, b) => b.s - a.s).map(x => x.i);
      pairUp(pool, w, 'NL', (a, b) => P.teams[a].lg !== P.teams[b].lg || (P.teams[a].lg === 'IND' && P.teams[a].dv !== P.teams[b].dv));
    }
    // Each game's night: nobody plays twice in one while there's another free.
    weeks.forEach(games => {
      const busy = NIGHTS.map(() => new Map()), n = (i, t) => busy[i].get(t) || 0;
      games.forEach(g => {
        const first = Math.floor(rngFor(`night|${P.year}|${g[0]}|${g[1]}`)() * NIGHTS.length);
        const order = NIGHTS.map((_, i) => (first + i) % NIGHTS.length).sort((x, y) => (n(x, g[0]) + n(x, g[1])) - (n(y, g[0]) + n(y, g[1])));
        g[3] = order[0];
        busy[order[0]].set(g[0], n(order[0], g[0]) + 1); busy[order[0]].set(g[1], n(order[0], g[1]) + 1);
      });
    });
    P.sched = weeks;
  }

  function invites(P, rng) {
    const busy = new Set();
    EVENTS.filter(e => e.size).forEach(e => {
      const pool = P.teams.map((t, i) => ({ i, t })).filter(x => !busy.has(x.i) && !(e.no || []).includes(x.t.lg))
        .map(x => ({ i: x.i, v: x.t.s + (e.near.includes(x.t.dv) ? 3 : 0) + gauss(rng) * 1.6 })).sort((a, b) => b.v - a.v).slice(0, e.size);
      pool.forEach(x => busy.add(x.i));
      P.ev[e.key] = { seeds: pool.map(x => x.i).sort((a, b) => P.teams[b].s - P.teams[a].s) };
    });
  }

  // About one prospect in ten misses a stretch; one in seventy loses the
  // season. The very top of a class is spared the season-enders.
  function injuries(P, people) {
    const on = new Set(P.teams.flatMap(t => t.r));
    people.forEach(p => {
      if (!on.has(p.id)) return;
      const rng = rngFor(`injury|${String(p.name).toLowerCase()}|${P.year}`);
      const roll = rng(), at = 0.03 + rng() * 0.55;
      if (roll < 0.015 && !(p.rank && p.rank <= 10)) P.out[p.id] = [r3(at), 9];
      else if (roll < 0.11) P.out[p.id] = [r3(at), r3(at + 0.05 + rng() * 0.14)];
    });
  }

  // ---------- ready to play ----------
  // ---------- whose team it is ----------
  //
  // A recruit with no other big names beside him, most of all at a local
  // school, is the whole offense: he shoots, rebounds and creates far more
  // than he would next to other stars. His written line is the target; who
  // he plays with moves it up or down. Anyone written at 30 a game or more
  // averages what's written.
  const BIG_SCORER = 30;
  const starWeight = m => {
    const r = m.rank, w = !r ? 0 : r <= 10 ? 1 : r <= 25 ? 0.8 : r <= 60 ? 0.55 : r <= 150 ? 0.3 : r <= 300 ? 0.1 : 0;
    return w * (1 - 0.2 * m.yrs);
  };
  function goalFor(m, mates, local) {
    const l = SC().writtenLine(m, 'hs');
    const others = mates.reduce((n, o) => (o === m ? n : n + starWeight(o)), 0);
    const alone = clamp(1 - others, 0, 1), crowd = clamp(others - 0.5, 0, 2.5);
    const exact = l.from === 'hs' && l.ppg >= BIG_SCORER;
    // Underclassmen give a little away, less when nobody else can do it.
    const age = exact ? 1 : 1 - 0.055 * m.yrs * (1 - 0.6 * alone);
    const shot = exact ? 1 : age * m.form * (1 + (local ? 0.22 * alone * (1 - 0.22 * m.yrs) : 0) - 0.04 * crowd);
    const rest = exact ? 1 : age * (1 + (local ? 0.06 * alone : 0) - 0.025 * crowd);
    return { exact, alone, mpg: clamp(l.mpg, 12, 31), ppg: l.ppg * shot, rpg: (l.rpg || 0) * rest, apg: (l.apg || 0) * rest };
  }
  // Puts the goals on the roster and fits everyone else around them: the
  // team still plays 160 minutes, and its totals stay believable.
  const TEAM = { ppg: [54, 82], rpg: 36, apg: 15 };
  function shareOut(roster, goals) {
    const starters = roster.filter(p => goals.has(p.id)), rest = roster.filter(p => !goals.has(p.id));
    const sum = (list, f) => list.reduce((n, p) => n + f(p), 0);
    const scale = (list, k, f) => list.forEach(p => { p.expectedStats[k] *= f; });
    // Minutes.
    starters.forEach((p, i) => {
      const e = p.expectedStats, g = goals.get(p.id);
      // On a crowded roster the rotation decides.
      const to = g.exact || g.alone > 0.5 ? Math.max(e.mpg, g.mpg) : e.mpg;
      const f = to / Math.max(1, e.mpg);
      e.stl *= f; e.blk *= f; e.mpg = to;
    });
    const mFixed = sum(starters, p => p.expectedStats.mpg), mRest = sum(rest, p => p.expectedStats.mpg);
    const mLeft = clamp(160 - mFixed, mRest * 0.35, mRest * 1.6);
    if (mRest > 0) scale(rest, 'mpg', mLeft / mRest);
    if (mFixed + mLeft > 160) scale(starters, 'mpg', (160 - mLeft) / mFixed);
    // A man who comes off the bench can't put up a starter's numbers: what's
    // written for him shrinks with the minutes he actually gets.
    starters.forEach(p => {
      const g = goals.get(p.id);
      if (g.exact) return;
      const share = Math.pow(clamp(p.expectedStats.mpg / g.mpg, 0.1, 1), 0.85);
      g.ppg *= share; g.rpg *= share; g.apg *= share;
    });
    // Points, rebounds, assists: the goals first, then the supporting cast.
    ['ppg', 'rpg', 'apg'].forEach(k => {
      starters.forEach(p => {
        const e = p.expectedStats, to = goals.get(p.id)[k], f = to / Math.max(0.1, e[k]);
        if (k === 'ppg') { e.fta *= f; e.tov *= clamp(Math.sqrt(f), 0.7, 1.5); }
        e[k] = to;
      });
      const base = sum(rest, p => p.expectedStats[k]), want = sum(starters, p => p.expectedStats[k]);
      const total = k === 'ppg' ? clamp(want + base, TEAM.ppg[0], TEAM.ppg[1]) : TEAM[k];
      // The supporting cast still scores and rebounds for the minutes it plays.
      const left = clamp(total - want, base * (k === 'ppg' ? 0.5 : 0.75), base * (k === 'ppg' ? 1.8 : 1.4));
      if (base > 0) { scale(rest, k, left / base); if (k === 'ppg') scale(rest, 'fta', left / base); }
      // More stars than there is ball: everyone but the 30-a-game men gives
      // some up, the best of them least.
      if (want + left > total) {
        const give = starters.filter(p => !goals.get(p.id).exact).sort((a, b) => b.rating - a.rating);
        const have = sum(give, p => p.expectedStats[k]), room = have - (want + left - total);
        const after = F => give.map((p, i) => Math.pow(F, 0.15 + 1.6 * (give.length > 1 ? i / (give.length - 1) : 0.5)));
        let lo = 0.2, hi = 1;
        for (let it = 0; it < 20 && have > 0; it++) {
          const mid = (lo + hi) / 2, f = after(mid);
          if (give.reduce((n, p, i) => n + p.expectedStats[k] * f[i], 0) > room) hi = mid; else lo = mid;
        }
        after(lo).forEach((f, i) => {
          const p = give[i];
          p.expectedStats[k] *= f; goals.get(p.id)[k] *= f;
          if (k === 'ppg') p.expectedStats.fta *= f;
        });
      }
    });
  }

  // Rosters with everyone's expected line. Built from the recruits, once
  // per season and people list; never stored.
  const LIVE = new WeakMap();
  function live(P, people) {
    const had = LIVE.get(P);
    if (had && had.people === people) return had;
    const byId = new Map(people.map(p => [p.id, p]));
    const rosters = [], ovr = [];
    P.teams.forEach(t => {
      const members = t.r.map(id => {
        if (isDepth(id)) { const d = depthPlayer(P, id); return { ...d, talent: d.rating }; }
        const p = byId.get(id);
        if (!p) return null;
        const o = outlook(p, P.year);
        // A prospect plays ahead of the unknowns filling out the roster.
        const talent = (Number(p.talent) || 72) - o.yrs * 1.6 - o.upside * 0.7;
        return { ...p, m: o.m, yrs: o.yrs, form: o.form, talent, order: talent + (p.rank ? 9 : 4) };
      }).filter(Boolean);
      const mOf = new Map(members.map(x => [x.id, x]));
      const roster = SC().profileTeam(members, 'hs', { local: t.lg === 'IND' && !t.prep }).map(o => {
        const x = mOf.get(o.id), e = { ...o.exp };
        if (x.form) e.twoPPct = clamp(e.twoPPct * (1 + (x.form - 1) * 0.4), 0.33, 0.72);
        return { id: x.id, name: x.name, pos: x.pos, rating: x.talent, expectedStats: e };
      });
      const recruits = members.filter(x => !x.depth), goals = new Map();
      recruits.forEach(x => goals.set(x.id, goalFor(x, recruits, t.lg === 'IND')));
      shareOut(roster, goals);
      roster.forEach(p => { const g = goals.get(p.id); if (g) p.goal = { ppg: g.ppg, rpg: g.rpg, apg: g.apg, exact: g.exact }; });
      rosters.push(roster);
      const top = roster.map(x => x.rating).sort((a, b) => b - a).slice(0, 8);
      ovr.push(top.reduce((n, v) => n + v, 0) / Math.max(1, top.length));
    });
    let pts = 0, load = 0;
    if (GC() && GC().expectedLoad) rosters.forEach(r => r.forEach(p => { const l = GC().expectedLoad(p.expectedStats); pts += l.pts; load += l.load; }));
    const out = { people, byId, rosters, ovr, norm: load > 0 ? pts / load : null };
    LIVE.set(P, out);
    return out;
  }

  function playGame(P, L, h, a, at, big) {
    const side = i => {
      const roster = L.rosters[i].filter(p => { const o = P.out[p.id]; return !(o && at >= o[0] && at < o[1]); }).map(p => {
        const k = p.goal && P.adj && P.adj[p.id];
        if (!k) return p;
        const e = p.expectedStats;
        // A big scorer also makes up what he's short of so far.
        const s = k[0] * (p.goal.ppg >= 24 ? 1 + clamp((k[3] || 0) * (p.goal.exact ? 0.8 : 0.3) / p.goal.ppg, -0.3, 0.4) : 1);
        return { ...p, expectedStats: { ...e, ppg: e.ppg * s, fta: e.fta * s, rpg: e.rpg * k[1], apg: e.apg * k[2] } };
      });
      const top = roster.map(x => x.rating).sort((x, y) => y - x).slice(0, 8);
      return { school: P.teams[i].n, conference: '', roster, coachProfile: { pace: 1, defense: 1 },
        simData: { teamOvr: top.reduce((n, v) => n + v, 0) / Math.max(1, top.length), rosterRef: roster },
        pts: roster.reduce((n, p) => n + p.expectedStats.ppg, 0) };
    };
    const H = side(h), A = side(a);
    const res = GC().simulateSingleGame(H, A, { homeCourtEdge: big ? 0 : 2, marginScale: 1.5, marginVarianceStd: 9, paceVarianceStd: 8,
      expectedTotal: H.pts + A.pts, gameMinutes: SC().GAME_MIN.hs, effNorm: L.norm, shotCap: 0.52, rebCap: 0.56, ppp: 0.9, possMax: 100 });
    [[h, res.homePlayerBoxes], [a, res.awayPlayerBoxes]].forEach(([i, list]) => {
      const goals = new Map(L.rosters[i].filter(p => p.goal).map(p => [p.id, p.goal]));
      list.forEach(({ player, box }) => {
        const g = goals.get(player.id);
        if (!g || !(box.min > 0)) return;
        if (!P.adj) P.adj = {};
        const k = P.adj[player.id] || (P.adj[player.id] = [1, 1, 1]);
        if (g.ppg >= 24) k[3] = r1((k[3] || 0) + g.ppg - box.pts);
        [['ppg', box.pts], ['rpg', box.reb], ['apg', box.ast]].forEach(([key, got], j) => {
          if (g[key] < 1) return;
          k[j] = Math.round(clamp(k[j] * (1 + 0.16 * clamp((g[key] - got) / g[key], -0.8, 0.8)), 0.5, 1.6) * 1000) / 1000;
        });
      });
    });
    const lines = b => b.map(({ player, box }, i) => ({ ...box, id: player.id, name: player.name, pos: player.pos, started: i < 5 })).filter(l => Number(l.min) > 0);
    let hs = res.homeScore, as = res.awayScore;
    if (hs === as) hs++;
    return { hs, as, home: lines(res.homePlayerBoxes), away: lines(res.awayPlayerBoxes) };
  }

  // ---------- season totals ----------
  const SUMS = ['gp', 'gs', 'min', 'pts', 'reb', 'oreb', 'dreb', 'ast', 'stl', 'blk', 'tov', 'pf', 'fgm', 'fga', 'twoPm', 'twoPa', 'threePm', 'threePa', 'ftm', 'fta',
    'tMin', 'tFga', 'tFta', 'tTov', 'tFgm', 'tOreb', 'tDreb', 'oOreb', 'oDreb', 'oPoss', 'o2pa', 'oPts', 'tPoss'];
  const openLed = P => { const L = new (SC().Ledger)(); Object.entries(P.led).forEach(([id, a]) => L.by.set(id, Object.fromEntries(SUMS.map((k, i) => [k, a[i]])))); return L; };
  const saveLed = (P, L) => { P.led = {}; L.by.forEach((a, id) => { P.led[id] = SUMS.map(k => Math.round(a[k] || 0)); }); };

  // ---------- standings and ratings ----------
  const won = g => (g[5] > g[6] ? g[3] : g[4]);
  const lost = g => (g[5] > g[6] ? g[4] : g[3]);
  function records(P) {
    const rec = P.teams.map(() => ({ w: 0, l: 0, lw: 0, ll: 0, pf: 0, pa: 0 }));
    P.g.forEach(g => {
      const w = rec[won(g)], l = rec[lost(g)];
      w.w++; l.l++;
      if (g[1] === P.teams[g[3]].lg) { w.lw++; l.ll++; }
      rec[g[3]].pf += g[5]; rec[g[3]].pa += g[6]; rec[g[4]].pf += g[6]; rec[g[4]].pa += g[5];
    });
    return rec;
  }
  // The national rating: margins (capped) against the schedule played,
  // leaning on how good the roster looked before the season early on.
  function ratings(P) {
    const n = P.teams.length, mean = P.teams.reduce((s, t) => s + t.s, 0) / Math.max(1, n);
    const pre = P.teams.map(t => (t.s - mean) * 1.5);
    let r = pre.slice();
    const gm = P.g.map(g => { const m = clamp(g[5] - g[6], -18, 18); return [g[3], g[4], m + (m > 0 ? 4 : -4)]; });
    for (let it = 0; it < 25; it++) {
      const sum = pre.map(v => v * 3), cnt = pre.map(() => 3);
      gm.forEach(([h, a, m]) => { sum[h] += m + r[a]; cnt[h]++; sum[a] += r[h] - m; cnt[a]++; });
      r = sum.map((v, i) => v / cnt[i]);
    }
    return r;
  }
  function standings(P, lg, dv) {
    const rec = records(P);
    const pct = (w, l) => w / Math.max(1, w + l);
    return P.teams.map((t, i) => ({ i, t, ...rec[i] })).filter(x => x.t.lg === lg && (!dv || x.t.dv === dv))
      .sort((a, b) => (lg === 'IND' ? pct(b.w, b.l) - pct(a.w, a.l) : pct(b.lw, b.ll) - pct(a.lw, a.ll)) || (b.pf - b.pa) - (a.pf - a.pa) || a.t.n.localeCompare(b.t.n));
  }

  // ---------- brackets ----------
  const ORDER = { 2: [1, 2], 4: [1, 4, 2, 3], 8: [1, 8, 4, 5, 3, 6, 2, 7], 16: [1, 16, 8, 9, 5, 12, 4, 13, 6, 11, 3, 14, 7, 10, 2, 15] };
  const ROUND = n => (n <= 2 ? 'Final' : n <= 4 ? 'Semifinals' : n <= 8 ? 'Quarterfinals' : 'First round');
  function openBracket(E) {
    const size = [2, 4, 8, 16].find(s => s >= E.seeds.length);
    E.slots = ORDER[size].map(s => (E.seeds[s - 1] == null ? null : E.seeds[s - 1]));
  }
  function playRound(E, play) {
    const n = E.slots.length, rd = ROUND(n), next = [];
    for (let i = 0; i < n; i += 2) {
      const [a, b] = [E.slots[i], E.slots[i + 1]];
      next.push(a == null ? b : b == null ? a : play(a, b, rd));
    }
    if (n === 2) { E.champ = next[0]; E.ru = E.slots.find(x => x !== next[0]); }
    E.slots = next;
  }

  const starPower = (P, L, i) => L.rosters[i].reduce((n, p) => { const r = (L.byId.get(p.id) || {}).rank; return n + (r && r <= 25 ? 2 : r && r <= 60 ? 1 : 0); }, 0);

  function playStep(P, people) {
    if (P.done) return [];
    const L = live(P, people), st = P.steps[P.step], led = openLed(P), out = [];
    // Last week's box scores make room, unless the game mattered.
    const keep = g => !/^(NL|IND|EYBLS|OTE|GRIND|NEPSAC)$/.test(g[1]);
    const last = Object.keys(P.b).filter(i => !keep(P.g[i]));
    const game = (ev, rd, h, a, big) => {
      const x = playGame(P, L, h, a, st.at, big);
      led.game(x.home, x.away, h); led.game(x.away, x.home, a);
      const i = P.g.push([P.step, ev, rd, h, a, x.hs, x.as]) - 1;
      if (keep(P.g[i]) || starPower(P, L, h) + starPower(P, L, a) >= 3 || (P.teams[h].lg !== 'IND' && ev !== 'NL')) P.b[i] = [x.home, x.away].map(s => s.map(l => SC().pack(l)));
      out.push(i);
      return won(P.g[i]);
    };
    const bracket = (E, ev, best3) => playRound(E, (a, b, rd) => {
      if (!best3) return game(ev, rd, a, b, true);
      const w = { [a]: 0, [b]: 0 };
      while (w[a] < 2 && w[b] < 2) w[game(ev, rd, a, b, true)]++;
      return w[a] === 2 ? a : b;
    });
    const mvpOf = (E, ev) => { E.mvp = eventMvp(P, ev, E.champ); };
    const e = EVENTS.find(x => x.key === st.key);

    if (WEEK_KEY.test(st.key)) {
      if (!/[bc]$/.test(st.key)) last.forEach(i => delete P.b[i]);
      weekGames(P.sched, st.key).forEach(([h, a, ev]) => game(ev, '', h, a, false));
    } else if (e && e.size) {
      const E = P.ev[e.key]; openBracket(E);
      while (E.champ == null) bracket(E, e.key);
      mvpOf(E, e.key);
    } else if (e) {
      // Showcase: the best twenty-four, matched against each other.
      const r = ratings(P), top = P.teams.map((t, i) => i).sort((a, b) => r[b] - r[a]).slice(0, e.games * 2);
      const E = P.ev[e.key] = { show: true, seeds: top };
      const left = top.slice();
      while (left.length > 1) {
        const a = left.shift();
        let j = left.findIndex(b => P.teams[b].lg !== P.teams[a].lg);
        if (j < 0) j = 0;
        game(e.key, 'Showcase', a, left.splice(j, 1)[0], true);
      }
      E.seeds = undefined;
    } else if (st.key === 'LT1' || st.key === 'LT2') {
      LEAGUES.filter(l => l.field).forEach(l => {
        const ev = `${l.key}-T`;
        if (st.key === 'LT1') {
          const table = standings(P, l.key);
          P.ev[ev] = { seeds: table.slice(0, l.field).map(x => x.i), top: table[0].i };
          openBracket(P.ev[ev]);
          while (P.ev[ev].slots.length > 2) bracket(P.ev[ev], ev, l.series);
        } else { bracket(P.ev[ev], ev, l.series); mvpOf(P.ev[ev], ev); }
      });
      if (st.key === 'LT2') { saveLed(P, led); leagueAwards(P, people); }
    } else if (st.key === 'SEL') {
      const r = ratings(P);
      const auto = LEAGUES.filter(l => l.field).map(l => P.ev[`${l.key}-T`].champ);
      const rest = P.teams.map((t, i) => i).filter(i => !auto.includes(i)).sort((a, b) => r[b] - r[a]).slice(0, NATIONALS.size - auto.length);
      P.ev.CN = { seeds: auto.concat(rest).sort((a, b) => r[b] - r[a]), auto };
      openBracket(P.ev.CN);
    } else if (/^CN\d$/.test(st.key)) {
      bracket(P.ev.CN, 'CN');
      if (st.key === 'CN4') mvpOf(P.ev.CN, 'CN');
    } else if (st.key === 'AW') {
      saveLed(P, led);
      nationalAwards(P, people);
    }
    saveLed(P, led);
    P.step++;
    P.rev++;
    P.done = P.step >= P.steps.length;
    return out;
  }
  // Brings the season up to this point of the NCAA season, stopping on the
  // way to name the McDonald's All-Americans when they're announced.
  function advance(P, people, progress, mcdAt = 0.45) {
    const out = playTo(P, people, Math.min(progress, mcdAt));
    if (!P.mcd && progress >= mcdAt) selectMcd(P, people);
    return out.concat(playTo(P, people, progress));
  }
  // The recruits still in high school, as this module reads them.
  function peopleOf(recruits, year) {
    const H = root.HSCore;
    return (recruits || []).filter(r => !r.fromOthers && Number(r.recClassYear) > year && Number(r.recClassYear) <= year + 4).map(r => ({
      id: r.id, name: r.name, rank: Number(r.rsci) || null, talent: H ? H.proTalent(r) : Number(r.rating) || 72, recRating: Number(r.recRating) || 0,
      pos: r.pos || '', ht: r.height || '', cls: Number(r.recClassYear), written: r.written || null, hs: r.hs || '', state: r.state || '', hometown: r.hometown || '', dob: r.dob || '',
      intl: !!(H && H.isInternational && H.isInternational(r)),
      // What his scouting report says of his jumper: 1 a shooter, -1 not one.
      sh: r.scout && RG().traitsOf ? RG().traitsOf(r.scout).shoot : 0
    }));
  }
  // ---------- everyone else's season ----------
  // A US recruit who played on none of the simulated teams still had a
  // season: a line made from his written numbers (or his level), the same
  // every time for him and that year. A 13th value marks it as made up, so
  // it stays off leaderboards. [team, gp, mpg, ppg, rpg, apg, spg, bpg,
  // topg, fg, fg3, ft, 1].
  function filler(p, year) {
    const yrs = clamp((p.cls || year + 1) - year - 1, 0, 3);
    const l = SC().writtenLine(p, 'hs');
    const rng = rngFor(`filler|${String(p.name).toLowerCase()}|${p.cls}|${year}`);
    const exact = yrs === 0 && l.from === 'hs' && l.ppg >= BIG_SCORER;
    const age = exact ? 1 : 1 - 0.13 * yrs;
    const wob = () => (exact ? 1 : 1 + gauss(rng) * 0.07);
    const n = (v, d) => r1(Math.max(0, (v == null ? d : v) * age * wob()));
    const big = SC().isBigPos(p.pos);
    const frac = (v, d) => (v == null || v <= 0 || v > 100 ? d : v / 100);
    const e = { twoPPct: frac(l.fg2, big ? 0.56 : 0.48), threePPct: frac(l.fg3, 0.3), ftPct: frac(l.ft, 0.68), tov: 1, cons: 50 };
    // Written for his last year, numbers that size are taken as they are.
    if (!exact) SC().kidShooting(e, p, yrs, true);
    const share = l.fga2 != null && l.fga3 != null && l.fga2 + l.fga3 > 0 ? l.fga3 / (l.fga2 + l.fga3) : SC().PAR_DEFAULT[p.pos] || 0.35;
    const pc = v => `${(Math.round(v * 1000) / 10).toFixed(1)}%`;
    const gp = l.from === 'hs' ? clamp(Math.round(l.gp), 10, 34) : 22 + Math.floor(rng() * 9);
    const mpg = r1(clamp(l.mpg * (l.from === 'fiba' ? 0.8 : 1), 14, 31) * (1 - 0.07 * yrs));
    const at = schoolIn(p, year);
    return [(at && at.name) || '—', gp, mpg, exact ? r1(l.ppg) : n(l.ppg, 10), n(l.rpg, big ? 6 : 3), n(l.apg, big ? 1 : 2.5), n(l.spg, 1), n(l.bpg, big ? 1.1 : 0.2), r1((l.topg == null ? 2 : l.topg) * wob()),
      pc(e.twoPPct * (1 - share) + e.threePPct * share), pc(e.threePPct), pc(e.ftPct), 1];
  }
  // [name, class, line] for each of them this season.
  const fillers = (people, year, played) => (people || []).filter(p => !p.intl && !played.has(p.id) && p.cls >= year + 1 && p.cls <= year + 4)
    .map(p => [p.name, p.cls, filler(p, year)]);

  // A finished season in brief: the champions, the national awards, and
  // each recruit's line, for the years after.
  function recap(P, people) {
    const L = live(P, people), nm = id => (id ? (L.byId.get(id) || {}).name || depthName(P, id) : '');
    const champ = k => { const E = P.ev[k]; return E && E.champ != null ? P.teams[E.champ].n : ''; };
    const l = {}, at = teamIndex(P);
    lines(P, id => (L.byId.get(id) || {}).pos).forEach((x, id) => {
      if (isDepth(id)) return;
      const v = x.line;
      l[id] = [P.teams[at.get(id)].n, v.gp, v.mpg, v.ppg, v.rpg, v.apg, v.spg, v.bpg, v.topg, v.fg, v.fg3, v.ft];
    });
    const N = (P.aw && P.aw.nat) || {};
    // Each league's awards by name, for its awards page in later seasons.
    const awards = {}, st = {}, all = lines(P, id => (L.byId.get(id) || {}).pos);
    Object.entries((P.aw && P.aw.lg) || {}).forEach(([k, a]) => {
      awards[k] = { poy: nm(a.poy), dpoy: nm(a.dpoy), first: (a.first || []).map(nm), second: (a.second || []).map(nm), def: (a.def || []).map(nm), honor: (a.honor || []).map(nm) };
      // The winners' lines: [team, ppg, rpg, apg, spg, bpg, fg].
      [a.poy, a.dpoy].concat(a.first || [], a.second || [], a.def || [], a.honor || []).forEach(id => {
        const x = all.get(id);
        if (x) st[nm(id)] = [P.teams[at.get(id)].n, x.line.ppg, x.line.rpg, x.line.apg, x.line.spg, x.line.bpg, x.line.fg];
      });
    });
    // Every recruit's season, kept for good: [name, class, line, honors].
    // By name, so a profile still has it once he's left high school.
    const hon = P.hon || {}, past = [];
    new Set(Object.keys(l).concat(Object.keys(hon))).forEach(id => {
      const p = L.byId.get(id);
      if (p) past.push(hon[id] ? [p.name, p.cls, l[id] || null, hon[id]] : [p.name, p.cls, l[id]]);
    });
    fillers(people.filter(p => !hon[p.id]), P.year, new Set(Object.keys(l))).forEach(row => past.push(row));
    return { hist: { year: P.year, awards, st, nationals: champ('CN'), leagues: LEAGUES.filter(x => x.field).map(x => [x.short, champ(`${x.key}-T`)]),
      palms: champ('COP'), naismith: nm(N.naismith), aa: ((N.aa || [])[0] || []).map(nm) }, prev: { year: P.year, l }, past: { year: P.year, p: past } };
  }
  // All the past seasons on file. A save from before they were all kept
  // still has the last one, by id (prev): it joins them by name.
  function pastSeasons(past, prev, recruits) {
    const list = past || [];
    if (!prev || !prev.l || list.some(x => x.year === prev.year)) return list;
    const byId = new Map((recruits || []).map(r => [r.id, r]));
    const p = [];
    Object.entries(prev.l).forEach(([id, l]) => { const r = byId.get(id); if (r) p.push([r.name, Number(r.recClassYear), l]); });
    return list.concat([{ year: prev.year, p }]).sort((a, b) => a.year - b.year);
  }
  const depthName = (P, id) => (isDepth(id) ? depthPlayer(P, id).name : '');
  // Everything due by this point of the NCAA season.
  function playTo(P, people, progress) {
    const out = [];
    let guard = 0;
    while (!P.done && P.steps[P.step].at <= progress + 1e-9 && guard++ < 60) out.push(...playStep(P, people));
    return out;
  }

  // ---------- lines, awards ----------
  const teamIndex = P => { const m = new Map(); P.teams.forEach((t, i) => t.r.forEach(id => m.set(id, i))); return m; };
  function baseOf(led) {
    let min = 0, gs = 0, o = 0;
    led.by.forEach(a => { min += a.min; gs += SC().gameScore(a); o += SC().offScore(a); });
    return { gs40: min ? gs / min * 40 : 10, o40: min ? o / min * 40 : 8 };
  }
  // Everyone's season line: { id: { i: team, a: totals, line } }.
  function lines(P, posOf) {
    const led = openLed(P), base = baseOf(led), at = teamIndex(P), out = new Map();
    led.by.forEach((a, id) => out.set(id, { id, i: at.get(id), a, line: SC().line(a, posOf ? posOf(id) : '', base) }));
    return out;
  }
  function eventMvp(P, ev, champ) {
    const by = new Map();
    P.g.forEach((g, i) => {
      if (g[1] !== ev || !P.b[i]) return;
      const s = g[3] === champ ? 0 : g[4] === champ ? 1 : -1;
      if (s >= 0) P.b[i][s].forEach(x => { const l = SC().unpack(x); const t = by.get(l.id) || { v: 0, g: 0, pts: 0, reb: 0, ast: 0 }; t.v += SC().gameScore(l); t.g++; t.pts += l.pts; t.reb += l.reb; t.ast += l.ast; by.set(l.id, t); });
    });
    const best = [...by.entries()].sort((a, b) => b[1].v - a[1].v)[0];
    return best ? [best[0], r1(best[1].pts / best[1].g), r1(best[1].reb / best[1].g), r1(best[1].ast / best[1].g)] : null;
  }

  // How good a season was: production, level of opponent, winning.
  function seasons(P, people) {
    const L = live(P, people), rat = ratings(P), rec = records(P);
    const opp = P.teams.map(() => [0, 0]);
    P.g.forEach(g => { opp[g[3]][0] += rat[g[4]]; opp[g[3]][1]++; opp[g[4]][0] += rat[g[3]]; opp[g[4]][1]++; });
    const all = lines(P, id => (L.byId.get(id) || {}).pos);
    const out = [];
    all.forEach(x => {
      const p = L.byId.get(x.id);
      if (!p || x.i == null) return;
      const l = x.line, sos = opp[x.i][0] / Math.max(1, opp[x.i][1]);
      const win = rec[x.i].w / Math.max(1, rec[x.i].w + rec[x.i].l), games = rec[x.i].w + rec[x.i].l;
      out.push({ ...x, p, t: P.teams[x.i], games, win,
        v: l.bpm * 0.9 + l.ppg * 0.35 + l.rpg * 0.2 + l.apg * 0.35 + sos * 0.32 + win * 5,
        d: l.bpg * 2.3 + l.spg * 2 + l.rpg * 0.22 + sos * 0.12 + win * 2.5 + parseFloat(l.dbpm) * 0.5 });
    });
    return out;
  }
  const give = (P, id, text) => { (P.hon[id] = P.hon[id] || []).push(text); };
  const noise = (key, sd) => gauss(rngFor(key)) * sd;

  // Winning counts: a season on a winning team, and above all as its best
  // player, gets real consideration over a bigger scorer on an ordinary one.
  function winnersCredit(all, key) {
    const lead = new Map();
    all.forEach(x => { if (!lead.has(x.i) || x[key] > lead.get(x.i)[key]) lead.set(x.i, x); });
    const top = new Set(lead.values());
    all.forEach(x => { x[key] += (x.win - 0.5) * 6 + (top.has(x) ? Math.max(0, x.win - 0.7) * 18 : 0); });
  }

  function leagueAwards(P, people) {
    P.hon = P.hon || {};
    const all = seasons(P, people);
    winnersCredit(all, 'v');
    P.aw = P.aw || { lg: {} };
    LEAGUES.forEach(l => {
      const pool = all.filter(x => x.t.lg === l.key && x.a.gp >= x.games * 0.6 && x.line.mpg >= 12);
      if (!pool.length) return;
      const n = l.key === 'IND' ? 10 : 5;
      const best = pool.slice().sort((a, b) => b.v + noise(`${P.year}|${b.id}|lg`, 0.7) - a.v - noise(`${P.year}|${a.id}|lg`, 0.7));
      const def = pool.slice().sort((a, b) => b.d - a.d);
      const aw = {
        poy: best[0].id, dpoy: def[0].id, first: best.slice(0, n).map(x => x.id), second: best.slice(n, n * 2).map(x => x.id),
        def: def.slice(0, 5).map(x => x.id),
        honor: pool.filter(x => gpaOf(x.p.name) >= 3.7).sort((a, b) => gpaOf(b.p.name) - gpaOf(a.p.name) || b.v - a.v).map(x => x.id)
      };
      P.aw.lg[l.key] = aw;
      give(P, aw.poy, `${l.short} Player of the Year`);
      give(P, aw.dpoy, `${l.short} Defensive Player of the Year`);
      aw.first.forEach(id => give(P, id, `All-${l.short} First Team`));
      aw.second.forEach(id => give(P, id, `All-${l.short} Second Team`));
      aw.def.forEach(id => give(P, id, `${l.short} All-Defensive Team`));
      aw.honor.forEach(id => give(P, id, `${l.short} Academic Honor Roll`));
    });
    LEAGUES.filter(l => l.field).forEach(l => { const E = P.ev[`${l.key}-T`]; if (E && E.mvp) give(P, E.mvp[0], `${l.event} MVP`); });
    EVENTS.filter(e => e.size).forEach(e => { const E = P.ev[e.key]; if (E && E.mvp) give(P, E.mvp[0], `${e.name} MVP`); });
  }

  // The national awards vote on the same season from different angles:
  //   Naismith       the best season
  //   MaxPreps       production and winning
  //   Gatorade       production, plus grades
  //   Morgan Wootten a McDonald's All-American senior, plus grades
  function nationalAwards(P, people) {
    P.hon = P.hon || {};
    const prestige = r => (r ? Math.max(0, 6 - Math.sqrt(r) * 0.6) : 0);
    const all = seasons(P, people).filter(x => x.a.gp >= x.games * 0.6 && x.line.mpg >= 14)
      .map(x => ({ ...x, n: x.v + prestige(x.p.rank), gpa: gpaOf(x.p.name) }));
    const pick = (key, list, f) => (list.slice().sort((a, b) => f(b) + noise(`${P.year}|${b.id}|${key}`, 1.5) - f(a) - noise(`${P.year}|${a.id}|${key}`, 1.5))[0] || {}).id || null;
    const mcd = new Set(P.mcd || []);
    winnersCredit(all, 'n');
    const N = P.aw.nat = {
      naismith: pick('naismith', all, x => x.n),
      wootten: pick('wootten', all.filter(x => mcd.has(x.id) && x.gpa >= 3), x => x.n + (x.gpa - 3) * 2),
      maxpreps: pick('maxpreps', all, x => x.n + x.win * 4),
      gatorade: pick('gatorade', all.filter(x => x.gpa >= 3), x => x.n + (x.gpa - 3) * 2.5)
    };
    const poys = new Set(Object.values(N));
    const board = all.sort((a, b) => (b.n + (poys.has(b.id) ? 3 : 0)) - (a.n + (poys.has(a.id) ? 3 : 0))).map(x => x.id);
    N.aa = [board.slice(0, 5), board.slice(5, 10), board.slice(10, 15)];
    const T = { naismith: 'Naismith Player of the Year', wootten: 'Morgan Wootten Player of the Year', maxpreps: 'MaxPreps Player of the Year', gatorade: 'Gatorade National Player of the Year' };
    Object.keys(T).forEach(k => { if (N[k]) give(P, N[k], T[k]); });
    N.aa.forEach((team, i) => team.forEach(id => give(P, id, `${['First', 'Second', 'Third'][i]} Team All-American`)));
    if (P.ev.CN && P.ev.CN.mvp) give(P, P.ev.CN.mvp[0], 'Chipotle Nationals MVP');
  }

  // ---------- rankings ----------
  // What each ranked player's season says about his ranking, -2 to 2:
  // his season against what players ranked around him are doing. A big man
  // ranked on potential isn't marked down much for a quiet one.
  function buzz(P, people) {
    const all = seasons(P, people).filter(x => x.p.rank && x.a.gp >= 4);
    const out = new Map(), by = {};
    all.forEach(x => (by[x.p.cls] = by[x.p.cls] || []).push(x));
    Object.values(by).forEach(list => {
      if (list.length < 12) return;
      // Expected: what the players ranked near him are producing.
      const X = list.map(x => Math.log(x.p.rank + 3)), n = list.length;
      const res = list.map((x, i) => {
        let w = 0, t = 0;
        list.forEach((y, j) => { const k = Math.exp(-((X[i] - X[j]) ** 2) / 0.12); w += k; t += k * y.v; });
        return x.v - t / w;
      });
      const sd = Math.sqrt(res.reduce((a, v) => a + v * v, 0) / n) || 1;
      list.forEach((x, i) => {
        let z = res[i] / sd * x.a.gp / (x.a.gp + 7);
        if (z < 0 && outlook(x.p, P.year).upside) z *= 0.3;
        out.set(x.id, r1(clamp(z, -2, 2)));
      });
    });
    return out;
  }

  // ---------- McDonald's All-Americans ----------
  // The game's published rules, as far as the sim can follow them: a high
  // school senior at a US school, not 19 before September 1 of his senior
  // year, in good academic standing, who has played half his senior season
  // and isn't out for the year. Twenty-four players, two to a school as a
  // rule and a third only for an exceptional case. The committee weighs
  // ranking (skill, athleticism and room to grow) with the season itself.
  function mcdEligible(P, p, x) {
    if (p.cls !== P.year + 1 || !p.rank) return false;
    if (!x) return false;
    const o = P.out[p.id];
    if (o && o[1] > 1) return false;
    if (x.a.gp < x.games * 0.5) return false;
    const d = String(p.dob || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (d && Date.UTC(+d[3] + 19, d[1] - 1, +d[2]) < Date.UTC(P.year, 8, 1)) return false;
    return gpaOf(p.name) >= 2.3;
  }
  function selectMcd(P, people) {
    const byId = new Map(seasons(P, people).map(x => [x.id, x]));
    const bz = buzz(P, people);
    const pool = people.filter(p => mcdEligible(P, p, byId.get(p.id)))
      .map(p => ({ p, x: byId.get(p.id), v: -Math.pow(p.rank, 0.92) + (bz.get(p.id) || 0) * 4 + byId.get(p.id).win * 4 + noise(`${P.year}|${p.id}|mcd`, 1.2) }))
      .sort((a, b) => b.v - a.v);
    const at = new Map(), out = [];
    pool.forEach(o => {
      if (out.length >= 24) return;
      const n = at.get(o.x.i) || 0;
      if (n >= 3 || (n === 2 && !(o.p.rank <= 12))) return;
      at.set(o.x.i, n + 1);
      out.push(o.p.id);
    });
    P.mcd = out;
    return out;
  }

  // ---------- for the Recruiting page ----------
  // The season as the page reads it: the plan without what's still to come,
  // and who the recruits are.
  function snapshot(P, people) {
    const on = new Set(P.teams.flatMap(t => t.r).filter(id => !isDepth(id)));
    const who = {};
    people.forEach(p => { if (on.has(p.id)) who[p.id] = [p.name, p.cls, p.pos, p.rank || 0, gpaOf(p.name)]; });
    const { sched, ...rest } = P;
    // Once the season's over, the lines of those who weren't on these teams.
    const fill = P.done ? fillers(people, P.year, new Set(Object.keys(P.led))) : [];
    return { ...rest, fill, who, next: P.done ? null : P.steps[P.step].label, up: P.done ? null : WEEK_KEY.test(P.steps[P.step].key) ? weekGames(sched, P.steps[P.step].key) : null };
  }
  const nameOf = (P, id) => (isDepth(id) ? depthPlayer(P, id).name : (P.who && P.who[id] || [''])[0]);
  const posOf = (P, id) => (isDepth(id) ? depthPlayer(P, id).pos : (P.who && P.who[id] || [])[2] || '');

  const api = { VERSION, CAP, path, schoolIn, offersAt, LEAGUES, EVENTS, NATIONALS, DIVISIONS, ROUND, plan, playStep, playTo, advance, peopleOf, recap, pastSeasons, live, lines, seasons, standings, records, ratings, buzz, selectMcd, mcdEligible,
    snapshot, nameOf, posOf, isDepth, eventName, leagueOf, gpaOf, outlook, won, lost, ORDER };
  root.PrepCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

// ============================================================
// The NBA RP's summer: retirements, the lottery, the expansion draft, the
// draft, options, free agency, trades, Summer League and the turn of the
// calendar to the next season. Also the trade deadline.
//
// Works on the same plain league object as nba-season.js. Each step changes
// it and leaves a record in L.off for the pages to show. The same save makes
// the same summer. Pure logic, no DOM; testable in Node.
// ============================================================
(function (root) {
  const node = typeof require === 'function' && typeof module !== 'undefined';
  const G = node ? require('./nba-game.js') : root.NBAGame;
  const S = node ? require('./nba-season.js') : root.NBASeason;
  const Core = node ? require('./nba-core.js') : root.NBACore || (typeof NBACore !== 'undefined' ? NBACore : null);
  const { rngOf, gauss, clamp, PF, B } = G;
  const seen = S.seen;                              // what the league thinks he's worth
  const DAY = 864e5;

  const STEPS = [
    ['retire', 'Retirements'], ['lottery', 'Draft lottery'], ['expansion', 'Expansion draft'], ['draft', 'NBA Draft'],
    ['options', 'Options and extensions'], ['freeagency', 'Free agency'], ['summer', 'Summer League'], ['trades', 'Summer trades'], ['camp', 'Start the new season']
  ];
  const at = (y, m, d) => Date.UTC(y, m - 1, d);
  const DATES = y => ({ retire: at(y, 6, 22), lottery: at(y, 6, 23), expansion: at(y, 6, 25), draft: at(y, 6, 27), options: at(y, 6, 29), freeagency: at(y, 7, 1), summer: at(y, 7, 5), trades: at(y, 7, 24), camp: at(y, 10, 1) });
  // The steps this summer actually has (expansion happens once).
  // and the lottery, drawn in May while the playoffs are on (an older save may
  // have missed it).
  const steps = L => STEPS.filter(([k]) => (k !== 'expansion' || L.season + 1 === Core.EXPANSION_YEAR) && (k !== 'lottery' || !L.lot));

  const season = y => `${y}-${String(y + 1).slice(2)}`;
  // Those who retire stay on file, marked, until camp: last season's box scores
  // and records still name them.
  const list = L => Object.values(L.players).filter(p => p.t !== 'RET');
  const teamList = L => S.ids().filter(t => L.teams[t]);
  const roster = (L, t) => list(L).filter(p => p.t === t);
  const R = (L, k) => rngOf(`${L.seed}|off|${L.season}|${k}`);
  const short = t => (S.info(t) || {}).short || t;
  const money = v => `$${v >= 10 ? Math.round(v) : v.toFixed(1)}M`;
  const cap = L => L.lines['Salary cap'];
  const line = (L, k) => L.lines[k];
  const floorPay = L => +(cap(L) * 0.0135).toFixed(2);          // a minimum contract
  const payroll = (L, t) => roster(L, t).reduce((n, p) => n + ((p.sal && p.sal[0]) || 0), 0) + ((L.teams[t] && L.teams[t].dead) || 0);

  // People the league keeps where they are.
  const STAYS = { 'Joel Embiid': 'PHI', 'Bam Adebayo': 'MIA', 'Walker Kessler': 'LAL' };
  const NEVER = { 'Julius Randle': ['POR'], 'Nic Claxton': ['BOS'], 'Nicolas Claxton': ['BOS'] };
  const CHEAP = ['Bennedict Mathurin'];
  const allowed = (p, t) => !(NEVER[p.n] || []).includes(t) && !(STAYS[p.n] && STAYS[p.n] !== t);

  // ---------- what someone is worth ----------
  // Yearly salary, as a share of the cap, by how much he helps.
  const CURVE = [[-2.4, 0.0135], [-1.2, 0.016], [-0.5, 0.024], [1, 0.05], [2, 0.075], [3, 0.112], [4, 0.155], [5, 0.2], [6, 0.25], [7, 0.3], [9, 0.35]];
  function share(v) {
    if (v <= CURVE[0][0]) return CURVE[0][1];
    for (let i = 1; i < CURVE.length; i++) { const [x1, y1] = CURVE[i]; if (v <= x1) { const [x0, y0] = CURVE[i - 1]; return y0 + (y1 - y0) * (v - x0) / (x1 - x0); } }
    return CURVE[CURVE.length - 1][1];
  }
  const maxShare = exp => (exp >= 10 ? 0.35 : exp >= 7 ? 0.3 : 0.25);
  // How a team sees him: today, plus what's coming (or going).
  const outlookValue = p => seen(p) + (p.age <= 21 ? 1.3 : p.age === 22 ? 0.9 : p.age === 23 ? 0.6 : p.age === 24 ? 0.3 : p.age >= 36 ? -1.6 : p.age >= 34 ? -1 : p.age >= 32 ? -0.5 : 0) - (p.h < 0.65 ? 0.6 : 0);
  function worth(L, p) {
    if (CHEAP.includes(p.n)) return floorPay(L);
    const s = clamp(share(outlookValue(p)), 0.0135, maxShare(p.exp));
    return +(cap(L) * s).toFixed(2);
  }
  const rate = imp => Math.round(clamp(77 + imp / 0.46, 70, 99));

  // ---------- the summer ----------
  function start(L) {
    if (L.off && L.off.season === L.season) return L.off;
    L.off = { season: L.season, y: L.season + 1, did: [], moves: [], retired: [], grew: [], fell: [], lottery: L.lot || null, draft: [], expansion: [], summer: null };
    return L.off;
  }
  // Steps done, by name. (Saves from before kept a count in the old order.)
  const OLD = ['retire', 'lottery', 'expansion', 'draft', 'options', 'freeagency', 'trades', 'summer'];
  function did(L) {
    const off = L.off;
    if (!off.did) off.did = OLD.filter(k => k !== 'expansion' || off.y === Core.EXPANSION_YEAR).slice(0, off.i || 0);
    return off.did;
  }
  const next = L => (L.off && L.off.season === L.season ? steps(L).find(([k]) => !did(L).includes(k)) : steps(L)[0]);
  // Runs the next step. ctx: what the college save knows (see nba-rp.js).
  function run(L, ctx = {}) {
    if (L.phase !== 'over') return null;
    const off = start(L), step = next(L);
    if (!step) return null;
    const key = step[0];
    if (key !== 'summer' || !off.summer) L.date = DATES(off.y)[key];
    // Once Seattle and Las Vegas exist they take part in the rest of their
    // first summer, though the calendar still says last season.
    S.era(L.teams.SEA ? Math.max(L.season, Core.EXPANSION_YEAR) : L.season);
    if (key === 'expansion') S.era(Core.EXPANSION_YEAR);
    const more = STEP[key](L, ctx, off);               // Summer League goes a day at a time
    if (!more && L.off) off.did.push(key);
    S.era(L.season);
    if (L.wire.length > 1400) L.wire.splice(0, L.wire.length - 1400);
    return key;
  }
  const say = (L, kind, t, text, who, big) => { L.wire.push({ d: L.date, k: kind, t, x: text, p: who || null, big: big ? 1 : 0 }); };
  const move = (L, type, x) => { const m = { d: L.date, type, ...x }; L.off.moves.push(m); return m; };

  // ---------- retirements, and a year older ----------
  // The average change at each age. Almost nobody is average: real players'
  // impact moves about a point and a half a year either way, and one in four
  // teenagers gets worse.
  const AGE = a => (a <= 20 ? 1 : a === 21 ? 0.75 : a === 22 ? 0.5 : a === 23 ? 0.25 : a === 24 ? 0.2 : a <= 26 ? -0.1 : a <= 28 ? -0.25 : a <= 30 ? -0.4 : a <= 32 ? -0.6 : a <= 34 ? -0.9 : -1.25);
  function retire(L, ctx, off) {
    const rng = R(L, 'age'), lost = new Set(L.inj.filter(x => x[3] >= 400).map(x => x[0]));
    // How much star power and how many big scorers the league started with.
    const sorted = k => list(L).map(k).sort((a, b) => b - a).slice(0, 420).map(v => +v.toFixed(2));
    if (!L.shape) L.shape = { imp: sorted(p => p.imp), u: sorted(p => p.pf[PF.u]) };
    if (L.phase === 'over') S.appraise(L);
    const change = {};
    list(L).forEach(p => {
      // Last chance to note what he did this year.
      p.won = honorsOf(L, p);
      const was = p.imp, mean = AGE(p.age + 1), path = p.age <= 24 ? S.pathOf(L, p)[2] : 0;
      p.age += 1;
      // Most summers are ordinary. Some change a career.
      let d = mean + path + gauss(rng) * (rng() < 0.2 ? 1.9 : 0.75) + (p.form || 0) * 0.3;
      if (lost.has(p.id)) d -= 1.1;
      if (p.age <= 24 && p.pot) d += p.pot * 0.3;
      if (p.age >= 30 && rng() < 0.1) d -= 1.2 + rng();           // it goes all at once for some
      if (p.imp >= 3 && d > 0) d *= p.imp >= 6.5 ? 0.35 : p.imp >= 5 ? 0.6 : p.age <= 24 ? 0.85 : 0.5;   // the top is hard to climb
      p.imp = +clamp(p.imp + d, -7.5, 9.6).toFixed(2);
      change[p.id] = [was, d, mean];
      // The ball follows how good he has become, and high picks get it for three
      // years whether they've earned it or not. After that, patience runs out.
      const kid = p.dr && p.dr[1] <= 10 && p.exp <= 1, sour = p.dr && p.dr[1] <= 30 && p.exp >= 2 && p.exp <= 4 && seen(p) < -0.3;
      let u = p.pf[PF.u] * (1 + clamp(d, -2.5, 2.5) * (kid && d < 0 ? 0 : 0.055)) * Math.exp(gauss(rng) * 0.06) * (sour ? 0.84 : 1);
      if (kid) u = Math.max(u, 20 + (10 - p.dr[1]) * 0.35);
      if (p.imp >= 2.5 && p.age <= 30) u = Math.max(u, 18.5 + 2.2 * Math.min(6.5, p.imp));
      p.pf[PF.u] = +clamp(u, 8, 34).toFixed(1);
      p.h = +clamp(p.h + (p.age >= 32 ? -0.035 : 0.015) + gauss(rng) * 0.03 - (lost.has(p.id) ? 0.08 : 0), 0.45, 0.99).toFixed(2);
      // Each skill goes its own way.
      const f = p.pf, kidly = p.age <= 25 ? 1 : 0, nudge = (i, by, sd, lo, hi) => { f[i] = +clamp(f[i] + by + gauss(rng) * sd, lo, hi).toFixed(4); };
      nudge(PF.p3, 0.003 * kidly, 0.011, 0.15, 0.46); nudge(PF.ft, 0.005 * kidly, 0.018, 0.4, 0.95); nudge(PF.p2, clamp(d, -2, 2) * 0.006, 0.011, 0.38, 0.74); nudge(PF.a3, -0.004, 0.035, 0, 0.88);
      [[PF.ftr, 0.1], [PF.ast, 0.08], [PF.stl, 0.08], [PF.blk, 0.08], [PF.orb, 0.07], [PF.drb, 0.05], [PF.tov, 0.06]].forEach(([i, sd]) => { f[i] = +(f[i] * Math.exp(gauss(rng) * sd)).toFixed(3); });
    });
    level(L, off, change, rng);
    off.grew.sort((a, b) => b[1] - a[1]); off.grew.length = Math.min(off.grew.length, 12);
    off.fell.sort((a, b) => a[1] - b[1]); off.fell.length = Math.min(off.fell.length, 12);
    list(L).slice().forEach(p => {
      const a = p.age, v = seen(p);
      if (STAYS[p.n] && !(a >= 37 && v < 1)) return;
      let q = a >= 41 ? 0.9 : a >= 39 ? (v >= 3 ? 0.35 : 0.75) : a >= 37 ? (v >= 3 ? 0.1 : v >= -0.5 ? 0.4 : 0.75) : a >= 35 ? (v >= 2 ? 0.02 : v >= -0.5 ? 0.18 : 0.55) : a >= 33 ? (v < -1 ? 0.35 : 0) : a >= 31 && p.t === 'FA' && v < -0.5 ? 0.6 : p.t === 'FA' && v < -2 ? 0.7 : p.t === 'FA' && a >= 27 ? 0.3 : 0;
      if (/Porzi/.test(p.n)) q = 1;
      if (rng() >= q) return;
      const notable = p.won.length || (p.hon && p.hon.length) || v >= 1;
      off.retired.push({ id: p.id, n: p.n, t: p.t, age: a, exp: p.exp + 1, hon: merge(p.hon, p.won), notable: !!notable });
      if (notable) say(L, 'Retire', p.t, `${p.n} is retiring after ${p.exp + 1} seasons.`, null, p.hon && p.hon.length >= 3);
      p.was = p.t; p.t = 'RET'; p.inj = null; p.ct = ''; p.opt = null; p.sal = [null, null, null, null, null, null];
    });
    const stays = x => L.players[x[0]].t !== 'RET';
    off.grew = off.grew.filter(stays); off.fell = off.fell.filter(stays);
    off.retired.sort((a, b) => (b.hon ? b.hon.length : 0) - (a.hon ? a.hon.length : 0) || b.exp - a.exp);
  }
  // Keeps the league the same shape year after year: who is better than whom
  // is settled above, but there are always about as many stars (and players who
  // take a lot of shots) as there were at the start.
  function level(L, off, change, rng) {
    list(L).sort((a, b) => b.imp - a.imp || (a.id < b.id ? -1 : 1)).slice(0, L.shape.imp.length).forEach((p, i) => {
      p.imp = +(p.imp * 0.5 + L.shape.imp[i] * 0.5).toFixed(2);
    });
    const key = p => p.pf[PF.u] + p.imp * 0.9;
    list(L).sort((a, b) => key(b) - key(a) || (a.id < b.id ? -1 : 1)).slice(0, L.shape.u.length).forEach((p, i) => {
      p.pf[PF.u] = +(p.pf[PF.u] * 0.45 + L.shape.u[i] * 0.55).toFixed(1);
      // And the best of them make shots like it.
      if (p.imp >= 3.5) { p.pf[PF.p2] = +Math.max(p.pf[PF.p2], 0.5 + (p.imp - 3.5) * 0.008).toFixed(4); p.pf[PF.ft] = +Math.max(p.pf[PF.ft], 0.74).toFixed(4); if (p.pf[PF.a3] > 0.25) p.pf[PF.p3] = +Math.max(p.pf[PF.p3], 0.335).toFixed(4); }
    });
    // What the league expects of him now: last year's read, a year older, and
    // some of the summer's news. The rest shows once he plays.
    list(L).forEach(p => {
      const [was, , mean] = change[p.id], real = p.imp - was;
      p.see = +clamp(seen(p) + mean * 0.6 + (real - mean) * 0.3 + gauss(rng) * 0.3, -6, 10).toFixed(2);
      p.sv = null; p.r = rate(p.see);
      if (real >= 1.3 && p.imp >= 1) off.grew.push([p.id, +real.toFixed(2)]);
      if (real <= -1.3 && was >= 1.5) off.fell.push([p.id, +real.toFixed(2)]);
    });
  }
  // Honors earned this season, as [name, [year]] pairs.
  function honorsOf(L, p) {
    const out = [], y = L.season + 1, a = L.awards, st = L.star;
    const add = n => out.push([n, [y]]);
    if (st && ((st.east || []).concat(st.west || [], st.res ? st.res.east.concat(st.res.west) : [])).some(x => (x.id || x[0] || x) === p.id)) add('All-Star');
    if (a) {
      const first = k => a[k] && a[k][0] && a[k][0].id === p.id;
      if (first('mvp')) add('Most Valuable Player'); if (first('dpoy')) add('Defensive Player of the Year'); if (first('roy')) add('Rookie of the Year'); if (first('smoy')) add('Sixth Man of the Year'); if (first('mip')) add('Most Improved Player');
      a.nba.forEach((l, i) => { if (l.includes(p.id)) add(`All-NBA ${['First', 'Second', 'Third'][i]} Team`); });
      a.def.forEach((l, i) => { if (l.includes(p.id)) add(`All-Defensive ${['First', 'Second'][i]} Team`); });
      if (a.rook[0].includes(p.id)) add('All-Rookie First Team');
    }
    const po = L.po;
    if (po && po.champ === p.t && p.pst.gp) add('NBA Champion');
    const f = po && po.series.find(s => s.r === 3);
    if (f && f.mvp && f.mvp.id === p.id) add('Finals MVP');
    return out;
  }
  function merge(had, won) {
    const m = new Map((had || []).map(([n, ys]) => [n, ys.slice()]));
    (won || []).forEach(([n, ys]) => { m.set(n, (m.get(n) || []).concat(ys)); });
    return [...m].map(([n, ys]) => [n, ys]);
  }

  // ---------- picks and who owns them ----------
  // Trades made in this world, as rules the pick ledger understands.
  function owedRules(L, year, round) {
    const out = [];
    (L.owed || []).forEach(([from, to, kind, text, note]) => {
      const m = /^(\d{4})/.exec(text || '');
      if (!m || +m[1] !== year || /real trade/i.test(note || '')) return;
      if (kind === 'Swap') { if (round === 1) out.push({ refs: [from, to], to: [to, from] }); return; }
      if ((kind === 'First') !== (round === 1)) return;
      const p = /top-(\d+) protected/.exec(text);
      out.push({ refs: [from], to: [to], ...(p ? { when: [from, +p[1] + 1, 99] } : {}) });
    });
    return out;
  }
  const wins = (L, t) => (L.teams[t] ? L.teams[t].rec.w : 0);
  function draftLeague(L) {
    const ids = [...new Set(teamList(L).concat(L.season + 1 >= Core.EXPANSION_YEAR ? ['LVS', 'SEA'] : []))];
    return ids.map(t => {
      const i = S.info(t) || { conf: 'West', name: t };
      return { id: t, name: i.name, logo: i.logo, conf: i.conf, wins: L.season + 1 === Core.EXPANSION_YEAR && (t === 'LVS' || t === 'SEA') ? 0 : wins(L, t), losses: L.teams[t] ? L.teams[t].rec.l : 0, year: L.season + 1 };
    });
  }
  function lottery(L, ctx, off) {
    const y = off.y;
    // A draft the Draft RP has already held stands as it happened.
    if (ctx && ctx.picks && ctx.picks.length) { off.lottery = { held: true, order: ctx.picks.map(p => p.team && p.team.id), from: [], winners: ctx.picks.slice(0, 4).map(p => p.team && p.team.id) }; return; }
    const lot = Core.runLottery(draftLeague(L), R(L, 'lottery'), { year: y, history: L.lotteries || [], rules: round => owedRules(L, y, round) });
    const order = lot.order.map(t => t.id);
    off.lottery = { order, from: lot.from.slice(), firstRound: lot.firstRound, winners: lot.lotteryWinners.map(t => t.id), via: lot.lotteryWinners.map(t => t.via || null), top: lot.top, drawSize: lot.drawSize, field: lot.field };
    (L.lotteries = L.lotteries || []).push(lot.top);
    S.moment(L, 'lottery');
    say(L, 'Lottery', order[0], `${short(order[0])} wins the draft lottery${off.lottery.from[0] ? ` with the pick from ${short(off.lottery.from[0])}` : ''}.`, null, true);
  }

  // Lottery night, in May: the season is over for everyone in it.
  function lotteryNight(L) { const box = { y: L.season + 1, lottery: null }; lottery(L, {}, box); L.lot = box.lottery; }

  // ---------- the expansion draft ----------
  const NEW = { SEA: 'Frank Vogel', LVS: 'Becky Hammon' };
  function expansion(L, ctx, off) {
    const rng = R(L, 'expansion');
    Object.entries(NEW).forEach(([t, coach]) => { if (!L.teams[t]) L.teams[t] = S.freshTeam(L, { id: t, coach, last: [0, 0], dead: 0, fo: t === 'SEA' ? 68 : 58, habit: t === 'SEA' ? 'Patient' : 'Aggressive' }); });
    const open = [];
    teamList(L).filter(t => !NEW[t]).forEach(t => {
      const own = roster(L, t).filter(p => p.ct !== 'T' && p.sal && p.sal[1] != null).sort((a, b) => outlookValue(b) - outlookValue(a) || (a.id < b.id ? -1 : 1));
      const keep = new Set(own.slice(0, 8).map(p => p.id));
      own.filter(p => !keep.has(p.id) && !STAYS[p.n]).forEach(p => open.push(p));
    });
    const taken = new Set(), got = { SEA: 0, LVS: 0 }, pay = { SEA: 0, LVS: 0 };
    const order = rng() < 0.5 ? ['SEA', 'LVS'] : ['LVS', 'SEA'];
    for (let n = 0; n < 28; n++) {
      const t = order[(n % 4 === 0 || n % 4 === 3) ? 0 : 1];
      const pool = open.filter(p => p.t !== t && !taken.has(p.t) && !NEW[p.t]);
      if (!pool.length) break;
      const score = p => outlookValue(p) - Math.max(0, p.sal[1] - worth(L, p)) / cap(L) * 14 - (pay[t] + p.sal[1] > cap(L) * 0.85 ? p.sal[1] / cap(L) * 30 : 0) + (rng() - 0.5) * 0.8;
      const best = pool.map(p => [p, score(p)]).sort((a, b) => b[1] - a[1])[0][0];
      taken.add(best.t);
      off.expansion.push({ n: n + 1, t, from: best.t, id: best.id });
      move(L, 'expansion', { t, from: best.t, id: best.id });
      best.t = t; got[t]++; pay[t] += best.sal[1];
    }
    off.expansion.slice(0, 4).forEach(x => say(L, 'Expansion', x.t, `${L.players[x.id].n} is taken from ${short(x.from)} by ${short(x.t)}.`, x.id, true));
  }

  // ---------- the draft ----------
  const FIRST = 'Jalen Marcus Isaiah Cameron Darius Elijah Noah Jaylen Trey Amari Kobe Xavier Malik Andre Luka Mateo Nikola Ousmane Tyrese Caleb Devin Jordan Micah Zion Kai Aiden Rashad Terrence Yannick Hugo Amadou Julian Corey Keon Dante Omari Silas Jonah Ezra Nico'.split(' ');
  const LAST = 'Bennett Okafor Reyes Whitfield Hargrove Diallo Petrovic Lindqvist Moreau Vance Holloway Pierce Okoro Santos Achebe Kowalski Brooks Ferrell Daniels Mbaye Sutton Castillo Novak Ashford Bishop Crowder Ellison Fontaine Gaines Hollins Irby Jamison Kessay Lowe Merritt Nwosu Obi Prescott Quarles Ruffin'.split(' ');
  const SCHOOLS = 'Duke|Kansas|Kentucky|UConn|Arizona|Houston|Michigan|Florida|Alabama|Tennessee|Illinois|Purdue|Gonzaga|Baylor|Arkansas|North Carolina|BYU|Texas Tech|Iowa State|St. John’s|Auburn|Louisville|Virginia|Creighton|Real Madrid|ASVEL|Mega Basket'.split('|');
  const POS = ['PG', 'SG', 'SF', 'PF', 'C'];
  function invented(L, n) {
    const rng = R(L, 'class'), out = [], seen = new Set();
    while (out.length < n) {
      const name = `${FIRST[Math.floor(rng() * FIRST.length)]} ${LAST[Math.floor(rng() * LAST.length)]}`;
      if (seen.has(name)) continue; seen.add(name);
      const pos = POS[Math.floor(rng() * 5)], base = { PG: 74, SG: 77, SF: 79, PF: 81, C: 83 }[pos], inch = base + Math.floor(rng() * 4) - 1;
      out.push({ name, pos, ht: `${Math.floor(inch / 12)}-${inch % 12}`, wt: Math.round(170 + (inch - 72) * 7 + rng() * 20), age: 19 + Math.floor(rng() * rng() * 4), school: SCHOOLS[Math.floor(rng() * SCHOOLS.length)] });
    }
    return out;
  }
  // The typical shot and stat profile at a position, from the league itself.
  function template(L, pos) {
    const pool = list(L).filter(p => p.pos === pos && p.imp > -2 && p.imp < 2);
    const src = pool.length >= 5 ? pool : list(L);
    return src[0].pf.map((_, i) => src.reduce((n, p) => n + p.pf[i], 0) / src.length);
  }
  const slug = (L, name) => { let s = name.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, '').trim().replace(/ +/g, '-'), k = s, n = 2; while (L.players[k]) k = `${s}-${n++}`; return k; };
  function rookie(L, x, pick, t, y, rng) {
    const pos = POS.includes(x.pos) ? x.pos : /G/.test(x.pos || '') ? 'SG' : /C/.test(x.pos || '') ? 'C' : 'SF';
    const base = pick === 1 ? 1.3 : pick <= 3 ? 0.3 : pick <= 8 ? -0.7 : pick <= 14 ? -1.3 : pick <= 22 ? -1.9 : pick <= 32 ? -2.3 : -3;
    // Most rookies hurt their team. What they were drafted for is what people see.
    const imp = +clamp(base + gauss(rng) * 1.25, -5, 4.2).toFixed(2), see = +clamp(base + 0.9 + (imp - base) * 0.35 + gauss(rng) * 0.4, -3, 4.5).toFixed(2), pot = +clamp((pick <= 3 ? 2.5 : pick <= 5 ? 1.9 : pick <= 14 ? 1.1 : pick <= 32 ? 0.7 : 0.35) + gauss(rng) * 1.3, -1.5, 4.2).toFixed(2);
    const pf = template(L, pos);
    pf[PF.u] = clamp(pf[PF.u] * (1 + (see - 0.3) * 0.08) + gauss(rng) * 2, pick <= 10 ? 19.5 : 10, 31);
    [PF.a3, PF.ftr, PF.orb, PF.drb, PF.ast, PF.stl, PF.blk, PF.tov].forEach(i => { pf[i] = pf[i] * Math.exp(gauss(rng) * 0.25); });
    // Fewer threes means more time at the rim and the line.
    pf[PF.ftr] *= clamp(1 - (pf[PF.a3] - 0.42) * 0.7, 0.7, 1.4);
    pf[PF.p2] = clamp(pf[PF.p2] + (imp - 0.5) * 0.01 + gauss(rng) * 0.02, 0.4, 0.66); pf[PF.p3] = clamp(pf[PF.p3] - 0.015 + gauss(rng) * 0.025, 0.26, 0.41); pf[PF.ft] = clamp(pf[PF.ft] + gauss(rng) * 0.05, 0.55, 0.9);
    const age = x.age || (x.dob ? y - +String(x.dob).slice(0, 4) : ({ FR: 19, SO: 20, JR: 21, SR: 22 }[x.class] || 20));
    // Rookie scale, four years for a first-rounder; a short, cheap one after.
    const scale = cap(L) / 187;
    let sal, opt = null, ct = 'R';
    if (pick <= 32) { const a = +((pick <= 1 ? 13 : 12.8 * Math.pow(pick, -0.43)) * scale).toFixed(2); sal = [a, +(a * 1.05).toFixed(2), +(a * 1.1).toFixed(2), +(a * 1.4).toFixed(2), null, null]; opt = `${season(y + 2)} team option, ${season(y + 3)} team option`; }
    else if (pick <= 48) { const a = +(2.1 * scale).toFixed(2); sal = [a, +(a * 1.15).toFixed(2), null, null, null, null]; ct = 'S'; }
    else { sal = [null, null, null, null, null, null]; ct = 'T'; }
    const p = { id: slug(L, x.name), n: x.name, t, pos, age, ht: x.ht || '6-6', wt: x.wt || 205, dob: x.dob || null, col: x.school || null, r: rate(see), imp, see, pot, h: +clamp(0.86 + gauss(rng) * 0.08, 0.6, 0.98).toFixed(2), ct, sal, opt, exp: -1, dr: [y, pick, t], pf: pf.map(v => +v.toFixed(4)), hist: [], form: 0, grow: 0, inj: null, st: S.stat(), pst: S.stat() };
    if (x.college) p.cst = x.college;
    L.players[p.id] = p;
    return p;
  }
  function draft(L, ctx, off) {
    const y = off.y, rng = R(L, 'draft');
    if (!off.lottery) lottery(L, ctx, off);
    const held = !!(ctx.picks && ctx.picks.length), order = off.lottery.order, n = held ? ctx.picks.length : order.length;
    const board = (held ? ctx.picks : ctx.board && ctx.board.length >= 20 ? ctx.board : []).slice();
    if (!held && board.length < n) board.push(...invented(L, n - board.length));
    const left = board.slice();
    for (let i = 0; i < n; i++) {
      const pick = i + 1, t = held ? (ctx.picks[i].team || {}).id : order[i];
      if (!t || !L.teams[t]) continue;
      let x;
      if (held) x = ctx.picks[i];
      else {
        // Best available, nudged by what the team is short of.
        const own = roster(L, t), need = pos => Math.max(0, 2 - own.filter(p => p.pos === pos && seen(p) > 0).length);
        const fo = (L.teams[t].fo || 55) / 100;
        const scored = left.slice(0, 6).map((c, k) => [c, -k + need(c.pos) * 0.9 + gauss(rng) * (1.7 - fo)]);
        x = scored.sort((a, b) => b[1] - a[1])[0][0];
        left.splice(left.indexOf(x), 1);
      }
      const p = rookie(L, x, held ? ctx.picks[i].pick : pick, t, y, rng);
      off.draft.push({ pick: held ? ctx.picks[i].pick : pick, t, from: held && t === order[i] ? off.lottery.from[i] || null : held ? null : off.lottery.from[i] || null, id: p.id });
    }
    off.draft.slice(0, 5).forEach(d => say(L, 'Draft', d.t, `${short(d.t)} takes ${L.players[d.id].n} with the No. ${d.pick} pick.`, d.id, d.pick === 1));
  }

  // ---------- contracts ----------
  const optionFor = (p, y, who) => String(p.opt || '').includes(`${season(y)} ${who} option`);
  function options(L, ctx, off) {
    const rng = R(L, 'options'), y = off.y;
    list(L).forEach(p => {
      if (p.exp === -1) { p.exp = 0; return; }                  // this summer's rookies
      p.exp += 1;
      if (!p.sal || p.t === 'FA') return;
      const nextPay = p.sal[1], v = worth(L, p);
      let keep = nextPay != null;
      if (keep && optionFor(p, y, 'team')) { keep = nextPay <= v * 1.25 + cap(L) * 0.008 || (p.exp <= 2 && nextPay <= v * 1.9);
        if (!keep && p.dr && p.dr[1] <= 14) { (off.busts = off.busts || []).push(p.id); say(L, 'Deal', p.t, `${p.n}, the No. ${p.dr[1]} pick in ${p.dr[0]}, has his option declined by ${short(p.t)}.`, p.id, p.dr[1] <= 5); } move(L, keep ? 'picked up' : 'declined', { t: p.t, id: p.id, pay: nextPay }); }
      else if (keep && optionFor(p, y, 'player')) { keep = !(v > nextPay * 1.18) || !!STAYS[p.n]; move(L, keep ? 'opted in' : 'opted out', { t: p.t, id: p.id, pay: nextPay }); }
      p.was = p.t; p.bird = p.sal[0] != null;
      p.sal = keep ? p.sal.slice(1).concat(null) : [null, null, null, null, null, null];
      if (p.sal[0] != null) return;
      if (p.ct === 'T') return;                                 // two-ways are sorted out at camp
      p.rfa = p.ct === 'R' && p.exp <= 4;
      // A high pick his own team won't keep.
      if (p.ct === 'R' && p.dr && p.dr[1] <= 14 && seen(p) < -0.6 && !(off.busts || []).includes(p.id)) { p.rfa = false; (off.busts = off.busts || []).push(p.id); say(L, 'Deal', p.t, `${short(p.t)} won’t make an offer to ${p.n}, the No. ${p.dr[1]} pick in ${p.dr[0]}.`, p.id); }
      p.t = 'FA'; p.opt = null;
    });
    // Rookie deals heading into their last year: some get extended early, most below the max.
    list(L).filter(p => p.t !== 'FA' && p.ct === 'R' && p.exp === 3 && p.sal && p.sal[0] != null && p.sal[1] == null).forEach(p => {
      const v = worth(L, p);
      if (v < cap(L) * 0.1 || rng() > 0.6) return;
      const pay = +Math.min(cap(L) * 1.07 * (v > cap(L) * 0.24 && p.r >= 90 ? 0.25 : 0.225), v * (0.9 + rng() * 0.12)).toFixed(2), years = 4 + (rng() < 0.4 ? 1 : 0);
      for (let k = 1; k <= 5; k++) p.sal[k] = k <= years ? +(pay * (1 + 0.06 * (k - 1))).toFixed(2) : null;
      p.ct = 'S';
      move(L, 'extension', { t: p.t, id: p.id, pay, years });
      say(L, 'Deal', p.t, `${p.n} agrees to a ${years}-year, ${money(pay * years * 1.09)} extension with ${short(p.t)}.`, p.id, p.r >= 88);
    });
    if (S.hooks.market) S.hooks.market(L, list(L).filter(p => p.t === 'FA' && p.was && p.was !== 'FA').sort((a, b) => worth(L, b) - worth(L, a)), rng);
  }

  // ---------- free agency ----------
  const need = (L, t, p) => {
    const own = roster(L, t);
    const better = own.filter(q => q.pos === p.pos && seen(q) >= seen(p)).length;
    return better === 0 ? 1 : better === 1 ? 0.65 : better === 2 ? 0.3 : 0.08;
  };
  const LIMIT = (L, t) => {
    const h = L.teams[t].habit || '';
    return /Win-now|Star hunter/.test(h) ? line(L, 'Second apron') - 1 : /Thrifty/.test(h) ? line(L, 'Luxury tax') * 0.95 : /Rebuilding|Patient/.test(h) ? line(L, 'Salary cap') * 1.06 : line(L, 'Luxury tax') * 1.01;
  };
  const MARKET = { LAL: 0.09, NYK: 0.08, GSW: 0.06, MIA: 0.07, LAC: 0.03, BKN: 0.02, BOS: 0.03, CHI: 0.02, DAL: 0.03, PHI: 0.02, SEA: 0.01, LVS: 0.03 };
  function contract(L, p, pay, rng) {
    const years = p.age <= 27 ? (pay > cap(L) * 0.1 ? 3 + Math.floor(rng() * 3) : 2 + Math.floor(rng() * 2)) : p.age <= 31 ? 2 + Math.floor(rng() * 3) : p.age <= 34 ? 1 + Math.floor(rng() * 2) : 1;
    const flat = pay <= floorPay(L) * 1.2 ? Math.min(years, 1 + Math.floor(rng() * 2)) : years;
    const sal = [0, 1, 2, 3, 4, 5].map(k => (k < flat ? +(pay * (1 + 0.05 * k)).toFixed(2) : null));
    const y = L.off.y, opt = flat >= 3 && pay > cap(L) * 0.15 && rng() < 0.45 ? `${season(y + flat - 1)} player option` : flat >= 2 && pay < cap(L) * 0.09 && rng() < 0.35 ? `${season(y + flat - 1)} team option` : null;
    return { sal, years: flat, opt };
  }
  function sign(L, p, t, pay, rng, how) {
    const c = contract(L, p, pay, rng), was = p.was;
    p.t = t; p.sal = c.sal; p.opt = c.opt; p.ct = p.rfa && t === was ? 'S' : 'S';
    p.rfa = false; delete p.bird;
    const total = c.sal.reduce((n, x) => n + (x || 0), 0), stay = t === was;
    move(L, stay ? 're-signed' : 'signed', { t, from: was && !stay ? was : null, id: p.id, pay, years: c.years, how });
    if (seen(p) >= 1) say(L, 'Deal', t, `${p.n} ${stay ? 're-signs with' : 'signs with'} ${short(t)}: ${c.years} year${c.years > 1 ? 's' : ''}, ${money(total)}.`, p.id, p.r >= 88);
  }
  const standard = (L, t) => roster(L, t).filter(p => p.ct !== 'T');
  function freeagency(L, ctx, off) {
    const rng = R(L, 'fa'), used = {};
    const pool = list(L).filter(p => p.t === 'FA').sort((a, b) => worth(L, b) - worth(L, a) || (a.id < b.id ? -1 : 1));
    const strong = t => (S.strength(L, t, true) || 0);
    const power = {}; teamList(L).forEach(t => { power[t] = strong(t); });
    pool.forEach(p => {
      const v = worth(L, p), star = v >= cap(L) * 0.22;
      const bids = [];
      teamList(L).forEach(t => {
        if (!allowed(p, t)) return;
        // A new team waives the ends of its expansion bench to sign better, but
        // spends under a smaller cap its first summer, as the rules have it.
        const young = !!NEW[t] && off.y === Core.EXPANSION_YEAR;
        const size = standard(L, t).filter(q => !young || seen(q) > -0.9 || (q.dr && q.dr[0] === off.y)).length;
        if (size >= 15 && !(t === p.was && star)) return;
        const pay = payroll(L, t), room = cap(L) * (young ? 0.72 : 1) - pay, fit = need(L, t, p), mine = t === p.was && p.bird;
        const want = v * (0.93 + rng() * 0.16) * (fit > 0.5 || mine ? 1 : 0.85);
        let offer = 0, how = null;
        const floor = cap(L) * (young ? 0.55 : 0.9);
        if (mine && pay + want <= Math.max(LIMIT(L, t), star ? line(L, 'Second apron') + 12 : cap(L)) && (fit > 0.25 || star || rng() < 0.4)) { offer = want * (star ? 1.06 : 1); how = 'Bird'; }
        else if (pay < floor && room >= want && fit > 0.25) { offer = Math.min(want * 1.3, room); how = 'room'; }
        else if (room >= Math.max(want * 0.8, floorPay(L))) { offer = Math.min(want, room); how = 'room'; }
        else if (!young && pay < line(L, 'First apron') && !used[t] && fit > 0.25) { offer = Math.min(want, cap(L) * 0.075); how = 'mle'; }
        else if (size < 15) { offer = floorPay(L); how = 'minimum'; }
        if (!offer || (fit < 0.25 && how !== 'minimum' && !mine)) return;
        const contend = clamp((power[t] || 0) / 10, -0.6, 0.8), ambition = p.age >= 30 ? 0.22 : star ? 0.16 : 0.07;
        const score = (offer / Math.max(v, floorPay(L))) * (1 + ambition * contend + (mine ? (star ? 0.42 : 0.38) : 0) + (MARKET[t] || 0) + fit * 0.1 + gauss(rng) * 0.06);
        bids.push({ t, offer: +offer.toFixed(2), how, score });
      });
      // No one is paid past the most the rules allow.
      bids.forEach(b => { b.offer = Math.min(b.offer, +(cap(L) * maxShare(p.exp) * (b.t === p.was ? 1.05 : 1)).toFixed(2)); });
      // The few who aren't going anywhere.
      if (STAYS[p.n]) { sign(L, p, STAYS[p.n], Math.max(floorPay(L), v), rng, 'Bird'); return; }
      if (!bids.length) return;
      bids.sort((a, b) => b.score - a.score);
      let win = bids[0];
      // Restricted: the old team can match.
      const home = bids.find(b => b.t === p.was);
      if (p.rfa && p.was && win.t !== p.was && win.offer <= v * 1.1 && payroll(L, p.was) + win.offer <= line(L, 'Second apron') && (home || rng() < 0.5)) win = { t: p.was, offer: win.offer, how: 'matched' };
      // Nobody takes a minimum if he can wait, and fringe players often go unsigned.
      if (win.how === 'minimum' && seen(p) < -1.2 && rng() < 0.55) return;
      if (win.how === 'mle') used[win.t] = true;
      sign(L, p, win.t, Math.max(floorPay(L), win.offer), rng, win.how);
    });
    off.fa = off.moves.filter(m => m.type === 'signed' || m.type === 're-signed').sort((a, b) => b.pay - a.pay).length;
  }

  // ---------- trades ----------
  const NOPE = [['MIN', 'PHX']];
  const canDeal = (a, b) => a !== b && !NOPE.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
  const movable = (p, to) => !STAYS[p.n] && allowed(p, to) && p.ct !== 'T' && p.sal && p.sal[0] != null && !(p.inj);
  // First-round picks a team can still send: not already promised, not back to back.
  function freePick(L, t, y0) {
    for (let y = y0 + 1; y <= y0 + 5; y++) {
      const gone = yy => (L.owed || []).some(o => o[0] === t && o[2] === 'First' && String(o[3]).startsWith(String(yy)));
      if (!gone(y) && !gone(y - 1) && !gone(y + 1)) return y;
    }
    return null;
  }
  const fits = (L, t, out, inc) => {
    const pay = payroll(L, t) - out + inc;
    if (pay <= cap(L)) return true;
    if (payroll(L, t) > line(L, 'First apron')) return inc <= out;
    return inc <= out * 1.25 + 0.25;
  };
  // A star leaves a team going nowhere for one that thinks it is a piece away.
  function blockbuster(L, rng, y0, done) {
    const ids = teamList(L), rec = t => { const r = L.teams[t].rec; return r.w + r.l ? r.w / (r.w + r.l) : 0.5; };
    const sellers = ids.filter(t => rec(t) < 0.42 && !done.has(t)), buyers = ids.filter(t => !done.has(t) && rec(t) > 0.5).sort((a, b) => rec(b) - rec(a) + (gauss(rng)) * 0.15);
    const stars = sellers.flatMap(t => roster(L, t).filter(p => seen(p) >= 3 && p.age >= 26)).sort((a, b) => seen(b) - seen(a) + gauss(rng) + Math.min(3, (L.talk || {})[b.id] || 0) - Math.min(3, (L.talk || {})[a.id] || 0));
    for (const star of stars) {
      for (const buyer of buyers) {
        const seller = star.t;
        if (!canDeal(seller, buyer) || !movable(star, buyer)) continue;
        const bold = /Win-now|Star hunter|Aggressive|Impatient/.test(L.teams[buyer].habit || '') ? 0.75 : 0.35;
        if (rng() > bold) continue;
        const inc = star.sal[0], back = [];
        let out = 0;
        const chips = roster(L, buyer).filter(p => movable(p, seller) && seen(p) < seen(star) - 1).sort((a, b) => b.sal[0] - a.sal[0]);
        for (const c of chips) { if (fits(L, buyer, out, inc) && fits(L, seller, inc, out) && out > 0) break; if (back.length >= 3 || seen(c) > 3.5) continue; if (out + c.sal[0] > inc * 1.3 + 4) continue; back.push(c); out += c.sal[0]; }
        if (!back.length || !fits(L, buyer, out, inc) || !fits(L, seller, inc, out) || standard(L, seller).length + back.length - 1 > 16) continue;
        const picks = [];
        const count = seen(star) >= 5 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const y = freePick(L, buyer, y0);
          if (!y) break;
          const prot = i || rng() < 0.4 ? `${y}, top-${rng() < 0.5 ? 4 : 8} protected` : `${y}, unprotected`;
          L.owed.push([buyer, seller, 'First', prot, `${star.n} to ${short(buyer)}, ${y0}`]);
          picks.push(prot);
        }
        return trade(L, [[seller, buyer, [star]], [buyer, seller, back]], picks.length ? { from: buyer, to: seller, picks } : null, true);
      }
    }
    return null;
  }
  // Two teams even up: each sends from where it is deep to where the other is thin.
  function swap(L, rng, done) {
    const ids = teamList(L).filter(t => !done.has(t)), pick = a => a[Math.floor(rng() * a.length)];
    for (let tries = 0; tries < 60; tries++) {
      const a = pick(ids), b = pick(ids);
      if (!a || !b || !canDeal(a, b)) continue;
      const deep = (t, o) => roster(L, t).filter(p => movable(p, o) && seen(p) > -1.5 && seen(p) < 3 && need(L, t, p) < 0.5 && need(L, o, p) > 0.5);
      const x = pick(deep(a, b)), yy = x && deep(b, a).filter(q => q.pos !== x.pos && Math.abs(seen(q) - seen(x)) < 0.8);
      const y = yy && pick(yy);
      if (!y || !fits(L, a, x.sal[0], y.sal[0]) || !fits(L, b, y.sal[0], x.sal[0])) continue;
      return trade(L, [[a, b, [x]], [b, a, [y]]], null, false);
    }
    return null;
  }
  function trade(L, legs, picks, big) {
    const parts = legs.map(([from, to, ps]) => ({ from, to, ids: ps.map(p => p.id), names: ps.map(p => p.n) }));
    legs.forEach(([, to, ps]) => ps.forEach(p => { p.t = to; p.said = null; }));
    const t = { d: L.date, legs: parts, picks, big: !!big };
    (L.trades = L.trades || []).push(t);
    if (L.trades.length > 150) L.trades.splice(0, L.trades.length - 150);
    const a = parts[0], b = parts[1];
    const got = (leg, extra) => leg.names.concat(extra || []).join(', ');
    say(L, 'Trade', a.to, `${short(a.to)} gets ${got(a)}; ${short(b.to)} gets ${got(b, picks ? [`${picks.picks.length} first-round pick${picks.picks.length > 1 ? 's' : ''}`] : [])}.`, null, big);
    return t;
  }
  function summerTrades(L, ctx, off) {
    const rng = R(L, 'trades'), done = new Set();
    const mark = t => t && t.legs.forEach(l => done.add(l.from));
    const bigs = 1 + Math.floor(rng() * 3);
    for (let i = 0; i < bigs; i++) mark(blockbuster(L, rng, off.y, done));
    for (let i = 0; i < 3 + Math.floor(rng() * 4); i++) mark(swap(L, rng, done));
    off.trades = (L.trades || []).filter(t => t.d === L.date).length;
  }
  // The February deadline, during the season.
  function deadline(L) {
    const rng = rngOf(`${L.seed}|deadline|${L.season}`), done = new Set();
    const mark = t => t && t.legs.forEach(l => done.add(l.from));
    const n = (L.trades || []).length;
    for (let i = 0; i < 1 + Math.floor(rng() * 2); i++) if (rng() < 0.75) mark(blockbuster(L, rng, L.season + 1, done));
    for (let i = 0; i < 3 + Math.floor(rng() * 4); i++) mark(swap(L, rng, done));
    return (L.trades || []).length - n;
  }

  // ---------- Summer League ----------
  // Two weeks and more: four teams each in Sacramento and Salt Lake City, then
  // everyone in Las Vegas for four games, a bracket for the best eight and one
  // last game for the rest. Played a day at a time, like the season.
  const EVENTS = { cal: 'California Classic', slc: 'Salt Lake City', lv: 'Las Vegas' };
  function summerSetup(L, off) {
    const rng = R(L, 'summer'), ids = teamList(L), squads = {}, y = off.y;
    const by = (a, b) => seen(b) - seen(a) || (a.id < b.id ? -1 : 1);
    // Rookies, second-years and two-way players, then young free agents, then
    // men nobody has heard of.
    const spare = list(L).filter(p => p.t === 'FA' && p.age <= 26 && !p.inj).sort(by), class_ = invented(L, 400), taken = new Set(Object.values(L.players).map(p => p.n));
    ids.forEach(t => { squads[t] = roster(L, t).filter(p => (p.exp <= 1 || p.ct === 'T') && p.imp < 4).sort(by).slice(0, 11).map(p => p.id); });
    ids.slice().sort(() => rng() - 0.5).forEach(t => {
      while (squads[t].length < 8 && spare.length) squads[t].push(spare.shift().id);
      while (squads[t].length < 10) {
        const x = class_.pop(); if (!x) break; if (taken.has(x.name)) continue; taken.add(x.name);
        const p = rookie(L, x, 60, 'FA', y, rng); Object.assign(p, { dr: null, exp: 0, age: p.age + 2, ct: '', su: 1, imp: +Math.min(p.imp, -2).toFixed(2), see: +Math.min(p.see, -1.8).toFixed(2) });
        squads[t].push(p.id);
      }
    });
    const games = [], day = (m, d) => at(y, m, d);
    const put = (d, h, a, ev, round) => games.push({ id: `${y}-su-${String(games.length + 1).padStart(3, '0')}`, d, h, a, ev, su: 1, m: 0, ...(round ? { round } : {}) });
    const four = (T, ev, days) => { const [a, b, c, d] = T; [[[a, b], [c, d]], [[a, c], [b, d]], [[a, d], [b, c]]].forEach((r, i) => r.forEach(([h, v]) => put(days[i], h, v, ev))); };
    four(['SAC', 'GSW', 'LAL', 'SAS'], 'cal', [day(7, 5), day(7, 6), day(7, 8)]);
    four(['UTA', 'OKC', 'MEM', 'PHI'], 'slc', [day(7, 5), day(7, 7), day(7, 8)]);
    const order = ids.slice().sort(() => rng() - 0.5), n = order.length;
    for (let k = 0; k < 4; k++) {
      const rest = order.slice(1), rot = [order[0]].concat(rest.slice(k * 3), rest.slice(0, k * 3));
      for (let i = 0; i < n / 2; i++) put(day(7, 10 + k * 2 + (i % 2)), rot[i], rot[n - 1 - i], 'lv');
    }
    const table = {}; ids.forEach(t => { table[t] = { w: 0, l: 0, pd: 0 }; });
    off.summer = { live: true, squads, sched: games, res: {}, st: {}, table, champ: null, mvp: null };
    clockOut(off.summer);
  }
  // Tip times: a day's games run one after another on two floors.
  function clockOut(s) { const by = {}; s.sched.forEach(g => { (by[g.d] = by[g.d] || []).push(g); }); Object.values(by).forEach(l => l.forEach((g, i) => { g.m = 900 + Math.floor(i / 2) * 120 + (i % 2) * 30; })); }
  const summerNextDay = s => { const g = s && s.sched.find(x => !s.res[x.id]); return g ? Math.min(...s.sched.filter(x => !s.res[x.id]).map(x => x.d)) : null; };
  function summer(L, ctx, off) {
    if (!off.summer || !off.summer.live) summerSetup(L, off);
    const s = off.summer, d = summerNextDay(s);
    L.date = d;
    const rng = rngOf(`${L.seed}|summer|${d}`), rows = [];
    const card = p => { const night = gauss(rng) * 1.1, pf = p.pf.slice(); pf[PF.p3] = clamp(pf[PF.p3] - 0.015 + gauss(rng) * 0.1, 0.06, 0.65); pf[PF.p2] = clamp(pf[PF.p2] - 0.02 + night * 0.022, 0.3, 0.72); pf[PF.tov] *= 1.15; return { id: p.id, slot: G.SLOT[p.pos] || 3, v: seen(p) + (p.dr && p.dr[0] === off.y && p.dr[1] <= 30 ? 2 : 0) + night * 0.5, o: p.imp / 2, d: p.imp / 2, pf, base: p.pf, um: Math.exp(night * 0.1), cap: 32 }; };
    const today = s.sched.filter(g => g.d === d && !s.res[g.id]);
    today.forEach(g => {
      const five = t => s.squads[t].map(id => L.players[id]).filter(p => p && p.t !== 'RET').map(card);
      const r = G.play({ id: g.h, players: five(g.h), adj: 0, pace: 1 }, { id: g.a, players: five(g.a), adj: 0, pace: 1 }, { rng, base: L.base, quarter: 600 });
      const sides = [r.home, r.away], tot = sides.map(x => { const t = S.zero(); x.lines.forEach(y => y.l.forEach((v, i) => { t[i] += v; })); return t; });
      sides.forEach((x, k) => x.lines.forEach(y => {
        const q = s.st[y.id] || (s.st[y.id] = { ...S.stat(), t: x.id }); q.t = x.id;
        q.gp++; q.gs += y.st; q.ts += sides[1 - k].poss;
        y.l.forEach((v, i) => { q.b[i] += v; q.tm[i] += tot[k][i]; q.op[i] += tot[1 - k][i]; }); y.on.forEach((v, i) => { q.on[i] += v; });
      }));
      const best = x => x.lines.slice().sort((a, b) => S.gmsc(b.l) - S.gmsc(a.l)).slice(0, 2).map(y => [y.id, y.l[B.pts], y.l[B.orb] + y.l[B.drb], y.l[B.ast]]);
      s.res[g.id] = { hs: r.home.score, as: r.away.score, q: [r.away.q, r.home.q], ot: r.ot, top: [best(r.away), best(r.home)] };
      const w = r.home.score > r.away.score ? g.h : g.a, l = w === g.h ? g.a : g.h, by = Math.abs(r.home.score - r.away.score);
      if (!g.round) { if (g.ev === 'lv') { s.table[w].w++; s.table[l].l++; s.table[w].pd += by; s.table[l].pd -= by; } }
      const top = best(w === g.h ? r.home : r.away)[0], star = L.players[top[0]];
      if (top[1] >= 30 || (star.dr && star.dr[0] === off.y && star.dr[1] <= 5 && top[1] >= 24)) say(L, 'Summer', w, `${star.n} scores ${top[1]} in a Summer League win over ${short(l)}.`, star.id);
      rows.push({ ...g, r: { home: r.home, away: r.away, ot: r.ot, pbp: r.pbp, ql: 600 }, rest: [] });
    });
    off.rows = rows;                                  // the page stores the box scores and clears this
    const won = id => { const g = s.sched.find(x => x.id === id), r = s.res[id]; return r.hs > r.as ? g.h : g.a; };
    const put = (day, h, a, round) => s.sched.push({ id: `${off.y}-su-${String(s.sched.length + 1).padStart(3, '0')}`, d: at(off.y, 7, day), h, a, ev: 'lv', su: 1, m: 0, round });
    if (summerNextDay(s) == null) {
      const last = today[0];
      if (!last.round) {
        const S8 = Object.keys(s.table).sort((a, b) => s.table[b].w - s.table[a].w || s.table[b].pd - s.table[a].pd);
        s.seeds = S8.slice(0, 8);
        [[0, 7], [3, 4], [1, 6], [2, 5]].forEach(([i, j]) => put(18, S8[i], S8[j], 'Quarterfinal'));
        for (let i = 8; i + 1 < S8.length; i += 2) put(18, S8[i], S8[i + 1], 'Consolation');
      } else if (last.round !== 'Semifinal' && last.round !== 'Championship') {
        const q = s.sched.filter(g => g.round === 'Quarterfinal').map(g => won(g.id));
        put(19, q[0], q[1], 'Semifinal'); put(19, q[2], q[3], 'Semifinal');
      } else if (last.round === 'Semifinal') {
        const q = s.sched.filter(g => g.round === 'Semifinal').map(g => won(g.id)); put(20, q[0], q[1], 'Championship');
      } else { finishSummerLeague(L, off, won(last.id)); return false; }
      clockOut(s);
    }
    return true;
  }
  function finishSummerLeague(L, off, champ) {
    const s = off.summer, per = (q, k) => q.b[B[k]] / q.gp;
    const value = id => { const q = s.st[id]; return S.gmsc(q.b) / q.gp + (q.t === champ ? 2.5 : 0); };
    const all = Object.keys(s.st).filter(id => s.st[id].gp >= 4 && L.players[id]).sort((a, b) => value(b) - value(a));
    s.champ = champ; s.mvp = all[0] || null; s.five = all.slice(0, 5); s.live = false;
    s.leaders = all.slice(0, 40).map(id => { const q = s.st[id]; return { id, t: q.t, gp: q.gp, pts: +per(q, 'pts').toFixed(1), reb: +(per(q, 'orb') + per(q, 'drb')).toFixed(1), ast: +per(q, 'ast').toFixed(1) }; });
    // A good July changes a few minds, a little.
    Object.keys(s.st).forEach(id => { const p = L.players[id], q = s.st[id]; if (p && q.gp >= 3 && p.see != null) p.see = +(p.see + clamp((S.gmsc(q.b) / q.gp - 9) * 0.05, -0.35, 0.6)).toFixed(2); });
    say(L, 'Summer', champ, `${short(champ)} wins the Summer League title in Las Vegas.`, null, true);
    const m = L.players[s.mvp];
    if (m) say(L, 'Summer', s.st[s.mvp].t, `${m.n} is Summer League MVP: ${s.leaders[0].pts} points a game.`, m.id, true);
  }

  // ---------- camp: everyone has a team, and a new season ----------
  function fillRosters(L, rng) {
    const ids = teamList(L);
    ids.forEach(t => {
      // Cut from the bottom, cheapest deals first.
      const own = standard(L, t).sort((a, b) => outlookValue(b) - outlookValue(a) || ((b.sal && b.sal[0]) || 0) - ((a.sal && a.sal[0]) || 0));
      own.slice(15).forEach(p => { p.t = 'FA'; p.sal = [null, null, null, null, null, null]; p.opt = null; p.ct = ''; move(L, 'waived', { t, id: p.id }); });
    });
    const free = () => list(L).filter(p => p.t === 'FA').sort((a, b) => seen(b) - seen(a) || (a.id < b.id ? -1 : 1));
    ids.forEach(t => {
      let pool = free();
      while (standard(L, t).length < 14 && pool.length) {
        const p = pool.find(q => allowed(q, t) && (need(L, t, q) > 0.25 || pool.length < 40)) || pool[0];
        pool = pool.filter(q => q !== p);
        p.t = t; p.ct = 'S'; p.sal = [floorPay(L), null, null, null, null, null]; p.opt = null;
        move(L, 'signed', { t, id: p.id, pay: floorPay(L), years: 1, how: 'camp' });
      }
      // Not enough free agents to go round: a camp invite.
      while (standard(L, t).length < 13) {
        const x = invented(L, 400)[Math.floor(rng() * 400)];
        const p = rookie(L, x, 55, t, L.off.y, rng); p.ct = 'S'; p.sal = [floorPay(L), null, null, null, null, null]; p.dr = null; p.exp = 0; p.age += 2;
      }
      // Three two-way spots, for those still young enough to hold one.
      const drop = p => { p.t = 'FA'; p.ct = ''; };
      roster(L, t).filter(p => p.ct === 'T' && (p.exp > 3 || p.age > 27)).forEach(drop);
      roster(L, t).filter(p => p.ct === 'T').sort((a, b) => outlookValue(b) - outlookValue(a) || (a.id < b.id ? -1 : 1)).slice(3).forEach(drop);
      let two = roster(L, t).filter(p => p.ct === 'T').length;
      const kids = free().filter(p => p.age <= 24 && (p.exp || 0) <= 3);
      while (two < 3 && kids.length) { const p = kids.shift(); p.t = t; p.ct = 'T'; p.sal = [null, null, null, null, null, null]; two++; }
    });
  }
  function camp(L, ctx, off) {
    const rng = R(L, 'camp');
    fillRosters(L, rng);
    // Summer invites who didn't stick go home, and the box scores with them.
    Object.keys(L.players).forEach(id => { const p = L.players[id]; if (p.su) { if (p.t === 'FA') { p.t = 'RET'; } else delete p.su; } });
    if (off.summer) { delete off.summer.st; delete off.summer.squads; }
    // The season just played goes on every record.
    S.era(L.season);
    const table = S.impact.table(L);
    Object.values(L.players).filter(p => !p.su).forEach(p => {
      const s = p.st;
      if (s.gp) {
        const b = s.b, g = s.gp, f = (x, y) => (y ? +(x / y).toFixed(3) : 0), tu = s.tm[B.fga] + 0.44 * s.tm[B.fta] + s.tm[B.tov], mine = b[B.fga] + 0.44 * b[B.fta] + b[B.tov];
        p.hist = (p.hist || []).filter(h => h.y !== L.label).concat({ y: L.label, t: (p.club && p.club[p.club.length - 1]) || p.was || p.t, ...(p.club && p.club.length > 1 ? { cl: p.club.slice() } : {}), gp: g, gs: s.gs, min: +(b[B.sec] / 60 / g).toFixed(1), pts: +(b[B.pts] / g).toFixed(1), reb: +((b[B.orb] + b[B.drb]) / g).toFixed(1), ast: +(b[B.ast] / g).toFixed(1), stl: +(b[B.stl] / g).toFixed(1), blk: +(b[B.blk] / g).toFixed(1), tov: +(b[B.tov] / g).toFixed(1),
          fg: f(b[B.fgm], b[B.fga]), p3: f(b[B.tpm], b[B.tpa]), ft: f(b[B.ftm], b[B.fta]), ts: f(b[B.pts], 2 * (b[B.fga] + 0.44 * b[B.fta])), orb: +(b[B.orb] / g).toFixed(1), drb: +(b[B.drb] / g).toFixed(1), pf: +(b[B.pf] / g).toFixed(1), fgm: +(b[B.fgm] / g).toFixed(1), fga: +(b[B.fga] / g).toFixed(1), tpm: +(b[B.tpm] / g).toFixed(1), tpa: +(b[B.tpa] / g).toFixed(1), ftm: +(b[B.ftm] / g).toFixed(1), fta: +(b[B.fta] / g).toFixed(1),
          ...(table[p.id] ? ['epm', 'oepm', 'depm', 'rapm', 'bpm', 'vorp', 'ewins'].reduce((o, k) => { const v = table[p.id][k]; if (v != null) o[k] = +v.toFixed(1); return o; }, {}) : {}), usg: b[B.sec] && tu ? +(100 * mine * (s.tm[B.sec] / 5) / (b[B.sec] * tu)).toFixed(1) : 0 }).slice(-22);
      }
      if (p.won && p.won.length) p.hon = merge(p.hon, p.won);
      delete p.won; delete p.was; delete p.bird; delete p.rfa;
    });
    // Draft picks who leave the league keep a line for their class's page.
    const gone = L.gone = L.gone || {};
    Object.keys(L.players).forEach(id => {
      const p = L.players[id];
      if (p.t !== 'RET') return;
      if (p.dr && !p.su) gone[id] = { n: p.n, pos: p.pos, col: p.col || null, dr: p.dr, last: L.label, hon: p.hon || null, car: career(p) };
      delete L.players[id];
    });
    L.wire.forEach(w => { if (w.p && !L.players[w.p]) w.p = null; });
    S.newSeason(L);
    off.done = true;
    L.lastOff = off;
    delete L.off;
  }

  // His career in one line: games, and averages over all of them.
  function career(p) {
    const H = p.hist || [], gp = H.reduce((n, h) => n + h.gp, 0), avg = k => (gp ? +(H.reduce((n, h) => n + (h[k] || 0) * h.gp, 0) / gp).toFixed(1) : 0);
    const e = H.filter(h => h.epm != null);
    return { yrs: H.length, gp, min: avg('min'), pts: avg('pts'), reb: avg('reb'), ast: avg('ast'), ewins: e.length ? +e.reduce((n, h) => n + (h.ewins || 0), 0).toFixed(1) : null, best: e.length ? Math.max(...e.map(h => h.epm)) : null };
  }

  const STEP = { retire, lottery, expansion, draft, options, freeagency, trades: summerTrades, summer, camp };
  // Runs whatever is left of the summer in one go (tests and "skip to October").
  function all(L, ctx) { const out = []; while (L.phase === 'over') { const k = run(L, ctx); if (!k) break; if (out[out.length - 1] !== k) out.push(k); } return out; }

  S.hooks.deadline = deadline; S.hooks.lottery = lotteryNight;
  const api = { STEPS, DATES, EVENTS, steps, start, next, did, summerNextDay, run, all, deadline, worth, payroll, owedRules, draftLeague, share, career };
  root.NBAOffseason = api;
  if (node) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

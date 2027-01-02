// ============================================================
// The NBA RP's numbers: turns stored totals into the columns the pages
// show (per game, per 36, totals, advanced, shooting), and reads the stat
// finder's search box. Pure logic, no DOM; testable in Node.
// ============================================================
(function (root) {
  const node = typeof require === 'function' && typeof module !== 'undefined';
  const G = node ? require('./nba-game.js') : root.NBAGame, S = node ? require('./nba-season.js') : root.NBASeason;
  const { B } = G;
  const div = (a, b) => (b ? a / b : null);

  // League totals, needed for PER.
  function league(L, key = 'st') {
    const t = S.zero(); let ps = 0, gp = 0;
    S.ids().forEach(id => { const s = L.teams[id][key]; s.b.forEach((v, i) => { t[i] += v; }); ps += s.ps; gp += s.gp; });
    return { b: t, ps, gp, rim: t[B.dfa] ? t[B.dfm] / t[B.dfa] : 0.68, pace: gp ? ps / gp : 99, per: null };
  }
  function rawPer(s, lg) {
    const b = s.b, t = s.tm, l = lg.b, mp = b[B.sec] / 60;
    if (!mp || !l[B.fgm]) return null;
    const f = 2 / 3 - (0.5 * (l[B.ast] / l[B.fgm])) / (2 * (l[B.fgm] / l[B.ftm]));
    const reb = l[B.orb] + l[B.drb], vop = l[B.pts] / (l[B.fga] - l[B.orb] + l[B.tov] + 0.44 * l[B.fta]), dr = l[B.drb] / reb;
    const ta = t[B.fgm] ? t[B.ast] / t[B.fgm] : 0.6;
    return (b[B.tpm] + 2 / 3 * b[B.ast] + (2 - f * ta) * b[B.fgm] + b[B.ftm] * 0.5 * (1 + (1 - ta) + 2 / 3 * ta) - vop * b[B.tov] - vop * dr * (b[B.fga] - b[B.fgm])
      - vop * 0.44 * (0.44 + 0.56 * dr) * (b[B.fta] - b[B.ftm]) + vop * (1 - dr) * b[B.drb] + vop * dr * b[B.orb] + vop * b[B.stl] + vop * dr * b[B.blk]
      - b[B.pf] * (l[B.ftm] / l[B.pf] - 0.44 * (l[B.fta] / l[B.pf]) * vop)) / mp * (lg.pace / Math.max(80, div(s.ts, s.gp) || 99));
  }
  function leaguePer(L, lg, key = 'st') {
    if (lg.per != null) return lg.per;
    let n = 0, m = 0;
    Object.values(L.players).forEach(p => { const s = p[key]; if (!s.gp) return; const v = rawPer(s, lg), mp = s.b[B.sec]; if (v != null) { n += v * mp; m += mp; } });
    return (lg.per = m ? n / m : 0);
  }

  // Every column for one player's totals.
  function line(L, p, s, lg, key = 'st') {
    const g = s.gp, b = s.b, mp = b[B.sec] / 60, t = s.tm, o = s.op, k = mp ? 36 / mp : 0;
    const tmp = t[B.sec] / 60 / 5, use = b[B.fga] + 0.44 * b[B.fta] + b[B.tov], tu = t[B.fga] + 0.44 * t[B.fta] + t[B.tov];
    const reb = b[B.orb] + b[B.drb], share = mp ? tmp / mp : 0, lp = leaguePer(L, lg, key), rp = rawPer(s, lg);
    const ort = div(s.on[0] * 100, s.on[2]), drt = div(s.on[1] * 100, s.on[3]);
    const offO = div((t[B.pts] - s.on[0]) * 100, s.ts - s.on[2]), offD = div((o[B.pts] - s.on[1]) * 100, s.ts - s.on[3]);
    const a = (x, n = 1) => (g ? x / g * n : 0), v = k => b[B[k]] || 0, per100 = s.on[2] ? 100 / s.on[2] : 0, two = b[B.fgm] - b[B.tpm], e = key === 'st' && L.imp && L.imp[p.id];
    return {
      gp: g, gs: s.gs, min: a(mp), pts: a(b[B.pts]), reb: a(reb), orb: a(b[B.orb]), drb: a(b[B.drb]), ast: a(b[B.ast]), stl: a(b[B.stl]), blk: a(b[B.blk]), tov: a(b[B.tov]), pf: a(b[B.pf]), pm: a(b[B.pm]),
      fgm: a(b[B.fgm]), fga: a(b[B.fga]), tpm: a(b[B.tpm]), tpa: a(b[B.tpa]), ftm: a(b[B.ftm]), fta: a(b[B.fta]),
      fg: div(b[B.fgm], b[B.fga]), p3: div(b[B.tpm], b[B.tpa]), ft: div(b[B.ftm], b[B.fta]), p2: div(b[B.fgm] - b[B.tpm], b[B.fga] - b[B.tpa]),
      pts36: b[B.pts] * k, reb36: reb * k, ast36: b[B.ast] * k, stl36: b[B.stl] * k, blk36: b[B.blk] * k, tov36: b[B.tov] * k, tpm36: b[B.tpm] * k, fga36: b[B.fga] * k, fta36: b[B.fta] * k, pf36: b[B.pf] * k,
      tmin: mp, tpts: b[B.pts], treb: reb, tast: b[B.ast], tstl: b[B.stl], tblk: b[B.blk], ttov: b[B.tov], ttpm: b[B.tpm], tfgm: b[B.fgm], tfga: b[B.fga], tftm: b[B.ftm], tfta: b[B.fta], dd: s.dd, td: s.td,
      per: rp != null && lp ? rp * 15 / lp : null, ts: div(b[B.pts], 2 * (b[B.fga] + 0.44 * b[B.fta])), efg: div(b[B.fgm] + 0.5 * b[B.tpm], b[B.fga]), usg: tu ? 100 * use * share / tu : null,
      astp: mp && t[B.fgm] ? 100 * b[B.ast] / (t[B.fgm] / share - b[B.fgm]) : null, tovp: div(100 * b[B.tov], use),
      orbp: div(100 * b[B.orb] * share, t[B.orb] + o[B.drb]), drbp: div(100 * b[B.drb] * share, t[B.drb] + o[B.orb]), stlp: div(100 * b[B.stl] * share, s.ts), blkp: div(100 * b[B.blk] * share, o[B.fga] - o[B.tpa]),
      a3: div(b[B.tpa], b[B.fga]), ftr: div(b[B.fta], b[B.fga]), ortg: ort, drtg: drt, net: ort != null && drt != null ? ort - drt : null, onoff: ort != null && offO != null && offD != null ? (ort - drt) - (offO - offD) : null,
      rim: div(b[B.rm], b[B.ra]), rima: a(b[B.ra]), mid: div(b[B.mm], b[B.ma]), mida: a(b[B.ma]), cor: div(b[B.cm], b[B.ca]), cora: a(b[B.ca]), abv: div(b[B.tpm] - b[B.cm], b[B.tpa] - b[B.ca]), abva: a(b[B.tpa] - b[B.ca]),
      // The line in full.
      tpmade: a(two), two: a(b[B.fga] - b[B.tpa]), rimm: a(b[B.rm]), midm: a(b[B.mm]), gmsc: g ? S.gmsc(b) / g : null,
      p100: b[B.pts] * per100, r100: reb * per100, a100: b[B.ast] * per100, s100: b[B.stl] * per100, b100: b[B.blk] * per100, t100: b[B.tov] * per100, tp100: b[B.tpm] * per100, fga100: b[B.fga] * per100, fta100: b[B.fta] * per100,
      // Where the points come from.
      prim: div(b[B.rm] * 2, b[B.pts]), pmid: div(b[B.mm] * 2, b[B.pts]), p3s: div(b[B.tpm] * 3, b[B.pts]), pfts: div(b[B.ftm], b[B.pts]), frim: div(b[B.ra], b[B.fga]), fmid: div(b[B.ma], b[B.fga]),
      asd2: v('ap2') + v('ap3') ? div(v('ap2'), two) : null, asd3: v('ap2') + v('ap3') ? div(v('ap3'), b[B.tpm]) : null, asd: v('ap2') + v('ap3') ? div(v('ap2') + v('ap3'), b[B.fgm]) : null, unast: v('ap2') + v('ap3') ? a(b[B.fgm] - v('ap2') - v('ap3')) : null,
      and1: a(v('a1')), fd: a(v('fd')), fdp: div(v('fd') * 100, s.on[2]), q4: a(v('q4')), clp: v('clp'), clfg: div(v('clm'), v('cla')), cla: v('cla'),
      // Making plays.
      asttov: div(b[B.ast], b[B.tov]), apts: a(v('apt')), made: a(b[B.pts] + v('apt')), stltov: div(b[B.stl], b[B.tov]),
      // Defense.
      dfa: a(v('dfa')), dfg: div(v('dfm'), v('dfa')), dfd: v('dfa') ? (v('dfm') / v('dfa') - lg.rim) * 100 : null, stocks: a(b[B.stl] + b[B.blk]), pf100: b[B.pf] * (s.on[3] ? 100 / s.on[3] : 0), rebp: div(100 * reb * share, t[B.orb] + t[B.drb] + o[B.orb] + o[B.drb]),
      pie: div(100 * (b[B.pts] + b[B.fgm] + b[B.ftm] - b[B.fga] - b[B.fta] + b[B.drb] + b[B.orb] / 2 + b[B.ast] + b[B.stl] + b[B.blk] / 2 - b[B.pf] - b[B.tov]), ['pts', 'fgm', 'ftm', 'drb', 'ast', 'stl'].reduce((n, k) => n + (t[B[k]] + o[B[k]]), 0) - ['fga', 'fta', 'pf', 'tov'].reduce((n, k) => n + t[B[k]] + o[B[k]], 0) + (t[B.orb] + o[B.orb] + t[B.blk] + o[B.blk]) / 2),
      ...(e ? { epm: e.epm, oepm: e.oepm, depm: e.depm, rapm: e.rapm, orapm: e.orapm, drapm: e.drapm, bpm: e.bpm, obpm: e.obpm, dbpm: e.dbpm, vorp: e.vorp, ewins: e.ewins, poss: e.poss } : {}),
      sal: p.sal ? p.sal[0] : null, age: p.age, exp: p.exp
    };
  }
  function team(L, id, key = 'st') {
    const s = L.teams[id][key], g = s.gp, b = s.b, o = s.o, a = x => (g ? x / g : 0);
    return { id, gp: g, pts: a(b[B.pts]), opp: a(o[B.pts]), net: s.ps ? b[B.pts] / s.ps * 100 - o[B.pts] / s.po * 100 : 0, ortg: div(b[B.pts] * 100, s.ps) || 0, drtg: div(o[B.pts] * 100, s.po) || 0, pace: a(s.ps),
      fg: div(b[B.fgm], b[B.fga]), p3: div(b[B.tpm], b[B.tpa]), ft: div(b[B.ftm], b[B.fta]), tpm: a(b[B.tpm]), tpa: a(b[B.tpa]), reb: a(b[B.orb] + b[B.drb]), orb: a(b[B.orb]), ast: a(b[B.ast]), stl: a(b[B.stl]), blk: a(b[B.blk]), tov: a(b[B.tov]), pf: a(b[B.pf]),
      ofg: div(o[B.fgm], o[B.fga]), op3: div(o[B.tpm], o[B.tpa]), ts: div(b[B.pts], 2 * (b[B.fga] + 0.44 * b[B.fta])) };
  }

  // Adds one stored game to a set of totals (home/away and date splits).
  function addGame(s, x, me, op, oppPoss) {
    s.gp++; s.gs += x.st; s.ts += oppPoss;
    x.l.forEach((v, i) => { s.b[i] += v; s.tm[i] += me[i]; s.op[i] += op[i]; }); x.on.forEach((v, i) => { s.on[i] += v; });
    const l = x.l, n = [l[B.pts], l[B.orb] + l[B.drb], l[B.ast], l[B.stl], l[B.blk]].filter(v => v >= 10).length;
    if (n >= 2) s.dd++; if (n >= 3) s.td++;
  }
  const totals = side => { const t = S.zero(); side.lines.forEach(x => x.l.forEach((v, i) => { t[i] += v; })); return t; };

  // ---------- splits ----------
  // A player's games sorted into every cut worth a look. rows: stored games he
  // played in. Returns [[group, [[name, stat totals]]]].
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function splits(L, rows, id) {
    const out = [], G2 = {}, order = {};
    const put = (g, n, k, f) => { const o = G2[g] || (G2[g] = {}, out.push(g), G2[g]); const s = o[n] || (o[n] = S.stat()); f(s); (order[g] = order[g] || {})[n] = k; };
    let prev = null;
    rows.slice().sort((a, b) => a.d - b.d).forEach(g => {
      const home = g.r.home.lines.some(x => x.id === id), me = home ? g.r.home : g.r.away, op = home ? g.r.away : g.r.home, x = me.lines.find(q => q.id === id);
      if (!x) return;
      const a = totals(me), b = totals(op), f = s => addGame(s, x, a, b, op.poss), won = me.score > op.score, foe = L.teams[op.id], d = new Date(g.d), rest = prev == null ? 9 : Math.round((g.d - prev) / 864e5) - 1, w = foe ? S.pct(foe.rec) : 0.5, mar = Math.abs(me.score - op.score);
      prev = g.d;
      put('Role', x.st ? 'Starter' : 'Off the bench', x.st ? 0 : 1, f);
      put('Month', MON[d.getUTCMonth()], (d.getUTCMonth() + 3) % 12, f);
      put('Place', home ? 'Home' : 'Road', home ? 0 : 1, f);
      put('Result', won ? 'Wins' : 'Losses', won ? 0 : 1, f);
      put('Margin', mar <= 5 ? 'Decided by 5 or less' : mar <= 14 ? 'Decided by 6 to 14' : 'Decided by 15 or more', mar <= 5 ? 0 : mar <= 14 ? 1 : 2, f);
      put('Rest', rest <= 0 ? 'Second night in a row' : rest === 1 ? 'One day off' : rest === 2 ? 'Two days off' : 'Three or more', Math.min(3, rest), f);
      if (foe) { put('Opponent', w >= 0.5 ? 'Teams at .500 or better' : 'Losing teams', w >= 0.5 ? 0 : 1, f); put('Conference', `Against the ${S.info(op.id).conf}`, S.info(op.id).conf === 'East' ? 0 : 1, f); }
      if (S.info(me.id)) put('Team', S.info(me.id).name, g.d, f);
      if (L.star && L.star.done) put('All-Star break', g.d < S.dates(L.season).star ? 'Before' : 'After', g.d < S.dates(L.season).star ? 0 : 1, f);
    });
    return out.filter(g => g !== 'Team' || Object.keys(G2[g]).length > 1).map(g => [g, Object.keys(G2[g]).sort((a, b) => order[g][a] - order[g][b]).map(n => [n, G2[g][n]])]);
  }

  // ---------- columns ----------
  // key: [heading, name, how to write it]
  const COL = {
    age: ['Age', 'Age', 0], exp: ['Yrs', 'Seasons played', 0], gp: ['GP', 'Games', 0], gs: ['GS', 'Starts', 0], min: ['Min', 'Minutes per game', 1], pts: ['Pts', 'Points per game', 1], reb: ['Reb', 'Rebounds per game', 1], orb: ['OReb', 'Offensive rebounds', 1], drb: ['DReb', 'Defensive rebounds', 1],
    ast: ['Ast', 'Assists per game', 1], stl: ['Stl', 'Steals per game', 1], blk: ['Blk', 'Blocks per game', 1], tov: ['TO', 'Turnovers per game', 1], pf: ['PF', 'Fouls per game', 1], pm: ['+/-', 'Plus-minus per game', '+'], fgm: ['FGM', 'Field goals made', 1], fga: ['FGA', 'Field goal attempts', 1], tpm: ['3PM', 'Threes per game', 1], tpa: ['3PA', 'Three-point attempts', 1],
    ftm: ['FTM', 'Free throws made', 1], fta: ['FTA', 'Free throw attempts', 1], fg: ['FG%', 'Field goal %', '%'], p3: ['3P%', 'Three-point %', '%'], ft: ['FT%', 'Free throw %', '%'], p2: ['2P%', 'Two-point %', '%'],
    pts36: ['Pts', 'Points per 36', 1], reb36: ['Reb', 'Rebounds per 36', 1], ast36: ['Ast', 'Assists per 36', 1], stl36: ['Stl', 'Steals per 36', 1], blk36: ['Blk', 'Blocks per 36', 1], tov36: ['TO', 'Turnovers per 36', 1], tpm36: ['3PM', 'Threes per 36', 1], fga36: ['FGA', 'Shots per 36', 1], fta36: ['FTA', 'Free throws per 36', 1], pf36: ['PF', 'Fouls per 36', 1],
    tmin: ['Min', 'Total minutes', 0], tpts: ['Pts', 'Total points', 0], treb: ['Reb', 'Total rebounds', 0], tast: ['Ast', 'Total assists', 0], tstl: ['Stl', 'Total steals', 0], tblk: ['Blk', 'Total blocks', 0], ttov: ['TO', 'Total turnovers', 0], ttpm: ['3PM', 'Total threes', 0], tfgm: ['FGM', 'Total field goals', 0], tfga: ['FGA', 'Total shots', 0], tftm: ['FTM', 'Total free throws', 0], tfta: ['FTA', 'Total FT attempts', 0], dd: ['DD', 'Double-doubles', 0], td: ['TD', 'Triple-doubles', 0],
    per: ['PER', 'Player efficiency rating', 1], ts: ['TS%', 'True shooting %', '%'], efg: ['eFG%', 'Effective FG %', '%'], usg: ['USG%', 'Usage %', 1], astp: ['AST%', 'Assist %', 1], tovp: ['TOV%', 'Turnover %', 1], orbp: ['ORB%', 'Offensive rebound %', 1], drbp: ['DRB%', 'Defensive rebound %', 1], stlp: ['STL%', 'Steal %', 1], blkp: ['BLK%', 'Block %', 1],
    a3: ['3PAr', 'Share of shots from three', '%'], ftr: ['FTr', 'Free throws per shot', 2], ortg: ['ORtg', 'Team scoring per 100 with him on', 1], drtg: ['DRtg', 'Points allowed per 100 with him on', 1], net: ['Net', 'Net rating with him on', '+'], onoff: ['On/off', 'Net rating, on minus off', '+'],
    rim: ['Rim%', 'At the rim %', '%'], rima: ['Rim att', 'Rim attempts per game', 1], mid: ['Mid%', 'Mid-range %', '%'], mida: ['Mid att', 'Mid-range attempts per game', 1], cor: ['Cor 3%', 'Corner three %', '%'], cora: ['Cor att', 'Corner three attempts', 1], abv: ['Top 3%', 'Above-the-break three %', '%'], abva: ['Top att', 'Above-the-break attempts', 1],
    gmsc: ['GmSc', 'Game score', 1], rimm: ['Rim made', 'Rim makes per game', 1], midm: ['Mid made', 'Mid-range makes per game', 1], two: ['2PA', 'Two-point attempts', 1], tpmade: ['2PM', 'Twos per game', 1],
    p100: ['Pts', 'Points per 100 possessions', 1], r100: ['Reb', 'Rebounds per 100', 1], a100: ['Ast', 'Assists per 100', 1], s100: ['Stl', 'Steals per 100', 1], b100: ['Blk', 'Blocks per 100', 1], t100: ['TO', 'Turnovers per 100', 1], tp100: ['3PM', 'Threes per 100', 1], fga100: ['FGA', 'Shots per 100', 1], fta100: ['FTA', 'Free throws per 100', 1],
    prim: ['Pts rim', 'Share of his points at the rim', '%'], pmid: ['Pts mid', 'Share of his points from mid-range', '%'], p3s: ['Pts 3', 'Share of his points from three', '%'], pfts: ['Pts FT', 'Share of his points at the line', '%'], frim: ['Rim freq', 'Share of shots at the rim', '%'], fmid: ['Mid freq', 'Share of shots from mid-range', '%'],
    asd: ['Ast’d', 'Share of his baskets that were assisted', '%'], asd2: ['Ast’d 2', 'Share of his twos that were assisted', '%'], asd3: ['Ast’d 3', 'Share of his threes that were assisted', '%'], unast: ['Self', 'Baskets he made for himself, per game', 1],
    and1: ['And-1', 'And-ones per game', 2], fd: ['Fouls drawn', 'Shooting fouls drawn per game', 1], fdp: ['FD/100', 'Shooting fouls drawn per 100', 1], q4: ['4th Q', 'Fourth-quarter points per game', 1], clp: ['Clutch pts', 'Points in the last five minutes, within five', 0], clfg: ['Clutch FG%', 'Field goal % in the clutch', '%'], cla: ['Clutch FGA', 'Shots in the clutch', 0],
    asttov: ['Ast/TO', 'Assists per turnover', 2], apts: ['Ast pts', 'Points scored off his assists, per game', 1], made: ['Pts made', 'Points scored or assisted, per game', 1], stltov: ['Stl/TO', 'Steals per turnover', 2],
    dfa: ['Rim con', 'Shots he contested at the rim, per game', 1], dfg: ['Rim DFG%', 'What shooters make at the rim against him', '%'], dfd: ['Rim diff', 'Against the league’s rim %, in points', '+'], stocks: ['Stocks', 'Steals plus blocks', 1], pf100: ['PF/100', 'Fouls per 100', 1], rebp: ['REB%', 'Rebound %', 1], pie: ['PIE', 'Share of everything that happened', 1],
    epm: ['EPM', 'Estimated plus-minus: RAPM and box score together, per 100', '+'], oepm: ['O-EPM', 'Estimated plus-minus on offense', '+'], depm: ['D-EPM', 'Estimated plus-minus on defense', '+'], rapm: ['RAPM', 'Regularized adjusted plus-minus, per 100', '+'], orapm: ['O-RAPM', 'RAPM on offense', '+'], drapm: ['D-RAPM', 'RAPM on defense', '+'], bpm: ['BPM', 'Box plus-minus, per 100', '+'], obpm: ['O-BPM', 'Box plus-minus on offense', '+'], dbpm: ['D-BPM', 'Box plus-minus on defense', '+'], vorp: ['VORP', 'Value over a replacement player', '+'], ewins: ['EW', 'Wins he has added', '+'], poss: ['Poss', 'Possessions', 0],
    sal: ['Salary', 'Salary ($M)', '$'], yrs: ['Through', 'Signed through', 't'], opp: ['Opp', 'Points allowed', 1], pace: ['Pace', 'Possessions per game', 1], ofg: ['Opp FG%', 'Opponent FG %', '%'], op3: ['Opp 3P%', 'Opponent 3P %', '%']
  };
  const SETS = {
    game: ['Per game', ['age', 'gp', 'gs', 'min', 'pts', 'reb', 'ast', 'stl', 'blk', 'tov', 'fg', 'p3', 'ft', 'tpm', 'pm']],
    full: ['Full line', ['gp', 'min', 'pts', 'fgm', 'fga', 'fg', 'tpmade', 'two', 'p2', 'tpm', 'tpa', 'p3', 'ftm', 'fta', 'ft', 'orb', 'drb', 'reb', 'ast', 'stl', 'blk', 'tov', 'pf', 'pm', 'gmsc']],
    impact: ['Impact', ['gp', 'min', 'epm', 'oepm', 'depm', 'rapm', 'orapm', 'drapm', 'bpm', 'obpm', 'dbpm', 'vorp', 'ewins', 'onoff', 'poss']],
    adv: ['Advanced', ['gp', 'min', 'per', 'pie', 'ts', 'efg', 'usg', 'astp', 'tovp', 'orbp', 'drbp', 'rebp', 'stlp', 'blkp', 'ortg', 'drtg', 'net', 'onoff']],
    score: ['Scoring', ['gp', 'pts', 'prim', 'pmid', 'p3s', 'pfts', 'asd', 'asd2', 'asd3', 'unast', 'ftr', 'fd', 'fdp', 'and1', 'q4', 'clp', 'clfg', 'cla']],
    shot: ['Shooting', ['gp', 'fga', 'efg', 'p2', 'p3', 'frim', 'rim', 'rima', 'fmid', 'mid', 'mida', 'cor', 'cora', 'abv', 'abva', 'a3', 'ftr']],
    play: ['Playmaking', ['gp', 'min', 'ast', 'astp', 'apts', 'made', 'tov', 'tovp', 'asttov', 'usg', 'unast']],
    def: ['Defense', ['gp', 'min', 'stl', 'blk', 'stocks', 'stlp', 'blkp', 'dfa', 'dfg', 'dfd', 'drb', 'drbp', 'pf', 'pf100', 'drtg', 'depm']],
    per36: ['Per 36', ['gp', 'min', 'pts36', 'reb36', 'ast36', 'stl36', 'blk36', 'tov36', 'tpm36', 'fga36', 'fta36', 'pf36']],
    per100: ['Per 100', ['gp', 'min', 'p100', 'r100', 'a100', 's100', 'b100', 't100', 'tp100', 'fga100', 'fta100', 'pf100']],
    total: ['Totals', ['gp', 'tmin', 'tpts', 'treb', 'tast', 'tstl', 'tblk', 'ttov', 'ttpm', 'tfgm', 'tfga', 'tftm', 'tfta', 'dd', 'td']],
    pay: ['Salary', ['age', 'exp', 'gp', 'min', 'pts', 'reb', 'ast', 'epm', 'ewins', 'sal', 'yrs']]
  };
  const TEAMSET = ['pts', 'opp', 'net', 'ortg', 'drtg', 'pace', 'fg', 'p3', 'ft', 'tpm', 'reb', 'ast', 'stl', 'blk', 'tov', 'ofg', 'op3'];
  const FIRST = { full: 'pts', impact: 'epm', score: 'pts', play: 'ast', def: 'stocks', per100: 'p100', game: 'pts', per36: 'pts36', total: 'tpts', adv: 'per', shot: 'fga', pay: 'sal' };
  function show(k, v) {
    if (v == null || v === '' || Number.isNaN(v)) return '–';
    const f = (COL[k] || [0, 0, 1])[2];
    if (f === '%') return (v * 100).toFixed(1);
    if (f === '+') return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1);
    if (f === '$') return `$${v.toFixed(1)}M`;
    if (f === 't') return v;
    return f === 0 ? Math.round(v).toLocaleString('en-US') : v.toFixed(f);
  }

  // ---------- the search box ----------
  // "players 27 or younger averaging 15+ points" -> rules and filters.
  const WORDS = [['points|pts|scoring|ppg', 'pts'], ['rebounds|boards|reb|rpg', 'reb'], ['assists|ast|dimes|apg', 'ast'], ['steals|stl', 'stl'], ['blocks|blk', 'blk'], ['turnovers|tov', 'tov'], ['minutes|mpg|min', 'min'], ['games|gp', 'gp'],
    ['true shooting|ts', 'ts'], ['(?:from )?(?:deep|three|3p|the line of three)', 'p3'], ['(?:from the )?(?:free throw line|line|stripe)|free throws?|ft', 'ft'], ['(?:from the )?(?:field|floor)|shooting|fg', 'fg'], ['threes|3s|3pm', 'tpm'], ['usage|usg', 'usg'], ['per', 'per'], ['epm', 'epm'], ['rapm', 'rapm'], ['double-?doubles', 'dd'], ['triple-?doubles', 'td']];
  function parse(text) {
    let s = ` ${String(text || '').toLowerCase().replace(/[,.](?!\d)/g, ' ').replace(/\s+/g, ' ')} `; const out = { rules: [], f: {}, name: '' };
    const rule = (k, op, v) => out.rules.push({ k, op, v });
    const eat = (re, fn) => { s = s.replace(re, (...m) => { fn(...m); return ' '; }); };
    eat(/\b(?:under|less than|below|cheaper than)\s*\$(\d+(?:\.\d+)?)\s*(?:m|million)?\b/g, (_, n) => rule('sal', '<=', +n));
    eat(/\b(?:over|more than|above|at least)\s*\$(\d+(?:\.\d+)?)\s*(?:m|million)?\b/g, (_, n) => rule('sal', '>=', +n));
    eat(/\b(?:age[ds]?\s*)?(\d{2})\s*(?:or|and|&)\s*(?:younger|under)\b/g, (_, n) => rule('age', '<=', +n));
    eat(/\b(?:age[ds]?\s*)?(\d{2})\s*(?:or|and|&)\s*(?:older|over)\b/g, (_, n) => rule('age', '>=', +n));
    eat(/\b(?:younger than|under)\s*(\d{2})\b(?!\s*%| ?(?:points|minutes|games))/g, (_, n) => rule('age', '<=', +n - 1));
    eat(/\bolder than\s*(\d{2})\b/g, (_, n) => rule('age', '>=', +n + 1));
    WORDS.forEach(([w, k]) => {
      const pct = ['ts', 'p3', 'ft', 'fg'].includes(k), val = n => (pct ? +n / 100 : +n);
      if (pct) { eat(new RegExp(`\\b(?:at least |over |above )?(\\d+(?:\\.\\d+)?)\\s*(?:%|percent)\\+?\\s*(?:or better )?(?:${w})\\b`, 'g'), (_, n) => rule(k, '>=', val(n))); return; }
      eat(new RegExp(`\\b(?:under|fewer than|less than|at most)\\s*(\\d+(?:\\.\\d+)?)\\s*(?:${w})\\b`, 'g'), (_, n) => rule(k, '<=', +n));
      eat(new RegExp(`\\b(?:at least |over |more than |averaging |above )?(\\d+(?:\\.\\d+)?)\\s*\\+?\\s*(?:or more )?(?:${w})\\b`, 'g'), (_, n) => rule(k, '>=', +n));
    });
    eat(/\brookies?\b/g, () => { out.f.exp = 'rook'; });
    eat(/\b(?:expiring|final year|free agents next summer)(?: contracts?| deals?)?\b/g, () => { out.f.deal = 'exp'; });
    eat(/\btwo-?ways?\b/g, () => { out.f.deal = 'two'; });
    eat(/\b(?:point guards?|pgs?)\b/g, () => { out.f.pos = 'PG'; }); eat(/\b(?:shooting guards?|sgs?)\b/g, () => { out.f.pos = 'SG'; });
    eat(/\b(?:small forwards?|sfs?|wings?)\b/g, () => { out.f.pos = 'SF'; }); eat(/\b(?:power forwards?|pfs?)\b/g, () => { out.f.pos = 'PF'; });
    eat(/\b(?:centers?|bigs?)\b/g, () => { out.f.pos = 'C'; }); eat(/\bguards?\b/g, () => { out.f.pos = 'G'; }); eat(/\bforwards?\b/g, () => { out.f.pos = 'F'; });
    eat(/\b(east|west)(?:ern)?(?: conference)?\b/g, (_, c) => { out.f.conf = c[0].toUpperCase() + c.slice(1); });
    S.ids().forEach(id => { const t = S.info(id), n = [t.nick.toLowerCase(), t.city === 'LA' ? null : t.city.toLowerCase()].filter(Boolean); eat(new RegExp(`\\b(?:${n.map(x => x.replace(/\s/g, '\\s')).join('|')})\\b`, 'g'), () => { out.f.team = id; }); });
    out.name = s.replace(/\b(players?|who|with|that|are|is|averaging|average|averages|and|or|a|an|the|on|in|from|at|of|for|shooting|making|all|aged?|best|contracts?|per|game)\b|[+%]/g, ' ').replace(/\s+/g, ' ').trim();
    return out;
  }

  const api = { league, line, team, addGame, totals, splits, COL, SETS, TEAMSET, FIRST, show, parse };
  root.NBAStats = api;
  if (node && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

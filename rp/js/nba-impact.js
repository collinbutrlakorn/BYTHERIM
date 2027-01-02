// ============================================================
// The NBA RP's impact numbers.
//
// Every game stores each stretch with the same ten players on the floor and
// what both sides scored (L.stints). From those:
//
//   RAPM  how much better his team scores and defends with him out there once
//         the other nine are accounted for. Ridge regression: one unknown for
//         each player's offense and one for his defense, pulled toward zero so
//         small samples don't run wild.
//   BPM   the same thing guessed from his box score alone.
//   EPM   the two together: RAPM pulled toward what his box score says rather
//         than toward zero. The steadiest of the three, and the one front
//         offices here go by.
//
// All are points per 100 possessions against an average player. The box score
// weights were fitted to thousands of simulated seasons' worth of players
// whose real worth is known. Pure logic, no DOM; testable in Node.
// ============================================================
(function (root) {
  const G = typeof require === 'function' && typeof module !== 'undefined' ? require('./nba-game.js') : root.NBAGame;
  const { B, clamp } = G;
  const C = '0123456789abcdefghijklmnopqrstuvwxyz';
  const two = n => C[Math.floor(n / 36) % 36] + C[n % 36], un = (s, i) => C.indexOf(s[i]) * 36 + C.indexOf(s[i + 1]);
  const W = 25;                                     // characters in one stretch

  // ---------- storing ----------
  // A player's number in this season's stretches.
  function key(L, id) {
    const K = L.keys || (L.keys = []), p = L.players[id];
    if (p.k == null || K[p.k] !== id) { p.k = K.length; K.push(id); }
    return p.k;
  }
  // Adds one game: both team ids, then its stretches.
  function add(L, g, r) {
    const a = r.away.ids.map(id => two(key(L, id))), h = r.home.ids.map(id => two(key(L, id)));
    (L.stints = L.stints || []).push(g.a + g.h + (r.stints || []).map(s => s[0].map(i => a[i]).join('') + s[1].map(i => h[i]).join('') + C[Math.min(35, s[2])] + C[Math.min(35, s[3])] + C[Math.min(35, s[4])] + C[Math.min(35, s[5])] + C[Math.min(35, Math.round(s[6] / 4))]).join(''));
  }
  // Runs through every stretch: f(away ids, home ids, [poss a, poss h, pts a, pts h, secs], away team, home team)
  function each(L, f) {
    (L.stints || []).forEach(t => {
      const A = t.slice(0, 3), H = t.slice(3, 6);
      for (let i = 6; i + W <= t.length; i += W) {
        const a = [0, 2, 4, 6, 8].map(j => un(t, i + j)), h = [10, 12, 14, 16, 18].map(j => un(t, i + j)), n = [20, 21, 22, 23, 24].map(j => C.indexOf(t[i + j]));
        f(a, h, [n[0], n[1], n[2], n[3], n[4] * 4], A, H);
      }
    });
  }

  // ---------- the regression ----------
  // Unknowns: offense of player k at 2k, defense at 2k+1 (points saved), then
  // the league's average and the home edge. Solved by conjugate gradients.
  // prior: where each player is pulled toward; lam: how hard.
  function solve(rows, n, prior, lam) {
    const N = n * 2 + 2, x = new Float64Array(N), base = rows.reduce((s, r) => s + r.y * r.w, 0) / Math.max(1, rows.reduce((s, r) => s + r.w, 0));
    const at = (v, r) => { let s = v[N - 2] + v[N - 1] * r.home; for (let i = 0; i < 5; i++) s += v[2 * r.o[i]] - v[2 * r.d[i] + 1]; return s; };
    const mul = v => {
      const out = new Float64Array(N);
      for (const r of rows) { const e = at(v, r) * r.w; for (let i = 0; i < 5; i++) { out[2 * r.o[i]] += e; out[2 * r.d[i] + 1] -= e; } out[N - 2] += e; out[N - 1] += e * r.home; }
      for (let i = 0; i < N - 2; i++) out[i] += lam * v[i];
      return out;
    };
    const p0 = new Float64Array(N); if (prior) for (let i = 0; i < N - 2; i++) p0[i] = prior[i];
    const b = new Float64Array(N);
    for (const r of rows) { const e = (r.y - base - at(p0, r)) * r.w; for (let i = 0; i < 5; i++) { b[2 * r.o[i]] += e; b[2 * r.d[i] + 1] -= e; } b[N - 2] += e; b[N - 1] += e * r.home; }
    let r = b.slice(), p = r.slice(), rs = r.reduce((s, v) => s + v * v, 0);
    const stop = rs * 1e-8;
    for (let it = 0; it < 80 && rs > stop; it++) {
      const q = mul(p); let pq = 0; for (let i = 0; i < N; i++) pq += p[i] * q[i];
      const al = rs / pq; let rn = 0;
      for (let i = 0; i < N; i++) { x[i] += al * p[i]; r[i] -= al * q[i]; rn += r[i] * r[i]; }
      const be = rn / rs; rs = rn;
      for (let i = 0; i < N; i++) p[i] = r[i] + be * p[i];
    }
    for (let i = 0; i < N - 2; i++) x[i] += p0[i];
    return x;
  }

  // ---------- from the box score ----------
  const FEAT = ['one', 'pts', 'eff', 'tpa', 'ast', 'tov', 'orb', 'drb', 'stl', 'blk', 'fd', 'pf', 'rim', 'min', 'team', 'pa'];
  const COEF = {
    o: [-4.5567, 0.2227, 0.1434, -0.0007, 0.2231, -0.5270, -0.0084, 0.2098, -0.0391, 0.1503, 0.1285, -0.5260, -0.0099, 0.0000, 0.0789, 0.0314],
    d: [-4.3232, 0.1428, -0.0192, -0.1107, 0.0366, -0.2441, -0.2126, 0.2377, 0.6588, 0.5363, -0.1312, 0.0146, -0.1333, 0.0000, 0.0503, -0.0523]
  };
  function features(s, T, lg) {
    const b = s.b, op = Math.max(1, s.on[2]), dp = Math.max(1, s.on[3]), a = k => (b[B[k]] || 0) / op * 100, d = k => (b[B[k]] || 0) / dp * 100;
    const tsa = b[B.fga] + 0.44 * b[B.fta];
    return [1, a('pts'), (b[B.pts] - lg.ts * 2 * tsa) / op * 100, a('tpa'), a('ast'), a('tov'), a('orb'), d('drb'), d('stl'), d('blk'), a('fd'), d('pf'),
      (lg.rim * (b[B.dfa] || 0) - (b[B.dfm] || 0)) / dp * 100, b[B.sec] / 60 / Math.max(1, s.gp), T ? T.b[B.pts] / Math.max(1, T.ps) * 100 - T.o[B.pts] / Math.max(1, T.po) * 100 : 0, (T ? T.o[B.pts] / Math.max(1, T.po) * 100 : lg.pa) - lg.pa];
  }
  function league(L, k) {
    let pts = 0, tsa = 0, dm = 0, da = 0, pa = 0, po = 0;
    Object.values(L.players).forEach(p => { const b = p[k].b; pts += b[B.pts]; tsa += b[B.fga] + 0.44 * b[B.fta]; dm += b[B.dfm] || 0; da += b[B.dfa] || 0; });
    Object.values(L.teams).forEach(t => { pa += t[k].o[B.pts]; po += t[k].po; });
    return { ts: tsa ? pts / 2 / tsa : 0.57, rim: da ? dm / da : 0.68, pa: po ? pa / po * 100 : 117 };
  }
  // His club's totals: the team he has played for most recently this season.
  const clubOf = (L, p) => L.teams[(p.club && p.club.length && p.club[p.club.length - 1]) || p.was || p.t] || L.teams[p.was];

  // ---------- everyone's numbers ----------
  const LAM = { rapm: 2600, epm: 5200 };
  const WIN = 31;                                   // points to a win
  function table(L, k = 'st') {
    const lg = league(L, k), out = {}, ids = Object.keys(L.players).filter(id => L.players[id][k].gp && L.players[id][k].on[2]);
    const raw = {};
    ids.forEach(id => { const p = L.players[id], s = p[k], f = features(s, (clubOf(L, p) || {})[k], lg), dot = c => c.reduce((n, v, i) => n + v * f[i], 0); raw[id] = [dot(COEF.o), dot(COEF.d), s.on[2] + s.on[3]]; });
    // A bench player with forty minutes hasn't shown anything yet.
    const mean = [0, 1].map(j => { let n = 0, w = 0; ids.forEach(id => { n += raw[id][j] * raw[id][2]; w += raw[id][2]; }); return w ? n / w : 0; });
    ids.forEach(id => { const r = raw[id], q = r[2] / (r[2] + 260), o = (r[0] - mean[0]) * q - 0.7 * (1 - q), d = (r[1] - mean[1]) * q - 0.5 * (1 - q); out[id] = { o, d, poss: r[2] / 2 }; });
    const K = L.keys || [], n = K.length, rows = [];
    if (k === 'st' && n) each(L, (a, h, x) => {
      if (x[0]) rows.push({ o: a, d: h, y: x[2] / x[0] * 100, w: x[0], home: -0.5 });
      if (x[1]) rows.push({ o: h, d: a, y: x[3] / x[1] * 100, w: x[1], home: 0.5 });
    });
    let R = null, E = null;
    if (rows.length > 400) {
      R = solve(rows, n, null, LAM.rapm);
      const prior = new Float64Array(n * 2); K.forEach((id, i) => { const q = out[id]; if (q) { prior[2 * i] = q.o; prior[2 * i + 1] = q.d; } });
      E = solve(rows, n, prior, LAM.epm);
    }
    const mid = v => { let a = 0, b = 0, w = 0; K.forEach((id, i) => { const q = out[id]; if (!q) return; a += v[2 * i] * q.poss; b += v[2 * i + 1] * q.poss; w += q.poss; }); return w ? [a / w, b / w] : [0, 0]; };
    const mr = R && mid(R), me = E && mid(E), done = {};
    ids.forEach(id => {
      const q = out[id], i = R ? L.players[id].k : null, has = R && i != null && K[i] === id, oe = has ? E[2 * i] - me[0] : q.o, de = has ? E[2 * i + 1] - me[1] : q.d;
      const t = clubOf(L, L.players[id]), tp = t ? t[k].ps : 0;
      done[id] = { poss: q.poss, obpm: q.o, dbpm: q.d, bpm: q.o + q.d, orapm: has ? R[2 * i] - mr[0] : null, drapm: has ? R[2 * i + 1] - mr[1] : null, rapm: has ? R[2 * i] - mr[0] + R[2 * i + 1] - mr[1] : null,
        oepm: oe, depm: de, epm: oe + de, vorp: tp ? (q.o + q.d + 2) * q.poss / tp * (t[k].gp / 82) : null, ewins: (oe + de + 2) * q.poss / 100 / WIN };
    });
    return done;
  }

  // ---------- lineups ----------
  // Every group of `size` who shared the floor: [ids, team, secs, poss for, against, pts for, against]
  function lineups(L, size = 5, team = null) {
    const m = new Map(), K = L.keys || [];
    const put = (five, t, x, j) => {
      if (team && t !== team) return;
      const s = five.slice().sort((p, q) => p - q);
      const go = ks => { const id = `${t}|${ks.join(',')}`, e = m.get(id) || m.set(id, { t, ks, sec: 0, pf: 0, pa: 0, f: 0, a: 0 }).get(id); e.sec += x[4]; e.pf += x[j]; e.pa += x[1 - j]; e.f += x[2 + j]; e.a += x[3 - j]; };
      if (size === 5) go(s);
      else { const rec = (i, got) => { if (got.length === size) return go(got); for (let q = i; q <= 5 - size + got.length; q++) rec(q + 1, got.concat(s[q])); }; rec(0, []); }
    };
    each(L, (a, h, x, A, H) => { put(a, A, x, 0); put(h, H, x, 1); });
    return [...m.values()].map(e => ({ t: e.t, ids: e.ks.map(i => K[i]), min: e.sec / 60, poss: e.pf, ortg: e.pf ? e.f / e.pf * 100 : null, drtg: e.pa ? e.a / e.pa * 100 : null, net: e.pf && e.pa ? e.f / e.pf * 100 - e.a / e.pa * 100 : null, pm: e.f - e.a }));
  }
  // A player with and without each teammate.
  function withWithout(L, id, team) {
    const K = L.keys || [], me = K.indexOf(id), W2 = {}, on = [0, 0, 0, 0, 0];
    if (me < 0) return null;
    const put = (five, x, j) => {
      const v = [x[4], x[j], x[1 - j], x[2 + j], x[3 - j]];
      if (!five.includes(me)) return;
      v.forEach((n, i) => { on[i] += n; });
      five.forEach(k => { if (k === me) return; const e = W2[k] = W2[k] || [0, 0, 0, 0, 0]; v.forEach((n, i) => { e[i] += n; }); });
    };
    each(L, (a, h, x, A, H) => { if (!team || A === team) put(a, x, 0); if (!team || H === team) put(h, x, 1); });
    const net = v => (v[1] > 0 && v[2] > 0 ? v[3] / v[1] * 100 - v[4] / v[2] * 100 : null);
    return Object.keys(W2).map(k => { const w = W2[k], o = on.map((v, i) => v - w[i]); return { id: K[k], min: w[0] / 60, net: net(w), apart: o[0] / 60, alone: net(o) }; }).sort((a, b) => b.min - a.min);
  }

  const api = { key, add, each, table, lineups, withWithout, features, league, solve, FEAT, COEF, LAM, clubOf };
  root.NBAImpact = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

// ============================================================
// The NBA RP's game engine.
//
// A game is played possession by possession: who's on the floor comes from
// each team's rotation, who uses the possession from how much of the offense
// he carries, and what happens from his own shooting, passing and turnover
// numbers. The five on the floor at each end then move everyone's shooting
// up or down, so better teams score more and allow less without changing
// what kind of player anyone is.
//
// Pure functions, no DOM; testable in Node.
// ============================================================
(function (root) {
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

  // A repeatable random stream from any text.
  function rngOf(text) {
    let h = 2166136261 >>> 0;
    const s = String(text);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return () => {
      h = (h + 0x6D2B79F5) | 0;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const gauss = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.283185307 * r());

  // A player's profile (p.pf), in order.
  const PF = { u: 0, a3: 1, ftr: 2, orb: 3, drb: 4, ast: 5, stl: 6, blk: 7, tov: 8, p3: 9, p2: 10, ft: 11, pf: 12, D: 13 };
  // One line of a box score after the player and whether he started.
  const BOX = ['sec', 'pts', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'orb', 'drb', 'ast', 'stl', 'blk', 'tov', 'pf', 'pm', 'rm', 'ra', 'mm', 'ma', 'cm', 'ca',
    // assisted twos and threes, and-ones, fouls drawn, points from his assists,
    // shots he contested at the rim (and makes), points in the fourth, and
    // points, makes and shots in the clutch (last five minutes, within five)
    'ap2', 'ap3', 'a1', 'fd', 'apt', 'dfa', 'dfm', 'q4', 'clp', 'clm', 'cla'];
  const B = {}; BOX.forEach((k, i) => { B[k] = i; });
  // Play-by-play codes.
  const EV = { three: 'T', rim: 'R', mid: 'M', miss3: 't', missRim: 'r', missMid: 'm', ft: 'F', missFt: 'f', tov: 'O', orb: 'o', drb: 'd', foul: 'p', end: 'E', hurt: 'H', corner: 'C', missCorner: 'c' };

  const LEAGUE = { ppp: 1.17, pace: 101.8, orb: 0.3, blk5: 10.1, stl5: 8.25 };
  const SLOT = { PG: 1, SG: 2, SF: 3, PF: 4, C: 5 };
  const C36 = '0123456789abcdefghijklmnopqrstuvwxyz';

  // ---------- rotations ----------

  // The best five that still look like a lineup: value, less the cost of
  // playing people out of position. Deterministic, so starters stay put.
  function bestFive(list) {
    const pool = list.slice(0, 9), n = pool.length;
    if (n <= 5) return pool.slice();
    let best = null, top = -1e9;
    for (let a = 0; a < n - 4; a++) for (let b = a + 1; b < n - 3; b++) for (let c = b + 1; c < n - 2; c++) for (let d = c + 1; d < n - 1; d++) for (let e = d + 1; e < n; e++) {
      const five = [pool[a], pool[b], pool[c], pool[d], pool[e]];
      const pos = five.map(p => p.slot).sort((x, y) => x - y);
      let v = 0;
      for (let i = 0; i < 5; i++) v += five[i].v - 0.85 * Math.abs(pos[i] - (i + 1));
      if (v > top) { top = v; best = five; }
    }
    return best.sort((x, y) => x.slot - y.slot);
  }

  // Minutes for everyone available. `big`: a playoff game, where the best
  // players carry more.
  function rotation(players, opts = {}) {
    const list = players.slice().sort((a, b) => b.v - a.v || (a.id < b.id ? -1 : 1));
    const five = bestFive(list);
    const in5 = new Set(five.map(p => p.id));
    const size = Math.min(list.length, opts.size || (opts.big ? 9 : 10));
    const rot = five.concat(list.filter(p => !in5.has(p.id)).slice(0, size - 5));
    const avg = rot.reduce((n, p) => n + p.v, 0) / rot.length;
    const want = {};
    rot.forEach(p => {
      const st = in5.has(p.id);
      const cap = Math.min(p.cap || 99, clamp(34.8 + 0.42 * p.v - (p.slot === 5 ? 0.8 : 0), 32, 36.6) + (opts.big ? 4 : 0)) + (opts.big && p.cap ? 3 : 0);
      want[p.id] = clamp((st ? 27.5 : 17.5) + (p.v - avg) * (opts.big ? 1.9 : 1.55), st ? 22 : 7, cap);
      p._cap = cap;
    });
    for (let k = 0; k < 12; k++) {
      const sum = rot.reduce((n, p) => n + want[p.id], 0), gap = 240 - sum;
      if (Math.abs(gap) < 0.2) break;
      const room = rot.filter(p => (gap > 0 ? want[p.id] < p._cap : want[p.id] > 6));
      if (!room.length) break;
      room.forEach(p => { want[p.id] = clamp(want[p.id] + gap / room.length, 5, p._cap); });
    }
    return { five, rot, want, bench: list.filter(p => !want[p.id]) };
  }

  // ---------- a team ready to play ----------
  // players: [{ id, slot, v, o, d, pf, cap, hurtAt }]
  function side(team, opts) {
    const R = rotation(team.players, opts);
    const all = R.rot.concat(R.bench);
    all.forEach((p, i) => {
      const f = p.pf, n0 = p.base || p.pf;
      p.i = i;
      p.line = BOX.map(() => 0);
      p.stint = 0;
      p.rs = clamp({ 1: 0.44, 2: 0.47, 3: 0.52, 4: 0.58, 5: 0.66 }[p.slot] + (f[PF.p2] - 0.54) * 1.2, 0.25, 0.9);
      const gap = 0.25;
      p.pr = clamp(f[PF.p2] + (1 - p.rs) * gap, 0.45, 0.84);
      p.pm = clamp(f[PF.p2] - p.rs * gap * (p.pr < 0.84 ? 1 : 0.8), 0.28, 0.56);
      // Bigs and the men who carry an offense live at the line.
      const fr = Math.max(0.03, f[PF.ftr] * 0.95 - 0.03) * clamp(0.86 + (n0[PF.u] - 16) * 0.021, 0.84, 1.3) * (p.slot === 5 ? 1.12 : 1);
      p.g = fr / (2 + fr);
      p.t = f[PF.tov] / 100;
      p._u = Math.pow(Math.min(f[PF.u], 32.5), 1.5) * Math.exp(0.022 * clamp(p.v, -4, 6)) * (p.um || 1);
      // What he's worth comes from how he usually shoots, so a hot or cold
      // night shows up on the scoreboard.
      p.raw = (1 - p.t) * (p.g * 2 * n0[PF.ft] + (1 - p.g) * (f[PF.a3] * 3 * n0[PF.p3] + (1 - f[PF.a3]) * 2 * n0[PF.p2]));
      p.missP = (1 - p.t) * (1 - p.g) * (f[PF.a3] * (1 - n0[PF.p3]) + (1 - f[PF.a3]) * (1 - n0[PF.p2]));
      p.left = (R.want[p.id] || 0) * (opts.quarter ? opts.quarter / 12 : 60);
      p.want = p.left;
      p.out = false;
      p.hurtSeg = p.hurtAt != null ? Math.floor(p.hurtAt * (opts.quarter ? opts.quarter / 36 : 20)) + 1 : 99;
    });
    return { id: team.id, all, starters: R.five, adj: team.adj || 0, pace: team.pace || 0, score: 0, q: [], floor: [], poss: 0, closers: bestFive(all.slice().sort((a, b) => b.v - a.v).slice(0, 8)) };
  }

  // Who's on the floor for the next two minutes.
  function pick(t, seg0, last, margin, qs = 6) {
    // Shorter games run through the same plan, scaled to a 24-piece game.
    const seg = qs === 6 || seg0 >= qs * 4 ? seg0 + (qs === 6 ? 0 : 24 - qs * 4) : Math.floor(seg0 * 6 / qs);
    const ok = t.all.filter(p => !p.out && p.line[B.pf] < 6);
    const usable = ok.length >= 5 ? ok : t.all.filter(p => !p.out || p.line[B.pf] >= 6).slice(0, 8);
    const inQ = seg % 6, q = Math.floor(seg / 6), remain = Math.max(1, last - seg0);
    const blow = Math.abs(margin) >= 22 && seg >= 20;
    const start = new Set(t.starters.map(p => p.i)), close = new Set(t.closers.map(p => p.i)), on = new Set(t.floor.map(p => p.i));
    const score = p => {
      let s = p.left / 120 / remain;                       // share of what's left he still needs
      if ((seg === 0 || seg === 1 || seg === 12 || seg === 13) && start.has(p.i)) s += 3;
      if (!blow && seg >= 21 && close.has(p.i)) s += Math.abs(margin) <= 12 ? 3.2 : 1;
      if (seg >= 24) s += close.has(p.i) ? 3.2 : 0;
      if (blow) s += p.want < 900 ? 2.5 : -2;
      if (p.left <= 0) s -= 1.4;
      if (!p.want && !blow) s -= 2.4;
      if (on.has(p.i)) s += p.stint >= 5 ? -0.5 : 0.18;
      if (p.stint >= 6 && seg < 20) s -= 0.5;
      const fouls = p.line[B.pf];
      if (fouls >= 3 && q < 2) s -= 1.2;
      if (fouls >= 5 && seg < 20) s -= 1.5;
      return s + p.v * 0.01;
    };
    const order = usable.map(p => ({ p, s: score(p) })).sort((a, b) => b.s - a.s);
    const five = [];
    const count = f => five.filter(f).length;
    for (const { p } of order) {
      if (five.length === 5) break;
      if (p.slot === 5 && count(x => x.slot === 5) >= 2) continue;
      if (p.slot <= 2 && count(x => x.slot <= 2) >= 3) continue;
      if (five.length === 4 && p.slot < 4 && !count(x => x.slot >= 4)) { if (order.some(o => o.p.slot >= 4 && !five.includes(o.p) && o.p.left > 0)) continue; }
      if (five.length === 4 && p.slot > 2 && !count(x => x.slot <= 2)) { if (order.some(o => o.p.slot <= 2 && !five.includes(o.p) && o.p.left > 0)) continue; }
      five.push(p);
    }
    for (const { p } of order) { if (five.length === 5) break; if (!five.includes(p)) five.push(p); }
    t.all.forEach(p => { p.stint = five.includes(p) ? (on.has(p.i) ? p.stint + 1 : 1) : 0; });
    t.floor = five;
    // What these five bring.
    const S = k => five.reduce((n, p) => n + p.pf[PF[k]], 0);
    t.u = five.reduce((n, p) => n + p._u, 0);
    t.raw = five.reduce((n, p) => n + p.raw * p._u, 0) / t.u;
    t.missP = five.reduce((n, p) => n + p.missP * p._u, 0) / t.u;
    t.shotP = five.reduce((n, p) => n + (1 - p.t) * (1 - p.g) * p._u, 0) / t.u;
    t.ptsPer = five.reduce((n, p) => n + (2 + p.pf[PF.a3]) * p._u, 0) / t.u;
    t.orb5 = S('orb'); t.drb5 = S('drb'); t.blk5 = S('blk'); t.stl5 = S('stl'); t.ast5 = S('ast'); t.pf5 = S('pf');
    const rw = p => 0.5 + p.pf[PF.blk] + (p.slot >= 4 ? 1.1 : 0);
    t.rimw = rw; t.rimb = five.reduce((n, p) => n + rw(p) * p.pf[PF.blk], 0) / five.reduce((n, p) => n + rw(p), 0);
    t.o5 = five.reduce((n, p) => n + p.o, 0); t.d5 = five.reduce((n, p) => n + p.d, 0);
  }

  function weighted(rng, list, w) {
    let sum = 0;
    for (const p of list) sum += w(p);
    let x = rng() * sum;
    for (const p of list) { x -= w(p); if (x <= 0) return p; }
    return list[list.length - 1];
  }
  const use = x => x._u;

  // ---------- the game ----------
  // opts: { rng, big, base: { o, d } } where base is the league's average
  // five at each end, so an average team plays even.
  function play(home, away, opts) {
    const rng = opts.rng, base = opts.base || { o: 0, d: 0 }, K = opts.k || 1.2;
    const T = [side(away, opts), side(home, opts)];
    const game = new Array(0);
    let last = 0;
    const E = (at, ti, code, a, b) => {
      let gap = Math.max(0, Math.round(at) - last); last += gap;
      game.push(C36[Math.min(35, gap)] + ti + code + C36[a == null ? 0 : a + 1] + C36[b == null ? 0 : b + 1]);
    };
    const pace = LEAGUE.pace + (T[0].pace + T[1].pace) / 2 * 1.1 + gauss(rng) * 1.6 - (opts.big ? 1.5 : 0);
    const mean = 2880 / (2 * pace);
    let ball = rng() < 0.5 ? 0 : 1;
    const opening = ball;
    // Summer League plays ten-minute quarters.
    const QL = opts.quarter || 720, QS = QL / 120, REG = QS * 4;
    let clock = 0, segs = REG, ot = 0;
    // Each stretch with the same ten on the floor: who, for how long, and
    // what each side did with the ball. The impact numbers are built on these.
    const stints = []; let open = null;
    const close = () => {
      if (!open) return;
      const s = [open.a, open.h, T[0].poss - open.pa, T[1].poss - open.ph, T[0].score - open.sa, T[1].score - open.sh, Math.round(clock - open.t)];
      if (s[2] + s[3] > 0) stints.push(s);
      open = null;
    };
    const edge = (o, d) => {
      const r = clamp(LEAGUE.orb * Math.pow(o.orb5 / 27.5, 0.75) * Math.pow(74 / d.drb5, 0.8), 0.14, 0.4);
      const raw = o.raw / (1 - o.missP * r);
      const target = LEAGUE.ppp - clamp(o.score - d.score, -25, 25) * 0.0036 + ((o.o5 - base.o) - (d.d5 - base.d)) * K / 100 + (o.adj - d.adj) / 200;
      const shift = clamp((target - raw) * (1 - o.missP * r) / (o.shotP * o.ptsPer), -0.11, 0.11);
      return { r, shift };
    };
    let X = [null, null];
    const sub = seg => {
      const m = T[1].score - T[0].score;
      for (const t of T) for (const p of t.all) if (!p.out && p.hurtSeg <= seg && p.line[0] > 0) { p.out = true; E(clock, t === T[0] ? 0 : 1, EV.hurt, p.i); }
      close();
      pick(T[0], seg, segs, m, QS); pick(T[1], seg, segs, m, QS);
      open = { a: T[0].floor.map(p => p.i), h: T[1].floor.map(p => p.i), pa: T[0].poss, ph: T[1].poss, sa: T[0].score, sh: T[1].score, t: clock };
      X = [edge(T[0], T[1]), edge(T[1], T[0])];
    };
    const add = (ti, pts) => {
      T[ti].score += pts;
      T[ti].floor.forEach(p => { p.line[B.pm] += pts; p.pfor += pts; });
      T[1 - ti].floor.forEach(p => { p.line[B.pm] -= pts; p.pag += pts; });
    };
    T.forEach(t => t.all.forEach(p => { p.pfor = 0; p.pag = 0; p.pos = 0; p.dpos = 0; }));
    const foul = (dt, at) => {
      const t = T[dt], p = weighted(rng, t.floor, x => x.pf[PF.pf] * (x.line[B.pf] >= 5 ? 0.35 : x.line[B.pf] >= 4 ? 0.7 : 1));
      p.line[B.pf]++;
      E(at, dt, EV.foul, p.i);
      if (p.line[B.pf] >= 6) { const seg = Math.min(segs - 1, Math.floor(clock / 120)); return seg; }
      return -1;
    };
    const rebound = (ti, at, rate) => {
      if (rng() < rate) { const p = weighted(rng, T[ti].floor, x => Math.pow(x.pf[PF.orb], 1.1)); p.line[B.orb]++; E(at, ti, EV.orb, p.i); return true; }
      const p = weighted(rng, T[1 - ti].floor, x => x.pf[PF.drb]); p.line[B.drb]++; E(at, 1 - ti, EV.drb, p.i); return false;
    };
    let now = null;                                   // books late points as they are scored
    const line = (ti, p, n, at, live = true) => {     // n free throws; true if the offense keeps the ball
      for (let i = 0; i < n; i++) {
        p.line[B.fta]++;
        if (rng() < p.pf[PF.ft]) { p.line[B.ftm]++; p.line[B.pts]++; if (now) now(p, 1); add(ti, 1); E(at, ti, EV.ft, p.i); }
        else { E(at, ti, EV.missFt, p.i); if (i === n - 1 && live) return rebound(ti, at, X[ti].r * 0.45); }
      }
      return false;
    };

    for (let period = 0; ; period++) {
      const len = period < 4 ? QL : 300, begin = clock, end = begin + len;
      const was = [T[0].score, T[1].score];
      if (period >= 4) segs = REG + (period - 3) * 3;
      if (period > 0) ball = period >= 4 ? (rng() < 0.5 ? 0 : 1) : period === 3 ? opening : 1 - opening;
      let seg = -1, guard = 0;
      while (clock < end - 0.5 && guard++ < 400) {
        const s = period < 4 ? Math.floor(clock / 120) : REG + (period - 4) * 3 + Math.min(2, Math.floor((clock - begin) / 120));
        if (s !== seg) { seg = s; sub(s); }
        const left = end - clock, o = T[ball], d = T[1 - ball], lead = o.score - d.score, late = period >= 3;
        o.poss++;
        o.floor.forEach(p => { p.pos++; }); d.floor.forEach(p => { p.dpos++; });
        let dur = clamp(mean + gauss(rng) * 5.2, 4, 24), must3 = false, hack = false;
        if (late && left < 36 && lead > 0 && lead <= 8 && left > 3) { hack = true; dur = 1.5 + rng() * 4; }
        else if (left <= 24) dur = lead > 0 && late ? left : Math.max(1, left - rng() * 2.5);
        else if (left < 38 && rng() < 0.6) dur = Math.max(4, left - 30 - rng() * 3);
        if (late && left < 40 && lead <= -3) { must3 = true; if (left > 12) dur = Math.min(dur, 4 + rng() * 6); }
        dur = Math.min(dur, left);
        const clutch = late && left <= 300 && Math.abs(lead) <= 5;
        const note = (q, pts) => { if (period === 3) q.line[B.q4] += pts; if (clutch) q.line[B.clp] += pts; };
        now = note;
        const tick = x => { o.floor.forEach(p => { p.line[0] += x; p.left -= x; }); d.floor.forEach(p => { p.line[0] += x; p.left -= x; }); clock += x; };
        tick(dur);
        if (hack) {
          const p = weighted(rng, o.floor, x => x.pf[PF.u] * Math.pow(x.pf[PF.ft], 4));
          foul(1 - ball, clock);
          if (!line(ball, p, 2, clock)) { ball = 1 - ball; continue; }
        }
        if (lead > 0 && late && left <= 24 && !hack) break;                  // runs out the clock
        // The possession: plays until someone scores or the ball changes hands.
        for (let n = 0; n < 6; n++) {
          if (n) { const more = Math.min(end - clock, 2 + rng() * 9); if (more <= 0.3) break; tick(more); }
          const p = weighted(rng, o.floor, use), f = p.pf, e = X[ball];
          // Away from the ball: a foul that costs nothing but the foul.
          if (rng() < 0.062) foul(1 - ball, clock);
          if (rng() < p.t * (0.55 + 0.45 * d.stl5 / LEAGUE.stl5) * (must3 ? 0.6 : 1)) {
            p.line[B.tov]++;
            if (rng() < 0.575) { const q = weighted(rng, d.floor, x => Math.pow(x.pf[PF.stl], 1.25)); q.line[B.stl]++; E(clock, ball, EV.tov, p.i, q.i); } else E(clock, ball, EV.tov, p.i);
            break;
          }
          if (!must3 && rng() < p.g) {
            p.line[B.fd]++;
            const s6 = foul(1 - ball, clock);
            const keep = line(ball, p, rng() < 0.035 ? 3 : 2, clock);
            if (s6 >= 0) sub(s6);
            if (keep) continue;
            break;
          }
          const three = must3 ? rng() < 0.92 : rng() < f[PF.a3];
          const rim = !three && rng() < p.rs;
          const corner = three && rng() < (p.slot >= 3 && p.slot < 5 ? 0.3 : p.slot === 5 ? 0.16 : 0.2);
          // Who meets him at the rim, and how much harder that makes it.
          const guard = rim ? weighted(rng, d.floor, d.rimw) : null;
          const make = three ? f[PF.p3] + e.shift * 0.85 + (corner ? 0.018 : -0.004) - (must3 ? 0.05 : 0) : (rim ? p.pr : p.pm) + e.shift * 1.08 - (guard ? 0.03 * (guard.pf[PF.blk] - d.rimb) : 0);
          const l = p.line;
          l[B.fga]++; if (three) { l[B.tpa]++; if (corner) l[B.ca]++; } else if (rim) l[B.ra]++; else l[B.ma]++;
          if (guard) guard.line[B.dfa]++;
          if (clutch) l[B.cla]++;
          if (rng() < make) {
            l[B.fgm]++; const pts = three ? 3 : 2; l[B.pts] += pts; note(p, pts);
            if (guard) guard.line[B.dfm]++;
            if (clutch) l[B.clm]++;
            if (three) { l[B.tpm]++; if (corner) l[B.cm]++; } else if (rim) l[B.rm]++; else l[B.mm]++;
            add(ball, pts);
            const others = o.floor.filter(x => x !== p);
            const share = (three ? 0.83 : rim ? 0.6 : 0.43) * clamp(1.34 - f[PF.u] / 62, 0.6, 1.12) * clamp((o.ast5 - f[PF.ast]) / 66, 0.75, 1.2);
            let helper = null;
            if (rng() < share) { helper = weighted(rng, others, x => Math.pow(x.pf[PF.ast], 1.4)); helper.line[B.ast]++; helper.line[B.apt] += pts; l[three ? B.ap3 : B.ap2]++; }
            E(clock, ball, three ? (corner ? EV.corner : EV.three) : rim ? EV.rim : EV.mid, p.i, helper ? helper.i : null);
            if (!three && rng() < 0.045) { l[B.a1]++; l[B.fd]++; const s6 = foul(1 - ball, clock); const keep = line(ball, p, 1, clock); if (s6 >= 0) sub(s6); if (keep) continue; }
            break;
          }
          let blocker = null;
          if (!three && rng() < clamp(0.25 * d.blk5 / LEAGUE.blk5 * (rim ? 1.25 : 0.62), 0, 0.6)) { blocker = weighted(rng, d.floor, x => x.pf[PF.blk]); blocker.line[B.blk]++; }
          E(clock, ball, three ? (corner ? EV.missCorner : EV.miss3) : rim ? EV.missRim : EV.missMid, p.i, blocker ? blocker.i : null);
          if (end - clock < 0.4) break;
          if (!rebound(ball, clock, e.r)) break;
        }
        ball = 1 - ball;
      }
      clock = end;
      T.forEach((t, i) => t.q.push(t.score - was[i]));
      E(clock, 0, EV.end);
      if (period >= 3 && T[0].score !== T[1].score) { ot = period - 3; break; }
      if (period > 9) { T[1].score++; T[1].floor[0].line[B.pts]++; break; }
    }
    close();
    const pack = t => ({
      id: t.id, score: t.score, q: t.q, poss: t.poss, starters: t.starters.map(p => p.id),
      lines: t.all.filter(p => p.line[0] > 0).map(p => ({ id: p.id, i: p.i, st: t.starters.includes(p) ? 1 : 0, l: p.line.map((x, i) => (i ? x : Math.round(x))), on: [p.pfor, p.pag, p.pos, p.dpos] })),
      ids: t.all.map(p => p.id)
    });
    return { away: pack(T[0]), home: pack(T[1]), ot, pbp: game.join(''), stints, ...(QL !== 720 ? { ql: QL } : {}) };
  }

  // Reads a stored play-by-play back into events:
  // { t, team (0 away, 1 home), code, a, b, as, hs }, a and b being places
  // in that team's (or, for a steal, block or foul, the named side's) list.
  const PTS = { T: 3, C: 3, R: 2, M: 2, F: 1 };
  function events(text) {
    const out = []; let t = 0, as = 0, hs = 0;
    for (let i = 0; i + 4 < text.length; i += 5) {
      t += C36.indexOf(text[i]);
      const team = +text[i + 1], code = text[i + 2], a = C36.indexOf(text[i + 3]) - 1, b = C36.indexOf(text[i + 4]) - 1;
      const p = PTS[code] || 0;
      if (team) hs += p; else as += p;
      out.push({ t, team, code, a: a < 0 ? null : a, b: b < 0 ? null : b, pts: p, as, hs });
    }
    return out;
  }

  const api = { rngOf, gauss, clamp, PF, BOX, B, EV, SLOT, LEAGUE, rotation, bestFive, play, events };
  root.NBAGame = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

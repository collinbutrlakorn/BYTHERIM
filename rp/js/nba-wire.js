// ============================================================
// The NBA RP's news: what gets reported, and by whom.
//
// The season writes events down as plain lines (L.wire). This adds the talk
// around them (trade rumors, the numbers people argue about, the game of the
// night) and turns any line into a post by one of a few reporters. They are
// all invented, and every scoop is sourced to BYTHERIM. Pure logic, no DOM;
// testable in Node.
// ============================================================
(function (root) {
  const node = typeof require === 'function' && typeof module !== 'undefined';
  const G = node ? require('./nba-game.js') : root.NBAGame, S = node ? require('./nba-season.js') : root.NBASeason, I = node ? require('./nba-impact.js') : root.NBAImpact;
  const { rngOf, B, clamp } = G, DAY = 864e5;
  const short = t => (S.info(t) || {}).short || t, f1 = v => (+v).toFixed(1), sg = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`;
  const note = (L, k, t, x, p, big) => { L.wire.push({ d: L.date, k, t, x, p: p || null, big: big ? 1 : 0 }); };
  const POSN = { PG: 'point guard', SG: 'shooting guard', SF: 'small forward', PF: 'power forward', C: 'center' };

  const WHO = {
    nba: { n: 'NBA RP', h: 'NBARP', role: 'Official', c: '#1D428A', ok: 1 },
    des: { n: 'Desmond Royce', h: 'DesRoyceHoops', role: 'BYTHERIM senior insider', c: '#b0142a', ok: 1 },
    ty: { n: 'Tyrell Okonma', h: 'TyOkonma', role: 'BYTHERIM, trades and rumors', c: '#7a4a12', ok: 1 },
    mar: { n: 'Marisol Kentwell', h: 'MKentwell', role: 'BYTHERIM, injuries', c: '#1b6b4a', ok: 1 },
    nor: { n: 'Nora Feldstrom', h: 'NoraByNumbers', role: 'BYTHERIM, analytics', c: '#5b3a94', ok: 1 },
    hank: { n: 'Hank Dubrowski', h: 'DubrowskiHoops', role: 'BYTHERIM columnist', c: '#4a5568', ok: 1 }
  };
  const BY = { Trade: 'des', Deal: 'des', Expansion: 'des', Retire: 'des', Injury: 'mar', Return: 'mar', Rumor: 'ty', Numbers: 'nor', Hot: 'hank', Cold: 'hank', Streak: 'hank', Take: 'hank' };
  const GROUP = { Trade: 'moves', Deal: 'moves', Expansion: 'moves', Retire: 'moves', Draft: 'moves', Lottery: 'moves', Injury: 'injuries', Return: 'injuries', Rumor: 'rumors', Numbers: 'numbers' };

  // ---------- one line as a post ----------
  function post(L, w) {
    const r = rngOf(`${w.d}|${w.x}`), one = a => a[Math.floor(r() * a.length)], who = BY[w.k] || 'nba', p = w.p && L.players[w.p], bare = w.x.replace(/\.$/, ''), last = p ? p.n.split(' ').slice(1).join(' ') || p.n : '';
    let text = w.x;
    if (who === 'des') text = w.k === 'Trade' ? `${one(['BREAKING: ', 'Trade: ', 'Full trade: ', ''])}${bare}, ${one(['sources tell BYTHERIM.', 'league sources told BYTHERIM.', 'per sources.  More soon on BYTHERIM.'])}`
      : w.k === 'Retire' ? `${bare}, ${one(['he tells BYTHERIM.', 'sources tell BYTHERIM.'])}` : w.k === 'Expansion' ? `${bare}, sources tell BYTHERIM.` : `${w.big ? one(['BREAKING: ', 'Just in: ']) : one(['', '', 'Sources: '])}${bare}, ${one(['sources tell BYTHERIM.', 'his agent tells BYTHERIM.', 'league sources told BYTHERIM.'])}`;
    else if (who === 'mar') text = w.k === 'Return' ? `${one(['Good news: ', 'Back: ', ''])}${w.x}` : `${one(['Injury update. ', 'Tough one. ', ''])}${w.x}${one(['', ' Source: BYTHERIM.', ' Team to confirm, a source tells BYTHERIM.'])}`;
    else if (w.k === 'Hot') text = `${w.x} ${one([`Cover ${last || 'him'} with two. Or three.`, 'Nobody wants to guard him right now.', 'Enjoy it while it lasts.', 'Every look is going in.'])}`;
    else if (w.k === 'Cold') text = `${w.x} ${one(['Shooters shoot. Maybe not this much.', 'He’ll find it. Probably.', 'Worth a night off?', 'Something looks off with the legs.'])}`;
    else if (w.k === 'Streak') text = `${w.x} ${/won/.test(w.x) ? one(['Start printing the shirts.', 'They look like the real thing.', 'Who’s beating them?']) : one(['Somebody’s seat is getting warm.', 'Hard to watch.', 'The lottery balls are listening.'])}`;
    text = text.replace(/ {2,}/g, ' ');
    const fame = p ? clamp((p.r - 70) / 25, 0.1, 1.2) : 0.5, hot = { Trade: 6, Lottery: 5, Retire: 3, Deal: 2.5, Rumor: 2, Draft: 2.5 }[w.k] || 1;
    const likes = Math.round(Math.exp(5.6 + fame * 2.8 + (w.big ? 1.1 : 0) + Math.log(hot) * 0.7 + (r() - 0.5) * 1.3)), re = Math.round(likes * (0.09 + r() * 0.16)), rep = Math.round(likes * (0.03 + r() * (who === 'hank' || who === 'ty' ? 0.25 : 0.08)));
    return { ...WHO[who], who, text, likes, re, rep, k: w.k, d: w.d, t: w.t, p: w.p, group: GROUP[w.k] || 'league' };
  }
  const count = n => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}K` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(n));

  // ---------- rumors ----------
  // Some of it is smoke. But a name that keeps coming up is likelier to move.
  function rumor(L, rng) {
    const ids = S.ids(), pick = a => a[Math.floor(rng() * a.length)], W = t => S.pct(L.teams[t].rec), all = Object.values(L.players).filter(p => S.info(p.t) && p.ct !== 'T' && !p.inj);
    const late = L.date > S.deadlineDay(L.season), good = ids.filter(t => W(t) > 0.53), bad = ids.filter(t => W(t) < 0.44), q = rng();
    const name = p => p.n, two = () => { const a = pick(good.length ? good : ids); let b = pick(good.length > 1 ? good : ids), n = 0; while (b === a && n++ < 9) b = pick(ids); return [a, b]; };
    if (!late && q < 0.45 && bad.length) {
      const c = all.filter(p => bad.includes(p.t) && S.seen(p) >= 1.5 && p.exp >= 4).sort((a, b) => S.seen(b) - S.seen(a)).slice(0, 14);
      if (!c.length) return;
      const p = pick(c), [a, b] = two().filter(t => t !== p.t).concat(ids.filter(t => t !== p.t)).slice(0, 2);
      (L.talk = L.talk || {})[p.id] = (L.talk[p.id] || 0) + 1;
      note(L, 'Rumor', p.t, pick([`${short(a)} and ${short(b)} have called ${short(p.t)} about ${name(p)}, sources tell BYTHERIM.`, `Rival executives expect ${name(p)} to be available before the deadline, sources tell BYTHERIM.`, `${short(p.t)} is listening on ${name(p)}, but the price is high: two first-round picks, per sources.`, `Keep an eye on ${name(p)}. ${short(a)} has real interest, a league source tells BYTHERIM.`]), p.id, S.seen(p) >= 5);
    } else if (!late && q < 0.7) {
      const t = pick(good.length ? good : ids), own = S.roster(L, t), need = ['PG', 'SG', 'SF', 'PF', 'C'].sort((a, b) => Math.max(-5, ...own.filter(p => p.pos === a).map(S.seen)) - Math.max(-5, ...own.filter(p => p.pos === b).map(S.seen)))[0];
      note(L, 'Rumor', t, pick([`${short(t)} is searching for a ${POSN[need]}, multiple sources tell BYTHERIM.`, `${short(t)} has made calls around the league for help at ${POSN[need]}, sources tell BYTHERIM.`, `A rival GM on ${short(t)}: “They’re one ${POSN[need]} away.”`]));
    } else if (q < 0.85) {
      const c = all.filter(p => p.exp <= 4 && p.dr && p.dr[1] <= 14 && p.st.gp > 15 && S.seen(p) < -0.5);
      if (!c.length) return;
      const p = pick(c);
      note(L, 'Rumor', p.t, pick([`Patience is running thin in ${S.info(p.t).city === 'LA' ? 'Los Angeles' : S.info(p.t).city} with ${name(p)}, the No. ${p.dr[1]} pick in ${p.dr[0]}, sources tell BYTHERIM.`, `There are people inside ${short(p.t)} who wonder whether ${name(p)} is part of the plan, sources tell BYTHERIM.`, `${name(p)} (No. ${p.dr[1]}, ${p.dr[0]}) could use a change of scenery, one scout tells BYTHERIM.`]), p.id);
    } else {
      const c = all.filter(p => S.seen(p) >= 3.5 && p.sal && p.sal[0] && !p.sal[1]);
      if (!c.length) return;
      const p = pick(c), [a] = two();
      note(L, 'Rumor', p.t, pick([`${name(p)} is not expected to sign before the summer, sources tell BYTHERIM. He’ll have suitors${a !== p.t ? `, ${short(a)} among them` : ''}.`, `${short(p.t)} remains confident about keeping ${name(p)} this summer, sources tell BYTHERIM.`]), p.id);
    }
  }
  // ---------- the numbers ----------
  function numbers(L, rng) {
    const P = Object.values(L.players).filter(p => S.info(p.t) && p.e && p.st.gp >= 12 && p.st.b[0] / p.st.gp > 1100), by = (k, d = 1) => P.slice().sort((a, b) => (b.e[k] - a.e[k]) * d), ppg = p => p.st.b[B.pts] / p.st.gp;
    if (P.length < 60) return;
    const q = Math.floor(rng() * 6);
    if (q === 0) { const t = by(2).slice(0, 5); note(L, 'Numbers', t[0].t, `EPM leaders: ${t.map((p, i) => `${i + 1}. ${p.n} ${sg(p.e[2])}`).join(', ')}.`, t[0].id); }
    else if (q === 1) { const p = P.filter(x => ppg(x) >= 17 && x.e[2] < -0.3).sort((a, b) => ppg(b) - ppg(a))[0]; if (p) note(L, 'Numbers', p.t, `${p.n} is scoring ${f1(ppg(p))} a game and ${short(p.t)} is worse for it: an EPM of ${sg(p.e[2])}.`, p.id); }
    else if (q === 2) { const p = P.filter(x => ppg(x) <= 11).sort((a, b) => b.e[2] - a.e[2])[0]; if (p && p.e[2] > 1) note(L, 'Numbers', p.t, `${p.n} averages ${f1(ppg(p))} points. His EPM is ${sg(p.e[2])}. Winning player.`, p.id); }
    else if (q === 3) { const x = I.lineups(L, 5).filter(l => l.min >= 90).sort((a, b) => b.net - a.net)[0]; if (x) note(L, 'Numbers', x.t, `The best lineup in the league right now belongs to ${short(x.t)}: ${x.ids.map(i => (L.players[i] ? L.players[i].n.split(' ').slice(1).join(' ') || L.players[i].n : '')).join(', ')}. ${sg(x.net)} per 100 in ${Math.round(x.min)} minutes.`); }
    else if (q === 4) { const p = by(1)[0]; note(L, 'Numbers', p.t, `Nobody is saving more points than ${p.n}: a defensive EPM of ${sg(p.e[1])}.`, p.id); }
    else { const p = P.filter(x => x.exp === 0).sort((a, b) => b.e[2] - a.e[2])[0]; if (p) note(L, 'Numbers', p.t, `Best rookie by EPM: ${p.n}, ${sg(p.e[2])}.${p.e[2] < 0 ? ' Yes, that’s the best one. Rookies are bad at basketball.' : ''}`, p.id); }
  }
  // ---------- every day ----------
  function daily(L, d, games) {
    const rng = rngOf(`${L.seed}|talk|${d}`), list = games.filter(x => !x.g.star);
    if (L.phase === 'season' && list.length) {
      // The game of the night.
      const fun = x => { const h = x.r.home.score, a = x.r.away.score; return (S.pct(L.teams[x.g.h].rec) + S.pct(L.teams[x.g.a].rec)) * 10 - Math.abs(h - a) * 0.45 + x.r.ot * 6; };
      const x = list.slice().sort((a, b) => fun(b) - fun(a))[0], h = x.r.home, a = x.r.away, w = h.score > a.score ? h : a, l = w === h ? a : h, best = w.lines.slice().sort((p, q) => S.gmsc(q.l) - S.gmsc(p.l))[0], p = L.players[best.id];
      note(L, 'Final', w.id, `Final${x.r.ot ? ' in overtime' : ''}: ${short(w.id)} ${w.score}, ${short(l.id)} ${l.score}. ${p.n} had ${best.l[B.pts]} points, ${best.l[B.orb] + best.l[B.drb]} rebounds and ${best.l[B.ast]} assists.`, p.id);
      const D = S.dates(L.season), before = S.deadlineDay(L.season) - d, heat = before > 0 && before < 21 * DAY ? 0.75 : before > 0 && before < 60 * DAY ? 0.35 : 0.13;
      if (d > D.open + 20 * DAY && rng() < heat) rumor(L, rng);
      // Every other week the league's own numbers are looked over again.
      if (L.day && L.day % 14 === 0) { S.appraise(L); numbers(L, rng); } else if (L.day > 30 && L.day % 7 === 3) numbers(L, rng);
    }
  }
  // Before free agency: who wants whom.
  function market(L, list, rng) {
    const pick = a => a[Math.floor(rng() * a.length)], ids = S.ids();
    list.slice(0, 7).forEach(p => {
      const a = pick(ids.filter(t => t !== p.was)), b = pick(ids.filter(t => t !== p.was && t !== a));
      note(L, 'Rumor', S.info(p.was) ? p.was : a, pick([`${p.n} will take meetings with ${short(a)} and ${short(b)}, sources tell BYTHERIM.`, `${short(a)} is expected to go hard after ${p.n}, sources tell BYTHERIM.`, `${short(p.was)} still believes ${p.n} is coming back, sources tell BYTHERIM.`, `${p.n}’s market: ${short(a)}, ${short(b)} and ${short(p.was)}, per sources.`]), p.id, S.seen(p) >= 5);
    });
  }
  S.hooks.daily = daily; S.hooks.market = market;
  const api = { WHO, post, count, daily, market, GROUP };
  root.NBAWire = api;
  if (node) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

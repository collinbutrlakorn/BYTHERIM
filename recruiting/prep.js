// ---------- The high-school season (see rp/js/prep-core.js) ----------
//
// Played by the NCAA RP week by week, alongside the college season, and
// shown here: each league's season, the holiday tournaments, Chipotle
// Nationals and the awards. A player's season so far becomes his High
// School line on his profile, and his honors join his accolades.

const PrepUI = { tab: 'home', div: 'East', cache: null };

function prepSnap() {
  const official = Portal.universe && Portal.universe.prep;
  const src = typeof summerSource === 'function' ? summerSource() : null;
  return Portal.localPrep && (src !== 'official' || !official) ? Portal.localPrep : official || Portal.localPrep || null;
}
// Lines, records and ratings, worked out once per snapshot.
function prepData() {
  const P = prepSnap();
  if (!P || typeof PrepCore === 'undefined') return null;
  if (PrepUI.cache && PrepUI.cache.P === P) return PrepUI.cache;
  const byKey = new Map((typeof recruits !== 'undefined' ? recruits : []).map(r => [`${portalKey(r.name)}|${r.classYear}`, r]));
  const rec = new Map();
  Object.entries(P.who || {}).forEach(([id, w]) => { const r = byKey.get(`${portalKey(w[0])}|${w[1]}`); if (r) rec.set(id, r); });
  const rate = PrepCore.ratings(P);
  const order = P.teams.map((t, i) => i).sort((a, b) => rate[b] - rate[a]);
  const natl = new Map(order.map((i, k) => [i, k + 1]));
  return (PrepUI.cache = { P, rec, records: PrepCore.records(P), natl, order, lines: PrepCore.lines(P, id => PrepCore.posOf(P, id)) });
}
const prepSeason = y => `${y}-${String((y + 1) % 100).padStart(2, '0')}`;

function applyPrep() {
  PrepUI.cache = null;
  if (typeof recruits === 'undefined' || !recruits.length) return 0;
  recruits.forEach(r => {
    if (!r.stats) return;
    if (!('_writtenHs' in r)) r._writtenHs = r.stats.hs || null;
    else r.stats.hs = r._writtenHs;
    if (r.statsHistory) delete r.statsHistory.hs;
    r.prepGames = [];
  });
  const D = prepData();
  if (!D) return 0;
  const { P } = D, hon = P.hon || {}, mcd = new Set(P.mcd || []);
  let n = 0;
  D.rec.forEach((r, id) => {
    r.stats = r.stats || {};
    r.statsHistory = r.statsHistory || {};
    const x = D.lines.get(id), hist = [], w = r._writtenHs;
    const was = P.prev && P.prev.l && P.prev.l[id];
    if (was) {
      const [team, gp, mpg, ppg, rpg, apg, spg, bpg, topg, fg, fg3, ft] = was;
      hist.push({ label: prepSeason(P.prev.year), team, line: summerTier({ gp, mpg, ppg, rpg, apg, spg, bpg, topg, fg, fg3, ft }, team) });
    }
    if (x && x.a.gp) {
      r.stats.hs = { ...summerTier(x.line, P.teams[x.i].n), sim: true, label: `${prepSeason(P.year)}${P.aw && P.aw.nat ? '' : ' (so far)'}` };
      if (w && w.gp) hist.push({ label: 'Database', team: w.team || '', line: w });
      if (hist.length) r.statsHistory.hs = hist;
      n++;
    }
    const add = (hon[id] || []).concat(mcd.has(id) ? ["McDonald's All-American"] : []);
    if (add.length) r.accolades = [...new Set((r.accolades || []).concat(add))];
  });
  // Games with a box score on file, for the profile.
  Object.entries(P.b || {}).forEach(([i, box]) => {
    const g = P.g[i];
    box.forEach((side, s) => side.forEach(l => {
      const r = D.rec.get(l[0]);
      if (!r) return;
      const [us, them] = s ? [g[6], g[5]] : [g[5], g[6]];
      r.prepGames.push({ i: Number(i), ev: g[1], rd: g[2], opp: P.teams[s ? g[3] : g[4]].n, res: `${us > them ? 'W' : 'L'} ${us}-${them}`, l: summerLine(l) });
    }));
  });
  return n;
}

// ---------- pieces ----------
function prepBits(D) {
  const { P } = D, esc = portalEsc;
  const who = (id, full) => {
    const w = P.who[id], nm = esc(PrepCore.nameOf(P, id));
    if (!w) return nm;
    const tag = full ? ` <small>${w[1]} ${esc(w[2])}${w[3] ? ` · No. ${w[3]}` : ''}</small>` : '';
    return D.rec.has(id) ? `<a class="summer-player" onclick="openPrepPlayer('${escAttr(id)}')">${nm}</a>${tag}` : `${nm}${tag}`;
  };
  const team = (i, bare) => {
    const k = D.natl.get(i);
    return `<a class="prep-team" onclick="event.stopPropagation(); openPrepTeam(${i})">${!bare && k <= 25 && P.g.length ? `<i>${k}</i>` : ''}${esc(P.teams[i].n)}</a>`;
  };
  const wl = i => `${D.records[i].w}-${D.records[i].l}`;
  const game = i => {
    const g = P.g[i], box = P.b[i];
    return `<li class="summer-game${box ? '' : ' prep-nobox'}" ${box ? `onclick="openPrepBox(${i})"` : ''}><span class="${g[5] > g[6] ? 'won' : ''}">${team(g[3])} <b>${g[5]}</b></span><span class="${g[6] > g[5] ? 'won' : ''}">${team(g[4])} <b>${g[6]}</b></span>${box ? '<small>Box score</small>' : ''}</li>`;
  };
  const line = id => { const x = D.lines.get(id); return x ? `${x.line.ppg} pts, ${x.line.rpg} reb, ${x.line.apg} ast` : ''; };
  const at = id => { const x = D.lines.get(id); return x && x.i != null ? team(x.i, true) : ''; };
  const card = (kick, title, body, wide) => `<section class="summer-card${wide ? ' summer-wide' : ''}"><div class="summer-head"><span class="summer-kicker">${esc(kick)}</span><h3>${esc(title)}</h3></div>${body}</section>`;
  const gamesOf = f => P.g.map((g, i) => i).filter(i => f(P.g[i]));
  // An event, latest round first.
  const rounds = ev => {
    const list = gamesOf(g => g[1] === ev), names = [];
    list.forEach(i => { if (!names.includes(P.g[i][2])) names.push(P.g[i][2]); });
    return names.reverse().map(r => `<div class="summer-round"><h4>${esc(r)}</h4><ul class="summer-games">${list.filter(i => P.g[i][2] === r).map(game).join('')}</ul></div>`).join('');
  };
  const champ = ev => {
    const E = P.ev[ev];
    if (!E || E.champ == null) return '';
    return `<div class="summer-champ">🏆 ${team(E.champ, true)} <small>over ${team(E.ru, true)}</small></div>${E.mvp ? `<p class="summer-note">MVP ${who(E.mvp[0])}: ${E.mvp[1]} pts, ${E.mvp[2]} reb, ${E.mvp[3]} ast a game</p>` : ''}`;
  };
  return { esc, who, team, wl, game, line, at, card, gamesOf, rounds, champ };
}

function openPrepPlayer(id) {
  const D = prepData(), r = D && D.rec.get(id);
  closePrepSheet();
  if (r) openRecruitProfile(r);
}
function setPrepTab(k) { PrepUI.tab = k; renderPrep(); }
function setPrepDiv(k) { PrepUI.div = k; renderPrep(); }

function prepStandings(D, B, rows, lg) {
  const ind = lg === 'IND', cut = PrepCore.leagueOf(lg).field;
  return `<div class="table-container"><table class="summer-table"><thead><tr><th></th><th style="text-align:left">Team</th>${ind ? '' : '<th>League</th>'}<th>Overall</th><th${ind ? '' : ' class="summer-pts"'}>+/-</th></tr></thead><tbody>
    ${rows.map((x, k) => { const d = x.pf - x.pa; return `<tr class="${cut && k === cut - 1 && k < rows.length - 1 ? 'cutline' : ''}"><td>${k + 1}</td><td style="text-align:left">${B.team(x.i)}</td>${ind ? '' : `<td>${x.lw}-${x.ll}</td>`}<td>${x.w}-${x.l}</td><td${ind ? '' : ' class="summer-pts"'}>${d > 0 ? '+' : ''}${d}</td></tr>`; }).join('')}</tbody></table></div>`;
}

function prepHome(D, B) {
  const { P } = D;
  const top = `<ol class="prep-poll">${D.order.slice(0, 25).map(i => `<li>${B.team(i, true)}<small>${B.wl(i)} · ${B.esc(PrepCore.leagueOf(P.teams[i].lg).short)}</small></li>`).join('')}</ol>`;
  const last = P.g.length ? P.g[P.g.length - 1][0] : -1;
  const best = B.gamesOf(g => g[0] === last).sort((a, b) => (D.natl.get(P.g[a][3]) + D.natl.get(P.g[a][4])) - (D.natl.get(P.g[b][3]) + D.natl.get(P.g[b][4]))).slice(0, 8);
  const pts = [...D.lines.values()].filter(x => P.who[x.id] && x.a.gp >= Math.min(8, Math.max(1, P.step / 2))).sort((a, b) => b.line.ppg - a.line.ppg).slice(0, 10);
  const up = (P.up || []).slice().sort((a, b) => (D.natl.get(a[0]) + D.natl.get(a[1])) - (D.natl.get(b[0]) + D.natl.get(b[1]))).slice(0, 5);
  return `<div class="summer-grid">
    ${B.card('National', P.g.length ? 'Top 25' : 'Preseason top 25', top)}
    ${B.card('Scoring', 'Leaders', pts.length ? `<ol class="summer-leaders">${pts.map(x => `<li>${B.who(x.id)} <small>${B.at(x.id)}</small><b>${x.line.ppg}</b></li>`).join('')}</ol>` : '<p class="summer-note">The season tips off with the first week of the NCAA season.</p>')}
    ${best.length ? B.card(P.steps[last].label, 'Top games', `<ul class="summer-games">${best.map(B.game).join('')}</ul>`, true) : ''}
    ${up.length ? B.card('Next week', 'Games to watch', `<ul class="prep-next">${up.map(([h, a]) => `<li>${B.team(a)} at ${B.team(h)}</li>`).join('')}</ul>`, true) : ''}
  </div>`;
}

function prepAwardList(B, aw, l) {
  if (!aw) return '<p class="summer-note">League awards are named after the league finals.</p>';
  const list = ids => ids.map(id => `${B.who(id)}`).join(', ');
  return `<dl class="summer-awards">
    <dt>Player of the Year</dt><dd>${B.who(aw.poy, true)}<br><small>${B.line(aw.poy)}</small></dd>
    <dt>Defensive Player</dt><dd>${B.who(aw.dpoy, true)}</dd>
    <dt>All-${B.esc(l.short)} First</dt><dd>${list(aw.first)}</dd>
    <dt>All-${B.esc(l.short)} Second</dt><dd>${list(aw.second)}</dd>
    <dt>All-Defensive</dt><dd>${list(aw.def)}</dd>
    <dt>Academic Honor Roll</dt><dd>${list(aw.honor) || 'None'}</dd></dl>`;
}

function prepLeague(D, B, lg) {
  const { P } = D, l = PrepCore.leagueOf(lg), aw = P.aw && P.aw.lg[lg];
  const pool = [...D.lines.values()].filter(x => x.i != null && P.teams[x.i].lg === lg && P.who[x.id] && x.a.gp >= 3);
  const lead = (k, name) => `<h4 class="summer-subhead">${name}</h4><ol class="summer-leaders">${pool.slice().sort((a, b) => b.line[k] - a.line[k]).slice(0, 5).map(x => `<li>${B.who(x.id)} <small>${B.at(x.id)}</small><b>${x.line[k]}</b></li>`).join('')}</ol>`;
  const leaders = pool.length ? lead('ppg', 'Points') + lead('rpg', 'Rebounds') + lead('apg', 'Assists') : '<p class="summer-note">No games yet.</p>';
  const recent = B.gamesOf(g => g[1] === lg).slice(-12).reverse();
  const mine = lg === 'IND' ? recent.filter(i => P.teams[P.g[i][3]].dv === PrepUI.div) : recent;
  const divs = lg === 'IND' ? `<div class="summer-tabs prep-divs">${PrepCore.DIVISIONS.map(d => `<button type="button" class="${d === PrepUI.div ? 'active' : ''}" onclick="setPrepDiv('${d}')">${d}</button>`).join('')}</div>` : '';
  const rows = PrepCore.standings(P, lg, lg === 'IND' ? PrepUI.div : null);
  return `${divs}<div class="summer-grid">
    ${B.card(l.name, lg === 'IND' ? `${PrepUI.div} independents` : 'Standings', prepStandings(D, B, rows, lg) + (l.field && l.field < rows.length ? `<p class="summer-note">The top ${l.field} make the ${B.esc(l.event)}.</p>` : ''))}
    ${B.card(l.name, 'Leaders', leaders)}
    ${l.field ? B.card(l.name, l.event, P.ev[`${lg}-T`] ? B.champ(`${lg}-T`) + B.rounds(`${lg}-T`) : '<p class="summer-note">Played after the regular season.</p>', true) : ''}
    ${B.card(l.name, 'Awards', prepAwardList(B, aw, l), true)}
    ${mine.length ? B.card(l.name, 'Recent results', `<ul class="summer-games">${mine.map(B.game).join('')}</ul>`, true) : ''}
  </div>`;
}

function prepEvents(D, B) {
  return `<div class="summer-grid">${PrepCore.EVENTS.map(e => {
    const E = D.P.ev[e.key], played = B.gamesOf(g => g[1] === e.key).length;
    const field = E && E.seeds && !played ? `<p class="summer-note">The field: ${E.seeds.map(i => B.team(i, true)).join(', ')}</p>` : '';
    const body = played ? B.champ(e.key) + (e.size ? `<details><summary>Full bracket</summary>${B.rounds(e.key)}</details>` : B.rounds(e.key)) : field || '<p class="summer-note">Matchups are set from the national rankings in January.</p>';
    return B.card(e.place, e.name, body, !e.size || (played && e.key === 'COP'));
  }).join('')}</div>`;
}

function prepNationals(D, B) {
  const { P } = D, E = P.ev.CN;
  if (!E) {
    return `<div class="summer-grid">${B.card(PrepCore.NATIONALS.place, 'Chipotle Nationals', `<p class="summer-note">Ten teams: the four league champions and the best six others, seeded by national ranking. The field is named after the league finals.</p>
      <h4 class="summer-subhead">If the season ended today</h4><ol class="prep-poll">${D.order.slice(0, 10).map(i => `<li>${B.team(i, true)}<small>${B.wl(i)}</small></li>`).join('')}</ol>`, true)}</div>`;
  }
  const seeds = `<ol class="prep-poll">${E.seeds.map(i => `<li>${B.team(i, true)}<small>${B.wl(i)}${E.auto.includes(i) ? ' · league champion' : ''}</small></li>`).join('')}</ol>`;
  return `<div class="summer-grid">${B.card(PrepCore.NATIONALS.place, 'Chipotle Nationals', B.champ('CN') + (B.rounds('CN') || '<p class="summer-note">Tips off during the NCAA Tournament.</p>'), true)}
    ${B.card('Chipotle Nationals', 'The field', seeds, true)}</div>`;
}

function prepAwards(D, B) {
  const { P } = D, N = P.aw && P.aw.nat;
  const T = [['naismith', 'Naismith'], ['wootten', 'Morgan Wootten'], ['maxpreps', 'MaxPreps'], ['gatorade', 'Gatorade']];
  const nat = N ? `<dl class="summer-awards">${T.map(([k, n]) => (N[k] ? `<dt>${n}</dt><dd>${B.who(N[k], true)}<br><small>${B.at(N[k])} · ${B.line(N[k])}</small></dd>` : '')).join('')}</dl>`
    : '<p class="summer-note">Named after Chipotle Nationals.</p>';
  const aa = N ? N.aa.map((ids, i) => `<h4 class="summer-subhead">${['First', 'Second', 'Third'][i]} team</h4><ul class="prep-list">${ids.map(id => `<li>${B.who(id, true)}<small>${B.line(id)}</small></li>`).join('')}</ul>`).join('')
    : '<p class="summer-note">Named after Chipotle Nationals.</p>';
  const mcd = P.mcd && P.mcd.length ? `<ul class="prep-list prep-two">${P.mcd.map(id => `<li>${B.who(id, true)}<small>${B.at(id)}</small></li>`).join('')}</ul>`
    : '<p class="summer-note">Twenty-four seniors, named in January. A player needs half his senior season, and two to a school is the rule.</p>';
  const hist = (P.history || []).slice().reverse();
  return `<div class="summer-grid">
    ${B.card('National', 'Players of the Year', nat)}${B.card('National', 'All-Americans', aa)}
    ${B.card(`Class of ${P.year + 1}`, "McDonald's All-Americans", mcd, true)}
    ${PrepCore.LEAGUES.map(l => B.card(l.name, 'League awards', prepAwardList(B, P.aw && P.aw.lg[l.key], l))).join('')}
    ${hist.length ? B.card('Past seasons', 'Champions', `<ul class="summer-history">${hist.map(h => `<li><b>${prepSeason(h.year)}</b>${B.esc(h.nationals)} won Nationals · Naismith: ${B.esc(h.naismith)}</li>`).join('')}</ul>`, true) : ''}
  </div>`;
}

function renderPrep() {
  const el = document.getElementById('prepContainer');
  if (!el) return;
  const D = prepData();
  if (!D) {
    el.innerHTML = `<p class="portal-empty">${Portal.ready && !Portal.ready.universe ? 'Loading the high school season…' : 'No high school season yet. It plays week by week alongside the NCAA RP: open your save there and sim a week to start it.'}</p>`;
    return;
  }
  const { P } = D, B = prepBits(D);
  const tabs = [['home', 'National']].concat(PrepCore.LEAGUES.map(l => [l.key, l.key === 'IND' ? 'Independents' : l.short]), [['events', 'Tournaments'], ['nationals', 'Nationals'], ['awards', 'Awards']]);
  const t = PrepUI.tab;
  const body = t === 'home' ? prepHome(D, B) : t === 'events' ? prepEvents(D, B) : t === 'nationals' ? prepNationals(D, B) : t === 'awards' ? prepAwards(D, B) : prepLeague(D, B, t);
  el.innerHTML = `<div class="portal-summary"><b>${prepSeason(P.year)} high school season</b><span>${P.next ? `Next: ${B.esc(P.next)}. Plays along with the NCAA RP.` : 'The season is over.'}</span></div>
    <div class="summer-tabs">${tabs.map(([k, n]) => `<button type="button" class="${k === t ? 'active' : ''}" onclick="setPrepTab('${k}')">${B.esc(n)}</button>`).join('')}</div>${body}`;
}

// ---------- sheets over the page ----------
function closePrepSheet() { const el = document.getElementById('prepSheet'); if (el) el.remove(); }
function prepSheet(kick, title, body) {
  closePrepSheet();
  const el = document.createElement('div');
  el.className = 'summer-sheet';
  el.id = 'prepSheet';
  el.innerHTML = `<div class="summer-sheet-card" role="dialog" aria-modal="true"><div class="summer-sheet-top"><div><span class="summer-kicker">${portalEsc(kick)}</span><h3>${portalEsc(title)}</h3></div><button type="button" class="summer-close" onclick="closePrepSheet()" aria-label="Close">×</button></div>${body}</div>`;
  el.addEventListener('click', e => { if (e.target === el) closePrepSheet(); });
  document.body.appendChild(el);
}

function openPrepTeam(i) {
  const D = prepData();
  if (!D) return;
  const { P } = D, B = prepBits(D), t = P.teams[i];
  const roster = t.r.map(id => ({ id, x: D.lines.get(id) })).sort((a, b) => ((b.x && b.x.a.min) || 0) - ((a.x && a.x.a.min) || 0) || ((P.who[a.id] || [])[3] || 999) - ((P.who[b.id] || [])[3] || 999));
  const games = B.gamesOf(g => g[3] === i || g[4] === i).reverse();
  prepSheet(`${PrepCore.leagueOf(t.lg).name} · ${t.st}`, `${t.n} ${B.wl(i)}`, `
    <p class="summer-note">No. ${D.natl.get(i)} nationally</p>
    <div class="table-container"><table class="summer-box"><thead><tr><th style="text-align:left">Player</th><th>GP</th><th>MIN</th><th>PTS</th><th>REB</th><th>AST</th><th>STL</th><th>BLK</th><th>FG%</th><th>3P%</th></tr></thead><tbody>
    ${roster.map(({ id, x }) => `<tr><td style="text-align:left">${B.who(id, true)}</td>${x ? `<td>${x.line.gp}</td><td>${x.line.mpg}</td><td><b>${x.line.ppg}</b></td><td>${x.line.rpg}</td><td>${x.line.apg}</td><td>${x.line.spg}</td><td>${x.line.bpg}</td><td>${x.line.fg}</td><td>${x.line.fg3}</td>` : '<td>0</td>' + '<td>-</td>'.repeat(8)}</tr>`).join('')}</tbody></table></div>
    <h4 class="summer-subhead">Results</h4><ul class="summer-games">${games.map(B.game).join('') || '<li class="summer-note">No games yet.</li>'}</ul>`);
}

function openPrepBox(i) {
  const D = prepData();
  if (!D || !D.P.b[i]) return;
  const { P } = D, B = prepBits(D), g = P.g[i];
  const side = (ti, pts, raw) => {
    const ls = raw.map(summerLine).sort((a, b) => (b.started - a.started) || (b.min - a.min));
    return `<h4 class="summer-subhead">${B.team(ti)} <b>${pts}</b></h4><div class="table-container"><table class="summer-box"><thead><tr><th style="text-align:left">Player</th><th>MIN</th><th>PTS</th><th>REB</th><th>AST</th><th>STL</th><th>BLK</th><th>TO</th><th>FG</th><th>3P</th><th>FT</th></tr></thead><tbody>
      ${ls.map(l => `<tr><td style="text-align:left">${B.who(l.id)}</td><td>${l.min}</td><td><b>${l.pts}</b></td><td>${l.reb}</td><td>${l.ast}</td><td>${l.stl}</td><td>${l.blk}</td><td>${l.tov}</td><td>${l.fgm}-${l.fga}</td><td>${l.threePm}-${l.threePa}</td><td>${l.ftm}-${l.fta}</td></tr>`).join('')}</tbody></table></div>`;
  };
  prepSheet(`${PrepCore.eventName(g[1])}${g[2] ? ` · ${g[2]}` : ''}`, `${P.teams[g[3]].n} ${g[5]}, ${P.teams[g[4]].n} ${g[6]}`, side(g[3], g[5], P.b[i][0]) + side(g[4], g[6], P.b[i][1]));
}

// His games with a box score on file: tournaments, playoffs and the latest week.
function prepGameLogHTML(p) {
  const games = (p.prepGames || []).slice().sort((a, b) => b.i - a.i), P = prepSnap();
  if (!P || !games.length) return '';
  const esc = portalEsc;
  return `<div class="profile-section summer-log"><h3 class="section-title-sm">High school: big games and latest results</h3>
    <div class="profile-stats-table-wrapper"><table class="profile-stats-table">
      <tr><th style="text-align:left">Game</th><th style="text-align:left">Opp</th><th>Result</th><th>MIN</th><th>PTS</th><th>REB</th><th>AST</th><th>STL</th><th>BLK</th><th>FG</th><th>3P</th></tr>
      ${games.map(g => `<tr class="summer-log-row" onclick="openPrepBox(${g.i})"><td style="text-align:left">${esc(PrepCore.eventName(g.ev))}${g.rd ? ` · ${esc(g.rd)}` : ''}</td><td style="text-align:left">${esc(g.opp)}</td><td>${g.res}</td><td>${g.l.min}</td><td>${g.l.pts}</td><td>${g.l.reb}</td><td>${g.l.ast}</td><td>${g.l.stl}</td><td>${g.l.blk}</td><td>${g.l.fgm}-${g.l.fga}</td><td>${g.l.threePm}-${g.l.threePa}</td></tr>`).join('')}
    </table></div></div>`;
}

// ---------- The high-school season (see rp/js/prep-core.js) ----------
//
// Played by the NCAA RP week by week, alongside the college season, and
// shown here: each league's season, the holiday tournaments, Chipotle
// Nationals and the awards. A player's season so far becomes his High
// School line on his profile, and his honors join his accolades.

const PrepUI = { tab: 'home', div: 'East', lead: 'ALL', cache: null };

// School logos: files in hslogos/, by school name. A school without one
// wears its league's; a school in no league has none.
// A "*" in a file name is the theme: that logo has a light and a dark one.
const HS_LOGOS = {
  'AZ Compass': 'az-compass', 'Montverde Academy': 'montverde', 'Link Academy': 'link-on-*', 'Spire Academy': 'spire',
  'La Lumiere': 'la-lumiere-on-*', 'CIA Bella Vista': 'bella-vista', 'Wasatch Academy': 'wasatch', 'Brewster Academy': 'brewster',
  'Long Island Lutheran': 'long-island-lutheran-on-*', 'Faith Family Academy': 'faith-family', 'Dream City Christian': 'dream-city',
  'Oak Hill Academy': 'oak-hill', 'Sunrise Christian': 'sunrise-christian-on-*', 'Iowa United Prep': 'iowa-united-on-*',
  'Tennessee Collegiate Academy': 'tennessee-collegiate', 'The St. James': 'st-james-on-*', 'Veritas Academy': 'veritas',
  'Utah Prep': 'utah-prep', 'Monarch Academy': 'monarch', "Master's Academy": 'masters',
  'Dynamic Prep': 'dynamic-prep-on-*', 'Calvary Christian': 'calvary-christian-on-*', 'Columbus': 'columbus', 'Southeastern Prep': 'southeastern-prep',
  'Moravian Prep': 'moravian-prep-on-*', 'Woodstock Academy': 'woodstock', 'Coronado': 'coronado-on-*',
  'Prolific Prep': 'prolific', 'Huntington Prep': 'huntington', 'DME Academy': 'dme-on-*', 'Hamilton Heights': 'hamilton-heights',
  'Winston-Salem Christian': 'winston-salem', 'Western Reserve Academy': 'western-reserve', 'Southern California Academy': 'socal',
  'Combine Academy': 'combine', 'West Oaks Academy': 'west-oaks', 'Mt. Zion Prep': 'mt-zion-on-*', 'Clinton Grace Christian': 'clinton-grace-on-*',
  'Briarcrest Christian': 'briarcrest',
  'St. Thomas More': 'st-thomas-more', 'Cushing Academy': 'cushing', 'Bridgton Academy': 'bridgton-on-*', 'Vermont Academy': 'vermont',
  'Worcester Academy': 'worcester', 'South Kent School': 'south-kent-on-*', 'Newman School': 'newman', 'New Hampton School': 'new-hampton',
  'DeMatha Catholic': 'dematha', 'Roselle Catholic': 'roselle-catholic-on-*', 'Roman Catholic': 'roman-catholic', 'Camden': 'camden',
  'Maple Grove High School': 'maple-grove', 'Maple Grove HS': 'maple-grove', 'Mount Vernon High School': 'mount-vernon', 'Mount Vernon HS': 'mount-vernon', 'Paul VI': 'paul-vi-on-*',
  'Gonzaga College HS': 'gonzaga-on-*', 'Archbishop Stepinac': 'stepinac', 'Imhotep Charter': 'imhotep',
  'St. Frances Academy': 'st-frances', 'Westtown School': 'westtown', 'Milton Academy': 'milton',
  'Duncanville': 'duncanville-on-*', 'IMG Academy': 'img', 'McEachern': 'mceachern', 'The Rock': 'the-rock',
  'St. Thomas Aquinas': 'st-thomas-aquinas', 'Legacy Early College': 'legacy-early-on-*', 'Brentwood Academy': 'brentwood', 'Newton': 'newton',
  'Wheeler': 'wheeler', 'Pebblebrook': 'pebblebrook',
  'Millard North': 'millard-north', 'Simeon': 'simeon', 'St. Vincent-St. Mary': 'st-vincent-st-mary',
  'Wisconsin Lutheran': 'wisconsin-lutheran-on-*', "St. Mary's Prep": 'st-marys-prep',
  'La Porte': 'la-porte', 'La Porte High School': 'la-porte', 'La Porte HS': 'la-porte',
  'Hillcrest Prep': 'hillcrest', 'Centennial': 'centennial-on-*', 'Torrey Pines': 'torrey-pines-on-*',
  'Sierra Canyon': 'sierra-canyon-on-*', 'Mater Dei': 'mater-dei', 'Harvard-Westlake': 'harvard-westlake-on-*',
  'Henderson': 'henderson', 'Henderson High School': 'henderson', 'Henderson HS': 'henderson',
  'Chandler': 'chandler-on-*', 'Chandler High School': 'chandler-on-*', 'Chandler HS': 'chandler-on-*',
  'Rainier Beach': 'rainier-beach', 'Chatsworth': 'chatsworth', 'Chatsworth High School': 'chatsworth',
  'Chatsworth HS': 'chatsworth', 'Notre Dame': 'notre-dame', 'Notre Dame High School': 'notre-dame',
  'Tualatin': 'tualatin', 'Grant': 'grant', 'Bishop Gorman': 'bishop-gorman-on-*',
  "O'Dea": 'odea', 'Smoky Hill': 'smoky-hill', 'Orem': 'orem',
  'Garfield': 'garfield-on-*'
};
const prepTheme = () => (document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark');
const PREP_CIRCUIT = { E: 'EYBLS', O: 'OTE', G: 'GRIND', N: 'NEPSAC' };
let prepBySchool = null;
function prepSchoolLeague(name) {
  if (!prepBySchool) {
    prepBySchool = new Map();
    ((typeof RecruitGen !== 'undefined' && RecruitGen.prepSchools()) || []).forEach(s => prepBySchool.set(s.name, PREP_CIRCUIT[s.circuit] || ''));
  }
  return prepBySchool.get(name) || '';
}
// lg: the league a team played that season in, when the caller knows it.
function prepLogo(name, lg) {
  const bare = String(name).replace(/ \([A-Z]{2}\)$/, '');
  if (HS_LOGOS[bare]) return `<img class="hs-logo" src="../hslogos/${HS_LOGOS[bare].replace('*', prepTheme())}.png" alt="" loading="lazy">`;
  const src = typeof Circuits !== 'undefined' ? Circuits.src(lg === 'IND' ? '' : lg || prepSchoolLeague(bare)) : '';
  return src ? `<img class="hs-logo" src="${src}" alt="" loading="lazy">` : '';
}

// The stats a season has leaders in. need: enough shots to count.
const PREP_STATS = [
  ['ppg', 'Points'], ['rpg', 'Rebounds'], ['apg', 'Assists'], ['spg', 'Steals'], ['bpg', 'Blocks'],
  ['fg', 'Field goal %', a => a.fga / a.gp >= 5], ['fg3', '3-point %', a => a.threePa / a.gp >= 2.5], ['ft', 'Free throw %', a => a.fta / a.gp >= 2.5],
  ['3pm', '3-pointers made'], ['ts', 'True shooting %', a => a.fga / a.gp >= 5], ['mpg', 'Minutes'], ['bpm', 'Box plus-minus']
];
function prepLeaders(D, k, lg) {
  const [, , need] = PREP_STATS.find(s => s[0] === k), { P } = D, games = P.teams.map((t, i) => D.records[i].w + D.records[i].l);
  const val = x => (k === '3pm' ? Math.round(x.a.threePm / x.a.gp * 10) / 10 : x.line[k]);
  return [...D.lines.values()].filter(x => x.i != null && x.a.gp >= games[x.i] * 0.5 && x.line.mpg >= 10 && P.who[x.id] && (!lg || lg === 'ALL' || P.teams[x.i].lg === lg) && (!need || need(x.a)))
    .map(x => ({ x, v: val(x) })).sort((a, b) => parseFloat(b.v) - parseFloat(a.v));
}

function prepSnap() {
  const official = Portal.universe && Portal.universe.prep;
  return Portal.localPrep && (usingSave() || !official) ? Portal.localPrep : official || Portal.localPrep || null;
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

// Every past season on file, by name and class, newest first: {year, line,
// team, honors}. A universe published before they were all kept has the one.
function prepPast(P) {
  const list = (P.past || []).slice();
  if (P.prev && P.prev.l && !list.some(x => x.year === P.prev.year)) {
    list.push({ year: P.prev.year, p: Object.entries(P.prev.l).filter(([id]) => P.who && P.who[id]).map(([id, l]) => [P.who[id][0], P.who[id][1], l]) });
  }
  const by = new Map();
  list.sort((a, b) => b.year - a.year).forEach(season => (season.p || []).forEach(([name, cls, l, honors]) => {
    const key = `${portalKey(name)}|${cls}`;
    const [team, gp, mpg, ppg, rpg, apg, spg, bpg, topg, fg, fg3, ft, gen] = l || [];
    if (!by.has(key)) by.set(key, []);
    by.get(key).push({ year: season.year, team, line: l ? { gp, mpg, ppg, rpg, apg, spg, bpg, topg, fg, fg3, ft, ...(gen ? { gen: true } : {}) } : null, honors: honors || [] });
  }));
  return by;
}

// Honors from seasons kept only as the league's winners by name.
function prepOldHonors(P) {
  const kept = new Set((P.past || []).filter(x => (x.p || []).some(row => row[3])).map(x => x.year));
  const by = new Map();
  (P.history || []).filter(h => !kept.has(h.year)).forEach(h => {
    const give = (name, text) => {
      const k = portalKey(name || '');
      if (!k) return;
      if (!by.has(k)) by.set(k, []);
      by.get(k).push({ year: h.year, text });
    };
    PrepCore.LEAGUES.forEach(l => {
      const a = h.awards && h.awards[l.key];
      if (!a) return;
      give(a.poy, `${l.short} Player of the Year`);
      give(a.dpoy, `${l.short} Defensive Player of the Year`);
      (a.first || []).forEach(n => give(n, `All-${l.short} First Team`));
      (a.second || []).forEach(n => give(n, `All-${l.short} Second Team`));
      (a.def || []).forEach(n => give(n, `${l.short} All-Defensive Team`));
      (a.honor || []).forEach(n => give(n, `${l.short} Academic Honor Roll`));
    });
    give(h.naismith, 'Naismith Player of the Year');
    (h.aa || []).forEach(n => give(n, 'First Team All-American'));
  });
  return by;
}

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
  const past = prepPast(P), old = prepOldHonors(P);
  const now = new Map();
  D.rec.forEach((r, id) => now.set(r, id));
  // This season's lines for those outside the simulated teams.
  const fill = new Map((P.fill || []).map(([name, cls, l]) => [`${portalKey(name)}|${cls}`, l]));
  let n = 0;
  recruits.forEach(r => {
    const c = Number(r.classYear), id = now.get(r);
    const seasons = (past.get(`${portalKey(r.name)}|${c}`) || []).filter(s => s.year !== P.year);
    // Honors count by the year they were won.
    seasons.forEach(s => s.honors.forEach(text => addHonor(r, text, s.year + 1)));
    (old.get(portalKey(r.name)) || []).forEach(h => { if (c > h.year && c <= h.year + 4) addHonor(r, h.text, h.year + 1); });
    if (id != null) (hon[id] || []).concat(mcd.has(id) ? ["McDonald's All-American"] : []).forEach(text => addHonor(r, text, P.year + 1));
    const x = id != null ? D.lines.get(id) : null;
    const rows = seasons.filter(s => s.line && s.line.gp).map(s => ({ label: prepSeason(s.year), team: s.team, line: summerTier(s.line, s.team) }));
    const playing = x && x.a.gp;
    const made = !playing && fill.get(`${portalKey(r.name)}|${c}`);
    if (!playing && !made && !rows.length) return;
    r.stats = r.stats || {};
    r.statsHistory = r.statsHistory || {};
    if (playing) {
      r.stats.hs = { ...summerTier(x.line, P.teams[x.i].n), sim: true, label: `${prepSeason(P.year)}${P.aw && P.aw.nat ? '' : ' (so far)'}` };
      n++;
    } else if (made) {
      const [team, gp, mpg, ppg, rpg, apg, spg, bpg, topg, fg, fg3, ft] = made;
      r.stats.hs = { ...summerTier({ gp, mpg, ppg, rpg, apg, spg, bpg, topg, fg, fg3, ft, gen: true }, team), sim: true, label: prepSeason(P.year) };
      n++;
    } else {
      // Nothing yet this season (or he's done with high school): his latest.
      const first = rows.shift();
      r.stats.hs = { ...first.line, sim: true, label: first.label };
      n++;
    }
    if (rows.length) r.statsHistory.hs = rows;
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
    return `<a class="prep-team" onclick="event.stopPropagation(); openPrepTeam(${i})">${prepLogo(P.teams[i].n, P.teams[i].lg)}${!bare && k <= 25 && P.g.length ? `<i>${k}</i>` : ''}${esc(P.teams[i].n)}</a>`;
  };
  const wl = i => `${D.records[i].w}-${D.records[i].l}`;
  const game = i => {
    const g = P.g[i], box = P.b[i];
    return `<li class="summer-game${box ? '' : ' prep-nobox'}" ${box ? `onclick="openPrepBox(${i})"` : ''}><span class="${g[5] > g[6] ? 'won' : ''}">${team(g[3])} <b>${g[5]}</b></span><span class="${g[6] > g[5] ? 'won' : ''}">${team(g[4])} <b>${g[6]}</b></span>${box ? '<small>Box score</small>' : ''}</li>`;
  };
  const line = id => { const x = D.lines.get(id); return x ? [['ppg', 'pts'], ['rpg', 'reb'], ['apg', 'ast']].map(([k, n]) => `${(parseFloat(x.line[k]) || 0).toFixed(1)} ${n}`).join(', ') : ''; };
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
  return `<div class="table-container"><table class="summer-table"><thead><tr><th></th><th style="text-align:left">Team</th>${ind ? '' : '<th>Lg</th>'}<th>All</th><th${ind ? '' : ' class="summer-pts"'}>+/-</th></tr></thead><tbody>
    ${rows.map((x, k) => { const d = x.pf - x.pa; return `<tr class="${cut && k === cut - 1 && k < rows.length - 1 ? 'cutline' : ''}"><td>${k + 1}</td><td style="text-align:left">${B.team(x.i)}</td>${ind ? '' : `<td>${x.lw}-${x.ll}</td>`}<td>${x.w}-${x.l}</td><td${ind ? '' : ' class="summer-pts"'}>${d > 0 ? '+' : ''}${d}</td></tr>`; }).join('')}</tbody></table></div>`;
}

function prepHome(D, B) {
  const { P } = D;
  const top = `<ol class="prep-poll">${D.order.slice(0, 25).map(i => `<li>${B.team(i, true)}<small>${B.wl(i)} · ${B.esc(PrepCore.leagueOf(P.teams[i].lg).short)}</small></li>`).join('')}</ol>`;
  const last = P.g.length ? P.g[P.g.length - 1][0] : -1;
  const best = B.gamesOf(g => g[0] === last).sort((a, b) => (D.natl.get(P.g[a][3]) + D.natl.get(P.g[a][4])) - (D.natl.get(P.g[b][3]) + D.natl.get(P.g[b][4]))).slice(0, 8);
  const up = (P.up || []).slice().sort((a, b) => (D.natl.get(a[0]) + D.natl.get(a[1])) - (D.natl.get(b[0]) + D.natl.get(b[1]))).slice(0, 5);
  return `<div class="summer-grid">
    ${B.card('National', P.g.length ? 'Top 25' : 'Preseason top 25', top)}
    ${B.card('National', 'Leaders', P.g.length ? `<ul class="prep-list">${PREP_STATS.map(([k, n]) => { const o = prepLeaders(D, k)[0]; return o ? `<li><small>${n}</small> ${B.who(o.x.id)}<small><b>${o.v}</b></small></li>` : ''; }).join('')}</ul><button type="button" class="prep-more" onclick="setPrepTab('leaders')">All leaders</button>` : '<p class="summer-note">The season tips off with the first week of the NCAA season.</p>')}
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
  const leaders = P.g.length ? `<div class="prep-leadgrid">${prepLeadBoards(D, B, lg, 5)}</div>` : '<p class="summer-note">No games yet.</p>';
  const recent = B.gamesOf(g => g[1] === lg).slice(-12).reverse();
  const mine = lg === 'IND' ? recent.filter(i => P.teams[P.g[i][3]].dv === PrepUI.div) : recent;
  const divs = lg === 'IND' ? `<div class="summer-tabs prep-divs">${PrepCore.DIVISIONS.map(d => `<button type="button" class="${d === PrepUI.div ? 'active' : ''}" onclick="setPrepDiv('${d}')">${d}</button>`).join('')}</div>` : '';
  const rows = PrepCore.standings(P, lg, lg === 'IND' ? PrepUI.div : null);
  return `${divs}<div class="summer-grid">
    ${B.card(l.name, lg === 'IND' ? `${PrepUI.div} independents` : 'Standings', prepStandings(D, B, rows, lg) + (l.field && l.field < rows.length ? `<p class="summer-note">The top ${l.field} make the ${B.esc(l.event)}.</p>` : ''))}
    ${l.field ? B.card(l.name, l.event, P.ev[`${lg}-T`] ? B.champ(`${lg}-T`) + B.rounds(`${lg}-T`) : '<p class="summer-note">Played after the regular season.</p>', true) : ''}
    ${B.card(l.name, 'Awards', prepAwardList(B, aw, l), true)}
    ${B.card(l.name, 'Leaders', leaders, true)}
    ${mine.length ? B.card(l.name, 'Recent results', `<ul class="summer-games">${mine.map(B.game).join('')}</ul>`, true) : ''}
  </div>`;
}

function prepLeadBoards(D, B, lg, n) {
  const row = ({ x, v }) => `<li>${B.who(x.id)} <small>${B.at(x.id)}</small><b>${v}</b></li>`;
  return PREP_STATS.map(([k, name]) => {
    const l = prepLeaders(D, k, lg);
    return `<div><h4 class="summer-subhead">${name}</h4><ol class="summer-leaders">${l.slice(0, n).map(row).join('')}</ol>${n > 5 && l.length > n ? `<details><summary>Top 25</summary><ol class="summer-leaders" start="${n + 1}">${l.slice(n, 25).map(row).join('')}</ol></details>` : ''}</div>`;
  }).join('');
}
function setPrepLead(k) { PrepUI.lead = k; renderPrep(); }
function prepLeadersTab(D, B) {
  const tabs = [['ALL', 'All']].concat(PrepCore.LEAGUES.map(l => [l.key, l.key === 'IND' ? 'Independents' : l.short]));
  return `<div class="summer-tabs prep-divs">${tabs.map(([k, n]) => `<button type="button" class="${k === PrepUI.lead ? 'active' : ''}" onclick="setPrepLead('${k}')">${B.esc(n)}</button>`).join('')}</div>
    ${D.P.g.length ? B.card('Leaders', 'Season leaders', `<p class="summer-note">Players in at least half their team's games. Percentages need a real number of attempts.</p><div class="prep-leadgrid">${prepLeadBoards(D, B, PrepUI.lead, 10)}</div>`, true) : '<p class="portal-empty">No games yet.</p>'}`;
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
  // One card for each winner, with the awards he took.
  const winners = [];
  if (N) T.forEach(([k, n]) => {
    if (!N[k]) return;
    let w = winners.find(x => x.id === N[k]);
    if (!w) winners.push(w = { id: N[k], won: [] });
    w.won.push(n);
  });
  winners.sort((a, b) => b.won.length - a.won.length);
  const poy = w => {
    const r = D.rec.get(w.id), x = D.lines.get(w.id);
    const stats = [['ppg', 'PPG'], ['rpg', 'RPG'], ['apg', 'APG'], ['fg', 'FG%']].map(([k, l]) => {
      const v = x ? parseFloat(x.line[k]) : NaN;
      return `<div><b>${isNaN(v) ? '–' : v.toFixed(1)}</b><small>${l}</small></div>`;
    }).join('');
    return `<article class="prep-poy">
      <img src="${r && r.pfp && r.pfp.trim() ? r.pfp : EMPTY_PFP}" alt="" loading="lazy" onerror="this.src='${EMPTY_PFP}';">
      <div class="prep-poy-who">${B.who(w.id)}<small>${B.at(w.id)}</small><small>${(P.who[w.id] || [])[2] || ''} · Class of ${(P.who[w.id] || [])[1] || ''}${(P.who[w.id] || [])[3] ? ` · No. ${P.who[w.id][3]}` : ''}</small>
        <div class="prep-poy-tags">${w.won.map(n => `<span>${n}</span>`).join('')}</div></div>
      <div class="award-stats">${stats}</div></article>`;
  };
  const nat = winners.length ? `<div class="prep-poys">${winners.map(poy).join('')}</div>` : '<p class="summer-note">Named after Chipotle Nationals.</p>';
  const aa = N ? `<div class="prep-aa">${N.aa.map((ids, i) => `<div><h4 class="summer-subhead">${['First', 'Second', 'Third'][i]} team</h4><ul class="prep-list">${ids.map(id => `<li>${B.who(id, true)}<small>${B.line(id)}</small></li>`).join('')}</ul></div>`).join('')}</div>`
    : '<p class="summer-note">Named after Chipotle Nationals.</p>';
  const mcd = P.mcd && P.mcd.length ? `<ul class="prep-list prep-two">${P.mcd.map(id => `<li>${B.who(id, true)}<small>${B.at(id)}</small></li>`).join('')}</ul>`
    : '<p class="summer-note">Twenty-four seniors, named in January. A player needs half his senior season, and two to a school is the rule. The season decides it.</p>';
  const hist = (P.history || []).slice().reverse();
  return `<div class="summer-grid">
    ${B.card('National', 'Players of the Year', nat, true)}${B.card('National', 'Naismith All-America teams', aa, true)}
    ${B.card(String(P.year + 1), "McDonald's All-Americans", mcd, true)}
    ${PrepCore.LEAGUES.map((l, i, all) => B.card(l.name, 'League awards', prepAwardList(B, P.aw && P.aw.lg[l.key], l), i === all.length - 1 && all.length % 2 === 1)).join('')}
    ${hist.length ? B.card('Past seasons', 'Champions', `<ul class="summer-history">${hist.map(h => `<li><b>${prepSeason(h.year)}</b>${B.esc(h.nationals)} won Nationals · Naismith: ${B.esc(h.naismith)}</li>`).join('')}</ul>`, true) : ''}
  </div>`;
}

function renderPrep() {
  const el = document.getElementById('prepContainer');
  if (!el) return;
  const D = prepData();
  if (!D) {
    el.innerHTML = `<p class="portal-empty">${Portal.ready && !Portal.ready.universe ? 'Loading the high school season…' : 'No high school season yet. It plays week by week alongside the NCAA RP: open your save there and sim a week to start it.'}</p><p class="prep-rp-row"><a class="query-btn prep-rp-btn" href="../rp/ncaa.html">NCAA RP &rarr;</a></p>`;
    return;
  }
  const { P } = D, B = prepBits(D);
  const tabs = [['home', 'National']].concat(PrepCore.LEAGUES.map(l => [l.key, l.key === 'IND' ? 'Independents' : l.short]), [['leaders', 'Leaders'], ['events', 'Tournaments'], ['nationals', 'Nationals'], ['awards', 'Awards']]);
  const t = PrepUI.tab;
  const body = t === 'home' ? prepHome(D, B) : t === 'leaders' ? prepLeadersTab(D, B) : t === 'events' ? prepEvents(D, B) : t === 'nationals' ? prepNationals(D, B) : t === 'awards' ? prepAwards(D, B) : prepLeague(D, B, t);
  el.innerHTML = `<div class="portal-summary"><b>${prepSeason(P.year)} high school season</b><span>${P.next ? `Next: ${B.esc(P.next)}. Plays along with the NCAA RP.` : 'The season is over.'}</span><a class="query-btn prep-rp-btn" href="../rp/ncaa.html">NCAA RP &rarr;</a></div>
    <div class="summer-tabs">${tabs.map(([k, n]) => `<button type="button" class="${k === t ? 'active' : ''}" onclick="setPrepTab('${k}')">${B.esc(n)}</button>`).join('')}</div>${body}`;
}

// ---------- sheets over the page ----------
function closePrepSheet() { const el = document.getElementById('prepSheet'); if (el) el.remove(); }
function prepSheet(kick, title, body, logo) {
  closePrepSheet();
  const el = document.createElement('div');
  el.className = 'summer-sheet';
  el.id = 'prepSheet';
  el.innerHTML = `<div class="summer-sheet-card" role="dialog" aria-modal="true"><div class="summer-sheet-top"><div><span class="summer-kicker">${portalEsc(kick)}</span><h3>${logo ? prepLogo(logo) : ''}${portalEsc(title)}</h3></div><button type="button" class="summer-close" onclick="closePrepSheet()" aria-label="Close">×</button></div>${body}</div>`;
  el.addEventListener('click', e => { if (e.target === el) closePrepSheet(); });
  document.body.appendChild(el);
}

function openPrepTeam(i) {
  const D = prepData();
  if (!D) return;
  const { P } = D, B = prepBits(D), t = P.teams[i];
  const ppg = x => (x.x ? parseFloat(x.x.line.ppg) || 0 : -1);
  const roster = t.r.map(id => ({ id, x: D.lines.get(id) })).sort((a, b) => ppg(b) - ppg(a) || ((P.who[a.id] || [])[3] || 999) - ((P.who[b.id] || [])[3] || 999));
  const head = ['Player', 'GP', 'MIN', 'PTS', 'REB', 'AST', 'STL', 'BLK', 'TO', 'FG%', '3P%', 'FT%']
    .map((h, k) => `<th${k ? '' : ' style="text-align:left"'}${h === 'PTS' ? ' aria-sort="descending"' : ''}><button type="button" class="th-sort" onclick="sortPrepRoster(this.parentNode)">${h}</button></th>`).join('');
  const games = B.gamesOf(g => g[3] === i || g[4] === i).reverse();
  prepSheet(`${PrepCore.leagueOf(t.lg).name} · ${t.st}`, `${t.n} ${B.wl(i)}`, `
    <p class="summer-note">No. ${D.natl.get(i)} nationally</p>
    <div class="table-container"><table class="summer-box prep-roster"><thead><tr>${head}</tr></thead><tbody>
    ${roster.map(({ id, x }) => `<tr><td style="text-align:left">${B.who(id, true)}</td>${x ? `<td>${x.line.gp}</td><td>${x.line.mpg}</td><td><b>${x.line.ppg}</b></td><td>${x.line.rpg}</td><td>${x.line.apg}</td><td>${x.line.spg}</td><td>${x.line.bpg}</td><td>${x.line.topg}</td><td>${x.line.fg}</td><td>${x.line.fg3}</td><td>${x.line.ft}</td>` : '<td>0</td>' + '<td>-</td>'.repeat(10)}</tr>`).join('')}</tbody></table></div>
    <h4 class="summer-subhead">Results</h4><ul class="summer-games">${games.map(B.game).join('') || '<li class="summer-note">No games yet.</li>'}</ul>`, t.n);
}

// Tap a column to sort the roster by it; again to flip it.
function sortPrepRoster(th) {
  const table = th.closest('table'), k = th.cellIndex, was = th.getAttribute('aria-sort');
  const dir = was === 'descending' ? 'ascending' : was === 'ascending' ? 'descending' : k ? 'descending' : 'ascending';
  const val = tr => {
    const c = tr.cells[k];
    if (!k) return (c.querySelector('a') || c).textContent.trim();
    const v = parseFloat(c.textContent);
    return isNaN(v) ? -1 : v;
  };
  const body = table.tBodies[0];
  [...body.rows].sort((a, b) => {
    const x = val(a), y = val(b), d = k ? x - y : String(x).localeCompare(String(y));
    return dir === 'ascending' ? d : -d;
  }).forEach(tr => body.appendChild(tr));
  table.querySelectorAll('th').forEach(h => h.removeAttribute('aria-sort'));
  th.setAttribute('aria-sort', dir);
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

// Where he's played, freshman year on, up to this season. The school on his
// profile is the one he'll finish at.
function prepPathHTML(p) {
  const D = prepData(), c = Number(p.classYear);
  if (!D || !c || !p.hs || p.hs === 'N/A') return '';
  const { P } = D, steps = PrepCore.path({ name: p.name, cls: c, hs: p.hs, state: p.state, hometown: p.hometown });
  if (P.year < c - 4) return '';
  const id = [...D.rec.entries()].find(([, r]) => r === p), now = id ? P.teams.find(t => t.r.includes(id[0])) : null;
  const runs = [];
  steps.forEach((s, i) => {
    const y = c - 4 + i;
    if (y > P.year) return;
    const n = y === P.year && now ? now.n : s ? s.name : 'Overseas';
    if (runs.length && runs[runs.length - 1].n === n) runs[runs.length - 1].b = y + 1; else runs.push({ n, a: y, b: y + 1 });
  });
  if (runs.length === 1 && runs[0].n === p.hs) return '';
  return `<div class="prep-path"><span>School path</span>${runs.map(r => `<span>${r.n === 'Overseas' ? '' : prepLogo(r.n)}${portalEsc(r.n)} <small>${r.a}-${String(r.b % 100).padStart(2, '0')}</small></span>`).join('')}${runs[runs.length - 1].n !== p.hs ? `<span><small>Senior year:</small> ${portalEsc(p.hs)}</span>` : ''}</div>`;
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

// ============================================================
// How the season looks, a day at a time: the week on Home, the day
// strip, a team page's heading and overview, the stat finder, the live
// award races and this season's history. Everything here only draws;
// the rules are in engine.js, which this adds to.
// ============================================================
Object.assign(window.SimEngine, {

  // ---------- days ----------

  dayName(t) { return CalendarCore.long(t).slice(0, 3); },
  // The days around the next one: this week's, or in March every day of the
  // current tournament stage with a game on it.
  stageDays() {
    const s = this.state;
    if (!s.teams.length || typeof CalendarCore === 'undefined') return [];
    if (!s.regularSeasonDone) { const w = this.upcomingWeek() || s.week; return w ? this.weekDayList(w) : []; }
    const DAY = CalendarCore.DAY;
    if (!s.confChampsDone) { const end = CalendarCore.confDate(s.year, 0); return [4, 3, 2, 1, 0].map(k => end - k * DAY); }
    const r = s.ncaaTournament ? Math.min(5, s.ncaaDone ? 5 : s.ncaaTournament.rounds.length) : 0;
    const pair = r < 2 ? [[-1, 0], [0, 0], [0, 4], [1, 0], [1, 2]] : r < 4 ? [[2, 0], [2, 4], [3, 0], [3, 2]] : [[4, 0], [5, 0]];
    return pair.map(([round, i]) => this.ncaaDay(round, i));
  },
  // A strip of days. Played ones open their scores; one still to come
  // simulates through to the end of it.
  dayStrip(days, opts = {}) {
    const next = this.nextSimDay();
    return `<div class="day-strip" role="group" aria-label="Days">${days.map(t => {
      const past = next == null || t < next;
      const on = opts.active != null ? t === opts.active : t === next;
      const act = opts.click ? opts.click(t) : past ? `SimEngine.viewDay(${t})` : `SimEngine.simThrough(${t})`;
      const tip = opts.click ? CalendarCore.long(t) : past ? `Scores for ${CalendarCore.long(t)}` : `Simulate through ${CalendarCore.long(t)}`;
      return `<button type="button" class="${on ? 'on' : ''}${past ? ' past' : ''}" onclick="${act}" title="${tip}" aria-label="${tip}"${on ? ' aria-current="date"' : ''}><small>${this.dayName(t)}</small><b>${CalendarCore.short(t).replace(/^\w+ /, '')}</b></button>`;
    }).join('')}</div>`;
  },
  viewDay(t) {
    const s = this.state;
    if (s.regularSeasonDone) { UIController.activateTab('postseasonTab'); return; }
    this._scheduleJump = this.upcomingWeek() || s.week;
    this._scheduleDayJump = t;
    UIController.activateTab('scheduleTab');
  },

  // ---------- Home: the week, day by day ----------

  renderDashWeek() {
    const el = document.getElementById('dashWeek');
    if (!el) return;
    const s = this.state;
    if (!s.teams.length || s.ncaaDone || typeof CalendarCore === 'undefined') { el.innerHTML = ''; return; }
    const next = this.nextSimDay(), days = this.stageDays();
    const skip = `<button type="button" class="day-skip" onclick="document.getElementById('appMenuBtn').click();event.stopPropagation()">Skip ahead…</button>`;
    let html = `<div class="day-bar"><div class="day-month">${next ? CalendarCore.long(next).replace(/^\w+, (\w+).*/, '$1') : ''}</div>${this.dayStrip(days)}${skip}</div>`;
    const title = s.confChampsDone ? 'The tournament, day by day' : s.regularSeasonDone ? 'Conference tournaments' : 'Your week, day by day';
    const where = s.regularSeasonDone ? this.nextUpText() : `Week ${this.upcomingWeek()} of ${s.confEnd || 19}`;
    html += `<div class="section-head"><div><h2 class="section-title">${title}</h2><p class="section-sub">${where}</p></div></div>`;
    const body = s.confChampsDone ? this.ncaaDayRows(days) : s.regularSeasonDone ? this.confDayRows(days) : this.weekDayRows(days);
    el.innerHTML = `${html}<ol class="day-line">${body}</ol>`;
  },
  dayRow(t, inner, note = '') {
    const next = this.nextSimDay(), now = t === next, past = next == null || t < next;
    return `<li class="${now ? 'now' : past ? 'past' : ''}"><div class="dl-day"><b>${this.dayName(t)}</b><small>${CalendarCore.short(t)}</small></div>
      <div class="dl-body">${inner}${note ? `<p class="dl-note">${note}</p>` : ''}</div></li>`;
  },
  weekDayRows(days) {
    const w = this.upcomingWeek();
    const rk = sc => this.pollRankOf(this.findTeam(sc)) || 99;
    const weight = g => { const a = rk(g.home), b = rk(g.away); return Math.min(a, b) + Math.max(a, b) * 0.6; };
    const all = this.orderedWeekGames(w);
    const by = new Map(days.map(t => [t, []]));
    all.forEach(g => { const t = this.gameTime(this.refOf(g)); if (by.has(t)) by.get(t).push(g); });
    // The best game still to come in the week gets the big banner.
    const big = all.filter(g => !g.played && rk(g.home) < 99 && rk(g.away) < 99).sort((a, b) => weight(a) - weight(b))[0] || null;
    return days.map(t => {
      const games = by.get(t);
      if (!games.length) return '';
      const top = games.filter(g => g !== big && Math.min(rk(g.home), rk(g.away)) < 99).sort((a, b) => weight(a) - weight(b)).slice(0, 3);
      const done = games.filter(g => g.played).length;
      const head = games.includes(big) ? this.bigGameBanner(big) : '';
      const rest = games.length - top.length - (head ? 1 : 0);
      const note = done === games.length ? `<button type="button" class="dl-link" onclick="SimEngine.viewDay(${t})">All ${games.length} scores</button>`
        : `<button type="button" class="dl-link" onclick="SimEngine.viewDay(${t})">${rest > 0 ? `${top.length || head ? `${rest} more game${rest === 1 ? '' : 's'}` : `${games.length} games, none ranked`}` : 'See the day'}</button>`;
      return this.dayRow(t, `${head}${top.length ? `<div class="dl-games">${top.map(g => this.dayGame(g)).join('')}</div>` : ''}`, note);
    }).join('');
  },
  dayGame(g) {
    const ref = this.refOf(g), played = g.played && g.result;
    const hw = played && g.result.homeScore > g.result.awayScore;
    const side = (sc, score, won) => `<span class="dg-team${played ? (won ? ' win' : ' loss') : ''}" onclick="event.stopPropagation();SimEngine.goToTeamPage('${this.jsArg(sc)}')"><img src="${this.getTeamLogo(sc)}" alt="">${this.rankTag(sc)}<span>${this.esc(sc)}</span>${played ? `<b>${score}</b>` : `<small>${this.recOf(sc)}</small>`}</span>`;
    const foot = played ? `<button type="button" class="dl-link" onclick="${this.openGameJs(g.home, g.away, g.week, ref.phase)}">Box score</button>`
      : `<span>${this.tipLabel(ref).split(' · ')[1]}</span>${this.watchListBtn(g.home, g.away, g.week, ref.phase)}<button type="button" class="watch-btn sm" onclick="${this.watchGameJs(g.home, g.away, g.week, ref.phase)}">&#9654; Watch</button>`;
    return `<div class="dg">${side(g.away, played ? g.result.awayScore : '', played && !hw)}${side(g.home, played ? g.result.homeScore : '', hw)}<div class="dg-foot">${foot}</div></div>`;
  },
  recOf(sc) { const t = this.findTeam(sc); return t && t.simData ? `${t.simData.wins}-${t.simData.losses}` : ''; },
  bigGameBanner(g) {
    const ref = this.refOf(g);
    const side = sc => `<button type="button" class="bg-side" data-school="${this.esc(sc)}" onclick="SimEngine.goToTeamPage('${this.jsArg(sc)}')"><i><img src="${this.getTeamLogo(sc)}" alt="" onload="SimEngine.paintSide(this)"></i><span><b>${this.esc(sc)}</b><small>#${this.pollRankOf(this.findTeam(sc))} · ${this.recOf(sc)}</small></span></button>`;
    return `<div class="big-game"><div class="bg-top"><span>Game of the week</span><small>${this.tipLabel(ref)}</small>${this.watchListBtn(g.home, g.away, g.week, ref.phase)}<button type="button" class="watch-btn sm" onclick="${this.watchGameJs(g.home, g.away, g.week, ref.phase)}">&#9654; Watch</button></div><div class="bg-sides">${side(g.away)}${side(g.home)}</div></div>`;
  },
  // A banner side takes the main colour of the school's own logo.
  paintSide(img) {
    try {
      const c = document.createElement('canvas'); c.width = c.height = 40;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0, 40, 40);
      const d = x.getImageData(0, 0, 40, 40).data, n = {};
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 200) continue;
        const [r, g, b] = [d[i], d[i + 1], d[i + 2]], hi = Math.max(r, g, b), lo = Math.min(r, g, b);
        if (lo > 215) continue;
        const k = `${r >> 4},${g >> 4},${b >> 4}`, e = n[k] || (n[k] = [0, 0, 0, 0]);
        // Colour counts for more than black or grey.
        const w = hi - lo > 40 ? 3 : 1;
        e[0] += w; e[1] += r * w; e[2] += g * w; e[3] += b * w;
      }
      const best = Object.values(n).sort((a, b) => b[0] - a[0])[0];
      if (!best) return;
      const rgb = [1, 2, 3].map(i => best[i] / best[0]);
      const lum = 0.2126 * (rgb[0] / 255) ** 2.2 + 0.7152 * (rgb[1] / 255) ** 2.2 + 0.0722 * (rgb[2] / 255) ** 2.2;
      const el = img.closest('.bg-side');
      el.style.background = `rgb(${rgb.map(Math.round).join(',')})`;
      el.style.color = lum > 0.2 ? '#101218' : '#ffffff';
    } catch (e) { /* the plain dark side stays */ }
  },
  ncaaDayRows(days) {
    const s = this.state, t = s.ncaaTournament, by = new Map(days.map(d => [d, []]));
    if (t) {
      t.playIn.forEach(g => { const d = this.ncaaDay(-1, 0); if (by.has(d)) by.get(d).push({ g, label: 'First Four' }); });
      t.rounds.concat(t.today ? [t.today.games] : []).forEach((games, r) => games.forEach((g, i) => { const d = this.ncaaDay(r, i); if (g && by.has(d)) by.get(d).push({ g, label: this.NCAA_ROUND_NAMES[r] }); }));
    }
    this.upcomingNcaaGames().forEach(u => { if (by.has(u.at)) by.get(u.at).push({ u, label: u.label.split(' · ')[0] }); });
    const seeds = s.ncaaSelection ? this.selectionSeeds(s.ncaaSelection) : {}, sd = sc => (seeds[sc] || {}).seed || '';
    const line = (sc, score, won, played) => `<span class="dg-team${played ? (won ? ' win' : ' loss') : ''}" onclick="event.stopPropagation();SimEngine.goToTeamPage('${this.jsArg(sc)}')"><img src="${this.getTeamLogo(sc)}" alt=""><i class="rank-tag">${sd(sc)}</i><span>${this.esc(sc)}</span>${played ? `<b>${score}</b>` : ''}</span>`;
    return days.map(d => {
      const list = by.get(d);
      if (!list.length) return this.dayRow(d, '<p class="dl-none">Matchups to come</p>');
      const cards = list.slice(0, 8).map(x => {
        if (x.g) {
          const g = x.g, aw = g.winner.school === g.teamA.school;
          return `<div class="dg">${line(g.teamA.school, g.result.homeScore, aw, true)}${line(g.teamB.school, g.result.awayScore, !aw, true)}<div class="dg-foot"><button type="button" class="dl-link" onclick="${this.openGameJs(g.teamA.school, g.teamB.school, s.week, 'ncaa')}">Box score</button></div></div>`;
        }
        const u = x.u;
        return `<div class="dg">${line(u.home)}${line(u.away)}<div class="dg-foot"><span>${this.tipLabel({ ...u }).split(' · ')[1]}</span>${this.watchListBtn(u.home, u.away, u.week, 'ncaa')}<button type="button" class="watch-btn sm" onclick="${this.watchGameJs(u.home, u.away, u.week, 'ncaa')}">&#9654; Watch</button></div></div>`;
      }).join('');
      return this.dayRow(d, `<p class="dl-round">${list[0].label}</p><div class="dl-games">${cards}</div>`, list.length > 8 ? `<button type="button" class="dl-link" onclick="UIController.activateTab('postseasonTab')">All ${list.length} games in the bracket</button>` : '');
    }).join('');
  },
  confDayRows(days) {
    const s = this.state, end = CalendarCore.confDate(s.year, 0);
    return days.map(d => {
      const k = Math.round((end - d) / CalendarCore.DAY);
      const games = [];
      Object.entries(s.confTournaments || {}).forEach(([conf, b]) => {
        const round = k === b.totalRounds ? b.playIn : b.rounds[b.totalRounds - 1 - k];
        (round || []).forEach(g => games.push({ conf, g }));
      });
      const name = ['Championship games', 'Semifinals', 'Quarterfinals', 'Second round', 'First round'][k];
      if (!games.length) return k === 4 && s.confTourneyStep ? '' : this.dayRow(d, `<p class="dl-none">${name}</p>`);
      const score = x => (this.pollRankOf(this.findTeam(x.g.teamA.school)) || 60) + (this.pollRankOf(this.findTeam(x.g.teamB.school)) || 60) + (this.isHighMajor(x.conf) ? 0 : 50);
      const top = games.sort((a, b) => score(a) - score(b)).slice(0, 4);
      const line = (t, pts, won) => `<span class="dg-team ${won ? 'win' : 'loss'}" onclick="SimEngine.goToTeamPage('${this.jsArg(t.school)}')"><img src="${this.getTeamLogo(t.school)}" alt="">${this.rankTag(t.school)}<span>${this.esc(t.school)}</span><b>${pts}</b></span>`;
      return this.dayRow(d, `<p class="dl-round">${name}</p><div class="dl-games">${top.map(({ conf, g }) => { const aw = g.winner.school === g.teamA.school; return `<div class="dg">${line(g.teamA, g.result.homeScore, aw)}${line(g.teamB, g.result.awayScore, !aw)}<div class="dg-foot"><span>${this.esc(conf)}</span></div></div>`; }).join('')}</div>`,
        `<button type="button" class="dl-link" onclick="UIController.activateTab('postseasonTab')">All ${games.length} games</button>`);
    }).join('');
  },

  // The poll as a short list beside the week (the full wall is on Standings).
  renderPollList() {
    const week = this.pollWeek();
    return `<ol class="poll-short">${this.getCurrentTop25().slice(0, 10).map((t, i) => {
      const rank = i + 1, prev = t.prevApRank;
      const move = week === 0 ? '' : !prev ? '<em class="new">NEW</em>' : prev > rank ? `<em class="up">▲${prev - rank}</em>` : prev < rank ? `<em class="down">▼${rank - prev}</em>` : '';
      return `<li><button type="button" onclick="SimEngine.goToTeamPage('${this.jsArg(t.school)}')"><i>${rank}</i><img src="${this.getTeamLogo(t.school)}" alt=""><span>${this.esc(t.school)}</span>${move}<b>${this.recOf(t.school)}</b></button></li>`;
    }).join('')}</ol>`;
  },

  // ---------- Team pages ----------

  teamTabs(team) {
    const view = this.state.teamPageView || 'team';
    const tabs = [['team', 'Overview'], ['stats', 'Stats'], ['gamelog', 'Game log'], ['history', 'Team History']];
    return `<div class="sub-tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" aria-selected="${k === view}" class="${k === view ? 'on' : ''}" onclick="SimEngine.setTeamPageView('${k}')">${l}</button>`).join('')}</div>`;
  },
  // The rest of the conference, a tap away.
  confStrip(team) {
    const list = this.state.teams.filter(t => t.conference === team.conference).sort((a, b) => a.school.localeCompare(b.school));
    return `<div class="conf-strip"><button type="button" class="cs-all" onclick="SimEngine.backToTeamIndex()">All teams</button>
      <div class="cs-logos">${list.map(t => `<button type="button" class="${t === team ? 'on' : ''}" title="${this.esc(t.school)}" aria-label="${this.esc(t.school)}" onclick="SimEngine.setTeamPageSelection('${this.jsArg(t.school)}')"><img src="${this.getTeamLogo(t.school)}" alt=""></button>`).join('')}</div>${this.teamFinderHtml()}</div>`;
  },
  teamHero(team, sub) {
    const d = team.simData, r = this.pollRankOf(team), s = this.state;
    const stat = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`;
    return `<div class="hero-band"><span class="hero-logo"><img src="${this.getTeamLogo(team.school)}" alt=""></span>
      <div class="hero-id"><h2 class="ref-title"><span>${s.year}-${String(s.year + 1).slice(2)}</span> ${this.esc(team.school)}</h2><p>${sub}</p></div>
      <div class="hero-stats">${stat(`${d.wins}-${d.losses}`, 'Record')}${stat(`${d.confWins}-${d.confLosses}`, 'Conf')}${stat(r ? `#${r}` : '—', 'AP poll')}${team.preseasonRank ? stat(`#${team.preseasonRank}`, 'Preseason') : ''}</div></div>`;
  },
  // What the team has coming: results, the schedule, who carries the scoring,
  // its recruits and its draft prospects.
  teamOverview(team) {
    const s = this.state;
    const logs = (team.roster || []).map(p => p.gameLog || []).sort((x, y) => y.length - x.length)[0] || [];
    const played = logs.map(l => ({ l, ref: this.gameRefFromLog(team.school, l) })).map(x => ({ ...x, at: this.tipStamp(x.ref) })).sort((a, b) => b.at - a.at).slice(0, 6);
    const ahead = (s.schedule || []).filter(g => !g.played && (g.home === team.school || g.away === team.school)).map(g => ({ g, at: this.tipStamp(this.refOf(g)) })).sort((a, b) => a.at - b.at).slice(0, 6);
    const opp = sc => `<img src="${this.getTeamLogo(sc)}" alt="">`;
    const results = played.map(({ l, ref }) => `<li class="game-row" onclick="${this.openGameJs(ref.home, ref.away, ref.week, ref.phase)}">${opp(l.opponent)}<span>${l.isHome ? 'vs' : 'at'} ${this.esc(l.opponent)}</span><b class="${l.won ? 'win-text' : 'loss-text'}">${l.won ? 'W' : 'L'} ${l.teamScore}-${l.oppScore}</b></li>`).join('');
    const coming = ahead.map(({ g }) => { const home = g.home === team.school, o = home ? g.away : g.home; return `<li class="game-row" onclick="SimEngine.setTeamPageSelection('${this.jsArg(o)}')">${opp(o)}<span>${home ? 'vs' : 'at'} ${this.rankTag(o)}${this.esc(o)}</span><b>${this.gameDate(this.refOf(g))}</b></li>`; }).join('');
    const scorers = (team.roster || []).filter(p => parseFloat(p.stats && p.stats.ppg) > 0).sort((a, b) => b.stats.ppg - a.stats.ppg).slice(0, 7);
    const max = scorers.length ? parseFloat(scorers[0].stats.ppg) : 1;
    const bars = scorers.map(p => `<li><span class="clickable-player" onclick="SimEngine.openPlayerModal('${this.jsArg(p.id)}')">${this.esc(p.name)}</span><b>${p.stats.ppg}</b><i><u style="width:${Math.round(parseFloat(p.stats.ppg) / max * 100)}%"></u></i></li>`).join('');
    const inc = (s.allRecruits || []).filter(r => !r.fromOthers && Number(r.recClassYear) === s.year + 1 && HSCore.committedTo(r) === team.school).sort((a, b) => (Number(a.rsci) || 999) - (Number(b.rsci) || 999)).slice(0, 6);
    const pros = this.draftBoardCache().players.map((p, i) => ({ p, i: i + 1 })).filter(x => x.p.school === team.school && x.i <= 60).slice(0, 5);
    const col = (t, list, none, extra = '') => `<section><div class="section-head"><h3 class="section-title">${t}</h3>${extra}</div>${list ? `<ul class="line-list">${list}</ul>` : `<p class="sub-text-sm">${none}</p>`}</section>`;
    return `<div class="col-3">${col('Results', results, 'No games yet.')}${col('Coming up', coming, 'Nothing left on the schedule.')}
        <section><div class="section-head"><h3 class="section-title">Where the scoring comes from</h3></div>${bars ? `<ul class="bar-list">${bars}</ul>` : '<p class="sub-text-sm">After the first game.</p>'}</section></div>
      <div class="col-2">${col(`Incoming class of ${s.year + 1}`, inc.map(r => `<li><em>${r.rsci ? '#' + Math.round(r.rsci) : '—'}</em><span>${this.esc(r.name)} <small>${this.esc(r.pos || '')} · ${'★'.repeat(Math.min(5, Number(r.stars) || 0))}</small></span></li>`).join(''), 'No commitments yet.', '<a class="pf-link" href="../recruiting/">Recruiting &nearr;</a>')}
        ${col('Draft prospects', pros.map(x => `<li class="game-row" onclick="SimEngine.openPlayerModal('${this.jsArg(x.p.id)}')"><em>#${x.i}</em><span>${this.esc(x.p.name)} <small>${this.esc(x.p.pos || '')} · ${this.esc(x.p.class || '')}</small></span></li>`).join(''), 'None on the big board.', '<a class="pf-link" href="./draft.html">Draft RP &nearr;</a>')}</div>`;
  },
  teamTiles(team, st, rk) {
    const n = this.state.teams.length;
    const tile = (l, v, sub) => `<div><span>${l}</span><b>${v}</b><small>${sub}</small></div>`;
    const r = k => (rk[k] ? `${this.ordinal(rk[k])} of ${n}` : '&nbsp;');
    if (!st.gp) return '';
    return `<div class="stat-tiles">${tile('Points', st.ppg, r('ppg'))}${tile('Allowed', st.oppPpg, r('oppPpg'))}${tile('Margin', `${parseFloat(st.diff) > 0 ? '+' : ''}${st.diff}`, r('diff'))}${tile('Offense', st.ortg, r('ortg'))}${tile('Defense', st.drtg, r('drtg'))}${team.sosRank ? tile('Schedule', `#${team.sosRank}`, 'strength') : ''}</div>`;
  },

  // ---------- The stat finder ----------
  //
  // Filters that stack on the stats table: a class, a minimum of games, and
  // any number of "stat is at least / at most" rules. A set can be saved by
  // name (in this browser) and the table exported as a CSV file.
  FINDER_STATS: [['ppg', 'PPG'], ['rpg', 'RPG'], ['apg', 'APG'], ['stl', 'SPG'], ['blk', 'BPG'], ['tov', 'TPG'], ['mpg', 'MPG'], ['fgPct', 'FG%'], ['threePPct', '3P%'], ['threePa', '3PA'], ['ftPct', 'FT%'],
    ['tsPct', 'TS%'], ['eFgPct', 'eFG%'], ['usg', 'USG%'], ['bpm', 'BPM'], ['obpm', 'OBPM'], ['dbpm', 'DBPM'], ['ortg', 'ORtg'], ['drtg', 'DRtg'], ['trbPct', 'TRB%'], ['astPct', 'AST%'], ['blkPct', 'BLK%']],
  FINDER_PRESETS: [
    { name: 'Best freshmen', cls: 'FR', sort: 'ppg', rules: [] },
    { name: '40% from three', sort: 'threePPct', rules: [['threePPct', '>=', 40], ['threePa', '>=', 4]] },
    { name: 'High-usage guards', pos: 'G', sort: 'usg', rules: [['usg', '>=', 27]] },
    { name: 'Rim protectors', sort: 'blk', rules: [['blk', '>=', 2]] }
  ],
  finder() { return this._finder || (this._finder = { cls: 'ALL', gp: 0, rules: [], name: '' }); },
  // Percentages are kept as ".405"; rules are written the way people say them.
  finderValue(p, k) {
    const raw = p.stats ? p.stats[k] : null, v = parseFloat(String(raw == null ? '' : raw).replace('%', ''));
    if (isNaN(v)) return NaN;
    return ['fgPct', 'threePPct', 'ftPct', 'tsPct', 'eFgPct'].includes(k) ? v * 100 : v;
  },
  finderHit(p) {
    const f = this.finder();
    if (f.cls !== 'ALL' && (this.normalizeClassStanding(p.class) || p.class) !== f.cls) return false;
    if (f.gp && (parseFloat(p.stats && p.stats.gp) || 0) < f.gp) return false;
    return f.rules.every(([k, op, n]) => { const v = this.finderValue(p, k); return !isNaN(v) && (op === '>=' ? v >= n : v <= n); });
  },
  savedFinders() { try { return JSON.parse(localStorage.getItem('btr-rp-finders') || '[]'); } catch (e) { return []; } },
  renderFinder() {
    const el = document.getElementById('statsFinder');
    if (!el) return;
    const f = this.finder(), lab = k => (this.FINDER_STATS.find(x => x[0] === k) || [k, k])[1];
    const presets = this.FINDER_PRESETS.concat(this.savedFinders());
    el.innerHTML = `<div class="finder-rules">
        <button type="button" class="finder-btn" onclick="SimEngine.openRule()">+ Add a rule</button>
        ${f.cls !== 'ALL' ? `<button type="button" class="finder-chip" onclick="SimEngine.setFinder('cls','ALL')">Class is ${f.cls} ✕</button>` : ''}
        ${f.gp ? `<button type="button" class="finder-chip" onclick="SimEngine.setFinder('gp',0)">GP ≥ ${f.gp} ✕</button>` : ''}
        ${f.rules.map((r, i) => `<button type="button" class="finder-chip" onclick="SimEngine.dropRule(${i})" aria-label="Remove rule">${lab(r[0])} ${r[1] === '>=' ? '≥' : '≤'} ${r[2]} ✕</button>`).join('')}
        <span class="finder-side"><button type="button" class="finder-btn" onclick="SimEngine.resetFinder()">Reset</button><button type="button" class="finder-btn" onclick="SimEngine.saveFinder()">Save search</button><button type="button" class="finder-btn" onclick="SimEngine.exportStats()">Export</button></span></div>
      ${this._ruleOpen ? `<form class="finder-form" onsubmit="event.preventDefault();SimEngine.addRule(this)"><select name="k" class="filter-select" aria-label="Stat">${this.FINDER_STATS.map(x => `<option value="${x[0]}">${x[1]}</option>`).join('')}</select>
        <select name="op" class="filter-select" aria-label="Comparison"><option value=">=">at least</option><option value="<=">at most</option></select>
        <input name="n" type="number" step="any" class="filter-select" placeholder="Number" aria-label="Number" required><button type="submit" class="finder-btn">Add</button></form>` : ''}
      <div class="finder-saved"><b>Saved searches</b>${presets.map((p, i) => `<button type="button" class="${f.name === p.name ? 'on' : ''}" onclick="SimEngine.loadFinder(${i})">${this.esc(p.name)}</button>`).join('')}${this.savedFinders().some(p => p.name === f.name) ? '<button type="button" class="finder-del" onclick="SimEngine.deleteFinder()">Delete this search</button>' : ''}</div>`;
    const cls = document.getElementById('statsClassFilter'), gp = document.getElementById('statsGpFilter');
    if (cls) cls.value = f.cls;
    if (gp) gp.value = String(f.gp);
  },
  refreshFinder() { this.renderFinder(); this.sortAndRenderStatsTable(); },
  setFinder(k, v) { const f = this.finder(); f[k] = k === 'gp' ? Number(v) : v; f.name = ''; this.refreshFinder(); },
  openRule() { this._ruleOpen = !this._ruleOpen; this.renderFinder(); },
  addRule(form) { const n = parseFloat(form.n.value); if (isNaN(n)) return; const f = this.finder(); f.rules.push([form.k.value, form.op.value, n]); f.name = ''; this._ruleOpen = false; this.refreshFinder(); },
  dropRule(i) { const f = this.finder(); f.rules.splice(i, 1); f.name = ''; this.refreshFinder(); },
  resetFinder() {
    this._finder = null; this._ruleOpen = false; this._statsQuery = '';
    const q = document.getElementById('statsSearch'), pos = document.getElementById('statsPosFilter');
    if (q) q.value = '';
    if (pos) pos.value = 'ALL';
    this.state.statsPosFilter = 'ALL';
    this.refreshFinder();
  },
  loadFinder(i) {
    const p = this.FINDER_PRESETS.concat(this.savedFinders())[i];
    if (!p) return;
    this._finder = { cls: p.cls || 'ALL', gp: p.gp || 0, rules: (p.rules || []).map(r => r.slice()), name: p.name };
    this.state.statsPosFilter = p.pos || 'ALL';
    const pos = document.getElementById('statsPosFilter');
    if (pos) pos.value = this.state.statsPosFilter;
    if (p.sort) { this.state.sortCol = p.sort; this.state.sortDir = 'desc'; }
    this.refreshFinder();
  },
  saveFinder() {
    const f = this.finder(), name = (typeof prompt === 'function' ? prompt('Name this search') : '') || '';
    if (!name.trim()) return;
    const list = this.savedFinders().filter(x => x.name !== name.trim());
    list.push({ name: name.trim().slice(0, 40), cls: f.cls, gp: f.gp, rules: f.rules, pos: this.state.statsPosFilter || 'ALL', sort: this.state.sortCol });
    try { localStorage.setItem('btr-rp-finders', JSON.stringify(list.slice(-12))); } catch (e) { /* private browsing */ }
    f.name = name.trim().slice(0, 40);
    this.renderFinder();
  },
  deleteFinder() {
    const f = this.finder();
    try { localStorage.setItem('btr-rp-finders', JSON.stringify(this.savedFinders().filter(x => x.name !== f.name))); } catch (e) { /* private browsing */ }
    f.name = '';
    this.renderFinder();
  },
  // The table as it's filtered and sorted, every match rather than the top 25.
  exportStats() {
    const rows = this._statsPool || [], cols = this._statsCols || [];
    if (!rows.length) return;
    const cell = v => { let s = String(v == null ? '' : v); if (/^[=+\-@]/.test(s) && isNaN(Number(s))) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const val = (p, k) => (['name', 'school', 'pos', 'class'].includes(k) ? p[k] : p.stats ? p.stats[k] : '');
    const csv = [cols.map(c => cell(c.label)).join(',')].concat(rows.map(p => cols.map(c => cell(val(p, c.id))).join(','))).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `ncaa-rp-stats-${this.seasonLabelFor(this.state.year)}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },

  // ---------- Award races ----------

  // Where each national award stands before it's handed out.
  renderAwardRace() {
    const el = document.getElementById('awardRace');
    if (!el) return;
    const s = this.state;
    if (s.regularSeasonDone || s.ncaaDone || this.pollWeek() < 2) { el.innerHTML = ''; return; }
    this.scoreAwards();
    const pool = this.awardPool([...s.activePlayers]);
    const top = (key, f = () => true) => pool.filter(f).sort((a, b) => b[key] - a[key]).slice(0, 5);
    const pg = p => p.pos === 'PG' || (p.pos === 'G' && parseFloat(p.stats.apg) >= 3.5);
    const line = p => `${p.stats.ppg} pts · ${p.stats.rpg} reb · ${p.stats.apg} ast`;
    const race = (title, sub, list) => {
      if (!list.length) return '';
      const [a, ...rest] = list, open = p => `SimEngine.openPlayerModal('${this.jsArg(p.id)}')`;
      return `<section class="race"><h4>${title}</h4><p>${sub}</p><button type="button" class="race-lead" onclick="${open(a)}"><img src="${this.getTeamLogo(a.school)}" alt=""><b>${this.esc(a.name)}</b><small>${this.esc(a.school)} · ${sub === 'Defense' ? `${a.stats.stl} stl · ${a.stats.blk} blk` : line(a)}</small></button>
        <ol>${rest.map((p, i) => `<li><button type="button" onclick="${open(p)}"><i>${i + 2}</i><img src="${this.getTeamLogo(p.school)}" alt=""><span>${this.esc(p.name)}</span><b>${sub === 'Defense' ? p.stats.dbpm : p.stats.ppg}</b></button></li>`).join('')}</ol></section>`;
    };
    const aa = top('awardScore').concat(pool.slice().sort((a, b) => b.awardScore - a.awardScore).slice(5, 15));
    const team = (n, list) => `<section class="race"><h4>${n} team</h4><p>All-America watch</p><ol>${list.map(p => `<li><button type="button" onclick="SimEngine.openPlayerModal('${this.jsArg(p.id)}')"><img src="${this.getTeamLogo(p.school)}" alt=""><span>${this.esc(p.name)}</span><b>${this.esc(p.pos)}</b></button></li>`).join('')}</ol></section>`;
    el.innerHTML = `<h3 class="award-section-title">If the season ended today</h3><div class="race-grid">
        ${race('Player of the Year', 'Naismith Trophy', top('awardScore'))}${race('Freshman of the Year', 'Wayman Tisdale Award', top('awardScore', p => p.class === 'FR'))}
        ${race('Defensive Player of the Year', 'Defense', top('defensiveScore'))}${race('Point Guard of the Year', 'Bob Cousy Award', top('awardScore', pg))}</div>
      <div class="race-grid three">${team('First', aa.slice(0, 5))}${team('Second', aa.slice(5, 10))}${team('Third', aa.slice(10, 15))}</div>`;
  },

  // ---------- History: this season so far ----------

  renderSeasonSoFar() {
    const s = this.state;
    if (!s.week || !s.teams.length) return '';
    const best = {};
    const KEYS = [['pts', 'Points'], ['reb', 'Rebounds'], ['ast', 'Assists'], ['threePm', 'Threes']];
    s.activePlayers.forEach(p => (p.gameLog || []).forEach(l => KEYS.forEach(([k]) => { const v = Number(l[k]) || 0; if (v > (best[k] ? best[k].v : 0)) best[k] = { v, p, l }; })));
    const highs = KEYS.filter(([k]) => best[k]).map(([k, n]) => {
      const { v, p, l } = best[k], ref = this.gameRefFromLog(p.school, l);
      return `<div><span>${n}</span><b>${v}</b><small><span class="clickable-player" onclick="SimEngine.openPlayerModal('${this.jsArg(p.id)}')">${this.esc(p.name)}</span><br><span class="game-link" onclick="${this.openGameJs(ref.home, ref.away, ref.week, ref.phase)}">${this.gameDate(ref)} ${l.isHome ? 'vs' : 'at'} ${this.esc(l.opponent)}</span></small></div>`;
    }).join('');
    const team = sc => `<span class="team-cell-wrap clickable-school" onclick="SimEngine.goToTeamPage('${this.jsArg(sc)}')"><img src="${this.getTeamLogo(sc)}" class="xs-logo" alt=""><span>${this.esc(sc)}</span></span>`;
    const events = (s.mtes || []).filter(e => e.champion).map(e => {
      const t = e.games.find(g => g.round === e.round && g.label === 'Championship'), r = (t && t.result) || {};
      return `<tr><td class="bold-text">${this.esc(e.name)}</td><td>${team(e.champion)}</td><td>${team(e.runnerUp)}</td><td>${r.homeScore != null ? `${Math.max(r.homeScore, r.awayScore)}-${Math.min(r.homeScore, r.awayScore)}` : ''}</td></tr>`;
    }).join('');
    const recs = s.teams.slice().sort((a, b) => (b.simData.wins - b.simData.losses) - (a.simData.wins - a.simData.losses) || b.simData.wins - a.simData.wins).slice(0, 8);
    return `<section class="season-so-far"><h3 class="section-title">${this.seasonLabelFor(s.year)} so far</h3>
      <div class="stat-tiles">${highs}</div>
      <div class="col-2 wide-left"><section><h3 class="section-title">Early-season tournament champions</h3>${events ? `<div class="table-scroll"><table class="data-table"><thead><tr><th>Event</th><th>Champion</th><th>Runner-up</th><th>Score</th></tr></thead><tbody>${events}</tbody></table></div>` : '<p class="sub-text-sm">The first ones are played in November.</p>'}</section>
      <section><h3 class="section-title">Best records</h3><ul class="line-list">${recs.map(t => `<li class="game-row" onclick="SimEngine.goToTeamPage('${this.jsArg(t.school)}')"><img src="${this.getTeamLogo(t.school)}" alt=""><span>${this.esc(t.school)}</span><b>${t.simData.wins}-${t.simData.losses}</b></li>`).join('')}</ul></section></div></section>`;
  }
});

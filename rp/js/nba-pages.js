// ============================================================
// More of the NBA RP's pages: impact numbers, lineups, a player's splits,
// draft classes, the draft lottery and the news feed. Adds to the page in
// nba-rp.js.
// ============================================================
(function (root) {
  const UI = root.NBARP, S = root.NBASeason, T = root.NBAStats, W = root.NBAWire, O = root.NBAOffseason, I = root.NBAImpact, Cal = root.CalendarCore, Core = root.NBACore || (typeof NBACore !== 'undefined' ? NBACore : null);
  if (!UI) return;
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const f1 = v => (v == null ? '–' : (+v).toFixed(1)), pcs = v => (v == null ? '–' : (v * 100).toFixed(1)), kl = v => (v > 0 ? 'up' : v < 0 ? 'down' : '');
  const nz = v => (v == null ? v : Math.round(v * 10) / 10 || 0), sgn = v => (v = nz(v), v == null ? '–' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`), col = v => (v = nz(v), v == null ? '–' : `<span class="${kl(v)}">${sgn(v)}</span>`);
  const ord = n => `${n}${[, 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th'}`;
  const last = n => n.split(' ').slice(1).join(' ') || n;

  Object.assign(UI, {
    // ---------- impact ----------
    // Everyone who has played enough to judge.
    judged(min = 0.3) { const X = this.lines(), most = Math.max(1, ...Object.values(X).map(x => x.tmin)); return Object.keys(X).filter(id => X[id].tmin >= most * min && X[id].epm != null && S.info(this.at(id))); },
    impactPage() {
      if (!this.started()) return '<p class="nba-none">The impact numbers start once games are played.</p>';
      const X = this.lines(), L = this.L, ids = this.judged(), by = (k, d = 1, f = () => true) => ids.filter(i => X[i][k] != null && f(i)).sort((a, b) => (X[b][k] - X[a][k]) * d).slice(0, 8);
      const list = (t, l, k, more) => (l.length ? `<section>${this.h2(t)}<ol class="nl-list tight">${l.map((i, n) => `<li><em class="n">${n + 1}</em>${this.logo(this.at(i), 24)}<span>${this.pl(i)}${more ? `<small>${more(X[i])}</small>` : ''}</span><b>${sgn(X[i][k])}</b></li>`).join('')}</ol></section>` : '');
      const ppg = x => `${f1(x.pts)} points a game`, scorers = ids.filter(i => X[i].pts >= 15), quiet = ids.filter(i => X[i].pts <= 11.5);
      const full = ids.sort((a, b) => X[b].epm - X[a].epm).slice(0, 40), C = ['epm', 'oepm', 'depm', 'rapm', 'orapm', 'drapm', 'bpm', 'vorp', 'ewins', 'onoff'];
      return `<p class="nba-lede"><b>RAPM</b> is what a team gains per 100 possessions with him on the floor once the other nine are accounted for. <b>BPM</b> guesses the same thing from his box score. <b>EPM</b> puts them together and is the one to trust. It’s also the one front offices here read before they pay or trade for anyone.</p>
        <div class="col-3 first">${list('EPM', by('epm'), 'epm')}${list('Offense', by('oepm'), 'oepm')}${list('Defense', by('depm'), 'depm')}</div>
        <div class="col-3">${list('Big scoring, little help', scorers.sort((a, b) => X[a].epm - X[b].epm).slice(0, 8), 'epm', ppg)}${list('Helps without scoring', quiet.sort((a, b) => X[b].epm - X[a].epm).slice(0, 8), 'epm', ppg)}${list('Rookies', by('epm', 1, i => L.players[i].exp === 0), 'epm', x => `${f1(x.min)} minutes a game`)}</div>
        <section>${this.h2('The top 40', '<button type="button" class="nba-more" data-act="impact-all">Everyone</button>')}${this.table(['Player', 'GP', 'Min', ...C.map(c => `<abbr title="${esc(T.COL[c][1])}">${T.COL[c][0]}</abbr>`)], full.map((i, n) => this.tr([`<span class="rk">${n + 1}</span>${this.logo(this.at(i), 20)} ${this.pl(i)}`, X[i].gp, f1(X[i].min), ...C.map(c => col(X[i][c]))])))}</section>`;
    },
    pImpact(p) {
      const X = this.lines(), x = X[p.id], K = [['epm', 'EPM'], ['oepm', 'Offense'], ['depm', 'Defense'], ['rapm', 'RAPM'], ['bpm', 'BPM'], ['vorp', 'VORP'], ['ewins', 'Wins added']];
      const ids = this.judged(), rank = k => { const l = ids.filter(i => X[i][k] != null).sort((a, b) => X[b][k] - X[a][k]), n = l.indexOf(p.id); return n < 0 ? 'Not enough minutes' : `${ord(n + 1)} of ${l.length}`; };
      const H = (p.hist || []).filter(h => h.epm != null).concat(x ? [{ ...x, y: this.L.label, t: this.at(p) }] : []);
      const w = x ? I.withWithout(this.L, p.id) : null, R = (w || []).filter(r => this.L.players[r.id] && r.min >= 60).slice(0, 12);
      if (!x && !H.length) return '<p class="nba-none">No impact numbers yet.</p>';
      return `${x ? `<div class="stat-tiles">${K.map(([k, n]) => `<div><span>${n}</span><b>${sgn(x[k])}</b><small>${rank(k)}</small></div>`).join('')}</div>` : ''}
        ${H.length ? `<section>${this.h2('Season by season')}${this.table(['Season', 'Team', 'Min', 'EPM', 'O', 'D', 'RAPM', 'BPM', 'VORP', 'Wins'], H.map(h => this.tr([h.y, S.info(h.t) ? `<a class="tl" href="#/team/${h.t}">${this.logo(h.t, 20)}<span>${h.t}</span></a>` : '–', f1(h.min), col(h.epm), col(h.oepm), col(h.depm), col(h.rapm), col(h.bpm), col(h.vorp), col(h.ewins)])))}</section>` : ''}
        ${R.length ? `<section>${this.h2('With and without')}${this.table(['Teammate', 'Min together', 'Net', 'Min apart', 'Net without him', 'Difference'], R.map(r => this.tr([this.pl(r.id), Math.round(r.min).toLocaleString('en-US'), col(r.net), Math.round(r.apart).toLocaleString('en-US'), col(r.alone), col(r.net != null && r.alone != null ? r.net - r.alone : null)])))}<p class="nba-note">How the team does per 100 possessions when ${esc(last(p.n))} plays with each teammate, and when he plays without him.</p></section>` : ''}`;
    },

    // ---------- lineups ----------
    LU() { return (this.lu = this.lu || { size: '5', team: '', sort: 'net', min: '' }); },
    lineupTable(size, team, sort, min, n) {
      const L = this.L, k = `lu${size}${team || ''}`, all = (this.cache[k] = this.cache[k] || I.lineups(L, +size, team || null)), most = Math.max(0, ...all.map(x => x.min));
      const need = min ? +min : Math.max(10, Math.min(most * 0.35, { 5: 100, 3: 300, 2: 450 }[size] * Math.min(1, (L.day || 1) / 150)));
      const list = all.filter(x => x.min >= need && x.net != null && x.ids.every(i => L.players[i])).sort((a, b) => (sort === 'worst' ? a.net - b.net : sort === 'min' ? b.min - a.min : sort === 'ortg' ? b.ortg - a.ortg : sort === 'drtg' ? a.drtg - b.drtg : b.net - a.net)).slice(0, n);
      const names = x => x.ids.slice().sort((a, b) => 'PG SG SF PF C'.split(' ').indexOf(L.players[a].pos) - 'PG SG SF PF C'.split(' ').indexOf(L.players[b].pos)).map(i => `<a class="pl" href="#/player/${i}">${esc(last(L.players[i].n))}</a>`).join(', ');
      return list.length ? `${this.table([{ 5: 'Lineup', 3: 'Trio', 2: 'Pair' }[size], 'Min', 'Poss', 'ORtg', 'DRtg', 'Net', '+/-'], list.map(x => this.tr([`<span class="lu">${team ? '' : this.logo(x.t, 20)}<span>${names(x)}</span></span>`, Math.round(x.min).toLocaleString('en-US'), x.poss.toLocaleString('en-US'), f1(x.ortg), f1(x.drtg), `<b>${col(x.net)}</b>`, x.pm > 0 ? `+${x.pm}` : String(x.pm).replace('-', '−')])), 'lus')}<p class="nba-note">At least ${Math.round(need)} minutes together. Regular season.</p>` : '<p class="nba-none">No group has played that much together yet.</p>';
    },
    lineupPage() {
      if (!(this.L.stints || []).length) return '<p class="nba-none">Lineups are kept for every game from here on. Play a few days and they’ll show up.</p>';
      const F = this.LU(), sel = (n, lab, opts) => `<label class="fld"><span>${lab}</span><select name="${n}" data-act="lu">${opts.map(([v, t]) => `<option value="${v}"${F[n] === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
      return `<div class="finder"><div class="finder-fields">${sel('size', 'Group', [['5', 'Five-man lineups'], ['3', 'Trios'], ['2', 'Pairs']])}${sel('team', 'Team', [['', 'All teams'], ...S.ids().map(t => [t, S.info(t).name])])}${sel('sort', 'Sort by', [['net', 'Best net rating'], ['worst', 'Worst net rating'], ['ortg', 'Best offense'], ['drtg', 'Best defense'], ['min', 'Most minutes']])}${sel('min', 'Minutes together', [['', 'Automatic'], ['25', '25 or more'], ['50', '50 or more'], ['100', '100 or more'], ['250', '250 or more'], ['500', '500 or more']])}</div></div>${this.lineupTable(F.size, F.team, F.sort, F.min, 50)}`;
    },
    tLineups(t) {
      if (!(this.L.stints || []).length) return '<p class="nba-none">Lineups are kept for every game from here on. Play a few days and they’ll show up.</p>';
      return [['5', 'Most used lineups', 'min', 12], ['3', 'Best trios', 'net', 10], ['2', 'Best pairs', 'net', 10], ['2', 'Pairs that don’t work', 'worst', 6]].map(([s, n, o, k]) => `<section>${this.h2(n)}${this.lineupTable(s, t, o, s === '5' ? '15' : '', k)}</section>`).join('');
    },

    // ---------- splits ----------
    async pSplits(p) {
      const all = (await this.playerGames(p)).filter(g => !g.po);
      if (!all.length) return '<p class="nba-none">No games played yet.</p>';
      this.lines();
      const lg = this.lg(), C = ['gp', 'min', 'pts', 'reb', 'ast', 'stl', 'blk', 'tov', 'fg', 'p3', 'ft', 'ts', 'usg', 'pm', 'net'], head = ['', ...C.map(c => T.COL[c][0])];
      const row = (n, s, cls) => { const x = T.line(this.L, p, s, lg, 'split'); return this.tr([n, ...C.map(c => (c === 'pm' || c === 'net' ? col(x[c]) : T.show(c, x[c])))], cls); };
      const body = T.splits(this.L, all, p.id).map(([g, l]) => `<tr class="grp"><td colspan="${C.length + 1}">${g}</td></tr>${l.map(([n, s]) => row(n, s)).join('')}`).join('');
      return `<div class="nt-wrap"><table class="nt splits"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${row('Season', p.st, 'sum')}${body}</tbody></table></div>`;
    },

    // ---------- draft classes ----------
    async classPage(a) {
      const L = this.L, X = this.lines(), G2 = L.gone || {}, all = Object.values(L.players).filter(p => p.dr), years = [...new Set(all.map(p => p.dr[0]).concat(Object.values(G2).map(g => g.dr[0])))].sort((p, q) => q - p), y = years.includes(+a) ? +a : years.find(v => v <= L.season) || years[0];
      const tabs = this.tabs('#/players', [['', 'Everyone'], ['classes', 'Draft classes']], 'classes');
      if (!years.length) return `${this.h1('Draft classes')}${tabs}<p class="nba-none">No drafts yet.</p>`;
      const row = (pick, t, name, pos, from, now, c, x) => this.tr([`<b>${pick}</b>`, S.info(t) ? this.logo(t, 24) : '–', name, pos, esc(from || '–'), now, c.yrs || '–', c.gp || '–', c.gp ? f1(c.pts) : '–', c.gp ? f1(c.reb) : '–', c.gp ? f1(c.ast) : '–', x ? f1(x.pts) : '–', x ? col(x.epm) : '–', c.ewins == null ? '–' : col(c.ewins)]);
      const list = all.filter(p => p.dr[0] === y).map(p => {
        const x = X[p.id], over = (p.hist || []).some(h => h.y === L.label), c = O.career({ hist: (p.hist || []).concat(x && !over ? [{ ...x }] : []) });
        return [p.dr[1], row(p.dr[1], p.dr[2], this.pl(p.id), p.pos, p.col, S.info(p.t) ? `<a href="#/team/${p.t}" title="${esc(S.info(p.t).name)}">${this.logo(p.t, 24)}</a>` : p.t === 'RET' ? 'Retired' : 'Unsigned', c, x), c, p.id];
      }).concat(Object.values(G2).filter(g => g.dr[0] === y).map(g => [g.dr[1], row(g.dr[1], g.dr[2], esc(g.n), g.pos, g.col, `Out since ${g.last}`, g.car, null), g.car, null])).sort((p, q) => p[0] - q[0]);
      const H = ['Pick', 'By', 'Player', 'Pos', 'From', 'Now', 'Yrs', 'GP', 'Pts', 'Reb', 'Ast', 'This yr', 'EPM', 'Wins'], r1 = Math.max(30, y >= 2029 ? 32 : 30);
      const best = list.filter(l => l[2].ewins != null && l[3]).sort((p, q) => q[2].ewins - p[2].ewins).slice(0, 3), miss = list.filter(l => l[3] && l[0] <= 14 && L.season - y >= 2 && S.seen(L.players[l[3]]) < -0.6).slice(0, 4);
      const sec = (n, l) => (l.length ? `<section>${this.h2(n)}${this.table(H, l.map(z => z[1]), 'class')}</section>` : '');
      return `${this.h1(`${y} draft class`, [best.length && best[0][2].ewins > 0 ? `Most wins added: ${best.map(z => L.players[z[3]].n).join(', ')}` : '', miss.length ? `Hasn’t worked out: ${miss.map(z => `${L.players[z[3]].n} (No. ${z[0]})`).join(', ')}` : ''].filter(Boolean).map(esc).join('<br>'))}${tabs}
        <nav class="yr-strip" aria-label="Draft year">${years.map(v => `<a href="#/class/${v}"${v === y ? ' class="on" aria-current="page"' : ''}>${v}</a>`).join('')}</nav>
        ${sec('First round', list.filter(z => z[0] <= r1))}${sec('Second round', list.filter(z => z[0] > r1))}<p class="nba-note">Career numbers cover the seasons on record here. Wins are wins added by EPM since this league began.${y < 2029 ? ' Players who were out of the league before it began aren’t listed.' : ''}</p>`;
    },

    // ---------- the draft lottery ----------
    async lotteryPage() {
      const L = this.L, off = L.off || {}, drawn = L.lot || off.lottery || (L.phase === 'season' && L.lastOff && L.date == null ? L.lastOff.lottery : null), lot = drawn && !drawn.held ? drawn : null, y = L.season + 1, tabs = this.tabs('#/playoffs', [['', 'Bracket'], ['lottery', 'Draft lottery']], 'lottery');
      const when = Cal.long(S.lotteryDay(L.season));
      if (drawn && drawn.held) return `${this.h1('Draft lottery')}${tabs}<p class="nba-none">This draft was already held in the Draft RP, so its order stands.</p>`;
      if (!lot && !this.started()) return `${this.h1('Draft lottery', when)}${tabs}<p class="nba-none">The odds show up once games are played.</p>`;
      const guess = lot || (() => { const g = Core.runLottery(O.draftLeague(L), root.NBAGame.rngOf(`${L.seed}|odds|${L.date}`), { year: y, history: L.lotteries || [], rules: r => O.owedRules(L, y, r) }); return { field: g.field }; })();
      const F = (guess.field || []).slice().sort((a, b) => (a.expansion ? 99 : a.seed || 98) - (b.expansion ? 99 : b.seed || 98)), max = Math.max(1, ...F.map(f => f.odds || 0)), own = f => (f.owner ? f.owner.id : f.id);
      const top = lot ? `<ol class="lot-four">${[1, 2, 3, 4].map(n => F.find(f => f.pick === n)).filter(Boolean).map(f => `<li><small>No. ${f.pick}</small>${this.logo(own(f), 64)}<b>${esc((S.info(own(f)) || { short: own(f) }).short)}</b><small>${f.expansion ? 'Expansion team' : `${f.odds}% for No. 1${f.owner ? ` · from ${esc(S.info(f.id).short)}` : ''}`}</small></li>`).join('')}</ol><p><button type="button" class="nba-more" data-act="lottery-again">Watch the drawing</button></p>` : '';
      return `${this.h1(`${y} draft lottery`, lot ? 'The drawing is done' : `Drawn ${when}. Odds as things stand today.`)}${tabs}${top}<section>${this.h2('Odds for the No. 1 pick')}${this.table(['Team', 'Record', 'Balls', 'Odds', ...(lot ? ['Pick'] : [])], F.map(f => this.tr([`<span class="rk">${f.expansion ? '' : f.seed || ''}</span>${S.info(f.id) ? this.team1(f.id, 24) : esc(f.name)}${f.owner ? ` <small>to ${esc((S.info(f.owner.id) || {}).short || f.owner.id)}</small>` : ''}`, f.expansion ? 'Expansion' : `${f.wins}–${f.losses}`, f.balls || '–', f.odds ? `<span class="odds"><i><u style="width:${Math.round(f.odds / max * 100)}%"></u></i>${f.odds}%</span>` : 'Fixed', ...(lot ? [`<b>${f.pick}</b>`] : [])])))}<p class="nba-note">Three balls for most teams that miss the playoffs and the play-in, two for the three worst records and the 9 and 10 seeds, one for the losers of the 7-8 games. Every lottery pick is drawn.</p></section>`;
    },

    // ---------- the news ----------
    post(w, small) {
      const x = W.post(this.L, w), p = x.p && this.L.players[x.p], text = esc(x.text), name = p && esc(p.n), body = p && text.includes(name) ? text.replace(name, `<a class="pl" href="#/player/${x.p}">${name}</a>`) : text;
      const ini = x.who === 'nba' ? 'NBA' : x.n.split(' ').map(q => q[0]).join('');
      return `<li class="post${small ? ' small' : ''}"><span class="av" style="background:${x.c}" aria-hidden="true">${ini}</span><div><p class="by"><b>${esc(x.n)}</b><svg viewBox="0 0 24 24" width="15" height="15" aria-label="Verified"><path fill="#1d9bf0" d="M12 1.5l2.7 2 3.3-.3 1 3.2 2.8 1.8-1.1 3.1 1.1 3.1-2.8 1.8-1 3.2-3.3-.3-2.7 2-2.7-2-3.3.3-1-3.2-2.8-1.8 1.1-3.1-1.1-3.1L5 6.4l1-3.2 3.3.3z"/><path fill="none" stroke="#fff" stroke-width="2.2" d="M7.8 11.8l2.9 2.9 5.4-5.6"/></svg> <small>@${esc(x.h)} · ${Cal.short(x.d)}</small></p><p>${body}</p>${small ? '' : `<p class="cts"><span>${W.count(x.rep)} replies</span><span>${W.count(x.re)} reposts</span><span>${W.count(x.likes)} likes</span></p>`}</div>${S.info(x.t) ? `<a href="#/team/${x.t}" title="${esc(S.info(x.t).name)}">${this.logo(x.t, small ? 26 : 40)}</a>` : ''}</li>`;
    },
    wire(v) {
      let l = this.L.wire.slice().reverse();
      if (v != null) l = l.filter(w => w.d <= v);
      l = l.filter((w, i) => i < 40 && (w.k !== 'Final' || w.d === (v != null ? v : this.L.date))).slice(0, 7);
      return l.length ? `<section>${this.h2('News', '<a class="nba-more" href="#/news">All</a>')}<ul class="posts">${l.map(w => this.post(w, true)).join('')}</ul></section>` : '';
    },
    async news(a) {
      const K = [['', 'Everything'], ['moves', 'Trades and deals'], ['rumors', 'Rumors'], ['injuries', 'Injuries'], ['numbers', 'Numbers'], ['league', 'Results and awards']], tab = K.some(x => x[0] === a) ? a : '';
      const all = this.L.wire.slice().reverse().filter(w => !tab || (W.GROUP[w.k] || 'league') === tab), n = (this.newsN && this.newsN[0] === tab ? this.newsN[1] : 40);
      const who = Object.values(W.WHO).map(w => `<li><span class="av" style="background:${w.c}" aria-hidden="true">${w.h === 'NBARP' ? 'NBA' : w.n.split(' ').map(q => q[0]).join('')}</span><span>${esc(w.n)}<small>${esc(w.role)}</small></span></li>`).join('');
      return `${this.h1('News')}${this.tabs('#/news', K, tab)}<div class="nba-grid news"><div>${all.length ? `<ul class="posts">${all.slice(0, n).map(w => this.post(w)).join('')}</ul>` : '<p class="nba-none">Nothing yet.</p>'}${all.length > n ? '<p><button type="button" class="nba-more" data-act="news-more">Show more</button></p>' : ''}</div><aside><section>${this.h2('Who’s posting')}<ul class="nl-list tight">${who}</ul></section></aside></div>`;
    },

    // Clicks and choices that belong to these pages. True if it was one of them.
    pagesClick(a) {
      if (a === 'impact-all') { const F = this.F(); F.set = 'impact'; F.sort = 'epm'; F.desc = true; F.season = 'now'; this.go('#/stats'); return true; }
      if (a === 'news-more') { const t = this.route()[1] || ''; this.newsN = [t, (this.newsN && this.newsN[0] === t ? this.newsN[1] : 40) + 40]; this.render(); return true; }
      if (a === 'lottery-again') { root.NBAMoments.play([{ k: 'lottery' }]); return true; }
      return false;
    }
  });
})(window);

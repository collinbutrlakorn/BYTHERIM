// ============================================================
// Recruiting moments.
//
// When a top recruit, or one with a big following, cuts his list or
// commits, it gets a scene. Each one plays once per browser: what has
// already been seen is remembered, separately for your own save and for
// the official universe. The first visit only takes note of where
// everyone stands.
//
// The big announcements get one too: the McDonald's, Jordan Brand and Nike
// Hoop Summit rosters, the Chipotle Nationals champion and the national
// awards. Commitments and cut lists can be switched off on their own.
// ============================================================
const RecruitMoments = {
  KEY: 'btr-recruit-moments',
  MAX: 4,
  _timer: null,

  // Commitments and cut lists only: the other scenes follow the RP's own
  // cutscene setting.
  COMMITS: 'btr-commit-scenes',
  commitsOn() { try { return localStorage.getItem(this.COMMITS) !== 'off'; } catch (e) { return true; } },
  setCommits(on) {
    try { localStorage.setItem(this.COMMITS, on ? 'on' : 'off'); } catch (e) { /* storage blocked */ }
    this.renderToggle();
  },
  renderToggle() {
    const el = document.getElementById('commitScenesToggle');
    if (!el) return;
    el.setAttribute('aria-pressed', String(this.commitsOn()));
    el.textContent = `Commitment cutscenes: ${this.commitsOn() ? 'On' : 'Off'}`;
  },

  // A top-30 player, or one whose name carries (NIL value in the High tier,
  // which covers the social-media stars outside the top 30).
  notable(r) {
    const rank = Number(r.rank) || 999;
    if (rank <= 30) return true;
    if (typeof NilCore === 'undefined') return false;
    return NilCore.playerValue({ name: r.name, dob: r.dob, rating: r.rating, rsci: Number(r.rank) || null, pos: r.pos, hs: r.hs, accolades: r.accolades }) >= 68;
  },

  season() {
    const live = typeof liveSnap === 'function' ? liveSnap() : null;
    return (live && live.season) || 2028;
  },

  // Where a recruit stands: committed to a school, or down to a short list.
  standing(r) {
    const c = commitSchoolOf(r);
    if (c && !NOT_A_SCHOOL.test(c) && !r.proClub) return { commit: c };
    if (c || r.proClub) return null;
    const list = r.finalList;
    if (list && /^top/i.test(list.title || '') && list.schools.length >= 2 && list.schools.length <= 10) return { cut: list.schools };
    return null;
  },
  keyOf(r, s) { return s.commit ? `${r.id}|c|${s.commit}` : `${r.id}|t|${s.cut.length}`; },

  load() { try { return JSON.parse(localStorage.getItem(this.KEY)) || {}; } catch (e) { return {}; } },
  save(all) { try { localStorage.setItem(this.KEY, JSON.stringify(all)); } catch (e) { /* storage blocked */ } },

  // Waits for the page's data to stop changing before comparing.
  schedule(ms = 1800) {
    clearTimeout(this._timer);
    this.renderNews();
    this._timer = setTimeout(() => this.check(), ms);
  },

  // What has happened since the last look, biggest names first.
  news(list, seen) {
    const from = this.season();
    const out = [];
    list.forEach(r => {
      const year = Number(r.classYear);
      if (!(year >= from && year <= from + 3)) return;
      const s = this.standing(r);
      if (!s || !this.notable(r)) return;
      const key = this.keyOf(r, s);
      if (seen[key]) return;
      // He had committed somewhere else before: a flip.
      const flip = s.commit && Object.keys(seen).some(k => k.startsWith(`${r.id}|c|`));
      out.push({ r, key, ...s, flip });
    });
    return out.sort((a, b) => (b.commit ? 1 : 0) - (a.commit ? 1 : 0) || (Number(a.r.rank) || 999) - (Number(b.r.rank) || 999));
  },

  check() {
    if (typeof recruits === 'undefined' || !recruits.length || typeof Portal === 'undefined') return;
    if (!Portal.ready.universe || !Portal.ready.local) return this.schedule();
    // Not over the top of a simulation, another scene or the welcome tour.
    if ((typeof SimWeek !== 'undefined' && SimWeek.busy) || document.querySelector('.cs-show, .tour-root, .simweek-veil')) return this.schedule(2500);
    const source = usingSave() ? 'save' : 'official';
    const all = this.load();
    const first = !all[source];
    const seen = all[source] || {};
    const events = this.news(recruits, seen);
    const shows = this.announcements().filter(a => !seen[a.key]);
    events.forEach(e => { seen[e.key] = 1; });
    shows.forEach(a => { seen[a.key] = 1; });
    all[source] = seen;
    this.save(all);
    this.renderNews();
    if (first || typeof Cutscene === 'undefined' || !Cutscene.enabled()) return;
    const commits = events.length && this.commitsOn() ? () => this.play(events) : null;
    if (shows.length) this.playShows(shows, commits);
    else if (commits) commits();
  },

  // ---------- announcements ----------
  STARS: {
    mcd: { name: "McDonald's All-American Game", acc: "McDonald's All-American", logo: 'mcdaag.png', fill: '#a90f1a', teams: [['West', 'allstar-mcd-west'], ['East', 'allstar-mcd-east']] },
    jbc: { name: 'Jordan Brand Classic', acc: 'Jordan Brand Classic', logo: 'jbc.png', fill: '#0c0c0e', teams: [['Team Air', 'allstar-jbc-air'], ['Team Flight', 'allstar-jbc-flight']] },
    nhs: { name: 'Nike Hoop Summit', acc: 'Nike Hoop Summit', logo: 'nikehoopsummit.png', fill: '#10192b', teams: [['USA', 'allstar-nhs-usa'], ['World', 'allstar-nhs-world']] }
  },
  // 14 -> "14.0", so a line of averages reads evenly.
  one: v => (isNaN(parseFloat(v)) ? '0.0' : parseFloat(v).toFixed(1)),
  // Everything announced so far this season, oldest first:
  // { key, title, text, scenes(), open() }
  announcements() {
    const out = [];
    const live = typeof liveSnap === 'function' ? liveSnap() : null;
    if (live && live.v === 2) {
      const year = live.season + 1;
      Object.entries(this.STARS).forEach(([k, S]) => {
        const teams = (live.starTeams || {})[k], names = (live.stars || {})[k] || [];
        if (!teams || !names.length) return;
        out.push({ key: `as|${k}|${year}|${names[0]}`, kind: k, title: `${year} ${S.name}`, text: `${names.length} players named to the ${S.teams.map(t => t[0]).join(' and ')} rosters`, logo: `../${S.logo}`,
          scenes: () => this.starScenes(k, S, teams, year), open: () => openAccoladeRoster(S.acc, String(year)) });
      });
    }
    const D = typeof prepData === 'function' ? prepData() : null;
    if (D) {
      const { P } = D, E = P.ev && P.ev.CN, N = P.aw && P.aw.nat, when = prepSeason(P.year);
      const tab = k => () => { switchTab('prep'); setPrepTab(k); };
      if (E && E.champ != null) out.push({ key: `cn|${P.year}|${P.teams[E.champ].n}`, title: 'Chipotle Nationals', text: `${P.teams[E.champ].n} win the ${when} title`, mark: prepLogo(P.teams[E.champ].n, P.teams[E.champ].lg), scenes: () => this.nationalsScenes(D, E, when), open: tab('nationals') });
      if (N && N.naismith) out.push({ key: `aw|${P.year}|${N.naismith}`, title: `${when} national awards`, text: `${PrepCore.nameOf(P, N.naismith)} is the Naismith Player of the Year`, logo: '../assets/cutscene/awards/naismith.png', scenes: () => this.awardScenes(D, N), open: tab('awards') });
    }
    return out;
  },
  find(name) {
    return name.map(n => recruits.find(r => r.name === n && Math.abs(Number(r.classYear) - this.season() - 1) <= 1) || recruits.find(r => r.name === n) || { name: n });
  },
  starScenes(k, S, teams, year) {
    const C = Cutscene;
    const row = (r, i) => {
      const c = r.id ? commitSchoolOf(r) : '', to = c && !NOT_A_SCHOOL.test(c) && !r.proClub ? c : '';
      return `<div class="cs-row cs-item" style="--d:${i * 110}ms">${to ? `<img src="${this.logo(to)}" alt="${this.esc(to)}" onerror="this.style.visibility='hidden'">` : '<img src="../emptypfpicon.png" alt="" style="visibility:hidden">'}<span class="cs-name">${this.esc(r.name)}</span><span class="cs-meta">${[r.pos, Number(r.rank) ? `No. ${r.rank}` : ''].filter(Boolean).join(' · ')}</span></div>`;
    };
    const side = ([team, art]) => `<div><h3><img src="../schoollogos/${art}.png" alt="" onerror="this.remove()">${team}</h3>${this.find(teams[team] || []).sort((a, b) => (Number(a.rank) || 999) - (Number(b.rank) || 999)).map(row).join('')}</div>`;
    return [
      { ms: 3000, fill: S.fill, ink: '#fff', html: `<img class="cs-event-mark" src="../${S.logo}" alt="">` + C.titleCard(String(year), `<span class="small">The rosters are in</span>`, S.name) },
      { ms: 8000, fill: S.fill, ink: '#fff', html: `<div class="cs-rosters">${S.teams.map(side).join('')}</div>` }
    ];
  },
  nationalsScenes(D, E, when) {
    const C = Cutscene, { P } = D, T = P.teams[E.champ], mark = i => prepLogo(P.teams[i].n, P.teams[i].lg).replace('class="hs-logo"', 'class="cs-hs-logo"').replace(/ loading="lazy"/, '');
    const final = P.g.filter(g => g[1] === 'CN').slice(-1)[0];
    const score = final ? `${Math.max(final[5], final[6])}-${Math.min(final[5], final[6])}` : '';
    const mvp = E.mvp && D.rec.get(E.mvp[0]);
    return [{ ms: 5200, bg: { photo: 'nationals', pos: '45% center' }, html: C.confetti(50) + `<div class="cs-nationals">${mark(E.champ)}<div class="cs-kicker">${when} Chipotle Nationals champions</div><h1 class="cs-title">${this.esc(T.n)}</h1>
      <div class="cs-sub">${D.records[E.champ].w}-${D.records[E.champ].l}${score && E.ru != null ? ` · ${score} over ${this.esc(P.teams[E.ru].n)} in the final` : ''}</div></div>` },
      E.mvp ? { ms: 4200, bg: { photo: 'nationals', pos: '45% center', }, html: `<div class="cs-nationals">${mvp && mvp.pfp && mvp.pfp.trim() ? `<img class="cs-award-photo" src="${mvp.pfp}" alt="" onerror="this.remove()">` : ''}<div class="cs-kicker">Chipotle Nationals MVP</div><h1 class="cs-title">${this.esc(PrepCore.nameOf(P, E.mvp[0]))}</h1><div class="cs-sub">${this.esc(T.n)}</div>
        <div class="cs-stats">${[[this.one(E.mvp[1]), 'points'], [this.one(E.mvp[2]), 'rebounds'], [this.one(E.mvp[3]), 'assists a game']].map(([n, l]) => `<div class="cs-stat"><b>${n}</b><span>${l}</span></div>`).join('')}</div></div>` } : null].filter(Boolean);
  },
  awardScenes(D, N) {
    const C = Cutscene, { P } = D;
    const small = i => (i == null ? '' : prepLogo(P.teams[i].n, P.teams[i].lg).replace(/ loading="lazy"/, ''));
    const one = (id, award, kicker) => {
      if (!id) return null;
      const w = P.who[id] || [], x = D.lines.get(id), r = D.rec.get(id);
      return C.award({ award, kicker, name: this.esc(PrepCore.nameOf(P, id)), photo: r && r.pfp && r.pfp.trim() ? r.pfp : '', logo: small(x && x.i),
        sub: [x && x.i != null ? this.esc(P.teams[x.i].n) : '', w[2], w[1] ? `Class of ${w[1]}` : '', w[3] ? `No. ${w[3]}` : ''].filter(Boolean).join(' · '),
        stats: x ? [[this.one(x.line.ppg), 'points'], [this.one(x.line.rpg), 'rebounds'], [this.one(x.line.apg), 'assists']] : [] });
    };
    const first = ((N.aa || [])[0] || []).map(id => { const x = D.lines.get(id); return { logo: small(x && x.i), name: this.esc(PrepCore.nameOf(P, id)), meta: x ? `${x.i != null ? this.esc(P.teams[x.i].n) + ' · ' : ''}${this.one(x.line.ppg)} pts, ${this.one(x.line.rpg)} reb, ${this.one(x.line.apg)} ast` : '' }; });
    return [
      one(N.maxpreps, 'maxpreps', 'MaxPreps National Player of the Year'),
      one(N.gatorade, 'gatorade', 'Gatorade National Player of the Year'),
      one(N.wootten, 'wootten', 'Morgan Wootten National Player of the Year'),
      one(N.naismith, 'naismithHs', 'Naismith High School Player of the Year'),
      first.length ? C.awardTeam('naismith', 'High School All-America<br>First Team', first) : null
    ].filter(Boolean);
  },
  playShows(shows, after) {
    const scenes = shows.flatMap(a => a.scenes());
    const last = shows[shows.length - 1];
    return Cutscene.play({ id: 'announceShow', label: shows.length === 1 ? last.title : 'High school basketball', scenes,
      actions: [{ label: last.kind ? 'See the rosters' : 'See the season', primary: true, run: last.open }, { label: after ? 'Next: recruiting news' : 'Close', run: after }] });
  },
  watch(key) { const a = this.announcements().find(x => x.key === key); if (a) this.playShows([a]); },
  // Announcements on the Rankings page, newest first.
  renderNews() {
    const el = document.getElementById('recruitNews');
    if (!el) return;
    const all = this.announcements().reverse(), list = this.allNews ? all : all.slice(0, 2);
    el.hidden = !list.length;
    el.innerHTML = list.length ? `<h2>Announcements</h2><ul>${list.map((a, i) => `<li><span class="rn-mark">${a.logo ? `<img src="${a.logo}" alt="">` : a.mark || ''}</span><div><b>${this.esc(a.title)}</b><small>${this.esc(a.text)}</small></div>
      <span class="rn-go"><button type="button" data-i="${i}" data-do="watch">▶ Watch</button><button type="button" data-i="${i}" data-do="open">${a.kind ? 'Rosters' : 'Details'}</button></span></li>`).join('')}</ul>${all.length > 2 ? `<button type="button" class="rn-all">${this.allNews ? 'Show fewer' : `All ${all.length} announcements`}</button>` : ''}` : '';
    const more = el.querySelector('.rn-all');
    if (more) more.addEventListener('click', () => { this.allNews = !this.allNews; this.renderNews(); });
    el.querySelectorAll('.rn-go button').forEach(b => b.addEventListener('click', () => { const a = list[+b.dataset.i]; if (b.dataset.do === 'watch') this.playShows([a]); else a.open(); }));
  },

  // ---------- the scenes ----------
  logo(school) { return getSchoolLogoPath(school); },
  esc(s) { return Cutscene.esc(s); },
  line(r) {
    const rank = Number(r.rank);
    return [rank ? `No. ${rank}` : '', r.stars ? `${r.stars}★` : '', r.pos, PlayerCore.fmtHt(r.height), `Class of ${r.classYear}`].filter(Boolean).join(' · ');
  },
  tiles(schools) {
    return `<div class="cs-tiles">${schools.map((s, i) => `<div class="cs-item" style="--d:${i * 130}ms"><img src="${this.logo(s)}" alt="" onerror="schoolLogoFallback(this, '${escAttr(s)}')"><b>${this.esc(s)}</b></div>`).join('')}</div>`;
  },
  scenesFor(e) {
    const C = Cutscene, r = e.r, name = this.esc(r.name);
    if (e.cut) {
      return [{ ms: 4200, bg: { wall: e.cut.map(s => this.logo(s)) },
        html: `<div class="cs-kicker">${this.line(r)}</div>` + C.heading(`${name}<br>is down to ${e.cut.length}`) + this.tiles(e.cut) }];
    }
    const out = [];
    const finalists = ((r.finalList && r.finalList.schools) || []).filter(s => s !== e.commit).slice(0, 4);
    // The biggest names get the hats on the table first.
    if ((Number(r.rank) || 999) <= 30 && finalists.length >= 2 && !e.flip) {
      const table = C.shuffle(finalists.slice(0, 3).concat(e.commit));
      out.push({ ms: 2600, bg: { wall: table.map(s => this.logo(s)) }, html: `<div class="cs-kicker">${this.line(r)}</div>` + C.heading(`${name}<br>makes his choice`) + this.tiles(table) });
    }
    out.push({ ms: 4600, school: this.logo(e.commit), bg: { wall: [this.logo(e.commit)] },
      html: C.confetti(40) + C.hero({ logo: this.logo(e.commit), kicker: e.flip ? `Flip · ${this.line(r)}` : this.line(r), title: name, sub: `${e.flip ? 'flips to' : 'commits to'} <strong>${this.esc(e.commit)}</strong>` }) });
    return out;
  },

  play(events, opts = {}) {
    const C = Cutscene;
    const shown = events.slice(0, this.MAX), rest = events.slice(this.MAX);
    const scenes = shown.flatMap(e => this.scenesFor(e));
    if (rest.length) {
      scenes.push({ ms: 5000, bg: null, html: C.heading('Also in recruiting') + `<div class="cs-list">${rest.slice(0, 8).map((e, i) => `<div class="cs-row cs-item" style="--d:${i * 110}ms">${e.commit ? `<img src="${this.logo(e.commit)}" class="cs-logo" alt="">` : ''}<span class="cs-name">${this.esc(e.r.name)}</span><span class="cs-meta">${e.commit ? `${e.flip ? 'flips to' : 'to'} ${this.esc(e.commit)}` : `down to ${e.cut.length}`}</span></div>`).join('')}</div>` });
    }
    const one = events.length === 1 ? events[0].r : null;
    return C.play({ id: 'recruitShow', label: opts.label || 'Recruiting news', scenes,
      actions: (one && !opts.replay ? [{ label: 'View his profile', primary: true, run: () => openRecruitProfile(one) }, { label: 'Close' }] : [{ label: 'Close', primary: true }])
        .concat(opts.replay ? [] : [{ label: 'Stop showing commitments', run: () => this.setCommits(false) }]) });
  },

  // From a profile: his latest announcement, again.
  replay(id) {
    const r = recruits.find(x => x.id === id);
    const s = r && this.standing(r);
    if (s) this.play([{ r, ...s }], { replay: true, label: s.commit ? 'Commitment' : 'Announcement' });
  }
};
if (typeof window !== 'undefined') {
  window.RecruitMoments = RecruitMoments;
  window.addEventListener('DOMContentLoaded', () => RecruitMoments.renderToggle());
}

// ============================================================
// Recruiting moments.
//
// When a top recruit, or one with a big following, cuts his list or
// commits, it gets a scene. Each one plays once per browser: what has
// already been seen is remembered, separately for your own save and for
// the official universe. The first visit only takes note of where
// everyone stands.
// ============================================================
const RecruitMoments = {
  KEY: 'btr-recruit-moments',
  MAX: 4,
  _timer: null,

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
    events.forEach(e => { seen[e.key] = 1; });
    all[source] = seen;
    this.save(all);
    if (!first && events.length && typeof Cutscene !== 'undefined' && Cutscene.enabled()) this.play(events);
  },

  // ---------- the scenes ----------
  logo(school) { return getSchoolLogoPath(school); },
  esc(s) { return Cutscene.esc(s); },
  line(r) {
    const rank = Number(r.rank);
    return [rank ? `No. ${rank}` : '', r.stars ? `${r.stars}★` : '', r.pos, r.height, `Class of ${r.classYear}`].filter(Boolean).join(' · ');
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
      actions: one && !opts.replay ? [{ label: 'View his profile', primary: true, run: () => openRecruitProfile(one) }, { label: 'Close' }] : [{ label: 'Close', primary: true }] });
  },

  // From a profile: his latest announcement, again.
  replay(id) {
    const r = recruits.find(x => x.id === id);
    const s = r && this.standing(r);
    if (s) this.play([{ r, ...s }], { replay: true, label: s.commit ? 'Commitment' : 'Announcement' });
  }
};
if (typeof window !== 'undefined') window.RecruitMoments = RecruitMoments;

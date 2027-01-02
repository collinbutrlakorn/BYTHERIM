// ============================================================
// Game Center: watch a game live, or go back through one that's done.
//
// Takes a broadcast from LiveCore.build() and runs it on a clock: the score
// in each team's color, the plays as they come, both teams' best so far,
// win probability and scores from around the country as they go final. The
// same layout and controls as a game in the NBA RP.
//
// Shared by every place in the NCAA RP that shows a game, and by the
// Recruiting RP (which passes its own logos and links in `opts`).
// ============================================================

(function () {
  const SPEEDS = [[0, 'Pause'], [1, 'Slow'], [2, 'Normal'], [8, 'Fast']];
  const TICK = 200, STEP = 4;          // game seconds per tick at speed 1

  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const mmss = c => { const s = Math.max(0, Math.round(c)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const pct = (m, a) => (a ? (m / a) : 0);
  const pct1 = (m, a) => (a ? (m / a * 100).toFixed(1) : '–');
  const scoring = e => e.type === 'make' || (e.type === 'ft' && e.made);

  const GC = {
    game: null, k: 0, t: 0, timer: null, playing: false, speed: 2, tab: 'watch',
    opts: {}, colors: { home: '#1b2231', away: '#1b2231' }, _colorCache: {},

    logo(school) { return window.SimEngine && SimEngine.getTeamLogo ? SimEngine.getTeamLogo(school) : ''; },
    // A team's logo as HTML; the Recruiting RP supplies high-school ones.
    mark(school) { return this.opts.mark ? this.opts.mark(school) : `<img src="${this.logo(school)}" alt="">`; },
    disc(school, n) { return `<i class="gc-disc" style="--n:${n}px">${this.mark(school)}</i>`; },

    // opts: { mode: 'live' | 'final', ticker: [results], onClose, mark(school), onPlayer(id), onTeam(school), linked(id) }
    open(game, opts = {}) {
      if (!game) return;
      this.close(true);
      this.game = game;
      this.opts = opts;
      const final = opts.mode === 'final';
      this.k = final ? game.events.length : 0;
      this.t = final ? game.total : 0;
      this.tab = final ? 'box' : 'watch';
      this.speed = this.speed || 2;
      this.revealed = new Set();
      this.wait = null;
      this.court = null;
      this.parts = this.split(game);
      this.colors = { home: '#1b2231', away: '#1b2231' };
      const el = document.createElement('div');
      el.id = 'gameCenter';
      el.className = 'gc';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-label', `${game.meta.away.school} at ${game.meta.home.school}`);
      el.innerHTML = this.shell();
      document.body.appendChild(el);
      document.body.classList.add('gc-open');
      this.el = el;
      this.bind();
      this.pickColors();
      this.renderAll();
      if (!final) this.play();
      this._key = e => this.onKey(e);
      document.addEventListener('keydown', this._key);
    },

    // The clock's stretches: halves, or quarters where the game has them.
    split(g) {
      const out = [];
      let t = 0;
      g.periods.forEach((p, i) => {
        if (g.meta.quarters && i < 2) [0, 1].forEach(k => out.push({ label: `${['1st', '2nd', '3rd', '4th'][i * 2 + k]} Quarter`, short: `Q${i * 2 + k + 1}`, start: t + k * p.len / 2, end: t + (k + 1) * p.len / 2 }));
        else out.push({ label: p.label, short: p.short, start: t, end: t + p.len });
        t += p.len;
      });
      return out;
    },
    partAt(t) { const i = this.parts.findIndex(p => t <= p.end); return i < 0 ? this.parts.length - 1 : i; },

    close(silent) {
      clearTimeout(this.timer);
      this.playing = false;
      if (this._key) { document.removeEventListener('keydown', this._key); this._key = null; }
      if (this.court) this.court.clear();
      this.court = null;
      const el = document.getElementById('gameCenter');
      if (el) el.remove();
      document.body.classList.remove('gc-open');
      const cb = this.opts && this.opts.onClose;
      this.game = null;
      if (!silent && typeof cb === 'function') { this.opts.onClose = null; cb(); }
    },

    // ---------- markup ----------
    shell() {
      const g = this.game, m = g.meta;
      const team = side => {
        const t = m[side], no = t.seed || t.rank;
        return `<button type="button" class="gc-team ${side}" data-team="${esc(t.school)}">${this.disc(t.school, 64)}
          <span class="gc-team-text"><b>${no ? `<span class="${t.seed ? 'gc-seed' : 'gc-rank'}">${no}</span>` : ''}${esc(t.school)}</b><small>${esc(t.record || '')}</small></span>
          <em id="${side === 'home' ? 'gcHome' : 'gcAway'}">0</em></button>`;
      };
      return `<div class="gc-shell">
        <div class="gc-topbar"><button class="nav-back-btn gc-close" type="button" data-act="close">&larr; Back</button><div class="gc-label">${esc(m.label || '')}${m.neutral ? '' : `${m.label ? ' · ' : ''}at ${esc(m.home.school)}`}</div></div>
        <div class="gc-bug">${team('away')}${team('home')}</div>
        <div class="gc-bar"><b class="gc-clock" id="gcClock"></b>
          <div class="gc-controls" role="group" aria-label="Playback">${SPEEDS.map(([v, n]) => `<button class="gc-speed" type="button" data-speed="${v}">${n}</button>`).join('')}
            <button class="gc-ctl" type="button" data-act="next">${m.quarters ? 'Next quarter' : 'Next half'}</button><button class="gc-ctl" type="button" data-act="end">Final</button><button class="gc-ctl" type="button" data-act="restart">Watch from the tip</button></div></div>
        <div class="gc-timeline" id="gcTimeline" title="Jump to any point in the game"><div class="gc-timeline-fill" id="gcTimeFill"></div>${this.parts.slice(1).map(p => `<i style="left:${p.start / g.total * 100}%"></i>`).join('')}</div>
        <div class="gc-tabs" role="tablist">${[['watch', 'Watch'], ['box', 'Box score'], ['pbp', 'Play by play'], ['team', 'Team stats']].map(([k, n]) => `<button type="button" data-tab="${k}">${n}</button>`).join('')}</div>
        <div class="gc-body" id="gcBody"></div>
      </div>`;
    },

    bind() {
      const el = this.el;
      el.addEventListener('click', e => {
        const b = e.target.closest('[data-act], [data-speed], [data-tab], [data-team], [data-player], [data-other]');
        if (!b || !this.game) return;
        const d = b.dataset;
        if (d.act === 'close') this.close();
        else if (d.act === 'end') { this.seek(this.game.events.length); this.showFinal(); }
        else if (d.act === 'next') this.nextPeriod();
        else if (d.act === 'restart') this.restart();
        else if (d.speed != null) { if (+d.speed) { this.speed = +d.speed; this.play(); } else this.pause(); }
        else if (d.tab) this.showTab(d.tab);
        else if (d.player) this.player(d.player);
        else if (d.other) this.openOther(d.other);
        else if (d.team) this.teamPage(d.team);
      });
      const tl = el.querySelector('#gcTimeline');
      tl.addEventListener('click', e => {
        const r = tl.getBoundingClientRect();
        this.jump(((e.clientX - r.left) / r.width) * this.game.total);
      });
    },

    onKey(e) {
      if (!this.game) return;
      if (e.key === 'Escape') { e.preventDefault(); this.close(); }
      else if (e.key === ' ' && !/INPUT|BUTTON|SELECT/.test((e.target && e.target.tagName) || '')) { e.preventDefault(); this.toggle(); }
      else if (e.key === 'ArrowRight') { this.jump(this.t + 60); }
    },

    // ---------- playback ----------
    get done() { return !!this.game && this.k >= this.game.events.length; },
    toggle() { if (this.playing) this.pause(); else this.play(); },
    play() {
      if (!this.game) return;
      if (this.done) { this.k = 0; this.t = 0; this.revealed = new Set(); this.tab = 'watch'; this.renderAll(); }
      if (this.tab === 'box' && this.k === 0) this.tab = 'watch';
      this.playing = true;
      this.renderControls();
      if (this.k === 0 && this.court) {
        const m = this.game.meta;
        this.wait = this.court.show({ i: 0, kind: 'tip', title: 'Tip-off', sub: `${m.away.school} at ${m.home.school}` }, this.speed === 8 ? 'fast' : 'normal');
      }
      this.step();
    },
    pause() { this.playing = false; clearTimeout(this.timer); this.renderControls(); },
    restart() { this.pause(); this.k = 0; this.t = 0; this.revealed = new Set(); this.tab = 'watch'; this.renderAll(); this.play(); },
    step() {
      clearTimeout(this.timer);
      if (!this.playing || !this.game) return;
      const wait = this.wait || TICK;
      this.wait = null;
      this.timer = setTimeout(() => {
        if (!this.playing || !this.game) return;
        const was = this.k, E = this.game.events, watching = this.tab === 'watch' && this.court;
        if (this.speed === 1 && watching) {           // slow: one play at a time
          let j = this.k;
          while (j < E.length && !this.toPlay(j)) j++;
          this.k = Math.min(E.length, j + 1);
          if (this.k) this.t = E[this.k - 1].t;
        } else {
          this.t += this.speed * STEP;
          while (this.k < E.length && E[this.k].t <= this.t) this.k++;
          if (this.t >= this.game.total) this.k = E.length;
        }
        if (this.done) { this.playing = false; this.t = this.game.total; this.renderAll(); this.showFinal(); return; }
        this.renderScore();
        if (this.k !== was) {
          if (this.tab === 'watch') { this.renderWatch(); this.animate(was); } else if (this.tab !== 'pbp' || this.k % 3 === 0) this.renderBody();
        }
        this.step();
      }, wait);
    },

    // ---------- the court ----------
    // One event in the court's words (nothing for timeouts and the like).
    toPlay(i) {
      const g = this.game, e = g.events[i];
      if (!e || e.silent) return null;
      const kind = { make: 'shot', miss: 'shot', ft: 'ft', tov: 'tov', reb: 'reb', foul: 'foul', injury: 'injury', end: 'period', final: 'final', start: 'tip' }[e.type];
      if (!kind) return null;
      const names = this.names || {}, nm = id => (id && names[id]) || '', made = e.type === 'make' || (e.type === 'ft' && !!e.made), three = !!e.three;
      const zone = three ? (/corner/.test(e.text) ? 'corner' : 'three') : /dunk|lay|rim|inside|hook|tips|putback|contact|finish/.test(e.text) ? 'rim' : 'mid';
      const tags = e.tags || [];
      const p = { i, side: e.side, kind, zone, made, pts: e.pts, name: nm(e.player), helper: nm(e.assist), block: nm(e.block), steal: nm(e.steal), off: !!e.off, dunk: tags.includes('dunk'), buzzer: made && tags.includes('buzzer'), winner: made && tags.includes('winner') };
      if (tags.includes('run') && e.side) { p.run = +((String(e.text).match(/(\d+)-0/) || [])[1] || 10); p.runTeam = g.meta[e.side].school; }
      if (kind === 'period') { p.side = null; p.title = /Halftime/.test(e.text) ? 'Halftime' : 'End of regulation'; p.sub = `${e.a}–${e.h}`; }
      if (kind === 'tip') { p.title = g.periods[e.period] ? g.periods[e.period].label : 'Second half'; p.sub = `${e.a}–${e.h}`; }
      if (kind === 'final') { p.side = e.h > e.a ? 'home' : 'away'; p.sub = `${g.meta[p.side].school} ${Math.max(e.a, e.h)}–${Math.min(e.a, e.h)}`; }
      return p;
    },
    // The plays since `was`: the one worth seeing goes up on the floor.
    animate(was) {
      if (!this.court) return;
      const list = [];
      for (let i = was; i < this.k; i++) { const p = this.toPlay(i); if (p) list.push(p); }
      if (!list.length) return;
      if (this.speed === 8) { list.forEach(p => this.court.show(p, 'fast')); return; }
      const rank = p => (p.winner || p.buzzer ? 9 : p.kind === 'injury' || p.kind === 'period' || p.kind === 'tip' ? 8 : p.run ? 7 : p.dunk && p.made ? 6 : p.block ? 5 : p.kind === 'shot' ? (p.made ? 4 : 3) : p.steal ? 3.5 : p.kind === 'ft' ? 2 : 1);
      let top = list[list.length - 1];
      list.forEach(p => { if (rank(p) > rank(top)) top = p; });
      list.forEach(p => { if (p !== top && p.kind === 'shot') this.court.show(p, 'fast'); });
      const hold = this.court.show(top, this.speed === 1 ? 'slow' : 'normal');
      if (hold) this.wait = hold;
    },
    showFinal() {
      const p = this.tab === 'watch' && this.court && this.toPlay(this.game.events.length - 1);
      if (p) this.court.show(p, 'normal');
    },
    mountCourt() {
      const el = this.el.querySelector('#gcCourt');
      if (!el || !window.Court) { this.court = null; return; }
      const m = this.game.meta, logo = s => ((this.mark(m[s].school).match(/src="([^"]+)"/) || [])[1] || '');
      this.names = {};
      ['home', 'away'].forEach(s => this.game.lines[s].forEach(p => { this.names[p.id] = p.name; }));
      this.court = window.Court.create(el, { home: { color: this.colors.home, logo: logo('home') }, away: { color: this.colors.away, logo: logo('away') } });
      const plays = [];
      for (let i = 0; i < this.k; i++) { const p = this.toPlay(i); if (p) plays.push(p); }
      this.court.set(plays);
    },

    // To an event number (the end of the list is the final).
    seek(k) {
      const E = this.game.events;
      this.k = Math.max(0, Math.min(E.length, k));
      this.t = this.done ? this.game.total : this.k ? E[this.k - 1].t : 0;
      if (this.done) { this.playing = false; clearTimeout(this.timer); }
      this.wait = null;
      this.renderAll();
    },
    jump(t) {
      const k = this.game.events.findIndex(e => e.t > t);
      if (this.done && k >= 0) this.tab = 'watch';
      this.seek(k < 0 ? this.game.events.length : Math.max(1, k));
      if (!this.done) this.t = t;
    },
    nextPeriod() {
      const g = this.game, p = this.parts.find(x => x.end > this.t + 0.5);
      if (!p || p.end >= g.total) this.seek(g.events.length); else this.jump(p.end);
    },

    // ---------- rendering ----------
    renderAll() { this.renderScore(); this.renderBody(); this.renderControls(); },
    renderControls() {
      if (!this.el) return;
      this.el.querySelectorAll('.gc-speed').forEach(b => b.classList.toggle('on', !this.done && +b.dataset.speed === (this.playing ? this.speed : 0)));
      this.el.querySelectorAll('.gc-tabs [data-tab]').forEach(b => { b.classList.toggle('active', b.dataset.tab === this.tab); });
      this.el.querySelectorAll('[data-act="next"], [data-act="end"]').forEach(b => { b.hidden = this.done; });
      this.el.querySelector('[data-act="restart"]').hidden = !this.done;
      this.el.querySelectorAll('.gc-speed').forEach(b => { b.hidden = this.done; });
    },
    // "Q3 4:12" from a time in the game.
    when(t) { const p = this.parts[this.partAt(t)]; return { label: p.short, left: mmss(p.end - t) }; },
    last() { return this.game.events[this.k - 1] || null; },
    renderScore() {
      const e = this.last(), g = this.game, w = this.when(this.t);
      const set = (id, v, lead) => { const el = this.el.querySelector(id); if (el.textContent !== String(v)) el.textContent = v; el.parentElement.classList.toggle('behind', this.done && !lead); };
      const a = e ? e.a : 0, h = e ? e.h : 0;
      set('#gcAway', a, a > h); set('#gcHome', h, h > a);
      this.el.querySelector('#gcClock').textContent = this.done ? (g.ot ? 'Final/OT' : 'Final') : `${w.label} ${w.left}`;
      this.el.querySelector('#gcTimeFill').style.width = `${Math.min(100, this.t / g.total * 100)}%`;
    },
    row(e) {
      const g = this.game, s = scoring(e), side = e.side ? g.meta[e.side].school : '', big = e.tags.some(t => ['run', 'buzzer', 'winner', 'injury', 'overtime'].includes(t)) || e.type === 'end' || e.type === 'final';
      return `<li class="${s ? 'score' : ''}${big ? ' hot' : ''}"><time>${['end', 'final', 'start'].includes(e.type) ? '' : this.when(Math.max(0, e.t - 0.01)).left}</time>${side ? this.disc(side, 20) : '<i class="gc-disc none"></i>'}<span>${esc(e.text)}</span>${s ? `<b>${e.a}–${e.h}</b>` : ''}</li>`;
    },
    shown() { return this.game.events.slice(0, this.k).filter(e => !e.silent); },

    renderBody() {
      const body = this.el.querySelector('#gcBody');
      this.court = null;
      if (this.tab === 'watch') { body.innerHTML = '<div class="gc-cols"><div><div id="gcCourt"></div><div id="gcFinal"></div><ol class="gc-feed" id="gcFeed"></ol></div><div class="gc-side" id="gcSide"></div></div>'; this.mountCourt(); this.renderWatch(); }
      else if (this.tab === 'box') body.innerHTML = this.boxHtml();
      else if (this.tab === 'team') body.innerHTML = this.teamStatsHtml();
      else body.innerHTML = this.playsHtml();
      this.renderControls();
    },
    renderWatch() {
      const q = id => this.el.querySelector(id);
      if (!q('#gcFeed')) return;
      const g = this.game, box = this.liveBox();
      q('#gcFinal').innerHTML = this.done ? this.finalHtml() : '';
      q('#gcFeed').innerHTML = this.shown().slice(-14).reverse().map(e => this.row(e)).join('') || `<li><span>${this.pregameLine()}</span></li>`;
      const best = s => {
        const l = g.lines[s].map(p => ({ p, b: box[s][p.id] })).filter(x => x.b.pts || x.b.reb || x.b.ast).sort((x, y) => y.b.pts - x.b.pts || y.b.reb - x.b.reb).slice(0, 6);
        return `<table class="gc-box mini"><thead><tr><th>${esc(g.meta[s].school)}</th><th>Pts</th><th>Reb</th><th>Ast</th></tr></thead><tbody>${l.map(({ p, b }) => `<tr><td>${this.who(p)}</td><td><b>${b.pts}</b></td><td>${b.reb}</td><td>${b.ast}</td></tr>`).join('')}</tbody></table>`;
      };
      q('#gcSide').innerHTML = best('away') + best('home') + this.wpHtml() + this.tickerHtml();
    },
    who(p) { return this.opts.linked && !this.opts.linked(p.id) ? `<span class="gc-who">${esc(p.name)}</span>` : `<button type="button" class="gc-who clickable-player" data-player="${esc(p.id)}">${esc(p.name)}</button>`; },
    pregameLine() {
      const m = this.game.meta, s = m.spread;
      return !s || Math.abs(s) < 0.5 ? 'Tip-off.' : `Tip-off. ${esc(s > 0 ? m.home.school : m.away.school)} favored by ${Math.abs(s).toFixed(1)}.`;
    },
    playsHtml() {
      const g = this.game, by = [];
      this.shown().forEach(e => { const i = Math.max(e.type === 'start' ? this.partAt(e.t + 0.1) : 0, this.partAt(e.t)); (by[i] = by[i] || []).push(e); });
      return by.map((l, i) => `<details class="gc-period"${i === by.length - 1 ? ' open' : ''}><summary>${esc(this.parts[i].label)}<b>${l[l.length - 1].a}–${l[l.length - 1].h}</b></summary><ol class="gc-feed">${l.slice().reverse().map(e => this.row(e)).join('')}</ol></details>`).reverse().join('') || '<p class="gc-empty">The game is about to tip off.</p>';
    },

    liveBox() { return LiveCore.boxAt(this.game, this.k); },
    boxHtml() {
      const g = this.game, box = this.liveBox(), frac = this.done ? 1 : Math.min(1, this.t / g.total);
      const at = p => { const l = g.events.slice(0, this.k).filter(e => e.t <= p.end), e = l[l.length - 1]; return e ? [e.a, e.h] : [0, 0]; };
      const cum = this.parts.map(at), per = this.parts.map((p, i) => [0, 1].map(k => cum[i][k] - (i ? cum[i - 1][k] : 0))), tot = this.last() ? [this.last().a, this.last().h] : [0, 0];
      const qt = `<table class="gc-box tight"><thead><tr><th></th>${this.parts.map(p => `<th>${esc(p.short)}</th>`).join('')}<th>T</th></tr></thead><tbody>${['away', 'home'].map((s, k) => `<tr><td><b>${esc(g.meta[s].school)}</b></td>${per.map(x => `<td>${x[k]}</td>`).join('')}<td><b>${tot[k]}</b></td></tr>`).join('')}</tbody></table>`;
      const side = s => {
        const lines = g.lines[s].slice().sort((x, y) => (y.starter - x.starter) || (y.min - x.min));
        const t = { pts: 0, fgm: 0, fga: 0, threePm: 0, threePa: 0, ftm: 0, fta: 0, oreb: 0, reb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0 };
        const cells = b => `<td><b>${b.pts}</b></td><td>${b.reb}</td><td>${b.ast}</td><td>${b.stl}</td><td>${b.blk}</td><td>${b.tov}</td><td>${b.fgm}-${b.fga}</td><td>${b.threePm}-${b.threePa}</td><td>${b.ftm}-${b.fta}</td><td>${b.oreb}</td><td>${b.pf}</td>`;
        const rows = lines.map((p, i) => {
          const b = box[s][p.id];
          Object.keys(t).forEach(k => { t[k] += b[k]; });
          const cut = p.starter && lines[i + 1] && !lines[i + 1].starter;
          return `<tr class="${cut ? 'cut' : ''}${p.min ? '' : ' gc-dnp'}"><td>${this.who(p)}${p.starter ? '<span class="gc-starter" title="Starter" aria-label="Starter">S</span>' : ''} <small>${esc(p.pos)}</small></td>${p.min ? `<td>${Math.round(p.min * frac)}</td>${cells(b)}` : '<td colspan="12" class="gc-dnp-cell">Did not play</td>'}</tr>`;
        }).join('');
        return `<section class="gc-box-team"><h3>${esc(g.meta[s].school)}</h3><div class="gc-scroll"><table class="gc-box"><thead><tr><th>Player</th><th>Min</th><th>Pts</th><th>Reb</th><th>Ast</th><th>Stl</th><th>Blk</th><th>TO</th><th>FG</th><th>3P</th><th>FT</th><th>OReb</th><th>PF</th></tr></thead>
          <tbody>${rows}<tr class="gc-total"><td>Total</td><td></td>${cells(t)}</tr><tr class="gc-total pct"><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td>${pct1(t.fgm, t.fga)}</td><td>${pct1(t.threePm, t.threePa)}</td><td>${pct1(t.ftm, t.fta)}</td><td></td><td></td></tr></tbody></table></div></section>`;
      };
      return (this.done ? this.finalHtml() : '') + qt + side('away') + side('home');
    },
    teamTotals() {
      const g = this.game, box = this.liveBox();
      const out = {};
      ['home', 'away'].forEach(s => {
        const t = { pts: 0, fgm: 0, fga: 0, threePm: 0, threePa: 0, ftm: 0, fta: 0, oreb: 0, reb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0, bench: 0 };
        g.lines[s].forEach(p => { const b = box[s][p.id]; Object.keys(b).forEach(k => { t[k] += b[k]; }); if (!p.starter) t.bench += b.pts; });
        out[s] = t;
      });
      let lh = 0, la = 0, lc = 0, prev = 0;
      g.events.slice(0, this.k).forEach(e => { const m = e.h - e.a; lh = Math.max(lh, m); la = Math.max(la, -m); if (prev !== 0 && m !== 0 && Math.sign(m) !== Math.sign(prev)) lc++; if (m !== 0) prev = m; });
      out.home.lead = lh; out.away.lead = la; out.leadChanges = lc;
      return out;
    },
    teamStatsHtml() {
      const t = this.teamTotals(), A = t.away, H = t.home, g = this.game, f = x => `${(x * 100).toFixed(1)}%`;
      const row = ([label, a, h, fmt, low]) => {
        const sum = a + h || 1, better = low ? [a < h, h < a] : [a > h, h > a];
        return `<div class="gc-stat"><span class="${better[0] ? 'best' : ''}">${fmt ? fmt(a) : a}</span><small>${label}</small><span class="${better[1] ? 'best' : ''}">${fmt ? fmt(h) : h}</span><div class="gc-stat-bar"><i class="a" style="width:${a / sum * 100}%"></i><i class="h" style="width:${100 - a / sum * 100}%"></i></div></div>`;
      };
      return `<div class="gc-stats"><div class="gc-stats-head"><b>${esc(g.meta.away.school)}</b><b>${esc(g.meta.home.school)}</b></div>${[['Field goals', pct(A.fgm, A.fga), pct(H.fgm, H.fga), f], ['Threes', pct(A.threePm, A.threePa), pct(H.threePm, H.threePa), f], ['Free throws', pct(A.ftm, A.fta), pct(H.ftm, H.fta), f], ['Rebounds', A.reb, H.reb], ['Offensive rebounds', A.oreb, H.oreb], ['Assists', A.ast, H.ast], ['Steals', A.stl, H.stl], ['Blocks', A.blk, H.blk], ['Turnovers', A.tov, H.tov, null, 1], ['Fouls', A.pf, H.pf, null, 1], ['Bench points', A.bench, H.bench], ['Largest lead', A.lead, H.lead]].map(row).join('')}<p class="gc-note">${t.leadChanges} lead change${t.leadChanges === 1 ? '' : 's'}</p></div>`;
    },

    wpHtml() {
      const g = this.game, W = 320, H = 110, pts = [[0, g.pregameWp]].concat(g.events.slice(0, this.k).map(e => [e.t, e.wp]));
      const x = t => (t / g.total) * W, y = p => (1 - p) * H, line = pts.map(([t, p], i) => `${i ? 'L' : 'M'}${x(t).toFixed(1)},${y(p).toFixed(1)}`).join('');
      const cur = pts[pts.length - 1][1], lead = cur >= 0.5 ? 'home' : 'away', p = Math.round((lead === 'home' ? cur : 1 - cur) * 100);
      return `<section class="gc-card"><div class="gc-card-head"><h3>Win probability</h3><span><b>${p >= 100 ? '>99' : p}%</b> ${esc(g.meta[lead].school)}</span></div><div class="gc-wp"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Win probability"><line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" class="mid"/><path d="${line} L${x(pts[pts.length - 1][0]).toFixed(1)},${H / 2} L0,${H / 2} Z" class="area"/><path d="${line}" class="line"/></svg><small>${esc(g.meta.home.school)}</small><small>${esc(g.meta.away.school)}</small></div></section>`;
    },
    tickerHtml() {
      const list = this.opts.ticker || [];
      if (!list.length) return '';
      const frac = this.done ? 1 : this.t / this.game.total, shown = list.filter(r => r.at <= frac), left = list.length - shown.length;
      const fresh = shown.filter(r => !this.revealed.has(r.key)); fresh.forEach(r => this.revealed.add(r.key));
      const team = (r, s, won) => `<span class="${won ? 'won' : ''}">${this.disc(r[s], 20)}${r[`${s}Rank`] ? `<small>${r[`${s}Rank`]}</small>` : ''}<span>${esc(r[s])}</span><b>${r[`${s}Score`]}</b></span>`;
      return `<section class="gc-card"><div class="gc-card-head"><h3>Around the country</h3>${left ? `<span>${left} still going</span>` : ''}</div><div class="gc-ticker">${shown.slice().reverse().map(r => `<button type="button" data-other="${esc(r.key)}"${fresh.includes(r) ? ' class="new"' : ''}>${team(r, 'away', r.awayScore > r.homeScore)}${team(r, 'home', r.homeScore > r.awayScore)}</button>`).join('')}</div></section>`;
    },

    // What the final leaves behind, above the plays and the box score.
    finalHtml() {
      const g = this.game, m = g.meta, moments = (g.moments || []).map(i => g.events[i]).filter(e => e && !e.silent).slice(-5);
      const party = m.big >= 1 && m.round === 5 && window.Cutscene && Cutscene.confetti && !this._partied;
      if (party) this._partied = true;
      return `<div class="gc-final">${party ? Cutscene.confetti(60) : ''}<h2>${esc(g.headline).replace(/\d+-\d+/g, x => `<span class="nb">${x}</span>`)}</h2>${m.note ? `<p class="gc-final-note">${esc(m.note)}</p>` : ''}
        ${g.pog ? `<div class="gc-pog">${this.disc(m[g.pog.side].school, 44)}<span><small>Player of the game</small>${this.who({ id: g.pog.id, name: g.pog.name })}<small>${esc(g.pog.line)}</small></span></div>` : ''}
        ${moments.length && this.tab === 'watch' ? `<h3>How it happened</h3><ol class="gc-feed">${moments.map(e => this.row(e).replace('<time>', `<time class="wide">${this.when(Math.max(0, e.t - 0.01)).label} `)).join('')}</ol><h3>Last plays</h3>` : ''}</div>`;
    },
    showTab(tab) { this.tab = tab; this.renderBody(); },

    // ---------- links out ----------
    player(id) {
      if (this.opts.onPlayer) { const go = this.opts.onPlayer; this.close(); go(id); return; }
      if (!window.SimEngine) return;
      this.pause();
      SimEngine.openPlayerModal(id);
    },
    teamPage(school) {
      const go = this.opts.onTeam;
      if (go) { this.close(); go(school); return; }
      if (!window.SimEngine || !SimEngine.goToTeamPage) return;
      this.close();
      SimEngine.goToTeamPage(school);
    },
    openOther(key) {
      const r = (this.opts.ticker || []).find(x => x.key === key);
      if (!r || !window.SimEngine) return;
      const onClose = this.opts.onClose;
      this.opts.onClose = null;
      this.close(true);
      SimEngine.openGame(r.ref, { mode: 'final', onClose });
    },

    // ---------- team colours, read from the logos ----------
    pickColors() {
      const m = this.game.meta;
      ['home', 'away'].forEach(s => {
        const school = m[s].school, el = this.el;
        const apply = c => {
          if (!c || this.el !== el || !el) return;
          this.colors[s] = c;
          el.style.setProperty(`--gc-${s}`, c);
          if (this.tab === 'watch' && el.querySelector('#gcCourt')) this.mountCourt();
          const [r, g, b] = this.hexRgb(c) || [0, 0, 0];
          el.style.setProperty(`--gc-${s}-ink`, 0.299 * r + 0.587 * g + 0.114 * b > 165 ? '#10131a' : '#fff');
          this.fixContrast();
        };
        if (m[s].color) return apply(m[s].color);               // a team with set colours (all-star games)
        if (this._colorCache[school]) return apply(this._colorCache[school]);
        const src = (this.mark(school).match(/src="([^"]+)"/) || [])[1];
        const known = src && window.schoolColorOf ? window.schoolColorOf(src).then(c => c && c.hex) : Promise.resolve(null);
        known.then(c => c || this.colorFromLogo(src)).then(c => { if (c) this._colorCache[school] = c; apply(c); }).catch(() => {});
      });
    },
    // If both teams wear the same colour, the road team's side goes dark.
    fixContrast() {
      const a = this.hexRgb(this.colors.away), h = this.hexRgb(this.colors.home);
      if (!a || !h || !this.el) return;
      if (Math.abs(a[0] - h[0]) + Math.abs(a[1] - h[1]) + Math.abs(a[2] - h[2]) < 70) { this.el.style.setProperty('--gc-away', '#22262f'); this.el.style.setProperty('--gc-away-ink', '#fff'); }
    },
    rgbHsl(r, g, b) {
      r /= 255; g /= 255; b /= 255;
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      let h = 0, s = 0; const l = (max + min) / 2;
      if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
        h /= 6;
      }
      return [h, s, l];
    },
    hslHex(h, s, l) {
      const f = n => { const k = (n + h * 12) % 12; const a = s * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
      return '#' + [f(0), f(8), f(4)].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
    },
    hexRgb(c) { const m = /^#?([0-9a-f]{6})$/i.exec(c || ''); if (!m) return null; const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; },
    colorFromLogo(src) {
      return new Promise(resolve => {
        if (!src || typeof Image === 'undefined') return resolve(null);
        const img = new Image();
        img.onload = () => {
          try {
            const c = document.createElement('canvas');
            c.width = c.height = 32;
            const ctx = c.getContext('2d');
            ctx.drawImage(img, 0, 0, 32, 32);
            const d = ctx.getImageData(0, 0, 32, 32).data;
            const buckets = {};
            for (let i = 0; i < d.length; i += 4) {
              const [r, g, b, al] = [d[i], d[i + 1], d[i + 2], d[i + 3]];
              if (al < 200) continue;
              const max = Math.max(r, g, b), min = Math.min(r, g, b);
              const sat = max ? (max - min) / max : 0;
              if (max < 40 || (sat < 0.25 && max > 200)) continue;        // skip black outlines and white fills
              const key = [r >> 5, g >> 5, b >> 5].join(',');
              const w = 1 + sat * 2;
              const bk = buckets[key] || (buckets[key] = { n: 0, r: 0, g: 0, b: 0 });
              bk.n += w; bk.r += r * w; bk.g += g * w; bk.b += b * w;
            }
            const best = Object.values(buckets).sort((x, y) => y.n - x.n)[0];
            if (!best) return resolve(null);
            const [r, g, b] = [best.r / best.n, best.g / best.n, best.b / best.n];
            // Keep the hue, but settle saturation and lightness so every
            // team's colour reads on a dark page without glaring.
            const [hh, ss, ll] = this.rgbHsl(r, g, b);
            const hex = this.hslHex(hh, Math.min(0.72, ss), Math.max(0.4, Math.min(0.6, ll)));
            resolve(hex);
          } catch (e) { resolve(null); }
        };
        img.onerror = () => resolve(null);
        img.src = src;
      });
    }
  };

  window.GameCenter = GC;
})();

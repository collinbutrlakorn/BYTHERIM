// ============================================================
// The NBA RP page (admin only until launch).
//
// Rosters live in the admin-only database, never in this public repo. An
// admin adds the file once; after that every device he signs in on gets it.
// The season itself is saved in this browser, in its own database, and is
// tied to the NCAA RP's save by date: playing an NBA day plays college and
// high school up to the same day, and a college season that's further along
// pulls the NBA up to it when this page opens.
// ============================================================
(function (root) {
  const S = root.NBASeason, G = root.NBAGame, T = root.NBAStats, Cal = root.CalendarCore;
  const { B } = G, DAY = S.DAY, ROSTERS = 'league/nbarp';
  const $ = id => document.getElementById(id);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dt = t => new Date(t), iso = t => dt(t).toISOString().slice(0, 10), longDay = t => `${WD[dt(t).getUTCDay()]}, ${MON[dt(t).getUTCMonth()]} ${dt(t).getUTCDate()}`;
  const clock = m => `${((Math.floor(m / 60) + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')}`, ampm = m => `${clock(m)} ${m >= 720 ? 'PM' : 'AM'}`;
  const ord = n => `${n}${[, 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th'}`;
  const f1 = v => (v == null ? '–' : (+v).toFixed(1)), pc = (a, b) => (b ? (a / b * 100).toFixed(1) : '–'), pcs = v => (v == null || v === '' ? '–' : (v * 100).toFixed(1));
  const money = v => (v == null ? '–' : `$${(+v).toFixed(1)}M`), sgn = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`, kl = v => (v > 0 ? 'up' : v < 0 ? 'down' : '');
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } } };

  const TABS = [['', 'Tonight'], ['scores', 'Scores'], ['race', 'The Race'], ['teams', 'Teams'], ['players', 'Players'], ['stats', 'Stats'], ['news', 'News'], ['playoffs', 'Playoffs'], ['awards', 'Awards'], ['history', 'History']];
  const ALSO = { team: 'teams', player: 'players', game: 'scores', series: 'playoffs', class: 'players', lottery: 'playoffs' };

  const UI = {
    L: null, data: null, dbx: null, busy: false, note: '', ncaa: null, view: null, cache: {}, find: null, watch: null,

    // ---------- opening the page ----------
    async start() {
      this.dbx = this.openDb();
      if (root.NBAMoments) NBAMoments.UI = this;
      const main = $('main');
      main.addEventListener('click', e => this.click(e));
      main.addEventListener('change', e => this.change(e));
      main.addEventListener('submit', e => { e.preventDefault(); this.change(e); });
      $('nbaBand').addEventListener('click', e => this.click(e));
      document.addEventListener('click', e => { if (!e.target.closest('.app-menu-wrap')) this.menu(false); });
      document.addEventListener('keydown', e => { if (e.key === 'Escape') this.menu(false); });
      root.addEventListener('hashchange', () => { this.render(); root.scrollTo(0, 0); });
      // Back from the NCAA RP in another tab: catch up if it moved.
      root.addEventListener('focus', async () => {
        if (this.busy || !this.L) return;
        const was = this.ncaa && this.ncaa.next, at = this.L.date;
        await this.readNcaa();
        if (this.ncaa && this.ncaa.next !== was && !this.busy) { this.busy = true; try { await this.follow(); } finally { this.busy = false; } if (this.L.date !== at) { this.view = null; this.render(); } else this.bar(); }
        this.draftHeld();
      });
      if (root.__NBA_OPEN) return this.open(true);
      let asked = false;
      if (root.BTR && BTR.whenAdmin) BTR.whenAdmin(on => { if (on && !asked) { asked = true; this.open(true); } else if (!on && !asked) this.soon(); else if (!on) { asked = false; this.L = null; this.soon(); } });
      else this.soon();
    },
    openDb() {
      if (typeof Dexie === 'undefined') return null;
      const d = new Dexie('ByTheRimNBA');
      d.version(1).stores({ save: 'id', games: 'id, d, h, a' });
      return d;
    },
    soon() {
      $('nbaBand').hidden = true;
      $('main').innerHTML = `<section class="nba-soon"><img src="nbarplogo.png" alt="BYTHERIM NBA RP" width="600" height="143"><h1>Coming soon</h1><p>The next stage of the RP is being built.</p><p><a class="nba-btn" href="./">Back to the RP</a></p></section>`;
    },
    async open() {
      $('nbaBand').hidden = false;
      $('main').innerHTML = '<p class="nba-wait">Loading the league…</p>';
      try {
        if (this.dbx) {
          const s = await this.dbx.save.get('league'), d = await this.dbx.save.get('rosters');
          this.L = s ? s.v : null; this.data = d ? d.v : null;
        }
        if (!this.data && root.Cloud && Cloud.admin) {
          const got = await Cloud.getBlob(ROSTERS).catch(e => { console.warn('Rosters:', e); return null; });
          if (got) { this.data = JSON.parse(got.text); await this.keep('rosters', this.data); }
        }
      } catch (e) { console.warn('Opening the NBA save:', e); }
      if (this.L && S.upgrade(this.L)) await this.keep('league', this.L);
      if (!this.data && !this.L) return this.askFile();
      await this.readNcaa();
      if (!this.L) await this.fresh();
      else await this.follow();
      this.render();
      this.draftHeld();
    },
    async keep(id, v) { if (this.dbx) await this.dbx.save.put({ id, v }); },
    askFile(msg) {
      $('nbaNav').innerHTML = ''; $('nbaWhen').textContent = ''; $('simWeekBtn').hidden = true; $('nbaMenuBtn').hidden = true;
      $('main').innerHTML = `<section class="nba-setup"><h1 class="nba-h1">Add the rosters</h1><p>Choose the NBA RP roster file. It’s kept in your admin database, so you only do this once.</p><p><label class="nba-btn">Choose the file<input type="file" accept=".json,application/json" data-act="file" hidden></label></p><p class="nba-msg" role="status">${esc(msg || '')}</p></section>`;
    },
    async takeFile(file) {
      let d;
      try { d = JSON.parse(await file.text()); } catch (e) { return this.askFile('That file couldn’t be read.'); }
      if (!d || d.kind !== 'bytherim-nba-rp' || !(d.players || []).length || (d.teams || []).length !== 30) return this.askFile('That isn’t an NBA RP roster file.');
      // The same season's file, sent again: everyone's details change and the
      // games already played stay.
      const keep = !!this.L && this.L.season === d.season && this.L.date != null && confirm('Keep your season and update the players? Cancel to start the season over instead.');
      if (this.L && !keep && this.L.date != null && !confirm('Start the NBA season over with this file?')) return;
      this.data = d; await this.keep('rosters', d);
      let warn = '';
      if (root.Cloud && Cloud.admin) await Cloud.putBlob(ROSTERS, JSON.stringify(d)).catch(e => { console.warn('Saving the rosters:', e); warn = 'The rosters were saved in this browser only.'; });
      $('simWeekBtn').hidden = false; $('nbaMenuBtn').hidden = false;
      await this.readNcaa();
      if (keep) { this.update(d); await this.keep('league', this.L); } else await this.fresh();
      this.note = warn;
      location.hash = '#/'; this.render();
    },
    update(d) {
      d.players.concat(d.fa || []).forEach(n => { const p = this.L.players[n.id]; if (p) ['ht', 'wt', 'ws', 'dob', 'col', 'hist', 'hon'].forEach(k => { if (n[k] !== undefined) p[k] = n[k]; }); });
      this.cache = {};
    },
    async fresh() {
      this.L = S.create(this.data, { link: this.ncaa ? this.ncaa.id : null, now: Date.now() });
      this.cache = {}; this.view = null; this.opened = false;
      if (this.dbx) await this.dbx.games.clear();
      await this.follow(); await this.keep('league', this.L);
    },

    // ---------- the college save ----------
    async readNcaa() {
      this.ncaa = null;
      try {
        if (typeof db === 'undefined' || !db.leagueState) return;
        const s = await db.leagueState.get(1);
        if (!s || !(await db.teams.count())) return;
        const next = !s.ncaaDone && s.nextSim ? s.nextSim.t : null;
        this.ncaa = { id: s.intlSeed || 1, year: s.currentYear, next, done: !!s.ncaaDone };
      } catch (e) { /* no college save in this browser */ }
    },
    linked() { const n = this.ncaa, L = this.L; return !!(n && L && n.year === L.season && (!L.link || L.link === n.id)); },
    // The college season is ahead: play the NBA up to it.
    async follow() {
      if (!this.linked()) return;
      if (!this.L.link) this.L.link = this.ncaa.id;
      const D = S.dates(this.L.season), to = this.ncaa.next != null ? this.ncaa.next - DAY : this.ncaa.done ? D.title : null;
      // A college season that hasn't tipped off leaves the NBA at opening night.
      if (to == null || this.ncaa.next <= D.ncaa) return;
      if (S.nextDate(this.L) != null && S.nextDate(this.L) <= to) await this.run(to);
    },
    async pullNcaa(t) {
      if (!this.linked() || this.ncaa.next == null || this.ncaa.next > t || typeof SimWeek === 'undefined') return;
      try {
        const E = await SimWeek.engine();
        await E.simThrough(t); E._spotQueue = [];
        await this.readNcaa();
      } catch (e) { console.warn('Playing college:', e); SimWeek.drop(); this.note = 'College didn’t move. Open the NCAA RP to catch it up.'; }
    },

    // ---------- playing ----------
    async run(to) {
      const rows = [], had = !!this.L.lot;
      let n = 0;
      while (S.nextDate(this.L) != null && S.nextDate(this.L) <= to && n++ < 400) {
        const r = S.playDay(this.L);
        r.games.forEach(x => rows.push({ ...x.g, r: x.r, rest: x.rest }));
        if (n % 12 === 0) { this.veil(`Playing to ${Cal.short(to)}… ${Cal.short(r.date)}`); await new Promise(res => setTimeout(res, 0)); }
      }
      if (n > 11) this.veil('');
      this.cache = {};
      // Lottery night: the Draft RP gets the order.
      if (!had && this.L.lot && this.shareDraft) await this.shareDraft('lottery');
      if (this.dbx) { await this.dbx.games.bulkPut(rows); await this.keep('league', this.L); }
      else rows.forEach(g => { (this.mem = this.mem || {})[g.id] = g; });
      return n;
    },
    veil(text) { if (typeof SimWeek !== 'undefined') return SimWeek.veil(text); return Promise.resolve(); },
    async play(to, opts = {}) {
      if (this.busy || !this.L) return;
      const first = S.nextDate(this.L);
      if (first == null) return;
      // The season opens with its own scene, once.
      if (this.L.date == null && !this.opened && root.NBAMoments && NBAMoments.on()) { this.opened = true; NBAMoments.opener(() => this.play(to, opts)); return; }
      this.busy = true; this.note = ''; this.bar();
      const t = to == null ? first : to, seen = (this.L.moments || []).length;
      if (to != null) await this.veil('Simulating…');
      try { await this.run(t); } catch (e) { console.error('Playing the NBA day:', e); this.note = `Couldn’t sim: ${e.message || e}`; }
      await this.veil('');
      this.view = this.L.date;
      if (opts.then) location.hash = opts.then; else if (location.hash.replace(/^#\/?/, '').startsWith('game/')) location.hash = '#/';
      this.render();
      if (root.NBAMoments && !/\/watch$/.test(location.hash)) NBAMoments.after((this.L.moments || []).slice(seen), to != null, this.L.date);
      // College and high school play the same dates.
      await this.readNcaa();
      if (this.linked() && this.ncaa.next != null && this.ncaa.next <= t) { this.note = 'College is playing…'; this.bar(); await this.pullNcaa(t); if (this.note === 'College is playing…') this.note = ''; }
      this.busy = false; this.bar();
    },
    stops() {
      const L = this.L, D = S.dates(L.season), n = S.nextDate(L), out = [];
      if (n == null) return out;
      const add = (t, label) => { if (t > n) out.push([t, label]); };
      if (L.phase === 'season') { add(n + 6 * DAY, 'One week'); add(D.xmas, 'Christmas Day'); add(D.star - 2 * DAY, 'The All-Star break'); add(D.end - DAY, 'The last day of the season'); add(D.end, 'The play-in'); } else out.push([n + 6 * DAY, 'One week']);
      if (!L.lot) add(Math.max(S.lotteryDay(L.season), D.r1), 'The draft lottery');
      if (L.phase !== 'playoffs' || L.round < 3) add(D.finals - DAY, 'The Finals');
      out.push([D.finals + 40 * DAY, 'The championship']);
      return out;
    },

    // ---------- getting around ----------
    go(h) { if (location.hash === h) this.render(); else location.hash = h; },
    click(e) {
      const b = e.target.closest('[data-act]');
      if (!b || b.tagName === 'SELECT' || b.tagName === 'INPUT' || b.tagName === 'FORM') return;
      const a = b.dataset.act, v = b.dataset.v;
      if (this.pagesClick && this.pagesClick(a)) return;
      if (a === 'play') { if (this.L && this.L.phase === 'over') this.summerStep(); else this.play(); }
      else if (a === 'summer') this.summerStep();
      else if (a === 'summer-all') this.finishSummer();
      else if (a === 'summer-sl') this.finishSummerLeague();
      else if (a === 'su-sort') { this.suSort = v; this.render(); } else if (a === 'su-set') { this.suSet = v; this.suSort = null; this.render(); }
      else if (a === 'watch') { const g = this.find1(v); if (!g) return; if (this.L.res[v] || g.su) this.go(`#/game/${v}/watch`); else this.play(g.d, { then: `#/game/${v}/watch` }); }
      else if (a === 'day') { this.view = +v; this.render(); }
      else if (a === 'sort') { const F = this.F(); if (F.sort === v) F.desc = !F.desc; else { F.sort = v; F.desc = v !== 'yrs'; } this.render(); }
      else if (a === 'set') { const F = this.F(); F.set = v; F.sort = T.FIRST[v]; F.desc = true; this.render(); }
      else if (a === 'rule-del') { this.F().rules.splice(+v, 1); this.render(); }
      else if (a === 'find-reset') { this.find = null; this.render(); }
      else if (a === 'preset') this.preset(v);
      else if (a === 'csv') this.csv();
      else if (a === 'more') { this.F().n += 50; this.render(); }
      else if (a === 'speed') { if (this.watch) { this.watch.speed = +v; this.drawWatch(); } }
      else if (a === 'skipq') this.watchSkip(v);
      else if (b.id === 'nbaMenuBtn') this.menu();
      else if (a === 'restart') { this.menu(false); if (confirm('Start the NBA over from 2028-29? Every result so far is erased.')) this.fresh().then(() => this.go('#/')); }
      else if (a === 'newfile') { this.menu(false); const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.onchange = () => i.files[0] && this.takeFile(i.files[0]); i.click(); }
      else if (a === 'scene') { const m = v === 'tipoff' ? { k: 'tipoff' } : this.L.moments[+v]; if (m) NBAMoments.play([m]); }
      else if (a === 'scenes') { Cutscene.setEnabled(!Cutscene.enabled()); this.menu(true); }
      else if (a === 'up') this.backup(); else if (a === 'down') this.restore();
    },
    change(e) {
      const t = e.target, a = t.dataset && t.dataset.act;
      if (a === 'file' && t.files[0]) this.takeFile(t.files[0]);
      else if (a === 'skip' && t.value) this.play(+t.value);
      else if (a === 'date' && t.value) { this.view = Date.parse(`${t.value}T00:00:00Z`); this.render(); }
      else if (a === 'goto') this.go(t.value);
      else if (a === 'lu') { this.LU()[t.name] = t.value; this.render(); }
      else if (a === 'pf') { this.plist = { ...(this.plist || {}), [t.name]: t.value }; this.render(); }
      else if (a === 'ff') { this.F()[t.name] = t.value; this.render(); }
      else if (a === 'search') {
        const q = t.querySelector('input').value, r = T.parse(q), F = this.F();
        Object.assign(F, { team: '', conf: '', pos: '', exp: '', deal: '' }, r.f); F.q = q; F.preset = ''; F.name = r.name; F.rules = r.rules; F.n = 50;
        if (r.rules.length) { const k = r.rules[r.rules.length - 1].k; if (T.SETS[F.set][1].includes(k)) { F.sort = k; F.desc = r.rules[r.rules.length - 1].op === '>='; } }
        this.render();
      } else if (a === 'rule') { const f = t, k = f.k.value, n = parseFloat(f.v.value); if (Number.isFinite(n)) { this.F().rules.push({ k, op: f.op.value, v: (T.COL[k] || [])[2] === '%' ? n / 100 : n }); this.render(); } }
    },
    menu(on) {
      const m = $('nbaMenu'), open = on == null ? !m.classList.contains('open') : on;
      if (open) m.innerHTML = `<div class="app-menu-group"><span class="app-menu-label">Save</span><button type="button" data-act="up">Save to my account</button><button type="button" data-act="down">Load from my account</button><p class="app-menu-note" id="nbaMenuNote">${this.L && this.linked() ? 'Moves with your NCAA RP save.' : 'Not tied to an NCAA RP save.'}</p></div><div class="app-menu-group"><span class="app-menu-label">League</span><button type="button" data-act="scenes">Cutscenes: ${root.Cutscene && Cutscene.enabled() ? 'On' : 'Off'}</button><button type="button" data-act="newfile">Add a new roster file</button><button type="button" data-act="restart">Start the season over</button></div>`;
      m.classList.toggle('open', open); $('nbaMenuBtn').setAttribute('aria-expanded', open);
    },
    cloudPath() { return root.Cloud && Cloud.user && Cloud.admin ? `league/nbarp-${Cloud.user.uid}` : null; },
    async backup() {
      const say = t => { const n = $('nbaMenuNote'); if (n) n.textContent = t; }, path = this.cloudPath();
      if (!path) return say('Sign in first.');
      say('Saving…');
      try { await Cloud.putBlob(path, JSON.stringify({ L: this.L, games: this.dbx ? await this.dbx.games.toArray() : [] })); say('Saved to your account.'); } catch (e) { say(`Couldn’t save: ${e.message || e}`); }
    },
    async restore() {
      const say = t => { const n = $('nbaMenuNote'); if (n) n.textContent = t; }, path = this.cloudPath();
      if (!path) return say('Sign in first.');
      say('Loading…');
      try {
        const got = await Cloud.getBlob(path);
        if (!got) return say('Nothing saved yet.');
        const x = JSON.parse(got.text);
        this.L = x.L; S.upgrade(this.L); this.cache = {}; this.view = null;
        if (this.dbx) { await this.dbx.games.clear(); await this.dbx.games.bulkPut(x.games); await this.keep('league', this.L); }
        this.menu(false); this.render();
      } catch (e) { say(`Couldn’t load: ${e.message || e}`); }
    },
    bar() {
      const L = this.L, n = L && S.nextDate(L), b = $('simWeekBtn');
      if (!L) return;
      const [tab] = this.route(), on = ALSO[tab] || tab;
      const summer = L.off || L.phase === 'over' || L.lastOff ? [['offseason', 'Offseason']] : [], step = this.summerNext && this.summerNext();
      $('nbaNav').innerHTML = TABS.concat(summer).map(([k, t]) => `<a href="#/${k}"${k === on ? ' class="active" aria-current="page"' : ''}>${t}</a>`).join('') + '<a href="./ncaa.html">NCAA <span aria-hidden="true">&nearr;</span></a><a href="./draft.html">Draft <span aria-hidden="true">&nearr;</span></a>';
      const D = S.dates(L.season);
      $('nbaWhen').textContent = this.note || `${L.label} · ${L.phase === 'over' ? (L.off ? 'Offseason' : 'Season over') : L.phase === 'playoffs' ? (S.ROUNDS[L.round] || 'Playoffs') : L.phase === 'playin' ? 'Play-in' : n >= D.star - DAY && n <= D.star ? 'All-Star weekend' : L.date == null ? 'Opening night' : 'Regular season'}`;
      b.textContent = this.busy ? 'Simulating…' : step ? this.summerLabel(step) : n == null ? 'Season over' : `Play ${Cal.long(n)}`;
      b.disabled = this.busy || (n == null && !step); b.classList.toggle('busy', this.busy); b.hidden = false; $('nbaMenuBtn').hidden = false; $('nbaMenuBtn').dataset.act = 'menu';
    },
    route() { return decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/'); },
    async render() {
      if (!this.L) return;
      if (this.watch) { clearTimeout(this.watch.timer); this.watch = null; }
      // Which league this is: 30 teams, or 32 once it has grown.
      S.era(this.L.season);
      this.bar();
      const [tab, a, b] = this.route(), fn = { '': 'tonight', scores: 'scores', race: 'race', teams: 'teams', team: 'team', players: 'players', player: 'player', stats: 'stats', playoffs: 'playoffs', series: 'series', awards: 'awards', history: 'history', game: 'game', offseason: 'offseason', news: 'news', class: 'classPage', lottery: 'lotteryPage' }[tab] || (!tab && this.L.off ? 'offseason' : 'tonight');
      const tick = (this.tick = (this.tick || 0) + 1);
      let html;
      try { html = await this[fn](a, b); } catch (e) { console.error(e); html = `<p class="nba-wait">This page couldn’t be drawn: ${esc(e.message)}</p>`; }
      if (tick !== this.tick) return;           // somewhere else by now
      $('main').innerHTML = html;
      const on = document.querySelector('.day-strip .on, .cs-logos .on');
      if (on && on.parentElement.scrollWidth > on.parentElement.clientWidth) on.parentElement.scrollLeft = on.offsetLeft - on.parentElement.clientWidth / 2 + on.offsetWidth / 2;
      // On a phone the menus scroll sideways: keep the open one in view.
      document.querySelectorAll('#nbaNav .active, .sub-tabs .on, .yr-strip .on').forEach(x => { const q = x.parentElement; if (q.scrollWidth > q.clientWidth) q.scrollLeft = x.offsetLeft - q.offsetLeft - q.clientWidth / 2 + x.offsetWidth / 2; });
      if (tab === 'game' && b === 'watch') this.startWatch(a);
    },

    // ---------- small pieces ----------
    logo(t, n = 24) { const i = S.info(t); return i ? `<i class="nl" style="--n:${n}px"><img src="../nbalogos/${encodeURIComponent(i.logo)}.png" alt="" loading="lazy"></i>` : `<i class="nl none" style="--n:${n}px"></i>`; },
    team1(t, n) { const i = S.info(t); return `<a class="tl" href="#/team/${t}">${this.logo(t, n)}<span>${esc(i.short)}</span></a>`; },
    rec(t) { const r = this.L.teams[t] && this.L.teams[t].rec; return r ? `${r.w}–${r.l}` : ''; },
    pl(id, short) { const p = this.L.players[id]; if (!p) return ''; const n = p.n.split(' '); return `<a class="pl" href="#/player/${id}">${esc(short && n.length > 1 ? `${n[0][0]}. ${n.slice(1).join(' ')}` : p.n)}</a>`; },
    P() { return Object.values(this.L.players).filter(p => p.t !== 'RET'); },
    // The team a player's season belongs to. Over the summer that's the one he
    // finished it with, wherever he has gone since.
    at(id) { const p = typeof id === 'string' ? this.L.players[id] : id; if (!p) return ''; const c = p.club; return this.L.phase === 'over' && c && c.length ? c[c.length - 1] : S.info(p.t) ? p.t : (c && c[c.length - 1]) || p.was || p.t; },
    clubs(p) { const c = (p.club || []).filter(t => S.info(t)); return c.length ? c : [this.at(p)]; },
    // Every box score he is in this season, oldest first.
    async playerGames(p) { const out = []; for (const t of [...new Set(this.clubs(p))]) if (S.info(t)) out.push(...await this.teamGames(t)); const seen = new Set(); return out.filter(g => !g.star && !seen.has(g.id) && seen.add(g.id) && [...g.r.home.lines, ...g.r.away.lines].some(l => l.id === p.id)).sort((a, b) => a.d - b.d); },
    lg() { return (this.cache.lg = this.cache.lg || T.league(this.L)); },
    lines() {          // this season's columns for everyone who has played
      if (!this.cache.lines) { const m = {}; this.impact(); Object.values(this.L.players).forEach(p => { if (p.st.gp) m[p.id] = T.line(this.L, p, p.st, this.lg()); }); this.cache.lines = m; }
      return this.cache.lines;
    },
    // The impact numbers, worked out once for each day shown.
    impact() {
      const L = this.L;
      if (!this.cache.imp) { this.cache.imp = S.impact.table(L); Object.defineProperty(L, 'imp', { value: this.cache.imp, enumerable: false, configurable: true, writable: true }); }
      return this.cache.imp;
    },
    started() { return this.L.date != null; },
    last(p) { return (p.hist || [])[p.hist.length - 1]; },
    // Scoring, rebounding and assist leaders, among players on pace for the 65-game rule.
    // The season n back, as it's written on a player's record.
    past(n) { const y = this.L.season - n; return `${y}-${String(y + 1).slice(2)}`; },
    leaders(k, n = 5) {
      const X = this.lines(), L = this.L;
      if (!this.started()) return this.P().filter(p => p.t !== 'FA' && this.last(p) && this.last(p).y === this.past(1) && this.last(p).gp >= 50).sort((a, b) => this.last(b)[k] - this.last(a)[k]).slice(0, n).map(p => [p.id, this.last(p)[k]]);
      return Object.keys(X).filter(id => { const p = L.players[id], t = L.teams[p.t] || L.teams[p.was]; return t && X[id].gp >= Math.min(58, (t.rec.w + t.rec.l) * 0.7); }).sort((a, b) => X[b][k] - X[a][k]).slice(0, n).map(id => [id, X[id][k]]);
    },
    find1(id) { const L = this.L, su = (L.off || L.lastOff || {}).summer, sg = su && su.sched && su.sched.find(g => g.id === id); if (sg) return sg; return L.sched.find(g => g.id === id) || (L.po && L.po.played.concat(L.po.next).find(g => g.id === id)) || (id === `${L.season}-star` && L.star && L.star.done ? { id, d: S.dates(L.season).star, h: 'WEST', a: 'EAST', m: 1200, star: 1 } : null); },
    async box(id) { return this.dbx ? this.dbx.games.get(id) : (this.mem || {})[id]; },
    async teamGames(t) { const k = `tg${t}`; if (this.cache[k]) return this.cache[k]; const l = this.dbx ? (await this.dbx.games.where('h').equals(t).toArray()).concat(await this.dbx.games.where('a').equals(t).toArray()) : Object.values(this.mem || {}).filter(g => g.h === t || g.a === t); return (this.cache[k] = l.filter(g => !g.su).sort((a, b) => a.d - b.d)); },
    h1(t, sub) { return `<header class="nba-head"><h1 class="nba-h1">${t}</h1>${sub ? `<p>${sub}</p>` : ''}</header>`; },
    h2(t, side) { return `<div class="nba-h2"><h2>${t}</h2>${side || ''}</div>`; },
    tabs(base, list, on) { return `<nav class="sub-tabs">${list.map(([k, t]) => `<a href="${base}${k ? `/${k}` : ''}"${k === on ? ' class="on" aria-current="page"' : ''}>${t}</a>`).join('')}</nav>`; },
    table(head, rows, cls = '') { return `<div class="nt-wrap"><table class="nt ${cls}"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`; },
    tr(cells, cls) { return `<tr${cls ? ` class="${cls}"` : ''}>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`; },

    // ---------- Tonight ----------
    days() {
      const L = this.L, D = S.dates(L.season);
      if (!this.cache.days) { const s = new Set(L.sched.map(g => g.d)); [D.star - DAY, D.star].forEach(d => s.add(d)); if (L.po) L.po.played.concat(L.po.next).forEach(g => s.add(g.d)); this.cache.days = [...s].sort((a, b) => a - b); }
      return this.cache.days;
    },
    strip(v) {
      const all = this.days(), next = S.nextDate(this.L), lo = all[0], hi = all[all.length - 1], from = Math.max(lo, Math.min(v - 3 * DAY, hi - 6 * DAY)), list = Array.from({ length: 7 }, (_, i) => from + i * DAY), has = new Set(all);
      const btn = (t, txt, lab) => `<button type="button" class="day-step" data-act="day" data-v="${t}" aria-label="${lab}"${t < lo || t > hi ? ' disabled' : ''}>${txt}</button>`;
      const prev = all.filter(d => d < v).pop(), nxt = all.find(d => d > v);
      return `<div class="day-bar"><span class="day-month">${MON[dt(v).getUTCMonth()]}</span>${btn(prev == null ? lo - 1 : prev, '‹', 'Earlier')}<div class="day-strip">${list.map(d => `<button type="button" data-act="day" data-v="${d}" class="${d === v ? 'on' : ''}${next == null || d < next ? ' past' : ''}${has.has(d) ? '' : ' off'}"${d === v ? ' aria-current="date"' : ''}><small>${WD[dt(d).getUTCDay()].slice(0, 3)}</small><b>${dt(d).getUTCDate()}</b></button>`).join('')}</div>${btn(nxt == null ? hi + 1 : nxt, '›', 'Later')}<label class="day-pick"><span class="vh">Pick a date</span><input type="date" data-act="date" value="${iso(v)}" min="${iso(lo)}" max="${iso(hi)}"></label>${next == null ? '' : `<label class="day-jump"><span class="vh">Skip ahead</span><select data-act="skip"><option value="">Skip ahead to…</option>${this.stops().map(([t, l]) => `<option value="${t}">${l}</option>`).join('')}</select></label>`}</div>`;
    },
    day() { const n = S.nextDate(this.L); return this.view != null ? this.view : n != null ? n : this.L.date; },
    want(g) { const L = this.L, w = t => S.pct(L.teams[t].rec) * 10 * Math.min(1, (L.teams[t].rec.w + L.teams[t].rec.l) / 20) + L.draw[t] * (1.2 - 0.6 * Math.min(1, (L.teams[t].rec.w + L.teams[t].rec.l) / 40)) * 0.5; return w(g.h) + w(g.a) - Math.abs(w(g.h) - w(g.a)) * 0.3; },
    poNote(g) {
      const L = this.L;
      if (!g.po) return '';
      if (g.po.k === 'pi') return g.po.key[1] === '1' ? 'Play-in · winner is the 7 seed' : g.po.key[1] === '2' ? 'Play-in · loser is out' : 'Play-in · winner is the 8 seed';
      const s = L.po.series.find(x => x.id === g.po.s), at = [0, 0];
      s.g.slice(0, L.res[g.id] ? g.po.n : g.po.n - 1).forEach(id => { const r = L.res[id], q = this.find1(id); if (r) at[(r.hs > r.as ? q.h : q.a) === s.hi ? 0 : 1]++; });
      const n = S.info(at[0] > at[1] ? s.hi : s.lo).short;
      return `${g.po.name} · ${at[0] === at[1] ? (at[0] ? `Series tied ${at[0]}–${at[1]}` : S.ROUNDS[s.r]) : `${n} ${Math.max(...at) === 4 ? 'wins' : 'leads'} ${Math.max(...at)}–${Math.min(...at)}`}`;
    },
    card(g) {
      const r = this.L.res[g.id], side = (t, s, o) => `<div class="dg-team ${r ? (s > o ? 'win' : 'loss') : ''}"><a class="tl" href="#/team/${t}">${this.logo(t, 24)}<span>${esc(S.info(t).short)}</span></a>${r ? `<b>${s}</b>` : `<small>${this.rec(t)}</small>`}</div>`;
      const note = this.poNote(g);
      return `<article class="dg">${side(g.a, r && r.as, r && r.hs)}${side(g.h, r && r.hs, r && r.as)}<div class="dg-foot"><span>${r ? `Final${r.ot ? `/${r.ot > 1 ? r.ot : ''}OT` : ''}` : esc(g.tv || '')}${note ? `${r || g.tv ? ' · ' : ''}${esc(note)}` : ''}</span>${r ? `<a class="nba-more" href="#/game/${g.id}">Box score</a>` : ''}<button type="button" class="watch-btn" data-act="watch" data-v="${g.id}">Watch</button></div></article>`;
    },
    big(g) {
      const L = this.L, r = L.res[g.id], side = (t, s) => `<a class="bg-side" href="#/team/${t}" style="background:${S.info(t).color}"><i><img src="../nbalogos/${encodeURIComponent(S.info(t).logo)}.png" alt=""></i><span><b>${esc(S.info(t).short)}</b><small>${this.rec(t)}</small></span>${r ? `<em>${s}</em>` : ''}</a>`;
      const out = [g.a, g.h].flatMap(t => S.roster(L, t).filter(p => p.inj && p.r >= 84).map(p => `${p.n} is out`));
      const note = this.poNote(g) || (r ? `Final${r.ot ? '/OT' : ''}` : out.slice(0, 2).join(', ') || `${g.tv ? `${g.tv} · ` : ''}${S.info(g.h).arena}`);
      return `<article class="big-game"><div class="bg-top"><span>Game of the night</span><small>${esc(note)}</small>${r ? `<a class="nba-more" href="#/game/${g.id}">Box score</a>` : ''}<button type="button" class="watch-btn" data-act="watch" data-v="${g.id}">Watch</button></div><div class="bg-sides">${side(g.a, r && r.as)}${side(g.h, r && r.hs)}</div></article>`;
    },
    stat3(line) { return `${line[1]} pts · ${line[2]} reb · ${line[3]} ast`; },
    async tonight() {
      const L = this.L, v = this.day(), D = S.dates(L.season), games = S.gamesOn(L, v).slice().sort((a, b) => a.m - b.m), next = S.nextDate(L), done = next == null || v < next;
      let body = '';
      if (L.phase === 'over' && v === L.date) body += this.champBand();
      if (L.lot && !L.lot.held && (L.moments || []).some(m => m.k === 'lottery' && m.d === v)) { const t = L.lot.winners[0]; body += `<p class="lot-line">${this.logo(t, 34)}<span><b>${esc(S.info(t).short)} won the draft lottery.</b> <a class="nba-more" href="#/playoffs/lottery">See the order</a></span></p>`; }
      if (v === D.star - DAY || v === D.star) body += this.starDay(v);
      else if (!games.length) { const n = this.days().find(d => d > v); body += `<p class="nba-none">No games${v === D.thanks ? ' on Thanksgiving' : v === D.vote ? ' on Election Day' : v === D.eve ? ' on Christmas Eve' : v > D.star && v < D.star + 4 * DAY ? ' during the All-Star break' : v === D.title ? ' on the night of the college championship' : ''}.${n ? ` <button type="button" class="nba-more" data-act="day" data-v="${n}">Next: ${Cal.long(n)}</button>` : ''}</p>`; }
      else {
        const top = games.slice().sort((a, b) => this.want(b) - this.want(a))[0], by = {};
        games.forEach(g => { (by[g.m] = by[g.m] || []).push(g); });
        body += `<ol class="day-line">${Object.keys(by).sort((a, b) => a - b).map(m => { const l = by[m], star = games.length > 1 && l.includes(top) ? top : games.length === 1 ? l[0] : null, rest = l.filter(g => g !== star); return `<li class="${star ? 'now' : ''}"><div class="dl-day"><b>${clock(+m)}</b><small>${+m >= 720 ? 'PM' : 'AM'} ET</small></div><div class="dl-body">${star ? this.big(star) : ''}${rest.length ? `<div class="dl-games">${rest.map(g => this.card(g)).join('')}</div>` : ''}</div></li>`; }).join('')}</ol>`;
      }
      const what = v === D.open ? 'Opening night' : v === D.xmas ? 'Christmas Day' : v === D.end ? 'Last day of the regular season' : '';
      return `${this.strip(v)}<div class="nba-grid"><div>${this.h1(longDay(v), [what, games.length ? `${games.length} game${games.length > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · '))}${body}</div><aside>${done && games.length ? this.topNight(games) : this.toWatch(games)}${this.wire(done ? v : null)}${this.leadBox()}${this.formBox()}${this.injBox()}</aside></div>`;
    },
    topNight(games) {
      const all = games.flatMap(g => { const r = this.L.res[g.id]; return r ? r.top[0].concat(r.top[1]) : []; }).sort((a, b) => b[1] + b[2] * 0.8 + b[3] - a[1] - a[2] * 0.8 - a[3]).slice(0, 5);
      return all.length ? `<section>${this.h2('Best of the night')}<ul class="nl-list">${all.map(x => `<li>${this.logo(this.at(x[0]), 30)}<span>${this.pl(x[0])}<small>${this.stat3(x)}</small></span></li>`).join('')}</ul></section>` : '';
    },
    toWatch(games) {
      const L = this.L, ts = new Set(games.flatMap(g => [g.h, g.a])), X = this.lines();
      const list = this.P().filter(p => ts.has(p.t) && !p.inj).sort((a, b) => b.r - a.r).slice(0, 5);
      return list.length ? `<section>${this.h2('Players to watch')}<ul class="nl-list">${list.map(p => { const x = X[p.id] || this.last(p); return `<li>${this.logo(p.t, 30)}<span>${this.pl(p.id)}<small>${x ? `${f1(x.pts)} pts · ${f1(x.reb)} reb · ${f1(x.ast)} ast` : p.dr && p.dr[0] === L.season ? `Rookie · No. ${p.dr[1]} pick` : p.pos}</small></span></li>`; }).join('')}</ul></section>` : '';
    },
    // How he is going right now, in a line (nothing when there is nothing to say).
    formNote(p) {
      const L = this.L;
      if (p.inj || L.phase !== 'season') return '';
      const h = S.heat(p), out = [];
      if (h) out.push(`${h.k === 'hot' ? 'Hot' : 'Cold'}: ${f1(h.pts)} points on ${h.fg}% over his last five`);
      if (p.nag && p.nag.until >= L.date) out.push(`Playing through ${/^(Sore|Tight|Hip|Jammed)/.test(p.nag.what) ? 'a ' : /^Ill/.test(p.nag.what) ? 'an ' : ''}${S.small(p.nag.what)}`);
      return out.join(' · ');
    },
    formBox() {
      if (this.L.phase !== 'season') return '';
      const all = this.P().filter(p => p.t !== 'FA' && !p.inj).map(p => [p, S.heat(p)]).filter(x => x[1]);
      const pick = (k, min) => all.filter(x => x[1].k === k && x[0].r >= min).sort((a, b) => Math.abs(b[1].d) - Math.abs(a[1].d)).slice(0, 3);
      const list = (title, l) => (l.length ? `<section>${this.h2(title)}<ul class="nl-list">${l.map(([p, h]) => `<li>${this.logo(p.t, 30)}<span>${this.pl(p.id)}<small>${f1(h.pts)} pts on ${h.fg}% over his last five</small></span><em class="${h.k === 'hot' ? 'up' : 'down'}">${h.d > 0 ? '+' : ''}${f1(h.d)}</em></li>`).join('')}</ul></section>` : '');
      return list('Heating up', pick('hot', 78)) + list('Cooling off', pick('cold', 82));
    },
    leadBox() {
      return `<section>${this.h2(this.started() ? 'League leaders' : 'Last season’s leaders', '<a class="nba-more" href="#/stats/leaders">All</a>')}<ul class="nl-list lead">${[['pts', 'Points'], ['reb', 'Rebounds'], ['ast', 'Assists'], ['stl', 'Steals'], ['blk', 'Blocks']].map(([k, n]) => { const x = this.leaders(k, 1)[0]; return x ? `<li style="--tc:${(S.info(this.L.players[x[0]].t) || {}).color || '#555'}">${this.logo(this.at(x[0]), 30)}<span>${this.pl(x[0])}<small>${n}</small></span><b>${f1(x[1])}</b></li>` : ''; }).join('')}</ul></section>`;
    },
    injBox() {
      const l = this.P().filter(p => p.inj && p.t !== 'FA').sort((a, b) => b.r - a.r).slice(0, 7);
      return l.length ? `<section>${this.h2('Injury report')}<ul class="nl-list">${l.map(p => `<li>${this.logo(p.t, 30)}<span>${this.pl(p.id)}<small>${esc(p.inj.what)}</small></span><em>${S.outlook(this.L, p)}</em></li>`).join('')}</ul></section>` : '';
    },
    // ---------- Scores ----------
    async scores(a) {
      if (a) { const t = Date.parse(`${a}T00:00:00Z`); if (t) this.view = t; }
      const v = this.day(), D = S.dates(this.L.season), games = S.gamesOn(this.L, v).slice().sort((x, y) => x.m - y.m);
      const card = g => {
        const r = this.L.res[g.id], row = (t, s, o, q) => `<div class="dg-team ${r ? (s > o ? 'win' : 'loss') : ''}"><a class="tl" href="#/team/${t}">${this.logo(t, 28)}<span>${esc(S.info(t).short)}</span></a>${r ? `<small class="q">${q.slice(0, 4).map(x => `<i>${x}</i>`).join('')}${q.length > 4 ? `<i>${q.slice(4).reduce((n, x) => n + x, 0)}</i>` : ''}</small><b>${s}</b>` : `<small>${this.rec(t)}</small>`}</div>`;
        const best = r && r.top[0].concat(r.top[1]).sort((x, y) => y[1] + y[2] + y[3] - x[1] - x[2] - x[3])[0], note = this.poNote(g);
        return `<article class="dg wide"><p class="dg-when">${r ? `Final${r.ot ? `/${r.ot > 1 ? r.ot : ''}OT` : ''}` : `${ampm(g.m)} ET${g.tv ? ` · ${esc(g.tv)}` : ''}`}${note ? ` · ${esc(note)}` : ''}</p>${row(g.a, r && r.as, r && r.hs, r && r.q[0])}${row(g.h, r && r.hs, r && r.as, r && r.q[1])}<div class="dg-foot"><span>${best ? `${this.pl(best[0], 1)} ${best[1]} pts, ${best[2]} reb, ${best[3]} ast` : ''}</span><a class="nba-more" href="#/game/${g.id}">${r ? 'Box score' : 'Preview'}</a></div></article>`;
      };
      return `${this.strip(v)}${this.h1('Scores', longDay(v))}${v === D.star || v === D.star - DAY ? this.starDay(v) : games.length ? `<div class="sc-grid">${games.map(card).join('')}</div>` : '<p class="nba-none">No games.</p>'}`;
    },

    // ---------- one game ----------
    side(t) { return t === 'EAST' || t === 'WEST' ? { name: t === 'EAST' ? 'East' : 'West', color: t === 'EAST' ? '#1D42BA' : '#C8102E', star: 1 } : { name: S.info(t).short, color: S.info(t).color }; },
    async game(id, tab) {
      const L = this.L, g = this.find1(id);
      if (!g) return '<p class="nba-none">That game isn’t on the schedule.</p>';
      const su = !!g.su, r = su ? ((L.off || L.lastOff || {}).summer || { res: {} }).res[id] : L.res[id], row = r && await this.box(id), A = this.side(g.a), H = this.side(g.h);
      const logo = (t, x) => (x.star ? '<i class="nl star" style="--n:64px"><img src="../nbalogos/NBA%20logo.png" alt=""></i>' : this.logo(t, 64));
      const head = (w) => `<div class="gm-band"><a class="gm-side" ${A.star ? '' : `href="#/team/${g.a}"`} style="background:${A.color}">${logo(g.a, A)}<span><b>${esc(A.name)}</b><small>${su ? this.suRec(g.a) : this.rec(g.a)}</small></span><em id="gmA">${r && !w ? r.as : ''}</em></a><a class="gm-side home" ${H.star ? '' : `href="#/team/${g.h}"`} style="background:${H.color}">${logo(g.h, H)}<span><b>${esc(H.name)}</b><small>${su ? this.suRec(g.h) : this.rec(g.h)}</small></span><em id="gmH">${r && !w ? r.hs : ''}</em></a></div><p class="gm-info"><a href="${su ? '#/offseason/summer' : `#/scores/${iso(g.d)}`}">${longDay(g.d)}</a> · ${ampm(g.m)} ET${g.tv ? ` · ${esc(g.tv)}` : ''}${g.star ? ' · All-Star Game' : su ? ` · Summer League, ${root.NBAOffseason.EVENTS[g.ev]}${g.round ? ` · ${g.round}` : ''}` : ` · ${esc(S.info(g.h).arena)}`}${g.po ? ` · ${esc(this.poNote(g))}` : ''}</p>`;
      if (!r) return head() + (su ? '<p class="nba-none">This one hasn’t been played yet.</p>' : this.preview(g));
      this.ql = (row && row.r.ql) || 720;
      if (!row) return `${head()}<p class="nba-none">The box score for this game isn’t in this browser.</p>`;
      const tabs = this.tabs(`#/game/${id}`, [['', 'Box score'], ['plays', 'Play by play'], ['team', 'Team stats'], ['watch', 'Watch']], tab || '');
      if (tab === 'watch') return `${head(1)}${tabs}<div id="watchBody"></div>`;
      const q = row.r.away.q.map((_, i) => (i < 4 ? i + 1 : i === 4 ? 'OT' : `${i - 3}OT`));
      const qt = this.table(['', ...q, 'T'], [[A, row.r.away], [H, row.r.home]].map(([x, s]) => this.tr([`<b>${esc(x.name)}</b>`, ...s.q, `<b>${s.score}</b>`])), 'tight');
      if (tab === 'plays') return `${head()}${tabs}${this.plays(row, A, H)}`;
      if (tab === 'team') return `${head()}${tabs}${this.teamBox(row, A, H)}`;
      return `${head()}${tabs}<div class="gm-q">${qt}</div>${this.boxTable(row.r.away, A)}${this.boxTable(row.r.home, H)}${(row.rest || []).length ? `<p class="nba-note">Rested: ${row.rest.map(i => this.pl(i)).join(', ')}</p>` : ''}`;
    },
    boxTable(s, x) {
      const t = T.totals(s), cells = l => [Math.round(l[B.sec] / 60), `<b>${l[B.pts]}</b>`, l[B.orb] + l[B.drb], l[B.ast], l[B.stl], l[B.blk], l[B.tov], `${l[B.fgm]}-${l[B.fga]}`, `${l[B.tpm]}-${l[B.tpa]}`, `${l[B.ftm]}-${l[B.fta]}`, l[B.orb], l[B.pf]];
      const pm = v => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0'), rows = s.lines.slice().sort((a, b) => b.st - a.st || b.l[0] - a.l[0]);
      return `<section>${this.h2(esc(x.name))}${this.table(['Player', 'Min', 'Pts', 'Reb', 'Ast', 'Stl', 'Blk', 'TO', 'FG', '3P', 'FT', 'OReb', 'PF', '+/-'], rows.map((y, i) => this.tr([`${this.pl(y.id)}`, ...cells(y.l), pm(y.l[B.pm])], i === 4 ? 'cut' : '')).concat(this.tr(['Total', ...cells(t).map((v, i) => (i === 0 ? this.ql / 3 + 25 * (s.q.length - 4) : v)), ''], 'sum'), this.tr(['', '', '', '', '', '', '', '', pc(t[B.fgm], t[B.fga]), pc(t[B.tpm], t[B.tpa]), pc(t[B.ftm], t[B.fta]), '', '', ''], 'pct')))}</section>`;
    },
    teamBox(row, A, H) {
      const a = T.totals(row.r.away), h = T.totals(row.r.home), pts = l => [l[B.rm] * 2, l[B.mm] * 2, l[B.tpm] * 3, l[B.ftm]], n = (l, k) => l[B[k]];
      const R = [['Field goals', pc(n(a, 'fgm'), n(a, 'fga')), pc(n(h, 'fgm'), n(h, 'fga')), 1], ['Threes', `${n(a, 'tpm')}-${n(a, 'tpa')}`, `${n(h, 'tpm')}-${n(h, 'tpa')}`], ['Free throws', `${n(a, 'ftm')}-${n(a, 'fta')}`, `${n(h, 'ftm')}-${n(h, 'fta')}`], ['Rebounds', n(a, 'orb') + n(a, 'drb'), n(h, 'orb') + n(h, 'drb'), 1], ['Offensive rebounds', n(a, 'orb'), n(h, 'orb'), 1], ['Assists', n(a, 'ast'), n(h, 'ast'), 1], ['Steals', n(a, 'stl'), n(h, 'stl'), 1], ['Blocks', n(a, 'blk'), n(h, 'blk'), 1], ['Turnovers', n(a, 'tov'), n(h, 'tov'), -1], ['Points at the rim', pts(a)[0], pts(h)[0], 1], ['Points from mid-range', pts(a)[1], pts(h)[1], 1], ['Possessions', row.r.away.poss, row.r.home.poss]];
      return this.table([esc(A.name), '', esc(H.name)], R.map(([k, x, y, w]) => this.tr([w && (+x - +y) * w > 0 ? `<b>${x}</b>` : x, k, w && (+y - +x) * w > 0 ? `<b>${y}</b>` : y])), 'versus');
    },
    // Words for one event of a stored game.
    say(e, row) {
      const L = this.L, mine = e.team ? row.r.home : row.r.away, other = e.team ? row.r.away : row.r.home, nm = (s, i) => { const p = i != null && L.players[s.ids[i]]; return p ? p.n.split(' ').slice(1).join(' ') || p.n : ''; };
      const a = nm(mine, e.a), by = nm(mine, e.b), x = nm(other, e.b);
      return { T: `${a} hits a three${by ? ` (${by} assist)` : ''}`, C: `${a} hits a corner three${by ? ` (${by} assist)` : ''}`, R: `${a} ${e.dunk ? 'throws down a dunk' : 'scores at the rim'}${by ? ` (${by} assist)` : ''}`, M: `${a} makes a jumper${by ? ` (${by} assist)` : ''}`, t: `${a} misses a three`, c: `${a} misses a corner three`, r: x ? `${x} blocks ${a} at the rim` : `${a} misses at the rim`, m: x ? `${x} blocks ${a}’s jumper` : `${a} misses a jumper`, F: `${a} makes a free throw`, f: `${a} misses a free throw`, O: x ? `${x} steals it from ${a}` : `${a} turns it over`, o: `${a} offensive rebound`, d: `${a} rebound`, p: `Foul on ${a}`, H: `${a} leaves with an injury` }[e.code] || '';
    },
    ql: 720,
    ends(q) { return q < 4 ? (q + 1) * this.ql : this.ql * 4 + (q - 3) * 300; },
    period(t) { const M = this.ql, q = t < M * 4 ? Math.min(3, Math.floor(t / M)) : 4 + Math.floor((t - M * 4) / 300), end = this.ends(q), left = Math.max(0, Math.round(end - t)); return { q, label: q < 4 ? `Q${q + 1}` : q === 4 ? 'OT' : `${q - 3}OT`, left: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` }; },
    evRow(e, row) { const p = this.period(Math.max(0, e.t - 0.01)), t = e.team ? row.h : row.a; return `<li class="${e.pts ? 'score' : ''}"><time>${p.left}</time>${this.logo(t, 20)}<span>${esc(this.say(e, row))}</span>${e.pts ? `<b>${e.as}–${e.hs}</b>` : ''}</li>`; },
    plays(row) {
      const E = G.events(row.r.pbp), by = []; let q = 0;
      E.forEach(e => { if (e.code === 'E') { q++; return; } (by[q] = by[q] || []).push(e); });
      return by.map((l, i) => `<details class="pbp"${i === by.length - 1 ? ' open' : ''}><summary>${i < 4 ? `${ord(i + 1)} quarter` : i === 4 ? 'Overtime' : `${ord(i - 3)} overtime`}<b>${l[l.length - 1].as}–${l[l.length - 1].hs}</b></summary><ol class="feed">${l.slice().reverse().map(e => this.evRow(e, row)).join('')}</ol></details>`).reverse().join('');
    },
    // Watching a game: the stored plays, run on a clock.
    async startWatch(id) {
      const row = await this.box(id);
      if (!row || !$('watchBody')) return;
      this.ql = row.r.ql || 720;
      this.watch = { row, E: G.events(row.r.pbp), i: 0, t: 0, speed: 2, done: false, wait: null };
      $('watchBody').innerHTML = `<div class="w-bar"><b id="wClock">Q1 ${this.ql / 60}:00</b><div class="w-speed">${[[0, 'Pause'], [1, 'Slow'], [2, 'Normal'], [8, 'Fast']].map(([v, n]) => `<button type="button" data-act="speed" data-v="${v}">${n}</button>`).join('')}<button type="button" data-act="skipq" data-v="q">Next quarter</button><button type="button" data-act="skipq" data-v="end">Final</button></div></div><div class="w-cols"><div><div id="wCourt"></div><ol class="feed" id="wFeed"></ol></div><div id="wBox"></div></div>`;
      this.watch.E.forEach((e, k) => { e.dunk = this.dunk(k); });
      this.mountCourt();
      this.drawWatch();
      const w = this.watch, A = this.side(row.a), H = this.side(row.h);
      if (w.court) w.wait = w.court.show({ i: 0, kind: 'tip', title: 'Tip-off', sub: `${A.name} at ${H.name}` }, 'normal');
      // On a phone the masthead pushes the floor off the screen: bring the score and court up.
      const bar = document.querySelector('.gm-band');
      if (root.innerWidth < 700 && bar && bar.scrollIntoView) bar.scrollIntoView();
      this.stepWatch();
    },
    mountCourt() {
      const w = this.watch;
      if (!root.Court || !$('wCourt')) return;
      const t = id => ({ color: this.side(id).color, logo: S.info(id) ? `../nbalogos/${encodeURIComponent(S.info(id).logo)}.png` : '' });
      w.court = root.Court.create($('wCourt'), { away: t(w.row.a), home: t(w.row.h) });
    },
    // One stored event in the court's words.
    toPlay(k) {
      const w = this.watch, e = w.E[k], L = this.L;
      if (!e) return null;
      const side = e.team ? 'home' : 'away', mine = e.team ? w.row.r.home : w.row.r.away, other = e.team ? w.row.r.away : w.row.r.home;
      const who = (s, i) => (i != null && L.players[s.ids[i]]) || null, nm = p => (p ? p.n.split(' ').slice(1).join(' ') || p.n : '');
      if (e.code === 'E') {
        if (k === w.E.length - 1) { const h = e.hs > e.as; return { i: k, kind: 'final', side: h ? 'home' : 'away', sub: `${this.side(h ? w.row.h : w.row.a).name} ${Math.max(e.as, e.hs)}–${Math.min(e.as, e.hs)}` }; }
        const n = w.E.slice(0, k + 1).filter(x => x.code === 'E').length;
        return { i: k, kind: 'period', title: n === 2 ? 'Halftime' : n === 4 ? 'Overtime' : n > 4 ? `${ord(n - 3)} overtime` : `End of Q${n}`, sub: `${e.as}–${e.hs}` };
      }
      const shot = 'TCRMtcrm'.includes(e.code), kind = shot ? 'shot' : e.code === 'F' || e.code === 'f' ? 'ft' : { O: 'tov', o: 'reb', d: 'reb', p: 'foul', H: 'injury' }[e.code];
      if (!kind) return null;
      const made = e.pts > 0, zone = { T: 'three', t: 'three', C: 'corner', c: 'corner', R: 'rim', r: 'rim', M: 'mid', m: 'mid' }[e.code];
      const p = who(mine, e.a), q = { i: k, side, kind, zone, made, pts: e.pts, name: nm(p), off: e.code === 'o', dunk: this.dunk(k) };
      if (made && shot) q.helper = nm(who(mine, e.b));
      if (e.code === 'r' || e.code === 'm') q.block = nm(who(other, e.b));
      if (e.code === 'O') q.steal = nm(who(other, e.b));
      if (made) {
        const per = this.period(Math.max(0, e.t - 0.01)), left = Math.max(0, this.ends(per.q) - e.t);
        const mineNow = e.team ? e.hs - e.as : e.as - e.hs;
        // A basket on the horn counts for something when it ties or wins late, or is a long one.
        if (shot && left <= 1 && (per.q >= 3 ? mineNow >= 0 && mineNow - e.pts <= 0 : (e.code === 'T' || e.code === 'C') && (k * 7) % 5 < 2)) q.buzzer = true;
        if (shot && per.q >= 3 && left <= 24 && mineNow > 0 && mineNow - e.pts <= 0 && !w.E.slice(k + 1).some(x => x.pts && (x.team ? x.hs - x.as : x.as - x.hs) >= 0 && x.team !== e.team) && (e.team ? w.row.r.home.score > w.row.r.away.score : w.row.r.away.score > w.row.r.home.score)) q.winner = true;
        // A run: ten or more without an answer.
        let run = 0; for (let j = k; j >= 0; j--) { const x = w.E[j]; if (!x.pts) continue; if (x.team !== e.team) break; run += x.pts; }
        if (run >= 10 && run - e.pts < 10) { q.run = run; q.runTeam = this.side(e.team ? w.row.h : w.row.a).name; }
      }
      return q;
    },
    // Which baskets at the rim were dunks: bigs and wings far more than guards.
    dunk(k) {
      const w = this.watch, e = w.E[k];
      if (!e || e.code !== 'R') return false;
      const p = this.L.players[(e.team ? w.row.r.home : w.row.r.away).ids[e.a]];
      const x = Math.sin((k + 1) * 91.7) * 43758.5453;
      return x - Math.floor(x) < ({ C: 0.42, PF: 0.34, SF: 0.24, SG: 0.15, PG: 0.06 }[p && p.pos] || 0.15);
    },
    animate(was) {
      const w = this.watch;
      if (!w.court) return;
      const list = [];
      for (let i = was; i < w.i; i++) { const p = this.toPlay(i); if (p) list.push(p); }
      if (!list.length) return;
      if (w.speed === 8) { list.forEach(p => w.court.show(p, 'fast')); return; }
      const rank = p => (p.kind === 'final' ? 10 : p.winner || p.buzzer ? 9 : p.kind === 'injury' || p.kind === 'period' ? 8 : p.run ? 7 : p.dunk && p.made ? 6 : p.block ? 5 : p.kind === 'shot' ? (p.made ? 4 : 3) : p.steal ? 3.5 : p.kind === 'ft' ? 2 : 1);
      let top = list[list.length - 1];
      list.forEach(p => { if (rank(p) > rank(top)) top = p; });
      list.forEach(p => { if (p !== top && p.kind === 'shot') w.court.show(p, 'fast'); });
      const hold = w.court.show(top, w.speed === 1 ? 'slow' : 'normal');
      if (hold) w.wait = hold;
    },
    stepWatch() {
      const w = this.watch;
      if (!w || w.done) return;
      const wait = w.wait || 200;
      w.wait = null;
      w.timer = setTimeout(() => {
        if (this.watch !== w) return;
        if (!$('watchBody')) { this.watch = null; return; }
        if (w.speed) {
          const was = w.i;
          if (w.speed === 1 && w.court) { let j = w.i; while (j < w.E.length - 1 && !this.toPlay(j)) j++; w.i = j + 1; w.t = w.E[j].t; } else { w.t += w.speed * 4; while (w.i < w.E.length && w.E[w.i].t <= w.t) w.i++; }
          if (w.i >= w.E.length) w.done = true;
          this.drawWatch(w.i - was);
          if (w.i !== was) this.animate(was);
        }
        this.stepWatch();
      }, wait);
    },
    watchSkip(v) {
      const w = this.watch;
      if (!w) return;
      const q = this.period(w.t).q, to = v === 'end' ? Infinity : this.ends(q);
      w.t = Math.min(to, w.E[w.E.length - 1].t); while (w.i < w.E.length && w.E[w.i].t <= w.t) w.i++;
      if (w.i >= w.E.length) w.done = true;
      w.sig = null; w.wait = null; this.drawWatch(1);
      if (w.court) {
        const plays = []; for (let i = 0; i < w.i; i++) { const p = this.toPlay(i); if (p) plays.push(p); }
        w.court.set(plays);
        const last = plays[plays.length - 1];
        if (last && (last.kind === 'final' || last.kind === 'period')) w.court.show(last, 'normal');
      }
    },
    drawWatch(n) {
      const w = this.watch, seen = w.E.slice(0, w.i), l = seen[seen.length - 1], as = l ? l.as : 0, hs = l ? l.hs : 0, p = this.period(Math.max(0, Math.min(w.t, w.E[w.E.length - 1].t) - 0.01));
      document.querySelectorAll('.w-speed [data-act="speed"]').forEach(b => b.classList.toggle('on', +b.dataset.v === w.speed));
      $('gmA').textContent = as; $('gmH').textContent = hs; $('wClock').textContent = w.done ? 'Final' : `${p.label} ${p.left}`;
      if (!n && w.sig === w.i) return;
      w.sig = w.i;
      $('wFeed').innerHTML = seen.filter(e => e.code !== 'E').slice(-14).reverse().map(e => this.evRow(e, w.row)).join('') || '<li><span>Tip-off.</span></li>';
      // Points, rebounds and assists so far.
      const M = [{}, {}], add = (t, i, k, v = 1) => { if (i == null) return; const x = M[t][i] || (M[t][i] = [0, 0, 0]); x[k] += v; };
      seen.forEach(e => { if (e.pts) { add(e.team, e.a, 0, e.pts); if ('TCRM'.includes(e.code)) add(e.team, e.b, 2); } else if (e.code === 'o' || e.code === 'd') add(e.team, e.a, 1); });
      $('wBox').innerHTML = [[0, w.row.r.away, w.row.a], [1, w.row.r.home, w.row.h]].map(([t, s, id]) => this.table([esc(this.side(id).name), 'Pts', 'Reb', 'Ast'], Object.entries(M[t]).sort((a, b) => b[1][0] - a[1][0] || b[1][1] - a[1][1]).slice(0, 6).map(([i, x]) => this.tr([this.pl(s.ids[i], 1), `<b>${x[0]}</b>`, x[1], x[2]])), 'tight')).join('');
    },
    preview(g) {
      const L = this.L, X = this.lines(), tm = t => T.team(L, t), rank = (k, t, low) => { const v = S.ids().map(i => [i, tm(i)[k]]).sort((a, b) => (low ? a[1] - b[1] : b[1] - a[1])); return ord(v.findIndex(x => x[0] === t) + 1); };
      const a = tm(g.a), h = tm(g.h), met = L.sched.filter(x => x.id !== g.id && L.res[x.id] && ((x.h === g.h && x.a === g.a) || (x.h === g.a && x.a === g.h)));
      const stats = this.started() && a.gp && h.gp ? this.table([esc(S.info(g.a).short), '', esc(S.info(g.h).short)], [['Points', 'pts'], ['Allowed', 'opp', 1], ['Net rating', 'net'], ['FG%', 'fg'], ['3P%', 'p3'], ['Rebounds', 'reb'], ['Turnovers', 'tov', 1]].map(([n, k, low]) => this.tr([`${T.show(k, a[k])} <small>${rank(k, g.a, low)}</small>`, n, `${T.show(k, h[k])} <small>${rank(k, g.h, low)}</small>`])), 'versus') : '';
      const five = t => { const list = S.roster(L, t), out = list.filter(p => p.inj), ok = list.filter(p => !p.inj).map(p => ({ ...p, slot: G.SLOT[p.pos], v: S.seen(p) })).sort((x, y) => y.v - x.v), s = G.bestFive(ok); return `<section>${this.h2(esc(S.info(t).short))}${this.table(['Projected starters', 'Pos', 'Pts', 'Reb', 'Ast'], s.map(p => { const x = X[p.id] || this.last(p) || {}; return this.tr([this.pl(p.id), p.pos, f1(x.pts), f1(x.reb), f1(x.ast)]); }))}${out.length ? `<p class="nba-note">Out: ${out.map(p => `${this.pl(p.id)} (${esc(S.small(p.inj.what))})`).join(', ')}</p>` : ''}</section>`; };
      return `<p class="gm-acts"><button type="button" class="nba-btn" data-act="watch" data-v="${g.id}">Watch</button></p>${stats}<div class="col-2">${five(g.a)}${five(g.h)}</div>${met.length ? `<section>${this.h2('Season series')}<ul class="line-list">${met.map(x => { const r = L.res[x.id]; return `<li><a class="tl" href="#/game/${x.id}"><span>${Cal.short(x.d)} · ${esc(S.info(x.a).short)} ${r.as}, ${esc(S.info(x.h).short)} ${r.hs}</span></a></li>`; }).join('')}</ul></section>` : ''}`;
    },

    // ---------- The Race ----------
    async race(a) {
      const L = this.L, tab = a || '', tabs = this.tabs('#/race', [['', 'The Race'], ['standings', 'Standings'], ['divisions', 'Divisions'], ['awards', 'Award races']], tab);
      const max = Math.max(6, ...S.ids().map(t => Math.abs(L.teams[t].rec.w - L.teams[t].rec.l)));
      if (tab === 'awards') return this.h1('The Race', 'Who would win each award today') + tabs + this.awardRaces();
      if (tab === 'standings' || tab === 'divisions') {
        const row = (t, i, top, C) => { const r = L.teams[t].rec, d = (r.pf - r.pa) / Math.max(1, r.w + r.l); return this.tr([`<span class="rk">${i + 1}</span>${this.team1(t, 24)}${C[t] ? `<sup>${C[t]}</sup>` : ''}`, r.w, r.l, (r.w + r.l ? S.pct(r) : 0).toFixed(3).replace(/^0/, ''), i ? S.gb(L, t, top) || '–' : '–', `${r.hw}–${r.hl}`, `${r.aw}–${r.al}`, `${r.dw}–${r.dl}`, `${r.cw}–${r.cl}`, f1(r.pf / Math.max(1, r.w + r.l)), f1(r.pa / Math.max(1, r.w + r.l)), `<span class="${kl(d)}">${sgn(d)}</span>`, r.run ? `${r.run > 0 ? 'W' : 'L'}${Math.abs(r.run)}` : '–', r.last ? `${(r.last.match(/W/g) || []).length}–${(r.last.match(/L/g) || []).length}` : '–'], tab === 'standings' && (i === 5 || i === 9) ? 'cut' : ''); };
        const H = n => [n, 'W', 'L', 'Pct', 'GB', 'Home', 'Road', 'Div', 'Conf', 'Pts', 'Opp', 'Diff', 'Strk', 'L10'];
        const sec = (n, c, list, C) => `<section>${this.h2(n)}${this.table(H('Team'), list.map((t, i) => row(t, i, list[0], C)))}</section>`;
        return this.h1('Standings') + tabs + ['East', 'West'].map(c => { const s = S.standings(L, c), C = L.date && L.date > S.dates(L.season).star ? S.clinched(L, c) : {}; return tab === 'standings' ? sec(c, c, s, C) : [...new Set(S.ids().filter(t => S.info(t).conf === c).map(t => S.info(t).div))].map(d => sec(d, c, s.filter(t => S.info(t).div === d), {})).join(''); }).join('') + (tab === 'standings' ? '<p class="nba-note">z: first seed. x: in the playoffs. pi: in the play-in at least. e: eliminated.</p>' : '');
      }
      const col = c => `<section>${this.h2(c)}<ol class="rline">${S.standings(L, c).map((t, i) => { const r = L.teams[t].rec, d = r.w - r.l; return `${i === 6 ? '<li class="line"><span>Playoff line</span></li>' : i === 10 ? '<li class="line"><span>Play-in line</span></li>' : ''}<li>${this.team1(t, 26)}<i class="rb"><u class="${d >= 0 ? 'pos' : 'neg'}" style="width:${Math.abs(d) / max * 50}%"></u></i><small>${r.w}–${r.l}</small></li>`; }).join('')}</ol></section>`;
      return `${this.h1('The Race', 'Games above or below .500')}${tabs}<div class="col-2 first">${col('East')}${col('West')}</div>${this.started() ? `<div class="col-3">${[['mvp', 'MVP race'], ['dpoy', 'Defensive Player'], ['roy', 'Rookie of the Year']].map(([k, n]) => `<section>${this.h2(n, '<a class="nba-more" href="#/race/awards">All</a>')}<ul class="nl-list">${this.races()[k].slice(0, 5).map((x, i) => `<li><em class="n">${i + 1}</em>${this.logo(this.at(x.id), 24)}<span>${this.pl(x.id)}</span></li>`).join('')}</ul></section>`).join('')}</div>` : ''}`;
    },
    races() { return (this.cache.races = this.cache.races || S.races(this.L, this.L.phase !== 'season')); },
    awardRaces() {
      if (!this.started()) return '<p class="nba-none">The races start once games are played.</p>';
      const L = this.L, R = this.races(), X = this.lines();
      const say = { mvp: x => `${f1(x.pts)} pts, ${f1(x.reb)} reb, ${f1(x.ast)} ast`, dpoy: x => `${f1(x.stl)} stl, ${f1(x.blk)} blk, ${f1(x.drtg)} DRtg`, mip: (x, p) => { const h = (p.hist || []).filter(k => k.gp >= 20).pop(); return h ? `${f1(h.pts)} to ${f1(x.pts)} pts` : `${f1(x.pts)} pts`; } };
      return `<div class="race-grid three">${[['mvp', 'Most Valuable Player'], ['dpoy', 'Defensive Player'], ['roy', 'Rookie of the Year'], ['smoy', 'Sixth Man'], ['mip', 'Most Improved']].map(([k, n]) => `<div class="race"><h4>${n}</h4>${this.table(['', ''], R[k].slice(0, k === 'mvp' ? 10 : 5).map((x, i) => this.tr([`<span class="rk">${i + 1}</span>${this.logo(this.at(x.id), 22)} ${this.pl(x.id)}`, `<small>${(say[k] || say.mvp)(X[x.id], L.players[x.id])}</small>`])), 'bare')}</div>`).join('')}<div class="race"><h4>Coach of the Year</h4>${this.table(['', ''], R.coy.map((x, i) => this.tr([`<span class="rk">${i + 1}</span>${this.logo(x.id, 22)} ${esc(L.teams[x.id].coach)}`, `<small>${this.rec(x.id)}</small>`])), 'bare')}</div></div><p class="nba-note">Players need to be on pace for 65 games, except rookies.</p>`;
    },

    // ---------- Teams ----------
    async teams() {
      const L = this.L, divs = {};
      S.ids().forEach(t => { const i = S.info(t); ((divs[i.conf] = divs[i.conf] || {})[i.div] = divs[i.conf][i.div] || []).push(t); });
      return this.h1('Teams') + Object.keys(divs).map(c => `<section>${this.h2(c)}<div class="col-3 first">${Object.keys(divs[c]).map(d => `<div><h3 class="nba-h3">${d}</h3><ul class="nl-list">${divs[c][d].map(t => `<li><a class="tl big" href="#/team/${t}">${this.logo(t, 38)}<span>${esc(S.info(t).name)}<small>${this.started() ? this.rec(t) : `${L.teams[t].last.join('–')} last season`} · ${esc(L.teams[t].coach)}</small></span></a></li>`).join('')}</ul></div>`).join('')}</div></section>`).join('');
    },
    payroll(t) { const L = this.L; return S.roster(L, t).reduce((n, p) => n + ((p.sal && p.sal[0]) || 0), 0) + (L.teams[t].dead || 0); },
    place(t) { return ord(S.standings(this.L, S.info(t).conf).indexOf(t) + 1); },
    async team(t, tab) {
      const L = this.L, i = S.info(t);
      if (!i) return this.teams();
      const X = L.teams[t], r = X.rec, list = S.roster(L, t).sort((a, b) => (b.st.b[0] / Math.max(1, b.st.gp)) - (a.st.b[0] / Math.max(1, a.st.gp)) || (b.sal ? b.sal[0] : 0) - (a.sal ? a.sal[0] : 0));
      const strip = `<div class="cs-logos tm-strip">${S.ids().map(k => `<a href="#/team/${k}${tab ? `/${tab}` : ''}" class="${k === t ? 'on' : ''}" title="${esc(S.info(k).name)}">${this.logo(k, 28)}</a>`).join('')}</div>`;
      const run = Math.abs(r.run) > 1 ? `${r.run > 0 ? 'won' : 'lost'} ${Math.abs(r.run)} straight` : '', l10 = r.last ? `${(r.last.match(/W/g) || []).length}–${(r.last.match(/L/g) || []).length}` : '–';
      const hero = `<div class="hero-band"><span class="hero-logo"><img src="../nbalogos/${encodeURIComponent(i.logo)}.png" alt=""></span><div class="hero-id"><h1 class="ref-title">${esc(i.name)}</h1><p>${this.started() ? `${r.w}–${r.l} · ${this.place(t)} in the ${i.conf}${run && L.phase === 'season' ? ` · ${run}` : ''}` : `${i.conf} · ${i.div} · ${X.last.join('–')} last season`}</p><p>Head coach ${esc(X.coach)} · ${esc(i.arena)}</p></div><div class="hero-stats"><span><b>${r.hw}–${r.hl}</b>Home</span><span><b>${r.aw}–${r.al}</b>Road</span><span><b>${l10}</b>Last 10</span></div></div>`;
      const tabs = this.tabs(`#/team/${t}`, [['', 'Overview'], ['roster', 'Roster'], ['stats', 'Stats'], ['lineups', 'Lineups'], ['salaries', 'Salaries'], ['picks', 'Picks'], ['schedule', 'Schedule']], tab || '');
      const fn = { '': 'tOver', roster: 'tRoster', stats: 'tStats', lineups: 'tLineups', salaries: 'tPay', picks: 'tPicks', schedule: 'tSched' }[tab || ''] || 'tOver';
      return strip + hero + tabs + this[fn](t, list);
    },
    rankOf(k, t, low) { const c = (this.cache.tm = this.cache.tm || S.ids().map(x => T.team(this.L, x))), v = c.slice().sort((a, b) => (low ? a[k] - b[k] : b[k] - a[k])); return ord(v.findIndex(x => x.id === t) + 1); },
    tOver(t, list) {
      const L = this.L, x = T.team(L, t), pay = this.payroll(t), tile = (n, v, s) => `<div><span>${n}</span><b>${v}</b><small>${s}</small></div>`, G1 = L.sched.filter(g => g.h === t || g.a === t), PO = L.po ? L.po.played.concat(L.po.next).filter(g => g.h === t || g.a === t) : [];
      const all = G1.concat(PO), past = all.filter(g => L.res[g.id]).slice(-4), next = all.filter(g => !L.res[g.id]).slice(0, 4);
      const pr = S.ids().map(k => [k, this.payroll(k)]).sort((a, b) => b[1] - a[1]).findIndex(z => z[0] === t) + 1;
      const tiles = x.gp ? tile('Points', f1(x.pts), this.rankOf('pts', t)) + tile('Allowed', f1(x.opp), this.rankOf('opp', t, 1)) + tile('Net rating', sgn(x.net), this.rankOf('net', t)) + tile('Rebounds', f1(x.reb), this.rankOf('reb', t)) + tile('Assists', f1(x.ast), this.rankOf('ast', t)) + tile('Payroll', money(pay), (pr === 1 ? 'Highest' : `${ord(pr)} highest`)) : tile('Payroll', money(pay), (pr === 1 ? 'Highest' : `${ord(pr)} highest`)) + tile('Last season', L.teams[t].last.join('–'), '');
      const inj = list.filter(p => p.inj);
      return `<div class="stat-tiles">${tiles}</div><section>${this.h2('Roster')}${this.rosterTable(list)}</section><div class="col-3">${x.gp ? `<section>${this.h2('Team stats')}<ul class="line-list rank">${[['Field goal %', 'fg'], ['Three-point %', 'p3'], ['Threes made', 'tpm'], ['Free throw %', 'ft'], ['Turnovers', 'tov', 1], ['Steals', 'stl'], ['Blocks', 'blk'], ['Pace', 'pace']].map(([n, k, low]) => `<li><span>${n}</span><b>${T.show(k, x[k])}</b><small>${this.rankOf(k, t, low)}</small></li>`).join('')}</ul></section>` : ''}<section>${this.h2('Payroll against the limits')}${this.limits(pay)}</section><section>${this.h2('Last and next')}<ul class="line-list">${past.concat(next).map(g => this.schedLine(g, t)).join('')}</ul></section>${inj.length ? `<section>${this.h2('Injuries')}<ul class="nl-list">${inj.map(p => `<li><span>${this.pl(p.id)}<small>${esc(p.inj.what)}</small></span><em>${S.outlook(L, p)}</em></li>`).join('')}</ul></section>` : ''}</div>`;
    },
    schedLine(g, t) {
      const L = this.L, r = L.res[g.id], home = g.h === t, o = home ? g.a : g.h, my = r && (home ? r.hs : r.as), op = r && (home ? r.as : r.hs);
      return `<li><small class="d">${Cal.short(g.d)}</small>${this.logo(o, 24)}<a class="tl" href="#/team/${o}"><span>${home ? 'vs' : 'at'} ${esc(S.info(o).short)}</span></a><b>${r ? `<a class="${my > op ? 'up' : 'down'}" href="#/game/${g.id}">${my > op ? 'W' : 'L'} ${my}–${op}</a>` : `<a href="#/game/${g.id}">${ampm(g.m)}</a>`}</b></li>`;
    },
    rosterTable(list) {
      const X = this.lines(), st = this.started();
      return this.table(['Player', 'Pos', 'Age', 'Ht', 'GP', 'Min', 'Pts', 'Reb', 'Ast', 'FG%', '3P%', 'Salary'], list.map(p => { const x = X[p.id] || (!st && this.last(p)) || {}; return this.tr([`${this.pl(p.id)}${p.ct === 'T' ? ' <small>two-way</small>' : ''}${p.inj ? ' <small class="down">out</small>' : ''}`, p.pos, p.age, esc((p.ht || '–').replace('-', '′')) + (p.ht ? '″' : ''), x.gp || 0, f1(x.min), f1(x.pts), f1(x.reb), f1(x.ast), pcs(x.fg), pcs(x.p3), money(p.sal && p.sal[0])]); })) + (st ? '' : '<p class="nba-note">Numbers are from each player’s last NBA season.</p>');
    },
    limits(pay) { return `<p class="pay"><b>${money(pay)}</b></p><ul class="bar-list">${Object.entries(this.L.lines).map(([n, v]) => `<li><span>${esc(n)} ${money(v)}</span><b class="${pay > v ? 'down' : 'up'}">${money(Math.abs(pay - v))} ${pay > v ? 'over' : 'under'}</b><i><u style="width:${Math.min(100, pay / v * 100)}%"></u></i></li>`).join('')}</ul>`; },
    tRoster(t, list) { return this.table(['Player', 'Pos', 'Age', 'Height', 'Weight', 'Years', 'From', 'Contract', 'Through'], list.map(p => this.tr([this.pl(p.id), p.pos, p.age, esc(this.ht(p)), p.wt ? `${Math.round(p.wt)} lbs` : '–', p.exp || 'R', esc(p.col || '–'), { S: 'Standard', R: 'Rookie', T: 'Two-way' }[p.ct] || '–', this.through(p)]))); },
    ht(p) { return p.ht ? `${p.ht.replace('-', '′')}″` : '–'; },
    // The season a contract's first number is for: next year's once options are in.
    payYear() { const L = this.L; return L.season + (L.off && (L.off.did || []).includes('options') ? 1 : 0); },
    through(p) { if (!p.sal) return '–'; let n = 0; p.sal.forEach((v, i) => { if (v) n = i; }); return `${this.payYear() + n}-${String(this.payYear() + n + 1).slice(2)}`; },
    tStats(t, list) {
      const X = this.lines(), played = list.filter(p => X[p.id]);
      if (!played.length) return '<p class="nba-none">No games played yet.</p>';
      return ['game', 'impact', 'adv', 'score', 'shot', 'def'].map(k => `<section>${this.h2(T.SETS[k][0])}${this.table(['Player', ...T.SETS[k][1].map(c => T.COL[c][0])], played.map(p => this.tr([this.pl(p.id), ...T.SETS[k][1].map(c => T.show(c, X[p.id][c]))])))}</section>`).join('');
    },
    tPay(t, list) {
      const L = this.L, Y = [0, 1, 2, 3, 4, 5].filter(i => list.some(p => p.sal && p.sal[i])), by = list.slice().sort((a, b) => (b.sal ? b.sal[0] : 0) - (a.sal ? a.sal[0] : 0)), dead = L.teams[t].dead;
      return `${this.table(['Player', ...Y.map(i => `${this.payYear() + i}-${String(this.payYear() + i + 1).slice(2)}`), 'Options'], by.map(p => this.tr([this.pl(p.id), ...Y.map(i => money(p.sal && p.sal[i])), `<small>${esc(p.opt || '')}</small>`])).concat(dead ? [this.tr(['Dead money', money(dead), ...Y.slice(1).map(() => '–'), ''])] : [], this.tr(['Total', ...Y.map(i => money(by.reduce((n, p) => n + ((p.sal && p.sal[i]) || 0), 0) + (i ? 0 : dead || 0))), ''], 'sum')))}<div class="col-2"><section>${this.h2('Against the limits')}${this.limits(this.payroll(t))}</section></div>`;
    },
    // What a team owns in one draft, in words, from the pick ledger and the trades since.
    picks(t, y, rd) {
      const nm = x => S.info(x) ? S.info(x).short : { LVS: 'Las Vegas', SEA: 'Seattle' }[x] || x, rules = (root.NBAPicks.RULES[`${y}-${rd}`] || []), out = []; let own = 'Own';
      const at = w => (w ? ` if it lands ${w[1]}–${w[2]}` : '');
      // "@x" stands for a pick an earlier rule set aside: whoever could have sent it.
      const held = {}, who = l => [...new Set(l.flatMap(x => (x[0] === '@' ? held[x] || [] : [x])))];
      rules.forEach(u => {
        if (u.void) { if (u.void === t) own = 'Forfeited'; return; }
        const refs = who(u.refs), to = [...new Set(u.to.filter(x => x[0] !== '@'))];
        u.to.forEach(x => { if (x[0] === '@') held[x] = refs; });
        const rest = refs.filter(x => x !== t).map(nm);
        if (refs.length === 1) {
          if (refs[0] === t && to.length && to[0] !== t) own = u.when ? `Own, or to ${nm(to[0])}${at(u.when[0] === t ? u.when : null) || ' depending on its place'}` : `To ${nm(to[0])}`;
          else if (to[0] === t && refs[0] !== t) out.push(`${nm(refs[0])}’s${at(u.when && u.when[0] === refs[0] ? u.when : null)}`);
        } else if (refs.includes(t)) { if (!/ in a swap/.test(own) || to.includes(t)) own = `${to.includes(t) ? 'Own' : 'Owed'}, in a swap with ${rest.join(', ')}`; } else if (to.includes(t)) out.push(`one of ${rest.join(', ')}`);
      });
      (this.L.owed || []).forEach(([from, to, kind, text]) => {
        if (!String(text).startsWith(String(y)) || (kind === 'Second') !== (rd === 2)) return;
        const how = String(text).slice(6).replace(/\s*\(.*\)/, '');
        if (kind === 'Swap') { if (from === t) own = `${nm(to)} can swap`; else if (to === t) own += `, can swap with ${nm(from)}`; } else if (from === t) own = `To ${nm(to)}${how ? `, ${how}` : ''}`; else if (to === t) out.push(`${nm(from)}’s${how ? `, ${how}` : ''}`);
      });
      return esc([own].concat(out.map(x => `plus ${x}`)).join('; '));
    },
    tPicks(t) { return this.table(['Draft', 'First round', 'Second round'], [2029, 2030, 2031, 2032, 2033].map(y => this.tr([`<b>${y}</b>`, this.picks(t, y, 1), this.picks(t, y, 2)])), 'words'); },
    tSched(t) {
      const L = this.L, by = {}; L.sched.filter(g => g.h === t || g.a === t).concat(L.po ? L.po.played.concat(L.po.next).filter(g => g.h === t || g.a === t) : []).forEach(g => { const k = g.po ? 'Playoffs' : MON[dt(g.d).getUTCMonth()]; (by[k] = by[k] || []).push(g); });
      return `<div class="col-3 first">${Object.keys(by).map(m => `<section>${this.h2(m)}<ul class="line-list">${by[m].map(g => this.schedLine(g, t)).join('')}</ul></section>`).join('')}</div>`;
    },

    // ---------- Players ----------
    async players(sub) {
      if (sub === 'classes') return this.classPage();
      const f = (this.plist = this.plist || { q: '', team: '', pos: '', who: '' }), X = this.lines(), q = f.q.trim().toLowerCase(), st = this.started();
      const list = this.P().filter(p => (!q || this.plain(p.n).includes(this.plain(q))) && (!f.team || p.t === f.team) && (!f.pos || p.pos === f.pos) && (f.who === 'fa' ? p.t === 'FA' : p.t !== 'FA' || q) && (f.who !== 'rook' || p.exp === 0) && (f.who !== 'inj' || p.inj)).map(p => [p, X[p.id] || (!st && this.last(p)) || {}]).sort((a, b) => (b[1].pts || 0) - (a[1].pts || 0) || (a[0].n < b[0].n ? -1 : 1));
      const sel = (n, opts) => `<select name="${n}" data-act="pf" aria-label="${opts[0][1]}">${opts.map(([v, t]) => `<option value="${v}"${f[n] === v ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
      return `${this.h1('Players', `${list.length} players`)}${this.tabs('#/players', [['', 'Everyone'], ['classes', 'Draft classes']], '')}<div class="nba-filter"><input type="search" name="q" data-act="pf" value="${esc(f.q)}" placeholder="Search by name" aria-label="Search by name">${sel('team', [['', 'All teams'], ...S.ids().map(t => [t, S.info(t).name])])}${sel('pos', [['', 'All positions'], ...['PG', 'SG', 'SF', 'PF', 'C'].map(x => [x, x])])}${sel('who', [['', 'Everyone'], ['rook', 'Rookies'], ['inj', 'Injured'], ['fa', 'Free agents']])}</div>${this.table(['Player', 'Team', 'Pos', 'Age', 'GP', 'Pts', 'Reb', 'Ast', 'FG%', '3P%', 'Salary'], list.slice(0, 120).map(([p, x]) => this.tr([this.pl(p.id), S.info(p.t) ? `<a class="tl" href="#/team/${p.t}">${this.logo(p.t, 20)}<span>${p.t}</span></a>` : 'FA', p.pos, p.age, x.gp || 0, f1(x.pts), f1(x.reb), f1(x.ast), pcs(x.fg), pcs(x.p3), money(p.sal && p.sal[0])])))}${list.length > 120 ? '<p class="nba-note">Showing the first 120. Search or filter for the rest.</p>' : ''}`;
    },
    plain: s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(),
    // Everything he has won: real honors from the roster file, then this
    // season's. [name, [years]], each year the one the season ends in.
    honors(p) {
      const L = this.L, A = L.awards, y = L.season + 1, m = new Map(), add = (n, yr) => { const l = m.get(n) || m.set(n, []).get(n); if (!l.includes(yr)) l.push(yr); };
      const order = ['NBA champion', 'Most Valuable Player', 'Finals MVP', 'All-Star', 'All-NBA First Team', 'All-NBA Second Team', 'All-NBA Third Team', 'Defensive Player of the Year', 'All-Defensive First Team', 'All-Defensive Second Team', 'Rookie of the Year', 'Sixth Man of the Year', 'Most Improved Player'];
      order.forEach(n => m.set(n, []));
      (p.hon || []).forEach(([n, l]) => l.forEach(v => add(n, v)));
      if (!p.hon) (L.seasons || []).forEach(s => [['mvp', 'Most Valuable Player'], ['fmvp', 'Finals MVP'], ['dpoy', 'Defensive Player of the Year'], ['roy', 'Rookie of the Year']].forEach(([k, n]) => { if (s[k] === p.n && s.y !== L.label) add(n, +s.y.slice(0, 4) + 1); }));
      if (L.star) { const st = L.star, res = st.res || { east: [], west: [] }; if ([...st.east, ...st.west, ...res.east, ...res.west].includes(p.id)) add('All-Star', y); if (st.mvp === p.id) add('All-Star Game MVP', y); if (st.sat && st.sat.three.f[0].id === p.id) add('3-Point Contest', y); if (st.sat && st.sat.dunk[0].id === p.id) add('Dunk Contest', y); }
      if (A) { [['mvp', 'Most Valuable Player'], ['dpoy', 'Defensive Player of the Year'], ['roy', 'Rookie of the Year'], ['smoy', 'Sixth Man of the Year'], ['mip', 'Most Improved Player']].forEach(([k, n]) => { if (A[k][0] && A[k][0].id === p.id) add(n, y); }); [['nba', 'All-NBA'], ['def', 'All-Defensive'], ['rook', 'All-Rookie']].forEach(([k, n]) => A[k].forEach((l, i) => { if (l.includes(p.id)) add(`${n} ${['First', 'Second', 'Third'][i]} Team`, y); })); [['pts', 'Scoring champion'], ['reb', 'Rebounding champion'], ['ast', 'Assists champion'], ['stl', 'Steals leader'], ['blk', 'Blocks leader']].forEach(([k, n]) => { if (A.lead[k] && A.lead[k][0] === p.id) add(n, y); }); }
      if (L.po) { if (L.po.champ && this.at(p) === L.po.champ) add('NBA champion', y); L.po.series.forEach(s => { if (s.mvp && s.mvp.id === p.id) add(s.r === 3 ? 'Finals MVP' : `${s.c} finals MVP`, y); }); }
      const out = [...m].filter(x => x[1].length).map(([n, l]) => [n, this.years(l.sort((a, b) => a - b)), l.length]);
      const mo = (L.months || []).filter(x => x.win.some(w => w.id === p.id)).map(x => x.name), ro = (L.months || []).filter(x => x.rook.some(w => w.id === p.id)).map(x => x.name), wk = L.weeks.filter(x => x.id === p.id).length;
      if (mo.length) out.push(['Player of the Month', mo.join(', '), mo.length]); if (ro.length) out.push(['Rookie of the Month', ro.join(', '), ro.length]); if (wk) out.push(['Player of the Week', L.label, wk]);
      return out;
    },
    // [2015, 2016, 2017, 2019] -> "2015–17, 2019"
    years(l) { const o = []; l.forEach(y => { const r = o[o.length - 1]; if (r && r[1] === y - 1) r[1] = y; else o.push([y, y]); }); return o.map(([a, b]) => (a === b ? a : b === a + 1 ? `${a}, ${b}` : `${a}–${String(b).slice(2)}`)).join(', '); },
    async player(id, tab) {
      const L = this.L, p = L.players[id];
      if (!p) return '<p class="nba-none">No player by that name.</p>';
      const i = S.info(p.t), x = this.lines()[id], h = this.last(p), y = x || h, R = this.started() ? this.races() : null, going = this.formNote(p), spot = R ? [['mvp', 'MVP race'], ['dpoy', 'Defensive Player race'], ['roy', 'Rookie race'], ['smoy', 'Sixth Man race'], ['mip', 'Most Improved race']].map(([k, n]) => { const j = R[k].slice(0, 10).findIndex(z => z.id === id); return j >= 0 ? `${n}: ${ord(j + 1)}` : ''; }).filter(Boolean) : [];
      const head = `<div class="hero-band"><span class="hero-logo">${i ? `<img src="../nbalogos/${encodeURIComponent(i.logo)}.png" alt="">` : ''}</span><div class="hero-id"><h1 class="ref-title">${esc(p.n)}</h1><p>${i ? `<a href="#/team/${p.t}">${esc(i.name)}</a>` : p.t === 'RET' ? 'Retired' : 'Free agent'} · ${{ PG: 'Point guard', SG: 'Shooting guard', SF: 'Small forward', PF: 'Power forward', C: 'Center' }[p.pos]}</p>${p.inj ? `<p class="hero-note">${esc(p.inj.what)}. ${S.outlook(L, p)}.</p>` : going || (spot.length && L.phase === 'season') ? `<p class="hero-note">${(going ? [going] : []).concat(L.phase === 'season' ? spot : []).map(esc).join(' · ')}</p>` : ''}</div>${y ? `<div class="hero-stats">${[['pts', 'Pts'], ['reb', 'Reb'], ['ast', 'Ast'], y.blk > y.stl ? ['blk', 'Blk'] : ['stl', 'Stl']].map(([k, n]) => `<span><b>${f1(y[k])}</b>${n}</span>`).join('')}</div>` : ''}</div>`;
      const tabs = this.tabs(`#/player/${id}`, [['', 'Overview'], ['stats', 'Stats'], ['splits', 'Splits'], ['impact', 'Impact'], ['contract', 'Contract'], ['log', 'Game log']], tab || '');
      if (tab === 'stats') return head + tabs + this.pStats(p);
      if (tab === 'splits') return head + tabs + await this.pSplits(p);
      if (tab === 'impact') return head + tabs + this.pImpact(p);
      if (tab === 'contract') return head + tabs + this.pDeal(p);
      if (tab === 'log') return head + tabs + await this.pLog(p);
      const born = p.dob ? (() => { const d = dt(Date.parse(`${p.dob}T00:00:00Z`)); return `${MON[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`; })() : '', H = this.honors(p);
      const bio = [['Age', p.age], ['Born', born], ['Height', p.ht ? this.ht(p) : ''], ['Weight', p.wt ? `${Math.round(p.wt)} lbs` : ''], ['Wingspan', p.ws ? `${p.ws.replace('-', '′')}″` : ''], ['From', p.col], ['Drafted', p.dr ? `${p.dr[0]}, No. ${p.dr[1]}, ${(S.info(p.dr[2]) || {}).short || p.dr[2]}` : '', p.dr && `#/class/${p.dr[0]}`], ['NBA season', p.exp ? ord(p.exp + 1) : 'Rookie'], ['Contract', p.sal && p.sal.some(Boolean) ? `${money(p.sal[0])}, through ${this.through(p)}` : p.t === 'RET' ? 'Retired' : p.t === 'FA' ? 'Free agent' : 'Two-way'], ['Health', p.inj ? S.outlook(L, p) : 'Healthy']].filter(z => z[1] !== '' && z[1] != null);
      const many = { PG: 'point guards', SG: 'shooting guards', SF: 'small forwards', PF: 'power forwards', C: 'centers' }[p.pos];
      const zones = x ? `<section>${this.h2('Shooting by area', `<small class="h2-note">Percentile among ${many}</small>`)}<ul class="pf-zones pctl">${[['At the rim', 'rim', 'rima'], ['Mid-range', 'mid', 'mida'], ['Corner three', 'cor', 'cora'], ['Above the break', 'abv', 'abva']].map(([n, k, a]) => { const q = this.zonePct(p, x, k, a); return `<li><span>${n}<small>${f1(x[a])} a game</small></span><i>${q == null ? '' : `<u style="width:${Math.max(2, q)}%"></u>`}</i><b>${x[k] == null ? '–' : `${(x[k] * 100).toFixed(1)}%`}</b><em>${q == null ? '–' : ord(q)}</em></li>`; }).join('')}</ul></section>` : '';
      const games = x ? (await this.playerGames(p)).slice(-5).reverse() : [];
      return `${head}${tabs}<div class="col-2 first"><section>${this.h2('Bio')}<dl class="pf-bio">${bio.map(([k, v, to]) => `<div><dt>${k}</dt><dd>${to ? `<a class="nba-link" href="${to}">${esc(v)}</a>` : esc(v)}</dd></div>`).join('')}</dl></section>${zones || (H.length ? this.honorBox(H) : '')}</div><section>${this.h2('Season by season')}${this.career(p)}</section>${x ? `<section>${this.h2('Advanced')}<div class="stat-tiles">${[['epm', 'EPM'], ['rapm', 'RAPM'], ['per', 'PER'], ['ts', 'True shooting'], ['usg', 'Usage'], ['onoff', 'On/off']].map(([k, n]) => `<div><span>${n}</span><b>${T.show(k, x[k])}</b><small>${this.pRank(k, id)}</small></div>`).join('')}</div></section>` : ''}<div class="col-2">${zones && H.length ? this.honorBox(H) : ''}${games.length ? `<section>${this.h2('Last games', `<a class="nba-more" href="#/player/${id}/log">All</a>`)}${this.logTable(games, p)}</section>` : ''}</div>`;
    },
    // Where his percentage from one area stands among everyone at his
    // position who shoots from there, 1 to 99.
    zonePct(p, x, k, a) {
      if (x[k] == null) return null;
      const X = this.lines(), L = this.L, most = Math.max(...S.ids().map(t => L.teams[t].rec.w + L.teams[t].rec.l)), need = { rima: 1, mida: 0.6, cora: 0.25, abva: 0.6 }[a];
      const all = Object.keys(X).filter(i => i !== p.id && L.players[i].pos === p.pos && X[i].gp >= most * 0.3 && X[i][a] >= need && X[i][k] != null).map(i => X[i][k]);
      if (all.length < 8 || x[a] * x.gp < 5) return null;
      const under = all.filter(v => v < x[k]).length, same = all.filter(v => v === x[k]).length;
      return Math.max(1, Math.min(99, Math.round((under + same / 2) / all.length * 100)));
    },
    honorBox(H) { return `<section>${this.h2('Honors')}<ul class="line-list hon">${H.map(([n, y, c]) => `<li><span>${c > 1 ? `${c}× ` : ''}${esc(n)}</span><b>${y}</b></li>`).join('')}</ul></section>`; },
    pRank(k, id) { const X = this.lines(), L = this.L, l = Object.keys(X).filter(i => { const t = L.teams[L.players[i].t]; return t && X[i].min >= 20 && X[i].gp >= (t.rec.w + t.rec.l) * 0.5; }).sort((a, b) => X[b][k] - X[a][k]), n = l.indexOf(id); return n < 0 ? '' : `${ord(n + 1)} among regulars`; },
    career(p) {
      const x = this.lines()[p.id], po = p.pst.gp ? T.line(this.L, p, p.pst, T.league(this.L, 'pst'), 'pst') : null, rows = (p.hist || []).concat(x ? [{ ...x, y: this.L.label, t: this.at(p), cl: this.clubs(p).length > 1 ? this.clubs(p) : null }] : []);
      const line = (h, y) => this.tr([y || h.y, S.info(h.t) ? (h.cl && h.cl.length > 1 ? `<span class="tl">${h.cl.map(t => `<a href="#/team/${t}" title="${esc(S.info(t).name)}">${this.logo(t, 20)}</a>`).join('')}</span>` : `<a class="tl" href="#/team/${h.t}">${this.logo(h.t, 20)}<span>${h.t}</span></a>`) : esc(h.t || '–'), h.gp, f1(h.min), f1(h.pts), f1(h.reb), f1(h.ast), f1(h.stl), f1(h.blk), f1(h.tov), pcs(h.fg), pcs(h.p3), pcs(h.ft), pcs(h.ts), f1(h.usg), h.epm == null ? '–' : `<span class="${kl(h.epm)}">${sgn(h.epm)}</span>`]);
      return rows.length || po ? this.table(['Season', 'Team', 'GP', 'Min', 'Pts', 'Reb', 'Ast', 'Stl', 'Blk', 'TO', 'FG%', '3P%', 'FT%', 'TS%', 'USG%', 'EPM'], rows.map(h => line(h)).concat(po ? [line({ ...po, t: this.at(p) }, 'Playoffs')] : [])) : '<p class="nba-none">No NBA games yet.</p>';
    },
    pStats(p) {
      const x = this.lines()[p.id], sets = x ? ['full', 'impact', 'adv', 'score', 'shot', 'play', 'def', 'per36', 'per100', 'total'].map(k => `<section>${this.h2(T.SETS[k][0])}${this.table(T.SETS[k][1].map(c => T.COL[c][0]), [this.tr(T.SETS[k][1].map(c => T.show(c, x[c])))])}</section>`).join('') : '';
      return `<section>${this.h2('Per game')}${this.career(p)}</section>${sets}`;
    },
    pDeal(p) {
      const L = this.L;
      if (!p.sal || !p.sal.some(Boolean)) return '<p class="nba-none">Not under contract.</p>';
      const cap = L.lines['Salary cap'], n = p.sal.filter(Boolean).length, opt = String(p.opt || '').split(', ').reduce((o, s) => { const m = s.match(/^(\d{4}-\d\d) (.*)$/); if (m) o[m[1]] = m[2]; return o; }, {});
      const rows = p.sal.map((v, i) => [v, `${this.payYear() + i}-${String(this.payYear() + i + 1).slice(2)}`]).filter(r => r[0]);
      return `<div class="stat-tiles"><div><span>${this.payYear() > L.season ? 'Next season' : 'This season'}</span><b>${money(p.sal[0])}</b><small>${(p.sal[0] / cap * 100).toFixed(0)}% of the cap</small></div><div><span>Years left</span><b>${n}</b><small>through ${this.through(p)}</small></div><div><span>Money left</span><b>${money(p.sal.reduce((a, b) => a + (b || 0), 0))}</b><small></small></div><div><span>Type</span><b>${{ S: 'Standard', R: 'Rookie', T: 'Two-way' }[p.ct]}</b><small></small></div></div>${this.table(['Season', 'Salary', 'Option'], rows.map(([v, y]) => this.tr([y, money(v), esc((opt[y] || '–').replace(/^./, c => c.toUpperCase()))])))}`;
    },
    logTable(games, p) {
      return this.table(['Date', 'Game', 'Result', 'Min', 'Pts', 'Reb', 'Ast', 'Stl', 'Blk', 'TO', 'FG', '3P', 'FT', '+/-'], games.map(g => { const home = g.r.home.lines.some(l => l.id === p.id), me = home ? g.r.home : g.r.away, op = home ? g.r.away : g.r.home, l = me.lines.find(z => z.id === p.id).l, w = me.score > op.score; return this.tr([`${Cal.short(g.d)}`, `${home ? 'vs' : 'at'} ${esc(S.info(op.id).short)}`, `<a class="${w ? 'up' : 'down'}" href="#/game/${g.id}">${w ? 'W' : 'L'} ${me.score}–${op.score}</a>`, Math.round(l[0] / 60), `<b>${l[B.pts]}</b>`, l[B.orb] + l[B.drb], l[B.ast], l[B.stl], l[B.blk], l[B.tov], `${l[B.fgm]}-${l[B.fga]}`, `${l[B.tpm]}-${l[B.tpa]}`, `${l[B.ftm]}-${l[B.fta]}`, l[B.pm] > 0 ? `+${l[B.pm]}` : String(l[B.pm]).replace('-', '−')]); }), 'log');
    },
    async pLog(p) {
      const all = (await this.playerGames(p)).reverse(), po = all.filter(g => g.po), rs = all.filter(g => !g.po);
      return all.length ? `${po.length ? `<section>${this.h2('Playoffs')}${this.logTable(po, p)}</section>` : ''}<section>${this.h2('Regular season')}${this.logTable(rs, p)}</section>` : '<p class="nba-none">No games played yet.</p>';
    },

    // ---------- Stats ----------
    F() { return (this.find = this.find || { q: '', name: '', season: 'now', split: 'all', team: '', conf: '', pos: '', exp: '', deal: '', min: 'auto', rules: [], set: 'game', sort: 'pts', desc: true, n: 50 }); },
    preset(k) {
      this.find = null; const F = this.F();
      if (k === 'rook') F.exp = 'rook'; else if (k === 'exp') { F.deal = 'exp'; F.set = 'pay'; F.sort = 'pts'; } else if (k === 'three') { F.rules = [{ k: 'p3', op: '>=', v: 0.4 }, { k: 'tpa', op: '>=', v: 4 }]; F.sort = 'p3'; } else if (k === 'dd') { F.set = 'total'; F.sort = 'dd'; F.rules = [{ k: 'dd', op: '>=', v: 1 }]; } else if (k === 'cheap') { F.rules = [{ k: 'sal', op: '<=', v: 5 }]; F.set = 'pay'; F.sort = 'pts'; }
      F.preset = k; this.render();
    },
    async statRows() {
      const F = this.F(), L = this.L, out = []; let src = null;
      if (F.season !== 'now') this.P().forEach(p => { const h = (p.hist || []).find(x => x.y === F.season); if (h) out.push([p, { ...h, age: p.age - (L.season - +F.season.slice(0, 4)), exp: p.exp, sal: null }]); });
      else if (F.split === 'all') { const X = this.lines(); this.P().forEach(p => { if (X[p.id]) out.push([p, X[p.id]]); }); }
      else if (F.split === 'po') { const lg = T.league(L, 'pst'); this.P().forEach(p => { if (p.pst.gp) out.push([p, T.line(L, p, p.pst, lg, 'pst')]); }); }
      else {
        const k = `split${F.split}`;
        if (!this.cache[k]) {
          const from = F.split === 'd30' ? L.date - 30 * DAY : 0, all = {}, mo = /^m\d+$/.test(F.split) ? +F.split.slice(1) : null, ok = { start: x => x.st, bench: x => !x.st }[F.split], rows = this.dbx ? await this.dbx.games.where('d').above(from).toArray() : Object.values(this.mem || {}).filter(g => g.d > from);
          rows.filter(g => !g.po && !g.star && !g.su && (mo == null || dt(g.d).getUTCMonth() === mo)).forEach(g => { const t = [T.totals(g.r.home), T.totals(g.r.away)]; [g.r.home, g.r.away].forEach((s, i) => { const o = [g.r.home, g.r.away][1 - i], foe = L.teams[o.id]; if ((F.split === 'home' && i) || (F.split === 'road' && !i) || (F.split === 'won' && s.score < o.score) || (F.split === 'lost' && s.score > o.score) || (F.split === 'good' && !(foe && S.pct(foe.rec) >= 0.5)) || (F.split === 'bad' && !(foe && S.pct(foe.rec) < 0.5))) return; s.lines.forEach(x => (!ok || ok(x)) && T.addGame(all[x.id] = all[x.id] || S.stat(), x, t[i], t[1 - i], [g.r.home, g.r.away][1 - i].poss)); }); });
          this.cache[k] = Object.keys(all).filter(id => L.players[id]).map(id => [L.players[id], T.line(L, L.players[id], all[id], this.lg())]);
        }
        out.push(...this.cache[k]);
      }
      const team = p => (F.season === 'now' ? this.at(p) : src), q = this.plain(F.name || ''), most = Math.max(1, ...out.map(x => x[1].gp || 0)), min = F.min === 'auto' ? (q || F.rules.some(r => r.k === 'gp') ? 1 : Math.ceil(most * 0.35)) : +F.min;
      const pos = p => !F.pos || p.pos === F.pos || (F.pos === 'G' && /G/.test(p.pos)) || (F.pos === 'F' && /F/.test(p.pos));
      return out.filter(([p, x]) => (!q || this.plain(p.n).includes(q)) && (!F.team || (x.t || team(p)) === F.team) && (!F.conf || (S.info(x.t || this.at(p)) || {}).conf === F.conf) && pos(p) && (!F.exp || (F.exp === 'rook' ? x.exp - (F.season === 'now' ? 0 : L.season - +F.season.slice(0, 4)) === 0 : F.exp === 'vet' ? p.exp >= 8 : p.exp >= 1 && p.exp <= 3)) && (!F.deal || (F.deal === 'two' ? p.ct === 'T' : F.deal === 'exp' ? p.sal && p.ct !== 'T' && !p.sal[1] : p.ct === 'R')) && (x.gp || 0) >= min && F.rules.every(r => { const v = x[r.k]; return v != null && v !== '' && (r.op === '>=' ? v >= r.v - 1e-9 : v <= r.v + 1e-9); }))
        .sort((a, b) => { const v = z => (F.sort === 'yrs' ? this.through(z[0]) : z[1][F.sort]), m = v(a), n = v(b); if (m == null || m === '') return 1; if (n == null || n === '') return -1; return (m < n ? -1 : m > n ? 1 : 0) * (F.desc ? -1 : 1); });
    },
    async stats(a) {
      const tab = a || '', tabs = this.tabs('#/stats', [['', 'Players'], ['impact', 'Impact'], ['lineups', 'Lineups'], ['teams', 'Teams'], ['leaders', 'Leaders']], tab);
      if (tab === 'impact') return this.h1('Stats') + tabs + this.impactPage();
      if (tab === 'lineups') return this.h1('Stats') + tabs + this.lineupPage();
      if (tab === 'teams') return this.h1('Stats') + tabs + this.teamStats();
      if (tab === 'leaders') return this.h1('Stats') + tabs + this.leaderPage();
      const F = this.F();
      if (!this.started() && F.season === 'now') F.season = this.past(1);
      const old = F.season !== 'now', list = await this.statRows(), set = old ? 'old' : F.set, cols = old ? ['age', 'gp', 'min', 'pts', 'reb', 'ast', 'stl', 'blk', 'tov', 'fg', 'p3', 'ft', 'ts', 'usg', 'fga', 'tpa', 'fta', 'orb', 'pf', 'epm', 'rapm', 'bpm', 'vorp', 'ewins'] : T.SETS[set][1];
      if (!cols.includes(F.sort) && !F.rules.some(r => r.k === F.sort)) F.sort = old ? 'pts' : T.FIRST[set];
      const sel = (n, lab, opts) => `<label class="fld"><span>${lab}</span><select name="${n}" data-act="ff">${opts.map(([v, t]) => `<option value="${v}"${String(F[n]) === String(v) ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
      const keys = [...new Set([...T.SETS.game[1], ...Object.keys(T.SETS).filter(k => k !== 'pay').flatMap(k => T.SETS[k][1]), 'sal', 'exp'])];
      const val = (p, x, c) => (c === 'yrs' ? this.through(p) : T.show(c, x[c]));
      return `${this.h1('Stats')}${tabs}<div class="finder"><form data-act="search"><input type="search" class="finder-search" value="${esc(F.q)}" placeholder="players 27 or younger averaging 15+ points" aria-label="Search the stats"></form>
        <div class="finder-fields">${sel('season', 'Season', [...(this.started() ? [['now', this.L.label]] : []), ...[1, 2, 3].map(n => [this.past(n), this.past(n)])])}${sel('split', 'Split', [['all', 'All games'], ['home', 'Home'], ['road', 'Road'], ['start', 'As a starter'], ['bench', 'Off the bench'], ['won', 'In wins'], ['lost', 'In losses'], ['good', 'Against winning teams'], ['bad', 'Against losing teams'], ['d30', 'Last 30 days'], ...[9, 10, 11, 0, 1, 2, 3].map(m => [`m${m}`, MON[m]]), ['po', 'Playoffs']])}${sel('team', 'Team', [['', 'All teams'], ...S.ids().map(t => [t, S.info(t).name])])}${sel('conf', 'Conference', [['', 'Both'], ['East', 'East'], ['West', 'West']])}${sel('pos', 'Position', [['', 'All'], ['G', 'Guards'], ['F', 'Forwards'], ['PG', 'PG'], ['SG', 'SG'], ['SF', 'SF'], ['PF', 'PF'], ['C', 'C']])}${sel('exp', 'Experience', [['', 'Any'], ['rook', 'Rookies'], ['young', '1 to 3 years'], ['vet', '8+ years']])}${sel('deal', 'Contract', [['', 'Any'], ['exp', 'Expiring'], ['rookie', 'Rookie deal'], ['two', 'Two-way']])}</div>
        <div class="finder-rules">${F.rules.map((r, i) => `<button type="button" class="finder-chip" data-act="rule-del" data-v="${i}" aria-label="Remove">${esc((T.COL[r.k] || [r.k])[0])} ${r.op === '>=' ? '≥' : '≤'} ${(T.COL[r.k] || [])[2] === '%' ? `${+(r.v * 100).toFixed(1)}%` : r.v} ✕</button>`).join('')}<form data-act="rule" class="finder-form"><select name="k" aria-label="Stat">${keys.map(k => `<option value="${k}">${T.COL[k][1]}</option>`).join('')}</select><select name="op" aria-label="Is"><option value=">=">at least</option><option value="<=">at most</option></select><input name="v" inputmode="decimal" aria-label="Value" size="4"><button type="submit">Add</button></form><span class="finder-side"><button type="button" data-act="find-reset">Reset</button><button type="button" data-act="csv">Export</button></span></div>
        <div class="finder-saved">${[['rook', 'Best rookies'], ['exp', 'Expiring contracts'], ['three', '40% from three'], ['dd', 'Double-doubles'], ['cheap', 'Under $5M']].map(([k, n]) => `<button type="button" data-act="preset" data-v="${k}"${F.preset === k ? ' class="on"' : ''}>${n}</button>`).join('')}</div></div>
        ${old ? '' : `<div class="page-seg">${Object.entries(T.SETS).map(([k, [n]]) => `<button type="button" data-act="set" data-v="${k}"${k === F.set ? ' class="on"' : ''}>${n}</button>`).join('')}</div>`}
        ${this.h2(`${list.length} player${list.length === 1 ? '' : 's'}`)}<div class="nt-wrap"><table class="nt sortable"><thead><tr><th>Player</th><th>Team</th>${cols.map(c => `<th${c === F.sort ? ` class="on" aria-sort="${F.desc ? 'descending' : 'ascending'}"` : ''}><button type="button" data-act="sort" data-v="${c}" title="${esc(T.COL[c][1])}">${T.COL[c][0]}</button></th>`).join('')}</tr></thead><tbody>${list.slice(0, F.n).map(([p, x], i) => this.tr([`<span class="rk">${i + 1}</span>${this.pl(p.id)}`, (t => (S.info(t) ? `<a class="tl" href="#/team/${t}">${this.logo(t, 20)}<span>${t}</span></a>` : esc(t)))(x.t || this.at(p)), ...cols.map(c => (c === F.sort ? `<b>${val(p, x, c)}</b>` : val(p, x, c)))])).join('')}</tbody></table></div>${list.length > F.n ? '<p><button type="button" class="nba-more" data-act="more">Show more</button></p>' : ''}`;
    },
    async csv() {
      const F = this.F(), cols = T.SETS[F.set][1], list = await this.statRows(), cell = v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
      const text = [['Player', 'Team', ...cols.map(c => T.COL[c][1])].map(cell).join(','), ...list.map(([p, x]) => [p.n, x.t || this.at(p), ...cols.map(c => (c === 'yrs' ? this.through(p) : T.COL[c][2] === '%' && x[c] != null ? +(x[c] * 100).toFixed(1) : typeof x[c] === 'number' ? +x[c].toFixed(2) : ''))].map(cell).join(','))].join('\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = 'nba-rp-stats.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    },
    teamStats() {
      if (!this.started()) return '<p class="nba-none">No games played yet.</p>';
      const st = this.tsort || (this.tsort = ['net', true]), list = S.ids().map(t => T.team(this.L, t)).sort((a, b) => b.net - a.net);
      return `<section>${this.table(['Team', 'W–L', ...T.TEAMSET.map(k => T.COL[k][0])], list.map((x, i) => this.tr([`<span class="rk">${i + 1}</span>${this.team1(x.id, 22)}`, this.rec(x.id), ...T.TEAMSET.map(k => (k === 'net' ? `<b class="${kl(x.net)}">${sgn(x.net)}</b>` : T.show(k, x[k])))])))}</section>${st ? '' : ''}`;
    },
    leaderPage() {
      const K = this.started() ? [['pts', 'Points'], ['reb', 'Rebounds'], ['ast', 'Assists'], ['stl', 'Steals'], ['blk', 'Blocks'], ['tpm', 'Threes'], ['epm', 'EPM'], ['rapm', 'RAPM'], ['vorp', 'VORP'], ['per', 'PER'], ['ts', 'True shooting'], ['min', 'Minutes']] : [['pts', 'Points'], ['reb', 'Rebounds'], ['ast', 'Assists'], ['stl', 'Steals'], ['blk', 'Blocks'], ['min', 'Minutes']];
      const low = k => (['ts', 'per', 'epm', 'rapm'].includes(k) ? 400 : 10);
      return `${this.started() ? '' : `<p class="nba-note">From ${this.past(1)}.</p>`}<div class="col-3 first">${K.map(([k, n]) => `<section>${this.h2(n)}<ol class="nl-list">${this.leaders(k, low(k)).filter(x => low(k) === 10 || this.lines()[x[0]].min >= 24).slice(0, 10).map(([id, v], i) => `<li><em class="n">${i + 1}</em>${this.logo(this.at(id), 24)}<span>${this.pl(id)}</span><b>${T.show(k, v)}</b></li>`).join('')}</ol></section>`).join('')}</div>`;
    },

    // ---------- Playoffs ----------
    champBand() {
      const L = this.L, c = L.po && L.po.champ;
      if (!c) return '';
      const s = L.po.series.find(x => x.r === 3);
      return `<a class="champ" href="#/series/${s.id}" style="background:${S.info(c).color}"><i><img src="../nbalogos/${encodeURIComponent(S.info(c).logo)}.png" alt=""></i><span><small>${L.label} NBA champions</small><b>${esc(S.info(c).name)}</b>${s.mvp ? `<small>Finals MVP: ${esc(L.players[s.mvp.id].n)}</small>` : ''}</span></a>`;
    },
    async playoffs(sub) {
      if (sub === 'lottery') return this.lotteryPage();
      const L = this.L, po = L.po, live = po && po.series.length, box = (rows, href, note) => `<${href ? `a href="${href}"` : 'div'} class="br-s">${rows.map(([seed, t, n, win]) => `<span class="${win === true ? 'win' : win === false ? 'loss' : ''}"><em>${seed || ''}</em>${t ? `${this.logo(t, 22)}<b>${esc(S.info(t).short)}</b>` : '<b class="tbd">To be decided</b>'}<u>${n == null ? '' : n}</u></span>`).join('')}${note ? `<small>${note}</small>` : ''}</${href ? 'a' : 'div'}>`;
      const conf = c => {
        const q = po ? po.pi[c] : { seeds: S.standings(L, c).slice(0, 10) }, sd = q.seeds, res = k => { const g = po && po.played.concat(po.next).find(x => x.id === `${L.season}-pi-${c[0]}${k}`); return g && { g, r: L.res[g.id] }; };
        const pi = (k, h, a, sh, sa, note) => { const x = res(k), r = x && x.r; return box([[sh, h, r ? r.hs : null, r ? r.hs > r.as : null], [sa, a, r ? r.as : null, r ? r.as > r.hs : null]], x ? `#/game/${x.g.id}` : '', note); };
        const ser = (r, slot, guess) => { const s = live && po.series.find(x => x.r === r && x.c === c && x.slot === slot); return s ? box([[s.sh, s.hi, s.w[0], s.win ? s.win === s.hi : null], [s.sl, s.lo, s.w[1], s.win ? s.win === s.lo : null]], `#/series/${s.id}`) : box(guess || [[], []]); };
        const g = (x, y) => [[x, sd[x - 1]], [y, y <= 6 ? sd[y - 1] : (y === 7 ? q.s7 : q.s8) || null]];
        return `<section>${this.h2(c)}<div class="bracket"><div><h3 class="nba-h3">Play-in</h3>${pi(1, sd[6], sd[7], 7, 8, 'Winner is the 7 seed')}${pi(2, sd[8], sd[9], 9, 10, 'Loser is out')}${q.g3 ? pi(3, q.l7, q.w9, sd.indexOf(q.l7) + 1, sd.indexOf(q.w9) + 1, 'Winner is the 8 seed') : ''}</div><div><h3 class="nba-h3">First round</h3>${ser(0, 0, g(1, 8))}${ser(0, 1, g(4, 5))}${ser(0, 2, g(3, 6))}${ser(0, 3, g(2, 7))}</div><div><h3 class="nba-h3">Semifinals</h3>${ser(1, 0)}${ser(1, 1)}</div><div><h3 class="nba-h3">Conference finals</h3>${ser(2, 0)}</div></div></section>`;
      };
      const f = live && po.series.find(s => s.r === 3);
      return `${this.h1('Playoffs', po ? `${L.label}` : 'If the season ended today')}${this.tabs('#/playoffs', [['', 'Bracket'], ['lottery', 'Draft lottery']], '')}${this.champBand()}${f ? `<section>${this.h2('NBA Finals')}<div class="br-final">${box([[f.sh, f.hi, f.w[0], f.win ? f.win === f.hi : null], [f.sl, f.lo, f.w[1], f.win ? f.win === f.lo : null]], `#/series/${f.id}`)}</div></section>` : ''}${conf('East')}${conf('West')}`;
    },
    async series(id) {
      const L = this.L, s = L.po && L.po.series.find(x => x.id === id);
      if (!s) return this.playoffs();
      const row = gid => { const g = this.find1(gid), r = L.res[gid]; return `<li><small class="d">${Cal.short(g.d)}</small><a class="tl" href="#/game/${gid}"><span>${g.po.name} at ${esc(S.info(g.h).short)}</span></a><b>${r ? `${g.a} ${r.as}, ${g.h} ${r.hs}${r.ot ? ' (OT)' : ''}` : `${ampm(g.m)} ET`}</b></li>`; };
      const rows = (await Promise.all(s.g.map(g => this.box(g)))).filter(Boolean), tot = {};
      rows.forEach(g => [g.r.home, g.r.away].forEach(x => x.lines.forEach(l => { const q = tot[l.id] || (tot[l.id] = { t: x.id, n: 0, l: S.zero() }); q.n++; l.l.forEach((v, i) => { q.l[i] += v; }); })));
      const tb = t => `<section>${this.h2(esc(S.info(t).short))}${this.table(['Player', 'GP', 'Min', 'Pts', 'Reb', 'Ast', 'Stl', 'Blk', 'FG%', '3P%'], Object.entries(tot).filter(([, q]) => q.t === t).sort((a, b) => b[1].l[0] - a[1].l[0]).slice(0, 10).map(([i, q]) => this.tr([this.pl(i), q.n, f1(q.l[0] / 60 / q.n), f1(q.l[B.pts] / q.n), f1((q.l[B.orb] + q.l[B.drb]) / q.n), f1(q.l[B.ast] / q.n), f1(q.l[B.stl] / q.n), f1(q.l[B.blk] / q.n), pc(q.l[B.fgm], q.l[B.fga]), pc(q.l[B.tpm], q.l[B.tpa])])))}</section>`;
      const lead = s.w[0] === s.w[1] ? `Tied ${s.w[0]}–${s.w[1]}` : `${S.info(s.w[0] > s.w[1] ? s.hi : s.lo).short} ${s.win ? 'wins' : 'leads'} ${Math.max(...s.w)}–${Math.min(...s.w)}`;
      return `${this.h1(`${esc(S.info(s.hi).short)} vs ${esc(S.info(s.lo).short)}`, `${s.c ? `${s.c} ` : ''}${s.c ? S.ROUNDS[s.r].toLowerCase().replace('conference ', '') : S.ROUNDS[s.r]} · ${esc(lead)}`)}<p><a class="nba-more" href="#/playoffs">Back to the bracket</a></p><section>${this.h2('Games')}<ul class="line-list">${s.g.map(row).join('')}</ul></section>${s.mvp ? `<p class="nba-note">${s.r === 3 ? 'Finals' : `${s.c} finals`} MVP: ${this.pl(s.mvp.id)}, ${s.mvp.line[0]} points, ${s.mvp.line[1]} rebounds and ${s.mvp.line[2]} assists a game.</p>` : ''}${rows.length ? `<div class="col-2">${tb(s.hi)}${tb(s.lo)}</div>` : ''}`;
    },

    // ---------- Awards ----------
    starDay(v) {
      const L = this.L, D = S.dates(L.season), st = L.star;
      if (v === D.star - DAY) { const c = st && st.sat; return c ? `<div class="col-2 first"><section>${this.h2('3-Point Contest')}${this.table(['Player', 'Round 1', 'Final'], c.three.r1.map(x => { const f = c.three.f.find(y => y.id === x.id); return this.tr([`${this.logo(this.at(x.id), 22)} ${this.pl(x.id)}`, x.s, f ? `<b>${f.s}</b>` : '–'], f && f.id === c.three.f[0].id ? 'won' : ''); }))}</section><section>${this.h2('Dunk Contest')}${this.table(['Player', 'Score'], c.dunk.map((x, i) => this.tr([`${this.logo(this.at(x.id), 22)} ${this.pl(x.id)}`, `<b>${x.s}</b>`], i ? '' : 'won')))}</section></div>` : '<p class="nba-none">All-Star Saturday: the 3-Point Contest and the Dunk Contest.</p>'; }
      return st && st.done ? `<div class="dl-games one"><article class="dg wide"><div class="dg-team ${st.score[0] > st.score[1] ? 'win' : 'loss'}"><span>East</span><b>${st.score[0]}</b></div><div class="dg-team ${st.score[1] > st.score[0] ? 'win' : 'loss'}"><span>West</span><b>${st.score[1]}</b></div><div class="dg-foot"><span>MVP: ${this.pl(st.mvp)}, ${st.line[0]} pts</span><a class="nba-more" href="#/game/${L.season}-star">Box score</a></div></article></div>${this.starTeams()}` : `<p class="nba-none">The All-Star Game, 8:00 PM ET.</p>${this.starTeams()}`;
    },
    starTeams() {
      const L = this.L, st = L.star;
      if (!st) return '';
      const X = this.lines(), sec = c => { const k = c.toLowerCase(), l = st[k].map(i => [i, 1]).concat(((st.res || {})[k] || []).map(i => [i, 0])), subs = (st.subs || {})[k] || []; return `<section>${this.h2(c)}${this.table(['Player', 'Pts', 'Reb', 'Ast'], l.map(([i, s], n) => this.tr([`${this.logo(this.at(i), 22)} ${this.pl(i)}`, f1(X[i].pts), f1(X[i].reb), f1(X[i].ast)], n === 4 ? 'cut' : '')))}${subs.length ? `<p class="nba-note">Injury replacements: ${subs.map(i => this.pl(i)).join(', ')}</p>` : ''}</section>`; };
      return `<div class="col-2">${sec('East')}${sec('West')}</div>`;
    },
    async awards(tab) {
      if (tab === 'voting') return this.voting();
      const L = this.L, A = L.awards, X = this.lines(), D = S.dates(L.season);
      let h = this.h1('Awards', L.label);
      if (A) {
        const top = [['mvp', 'Most Valuable Player'], ['dpoy', 'Defensive Player of the Year'], ['roy', 'Rookie of the Year'], ['smoy', 'Sixth Man of the Year'], ['mip', 'Most Improved Player']];
        h += `<div class="race-grid three">${top.map(([k, n]) => { const w = A[k][0]; return w ? `<div class="race"><h4>${n}</h4><a class="race-lead" href="#/player/${w.id}">${this.logo(this.at(w.id), 64)}<b>${esc(L.players[w.id].n)}</b><small>${f1(X[w.id].pts)} pts · ${f1(X[w.id].reb)} reb · ${f1(X[w.id].ast)} ast</small></a><ol>${A[k].slice(1, 5).map((x, i) => `<li><a href="#/player/${x.id}"><i>${i + 2}</i>${this.logo(this.at(x.id), 22)}<span>${esc(L.players[x.id].n)}</span></a></li>`).join('')}</ol></div>` : ''; }).join('')}<div class="race"><h4>Coach of the Year</h4><a class="race-lead" href="#/team/${A.coy[0].id}">${this.logo(A.coy[0].id, 64)}<b>${esc(L.teams[A.coy[0].id].coach)}</b><small>${this.rec(A.coy[0].id)}</small></a><ol>${A.coy.slice(1, 5).map((x, i) => `<li><a href="#/team/${x.id}"><i>${i + 2}</i>${this.logo(x.id, 22)}<span>${esc(L.teams[x.id].coach)}</span></a></li>`).join('')}</ol></div></div>`;
        h += `<div class="col-3">${[['nba', 'All-NBA', 3], ['def', 'All-Defensive', 2], ['rook', 'All-Rookie', 2]].map(([k, n, c]) => `<section>${this.h2(n)}${Array.from({ length: c }, (_, i) => `<h3 class="nba-h3">${['First', 'Second', 'Third'][i]} team</h3><ul class="nl-list tight">${A[k][i].map(id => `<li>${this.logo(this.at(id), 22)}<span>${this.pl(id)}</span></li>`).join('')}</ul>`).join('')}</section>`).join('')}</div>`;
      } else h += `<p class="nba-none">Awards are voted on after the last day of the regular season, ${Cal.short(D.end)}. <a class="nba-more" href="#/race/awards">See the races</a></p>`;
      if (L.star) h += `<section>${this.h2('All-Star', L.star.done ? `<a class="nba-more" href="#/game/${L.season}-star">The game</a>` : '')}${L.star.done ? `<p class="nba-note">${L.star.score[0] > L.star.score[1] ? 'East' : 'West'} won ${Math.max(...L.star.score)}–${Math.min(...L.star.score)}. MVP: ${this.pl(L.star.mvp)}.</p>` : ''}${this.starTeams()}</section>${L.star.sat ? this.starDay(D.star - DAY) : ''}`;
      else if ((L.votes || []).length) h += `<section>${this.h2('All-Star voting', '<a class="nba-more" href="#/awards/voting">Full count</a>')}${this.voteCols(L.votes[L.votes.length - 1], 5)}</section>`;
      if (L.star && (L.votes || []).length) h += '<p><a class="nba-more" href="#/awards/voting">All-Star voting, count by count</a></p>';
      if ((L.months || []).length) h += `<section>${this.h2('Players of the month')}${this.table(['Month', 'East', 'West', 'East rookie', 'West rookie'], L.months.slice().reverse().map(m => { const c = (l, k) => { const w = l.find(x => x.c === k); return w ? `${this.logo(this.at(w.id), 20)} ${this.pl(w.id)} <small>${w.line.map(v => v.toFixed(1)).join(' / ')}</small>` : '–'; }; return this.tr([m.name, c(m.win, 'East'), c(m.win, 'West'), c(m.rook, 'East'), c(m.rook, 'West')]); }), 'words')}</section>`;
      if (L.weeks.length) h += `<section>${this.h2('Players of the week')}${this.table(['Week of', 'East', 'West'], [...new Set(L.weeks.map(w => w.d))].sort((a, b) => b - a).map(d => { const c = k => { const w = L.weeks.find(x => x.d === d && x.c === k); return w ? `${this.logo(this.at(w.id), 20)} ${this.pl(w.id)} <small>${w.line.map(v => v.toFixed(1)).join(' / ')}</small>` : '–'; }; const m = d - ((dt(d).getUTCDay() + 6) % 7) * DAY - 7 * DAY; return this.tr([Cal.short(m), c('East'), c('West')]); }), 'words')}</section>`;
      const mo = L.moments || [];
      if (mo.length && root.NBAMoments) h += `<section>${this.h2('Watch again')}<ul class="nl-list again">${[['tipoff', { k: 'tipoff', d: D.open }], ...mo.map((m, i) => [i, m])].reverse().map(([i, m]) => `<li><small>${Cal.short(m.d)}</small><span>${esc(NBAMoments.title(m))}</span><button type="button" class="watch-btn" data-act="scene" data-v="${i}">Watch</button></li>`).join('')}</ul></section>`;
      return h;
    },
    voteCols(v, n) { return `<div class="col-2 first">${['East', 'West'].map(c => `<section>${this.h2(c)}${this.table(['Player', 'Votes'], v[c].slice(0, n).map(([id, k], i) => this.tr([`<span class="rk">${i + 1}</span>${this.logo(this.at(id), 22)} ${this.pl(id)}`, k.toLocaleString('en-US')], i === 4 && n > 5 ? 'cut' : '')))}</section>`).join('')}</div>`; },
    voting() {
      const L = this.L, all = (L.votes || []).map((v, i) => [`${['First', 'Second', 'Third'][i]} returns, ${Cal.short(v.d)}`, v]).concat(L.final ? [[`Final count, ${Cal.short(L.final.d)}`, L.final]] : []).reverse();
      return `${this.h1('All-Star voting', 'Fans are half the vote for the starters. Players and media are the rest.')}<p><a class="nba-more" href="#/awards">Back to awards</a></p>${all.length ? all.map(([n, v]) => `<section><h3 class="nba-h1 sm">${n}</h3>${this.voteCols(v, 10)}</section>`).join('') : '<p class="nba-none">No votes counted yet.</p>'}`;
    },

    // ---------- History ----------
    async history() {
      const L = this.L, K = [['pts', 'Points'], ['reb', 'Rebounds'], ['ast', 'Assists'], ['tpm', 'Threes'], ['stl', 'Steals'], ['blk', 'Blocks']], foe = (g, p) => { const c = this.clubs(p), home = c.includes(g.h) && !(c.includes(g.a) && this.at(p) === g.a); return `${Cal.short(g.d)} ${home ? 'vs' : 'at'} ${S.info(home ? g.a : g.h).short}`; };
      const yrs = L.seasons.slice().reverse(), t1 = n => (n ? this.team1(n, 22) : '–'), wins = {}; L.seasons.forEach(s => { wins[s.champ] = (wins[s.champ] || 0) + 1; });
      const str = S.ids().map(t => [t, L.teams[t].rec.top || 0]).filter(x => x[1] > 1).sort((a, b) => b[1] - a[1]).slice(0, 6), cold = S.ids().map(t => [t, -(L.teams[t].rec.low || 0)]).filter(x => x[1] > 1).sort((a, b) => b[1] - a[1]).slice(0, 6);
      const nm = n => { const p = this.P().find(x => x.n === n); return p ? this.pl(p.id) : esc(n || '–'); };
      return `${this.h1('Record book')}${L.highs.pts ? `<section>${this.h2(`Single-game highs, ${L.label}`)}<div class="col-3 first">${K.map(([k, n]) => `<div><h3 class="nba-h3">${n}</h3><ol class="nl-list hi">${(L.highs[k] || []).slice(0, 5).map(([v, id, gid]) => { const g = this.find1(gid); return `<li><b>${v}</b>${this.logo(this.at(id), 24)}<span>${this.pl(id)}<small><a href="#/game/${gid}">${esc(foe(g, L.players[id]))}</a></small></span></li>`; }).join('')}</ol></div>`).join('')}</div></section>` : ''}<section>${this.h2('Season by season')}${this.table(['Season', 'Champion', 'Runner-up', 'Finals', 'MVP', 'Finals MVP', 'Defensive Player', 'Rookie'], yrs.map(s => this.tr([s.y, t1(s.champ), t1(s.runner), esc((s.score || '').replace('-', '–')), nm(s.mvp), nm(s.fmvp), nm(s.dpoy), nm(s.roy)])), 'words')}</section><div class="col-3"><section>${this.h2('Titles since 2027')}<ul class="nl-list">${Object.entries(wins).sort((a, b) => b[1] - a[1]).map(([t, n]) => `<li>${this.logo(t, 24)}<span>${esc(S.info(t).name)}</span><b>${n}</b></li>`).join('')}</ul></section>${str.length ? `<section>${this.h2('Longest win streaks')}<ul class="nl-list">${str.map(([t, n]) => `<li>${this.logo(t, 24)}<span>${esc(S.info(t).short)}</span><b>${n}</b></li>`).join('')}</ul></section><section>${this.h2('Longest losing streaks')}<ul class="nl-list">${cold.map(([t, n]) => `<li>${this.logo(t, 24)}<span>${esc(S.info(t).short)}</span><b>${n}</b></li>`).join('')}</ul></section>` : ''}</div>`;
    }
  };

  root.NBARP = UI;
  if (!root.__NBA_NO_AUTOSTART) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => UI.start()); else UI.start(); }
})(window);

// ============================================================
// Draft RP
//
// The NBA draft of the BYTHERIM college universe. It follows the NCAA RP
// through the whole year, and every offseason it is where the draft
// actually happens:
//
//   live       season in progress: a projected board and mock draft
//   declared   the NCAA Tournament is over and the class has declared
//   combine    measurements, athletic testing, shooting and interviews
//   lottery    the order for the top 14 picks is drawn
//   workouts   prospects visit the teams picking near them
//   deadline   early entrants stay in or return to school
//   complete   draft night has been held
//
// With a save in this browser, each step is run from here (see
// draft-cycle.js) and written back to the save; the NCAA RP waits at its
// "NBA Draft" step until draft night is over.
//
// Two sources:
//   official  data/universe.json, published from the owner's save, so
//             every visitor sees the same draft (read-only)
//   local     the NCAA RP save in this browser ("ByTheRimUniverse")
// ============================================================

const DraftRP = {
  state: {
    loaded: false,
    source: null,          // 'official' | 'local'
    sources: { official: null, local: null },
    stage: 'live',
    seasonYear: null,
    seasonLabel: '',
    draftYear: null,
    prospects: [],         // declared (or in-season) pool, each with a score
    masterBoard: [],       // top 30, model order
    customOrder: [],
    hiddenBoardIds: [],
    view: 'master',
    poolSearch: '',
    poolPos: 'ALL',
    boardPos: 'ALL',
    boardLayout: 'tiers',  // the board as tier cards, or the sortable table
    boardFilter: 'ALL',    // which prospects the tier cards show
    sortKey: null,         // a column of the board and pool tables, or null for model rank
    sortDir: -1,
    statMode: 'box',
    league: null,
    mock: null,
    mockSeed: 0,
    mockTeamFilter: 'ALL',
    results: [],
    lottery: null,
    cycle: null,           // the save's draft cycle record
    returning: [],         // withdrew at the deadline
    history: [],
    historyYear: null,
    expanded: null,
    combineGroup: 'ALL',
    combineSort: 'rank',
    combineDir: 1,
    workoutTeam: 'ALL',
    busy: false
  },

  UNIVERSE_URL: '../data/universe.json',
  SOURCE_KEY: 'bytherim-draft-source',
  CUSTOM_BOARD_KEY: 'bytherim-draft-board',
  BOARD_SIZE: 30,
  LIVE_POOL: 150,

  // Where the draft is, in order. `cycle.stage` names the last step done.
  TRACK: [
    { key: 'live',     label: 'Season' },
    { key: 'declared', label: 'Declarations' },
    { key: 'combine',  label: 'Combine' },
    { key: 'lottery',  label: 'Lottery' },
    { key: 'workouts', label: 'Workouts' },
    { key: 'deadline', label: 'Deadline' },
    { key: 'complete', label: 'Draft Night' }
  ],

  // ---------- Theme (shared behaviour with the NCAA RP page) ----------

  THEME_KEY: 'bytherim-rp-theme',

  initTheme() {
    if (window.BTR) return;
    let saved = null;
    try { saved = localStorage.getItem(this.THEME_KEY); } catch (e) { /* storage blocked */ }
    this.applyTheme(saved || 'system');
  },

  applyTheme(mode) {
    const root = document.documentElement;
    if (mode === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', mode);
    try { localStorage.setItem(this.THEME_KEY, mode); } catch (e) { /* storage blocked */ }
    document.querySelectorAll('.theme-btn').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-theme-mode') === mode);
    });
  },

  // ---------- Loading ----------

  async init() {
    if (typeof Cloud !== 'undefined') Cloud.onChange(() => this.syncBoardsFromCloud());
    this.initTheme();
    document.querySelectorAll('[data-cutscene-toggle]').forEach(el => { if (window.Cutscene) Cutscene.renderToggle(el); });
    const [official, local] = await Promise.all([this.loadOfficial(), this.loadLocal()]);
    this.state.sources = { official, local };

    let pref = null;
    try { pref = localStorage.getItem(this.SOURCE_KEY); } catch (e) { /* storage blocked */ }
    // A save whose draft is under way always opens on the save: that's
    // where there's something to do.
    const localBusy = local && ['declared', 'combine', 'lottery', 'workouts', 'deadline'].includes(local.stage);
    const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
    // A link from a player page in the NCAA RP opens that save's board.
    const linkedPlayer = q && q.get('player');
    const pick = localBusy || (linkedPlayer && local) ? 'local'
      : (pref && this.state.sources[pref]) ? pref : official ? 'official' : local ? 'local' : null;
    if (!pick) {
      this.showEmpty('The draft follows the NCAA RP. Once a season is underway — in the official universe or a save of your own — the projected board and mock draft show up here.');
      return;
    }
    if (q && q.get('view')) this.state.view = q.get('view');
    this.useSource(pick, false);
    if (linkedPlayer) this.openLinkedPlayer(linkedPlayer);
  },

  // The "…" menu in the header.
  toggleMenu(force) {
    const menu = document.getElementById('draftMenu'), btn = document.getElementById('draftMenuBtn');
    if (!menu || !btn) return;
    const open = force === undefined ? !menu.classList.contains('open') : force;
    menu.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', String(open));
    if (!this._menuBound) {
      this._menuBound = true;
      document.addEventListener('click', e => { if (!e.target.closest('.app-menu-wrap')) this.toggleMenu(false); });
      document.addEventListener('keydown', e => { if (e.key === 'Escape') this.toggleMenu(false); });
    }
  },

  // ?player=<id>: open the board with that prospect's profile expanded.
  openLinkedPlayer(id) {
    const onBoard = (this.state.masterBoard || []).some(e => e.player.id === id);
    const drafted = (this.state.results || []).some(r => r.id === id);
    // A player from an earlier draft opens in that year's results.
    const past = !onBoard && !drafted ? (this.state.history || []).find(h => (h.picks || []).some(p => p.id === id)) : null;
    if (!onBoard && !drafted && !past) return;
    if (past) this.state.historyYear = past.year;
    this.state.view = onBoard ? 'master' : 'mock';
    this.state.expanded = id;
    this.render();
  },

  async loadOfficial() {
    if (typeof fetch === 'undefined') return null;
    try {
      // With accounts on, the universe an admin published; else the file.
      let u;
      if (typeof Cloud !== 'undefined') u = await Cloud.universe(this.UNIVERSE_URL);
      else {
        const res = await fetch(this.UNIVERSE_URL, { cache: 'no-cache' });
        if (!res.ok) return null;
        u = await res.json();
      }
      return u && u.draft && u.season ? this.contextFromUniverse(u) : null;
    } catch (e) {
      return null;
    }
  },

  contextFromUniverse(u) {
    const winPct = {};
    (u.teams || []).forEach(t => {
      const gp = (t.wins || 0) + (t.losses || 0);
      winPct[t.school] = gp > 0 ? t.wins / gp : 0.5;
    });
    const d = u.draft;
    const stage = this.TRACK.some(t => t.key === d.stage) ? d.stage : 'live';
    return {
      source: 'official',
      seasonYear: u.season.year,
      seasonLabel: u.season.label || this.seasonLabelFor(u.season.year),
      phase: u.season.phase || '',
      week: u.season.week || 0,
      draftYear: d.year || u.season.year + 1,
      stage,
      pool: d.pool || [],
      winPct: s => (winPct[s] !== undefined ? winPct[s] : 0.5),
      results: d.results || [],
      lottery: d.lottery || null,
      league: d.league || null,
      cycle: d.cycle || null,
      returning: d.returning || [],
      history: d.history || [],
      updated: u.publishedAt || null
    };
  },

  // The NCAA RP save in this browser.
  async loadLocal() {
    if (typeof db === 'undefined' || !db.leagueState) return null;
    let saved, players, teams;
    try {
      saved = await db.leagueState.get(1);
      players = await db.players.toArray();
      teams = await db.teams.toArray();
    } catch (err) {
      console.error('Draft RP: error reading save', err);
      return null;
    }
    if (!saved || !players || players.length === 0) return null;
    // International pros live in the league record, not the players table.
    const pros = (saved.proPlayers || []).map(p => ({ ...p }));
    players = players.concat(pros);

    const year = saved.currentYear || 2028;
    const draftYear = year + 1;           // a 2028-29 season feeds the 2029 draft
    const history = (saved.draftHistory || []).slice();
    if (!history.length && (saved.draftResults || []).length && saved.lastDeclarationsYear != null) {
      history.push({ year: saved.lastDeclarationsYear + 1, picks: saved.draftResults, lottery: saved.draftLottery || null });
    }
    const thisDraft = history.find(h => h.year === draftYear);
    const declared = saved.draftDeclarations || [];
    const cycle = saved.draftCycle && saved.draftCycle.year === draftYear ? saved.draftCycle : null;
    let stage;
    if (!saved.ncaaDone) stage = 'live';
    else if (cycle) stage = cycle.stage;
    else stage = thisDraft ? 'complete' : declared.length ? 'declared' : 'live';
    const winPct = this.buildWinPctLookup(teams, year);

    const byId = {};
    players.forEach(p => { byId[p.id] = p; });
    // Who leads his conference / the NCAA this season, for the bold marks on a
    // prospect's stat lines: read across everyone in the saved league.
    const leads = typeof LeadersCore !== 'undefined'
      ? LeadersCore.compute(players.filter(p => !p.isPro && p.stats).map(p => ({ id: p.id, conf: p.conference, stats: p.stats })))
      : new Map();
    const snapshot = (saved.lastDeclarationsYear === year ? saved.lastDeclarations : null) || [];
    const snapById = {};
    snapshot.forEach(d => { snapById[d.id] = d; });

    let pool;
    if (stage === 'live') {
      pool = players;
    } else {
      const source = stage === 'complete' && snapshot.length ? snapshot : declared;
      pool = source.map(d => {
        const live = byId[d.id];
        if (live && live.stats && live.stats.gp !== undefined) return live;
        return this.declarationToPlayer(snapById[d.id] || d);
      }).filter(Boolean);
    }
    // A declared class was marked when it was captured (the field has since lost
    // those who left); anyone else is marked from the league as it stands.
    pool.forEach(p => { p.leads = (snapById[p.id] && snapById[p.id].leads) || leads.get(p.id) || p.leads || null; });

    let league = (saved.nbaLeagues || {})[draftYear] || null;
    let leagueGenerated = false;
    if (!league && typeof NBACore !== 'undefined' && stage !== 'live') {
      league = NBACore.generateLeagueState(draftYear);
      leagueGenerated = true;
    }
    return {
      source: 'local',
      when: saved.weekOpen && saved.lastDay && typeof CalendarCore !== 'undefined' ? CalendarCore.long(saved.lastDay) : '',
      seasonYear: year,
      seasonLabel: this.seasonLabelFor(year),
      phase: saved.currentPhase || '',
      week: saved.currentWeek || 0,
      draftYear, stage, pool, winPct,
      results: thisDraft ? thisDraft.picks || [] : [],
      lottery: thisDraft ? thisDraft.lottery || null : (cycle && cycle.lottery ? { year: draftYear, winners: cycle.lottery.winners } : null),
      league, leagueGenerated,
      cycle,
      returning: cycle && stageAtLeast(cycle.stage, 'deadline') ? (saved.returningPlayers || []) : [],
      history,
      updated: null,
      // Kept for running the cycle from here.
      saved, players, byId, declared, proIds: new Set(pros.map(p => p.id))
    };
  },

  // The save moved on (a day was played from here): read it again.
  async reloadLocal() {
    const fresh = await this.loadLocal();
    if (!fresh) return;
    this.state.sources.local = fresh;
    if (this.state.source === 'local') this.useSource('local', false);
  },

  seasonLabelFor(year) { return `${year}-${String(year + 1).slice(2)}`; },

  useSource(key, remember = true) {
    const c = this.state.sources[key];
    if (!c) return;
    const s = this.state;
    s.source = key;
    s.stage = c.stage;
    s.seasonYear = c.seasonYear;
    s.seasonLabel = c.seasonLabel;
    s.draftYear = c.draftYear;
    s.results = c.results;
    s.lottery = c.lottery;
    s.cycle = c.cycle || null;
    s.returning = c.returning || [];
    s.history = (c.history || []).slice().sort((a, b) => b.year - a.year);
    s.historyYear = c.draftYear;
    s.expanded = null;
    s.mockTeamFilter = 'ALL';
    s.mockSeed = 0;

    const limit = c.stage === 'live' ? this.LIVE_POOL : c.pool.length;
    const opts = { draftYear: c.draftYear };
    s.prospects = typeof DraftCore === 'undefined' ? []
      : DraftCore.buildBigBoard(c.pool, c.winPct, limit, opts).map(entry => ({ ...entry, tags: DraftCore.scoutingTags(entry) }));
    if (typeof DraftCore !== 'undefined') {
      const inPool = new Set(s.prospects.map(e => e.player.id));
      c.pool.forEach(p => {
        if (inPool.has(p.id)) return;
        const sd = p.scriptedDraft;
        const hasPd = p.predraft && p.predraft.year === c.draftYear;
        // International pros are always in the pool, however far down.
        if (!(sd && sd.year === c.draftYear) && !hasPd && !(p.isPro && DraftCore.ageEligible(p, c.draftYear))) return;
        const entry = { player: p, ...DraftCore.scoreProspect(p, c.winPct(p.school), opts) };
        s.prospects.push({ ...entry, tags: DraftCore.scoutingTags(entry) });
      });
      s.prospects.sort((a, b) => b.score - a.score);
    }
    s.masterBoard = s.prospects.slice(0, this.BOARD_SIZE);
    s.league = c.league || this.cachedLeague(c.draftYear);
    if (typeof NBACore !== 'undefined' && s.league) NBACore.completeLeague(s.league, c.draftYear);
    this.buildMock();
    this.loadCustomBoard();
    if (!this.viewAvailable(s.view)) s.view = 'master';
    s.loaded = true;

    if (remember) { try { localStorage.setItem(this.SOURCE_KEY, key); } catch (e) { /* storage blocked */ } }
    this.renderChrome();
    this.render();
  },

  buildWinPctLookup(teams, seasonYear) {
    const map = {};
    (teams || []).forEach(t => {
      const hist = (t.history || []).find(h => h.year === seasonYear);
      let w = null, l = null;
      if (hist) { w = hist.wins; l = hist.losses; }
      else if (t.simData) { w = t.simData.wins; l = t.simData.losses; }
      const gp = (w || 0) + (l || 0);
      map[t.school] = gp > 0 ? w / gp : 0.5;
    });
    return (school) => (map[school] !== undefined ? map[school] : 0.5);
  },

  declarationToPlayer(d) {
    if (!d || !d.name) return null;
    return {
      id: d.id, name: d.name, school: d.school, pos: d.pos, class: d.class,
      conference: d.conference || '', rating: d.rating,
      ht: d.ht || '', wt: d.wt || '', hometown: d.hometown || '',
      hs: d.hs || '', jersey: d.jersey || '', rsci: d.rsci || null, dob: d.dob || null, born: d.born || null,
      collegeHistory: d.collegeHistory || (d.school ? [d.school] : []),
      stats: d.stats || { ppg: d.ppg, rpg: d.rpg, apg: d.apg },
      leads: d.leads || null,
      predraft: d.predraft || null,
      bigGameStock: d.bigGameStock || 0, bigGames: d.bigGames || [], runStock: d.runStock || 0,
      _fromDeclaration: true
    };
  },

  showEmpty(message) {
    const el = document.getElementById('draftBody');
    if (el) el.innerHTML = `<div class="draft-empty"><p>${message}</p>
      <a href="./ncaa.html" class="sim-btn">Open the NCAA RP</a></div>`;
    const statusEl = document.getElementById('draftStatus');
    if (statusEl) statusEl.textContent = 'No draft class yet';
    const nav = document.querySelector('.draft-view-nav');
    if (nav) nav.style.display = 'none';
  },

  // ---------- Running the cycle (a save in this browser) ----------

  canRun() {
    const s = this.state;
    return s.source === 'local' && !!this.nextStep() && typeof DraftCycle !== 'undefined' && typeof db !== 'undefined' && !!db.leagueState;
  },

  nextStep() {
    const s = this.state;
    if (s.stage === 'live' || s.stage === 'complete') return null;
    return DraftCycleNext(s.stage);
  },

  localContext() {
    const c = this.state.sources.local;
    const draftYear = c.draftYear;
    const board = limit => DraftCore.buildBigBoard(c.players, c.winPct, limit, { draftYear });
    return {
      draftYear, byId: c.byId, league: c.league,
      declarations: c.declared,
      preset: ((c.saved || {}).nbaLeagues || {})[`rp${draftYear}`] || null,
      history: (c.history || []).filter(d => d.year < draftYear).sort((a, b) => a.year - b.year).map(d => d.lottery && d.lottery.top),
      cycle: c.cycle || { year: draftYear, stage: 'declared', rev: 1 },
      scriptedFor: p => (p && p.scriptedDraft) || null,
      fullBoard: limit => board(limit),
      fullBoardRank: () => { const r = {}; board(400).forEach((e, i) => { r[e.player.id] = i + 1; }); return r; },
      board: () => {
        const ids = new Set(c.declared.map(d => d.id));
        return board(600).filter(e => ids.has(e.player.id));
      }
    };
  },

  async runNextStep() {
    if (typeof BTR !== 'undefined' && BTR.track) BTR.track('draft_rp_step');
    if (!this.canRun() || this.state.busy) return;
    this.state.busy = true;
    this.renderCycleBar();
    const c = this.state.sources.local;
    const before = this.state.stage;
    let res;
    try {
      res = DraftCycle.advance(this.localContext());
      if (!res) return;
      await this.persistStep(res, c);
    } catch (err) {
      console.error('Draft RP: step failed', err);
      alert('That step could not be saved to your NCAA RP save. Nothing was changed.');
      this.state.busy = false;
      this.renderCycleBar();
      return;
    }
    // Reload from the save so every view reads exactly what was written.
    const fresh = await this.loadLocal();
    this.state.sources.local = fresh;
    this.state.busy = false;
    const views = { combine: 'combine', lottery: 'mock', workouts: 'workouts', deadline: 'master', complete: 'mock' };
    this.state.view = views[res.cycle.stage] || this.state.view;
    this.useSource('local', false);
    this.playStepScene(res.cycle.stage, before);
    const top = document.querySelector('.draft-container');
    if (top && top.scrollIntoView) top.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },

  async persistStep(res, c) {
    const changed = new Map();
    const proIds = c.proIds || new Set();
    Object.entries(res.players || {}).forEach(([id, pd]) => {
      const p = c.byId[id];
      if (p) { p.predraft = pd; changed.set(id, p); }
    });
    Object.entries(res.draftFor || {}).forEach(([id, d]) => {
      const p = c.byId[id];
      if (p) { p.draft = d; changed.set(id, p); }
    });
    const patch = { draftCycle: res.cycle, ...(res.state || {}) };
    // A pro's combine and draft go back into the league record's pro list;
    // only college players belong in the players table.
    const changedPros = [...changed.keys()].filter(id => proIds.has(id));
    if (changedPros.length) {
      patch.proPlayers = (c.saved.proPlayers || []).map(p => (changed.has(p.id) ? changed.get(p.id) : p));
      changedPros.forEach(id => changed.delete(id));
    }
    if (res.draftEntry) {
      patch.draftHistory = (c.saved.draftHistory || []).filter(d => d.year !== res.draftEntry.year).concat([res.draftEntry]);
    }
    if (c.leagueGenerated) patch.nbaLeagues = { ...(c.saved.nbaLeagues || {}), [c.draftYear]: c.league };
    await db.transaction('rw', db.leagueState, db.players, async () => {
      await db.leagueState.update(1, patch);
      if (changed.size) await db.players.bulkPut([...changed.values()]);
    });
  },

  // ---------- Header: source switch, status line, stage track, next step ----------

  renderChrome() {
    const s = this.state;
    const c = s.sources[s.source];
    const statusEl = document.getElementById('draftStatus');
    if (statusEl) {
      const who = s.source === 'official' ? 'Official universe' : 'Your save';
      const when = s.source === 'official' && c.updated ? ` · updated ${this.shortDate(c.updated)}` : '';
      const n = c.pool.length;
      const what = {
        live: `${s.seasonLabel} season${c.when ? ' · ' + c.when : c.week ? ' · Week ' + c.week : ''} · projected ${s.draftYear} class`,
        declared: `${n} declared · ${s.draftYear} NBA Draft`,
        combine: `${s.draftYear} Draft Combine complete · ${n} declared`,
        lottery: `${s.draftYear} lottery drawn · ${n} declared`,
        workouts: `${s.draftYear} team workouts under way`,
        deadline: `${n} in the ${s.draftYear} draft after the deadline`,
        complete: `${s.draftYear} NBA Draft complete · ${s.results.length} picks`
      }[s.stage];
      statusEl.textContent = `${who} · ${what}${when}`;
    }

    const srcEl = document.getElementById('draftSource');
    if (srcEl) {
      const both = s.sources.official && s.sources.local;
      srcEl.innerHTML = both ? `<div class="stat-toggle" role="group" aria-label="Universe">
          <button class="theme-btn ${s.source === 'official' ? 'active' : ''}" onclick="DraftRP.useSource('official')">Official</button>
          <button class="theme-btn ${s.source === 'local' ? 'active' : ''}" onclick="DraftRP.useSource('local')">My Save</button>
        </div>` : '';
    }

    const stageEl = document.getElementById('draftStages');
    if (stageEl) {
      // While the season is being played there's no cycle to show yet.
      stageEl.hidden = s.stage === 'live';
      const at = this.TRACK.findIndex(t => t.key === s.stage);
      const next = this.nextStep();
      const sub = {
        live: s.stage === 'live' ? `${s.seasonLabel}${c.week ? ' · Wk ' + c.week : ''}` : s.seasonLabel,
        declared: at >= 1 ? `${(c.cycle && c.cycle.deadline ? c.cycle.deadline.staying + c.cycle.deadline.returning : c.pool.length)} declared` : 'After the tournament',
        combine: c.cycle && c.cycle.combine ? `${c.cycle.combine.invited} invited` : 'Measure & test',
        lottery: s.lottery && s.lottery.winners && s.lottery.winners[0] && at >= 3 ? `${this.shortTeam(s.lottery.winners[0].name)} pick first` : 'Every pick drawn',
        workouts: c.cycle && c.cycle.workouts ? `${c.cycle.workouts.visits} visits` : 'Team visits',
        deadline: c.cycle && c.cycle.deadline ? `${c.cycle.deadline.returning} withdrew` : 'Stay or return',
        complete: s.stage === 'complete' ? `${s.results.length} picks` : 'Two rounds'
      };
      stageEl.innerHTML = this.TRACK.map((st, i) => `
        <li class="${i < at ? 'done' : i === at ? 'current' : next && next.key === st.key ? 'next' : ''}">
          <span class="stage-dot">${i < at ? '✓' : i + 1}</span>
          <span><b>${st.label}</b><small>${sub[st.key]}</small></span>
        </li>`).join('');
    }

    const nav = document.querySelector('.draft-view-nav');
    if (nav) {
      nav.style.display = '';
      nav.innerHTML = this.views().map(v => `<button class="draft-view-btn ${s.view === v.key ? 'active' : ''}" data-view="${v.key}" onclick="DraftRP.setView('${v.key}')">${v.label}</button>`).join('')
        + '<a class="tab-link" href="./ncaa.html">NCAA <span aria-hidden="true">&nearr;</span></a>'
        + '<a class="tab-link" href="../recruiting/">Recruiting <span aria-hidden="true">&nearr;</span></a>';
    }
    this.renderCycleBar();
    const sim = document.getElementById('simWeekBar');
    if (sim) sim.classList.toggle('off', s.source !== 'local' || s.stage !== 'live');
  },

  views() {
    const s = this.state;
    const v = [{ key: 'master', label: 'Big Board' }, { key: 'custom', label: 'My Board' }];
    if (this.hasCombine()) v.push({ key: 'combine', label: 'Combine' });
    if (this.hasWorkouts()) v.push({ key: 'workouts', label: 'Workouts' });
    v.push({ key: 'mock', label: s.stage === 'complete' ? 'Draft Results' : 'Mock Draft' });
    if (this.lotteryField().length) v.push({ key: 'lottery', label: 'Lottery' });
    return v;
  },
  viewAvailable(key) { return this.views().some(v => v.key === key); },
  hasCombine() { return this.state.prospects.some(e => this.pd(e.player) && this.pd(e.player).invited); },
  hasWorkouts() { return this.state.prospects.some(e => this.pd(e.player) && this.pd(e.player).workouts); },
  pd(p) { return p && p.predraft && p.predraft.year === this.state.draftYear ? p.predraft : null; },

  // The call to action for whatever comes next in the cycle.
  renderCycleBar() {
    const el = document.getElementById('draftCycleBar');
    if (!el) return;
    const s = this.state;
    const c = s.sources[s.source] || {};
    const next = this.nextStep();
    const invites = Math.min(78, c.pool ? c.pool.length : 0);
    const onClock = s.lottery && s.lottery.winners && s.lottery.winners[0] ? s.lottery.winners[0].name : null;
    const copy = {
      combine: ['The Draft Combine', `The top ${invites} declared prospects measure, test, shoot and interview in front of every team.`],
      lottery: ['The Draft Lottery', 'The 3-2-1 lottery: every lottery pick is drawn. Find out who picks first.'],
      workouts: ['Team Workouts', 'Prospects visit the teams picking near them — and every front office runs its workouts differently.'],
      deadline: ['The Withdrawal Deadline', 'Early entrants weigh what they heard at the combine and in workouts: stay in the draft, or go back to school.'],
      complete: ['Draft Night', `Sixty picks.${onClock ? ` The ${onClock} are on the clock.` : ''}`]
    };
    if (s.source === 'local' && next && copy[next.key]) {
      const [title, text] = copy[next.key];
      el.innerHTML = `<div class="cycle-bar rp-rise">
        <div class="cycle-bar-text"><span class="cycle-kicker">Next up</span><b>${title}</b><span>${text}</span></div>
        <button class="sim-btn cycle-go" ${s.busy ? 'disabled' : ''} onclick="DraftRP.runNextStep()">${s.busy ? 'Working…' : next.verb}</button>
      </div>`;
    } else if (s.source === 'local' && s.stage === 'complete') {
      el.innerHTML = `<div class="cycle-bar done rp-rise">
        <div class="cycle-bar-text"><span class="cycle-kicker">Draft night is over</span><b>Back to college basketball</b><span>The NCAA RP picks up the offseason at the transfer portal.</span></div>
        <a class="sim-btn cycle-go" href="./ncaa.html">Back to the NCAA RP &rarr;</a>
      </div>`;
    } else if (s.source === 'official' && next) {
      el.innerHTML = `<div class="cycle-bar muted"><div class="cycle-bar-text"><span class="cycle-kicker">Coming up</span><b>${copy[next.key] ? copy[next.key][0] : next.label}</b><span>The official universe moves on when BYTHERIM publishes the next step.</span></div></div>`;
    } else el.innerHTML = '';
  },

  shortDate(iso) {
    const d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  },
  shortTeam(name) { return String(name || '').split(' ').slice(-1)[0]; },

  // ---------- Mock draft ----------

  cachedLeague(draftYear) {
    if (typeof NBACore === 'undefined') return null;
    const key = `bytherim-nba-league-${draftYear}`;
    try {
      const raw = localStorage.getItem(key);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* storage unavailable */ }
    const league = NBACore.generateLeagueState(draftYear);
    try { localStorage.setItem(key, JSON.stringify(league)); } catch (e) { /* storage blocked */ }
    return league;
  },

  seededRng(seedText) {
    let h = 1779033703 ^ seedText.length;
    for (let i = 0; i < seedText.length; i++) {
      h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    let a = h >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },

  // Once the lottery has been drawn, the mock uses the real order; once
  // workouts are done, teams lean toward the prospects who impressed them.
  drawnLottery() {
    const s = this.state;
    const lc = s.cycle && s.cycle.lottery;
    if (!lc || !s.league) return null;
    const byId = {};
    s.league.forEach(t => { byId[t.id] = t; });
    return { order: lc.order.map(id => byId[id]).filter(Boolean), from: lc.from || [], firstRound: lc.firstRound || 30,
      lotteryWinners: lc.winners.map(w => byId[w.id] && (w.via ? { ...byId[w.id], via: w.via, wins: w.wins, losses: w.losses } : byId[w.id])).filter(Boolean) };
  },

  buildMock() {
    const s = this.state;
    s.mock = null;
    if (typeof NBACore === 'undefined' || !s.league || !s.prospects.length) return;
    const c = s.sources[s.source] || {};
    const seed = `${s.source}|${s.draftYear}|${c.updated || ''}|${s.mockSeed}`;
    const fixed = {};
    const ranged = [];
    s.prospects.forEach(e => {
      const sd = e.player.scriptedDraft;
      if (!sd || sd.year !== s.draftYear) return;
      if (sd.overall) { if (!fixed[sd.overall]) fixed[sd.overall] = e; }
      else if (sd.range) { ranged.push({ entry: e, maxPick: sd.range }); }
    });
    const lottery = s.mockSeed === 0 ? this.drawnLottery() : null;
    s.mock = NBACore.buildMockDraft(s.prospects, s.league, this.seededRng(seed), fixed,
      { history: (s.history || []).filter(d => d.year < s.draftYear).sort((a, b) => a.year - b.year).map(d => d.lottery && d.lottery.top),
        lottery: lottery || undefined, interest: s.cycle && s.cycle.interest ? s.cycle.interest : undefined, ranged });
  },

  regenerateMock() { this.buildMock(); this.render(); },

  redrawLottery() {
    this.state.mockSeed++;
    this.buildMock();
    this.render();
  },

  setMockTeamFilter(v) { this.state.mockTeamFilter = v; this.render(); },
  setHistoryYear(v) { this.state.historyYear = Number(v); this.state.expanded = null; this.render(); },

  ppg(player) {
    const st = player.stats || {};
    return st.ppg != null && (st.gp === undefined || st.gp > 0) ? st.ppg : '—';
  },

  nbaLogo(team) { return `../nbalogos/${encodeURIComponent(team.logo || team.name)}.png`; },

  // A team's nickname, for "via Nets".
  nick(id) {
    const t = typeof NBACore !== 'undefined' && NBACore.NBA_TEAMS.concat(NBACore.EXPANSION).find(x => x.id === id);
    if (!t) return id;
    return id === 'POR' ? 'Trail Blazers' : t.name.split(' ').pop();
  },

  // Deals that bear on one draft: picks moved by trade, and draft-night moves.
  tradeLog(year) {
    if (typeof NBACore === 'undefined' || year < NBACore.EXPANSION_YEAR) return '';
    const past = this.state.history.find(h => h.year === year) || {};
    const deals = NBACore.simTrades(year).filter(t => t.season === year || t.picks.some(p => p.year === year));
    const ord = n => (n === 1 ? 'first' : 'second');
    const row = (when, text) => `<li><span class="trade-when">${when}</span><span>${text}</span></li>`;
    const rows = (past.trades || []).map(t => row(`${year} draft night`, `<b>${this.nick(t.up)}</b> move up to No. ${t.upPick}; <b>${this.nick(t.down)}</b> drop to No. ${t.downPick} and get cash.`))
      .concat(deals.slice().reverse().map(t => row(`${t.season - 1}-${String(t.season).slice(2)} ${t.when.toLowerCase()}`,
        `<b>${this.nick(t.buyer)}</b> get ${t.gets}; <b>${this.nick(t.seller)}</b> get their ${t.picks.map(p => `${p.year} ${ord(p.round)}${p.protect ? ` (top-${p.protect} protected)` : ''}`).join(' and ')}.`)));
    if (!rows.length) return '';
    return `<section class="trade-log"><h3>Trades</h3><ul>${rows.join('')}</ul><p class="logo-credit">Las Vegas Spades logo concept by @colonel_designs.</p></section>`;
  },

  // One pick: the team on the left, who it takes, his school's logo.
  pickRow(x, extra = '') {
    const t = x.team;
    return `<div class="prospect-row pick-row" onclick="DraftRP.toggleDetail('${this.esc(x.id)}')">
      <b class="pk-no">${x.pick}</b>${t ? `<img src="${this.nbaLogo(t)}" class="pk-team" alt="" onerror="this.remove()">` : ''}
      <div class="pk-who"><small>${t ? t.name : ''}${x.from ? ` <span class="pick-via">via ${this.nick(x.from.id)}</span>` : x.record ? ` · ${x.record}` : ''}${x.needs && x.needs.length ? ` · needs ${x.needs.join(' / ')}` : ''}</small>
        <b class="player-name">${x.name}${x.liked ? ' <span class="liked-tag" title="Impressed this team in a workout">Worked out</span>' : ''}</b>
        <small>${x.meta.filter(Boolean).join(' · ')}${x.reach >= 5 ? ` <span class="reach-tag steal">+${x.reach}</span>` : x.reach <= -5 ? ` <span class="reach-tag reach">${x.reach}</span>` : ''}</small></div>
      ${x.logo ? `<img src="${x.logo}" class="pk-school" alt="" onerror="this.remove()">` : ''}${extra}</div>`;
  },
  pickSections(rows, firstRound, lottery = 14) {
    if (!rows.length) return '<p class="empty-table-msg">No picks to show.</p>';
    const part = (name, list) => (list.length ? `<section class="pick-part"><h3 class="section-title">${name}</h3><div class="pick-grid pick-table">${list.map(r => r.html).join('')}</div></section>` : '');
    return part('Lottery', rows.filter(r => r.pick <= lottery)) + part('Rest of the first round', rows.filter(r => r.pick > lottery && r.pick <= firstRound)) + part('Second round', rows.filter(r => r.pick > firstRound));
  },
  schoolLogo(name) {
    const hit = this.state.prospects.find(e => !e.player.isPro && e.player.school === name);
    return hit ? this.logoFor(hit.player) : '';
  },

  // ---------- The lottery ----------
  // Every team in the draw with its odds: drawn ones with where they landed.
  lotteryField() {
    const s = this.state, lc = s.cycle && s.cycle.lottery;
    if (s.stage === 'complete' && !(lc && lc.field)) return [];
    return (lc && lc.field) || (s.mock && s.mock.lottery && s.mock.lottery.field) || [];
  },
  renderLotteryView() {
    const s = this.state, lc = s.cycle && s.cycle.lottery, drawn = !!lc;
    const field = this.lotteryField().slice().sort((a, b) => (a.expansion ? 99 : a.seed || 98) - (b.expansion ? 99 : b.seed || 98));
    const max = Math.max(1, ...field.map(f => f.odds || 0));
    const at = n => field.find(f => f.pick === n);
    const spot = n => { const f = drawn && at(n), t = f && (f.owner || f); return `<div><b>${['1st', '2nd', '3rd', '4th'][n - 1]}</b>${t ? `<img src="${this.nbaLogo(t)}" alt=""><span>${t.name}</span>` : '<span>To be drawn</span>'}</div>`; };
    return `<div class="draft-section-head"><div><h2 class="draft-section-title">Draft Lottery</h2><p class="sub-text">${drawn ? `The ${s.draftYear} draw, and the odds each team took into it.` : `Odds if the season ended today. The ${s.draftYear} lottery is drawn here after the combine.`}</p></div></div>
      <section class="pick-part"><h3 class="section-title">The top four</h3><div class="lot-top">${[1, 2, 3, 4].map(spot).join('')}</div></section>
      <section class="pick-part"><h3 class="section-title">Odds for the No. 1 pick</h3>
        <div class="table-wrapper"><table class="draft-table data-table lot-table"><thead><tr><th>Seed</th><th>Team</th><th>Record</th><th>No. 1 odds</th><th>Balls</th>${drawn ? '<th>Pick</th>' : ''}</tr></thead>
        <tbody>${field.map(f => `<tr><td>${f.expansion ? '—' : f.seed || '—'}</td><td><div class="player-cell nba-team-cell"><img src="${this.nbaLogo(f)}" class="nba-logo-sm" alt="" onerror="this.remove()"><span class="player-name">${f.name}${f.owner ? ` <span class="player-archetype">pick owned by ${this.nick(f.owner.id)}</span>` : ''}</span></div></td>
          <td>${f.expansion ? 'Expansion' : `${f.wins}-${f.losses}`}</td><td>${f.odds ? `<span class="lot-odds"><i><u style="width:${Math.round(f.odds / max * 100)}%"></u></i><b>${f.odds}%</b></span>` : 'Fixed'}</td><td>${f.balls || '—'}</td>${drawn ? `<td><b>${f.pick}</b></td>` : ''}</tr>`).join('')}</tbody></table></div>
        <p class="sub-text">The 3-2-1 lottery: three balls for most teams that miss the playoffs and play-in, two for the three worst and the 9 and 10 seeds, one for the losers of the 7-8 games.${(() => { const has = new Set(field.map(f => f.seed)), top = Math.max(...field.map(f => f.seed || 0)); let gone = 0; for (let i = 1; i <= top; i++) if (!has.has(i)) gone++; return gone ? ` ${gone === 1 ? 'A seed missing from the list has' : 'Seeds missing from the list have'} forfeited this year’s first-round pick.` : ''; })()}</p></section>`;
  },

  lotteryStrip(winners, label = 'Lottery Results') {
    if (!winners || !winners.length) return '';
    return `
      <div class="lottery-strip rp-stagger">
        <div class="lottery-label">${label}</div>
        ${winners.slice(0, 4).map((t, i) => `
          <div class="lottery-winner">
            <span class="lottery-pick">${i + 1}</span>
            <img src="${this.nbaLogo(t)}" class="nba-logo-sm" alt="" onerror="this.remove()">
            <span class="lottery-team"><span class="lt-full">${t.name}</span><span class="lt-short">${String(t.name).split(' ').pop()}</span></span>
            ${t.via ? `<span class="lottery-record">via ${this.nick(t.via)}</span>` : t.wins ? `<span class="lottery-record">${t.wins}-${t.losses}</span>` : ''}
          </div>`).join('')}
      </div>`;
  },

  draftYears() {
    const years = new Set([this.state.draftYear]);
    this.state.history.forEach(h => years.add(h.year));
    return [...years].sort((a, b) => b - a);
  },

  yearSelect(label = 'Draft') {
    const years = this.draftYears();
    if (years.length < 2) return '';
    return `<select class="filter-select" aria-label="Draft year" onchange="DraftRP.setHistoryYear(this.value)">
      ${years.map(y => `<option value="${y}" ${y === this.state.historyYear ? 'selected' : ''}>${y} ${label}</option>`).join('')}
    </select>`;
  },

  teamFilter(teams) {
    const filter = this.state.mockTeamFilter;
    return `<select class="filter-select" aria-label="Team" onchange="DraftRP.setMockTeamFilter(this.value)">
      <option value="ALL">All Teams</option>
      ${teams.map(t => `<option value="${t.id}" ${filter === t.id ? 'selected' : ''}>${t.name}</option>`).join('')}
    </select>`;
  },

  renderMockView() {
    const s = this.state;
    const current = s.historyYear === s.draftYear;
    if (!current || s.stage === 'complete') return this.renderResultsView();

    if (!s.mock) {
      return `<div class="draft-empty"><p>The mock draft needs a prospect pool. It fills in once games have been played in the NCAA RP.</p></div>`;
    }
    const { picks, lottery } = s.mock;
    const filter = s.mockTeamFilter;
    const shown = filter === 'ALL' ? picks : picks.filter(p => p.team.id === filter);
    const drawn = !!(s.cycle && s.cycle.lottery);

    const rows = shown.map(p => {
      const onBoard = s.customOrder.includes(p.player.id);
      const liked = s.cycle && s.cycle.interest && (s.cycle.interest[p.team.id] || {})[p.player.id] > 0;
      return { pick: p.pick, html: this.pickRow({ id: p.player.id, pick: p.pick, team: p.team, from: p.from, record: p.from || p.team.wins == null ? '' : p.team.wins + p.team.losses ? `${p.team.wins}-${p.team.losses}` : 'Expansion', needs: p.needs,
        name: p.player.name, logo: this.logoFor(p.player), liked, reach: p.boardRank - p.pick,
        meta: [p.player.pos, p.player.isPro ? p.player.club : p.player.school, p.player.class, PlayerCore.fmtHt(p.player.ht), this.ppg(p.player) === '—' ? '' : `${this.ppg(p.player)} ppg`, `board #${p.boardRank}`] },
        `<button class="mini-btn ${onBoard ? 'on-board' : 'add'}" ${onBoard ? 'disabled' : ''} aria-label="Add ${this.esc(p.player.name)} to my board" onclick="event.stopPropagation();DraftRP.addToBoard('${this.esc(p.player.id)}')">${onBoard ? '✓' : '+'}</button>`) };
    });

    const c = s.sources[s.source] || {};
    const blurb = s.stage === 'live' && !c.week
      ? `A preseason projection for the ${s.seasonLabel} season, ranked on talent and recruiting pedigree until games are played. The real draft is held here once the season ends.`
      : s.stage === 'live'
      ? `A projection from the ${s.seasonLabel} season so far, drawn from every college player and international prospect, not just those who will declare. It moves as games are played.`
      : drawn
      ? `The order drawn on lottery night${s.cycle.interest ? ', with teams leaning toward the prospects who impressed them in workouts' : ''}. Teams take the best player available, weighted toward need.`
      : `The declared class, ordered by a projected lottery and reverse standings. Teams take the best player available, weighted toward positional need.`;

    return `
      <div class="draft-section-head">
        <div>
          <h2 class="draft-section-title">${s.draftYear} Mock Draft</h2>
          <p class="sub-text">${blurb}</p>
        </div>
        <div class="board-actions">
          ${this.yearSelect()}
          ${this.teamFilter(s.league.slice().sort((a, b) => a.name.localeCompare(b.name)))}
          ${drawn ? '' : `<button class="sim-btn sim-btn-secondary btn-sm" onclick="DraftRP.redrawLottery()">Re-run Lottery</button>`}
        </div>
      </div>
      ${this.lotteryStrip(lottery.lotteryWinners, drawn ? 'Lottery Results' : 'Projected lottery')}
      ${this.pickSections(rows, s.mock.lottery.firstRound || 30, this.lotteryField().length || 14)}${this.tradeLog(s.draftYear)}`;
  },

  renderResultsView() {
    const s = this.state;
    const year = s.historyYear;
    const isCurrent = year === s.draftYear && s.stage === 'complete';
    const past = s.history.find(h => h.year === year) || {};
    const picks = isCurrent ? s.results : (past.picks || []);
    const lottery = isCurrent ? s.lottery : past.lottery;
    const filter = s.mockTeamFilter;

    const teams = [];
    const seen = new Set();
    picks.forEach(p => { if (p.team && !seen.has(p.team.id)) { seen.add(p.team.id); teams.push(p.team); } });
    teams.sort((a, b) => a.name.localeCompare(b.name));
    const shown = filter === 'ALL' ? picks : picks.filter(p => p.team && p.team.id === filter);

    const rows = shown.map(d => ({ pick: d.pick, html: this.pickRow({ id: d.id, pick: d.pick, team: d.team, from: d.from, name: d.name, logo: d.isPro ? '' : d.logo || this.schoolLogo(d.school), liked: d.workedOut,
      meta: [d.pos, d.school, d.class, PlayerCore.fmtHt(d.ht), d.ppg != null ? `${d.ppg} ppg` : '', d.boardRank ? `board #${d.boardRank}` : ''] }) }));

    return `
      <div class="draft-section-head">
        <div>
          <h2 class="draft-section-title">${year} NBA Draft</h2>
          <p class="sub-text">${picks.length} picks, made on draft night. Drafted players carry their pick into their college record.${isCurrent ? ` <button class="text-btn" onclick="DraftRP.replayDraftNight()">Replay draft night</button>` : ''}</p>
        </div>
        <div class="board-actions">
          ${this.yearSelect()}
          ${teams.length ? this.teamFilter(teams) : ''}
        </div>
      </div>
      ${this.lotteryStrip(lottery && lottery.winners)}
      ${this.pickSections(rows, (lottery && lottery.firstRound) || 30)}${this.tradeLog(year)}`;
  },

  // ---------- Custom board persistence ----------

  customBoardKey() {
    const src = this.state.source === 'official' ? 'official-' : '';
    return `${this.CUSTOM_BOARD_KEY}-${src}${this.state.draftYear}`;
  },

  // Where this person's board lives in this browser. Signed in, it's a
  // copy of the account's board kept per account, so someone else using
  // the same browser (or you, signed out) never sees it.
  boardStorageKey() {
    const uid = typeof Cloud !== 'undefined' && Cloud.user ? Cloud.user.uid : '';
    return uid ? `${this.customBoardKey()}@${uid}` : this.customBoardKey();
  },

  loadCustomBoard() {
    let ids = [];
    const acct = this.state.accountBoards;
    if (acct && Array.isArray(acct[this.customBoardKey()])) ids = acct[this.customBoardKey()];
    else {
      try { const raw = localStorage.getItem(this.boardStorageKey()); ids = raw ? JSON.parse(raw) : []; } catch (e) { ids = []; }
    }
    const valid = new Set((this.state.prospects || []).map(p => p.player.id));
    this.state.customOrder = ids.filter(id => valid.has(id));
    this.state.hiddenBoardIds = ids.filter(id => !valid.has(id));
  },

  saveCustomBoard() {
    const hidden = (this.state.hiddenBoardIds || []).filter(id => !this.state.customOrder.includes(id));
    const ids = this.state.customOrder.concat(hidden);
    try {
      localStorage.setItem(this.boardStorageKey(), JSON.stringify(ids));
    } catch (e) { /* storage blocked: the account copy (if signed in) still holds it */ }
    // Signed in, the account is where the board lives.
    if (typeof Cloud !== 'undefined' && Cloud.user) {
      if (this.state.accountBoards) this.state.accountBoards[this.customBoardKey()] = ids;
      this.setBoardStatus('saving');
      Cloud.setBoard(this.customBoardKey(), ids)
        .then(() => this.setBoardStatus('saved'))
        .catch(e => { console.warn('Saving your board to your account:', e); this.setBoardStatus('error'); });
    }
  },

  // The line under "My Board" saying where it's kept.
  boardStatusText() {
    const signedIn = typeof Cloud !== 'undefined' && Cloud.enabled && Cloud.user;
    const st = this.state.boardStatus;
    if (!signedIn) {
      return typeof Cloud !== 'undefined' && Cloud.enabled
        ? 'Saved in this browser. Sign in (top right) to keep your boards with your account.'
        : 'Saved automatically to this browser.';
    }
    if (st === 'saving') return `Saving to your account (${Cloud.user.email})…`;
    if (st === 'error') return 'Couldn\'t reach your account just now; it\'s kept in this browser and will go up with your next change.';
    return `Saved to your account (${Cloud.user.email}), on any device you sign in on.`;
  },
  setBoardStatus(st) {
    this.state.boardStatus = st;
    const el = typeof document !== 'undefined' && document.getElementById('boardStatus');
    if (el) el.textContent = this.boardStatusText();
  },

  // Signing in: the account's boards become this browser's. A board made
  // here before signing in goes up if the account has none for that draft.
  // Signing out: back to this browser's own board.
  async syncBoardsFromCloud() {
    if (typeof Cloud === 'undefined') return;
    if (!Cloud.user) {
      this.state.accountBoards = null;
    } else {
      try {
        const data = await Cloud.getUserData();
        this.state.accountBoards = { ...(data.boards || {}) };
        const key = this.customBoardKey();
        if (!Array.isArray(this.state.accountBoards[key])) {
          let local = [];
          try { local = JSON.parse(localStorage.getItem(this.customBoardKey()) || '[]'); } catch (e) { local = []; }
          if (local.length) { this.state.accountBoards[key] = local; Cloud.setBoard(key, local).catch(() => {}); }
        }
        this.state.boardStatus = 'saved';
      } catch (e) {
        console.warn('Draft boards from your account:', e);
        this.state.accountBoards = null;
        this.state.boardStatus = 'error';
      }
    }
    if (this.state.prospects && this.state.prospects.length) { this.loadCustomBoard(); this.render(); }
  },

  addToBoard(id) {
    if (typeof BTR !== 'undefined' && BTR.track) BTR.track('draft_rp_board_add');
    if (this.state.customOrder.includes(id)) return;
    this.state.customOrder.push(id);
    this.saveCustomBoard();
    this.render();
  },

  removeFromBoard(id) {
    this.state.customOrder = this.state.customOrder.filter(x => x !== id);
    this.saveCustomBoard();
    this.render();
  },

  moveOnBoard(id, delta) {
    const i = this.state.customOrder.indexOf(id);
    if (i === -1) return;
    const j = i + delta;
    if (j < 0 || j >= this.state.customOrder.length) return;
    const arr = this.state.customOrder;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    this.saveCustomBoard();
    this.render();
  },

  clearBoard() {
    if (!confirm('Clear your entire big board? This cannot be undone.')) return;
    this.state.customOrder = [];
    this.state.hiddenBoardIds = [];
    this.saveCustomBoard();
    this.render();
  },

  copyMasterBoard() {
    if (this.state.customOrder.length > 0 &&
        !confirm('Replace your current board with the master board order?')) return;
    this.state.customOrder = this.state.masterBoard.map(e => e.player.id);
    this.saveCustomBoard();
    this.render();
  },

  // ---------- View switching / filters ----------

  setView(view) { this.state.view = view; this.state.expanded = null; if (typeof RPProfile !== 'undefined') RPProfile.reset(); this.renderChrome(); this.render(); },
  setStatMode(mode) { this.state.statMode = mode; this.render(); },
  setPoolPos(pos) { this.state.poolPos = pos; this.render(); },
  setBoardPos(pos) { this.state.boardPos = pos; this.render(); },
  // Click a column to sort by it (best first); again to flip it; the Rank
  // column goes back to the model's order.
  setLayout(layout) { this.state.boardLayout = layout; this.render(); },
  setBoardFilter(f) { this.state.boardFilter = f; this.render(); },
  sortBy(key) {
    this.state.boardLayout = 'table';
    const s = this.state;
    if (!key || key === 'rank') { s.sortKey = null; s.sortDir = -1; }
    else if (s.sortKey === key) s.sortDir *= -1;
    else { s.sortKey = key; s.sortDir = this.ASCENDING.includes(key) ? 1 : -1; }
    this.render();
  },
  // Lower is better (or alphabetical) for these.
  ASCENDING: ['name', 'pos', 'class', 'school', 'age', 'tov', 'pf', 'drtg', 'tovPct'],
  POSITIONS: ['ALL', 'PG', 'SG', 'SF', 'PF', 'C'],
  // A combo position counts for both spots it covers.
  posMatches(p, f) {
    if (!f || f === 'ALL') return true;
    const SPAN = { G: ['PG', 'SG'], CG: ['PG', 'SG'], W: ['SG', 'SF'], 'G/F': ['SG', 'SF'], F: ['SF', 'PF'], 'F/C': ['PF', 'C'], 'C/F': ['PF', 'C'] };
    return [p.pos, p.pos2].filter(Boolean).map(x => String(x).toUpperCase()).some(x => x === f || (SPAN[x] || []).includes(f));
  },
  posSelect(value, setter) {
    return `<select class="filter-select" aria-label="Position" onchange="DraftRP.${setter}(this.value)">
      ${this.POSITIONS.map(p => `<option value="${p}" ${value === p ? 'selected' : ''}>${p === 'ALL' ? 'All Positions' : p}</option>`).join('')}
    </select>`;
  },
  CLASS_ORDER: { FR: 1, SO: 2, JR: 3, SR: 4, GR: 5 },
  sortValue(entry, key) {
    const p = entry.player, st = p.stats || {};
    if (key === 'name' || key === 'school' || key === 'pos') return String(p[key] || '').toLowerCase();
    if (key === 'class') return this.CLASS_ORDER[String(p.class || '').toUpperCase()] || 9;
    if (key === 'ht') return this.sizeOf(p).htIn;
    if (key === 'wt') return this.sizeOf(p).wtNum;
    if (key === 'age') return this.draftAge(p);
    if (key === 'combine') return this.pd(p) ? Number(this.pd(p).composite) : null;
    const v = parseFloat(st[key]);
    return isNaN(v) || (st.gp === 0 && key !== 'gp') ? null : v;
  },
  // Sorts board or pool entries by the chosen column; players without a
  // number sink to the bottom either way.
  sorted(list) {
    const { sortKey: k, sortDir: dir } = this.state;
    if (!k) return list;
    return list.map((e, i) => ({ e, i, v: this.sortValue(e, k) })).sort((a, b) => {
      if (a.v == null && b.v == null) return a.i - b.i;
      if (a.v == null) return 1;
      if (b.v == null) return -1;
      const c = typeof a.v === 'string' ? a.v.localeCompare(b.v) : a.v - b.v;
      return c ? c * dir : a.i - b.i;
    }).map(x => x.e);
  },

  // ---------- Size and age ----------

  // His height and weight: the combine's once he has been measured for
  // this draft (height in shoes, so it lines up with listed heights),
  // otherwise his listing.
  sizeOf(p) {
    const pd = this.pd(p), m = pd && pd.meas;
    const listedIn = typeof DraftCore !== 'undefined' ? DraftCore.parseHeightInches(p.ht) : null;
    const lw = parseFloat(p.wt);
    if (m && m.shoes) {
      return { measured: true, htIn: m.shoes, ht: this.fmtIn(m.shoes), barefoot: this.fmtIn(m.barefoot), wtNum: m.weight || (isNaN(lw) ? null : lw),
        wt: m.weight ? String(m.weight) : (isNaN(lw) ? '' : String(lw)), listedHt: PlayerCore.fmtHt(p.ht), listedWt: isNaN(lw) ? '' : String(lw) };
    }
    return { measured: false, htIn: listedIn, ht: PlayerCore.fmtHt(p.ht), wtNum: isNaN(lw) ? null : lw, wt: isNaN(lw) ? '' : String(lw) };
  },
  draftNight() { return `${this.state.draftYear || new Date().getFullYear()}-06-25`; },
  birthday(p) {
    if (typeof PlayerCore === 'undefined' || !PlayerCore.birthdayOf) return null;
    const fall = this.state.seasonYear || (this.state.draftYear ? this.state.draftYear - 1 : null);
    return PlayerCore.birthdayOf(p, fall);
  },
  // Age on draft night, to a tenth.
  draftAge(p) {
    const b = this.birthday(p);
    return b && typeof PlayerCore !== 'undefined' ? PlayerCore.ageOn(b, this.draftNight()) : null;
  },
  setPoolSearch(q) { this.state.poolSearch = q; this.renderPoolOnly(); },
  setCombineGroup(g) { this.state.combineGroup = g; this.render(); },
  setCombineSort(k) {
    const s = this.state;
    if (s.combineSort === k) s.combineDir *= -1;
    else { s.combineSort = k; s.combineDir = ['lane', 'shuttle', 'sprint', 'rank', 'bodyFat'].includes(k) ? 1 : -1; }
    this.render();
  },
  setWorkoutTeam(t) { this.state.workoutTeam = t; this.render(); },

  // A prospect's page takes the board's place; Back puts the board where it was.
  toggleDetail(id) {
    const s = this.state;
    const closing = s.expanded === id || id == null;
    if (!closing && !s.expanded && typeof window !== 'undefined') s.listScroll = window.scrollY || 0;
    s.expanded = closing ? null : id;
    if (closing && typeof RPProfile !== 'undefined') RPProfile.reset();
    this.render();
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      try { window.scrollTo(0, closing ? s.listScroll || 0 : 0); } catch (e) { /* not in every host */ }
    }
  },
  // Who a page is about: on this year's board, else from the draft it was kept with.
  profileEntry(id) {
    const s = this.state;
    const live = this.findProspect(id);
    if (live && (s.view !== 'mock' || s.historyYear === s.draftYear)) return live;
    const h = s.history.find(x => x.year === s.historyYear) || {};
    const rec = (s.view === 'mock' && s.historyYear === s.draftYear && s.stage === 'complete' ? s.results : [])
      .concat(h.board || [], h.picks || []).find(x => (x.id || x.name) === id);
    if (rec) return { ...this.detailFromRecord(rec), past: s.historyYear !== s.draftYear };
    const mocked = ((s.mock && s.mock.picks) || []).find(x => x.player.id === id);
    return live || (mocked ? { player: mocked.player, tags: [] } : null);
  },

  findProspect(id) {
    return this.state.prospects.find(p => p.player.id === id);
  },

  // ---------- Rendering ----------

  render() {
    if (!this.state.loaded) return;
    document.querySelectorAll('.draft-view-btn').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-view') === this.state.view);
    });
    const el = document.getElementById('draftBody');
    if (!el) return;
    const v = this.state.view;
    const open = this.state.expanded ? this.profileEntry(this.state.expanded) : null;
    if (document.body) document.body.classList.toggle('draft-profile-open', !!open);
    if (open) {
      this._lastViewKey = null;
      el.classList.remove('rows-in');
      el.innerHTML = this.renderProspectDetail(open, { readOnly: !!open.past });
      return;
    }
    // Rows ease in when the view itself changes, not when a prospect is
    // opened or closed within it.
    const viewKey = [v, this.state.source, this.state.historyYear, this.state.mockTeamFilter, this.state.statMode, this.state.boardLayout, this.state.boardFilter].join('|');
    el.classList.toggle('rows-in', viewKey !== this._lastViewKey);
    this._lastViewKey = viewKey;
    el.innerHTML = v === 'custom' ? this.renderCustomView()
      : v === 'mock' ? this.renderMockView()
      : v === 'combine' ? this.renderCombineView()
      : v === 'workouts' ? this.renderWorkoutsView()
      : v === 'lottery' ? this.renderLotteryView()
      : this.renderMasterView();
  },

  renderPoolOnly() {
    const el = document.getElementById('prospectPool');
    if (!el) { this.render(); return; }
    el.innerHTML = this.renderPoolRows();
  },

  statHeaders() {
    if (this.state.statMode === 'shots') {
      return [['rimA','Rim A'],['rimPct','Rim%'],['rimRate','Rim Rate'],['dunkM','Dunks'],['midA','Mid A'],['midPct','Mid%'],
        ['threePa','3PA'],['threePPct','3P%'],['threePar','3PAr'],['ftPct','FT%'],['tsPct','TS%']];
    }
    return this.state.statMode === 'adv'
      ? [['bpm','BPM'],['obpm','OBPM'],['dbpm','DBPM'],['tsPct','TS%'],['eFgPct','eFG%'],
         ['orebPct','OREB%'],['drebPct','DREB%'],['astPct','AST%'],['tovPct','TOV%'],
         ['blkPct','BLK%'],['usg','USG%'],['ortg','ORtg'],['drtg','DRtg']]
      : [['gp','GP'],['gs','GS'],['mpg','MPG'],['ppg','PPG'],['oreb','OREB'],['rpg','RPG'],
         ['apg','APG'],['stl','SPG'],['blk','BPG'],['tov','TOV'],['fgPct','FG%'],
         ['threePPct','3P%'],['ftPct','FT%']];
  },

  // ---------- Pre-draft detail ----------

  fmtIn(v) { return typeof DraftCycle !== 'undefined' ? DraftCycle.fmtIn(v) : v; },
  gradeClass(g) { return !g ? '' : /^A/.test(g) ? 'g-a' : /^B/.test(g) ? 'g-b' : /^C/.test(g) ? 'g-c' : 'g-d'; },
  personalityChip(key) {
    const P = typeof DraftCycle !== 'undefined' ? DraftCycle.PERSONALITIES[key] : null;
    return P ? `<span class="pers-chip pers-${key}" title="${P.blurb}">${P.label}</span>` : '';
  },
  pctBar(label, value, pct, unit = '') {
    if (value == null) return '';
    const cls = pct >= 85 ? 'hot' : pct <= 15 ? 'cold' : '';
    return `<div class="pct-row ${cls}"><span class="pct-label">${label}</span><span class="pct-value">${value}${unit}</span>
      <span class="pct-track"><i style="width:${Math.max(3, pct)}%"></i></span><span class="pct-num">${pct}<small>th</small></span></div>`;
  },

  renderPredraft(p) {
    const pd = this.pd(p);
    if (!pd) return '';
    const m = pd.meas, t = pd.tests, pc = pd.pct || {};
    const S = typeof DraftCycle !== 'undefined' ? DraftCycle.ORG_STYLES : {};
    let html = `<div class="predraft">`;
    if (pd.invited && m) {
      html += `<div class="predraft-head"><h5 class="detail-stat-title">${this.state.draftYear} Draft Combine</h5>
          <span class="grade-badge ${this.gradeClass(pd.grade)}" title="Combine grade">${pd.grade}</span>${this.personalityChip(pd.personality)}</div>
        <div class="meas-chips">
          <span><b>${this.fmtIn(m.barefoot)}</b>Height (barefoot)</span>
          <span><b>${this.fmtIn(m.shoes)}</b>In shoes</span>
          <span><b>${this.fmtIn(m.wingspan)}</b>Wingspan (${m.ape >= 0 ? '+' : ''}${m.ape})</span>
          <span><b>${this.fmtIn(m.reach)}</b>Standing reach</span>
          <span><b>${m.weight}</b>Weight (lbs)</span>
          <span><b>${m.bodyFat}%</b>Body fat</span>
          <span><b>${m.handLength}" × ${m.handWidth}"</b>Hands (L × W)</span>
        </div>
        <div class="predraft-cols">
          <div>${t ? [
            this.pctBar('Max vertical', t.maxVert, pc.maxVert, '"'),
            this.pctBar('Standing vertical', t.standVert, pc.standVert, '"'),
            this.pctBar('Lane agility', t.lane, pc.lane, 's'),
            this.pctBar('Shuttle', t.shuttle, pc.shuttle, 's'),
            this.pctBar('3/4 sprint', t.sprint, pc.sprint, 's'),
            this.pctBar('Bench (185 lbs)', t.bench, pc.bench, ' reps')
          ].join('') : '<p class="sub-text">Skipped athletic testing.</p>'}
          ${pd.shooting ? `<p class="sub-text-sm mt-1">Shooting drills: spot-up ${pd.shooting.spotUp}/25 · off the dribble ${pd.shooting.offDribble}/15 · 3-point star ${pd.shooting.star}/25</p>` : ''}
          <p class="sub-text-sm">Percentiles are within his position group.</p>
          ${pd.scrimmage ? `<h6 class="pd-sub">Scrimmages</h6><p class="pd-line"><b>${pd.scrimmage.pts}</b> pts <b>${pd.scrimmage.reb}</b> reb <b>${pd.scrimmage.ast}</b> ast <b>${pd.scrimmage.stl}</b> stl <b>${pd.scrimmage.blk}</b> blk <span>${pd.scrimmage.fgPct}% FG, ${pd.scrimmage.min} min a game</span></p>` : ''}
          ${pd.medical ? `<h6 class="pd-sub">Medical</h6><p class="pd-line med-${pd.medical.status}">${{ clear: 'Cleared, nothing to report', monitor: 'Cleared; teams will monitor ' + pd.medical.text, flag: 'Red flag: ' + pd.medical.text }[pd.medical.status]}</p>` : ''}</div>
          <ul class="predraft-notes">${(pd.notes || []).map(n => `<li>${n}</li>`).join('')}</ul>
        </div>${this.factorBars(pd)}`;
    }
    if (pd.workouts && pd.workouts.length) {
      html += `<h5 class="detail-stat-title">Team workouts${pd.workoutGrade ? ` <span class="grade-badge ${this.gradeClass(pd.workoutGrade)}">${pd.workoutGrade} avg</span>` : ''}</h5>
        <div class="visit-list">${pd.workouts.map(v => this.visitRow(v, S)).join('')}</div>`;
    }
    return html + `</div>`;
  },

  // What moved him: each part of the process, up or down.
  factorBars(pd) {
    if (!pd.factors) return '';
    const F = [['Measurements', pd.factors.measurements], ['Athletic testing', pd.factors.testing], ['Shooting', pd.factors.shooting], ['Scrimmages', pd.scrimmage ? pd.factors.scrimmages : null],
      ['Interviews', pd.factors.interviews], ['Medical', pd.factors.medical], ['Breakout week', pd.standout || null], ['Team workouts', pd.workoutStock != null ? pd.workoutStock : null]].filter(f => f[1] != null && (f[0] !== 'Medical' || f[1]));
    const max = Math.max(3, ...F.map(f => Math.abs(f[1])));
    const mv = pd.move, total = F.reduce((n, f) => n + f[1], 0);
    return `<h6 class="pd-sub">What moved him${mv ? `: ${mv > 0 ? 'up' : 'down'} ${Math.abs(mv)} ${Math.abs(mv) === 1 ? 'spot' : 'spots'}` : mv === 0 ? ': held his place' : ''}</h6>
      <div class="factor-bars">${F.map(([n, v]) => `<div class="factor ${v > 0.15 ? 'up' : v < -0.15 ? 'down' : ''}"><span>${n}</span><i><u style="${v >= 0 ? 'left:50%' : 'right:50%'};width:${Math.min(50, Math.abs(v) / max * 50).toFixed(1)}%"></u></i><b>${v > 0.15 ? 'Helped' : v < -0.15 ? 'Hurt' : 'Even'}</b></div>`).join('')}</div>
      ${mv && total * mv < 0 ? `<p class="sub-text-sm">${mv < 0 ? 'He helped himself, but the players around him helped themselves more.' : 'A rough week, but the players around him had rougher ones.'}</p>` : ''}`;
  },

  visitRow(v, S) {
    const style = S[v.style] || { label: v.style };
    return `<div class="visit-row ${v.declined ? 'declined' : ''}">
      <img src="${this.nbaLogo({ logo: v.logo, name: v.team })}" class="nba-logo-sm" alt="" onerror="this.remove()">
      <div class="visit-main"><b>${v.team}</b><span class="style-chip" title="${style.blurb || ''}">${style.label}</span><p>${v.note}</p></div>
      ${v.grade ? `<span class="grade-badge ${this.gradeClass(v.grade)}">${v.grade}</span>` : '<span class="grade-badge g-none">—</span>'}
    </div>`;
  },

  renderProspectDetail(entry, opts = {}) {
    return `<div class="prospect-detail rp-rise">${RPProfile.render(this.profileData(entry, opts))}</div>`;
  },

  // Everything the player page says about a prospect.
  profileData(entry, opts = {}) {
    const s = this.state;
    const p = entry.player;
    const st = p.stats || {};
    const src = s.sources[s.source] || {};
    const year = s.seasonYear != null ? s.seasonYear : (s.draftYear || 2029) - 1;
    const onList = s.prospects.findIndex(e => e.player.id === p.id);
    const rank = !opts.readOnly && onList >= 0 ? onList + 1 : null;

    // Past seasons (the full player in a save, the published lines otherwise)
    // and the one in progress.
    const seasons = (p.seasonHistory || p.seasons || []).map(h => ({ ...h }));
    if (parseFloat(st.gp) > 0 && !seasons.some(h => h.year === year)) seasons.push({ year, school: p.school, class: p.class, stats: st });
    seasons.sort((a, b) => a.year - b.year);
    const current = seasons.find(h => h.year === year);
    if (current && p.leads) current.marks = p.leads;

    const log = p.games || (p.gameLog || []).map(g => ({
      matchup: g.opponent ? `${g.isHome ? 'vs' : '@'} ${g.opponent}` : (g.isConf ? 'Conf' : 'Non-Conf'),
      result: g.teamScore !== undefined ? `${g.teamScore}-${g.oppScore}` : '', won: g.won,
      min: g.min, pts: g.pts, oreb: g.oreb, reb: g.reb, ast: g.ast, stl: g.stl, blk: g.blk, tov: g.tov,
      fg: `${g.fgm}-${g.fga}`, tp: `${g.threePm}-${g.threePa}`, ft: `${g.ftm}-${g.fta}`
    }));

    const size = this.sizeOf(p), bday = this.birthday(p), age = this.draftAge(p);
    const cons = typeof DraftCore !== 'undefined' && DraftCore.consistencyOf ? DraftCore.consistencyOf(p) : null;
    const facts = [
      ['Born', bday ? `${PlayerCore.birthdayLabel(bday)}${age != null ? ` · ${age.toFixed(1)} on draft night` : ''}` : ''],
      ['Hometown', p.hometown && p.hometown !== 'N/A' ? p.hometown : ''],
      ['High school', p.hs],
      ['Wingspan', PlayerCore.fmtHt(p.wingspan)],
      ['Listed', size.measured ? [size.listedHt, size.listedWt ? size.listedWt + ' lbs' : ''].filter(Boolean).join(', ') : ''],
      ['RSCI', p.rsci ? '#' + Math.round(p.rsci) : ''],
      ['Role', p.shotRole === 'spot' ? 'Three-point specialist' : p.shotRole === 'volume' && p.class === 'FR' ? 'Volume three-point shooter' : '']
    ];

    const prevRank = p.prevRank || (src.saved && src.saved.boardTrail && src.saved.boardTrail.prev ? src.saved.boardTrail.prev[p.id] : null) || null;
    const pick = (s.results || []).find(r => r.id === p.id) || (entry.record && entry.record.pick ? entry.record : null);
    let pill = null;
    if (pick && pick.pick) pill = { text: `${s.historyYear || s.draftYear} Pick ${pick.pick}${pick.team ? ' · ' + (pick.team.name || pick.team) : ''}` };
    else if (rank && rank <= 60) pill = { text: `Big Board #${rank}`, move: s.stage === 'live' && prevRank ? prevRank - rank : 0 };

    const projections = [];
    if (pick && pick.pick) projections.push({ source: 'Drafted', pick: pick.pick, team: pick.team && (pick.team.name || pick.team) });
    else if (!opts.readOnly) {
      if (!s.mock && s.stage !== 'complete' && typeof NBACore !== 'undefined') this.buildMock();
      const mocked = ((s.mock && s.mock.picks) || []).find(m => m.player.id === p.id);
      if (mocked) projections.push({ source: 'Mock draft', pick: mocked.pick, team: mocked.team.name });
      const mine = s.customOrder.indexOf(p.id);
      if (mine >= 0) projections.push({ source: 'My Board', pick: mine + 1 });
      if (s.stage === 'live' && prevRank) projections.push({ source: 'Big Board last week', pick: prevRank });
    }

    let scout = null;
    if (typeof ScoutCore !== 'undefined' && !opts.readOnly) {
      const prior = seasons.filter(h => h.year < year);
      scout = ScoutCore.report({ ...p, cons }, {
        peers: s.prospects.map(e => e.player), rank, age, htIn: size.htIn, wt: size.wtNum,
        prev: prior.length ? prior[prior.length - 1].stats : null
      });
    }

    const nba = typeof NBACore !== 'undefined' && !opts.readOnly;
    const onBoard = s.customOrder.includes(p.id);
    const seen = new Set();
    const awards = (p.honors || []).concat((p.accolades || []).map(a => (typeof a === 'string' ? { year, text: a } : a)))
      .filter(h => h && h.text && !seen.has(`${h.year}|${h.text}`) && seen.add(`${h.year}|${h.text}`))
      .sort((a, b) => b.year - a.year);
    const career = p.hsCareer || (src.saved && typeof RPProfile !== 'undefined'
      ? RPProfile.hsRecord(p, { allRecruits: src.saved.allRecruits, prepPast: src.saved.prepPast, prepPrev: src.saved.prepPrev }) : null);
    const avatar = String(p.avatar || '').trim();

    return {
      id: p.id || p.name, name: p.name, tab: 'draft',
      top: `<img src="draftrplogo.png" class="pf-wordmark" alt="Draft RP"><button type="button" class="pf-back nav-back-btn" onclick="DraftRP.toggleDetail(null)">&larr; ${s.view === 'mock' ? 'Back' : 'Big Board'}</button>`,
      photo: avatar ? (/^https?:/i.test(avatar) ? encodeURI(avatar) : '../' + encodeURI(avatar)) : null, placeholder: '../emptypfpicon.png',
      school: p.school, schoolLogo: this.logoFor(p), conference: p.conference,
      line: [p.pos, [size.ht, size.wt ? size.wt + ' lbs' : ''].filter(Boolean).join(', '), p.class].filter(Boolean).join(' · '),
      subline: size.measured ? 'Combine measurements' : '',
      pill,
      actions: opts.readOnly || !nba ? '' : `<button type="button" class="sim-btn btn-sm ${onBoard ? 'sim-btn-secondary' : ''}"
          onclick="DraftRP.${onBoard ? 'removeFromBoard' : 'addToBoard'}('${this.esc(p.id)}')">${onBoard ? 'Remove from My Board' : 'Add to My Board'}</button>`,
      awards, facts,
      seasons, games: log, gamesSeason: this.seasonLabelFor(year),
      bigGames: p.bigGames, bigGameStock: p.bigGameStock,
      scout, tags: entry.tags,
      predraftHtml: opts.readOnly ? '' : this.renderPredraft(p),
      projections,
      mockLink: projections.length && !opts.readOnly ? '<button type="button" class="pf-link" onclick="DraftRP.setView(\'mock\')">Mock draft &rarr;</button>' : '',
      // Everyone in the league while the season's on; the draft pool after it.
      zones: opts.readOnly || p.isPro ? null : RPProfile.zoneRanks(p, (src.pool || []).filter(q => !q.isPro), src.source === 'local' && src.stage === 'live' ? '' : 'draft-eligible '),
      hs: career
    };
  },

  esc(v) { return String(v).replace(/'/g, "\\'"); },

  prospectRow(entry, rank, opts = {}) {
    const p = entry.player;
    const st = p.stats || {};
    const cols = this.statHeaders();
    const onBoard = this.state.customOrder.includes(p.id);
    const pd = this.pd(p);
    const size = this.sizeOf(p), age = this.draftAge(p);

    let controls = '';
    if (opts.mode === 'board') {
      controls = `<td class="board-controls">
        <button class="mini-btn" title="Move up" onclick="event.stopPropagation();DraftRP.moveOnBoard('${this.esc(p.id)}',-1)">▲</button>
        <button class="mini-btn" title="Move down" onclick="event.stopPropagation();DraftRP.moveOnBoard('${this.esc(p.id)}',1)">▼</button>
        <button class="mini-btn danger" title="Remove" onclick="event.stopPropagation();DraftRP.removeFromBoard('${this.esc(p.id)}')">✕</button>
      </td>`;
    } else if (opts.mode === 'pool') {
      controls = `<td class="board-controls">
        <button class="mini-btn ${onBoard ? 'on-board' : 'add'}" title="${onBoard ? 'Already on your board' : 'Add to board'}"
          ${onBoard ? 'disabled' : ''}
          onclick="event.stopPropagation();DraftRP.addToBoard('${this.esc(p.id)}')">${onBoard ? '✓' : '+'}</button>
      </td>`;
    }

    const move = this.stockMove(p);
    const moveTag = move >= 1 ? `<span class="stock-tag up" title="Pre-draft process">▲${move}</span>` : move <= -1 ? `<span class="stock-tag down" title="Pre-draft process">▼${-move}</span>` : '';
    const rankCell = opts.showModelRank
      ? `<td class="rank-cell">${rank}<span class="model-rank">model ${entry.modelRank}</span></td>`
      : `<td class="rank-cell">${rank}${moveTag}</td>`;

    return `
      <tr class="prospect-row" onclick="DraftRP.toggleDetail('${this.esc(p.id)}')">
        ${rankCell}
        <td class="prospect-col">
          <div class="player-cell">
            <span class="player-name">${p.name}${pd && pd.grade ? ` <span class="grade-badge sm ${this.gradeClass(pd.grade)}" title="Combine grade">${pd.grade}</span>` : ''}</span>
            <span class="player-archetype">${this.blurb(entry)}</span>
          </div>
        </td>
        <td><span class="pos-badge">${p.pos || '—'}</span></td>
        <td class="sub-text">${p.class || '—'}</td>
        <td class="sub-text">${age != null ? age.toFixed(1) : '-'}</td>
        <td class="sub-text"${size.measured ? ` title="Combine, in shoes (listed ${size.listedHt || '—'})"` : ''}>${size.ht || '-'}${size.measured ? '<sup class="meas-mark">C</sup>' : ''}</td>
        <td class="sub-text"${size.measured ? ` title="Combine (listed ${size.listedWt || '—'})"` : ''}>${size.wt || '—'}</td>
        <td class="school-col">${p.school || '—'}</td>
        ${cols.map(c => `<td>${st[c[0]] !== undefined && (st.gp !== 0 || c[0] === 'gp') ? st[c[0]] : '—'}</td>`).join('')}
        ${controls}
      </tr>
`;
  },

  // Column headers. Sortable ones (the board and the pool, not My Board,
  // whose order is the user's) sort the table when clicked.
  tableHead(extraCol, sortable = true) {
    const cols = this.statHeaders();
    const s = this.state;
    const th = (key, label, extra = '') => {
      if (!sortable) return `<th${extra}>${label}</th>`;
      const on = key === 'rank' ? !s.sortKey : s.sortKey === key;
      const arrow = on && key !== 'rank' ? (s.sortDir > 0 ? ' ▲' : ' ▼') : '';
      return `<th class="sortable${on ? ' sorted' : ''}"${extra} data-sort="${key}" onclick="DraftRP.sortBy('${key}')" title="Sort by ${label}">${label}${arrow}</th>`;
    };
    return `<tr>
      ${th('rank', 'Rank', ' style="width:70px;"')}
      ${th('name', 'Prospect')}${th('pos', 'Pos')}${th('class', 'Class')}${th('age', 'Age')}${th('ht', 'HT')}${th('wt', 'WT')}${th('school', 'School')}
      ${cols.map(c => th(c[0], c[1])).join('')}
      ${extraCol ? `<th style="width:96px;"></th>` : ''}
    </tr>`;
  },
  FIXED_COLS: 9,

  statToggle() {
    return `<div class="stat-toggle">
      <button class="theme-btn ${this.state.statMode === 'box' ? 'active' : ''}" onclick="DraftRP.setStatMode('box')">Box Score</button>
      <button class="theme-btn ${this.state.statMode === 'adv' ? 'active' : ''}" onclick="DraftRP.setStatMode('adv')">Advanced</button>
      <button class="theme-btn ${this.state.statMode === 'shots' ? 'active' : ''}" onclick="DraftRP.setStatMode('shots')">Shooting</button>
    </div>`;
  },

  // Withdrawals lead the board once the deadline has passed.
  returningBlock() {
    const r = this.state.returning || [];
    if (!r.length) return '';
    const sort = this._backSort || 'rank';
    const rows = r.slice().sort((a, b) => (sort === 'school' ? String(a.school).localeCompare(String(b.school)) : sort === 'ppg' ? (parseFloat(b.ppg) || 0) - (parseFloat(a.ppg) || 0) : 0) || (a.boardRank || 999) - (b.boardRank || 999));
    const th = (k, t) => `<th><button type="button" class="${sort === k ? 'on' : ''}" onclick="DraftRP._backSort='${k}'; this.closest('.returning-card').outerHTML = DraftRP.returningBlock()">${t}</button></th>`;
    const logos = new Map((this.state.prospects || []).map(e => [e.player.school, this.logoFor(e.player)]));
    const logo = n => `<img src="${logos.get(n) || `../schoollogos/${String(n || '').toLowerCase().replace(/[^a-z0-9]/g, '')}.png`}" alt="" loading="lazy" onerror="this.remove()">`;
    const cap = this._backAll ? rows.length : 20;
    return `<details class="returning-card rp-rise" open>
      <summary><b>Withdrew, returning to school</b><span>${r.length} early entrants pulled out at the deadline</span></summary>
      <div class="table-scroll"><table class="returning-table"><thead><tr>${th('rank', 'Board')}<th>Player</th><th>Pos</th><th>Class</th>${th('school', 'School')}${th('ppg', 'PPG')}<th>Workouts</th><th>Why</th></tr></thead><tbody>${rows.slice(0, cap).map(x => `
        <tr><td>${x.boardRank && x.boardRank < 400 ? x.boardRank : '—'}</td><td><b>${x.name}</b></td><td>${x.pos || ''}</td><td>${x.class || ''}</td><td class="ret-school">${logo(x.college || x.school)}${x.college ? `${x.school} to ${x.college}` : x.school}</td><td>${x.ppg || '—'}</td><td>${x.feedback || '—'}</td>
          <td>${x.isPro ? (x.college ? 'Chose college' : 'Back to his club') : x.forNil ? 'NIL money' : (x.boardRank || 999) <= 60 ? 'Wants a better slot' : x.class === 'SR' ? 'Fifth season' : 'Not projected to be picked'}</td></tr>`).join('')}</tbody></table></div>
      ${rows.length > cap ? `<button type="button" class="pb-more" onclick="DraftRP._backAll = true; this.closest('.returning-card').outerHTML = DraftRP.returningBlock()">Show all ${rows.length}</button>` : ''}
    </details>`;
  },

  // ---------- the tiered board ----------

  BOARD_FILTERS: [
    ['ALL', 'All', () => true],
    ['G', 'Guards', p => ScoutCore.groupOf(p.pos) === 'guards'],
    ['W', 'Wings', p => ScoutCore.groupOf(p.pos) === 'wings'],
    ['B', 'Bigs', p => ScoutCore.groupOf(p.pos) === 'bigs'],
    ['FR', 'Freshmen', p => !p.isPro && (p.draftClass || p.class) === 'FR'],
    ['INTL', 'International', p => !!p.isPro]
  ],
  // His school's logo, or his club's if he's a pro.
  logoFor(p) {
    if (p.isPro) return p.club && typeof ProLogos !== 'undefined' ? ProLogos.path(p.club, '../') : '';
    return p.school_logo || p.logo || '';
  },

  // How far he has moved: since last week while the season's on, by the
  // pre-draft process after it.
  movement(p, rank) {
    const s = this.state;
    if (s.stage === 'live') {
      const src = s.sources[s.source] || {};
      const trail = src.saved && src.saved.boardTrail;
      const prev = p.prevRank || (trail && trail.year === s.seasonYear && trail.prev ? trail.prev[p.id] : null);
      return prev && rank ? prev - rank : 0;
    }
    return this.stockMove(p);
  },
  // Places the pre-draft process moved him, as recorded when each step was
  // held (older drafts only kept the size of it).
  stockMove(p) {
    const pd = this.pd(p);
    return !pd ? 0 : pd.move != null ? pd.move : pd.stock ? Math.round(pd.stock * 1.6) : 0;
  },
  // What he is and what stands out about him, in a few words.
  blurb(entry) {
    const p = entry.player, tags = entry.tags || [];
    const role = typeof ScoutCore !== 'undefined' && ScoutCore.roleOf ? ScoutCore.roleOf(p) : p.pos;
    const same = t => t.toLowerCase().split(' ').some(w => w.length > 4 && role.toLowerCase().includes(w));
    const tag = tags.find(t => !same(t) && t !== 'Young for the class') || tags.find(t => !same(t));
    return [role, tag ? tag.charAt(0).toLowerCase() + tag.slice(1) : ''].filter(Boolean).join(', ');
  },

  // The top of the board as a band across the page.
  boardHero() {
    const e = this.state.prospects[0];
    if (!e) return '';
    const p = e.player, st = p.stats || {}, logo = this.logoFor(p), on = parseFloat(st.gp) > 0;
    return `<button type="button" class="hero-band board-hero" onclick="DraftRP.toggleDetail('${this.esc(p.id)}')">${logo ? `<span class="hero-logo"><img src="${logo}" alt=""></span>` : ''}
      <span class="hero-id"><b class="ref-title">${p.name}</b><p>${[p.isPro ? p.club || 'International' : p.school, p.pos, this.sizeOf(p).ht, p.class].filter(Boolean).join(' · ')}</p><p class="hero-note">No. 1 on the board</p></span>
      ${on ? `<span class="hero-stats">${[['PTS', st.ppg], ['REB', st.rpg], ['AST', st.apg], ['BPM', st.bpm]].map(x => `<span><b>${x[1] != null ? x[1] : '—'}</b><span>${x[0]}</span></span>`).join('')}</span>` : ''}</button>`;
  },
  // Beside the tiers: who's moving, and what kind of class it is.
  boardSide() {
    const s = this.state, top = s.prospects.slice(0, 60);
    const moves = top.map((e, i) => ({ e, m: this.movement(e.player, i + 1) })).filter(x => x.m);
    const list = (name, rows) => (rows.length ? `<section><h3 class="section-title">${name}</h3><ul class="line-list">${rows.map(({ e, m }) => `<li class="game-row" onclick="DraftRP.toggleDetail('${this.esc(e.player.id)}')">${this.logoFor(e.player) ? `<img src="${this.logoFor(e.player)}" alt="">` : ''}<span>${e.player.name}</span><b class="${m > 0 ? 'up' : 'down'}">${m > 0 ? '▲' : '▼'} ${Math.abs(m)}</b></li>`).join('')}</ul></section>` : '');
    const first = s.prospects.slice(0, 30).map(e => e.player), is = re => first.filter(p => re.test(String(p.pos || ''))).length;
    const facts = [['Freshmen in the lottery', s.prospects.slice(0, 14).filter(e => (e.player.draftClass || e.player.class) === 'FR').length],
      ['Guards in the top 30', is(/G$/)], ['Bigs in the top 30', is(/^(C|PF|F\/C)$/)], ['International in the top 30', first.filter(p => p.isPro).length]];
    return `<aside class="board-side">${list('Risers', moves.filter(x => x.m > 0).sort((a, b) => b.m - a.m).slice(0, 5))}${list('Fallers', moves.filter(x => x.m < 0).sort((a, b) => a.m - b.m).slice(0, 5))}
      <section><h3 class="section-title">This class</h3><ul class="line-list">${facts.map(f => `<li><span>${f[0]}</span><b>${f[1]}</b></li>`).join('')}</ul></section></aside>`;
  },

  boardRow(entry, rank) {
    const p = entry.player, st = p.stats || {};
    const move = this.movement(p, rank);
    const size = this.sizeOf(p), age = this.draftAge(p);
    const pd = this.pd(p);
    const logo = this.logoFor(p);
    const meta = [p.pos, size.ht, age != null ? `${age.toFixed(1)} yrs` : p.class].filter(Boolean).join(' · ');
    const stat = (label, v) => `<span class="br-stat"><b>${parseFloat(st.gp) && v !== undefined && v !== null && v !== '' ? v : '—'}</b><small>${label}</small></span>`;
    return `<button type="button" class="prospect-row board-row" onclick="DraftRP.toggleDetail('${this.esc(p.id)}')">
      <span class="br-rank"><b>${rank}</b>${move ? `<small class="${move > 0 ? 'up' : 'down'}">${move > 0 ? '▲' : '▼'}${Math.abs(move)}</small>` : ''}</span>
      <span class="br-logo">${logo ? `<img src="${logo}" alt="" ${p.isPro ? '' : 'onerror="this.remove()"'}>` : ''}</span>
      <span class="br-who"><b>${p.name}${pd && pd.grade ? ` <span class="grade-badge sm ${this.gradeClass(pd.grade)}" title="Combine grade">${pd.grade}</span>` : ''}</b>
        <small>${meta}</small><small>${p.isPro ? p.club || p.school || 'International' : p.school || ''}</small><small class="br-blurb">${this.blurb(entry)}</small>${pd && pd.headline && move ? `<small class="br-why ${move > 0 ? 'up' : 'down'}">${pd.headline}</small>` : ''}</span>
      <span class="br-stats">${stat('PTS', st.ppg)}${stat('REB', st.rpg)}${stat('AST', st.apg)}${stat('3P%', st.threePPct)}</span>
    </button>`;
  },

  renderTiers() {
    const s = this.state;
    const filter = this.BOARD_FILTERS.find(f => f[0] === s.boardFilter) || this.BOARD_FILTERS[0];
    const list = s.prospects.map((e, i) => ({ e, rank: i + 1 })).filter(x => filter[2](x.e.player)).slice(0, this.BOARD_SIZE);
    // Tiers are set on the whole board, so a filter doesn't reshuffle them.
    const groups = [];
    const all = DraftCore.boardTiers(s.prospects);
    list.forEach(x => {
      const t = all[x.rank - 1];
      let g = groups[groups.length - 1];
      if (!g || g.name !== t.name) groups.push(g = { name: t.name, label: t.label, rows: [] });
      g.rows.push(x);
    });
    const tiers = groups.map(g => `<section class="tier-card"><h3><span>${g.label ? g.label + ' · ' : ''}${g.name}</span></h3>${g.rows.map(x => this.boardRow(x.e, x.rank)).join('')}</section>`).join('');
    return `${this.boardHero()}
      <div class="board-chips" role="group" aria-label="Show">${this.BOARD_FILTERS.map(([key, label]) => `<button type="button" class="${s.boardFilter === key ? 'active' : ''}" onclick="DraftRP.setBoardFilter('${key}')">${label}</button>`).join('')}</div>
      <div class="board-cols"><div>${tiers || '<p class="empty-table-msg">No prospects match.</p>'}</div>${this.boardSide()}</div>`;
  },

  layoutToggle() {
    return `<div class="stat-toggle" role="group" aria-label="Board layout">
      <button type="button" class="theme-btn ${this.state.boardLayout === 'tiers' ? 'active' : ''}" onclick="DraftRP.setLayout('tiers')">Tiers</button>
      <button type="button" class="theme-btn ${this.state.boardLayout === 'table' ? 'active' : ''}" onclick="DraftRP.setLayout('table')">All stats</button>
    </div>`;
  },

  renderMasterView() {
    const s = this.state;
    if (s.historyYear !== s.draftYear) return this.renderPastBoard();
    // A position filter shows the top 30 at that spot from the whole pool,
    // each with his overall rank.
    const rankOf = new Map(s.prospects.map((e, i) => [e.player.id, i + 1]));
    const list = s.boardPos === 'ALL' ? s.masterBoard
      : s.prospects.filter(e => this.posMatches(e.player, s.boardPos)).slice(0, this.BOARD_SIZE);
    const rows = this.sorted(list).map(e => this.prospectRow(e, rankOf.get(e.player.id) || (s.masterBoard.indexOf(e) + 1), { mode: 'pool' })).join('')
      || `<tr><td colspan="${this.FIXED_COLS + 1 + this.statHeaders().length}" class="empty-table-msg">No ${s.boardPos} prospects.</td></tr>`;
    const c = s.sources[s.source] || {};
    const title = s.stage === 'live' ? 'Big Board' : s.stage === 'complete' ? 'Final Big Board' : 'Big Board';
    const blurb = s.stage === 'live' && !c.week
      ? `Preseason top ${this.BOARD_SIZE} for the ${s.seasonLabel} season, ranked on talent and recruiting pedigree until games are played.`
      : s.stage === 'live'
      ? `Top ${this.BOARD_SIZE} NBA prospects in the ${s.seasonLabel} season so far, ranked by the scouting model. It updates as games are played.`
      : stageAtLeast(s.stage, 'combine')
      ? `Top ${this.BOARD_SIZE} declared prospects. The combine${stageAtLeast(s.stage, 'workouts') ? ' and team workouts have' : ' has'} moved players; arrows show how far.`
      : `Top ${this.BOARD_SIZE} declared prospects, ranked by the scouting model.`;

    const tiers = s.boardLayout === 'tiers';
    const head = `
      ${this.returningBlock()}
      <div class="draft-section-head">
        <div>
          <h2 class="draft-section-title">${s.draftYear} ${title}</h2>
          <p class="sub-text">${blurb}${tiers ? '' : ' Tap a column to sort by it.'}${this.hasCombine() && !tiers ? ' <sup class="meas-mark">C</sup> height and weight are from the combine.' : ''}</p>
        </div>
        <div class="board-actions">${this.yearSelect('Board')}${tiers ? '' : this.posSelect(s.boardPos, 'setBoardPos') + this.statToggle()}${this.layoutToggle()}</div>
      </div>`;
    if (tiers) return `<div class="tier-view">${head}${this.renderTiers()}</div>`;
    return `${head}
      <div class="table-wrapper">
        <table class="draft-table data-table">
          <thead>${this.tableHead(true)}</thead>
          <tbody class="rp-stagger">${rows}</tbody>
        </table>
      </div>`;
  },

  // Past big boards: the final board kept with each draft. Drafts held
  // before boards were archived show the drafted players in board order.
  // A drafted (or boarded) player from a past draft, from what was kept
  // with it: the full stat line when there is one.
  detailFromRecord(d) {
    return {
      player: { id: d.id, name: d.name, school: d.school, pos: d.pos, class: d.class, ht: d.ht, wt: d.wt, hometown: d.hometown, hs: d.hs, jersey: d.jersey,
        stats: d.stats || { ppg: d.ppg, rpg: d.rpg, apg: d.apg } },
      tags: d.tags || []
    };
  },

  renderPastBoard() {
    const s = this.state;
    const h = s.history.find(x => x.year === s.historyYear) || {};
    const board = h.board && h.board.length ? h.board
      : (h.picks || []).filter(p => p.boardRank).slice().sort((a, b) => a.boardRank - b.boardRank)
          .map(p => ({ rank: p.boardRank, name: p.name, school: p.school, pos: p.pos, class: p.class, ht: p.ht, ppg: p.ppg, rpg: p.rpg, apg: p.apg, pick: p.pick, team: p.team }));
    const rows = board.map(b => `<tr class="prospect-row" onclick="DraftRP.toggleDetail('${this.esc(b.id || b.name)}')">
        <td class="rank-cell">${b.rank}</td>
        <td><div class="player-cell"><span class="player-name">${b.name}${b.combineGrade ? ` <span class="grade-badge sm ${this.gradeClass(b.combineGrade)}">${b.combineGrade}</span>` : ''}</span>
          <span class="player-archetype">${(b.tags && b.tags[0]) || b.school || ''}</span></div></td>
        <td><span class="pos-badge">${b.pos || '—'}</span></td>
        <td class="sub-text">${b.class || '—'}</td>
        <td class="sub-text">${PlayerCore.fmtHt(b.ht) || '—'}</td>
        <td class="school-col">${b.school || '—'}</td>
        <td>${b.ppg != null ? b.ppg : '—'}</td><td>${b.rpg != null ? b.rpg : '—'}</td><td>${b.apg != null ? b.apg : '—'}</td>
        <td>${b.pick ? `<div class="player-cell nba-team-cell">${b.team ? `<img src="${this.nbaLogo(b.team)}" class="nba-logo-sm" alt="" onerror="this.remove()">` : ''}<span class="player-name">#${b.pick}</span></div>` : '<span class="sub-text">Undrafted</span>'}</td>
      </tr>`).join('');
    return `
      <div class="draft-section-head">
        <div>
          <h2 class="draft-section-title">${s.historyYear} Final Big Board</h2>
          <p class="sub-text">${h.board && h.board.length ? 'The board as it stood on draft night, and where each player went.' : 'This draft was held before full boards were kept, so this shows the drafted players in the order the board had them.'}</p>
        </div>
        <div class="board-actions">${this.yearSelect('Board')}</div>
      </div>
      <div class="table-wrapper">
        <table class="draft-table data-table">
          <thead><tr><th style="width:70px;">Rank</th><th>Prospect</th><th>Pos</th><th>Class</th><th>HT</th><th>School</th><th>PPG</th><th>RPG</th><th>APG</th><th>Drafted</th></tr></thead>
          <tbody class="rp-stagger">${rows || '<tr><td colspan="10" class="empty-table-msg">No board recorded for this draft.</td></tr>'}</tbody>
        </table>
      </div>`;
  },

  renderCustomView() {
    const boardRows = this.state.customOrder.map((id, i) => {
      const entry = this.findProspect(id);
      if (!entry) return '';
      const modelRank = this.state.prospects.findIndex(p => p.player.id === id) + 1;
      return this.prospectRow({ ...entry, modelRank }, i + 1, { mode: 'board', showModelRank: true });
    }).join('');

    const boardBlock = this.state.customOrder.length === 0
      ? `<div class="draft-empty small"><p>Your board is empty. Add prospects from the pool below, or start from the master board.</p>
         <button class="sim-btn" onclick="DraftRP.copyMasterBoard()">Start From Master Board</button></div>`
      : `<div class="table-wrapper">
          <table class="draft-table data-table">
            <thead>${this.tableHead(true, false)}</thead>
            <tbody>${boardRows}</tbody>
          </table>
        </div>`;

    return `
      <div class="draft-section-head">
        <div>
          <h2 class="draft-section-title">My Board</h2>
          <p class="sub-text">${this.state.customOrder.length} ranked · <span id="boardStatus">${this.esc(this.boardStatusText())}</span></p>
        </div>
        <div class="board-actions">
          ${this.statToggle()}
          <button class="sim-btn sim-btn-secondary btn-sm" onclick="DraftRP.copyMasterBoard()">Copy Master</button>
          <button class="sim-btn sim-btn-secondary btn-sm" onclick="DraftRP.clearBoard()">Clear</button>
        </div>
      </div>
      ${boardBlock}

      <div class="draft-section-head mt-2">
        <div>
          <h3 class="draft-section-title">Available Prospects</h3>
          <p class="sub-text">${this.state.stage === 'live' ? `The top ${this.state.prospects.length} prospects in college basketball right now.` : 'Every declared player.'} Click a row for full box score, advanced, per-40 and shooting stats, or a column to sort by it.</p>
        </div>
        <div class="filter-controls">
          <input class="search-bar" id="poolSearch" placeholder="Search prospects…"
            value="${this.state.poolSearch.replace(/"/g, '&quot;')}"
            oninput="DraftRP.setPoolSearch(this.value)">
          ${this.posSelect(this.state.poolPos, 'setPoolPos')}
        </div>
      </div>
      <div class="table-wrapper">
        <table class="draft-table data-table">
          <thead>${this.tableHead(true)}</thead>
          <tbody id="prospectPool">${this.renderPoolRows()}</tbody>
        </table>
      </div>`;
  },

  renderPoolRows() {
    // Players already on My Board leave the pool so it stays short.
    const onBoard = new Set(this.state.customOrder);
    let pool = this.state.prospects.filter(e => !onBoard.has(e.player.id));

    if (this.state.poolPos !== 'ALL') pool = pool.filter(e => this.posMatches(e.player, this.state.poolPos));
    const q = this.state.poolSearch.trim().toLowerCase();
    if (q) {
      pool = pool.filter(e =>
        (e.player.name || '').toLowerCase().includes(q) ||
        (e.player.school || '').toLowerCase().includes(q));
    }

    pool = this.sorted(pool);

    if (pool.length === 0) {
      const span = this.FIXED_COLS + 1 + this.statHeaders().length;
      return `<tr><td colspan="${span}" class="empty-table-msg">${onBoard.size && !q && this.state.poolPos === 'ALL' ? 'Every prospect is on your board.' : 'No prospects match these filters.'}</td></tr>`;
    }

    return pool.map(e => {
      const modelRank = this.state.prospects.findIndex(p => p.player.id === e.player.id) + 1;
      return this.prospectRow(e, modelRank, { mode: 'pool' });
    }).join('');
  },

  // ---------- Combine ----------

  combineRows() {
    return this.state.prospects
      .filter(e => this.pd(e.player) && this.pd(e.player).invited)
      .map(e => ({ e, p: e.player, pd: this.pd(e.player) }));
  },

  renderCombineView() {
    const s = this.state;
    const all = this.combineRows();
    if (!all.length) return `<div class="draft-empty"><p>The combine hasn't been held yet.</p></div>`;
    let rows = s.combineGroup === 'ALL' ? all : all.filter(r => DraftCycle.group(r.p.pos) === s.combineGroup);
    const val = (r, k) => {
      const m = r.pd.meas || {}, t = r.pd.tests || {};
      switch (k) {
        case 'rank': return r.pd.combineRank || 999;
        case 'grade': return r.pd.composite;
        case 'barefoot': case 'wingspan': case 'ape': case 'reach': case 'weight': case 'bodyFat': case 'handLength': return m[k];
        case 'spotUp': return r.pd.shooting ? r.pd.shooting.spotUp : null;
        default: return t[k] != null ? t[k] : null;
      }
    };
    rows = rows.slice().sort((a, b) => {
      const x = val(a, s.combineSort), y = val(b, s.combineSort);
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return (x - y) * s.combineDir;
    });

    // Headline tiles: the best of the combine.
    const best = (k, lower, fmt) => {
      const withV = all.filter(r => val(r, k) != null);
      if (!withV.length) return null;
      const r = withV.reduce((a, b) => (lower ? val(b, k) < val(a, k) : val(b, k) > val(a, k)) ? b : a);
      return { r, v: fmt(val(r, k)) };
    };
    const tiles = [
      ['Longest wingspan', best('wingspan', false, v => this.fmtIn(v))],
      ['Max vertical', best('maxVert', false, v => v + '"')],
      ['Fastest sprint', best('sprint', true, v => v + 's')],
      ['Lane agility', best('lane', true, v => v + 's')],
      ['Spot-up shooting', best('spotUp', false, v => v + '/25')]
    ].filter(t => t[1]);

    const H = (k, label, title) => `<th class="sortable ${s.combineSort === k ? 'sorted' : ''}" onclick="DraftRP.setCombineSort('${k}')" ${title ? `title="${title}"` : ''}>${label}${s.combineSort === k ? (s.combineDir > 0 ? ' ▲' : ' ▼') : ''}</th>`;
    const cell = (r, k, text) => {
      const pc = r.pd.pct || {};
      const pk = { wingspan: 'ape', ape: 'ape', reach: 'reach', spotUp: 'shooting' }[k] || k;
      const v = pc[pk];
      const cls = v == null ? '' : v >= 85 ? 'hot' : v <= 15 ? 'cold' : '';
      return `<td class="${cls}">${text}</td>`;
    };
    const body = rows.map(r => {
      const m = r.pd.meas, t = r.pd.tests || {};
      return `<tr class="prospect-row" onclick="DraftRP.toggleDetail('${this.esc(r.p.id)}')">
        <td class="rank-cell">${r.pd.combineRank || '—'}</td>
        <td><div class="player-cell"><span class="player-name">${r.p.name}</span><span class="player-archetype">${r.p.school || ''}</span></div></td>
        <td><span class="pos-badge">${r.p.pos}</span></td>
        <td><span class="grade-badge ${this.gradeClass(r.pd.grade)}">${r.pd.grade}</span></td>
        <td>${this.fmtIn(m.barefoot)}</td>
        ${cell(r, 'wingspan', this.fmtIn(m.wingspan))}
        ${cell(r, 'ape', (m.ape >= 0 ? '+' : '') + m.ape)}
        ${cell(r, 'reach', this.fmtIn(m.reach))}
        <td>${m.weight}</td><td>${m.bodyFat}%</td><td>${m.handLength}"</td>
        ${cell(r, 'maxVert', t.maxVert != null ? t.maxVert + '"' : '—')}
        ${cell(r, 'standVert', t.standVert != null ? t.standVert + '"' : '—')}
        ${cell(r, 'lane', t.lane != null ? t.lane : '—')}
        ${cell(r, 'shuttle', t.shuttle != null ? t.shuttle : '—')}
        ${cell(r, 'sprint', t.sprint != null ? t.sprint : '—')}
        ${cell(r, 'bench', t.bench != null ? t.bench : '—')}
        ${cell(r, 'spotUp', r.pd.shooting ? r.pd.shooting.spotUp + '/25' : '—')}
      </tr>
`;
    }).join('');

    return `
      <div class="draft-section-head">
        <div>
          <h2 class="draft-section-title">${s.draftYear} Draft Combine</h2>
          <p class="sub-text">${all.length} invited, and every one of them has to do all of it: measurements, testing, shooting, medicals and interviews. Measurements are barefoot unless noted; highlighted numbers are top-15% (green) or bottom-15% (red) for the player's position group. Click a prospect for his full combine and workouts.</p>
        </div>
        <div class="board-actions">
          <select class="filter-select" aria-label="Position group" onchange="DraftRP.setCombineGroup(this.value)">
            ${[['ALL', 'All positions'], ['guard', 'Guards'], ['wing', 'Wings'], ['big', 'Bigs']].map(([k, l]) => `<option value="${k}" ${s.combineGroup === k ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="combine-tiles rp-stagger">${tiles.map(([label, b]) => `
        <button class="combine-tile" onclick="DraftRP.toggleDetail('${this.esc(b.r.p.id)}')"><span>${label}</span><b>${b.v}</b><small>${b.r.p.name} · ${b.r.p.pos}</small></button>`).join('')}</div>
      ${this.stockWatch(all)}
      <div class="table-wrapper">
        <table class="draft-table data-table combine-table">
          <thead><tr>
            ${H('rank', 'Rk', 'Board rank entering the combine')}<th>Prospect</th><th>Pos</th>${H('grade', 'Grade')}
            ${H('barefoot', 'Height')}${H('wingspan', 'Wingspan')}${H('ape', '+/-', 'Wingspan minus height')}${H('reach', 'Reach')}
            ${H('weight', 'Wt')}${H('bodyFat', 'BF%')}${H('handLength', 'Hand')}
            ${H('maxVert', 'Max Vert')}${H('standVert', 'Stand Vert')}${H('lane', 'Lane')}${H('shuttle', 'Shuttle')}${H('sprint', 'Sprint')}${H('bench', 'Bench')}${H('spotUp', 'Spot-up')}
          </tr></thead>
          <tbody class="rp-stagger">${body || '<tr><td colspan="18" class="empty-table-msg">No prospects in this group.</td></tr>'}</tbody>
        </table>
      </div>`;
  },

  // Who the combine moved most, and why.
  stockWatch(all) {
    const at = r => (r.pd.combineMove != null ? r.pd.combineMove : this.stockMove(r.p));
    const near = all.filter(r => (r.pd.combineRank || 99) <= 75);
    const list = (dir, title) => {
      const rows = near.filter(r => at(r) * dir > 0).sort((a, b) => (at(b) - at(a)) * dir).slice(0, 6);
      return rows.length ? `<section class="stock-col ${dir > 0 ? 'up' : 'down'}"><h3>${title}</h3>${rows.map(r => `<button type="button" onclick="DraftRP.toggleDetail('${this.esc(r.p.id)}')">
        <b class="stock-move">${dir > 0 ? '▲' : '▼'}${Math.abs(at(r))}</b><span><strong>${r.p.name}</strong><small>${r.p.pos} · ${r.p.school || ''} · ${this.ordinal(r.pd.combineRank)} to ${this.ordinal(r.pd.combineRank - at(r))}</small>${r.pd.headline ? `<em>${r.pd.headline}</em>` : ''}</span></button>`).join('')}</section>` : '';
    };
    const up = list(1, 'Risers'), down = list(-1, 'Fallers');
    return up || down ? `<div class="stock-watch">${up}${down}</div>` : '';
  },

  // ---------- Workouts ----------

  renderWorkoutsView() {
    const s = this.state;
    const S = DraftCycle.ORG_STYLES;
    const withW = s.prospects.filter(e => this.pd(e.player) && this.pd(e.player).workouts)
      .map(e => ({ e, p: e.player, pd: this.pd(e.player) }));
    if (!withW.length) return `<div class="draft-empty"><p>Team workouts haven't started yet.</p></div>`;
    const teams = (s.league || NBACore.NBA_TEAMS).slice().sort((a, b) => a.name.localeCompare(b.name));
    const teamSel = `<select class="filter-select" aria-label="Team" onchange="DraftRP.setWorkoutTeam(this.value)">
      <option value="ALL">Every prospect</option>
      ${teams.map(t => `<option value="${t.id}" ${s.workoutTeam === t.id ? 'selected' : ''}>${t.name}</option>`).join('')}
    </select>`;

    let body;
    if (s.workoutTeam !== 'ALL') {
      const team = teams.find(t => t.id === s.workoutTeam);
      const style = S[DraftCycle.orgStyle(team.id)];
      const visits = [];
      withW.forEach(r => r.pd.workouts.forEach(v => { if (v.teamId === team.id) visits.push({ r, v }); }));
      const order = s.cycle && s.cycle.lottery ? s.cycle.lottery.order : [];
      const picks = order.map((id, i) => id === team.id ? i + 1 : null).filter(Boolean);
      body = `<div class="team-workout-head rp-rise">
          <img src="${this.nbaLogo(team)}" class="nba-logo-lg" alt="" onerror="this.remove()">
          <div><b>${team.name}</b><span class="style-chip">${style.label}</span><p>${style.blurb}</p>
          ${picks.length ? `<p class="sub-text-sm">Picks: ${picks.map(p => '#' + p).join(', ')}</p>` : ''}</div>
        </div>
        <div class="visit-list rp-stagger">${visits.sort((a, b) => (a.r.pd.combineRank || 99) - (b.r.pd.combineRank || 99)).map(({ r, v }) => `
          <div class="visit-row ${v.declined ? 'declined' : ''}" onclick="DraftRP.setWorkoutTeam('ALL');DraftRP.toggleDetail('${this.esc(r.p.id)}')">
            <span class="rank-cell">${this.boardRank(r.p.id)}</span>
            <div class="visit-main"><b>${r.p.name}</b><span class="sub-text-sm"> ${r.p.pos} · ${r.p.school}</span>${this.personalityChip(r.pd.personality)}<p>${v.note}</p></div>
            ${v.grade ? `<span class="grade-badge ${this.gradeClass(v.grade)}">${v.grade}</span>` : '<span class="grade-badge g-none">—</span>'}
          </div>`).join('') || '<p class="sub-text">No prospects visited this team.</p>'}</div>`;
    } else {
      body = `<div class="workout-grid rp-stagger">${withW.sort((a, b) => this.boardRank(a.p.id) - this.boardRank(b.p.id)).slice(0, 60).map(r => `
        <article class="workout-card">
          <header onclick="DraftRP.setView('master');DraftRP.toggleDetail('${this.esc(r.p.id)}')">
            <span class="rank-cell">${this.boardRank(r.p.id)}</span>
            <div><b>${r.p.name}</b><span class="sub-text-sm">${r.p.pos} · ${r.p.school}</span></div>
            ${this.personalityChip(r.pd.personality)}
            ${r.pd.workoutGrade ? `<span class="grade-badge ${this.gradeClass(r.pd.workoutGrade)}" title="Average workout grade">${r.pd.workoutGrade}</span>` : ''}
          </header>
          <div class="visit-list">${r.pd.workouts.map(v => this.visitRow(v, S)).join('')}</div>
        </article>`).join('')}</div>`;
    }

    return `
      <div class="draft-section-head">
        <div>
          <h2 class="draft-section-title">${s.draftYear} Team Workouts</h2>
          <p class="sub-text">Every front office works prospects out its own way — some grind them through conditioning, some go straight to live 1-on-1s, some care most about the interview. How a prospect's personality fits the room shows up in his grades, and teams draft the players who impressed them.</p>
        </div>
        <div class="board-actions">${teamSel}</div>
      </div>
      ${body}`;
  },

  boardRank(id) {
    const i = this.state.prospects.findIndex(e => e.player.id === id);
    return i < 0 ? '—' : i + 1;
  },

  // ---------- Cutscenes for each step ----------

  scenePlayer(p, extra) {
    return `<div class="cs-row"><span class="cs-name">${p.name}</span><span class="cs-meta">${p.pos || ''} · ${p.school || ''}${extra ? ' · ' + extra : ''}</span></div>`;
  },

  playStepScene(stage) {
    if (typeof Cutscene === 'undefined' || !Cutscene.enabled()) {
      if (stage === 'complete') return;
      return;
    }
    const C = Cutscene;
    const s = this.state;
    const yr = s.draftYear;
    const logoNba = t => `<img src="${this.nbaLogo(t)}" class="cs-logo" alt="" onerror="this.remove()">`;
    const rows = this.combineRows();

    if (stage === 'combine') {
      const tile = (label, r, v) => r ? `<div class="cs-card"><div class="cs-card-kicker">${label}</div><div class="cs-card-big">${v}</div><div class="cs-card-name">${r.p.name}</div><div class="cs-card-meta">${r.p.pos} · ${r.p.school}</div></div>` : '';
      const top = (k, lower) => rows.filter(r => r.pd.tests && r.pd.tests[k] != null).sort((a, b) => lower ? a.pd.tests[k] - b.pd.tests[k] : b.pd.tests[k] - a.pd.tests[k])[0];
      const wing = rows.slice().sort((a, b) => b.pd.meas.ape - a.pd.meas.ape)[0];
      const at = r => (r.pd.combineMove != null ? r.pd.combineMove : r.pd.stock);
      const near = rows.filter(r => (r.pd.combineRank || 99) <= 75);
      const risers = near.filter(r => at(r) > 0).sort((a, b) => at(b) - at(a)).slice(0, 4);
      const fallers = near.filter(r => at(r) < 0).sort((a, b) => at(a) - at(b)).slice(0, 4);
      const story = r => `${r.pd.combineMove != null ? `${this.ordinal(r.pd.combineRank)} to ${this.ordinal(r.pd.combineRank - r.pd.combineMove)}` : r.pd.grade}${r.pd.headline ? ` · ${r.pd.headline}` : ''}`;
      const star = near.filter(r => (r.pd.combineRank || 0) > 14 && r.pd.scrimmage && r.pd.scrimmage.score >= 70).sort((a, b) => b.pd.stock - a.pd.stock)[0];
      const vert = top('maxVert'), sprint = top('sprint', true), lane = top('lane', true);
      C.play({ id: 'combineShow', theme: 'draft', label: 'Draft Combine', bg: { photo: 'combine' }, scenes: [
        { ms: 2600, html: C.titleCard(`${yr} NBA Draft`, 'The<br>Combine', `${rows.length} prospects. Measured, tested, interviewed.`) },
        { ms: 4200, html: C.heading('Standouts') + `<div class="cs-cards">${[
            tile('Wingspan', wing, `${this.fmtIn(wing.pd.meas.wingspan)}`),
            vert ? tile('Max vertical', vert, `${vert.pd.tests.maxVert}"`) : '',
            sprint ? tile('3/4 sprint', sprint, `${Number(sprint.pd.tests.sprint).toFixed(2)}s`) : '',
            lane ? tile('Lane agility', lane, `${Number(lane.pd.tests.lane).toFixed(2)}s`) : ''
          ].filter(Boolean).map((h, i) => `<div class="cs-item" style="--d:${200 + i * 350}ms">${h}</div>`).join('')}</div>` },
        star ? { ms: 4400, school: this.logoFor(star.p) || null, bg: { photo: 'combine', tint: this.logoFor(star.p) || undefined }, html: C.hero({ logo: this.logoFor(star.p) || '../emptypfpicon.png', kicker: 'The name everyone left with', title: star.p.name,
          sub: `${star.p.pos} · ${star.p.school || ''} · ${story(star)}`, stats: [[star.pd.scrimmage.pts, 'points'], [star.pd.scrimmage.reb, 'rebounds'], [star.pd.scrimmage.ast, 'assists a game in the scrimmages']] }) } : null,
        risers.length ? { ms: 5200, bg: { photo: 'combine', blur: true }, html: C.heading('Risers') + `<div class="cs-list">${risers.map((r, i) => `<div class="cs-row good cs-item" style="--d:${i * 200}ms"><span class="cs-rank">▲${Math.abs(Math.round(at(r)))}</span><span class="cs-name">${r.p.name}</span><span class="cs-meta">${story(r)}</span></div>`).join('')}</div>` } : null,
        fallers.length ? { ms: 5200, bg: { photo: 'combine', blur: true }, html: C.heading('Fallers') + `<div class="cs-list">${fallers.map((r, i) => `<div class="cs-row bad cs-item" style="--d:${i * 200}ms"><span class="cs-rank">▼${Math.abs(Math.round(at(r)))}</span><span class="cs-name">${r.p.name}</span><span class="cs-meta">${story(r)}</span></div>`).join('')}</div>` } : null,
        { ms: 0, html: C.titleCard('', '<span class="small">Combine results are in</span>') }
      ], actions: [{ label: 'See the full combine', primary: true }] });
    } else if (stage === 'lottery') {
      const lc = s.cycle && s.cycle.lottery;
      if (!lc) return;
      const field = lc.field.slice().sort((a, b) => a.pick - b.pick);
      // The picks revealed one ball at a time; expansion slots are set.
      const top = field.filter(f => f.pick <= 4 && !f.expansion);
      const late = field.filter(f => !top.includes(f)).reverse();
      const size = lc.drawSize || 14;
      const who = f => f.owner || f;
      const via = f => (f.owner ? `via ${this.nick(f.id)}` : '');
      const note = f => (f.expansion ? 'Expansion team' : [`${f.wins}-${f.losses}`, f.odds ? `${f.odds}% for No. 1` : '', via(f)].filter(Boolean).join(' · '));
      const card = f => `<div class="cs-pick"><div class="cs-pick-no">No. ${f.pick}</div><div class="cs-pick-team">${logoNba(who(f))}${who(f).name}</div>
        <div class="cs-pick-meta">${note(f)}</div></div>`;
      // The ball is the team's number: 1 for the worst record in the draw.
      const draw = f => `<div class="cs-draw">${C.machine([f.seed || f.pick], size)}<div class="cs-draw-result"><div class="cs-draw-wait">${f.pick === 1 ? 'The No. 1 pick' : `The No. ${f.pick} pick`}<small>goes to…</small></div>${card(f)}</div></div>`;
      const first = top.find(f => f.pick === 1);
      C.play({ id: 'lotteryShow', theme: 'draft', label: 'Draft Lottery', bg: { photo: 'lottery', pos: '68% center' }, scenes: [
        { ms: 2600, html: C.titleCard(`${yr} NBA Draft`, 'Draft<br>Lottery', `${size} teams. Three, two or one ball each.`) },
        { ms: 6000, html: C.heading(`The rest of the lottery`) + `<div class="cs-list two">${late.map((f, i) => `<div class="cs-row cs-item" style="--d:${i * 150}ms"><span class="cs-rank">${f.pick}</span>${logoNba(who(f))}<span class="cs-name">${who(f).name}</span><span class="cs-meta">${f.expansion ? 'Expansion' : via(f) || `${f.wins}-${f.losses}`}</span></div>`).join('')}</div>` },
        ...top.filter(f => f.pick > 1).reverse().map(f => ({ ms: 4300, html: draw(f) })),
        first ? { ms: 0, html: draw(first) } : null
      ], actions: [{ label: 'See the order', primary: true }] });
    } else if (stage === 'workouts') {
      const visits = [];
      s.prospects.forEach(e => { const pd = this.pd(e.player); (pd && pd.workouts || []).forEach(v => visits.push({ p: e.player, v })); });
      // One line per prospect, so the highlights cover five different players.
      const onePer = list => { const seen = new Set(); return list.filter(x => !seen.has(x.p.id) && seen.add(x.p.id)); };
      const good = onePer(visits.filter(x => x.v.grade === 'A+')).slice(0, 5);
      const bad = onePer(visits.filter(x => x.v.grade === 'C' || x.v.grade === 'D' || /intimidated|best player in the class/.test(x.v.note))).slice(0, 5);
      const row = (x, cls, i) => `<div class="cs-row ${cls} cs-item" style="--d:${i * 180}ms">${logoNba({ logo: x.v.logo, name: x.v.team })}<span class="cs-name">${x.p.name}</span><span class="cs-meta">${x.v.note.length > 96 ? x.v.note.slice(0, 94) + '…' : x.v.note}</span></div>`;
      C.play({ id: 'workoutsShow', theme: 'draft', label: 'Team Workouts', bg: { photo: 'draft' }, scenes: [
        { ms: 2400, html: C.titleCard(`${yr} NBA Draft`, 'Team<br>Workouts', `${s.cycle && s.cycle.workouts ? s.cycle.workouts.visits : visits.length} visits across the league.`) },
        good.length ? { ms: 4200, html: C.heading('Turning heads') + `<div class="cs-list">${good.map((x, i) => row(x, 'good', i)).join('')}</div>` } : null,
        bad.length ? { ms: 4200, html: C.heading('Tough days') + `<div class="cs-list">${bad.map((x, i) => row(x, 'bad', i)).join('')}</div>` } : null,
        { ms: 0, html: C.titleCard('', '<span class="small">The workout circuit is done</span>') }
      ], actions: [{ label: 'See every workout', primary: true }] });
    } else if (stage === 'deadline') {
      const back = (s.returning || []).slice().sort((a, b) => (a.boardRank || 999) - (b.boardRank || 999));
      C.play({ id: 'deadlineShow', theme: 'draft', label: 'Withdrawal Deadline', bg: { photo: 'draft' }, scenes: [
        { ms: 2400, html: C.titleCard(`${yr} NBA Draft`, 'Decision<br>Day', 'The withdrawal deadline has passed.') },
        { ms: 4400, html: C.heading(`<span data-count="${back.length}">0</span> back to school`, 'The most notable early entrants returning to college.') +
          `<div class="cs-list">${back.slice(0, 8).map((r, i) => `<div class="cs-row cs-item" style="--d:${i * 150}ms"><span class="cs-name">${r.name}</span><span class="cs-meta">${r.school}${r.boardRank < 400 ? ' · #' + r.boardRank : ''}</span></div>`).join('')}</div>` },
        { ms: 3200, html: `<div class="cs-stats"><div class="cs-stat"><b data-count="${s.prospects.length}">0</b><span>still in the draft</span></div><div class="cs-stat"><b>${s.cycle && s.cycle.lottery ? s.cycle.lottery.order.length : 60}</b><span>picks</span></div></div>` },
        { ms: 0, html: C.titleCard('', '<span class="small">The class is set</span>') }
      ], actions: [{ label: 'See the board', primary: true }] });
    } else if (stage === 'complete') {
      this.replayDraftNight(true);
    }
  },

  ordinal(n) { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); },

  // Draft night: the first round one pick at a time, the second round in a sweep.
  replayDraftNight(auto) {
    if (typeof Cutscene === 'undefined') return;
    if (auto && !Cutscene.enabled()) return;
    const C = Cutscene;
    const s = this.state;
    const picks = s.results || [];
    if (!picks.length) return;
    const logo = t => t ? `<img src="${this.nbaLogo(t)}" alt="" onerror="this.remove()">` : '';
    const r1 = picks.filter(p => p.round === 1), r2 = picks.filter(p => p.round === 2);
    const scenes = [{ ms: 2600, html: C.titleCard('Live', `${s.draftYear}<br>NBA Draft`, `${picks.length} picks. Here we go.`) }];
    const night = (s.history.find(h => h.year === s.draftYear) || {}).trades || [];
    if (night.length) scenes.push({ ms: 4200, html: C.heading('Draft night deals') + `<div class="cs-list">${night.map((t, i) => `<div class="cs-row cs-item" style="--d:${i * 200}ms"><span class="cs-name">${this.nick(t.up)} move up to No. ${t.upPick}</span><span class="cs-meta">${this.nick(t.down)} drop to No. ${t.downPick}</span></div>`).join('')}</div>` });
    r1.forEach(p => scenes.push({ ms: p.pick <= 5 ? 3400 : 2400, html: `<div class="cs-pick">
        <div class="cs-pick-no">${p.pick}</div>
        <div class="cs-pick-team">${logo(p.team)}${p.team ? p.team.name : ''}</div>
        ${p.from ? `<div class="cs-pick-meta">via ${this.nick(p.from.id)}</div>` : ''}
        <div class="cs-pick-select">select</div>
        <div class="cs-pick-name">${p.name}</div>
        <div class="cs-pick-meta">${[p.pos, p.class, p.school].filter(Boolean).join(' · ')}${p.ppg ? ` · ${p.ppg} ppg` : ''}${p.boardRank ? ` · No. ${p.boardRank} on the board` : ''}</div>
      </div>` }));
    if (r2.length) scenes.push({ ms: 5200, html: C.heading('Round Two') + `<div class="cs-list two">${r2.map((p, i) => `<div class="cs-row cs-item" style="--d:${i * 60}ms"><span class="cs-rank">${p.pick}</span>${p.team ? `<img src="${this.nbaLogo(p.team)}" class="cs-logo" alt="" onerror="this.remove()">` : ''}<span class="cs-name">${p.name}</span><span class="cs-meta">${p.school || ''}</span></div>`).join('')}</div>` });
    scenes.push({ ms: 0, html: C.confetti(40) + C.titleCard('', '<span class="small">The draft is complete</span>', `${picks[0].name} went first overall.`) });
    const inOffseason = s.source === 'local';
    C.play({ id: 'draftNightShow', theme: 'draft', label: 'Draft Night', bg: { photo: 'draft' }, scenes,
      actions: inOffseason && auto
        ? [{ label: 'See every pick', run: () => {} }, { label: 'Back to the NCAA RP', primary: true, run: () => { location.href = './ncaa.html'; } }]
        : [{ label: 'See every pick', primary: true }] });
  }
};

// Stage helpers (kept outside the object so tests can reach them).
function stageAtLeast(stage, key) {
  const order = DraftRP.TRACK.map(t => t.key);
  return order.indexOf(stage) >= order.indexOf(key);
}
function DraftCycleNext(stage) {
  if (typeof DraftCycle === 'undefined') return null;
  if (stage === 'live' || stage === 'complete') return null;
  return DraftCycle.nextStage(stage);
}

if (typeof module !== 'undefined' && module.exports) module.exports = DraftRP;
else if (typeof window !== 'undefined') window.DraftRP = DraftRP;

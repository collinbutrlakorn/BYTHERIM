// ============================================================
// The sim button.
//
// The same button as the NCAA RP's, on the Recruiting page and the Draft RP.
// The day is played by the NCAA RP itself, loaded out of sight in a frame,
// so college and high school always move together and there's one set of
// rules. The one exception is the summer circuit, which is played on the
// Recruiting page.
// ============================================================
const SimWeek = {
  busy: false,
  frame: null,      // { el, E }: the NCAA RP, once it has been needed
  seen: null,       // the save's stamp as this page last read it
  note: '',

  async read() {
    if (typeof db === 'undefined' || !db.leagueState) return null;
    try {
      const s = await db.leagueState.get(1);
      return s && (await db.teams.count()) ? s : null;
    } catch (e) { return null; }
  },

  // Where the save stands, and what the button does next.
  plan(s) {
    const year = s.currentYear;
    const season = y => `${y}-${String(y + 1).slice(2)}`;
    const when = season(year);
    // The NCAA RP writes what its own button says into the save.
    if (!s.ncaaDone && s.nextSim && s.nextSim.label) return { where: `${when} · ${s.nextSim.where}`, label: s.nextSim.label };
    // A save from before the season went day by day.
    if (!s.ncaaDone) {
      if (s.confChampsDone) {
        const n = (s.ncaaTournament && s.ncaaTournament.rounds || []).length;
        return { where: `${when} · NCAA Tournament`, label: 'Sim Next Day' };
      }
      if (s.regularSeasonDone) return { where: `${when} · Conf. tournaments`, label: 'Sim Next Day' };
      const week = s.currentWeek || 0;
      // The dates of the week the button is about to play.
      const next = s.weekOpen ? week : week + 1;
      const dates = typeof CalendarCore !== 'undefined' && next <= (s.confEnd || 19) ? ` · ${CalendarCore.weekRange(year, next, s.confEnd || 19)}` : '';
      return { where: `${when} · ${week ? `Week ${week}` : 'Preseason'}${dates ? ` · next${dates}` : ''}`, label: 'Sim Next Day' };
    }
    const where = `${when} · Offseason`;
    const next = year + 1;
    switch (['summary', 'draft', 'portal', 'summer', 'rosters'][s.offseasonStageIndex || 0]) {
      case 'summary': return { where, label: 'Start the Offseason' };
      case 'draft': {
        const c = s.draftCycle && s.draftCycle.year === next ? s.draftCycle : null;
        const held = c ? c.stage === 'complete' : (s.draftHistory || []).some(d => d.year === next);
        return held ? { where, label: 'Open the Transfer Portal' }
          : { where: `${when} · Draft comes first`, label: 'Go to the Draft RP', href: '../rp/draft.html' };
      }
      case 'portal': return { where, label: 'Run the Transfer Portal' };
      case 'summer': {
        const P = s.summer && s.summer.v === 2 && s.summer.season === next ? s.summer : null;
        if (!P) return { where, label: 'Start the Summer' };
        return P.done ? { where, label: 'Set Final Rosters' } : { where: `${when} · Summer circuit`, label: 'Sim Summer', summer: true };
      }
      default: return { where, label: `Start ${season(next)}` };
    }
  },

  async render() {
    const bar = document.getElementById('simWeekBar');
    if (!bar) return;
    const s = await this.read();
    bar.hidden = !s;
    if (!s) return;
    if (this.seen === null) this.seen = s.savedAt || 0;
    const step = this.plan(s);
    document.getElementById('simWeekWhere').textContent = this.note || step.where;
    const btn = document.getElementById('simWeekGo');
    btn.textContent = this.busy ? 'Simulating…' : step.label;
    btn.disabled = this.busy;
  },

  veil(text) {
    let v = document.getElementById('simWeekVeil');
    if (!text) { if (v) v.remove(); return Promise.resolve(); }
    if (!v) {
      v = document.createElement('div');
      v.id = 'simWeekVeil';
      v.className = 'simweek-veil';
      v.setAttribute('role', 'status');
      v.innerHTML = '<span class="simweek-spin" aria-hidden="true"></span><b></b>';
      document.body.appendChild(v);
    }
    v.querySelector('b').textContent = text;
    // Gets it on screen before the simulation takes the thread.
    return new Promise(r => setTimeout(r, 60));
  },

  // The NCAA RP with the save loaded. Kept for the next click, and opened
  // fresh if another page has written to the save since.
  async engine() {
    if (this.frame) {
      if (!(await this.frame.E.savedElsewhere())) return this.frame.E;
      this.drop();
    }
    const el = document.createElement('iframe');
    el.className = 'simweek-frame';
    el.title = 'NCAA RP';
    el.tabIndex = -1;
    el.setAttribute('aria-hidden', 'true');
    el.src = '../rp/ncaa.html?embed=1';
    try {
      await new Promise((res, rej) => {
        const t = setTimeout(() => rej(new Error('the NCAA RP took too long to load')), 90000);
        el.onload = () => { clearTimeout(t); res(); };
        document.body.appendChild(el);
      });
      const w = el.contentWindow;
      const E = w && w.SimEngine;
      if (!E) throw new Error('the NCAA RP didn’t load');
      w.__BTR_NO_CUTSCENES = true;
      E._noNavigate = true;              // the summer is played here
      E.maybeOfferAccount = () => {};    // nobody would see it
      await E.continueGame();
      if (!E.state.teams.length) throw new Error('the save couldn’t be read');
      this.frame = { el, E };
      return E;
    } catch (e) {
      el.remove();
      throw e;
    }
  },
  drop() {
    if (this.frame) this.frame.el.remove();
    this.frame = null;
  },

  async run() {
    if (this.busy || (typeof Portal !== 'undefined' && Portal.summerBusy)) return;
    const s = await this.read();
    if (!s) return;
    const step = this.plan(s);
    if (step.href) { location.href = step.href; return; }
    this.busy = true;
    this.note = '';
    this.render();
    try {
      if (step.summer) {
        await this.veil('Playing the summer…');
        await this.refresh();
        switchTab('summer');
        await simSummer(false);
      } else {
        await this.veil(this.frame ? 'Simulating…' : 'Loading your save…');
        const E = await this.engine();
        await this.veil('Simulating…');
        E._simBusy = true;
        try {
          if (E.state.ncaaDone) await E.runOffseason();
          else await E.simulateDay();
        } finally { E._simBusy = false; }
        E._spotQueue = [];
        await this.refresh();
        const now = await this.read();
        if (now && now.ncaaDone && this.plan(now).summer) switchTab('summer');
      }
    } catch (e) {
      console.error('Simulating from this page:', e);
      this.drop();
      this.note = `Couldn’t sim: ${e.message || e}`;
    } finally {
      this.busy = false;
      await this.veil('');
      await this.render();
    }
  },

  // Reads the save again and redraws whatever is on screen.
  async refresh() {
    const s = await this.read();
    this.seen = s ? s.savedAt || 0 : this.seen;
    if (typeof Portal === 'undefined') { if (window.DraftRP) await DraftRP.reloadLocal(); return; }
    Portal.summerSource = 'local';
    Portal.local = Portal.localPrep = Portal.localLive = Portal.localClub = null;
    await loadLocalSummer();
    if (typeof recruits === 'undefined' || !recruits.length) return;
    applyLiveRecruiting();
    applySummer();
    mergeTransfers();
    Portal.filters.season = defaultPortalSeason();
    renderPortal();
    defaultClassFilters();
    buildRankIndex();
    filterRecruits();
    renderSchoolRankings();
    renderStatsDashboard();
    if (currentActiveTab === 'profile' && activeRecruit) renderProfile(activeRecruit);
    if (currentActiveTab === 'summer') renderSummer();
    if (currentActiveTab === 'prep') renderPrep();
  },

  // Back from the NCAA RP or the Draft RP in another tab.
  async comeBack() {
    if (this.busy || document.visibilityState === 'hidden') return;
    const s = await this.read();
    if (s && this.seen !== null && (s.savedAt || 0) !== this.seen) await this.refresh();
    this.render();
  }
};

window.addEventListener('load', () => SimWeek.render());
window.addEventListener('pageshow', () => SimWeek.render());
window.addEventListener('focus', () => SimWeek.comeBack());
document.addEventListener('visibilitychange', () => SimWeek.comeBack());

// ============================================================
// The NBA RP's offseason on the page: the summer's steps one at a time,
// what each one did, and the link to the college save's draft.
//
// nba-offseason.js does the work; this adds to the page (nba-rp.js) the
// button that runs the next step, the Offseason tab, and the hand-off
// with the Draft RP: a draft already held there stands here, and a
// lottery drawn here is the one it uses.
// ============================================================
(function (root) {
  const UI = root.NBARP, O = root.NBAOffseason, S = root.NBASeason, Cal = root.CalendarCore;
  if (!UI || !O) return;
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = v => (v == null ? '–' : `$${(+v).toFixed(1)}M`), f1 = v => (v == null ? '–' : (+v).toFixed(1));
  const ord = n => `${n}${[, 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th'}`;
  const season = y => `${y}-${String(y + 1).slice(2)}`;
  const GO = { retire: 'Retirements', lottery: 'Draw the lottery', expansion: 'Expansion draft', draft: 'Draft night', options: 'Options', freeagency: 'Free agency', trades: 'Summer trades', summer: 'Summer League', camp: 'Start the season' };
  const HOW = { Bird: '', room: 'cap room', mle: 'mid-level', minimum: 'minimum', matched: 'matched', camp: 'camp deal' };

  Object.assign(UI, {
    // The summer being shown: this one once it has begun, else the last one.
    summerRecord() { const L = this.L; return L.off && L.off.season === L.season ? L.off : L.lastOff || null; },
    summerNext() { return this.L && this.L.phase === 'over' ? O.next(this.L) : null; },
    summerLabel(step) { return step[0] === 'camp' ? `Start ${season(this.L.season + 1)}` : GO[step[0]]; },

    async summerStep() {
      if (this.busy || !this.summerNext()) return;
      this.busy = true; this.note = ''; this.bar();
      let key = null;
      try { key = await this.summerRun(); } catch (e) { console.error('The offseason:', e); this.note = `Couldn’t do that: ${e.message || e}`; }
      this.busy = false;
      const to = key === 'camp' ? '#/' : `#/offseason/${key || ''}`;
      if (location.hash === to) this.render(); else location.hash = to;
      root.scrollTo(0, 0);
      if (key && root.NBAMoments && NBAMoments.on()) {
        if (key === 'camp') { this.opened = true; NBAMoments.play([{ k: 'tipoff' }]); } else NBAMoments.play([{ k: 'summer_' + key }]);
      }
    },
    // One step, saved. Returns the step that ran.
    async summerRun() {
      await this.readNcaa();
      const ctx = await this.draftContext();
      const key = O.run(this.L, ctx);
      if (!key) return null;
      this.cache = {};
      if (key === 'retire' || key === 'lottery') await this.shareDraft(key);
      if (key === 'camp') {
        // A new season: last season's box scores go.
        this.view = null; this.opened = false; this.find = null; this.mem = null; this.plist = null;
        if (this.dbx) await this.dbx.games.clear();
        await this.readNcaa();
        await this.follow();
      }
      await this.keep('league', this.L);
      return key;
    },
    async finishSummer() {
      if (this.busy || !this.summerNext()) return;
      if (!root.confirm(`Run the rest of the summer and go straight to ${season(this.L.season + 1)}?`)) return;
      this.busy = true; this.note = ''; this.bar();
      await this.veil('The summer is going by…');
      try { let n = 0; while (this.summerNext() && n++ < 12) await this.summerRun(); } catch (e) { console.error('The offseason:', e); this.note = `Couldn’t finish the summer: ${e.message || e}`; }
      await this.veil('');
      this.busy = false;
      if (location.hash === '#/') this.render(); else location.hash = '#/';
      if (this.L.phase === 'season' && root.NBAMoments && NBAMoments.on()) { this.opened = true; NBAMoments.play([{ k: 'tipoff' }]); }
    },

    // ---------- the college save ----------
    async collegeSave() {
      try {
        if (typeof db === 'undefined' || !db.leagueState) return null;
        const s = await db.leagueState.get(1);
        if (!s || (this.L.link && (s.intlSeed || 1) !== this.L.link)) return null;
        return s;
      } catch (e) { return null; }
    },
    // What the college save knows about this June's draft: the picks, if the
    // Draft RP has held it, otherwise the prospects.
    async draftContext() {
      const y = this.L.season + 1, s = await this.collegeSave();
      if (!s) return {};
      const held = (s.draftHistory || []).find(d => d.year === y);
      const picks = held ? held.picks : (s.draftResults || []).length && +s.draftResults[0].year === y ? s.draftResults : null;
      if (picks && picks.length) return { picks };
      if ((s.currentYear || 0) !== y - 1) return {};
      try {
        const players = (await db.players.toArray()).concat((s.proPlayers || []).map(p => ({ ...p })));
        const byId = {}; players.forEach(p => { byId[p.id] = p; });
        let list = (s.draftDeclarations || []).slice().sort((a, b) => (a.boardRank || 999) - (b.boardRank || 999)).map(d => [d, byId[d.id] || {}]);
        // Before anyone has declared, the big board as it stands.
        if (list.length < 20 && root.DraftCore) {
          const teams = await db.teams.toArray(), by = {}; teams.forEach(t => { by[t.school] = t; });
          const winPct = school => { const t = by[school], d = t && t.simData; return d && d.wins + d.losses > 0 ? d.wins / (d.wins + d.losses) : 0.5; };
          list = root.DraftCore.buildBigBoard(players, winPct, 75, { draftYear: y }).map(e => [{}, e.player]);
        }
        const board = list.map(([d, p]) => { const st = p.stats || {}; return { name: d.name || p.name, pos: d.pos || p.pos, ht: p.ht, wt: p.wt, dob: p.dob, class: d.class || p.class, school: d.school || p.school, college: st.ppg != null ? { ppg: st.ppg, rpg: st.rpg, apg: st.apg } : null }; }).filter(x => x.name);
        return { board };
      } catch (e) { console.warn('Reading the draft class:', e); return {}; }
    },
    // Gives the Draft RP this league's standings and, once drawn, its lottery.
    // Never over a draft or a lottery already held there.
    async shareDraft(key) {
      const L = this.L, y = L.season + 1, s = await this.collegeSave();
      if (!s || (s.draftHistory || []).some(d => d.year === y)) return;
      if (s.draftCycle && s.draftCycle.year === y && s.draftCycle.lottery) return;
      const players = Object.values(L.players);
      const league = O.draftLeague(L).map(t => {
        const strength = {};
        ['PG', 'SG', 'SF', 'PF', 'C'].forEach(pos => { const best = players.filter(p => p.t === t.id && p.pos === pos).reduce((n, p) => Math.max(n, p.imp), -2); strength[pos] = Math.round(Math.max(35, Math.min(95, 55 + best * 8))); });
        return { ...t, logo: (S.info(t.id) || {}).logo || t.logo, strength };
      });
      const nbaLeagues = { ...(s.nbaLeagues || {}), [y]: league };
      delete nbaLeagues[`rp${y}`];
      const lot = L.off && L.off.lottery;
      if (key === 'lottery' && lot && !lot.held) {
        const by = {}; league.forEach(t => { by[t.id] = t; });
        nbaLeagues[`rp${y}`] = { order: lot.order, from: lot.from, firstRound: lot.firstRound, top: lot.top, drawSize: lot.drawSize, field: lot.field,
          winners: lot.winners.map((id, i) => { const t = by[id] || { id, name: id }, via = (lot.via || [])[i]; return { id, name: t.name, logo: t.logo, wins: t.wins, losses: t.losses, ...(via ? { via } : {}) }; }) };
      }
      try { await db.leagueState.update(1, { nbaLeagues }); } catch (e) { console.warn('Telling the Draft RP:', e); }
      // A college sim held open behind this page would write its old copy back.
      if (typeof SimWeek !== 'undefined') SimWeek.drop();
    },

    // ---------- the page ----------
    async offseason(sub) {
      const L = this.L, off = this.summerRecord(), now = this.summerNext();
      const steps = off ? O.STEPS.filter(([k]) => k !== 'camp' && (k !== 'expansion' || off.y === 2029)) : [];
      const done = off ? steps.slice(0, off.done ? steps.length : off.i) : [];
      const key = done.some(x => x[0] === sub) ? sub : done.length ? done[done.length - 1][0] : '';
      const y = off ? off.y : L.season + 1;
      const act = now ? `<p class="su-act"><button type="button" class="nba-btn" data-act="summer">${esc(this.summerLabel(now))}</button>${now[0] !== 'camp' ? '<button type="button" class="nba-more" data-act="summer-all">Skip to next season</button>' : ''}</p>` : '';
      const head = `${this.h1(`${y} offseason`, off && !off.done && L.date ? Cal.long(L.date) : '')}`;
      if (!done.length) {
        return `${head}${this.champBand()}<p>The season is over. The summer runs in order: ${O.steps(L).slice(0, -1).map(x => x[1].toLowerCase()).join(', ')}.</p>${act || '<p class="nba-none">Nothing here yet.</p>'}`;
      }
      const tabs = this.tabs('#/offseason', done.map(([k, t]) => [k, t]), key);
      return `${head}${act}${tabs}${this[`su_${key}`](off)}`;
    },
    suName(id) { const p = this.L.players[id]; return p ? this.pl(id) : '–'; },
    suTeam(t) { return S.info(t) ? `<a class="tl" href="#/team/${t}">${this.logo(t, 20)}<span>${esc(S.info(t).short)}</span></a>` : 'Free agent'; },
    suRows(list) { return `<ul class="nl-list">${list.join('')}</ul>`; },
    suMoves(off, ...types) { return off.moves.filter(m => types.includes(m.type) && this.L.players[m.id]); },

    su_retire(off) {
      const big = off.retired.filter(r => r.notable), rest = off.retired.length - big.length;
      const honors = r => (r.hon || []).filter(([n]) => /All-Star$|Most Valuable|Finals MVP|champion/i.test(n)).map(([n, ys]) => `${ys.length > 1 ? `${ys.length}× ` : ''}${n}`).join(', ');
      const moved = (title, l) => (l.filter(x => this.L.players[x[0]]).length ? `<section>${this.h2(title)}${this.table(['Player', 'Team', 'Age'], l.filter(x => this.L.players[x[0]]).map(([id]) => { const p = this.L.players[id]; return this.tr([this.pl(id), this.suTeam(p.t), p.age]); }))}</section>` : '');
      const one = r => `<li>${S.info(r.t) ? this.logo(r.t, 30) : '<i class="nl none" style="--n:30px"></i>'}<span>${esc(r.n)}<small>${r.age} years old · ${r.exp} season${r.exp > 1 ? 's' : ''}${honors(r) ? `<br>${esc(honors(r))}` : ''}</small></span></li>`;
      return `<section>${this.h2('Retiring')}${big.length ? `<ul class="nl-list su-gone">${big.map(one).join('')}</ul>` : '<p class="nba-none">No one of note.</p>'}${rest ? `<p class="nba-note">And ${rest} others.</p>` : ''}</section><div class="col-2">${moved('Took a leap this summer', off.grew)}${moved('Lost a step', off.fell)}</div>`;
    },
    su_lottery(off) {
      const lot = off.lottery;
      if (!lot) return '<p class="nba-none">No lottery.</p>';
      const n = lot.held ? lot.order.length : Math.min(lot.order.length, (lot.field || []).length || 16);
      return `<section>${lot.held ? '<p class="nba-note">This draft was already held in the Draft RP, so its order stands.</p>' : ''}${this.table(['Pick', 'Team', 'From', `${season(off.season)} record`], lot.order.slice(0, n).map((t, i) => { const T = this.L.teams[t], from = (lot.from || [])[i]; return this.tr([`<b>${i + 1}</b>`, this.suTeam(t), from ? esc((S.info(from) || {}).short || from) : '–', T && (T.last || T.rec) && t !== 'SEA' && t !== 'LVS' ? `${T.rec.w}–${T.rec.l}` : '–']); }))}</section>`;
    },
    su_expansion(off) {
      const side = t => `<section>${this.h2(esc(S.info(t).name))}<p class="nba-note">Coach: ${esc((this.L.teams[t] || {}).coach || '')}</p>${this.table(['Pick', 'Player', 'From', 'Age'], off.expansion.filter(x => x.t === t && this.L.players[x.id]).map(x => this.tr([x.n, this.pl(x.id), this.suTeam(x.from), this.L.players[x.id].age])))}</section>`;
      return `<div class="col-2 first">${side('SEA')}${side('LVS')}</div>`;
    },
    su_draft(off) {
      const row = d => { const p = this.L.players[d.id]; return p ? this.tr([`<b>${d.pick}</b>`, this.suTeam(d.t), this.pl(d.id), p.pos, p.ht, esc(p.col || '–')]) : ''; };
      const round = (title, l) => (l.length ? `<section>${this.h2(title)}${this.table(['Pick', 'Team', 'Player', 'Pos', 'Ht', 'From'], l.map(row))}</section>` : '');
      return `${round('First round', off.draft.filter(d => d.pick <= 32))}${round('Second round', off.draft.filter(d => d.pick > 32))}`;
    },
    su_options(off) {
      const t = (title, types, extra) => { const l = this.suMoves(off, ...types); return l.length ? `<section>${this.h2(title)}${this.table(['Player', 'Team', extra ? 'Deal' : 'Salary', ''], l.sort((a, b) => b.pay - a.pay).slice(0, 60).map(m => this.tr([this.pl(m.id), this.suTeam(m.t), extra ? `${m.years} yr, ${money(m.pay)} a year` : money(m.pay), extra ? '' : m.type])))}</section>` : ''; };
      return `${t('Extensions', ['extension'], true)}${t('Player options', ['opted in', 'opted out'])}${t('Team options', ['picked up', 'declined'])}` || '<p class="nba-none">No decisions this summer.</p>';
    },
    su_freeagency(off) {
      const l = this.suMoves(off, 'signed', 're-signed').filter(m => m.how !== 'camp').sort((a, b) => b.pay * b.years - a.pay * a.years);
      const moved = l.filter(m => m.type === 'signed' && m.from), stayed = l.filter(m => m.type === 're-signed');
      const t = (title, rows, change) => (rows.length ? `<section>${this.h2(title)}${this.table(change ? ['Player', 'From', 'To', 'Years', 'Per year'] : ['Player', 'Team', 'Years', 'Per year'], rows.slice(0, 60).map(m => this.tr((change ? [this.pl(m.id), this.suTeam(m.from), this.suTeam(m.t)] : [this.pl(m.id), this.suTeam(m.t)]).concat([m.years, `${money(m.pay)}${HOW[m.how] ? `<small> ${HOW[m.how]}</small>` : ''}`]))))}</section>` : '');
      const fa = Object.values(this.L.players).filter(p => p.t === 'FA').sort((a, b) => b.imp - a.imp).slice(0, 12);
      return `${t('Changing teams', moved, true)}${t('Staying put', stayed, false)}${fa.length ? `<section>${this.h2('Still unsigned')}${this.table(['Player', 'Pos', 'Age'], fa.map(p => this.tr([this.pl(p.id), p.pos, p.age])))}</section>` : ''}`;
    },
    // Trades, newest first: what each side gets.
    tradeList(list) {
      const got = (t, l) => l.ids.map((id, i) => (this.L.players[id] ? this.pl(id) : esc((l.names || [])[i] || ''))).concat(t.picks && t.picks.to === l.to ? t.picks.picks.map(x => esc(`${x} first-round pick`)) : []).join(', ');
      return list.length ? `<ol class="su-trades">${list.map(t => `<li><small>${Cal.long(t.d)}</small><div>${t.legs.map(l => `<p>${this.logo(l.to, 26)}<span><b>${esc((S.info(l.to) || {}).short || l.to)} get</b> ${got(t, l)}</span></p>`).join('')}</div></li>`).join('')}</ol>` : '<p class="nba-none">No trades.</p>';
    },
    su_trades(off) {
      const from = Date.UTC(off.y, 5, 1);
      return `<section>${this.tradeList((this.L.trades || []).filter(t => t.d >= from && t.d < Date.UTC(off.y, 9, 1)).reverse())}</section>`;
    },
    su_summer(off) {
      const s = off.summer;
      if (!s) return '<p class="nba-none">No games.</p>';
      const p = this.L.players[s.mvp];
      const table = Object.entries(s.table).sort((a, b) => b[1].w - a[1].w || b[1].pd - a[1].pd);
      const game = g => `<li><small class="d">${g.round || Cal.short(g.d)}</small><span>${esc(S.info(g.a).short)} ${g.as}, ${esc(S.info(g.h).short)} ${g.hs}</span>${this.L.players[g.top[0]] ? `<small>${this.pl(g.top[0], true)} ${g.top[1]}</small>` : ''}</li>`;
      return `${s.champ ? `<p class="su-champ">${this.logo(s.champ, 44)}<span><b>${esc(S.info(s.champ).name)}</b><small>Summer League champions${p ? ` · MVP: ${esc(p.n)}` : ''}</small></span></p>` : ''}<div class="col-2 first"><section>${this.h2('Leaders')}${this.table(['Player', 'GP', 'Pts', 'Reb', 'Ast'], s.leaders.filter(x => this.L.players[x.id]).map(x => this.tr([`${this.logo(this.L.players[x.id].t, 20)} ${this.pl(x.id)}`, x.gp, f1(x.pts), f1(x.reb), f1(x.ast)])))}</section><section>${this.h2('Standings')}${this.table(['Team', 'W', 'L'], table.slice(0, 16).map(([t, r]) => this.tr([this.suTeam(t), r.w, r.l])))}</section></div><section>${this.h2('Playoff games')}<ul class="line-list">${s.games.filter(g => g.round).map(game).join('')}</ul></section>`;
    }
  });
})(window);

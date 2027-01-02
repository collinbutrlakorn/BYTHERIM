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
  const GO = { retire: 'Retirements', lottery: 'Draw the lottery', expansion: 'Expansion draft', draft: 'Draft night', options: 'Options', freeagency: 'Free agency', trades: 'Summer trades', summer: 'Start Summer League', camp: 'Start the season' };
  const HOW = { Bird: '', room: 'cap room', mle: 'mid-level', minimum: 'minimum', matched: 'matched', camp: 'camp deal' };

  Object.assign(UI, {
    // The summer being shown: this one once it has begun, else the last one.
    summerRecord() { const L = this.L; return L.off && L.off.season === L.season ? L.off : L.lastOff || null; },
    summerNext() { return this.L && this.L.phase === 'over' ? O.next(this.L) : null; },
    summerLabel(step) { const s = this.L.off && this.L.off.summer; if (step[0] === 'summer' && s && s.live) return `Play ${Cal.long(O.summerNextDay(s))}`; return step[0] === 'camp' ? `Start ${season(this.L.season + 1)}` : GO[step[0]]; },

    async summerStep() {
      if (this.busy || !this.summerNext()) return;
      this.busy = true; this.note = ''; this.bar();
      const starting = !(this.L.off && this.L.off.summer);
      // The draft is held in the Draft RP.
      if (this.summerNext()[0] === 'draft') { let gone = false; try { gone = await this.toDraft(); } catch (e) { console.warn('Opening the Draft RP:', e); } if (gone) { this.busy = false; this.bar(); return; } }
      let key = null;
      try { key = await this.summerRun(); } catch (e) { console.error('The offseason:', e); this.note = `Couldn’t do that: ${e.message || e}`; }
      this.busy = false;
      const to = key === 'camp' ? '#/' : `#/offseason/${key || ''}`;
      if (location.hash === to) this.render(); else location.hash = to;
      root.scrollTo(0, 0);
      if (key && root.NBAMoments && NBAMoments.on()) {
        const s = this.L.off && this.L.off.summer;
        if (key === 'summer' && s && s.live) { if (starting) NBAMoments.play([{ k: 'summer_open' }]); }
        else if (key === 'camp') { this.opened = true; NBAMoments.play([{ k: 'tipoff' }]); } else NBAMoments.play([{ k: 'summer_' + key }]);
      }
    },
    // One step, saved. Returns the step that ran.
    async summerRun() {
      await this.readNcaa();
      const ctx = await this.draftContext();
      const key = O.run(this.L, ctx);
      if (!key) return null;
      this.cache = {};
      const rows = this.L.off && this.L.off.rows;
      if (rows) { delete this.L.off.rows; if (this.dbx) await this.dbx.games.bulkPut(rows); else rows.forEach(g => { (this.mem = this.mem || {})[g.id] = g; }); }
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
    async finishSummerLeague() {
      const live = () => this.summerNext() && this.summerNext()[0] === 'summer';
      if (this.busy || !live()) return;
      this.busy = true; this.note = ''; this.bar();
      await this.veil('Playing Summer League…');
      try { let n = 0; while (live() && n++ < 40) await this.summerRun(); } catch (e) { console.error('Summer League:', e); this.note = `Couldn’t finish Summer League: ${e.message || e}`; }
      await this.veil('');
      this.busy = false;
      if (location.hash === '#/offseason/summer') this.render(); else location.hash = '#/offseason/summer';
      if (!live() && root.NBAMoments && NBAMoments.on()) NBAMoments.play([{ k: 'summer_summer' }]);
    },
    // Hands over to the Draft RP when there's a college class waiting for it.
    // False when there isn't one, and the draft is held here instead.
    async toDraft() {
      const y = this.L.season + 1;
      if ((await this.draftContext()).picks) return false;             // already held there
      let s = await this.collegeSave();
      if (!s || s.currentYear !== this.L.season) return false;
      if (!s.ncaaDone && typeof SimWeek !== 'undefined') {
        this.note = 'College is finishing its season…'; this.bar(); await this.veil('College is finishing its season…');
        try { const E = await SimWeek.engine(); await E.simThrough(S.dates(this.L.season).title); E._spotQueue = []; } catch (e) { console.warn('Playing college:', e); }
        SimWeek.drop(); await this.veil(''); this.note = ''; s = await this.collegeSave();
      }
      if (!s || !s.ncaaDone || !(s.draftDeclarations || []).length) return false;
      try { localStorage.setItem('bytherim-nba-draft', String(y)); } catch (e) { /* storage blocked */ }
      root.location.href = './draft.html?nba=1';
      return true;
    },
    // Back from draft night: the picks join their teams without another click.
    async draftHeld() {
      if (this.busy || !this.summerNext() || this.summerNext()[0] !== 'draft') return;
      if ((await this.draftContext()).picks) this.summerStep();
    },
    async finishSummer() {
      if (this.busy || !this.summerNext()) return;
      if (!root.confirm(`Run the rest of the summer and go straight to ${season(this.L.season + 1)}?`)) return;
      this.busy = true; this.note = ''; this.bar();
      await this.veil('The summer is going by…');
      try { let n = 0; while (this.summerNext() && n++ < 60) await this.summerRun(); } catch (e) { console.error('The offseason:', e); this.note = `Couldn’t finish the summer: ${e.message || e}`; }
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
      const players = Object.values(L.players);
      const league = O.draftLeague(L).map(t => {
        const strength = {};
        ['PG', 'SG', 'SF', 'PF', 'C'].forEach(pos => { const best = players.filter(p => p.t === t.id && p.pos === pos).reduce((n, p) => Math.max(n, S.seen(p)), -2); strength[pos] = Math.round(Math.max(35, Math.min(95, 55 + best * 8))); });
        return { ...t, logo: (S.info(t.id) || {}).logo || t.logo, strength };
      });
      const nbaLeagues = { ...(s.nbaLeagues || {}), [y]: league };
      delete nbaLeagues[`rp${y}`];
      const lot = L.lot || (L.off && L.off.lottery), patch = {};
      if (lot && !lot.held) {
        const by = {}; league.forEach(t => { by[t.id] = t; });
        nbaLeagues[`rp${y}`] = { order: lot.order, from: lot.from, firstRound: lot.firstRound, top: lot.top, drawSize: lot.drawSize, field: lot.field,
          winners: lot.winners.map((id, i) => { const t = by[id] || { id, name: id }, via = (lot.via || [])[i]; return { id, name: t.name, logo: t.logo, wins: t.wins, losses: t.losses, ...(via ? { via } : {}) }; }) };
      }
      // A pre-draft already under way takes this order too.
      if (nbaLeagues[`rp${y}`] && s.draftCycle && s.draftCycle.year === y) patch.draftCycle = { ...s.draftCycle, lottery: nbaLeagues[`rp${y}`] };
      try { await db.leagueState.update(1, { nbaLeagues, ...patch }); } catch (e) { console.warn('Telling the Draft RP:', e); }
      // A college sim held open behind this page would write its old copy back.
      if (typeof SimWeek !== 'undefined') SimWeek.drop();
    },

    // ---------- the page ----------
    async offseason(sub, view) {
      const L = this.L, off = this.summerRecord(), now = this.summerNext();
      const steps = off ? O.STEPS.filter(([k]) => k !== 'camp' && (k !== 'expansion' || off.y === 2029)) : [];
      const has = off && (off.did || (off === L.off ? O.did(L) : null)), done = off ? steps.filter(([k]) => off.done || !has || has.includes(k) || (k === 'summer' && off.summer && off.summer.live) || (k === 'lottery' && off.lottery)) : [];
      const key = done.some(x => x[0] === sub) ? sub : done.length ? ((off && off.summer && off.summer.live) ? 'summer' : done[done.length - 1][0]) : '';
      const y = off ? off.y : L.season + 1;
      const act = now ? `<p class="su-act"><button type="button" class="nba-btn" data-act="summer">${esc(this.summerLabel(now))}</button>${now[0] === 'summer' && off && off.summer && off.summer.live ? '<button type="button" class="nba-more" data-act="summer-sl">Play the rest of Summer League</button>' : ''}${now[0] !== 'camp' ? '<button type="button" class="nba-more" data-act="summer-all">Skip to next season</button>' : ''}</p>` : '';
      const head = `${this.h1(`${y} offseason`, off && !off.done && L.date ? Cal.long(L.date) : '')}`;
      if (!done.length) {
        return `${head}${this.champBand()}<p>The season is over. The summer runs in order: ${O.steps(L).slice(0, -1).map(x => x[1].toLowerCase()).join(', ')}.</p>${act || '<p class="nba-none">Nothing here yet.</p>'}`;
      }
      const tabs = this.tabs('#/offseason', done.map(([k, t]) => [k, t]), key);
      return `${head}${act}${tabs}${this[`su_${key}`](off, view)}`;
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
      const fa = Object.values(this.L.players).filter(p => p.t === 'FA').sort((a, b) => S.seen(b) - S.seen(a)).slice(0, 12);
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
    suRec(t) { const s = ((this.L.off || this.L.lastOff || {}).summer || {}).table, r = s && s[t]; return r ? `${r.w}–${r.l}` : ''; },
    su_summer(off, view) {
      const s = off.summer, L = this.L;
      if (!s) return '<p class="nba-none">No games.</p>';
      if (!s.sched) return `${s.champ ? `<p class="su-champ">${this.logo(s.champ, 44)}<span><b>${esc(S.info(s.champ).name)}</b><small>Summer League champions</small></span></p>` : ''}<section>${this.h2('Leaders')}${this.table(['Player', 'GP', 'Pts', 'Reb', 'Ast'], s.leaders.filter(x => L.players[x.id]).map(x => this.tr([this.pl(x.id), x.gp, f1(x.pts), f1(x.reb), f1(x.ast)])))}</section>`;
      const V = [['', 'Games'], ['stats', 'Stats'], ['standings', 'Standings'], ...(s.squads ? [['rosters', 'Rosters']] : [])], on = V.some(x => x[0] === view) ? view : '';
      const mvp = L.players[s.mvp], top = s.champ ? `<p class="su-champ">${this.logo(s.champ, 52)}<span><b>${esc(S.info(s.champ).name)}</b><small>Summer League champions${mvp ? ` · MVP: ${this.pl(s.mvp)}` : ''}</small></span></p>` : '';
      return `${top}${this.tabs('#/offseason/summer', V, on)}${this[{ '': 'slGames', stats: 'slStats', standings: 'slTable', rosters: 'slRosters' }[on]](s, off)}`;
    },
    slGames(s) {
      const days = [...new Set(s.sched.map(g => g.d))].sort((a, b) => a - b), next = O.summerNextDay(s), order = next == null ? days.slice().reverse() : days.filter(d => d >= next).slice(0, 3).concat(days.filter(d => d < next).reverse());
      const side = (t, v, o, r) => `<div class="dg-team ${r ? (v > o ? 'win' : 'loss') : ''}"><a class="tl" href="#/team/${t}">${this.logo(t, 26)}<span>${esc(S.info(t).short)}</span></a>${r ? `<b>${v}</b>` : `<small>${this.suRec(t)}</small>`}</div>`;
      const card = g => { const r = s.res[g.id], b = r && r.top[0].concat(r.top[1]).sort((x, y) => y[1] + y[2] + y[3] - x[1] - x[2] - x[3])[0], box = r && s.st; return `<article class="dg">${side(g.a, r && r.as, r && r.hs, r)}${side(g.h, r && r.hs, r && r.as, r)}<div class="dg-foot"><span>${g.round ? `${g.round}${b ? ' · ' : ''}` : ''}${b && this.L.players[b[0]] ? `${this.pl(b[0], 1)} ${b[1]} pts` : g.round ? '' : O.EVENTS[g.ev]}</span>${box ? `<a class="nba-more" href="#/game/${g.id}">Box score</a><a class="watch-btn" href="#/game/${g.id}/watch">Watch</a>` : ''}</div></article>`; };
      return order.map(d => { const l = s.sched.filter(g => g.d === d), ev = [...new Set(l.map(g => O.EVENTS[g.ev]))].join(' and '); return `<section>${this.h2(Cal.long(d), `<small class="h2-note">${ev}</small>`)}<div class="dl-games">${l.map(card).join('')}</div></section>`; }).join('');
    },
    // Summer League's own numbers, gone when camp opens.
    slStats(s) {
      if (!s.st) return `<section>${this.h2('Leaders')}${this.table(['Player', 'GP', 'Pts', 'Reb', 'Ast'], (s.leaders || []).filter(x => this.L.players[x.id]).map((x, i) => this.tr([`<span class="rk">${i + 1}</span>${this.logo(x.t, 20)} ${this.pl(x.id)}`, x.gp, f1(x.pts), f1(x.reb), f1(x.ast)])))}</section>`;
      const SETS = { game: ['Per game', ['gp', 'min', 'pts', 'reb', 'ast', 'stl', 'blk', 'tov', 'fg', 'p3', 'ft', 'pm', 'gmsc']], full: ['Full line', ['gp', 'min', 'fgm', 'fga', 'fg', 'tpm', 'tpa', 'p3', 'ftm', 'fta', 'ft', 'orb', 'drb', 'pf', 'apts']], adv: ['Advanced', ['gp', 'min', 'ts', 'efg', 'usg', 'astp', 'tovp', 'rebp', 'stlp', 'blkp', 'ortg', 'drtg', 'net']] };
      const set = SETS[this.suSet] ? this.suSet : 'game', C = SETS[set][1], sort = C.includes(this.suSort) ? this.suSort : set === 'adv' ? 'ts' : set === 'full' ? 'fgm' : 'pts';
      const t = S.zero(), ids = Object.keys(s.st).filter(id => this.L.players[id]); ids.forEach(id => s.st[id].b.forEach((v, i) => { t[i] += v; }));
      const lg = { b: t, per: 15, pace: 80, rim: 0.66 }, most = Math.max(...ids.map(id => s.st[id].gp)), rows = ids.filter(id => s.st[id].gp >= most * 0.5 && s.st[id].b[0] / s.st[id].gp > 480).map(id => [id, root.NBAStats.line(this.L, this.L.players[id], s.st[id], lg, 'su')]).sort((a, b) => (b[1][sort] == null ? -1e9 : b[1][sort]) - (a[1][sort] == null ? -1e9 : a[1][sort])).slice(0, 100), K = root.NBAStats.COL;
      return `<div class="page-seg">${Object.entries(SETS).map(([k, [n]]) => `<button type="button" data-act="su-set" data-v="${k}"${k === set ? ' class="on"' : ''}>${n}</button>`).join('')}</div><div class="nt-wrap"><table class="nt sortable"><thead><tr><th>Player</th>${C.map(c => `<th${c === sort ? ' class="on" aria-sort="descending"' : ''}><button type="button" data-act="su-sort" data-v="${c}" title="${esc(K[c][1])}">${K[c][0]}</button></th>`).join('')}</tr></thead><tbody>${rows.map(([id, x], i) => this.tr([`<span class="rk">${i + 1}</span>${this.logo(s.st[id].t, 20)} ${this.pl(id)}`, ...C.map(c => (c === sort ? `<b>${root.NBAStats.show(c, x[c])}</b>` : root.NBAStats.show(c, x[c])))])).join('')}</tbody></table></div><p class="nba-note">Four ten-minute quarters. These numbers go away when the new season starts.</p>`;
    },
    slTable(s) {
      const list = Object.entries(s.table).sort((a, b) => b[1].w - a[1].w || b[1].pd - a[1].pd), ko = s.sched.filter(g => ['Quarterfinal', 'Semifinal', 'Championship'].includes(g.round));
      return `${ko.length ? `<section>${this.h2('The bracket')}<div class="bracket sl">${['Quarterfinal', 'Semifinal', 'Championship'].map(r => `<div><h3 class="nba-h3">${r}${r === 'Championship' ? '' : 's'}</h3>${ko.filter(g => g.round === r).map(g => { const x = s.res[g.id]; return `<div class="br-s">${[[g.h, x && x.hs, x && x.as], [g.a, x && x.as, x && x.hs]].map(([t, v, o]) => `<span class="${x ? (v > o ? 'win' : 'loss') : ''}">${this.logo(t, 22)}<b>${esc(S.info(t).short)}</b><u>${x ? v : ''}</u></span>`).join('')}</div>`; }).join('')}</div>`).join('')}</div></section>` : ''}<section>${this.h2('Las Vegas')}${this.table(['Team', 'W', 'L', 'Point diff'], list.map(([t, r], i) => this.tr([`<span class="rk">${i + 1}</span>${this.team1(t, 24)}`, r.w, r.l, r.pd > 0 ? `+${r.pd}` : String(r.pd).replace('-', '−')], i === 7 ? 'cut' : '')))}<p class="nba-note">The best eight after four games play for the title. Consolation games and the ones in Sacramento and Salt Lake City don’t count here.</p></section>`;
    },
    slRosters(s) {
      return `<div class="col-3 first">${S.ids().filter(t => s.squads[t]).map(t => `<section>${this.h2(`<span class="tl">${this.logo(t, 24)}<span>${esc(S.info(t).short)}</span></span>`)}<ul class="line-list">${s.squads[t].map(id => this.L.players[id]).filter(Boolean).map(p => `<li><span>${this.pl(p.id)}</span><small>${p.pos} · ${p.dr ? `No. ${p.dr[1]}, ${p.dr[0]}` : 'Undrafted'}</small></li>`).join('')}</ul></section>`).join('')}</div>`;
    }
  });
})(window);

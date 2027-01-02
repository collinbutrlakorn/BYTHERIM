// ============================================================
// The NBA RP's cutscenes: tip-off, All-Star voting, players of the month,
// All-Star weekend, the end of the season, awards, the playoff field, the
// championship and the two expansion teams.
//
// The season (nba-season.js) notes each moment as it happens; this turns
// one into scenes for Cutscene.play. Any of them can be watched again from
// the Awards page.
// ============================================================
(function (root) {
  const S = root.NBASeason, C = root.Cutscene, DAY = S.DAY;
  const esc = v => C.esc(v), f1 = v => (+v || 0).toFixed(1);
  const art = id => `../nbalogos/${encodeURIComponent(S.info(id).logo)}.png`;
  const num = n => n.toLocaleString('en-US'), ord = n => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
  const NEW = [{ id: 'LVS', name: 'Las Vegas Spades', short: 'Las Vegas', logo: '../nbalogos/Las%20Vegas%20Spades.png', color: '#141416' }, { id: 'SEA', name: 'Seattle SuperSonics', short: 'Seattle', logo: '../nbalogos/Seattle%20SuperSonics.png', color: '#00573c' }];

  const M = {
    UI: null,
    get L() { return this.UI.L; },
    on() { return !!C && C.enabled(); },
    wall() { return { wall: S.ids().map(art) }; },
    // Over the summer he may have left; the season's scenes keep his old team.
    p(id) { const p = this.L.players[id]; return p ? { ...p, t: this.UI.at(p) || p.t } : p; },
    city(t) { const c = S.info(t).city; return esc(c === 'LA' ? 'Los Angeles' : c); },
    color(t) { return S.info(t).color; },
    img(t, cls = 'cs-logo') { return `<img src="${art(t)}" alt="" class="${cls}">`; },
    row(t, name, meta, i, rank) { return `<div class="cs-row cs-item" style="--d:${i * 120}ms">${rank ? `<span class="cs-rank">${rank}</span>` : ''}${t ? this.img(t) : ''}<span class="cs-name">${esc(name)}</span><span class="cs-meta">${meta || ''}</span></div>`; },
    line(id) { const x = S.per(this.L, this.p(id)); return `${f1(x.pts)} pts, ${f1(x.reb)} reb, ${f1(x.ast)} ast`; },
    // Panels in team colors: [{ t | logo+color, kicker, name, meta }]
    panels(list) {
      return `<div class="cs-panels" style="--n:${list.length}">${list.map((x, k) => `<div class="cs-panel" style="--d:${120 + k * 150}ms;--cs-fill:${x.color || this.color(x.t)};--cs-ink:#fff"><img src="${x.logo || art(x.t)}" alt=""><div>${x.kicker ? `<span class="cs-card-kicker">${x.kicker}</span>` : ''}<b>${esc(x.name)}</b>${x.meta ? `<small>${x.meta}</small>` : ''}</div></div>`).join('')}</div>`;
    },
    // One player or team, filling the screen in the team's color.
    hero(t, x, more = {}) { return { ms: 3600, fill: this.color(t), ink: '#fff', bg: { wall: [art(t)], slow: 2 }, ...more, html: (more.confetti ? C.confetti(70) : '') + C.hero({ logo: art(t), ...x }) }; },
    player(id, kicker, sub, stats, more) { const p = this.p(id); return this.hero(p.t, { kicker, title: esc(p.n), sub: sub == null ? esc(S.info(p.t).name) : sub, stats }, more); },
    rec(t) { const r = this.L.teams[t].rec; return `${r.w}–${r.l}`; },

    // ---------- each moment ----------
    tipoff() {
      const L = this.L, past = L.seasons.filter(s => s.y !== L.label), champ = (past[past.length - 1] || {}).champ, label = L.label, out = [];
      let run = 0; for (let i = past.length - 1; i >= 0 && past[i].champ === champ; i--) run++;
      out.push({ ms: 2900, bg: this.wall(), html: C.titleCard('BYTHERIM NBA RP', `${label}<br>Season`, `${S.ids().length} teams. 82 games. One champion.`) });
      if (champ) out.push(this.hero(champ, { kicker: run > 1 ? `Champions ${run} years running` : 'The defending champions', title: esc(S.info(champ).nick), sub: this.city(champ), stats: [[L.teams[champ].last.join('–'), 'last season']] }));
      const fav = S.ids().sort((a, b) => L.teams[b].exp - L.teams[a].exp).slice(0, 5);
      out.push({ ms: 4200, bg: null, html: C.heading('The favorites') + this.panels(fav.map((t, i) => ({ t, kicker: `No. ${i + 1}`, name: S.info(t).short, meta: `${L.teams[t].last.join('–')} last season` }))) });
      const seen = new Set(), stars = Object.values(L.players).filter(p => p.t !== 'FA').sort((a, b) => b.r - a.r).filter(p => !seen.has(p.t) && seen.add(p.t)).slice(0, 6);
      out.push({ ms: 4200, bg: null, html: C.heading('Players to watch') + `<div class="cs-list">${stars.map((p, i) => { const h = (p.hist || [])[p.hist.length - 1]; return this.row(p.t, p.n, h ? `${f1(h.pts)} pts, ${f1(h.reb)} reb, ${f1(h.ast)} ast last season` : p.pos, i); }).join('')}</div>` });
      const rook = Object.values(L.players).filter(p => p.dr && p.dr[0] === L.season && p.t !== 'FA').sort((a, b) => a.dr[1] - b.dr[1]).slice(0, 5);
      if (rook.length) out.push({ ms: 4200, bg: null, html: C.heading('The rookies') + this.panels(rook.map(p => ({ t: p.t, kicker: `No. ${p.dr[1]} pick`, name: p.n, meta: `${p.pos} · ${esc(p.col || '')}` }))) });
      const g = L.sched.filter(x => x.d === L.sched[0].d);
      out.push({ ms: 0, bg: null, html: C.heading('Opening night') + `<div class="cs-games">${g.map((x, i) => `<div class="cs-item" style="--d:${i * 180}ms">${this.img(x.a, 'cs-logo mid')}<b>${esc(S.info(x.a).short)}</b><em>at</em><b>${esc(S.info(x.h).short)}</b>${this.img(x.h, 'cs-logo mid')}</div>`).join('')}</div>` });
      return { label: `${label} season`, scenes: out };
    },
    votes(m) {
      const L = this.L, v = L.votes[m.i], was = L.votes[m.i - 1], nth = ['First', 'Second', 'Third'][m.i], D = S.dates(L.season), top = Math.max(v.East[0][1], v.West[0][1]);
      const conf = c => ({ ms: 5600, bg: null, html: C.heading(`${c}ern Conference`) + `<div class="cs-votes">${v[c].slice(0, 10).map(([id, n], i) => {
        const p = this.p(id), old = was ? was[c].findIndex(x => x[0] === id) : i, mv = was ? (old < 0 ? 'new' : old - i) : 0;
        return `<div class="cs-item${i === 4 ? ' line' : ''}" style="--d:${(9 - i) * 130}ms"><span class="cs-rank">${i + 1}</span>${this.img(p.t)}<span class="cs-name">${esc(p.n)}</span><i><u style="--w:${(n / top * 100).toFixed(1)}%;background:${this.color(p.t)}"></u></i><b data-count="${n}" data-comma>${num(n)}</b><small class="${mv > 0 || mv === 'new' ? 'up' : mv < 0 ? 'down' : ''}">${mv === 'new' ? 'New' : mv > 0 ? `▲${mv}` : mv < 0 ? `▼${-mv}` : ''}</small></div>`; }).join('')}</div>` });
      const lead = v.East[0][1] > v.West[0][1] ? v.East[0] : v.West[0];
      return { label: 'All-Star voting', scenes: [{ ms: 2700, bg: this.wall(), html: C.titleCard(`${L.season + 1} All-Star voting`, `${nth}<br>returns`, m.i < 2 ? `The next count comes ${this.date(D.star - [38, 31][m.i] * DAY)}.` : `Starters are named ${this.date(D.star - 24 * DAY)}.`) }, conf('East'), conf('West'),
        this.player(lead[0], 'Leading all players', null, [[num(lead[1]), 'votes']])] };
    },
    month(m) {
      const x = this.L.months[m.i], one = (w, k) => this.player(w.id, `${w.c}ern Conference ${k}`, `${esc(S.info(this.p(w.id).t).name)} went ${w.w}–${w.l}`, [[f1(w.line[0]), 'points'], [f1(w.line[1]), 'rebounds'], [f1(w.line[2]), 'assists']]);
      return { label: x.name, scenes: [{ ms: 2400, bg: this.wall(), html: C.titleCard(x.name, 'Players of<br>the month') }, ...x.win.map(w => one(w, 'Player of the Month')), ...x.rook.map(w => one(w, 'Rookie of the Month'))] };
    },
    five(c, list) { return this.panels(list.map(id => ({ t: this.p(id).t, kicker: this.p(id).pos, name: this.p(id).n, meta: this.line(id) }))); },
    starters() {
      const L = this.L, st = L.star;
      return { label: 'All-Star starters', scenes: [{ ms: 2600, bg: this.wall(), html: C.titleCard(`${L.season + 1} All-Star Game`, 'Your<br>starters', 'Chosen by fans, players and media.') }, { ms: 5400, bg: null, html: C.heading('East starters') + this.five('East', st.east) }, { ms: 5400, bg: null, html: C.heading('West starters') + this.five('West', st.west) }] };
    },
    reserves() {
      const L = this.L, st = L.star, side = c => `<div><h3>${c}</h3>${st.res[c.toLowerCase()].map((id, i) => this.row(this.p(id).t, this.p(id).n, this.line(id), i)).join('')}</div>`, first = id => !((this.p(id).hon || []).some(h => h[0] === 'All-Star'));
      const fresh = [...st.east, ...st.west, ...st.res.east, ...st.res.west].filter(first);
      return { label: 'All-Star reserves', scenes: [{ ms: 2400, bg: this.wall(), html: C.titleCard(`${L.season + 1} All-Star Game`, 'The<br>reserves', 'Picked by the coaches.') }, { ms: 6400, bg: null, html: `<div class="cs-rosters">${side('East')}${side('West')}</div>` },
        fresh.length ? { ms: 4200, bg: null, html: C.heading('First-time All-Stars') + `<div class="cs-list${fresh.length > 6 ? ' two' : ''}">${fresh.slice(0, 12).map((id, i) => this.row(this.p(id).t, this.p(id).n, this.line(id), i)).join('')}</div>` } : null].filter(Boolean) };
    },
    saturday(m) {
      const L = this.L, c = L.star.sat, a = c.three.f[0], b = c.dunk[0];
      return { label: 'All-Star Saturday', scenes: [{ ms: 2600, bg: this.wall(), html: C.titleCard('The All-Star break', 'All-Star<br>Saturday', m.n ? `${m.n} games played, ${S.ids().length * 41 - m.n} to go.` : '') },
        { ms: 4400, bg: null, html: C.heading('3-Point Contest', 'The final round') + `<div class="cs-votes">${c.three.f.map((x, i) => `<div class="cs-item" style="--d:${(2 - i) * 500}ms"><span class="cs-rank">${i + 1}</span>${this.img(this.p(x.id).t)}<span class="cs-name">${esc(this.p(x.id).n)}</span><i><u style="--w:${x.s / 40 * 100}%;background:${this.color(this.p(x.id).t)}"></u></i><b data-count="${x.s}">${x.s}</b><small></small></div>`).join('')}</div>` },
        this.player(a.id, '3-Point Contest champion', null, [[a.s, 'in the final round']], { confetti: 1 }), this.player(b.id, 'Dunk Contest champion', null, [[b.s, 'points']], { confetti: 1 })] };
    },
    allstar() {
      const st = this.L.star, w = st.score[1] > st.score[0];
      return { label: 'All-Star Game', scenes: [{ ms: 3400, fill: w ? '#C8102E' : '#1D42BA', ink: '#fff', bg: this.wall(), html: C.titleCard('All-Star Game', `${w ? 'West' : 'East'} wins<br>${Math.max(...st.score)}–${Math.min(...st.score)}`) }, this.player(st.mvp, 'All-Star Game MVP', null, [[st.line[0], 'points'], [st.line[1], 'rebounds'], [st.line[2], 'assists']], { confetti: 1 })] };
    },
    end() {
      const L = this.L, A = L.awards, top = S.ids().sort((a, b) => L.teams[b].rec.w - L.teams[a].rec.w)[0], side = c => { const l = S.standings(L, c).slice(0, 10); return `<div><h3>${c}</h3>${l.map((t, i) => `${i === 6 ? '<p class="cs-cutline">Play-in</p>' : ''}${this.row(t, S.info(t).short, this.rec(t), i, i + 1)}`).join('')}</div>`; };
      const K = [['pts', 'Points'], ['reb', 'Rebounds'], ['ast', 'Assists'], ['stl', 'Steals'], ['blk', 'Blocks']].filter(([k]) => A.lead[k]);
      return { label: 'End of the regular season', scenes: [{ ms: 2800, bg: this.wall(), html: C.titleCard(L.label, 'The regular<br>season is over', `<span data-count="${S.ids().length * 41}">0</span> games. 20 teams still playing.`) }, this.hero(top, { kicker: 'Best record in the league', title: esc(S.info(top).nick), sub: this.city(top), stats: [[this.rec(top), 'record']] }),
        { ms: 7000, bg: null, html: `<div class="cs-rosters seeds">${side('East')}${side('West')}</div>` },
        { ms: 4600, bg: null, html: C.heading('League leaders') + this.panels(K.map(([k, n]) => ({ t: this.p(A.lead[k][0]).t, kicker: n, name: this.p(A.lead[k][0]).n, meta: `${f1(A.lead[k][1])} a game` }))) }] };
    },
    awards() {
      const L = this.L, A = L.awards, out = [{ ms: 2500, bg: this.wall(), html: C.titleCard(L.label, 'The<br>awards') }], x = id => S.per(L, this.p(id));
      const three = id => { const s = x(id); return [[f1(s.pts), 'points'], [f1(s.reb), 'rebounds'], [f1(s.ast), 'assists']]; };
      const h = id => (this.p(id).hist || []).filter(q => q.gp >= 20).pop();
      if (A.mip[0]) { const i = A.mip[0].id, o = h(i); out.push(this.player(i, 'Most Improved Player', null, o ? [[f1(o.pts), 'points last season'], [f1(x(i).pts), 'points this season']] : three(i))); }
      if (A.smoy[0]) out.push(this.player(A.smoy[0].id, 'Sixth Man of the Year', null, three(A.smoy[0].id)));
      const c = A.coy[0].id; out.push(this.hero(c, { kicker: 'Coach of the Year', title: esc(L.teams[c].coach), sub: esc(S.info(c).name), stats: [[this.rec(c), 'record']] }));
      if (A.roy[0]) out.push(this.player(A.roy[0].id, 'Rookie of the Year', null, three(A.roy[0].id)));
      const d = A.dpoy[0].id; out.push(this.player(d, 'Defensive Player of the Year', null, [[f1(x(d).blk), 'blocks'], [f1(x(d).stl), 'steals'], [f1(x(d).reb), 'rebounds']]));
      out.push({ ms: 5000, bg: null, html: C.heading('All-NBA First Team') + this.five('', A.nba[0]) });
      out.push({ ms: 4600, bg: null, html: C.heading('Most Valuable Player', 'The finalists') + `<div class="cs-list">${A.mvp.slice(0, 3).sort((a, b) => (this.p(a.id).n < this.p(b.id).n ? -1 : 1)).map((q, i) => this.row(this.p(q.id).t, this.p(q.id).n, this.line(q.id), i * 2)).join('')}</div>` });
      const m = A.mvp[0].id, had = ((this.p(m).hon || []).find(q => q[0] === 'Most Valuable Player') || [0, []])[1].length;
      out.push(this.player(m, 'Most Valuable Player', `${esc(S.info(this.p(m).t).name)}${had ? ` · his ${ord(had + 1)}` : ''}`, three(m), { confetti: 1, ms: 5000 }));
      return { label: `${L.label} awards`, scenes: out };
    },
    bracket() {
      const P = this.L.po, side = c => `<div><h3>${c}</h3>${P.series.filter(s => s.r === 0 && s.c === c).sort((a, b) => a.sh - b.sh).map((s, i) => `<div class="cs-duel cs-item" style="--d:${i * 220}ms"><span><em>${s.sh}</em>${this.img(s.hi)}<b>${esc(S.info(s.hi).short)}</b></span><span><em>${s.sl}</em>${this.img(s.lo)}<b>${esc(S.info(s.lo).short)}</b></span></div>`).join('')}</div>`;
      return { label: 'The playoffs', scenes: [{ ms: 2600, bg: this.wall(), html: C.titleCard(this.L.label, 'The playoffs', '16 teams. 16 wins to a title.') }, { ms: 6800, bg: null, html: `<div class="cs-rosters">${side('East')}${side('West')}</div>` }] };
    },
    road(t, n) { return this.L.po.series.filter(s => s.win === t && s.r < n).sort((a, b) => a.r - b.r).map((s, i) => { const o = s.win === s.hi ? s.lo : s.hi; return this.row(o, `Beat ${S.info(o).short}`, `${Math.max(...s.w)}–${Math.min(...s.w)} · ${S.ROUNDS[s.r]}`, i); }).join(''); },
    finals() {
      const P = this.L.po, f = P.series.find(s => s.r === 3), cf = P.series.filter(s => s.r === 2), side = t => `<div><h3>${this.img(t)}${esc(S.info(t).short)}</h3>${this.road(t, 3)}</div>`;
      return { label: 'NBA Finals', scenes: [{ ms: 4600, bg: null, html: C.heading('The NBA Finals') + this.panels([f.hi, f.lo].map(t => ({ t, kicker: `${S.info(t).conf}ern Conference champions`, name: S.info(t).name, meta: this.rec(t) }))) }, { ms: 5000, bg: null, html: `<div class="cs-rosters">${side(f.hi)}${side(f.lo)}</div>` },
        ...cf.filter(s => s.mvp).map(s => this.player(s.mvp.id, `${s.c} finals MVP`, null, [[s.mvp.line[0], 'points'], [s.mvp.line[1], 'rebounds'], [s.mvp.line[2], 'assists']]))] };
    },
    champion() {
      const L = this.L, P = L.po, f = P.series.find(s => s.r === 3), t = P.champ, o = t === f.hi ? f.lo : f.hi, n = L.seasons.filter(s => s.champ === t).length;
      let run = 0; for (let i = L.seasons.length - 1; i >= 0 && L.seasons[i].champ === t; i--) run++;
      return { label: 'NBA champions', theme: 'gold', scenes: [this.hero(t, { kicker: `${L.label} NBA champions`, title: esc(S.info(t).nick), sub: `${this.city(t)}${run > 1 ? ` · ${run} in a row` : n > 1 ? ` · ${n} titles since 2027` : ''}`, stats: [[`${Math.max(...f.w)}–${Math.min(...f.w)}`, `over ${esc(S.info(o).short)}`]] }, { confetti: 1, ms: 5600 }),
        { ms: 4800, fill: this.color(t), ink: '#fff', bg: null, html: C.confetti(30) + C.heading('The road to the title', `${this.rec(t)} in the regular season`) + `<div class="cs-list">${this.road(t, 4)}</div>` },
        f.mvp ? this.player(f.mvp.id, 'Finals MVP', null, [[f.mvp.line[0], 'points'], [f.mvp.line[1], 'rebounds'], [f.mvp.line[2], 'assists']], { confetti: 1, ms: 4600 }) : null].filter(Boolean) };
    },
    expansion() {
      const y = this.L.season + 1;
      return { label: 'Expansion', scenes: [{ ms: 2800, bg: { wall: NEW.map(t => t.logo).concat(S.ids().map(art)) }, html: C.titleCard(`${y}-${String(y + 1).slice(2)}`, 'The league<br>is growing', 'Two new teams tip off next season.') },
        ...NEW.slice().reverse().map(t => ({ ms: 3600, fill: t.color, ink: '#fff', bg: { wall: [t.logo], slow: 2 }, html: C.hero({ logo: t.logo, kicker: t.id === 'SEA' ? 'Back in the NBA' : 'New to the NBA', title: esc(t.name.replace(`${t.short} `, '')), sub: t.short }) })),
        { ms: 0, bg: null, html: C.heading('32 teams', 'Las Vegas and Seattle join the West. Minnesota moves to the East.') + this.panels([...NEW.map(t => ({ logo: t.logo, color: t.color, kicker: 'West', name: t.short })), { t: 'MIN', kicker: 'To the East', name: 'Minnesota' }]) }] };
    },
    // ---------- the summer ----------
    year() { return this.L.off.y; },
    open(title, sub) { return { ms: 2500, bg: this.wall(), html: C.titleCard(`${this.year()} offseason`, title, sub) }; },
    rows(list, two) { return `<div class="cs-list${two ? ' two' : ''}">${list.join('')}</div>`; },
    summer_retire() {
      const big = this.L.off.retired.filter(r => r.notable), count = (r, n) => { const h = (r.hon || []).find(x => x[0] === n); return h ? h[1].length : 0; };
      const stats = r => [['All-Star', 'All-Star'], ['NBA Champion', 'titles'], ['Most Valuable Player', 'MVPs']].map(([n, label]) => [count(r, n) + (n === 'NBA Champion' ? count(r, 'NBA champion') : 0), label]).filter(x => x[0]).map(([v, l]) => [v, v === 1 ? l.replace(/s$/, '') : l === 'All-Star' ? 'All-Star teams' : l]);
      const stars = big.filter(r => stats(r).length && S.info(r.t)).slice(0, 3);
      const rest = big.filter(r => !stars.includes(r)).slice(0, 12);
      return { label: 'Retirements', scenes: [this.open('Thank you', `${this.L.off.retired.length} players are calling it a career.`),
        ...stars.map(r => this.hero(r.t, { kicker: `Retiring after ${r.exp} seasons`, title: esc(r.n), sub: esc(S.info(r.t).name), stats: stats(r) })),
        rest.length ? { ms: 4600, bg: null, html: C.heading('Also retiring') + this.rows(rest.map((r, i) => this.row(S.info(r.t) ? r.t : null, r.n, `${r.exp} seasons`, i)), rest.length > 6) } : null].filter(Boolean) };
    },
    // Lottery night: the rest of the order, then one ball at a time to No. 1.
    lottery() {
      const L = this.L, lot = L.lot || (L.off || {}).lottery || (L.lastOff || {}).lottery, y = L.season + (L.lot || L.off ? 1 : 0);
      if (!lot || lot.held || !lot.field) return { label: 'The draft order', scenes: [{ ms: 0, bg: this.wall(), html: C.titleCard(`${y} NBA Draft`, 'The draft<br>order', 'Already settled in the Draft RP.') }] };
      const F = lot.field.slice().sort((a, b) => a.pick - b.pick), top = F.filter(f => f.pick <= 4 && !f.expansion), late = F.filter(f => !top.includes(f)).reverse(), size = lot.drawSize || 14;
      const own = f => (f.owner ? f.owner.id : f.id), via = f => (f.owner ? `from ${esc(S.info(f.id).short)}` : ''), note = f => (f.expansion ? 'Expansion team' : [`${f.wins}–${f.losses}`, f.odds ? `${f.odds}% for No. 1` : '', via(f)].filter(Boolean).join(' · '));
      const draw = f => `<div class="cs-draw">${C.machine([f.seed || f.pick], size)}<div class="cs-draw-result"><div class="cs-draw-wait">${f.pick === 1 ? 'The No. 1 pick' : `The No. ${f.pick} pick`}<small>goes to…</small></div><div class="cs-pick"><div class="cs-pick-no">No. ${f.pick}</div><div class="cs-pick-team">${this.img(own(f))}${esc(S.info(own(f)).name)}</div><div class="cs-pick-meta">${note(f)}</div></div></div></div>`;
      const one = top.find(f => f.pick === 1), bg = { photo: 'lottery', pos: '68% center' };
      return { label: 'Draft lottery', theme: 'draft', scenes: [{ ms: 2800, bg, html: C.titleCard(`${y} NBA Draft`, 'Draft<br>Lottery', `${size} teams. Three, two or one ball each.`) },
        { ms: 6400, bg, html: C.heading('The rest of the lottery') + `<div class="cs-list two">${late.map((f, i) => `<div class="cs-row cs-item" style="--d:${i * 170}ms"><span class="cs-rank">${f.pick}</span>${this.img(own(f))}<span class="cs-name">${esc(S.info(own(f)).name)}</span><span class="cs-meta">${f.expansion ? 'Expansion' : via(f) || `${f.wins}–${f.losses}`}</span></div>`).join('')}</div>` },
        ...top.filter(f => f.pick > 1).reverse().map(f => ({ ms: 4600, bg, html: draw(f) })), one ? { ms: 5600, bg, html: draw(one) } : null,
        one ? this.hero(own(one), { kicker: `The ${y} No. 1 pick`, title: esc(S.info(own(one)).nick), sub: this.city(own(one)), stats: [[`${one.odds}%`, 'chance going in']] }, { confetti: 1, ms: 4600 }) : null].filter(Boolean) };
    },
    summer_lottery() { return this.lottery(); },
    summer_expansion() {
      const L = this.L, side = t => ({ ms: 5600, fill: S.info(t).color, ink: '#fff', bg: null, html: C.heading(`${S.info(t).name}`, `Coached by ${esc(L.teams[t].coach)}`) + this.rows(L.off.expansion.filter(x => x.t === t && L.players[x.id]).sort((a, b) => L.players[b.id].r - L.players[a.id].r).slice(0, 6).map((x, i) => this.row(x.from, L.players[x.id].n, `from ${esc(S.info(x.from).short)}`, i))) });
      return { label: 'Expansion draft', scenes: [this.open('The expansion<br>draft', 'Seattle and Las Vegas build their first rosters.'), side('SEA'), side('LVS')] };
    },
    summer_draft() {
      const L = this.L, d = L.off.draft.filter(x => L.players[x.id]), one = d[0], p = L.players[one.id];
      return { label: `${this.year()} NBA Draft`, scenes: [this.open('Draft<br>night'),
        this.hero(one.t, { kicker: `No. 1 pick · ${esc(S.info(one.t).name)}`, title: esc(p.n), sub: [p.pos, p.ht, p.col].filter(Boolean).map(esc).join(' · ') }, { confetti: 1, ms: 5000 }),
        { ms: 5200, bg: null, html: C.heading('The top five') + this.panels(d.slice(1, 5).map(x => ({ t: x.t, kicker: `No. ${x.pick} pick`, name: L.players[x.id].n, meta: [L.players[x.id].pos, L.players[x.id].col].filter(Boolean).map(esc).join(' · ') }))) },
        { ms: 6200, bg: null, html: C.heading('The rest of the lottery') + this.rows(d.slice(5, 16).map((x, i) => this.row(x.t, L.players[x.id].n, esc(L.players[x.id].col || ''), i, x.pick)), true) }] };
    },
    summer_freeagency() {
      const L = this.L, l = L.off.moves.filter(m => (m.type === 'signed' || m.type === 're-signed') && m.how !== 'camp' && L.players[m.id]).sort((a, b) => L.players[b.id].r - L.players[a.id].r);
      const moved = l.filter(m => m.type === 'signed' && m.from), stayed = l.filter(m => m.type === 're-signed').slice(0, 10), deal = m => `${m.years} yr, $${Math.round(m.pay * m.years * (1 + 0.025 * (m.years - 1)))}M`;
      return { label: 'Free agency', scenes: [this.open('Free<br>agency', 'The phones are ringing.'),
        ...moved.slice(0, 3).map(m => this.hero(m.t, { kicker: `Signs with ${esc(S.info(m.t).name)}`, title: esc(L.players[m.id].n), sub: `Formerly of ${esc(S.info(m.from).short)}`, stats: [[m.years, m.years > 1 ? 'years' : 'year'], [`$${Math.round(m.pay)}M`, 'a year']] }, { ms: 3400 })),
        moved.length > 3 ? { ms: 5200, bg: null, html: C.heading('Also on the move') + this.rows(moved.slice(3, 13).map((m, i) => this.row(m.t, L.players[m.id].n, deal(m), i)), true) } : null,
        stayed.length ? { ms: 5200, bg: null, html: C.heading('Staying put') + this.rows(stayed.map((m, i) => this.row(m.t, L.players[m.id].n, deal(m), i)), true) } : null].filter(Boolean) };
    },
    summer_trades() {
      const L = this.L, all = (L.trades || []).filter(t => t.d === L.date).sort((a, b) => (b.big ? 1 : 0) - (a.big ? 1 : 0));
      const one = t => ({ ms: 5000, bg: null, html: C.heading('Trade', t.big ? 'A blockbuster' : '') + this.panels(t.legs.map(l => { const names = l.ids.map(id => (L.players[id] || {}).n).filter(Boolean).concat(t.picks && t.picks.to === l.to ? [`${t.picks.picks.length} first${t.picks.picks.length > 1 ? 's' : ''}`] : []); return { t: l.to, kicker: `${esc(S.info(l.to).short)} get`, name: names[0] || 'Picks', meta: names.slice(1).map(esc).join(', ') }; })) });
      return { label: 'Summer trades', scenes: [this.open('Trade<br>season', `${all.length} deal${all.length === 1 ? '' : 's'} done.`), ...all.slice(0, 3).map(one)] };
    },
    summer_options() { return { label: 'Options', scenes: [] }; },
    summer_open() {
      const L = this.L, s = L.off.summer, kids = Object.values(L.players).filter(p => p.dr && p.dr[0] === this.year() && S.info(p.t)).sort((a, b) => a.dr[1] - b.dr[1]).slice(0, 5), g = s.sched.filter(x => x.ev !== 'lv').slice(0, 4);
      return { label: 'Summer League', scenes: [{ ms: 2800, bg: this.wall(), html: C.titleCard(`${this.year()}`, 'Summer<br>League', `${s.sched.length} games and counting. Sacramento, Salt Lake City, Las Vegas.`) },
        kids.length ? { ms: 4600, bg: null, html: C.heading('First look') + this.panels(kids.map(p => ({ t: p.t, kicker: `No. ${p.dr[1]} pick`, name: p.n, meta: `${p.pos} · ${esc(p.col || '')}` }))) } : null,
        { ms: 0, bg: null, html: C.heading('Opening week') + `<div class="cs-games">${g.map((x, i) => `<div class="cs-item" style="--d:${i * 180}ms">${this.img(x.a, 'cs-logo mid')}<b>${esc(S.info(x.a).short)}</b><em>at</em><b>${esc(S.info(x.h).short)}</b>${this.img(x.h, 'cs-logo mid')}</div>`).join('')}</div>` }].filter(Boolean) };
    },
    summer_summer() {
      const L = this.L, s = (L.off || L.lastOff).summer, f = s.sched.find(g => g.round === 'Championship'), r = f && s.res[f.id], x = s.leaders.find(q => q.id === s.mvp), m = L.players[s.mvp], w = s.champ, o = f && (w === f.h ? f.a : f.h);
      return { label: 'Summer League', scenes: [this.hero(w, { kicker: 'Summer League champions', title: esc(S.info(w).nick), sub: this.city(w), stats: r ? [[`${Math.max(r.hs, r.as)}–${Math.min(r.hs, r.as)}`, `over ${esc(S.info(o).short)}`]] : null }, { confetti: 1, ms: 4600 }),
        m && x ? this.hero(x.t, { kicker: 'Summer League MVP', title: esc(m.n), sub: esc(S.info(x.t).name), stats: [[f1(x.pts), 'points'], [f1(x.reb), 'rebounds'], [f1(x.ast), 'assists']] }) : null,
        { ms: 5200, bg: null, html: C.heading('The best of July') + this.rows(s.leaders.filter(q => L.players[q.id]).slice(0, 8).map((q, i) => this.row(q.t, L.players[q.id].n, `${f1(q.pts)} pts, ${f1(q.reb)} reb, ${f1(q.ast)} ast`, i, i + 1))) }].filter(Boolean) };
    },
    date(t) { const d = new Date(t); return `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][d.getUTCMonth()]} ${d.getUTCDate()}`; },

    // ---------- playing them ----------
    TITLES: { tipoff: 'Season opener', starters: 'All-Star starters', reserves: 'All-Star reserves', saturday: 'All-Star Saturday', allstar: 'All-Star Game', end: 'End of the regular season', awards: 'The awards', bracket: 'The playoff field', finals: 'The NBA Finals', champion: 'The championship', expansion: 'Seattle and Las Vegas', lottery: 'The draft lottery' },
    title(m) { return m.k === 'votes' ? `All-Star voting, ${['first', 'second', 'third'][m.i]} returns` : m.k === 'month' ? `Players of the month, ${this.L.months[m.i].name}` : this.TITLES[m.k]; },
    NEXT: { lottery: ['See the order', '#/playoffs/lottery'], summer_lottery: ['See the order', '#/playoffs/lottery'], votes: ['See the full count', '#/awards/voting'], month: ['See all awards', '#/awards'], starters: ['See the teams', '#/awards'], reserves: ['See the teams', '#/awards'], end: ['See the standings', '#/race/standings'], awards: ['See all awards', '#/awards'], bracket: ['See the bracket', '#/playoffs'], finals: ['See the bracket', '#/playoffs'], champion: ['See the series', '#/playoffs'], allstar: ['Box score', null] },
    // Plays moments one after another; `after` runs once they're all closed.
    play(list, after) {
      const m = list[0];
      if (!m) { if (after) after(); return; }
      let x; try { x = this[m.k](m); } catch (e) { console.warn('Cutscene:', m.k, e); return this.play(list.slice(1), after); }
      const rest = list.slice(1), nx = this.NEXT[m.k], go = nx && (nx[1] || `#/game/${this.L.season}-star`);
      const actions = rest.length ? [{ label: `Next: ${this.title(rest[0])}`, primary: true, run: () => this.play(rest, after) }, { label: 'Close' }] : [{ label: 'Continue', primary: true, run: after || null }].concat(nx ? [{ label: nx[0], run: () => this.UI.go(go) }] : []);
      C.play({ id: 'nbaShow', theme: x.theme || 'nba', label: x.label, scenes: x.scenes, actions });
    },
    opener(run) {
      const x = this.tipoff();
      C.play({ id: 'nbaShow', theme: 'nba', label: x.label, scenes: x.scenes, actions: [{ label: 'Play opening night', primary: true, run }, { label: 'Not yet' }] });
    },
    // After simming: everything from a single day, or the last and biggest
    // of a longer skip, so a jump to June isn't a dozen scenes.
    after(list, skipped, t) {
      if (!this.on() || !list.length) return;
      let show = list;
      if (skipped) {
        show = list.filter(m => m.d >= t - 2 * DAY);
        if (list.some(m => m.k === 'champion')) show = list.filter(m => m.k === 'champion' || m.k === 'expansion');
        else if (list.some(m => m.k === 'lottery')) show = list.filter(m => m.k === 'lottery');
        else if (!show.length) show = list.filter(m => m.k === 'awards' || m.k === 'end').slice(0, 2);
      }
      if (show.length) this.play(show);
    }
  };
  root.NBAMoments = M;
})(window);

// ============================================================
// The transfer portal, laid out: every move with the player's line and what
// it cost him, and every school's offseason (who came in, who left and the
// freshmen arriving). Shared by the NCAA RP's offseason and the Recruiting
// page's Portal tab, so both read the same.
//
//   PortalBoard.show(el, data, cfg)
//     data: { moves, recruits, flips }
//       move:    { id, name, pos, class, ht, rating, ppg, rpg, apg, bpm, from, to, reason, nil, juco, sits, fifth, scheduled }
//       recruit: { name, school, pos, rank, stars, rating (college scale), shown }
//     cfg: { logo(school) -> img html, open(name, id) -> onclick js or '', season(move), badges, face(move), key }
// ============================================================
(function (root) {
  const PAGE = 60;
  const esc = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const num = v => { const n = parseFloat(v); return isNaN(n) ? null : n; };
  const TC = () => root.TransferCore;
  const hosts = {};

  function show(el, data, cfg = {}) {
    if (!el) return;
    const key = cfg.key || el.id;
    const h = hosts[key] = Object.assign({ view: 'schools', sort: {}, open: null, shown: PAGE, q: '', kind: 'ALL' }, hosts[key], { el, data, cfg, key });
    if (cfg.view) h.view = cfg.view;
    draw(h);
  }

  // ---------- schools ----------
  function schoolRows(data) {
    const by = new Map();
    const at = s => { if (!by.has(s)) by.set(s, { school: s, ins: [], outs: [], recruits: [] }); return by.get(s); };
    data.moves.forEach(m => { at(m.to).ins.push(m); if (!m.juco) at(m.from).outs.push(m); });
    (data.recruits || []).forEach(r => at(r.school).recruits.push(r));
    const rows = [...by.values()].filter(x => x.ins.length || x.outs.length);
    rows.forEach(x => {
      x.ins.sort((a, b) => (b.rating || 0) - (a.rating || 0));
      x.outs.sort((a, b) => (b.rating || 0) - (a.rating || 0));
      x.recruits.sort((a, b) => (a.rank || 999) - (b.rank || 999) || (b.rating || 0) - (a.rating || 0));
      x.in = x.ins.length; x.out = x.outs.length; x.rec = x.recruits.length;
      x.net = x.in + x.rec - x.out;
      const rated = x.ins.filter(m => m.rating);
      x.avg = rated.length ? rated.reduce((n, m) => n + m.rating, 0) / rated.length : null;
      x.haul = TC().haul(x.ins, x.recruits, x.outs);
      x.best = x.recruits.length ? x.recruits[0].rank || null : null;
    });
    rows.slice().sort((a, b) => b.haul - a.haul).forEach((x, i) => { x.place = i + 1; });
    return rows;
  }
  const SCHOOL_COLS = [
    ['place', '#', 1, 'Offseason rank: everyone added, less part of what left'], ['school', 'School', 1], ['in', 'In', -1, 'Transfers in'], ['avg', 'Avg', -1, 'Average rating of the transfers coming in'],
    ['out', 'Out', -1, 'Transfers out'], ['rec', 'Recruits', -1, 'Freshmen signed'], ['best', 'Top', 1, 'Best recruit by national rank'], ['net', 'Net', -1, 'Players in, less transfers out']
  ];
  const PLAYER_COLS = [
    ['name', 'Player', 1], ['rating', 'OVR', -1], ['ppg', 'PPG', -1], ['rpg', 'RPG', -1], ['apg', 'APG', -1], ['bpm', 'BPM', -1], ['from', 'From', 1], ['to', 'To', 1], ['why', 'Status', 1]
  ];
  function sorted(rows, cols, sort, first) {
    const col = cols.find(c => c[0] === sort.by) || cols.find(c => c[0] === first), dir = sort.dir || col[2], k = col[0];
    const val = x => (k === 'why' ? x.reason : x[k]);
    return rows.slice().sort((a, b) => {
      const x = val(a), y = val(b), text = k === 'name' || k === 'school' || k === 'from' || k === 'to' || k === 'why';
      if (text) return dir * String(x || '').localeCompare(String(y || ''));
      const m = num(x), n = num(y);
      if (m == null || n == null) return (m == null) - (n == null);
      return dir * (m - n) || (b.rating || b.haul || 0) - (a.rating || a.haul || 0);
    });
  }
  const head = (h, cols, first) => `<tr>${cols.map(([k, label, dir, tip]) => {
    const on = (h.sort.by || first) === k, d = on ? h.sort.dir || dir : 0;
    return `<th class="pb-${k}${on ? ' on' : ''}" aria-sort="${on ? (d > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" onclick="PortalBoard.sort('${h.key}','${k}')"${tip ? ` title="${tip}"` : ''}>${label}${on ? (d > 0 ? ' ▴' : ' ▾') : ''}</button></th>`;
  }).join('')}</tr>`;

  const link = (h, name, id) => {
    const js = h.cfg.open ? h.cfg.open(name, id) : '';
    return js ? `<a class="pb-link" onclick="event.stopPropagation(); ${esc(js)}">${esc(name)}</a>` : esc(name);
  };
  const tags = m => [m.juco ? 'JUCO' : '', m.sits ? 'Sits out a year' : '', m.fifth ? 'Fifth season' : ''].filter(Boolean);
  const line = m => [m.ppg != null && m.ppg !== '' ? `${m.ppg} ppg` : '', num(m.rpg) ? `${m.rpg} rpg` : '', num(m.apg) ? `${m.apg} apg` : ''].filter(Boolean).join(' · ');

  function schoolsHTML(h) {
    const q = h.q.trim().toLowerCase();
    const rows = sorted(schoolRows(h.data).filter(x => !q || x.school.toLowerCase().includes(q) || x.ins.concat(x.outs, x.recruits).some(p => p.name.toLowerCase().includes(q))), SCHOOL_COLS, h.sort, 'place');
    if (!rows.length) return `<p class="portal-empty">No school matches that search.</p>`;
    const fmt = v => (v == null ? '—' : v);
    const list = (title, items, row) => `<div><h4>${title} <small>${items.length}</small></h4>${items.length ? `<ul>${items.map(row).join('')}</ul>` : '<p>None</p>'}</div>`;
    return `<div class="pb-scroll"><table class="pb-table pb-schools"><thead>${head(h, SCHOOL_COLS, 'place')}</thead><tbody>${rows.slice(0, h.shown).map(x => {
      const on = h.open === x.school;
      return `<tr class="pb-row${on ? ' open' : ''}" onclick="PortalBoard.toggle('${h.key}', this.dataset.s)" data-s="${esc(x.school)}">
        <td class="pb-place">${x.place}</td><td class="pb-school">${h.cfg.logo(x.school)}<b>${esc(x.school)}</b><i>${on ? '−' : '+'}</i></td>
        <td>${x.in}</td><td>${x.avg ? Math.round(x.avg) : '—'}</td><td>${x.out}</td><td>${x.rec}</td><td>${x.best ? '#' + x.best : '—'}</td><td class="${x.net > 0 ? 'up' : x.net < 0 ? 'down' : ''}">${x.net > 0 ? '+' : ''}${fmt(x.net)}</td></tr>${on ? `
        <tr class="pb-detail"><td colspan="${SCHOOL_COLS.length}"><div>
          ${list('Coming in', x.ins, m => `<li><b>${m.rating ? Math.round(m.rating) : '—'}</b><span>${link(h, m.name, m.id)} <em>${esc(m.pos || '')} ${esc(m.class || '')}</em><small>from ${esc(m.from)}${line(m) ? ' · ' + line(m) : ''}${tags(m).length ? ' · ' + tags(m).join(', ') : ''}</small></span></li>`)}
          ${list('Freshmen', x.recruits, r => `<li><b>${r.rank ? '#' + r.rank : '—'}</b><span>${link(h, r.name, r.id)} <em>${esc(r.pos || '')}</em><small>${'★'.repeat(r.stars || 0) || 'Unranked'}${r.shown ? ` · ${r.shown}` : ''}</small></span></li>`)}
          ${list('Leaving', x.outs, m => `<li><b>${m.rating ? Math.round(m.rating) : '—'}</b><span>${link(h, m.name, m.id)} <em>${esc(m.pos || '')} ${esc(m.class || '')}</em><small>to ${esc(m.to)} · ${esc(m.reason || '')}</small></span></li>`)}
        </div></td></tr>` : ''}`;
    }).join('')}</tbody></table></div>${more(h, rows.length)}`;
  }

  // ---------- players ----------
  const KINDS = [['ALL', 'All moves', () => true], ['FIRST', 'First transfer', m => !m.juco && (m.move || 1) === 1], ['SITS', 'Sitting out', m => m.sits], ['FIFTH', 'Fifth season', m => m.fifth], ['NIL', 'NIL moves', m => /NIL/.test(m.reason || '')], ['JUCO', 'Junior college', m => m.juco]];
  function playersHTML(h) {
    const q = h.q.trim().toLowerCase(), kind = (KINDS.find(k => k[0] === h.kind) || KINDS[0])[2];
    const rows = sorted(h.data.moves.filter(m => kind(m) && (!q || `${m.name} ${m.from} ${m.to}`.toLowerCase().includes(q))), PLAYER_COLS, h.sort, 'rating');
    if (!rows.length) return `<p class="portal-empty">No transfers match these filters.</p>`;
    const sc = (s, cls) => `<span class="portal-school ${cls}">${h.cfg.logo(s)}<span>${esc(s)}</span></span>`;
    const n = v => (num(v) == null ? '—' : esc(v));
    return `<div class="pb-scroll"><table class="pb-table pb-players"><thead>${head(h, PLAYER_COLS, 'rating')}</thead><tbody>${rows.slice(0, h.shown).map(m => `<tr class="portal-row">
      <td class="pb-name">${h.cfg.face ? h.cfg.face(m) : ''}<span>${link(h, m.name, m.id)}<small>${[m.pos, m.class, m.ht].filter(Boolean).map(esc).join(' · ')}</small></span></td>
      <td><b>${m.rating ? Math.round(m.rating) : '—'}</b></td><td>${n(m.ppg)}</td><td>${n(m.rpg)}</td><td>${n(m.apg)}</td><td>${n(m.bpm)}</td>
      <td class="pb-t">${m.juco ? `<span class="portal-school from"><span>${esc(m.from)}</span></span>` : sc(m.from, 'from')}</td><td class="pb-t">${sc(m.to, 'to')}</td>
      <td class="pb-t pb-why">${h.cfg.badges ? h.cfg.badges(m) : ''}${esc(m.reason || '')}${tags(m).filter(t => t !== 'JUCO').map(t => `<small class="${t === 'Sits out a year' ? 'warn' : ''}">${t}</small>`).join('')}${m.nil && /NIL/.test(m.reason || '') ? `<small>${esc(m.nil)} value</small>` : ''}</td></tr>`).join('')}</tbody></table></div>${more(h, rows.length)}`;
  }
  const more = (h, n) => (n > h.shown ? `<button type="button" class="pb-more" onclick="PortalBoard.more('${h.key}')">Show more (${n - h.shown} left)</button>` : '');

  // Recruits who changed their minds when a transfer took their spot.
  function flipsHTML(h) {
    return `<ul class="pb-flips">${h.data.flips.map(f => `<li><b>${f.rank ? '#' + f.rank : 'NR'}</b><span>${link(h, f.name, f.id)} <em>${esc(f.pos || '')}</em><small>Backed out after ${esc(f.behind)} transferred in</small></span>
      <span class="pb-swap">${h.cfg.logo(f.from)}<i>→</i>${h.cfg.logo(f.to)}<small>${esc(f.from)} to ${esc(f.to)}</small></span></li>`).join('')}</ul>`;
  }

  function draw(h) {
    const D = h.data, c = fn => D.moves.filter(fn).length;
    const facts = [[c(m => !m.juco), 'transfers'], [c(m => m.juco), 'from junior college'], [c(m => m.fifth), 'using a fifth season'], [c(m => m.sits), 'sitting out a year'], [(D.flips || []).length, 'recruits flipped']].filter(x => x[0]);
    const views = [['schools', 'Schools'], ['players', 'Players']].concat((D.flips || []).length ? [['flips', 'Recruit flips']] : []);
    if (!views.some(v => v[0] === h.view)) h.view = 'schools';
    const body = h.view === 'players' ? playersHTML(h) : h.view === 'flips' ? flipsHTML(h) : schoolsHTML(h);
    h.el.innerHTML = `<div class="pb">
      ${h.cfg.bare ? '' : `<p class="pb-facts">${facts.map(([n, t]) => `<span><b>${n}</b> ${t}</span>`).join('')}</p>`}
      <div class="pb-bar"><div class="pb-tabs" role="tablist">${views.map(([k, l]) => `<button type="button" role="tab" aria-selected="${h.view === k}" class="${h.view === k ? 'on' : ''}" onclick="PortalBoard.view('${h.key}','${k}')">${l}</button>`).join('')}</div>
        ${h.view === 'players' ? `<select aria-label="Kind of move" onchange="PortalBoard.kind('${h.key}', this.value)">${KINDS.map(([k, l]) => `<option value="${k}"${h.kind === k ? ' selected' : ''}>${l}</option>`).join('')}</select>` : ''}
        ${h.cfg.bare || h.view === 'flips' ? '' : `<input type="search" placeholder="Search a player or school" aria-label="Search a player or school" value="${esc(h.q)}" oninput="PortalBoard.search('${h.key}', this.value)">`}</div>
      <div class="pb-body">${body}</div></div>`;
  }
  const redrawBody = h => { const b = h.el.querySelector('.pb-body'); if (b) b.innerHTML = h.view === 'players' ? playersHTML(h) : schoolsHTML(h); };
  const on = fn => (key, ...a) => { const h = hosts[key]; if (h) fn(h, ...a); };

  const api = {
    show, schoolRows, hosts,
    view: on((h, v) => { h.view = v; h.sort = {}; h.shown = PAGE; draw(h); if (h.cfg.onView) h.cfg.onView(v); }),
    sort: on((h, k) => {
      const cols = h.view === 'players' ? PLAYER_COLS : SCHOOL_COLS, col = cols.find(c => c[0] === k), was = h.sort.by || (h.view === 'players' ? 'rating' : 'place');
      h.sort = { by: k, dir: was === k ? -(h.sort.dir || col[2]) : col[2] };
      redrawBody(h);
    }),
    toggle: on((h, s) => { h.open = h.open === s ? null : s; redrawBody(h); }),
    search: on((h, q) => { h.q = q; h.shown = PAGE; redrawBody(h); }),
    kind: on((h, k) => { h.kind = k; h.shown = PAGE; redrawBody(h); }),
    more: on(h => { h.shown += PAGE * 4; redrawBody(h); })
  };
  root.PortalBoard = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

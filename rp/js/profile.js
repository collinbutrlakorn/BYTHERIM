// ============================================================
// The player page, shared by the NCAA RP and the Draft RP so a player
// reads the same wherever he's opened: who he is, his awards, and tabs
// for the season, the game log, the draft and high school.
//
// render() takes a plain description of the player and returns HTML.
// Every tab is in the page at once; choosing one only shows it.
// ============================================================

const RPProfile = (() => {
  const esc = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const has = v => v !== undefined && v !== null && v !== '';
  const num = v => { const n = parseFloat(String(v == null ? '' : v).replace('%', '')); return isNaN(n) ? null : n; };
  const seasonLabel = y => `${y}-${String(Number(y) + 1).slice(2)}`;

  const COLS = {
    box: [['gp', 'GP'], ['gs', 'GS'], ['mpg', 'MPG'], ['ppg', 'PPG'], ['oreb', 'OREB'], ['dreb', 'DREB'], ['rpg', 'RPG'],
      ['apg', 'APG'], ['stl', 'SPG'], ['blk', 'BPG'], ['tov', 'TOV'], ['pf', 'PF'], ['fgm', 'FGM'], ['fga', 'FGA'],
      ['fgPct', 'FG%'], ['twoPm', '2P'], ['twoPa', '2PA'], ['twoPPct', '2P%'], ['threePm', '3PM'], ['threePa', '3PA'],
      ['threePPct', '3P%'], ['ftm', 'FTM'], ['fta', 'FTA'], ['ftPct', 'FT%']],
    adv: [['bpm', 'BPM'], ['obpm', 'OBPM'], ['dbpm', 'DBPM'], ['tsPct', 'TS%'], ['eFgPct', 'eFG%'], ['rTsPct', 'rTS%'],
      ['orebPct', 'OREB%'], ['drebPct', 'DREB%'], ['trbPct', 'TRB%'], ['astPct', 'AST%'], ['tovPct', 'TOV%'],
      ['blkPct', 'BLK%'], ['usg', 'USG%'], ['ftr', 'FTr'], ['threePar', '3PAr'], ['ortg', 'ORtg'], ['drtg', 'DRtg'], ['netRtg', 'Net']],
    p40: [['p40pts', 'PTS'], ['p40oreb', 'OREB'], ['p40dreb', 'DREB'], ['p40reb', 'REB'], ['p40ast', 'AST'],
      ['p40stl', 'STL'], ['p40blk', 'BLK'], ['p40tov', 'TOV'], ['p40pf', 'PF'], ['p40fga', 'FGA'],
      ['p40threePa', '3PA'], ['p40fta', 'FTA']],
    shoot: [['rimFg', 'Rim'], ['rimPct', 'Rim%'], ['rimRate', 'Rim rate'], ['dunkFg', 'Dunks'], ['dunkPct', 'Dunk%'],
      ['midFg', 'Mid'], ['midPct', 'Mid%'], ['midRate', 'Mid rate'], ['threeFg', '3P'], ['threePPct', '3P%'], ['threePar', '3PAr'],
      ['ftPct', 'FT%'], ['tsPct', 'TS%']]
  };
  const SEGS = [['box', 'Per game'], ['adv', 'Advanced'], ['p40', 'Per 40'], ['shoot', 'Shooting']];
  const TABS = [['overview', 'Overview'], ['log', 'Game log'], ['draft', 'Draft'], ['hs', 'High school']];

  // ---------- career line ----------

  // Writes a number the way the season lines write that stat.
  function like(sample, x) {
    if (x == null || !isFinite(x)) return '—';
    const s = String(sample == null ? '' : sample);
    if (/%$/.test(s)) return `${x.toFixed(1)}%`;
    if (/^-?\.\d{3}$/.test(s) || /^1\.000$/.test(s)) return x.toFixed(3).replace(/^(-?)0\./, '$1.');
    return x.toFixed(1);
  }
  const RATIOS = { fgPct: ['fgm', 'fga'], twoPPct: ['twoPm', 'twoPa'], threePPct: ['threePm', 'threePa'], ftPct: ['ftm', 'fta'] };
  const SPLITS = ['rimFg', 'dunkFg', 'midFg', 'threeFg'];
  const split = v => { const m = String(v || '').match(/^(\d+)-(\d+)$/); return m ? [Number(m[1]), Number(m[2])] : null; };

  // Every season together: totals added, rates weighted by games (box) or
  // minutes (the rest).
  function career(rows, mode) {
    const lines = rows.map(r => r.stats || {}).filter(st => num(st.gp) > 0);
    if (lines.length < 2) return null;
    const games = st => num(st.gp) || 0;
    const mins = st => games(st) * (num(st.mpg) || 0);
    const weigh = (key, w) => {
      let total = 0, weight = 0;
      lines.forEach(st => { const x = num(st[key]); if (x != null) { total += x * w(st); weight += w(st); } });
      return weight ? total / weight : null;
    };
    const sample = key => { const st = lines.slice().reverse().find(l => has(l[key])); return st ? st[key] : ''; };
    const made = key => lines.reduce((n, st) => { const x = split(st[key]); return x ? [n[0] + x[0], n[1] + x[1]] : n; }, [0, 0]);
    const fga = lines.reduce((n, st) => n + (num(st.fga) || 0) * games(st), 0);
    const out = {};
    COLS[mode].forEach(([key]) => {
      if (key === 'gp' || key === 'gs') { out[key] = String(lines.reduce((n, st) => n + (num(st[key]) || 0), 0)); return; }
      if (RATIOS[key]) {
        const [m, a] = RATIOS[key];
        const tm = lines.reduce((n, st) => n + (num(st[m]) || 0) * games(st), 0), ta = lines.reduce((n, st) => n + (num(st[a]) || 0) * games(st), 0);
        out[key] = like(sample(key), ta ? tm / ta : null);
        return;
      }
      if (SPLITS.includes(key)) { const [m, a] = made(key); out[key] = a ? `${m}-${a}` : '—'; return; }
      if (key === 'rimPct' || key === 'dunkPct' || key === 'midPct') {
        const [m, a] = made(key.replace('Pct', 'Fg'));
        out[key] = like(sample(key), a ? m / a : null);
        return;
      }
      if (key === 'rimRate' || key === 'midRate') { out[key] = like(sample(key), fga ? made(key.replace('Rate', 'Fg'))[1] / fga : null); return; }
      out[key] = like(sample(key), weigh(key, mode === 'box' ? games : mins));
    });
    return out;
  }

  // ---------- pieces ----------

  const mark = (v, m) => (m && typeof LeadersCore !== 'undefined' ? LeadersCore.mark(v, m) : v);

  function seasonTable(d, mode) {
    const cols = COLS[mode];
    const cell = (st, key) => (has(st[key]) ? st[key] : '—');
    const school = r => {
      const name = esc(r.school || '—');
      const click = d.seasonClick ? d.seasonClick(r) : null;
      return click ? `<span class="clickable-school" onclick="${click}">${name}</span>` : name;
    };
    const rows = d.seasons.map(r => `<tr>
      <td class="bold-text">${seasonLabel(r.year)}</td><td>${school(r)}</td><td class="sub-text">${esc(r.class || '—')}</td>
      ${cols.map(c => `<td>${mark(cell(r.stats || {}, c[0]), r.marks && r.marks[c[0]])}</td>`).join('')}</tr>`).join('');
    const all = career(d.seasons, mode);
    return `<div class="table-scroll"><table class="data-table pf-table player-career-table">
      <thead><tr><th>Season</th><th>School</th><th>Class</th>${cols.map(c => `<th>${c[1]}</th>`).join('')}</tr></thead>
      <tbody>${rows}</tbody>
      ${all ? `<tfoot><tr><td>Career</td><td></td><td></td>${cols.map(c => `<td>${all[c[0]]}</td>`).join('')}</tr></tfoot>` : ''}
    </table></div>`;
  }

  // Where this season's shots came from: at the rim (dunks are part of
  // those), other twos, and threes.
  function shotZones(st) {
    if (!st || st.rimFg === undefined || !num(st.gp)) return '';
    const fga = num(st.fga) || 0;
    const pct = v => (v && v !== '.000' ? v : '—');
    const rate = v => (has(v) ? `${Math.round(parseFloat(v) * 100)}%` : '—');
    const threeRate = fga > 0 ? (num(st.threePa) || 0) / fga : null;
    const row = (label, fg, perGame, p, r, cls = '') => `<tr${cls ? ` class="${cls}"` : ''}><td class="zone-label">${label}</td><td>${fg || '—'}</td><td>${perGame || '—'}</td><td>${pct(p)}</td><td>${r}</td></tr>`;
    return `<h4 class="pf-sub">Shot Profile</h4>
      <div class="table-scroll"><table class="data-table pf-table shot-zone-table">
        <thead><tr><th>Zone</th><th>FGM-FGA</th><th>FGA/G</th><th>FG%</th><th>% of FGA</th></tr></thead>
        <tbody>
          ${row('At the rim', st.rimFg, st.rimA, st.rimPct, rate(st.rimRate))}
          ${row('&nbsp;&nbsp;Dunks', st.dunkFg, st.dunkA, st.dunkPct, rate(st.dunkRate), 'zone-sub')}
          ${row('Non-rim twos', st.midFg, st.midA, st.midPct, rate(st.midRate))}
          ${row('Threes', st.threeFg, st.threePa, st.threePPct, threeRate == null ? '—' : `${Math.round(threeRate * 100)}%`)}
        </tbody>
      </table></div>`;
  }

  // "2028-29 1st Team All-American" as a small chip: "28-29 · 1st Team AA".
  function shortAward(text) {
    return String(text)
      .replace(/^(1st|2nd|3rd|First|Second|Third) Team All-American/, 'Naismith $1 Team AA').replace(/All-American/g, 'AA').replace(/^National POY$/, 'Naismith POY').replace(/^National DPOY$/, 'Naismith DPOY').replace(/^Preseason /, 'Pre. ').replace(/Freshman of the Year/g, 'Freshman of Yr')
      .replace(/Defensive Player of the Year/g, 'DPOY').replace(/Player of the Year/g, 'POY').replace(/ Tournament /g, ' Tourney ');
  }
  // Accolades are pills in the colours of whoever gives them, their logo on
  // them. A conference: [logo file, fill, edge, text, logo sits bare].
  const CONF_PILLS = {
    'A-10': ['a10', '#b51822', '#ff7a80'], ACC: ['acc', '#013ca6', '#a5a9ab'], AAC: ['aac', '#0f2440', '#e1252b'], American: ['aac', '#0f2440', '#e1252b'],
    'America East': ['aec', '#25104a', '#f0353f'], ASUN: ['asun', '#1a1a1a', '#f2dd14', '#f2dd14', true], 'Big 12': ['big12', '#c41f2b', '#ff8489'],
    'Big East': ['bigeast', '#0f3d85', '#dc2338'], 'Big Sky': ['bigsky', '#0a3a9a', '#3acae2'], 'Big South': ['bigsouth', '#0a5f93', '#e26a22'],
    'Big Ten': ['bigten', '#0b2341', '#0088ce'], 'Big West': ['bigwest', '#1d1d1f', '#8a8f98'], CAA: ['caa', '#0a2252', '#8fa3c4'],
    'Conference USA': ['cusa', '#0c2340', '#dc2352'], CUSA: ['cusa', '#0c2340', '#dc2352'], 'C-USA': ['cusa', '#0c2340', '#dc2352'],
    'Horizon League': ['horizonleague', '#1d1d1f', '#f7941d'], Horizon: ['horizonleague', '#1d1d1f', '#f7941d'], 'Ivy League': ['ivyleague', '#1d5138', '#b9d3c4'], Ivy: ['ivyleague', '#1d5138', '#b9d3c4'],
    MAAC: ['maac', '#0a529a', '#e23a3a'], MAC: ['mac', '#0b2340', '#0f9a3e'], MEAC: ['meac', '#522282', '#fab222'],
    'Missouri Valley': ['mvc', '#8d0a1c', '#5b8ac4'], 'Mountain West': ['mw', '#4f2683', '#a9adb3'], NEC: ['nec', '#0a4f97', '#82b2ca'],
    'Ohio Valley': ['ovc', '#8f0f3a', '#cab282'], 'Pac-12': ['pac12', '#1a1a1c', '#8a8f98'], 'Patriot League': ['patriotleague', '#0a3a6a', '#e22222'], Patriot: ['patriotleague', '#0a3a6a', '#e22222'],
    'Sun Belt': ['sbc', '#0a2240', '#fa9a0a'], SEC: ['sec', '#ffd046', '#ffd046', '#003a70', true], Southland: ['slc', '#2a2115', '#ca9a52'],
    Southern: ['socon', '#0a3a9a', '#9ab2ca'], SoCon: ['socon', '#0a3a9a', '#9ab2ca'], 'The Summit': ['summitleague', '#0a3a9a', '#e2e6ee'], 'Summit League': ['summitleague', '#0a3a9a', '#e2e6ee'],
    SWAC: ['swac', '#a3191f', '#ff7a80'], UAC: ['wac', '#82223a', '#c9a0ac'], WAC: ['wac', '#82223a', '#c9a0ac'], 'West Coast': ['wcc', '#0f5f73', '#27cedb'], WCC: ['wcc', '#0f5f73', '#27cedb']
  };
  const pill = (logo, fill, edge, ink = '#fff', bare = false) => ({ logo, fill, edge, ink, bare });
  const CUTS = '../assets/cutscene/awards/';
  const NAISMITH = pill(CUTS + 'naismith.png', '#0c1b2b', '#ff9a3d', '#fff', true);
  const MADNESS = pill('img/march-madness.png', '#0a2a52', '#1e88e5', '#fff', true);
  const EVENTS = [
    [/McDonald/i, pill('../mcdaag.png', '#8d1014', '#ffc72c', '#fff', true)],
    [/Jordan Brand/i, pill('../jbc.png', '#141414', '#a8915f', '#fff', true)],
    [/Hoop Summit/i, pill('../nikehoopsummit.png', '#161616', '#ef3b2d')],
    [/Gatorade/i, pill(CUTS + 'gatorade.png', '#c2440f', '#ff9a5c')],
    [/MaxPreps/i, pill(CUTS + 'maxpreps.png', '#05070d', '#d61f2c', '#fff', true)],
    [/Wootten/i, pill(CUTS + 'wootten.png', '#3a2412', '#e8842c', '#fff', true)],
    [/Mr\.? Basketball|High School/i, pill('', '#1c2233', '#4faef5')],
    [/^Naismith (National )?(High School )?Player/i, NAISMITH],
    [/^National Champion/i, pill('img/ncaa-trophy.png', '#4a3608', '#e0b23c', '#fff', true)],
    [/Final Four|Region MOP|NCAA /i, MADNESS],
    [/^National |All-American|Naismith|Cousy|Jerry West|Julius Erving|Karl Malone|Abdul-Jabbar/i, NAISMITH]
  ];
  const CONF_TEXT = [/^(?:(?:1st|2nd|3rd|First|Second) Team )?All-(.+?)(?: (?:First|Second) Team)?$/,
    /^(.+?) (?:POY|DPOY|Player of the Year|Defensive Player of the Year|Freshman of the Year|Sixth Man of the Year|Most Improved|All-Freshman Team|All-Defensive Team|Tournament MOP)$/];
  // The look an accolade wears, and what it says once the logo has said the rest.
  function awardPill(text) {
    const raw = String(text), pre = /^Preseason /i.test(raw), t = raw.replace(/^Preseason /i, '');
    let look = null, label = t;
    for (const re of CONF_TEXT) {
      const m = t.match(re), c = m && CONF_PILLS[m[1]];
      // "All-American" is the national team, not the American Conference.
      if (!c || /All-American$/.test(t)) continue;
      look = pill(`../conferencelogos/${c[0]}.png`, c[1], c[2], c[3], c[4]);
      // "ACC DPOY" is just "DPOY" beside the ACC's logo; "All-ACC" stays.
      if (t.startsWith(`${m[1]} `)) label = t.slice(m[1].length + 1);
      break;
    }
    if (!look) {
      const hit = EVENTS.find(e => e[0].test(t));
      look = hit ? hit[1] : pill('', '#1c2233', '#4faef5');
      if (look === NAISMITH) label = label.replace(/^Naismith /, '').replace(/^National (?=Player|POY|DPOY|Defensive|Freshman)/, '');
    }
    label = label.replace(/Defensive Player of the Year/g, 'DPOY').replace(/Player of the Year/g, 'POY').replace(/Freshman of the Year/g, 'Freshman of the Yr')
      .replace(/Sixth Man of the Year/g, 'Sixth Man').replace(/Tournament /g, 'Tourney ').replace(/^Final Four Most Outstanding Player$/, 'Final Four MOP').replace(/ All-American Game$/, ' All-American').replace(/^NCAA /, '');
    return { ...look, label: pre ? `Pre. ${label}` : label, pre };
  }
  function awards(list) {
    if (!list || !list.length) return '';
    return `<ul class="pf-awards" aria-label="Accolades">${list.map(h => {
      const a = awardPill(h.text);
      return `<li class="pf-award${a.pre ? ' is-preseason' : ''}" style="--aw:${a.fill};--aw-edge:${a.edge};--aw-ink:${a.ink}" title="${esc(`${seasonLabel(h.year)} ${h.text}`)}">
        ${a.logo ? `<i class="pf-award-logo${a.bare ? ' bare' : ''}"><img src="${a.logo}" alt="" onerror="this.parentNode.remove()"></i>` : ''}
        <span><b>${seasonLabel(h.year).slice(2)}</b>${esc(a.label)}</span></li>`;
    }).join('')}</ul>`;
  }

  function summaryTable(d) {
    const keys = [['gp', 'G'], ['ppg', 'PTS'], ['rpg', 'REB'], ['apg', 'AST'], ['fgPct', 'FG%'], ['threePPct', '3P%']];
    const last = d.seasons[d.seasons.length - 1];
    if (!last) return '';
    const all = career(d.seasons, 'box');
    const row = (label, st) => `<tr><td>${label}</td>${keys.map(k => `<td>${has(st[k[0]]) && num(st.gp) ? st[k[0]] : '—'}</td>`).join('')}</tr>`;
    return `<div class="table-scroll"><table class="pf-summary">
      <thead><tr><th></th>${keys.map(k => `<th>${k[1]}</th>`).join('')}</tr></thead>
      <tbody>${row(seasonLabel(last.year), last.stats || {})}${all ? row('Career', all) : ''}</tbody>
    </table></div>`;
  }

  const card = (title, body, extra = '') => `<div class="pf-card">${title ? `<div class="pf-card-head"><h3>${title}</h3>${extra}</div>` : ''}${body}</div>`;
  const facts = list => {
    const kept = (list || []).filter(f => f && has(f[1]));
    return kept.length ? `<dl class="pf-facts">${kept.map(f => `<div><dt>${f[0]} </dt><dd>${esc(f[1])}</dd></div>`).join('')}</dl>` : '';
  };

  function overview(d) {
    const seg = d.seg;
    const stats = d.seasons.length
      ? card('Season stats', `<div class="pf-seg" role="group" aria-label="Stat type">${SEGS.map(([k, l]) => `<button type="button" class="${k === seg ? 'active' : ''}" data-pf-seg="${k}" onclick="RPProfile.seg(this)">${l}</button>`).join('')}</div>
          ${SEGS.map(([k]) => `<div data-pf-table="${k}"${k === seg ? '' : ' hidden'}>${k === 'shoot' ? shotZones((d.seasons[d.seasons.length - 1] || {}).stats) + '<h4 class="pf-sub">By season</h4>' : ''}${seasonTable(d, k)}</div>`).join('')}
          ${typeof LeadersCore !== 'undefined' ? LeadersCore.legend() : ''}`)
      : card('Season stats', '<p class="pf-empty">No games played yet this season.</p>');
    const recent = (d.games || []).slice(-5).reverse();
    const bio = (d.facts || []).filter(f => f && has(f[1])).map(f => `<div><dt>${f[0]}</dt><dd>${esc(f[1])}</dd></div>`).join('');
    const now = (d.seasons[d.seasons.length - 1] || {}).stats || {};
    const tiles = num(now.gp) > 0 ? card('Advanced', `<div class="stat-tiles">${[['bpm', 'BPM'], ['tsPct', 'True shooting'], ['usg', 'Usage'], ['ortg', 'Off. rating'], ['drtg', 'Def. rating'], ['trbPct', 'Rebound %'], ['astPct', 'Assist %'], ['tovPct', 'Turnover %']].filter(x => has(now[x[0]])).map(([k, l]) => `<div><span>${l}</span><b>${now[k]}</b></div>`).join('')}</div>`) : '';
    return `<div class="pf-cols"><div>${bio ? card('Bio', `<dl class="pf-bio">${bio}</dl>`) : ''}</div>
      <div>${summaryTable(d) ? card('This season', summaryTable(d)) : ''}${zoneBars(now, d.zones)}</div></div>
      ${tiles}
      ${stats}
      ${recent.length ? card('Recent games', gameTable(recent, true), '<button type="button" class="pf-link" onclick="RPProfile.tab(this, \'log\')">All games &rarr;</button>') : ''}`;
  }

  // How well he shoots from each area. The bars are percentiles among
  // everyone at his position (d.zones); without them, his percentages.
  const ord = n => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
  function zoneBars(st, z) {
    if (!num(st.gp) || st.rimFg === undefined) return '';
    const ft = num(st.fta) ? [['Free throw', 'ftPct', 'fta']] : [];
    const rows = [['At the rim', 'rimPct', 'rimA'], ['Mid-range', 'midPct', 'midA'], ['Three', 'threePPct', 'threePa'], ...ft, ['Dunks', 'dunkPct', 'dunkA']]
      .filter(r => num(st[r[2]]) > 0 && has(st[r[1]]));
    if (!rows.length) return '';
    const pc = k => Math.round(parseFloat(st[k]) * 1000) / 10;
    if (!z) return card('Shooting by area', `<ul class="pf-zones">${rows.map(([l, p, a]) => `<li><span>${l}</span><i><u style="width:${Math.max(0, Math.min(100, pc(p)))}%"></u></i><b>${pc(p).toFixed(1)}%</b><small>${st[a]} a game</small></li>`).join('')}</ul>`);
    return card('Shooting by area', `<small class="h2-note">Percentile among ${esc(z.among)}</small><ul class="pf-zones pctl">${rows.filter(r => r[1] !== 'dunkPct').map(([l, p, a]) => { const q = z.at[p]; return `<li><span>${l}<small>${st[a]} a game</small></span><i>${q == null ? '' : `<u style="width:${Math.max(2, q)}%"></u>`}</i><b>${pc(p).toFixed(1)}%</b><em>${q == null ? '–' : ord(q)}</em></li>`; }).join('')}</ul>`);
  }

  // Where each of his shooting percentages stands among the players at his
  // position who shoot from there, 1 to 99.
  const ZONES = { rimPct: ['rimA', 0.8], midPct: ['midA', 0.5], threePPct: ['threePa', 0.8], ftPct: ['fta', 0.8] };
  const PLURAL = { PG: 'point guards', SG: 'shooting guards', SF: 'small forwards', PF: 'power forwards', C: 'centers' };
  function zoneRanks(player, peers, who = '') {
    const st = player.stats || {}, same = (peers || []).filter(p => p !== player && p.id !== player.id && p.pos === player.pos && p.stats && num(p.stats.gp) > 0);
    if (!num(st.gp) || same.length < 12) return null;
    const most = same.reduce((m, p) => Math.max(m, num(p.stats.gp)), 0), at = {};
    Object.entries(ZONES).forEach(([k, [a, need]]) => {
      if (!has(st[k]) || num(st[a]) * num(st.gp) < 5) return;
      const v = num(st[k]), all = same.filter(p => num(p.stats.gp) >= most * 0.3 && num(p.stats[a]) >= need && has(p.stats[k])).map(p => num(p.stats[k]));
      if (all.length < 8) return;
      const q = (all.filter(x => x < v).length + all.filter(x => x === v).length / 2) / all.length;
      at[k] = Math.max(1, Math.min(99, Math.round(q * 100)));
    });
    return { at, among: `${who}${PLURAL[player.pos] || 'players at his position'}` };
  }

  function gameTable(games, brief) {
    const head = brief ? ['Opponent', 'Result', 'MIN', 'PTS', 'REB', 'AST', '3P']
      : ['Opponent', 'Result', 'MIN', 'PTS', 'OREB', 'REB', 'AST', 'STL', 'BLK', 'TOV', 'FGM-A', '3PM-A', 'FTM-A'];
    const rows = games.map(g => {
      const result = g.result ? `<span class="${g.won ? 'win-text' : 'loss-text'}">${g.won ? 'W' : 'L'}</span> ${g.result}` : '—';
      const open = g.click ? ` class="game-row" onclick="${g.click}" title="Box score and play-by-play"` : '';
      if (!(g.min > 0)) return `<tr class="dnp-row"><td>${esc(g.matchup)}</td><td>${result}</td><td colspan="${head.length - 2}" class="sub-text-sm">Did not play</td></tr>`;
      const v = x => (x === undefined || x === null ? '—' : x);
      const cells = brief ? [g.min, `<b>${g.pts}</b>`, g.reb, g.ast, v(g.tp)]
        : [g.min, `<b>${g.pts}</b>`, v(g.oreb), g.reb, g.ast, v(g.stl), v(g.blk), v(g.tov), v(g.fg), v(g.tp), v(g.ft)];
      return `<tr${open}><td>${esc(g.matchup)}</td><td>${result}</td>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
    }).join('');
    return `<div class="table-scroll"><table class="data-table pf-table pf-games">
      <thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  function log(d) {
    if (!d.games || !d.games.length) return card('Game log', '<p class="pf-empty">No games to show.</p>');
    return card(`Game log${d.gamesSeason ? ` <small>${d.gamesSeason}</small>` : ''}`, gameTable(d.games.slice().reverse(), false));
  }

  function bigGames(d) {
    const list = d.bigGames || [];
    if (!list.length) return '';
    const total = Number(d.bigGameStock) || 0;
    return card('Big games', `<ul class="big-games-list">${list.slice().reverse().map(g => `<li class="${g.delta >= 0 ? 'up' : 'down'}"><span class="bg-arrow">${g.delta >= 0 ? '&#9650;' : '&#9660;'}</span><b>${esc(g.label)}</b><span>${esc(g.line)}${g.won ? ' · W' : ' · L'}</span></li>`).join('')}</ul>`,
      `<span class="big-games-net ${total >= 0 ? 'up' : 'down'}">${total >= 0 ? '&#9650;' : '&#9660;'} ${Math.abs(total).toFixed(1)} draft stock</span>`);
  }

  const GROUP = { guards: 'guards', wings: 'wings', bigs: 'bigs' };
  function draft(d) {
    const r = d.scout;
    const head = `${d.draftLine ? `<p class="pf-draftline">${d.draftLine}</p>` : ''}`;
    if (!r) return `${head}${d.predraftHtml || ''}${bigGames(d)}${projections(d)}${d.draftActions || ''}` || '<p class="pf-empty">No draft information for him.</p>';
    const tiles = [['Role', r.role], ['Range', r.range], ['Ceiling', r.ceiling], ['Floor', r.floor]];
    const bars = r.percentiles.length ? card(`Where he ranks among ${GROUP[r.group]}`, `<div class="pf-bars">${r.percentiles.map(p => `<div class="pf-bar${p.pct >= 50 ? ' on' : ''}"><span>${p.label}</span><i><u style="width:${Math.max(3, p.pct)}%"></u></i><b>${p.pct}</b></div>`).join('')}</div>
      <p class="pf-note">Percentiles against the draft prospects at his position, on a per-100-possessions basis.</p>`) : '';
    const list = (items, cls, sign) => items.map(t => `<li class="${cls}"><b>${sign}</b><span>${esc(t)}</span></li>`).join('');
    const notes = r.notes;
    return `${head}
      <div class="pf-tiles">${tiles.map(t => `<div><span>${t[0]}</span><b>${esc(t[1])}</b></div>`).join('')}</div>
      ${d.tags && d.tags.length ? `<div class="pf-tags">${d.tags.map(t => `<span>${esc(t)}</span>`).join('')}</div>` : ''}
      ${card('Scouting report', `<p class="pf-summary-text">${esc(r.summary)}</p>
        ${r.strengths.length || r.concerns.length ? `<ul class="pf-pm">${list(r.strengths, 'plus', '+')}${list(r.concerns, 'minus', '&minus;')}</ul>` : ''}`)}
      ${bars}
      ${r.sections.length ? card('Breakdown', r.sections.map(x => `<div class="pf-section"><h4>${x.title}</h4><p>${esc(x.text)}</p></div>`).join('')) : ''}
      ${notes ? card('High school scouting notes', `${notes.scouting ? `<p>${esc(notes.scouting)}</p>` : ''}${notes.strengths ? `<p><b>Strengths:</b> ${esc(notes.strengths)}</p>` : ''}${notes.weaknesses ? `<p><b>Weaknesses:</b> ${esc(notes.weaknesses)}</p>` : ''}`) : ''}
      ${d.predraftHtml ? card('', d.predraftHtml) : ''}
      ${bigGames(d)}
      ${projections(d)}
      ${d.draftActions || ''}`;
  }

  function projections(d) {
    const rows = d.projections || [];
    if (!rows.length) return '';
    return card('Projections', `<div class="table-scroll"><table class="data-table pf-table"><thead><tr><th>Source</th><th>Pick</th><th>Team</th></tr></thead>
      <tbody>${rows.map(x => `<tr><td>${esc(x.source)}</td><td><b>${x.pick}</b></td><td>${x.team ? esc(x.team) : '—'}</td></tr>`).join('')}</tbody></table></div>`,
      d.mockLink || '');
  }

  function highSchool(d) {
    const h = d.hs;
    if (!h) return card('High school', '<p class="pf-empty">No high school record kept for him.</p>');
    const cols = [['gp', 'GP'], ['mpg', 'MPG'], ['ppg', 'PPG'], ['rpg', 'RPG'], ['apg', 'APG'], ['spg', 'SPG'], ['bpg', 'BPG'], ['fg', 'FG%'], ['fg3', '3P%'], ['ft', 'FT%']];
    const rows = (h.rows || []).map(r => `<tr><td class="bold-text">${esc(r.label)}</td><td>${esc(r.team || '—')}</td>${cols.map(c => `<td>${has(r[c[0]]) ? r[c[0]] : '—'}</td>`).join('')}</tr>`).join('');
    return `${facts(h.facts) ? card('Recruit', facts(h.facts)) : ''}
      ${rows ? card('Stats', `<div class="table-scroll"><table class="data-table pf-table"><thead><tr><th>Season</th><th>Team</th>${cols.map(c => `<th>${c[1]}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`) : ''}
      ${h.summerHtml || ''}
      ${h.honors && h.honors.length ? card('Honors', `<ul class="pf-honor-list">${h.honors.map(x => `<li><b>${x.year}</b> ${esc(x.text)}</li>`).join('')}</ul>`) : ''}
      ${h.link ? `<p class="pf-note">${h.link}</p>` : ''}`;
  }

  // ---------- high school ----------

  // His high school career, from what the recruiting side kept: each prep
  // season played, the roster sheet's scouted lines and his honors.
  // src: { allRecruits, prepPast, prepPrev }
  function hsRecord(player, src = {}) {
    const name = String(player.name || '').trim().toLowerCase();
    if (!name) return null;
    const recruits = src.allRecruits || [];
    const cls = Number(player.recClassYear) || null;
    const same = (n, c) => String(n || '').trim().toLowerCase() === name && (!cls || Number(c) === cls);
    const recruit = recruits.find(r => same(r.name, r.recClassYear));
    // Every finished prep season, the last one included.
    let past = src.prepPast || [];
    const prev = src.prepPrev;
    if (prev && prev.l && !past.some(x => x.year === prev.year)) {
      const byId = new Map(recruits.map(r => [r.id, r]));
      past = past.concat([{ year: prev.year, p: Object.entries(prev.l).filter(([id]) => byId.has(id)).map(([id, l]) => [byId.get(id).name, Number(byId.get(id).recClassYear), l]) }]);
    }
    const rows = [], honors = [];
    past.slice().sort((a, b) => a.year - b.year).forEach(season => (season.p || []).forEach(([n, c, l, hon]) => {
      if (!same(n, c)) return;
      if (l) {
        const [team, gp, mpg, ppg, rpg, apg, spg, bpg, , fg, fg3, ft] = l;
        if (gp) rows.push({ label: seasonLabel(season.year), team, gp, mpg, ppg, rpg, apg, spg, bpg, fg, fg3, ft });
      }
      (hon || []).forEach(text => honors.push({ year: seasonLabel(season.year), text }));
    }));
    const aau = player.aauTeam || (recruit && recruit.aauTeam) || '';
    const written = player.written || (recruit && recruit.written) || {};
    const scouted = (tier, label, team) => {
      const w = written[tier];
      if (!w) return;
      const [gp, mpg, ppg, rpg, apg, spg, bpg, , fg2, fg3, ft, fga2, fga3] = w;
      const att = (fga2 || 0) + (fga3 || 0);
      const fg = att && fg2 != null ? Math.round(((fg2 * (fga2 || 0) + (fg3 || 0) * (fga3 || 0)) / att) * 10) / 10 : null;
      rows.push({ label, team, gp, mpg, ppg, rpg, apg, spg, bpg, fg, fg3, ft });
    };
    if (!rows.length) scouted('hs', 'High school', player.hs);
    scouted('aau', 'AAU', aau);
    scouted('fiba', 'FIBA', '');
    scouted('intl', 'Overseas', '');
    ((recruit && recruit.summerHonors) || player.summerHonors || []).forEach(h => honors.push({ year: h.season, text: h.text }));
    if (!rows.length && !recruit && !player.hs && !player.rsci) return null;
    const stars = Number((recruit && recruit.stars) || player.stars) || 0;
    return {
      facts: [
        ['Recruiting rank', player.rsci ? '#' + Math.round(player.rsci) + ' nationally' : 'Unranked'],
        ['Stars', stars ? '★'.repeat(Math.min(5, stars)) : ''],
        ['Class', cls ? `Class of ${cls}` : ''],
        ['High school', player.hs],
        ['AAU', aau]
      ],
      rows, honors,
      link: '<a class="pf-link" href="../recruiting/">Recruiting &nearr;</a>'
    };
  }

  // ---------- the page ----------

  // Which tab and stat type are open, kept while the same player is redrawn.
  const view = { id: null, tab: 'overview', seg: 'box' };

  function render(d) {
    if (view.id !== d.id) { view.id = d.id; view.tab = d.tab || 'overview'; view.seg = 'box'; }
    const tab = view.tab;
    const data = { ...d, seg: view.seg, seasons: d.seasons || [] };
    const panels = { overview, log, draft, hs: highSchool };
    const pick = d.pill ? `<p class="pf-pick">${esc(d.pill.text)}${d.pill.move ? ` <span class="pf-move ${d.pill.move > 0 ? 'up' : 'down'}">${d.pill.move > 0 ? '&#9650;' : '&#9660;'}${Math.abs(d.pill.move)}</span>` : ''}</p>` : '';
    const school = d.schoolHtml || d.school
      ? `<p class="pf-school">${d.schoolLogo ? `<img src="${esc(d.schoolLogo)}" alt="" onerror="this.remove()"> ` : ''}${d.schoolHtml || esc(d.school || '')}${d.conference && d.conference !== 'Pro' ? ` <span class="pf-conf">(${esc(d.conference)})</span>` : ''}</p>` : '';
    // His season at a glance, beside his name.
    const now = (data.seasons[data.seasons.length - 1] || {}).stats || {};
    const big = num(now.gp) > 0 ? `<div class="hero-stats">${[['ppg', 'Pts'], ['rpg', 'Reb'], ['apg', 'Ast'], ['bpm', 'BPM']].map(([k, l]) => `<div><b>${has(now[k]) ? now[k] : '—'}</b><span>${l}</span></div>`).join('')}</div>` : '';
    return `<div class="pf">
      ${d.top ? `<div class="pf-top">${d.top}</div>` : ''}
      <div class="pf-hero">
        <div class="pf-photo"><img src="${esc(d.photo || d.placeholder)}" alt="" onerror="this.onerror=null;this.src='${esc(d.placeholder)}';"></div>
        <div class="pf-id">
          <h1 class="pf-name player-page-name">${d.jersey ? `<span>#${esc(d.jersey)}</span> ` : ''}${esc(d.name)}</h1>
          <p class="pf-line">${esc(d.line || '')}</p>
          ${d.subline ? `<p class="pf-line muted">${esc(d.subline)}</p>` : ''}
          ${school}${pick}
        </div>
        ${big}
      </div>
      ${awards(d.awards)}
      ${d.actions ? `<div class="pf-actions">${d.actions}</div>` : ''}
      ${d.notices || ''}
      <div class="pf-tabs" role="tablist">${TABS.map(([k, l]) => `<button type="button" role="tab" aria-selected="${k === tab}" class="${k === tab ? 'active' : ''}" data-pf-tab="${k}" onclick="RPProfile.tab(this)">${l}</button>`).join('')}</div>
      ${TABS.map(([k]) => `<section class="pf-panel" data-pf-panel="${k}"${k === tab ? '' : ' hidden'}>${panels[k](data)}</section>`).join('')}
    </div>`;
  }

  // ---------- switching ----------

  function tab(btn, key) {
    const root = btn.closest('.pf');
    if (!root) return;
    view.tab = key || btn.getAttribute('data-pf-tab');
    root.querySelectorAll('[data-pf-tab]').forEach(b => {
      const on = b.getAttribute('data-pf-tab') === view.tab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
    root.querySelectorAll('[data-pf-panel]').forEach(p => { p.hidden = p.getAttribute('data-pf-panel') !== view.tab; });
  }
  function seg(btn) {
    const root = btn.closest('.pf');
    if (!root) return;
    view.seg = btn.getAttribute('data-pf-seg');
    root.querySelectorAll('[data-pf-seg]').forEach(b => b.classList.toggle('active', b === btn));
    root.querySelectorAll('[data-pf-table]').forEach(t => { t.hidden = t.getAttribute('data-pf-table') !== view.seg; });
  }
  // Start again from the first tab the next time anyone is opened.
  const reset = () => { view.id = null; };

  return { render, tab, seg, reset, career, shortAward, awardPill, hsRecord, zoneRanks };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = RPProfile;
else if (typeof window !== 'undefined') window.RPProfile = RPProfile;

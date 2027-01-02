// ============================================================
// The NBA RP's season: schedule, days, injuries, standings, All-Star,
// play-in, playoffs and awards.
//
// The whole league is one plain object (L) that can be saved as JSON. A day
// is played with playDay(L), which changes L and hands back the box scores
// for that day so they can be stored on their own. Given the same save, a
// day always plays out the same way.
//
// Pure logic, no DOM; testable in Node.
// ============================================================
(function (root) {
  const G = typeof require === 'function' && typeof module !== 'undefined' ? require('./nba-game.js') : root.NBAGame;
  const Cal = typeof require === 'function' && typeof module !== 'undefined' ? require('./calendar-core.js') : root.CalendarCore;
  const I = typeof require === 'function' && typeof module !== 'undefined' ? require('./nba-impact.js') : root.NBAImpact;
  const Drafts = typeof require === 'function' && typeof module !== 'undefined' ? require('./nba-drafts.js') : root.NBADrafts;
  const { rngOf, gauss, clamp, PF, B, BOX } = G;
  const DAY = 864e5;

  const TEAMS = {
    ATL: ['Atlanta', 'Hawks', 'East', 'Southeast', 'Atlanta Hawks', '#C8102E', 'ET', 'State Farm Arena'],
    BOS: ['Boston', 'Celtics', 'East', 'Atlantic', 'Boston Celtics', '#007A33', 'ET', 'TD Garden'],
    BKN: ['Brooklyn', 'Nets', 'East', 'Atlantic', 'Brooklyn Nets', '#3b3f47', 'ET', 'Barclays Center'],
    CHA: ['Charlotte', 'Hornets', 'East', 'Southeast', 'Charlotte Hornets', '#00788C', 'ET', 'Spectrum Center'],
    CHI: ['Chicago', 'Bulls', 'East', 'Central', 'Chicago Bulls', '#CE1141', 'CT', 'United Center'],
    CLE: ['Cleveland', 'Cavaliers', 'East', 'Central', 'Cleveland Cavaliers', '#860038', 'ET', 'Rocket Arena'],
    DAL: ['Dallas', 'Mavericks', 'West', 'Southwest', 'Dallas Mavericks', '#00538C', 'CT', 'American Airlines Center'],
    DEN: ['Denver', 'Nuggets', 'West', 'Northwest', 'Denver Nuggets', '#0E2240', 'MT', 'Ball Arena'],
    DET: ['Detroit', 'Pistons', 'East', 'Central', 'Detroit Pistons', '#1D42BA', 'ET', 'Little Caesars Arena'],
    GSW: ['Golden State', 'Warriors', 'West', 'Pacific', 'Golden State Warriors', '#1D428A', 'PT', 'Chase Center'],
    HOU: ['Houston', 'Rockets', 'West', 'Southwest', 'Houston Rockets', '#B80d2e', 'CT', 'Toyota Center'],
    IND: ['Indiana', 'Pacers', 'East', 'Central', 'Indiana Pacers', '#002D62', 'ET', 'Gainbridge Fieldhouse'],
    LAC: ['LA', 'Clippers', 'West', 'Pacific', 'Los Angeles Clippers', '#12173F', 'PT', 'Intuit Dome'],
    LAL: ['LA', 'Lakers', 'West', 'Pacific', 'Los Angeles Lakers', '#552583', 'PT', 'Crypto.com Arena'],
    MEM: ['Memphis', 'Grizzlies', 'West', 'Southwest', 'Memphis Grizzlies', '#3d5585', 'CT', 'FedExForum'],
    MIA: ['Miami', 'Heat', 'East', 'Southeast', 'Miami Heat', '#98002E', 'ET', 'Kaseya Center'],
    MIL: ['Milwaukee', 'Bucks', 'East', 'Central', 'Milwaukee Bucks', '#00471B', 'CT', 'Fiserv Forum'],
    MIN: ['Minnesota', 'Timberwolves', 'West', 'Northwest', 'Minnesota Timberwolves', '#0C2340', 'CT', 'Target Center'],
    NOP: ['New Orleans', 'Pelicans', 'West', 'Southwest', 'New Orleans Pelicans', '#0C2340', 'CT', 'Smoothie King Center'],
    NYK: ['New York', 'Knicks', 'East', 'Atlantic', 'New York Knicks', '#006BB6', 'ET', 'Madison Square Garden'],
    OKC: ['Oklahoma City', 'Thunder', 'West', 'Northwest', 'OKC Thunder', '#007AC1', 'CT', 'Paycom Center'],
    ORL: ['Orlando', 'Magic', 'East', 'Southeast', 'Orlando Magic', '#0077C0', 'ET', 'Kia Center'],
    PHI: ['Philadelphia', '76ers', 'East', 'Atlantic', 'Philadelphia 76ers', '#006BB6', 'ET', 'Xfinity Mobile Arena'],
    PHX: ['Phoenix', 'Suns', 'West', 'Pacific', 'Phoenix Suns', '#1D1160', 'AZ', 'Mortgage Matchup Center'],
    POR: ['Portland', 'Trail Blazers', 'West', 'Northwest', 'Portland Trailblazers', '#b32a36', 'PT', 'Moda Center'],
    SAC: ['Sacramento', 'Kings', 'West', 'Pacific', 'Sacramento Kings', '#5A2D81', 'PT', 'Golden 1 Center'],
    SAS: ['San Antonio', 'Spurs', 'West', 'Southwest', 'San Antonio Spurs', '#23272d', 'CT', 'Frost Bank Center'],
    TOR: ['Toronto', 'Raptors', 'East', 'Atlantic', 'Toronto Raptors', '#a90f35', 'ET', 'Scotiabank Arena'],
    UTA: ['Utah', 'Jazz', 'West', 'Northwest', 'Utah Jazz', '#3E2680', 'MT', 'Delta Center'],
    WAS: ['Washington', 'Wizards', 'East', 'Southeast', 'Washington Wizards', '#002B5C', 'ET', 'Capital One Arena']
  };
  // From 2029-30: Seattle and Las Vegas join, Minnesota moves East, and eight
  // divisions of four replace six of five.
  const EXTRA = {
    LVS: ['Las Vegas', 'Spades', 'West', 'Pacific', 'Las Vegas Spades', '#1c1c1e', 'PT', 'T-Mobile Arena'],
    SEA: ['Seattle', 'SuperSonics', 'West', 'Pacific', 'Seattle SuperSonics', '#00653A', 'PT', 'Climate Pledge Arena']
  };
  const NEW_MAP = { BOS: 'Atlantic', BKN: 'Atlantic', NYK: 'Atlantic', PHI: 'Atlantic', CHI: 'Central', CLE: 'Central', DET: 'Central', MIL: 'Central', ATL: 'Southeast', CHA: 'Southeast', MIA: 'Southeast', ORL: 'Southeast', IND: 'North', TOR: 'North', WAS: 'North', MIN: 'North',
    DEN: 'Northwest', UTA: 'Northwest', OKC: 'Northwest', MEM: 'Northwest', GSW: 'Pacific', SAC: 'Pacific', POR: 'Pacific', SEA: 'Pacific', LAL: 'Southern', LAC: 'Southern', PHX: 'Southern', LVS: 'Southern', DAL: 'Southwest', HOU: 'Southwest', SAS: 'Southwest', NOP: 'Southwest' };
  const OLD_MAP = {}; Object.keys(TEAMS).forEach(t => { OLD_MAP[t] = [TEAMS[t][2], TEAMS[t][3]]; });
  const EXPAND = 2029;
  // Points the league at a season's shape. One league is open at a time.
  function era(year) {
    const big = year >= EXPAND;
    if (big === !!TEAMS.SEA) return;
    if (big) { Object.assign(TEAMS, EXTRA); Object.keys(TEAMS).forEach(t => { TEAMS[t][3] = NEW_MAP[t]; }); TEAMS.MIN[2] = 'East'; }
    else { delete TEAMS.LVS; delete TEAMS.SEA; Object.keys(TEAMS).forEach(t => { [TEAMS[t][2], TEAMS[t][3]] = OLD_MAP[t]; }); }
  }
  const info = id => { const t = TEAMS[id] || EXTRA[id]; return t && { id, city: t[0], nick: t[1], conf: t[2], div: t[3], logo: t[4], color: t[5], tz: t[6], arena: t[7], name: `${id === 'LAC' ? 'LA' : t[0] === 'LA' ? 'Los Angeles' : t[0]} ${t[1]}`, short: t[0] === 'LA' ? `LA ${t[1]}` : t[0] }; };
  const ids = () => Object.keys(TEAMS).sort();

  // ---------- the calendar ----------
  const at = (y, m, d) => Date.UTC(y, m - 1, d);
  const wd = t => new Date(t).getUTCDay();
  const nth = (y, m, day, n) => { const f = at(y, m, 1); return f + (((day - wd(f) + 7) % 7) + (n - 1) * 7) * DAY; };
  // Opening night is the Tuesday two weeks before college basketball's first week.
  function dates(season) {
    const ncaa = Cal.openingDay(season, 19), open = ncaa - 13 * DAY;
    const title = Cal.selectionSunday(season) + 15 * DAY;
    const star = nth(season + 1, 2, 0, 3);
    const end = open + 173 * DAY;
    return { open, end, star, title, ncaa, playin: end + 2 * DAY, r1: end + 6 * DAY, r2: end + 22 * DAY, cf: end + 37 * DAY, finals: end + 53 * DAY,
      thanks: nth(season, 11, 4, 4), eve: at(season, 12, 24), xmas: at(season, 12, 25), vote: season % 2 ? 0 : nth(season, 11, 1, 1) + DAY, mlk: nth(season + 1, 1, 1, 3) };
  }

  // ---------- the schedule ----------
  // 32 teams: division rivals four times (12 games), the other twelve in the
  // conference three times except two met four times (38), the other
  // conference twice (32).
  function wideMatchups(year) {
    const g = [], all = ids(), divs = {};
    all.forEach(t => { (divs[TEAMS[t][3]] = divs[TEAMS[t][3]] || []).push(t); });
    const pair = (a, b, n, heavy) => { for (let i = 0; i < n; i++) g.push((i % 2 === 0) === heavy ? [a, b] : [b, a]); };
    const threes = {};
    ['East', 'West'].forEach(c => {
      const D = Object.keys(divs).filter(d => TEAMS[divs[d][0]][2] === c).sort();
      const mates = [[[0, 1], [2, 3]], [[0, 2], [1, 3]], [[0, 3], [1, 2]]][year % 3];
      D.forEach((d, k) => {
        const T = divs[d];
        for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) pair(T[i], T[j], 4, true);
        for (let m = k + 1; m < 4; m++) {
          const U = divs[D[m]], close = mates.some(([x, y]) => x === k && y === m);
          for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
            if (close && (j - i + 4) % 4 < 2) pair(T[i], U[j], 4, true);
            else { (threes[T[i]] = threes[T[i]] || []).push(U[j]); (threes[U[j]] = threes[U[j]] || []).push(T[i]); }
          }
        }
      });
    });
    // Three-game series: who gets two at home follows a walk through them all,
    // so every team ends up with it half the time.
    const left = {}; Object.keys(threes).forEach(t => { left[t] = threes[t].slice(); });
    Object.keys(threes).forEach(start => {
      let at = start;
      while (left[at].length) {
        const to = left[at].pop();
        left[to].splice(left[to].indexOf(at), 1);
        pair(at, to, 3, true);
        at = to;
      }
    });
    all.filter(t => TEAMS[t][2] === 'East').forEach(a => all.filter(t => TEAMS[t][2] === 'West').forEach(b => pair(a, b, 2, true)));
    return g;
  }
  function matchups(year) {
    if (TEAMS.SEA) return wideMatchups(year);
    const g = [], all = Object.keys(TEAMS), divs = {};
    all.forEach(t => { (divs[TEAMS[t][3]] = divs[TEAMS[t][3]] || []).push(t); });
    const pair = (a, b, n, heavy) => { for (let i = 0; i < n; i++) g.push((i % 2 === 0) === heavy ? [a, b] : [b, a]); };
    ['East', 'West'].forEach(c => {
      const D = Object.keys(divs).filter(d => TEAMS[divs[d][0]][2] === c);
      D.forEach((d, k) => {
        const T = divs[d];
        for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) pair(T[i], T[j], 4, true);
        D.slice(k + 1).forEach(e => { const U = divs[e]; for (let i = 0; i < 5; i++) for (let s = 0; s < 5; s++) pair(T[i], U[(i + s) % 5], s < 3 ? 4 : 3, s !== 4); });
      });
    });
    all.filter(t => TEAMS[t][2] === 'East').forEach(a => all.filter(t => TEAMS[t][2] === 'West').forEach(b => pair(a, b, 2, true)));
    return g;
  }
  // Spreads the season's games over the season: nobody twice in a day or three
  // days running, back-to-backs kept down, busy Wednesdays and Fridays.
  // `strength` picks who gets opening night and Christmas.
  function makeSchedule(season, strength) {
    const D = dates(season), rng = rngOf(`schedule|${season}`), n = Math.round((D.end - D.open) / DAY) + 1;
    const ofDay = t => Math.round((t - D.open) / DAY);
    const closed = new Set([D.thanks, D.eve, D.vote, D.title, D.star - 2 * DAY, D.star - DAY, D.star, D.star + DAY, D.star + 2 * DAY, D.star + 3 * DAY].map(ofDay));
    const weight = [8, 8, 6.2, 10.6, 4.2, 10.8, 8.4];
    const cap = Array.from({ length: n }, (_, i) => (closed.has(i) ? 0 : i === 0 ? 0 : i === ofDay(D.xmas) ? 0 : i === n - 1 ? ids().length / 2 : weight[wd(D.open + i * DAY)]));
    const games = matchups(season), order = ids().sort((a, b) => (strength[b] || 0) - (strength[a] || 0));
    const fixed = new Map();                       // game index -> day
    const lock = (h, a, day) => { const i = games.findIndex((g, k) => !fixed.has(k) && g[0] === h && g[1] === a); if (i >= 0) { fixed.set(i, day); return true; } return false; };
    const east = order.filter(t => TEAMS[t][2] === 'East'), west = order.filter(t => TEAMS[t][2] === 'West');
    const champ = strength._champ || west[0];
    const foe = (TEAMS[champ][2] === 'West' ? west : east).find(t => t !== champ);
    lock(champ, foe, 0);
    const night = west.filter(t => t !== champ && t !== foe && TEAMS[t][6] === 'PT');
    lock(night[0], west.find(t => t !== champ && t !== foe && t !== night[0]), 0);
    // Christmas: five games, ten teams worth watching.
    const x = ofDay(D.xmas), used = new Set();
    const xm = (h, a) => { if (h && a && !used.has(h) && !used.has(a) && lock(h, a, x)) { used.add(h); used.add(a); return true; } return false; };
    xm('NYK', east.find(t => t !== 'NYK'));
    for (const h of order) { if (used.size >= 10) break; if (used.has(h)) continue; for (const a of order) if (a !== h && !used.has(a) && xm(h, a)) break; }
    // The last day is every team, fifteen games.
    const left = new Set(ids());
    for (let i = 0; i < games.length && left.size; i++) { const [h, a] = games[i]; if (!fixed.has(i) && left.has(h) && left.has(a) && TEAMS[h][3] === TEAMS[a][3]) { fixed.set(i, n - 1); left.delete(h); left.delete(a); } }
    for (let i = 0; i < games.length && left.size; i++) { const [h, a] = games[i]; if (!fixed.has(i) && left.has(h) && left.has(a)) { fixed.set(i, n - 1); left.delete(h); left.delete(a); } }
    cap[n - 1] = 0;
    const open = []; cap.forEach((c, i) => { if (c) open.push(i); });
    const total = open.reduce((s, i) => s + cap[i], 0), scale = (games.length - fixed.size) / total;
    open.forEach(i => { cap[i] *= scale; });
    const day = new Int16Array(games.length), cnt = new Int16Array(n), has = {};
    ids().forEach(t => { has[t] = new Int8Array(n + 8); });
    const met = {}; const mk = (a, b) => (a < b ? a + b : b + a);
    const put = (i, d, k) => { const [h, a] = games[i]; has[h][d + 4] += k; has[a][d + 4] += k; cnt[d] += k; const l = met[mk(h, a)] || (met[mk(h, a)] = []); if (k > 0) l.push(d); else l.splice(l.indexOf(d), 1); day[i] = d; };
    fixed.forEach((d, i) => put(i, d, 1));
    const free = games.map((_, i) => i).filter(i => !fixed.has(i));
    for (let i = free.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [free[i], free[j]] = [free[j], free[i]]; }
    // How bad a day is for a team that would play on it.
    const team = (t, d) => {
      const r = has[t], k = d + 4; let c = 0;
      if (r[k] > 0) c += 400 * r[k];
      const p1 = r[k - 1], p2 = r[k - 2], n1 = r[k + 1], n2 = r[k + 2];
      if (p1 && p2) c += 160; if (p1 && n1) c += 160; if (n1 && n2) c += 160;
      if (p1) c += 7; if (n1) c += 7;
      let w = 0; for (let j = -4; j <= 4; j++) if (r[k + j]) w++;
      if (w > 4) c += (w - 4) * 9;
      if (!p1 && !p2 && !r[k - 3] && !n1 && !n2 && !r[k + 3]) c -= 6;
      return c;
    };
    const cost = (i, d) => {
      const [h, a] = games[i];
      let c = team(h, d) + team(a, d);
      const over = cnt[d] + 1 - cap[d]; c += over > 0 ? over * over * 2.2 + over * 2 : over * 1.5;
      for (const e of met[mk(h, a)] || []) { const gap = Math.abs(e - d); if (gap < 14) c += (14 - gap) * 1.1; }
      return c;
    };
    // In order, each game takes the best of several days; then games are
    // lifted out and put back until nothing improves much.
    free.forEach(i => { let bd = 0, bc = 1e9; for (let k = 0; k < 24; k++) { const d = open[Math.floor(rng() * open.length)], c = cost(i, d); if (c < bc) { bc = c; bd = d; } } put(i, bd, 1); });
    for (let pass = 0; pass < 14; pass++) {
      const temp = pass < 10 ? 9 * (1 - pass / 10) : 0;
      for (const i of free) {
        const from = day[i]; put(i, from, -1);
        let bd = from, bc = cost(i, from);
        for (let k = 0; k < (pass > 9 ? open.length : 26); k++) { const d = pass > 9 ? open[k] : open[Math.floor(rng() * open.length)], c = cost(i, d) + temp * rng(); if (c < bc) { bc = c; bd = d; } }
        put(i, bd, 1);
      }
    }
    return games.map(([h, a], i) => ({ h, a, d: day[i] })).sort((x1, y1) => x1.d - y1.d || (x1.h < y1.h ? -1 : 1)).map((g, i) => ({ id: `${season}-${String(i + 1).padStart(4, '0')}`, d: D.open + g.d * DAY, h: g.h, a: g.a }));
  }

  // Tip times (minutes after midnight, Eastern) and who carries the game.
  const LOCAL = { ET: [1140, 1170], CT: [1200, 1230], MT: [1260, 1260], AZ: [1260, 1320], PT: [1320, 1350] };
  function tips(list, strength) {
    const d = list[0].d, w = wd(d), rng = rngOf(`tips|${d}`), rank = list.slice().sort((a, b) => strength[b.h] + strength[b.a] - strength[a.h] - strength[a.a]);
    const xmas = new Date(d).getUTCMonth() === 11 && new Date(d).getUTCDate() === 25;
    list.forEach(g => { const o = LOCAL[TEAMS[g.h][6]]; g.m = w === 0 && rng() < 0.45 ? 930 + Math.floor(rng() * 3) * 90 : w === 6 && rng() < 0.25 ? 1020 : o[rng() < 0.62 ? 0 : 1]; });
    const nat = { 0: [['NBC', 1200], ['ABC', 930]], 1: [['Peacock', 1200]], 2: [['NBC', 1200], ['NBC', 1320]], 3: [['ESPN', 1170], ['ESPN', 1320]], 4: [['Prime', 1170], ['Prime', 1320]], 5: [['ESPN', 1170], ['ESPN', 1320]], 6: [['ABC', 1230], ['Prime', 1020]] }[w];
    if (xmas) {
      const slots = [720, 870, 1020, 1200, 1350], west = g => ({ ET: 0, CT: 1, MT: 2, AZ: 2, PT: 3 }[TEAMS[g.h][6]]);
      list.slice().sort((a, b) => west(a) - west(b)).forEach((g, i) => { g.m = slots[i] || 1350; g.tv = 'ABC/ESPN'; });
      return;
    }
    const left = rank.slice();
    nat.forEach(([tv, m]) => {
      const late = m >= 1320, i = left.findIndex(g => !late || ['PT', 'AZ', 'MT'].includes(TEAMS[g.h][6]));
      const j = late ? i : left.findIndex(g => m >= 1200 || !['PT'].includes(TEAMS[g.h][6]));
      if (j < 0) return;
      const g = left.splice(j, 1)[0]; g.tv = tv; g.m = m;
    });
  }

  // ---------- a new league ----------
  const zero = () => BOX.map(() => 0);
  const stat = () => ({ gp: 0, gs: 0, b: zero(), on: [0, 0, 0, 0], tm: zero(), op: zero(), ts: 0, dd: 0, td: 0 });
  const teamStat = () => ({ gp: 0, b: zero(), o: zero(), ps: 0, po: 0 });
  const rec = () => ({ w: 0, l: 0, hw: 0, hl: 0, aw: 0, al: 0, cw: 0, cl: 0, dw: 0, dl: 0, pf: 0, pa: 0, run: 0, last: '' });

  const pace = (seed, id) => { const r = rngOf(`${seed}|team|${id}`); return { pace: +clamp(gauss(r) * 1.7, -3.5, 3.5).toFixed(2), lift: +clamp(gauss(r) * 0.55, -1.2, 1.2).toFixed(2) }; };
  // A team new to the league.
  const freshTeam = (L, t) => ({ ...t, ...pace(L.seed, t.id), rec: rec(), st: teamStat(), pst: teamStat() });
  // Expected wins, who draws the big nights, and the schedule.
  function slate(L) {
    L.base = baseline(L);
    const power = {}; ids().forEach(t => { power[t] = strength(L, t, 'see'); });
    const mean = ids().reduce((n, t) => n + power[t], 0) / ids().length;
    ids().forEach(t => { L.teams[t].exp = Math.round(clamp(41 + (power[t] - mean) * 2.5, 14, 67)); });
    const draw = {}; ids().forEach(t => { draw[t] = power[t] + { LAL: 2.5, GSW: 1.5, NYK: 2, BOS: 1, DAL: 0.5 }[t] || power[t]; });
    draw._champ = (L.seasons[L.seasons.length - 1] || {}).champ;
    L.sched = makeSchedule(L.season, draw);
    const by = {}; L.sched.forEach(g => { (by[g.d] = by[g.d] || []).push(g); });
    Object.values(by).forEach(l => tips(l, draw));
    L.draw = draw;
    return L;
  }
  const luck = (seed, p) => gauss(rngOf(`${seed}|player|${p.id}`)) * (p.age <= 23 ? 0.95 : p.age >= 34 ? 0.85 : 0.7);
  // No two careers bend the same way. Each young player is on a path of his
  // own that nobody can see: about half of them stall or go backwards.
  const PATHS = [['bust', 0.22, -0.85], ['flat', 0.25, -0.4], ['normal', 0.3, 0], ['riser', 0.16, 0.5], ['leap', 0.07, 1.1]];
  function pathOf(L, p) { let q = rngOf(`${L.seed}|path|${p.id}`)(); for (const x of PATHS) { q -= x[1]; if (q <= 0) return x; } return PATHS[2]; }
  // How he changes from October to April.
  function growth(L, p, seed) {
    const a = p.age, base = a <= 20 ? 0.9 : a === 21 ? 0.6 : a === 22 ? 0.4 : a === 23 ? 0.2 : a === 24 ? 0.1 : a >= 35 ? -0.45 : a >= 32 ? -0.2 : 0;
    return +(base + (a <= 25 ? pathOf(L, p)[2] * 0.7 : 0) + gauss(rngOf(`${seed}|drift|${p.id}`)) * 0.6).toFixed(2);
  }
  // Threes come and go by the year as well as by the night.
  const touch = (seed, p) => +(gauss(rngOf(`${seed}|touch|${p.id}`)) * 0.013).toFixed(4);

  // ---------- how good the league thinks someone is ----------
  // `imp` is what a player is really worth and nobody in the league knows it.
  // `see` is what they think: reputation, draft slot and scoring at first, then
  // more and more his impact numbers as the games pile up. Coaches hand out
  // minutes by it, front offices pay and trade by it.
  const seen = p => (p.sv != null ? p.sv : p.see != null ? p.see : p.imp);
  function appraise(L) {
    const t = I.table(L), P = Object.values(L.players);
    let n = 0, w = 0; P.forEach(p => { const x = t[p.id]; if (x) { n += (p.see != null ? p.see : p.imp) * x.poss; w += x.poss; } });
    const mid = w ? n / w : 0;
    P.forEach(p => {
      const x = t[p.id];
      if (!x) { delete p.e; return; }
      p.e = [x.oepm, x.depm, x.epm, x.rapm == null ? null : x.rapm, x.bpm, Math.round(x.poss)].map(v => (v == null ? null : +v.toFixed(2)));
      const old = p.see != null ? p.see : p.imp;
      p.sv = +((old * 2600 + (x.epm / 1.2 + mid) * x.poss) / (2600 + x.poss)).toFixed(2);
    });
    return t;
  }

  // ---------- bringing a league up to date ----------
  // Every league, new or saved before a change, passes through here once.
  // 3: a longer bottom of the league, hidden worth against reputation, longer
  // box lines, and the clubs each man has played for.
  const sink = v => +(v < 0.5 ? v - 0.7 * (0.5 - v) : v > 8 ? 8 + (v - 8) * 0.5 : v).toFixed(2);
  const pad = a => { while (a.length < BOX.length) a.push(0); return a; };
  function upgrade(L) {
    if (L.v >= 3) return false;
    const P = Object.values(L.players), y = L.season;
    P.forEach(p => {
      if (!p.dr && Drafts) p.dr = Drafts.find(p.n, y - p.exp);
      ['st', 'pst'].forEach(k => { pad(p[k].b); pad(p[k].tm); pad(p[k].op); });
      const r = rngOf(`${L.seed}|sink|${p.id}`), was = p.imp, u = p.pf[PF.u], pick = p.dr ? p.dr[1] : 99;
      p.see = +(was + clamp((u - 19) * 0.05, -0.4, 0.6) + (p.age <= 23 && pick <= 14 ? 0.5 : 0) + gauss(r) * 0.85 * (was >= 5 ? 0.4 : 1)).toFixed(2);
      p.imp = sink(was);
      // Some men with a name and a role aren't helping anybody.
      if (was > -1 && was < 2.2 && u > 15 && r() < 0.17) p.imp = +(p.imp - 1.3 - r() * 1.4).toFixed(2);
      // Worse players miss more and lose the ball more.
      const d = was > 2.5 ? 0 : was - p.imp;
      if (d > 0) { p.pf[PF.p2] = +clamp(p.pf[PF.p2] - d * 0.012, 0.38, 0.75).toFixed(4); p.pf[PF.p3] = +clamp(p.pf[PF.p3] - d * 0.006, 0.18, 0.5).toFixed(4); p.pf[PF.tov] = +(p.pf[PF.tov] * (1 + d * 0.04)).toFixed(3); }
      p.grow = growth(L, p, `${L.seed}|${y}`); p.s3 = touch(`${L.seed}|${y}`, p);
      // Where he played this season, before any summer moves.
      if (p.st.gp) p.club = [homeOf(L, p)];
    });
    if (L.shape) L.shape.imp = L.shape.imp.map(sink).sort((a, b) => b - a);
    Object.values(L.teams).forEach(t => { ['st', 'pst'].forEach(k => { pad(t[k].b); pad(t[k].o); }); });
    // The summer that brought in Seattle and Las Vegas wrote those players'
    // last season down under their new teams.
    const ex = L.lastOff && L.lastOff.expansion;
    (ex || []).forEach(x => { const p = L.players[x.id], lab = `${L.lastOff.season}-${String(L.lastOff.season + 1).slice(2)}`, h = p && (p.hist || []).find(q => q.y === lab); if (h && h.t === x.t) h.t = x.from; });
    L.stints = L.stints || []; L.keys = L.keys || [];
    L.v = 3;
    if (Object.keys(L.teams).length) L.base = baseline(L);
    return true;
  }
  // The team he finished the season with, read back through a summer under way.
  function homeOf(L, p) {
    const off = L.off, x = off && (off.expansion || []).find(e => e.id === p.id);
    if (x) return x.from;
    if (off && p.was) return p.was;
    return TEAMS[p.t] || EXTRA[p.t] ? p.t : p.was || p.t;
  }
  // Turns the finished league over to the next season.
  function newSeason(L) {
    const year = L.season + 1;
    era(year);
    L.season = year; L.label = `${year}-${String(year + 1).slice(2)}`;
    const D = dates(year);
    Object.keys(L.lines).forEach(k => { L.lines[k] = +(L.lines[k] * 1.07).toFixed(1); });
    const seed = `${L.seed}|${year}`;
    ids().forEach(id => {
      const t = L.teams[id], was = t.rec;
      t.last = [was.w, was.l];
      Object.assign(t, pace(seed, id), { rec: rec(), st: teamStat(), pst: teamStat() });
      delete t.lastDay;
    });
    Object.values(L.players).forEach(p => {
      // A bad enough injury runs into the new season.
      if (p.inj && p.inj.until <= D.open) p.inj = null;
      ['run', 'run3', 'rust', 'nag', 'l5', 'said', 'mpg', 'k', 'club', 'sv', 'e'].forEach(k => delete p[k]);
      Object.assign(p, { form: +luck(seed, p).toFixed(2), grow: growth(L, p, seed), s3: touch(seed, p), st: stat(), pst: stat() });
    });
    Object.assign(L, { date: null, day: 0, phase: 'season', sched: [], res: {}, h2h: {}, wire: L.wire.slice(-60), weeks: [], highs: {}, inj: [], star: null, awards: null, po: null, votes: [], months: [], moments: [], stints: [], keys: [], lot: null, talk: {} });
    ['at', 'final', 'snap', 'snapW', 'msnap', 'mteam', 'round', 'dealt'].forEach(k => delete L[k]);
    return slate(L);
  }

  function create(data, opts = {}) {
    era(data.season);
    const season = data.season, seed = opts.seed || String(Math.floor(Math.random() * 1e9));
    const L = { v: 1, seed, season, label: `${season}-${String(season + 1).slice(2)}`, made: opts.now || 0, link: opts.link || null, date: null, day: 0, phase: 'season',
      lines: { ...data.lines }, owed: (data.owed || []).map(o => o.slice()), seasons: data.seasons || [], players: {}, teams: {}, sched: [], res: {}, h2h: {}, wire: [], weeks: [], highs: {}, inj: [], star: null, awards: null, po: null };
    data.teams.forEach(t => { L.teams[t.id] = freshTeam(L, t); });
    (data.players || []).concat(data.fa || []).forEach(p => {
      const r = rngOf(`${seed}|player|${p.id}`), form = gauss(r) * (p.age <= 23 ? 0.75 : p.age >= 34 ? 0.65 : 0.5);
      const pf = p.pf.slice(); pf[PF.p3] = +(pf[PF.p3] - 0.008 + gauss(r) * 0.008).toFixed(4); pf[PF.a3] = +Math.min(0.9, pf[PF.a3] * 1.05).toFixed(4);
      L.players[p.id] = { ...p, sal: p.sal && p.sal.slice(), pf, form: +form.toFixed(2), grow: 0, inj: null, st: stat(), pst: stat() };
    });
    upgrade(L);
    return slate(L);
  }

  // ---------- how good someone is today ----------
  function talent(L, p) {
    const D = dates(L.season), now = L.date || D.open, f = clamp((now - D.open) / (D.end - D.open), 0, 1.25);
    return p.imp + p.form + p.grow * (f - 0.4);
  }
  const split = (p, T) => { const o = (T + p.pf[PF.D] * 0.8) / 2; return { o, d: T - o }; };
  function card(L, p, opts = {}) {
    const T = opts.flat ? p.imp : talent(L, p), s = split(p, T), eye = opts.flat === 'see' ? seen(p) : opts.flat ? T : 0.4 * T + 0.6 * (seen(p) + 0.4 * p.form), last = L.teams[p.t] && L.teams[p.t].last;
    // Losing teams give their lottery picks minutes.
    const rebuilding = last && last[0] < 36, pick = p.dr && p.exp <= 2 ? p.dr[1] : 99;
    // They wait on a high pick for three years, a little less each one.
    const dev = (pick <= 5 ? (rebuilding ? 2.8 : 1.5) : pick <= 14 ? (rebuilding ? 1.7 : 0.8) : pick <= 30 ? 0.4 : 0) * (p.exp === 2 ? 0.6 : 1);
    return { id: p.id, slot: G.SLOT[p.pos] || 3, v: eye + dev - (p.ct === 'T' ? 1.6 : 0), o: s.o, d: s.d, pf: p.pf, cap: p.age >= 38 ? 29 : p.age >= 36 ? 31.5 : p.h < 0.6 ? 31.5 : 0 };
  }
  const roster = (L, t) => Object.values(L.players).filter(p => p.t === t);
  function baseline(L) {
    let o = 0, d = 0;
    ids().forEach(t => { const R = G.rotation(roster(L, t).map(p => card(L, p, { flat: true }))); R.rot.forEach(p => { o += p.o * R.want[p.id] / 48; d += p.d * R.want[p.id] / 48; }); });
    return { o: o / ids().length, d: d / ids().length };
  }
  function strength(L, t, flat) {
    const R = G.rotation(roster(L, t).filter(p => flat || !p.inj).map(p => card(L, p, { flat })));
    return R.rot.reduce((n, p) => n + (p.o + p.d) * R.want[p.id] / 48, 0) - L.base.o - L.base.d;
  }

  // ---------- injuries ----------
  // [what, weight, fewest days, most days]
  const HURT = [['Right ankle sprain', 14, 3, 16], ['Left ankle sprain', 14, 3, 16], ['Knee soreness', 8, 2, 10], ['Back tightness', 6, 2, 9], ['Hamstring strain', 10, 9, 30], ['Calf strain', 9, 8, 28], ['Groin strain', 7, 6, 22], ['Hip soreness', 4, 2, 9],
    ['Shoulder sprain', 5, 5, 24], ['Wrist sprain', 4, 3, 18], ['Concussion protocol', 3, 5, 12], ['Quad contusion', 4, 2, 7], ['Oblique strain', 3, 10, 28], ['Fractured finger', 3, 18, 42], ['MCL sprain', 3.6, 18, 49], ['High ankle sprain', 5, 14, 40],
    ['Broken hand', 2, 30, 60], ['Foot stress reaction', 2.4, 35, 80], ['Meniscus tear', 2.2, 35, 90], ['Fractured foot', 0.9, 60, 130], ['Torn shoulder labrum', 0.7, 400, 400], ['Back surgery', 0.4, 400, 400], ['Torn ACL', 0.95, 400, 400], ['Torn Achilles', 0.65, 400, 400]];
  const HSUM = HURT.reduce((n, h) => n + h[1], 0);
  // The wear and tear of a long season: [what, days it lingers]
  const KNOCKS = [['Knee soreness', 10], ['Back tightness', 8], ['Sore right ankle', 9], ['Sore left ankle', 9], ['Tight hamstring', 8], ['Foot soreness', 10], ['Sore shooting wrist', 12], ['Hip pointer', 7], ['Shoulder soreness', 9], ['Jammed finger', 11], ['Illness', 3]];
  // Chance a game costs him time. Brittle players are hurt more often, and for longer.
  function risk(p) { const miss = clamp(1 - p.h, 0.03, 0.72), games = 6.5 + 9 * miss; return miss / (1 - miss) / games * 0.93; }
  // Chance of a knock: heavier for big minutes, older legs and second nights.
  const knock = (p, tired) => 0.024 * (0.7 + 1.6 * clamp(1 - p.h, 0, 0.6)) * (p.age >= 33 ? 1.45 : p.age <= 23 ? 0.85 : 1) * (p.mpg > 31 ? 1.35 : p.mpg < 18 ? 0.7 : 1) * (tired ? 1.5 : 1);
  function hurt(p, rng) {
    let x = rng() * HSUM, h = HURT[0];
    for (const k of HURT) { x -= k[1]; if (x <= 0) { h = k; break; } }
    const long = 0.85 + 1.5 * clamp(1 - p.h, 0, 0.7);
    return { what: h[0], days: h[2] >= 400 ? 400 : Math.max(1, Math.round((h[2] + rng() * (h[3] - h[2])) * long)) };
  }
  function bump(p, rng) {
    const k = KNOCKS[Math.floor(rng() * KNOCKS.length)], sit = rng() < (k[0] === 'Illness' ? 0.85 : 0.4);
    return { what: k[0], sit, days: sit ? 1 + Math.floor(rng() * rng() * 6) : 3 + Math.floor(rng() * k[1]) };
  }
  const small = t => t.toLowerCase().replace(/\b(mcl|acl)\b/g, x => x.toUpperCase()).replace('achilles', 'Achilles');
  const outlook = (L, p) => {
    if (!p.inj) return '';
    if (p.inj.until > dates(L.season).end + 20 * DAY) return 'Out for the season';
    const d = Math.round((p.inj.until - (L.date || p.inj.from)) / DAY);
    return d <= 3 ? 'Day to day' : d <= 7 ? 'Out about a week' : d <= 12 ? 'Out 1–2 weeks' : d <= 24 ? 'Out 2–3 weeks' : d <= 40 ? 'Out 4–6 weeks' : 'Out 2+ months';
  };

  // ---------- form ----------
  // Nobody plays the same game every night. Each night has its own luck, some
  // players catch fire or go cold for a stretch, rookies find (or lose) their
  // way as the year goes, and a long layoff leaves rust behind.
  const ARCS = ['steady', 'fast', 'slow', 'empty', 'glue', 'late'];
  function arcOf(L, p) {
    const q = rngOf(`${L.seed}|arc|${p.id}`)();
    if (p.exp === 0) return ARCS[q < 0.22 ? 0 : q < 0.4 ? 1 : q < 0.62 ? 2 : q < 0.76 ? 3 : q < 0.9 ? 4 : 5];
    if (p.exp === 1) return q < 0.16 ? 'slump' : q < 0.34 ? 'late' : 'steady';
    return 'steady';
  }
  // What the arc does on a given date: s shooting, u share of the offense,
  // o and d what he's worth at each end.
  function arc(L, p) {
    const k = arcOf(L, p), D = dates(L.season), f = clamp(((L.date || D.open) - D.open) / (D.end - D.open), 0, 1);
    const size = 0.75 + 0.5 * rngOf(`${L.seed}|size|${p.id}`)();
    const x = { s: 0, u: 0, o: 0, d: 0 };
    if (k === 'fast') { const v = 1.5 - 3 * clamp((f - 0.12) / 0.55, 0, 1); x.s = v * 0.8; x.u = v * 0.08; x.o = v * 0.8; }
    else if (k === 'slow') { const v = -2.1 + 3.2 * clamp((f - 0.15) / 0.6, 0, 1); x.s = v * 0.85; x.u = v * 0.07; x.o = v * 0.7; x.d = v * 0.25; }
    else if (k === 'empty') { x.u = 0.16; x.s = -0.15; x.o = -1.4; x.d = -1.5; }
    else if (k === 'glue') { x.s = -1.25; x.u = -0.14; x.o = 0.5; x.d = 1.9; }
    else if (k === 'late') { const v = f < 0.55 ? -0.5 : 1.3; x.s = v * 0.7; x.u = v * 0.09; x.o = v * 0.8; }
    else if (k === 'slump') { x.s = -0.8; x.o = -0.7; }
    for (const key in x) x[key] *= size;
    return x;
  }
  // How streaky he is.
  const swing = (L, p) => (0.65 + 0.9 * rngOf(`${L.seed}|swing|${p.id}`)()) * (p.age <= 22 ? 1.2 : p.age >= 27 && p.r >= 88 ? 0.85 : 1);
  function form(L, p, c, rng, wet) {
    const vol = swing(L, p), a = arc(L, p);
    if (p.run && p.run.left <= 0) p.run = null;
    if (!p.run && rng() < 0.03 * vol) p.run = { v: (rng() < 0.5 ? -1 : 1) * (0.7 + rng() * 0.9), left: 3 + Math.floor(rng() * 9) };
    let night = gauss(rng) * 0.9 * vol;
    const q = rng();
    if (q < 0.022 * vol) night += 2.3; else if (q > 1 - 0.022 * vol) night -= 2;
    const run = p.run ? p.run.v : 0, heat = night * 0.75 + run + a.s;
    let rust = 0;
    if (p.rust && p.rust.left > 0) { rust = p.rust.s * p.rust.left / p.rust.n; if (p.rust.n - p.rust.left < Math.ceil(p.rust.s * 3)) c.cap = Math.min(c.cap || 99, 24); }
    const hurting = p.nag && p.nag.until >= L.date ? 1 : 0;
    // A shooter's touch leaves him, or finds him, for a couple of weeks.
    if (p.run3 && p.run3.left <= 0) p.run3 = null;
    if (!p.run3 && rng() < 0.075 * vol) p.run3 = { v: +(gauss(rng) * 0.05).toFixed(3), left: 3 + Math.floor(rng() * 12) };
    const base = p.pf.slice();
    base[PF.p2] = clamp(base[PF.p2] + 0.02 * a.s, 0.3, 0.75);
    base[PF.p3] = clamp(base[PF.p3] + 0.025 * a.s + (p.s3 || 0), 0.12, 0.5);
    const pf = base.slice();
    pf[PF.p2] = clamp(base[PF.p2] + 0.027 * (heat - a.s) - 0.022 * rust - 0.018 * hurting, 0.28, 0.77);
    // The three swings hardest of all.
    pf[PF.p3] = clamp(base[PF.p3] + 0.026 * (heat - a.s) + gauss(rng) * 0.108 * Math.sqrt(vol) + (p.run3 ? p.run3.v : 0) + (wet || 0) - 0.025 * rust - 0.022 * hurting, 0.05, 0.72);
    pf[PF.ft] = clamp(pf[PF.ft] + 0.012 * heat - 0.012 * hurting, 0.35, 0.96);
    [[PF.ast, 0.17], [PF.orb, 0.22], [PF.drb, 0.14], [PF.stl, 0.25], [PF.blk, 0.25], [PF.a3, 0.14], [PF.ftr, 0.2]].forEach(([i, s]) => { pf[i] *= Math.exp(gauss(rng) * s * vol); });
    pf[PF.a3] = Math.min(0.92, pf[PF.a3]);
    if (arcOf(L, p) === 'glue') pf[PF.ast] *= 1.15;
    c.pf = pf; c.base = base;
    c.um = Math.exp(0.105 * night + 0.085 * run + a.u - 0.07 * rust - 0.05 * hurting);
    c.v += 0.55 * night + 1.1 * run + (a.o + a.d) * 0.35 - rust;
    c.o += 0.2 * (night + run) + a.o - 0.6 * rust - 0.3 * hurting;
    c.d += a.d - 0.4 * rust + gauss(rng) * 0.5;
    return c;
  }
  // Running hot or cold: his last five games against his season.
  function heat(p) {
    const l = p.l5 || [], g = p.st.gp;
    if (l.length < 5 || g < 12) return null;
    const sum = i => l.reduce((n, x) => n + x[i], 0), pts = sum(0) / 5, avg = p.st.b[B.pts] / g, fga = sum(2), fg = fga ? sum(1) / fga : 0, was = p.st.b[B.fga] ? p.st.b[B.fgm] / p.st.b[B.fga] : 0;
    const d = pts - avg, e = fg - was;
    const k = d >= 4 + avg * 0.08 && e > 0.015 ? 'hot' : d <= -(3 + avg * 0.12) && e < -0.03 && avg >= 9 ? 'cold' : null;
    return k ? { k, pts: +pts.toFixed(1), fg: +(fg * 100).toFixed(0), d: +d.toFixed(1) } : null;
  }

  // ---------- standings ----------
  const pct = r => (r.w + r.l ? r.w / (r.w + r.l) : 0.5);
  function standings(L, conf) {
    const T = ids().filter(t => !conf || TEAMS[t][2] === conf), R = t => L.teams[t].rec;
    const vs = (a, b) => (L.h2h[`${a}${b}`] || 0) - (L.h2h[`${b}${a}`] || 0);
    return T.sort((a, b) => pct(R(b)) - pct(R(a)) || Math.sign(vs(b, a)) || (R(b).cw / Math.max(1, R(b).cw + R(b).cl)) - (R(a).cw / Math.max(1, R(a).cw + R(a).cl)) || (R(b).pf - R(b).pa) - (R(a).pf - R(a).pa) || (a < b ? -1 : 1));
  }
  const gb = (L, t, top) => { const a = L.teams[top].rec, b = L.teams[t].rec; return ((a.w - b.w) + (b.l - a.l)) / 2; };
  // 'x' in the playoffs, 'pi' at least the play-in, 'e' out, once it can't change.
  function clinched(L, conf) {
    const S = standings(L, conf), out = {}, R = t => L.teams[t].rec, max = t => R(t).w + 82 - R(t).w - R(t).l;
    S.forEach(t => {
      const o = S.filter(x => x !== t), could = o.filter(x => max(x) >= R(t).w).length, sure = o.filter(x => R(x).w > max(t)).length;
      if (could === 0) out[t] = 'z'; else if (could <= 5) out[t] = 'x'; else if (sure >= 10) out[t] = 'e'; else if (could <= 9) out[t] = 'pi';
    });
    return out;
  }

  // ---------- playing a day ----------
  const hooks = {};                                // the offseason module adds the trade deadline
  const deadlineDay = season => nth(season + 1, 2, 4, 1);
  const lotteryDay = season => nth(season + 1, 5, 2, 2);          // the second Tuesday in May
  const isDone = L => L.phase === 'over';
  function nextDate(L) {
    if (isDone(L)) return null;
    const D = dates(L.season);
    if (L.phase === 'season') {
      const g = L.sched[L.at || 0];
      if (g && !(L.star && L.star.done) && g.d > D.star) return L.star && L.star.sat ? D.star : D.star - DAY;
      return g ? g.d : null;
    }
    return L.po.next.length ? Math.min(...L.po.next.map(g => g.d)) : null;
  }
  const gamesOn = (L, d) => (L.phase === 'season' || d <= dates(L.season).end ? L.sched.filter(g => g.d === d) : (L.po ? L.po.played.concat(L.po.next).filter(g => g.d === d) : []));
  // The moments that get a scene of their own, in order.
  const moment = (L, k, x) => { (L.moments = L.moments || []).push({ d: L.date, k, ...x }); };
  const say = (L, kind, t, text, who, big) => { L.wire.push({ d: L.date, k: kind, t, x: text, p: who || null, big: big ? 1 : 0 }); };

  function playDay(L) {
    const d = nextDate(L);
    if (d == null) return null;
    era(L.season);
    const D = dates(L.season);
    const prev = L.date;
    L.date = d;
    const rng = rngOf(`${L.seed}|${d}`), out = [];
    // Who's back.
    Object.values(L.players).forEach(p => {
      if (p.inj && p.inj.until <= d) {
        const out = Math.round((p.inj.until - p.inj.from) / DAY), big = out >= 14 && p.r >= 80;
        if (big) say(L, 'Return', p.t, `${p.n} is back from his ${small(p.inj.what).replace(/^(right|left) /, '')}.`, p.id);
        if (out >= 12) { const n = Math.min(40, Math.round(3 + out / 7)); p.rust = { n, left: n, s: +Math.min(2.2, 0.45 + out / 90).toFixed(2) }; }
        p.inj = null;
      }
    });
    if (L.phase === 'season' && prev != null) weekly(L, prev, d);
    if (L.phase === 'season' && hooks.deadline && !L.dealt && d >= deadlineDay(L.season)) { L.dealt = true; hooks.deadline(L); }
    if (L.phase === 'season' && prev != null) { const a = new Date(prev).getUTCMonth(), b = new Date(d).getUTCMonth(); if (a !== b && a !== 9 && b !== 3) monthly(L, d, MONTHS[a === 10 ? 11 : a === 11 ? 0 : a + 1]); }
    if (L.phase === 'season' && !L.star) [45, 38, 31].forEach((n, i) => { if (d >= D.star - n * DAY && (L.votes || []).length === i) returns(L); });
    if (L.phase === 'season' && !L.star && d >= D.star - 24 * DAY) starters(L);
    if (L.phase === 'season' && L.star && !L.star.res && d >= D.star - 17 * DAY) reserves(L);
    if (L.phase === 'season' && L.star && !L.star.done && d >= D.star - DAY && d <= D.star) { if (d < D.star) contests(L, rng); else out.push(starGame(L, rng)); return { date: d, games: out, star: true }; }

    const list = L.phase === 'season' ? [] : L.po.next.filter(g => g.d === d);
    if (L.phase === 'season') while (L.at == null || (L.sched[L.at] && L.sched[L.at].d === d)) { if (L.at == null) L.at = 0; if (!L.sched[L.at] || L.sched[L.at].d !== d) break; list.push(L.sched[L.at++]); }
    list.forEach(g => out.push(one(L, g, rng)));
    if (hooks.daily) hooks.daily(L, d, out);
    if (L.phase === 'season') { if (!L.sched[L.at]) endSeason(L); } else after(L, list);
    if (L.phase === 'playoffs' && !L.lot && hooks.lottery && d >= lotteryDay(L.season)) hooks.lottery(L);
    L.day++;
    if (L.wire.length > 1400) L.wire.splice(0, L.wire.length - 1400);
    return { date: d, games: out };
  }

  function dress(L, t, g, rng) {
    const po = !!g.po, yesterday = L.teams[t].lastDay === g.d - DAY;
    let P = roster(L, t).filter(p => !p.inj && !(po && p.ct === 'T') && !(p.ct === 'T' && p.st.gp >= 50));
    const rest = [];
    if (!po && yesterday) P = P.filter(p => { if ((p.age >= 35 || p.h < 0.62) && p.r >= 78 && P.length - rest.length > 9 && rng() < 0.55) { rest.push(p.id); return false; } return true; });
    if (P.length < 8) P = roster(L, t).filter(p => !p.inj || p.inj.until - g.d < 4 * DAY);
    if (P.length < 8) P = roster(L, t).sort((a, b) => (a.inj ? a.inj.until : 0) - (b.inj ? b.inj.until : 0)).slice(0, 9);
    // Some nights the whole team can't miss, or can't buy one.
    const wet = gauss(rng) * 0.042;
    const list = P.map(p => {
      const c = form(L, p, card(L, p), rng, wet);
      p.mpg = p.st.gp ? p.st.b[B.sec] / 60 / p.st.gp : 20;
      // Anyone can be hurt on a given night; he leaves partway through.
      if (rng() < risk(p) * (po ? 0.75 : 1)) { c.hurt = hurt(p, rng); c.hurtAt = c.hurt.what === 'Illness' || rng() < 0.45 ? null : 0.1 + rng() * 0.8; }
      else if (rng() < knock(p, yesterday)) c.knock = bump(p, rng);
      delete p.mpg;
      return c;
    });
    return { list, rest, tired: yesterday };
  }

  function one(L, g, rng) {
    const H = dress(L, g.h, g, rng), A = dress(L, g.a, g, rng), TH = L.teams[g.h], TA = L.teams[g.a], po = !!g.po;
    const edge = (g.neutral ? 0 : po ? 2.5 : 2.3) + (['DEN', 'UTA'].includes(g.h) ? 0.6 : 0);
    const r = G.play({ id: g.h, players: H.list, adj: edge + TH.lift + (H.tired ? -1.1 : 0), pace: TH.pace }, { id: g.a, players: A.list, adj: TA.lift + (A.tired ? -1.1 : 0), pace: TA.pace }, { rng, base: L.base, big: po });
    TH.lastDay = TA.lastDay = g.d;
    const win = r.home.score > r.away.score ? g.h : g.a, lose = win === g.h ? g.a : g.h;
    // Stats.
    const key = po ? 'pst' : 'st', sides = [r.home, r.away];
    const sum = s => { const t = zero(); s.lines.forEach(x => x.l.forEach((v, i) => { t[i] += v; })); return t; };
    const tot = sides.map(sum);
    sides.forEach((s, k) => {
      const TS = L.teams[s.id][key], me = tot[k], op = tot[1 - k];
      TS.gp++; me.forEach((v, i) => { TS.b[i] += v; TS.o[i] += op[i]; }); TS.ps += s.poss; TS.po += sides[1 - k].poss;
      s.lines.forEach(x => {
        const p = L.players[x.id], S = p[key], l = x.l;
        if (!p.club) p.club = []; if (!po && p.club[p.club.length - 1] !== s.id) p.club.push(s.id);
        S.gp++; S.gs += x.st; l.forEach((v, i) => { S.b[i] += v; S.tm[i] += me[i]; S.op[i] += op[i]; }); x.on.forEach((v, i) => { S.on[i] += v; });
        S.ts += sides[1 - k].poss;
        if (p.run) p.run.left--; if (p.run3) p.run3.left--; if (p.rust && p.rust.left > 0) p.rust.left--;
        if (l[B.sec] >= 600) { p.l5 = (p.l5 || []).concat([[l[B.pts], l[B.fgm], l[B.fga]]]).slice(-5); streaks(L, p, s.id); }
        const tens = [l[B.pts], l[B.orb] + l[B.drb], l[B.ast], l[B.stl], l[B.blk]].filter(v => v >= 10).length;
        if (tens >= 2) S.dd++; if (tens >= 3) S.td++;
        if (!po) highs(L, g, p, l);
        else if (g.po.k === 's') tally(L, g, p, l);
        notable(L, g, p, l, s.id, r, win, tens);
      });
    });
    if (!po) I.add(L, g, r);
    // Injuries.
    [[H, g.h], [A, g.a]].forEach(([X, t]) => X.list.forEach(c => {
      if (c.knock) {
        const p = L.players[c.id], k = c.knock;
        if (!k.sit) p.nag = { what: k.what, until: g.d + k.days * DAY };
        else { p.inj = { what: k.what, from: g.d, until: g.d + (k.days + 1) * DAY }; L.inj.push([p.id, g.d, k.what, k.days]); }
      }
      if (!c.hurt) return;
      const p = L.players[c.id];
      p.inj = { what: c.hurt.what, from: g.d, until: g.d + (c.hurt.days + 1) * DAY };
      L.inj.push([p.id, g.d, c.hurt.what, c.hurt.days]);
      if (c.hurt.days >= 400 || (c.hurt.days >= 10 && p.r >= 80) || (c.hurt.days >= 3 && p.r >= 88)) say(L, 'Injury', t, `${p.n}: ${small(c.hurt.what)}. ${outlook(L, p)}.`, p.id, p.r >= 86 && c.hurt.days >= 14);
    }));
    // The result.
    const best = s => s.lines.slice().sort((x, y) => gmsc(y.l) - gmsc(x.l)).slice(0, 2).map(x => [x.id, x.l[B.pts], x.l[B.orb] + x.l[B.drb], x.l[B.ast], x.l[B.stl], x.l[B.blk]]);
    L.res[g.id] = { hs: r.home.score, as: r.away.score, q: [r.away.q, r.home.q], ot: r.ot, top: [best(r.away), best(r.home)] };
    if (!po) {
      const W = L.teams[win].rec, Z = L.teams[lose].rec, same = TEAMS[win][2] === TEAMS[lose][2], div = TEAMS[win][3] === TEAMS[lose][3];
      W.w++; Z.l++; if (win === g.h) { W.hw++; Z.al++; } else { W.aw++; Z.hl++; }
      if (same) { W.cw++; Z.cl++; } if (div) { W.dw++; Z.dl++; }
      const hi = Math.max(r.home.score, r.away.score), lo = Math.min(r.home.score, r.away.score);
      W.pf += hi; W.pa += lo; Z.pf += lo; Z.pa += hi;
      W.run = W.run > 0 ? W.run + 1 : 1; Z.run = Z.run < 0 ? Z.run - 1 : -1;
      W.last = (W.last + 'W').slice(-10); Z.last = (Z.last + 'L').slice(-10);
      L.h2h[`${win}${lose}`] = (L.h2h[`${win}${lose}`] || 0) + 1;
      W.top = Math.max(W.top || 0, W.run); Z.low = Math.min(Z.low || 0, Z.run);
      if (W.run >= 8 && (W.run === 8 || W.run % 5 === 0)) say(L, 'Streak', win, `${info(win).short} has won ${W.run} straight.`);
      if (Z.run <= -8 && (Z.run === -8 || Z.run % 5 === 0)) say(L, 'Streak', lose, `${info(lose).short} has lost ${-Z.run} straight.`);
    }
    return { g, r: { home: r.home, away: r.away, ot: r.ot, pbp: r.pbp }, rest: [...H.rest, ...A.rest] };
  }

  const gmsc = l => l[B.pts] + 0.4 * l[B.fgm] - 0.7 * l[B.fga] - 0.4 * (l[B.fta] - l[B.ftm]) + 0.7 * l[B.orb] + 0.3 * l[B.drb] + l[B.stl] + 0.7 * l[B.ast] + 0.7 * l[B.blk] - 0.4 * l[B.pf] - l[B.tov];
  function highs(L, g, p, l) {
    [['pts', l[B.pts]], ['reb', l[B.orb] + l[B.drb]], ['ast', l[B.ast]], ['tpm', l[B.tpm]], ['blk', l[B.blk]], ['stl', l[B.stl]]].forEach(([k, v]) => {
      const h = L.highs[k] || (L.highs[k] = []);
      if (h.length < 10 || v > h[h.length - 1][0]) { h.push([v, p.id, g.id]); h.sort((a, b) => b[0] - a[0]); if (h.length > 10) h.pop(); }
    });
  }
  function notable(L, g, p, l, t, r, win, tens) {
    const pts = l[B.pts], reb = l[B.orb] + l[B.drb], ast = l[B.ast], foe = info(t === g.h ? g.a : g.h).short, won = win === t ? 'a win over' : 'a loss to';
    const po = g.po ? ` in ${L.po && g.po.name ? g.po.name : 'the playoffs'}` : '';
    if (pts >= 45) say(L, 'Big night', t, `${p.n} scores ${pts} in ${won} ${foe}${po}.`, p.id, pts >= 50);
    else if (tens >= 3 && pts >= 25) say(L, 'Triple-double', t, `${p.n}: ${pts} points, ${reb} rebounds and ${ast} assists in ${won} ${foe}${po}.`, p.id, pts >= 35);
    else if (l[B.blk] >= 8) say(L, 'Big night', t, `${p.n} blocks ${l[B.blk]} shots in ${won} ${foe}.`, p.id);
    else if (reb >= 23) say(L, 'Big night', t, `${p.n} grabs ${reb} rebounds in ${won} ${foe}.`, p.id);
    else if (p.dr && p.dr[0] === L.season && pts >= 30) say(L, 'Rookie', t, `${p.n} scores ${pts} in ${won} ${foe}.`, p.id);
  }

  // Runs worth talking about.
  function streaks(L, p, t) {
    const l = p.l5;
    if (l.length < 5 || p.st.gp < 10) return;
    const h = heat(p), mark = h ? h.k : null;
    if (l.every(x => x[0] >= 30) && p.said !== '30') { p.said = '30'; say(L, 'Hot', t, `${p.n} has scored 30 or more in five straight.`, p.id, true); }
    else if (mark === 'hot' && h.d >= 7 && p.r >= 78 && p.said !== 'hot' && p.said !== '30') { p.said = 'hot'; say(L, 'Hot', t, `${p.n} is on a tear: ${h.pts} points on ${h.fg}% over his last five.`, p.id); }
    else if (mark === 'cold' && p.r >= 84 && p.said !== 'cold') { p.said = 'cold'; say(L, 'Cold', t, `${p.n} is in a slump: ${h.pts} points on ${h.fg}% over his last five.`, p.id); }
    else if (!mark) p.said = null;
  }

  // ---------- player of the week ----------
  function weekly(L, prev, d) {
    const mon = t => t - ((wd(t) + 6) % 7) * DAY;
    if (mon(prev) === mon(d)) return;
    const won = {}; L.weeks.forEach(x => { won[x.id] = (won[x.id] || 0) + 1; });
    const from = L.snap || {}, best = { East: null, West: null };
    Object.values(L.players).forEach(p => {
      if (!TEAMS[p.t] || !p.st.gp) return;
      const s0 = from[p.id] || [0, 0, 0, 0, 0], g = p.st.gp - s0[0];
      if (g < 2) return;
      const gs = gmsc(p.st.b) - s0[1], R = L.teams[p.t].rec, w = R.w - ((L.snapW || {})[p.t] || 0), v = gs / g + w * 1.6 - (won[p.id] || 0) * 1.7;   // voters spread it around
      const c = TEAMS[p.t][2];
      if (!best[c] || v > best[c].v) best[c] = { v, id: p.id, g, pts: (p.st.b[B.pts] - s0[2]) / g, reb: (p.st.b[B.orb] + p.st.b[B.drb] - s0[3]) / g, ast: (p.st.b[B.ast] - s0[4]) / g };
    });
    ['East', 'West'].forEach(c => { const x = best[c]; if (!x) return; const p = L.players[x.id]; L.weeks.push({ d, c, id: x.id, line: [x.pts, x.reb, x.ast].map(v => +v.toFixed(1)) }); say(L, 'Award', p.t, `${p.n} is the ${c}’s Player of the Week: ${x.pts.toFixed(1)} points, ${x.reb.toFixed(1)} rebounds, ${x.ast.toFixed(1)} assists.`, p.id); });
    L.snap = {}; L.snapW = {};
    Object.values(L.players).forEach(p => { if (p.st.gp) L.snap[p.id] = [p.st.gp, +gmsc(p.st.b).toFixed(1), p.st.b[B.pts], p.st.b[B.orb] + p.st.b[B.drb], p.st.b[B.ast]]; });
    ids().forEach(t => { L.snapW[t] = L.teams[t].rec.w; });
  }

  // ---------- player of the month ----------
  // October counts with November and April with March, the way the NBA does it.
  const MONTHS = { 11: 'October/November', 0: 'December', 1: 'January', 2: 'February', 3: 'March/April' };
  function monthly(L, d, name) {
    appraise(L);
    const from = L.msnap || {}, won = {}, best = {};
    L.months = L.months || [];
    L.months.forEach(m => m.win.forEach(w => { won[w.id] = (won[w.id] || 0) + 1; }));
    const most = Math.max(1, ...ids().map(t => { const q = L.teams[t].rec; return q.w + q.l - ((L.mteam || {})[t] || [0, 0])[1]; }));
    Object.values(L.players).forEach(p => {
      if (!TEAMS[p.t] || !p.st.gp) return;
      const a = from[p.id] || [0, 0, 0, 0, 0], g = p.st.gp - a[0];
      if (g < most * 0.6) return;
      const R = L.teams[p.t].rec, q = (L.mteam || {})[p.t] || [0, 0], tw = R.w - q[0], tg = R.w + R.l - q[1];
      const v = (gmsc(p.st.b) - a[1]) / g + (tg ? tw / tg : 0.5) * 13 - (won[p.id] || 0) * 1.6, c = TEAMS[p.t][2];
      const x = { v, id: p.id, c, g, w: tw, l: tg - tw, line: [(p.st.b[B.pts] - a[2]) / g, (p.st.b[B.orb] + p.st.b[B.drb] - a[3]) / g, (p.st.b[B.ast] - a[4]) / g].map(n => +n.toFixed(1)) };
      if (!best[c] || v > best[c].v) best[c] = x;
      if (p.exp === 0 && (!best[`${c}R`] || v > best[`${c}R`].v)) best[`${c}R`] = x;
    });
    const pick = k => ['East', 'West'].map(c => best[c + k]).filter(Boolean).map(({ v, ...x }) => x);
    const m = { d, name, win: pick(''), rook: pick('R') };
    if (m.win.length) {
      L.months.push(m);
      m.win.forEach(x => say(L, 'Award', L.players[x.id].t, `${L.players[x.id].n} is the ${x.c}’s Player of the Month for ${name}: ${x.line[0].toFixed(1)} points, ${x.line[1].toFixed(1)} rebounds, ${x.line[2].toFixed(1)} assists.`, x.id, true));
      m.rook.forEach(x => say(L, 'Award', L.players[x.id].t, `${L.players[x.id].n} is the ${x.c}’s Rookie of the Month for ${name}.`, x.id));
      moment(L, 'month', { i: L.months.length - 1 });
    }
    L.msnap = {}; L.mteam = {};
    Object.values(L.players).forEach(p => { if (p.st.gp) L.msnap[p.id] = [p.st.gp, +gmsc(p.st.b).toFixed(1), p.st.b[B.pts], p.st.b[B.orb] + p.st.b[B.drb], p.st.b[B.ast]]; });
    ids().forEach(t => { const q = L.teams[t].rec; L.mteam[t] = [q.w, q.w + q.l]; });
  }

  // ---------- award races ----------
  function per(L, p, key = 'st') {           // numbers a race or a table needs
    const S = p[key], g = Math.max(1, S.gp), b = S.b, m = b[B.sec] / 60, poss = Math.max(1, S.on[2]), dp = Math.max(1, S.on[3]);
    return { gp: S.gp, min: m / g, pts: b[B.pts] / g, reb: (b[B.orb] + b[B.drb]) / g, ast: b[B.ast] / g, stl: b[B.stl] / g, blk: b[B.blk] / g, gs: gmsc(b) / g, or: S.on[0] / poss * 100, dr: S.on[1] / dp * 100, net: S.on[0] / poss * 100 - S.on[1] / dp * 100 };
  }
  function races(L, final) {
    const lg = ids().reduce((n, t) => { const s = L.teams[t].st; n.p += s.o[B.pts]; n.q += s.po; return n; }, { p: 0, q: 0 }), DR = lg.q ? lg.p / lg.q * 100 : 115;
    const all = [];
    Object.values(L.players).forEach(p => {
      if (!TEAMS[p.t] || !p.st.gp) return;
      const T = L.teams[p.t], tg = T.rec.w + T.rec.l, x = per(L, p);
      if (x.min < 14) return;
      const share = p.st.gp / Math.max(1, tg), ok = final ? p.st.gp >= 65 : share >= 0.72 || tg < 12, w = pct(T.rec);
      const tdr = T.st.po ? T.st.o[B.pts] / T.st.po * 100 : DR;
      all.push({ p, x, ok, share, w, tdr });
    });
    const top = (list, f, n) => list.map(a => ({ id: a.p.id, v: f(a) })).sort((a, b) => b.v - a.v).slice(0, n);
    const avail = a => 0.55 + 0.45 * Math.min(1, a.share / 0.85);
    const E = a => a.p.e || [0, 0, 0];
    const mvp = a => (clamp(E(a)[2], -6, 11) * 0.5 + a.x.gs * (0.6 + 0.4 * Math.min(1, a.x.min / 34)) + clamp(a.x.net, -15, 18) * 0.1 + (a.w - 0.5) * 16) * avail(a);
    const dpoy = a => (a.x.stl * 1.8 + a.x.blk * 1.9 + a.x.reb * 0.07 + clamp(DR - a.x.dr, -8, 12) * 0.28 + (DR - a.tdr) * 0.4 + clamp(E(a)[1], -4, 6) * 0.9 + (a.w - 0.5) * 3) * avail(a) * Math.min(1, a.x.min / 27);
    const last = p => (p.hist || []).filter(h => h.gp >= 20).pop();
    const mip = a => { const h = last(a.p); return h ? (a.x.pts - h.pts) + 0.7 * (a.x.ast - h.ast) + 0.5 * (a.x.reb - h.reb) + (a.x.pts > 17 ? 1.5 : 0) : -99; };
    const O = all.filter(a => a.ok);
    const rook = all.filter(a => a.p.exp === 0 && (final ? a.p.st.gp >= 40 : a.share > 0.4));
    return {
      mvp: top(O.filter(a => a.x.min >= 24), mvp, 15),
      dpoy: top(O.filter(a => a.x.min >= 20), dpoy, 10),
      roy: top(rook, a => a.x.gs + a.x.min * 0.14 + a.w * 2, 10),
      smoy: top(O.filter(a => a.p.exp > 0 && a.p.st.gs < a.p.st.gp / 2 && a.x.min < 31), a => a.x.gs + a.x.pts * 0.25 + a.w * 4 - Math.max(0, a.p.age - 33) * 0.7, 5),
      mip: top(O.filter(a => a.p.exp >= 2 && a.p.age <= 29 && a.x.min >= 22 && last(a.p) && last(a.p).pts < 24), mip, 5),
      coy: ids().map(t => { const R = L.teams[t].rec, n = R.w + R.l; return { id: t, v: n ? (pct(R) * 82 - L.teams[t].exp) + Math.max(0, pct(R) - 0.5) * 26 : 0 }; }).sort((a, b) => b.v - a.v).slice(0, 5),
      all: O.length ? top(O.filter(a => a.x.min >= 20), mvp, 15) : []
    };
  }

  // ---------- All-Star ----------
  // Fan voting. Names, trophies and big markets pull votes as well as play;
  // the count is released three times before the starters are named.
  const FANS = { LAL: 3, GSW: 2.4, NYK: 2.2, BOS: 1.4, SAS: 1.4, DAL: 1.2, CHI: 1, MIA: 0.8, PHI: 0.8, BKN: 0.5, LAC: 0.5, HOU: 0.5 };
  function count(L, n) {
    const out = {}, scale = [1.05e6, 2.0e6, 3.1e6, 4.3e6][n];
    ['East', 'West'].forEach(c => {
      const list = Object.values(L.players).filter(p => TEAMS[p.t] && TEAMS[p.t][2] === c && p.st.gp >= 8).map(p => {
        const q = rngOf(`${L.seed}|fans|${p.id}`), love = gauss(q), swing = gauss(rngOf(`${L.seed}|fans|${n}|${p.id}`)), was = ((p.hon || []).find(h => h[0] === 'All-Star') || [0, []])[1].length;
        return { id: p.id, v: Math.exp(0.19 * (per(L, p).gs * 0.62 + (p.r - 80) * 0.36 + Math.min(12, was) * 0.5 + (FANS[p.t] || 0) + love * 1.3 + swing * 0.5)) };
      }).sort((a, b) => b.v - a.v).slice(0, 15);
      out[c] = list;
    });
    const top = Math.max(out.East[0].v, out.West[0].v);
    ['East', 'West'].forEach(c => { out[c] = out[c].map(x => [x.id, Math.round(x.v / top * scale * (0.985 + 0.03 * rngOf(`${n}|${x.id}`)()))]).sort((a, b) => b[1] - a[1]); });
    // A count only ever goes up: last week's votes stay in.
    const was = (L.votes || [])[n - 1];
    if (was) ['East', 'West'].forEach(c => {
      const had = new Map(was[c]), seen = new Set(out[c].map(x => x[0]));
      was[c].forEach(([id, v]) => { if (!seen.has(id)) out[c].push([id, v]); });
      out[c] = out[c].map(([id, v]) => [id, Math.max(v, Math.round((had.get(id) || 0) * (1.1 + 0.2 * rngOf(`${n}|more|${id}`)())))]).sort((a, b) => b[1] - a[1]).slice(0, 15);
    });
    return out;
  }
  function returns(L) {
    L.votes = L.votes || [];
    const i = L.votes.length, x = count(L, i), lead = x.East[0][1] > x.West[0][1] ? x.East[0] : x.West[0];
    L.votes.push({ d: L.date, ...x });
    say(L, 'All-Star', L.players[lead[0]].t, `${L.players[lead[0]].n} leads the ${['first', 'second', 'third'][i]} returns of All-Star voting with ${lead[1].toLocaleString('en-US')}.`, lead[0]);
    moment(L, 'votes', { i });
  }
  // Fans are half of the vote for the starters, players and media the rest.
  function starters(L) {
    L.star = { east: [], west: [], res: null, done: false };
    const last = count(L, 3); L.final = { d: L.date, ...last };
    ['East', 'West'].forEach(c => {
      const R = Object.values(L.players).filter(p => TEAMS[p.t] && TEAMS[p.t][2] === c && p.st.gp >= 15).map(p => ({ p, v: per(L, p).gs + (pct(L.teams[p.t].rec) - 0.5) * 7 + (p.r - 80) * 0.12 })).sort((a, b) => b.v - a.v);
      const fan = id => { const i = last[c].findIndex(x => x[0] === id); return i < 0 ? 16 : i + 1; };
      const list = R.slice(0, 20).map((x, i) => ({ id: x.p.id, s: fan(x.p.id) * 0.5 + (i + 1) * 0.5 })).sort((a, b) => a.s - b.s || fan(a.id) - fan(b.id)).slice(0, 5).map(x => x.id);
      L.star[c.toLowerCase()] = list;
      say(L, 'All-Star', L.players[list[0]].t, `${c} starters: ${list.map(i => L.players[i].n).join(', ')}.`, null, true);
    });
    moment(L, 'starters');
  }
  function reserves(L) {
    const R = Object.values(L.players).filter(p => TEAMS[p.t] && p.st.gp >= 18).map(p => ({ p, v: per(L, p).gs + (pct(L.teams[p.t].rec) - 0.5) * 9 })).sort((a, b) => b.v - a.v);
    L.star.res = {};
    ['East', 'West'].forEach(c => { const have = L.star[c.toLowerCase()], list = R.filter(x => TEAMS[x.p.t][2] === c && !have.includes(x.p.id)).slice(0, 7).map(x => x.p.id); L.star.res[c.toLowerCase()] = list; say(L, 'All-Star', L.players[list[0]].t, `${c} reserves: ${list.map(i => L.players[i].n).join(', ')}.`); });
    moment(L, 'reserves');
  }
  function contests(L, rng) {
    const P = Object.values(L.players).filter(p => TEAMS[p.t] && !p.inj && p.st.gp >= 20);
    const shoot = P.filter(p => p.st.b[B.tpa] >= 180).sort((a, b) => b.st.b[B.tpm] * b.pf[PF.p3] - a.st.b[B.tpm] * a.pf[PF.p3]).slice(0, 8);
    const round = list => list.map(p => ({ id: p.id, s: Math.round(clamp(40 * clamp((p.pf[PF.p3] - 0.3) * 1.6 + 0.48, 0.4, 0.68) + gauss(rng) * 3.4, 8, 37)) })).sort((a, b) => b.s - a.s);
    const r1 = round(shoot), f = round(r1.slice(0, 3).map(x => L.players[x.id]));
    if (f.length > 1 && f[0].s === f[1].s) f[0].s++;
    const fly = P.filter(p => p.age <= 26 && p.pos !== 'C' && p.r >= 72).sort((a, b) => (b.st.b[B.ra] / b.st.gp + b.pf[PF.blk]) - (a.st.b[B.ra] / a.st.gp + a.pf[PF.blk])).slice(0, 14).sort(() => rng() - 0.5).slice(0, 4);
    const dunk = fly.map(p => ({ id: p.id, s: +(84 + rng() * 15.5).toFixed(1) })).sort((a, b) => b.s - a.s);
    L.star.sat = { three: { r1, f }, dunk };
    if (f[0]) say(L, 'All-Star', L.players[f[0].id].t, `${L.players[f[0].id].n} wins the 3-Point Contest with ${f[0].s} in the final.`, f[0].id, true);
    if (dunk[0]) say(L, 'All-Star', L.players[dunk[0].id].t, `${L.players[dunk[0].id].n} wins the Dunk Contest.`, dunk[0].id, true);
    moment(L, 'saturday', { n: L.at || 0 });
  }
  function starGame(L, rng) {
    const S = L.star; if (!S.res) reserves(L);
    const side = c => {
      const all = S[c].concat(S.res[c]), ok = all.filter(i => !L.players[i].inj);
      const conf = c === 'east' ? 'East' : 'West', more = Object.values(L.players).filter(p => TEAMS[p.t] && TEAMS[p.t][2] === conf && !p.inj && !all.includes(p.id) && p.st.gp > 20).sort((a, b) => per(L, b).gs - per(L, a).gs);
      const fill = more.slice(0, all.length - ok.length).map(p => p.id);
      S.subs = Object.assign(S.subs || {}, { [c]: fill });
      return ok.concat(fill).map(i => { const q = card(L, L.players[i]); q.cap = 26; q.pf = q.pf.slice(); q.pf[PF.a3] = Math.min(0.8, q.pf[PF.a3] * 1.3); q.pf[PF.tov] *= 0.8; q.pf[PF.ftr] *= 0.3; q.pf[PF.pf] *= 0.3; q.v = (S[c].includes(i) ? 3 : 0) + q.v * 0.1; return q; });
    };
    const r = G.play({ id: 'WEST', players: side('west'), adj: 42, pace: 12 }, { id: 'EAST', players: side('east'), adj: 42, pace: 12 }, { rng, size: 12, base: { o: L.base.o - 8, d: L.base.d + 2 } });
    const win = r.home.score > r.away.score ? r.home : r.away, mvp = win.lines.slice().sort((a, b) => b.l[B.pts] + gmsc(b.l) - a.l[B.pts] - gmsc(a.l))[0];
    S.done = true; S.score = [r.away.score, r.home.score]; S.mvp = mvp.id; S.line = [mvp.l[B.pts], mvp.l[B.orb] + mvp.l[B.drb], mvp.l[B.ast]];
    say(L, 'All-Star', L.players[mvp.id].t, `${win.id === 'WEST' ? 'West' : 'East'} wins the All-Star Game ${Math.max(...S.score)}–${Math.min(...S.score)}. ${L.players[mvp.id].n} is MVP with ${S.line[0]}.`, mvp.id, true);
    moment(L, 'allstar');
    const g = { id: `${L.season}-star`, d: L.date, h: 'WEST', a: 'EAST', star: 1, m: 1200, tv: 'NBC' };
    L.res[g.id] = { hs: r.home.score, as: r.away.score, q: [r.away.q, r.home.q], ot: r.ot, top: [[], []] };
    return { g, r: { home: r.home, away: r.away, ot: r.ot, pbp: r.pbp }, rest: [] };
  }

  // ---------- the end of the regular season ----------
  function endSeason(L) {
    monthly(L, L.date, MONTHS[3]);
    const R = races(L, true), D = dates(L.season), id = k => R[k].map(x => x.id);
    const n = R.all.map(x => x.id), dd = id('dpoy'), rk = id('roy');
    const lead = k => { const q = Object.values(L.players).filter(p => TEAMS[p.t] && p.st.gp >= 58).sort((a, b) => per(L, b)[k] - per(L, a)[k])[0]; return q ? [q.id, +per(L, q)[k].toFixed(1)] : null; };
    L.awards = { mvp: R.mvp.slice(0, 5), dpoy: R.dpoy.slice(0, 5), roy: R.roy.slice(0, 5), smoy: R.smoy, mip: R.mip, coy: R.coy, nba: [n.slice(0, 5), n.slice(5, 10), n.slice(10, 15)], def: [dd.slice(0, 5), dd.slice(5, 10)], rook: [rk.slice(0, 5), rk.slice(5, 10)],
      lead: { pts: lead('pts'), reb: lead('reb'), ast: lead('ast'), stl: lead('stl'), blk: lead('blk') } };
    L.phase = 'playin';
    const pi = {}, next = [];
    const G_ = (key, h, a, off, name, m) => { const g = { id: `${L.season}-pi-${key}`, d: D.playin + off * DAY, h, a, m, tv: off ? 'ESPN' : 'Prime', po: { k: 'pi', key, name } }; next.push(g); return g; };
    ['East', 'West'].forEach((c, i) => {
      const S = standings(L, c); pi[c] = { seeds: S.slice(0, 10), s7: null, s8: null };
      G_(`${c[0]}1`, S[6], S[7], i, 'the play-in', 1170); G_(`${c[0]}2`, S[8], S[9], i, 'the play-in', i ? 1320 : 1320);
    });
    L.po = { pi, series: [], next, played: [], champ: null };
    say(L, 'Award', L.players[R.mvp[0].id].t, `${L.players[R.mvp[0].id].n} is the Most Valuable Player.`, R.mvp[0].id, true);
    [['dpoy', 'Defensive Player of the Year'], ['roy', 'Rookie of the Year'], ['smoy', 'Sixth Man of the Year'], ['mip', 'Most Improved Player']].forEach(([k, t]) => { const x = R[k][0]; if (x) say(L, 'Award', L.players[x.id].t, `${L.players[x.id].n} is ${t}.`, x.id); });
    const c = R.coy[0]; say(L, 'Award', c.id, `${L.teams[c.id].coach} of ${info(c.id).short} is Coach of the Year.`);
    moment(L, 'end'); moment(L, 'awards');
  }

  const ROUNDS = ['First round', 'Conference semifinals', 'Conference finals', 'NBA Finals'];
  function startSeries(L, round, conf, hi, lo, d, slot) {
    const s = { id: `${round}${conf ? conf[0] : 'F'}${slot}`, r: round, c: conf, slot, hi: hi.t, lo: lo.t, sh: hi.s, sl: lo.s, w: [0, 0], g: [] };
    L.po.series.push(s); nextGame(L, s, d); return s;
  }
  function nextGame(L, s, d) {
    const n = s.g.length + 1, home = [1, 2, 5, 7].includes(n) ? s.hi : s.lo, away = home === s.hi ? s.lo : s.hi;
    const w = wd(d), m = TEAMS[home][6] === 'PT' ? 1320 : w === 0 || w === 6 ? [780, 930, 1080, 1200][(s.slot + (s.c === 'West' ? 2 : 0)) % 4] : s.slot % 2 ? 1170 : 1200;
    const g = { id: `${L.season}-po-${s.id}-${n}`, d, h: home, a: away, m: s.r === 3 ? 1230 : m, tv: s.r === 3 ? 'ABC' : s.r === 2 ? (s.c === 'West' ? 'NBC' : 'ESPN') : ['ESPN', 'NBC', 'Prime', 'ABC'][(s.slot + n) % 4], po: { k: 's', s: s.id, n, name: `Game ${n}` } };
    s.g.push(g.id); L.po.next.push(g);
  }
  function after(L, list) {
    const P = L.po, D = dates(L.season);
    P.next = P.next.filter(g => !list.includes(g)); P.played.push(...list);
    const won = g => (L.res[g.id].hs > L.res[g.id].as ? g.h : g.a), lost = g => (won(g) === g.h ? g.a : g.h);
    if (L.phase === 'playin') {
      list.forEach(g => {
        const c = g.po.key[0] === 'E' ? 'East' : 'West', q = P.pi[c], n = g.po.key[1];
        if (n === '1') { q.s7 = won(g); q.l7 = lost(g); } else if (n === '2') q.w9 = won(g); else q.s8 = won(g);
        if (q.l7 && q.w9 && !q.g3) { q.g3 = `${L.season}-pi-${c[0]}3`; P.next.push({ id: q.g3, d: D.playin + 3 * DAY, h: q.l7, a: q.w9, m: c === 'East' ? 1170 : 1320, tv: 'Prime', po: { k: 'pi', key: `${c[0]}3`, name: 'the play-in' } }); }
      });
      if (P.pi.East.s8 && P.pi.West.s8) {
        L.phase = 'playoffs'; L.round = 0;
        ['East', 'West'].forEach((c, ci) => {
          const q = P.pi[c], t = q.seeds.slice(0, 6).concat(q.s7, q.s8), s = i => ({ t: t[i - 1], s: i });
          [[1, 8], [4, 5], [3, 6], [2, 7]].forEach(([a, b], i) => startSeries(L, 0, c, s(a), s(b), D.r1 + ((i + ci) % 2) * DAY, i));
        });
        moment(L, 'bracket');
      }
      return;
    }
    list.forEach(g => {
      const s = P.series.find(x => x.id === g.po.s), i = won(g) === s.hi ? 0 : 1;
      s.w[i]++;
      if (s.w[i] === 4) {
        s.win = won(g); s.end = g.d;
        say(L, 'Playoffs', s.win, `${info(s.win).short} ${s.w[1 - i] === 0 ? 'sweeps' : 'beats'} ${info(s.win === s.hi ? s.lo : s.hi).short}${s.w[1 - i] ? ` in ${4 + s.w[1 - i]}` : ''}${s.r === 3 ? ' and wins the NBA championship' : s.r === 2 ? ` and wins the ${s.c}` : ''}.`, null, s.r >= 2);
        if (s.r === 3) finish(L, s); else if (s.r === 2) s.mvp = seriesMvp(L, s);
      } else nextGame(L, s, g.d + (s.r === 3 && (s.g.length === 2 || s.g.length === 4) ? 3 : s.r === 3 && s.g.length === 5 ? 3 : 2) * DAY);
    });
    if (L.phase === 'playoffs' && !P.next.length) {
      const r = L.round, now = P.series.filter(s => s.r === r), last = Math.max(...now.map(s => s.end));
      const seed = (s, t) => (t === s.hi ? { t, s: s.sh } : { t, s: s.sl });
      const order = (x, y) => (x.s < y.s ? [x, y] : [y, x]);
      if (r < 2) {
        const start = Math.max([D.r2, D.cf][r], last + 2 * DAY);
        ['East', 'West'].forEach((c, ci) => {
          const S = now.filter(s => s.c === c).sort((a, b) => a.slot - b.slot);
          for (let i = 0; i < S.length; i += 2) { const [hi, lo] = order(seed(S[i], S[i].win), seed(S[i + 1], S[i + 1].win)); startSeries(L, r + 1, c, hi, lo, start + ((i / 2 + ci) % 2) * DAY, i / 2); }
        });
      } else {
        const [a, b] = now.map(s => seed(s, s.win)), R = t => L.teams[t.t].rec;
        const top = R(a).w > R(b).w || (R(a).w === R(b).w && (L.h2h[`${a.t}${b.t}`] || 0) >= (L.h2h[`${b.t}${a.t}`] || 0)) ? [a, b] : [b, a];
        startSeries(L, 3, null, top[0], top[1], Math.max(D.finals, last + 3 * DAY), 0);
        moment(L, 'finals');
      }
      L.round++;
    }
  }
  // Each player's running line in a conference final or the Finals, kept with
  // the series, and the best of them on the winning side.
  function tally(L, g, p, l) {
    const s = L.po.series.find(x => x.id === g.po.s);
    if (!s || s.r < 2) return;
    const q = (s.t = s.t || {})[p.id] || (s.t[p.id] = [0, 0, 0, 0, 0]);
    q[0] = +(q[0] + gmsc(l)).toFixed(1); q[1]++; q[2] += l[B.pts]; q[3] += l[B.orb] + l[B.drb]; q[4] += l[B.ast];
  }
  function seriesMvp(L, s) {
    const b = Object.entries(s.t || {}).filter(([id]) => L.players[id].t === s.win).sort((a, c) => c[1][0] - a[1][0])[0];
    return b ? { id: b[0], line: [b[1][2], b[1][3], b[1][4]].map(x => +(x / b[1][1]).toFixed(1)) } : null;
  }
  function finish(L, s) {
    s.mvp = seriesMvp(L, s);
    L.po.champ = s.win; L.phase = 'over';
    const lose = s.win === s.hi ? s.lo : s.hi, a = L.awards;
    if (s.mvp) say(L, 'Award', s.win, `${L.players[s.mvp.id].n} is Finals MVP: ${s.mvp.line[0]} points, ${s.mvp.line[1]} rebounds, ${s.mvp.line[2]} assists.`, s.mvp.id, true);
    moment(L, 'champion'); moment(L, 'expansion');
    L.seasons = L.seasons.filter(x => x.y !== L.label).concat({ y: L.label, champ: s.win, runner: lose, score: `4-${Math.min(...s.w)}`, mvp: L.players[a.mvp[0].id].n, fmvp: s.mvp ? L.players[s.mvp.id].n : '', dpoy: L.players[a.dpoy[0].id].n, roy: L.players[a.roy[0].id].n, pts: a.lead.pts ? [L.players[a.lead.pts[0]].n, a.lead.pts[1]] : null });
  }

  const api = { TEAMS, era, freshTeam, newSeason, hooks, deadlineDay, lotteryDay, info, ids, dates, DAY, makeSchedule, create, upgrade, seen, appraise, pathOf, homeOf, impact: I, nextDate, playDay, gamesOn, standings, clinched, gb, pct, races, per, gmsc, outlook, small, strength, moment, roster, talent, heat, arcOf, ROUNDS, stat, zero };
  root.NBASeason = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

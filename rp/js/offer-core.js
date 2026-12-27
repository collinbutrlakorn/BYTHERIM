// ============================================================
// Who recruits whom.
//
// Every prospect has offers and a short list, and they should look like a
// real recruit's: schools at his level, mostly near home or ones that play
// the way he does. This module knows where each program is, what it's
// known for, and how well it fits a player. The NCAA RP weighs that fit
// when it recruits (recruit-live.js); the Recruiting page fills in any
// player the sheet and the sim haven't given lists to.
//
// Pure functions, the same answer every time for the same player.
// ============================================================
(function (root) {
  'use strict';
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  function hash(str) {
    let h = 2166136261;
    const s = String(str);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  const roll = key => (hash(key) % 100003) / 100003;

  // Where every program is.
  const BY_STATE = {
    AL: 'UAB,Alabama,Auburn,Alabama A&M,Alabama State,Jacksonville State,Samford,South Alabama,Troy,North Alabama',
    AR: 'Arkansas,Arkansas State,Arkansas-Pine Bluff,Central Arkansas,Little Rock',
    AZ: 'Arizona,Arizona State,Grand Canyon,Northern Arizona',
    CA: "Cal,Stanford,UCLA,USC,California Baptist,Cal Poly,CSU Bakersfield,Cal State Fullerton,Cal State Northridge,Long Beach State,Sacramento State,UC Irvine,UC Riverside,UC San Diego,UC Santa Barbara,San Jose State,UC Davis,Fresno State,San Diego State,Loyola Marymount,Pacific,Pepperdine,Saint Mary's,San Diego,San Francisco,Santa Clara",
    CO: 'Colorado,Northern Colorado,Air Force,Colorado State,Denver',
    CT: 'Connecticut,Fairfield,Quinnipiac,Sacred Heart,Yale,Central Connecticut,New Haven',
    DC: 'George Washington,Georgetown,American,Howard',
    DE: 'Delaware,Delaware State',
    FL: 'Florida Atlantic,South Florida,Florida State,Miami,Florida Gulf Coast,Jacksonville,North Florida,Stetson,West Florida,UCF,FIU,Florida,Bethune-Cookman,Florida A&M',
    GA: 'Georgia Tech,Kennesaw State,Georgia,Mercer,Georgia Southern,Georgia State,West Georgia',
    HI: 'Hawaii',
    IA: 'Iowa,Iowa State,Drake,Northern Iowa',
    ID: 'Idaho,Idaho State,Boise State',
    IL: 'Loyola Chicago,DePaul,Illinois,Northwestern,Northern Illinois,Bradley,Illinois State,Southern Illinois,Illinois Chicago,Chicago State,Eastern Illinois,SIU Edwardsville,Western Illinois',
    IN: 'Notre Dame,Butler,Indiana,Purdue,IU Indy,Purdue Fort Wayne,Ball State,Evansville,Indiana State,Southern Indiana,Valparaiso',
    KS: 'Wichita State,Kansas,Kansas State',
    KY: 'Louisville,Bellarmine,Northern Kentucky,Morehead State,Murray State,Kentucky,Eastern Kentucky,Western Kentucky',
    LA: 'Tulane,LSU,LSU New Orleans,McNeese State,Nicholls State,Northwestern State,Southeastern Louisiana,Grambling State,Southern,Louisiana,Louisiana-Monroe,Louisiana Tech',
    MA: 'Boston College,UMass Lowell,Northeastern,Harvard,Merrimack,UMass,Stonehill,Boston,Holy Cross',
    MD: "UMBC,Maryland,Towson,Loyola Maryland,Navy,Coppin State,Morgan State,UMES,Mount St. Mary's",
    ME: 'Maine',
    MI: 'Michigan,Michigan State,Detroit Mercy,Oakland,Central Michigan,Eastern Michigan,Western Michigan',
    MN: 'Minnesota,St. Thomas',
    MO: 'Missouri,Missouri State,Saint Louis,Lindenwood,Southeast Missouri,Kansas City',
    MS: 'Southern Miss,Ole Miss,Mississippi State,Alcorn State,Jackson State,Mississippi Valley State',
    MT: 'Montana,Montana State',
    NC: 'Charlotte,East Carolina,Duke,North Carolina,NC State,Wake Forest,Davidson,Queens of Charlotte,Gardner-Webb,High Point,UNC Asheville,Campbell,Elon,North Carolina A&T,UNCW,NCCU,Appalachian State,UNCG,Western Carolina',
    ND: 'North Dakota,North Dakota State',
    NE: 'Creighton,Nebraska,Nebraska Omaha',
    NH: 'New Hampshire,Dartmouth',
    NJ: "NJIT,Rutgers,Seton Hall,Monmouth,Princeton,Rider,Saint Peter's,Fairleigh Dickinson",
    NM: 'New Mexico,New Mexico State',
    NV: 'UNLV,Nevada',
    NY: "Albany,Binghamton,Syracuse,Fordham,St. Bonaventure,St. John's,Hofstra,Stony Brook,Columbia,Cornell,Canisius,Iona,Manhattan,Marist,Niagara,Siena,Buffalo,Le Moyne,Long Island,Wagner,Army,Colgate",
    OH: 'Cincinnati,Xavier,Dayton,Cleveland State,Wright State,Youngstown State,Akron,Bowling Green,Kent State,Miami (OH),Ohio,Toledo,Ohio State',
    OK: 'Tulsa,Oklahoma State,Oklahoma,Oral Roberts',
    OR: 'Oregon,Portland State,Portland,Oregon State',
    PA: "Temple,Pitt,Duquesne,La Salle,Saint Joseph's,Villanova,Penn State,Drexel,Pennsylvania,Robert Morris,Mercyhurst,Bucknell,Lafayette,Lehigh",
    RI: 'Bryant,Rhode Island,Providence,Brown',
    SC: 'Clemson,Charleston Southern,Presbyterian,USC Upstate,Winthrop,Charleston,SC State,South Carolina,Citadel,Furman,Wofford,Coastal Carolina',
    SD: 'South Dakota,South Dakota State',
    TN: 'Memphis,Lipscomb,Middle Tennessee,UT Martin,Tennessee State,Tennessee,Vanderbilt,Chattanooga,ETSU,Tennessee Tech,Austin Peay State,Belmont',
    TX: 'North Texas,Rice,UTSA,SMU,Baylor,Houston,TCU,Texas Tech,Sam Houston State,Texas,Texas A&M,East Texas A&M,Houston Christian,Incarnate Word,Lamar,Stephen F. Austin,Texas A&M-Corpus Christi,UTRGV,Prairie View A&M,Texas Southern,Abilene Christian,Tarleton State,UT Arlington,Texas State,UTEP',
    UT: 'Southern Utah,Utah Tech,Weber State,BYU,Utah,Utah Valley,Utah State',
    VA: 'Virginia,Virginia Tech,George Mason,Richmond,VCU,Longwood,Radford,Hampton,Liberty,William & Mary,James Madison,Old Dominion,VMI,Norfolk State',
    VT: 'Vermont',
    WA: 'Washington,Eastern Washington,Washington State,Gonzaga,Seattle',
    WI: 'Marquette,Wisconsin,Milwaukee,Green Bay',
    WV: 'West Virginia,Marshall',
    WY: 'Wyoming'
  };
  const SCHOOL_STATE = {};
  Object.entries(BY_STATE).forEach(([st, list]) => list.split(',').forEach(n => { SCHOOL_STATE[n] = st; }));

  // Roughly where each state's people are.
  const XY = { AL: [33, -86.8], AK: [61.2, -149.9], AZ: [33.6, -112], AR: [34.9, -92.4], CA: [35.6, -119.4], CO: [39.6, -105], CT: [41.5, -72.8], DC: [38.9, -77], DE: [39.3, -75.6], FL: [27.8, -81.6], GA: [33.4, -84.1], HI: [21.3, -157.8], ID: [43.8, -115.6], IL: [41.3, -88.4], IN: [40, -86.3], IA: [41.9, -93.1], KS: [38.5, -96.9], KY: [37.8, -85.2], LA: [30.7, -91.3], ME: [44.3, -69.8], MD: [39.1, -76.8], MA: [42.3, -71.4], MI: [42.7, -84], MN: [45, -93.5], MS: [32.5, -89.7], MO: [38.4, -92.1], MT: [46.5, -111.5], NE: [41.1, -96.9], NV: [36.5, -115.5], NH: [43.1, -71.5], NJ: [40.4, -74.4], NM: [35, -106.4], NY: [41.6, -74.4], NC: [35.6, -79.6], ND: [47.3, -99], OH: [40.2, -82.8], OK: [35.6, -96.9], OR: [44.9, -122.8], PA: [40.5, -77], RI: [41.8, -71.4], SC: [34, -81], SD: [44, -97.8], TN: [35.8, -86.4], TX: [31, -97.4], UT: [40.4, -111.9], VT: [44.1, -72.8], VA: [37.8, -77.8], WA: [47.4, -121.8], WV: [38.8, -80.8], WI: [43.5, -89], WY: [42, -107] };
  function miles(a, b) {
    const p = XY[a], q = XY[b];
    if (!p || !q) return null;
    const dy = (p[0] - q[0]) * 69, dx = (p[1] - q[1]) * 69 * Math.cos((p[0] + q[0]) * Math.PI / 360);
    return Math.hypot(dx, dy);
  }

  // What programs are known for. shoot: spacing and threes; pace: up and
  // down; post: plays through bigs; guard: guards thrive; defense; athlete:
  // length and transition; skill: develops wings.
  const KNOWN = {
    shoot: 'Alabama,BYU,Creighton,Illinois,Florida,Louisville,Davidson,Furman,Samford,Colgate,Belmont,Iowa,Vermont,Drake,Butler,Ohio State,Vanderbilt,Princeton,Yale',
    pace: 'Alabama,Arkansas,Auburn,Arizona,North Carolina,Kentucky,BYU,Gonzaga,Iowa,Ole Miss,LSU,Memphis,UNLV,Grand Canyon,TCU,Georgia,Louisville,Missouri,Indiana',
    post: "Purdue,Kansas,Arizona,Gonzaga,Michigan,North Carolina,Duke,Connecticut,Florida,Indiana,Wisconsin,Saint Mary's,Utah State,Kansas State,Texas A&M",
    guard: "Kentucky,Villanova,Marquette,Baylor,Houston,Illinois,Arkansas,Connecticut,St. John's,Alabama,Memphis,NC State,Providence,Dayton,Temple,Arizona State",
    defense: "Houston,Tennessee,Virginia,Iowa State,Michigan State,San Diego State,Texas Tech,St. John's,Clemson,Saint Mary's,VCU,Cincinnati,West Virginia,Rutgers",
    athlete: 'Auburn,Arkansas,LSU,Memphis,Florida State,Georgia,Oregon,Miami,Texas A&M,Michigan State,USC,Arizona State,Cincinnati,UCF',
    skill: 'Duke,Connecticut,Virginia,Wisconsin,Purdue,Davidson,Dayton,Nevada,Villanova,Michigan,UCLA,Stanford,Wake Forest,Northwestern'
  };
  const TAGS = Object.keys(KNOWN);
  const STYLE = {};
  Object.entries(KNOWN).forEach(([tag, list]) => list.split(',').forEach(n => { (STYLE[n] = STYLE[n] || []).push(tag); }));
  // A program without a reputation still has a way it plays.
  function styleOf(school) {
    if (STYLE[school]) return STYLE[school];
    const a = hash(`style|${school}`) % TAGS.length, b = (a + 1 + hash(`style2|${school}`) % (TAGS.length - 1)) % TAGS.length;
    return [TAGS[a], TAGS[b]];
  }

  // Sheet names for a school, resolved to the one the game uses.
  let ALIAS = null;
  const keyOf = v => String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  function canon(name) {
    if (SCHOOL_STATE[name]) return name;
    if (!ALIAS) {
      ALIAS = {};
      const list = typeof TeamsMaster !== 'undefined' ? TeamsMaster : root.TeamsMaster || [];
      list.forEach(t => [t.name].concat(t.aliases || []).forEach(a => { ALIAS[keyOf(a)] = t.name; }));
      Object.keys(SCHOOL_STATE).forEach(n => { ALIAS[keyOf(n)] = n; });
      Object.assign(ALIAS, { uconn: 'Connecticut', unc: 'North Carolina', pittsburgh: 'Pitt', california: 'Cal', ncstate: 'NC State', olemiss: 'Ole Miss' });
    }
    return ALIAS[keyOf(name)] || name;
  }
  const stateOf = school => SCHOOL_STATE[canon(school)] || '';

  // ---------- the player ----------
  const stateIn = town => ((String(town || '').match(/,\s*([A-Z]{2})$/) || [])[1]) || '';
  // Where he's from: his hometown, else the state he's listed in. '' abroad.
  function homeOf(r) {
    const t = String(r.hometown || '').trim();
    const st = stateIn(t);
    if (XY[st]) return st;
    if (t && /,/.test(t) && !/,\s*(USA|United States)$/i.test(t)) return '';
    const s = String(r.state || '').toUpperCase();
    return XY[s] ? s : '';
  }
  const num = v => { const n = parseFloat(v); return isFinite(n) ? n : 0; };
  // How he plays, as the same tags.
  function tagsOf(r) {
    const pos = String(r.pos || '').toUpperCase().split(/[\/,]/)[0];
    const big = pos === 'PF' || pos === 'C' || /^F\/C/i.test(String(r.pos));
    const guard = ['PG', 'CG', 'SG', 'G'].includes(pos);
    const st = (r.stats && (r.stats.hs && r.stats.hs.gp ? r.stats.hs : r.stats.aau)) || (r.written && (r.written.hs || r.written.aau)) || null;
    const line = Array.isArray(st) ? null : st;
    const words = [].concat(r.strengths || [], (r.scout && r.scout.strengths) || []).join(', ').toLowerCase();
    const tags = [];
    const shooter = r.sh > 0 || /shoot|shooter|range|three|3p|perimeter/.test(words) || (line && num(line.fg3) >= 35 && num(line.fga3) >= 4);
    if (shooter) tags.push('shoot');
    if (big) tags.push('post');
    if (pos === 'PG' || pos === 'CG' || (guard && line && num(line.apg) >= 4.5)) tags.push('guard');
    if (/athlet|explosive|transition|leap|bounce|speed|quick/.test(words)) tags.push('athlete', 'pace');
    if (/defen|rim protect|shot.?block|disrupt|motor/.test(words) || (line && (num(line.bpg) >= 2 || num(line.spg) >= 2.3))) tags.push('defense');
    if (!big && !guard) tags.push('skill');
    if (guard && line && num(line.ppg) >= 22) tags.push('pace');
    return tags.length ? [...new Set(tags)] : [guard ? 'guard' : 'skill'];
  }

  // The prestige a player of this rating is recruited at.
  const targetLevel = rating => clamp(44 + ((Number(rating) || 76) - 76) * 3.4, 25, 108);

  // What draws this player to this program apart from its level: how close
  // it is, whether it suits how he plays, and his own taste. About 0.3 to 8.
  function fit(r, school, tags) {
    const name = canon(school), from = homeOf(r), rank = Number(r.rank || r.rsci) || 999;
    let near = 1;
    const d = from ? miles(from, SCHOOL_STATE[name]) : null;
    if (d != null) near = d < 1 ? 4.2 : d < 300 ? 2.4 : d < 650 ? 1.4 : d < 1100 ? 0.8 : 0.45;
    // The very best are recruited, and go, anywhere.
    if (rank <= 25) near = Math.sqrt(near);
    const mine = tags || tagsOf(r), theirs = styleOf(name);
    const style = clamp(1 + 0.55 * theirs.filter(t => mine.includes(t)).length, 1, 2.1);
    const taste = 0.75 + roll(`${r.name}|${name}`) * 0.55;
    return near * style * taste * taste;
  }

  // ---------- the lists ----------
  // Every program with its prestige.
  let POOL = null;
  function pool() {
    if (POOL) return POOL;
    const list = typeof TeamsMaster !== 'undefined' ? TeamsMaster : root.TeamsMaster || [];
    POOL = list.map(t => ({ name: t.name, prestige: root.Prestige ? root.Prestige.historyScore(t.name, t.conference) : 50 }));
    return POOL;
  }
  // How many programs come calling for a player of this standing.
  function offerCount(r) {
    const rank = Number(r.rank) || 999, g = Number(r.rating) || 70;
    const [lo, hi] = rank <= 10 ? [13, 17] : rank <= 50 ? [11, 15] : rank <= 150 ? [9, 13] : g >= 78 ? [7, 11] : g >= 70 ? [5, 8] : [3, 6];
    return lo + Math.floor(roll(`count|${r.name}`) * (hi - lo + 1));
  }
  // Everyone who will offer him by the end, in the order the offers come:
  // schools near home tend to be early.
  function allOffers(r, schools) {
    const list = schools || pool(), tags = tagsOf(r), T = targetLevel(r.rating);
    // Below the level anyone is recruited at, the small programs are it.
    const level = s => {
      const d = s.prestige - Math.max(T, 36);
      return Math.exp(-(d * d) / (2 * 11 * 11));
    };
    const picked = list
      .map(s => ({ s, w: level(s) * fit(r, s.name, tags) }))
      .filter(x => x.w > 1e-6)
      // Weighted draw without replacement, the same every time.
      .map(x => ({ ...x, key: Math.pow(roll(`offer|${r.name}|${x.s.name}`), 1 / x.w) }))
      .sort((a, b) => b.key - a.key)
      .slice(0, offerCount(r));
    const from = homeOf(r);
    return picked
      .map(x => ({ name: x.s.name, when: roll(`when|${r.name}|${x.s.name}`) - (from && SCHOOL_STATE[x.s.name] === from ? 0.45 : 0) }))
      .sort((a, b) => a.when - b.when)
      .map(x => x.name);
  }

  // t: years into high school (0 as a freshman; below 0, not there yet).
  function stageOf(t) {
    if (t < 0) return { share: 0.18, size: 3, title: 'Early interest' };
    if (t < 1) return { share: 0.35, size: 5, title: 'Early interest' };
    if (t < 2) return { share: 0.6, size: 10, title: 'Top' };
    if (t < 3) return { share: 0.85, size: 8, title: 'Top' };
    return { share: 1, size: 5, title: 'Top' };
  }

  // His offers and short list today. opts: { t, commit, offers (already on
  // record), list ({ title, schools } already on record), schools (the
  // pool, for tests) }. What's on record is kept; this fills in around it.
  function listsFor(r, opts = {}) {
    const t = opts.t != null ? opts.t : 3;
    const stage = stageOf(t);
    const commit = opts.commit || '';
    const record = [...new Set((opts.offers || []).filter(Boolean))];
    const kept = opts.list && opts.list.schools && opts.list.schools.length ? opts.list : null;
    const full = allOffers(r, opts.schools);
    const want = Math.max(2, Math.round(offerCount(r) * stage.share));
    const offers = [...new Set(record.concat(kept ? kept.schools : [], commit ? [commit] : []))];
    const have = new Set(offers.map(canon));
    for (const s of full) {
      if (offers.length >= want) break;
      if (!have.has(s)) { offers.push(s); have.add(s); }
    }
    if (kept) return { offers, list: kept };
    // The short list: the ones that suit him best, at his level first.
    const tags = tagsOf(r), T = targetLevel(r.rating);
    const prestige = new Map((opts.schools || pool()).map(s => [s.name, s.prestige]));
    const score = s => {
      const p = prestige.get(canon(s));
      const d = (p == null ? T : p) - Math.max(T, 36);
      return Math.exp(-(d * d) / (2 * 16 * 16)) * fit(r, s, tags);
    };
    const size = Math.min(stage.size, offers.length);
    let top = offers.slice().sort((a, b) => score(b) - score(a)).slice(0, size);
    if (commit && !top.includes(commit)) top = [commit].concat(top.slice(0, size - 1));
    else if (commit) top = [commit].concat(top.filter(s => s !== commit));
    const title = commit && t >= 2 ? `Final ${top.length}` : stage.title === 'Top' ? `Top ${top.length}` : stage.title;
    return { offers, list: top.length ? { title, schools: top } : null };
  }

  const api = { SCHOOL_STATE, stateOf, styleOf, homeOf, tagsOf, fit, miles, canon, allOffers, offerCount, stageOf, listsFor, targetLevel };
  root.OfferCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

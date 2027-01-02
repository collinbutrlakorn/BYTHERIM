// ============================================================
// The pre-draft cycle: declarations -> combine -> lottery -> workouts
// -> withdrawal deadline -> draft night.
//
// Shared by the Draft RP (which runs it against the save in this browser)
// and the NCAA RP (which runs it headless in tests, and reads the result).
// Pure logic: no DOM, no storage. Callers pass a context and apply the
// patch that comes back.
//
// Everything here is derived from what the universe already knows about
// a player — his measurements, the sheet's Attributes / Athleticism
// columns, the recruiting database's scouting text, his playstyle and his
// college numbers — plus controlled randomness, so a combine is never a
// coin flip but never a formality either.
// ============================================================

(function () {
  const root = typeof window !== 'undefined' ? window : globalThis;
  const DC = root.DraftCore || (typeof require === 'function' ? require('./draft-core.js') : null);
  const NB = root.NBACore || (typeof require === 'function' ? require('./nba-core.js') : null);

  // Stage order. `cycle.stage` is the last step that has happened.
  const STAGES = [
    { key: 'declared', label: 'Declarations', verb: 'Declarations are in' },
    { key: 'combine',  label: 'Combine',      verb: 'Run the Draft Combine' },
    { key: 'workouts', label: 'Workouts',     verb: 'Start Team Workouts' },
    { key: 'deadline', label: 'Deadline',     verb: 'Withdrawal Deadline' },
    { key: 'complete', label: 'Draft Night',  verb: 'Start Draft Night' }
  ];
  const ORDER = STAGES.map(s => s.key);

  // The lottery is drawn in May, before any of this. (Saves from when it was a
  // step of its own go on from the combine.)
  function stageIndex(key) { const i = ORDER.indexOf(key === 'lottery' ? 'combine' : key); return i < 0 ? 0 : i; }
  function nextStage(key) { return STAGES[stageIndex(key) + 1] || null; }

  // ---------- small helpers ----------

  // FNV-1a -> [0, 1). Stable per string, so a player's personality and
  // body don't change between loads or seasons.
  function hash01(str) {
    let h = 2166136261;
    const s = String(str);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return ((h >>> 0) % 100000) / 100000;
  }
  function seeded(seedText) {
    let a = Math.floor(hash01(seedText) * 4294967296) >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Roughly normal, mean 0, sd 1.
  function gauss(rng) { return (rng() + rng() + rng() + rng() - 2) * 1.73; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function num(v, d = 0) { const n = parseFloat(v); return isNaN(n) ? d : n; }
  function r2(v, step) { return Math.round(v / step) * step; }

  function inches(ht) {
    if (DC && DC.parseHeightInches) return DC.parseHeightInches(ht);
    const m = String(ht || '').match(/(\d+)\s*['’-]\s*(\d+(?:\.\d+)?)?/);
    return m ? parseInt(m[1], 10) * 12 + parseFloat(m[2] || '0') : null;
  }
  // 80.25 -> 6'8.25"
  function fmtIn(v) {
    if (v == null || isNaN(v)) return '—';
    const ft = Math.floor(v / 12);
    let rest = Math.round((v - ft * 12) * 4) / 4;
    const txt = rest % 1 === 0 ? String(rest) : rest.toFixed(2).replace(/0$/, '');
    return `${ft}'${txt}"`;
  }

  function group(pos) {
    const p = String(pos || '').toUpperCase();
    if (['PG', 'SG', 'G', 'CG'].includes(p)) return 'guard';
    if (['PF', 'C', 'F/C'].includes(p)) return 'big';
    return 'wing';
  }
  const GROUP_LABEL = { guard: 'guards', wing: 'wings', big: 'bigs' };

  // Everything written about a player, lower-cased: the roster sheet's
  // Attributes column plus the recruiting database's report.
  function scoutText(p) {
    const s = p.scout || {};
    const picks = (p.traits && p.traits.strengths) || [];
    return [p.attributes, s.scouting, s.strengths, s.weaknesses, ...picks].filter(Boolean).join(' | ').toLowerCase();
  }
  function weakText(p) {
    const picks = (p.traits && p.traits.weaknesses) || [];
    return [(p.scout || {}).weaknesses, ...picks].filter(Boolean).join(' | ').toLowerCase();
  }
  function has(text, ...words) { return words.some(w => text.includes(w)); }

  // ---------- the athlete ----------

  // Five traits on a 0-100 scale. The sheet's Athleticism column is the
  // strongest signal when it's there; otherwise playstyle, production and
  // scouting language build the picture.
  function athleteProfile(p) {
    const g = group(p.pos);
    const text = scoutText(p);
    const weak = weakText(p);
    const st = p.stats || {};
    const arche = (p.playstyle && p.playstyle.archetype) || '';
    const noise = k => (hash01(`${p.id}|${k}`) - 0.5) * 16;

    // The sheet grades athleticism against D1 players (C+ = 75 = typical);
    // combine numbers are graded against draft prospects, where the
    // typical tester sits nearer 58.
    const base = p.athleticism ? clamp(58 + (num(p.athleticism) - 75) * 1.1, 30, 99)
      : 56 + ({ slasher: 11, rollBig: 8, defender: 8, primaryScorer: 4, playmaker: 2, connector: 0, shooter: -4, postHub: -7 }[arche] || 0)
           + (num(p.rating, 72) - 75) * 0.35;

    const prof = {
      explosive: base, speed: base, agility: base, strength: base, motor: 55
    };
    // Size shapes the profile: guards are quicker, bigs stronger.
    if (g === 'guard') { prof.speed += 7; prof.agility += 7; prof.strength -= 9; }
    if (g === 'big') { prof.speed -= 7; prof.agility -= 9; prof.strength += 10; prof.explosive -= 2; }

    // What the numbers say he does.
    if (num(st.blkPct) >= 7) prof.explosive += 5;
    if (num(st.stlPct) >= 2.8) { prof.agility += 4; prof.speed += 2; }
    if (num(st.orebPct) >= 10) { prof.motor += 8; prof.explosive += 3; }
    if (num(st.ftr) >= 0.45) prof.strength += 3;

    // What the scouts wrote.
    if (has(text, 'athletic', 'explosive', 'bouncy', 'springy', 'vertical', 'above the rim', 'lob', 'high flyer', 'leaper')) prof.explosive += 9;
    if (has(text, 'quick', 'fast', 'speed', 'burst', 'first step', 'end to end', 'transition')) prof.speed += 8;
    if (has(text, 'lateral', 'mobility', 'mobile', 'point of attack', 'agile', 'switch')) prof.agility += 7;
    if (has(text, 'strong', 'physical', 'powerful', 'strength', 'bruising', 'wide frame')) prof.strength += 10;
    if (has(text, 'motor', 'relentless', 'energy', 'hustle', 'tough', 'competitor')) prof.motor += 12;
    if (has(weak, 'slow', 'athletic', 'explosive', 'burst', 'below the rim', 'stiff', 'lateral')) { prof.explosive -= 9; prof.speed -= 7; prof.agility -= 5; }
    if (has(text, 'thin', 'skinny', 'frail', 'wiry', 'slight') || has(weak, 'strength', 'frame', 'weight')) prof.strength -= 10;
    if (has(weak, 'motor', 'effort', 'conditioning')) prof.motor -= 12;

    Object.keys(prof).forEach(k => { prof[k] = clamp(Math.round(prof[k] + noise(k)), 20, 99); });
    return prof;
  }

  // A stable read on how a prospect carries himself. It matters in
  // interviews and in how he handles an intense workout.
  const PERSONALITIES = {
    competitor: { label: 'Competitor', blurb: 'Raises his level when the gym gets physical.' },
    confident:  { label: 'Confident',  blurb: 'Comfortable in any room; rarely rattled.' },
    brash:      { label: 'Brash',      blurb: 'Supremely sure of himself — it plays on the court, less so in the interview room.' },
    reserved:   { label: 'Reserved',   blurb: 'Quiet and still finding his voice; a hostile gym can get to him.' },
    steady:     { label: 'Steady',     blurb: 'Even-keeled. You get the same player every day.' },
    coachable:  { label: 'Coachable',  blurb: 'Takes instruction and applies it on the next rep. Front offices love it.' }
  };
  function personality(p) {
    const text = scoutText(p);
    const w = { competitor: 1, confident: 1, brash: 0.6, reserved: 0.8, steady: 1, coachable: 1 };
    if (has(text, 'competitor', 'tough', 'motor', 'dog', 'relentless')) w.competitor += 2;
    if (has(text, 'leader', 'vocal', 'swagger', 'alpha', 'go-to', 'bucket')) { w.confident += 1.5; w.brash += 1; }
    if (has(text, 'raw', 'quiet', 'soft', 'passive', 'project')) w.reserved += 2;
    if (has(text, 'iq', 'smart', 'mature', 'high character', 'glue')) { w.coachable += 1.5; w.steady += 1; }
    const cls = String(p.class || '').toUpperCase();
    if (cls === 'SR' || cls === 'GR') { w.steady += 1; w.coachable += 0.5; w.reserved -= 0.4; }
    if (cls === 'FR') { w.reserved += 0.4; w.brash += 0.3; }
    if (num(p.rsci, 999) <= 15) { w.confident += 0.8; w.brash += 0.6; }
    if (num(p.stats && p.stats.usg) >= 28) { w.brash += 0.5; w.confident += 0.5; }
    const total = Object.values(w).reduce((a, b) => a + Math.max(0, b), 0);
    let roll = hash01(`${p.id}|${p.name}|personality`) * total;
    for (const k of Object.keys(w)) { roll -= Math.max(0, w[k]); if (roll <= 0) return k; }
    return 'steady';
  }

  // ---------- the combine ----------

  const APE_NORM = { guard: 3.2, wing: 3.8, big: 4.3 };

  function measure(p, rng) {
    const g = group(p.pos);
    const text = scoutText(p);
    const listed = inches(p.ht) || (g === 'big' ? 82 : g === 'guard' ? 75 : 79);
    // Most listings are honest to within half an inch. About one in ten is
    // generous by an inch or more, and a few players have grown past theirs.
    // His body is his own: measured again next year, it comes out the same.
    const own = seeded(`body|${p.id || p.name}`);
    const roll = own();
    const gap = roll < 0.09 ? -(1.2 + own() * 1.6) : roll > 0.93 ? 1 + own() * 1.1 : clamp(gauss(own) * 0.45 - 0.15, -0.95, 0.9);
    const barefoot = r2(listed + gap - 1.25, 0.25);
    let wingspan = inches(p.wingspan);
    if (wingspan) wingspan = clamp(wingspan + gauss(own) * 0.8, barefoot - 2, barefoot + 9.5);
    if (!wingspan) {
      let ape = APE_NORM[g] + gauss(own) * 1.9;
      if (has(text, 'length', 'long arms', 'wingspan', 'long', 'reach')) ape += 1.6;
      if (has(text, 'rim protect', 'shot block')) ape += 0.8;
      if (has(text, 'short arms', 'undersized') || has(weakText(p), 'length', 'wingspan')) ape -= 1.8;
      wingspan = barefoot + clamp(ape, -2, 9.5);
    }
    wingspan = r2(wingspan, 0.25);
    const ape = wingspan - barefoot;
    const reach = r2(clamp(barefoot * 1.33 + (ape - APE_NORM[g]) * 0.45 + gauss(rng) * 0.6, 88, 121), 0.5);
    const listedWt = num(p.wt, g === 'big' ? 235 : g === 'guard' ? 185 : 210);
    const weight = Math.round(listedWt + gauss(rng) * 4);
    const bmi = weight / (barefoot * barefoot) * 703;
    const bodyFat = +clamp(6.2 + (bmi - 24.5) * 0.55 + gauss(rng) * 1.3, 3.6, 14.5).toFixed(1);
    const handLength = +r2(clamp(7.9 + (barefoot - 72) * 0.07 + gauss(rng) * 0.3, 7.5, 10.25), 0.25).toFixed(2);
    const handWidth = +r2(clamp(handLength * 1.08 + gauss(rng) * 0.4, 7.75, 11.5), 0.25).toFixed(2);
    return { listed, barefoot, shoes: barefoot + 1.25, wingspan, ape: +ape.toFixed(2), reach, weight, bodyFat, handLength, handWidth };
  }

  function testAthlete(p, prof, m, rng) {
    const ht = m.barefoot;
    const lane = +clamp(11.45 - (prof.agility - 50) * 0.02 + (ht - 78) * 0.035 + gauss(rng) * 0.22, 10.2, 12.9).toFixed(2);
    const shuttle = +clamp(3.06 - (prof.agility - 50) * 0.0065 + (ht - 78) * 0.008 + gauss(rng) * 0.07, 2.62, 3.55).toFixed(2);
    const sprint = +clamp(3.28 - (prof.speed - 50) * 0.0055 + (ht - 78) * 0.006 + gauss(rng) * 0.045, 2.98, 3.62).toFixed(2);
    const standVert = +r2(clamp(28.5 + (prof.explosive - 50) * 0.17 - (ht - 78) * 0.22 + gauss(rng) * 1.6, 20, 38.5), 0.5).toFixed(1);
    const maxVert = +r2(clamp(standVert + 5.5 + (prof.explosive - 50) * 0.06 + (100 - Math.abs(prof.speed)) * 0 + gauss(rng) * 1.3, standVert + 2, 46), 0.5).toFixed(1);
    const bench = Math.max(0, Math.round(5 + (prof.strength - 50) * 0.22 + (m.weight - 205) * 0.05 + gauss(rng) * 2.2));
    return { lane, shuttle, sprint, standVert, maxVert, bench };
  }

  // Shooting drills track the player's real touch: his college 3P% and
  // FT%, then the day's variance.
  function shoot(p, rng) {
    const st = p.stats || {};
    const g = group(p.pos);
    const three = num(st.threePPct, g === 'big' ? 0.29 : 0.33);
    const ft = num(st.ftPct, g === 'big' ? 0.64 : 0.74);
    const vol = num(st.threePa, g === 'big' ? 0.8 : 3);
    const skill = clamp(0.30 + (three - 0.33) * 1.9 + (ft - 0.72) * 0.55 + Math.min(vol, 7) * 0.012 + (p.playstyle ? (num(p.playstyle.threePct, 1) - 1) * 0.3 : 0), 0.12, 0.72);
    const day = gauss(rng) * 0.06;
    const make = (n, pr) => { let k = 0; for (let i = 0; i < n; i++) if (rng() < clamp(pr + day, 0.05, 0.9)) k++; return k; };
    return { spotUp: make(25, skill + 0.08), offDribble: make(15, skill - 0.05), star: make(25, skill + 0.02), skill };
  }

  // Percentile of each result within the player's position group (time
  // drills: lower is better).
  const LOWER_BETTER = { lane: true, shuttle: true, sprint: true };
  function percentiles(rows, key, getter) {
    const byGroup = {};
    rows.forEach(r => { const v = getter(r); if (v == null) return; (byGroup[r.group] = byGroup[r.group] || []).push(v); });
    rows.forEach(r => {
      const v = getter(r);
      if (v == null) return;
      const arr = byGroup[r.group];
      let below = 0, ties = 0;
      arr.forEach(x => { if (x === v) ties++; else if (LOWER_BETTER[key] ? x > v : x < v) below++; });
      r.pct[key] = Math.round(((below + (ties - 1) / 2) / Math.max(1, arr.length - 1)) * 100);
    });
  }

  function letter(score, scale) {
    const s = scale || [[90, 'A+'], [80, 'A'], [72, 'A-'], [64, 'B+'], [56, 'B'], [48, 'B-'], [40, 'C+'], [32, 'C'], [24, 'C-']];
    for (const [cut, l] of s) if (score >= cut) return l;
    return 'D';
  }

  // How much a result can move a prospect: a consensus top pick has
  // little to prove, a fringe prospect everything.
  function volatility(rank) { return rank <= 10 ? 0.45 : rank <= 30 ? 1.0 : rank <= 60 ? 1.35 : 1.6; }

  // How little teams have seen of a prospect. The projected top picks have
  // nothing left to reveal; for one few have watched (outside the first
  // round, a mid-major, no national recruiting rank) a great week is how he
  // gets noticed, and it can carry him a long way: Jalen Williams of Santa
  // Clara came to the 2022 combine as a second-rounder and went twelfth.
  const POWER = new Set(['ACC', 'Big Ten', 'Big 12', 'SEC', 'Big East', 'Pac-12']);
  function obscurity(p, rank) {
    let o = rank <= 10 ? 0.1 : rank <= 20 ? 0.4 : rank <= 30 ? 0.7 : rank <= 45 ? 1.0 : 1.3;
    if (rank > 10 && !p.isPro && p.conference && !POWER.has(p.conference)) o += 0.35;
    const rsci = num(p.rsci, 0);
    if (rank > 10 && (!rsci || rsci > 100)) o += 0.2;
    return o;
  }
  function standoutOf(r, athletic, length, shooting, scrim) {
    const parts = [];
    let s = 0;
    const add = (v, why) => { if (v > 0.05) { s += v; parts.push([v, why]); } };
    add(Math.max(0, (athletic - 70) / 28), 'athletic testing');
    add(['maxVert', 'sprint', 'lane'].some(k => r.pct[k] >= 97) ? 0.2 : 0, 'a top result in his group');
    add(Math.max(0, (length - 80) / 20) * 0.6, 'length');
    add(Math.max(0, (shooting - 80) / 20) * 0.6, 'shooting');
    add(Math.max(0, Math.min(1, (r.m.shoes - r.m.listed) / 1.5)) * 0.5, 'measuring bigger than listed');
    if (scrim) add(Math.max(0, (scrim.score - 74) / 26) * 1.2, 'the scrimmages');
    parts.sort((a, b) => b[0] - a[0]);
    return { score: s, parts: parts.map(x => x[1]) };
  }
  const STANDOUT_K = 3.3, STANDOUT_CAP = 8;

  // Two five-on-five games. The testing is required of everyone; playing is
  // not, and most of the projected first round sits out.
  function scrimmage(p, prof, rank, rng) {
    if (rng() < (rank <= 14 ? 0.92 : rank <= 25 ? 0.6 : rank <= 35 ? 0.2 : 0.04)) return null;
    const st = p.stats || {}, g = group(p.pos);
    // How he plays comes mostly from how good he is, not where he's ranked.
    const form = gauss(rng) * 0.95 + (num(p.rating, 76) - 78) * 0.07 + (prof.motor - 55) * 0.012 + (p.isPro ? 0 : (num(st.bpm, 6) - 7) * 0.06);
    const min = 20 + Math.round(rng() * 8);
    const share = min / 40;
    const at = (v, lo) => Math.max(lo, v);
    const mult = clamp(1 + form * 0.28, 0.35, 1.9);
    const pts = at(clamp(num(st.p40pts, 18), 13, 26) * share * mult + gauss(rng), 1);
    const reb = at(clamp(num(st.p40reb, g === 'big' ? 10 : g === 'wing' ? 7 : 4), 2, 14) * share * (0.85 + mult * 0.15) + gauss(rng) * 0.8, 0);
    const ast = at(clamp(num(st.p40ast, g === 'guard' ? 5 : 2), 0.8, 9) * share * (0.6 + mult * 0.4) + gauss(rng) * 0.5, 0);
    const fga = Math.max(4, Math.round(pts * 0.78 + 2 - form));
    const pct = clamp(0.44 + form * 0.07, 0.2, 0.75);
    const r1 = v => Math.round(v * 2) / 2;     // an average of two games
    return { min, pts: r1(pts), reb: r1(reb), ast: r1(ast), fgPct: Math.round(pct * 100), fga,
      stl: r1(clamp(num(st.p40stl, 1) * share + gauss(rng) * 0.4, 0, 4)), blk: r1(clamp(num(st.p40blk, 0.6) * share + gauss(rng) * 0.4, 0, 4)),
      score: Math.round(clamp(50 + form * 19, 1, 99)) };
  }

  // The doctors. Past injuries follow a player here, and now and then
  // something nobody knew about turns up.
  const FLAGS = ['a knee several teams want re-imaged', 'a back issue that worried two medical staffs', 'an old stress reaction in his foot', 'a hip that showed more wear than expected', 'an ankle that never fully healed', 'a wrist that may need a procedure this summer'];
  const MINOR = ['some tendinitis in the knees', 'a sprained ankle from the spring', 'a sore shooting wrist', 'a mild hamstring strain'];
  function medicalOf(p, draftYear) {
    const med = (p.injuries || []).filter(x => num(x.severity) >= 3 && num(x.year) >= num(draftYear) - 2);
    const worst = med.reduce((m, x) => (num(x.severity) > num(m && m.severity) ? x : m), null);
    if (worst) return { status: num(worst.severity) >= 4 ? 'flag' : 'monitor', text: `his recovery from ${worst.type}`, cost: num(worst.severity) >= 4 ? 2.6 : 1.1 };
    const own = seeded(`medical|${p.id || p.name}|${draftYear}`), roll = own();
    if (roll < 0.045) return { status: 'flag', text: FLAGS[Math.floor(own() * FLAGS.length)], cost: 1.8 + own() * 1.6 };
    if (roll < 0.14) return { status: 'monitor', text: MINOR[Math.floor(own() * MINOR.length)], cost: 0.5 };
    return { status: 'clear', text: '', cost: 0 };
  }

  function runCombine(ctx) {
    const rng = ctx.rng || Math.random;
    const board = ctx.board();                // declared, ranked
    const invited = board.slice(0, ctx.invites || 78);
    // Anyone the sheet has going in this draft is always invited.
    board.forEach(e => { if (!invited.includes(e) && ctx.scriptedFor(e.player)) invited.push(e); });

    // Since 2024 every invited prospect has to do all of it: measurements,
    // strength and agility, shooting, medicals and interviews.
    const rows = invited.map((e, i) => {
      const p = e.player;
      const prof = athleteProfile(p);
      const m = measure(p, rng);
      return { entry: e, p, rank: i + 1, group: group(p.pos), prof, m, tests: testAthlete(p, prof, m, rng), shots: shoot(p, rng), scrim: scrimmage(p, prof, i + 1, rng), pct: {} };
    });

    ['lane', 'shuttle', 'sprint', 'standVert', 'maxVert', 'bench'].forEach(k => percentiles(rows, k, r => r.tests[k]));
    percentiles(rows, 'ape', r => r.m.ape);
    percentiles(rows, 'reach', r => r.m.reach);
    percentiles(rows, 'shooting', r => r.shots.spotUp + r.shots.offDribble + r.shots.star);

    // A handful of prospects own the week; a good week from anyone else helps
    // him without rewriting the board.
    const lift = new Map();
    rows.map(r => {
      const so = standoutOf(r, (r.pct.maxVert + r.pct.standVert + r.pct.lane + r.pct.shuttle + r.pct.sprint) / 5, (r.pct.ape + r.pct.reach) / 2, r.pct.shooting, r.scrim);
      return { r, so, v: so.score >= 0.4 ? Math.min(STANDOUT_CAP, so.score * STANDOUT_K * obscurity(r.p, r.rank)) : 0 };
    }).sort((a, b) => b.v - a.v).forEach((x, i) => lift.set(x.r, { so: x.so, v: +(i < 6 ? x.v : Math.min(2.6, x.v * 0.4)).toFixed(2) }));

    return rows.map(r => {
      const p = r.p;
      const athletic = (r.pct.maxVert + r.pct.standVert + r.pct.lane + r.pct.shuttle + r.pct.sprint) / 5;
      const length = (r.pct.ape + r.pct.reach) / 2;
      const shooting = r.pct.shooting;
      const parts = [[athletic, 0.38], [length, 0.22], [shooting, 0.22], [r.scrim ? r.scrim.score : null, 0.18]].filter(x => x[0] != null);
      const w = parts.reduce((a, x) => a + x[1], 0);
      const composite = parts.reduce((a, x) => a + x[0] * x[1], 0) / w;
      const pers = personality(p);
      // Interviews: the room reads personality.
      const iv = pers === 'coachable' ? (rng() < 0.7 ? 1.2 : 0.4) : pers === 'steady' ? 0.5 : pers === 'confident' ? (rng() < 0.3 ? 1.1 : 0.3)
        : pers === 'brash' ? (rng() < 0.45 ? -1.8 : 0.3) : pers === 'reserved' ? (rng() < 0.25 ? -1.1 : -0.1) : 0.3;
      const vol = volatility(r.rank);
      const gap = r.m.shoes - r.m.listed;
      const med = medicalOf(p, ctx.draftYear);
      const half = v => (v - 50) / 50;

      // What each part of the week did for him, in points of board score.
      const f = {
        measurements: (gap <= -1 ? (gap + 0.5) * 1.1 : gap >= 0.75 ? (gap - 0.4) * 1.3 : 0) * Math.max(0.8, vol) + half(length) * 1.2 * vol,
        testing: half(athletic) * 1.9 * vol,
        shooting: half(shooting) * 1.3 * vol,
        scrimmages: r.scrim ? half(r.scrim.score) * 2.2 * vol : 0,
        interviews: iv * 0.8,
        medical: -med.cost * (r.rank <= 10 ? 0.7 : 1)
      };
      const { so, v: standout } = lift.get(r);
      Object.keys(f).forEach(k => { f[k] = +f[k].toFixed(2); });
      // A week has its limits: the parts add up, with less from each as they do.
      const week = Object.values(f).reduce((a, b) => a + b, 0);
      // A bad week costs less than a great one earns: teams have a season of
      // tape to weigh against it.
      const stock = +((week < 0 ? 4 : 6) * Math.tanh(week / 7) + standout).toFixed(2);

      const words = combineWords({ r, p, f, gap, athletic, length, shooting, med, iv, pers, standout, so, stock });
      return {
        id: p.id, name: p.name, school: p.school, pos: p.pos, group: r.group, rank: r.rank,
        meas: r.m, tests: r.tests, shooting: { spotUp: r.shots.spotUp, offDribble: r.shots.offDribble, star: r.shots.star },
        scrimmage: r.scrim, medical: { status: med.status, text: med.text }, factors: f,
        pct: r.pct, athletic: Math.round(athletic), composite: Math.round(composite),
        grade: letter(composite), personality: pers, interview: iv, profile: r.prof, stock, standout, notes: words.notes, headline: words.headline
      };
    });
  }

  // The write-up: a paragraph's worth of notes, part by part, and one line
  // that says why he moved.
  function combineWords({ r, p, f, gap, athletic, length, shooting, med, iv, pers, standout, so, stock }) {
    const t = r.tests, g = GROUP_LABEL[r.group];
    const say = (key, list) => list[Math.floor(hash01(`${p.id}|${key}`) * list.length)];
    const nth = n => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
    const ape = `${r.m.ape >= 0 ? '+' : ''}${r.m.ape.toFixed(2).replace(/\.?0+$/, '')}`;
    const notes = [`${fmtIn(r.m.barefoot)} barefoot, ${fmtIn(r.m.wingspan)} wingspan (${ape}), ${fmtIn(r.m.reach)} standing reach.`];

    if (gap <= -1) notes.push(say('short', [`Measured ${Math.abs(gap).toFixed(2).replace(/\.?0+$/, '')}" shorter in shoes than his listed ${fmtIn(r.m.listed)}, and teams noticed.`, `The listing said ${fmtIn(r.m.listed)}. The combine said ${fmtIn(r.m.shoes)} in shoes.`]));
    else if (gap >= 0.75) notes.push(say('tall', [`Came in taller than advertised: ${fmtIn(r.m.shoes)} in shoes against a listed ${fmtIn(r.m.listed)}.`, `Bigger than his listing by ${gap.toFixed(2).replace(/\.?0+$/, '')}", which opens up another position for him.`]));
    if (r.pct.ape >= 90) notes.push(`Length stood out: one of the best wingspan-to-height ratios among the ${g}.`);
    else if (r.pct.ape <= 10) notes.push(`Short arms for his height, which caps the positions he can guard.`);

    const feats = [];
    if (r.pct.maxVert >= 88) feats.push(`a ${t.maxVert}" max vertical`);
    if (r.pct.sprint >= 88) feats.push(`a ${t.sprint.toFixed(2)}s three-quarter sprint`);
    if (r.pct.lane >= 88) feats.push(`a ${t.lane.toFixed(2)}s lane agility run`);
    if (r.pct.bench >= 92) feats.push(`${t.bench} reps on the bench`);
    if (feats.length) notes.push(`Tested near the top of the ${g} with ${feats.length > 1 ? feats.slice(0, -1).join(', ') + ' and ' + feats[feats.length - 1] : feats[0]}.`);
    if (athletic >= 75) notes.push(say('ath', ['One of the best all-around athletes in the building.', 'The testing backed up everything on tape about his athleticism.']));
    else if (athletic <= 22) notes.push(say('unath', ['Athletic testing lagged well behind his position group.', `Near the bottom of the ${g} in most of the testing; his game has to win with skill.`]));
    else if (!feats.length) notes.push(`Tested about where teams expected (${nth(Math.round(athletic))} percentile among ${g}).`);

    if (shooting >= 85) notes.push(`Lit up the shooting drills: ${r.shots.spotUp}/25 spot-up, ${r.shots.star}/25 on the star drill.`);
    else if (shooting <= 15) notes.push(`Shooting drills were a struggle (${r.shots.spotUp}/25 spot-up).`);
    else notes.push(`${r.shots.spotUp}/25 in the spot-up drill and ${r.shots.offDribble}/15 off the dribble.`);

    const s = r.scrim;
    if (s) {
      const line = `${s.pts} points, ${s.reb} rebound${s.reb === 1 ? '' : 's'} and ${s.ast} assist${s.ast === 1 ? '' : 's'} a game in the scrimmages on ${s.fgPct}% shooting`;
      notes.push(s.score >= 85 ? `${say('hot', ['The best player on the floor', 'Took over the five-on-five'])}: ${line}.`
        : s.score >= 65 ? `Helped himself in the live games with ${line}.`
        : s.score <= 20 ? `Never found a rhythm in the five-on-five: ${line}.`
        : `Averaged ${line}.`);
    } else notes.push('Did the full testing and sat out the five-on-five, as most projected first-rounders do.');

    if (iv <= -1) notes.push(pers === 'reserved' ? 'Teams found him hard to read in interviews.' : 'Some teams came away from interviews unconvinced.');
    else if (iv >= 1) notes.push(say('iv', ['Interviewed as well as anyone in the class.', 'Front offices raved about the interview.', 'Broke down his own film in detail; teams loved it.']));
    if (med.status !== 'clear') notes.push(`Medicals: teams looked closely at ${med.text}.`);
    if (standout >= 3) notes.push(`Combine standout: ${so.parts.slice(0, 3).join(', ')} put him on boards that hadn't had him${r.rank > 30 ? ', one of the biggest risers of the week' : ''}.`);

    // The one line: what moved him most in the direction he moved.
    const why = {
      measurements: f.measurements > 0 ? (gap >= 0.75 ? `measured ${fmtIn(r.m.shoes)} in shoes, bigger than listed` : `${fmtIn(r.m.wingspan)} wingspan`) : (gap <= -1 ? `measured only ${fmtIn(r.m.shoes)} in shoes, listed ${fmtIn(r.m.listed)}` : 'short on length'),
      testing: f.testing > 0 ? (r.pct.maxVert >= 85 ? `elite testing, ${t.maxVert}" vertical` : 'tested like an elite athlete') : 'tested poorly',
      shooting: f.shooting > 0 ? 'shot it well in drills' : 'struggled in shooting drills',
      scrimmages: f.scrimmages > 0 ? `${s && s.pts} points a game in the scrimmages` : 'quiet scrimmages',
      interviews: f.interviews > 0 ? 'strong interviews' : 'interviews fell flat',
      medical: `medical concerns over ${med.text}`
    };
    const up = stock >= 0;
    const top = Object.entries(f).filter(x => (up ? x[1] > 0.3 : x[1] < -0.3)).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 2).map(x => why[x[0]]);
    const line = top.length ? top.join('; ') : 'a week about as expected';
    return { notes, headline: line.charAt(0).toUpperCase() + line.slice(1) };
  }

  // ---------- workouts ----------

  // Every NBA front office runs workouts its own way. Fixed per franchise
  // so a style becomes part of that team's identity in the universe.
  const ORG_STYLES = {
    grueling:    { label: 'Grueling',        intensity: 0.95, blurb: 'Conditioning tests and back-to-back live sessions.' },
    competitive: { label: 'Competitive',     intensity: 0.80, blurb: 'Prospects go head to head, 1-on-1 and 3-on-3.' },
    skill:       { label: 'Skill work',      intensity: 0.55, blurb: 'Shooting, ball-handling and drill work.' },
    analytics:   { label: 'Testing-heavy',   intensity: 0.50, blurb: 'Tracking data, shot charts and more measuring.' },
    character:   { label: 'Character-first', intensity: 0.40, blurb: 'Long interviews, psych evaluations, film sessions.' }
  };
  const STYLE_KEYS = Object.keys(ORG_STYLES);
  function orgStyle(teamId) { return STYLE_KEYS[Math.floor(hash01(`org|${teamId}`) * STYLE_KEYS.length)]; }

  const FIT = {
    competitor: { grueling: 8, competitive: 7, skill: 0, analytics: 0, character: 2, sd: 9 },
    confident:  { grueling: 3, competitive: 3, skill: 3, analytics: 3, character: 2, sd: 8 },
    brash:      { grueling: 0, competitive: 5, skill: 2, analytics: -1, character: -9, sd: 13 },
    reserved:   { grueling: -7, competitive: -6, skill: 3, analytics: 3, character: 0, sd: 9 },
    steady:     { grueling: 2, competitive: 1, skill: 1, analytics: 1, character: 1, sd: 5.5 },
    coachable:  { grueling: 2, competitive: 0, skill: 4, analytics: 2, character: 7, sd: 7 }
  };
  const WORKOUT_GRADES = [[80, 'A+'], [72, 'A'], [64, 'B+'], [56, 'B'], [48, 'C+'], [40, 'C']];
  const GRADE_INTEREST = { 'A+': 5, 'A': 3.5, 'B+': 2, 'B': 1, 'C+': 0, 'C': -1.2, 'D': -3 };
  const GRADE_VALUE = { 'A+': 1.6, 'A': 1.1, 'B+': 0.6, 'B': 0.2, 'C+': -0.2, 'C': -0.7, 'D': -1.3 };

  function workoutNote(style, grade, pers, p, team, rng, shots) {
    const good = grade === 'A+' || grade === 'A' || grade === 'B+';
    const bad = grade === 'C' || grade === 'D';
    const nick = team.name.split(' ').slice(-1)[0];
    // Personality colours a report before the drill does.
    if (pers === 'brash') {
      if (style === 'character' && !good) return pick(rng, [`Told the front office he's the best player in the class. Not everyone in the room agreed.`, `Questioned why the ${nick} needed a second interview. It did not land well.`]);
      if (style === 'grueling' && bad) return `Balked at the conditioning test and made sure everyone knew it.`;
      if (style === 'analytics' && !good) return `Argued with the staff about his own tracking numbers.`;
      if (good && rng() < 0.5) return pick(rng, [`Talked the whole session — and backed every word of it up.`, `Called his shots in the 1-on-1s and delivered.`]);
      if (bad && rng() < 0.5) return `Chirped all afternoon, then had one of his worse days.`;
    }
    if (pers === 'coachable' && good && rng() < 0.45) return pick(rng, [`Picked up every correction the ${nick} staff threw at him.`, `Staff loved how quickly he adjusted between drills.`]);
    if (pers === 'competitor' && (style === 'grueling' || style === 'competitive') && good && rng() < 0.45) return `Asked for another rep after the session ended. The ${nick} took notice.`;
    if (pers === 'reserved' && style === 'character') return good ? `Quiet, but the front office liked every answer.` : `Kept his answers short; the room found him hard to read.`;
    // Now and then the day itself goes sideways — or goes well enough to
    // earn a second look.
    const r = rng();
    if (bad && r < 0.12) return pick(rng, [`Flew in on a red-eye and looked it.`, `Tweaked an ankle early and sat out the live portion.`]);
    if (grade === 'A+' && r < 0.2) return `Invited back for a second workout.`;
    if (style === 'grueling') {
      if (good) return pick(rng, [`Survived the ${nick}' punishing conditioning test and was still making shots at the end.`, `Outworked the group in a brutal session — staff noticed.`, `Finished first in every conditioning drill.`]);
      if (bad) return pers === 'reserved' ? `Looked intimidated by the pace and never settled in.` : pick(rng, [`Ran out of gas in the conditioning portion.`, `Needed a breather midway through the session.`]);
      return pick(rng, [`Held his own through a demanding session.`, `Got through the conditioning test; nothing more, nothing less.`]);
    }
    if (style === 'competitive') {
      if (good) return pick(rng, [`Won his 1-on-1 matchups against other first-round prospects.`, `Controlled the 3-on-3 portion from start to finish.`, `Guarded up a position in the live work and won the matchup.`]);
      if (bad) return pers === 'reserved' ? `Shrank in the live 3-on-3s against more physical prospects.` : pick(rng, [`Got the worse of his 1-on-1 matchups.`, `Struggled to get to his spots against length.`]);
      return `Traded buckets in the live portion; nothing decisive either way.`;
    }
    if (style === 'skill') {
      const made = shots ? Math.max(8, Math.min(24, shots.spotUp + Math.round((rng() - 0.5) * 6))) : 12 + Math.round(rng() * 8);
      if (good) return pick(rng, [`Shot it beautifully — ${made}/25 from NBA range in the shooting session.`, `Handle and footwork looked NBA-ready in the drill work.`]);
      if (bad) return pick(rng, [`Uneven shooting day; the jumper came and went.`, `Ball-handling drills exposed a loose handle.`]);
      return `Solid drill work, ${made}/25 from deep.`;
    }
    if (style === 'analytics') {
      if (good) return pick(rng, [`Testing and shot data matched the tape. Staff left encouraged.`, `Re-measured a touch longer than his combine numbers.`]);
      if (bad) return `Tracking numbers raised questions about how his game translates.`;
      return `Numbers landed about where the ${nick} expected.`;
    }
    // character
    if (good) return pick(rng, [`Impressed in a long sit-down with the front office.`, `Film session went well — he broke down his own tape like a pro.`, `Aced the psych evaluation and the interview.`]);
    if (bad) return pick(rng, [`The interview reportedly left decision-makers lukewarm.`, `Showed up late to the team dinner. It came up again the next day.`]);
    return `Good conversations with the front office; workout was routine.`;
  }
  function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }

  // Teams bring in prospects projected near their picks. `order` is the
  // 60-pick order (team objects) — after the lottery, the real one.
  function runWorkouts(ctx, order, combineById) {
    const rng = ctx.rng || Math.random;
    const board = ctx.board().slice(0, 70);
    const interest = {};
    const out = [];
    board.forEach((e, i) => {
      const p = e.player;
      const rank = i + 1;
      const cm = combineById[p.id];
      const pers = cm ? cm.personality : personality(p);
      const prof = cm ? cm.profile : athleteProfile(p);
      const lo = Math.max(0, rank - (rank <= 5 ? 5 : 7));
      const hi = Math.min(order.length, rank + (rank <= 5 ? 3 : 9));
      const nearby = [];
      order.slice(lo, hi).forEach(t => { if (!nearby.some(x => x.id === t.id)) nearby.push(t); });
      const count = rank <= 3 ? 2 + Math.floor(rng() * 2) : rank <= 30 ? 4 + Math.floor(rng() * 3) : 5 + Math.floor(rng() * 4);
      const teams = nearby.sort(() => rng() - 0.5).slice(0, count);
      const visits = [];
      teams.forEach(team => {
        const style = orgStyle(team.id);
        // Projected top picks can pick and choose.
        const teamPick = order.findIndex(t => t.id === team.id) + 1;
        if (rank <= 4 && teamPick > rank + 2 && rng() < 0.55) {
          visits.push({ teamId: team.id, team: team.name, logo: team.logo, style, grade: null, declined: true, note: `Declined to work out for the ${team.name}.` });
          (interest[team.id] = interest[team.id] || {})[p.id] = -1;
          return;
        }
        const fit = FIT[pers] || FIT.steady;
        let perf = 52 + (num(p.rating, 74) - 76) * 1.1 + (prof.motor - 55) * 0.12 + ((prof.explosive + prof.agility) / 2 - 55) * 0.18
          + fit[style] * ORG_STYLES[style].intensity + gauss(rng) * fit.sd;
        let intimidated = false;
        if ((pers === 'reserved' || String(p.class).toUpperCase() === 'FR') && ORG_STYLES[style].intensity >= 0.8 && rng() < (pers === 'reserved' ? 0.35 : 0.12)) {
          perf -= 11; intimidated = true;
        }
        const grade = letter(perf, WORKOUT_GRADES);
        const note = intimidated ? `Looked intimidated early and never found his footing.` : workoutNote(style, grade, pers, p, team, rng, cm && cm.shooting);
        visits.push({ teamId: team.id, team: team.name, logo: team.logo, style, grade, note, pick: teamPick });
        (interest[team.id] = interest[team.id] || {})[p.id] = GRADE_INTEREST[grade];
      });
      const graded = visits.filter(v => v.grade);
      const avg = graded.length ? graded.reduce((a, v) => a + GRADE_VALUE[v.grade], 0) / graded.length : 0;
      const stock = +(avg * (avg < 0 ? 1 : 1.45) * volatility(rank)).toFixed(2);
      out.push({ id: p.id, name: p.name, school: p.school, pos: p.pos, rank, personality: pers, visits, stock,
        avgGrade: graded.length ? letter(56 + avg * 16, WORKOUT_GRADES) : null });
    });
    return { results: out, interest };
  }

  // ---------- withdrawal deadline ----------

  function resolveDeadline(ctx) {
    const rng = ctx.rng || Math.random;
    const rankOf = ctx.fullBoardRank();          // id -> rank on the whole-universe board
    const staying = [], returning = [];
    ctx.declarations.forEach(d => {
      const p = ctx.byId[d.id];
      const rank = rankOf[d.id] || 999;
      const keep = () => staying.push({ ...d, boardRank: rank });
      if (d.mandatory || d.scripted) return keep();
      if (rank <= 20 || (rank <= 25 && num(p && p.nil) < 68)) return keep();
      const rsci = p ? num(p.rsci, NaN) : NaN;
      const ppg = p && p.stats ? num(p.stats.ppg) : 0;
      if (!isNaN(rsci) && rsci <= 20 && ppg >= 15) return keep();
      const pd = p && p.predraft && p.predraft.year === ctx.draftYear ? p.predraft : null;
      const feedback = pd ? num(pd.stock) : 0;
      let stayChance = clamp((rank <= 40 ? 0.9 : rank <= 60 ? 0.6 : 0.22) + feedback * 0.07, 0.05, 0.98);
      // NIL: a big deal back at school pulls a fringe prospect out of the
      // draft (a projected first-rounder still goes nearly every time).
      const nil = p ? num(p.nil) : 0;
      // A second-rounder has no guaranteed deal, so a big NIL offer often
      // wins him back; a late first-rounder listens now and then.
      if (nil > 40 && rank > 30) stayChance *= 1 - Math.min(0.65, (nil - 40) / 75);
      else if (nil >= 68 && rank > 20) stayChance *= 1 - Math.min(0.15, (nil - 60) / 200);
      else if (nil >= 80 && rng() < 0.01) stayChance = 0;
      if (rng() < stayChance) return keep();
      returning.push({ ...d, boardRank: rank, feedback: pd ? pd.workoutGrade || pd.grade || null : null, ...(nil >= 68 && !d.isPro ? { forNil: true } : {}) });
    });
    // Sixty picks need a real pool behind them: in a thin class the best of
    // those leaning toward going back stay in.
    returning.sort((a, b) => a.boardRank - b.boardRank);
    while (staying.length < 90 && returning.length) { const { feedback, forNil, ...d } = returning.shift(); staying.push(d); }
    return { staying, returning };
  }

  // ---------- the lottery and draft night ----------

  function runLottery(ctx) {
    // The NBA RP draws the lottery during its playoffs; that one stands.
    if (ctx.preset && ctx.preset.order) return ctx.preset;
    const lot = NB.runLottery(ctx.league, ctx.rng || Math.random, { year: ctx.draftYear, history: ctx.history });
    return {
      order: lot.order.map(t => t.id),
      from: lot.from,
      firstRound: lot.firstRound,
      top: lot.top,
      drawSize: lot.drawSize,
      winners: lot.lotteryWinners.map(t => ({ id: t.id, name: t.name, logo: t.logo, wins: t.wins, losses: t.losses, ...(t.via ? { via: t.via } : {}) })),
      // Every lottery and expansion slot in the first round, in pick order.
      field: lot.field
    };
  }

  function orderTeams(ctx, ids) {
    const byId = {};
    ctx.league.forEach(t => { byId[t.id] = t; });
    return ids.map(id => byId[id]).filter(Boolean);
  }

  // The stat line kept with a draft: what a profile shows (box score,
  // advanced, per 40), without the season totals it was built from.
  const KEEP_STATS = ['gp', 'gs', 'mpg', 'ppg', 'oreb', 'dreb', 'rpg', 'apg', 'stl', 'blk', 'tov', 'pf', 'fgm', 'fga', 'fgPct',
    'threePm', 'threePa', 'threePPct', 'ftm', 'fta', 'ftPct', 'bpm', 'obpm', 'dbpm', 'tsPct', 'eFgPct', 'rTsPct', 'orebPct',
    'drebPct', 'trbPct', 'astPct', 'tovPct', 'blkPct', 'usg', 'ftr', 'threePar', 'ortg', 'drtg', 'netRtg',
    'p40pts', 'p40oreb', 'p40dreb', 'p40reb', 'p40ast', 'p40stl', 'p40blk', 'p40tov', 'p40pf', 'p40fga', 'p40threePa', 'p40fta',
    // Shot zones: at the rim, dunks, other twos, threes.
    'rimM', 'rimA', 'rimPct', 'rimRate', 'rimFg', 'midM', 'midA', 'midPct', 'midRate', 'midFg',
    'dunkM', 'dunkA', 'dunkPct', 'dunkRate', 'dunkFg', 'threeFg'];
  function keptStats(st) {
    if (!st) return null;
    const out = {};
    KEEP_STATS.forEach(k => { if (st[k] !== undefined && typeof st[k] !== 'object') out[k] = st[k]; });
    return out;
  }
  const keptBio = p => ({ wt: p.wt || null, hometown: p.hometown || null, hs: p.hs || null, jersey: p.jersey || null, rsci: p.rsci || null, stats: keptStats(p.stats) });

  function runDraft(ctx, lottery, interest) {
    const rng = ctx.rng || Math.random;
    const declaredIds = new Set(ctx.declarations.map(d => d.id));
    let board = ctx.fullBoard(400).filter(e => declaredIds.has(e.player.id));
    // A player the sheet scripts into this draft is drafted however his
    // season went, so he's on the board even if he fell outside the top 400.
    const onBoard = new Set(board.map(e => e.player.id));
    const missing = ctx.declarations.filter(d => {
      if (onBoard.has(d.id)) return false;
      const spec = ctx.scriptedFor(ctx.byId[d.id]);
      return spec && spec.year === ctx.draftYear;
    });
    if (missing.length) {
      const want = new Set(missing.map(d => d.id));
      board = board.concat(ctx.fullBoard(100000).filter(e => want.has(e.player.id)));
    }
    const fixed = {};
    const ranged = [];
    board.forEach(e => {
      const spec = ctx.scriptedFor(e.player);
      if (!spec || spec.year !== ctx.draftYear) return;
      if (spec.overall) { if (!fixed[spec.overall]) fixed[spec.overall] = e; }
      else if (spec.range) { ranged.push({ entry: e, maxPick: spec.range }); }
    });
    const order = orderTeams(ctx, lottery.order);
    const night = NB.draftNightTrades(ctx.draftYear, order, lottery.firstRound || 30);
    const from = (lottery.from || []).slice();
    night.swaps.forEach(([i, j]) => {
      // The pick keeps its history; the two owners trade places.
      const a = order[i], b = order[j];
      from[i] = from[i] || a.id; from[j] = from[j] || b.id;
      order[i] = b; order[j] = a;
      if (from[i] === order[i].id) from[i] = null;
      if (from[j] === order[j].id) from[j] = null;
    });
    const draft = NB.buildMockDraft(board, ctx.league, rng, fixed, {
      lottery: { order, from, firstRound: lottery.firstRound, lotteryWinners: orderTeams(ctx, lottery.winners.map(w => w.id)) },
      interest,
      ranged
    });
    const picks = draft.picks.map(pk => {
      const p = pk.player;
      const spec = ctx.scriptedFor(p);
      const st = p.stats || {};
      const landedScripted = !!spec && spec.year === ctx.draftYear &&
        ((spec.overall && spec.overall === pk.pick) || (spec.range && pk.pick <= spec.range));
      return {
        pick: pk.pick, round: pk.round, year: ctx.draftYear,
        id: p.id, name: p.name, school: p.school, pos: p.pos, ht: p.ht,
        class: p.class, ppg: st.ppg || '0.0', rpg: st.rpg || '0.0', apg: st.apg || '0.0',
        team: pk.team ? { id: pk.team.id, name: pk.team.name, logo: pk.team.logo } : null,
        boardRank: pk.boardRank,
        ...(pk.from ? { from: pk.from } : {}),
        scripted: landedScripted,
        ...keptBio(p),
        workedOut: !!(interest && pk.team && interest[pk.team.id] && interest[pk.team.id][p.id] > 0)
      };
    });
    // The final board, kept with the draft so past boards can be looked up.
    const drafted = {};
    picks.forEach(pk => { drafted[pk.id] = pk; });
    const finalBoard = board.slice(0, 60).map((e, i) => {
      const p = e.player, st = p.stats || {};
      const pd = p.predraft && p.predraft.year === ctx.draftYear ? p.predraft : null;
      const tags = DC && DC.scoutingTags ? DC.scoutingTags(e) : [];
      return {
        ...(pd && pd.headline ? { headline: pd.headline } : {}),
        rank: i + 1, id: p.id, name: p.name, school: p.school, pos: p.pos, class: p.class, ht: p.ht,
        ppg: st.ppg, rpg: st.rpg, apg: st.apg, bpm: st.bpm, tsPct: st.tsPct,
        score: +e.score.toFixed(1), tags,
        combineGrade: pd ? pd.grade || null : null, workoutGrade: pd ? pd.workoutGrade || null : null,
        pick: drafted[p.id] ? drafted[p.id].pick : null,
        team: drafted[p.id] ? drafted[p.id].team : null,
        ...keptBio(p)
      };
    });
    return { picks, finalBoard, trades: night.trades };
  }

  // ---------- prospect files ----------

  // Everything known about a drafted (or nearly drafted) prospect on draft
  // night, kept with that draft so his 2K build can be made later, after
  // he's left the college rosters. Game logs and sim internals are left
  // out; season lines keep only their numbers.
  function prospectFile(p) {
    if (!p) return null;
    // Just the numbers a 2K build is read from.
    const KEEP = ['gp', 'gs', 'mpg', 'ppg', 'rpg', 'apg', 'stl', 'blk', 'tov', 'pf', 'oreb', 'dreb', 'fga', 'fgPct', 'twoPPct', 'threePa', 'threePPct',
      'fta', 'ftPct', 'tsPct', 'usg', 'astPct', 'tovPct', 'orebPct', 'drebPct', 'ftr', 'threePar', 'bpm', 'obpm', 'dbpm'];
    const line = st => {
      if (!st) return null;
      const o = {};
      KEEP.forEach(k => { if (st[k] != null && (typeof st[k] === 'number' || typeof st[k] === 'string')) o[k] = st[k]; });
      return o;
    };
    const pd = p.predraft || null;
    return {
      id: p.id, name: p.name, pos: p.pos, pos2: p.pos2 || null, class: p.class, school: p.school, conference: p.conference || null,
      ht: p.ht || null, wt: p.wt || null, wingspan: p.wingspan || null, dob: p.dob || null, hometown: p.hometown || null, hs: p.hs || null,
      jersey: p.jersey || null, rsci: p.rsci || null, recClassYear: p.recClassYear || null,
      rating: p.rating, potential: p.potential || null, potentialGrade: p.potentialGrade || null,
      athleticism: p.athleticism || null, athleticismGrade: p.athleticismGrade || null,
      traits: p.traits || null, attributes: p.attributes || null,
      scout: p.scout ? { scouting: p.scout.scouting || null, strengths: p.scout.strengths || null, weaknesses: p.scout.weaknesses || null } : null,
      archetype: (p.playstyle && p.playstyle.archetype) || null,
      written: p.written || null,
      stats: line(p.stats),
      seasons: (p.seasonHistory || []).slice(-4).map(h => ({ year: h.year, school: h.school, class: h.class, stats: line(h.stats) })),
      predraft: pd ? { meas: pd.meas || null, tests: pd.tests || null, shooting: pd.shooting || null, pct: pd.pct || null,
        profile: pd.profile || null, grade: pd.grade || null, personality: pd.personality || null, workoutGrade: pd.workoutGrade || null } : null,
      isPro: !!p.isPro, club: p.club || null, proLeague: p.proLeague || null, proLevel: p.proLevel || null, proYears: p.proYears || 0, accolades: (p.accolades || []).slice(-8), honors: p.honors || []
    };
  }

  // How many places each prospect really moved: the declared board before
  // the step against the same board with what the step did to him.
  function noteMoves(ctx, patches, key) {
    const place = () => { const r = {}; ctx.board().forEach((e, i) => { r[e.player.id] = i + 1; }); return r; };
    const before = place();
    const old = {};
    Object.keys(patches).forEach(id => { const p = ctx.byId[id]; if (p) { old[id] = p.predraft; p.predraft = patches[id]; } });
    const after = place();
    Object.keys(old).forEach(id => { ctx.byId[id].predraft = old[id]; });
    Object.keys(patches).forEach(id => {
      const x = patches[id];
      if (!before[id] || !after[id]) return;
      x[key] = before[id] - after[id];
      x.move = (key === 'combineMove' ? 0 : x.combineMove || 0) + x[key];
    });
  }

  // ---------- one step at a time ----------

  // ctx:
  //   draftYear, league, declarations, byId, rng
  //   board()            -> declared prospects, ranked (with pre-draft stock)
  //   fullBoard(limit)   -> everyone in the universe, ranked
  //   fullBoardRank()    -> { id: rank }
  //   scriptedFor(p)     -> the sheet's scripted pick or null
  //   cycle              -> the current cycle record
  //
  // Returns { cycle, players: {id: predraftPatch}, draft: {...} } for the
  // caller to apply.
  function advance(ctx) {
    const cycle = { ...(ctx.cycle || { year: ctx.draftYear, stage: 'declared', rev: 0 }) };
    const nxt = nextStage(cycle.stage);
    if (!nxt) return null;
    if (NB.completeLeague) NB.completeLeague(ctx.league, ctx.draftYear);
    const out = { players: {}, state: {} };
    const pd = id => {
      const p = ctx.byId[id];
      const cur = p && p.predraft && p.predraft.year === ctx.draftYear ? p.predraft : { year: ctx.draftYear };
      return (out.players[id] = out.players[id] || { ...cur });
    };

    // By the time anyone is measured the order is known.
    if (!cycle.lottery) cycle.lottery = runLottery(ctx);

    if (nxt.key === 'combine') {
      const results = runCombine(ctx);
      results.forEach(r => {
        Object.assign(pd(r.id), {
          invited: true, meas: r.meas, tests: r.tests, shooting: r.shooting, pct: r.pct, athletic: r.athletic,
          composite: r.composite, grade: r.grade, personality: r.personality, interview: r.interview,
          profile: r.profile, combineStock: r.stock, standout: r.standout, notes: r.notes, stock: r.stock, combineRank: r.rank,
          scrimmage: r.scrimmage, medical: r.medical, factors: r.factors, headline: r.headline
        });
      });
      noteMoves(ctx, out.players, 'combineMove');
      cycle.combine = {
        invited: results.length,
        tested: results.filter(r => r.tests).length
      };
      // The legacy risers / fallers list the sim's offseason screen reads.
      out.state.combineResults = results.map(r => ({ r, move: (out.players[r.id] || {}).combineMove || 0 }))
        .filter(x => x.move && (x.r.rank <= 75))
        .sort((a, b) => Math.abs(b.move) - Math.abs(a.move)).slice(0, 40)
        .map(({ r, move }) => ({ id: r.id, name: r.name, school: r.school, direction: move > 0 ? 'rose' : 'fell', amount: Math.abs(move), why: r.headline }));
    } else if (nxt.key === 'workouts') {
      const combineById = {};
      Object.values(ctx.byId).forEach(p => {
        if (p.predraft && p.predraft.year === ctx.draftYear && p.predraft.invited) combineById[p.id] = p.predraft;
      });
      const order = cycle.lottery ? orderTeams(ctx, cycle.lottery.order) : [...ctx.league].sort((a, b) => a.wins - b.wins).concat([...ctx.league].sort((a, b) => a.wins - b.wins));
      const { results, interest } = runWorkouts(ctx, order, combineById);
      results.forEach(r => {
        const x = pd(r.id);
        x.workouts = r.visits;
        x.workoutStock = r.stock;
        x.workoutGrade = r.avgGrade;
        if (!x.personality) x.personality = r.personality;
        x.stock = +((x.combineStock || 0) + r.stock).toFixed(2);
      });
      noteMoves(ctx, out.players, 'workoutMove');
      cycle.interest = interest;
      cycle.workouts = { prospects: results.length, visits: results.reduce((a, r) => a + r.visits.length, 0) };
    } else if (nxt.key === 'deadline') {
      const { staying, returning } = resolveDeadline(ctx);
      out.state.draftDeclarations = staying;
      out.state.returningPlayers = returning;
      cycle.deadline = { returning: returning.length, staying: staying.length };
    } else if (nxt.key === 'complete') {
      const drawn = cycle.lottery || (cycle.lottery = runLottery(ctx));
      const { picks, finalBoard, trades } = runDraft(ctx, drawn, cycle.interest || {});
      const lottery = { year: ctx.draftYear, winners: drawn.winners, ...(drawn.top ? { top: drawn.top } : {}) };
      out.state.draftResults = picks;
      out.state.draftLottery = lottery;
      // Files for every pick plus the best of the undrafted, for the 2K
      // draft class tool on the RP admin page.
      const profiles = {};
      picks.forEach(pk => { const f = prospectFile(ctx.byId[pk.id]); if (f) profiles[pk.id] = f; });
      finalBoard.filter(b => b.pick == null).slice(0, 20).forEach(b => { const f = prospectFile(ctx.byId[b.id]); if (f) profiles[b.id] = f; });
      out.draftEntry = { year: ctx.draftYear, picks, lottery, board: finalBoard, profiles, trades };
      picks.forEach(pk => {
        out.draftFor = out.draftFor || {};
        out.draftFor[pk.id] = { year: ctx.draftYear, pick: pk.pick, round: pk.round, team: pk.team, teamId: pk.team ? pk.team.id : null };
      });
    }
    cycle.stage = nxt.key;
    cycle.rev = (cycle.rev || 0) + 1;
    cycle.updatedAt = Date.now();
    out.cycle = cycle;
    return out;
  }

  const DraftCycle = {
    STAGES, ORDER, stageIndex, nextStage, advance,
    athleteProfile, personality, measure, prospectFile, testAthlete, shoot, runCombine, runWorkouts, resolveDeadline, runLottery, runDraft,
    PERSONALITIES, ORG_STYLES, orgStyle, group, fmtIn, hash01, seeded, letter
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = DraftCycle;
  else root.DraftCycle = DraftCycle;
})();
